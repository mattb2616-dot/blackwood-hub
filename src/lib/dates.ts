import type { CalEvent, NewEvent } from './types';

export const DAY_MS = 86_400_000;

export function startOfDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

export function addDays(d: Date, n: number): Date {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}

/** Parses a Google all-day date ("2026-12-05") as local midnight, not UTC. */
export function localDate(ymd: string): Date {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** Events that touch the given local day, all-day events first, then by start time. */
export function eventsOnDay(events: CalEvent[], day: Date): CalEvent[] {
  const from = startOfDay(day).getTime();
  const to = addDays(startOfDay(day), 1).getTime();
  return events
    .filter((e) => e.start.getTime() < to && e.end.getTime() > from)
    .sort((a, b) => Number(b.allDay) - Number(a.allDay) || a.start.getTime() - b.start.getTime());
}

export function timeLabel(e: CalEvent, day: Date): string {
  if (e.allDay) return 'All day';
  if (e.start.getTime() < startOfDay(day).getTime()) return 'Ongoing';
  return e.start.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}

export function dayLabel(day: Date, today: Date): string {
  const diff = Math.round((startOfDay(day).getTime() - startOfDay(today).getTime()) / DAY_MS);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  return day.toLocaleDateString('en-GB', { weekday: 'long' });
}

/** "2026-12-17" for a local date. */
export function ymd(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Local start and end of a new event. An end at or before the start becomes one hour after it. */
export function newEventTimes(e: NewEvent): { start: Date; end: Date } {
  const day = localDate(e.date);
  if (e.allDay) return { start: day, end: addDays(day, 1) };
  const at = (hm: string) => {
    const [h, m] = hm.split(':').map(Number);
    const x = new Date(day);
    x.setHours(h, m, 0, 0);
    return x;
  };
  const start = at(e.start);
  let end = at(e.end || e.start);
  if (end.getTime() <= start.getTime()) end = new Date(start.getTime() + 3_600_000);
  return { start, end };
}

/** The start and end parts of a Google Calendar event for a new event. */
export function googleEventTimes(e: NewEvent, timeZone: string) {
  const { start, end } = newEventTimes(e);
  if (e.allDay) return { start: { date: ymd(start) }, end: { date: ymd(end) } };
  const hm = (d: Date) => d.toTimeString().slice(0, 5);
  return {
    start: { dateTime: `${ymd(start)}T${hm(start)}:00`, timeZone },
    end: { dateTime: `${ymd(end)}T${hm(end)}:00`, timeZone }
  };
}
