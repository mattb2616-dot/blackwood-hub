import { describe, expect, it } from 'vitest';
import { changeText, dayCost, fuelNote, lastWeek, meterLines, weekChange, type Energy, type EnergyDay } from './energy.svelte';

const day = (i: number, e: number | null, g: number | null = null): EnergyDay => ({
  date: `2026-12-${String(i).padStart(2, '0')}`,
  electricity: e === null ? null : { kwh: e / 25, pence: e },
  gas: g === null ? null : { kwh: g / 6, pence: g }
});
const run = (from: number, to: number, f: (i: number) => EnergyDay) => Array.from({ length: to - from + 1 }, (_, i) => f(from + i));

describe('energy tile sums', () => {
  it('adds the fuels that are there', () => {
    expect(dayCost(day(1, 200, 150))).toBe(350);
    expect(dayCost(day(1, 200))).toBe(200);
    expect(dayCost(day(1, null))).toBeNull();
  });

  it('ends the week at the newest day with a cost', () => {
    const w = lastWeek([...run(8, 24, (i) => day(i, 100)), day(25, null)]);
    expect([w.length, w[0].date, w[6].date]).toEqual([7, '2026-12-18', '2026-12-24']);
    expect(lastWeek([day(25, null)])).toEqual([]);
  });

  it('leaves new gas out of the comparison', () => {
    const c = weekChange(run(12, 25, (i) => day(i, i > 18 ? 110 : 100, i > 20 ? 300 : null)))!;
    expect(c).toEqual({ now: 770, before: 700, fuels: ['electricity'] });
    expect(changeText(c)).toBe('▲ Up £0.70, 10% on the week before (electricity only)');
  });

  it('does not compare when a day is missing', () => {
    expect(weekChange(run(12, 25, (i) => day(i, i === 15 ? null : 100)))).toBeNull();
    expect(weekChange(run(20, 25, (i) => day(i, 100)))).toBeNull();
  });

  it('says where gas has got to', () => {
    const e = (gas: Energy['gas']): Energy => ({ days: [], electricity: { meter: true, latest: null, meters: [] }, gas });
    expect(fuelNote('gas', e({ meter: false, latest: null, meters: [] }))).toContain('no meter on this Octopus account');
    expect(fuelNote('gas', e({ meter: true, latest: null, meters: [] }))).toContain('no half-hourly readings');
    expect(fuelNote('gas', e({ meter: true, latest: '2026-12-25', meters: [] }))).toContain('Friday 25 December');
  });

  it('says when readings have stopped, and lists each meter', () => {
    const e: Energy = {
      days: [day(25, 100)],
      electricity: { meter: true, latest: '2026-12-25', meters: [] },
      gas: { meter: true, latest: '2026-12-13', meters: [{ ending: '0001', latest: '2026-12-13' }, { ending: '0002', latest: null }] }
    };
    expect(fuelNote('gas', e)).toBe('Gas: no new readings since Sunday 13 December.');
    expect(fuelNote('electricity', e)).toContain('readings are arriving');
    expect(meterLines('gas', e)).toEqual(['Gas meter ending 0001: last reading Sunday 13 December', 'Gas meter ending 0002: no readings in the last two weeks']);
  });
});
