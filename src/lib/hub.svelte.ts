import { addDays, startOfDay } from './dates';
import { AuthExpired, CLIENT_ID, GoogleSource, savedToken, signIn, signOut } from './google';
import { SampleSource } from './sample';
import type { CalEvent, DataSource, ListItem, ListKind, Person } from './types';

export type Layout = 'planner' | 'kitchen' | 'calm';
export type View = 'auto' | 'wall' | 'phone';

interface Settings {
  layout: Layout;
  view: View;
  /** Per-person tweaks, keyed by person id (calendar id in Google mode). */
  people: Record<string, Partial<Pick<Person, 'name' | 'colour' | 'show'>>>;
  connected: boolean;
}

const SETTINGS_KEY = 'bh-settings';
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
  status = $state<'idle' | 'loading' | 'error' | 'expired'>('idle');
  message = $state('');
  updated = $state<Date | null>(null);
  readonly canConnect = !!CLIENT_ID;
  private timer: ReturnType<typeof setInterval> | undefined;

  people = $derived(
    this.rawPeople.map((p) => ({ ...p, ...this.settings.people[p.id] }))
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
    const tok = savedToken();
    if (this.settings.connected && tok) this.source = new GoogleSource(tok.token);
    else if (this.settings.connected) this.status = 'expired';
    await this.refresh();
    clearInterval(this.timer);
    this.timer = setInterval(() => document.visibilityState === 'visible' && this.refresh(), REFRESH_MS);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && this.updated && Date.now() - this.updated.getTime() > 60_000) this.refresh();
    });
  }

  async refresh() {
    if (this.status === 'expired') return;
    this.status = 'loading';
    try {
      const people = await this.source.people();
      this.rawPeople = people;
      const from = startOfDay(new Date());
      const [events, shop, jobs] = await Promise.all([
        this.source.events(from, addDays(from, 7), this.people),
        this.source.list('shop'),
        this.source.list('jobs')
      ]);
      this.events = events;
      this.lists = { shop, jobs };
      this.updated = new Date();
      this.status = 'idle';
      this.message = '';
    } catch (e) {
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

  async add(kind: ListKind, title: string) {
    title = title.trim();
    if (!title) return;
    const temp: ListItem = { id: `tmp-${Date.now()}`, title, done: false };
    this.lists[kind] = [temp, ...this.lists[kind]];
    try {
      const real = await this.source.add(kind, title);
      this.lists[kind] = this.lists[kind].map((x) => (x.id === temp.id ? real : x));
    } catch (e) {
      this.lists[kind] = this.lists[kind].filter((x) => x.id !== temp.id);
      this.fail(e);
    }
  }

  async toggle(kind: ListKind, item: ListItem) {
    const done = !item.done;
    this.lists[kind] = this.lists[kind].map((x) => (x.id === item.id ? { ...x, done } : x));
    try {
      await this.source.setDone(kind, item, done);
    } catch (e) {
      this.lists[kind] = this.lists[kind].map((x) => (x.id === item.id ? { ...x, done: !done } : x));
      this.fail(e);
    }
  }

  async remove(kind: ListKind, item: ListItem) {
    const before = this.lists[kind];
    this.lists[kind] = before.filter((x) => x.id !== item.id);
    try {
      await this.source.remove(kind, item);
    } catch (e) {
      this.lists[kind] = before;
      this.fail(e);
    }
  }

  /** Clears ticked items, like a shop that's been done. */
  async clearDone(kind: ListKind) {
    for (const item of this.lists[kind].filter((x) => x.done)) await this.remove(kind, item);
  }
}

export const hub = new Hub();
