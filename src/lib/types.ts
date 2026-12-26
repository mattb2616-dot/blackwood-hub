import type { RunWeek } from './runs';

export type ListKind = 'shop' | 'jobs';

export interface Person {
  /** For Google mode this is the calendar id; in sample mode a short key. */
  id: string;
  name: string;
  colour: string;
  show: boolean;
  /** True when this account can add events to the calendar (owner or "make changes" access). */
  canAdd?: boolean;
}

export interface CalEvent {
  id: string;
  title: string;
  start: Date;
  /** Exclusive end. For all-day events this is midnight after the last day. */
  end: Date;
  allDay: boolean;
  personId: string;
}

export interface ListItem {
  id: string;
  title: string;
  done: boolean;
}

/** A new event typed in on the dashboard. Dates and times are local, as shown on the form. */
export interface NewEvent {
  title: string;
  calendarId: string;
  /** "2026-12-17" */
  date: string;
  allDay: boolean;
  /** "09:30"; ignored for all-day events. */
  start: string;
  end: string;
}

/** Where the dashboard's data comes from: sample data or the family's Google account. */
export interface DataSource {
  readonly kind: 'sample' | 'google';
  people(): Promise<Person[]>;
  events(from: Date, to: Date, people: Person[]): Promise<CalEvent[]>;
  addEvent(e: NewEvent): Promise<CalEvent>;
  list(kind: ListKind): Promise<ListItem[]>;
  add(kind: ListKind, title: string): Promise<ListItem>;
  setDone(kind: ListKind, item: ListItem, done: boolean): Promise<void>;
  rename(kind: ListKind, item: ListItem, title: string): Promise<void>;
  remove(kind: ListKind, item: ListItem): Promise<void>;
  /** The running plan, or no weeks if there isn't one. */
  runs(): Promise<RunWeek[]>;
  /** Replaces the whole running plan. No weeks removes it. */
  saveRuns(weeks: RunWeek[]): Promise<void>;
  /** Saved copies of the Christmas dinner timer, normally one (see dinner.ts). */
  dinner(): Promise<string[]>;
  saveDinner(text: string): Promise<void>;
  /** Names the family for dinner notifications; null when there's no shared account. */
  dinnerHome(): Promise<string | null>;
  /** The family's locked Octopus login, or null if energy isn't set up (see energy.svelte.ts). */
  energyBox(): Promise<string | null>;
  /** Null removes it. */
  saveEnergyBox(box: string | null): Promise<void>;
}
