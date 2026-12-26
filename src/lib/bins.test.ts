import { describe, expect, it } from 'vitest';
import { binDays, binNames, binsIn } from './bins';
import type { CalEvent } from './types';

/** A collection the way the council's calendar file has it: 7am to 7pm. */
const bin = (title: string, month: number, day: number): CalEvent => ({
  id: `${title}${day}`,
  title,
  start: new Date(2027, month, day, 7),
  end: new Date(2027, month, day, 19),
  allDay: false,
  personId: 'p'
});

describe('binsIn', () => {
  it('reads the colours of a collection', () => {
    expect(binsIn('Grey bin collection')).toEqual(['grey']);
    expect(binsIn('Brown and blue bin day')).toEqual(['blue', 'brown']);
  });
  it('ignores other events', () => {
    expect(binsIn('Buy a green bin')).toEqual([]);
    expect(binsIn('Robin collection from Green Street')).toEqual([]);
    expect(binsIn('Bin day')).toEqual([]);
  });
});

describe('binDays', () => {
  const events = [bin('Grey bin collection', 0, 5), bin('Green bin collection', 0, 3), bin('Brown bin collection', 0, 5)];
  it('sorts by day and joins bins collected together', () => {
    expect(binDays(events, new Date(2027, 0, 1)).map((d) => [d.day.getDate(), d.bins])).toEqual([
      [3, ['green']],
      [5, ['grey', 'brown']]
    ]);
  });
  it('keeps today until the collection is over', () => {
    expect(binDays(events, new Date(2027, 0, 3, 18))[0].bins).toEqual(['green']);
    expect(binDays(events, new Date(2027, 0, 3, 19))[0].bins).toEqual(['grey', 'brown']);
  });
});

it('names bins', () => {
  expect(binNames(['green'])).toBe('Green bin');
  expect(binNames(['grey', 'brown'])).toBe('Grey and brown bins');
});
