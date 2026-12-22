import { afterEach, describe, expect, it, vi } from 'vitest';
import { handleAlexa, spokenList, tidyItem } from './alexa';

const SKILL = 'amzn1.ask.skill.test';
const NOW = Date.parse('2026-12-07T17:00:00Z');
const req = (request: { type: string; intent?: { name: string; slots?: Record<string, { value?: string }> } }, token: string | undefined = 'tok', skill = SKILL) => ({
  context: { System: { application: { applicationId: skill }, user: { accessToken: token } } },
  request: { timestamp: '2026-12-07T17:00:30Z', ...request }
});
const intent = (name: string, item?: string) => ({ type: 'IntentRequest', intent: { name, slots: (item ? { item: { value: item } } : {}) as Record<string, { value?: string }> } });
const speech = (r: { json: object }) => (r.json as { response: { outputSpeech?: { text: string } } }).response.outputSpeech?.text;

afterEach(() => vi.unstubAllGlobals());

function fakeTasks(lists: { id: string; title: string }[], items: { title: string; status: string }[] = []) {
  const calls: { url: string; method: string; body?: string }[] = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit = {}) => {
    calls.push({ url, method: init.method ?? 'GET', body: init.body as string | undefined });
    if (url.includes('/users/@me/lists') && (init.method ?? 'GET') === 'GET') return Response.json({ items: lists });
    if (url.includes('/users/@me/lists')) return Response.json({ id: 'new-list' });
    if ((init.method ?? 'GET') === 'GET') return Response.json({ items });
    return Response.json({ id: 't1' });
  }));
  return calls;
}

describe('tidyItem', () => {
  it('cleans up what Alexa heard', () => {
    expect(tidyItem('milk please')).toBe('Milk');
    expect(tidyItem('  oat   milk ')).toBe('Oat milk');
    expect(tidyItem('eggs to the shopping list')).toBe('Eggs');
  });
});

describe('spokenList', () => {
  it('joins with commas and "and"', () => {
    expect(spokenList(['Milk'])).toBe('Milk');
    expect(spokenList(['Milk', 'Bread', 'Eggs'])).toBe('Milk, Bread and Eggs');
  });
});

describe('handleAlexa', () => {
  const env = { ALEXA_SKILL_ID: SKILL };

  it('refuses other skills and an unset skill ID', async () => {
    expect((await handleAlexa(req(intent('AddShoppingIntent', 'milk'), 'tok', 'other'), env, NOW)).status).toBe(403);
    expect((await handleAlexa(req(intent('AddShoppingIntent', 'milk')), {}, NOW)).status).toBe(403);
  });

  it('refuses old requests', async () => {
    expect((await handleAlexa(req(intent('AddShoppingIntent', 'milk')), env, NOW + 10 * 60_000)).status).toBe(400);
  });

  it('adds to the shopping list', async () => {
    const calls = fakeTasks([{ id: 'L1', title: 'Shopping' }, { id: 'L2', title: 'Jobs' }]);
    const r = await handleAlexa(req(intent('AddShoppingIntent', 'milk')), env, NOW);
    expect(speech(r)).toBe('Added milk to the shopping list.');
    const post = calls.find((c) => c.method === 'POST')!;
    expect(post.url).toContain('/lists/L1/tasks');
    expect(JSON.parse(post.body!)).toEqual({ title: 'Milk' });
  });

  it('adds to the to-do list, making the list if needed', async () => {
    const calls = fakeTasks([{ id: 'L1', title: 'Shopping' }]);
    const r = await handleAlexa(req(intent('AddJobIntent', 'fix the gate')), env, NOW);
    expect(speech(r)).toBe('Added fix the gate to the to-do list.');
    expect(calls.some((c) => c.url.endsWith('/lists/new-list/tasks') && c.method === 'POST')).toBe(true);
  });

  it('reads the list', async () => {
    fakeTasks([{ id: 'L1', title: 'Shopping' }], [{ title: 'Milk', status: 'needsAction' }, { title: 'Bread', status: 'needsAction' }]);
    expect(speech(await handleAlexa(req(intent('ReadShoppingIntent')), env, NOW))).toBe('On the shopping list: Milk and Bread.');
  });

  it('asks to link the account when there is no token', async () => {
    const r = await handleAlexa(req(intent('AddShoppingIntent', 'milk'), undefined), env, NOW);
    expect(speech(r)).toContain('link');
    expect(JSON.stringify(r.json)).toContain('LinkAccount');
  });
});
