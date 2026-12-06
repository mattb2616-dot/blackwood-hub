import { requestToken } from './google';

/*
 * Family photos from Google Photos, through Google's Photos Picker API.
 * Someone picks photos in Google Photos; the app downloads a screen-sized copy of each
 * and keeps it on this device (IndexedDB), because Google's links to picked photos only last an hour.
 * The picker can use any Google account, so photos can come from a personal account.
 */

const SCOPE = 'https://www.googleapis.com/auth/photospicker.mediaitems.readonly';
const API = 'https://photospicker.googleapis.com/v1';
const DB = 'bh-photos';
const STORE = 'photos';
/** Most photos kept on one device. Each is about 200 to 400 KB. */
export const MAX_PHOTOS = 500;

export interface StoredPhoto {
  id: string;
  blob: Blob;
  taken: string;
}

/** Google's durations look like "5s" or "1.5s". */
export function parseDuration(d: string | undefined, fallback: number): number {
  const m = /^(\d+(?:\.\d+)?)s$/.exec(d ?? '');
  return m ? Math.round(parseFloat(m[1]) * 1000) : fallback;
}

/** Shuffles a copy of the list (Fisher-Yates). */
export function shuffled<T>(xs: readonly T[], rand = Math.random): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'id' });
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const req = run(t.objectStore(STORE));
    t.oncomplete = () => {
      db.close();
      resolve(req ? req.result : (undefined as T));
    };
    t.onerror = () => reject(t.error);
  });
}

interface Session {
  id: string;
  pickerUri: string;
  mediaItemsSet?: boolean;
  pollingConfig?: { pollInterval?: string; timeoutIn?: string };
}
interface Picked {
  id: string;
  createTime: string;
  type: string;
  mediaFile: { baseUrl: string; mimeType: string };
}

class Photos {
  ids = $state<string[]>([]);
  status = $state('');
  busy = $state(false);
  private token: { token: string; expires: number } | null = null;

  get ready() {
    return !!this.token && this.token.expires > Date.now() + 120_000;
  }

  async load() {
    try {
      this.ids = await tx<IDBValidKey[]>('readonly', (s) => s.getAllKeys()).then((k) => k.map(String));
    } catch {
      this.ids = [];
    }
  }

  get(id: string): Promise<StoredPhoto | undefined> {
    return tx<StoredPhoto | undefined>('readonly', (s) => s.get(id));
  }

  async clear() {
    await tx('readwrite', (s) => s.clear());
    this.ids = [];
    this.status = '';
  }

  /** Step 1, from a tap: sign in to the Google account that has the photos. */
  async connect() {
    this.status = '';
    try {
      this.token = await requestToken(SCOPE, 'select_account');
      this.status = 'Signed in. Now tap “Open Google Photos”.';
    } catch (e) {
      this.status = (e as Error).message;
    }
  }

  private async api<T>(path: string, init: RequestInit = {}): Promise<T> {
    const res = await fetch(`${API}${path}`, { ...init, headers: { Authorization: `Bearer ${this.token!.token}`, ...init.headers } });
    if (res.status === 401) {
      this.token = null;
      throw new Error('Google Photos sign-in has expired. Tap Connect again.');
    }
    if (res.status === 403) throw new Error('Google refused (403). Is the Photos Picker API turned on in Google Cloud?');
    if (!res.ok) throw new Error(`Google Photos returned ${res.status}`);
    return res.status === 204 ? (undefined as T) : res.json();
  }

  /** Step 2, from a tap: open Google Photos to choose, then download what was chosen. */
  async pick() {
    if (!this.ready) return this.connect();
    // Open the window during the tap, so the browser doesn't block it; point it at the picker once Google answers.
    const win = window.open('about:blank', '_blank');
    this.busy = true;
    this.status = 'Opening Google Photos…';
    let session: Session | null = null;
    try {
      session = await this.api<Session>('/sessions', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
      const uri = `${session.pickerUri}/autoclose`;
      if (win) win.location.href = uri;
      else window.location.href = uri;
      this.status = 'Choose photos in Google Photos, then tap Done there.';
      const every = Math.max(2000, parseDuration(session.pollingConfig?.pollInterval, 5000));
      const until = Date.now() + parseDuration(session.pollingConfig?.timeoutIn, 30 * 60_000);
      while (!session.mediaItemsSet) {
        if (Date.now() > until) throw new Error('Timed out waiting for photos to be chosen.');
        await new Promise((r) => setTimeout(r, every));
        session = await this.api<Session>(`/sessions/${session.id}`);
      }
      await this.download(session.id);
    } catch (e) {
      win?.close();
      this.status = (e as Error).message;
    } finally {
      this.busy = false;
      if (session) this.api(`/sessions/${session.id}`, { method: 'DELETE' }).catch(() => {});
    }
  }

  private async download(sessionId: string) {
    const picked: Picked[] = [];
    let pageToken = '';
    do {
      const q = new URLSearchParams({ sessionId, pageSize: '100', ...(pageToken ? { pageToken } : {}) });
      const r = await this.api<{ mediaItems?: Picked[]; nextPageToken?: string }>(`/mediaItems?${q}`);
      picked.push(...(r.mediaItems ?? []));
      pageToken = r.nextPageToken ?? '';
    } while (pageToken);

    const have = new Set(this.ids);
    const todo = picked.filter((p) => p.type === 'PHOTO' && !have.has(p.id)).slice(0, Math.max(0, MAX_PHOTOS - have.size));
    const skipped = picked.length - todo.length;
    let done = 0;
    let failed = 0;
    for (const p of todo) {
      this.status = `Saving photos to this device… ${done + 1} of ${todo.length}`;
      try {
        const res = await fetch(`${p.mediaFile.baseUrl}=w1920-h1920`, { headers: { Authorization: `Bearer ${this.token!.token}` } });
        if (!res.ok) throw new Error(String(res.status));
        const photo: StoredPhoto = { id: p.id, blob: await res.blob(), taken: p.createTime };
        await tx('readwrite', (s) => s.put(photo));
        this.ids = [...this.ids, p.id];
        done++;
      } catch {
        failed++;
        if (failed >= 3 && done === 0) throw new Error('Couldn’t download the photos. Please tell Claude, this may need a different approach.');
      }
    }
    this.status =
      `Added ${done} photo${done === 1 ? '' : 's'}.` +
      (failed ? ` ${failed} couldn’t be downloaded.` : '') +
      (skipped ? ` ${skipped} skipped (videos, already added, or over the ${MAX_PHOTOS} limit).` : '');
  }
}

export const photos = new Photos();
