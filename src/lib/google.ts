import { randomId } from './id';
import { googleEventTimes, localDate, newEventTimes } from './dates';
import { parsePlan, weekToTask, type RunWeek } from './runs';
import type { CalEvent, DataSource, ListItem, ListKind, NewEvent, Person } from './types';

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
/** The family's sign-in service (worker/). When set, devices stay signed in instead of needing Reconnect every hour. */
export const AUTH_URL: string = (import.meta.env.VITE_AUTH_URL ?? '').replace(/\/$/, '');
/** Calendar read access, adding events (calendar.events), and the Tasks lists. */
const SCOPES =
  'https://www.googleapis.com/auth/calendar.readonly https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/tasks';
const TOKEN_KEY = 'bh-google-token';
const DEVICE_KEY = 'bh-google-key';
const STATE_KEY = 'bh-google-state';
/** Names of the Google Tasks lists the app uses; created on first use. The app shows "Jobs" as "To-dos", but finds the list by this name. */
export const LIST_NAMES: Record<ListKind, string> = { shop: 'Shopping', jobs: 'Jobs' };

/** The Google Tasks list that holds the running plan (see runs.ts); created when a plan is saved. */
const RUNS_LIST = 'Running plan';
/** The Google Tasks list that shares the Christmas dinner timer between screens, as one task (see dinner.ts). */
const DINNER_LIST = 'Christmas dinner timer';
/** The Google Tasks list that shares the locked Octopus login between screens, as one task (see energy.svelte.ts). */
const ENERGY_LIST = 'Energy';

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

/* ---- Staying signed in, through the sign-in service ---- */

function remember(token: string, expiresIn: number): Stored {
  const s = { token, expires: Date.now() + expiresIn * 1000 };
  localStorage.setItem(TOKEN_KEY, JSON.stringify(s));
  return s;
}

/** This device's locked Google key, if it has signed in through the service. */
export function hasDeviceKey(): boolean {
  return !!AUTH_URL && !!localStorage.getItem(DEVICE_KEY);
}

function backHere(): string {
  return location.origin + import.meta.env.BASE_URL;
}

/** Sends this page to Google's sign-in; Google sends it back here with a code. */
export function startLongSignIn() {
  const state = randomId();
  localStorage.setItem(STATE_KEY, state);
  const q = new URLSearchParams({
    client_id: CLIENT_ID,
    redirect_uri: backHere(),
    response_type: 'code',
    scope: SCOPES,
    access_type: 'offline',
    prompt: 'select_account consent',
    include_granted_scopes: 'true',
    state
  });
  location.assign(`https://accounts.google.com/o/oauth2/v2/auth?${q}`);
}

async function service<T>(path: string, body: object): Promise<T> {
  const res = await fetch(`${AUTH_URL}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const out = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (res.status === 401) throw new AuthExpired('Google sign-in needs doing again');
  if (!res.ok) throw new Error(`Sign-in service: ${out.error ?? res.status}`);
  return out;
}

/**
 * If Google has just sent this page back after sign-in, swaps the code for a token and this device's key.
 * Returns true when that happened.
 */
export async function finishLongSignIn(): Promise<boolean> {
  const url = new URL(location.href);
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const error = url.searchParams.get('error');
  if (!AUTH_URL || (!code && !error) || !state) return false;
  history.replaceState(null, '', backHere());
  const expected = localStorage.getItem(STATE_KEY);
  localStorage.removeItem(STATE_KEY);
  if (error) throw new Error(error === 'access_denied' ? 'Sign-in was cancelled' : `Google said: ${error}`);
  if (state !== expected) throw new Error('Sign-in didn’t match. Please try again.');
  const r = await service<{ access_token: string; expires_in: number; key: string }>('/exchange', { code, redirect_uri: backHere() });
  localStorage.setItem(DEVICE_KEY, r.key);
  remember(r.access_token, r.expires_in);
  return true;
}

/** Asks the sign-in service for something on behalf of this signed-in device. */
export function callService<T>(path: string, body: object): Promise<T> {
  return service<T>(path, { ...body, key: localStorage.getItem(DEVICE_KEY) });
}

/** Gets a fresh hour-long token without anyone tapping. Throws AuthExpired if the device must sign in again. */
export async function renewToken(): Promise<Stored> {
  const key = localStorage.getItem(DEVICE_KEY);
  if (!AUTH_URL || !key) throw new AuthExpired('Google sign-in has expired');
  try {
    const r = await service<{ access_token: string; expires_in: number }>('/refresh', { key });
    return remember(r.access_token, r.expires_in);
  } catch (e) {
    if (e instanceof AuthExpired) localStorage.removeItem(DEVICE_KEY);
    throw e;
  }
}

export function signOut() {
  const s = savedToken();
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(DEVICE_KEY);
  if (s && window.google) window.google.accounts.oauth2.revoke(s.token);
}

export class AuthExpired extends Error {}
/** Google refused: the sign-in lacks a permission, or the account can't change that calendar. */
export class NotAllowed extends Error {}

/** Reads the family's Google Calendar and keeps the Shopping and Jobs lists in Google Tasks. */
export class GoogleSource implements DataSource {
  readonly kind = 'google' as const;
  private listIds: Partial<Record<ListKind, string>> = {};
  private runsList: string | undefined;
  private dinnerList: string | undefined;
  private dinnerTask: string | undefined;

  constructor(private token: string) {}

  setToken(token: string) {
    this.token = token;
  }

  private async api<T>(url: string, init: RequestInit = {}): Promise<T> {
    const res = await fetch(url, {
      ...init,
      headers: { Authorization: `Bearer ${this.token}`, 'Content-Type': 'application/json', ...init.headers }
    });
    if (res.status === 401) throw new AuthExpired('Google sign-in has expired');
    if (res.status === 403) throw new NotAllowed(`Google returned 403`);
    if (!res.ok) throw new Error(`Google returned ${res.status}`);
    return res.status === 204 ? (undefined as T) : res.json();
  }

  async people(): Promise<Person[]> {
    const r = await this.api<{
      items: { id: string; summary: string; summaryOverride?: string; backgroundColor: string; selected?: boolean; accessRole: string }[];
    }>(
      'https://www.googleapis.com/calendar/v3/users/me/calendarList?minAccessRole=reader'
    );
    return r.items.map((c) => ({
      id: c.id,
      name: c.summaryOverride ?? c.summary,
      colour: c.backgroundColor,
      show: c.selected ?? true,
      canAdd: c.accessRole === 'owner' || c.accessRole === 'writer'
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

  async addEvent(e: NewEvent): Promise<CalEvent> {
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    let r: { id: string; summary?: string };
    try {
      r = await this.api(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(e.calendarId)}/events`, {
        method: 'POST',
        body: JSON.stringify({ summary: e.title, ...googleEventTimes(e, timeZone) })
      });
    } catch (err) {
      if (err instanceof NotAllowed)
        throw new Error(
          'Google didn’t let the app add that event. Open Settings, Disconnect, then Connect Google again and allow calendar changes.'
        );
      throw err;
    }
    const { start, end } = newEventTimes(e);
    return { id: `${e.calendarId}/${r.id}`, title: r.summary ?? e.title, allDay: e.allDay, start, end, personId: e.calendarId };
  }

  private async findList(title: string): Promise<string | undefined> {
    const r = await this.api<{ items?: { id: string; title: string }[] }>('https://tasks.googleapis.com/tasks/v1/users/@me/lists?maxResults=100');
    return r.items?.find((l) => l.title.toLowerCase() === title.toLowerCase())?.id;
  }

  private async createList(title: string): Promise<string> {
    const l = await this.api<{ id: string }>('https://tasks.googleapis.com/tasks/v1/users/@me/lists', {
      method: 'POST',
      body: JSON.stringify({ title })
    });
    return l.id;
  }

  private async listId(kind: ListKind): Promise<string> {
    return (this.listIds[kind] ??= (await this.findList(LIST_NAMES[kind])) ?? (await this.createList(LIST_NAMES[kind])));
  }

  private async allTasks(list: string) {
    const r = await this.api<{ items?: { id: string; title: string; notes?: string; updated: string }[] }>(
      `https://tasks.googleapis.com/tasks/v1/lists/${list}/tasks?showCompleted=true&showHidden=true&maxResults=100`
    );
    return r.items ?? [];
  }

  async runs(): Promise<RunWeek[]> {
    this.runsList ??= await this.findList(RUNS_LIST);
    if (!this.runsList) return [];
    const weeks = new Map<string, RunWeek>();
    // Oldest first, so if a save was cut short and left a week twice, the newer one is shown.
    for (const t of (await this.allTasks(this.runsList)).sort((a, b) => a.updated.localeCompare(b.updated))) {
      try {
        for (const w of parsePlan(`${t.title}\n${t.notes ?? ''}`)) weeks.set(w.start, w);
      } catch {
        /* something else typed into this list: not part of the plan */
      }
    }
    return [...weeks.values()].sort((a, b) => a.start.localeCompare(b.start));
  }

  async saveRuns(weeks: RunWeek[]) {
    this.runsList ??= await this.findList(RUNS_LIST);
    if (!this.runsList && !weeks.length) return;
    const list = (this.runsList ??= await this.createList(RUNS_LIST));
    const url = `https://tasks.googleapis.com/tasks/v1/lists/${list}/tasks`;
    const old = await this.allTasks(list);
    // Add the new weeks before removing the old ones, so a dropped connection never loses the plan. One at a time: Google limits bursts.
    for (const w of weeks) await this.api(url, { method: 'POST', body: JSON.stringify(weekToTask(w)) });
    for (const t of old) await this.api(`${url}/${t.id}`, { method: 'DELETE' });
  }

  async dinner(): Promise<string[]> {
    this.dinnerList ??= await this.findList(DINNER_LIST);
    if (!this.dinnerList) return [];
    // By id, so that if two screens each made a task at the same moment, both go on to save to the same one.
    const tasks = (await this.allTasks(this.dinnerList)).filter((t) => t.notes).sort((a, b) => a.id.localeCompare(b.id));
    this.dinnerTask = tasks[0]?.id;
    return tasks.map((t) => t.notes!);
  }

  async dinnerHome(): Promise<string> {
    return (this.dinnerList ??= (await this.findList(DINNER_LIST)) ?? (await this.createList(DINNER_LIST)));
  }

  async saveDinner(text: string) {
    const list = await this.dinnerHome();
    const url = `https://tasks.googleapis.com/tasks/v1/lists/${list}/tasks`;
    const body = JSON.stringify({ title: 'Used by Blackwood Hub, please leave', notes: text });
    if (this.dinnerTask) await this.api(`${url}/${this.dinnerTask}`, { method: 'PATCH', body });
    else this.dinnerTask = (await this.api<{ id: string }>(url, { method: 'POST', body })).id;
  }

  async energyBox(): Promise<string | null> {
    const list = await this.findList(ENERGY_LIST);
    if (!list) return null;
    const boxes = (await this.allTasks(list)).filter((t) => t.notes?.startsWith('v1.'));
    return boxes.sort((a, b) => b.updated.localeCompare(a.updated))[0]?.notes?.trim() ?? null;
  }

  async saveEnergyBox(box: string | null) {
    const found = await this.findList(ENERGY_LIST);
    if (!found && !box) return;
    const list = found ?? (await this.createList(ENERGY_LIST));
    const url = `https://tasks.googleapis.com/tasks/v1/lists/${list}/tasks`;
    const old = (await this.allTasks(list)).filter((t) => t.notes?.startsWith('v1.'));
    if (box) await this.api(url, { method: 'POST', body: JSON.stringify({ title: 'Used by Blackwood Hub, please leave', notes: box }) });
    for (const t of old) await this.api(`${url}/${t.id}`, { method: 'DELETE' });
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

  async rename(kind: ListKind, item: ListItem, title: string) {
    const id = await this.listId(kind);
    await this.api(`https://tasks.googleapis.com/tasks/v1/lists/${id}/tasks/${item.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ title })
    });
  }

  async remove(kind: ListKind, item: ListItem) {
    const id = await this.listId(kind);
    await this.api(`https://tasks.googleapis.com/tasks/v1/lists/${id}/tasks/${item.id}`, { method: 'DELETE' });
  }
}
