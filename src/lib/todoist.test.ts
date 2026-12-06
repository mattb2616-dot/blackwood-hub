import { describe, expect, it } from 'vitest';
import { byDue, dueLabel } from './todoist.svelte';

const now = new Date(2026, 11, 6, 21, 0); // Sun 6 Dec 2026, evening

describe('dueLabel', () => {
  it('names nearby days', () => {
    expect(dueLabel('2026-12-05', now)).toBe('Overdue');
    expect(dueLabel('2026-12-06', now)).toBe('Today');
    expect(dueLabel('2026-12-07T09:00:00', now)).toBe('Tomorrow');
    expect(dueLabel('2026-12-10', now)).toBe('Thu 10');
    expect(dueLabel(null, now)).toBeNull();
  });
});

describe('byDue', () => {
  it('puts ticked last, then sorts by date with undated at the end', () => {
    const t = (id: string, due: string | null, done = false) => ({ id, content: id, due, done });
    const sorted = [t('c', null), t('b', '2026-12-08'), t('done', '2026-12-01', true), t('a', '2026-12-05')].sort(byDue);
    expect(sorted.map((x) => x.id)).toEqual(['a', 'b', 'c', 'done']);
  });
});
