/*
 * Bin collections, read from the family's calendar. Renfrewshire Council's own calendar download names them
 * "Grey bin collection", "Blue bin collection" and so on, so importing that file is all the setup there is.
 */
import { startOfDay } from './dates';
import type { CalEvent } from './types';

export const BIN_COLOURS = ['grey', 'blue', 'green', 'brown'] as const;
export type BinColour = (typeof BIN_COLOURS)[number];

export interface BinDay {
  /** Local midnight of the collection day. */
  day: Date;
  bins: BinColour[];
}

/** The bins an event is about: none unless it names both a colour and a collection (or "bin day"). */
export function binsIn(title: string): BinColour[] {
  if (!/\bbins?\b.*\b(collections?|day)\b/i.test(title)) return [];
  return BIN_COLOURS.filter((c) => new RegExp(`\\b${c}\\b`, 'i').test(title));
}

/** Collections that aren't over yet, soonest first. Bins collected on the same day are shown together. */
export function binDays(events: CalEvent[], now: Date): BinDay[] {
  const days = new Map<number, Set<BinColour>>();
  for (const e of events) {
    if (e.end.getTime() <= now.getTime()) continue;
    const day = startOfDay(e.start).getTime();
    for (const c of binsIn(e.title)) days.set(day, (days.get(day) ?? new Set()).add(c));
  }
  return [...days].sort(([a], [b]) => a - b).map(([t, bins]) => ({ day: new Date(t), bins: BIN_COLOURS.filter((c) => bins.has(c)) }));
}

/** "Grey bin", "Blue and brown bins". */
export function binNames(bins: BinColour[]): string {
  const s = `${bins.join(' and ')} bin${bins.length > 1 ? 's' : ''}`;
  return s[0].toUpperCase() + s.slice(1);
}
