import { randomId } from './id';
import { addDays, newEventTimes, startOfDay } from './dates';
import type { RunWeek } from './runs';
import type { CalEvent, DataSource, ListItem, ListKind, NewEvent, Person } from './types';

const KEY = 'bh-sample-lists';

const PEOPLE: Person[] = [
  { id: 'matt', name: 'Matt', colour: '#e8453c', show: true, canAdd: true },
  { id: 'partner', name: 'Partner', colour: '#2f6fdb', show: true, canAdd: true },
  { id: 'kids', name: 'Kids', colour: '#d99a00', show: true, canAdd: true },
  { id: 'family', name: 'Family', colour: '#2a9d6f', show: true, canAdd: true }
];

// [day offset, "HH:MM" or "all", title, person]
const EVENTS: [number, string, string, string][] = [
  [0, '08:15', 'School run', 'family'],
  [0, '10:00', 'Dentist', 'partner'],
  [0, '16:30', 'Swimming lessons', 'kids'],
  [0, '19:00', 'Five-a-side', 'matt'],
  [1, '09:30', 'Parkrun', 'matt'],
  [1, '13:00', "Lunch at Nan's", 'family'],
  [2, 'all', 'Bin day', 'family'],
  [2, '18:00', 'Football practice', 'kids'],
  [3, '12:30', 'Work lunch', 'partner'],
  [3, '19:30', 'Book club', 'partner'],
  [4, '15:15', 'Parents evening', 'family'],
  [5, '17:00', 'Brownies', 'kids'],
  [6, '10:00', 'Car MOT', 'matt'],
  [6, '14:00', 'Birthday party', 'kids']
];

const START_LISTS: Record<ListKind, ListItem[]> = {
  shop: ['Milk', 'Bread', 'Bananas', 'Washing up liquid', 'Cheddar'].map((t, i) => ({ id: `s${i}`, title: t, done: i === 2 })),
  jobs: ['Book car MOT', 'Sign school trip form', 'Tidy bedrooms', 'Put the bins out'].map((t, i) => ({ id: `j${i}`, title: t, done: i === 3 }))
};

function read(): Record<ListKind, ListItem[]> {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    /* storage unavailable: fall through to the starting lists */
  }
  return structuredClone(START_LISTS);
}

function write(lists: Record<ListKind, ListItem[]>) {
  try {
    localStorage.setItem(KEY, JSON.stringify(lists));
  } catch {
    /* ignore */
  }
}

/** Believable demo data so the app is useful before Google is connected. Lists persist on this device only. */
export class SampleSource implements DataSource {
  readonly kind = 'sample' as const;
  private lists = read();
  /** Events added on this screen; kept until the page reloads. */
  private added: CalEvent[] = [];
  /** A running plan added without Google; also kept only until the page reloads. */
  private plan: RunWeek[] = [];

  async people() {
    return structuredClone(PEOPLE);
  }

  async addEvent(e: NewEvent): Promise<CalEvent> {
    const ev = { id: randomId(), title: e.title, allDay: e.allDay, personId: e.calendarId, ...newEventTimes(e) };
    this.added.push(ev);
    return ev;
  }

  async events(): Promise<CalEvent[]> {
    const today = startOfDay(new Date());
    return [...this.added, ...EVENTS.map(([offset, time, title, personId], i) => {
      const day = addDays(today, offset);
      if (time === 'all') return { id: `e${i}`, title, personId, allDay: true, start: day, end: addDays(day, 1) };
      const [h, m] = time.split(':').map(Number);
      const start = new Date(day);
      start.setHours(h, m);
      return { id: `e${i}`, title, personId, allDay: false, start, end: new Date(start.getTime() + 3_600_000) };
    })];
  }

  async runs() {
    return this.plan;
  }

  async saveRuns(weeks: RunWeek[]) {
    this.plan = weeks;
  }

  /** Without Google the dinner timer is only kept on this screen, by dinner.svelte.ts. */
  async dinner() {
    return [];
  }

  async saveDinner() {}

  async dinnerHome() {
    return null;
  }

  /** Energy needs a signed-in family account. */
  async energyBox() {
    return null;
  }

  async saveEnergyBox() {}

  async list(kind: ListKind) {
    return structuredClone(this.lists[kind]);
  }

  async add(kind: ListKind, title: string) {
    const item = { id: randomId(), title, done: false };
    this.lists[kind].unshift(item);
    write(this.lists);
    return item;
  }

  async setDone(kind: ListKind, item: ListItem, done: boolean) {
    const found = this.lists[kind].find((x) => x.id === item.id);
    if (found) found.done = done;
    write(this.lists);
  }

  async rename(kind: ListKind, item: ListItem, title: string) {
    const found = this.lists[kind].find((x) => x.id === item.id);
    if (found) found.title = title;
    write(this.lists);
  }

  async remove(kind: ListKind, item: ListItem) {
    this.lists[kind] = this.lists[kind].filter((x) => x.id !== item.id);
    write(this.lists);
  }
}
