import { describe, expect, it } from 'vitest';
import { parsePlan, weekFor, weekToTask } from './runs';

const PLAN = `2027-03-01 | Week 1 | 20 mi
Mon | Workout | 1 mi WU; 3 × 5 min; 1 mi CD
Sun | Long | 8 mi easy
Note | A made-up plan

2027-03-08 | Race week
Sun | Race | 5k`;

describe('parsePlan', () => {
  it('reads weeks, days and notes', () => {
    const [a, b] = parsePlan(PLAN);
    expect(a).toEqual({
      start: '2027-03-01',
      label: 'Week 1',
      target: '20 mi',
      note: 'A made-up plan',
      days: [
        { day: 0, kind: 'Workout', text: '1 mi WU; 3 × 5 min; 1 mi CD' },
        { day: 6, kind: 'Long', text: '8 mi easy' }
      ]
    });
    expect(b).toMatchObject({ label: 'Race week', target: '', days: [{ day: 6, kind: 'Race', text: '5k' }] });
  });

  it('survives the trip through Google Tasks', () => {
    const weeks = parsePlan(PLAN);
    const back = weeks.map(weekToTask).map((t) => parsePlan(`${t.title}\n${t.notes}`)[0]);
    expect(back).toEqual(weeks);
  });

  it('says which line is wrong', () => {
    expect(() => parsePlan('2027-03-02 | Week 1')).toThrow('Line 1');
    expect(() => parsePlan('2027-03-01\nMonday run')).toThrow('Line 2');
    expect(() => parsePlan('Mon | Easy | 5 mi')).toThrow('before the first week');
    expect(() => parsePlan('2027-03-01\n2027-03-01')).toThrow('repeats');
  });
});

describe('weekFor', () => {
  it('runs Monday to Sunday', () => {
    const weeks = parsePlan(PLAN);
    expect(weekFor(weeks, new Date(2027, 2, 1, 0, 5))?.label).toBe('Week 1');
    expect(weekFor(weeks, new Date(2027, 2, 7, 23, 50))?.label).toBe('Week 1');
    expect(weekFor(weeks, new Date(2027, 2, 8))?.label).toBe('Race week');
    expect(weekFor(weeks, new Date(2027, 2, 15))).toBeUndefined();
  });
});
