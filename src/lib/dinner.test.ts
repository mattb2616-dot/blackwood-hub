import { describe, expect, it } from 'vitest';
import { countdown, reminders, revision, DEFAULT_DISHES, dishPic, dueSteps, duration, makePlan, mergeStates, newState, parseDinnerVoice, readState, stateText, stepTitle, type DinnerState, type Dish } from './dinner';

const MIN = 60_000;
const T = new Date(2026, 11, 25, 9, 0).getTime();
const dishes: Dish[] = [
  { id: 'p', name: 'Roast potatoes', where: 'Oven 1', temp: 200, mins: 50, rest: 0 },
  { id: 't', name: 'Turkey', where: 'Oven 1', temp: 180, mins: 180, rest: 40 },
  { id: 's', name: 'Stuffing', where: 'Oven 2', temp: 200, mins: 30, rest: 0 }
];
const state = (marks: Record<string, number | null> = {}): DinnerState => ({
  dishes: { v: dishes, at: 1 },
  marks: Object.fromEntries(Object.entries(marks).map(([k, v]) => [k, { v, at: 1 }]))
});
const at = (s: DinnerState, key: string, now = T) => makePlan(s, now).steps.find((x) => x.key === key)!.at;

describe('makePlan', () => {
  it('shows the times as if you started now, in order', () => {
    const p = makePlan(state(), T);
    expect(p.started).toBe(false);
    expect(p.steps.map((s) => s.key)).toEqual(['t:in', 'p:in', 't:out', 's:in', 'p:out', 's:out']);
    expect(p.steps[0].at).toBe(T);
    expect(p.ready).toBe(T + 220 * MIN);
  });
  it('runs from the moment the first dish goes in', () => {
    const s = state({ 't:in': T });
    const later = T + 60 * MIN;
    expect(at(s, 't:out', later)).toBe(T + 180 * MIN);
    expect(at(s, 'p:in', later)).toBe(T + 170 * MIN);
    expect(at(s, 's:in', later)).toBe(T + 190 * MIN);
    expect(makePlan(s, later).ready).toBe(T + 220 * MIN);
  });
  it('moves a late dish’s own finish, and when dinner is ready', () => {
    const s = state({ 't:in': T, 'p:in': T + 180 * MIN });
    expect(at(s, 'p:out')).toBe(T + 230 * MIN);
    expect(at(s, 's:in')).toBe(T + 190 * MIN);
    expect(makePlan(s, T).ready).toBe(T + 230 * MIN);
  });
  it('points out dishes sharing one oven at another temperature', () => {
    const p = makePlan(state({ 't:in': T }), T);
    expect(p.steps.find((s) => s.key === 'p:in')!.clash.map((d) => d.id)).toEqual(['t']);
    expect(p.steps.find((s) => s.key === 's:in')!.clash).toEqual([]);
  });
  it('forgets a practice run from another day', () => {
    expect(makePlan(state({ 't:in': T }), T + 24 * 60 * MIN).started).toBe(false);
  });
  it('copes with no dishes', () => {
    expect(makePlan({ ...state(), dishes: { v: [], at: 1 } }, T).steps).toEqual([]);
  });
});

describe('dueSteps', () => {
  const due = (s: DinnerState, mins: number) => dueSteps(makePlan(s, T + mins * MIN), T + mins * MIN).map((x) => x.key);
  it('alerts at the right minute and not before', () => {
    const s = state({ 't:in': T });
    expect(due(s, 169.9)).toEqual([]);
    expect(due(s, 170)).toEqual(['p:in']);
    expect(due(s, 181)).toEqual(['p:in', 't:out']);
  });
  it('never asks for something to come out that hasn’t gone in', () => {
    expect(due(state({ 't:in': T, 't:out': T + 180 * MIN }), 225)).toEqual(['p:in', 's:in']);
  });
  it('stays quiet until the first dish is in', () => {
    expect(due(state(), 60)).toEqual([]);
  });
});

describe('the real dishes', () => {
  const s = newState();
  it('run in this order, counting back from eating', () => {
    const p = makePlan(s, T);
    expect(p.steps.map((x) => `${(x.at - p.ready!) / MIN} ${x.key}`)).toEqual([
      '-85 parboil:in', '-70 fat:in', '-70 pork:in', '-65 parboil:out', '-60 potatoes:in', '-45 sausagemeat:in', '-40 stuffing:in', '-40 pigs:in',
      '-25 sproutbake:in', '-10 pork:out', '-7 pigs:out', '-5 sausagemeat:out', '-5 stuffing:out', '-5 sproutbake:out', '-5 gravy:in',
      '0 potatoes:out', '0 gravy:out'
    ]);
    expect(p.steps.every((x) => !x.clash.length)).toBe(true);
  });
  it('say where, and both temperatures', () => {
    expect(stepTitle(makePlan(s, T).steps[2])).toBe('Put in oven 2: Pulled pork, 200°C (180°C fan)');
    expect(DEFAULT_DISHES.filter((d) => d.where === 'Hob').map((d) => d.id)).toEqual(['parboil', 'gravy']);
  });
  it.each([
    ['the potatoes are on', 'parboil:in'],
    ['the potatoes are in', 'potatoes:in'],
    ['the duck fat is in', 'fat:in'],
    ['the sprouts are in', 'sproutbake:in'],
    ['the pigs in blankets are in', 'pigs:in']
  ])('hears “%s”', (said, key) => expect(parseDinnerVoice(said, makePlan(s, T))?.key).toBe(key));
});

describe('sharing between screens', () => {
  it('keeps the newest of each change, whichever way round they merge', () => {
    const a = state({ 't:in': T });
    const b = state({ 'p:in': T + 5 });
    b.marks['t:in'] = { v: null, at: 2 };
    for (const m of [mergeStates(a, b), mergeStates(b, a)]) {
      expect(m.marks['t:in'].v).toBeNull();
      expect(m.marks['p:in'].v).toBe(T + 5);
    }
    expect(stateText(mergeStates(a, b))).toBe(stateText(mergeStates(b, a)));
  });
  it('reads back what it saves, and ignores rubbish', () => {
    const s = state({ 't:in': T });
    expect(readState(stateText(s))).toEqual(s);
    expect(readState('hello')).toEqual(newState());
  });
  it('swaps the old sprouts for the bake in a list edited in the app', () => {
    const s = state({ 't:in': T });
    s.dishes.v = [...dishes, { id: 'sprouts', name: 'Sprouts and lardons', where: 'Hob', temp: 0, mins: 15, rest: 5 }];
    const read = readState(stateText(s));
    expect(read.dishes.v.map((d) => d.id)).toEqual(['p', 't', 's', 'sproutbake']);
    expect(read.marks).toEqual(s.marks);
  });
  it('uses the app’s own dishes until someone changes them', () => {
    const old = newState();
    old.dishes = { v: dishes, at: 0 };
    expect(readState(stateText(old)).dishes).toEqual(newState().dishes);
  });
});

describe('parseDinnerVoice', () => {
  const p0 = makePlan(state(), T);
  const p1 = makePlan(state({ 't:in': T }), T);
  it.each([
    ['The turkey is in', 't:in'],
    ["Turkey's in the oven", 't:in'],
    ["It's in", 't:in'],
    ['the first thing has gone in', 't:in'],
    ['potatoes are in', 'p:in']
  ])('%s', (said, key) => expect(parseDinnerVoice(said, p0)?.key).toBe(key));
  it.each([
    ["it's out", 't:out'],
    ['The turkey is out of the oven', 't:out'],
    ["they're in", 'p:in']
  ])('once started: %s', (said, key) => expect(parseDinnerVoice(said, p1)?.key).toBe(key));
  it.each(['add milk to the shopping list', 'the trifle is in', 'potatoes are out', 'in', 'put bins out on the jobs list'])('leaves alone: %s', (said) =>
    expect(parseDinnerVoice(said, p1)).toBeNull()
  );
});

it('picks a drawing for each dish', () => {
  expect(DEFAULT_DISHES.map((d) => dishPic(d.name))).toEqual(['pot', 'fat', 'meat', 'potato', 'stuffing', 'stuffing', 'pig', 'sprout', 'gravy']);
  expect(dishPic('Trifle')).toBe('pudding');
});

it('counts down like a stopclock', () => {
  expect([754_000, 753_001, 0, -5000, 3_723_000].map(countdown)).toEqual(['12:34', '12:34', '00:00', '00:00', '1:02:03']);
});

describe('phone reminders', () => {
  const tags = (s: DinnerState) => reminders(makePlan(s, T)).map((r) => r.tag);
  it('are what the app would alert for', () => {
    expect(tags(state())).toEqual([]);
    expect(tags(state({ 't:in': T }))).toEqual(['p:in', 't:out', 's:in']);
    expect(tags(state({ 't:in': T, 'p:in': T }))).toEqual(['p:out', 't:out', 's:in']);
    expect(reminders(makePlan(state({ 't:in': T }), T))[0]).toMatchObject({ at: T + 170 * MIN, title: 'Put in oven 1: Roast potatoes, 200°C (180°C fan)' });
  });
  it('carry the time of the latest change', () => {
    const s = state({ 't:in': T });
    s.marks['t:in'].at = 99;
    expect(revision(s)).toBe(99);
    expect(revision(newState())).toBe(0);
  });
});

it('says how long', () => {
  expect([0, 1000, 60 * MIN, 125 * MIN].map(duration)).toEqual(['0 min', '1 min', '1 hr', '2 hr 5 min']);
});
