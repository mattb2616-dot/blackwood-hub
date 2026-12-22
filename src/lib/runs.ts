/*
 * The running plan. It lives in the family Google account, in a Google Tasks list with one task per week,
 * so every signed-in screen shows it and it never appears in this (public) repo.
 * The task's title is the week line and its notes are the day lines, in the format below:
 *
 *   2026-12-21 | Week 2 | 63 mi
 *   Mon | Workout | 2 mi WU; 6.2 mi steady; 2 mi CD
 *   Tue | Easy | 7.5–9.5 mi easy
 *   Note | Swapped for Christmas
 */
import { addDays, localDate, startOfDay, ymd } from './dates';

export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export interface RunDay {
  /** 0 is Monday. */
  day: number;
  kind: string;
  text: string;
}

export interface RunWeek {
  /** The Monday, "2026-12-21". */
  start: string;
  label: string;
  target: string;
  note: string;
  days: RunDay[];
}

const WEEK = /^(\d{4}-\d{2}-\d{2})\s*(?:\|(.*))?$/;

/** Reads a pasted plan. Throws a message for the person if a line makes no sense, so nothing is dropped silently. */
export function parsePlan(text: string): RunWeek[] {
  const weeks: RunWeek[] = [];
  text.split(/\r?\n/).forEach((raw, i) => {
    const line = raw.trim();
    if (!line) return;
    const bad = (why: string) => new Error(`Line ${i + 1} of the plan ${why}: “${line.slice(0, 40)}”`);
    const head = WEEK.exec(line);
    if (head) {
      const start = localDate(head[1]);
      if (ymd(start) !== head[1] || start.getDay() !== 1) throw bad('should start with the date of a Monday');
      if (weeks.some((w) => w.start === head[1])) throw bad('repeats a week');
      const [label = '', target = ''] = (head[2] ?? '').split('|').map((x) => x.trim());
      weeks.push({ start: head[1], label, target, note: '', days: [] });
      return;
    }
    const week = weeks[weeks.length - 1];
    if (!week) throw bad('comes before the first week');
    const [first, ...rest] = line.split('|').map((x) => x.trim());
    if (first === 'Note') {
      week.note = rest.join(' | ');
      return;
    }
    const day = DAYS.indexOf(first);
    if (day < 0 || rest.length < 2) throw bad('isn’t a day of the plan');
    week.days.push({ day, kind: rest[0], text: rest.slice(1).join(' | ') });
  });
  return weeks;
}

/** One week as the title and notes of a Google task. parsePlan reads them back when joined with a new line. */
export function weekToTask(w: RunWeek): { title: string; notes: string } {
  return {
    title: [w.start, w.label, w.target].join(' | '),
    notes: [...w.days.map((d) => `${DAYS[d.day]} | ${d.kind} | ${d.text}`), ...(w.note ? [`Note | ${w.note}`] : [])].join('\n')
  };
}

/** Monday to Sunday: the plan's week that contains the given day. */
export function weekFor(weeks: RunWeek[], now: Date): RunWeek | undefined {
  const today = startOfDay(now);
  const monday = ymd(addDays(today, -((today.getDay() + 6) % 7)));
  return weeks.find((w) => w.start === monday);
}
