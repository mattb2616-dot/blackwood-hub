import { addDays, startOfDay } from './dates';
import {
  AUTH_URL,
  AuthExpired,
  CLIENT_ID,
  GoogleSource,
  finishLongSignIn,
  hasDeviceKey,
  renewToken,
  savedToken,
  signIn,
  signOut,
  startLongSignIn
} from './google';
import { randomId } from './id';
import { SampleSource } from './sample';
import { parsePlan, type RunWeek } from './runs';
import type { CalEvent, DataSource, ListItem, ListKind, NewEvent, Person } from './types';

export type Layout = 'planner' | 'kitchen' | 'calm';
export type View = 'auto' | 'wall' | 'phone';

interface Settings {
  layout: Layout;
  view: View;
  /** Per-person tweaks, keyed by person id (calendar id in Google mode). */
  people: Record<string, Partial<Pick<Person, 'name' | 'colour' | 'show'>>>;
  connected: boolean;
  /** The calendar new events go into, chosen on the Add event form. */
  addTo?: string;
}

const SETTINGS_KEY = 'bh-settings';
/** How far ahead to read the calendar. The page shows a week of events, but each bin comes round only every 2 to 4 weeks. */
const DAYS_AHEAD = 28;
const REFRESH_MS = 5 * 60_000;

function loadSettings(): Settings {
  const base: Settings = { layout: 'planner', view: 'auto', people: {}, connected: false };
  try {
    return { ...base, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}') };
  } catch {
    return base;
  }
}

class Hub {
  settings = $state<Settings>(loadSettings());
  source = $state<DataSource>(new SampleSource());
  rawPeople = $state<Person[]>([]);
  events = $state<CalEvent[]>([]);
  lists = $state<Record<ListKind, ListItem[]>>({ shop: [], jobs: [] });
  /** The running plan; empty when there isn't one. */
  runs = $state<RunWeek[]>([]);
  status = $state<'idle' | 'loading' | 'error' | 'expired'>('idle');
  message = $state('');
  updated = $state<Date | null>(null);
  /** The day the Add event form is open for, or null when it's closed. */
  adding = $state<Date | null>(null);
  readonly canConnect = !!CLIENT_ID;
  private timer: ReturnType<typeof setInterval> | undefined;

  people = $derived(
    this.rawPeople.map((p) => ({ ...p, ...this.settings.people[p.id] }))
  );

  /** Calendars this account can add events to. */
  writable = $derived(this.people.filter((p) => p.canAdd));

  /** Where a new event goes: the last one picked, else Team Blackwood, else the first that allows it. */
  defaultCalendar = $derived(
    this.writable.find((p) => p.id === this.settings.addTo) ??
      this.writable.find((p) => /blackwood/i.test(p.name)) ??
      this.writable[0]
  );

  person = (id: string): Person =>
    this.people.find((p) => p.id === id) ?? { id, name: '', colour: '#888888', show: true };

  saveSettings() {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(this.settings));
    } catch {
      /* ignore */
    }
  }

  async start() {
    try {
      if (await finishLongSignIn()) {
        this.settings.connected = true;
        this.saveSettings();
      }
    } catch (e) {
      this.status = 'error';
      this.message = e instanceof Error ? e.message : String(e);
    }
    let tok = savedToken();
    if (this.settings.connected && !tok && hasDeviceKey()) tok = await renewToken().catch(() => null);
    if (this.settings.connected && tok) {
      this.source = new GoogleSource(tok.token);
      if (this.status === 'error') this.status = 'idle';
    } else if (this.settings.connected) {
      this.status = 'expired';
      this.message = 'Tap Reconnect to refresh your Google data.';
    }
    await this.refresh();
    clearInterval(this.timer);
    this.timer = setInterval(() => document.visibilityState === 'visible' && this.refresh(), REFRESH_MS);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && this.updated && Date.now() - this.updated.getTime() > 60_000) this.refresh();
    });
  }

  /** With the sign-in service, swaps in a fresh token before the old one runs out. */
  private async freshToken(force = false) {
    if (!(this.source instanceof GoogleSource) || !hasDeviceKey()) return false;
    if (!force && savedToken()) return true;
    const s = await renewToken();
    this.source.setToken(s.token);
    return true;
  }

  /** Talks to the current source with a fresh token. Errors are the caller's to handle. */
  async withSource<T>(use: (source: DataSource) => Promise<T>): Promise<T> {
    await this.freshToken();
    return use(this.source);
  }

  async refresh(retried = false): Promise<void> {
    if (this.status === 'expired') return;
    this.status = 'loading';
    try {
      await this.freshToken();
      const people = await this.source.people();
      this.rawPeople = people;
      const from = startOfDay(new Date());
      const [events, shop, jobs, runs] = await Promise.all([
        this.source.events(from, addDays(from, DAYS_AHEAD), this.people),
        this.source.list('shop'),
        this.source.list('jobs'),
        // The plan is an extra: if it can't be read, keep the last one and show everything else.
        this.source.runs().catch(() => this.runs)
      ]);
      this.events = events;
      this.lists = { shop, jobs };
      this.runs = runs;
      this.updated = new Date();
      this.status = 'idle';
      this.message = '';
    } catch (e) {
      // A token can be refused early (for example after a password change): try one fresh one before giving up.
      if (e instanceof AuthExpired && !retried && hasDeviceKey()) {
        try {
          await this.freshToken(true);
          this.status = 'idle';
          return this.refresh(true);
        } catch (e2) {
          return this.fail(e2);
        }
      }
      this.fail(e);
    }
  }

  private fail(e: unknown) {
    if (e instanceof AuthExpired) {
      this.status = 'expired';
      this.message = 'Tap Reconnect to refresh your Google data.';
    } else {
      this.status = 'error';
      this.message = e instanceof Error ? e.message : String(e);
    }
  }

  /** Called from a tap: signs in to Google and switches to real data. */
  async connect() {
    if (AUTH_URL) return startLongSignIn();
    try {
      const s = await signIn(!this.settings.connected);
      this.source = new GoogleSource(s.token);
      this.settings.connected = true;
      this.saveSettings();
      this.status = 'idle';
      await this.refresh();
    } catch (e) {
      this.status = 'error';
      this.message = e instanceof Error ? e.message : String(e);
    }
  }

  disconnect() {
    signOut();
    this.settings.connected = false;
    this.saveSettings();
    this.source = new SampleSource();
    this.status = 'idle';
    this.refresh();
  }

  /** Adds one item, shown straight away. Returns false if it couldn't be saved. */
  async add(kind: ListKind, title: string): Promise<boolean> {
    title = title.trim();
    if (!title) return true;
    const temp: ListItem = { id: `tmp-${randomId()}`, title, done: false };
    this.lists[kind] = [temp, ...this.lists[kind]];
    try {
      await this.freshToken();
      const real = await this.source.add(kind, title);
      // A refresh while this was saving may have dropped the temporary item, or already brought in the real one.
      const rest = this.lists[kind].filter((x) => x.id !== real.id);
      this.lists[kind] = rest.some((x) => x.id === temp.id) ? rest.map((x) => (x.id === temp.id ? real : x)) : [real, ...rest];
      return true;
    } catch (e) {
      this.lists[kind] = this.lists[kind].filter((x) => x.id !== temp.id);
      this.fail(e);
      return false;
    }
  }

  /**
   * Adds several items so they end up in the order given. Returns the ones that weren't saved.
   * New items go to the top of the list, so the last is added first. One at a time: Google limits bursts.
   */
  async addAll(kind: ListKind, titles: string[]): Promise<string[]> {
    for (let i = titles.length - 1; i >= 0; i--) {
      if (!(await this.add(kind, titles[i]))) return titles.slice(0, i + 1);
    }
    return [];
  }

  async toggle(kind: ListKind, item: ListItem) {
    const done = !item.done;
    this.lists[kind] = this.lists[kind].map((x) => (x.id === item.id ? { ...x, done } : x));
    try {
      await this.freshToken();
      await this.source.setDone(kind, item, done);
    } catch (e) {
      this.lists[kind] = this.lists[kind].map((x) => (x.id === item.id ? { ...x, done: !done } : x));
      this.fail(e);
    }
  }

  /** Changes an item's wording, e.g. "milk" to "2 pints of milk". */
  async rename(kind: ListKind, item: ListItem, title: string) {
    title = title.trim();
    if (!title || title === item.title) return;
    const old = item.title;
    this.lists[kind] = this.lists[kind].map((x) => (x.id === item.id ? { ...x, title } : x));
    try {
      await this.freshToken();
      await this.source.rename(kind, item, title);
    } catch (e) {
      this.lists[kind] = this.lists[kind].map((x) => (x.id === item.id ? { ...x, title: old } : x));
      this.fail(e);
    }
  }

  async remove(kind: ListKind, item: ListItem) {
    const before = this.lists[kind];
    this.lists[kind] = before.filter((x) => x.id !== item.id);
    try {
      await this.freshToken();
      await this.source.remove(kind, item);
    } catch (e) {
      this.lists[kind] = before;
      this.fail(e);
    }
  }

  /** Adds an event to a Google calendar and shows it straight away. Returns an error message, or '' when it worked. */
  async addEvent(e: NewEvent): Promise<string> {
    e = { ...e, title: e.title.trim() };
    if (!e.title) return 'Give the event a name.';
    try {
      await this.freshToken();
      const ev = await this.source.addEvent(e);
      this.events = [...this.events, ev];
      this.settings.addTo = e.calendarId;
      this.saveSettings();
      return '';
    } catch (err) {
      if (err instanceof AuthExpired) {
        this.fail(err);
        return 'Google sign-in has expired. Reconnect and try again.';
      }
      return err instanceof Error ? err.message : String(err);
    }
  }

  /** Saves a pasted running plan for every signed-in screen, or removes it when empty. Returns an error message, or ''. */
  async saveRuns(text: string): Promise<string> {
    try {
      const weeks = parsePlan(text);
      await this.freshToken();
      await this.source.saveRuns(weeks);
      this.runs = weeks;
      return '';
    } catch (err) {
      if (err instanceof AuthExpired) {
        this.fail(err);
        return 'Google sign-in has expired. Reconnect and try again.';
      }
      return err instanceof Error ? err.message : String(err);
    }
  }

  /** Clears ticked items, like a shop that's been done. */
  async clearDone(kind: ListKind) {
    for (const item of this.lists[kind].filter((x) => x.done)) await this.remove(kind, item);
  }
}

export const hub = new Hub();
