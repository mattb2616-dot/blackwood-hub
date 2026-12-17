import { describe, expect, it } from 'vitest';
import { eventsOnDay, googleEventTimes, localDate, newEventTimes, timeLabel } from './dates';
import type { CalEvent } from './types';

const ev = (id: string, start: Date, end: Date, allDay = false): CalEvent => ({ id, title: id, start, end, allDay, personId: 'p' });

describe('eventsOnDay', () => {
  const day = new Date(2026, 11, 5);
  it('puts all-day events first and sorts the rest by time', () => {
    const list = eventsOnDay(
      [
        ev('late', new Date(2026, 11, 5, 19), new Date(2026, 11, 5, 20)),
        ev('early', new Date(2026, 11, 5, 8), new Date(2026, 11, 5, 9)),
        ev('bins', localDate('2026-12-05'), localDate('2026-12-06'), true)
      ],
      day
    );
    expect(list.map((e) => e.id)).toEqual(['bins', 'early', 'late']);
  });
  it('excludes an all-day event that ended the night before', () => {
    expect(eventsOnDay([ev('x', localDate('2026-12-04'), localDate('2026-12-05'), true)], day)).toEqual([]);
  });
  it('includes and labels an event that started yesterday', () => {
    const e = ev('trip', new Date(2026, 11, 4, 18), new Date(2026, 11, 5, 10));
    expect(eventsOnDay([e], day)).toHaveLength(1);
    expect(timeLabel(e, day)).toBe('Ongoing');
  });
});

describe('new events', () => {
  const base = { title: 'Swim', calendarId: 'c', date: '2026-12-17', allDay: false, start: '16:30', end: '17:15' };
  it('sends local times with the time zone', () => {
    expect(googleEventTimes(base, 'Europe/London')).toEqual({
      start: { dateTime: '2026-12-17T16:30:00', timeZone: 'Europe/London' },
      end: { dateTime: '2026-12-17T17:15:00', timeZone: 'Europe/London' }
    });
  });
  it('makes all-day events end the next day', () => {
    expect(googleEventTimes({ ...base, allDay: true, date: '2026-12-31' }, 'Europe/London')).toEqual({
      start: { date: '2026-12-31' },
      end: { date: '2027-01-01' }
    });
  });
  it('turns an end before the start into an hour-long event', () => {
    const { start, end } = newEventTimes({ ...base, end: '09:00' });
    expect(end.getTime() - start.getTime()).toBe(3_600_000);
  });
});
