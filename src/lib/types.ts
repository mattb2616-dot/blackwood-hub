export type ListKind = 'shop' | 'jobs';

export interface Person {
  /** For Google mode this is the calendar id; in sample mode a short key. */
  id: string;
  name: string;
  colour: string;
  show: boolean;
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

/** Where the dashboard's data comes from: sample data or the family's Google account. */
export interface DataSource {
  readonly kind: 'sample' | 'google';
  people(): Promise<Person[]>;
  events(from: Date, to: Date, people: Person[]): Promise<CalEvent[]>;
  list(kind: ListKind): Promise<ListItem[]>;
  add(kind: ListKind, title: string): Promise<ListItem>;
  setDone(kind: ListKind, item: ListItem, done: boolean): Promise<void>;
  rename(kind: ListKind, item: ListItem, title: string): Promise<void>;
  remove(kind: ListKind, item: ListItem): Promise<void>;
}
