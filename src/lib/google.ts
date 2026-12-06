import { localDate } from './dates';
import type { CalEvent, DataSource, ListItem, ListKind, Person } from './types';

/* Minimal typing for Google Identity Services, loaded from accounts.google.com. */
interface TokenResponse {
  access_token?: string;
  expires_in?: number;
  error?: string;
}
interface TokenClient {
  requestAccessToken(opts?: { prompt?: string }): void;
}
declare global {
  interface Window {
    google?: {
      accounts: {
        oauth2: {
          initTokenClient(cfg: {
            client_id: string;
            scope: string;
            callback: (r: TokenResponse) => void;
            error_callback?: (e: { type: string }) => void;
          }): TokenClient;
          revoke(token: string, done?: () => void): void;
        };
      };
    };
  }
}

export const CLIENT_ID: string = import.meta.env.VITE_GOOGLE_CLIENT_ID ?? '';
const SCOPES = 'https://www.googleapis.com/auth/calendar.readonly https://www.googleapis.com/auth/tasks';
const TOKEN_KEY = 'bh-google-token';
/** Names of the Google Tasks lists the app uses; created on first use. */
export const LIST_NAMES: Record<ListKind, string> = { shop: 'Shopping', jobs: 'Jobs' };

let gisLoaded: Promise<void> | null = null;
function loadGis(): Promise<void> {
  gisLoaded ??= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('Could not load Google sign-in'));
    document.head.append(s);
  });
  return gisLoaded;
}

interface Stored {
  token: string;
  expires: number;
}

export function savedToken(): Stored | null {
  try {
    const s = JSON.parse(localStorage.getItem(TOKEN_KEY) ?? 'null') as Stored | null;
    return s && s.expires > Date.now() + 60_000 ? s : null;
  } catch {
    return null;
  }
}

/** Signs in the household account. Tokens last about an hour; after the first consent, later sign-ins are a single tap. */
export async function signIn(firstTime: boolean): Promise<Stored> {
  const r = await requestToken(SCOPES, firstTime ? 'consent' : '');
  localStorage.setItem(TOKEN_KEY, JSON.stringify(r));
  return r;
}

/** Starts loading Google sign-in early, so a later tap can open its popup straight away. */
export function preloadGoogle() {
  if (CLIENT_ID) loadGis().catch(() => {});
}

/** Asks Google for an access token for the given scopes. Must be called from a tap (it opens a popup). */
export async function requestToken(scope: string, prompt: string): Promise<Stored> {
  if (!CLIENT_ID) throw new Error('No Google client ID set. See docs/google-setup.md.');
  await loadGis();
  return new Promise((resolve, reject) => {
    const client = window.google!.accounts.oauth2.initTokenClient({
      client_id: CLIENT_ID,
      scope,
      callback: (r) => {
        if (!r.access_token) return reject(new Error(r.error ?? 'Sign-in was cancelled'));
        resolve({ token: r.access_token, expires: Date.now() + (r.expires_in ?? 3600) * 1000 });
      },
      error_callback: (e) => reject(new Error(e.type === 'popup_closed' ? 'Sign-in was cancelled' : 'Sign-in failed'))
    });
    client.requestAccessToken({ prompt });
  });
}

export function signOut() {
  const s = savedToken();
  localStorage.removeItem(TOKEN_KEY);
  if (s && window.google) window.google.accounts.oauth2.revoke(s.token);
}

export class AuthExpired extends Error {}

/** Reads the family's Google Calendar and keeps the Shopping and Jobs lists in Google Tasks. */
export class GoogleSource implements DataSource {
  readonly kind = 'google' as const;
  private listIds: Partial<Record<ListKind, string>> = {};

  constructor(private token: string) {}

  private async api<T>(url: string, init: RequestInit = {}): Promise<T> {
    const res = await fetch(url, {
      ...init,
      headers: { Authorization: `Bearer ${this.token}`, 'Content-Type': 'application/json', ...init.headers }
    });
    if (res.status === 401) throw new AuthExpired('Google sign-in has expired');
    if (!res.ok) throw new Error(`Google returned ${res.status}`);
    return res.status === 204 ? (undefined as T) : res.json();
  }

  async people(): Promise<Person[]> {
    const r = await this.api<{ items: { id: string; summary: string; summaryOverride?: string; backgroundColor: string; selected?: boolean }[] }>(
      'https://www.googleapis.com/calendar/v3/users/me/calendarList?minAccessRole=reader'
    );
    return r.items.map((c) => ({
      id: c.id,
      name: c.summaryOverride ?? c.summary,
      colour: c.backgroundColor,
      show: c.selected ?? true
    }));
  }

  async events(from: Date, to: Date, people: Person[]): Promise<CalEvent[]> {
    const shown = people.filter((p) => p.show);
    const batches = await Promise.all(
      shown.map(async (p) => {
        const q = new URLSearchParams({
          timeMin: from.toISOString(),
          timeMax: to.toISOString(),
          singleEvents: 'true',
          orderBy: 'startTime',
          maxResults: '250'
        });
        const r = await this.api<{
          items: { id: string; summary?: string; status?: string; start: { date?: string; dateTime?: string }; end: { date?: string; dateTime?: string } }[];
        }>(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(p.id)}/events?${q}`);
        return r.items
          .filter((e) => e.status !== 'cancelled')
          .map((e): CalEvent => {
            const allDay = !!e.start.date;
            return {
              id: `${p.id}/${e.id}`,
              title: e.summary ?? '(busy)',
              allDay,
              start: allDay ? localDate(e.start.date!) : new Date(e.start.dateTime!),
              end: allDay ? localDate(e.end.date!) : new Date(e.end.dateTime!),
              personId: p.id
            };
          });
      })
    );
    return batches.flat();
  }

  private async listId(kind: ListKind): Promise<string> {
    if (this.listIds[kind]) return this.listIds[kind]!;
    const r = await this.api<{ items?: { id: string; title: string }[] }>('https://tasks.googleapis.com/tasks/v1/users/@me/lists?maxResults=100');
    let found = r.items?.find((l) => l.title.toLowerCase() === LIST_NAMES[kind].toLowerCase());
    found ??= await this.api<{ id: string; title: string }>('https://tasks.googleapis.com/tasks/v1/users/@me/lists', {
      method: 'POST',
      body: JSON.stringify({ title: LIST_NAMES[kind] })
    });
    this.listIds[kind] = found.id;
    return found.id;
  }

  async list(kind: ListKind): Promise<ListItem[]> {
    const id = await this.listId(kind);
    const r = await this.api<{ items?: { id: string; title: string; status: string }[] }>(
      `https://tasks.googleapis.com/tasks/v1/lists/${id}/tasks?showCompleted=true&showHidden=true&maxResults=100`
    );
    return (r.items ?? []).filter((t) => t.title.trim()).map((t) => ({ id: t.id, title: t.title, done: t.status === 'completed' }));
  }

  async add(kind: ListKind, title: string): Promise<ListItem> {
    const id = await this.listId(kind);
    const t = await this.api<{ id: string; title: string }>(`https://tasks.googleapis.com/tasks/v1/lists/${id}/tasks`, {
      method: 'POST',
      body: JSON.stringify({ title })
    });
    return { id: t.id, title: t.title, done: false };
  }

  async setDone(kind: ListKind, item: ListItem, done: boolean) {
    const id = await this.listId(kind);
    await this.api(`https://tasks.googleapis.com/tasks/v1/lists/${id}/tasks/${item.id}`, {
      method: 'PATCH',
      body: JSON.stringify(done ? { status: 'completed' } : { status: 'needsAction', completed: null })
    });
  }

  async remove(kind: ListKind, item: ListItem) {
    const id = await this.listId(kind);
    await this.api(`https://tasks.googleapis.com/tasks/v1/lists/${id}/tasks/${item.id}`, { method: 'DELETE' });
  }
}
