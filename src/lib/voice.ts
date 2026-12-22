import type { ListKind } from './types';

export interface VoiceCommand {
  list: ListKind;
  title: string;
}

const JOBS = /\b(to ?-?dos?|jobs?|tasks?|chores?)\b/;

/**
 * Turns a spoken phrase into a list item.
 * "Add milk to the shopping list" -> { list: 'shop', title: 'Milk' }
 * "Put book the MOT on the jobs list" -> { list: 'jobs', title: 'Book the MOT' }
 */
export function parseVoice(text: string): VoiceCommand | null {
  let t = text.toLowerCase().replace(/[.?!,]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!t) return null;
  t = t.replace(/^(hey |ok |okay )?(please )?(can you |could you )?(add|put|remember)( some| an?)? /, '');
  const tail = /(^|\s+)(to|on|onto)\s+(the|my|our)?\s*(shopping|to ?-?dos?|jobs?|tasks?|chores?)?\s*(list)?\s*(please)?$/;
  const m = t.match(tail);
  const list: ListKind = m && JOBS.test(m[0]) ? 'jobs' : 'shop';
  t = t.replace(tail, '').trim();
  if (!t) return null;
  return { list, title: t[0].toUpperCase() + t.slice(1) };
}
