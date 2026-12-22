/*
 * The private "Blackwood Hub" Alexa skill.
 *   "Alexa, ask Blackwood Hub to add milk to the shopping list"
 *   "Alexa, ask Blackwood Hub to add fix the gate to the to-do list"
 *   "Alexa, ask Blackwood Hub what's on the shopping list"
 * Alexa account linking signs in to Google (the shared Gmail) and sends its token with each request,
 * so this service still stores nothing. Items go into the same Google Tasks lists the app shows.
 */

export type ListKind = 'shop' | 'jobs';
const LIST_NAMES: Record<ListKind, string> = { shop: 'Shopping', jobs: 'Jobs' };
const SPOKEN: Record<ListKind, string> = { shop: 'the shopping list', jobs: 'the to-do list' };

interface AlexaRequest {
  context?: { System?: { application?: { applicationId?: string }; user?: { accessToken?: string } } };
  session?: { application?: { applicationId?: string }; user?: { accessToken?: string } };
  request: {
    type: string;
    timestamp?: string;
    intent?: { name: string; slots?: Record<string, { value?: string }> };
  };
}

export interface AlexaEnv {
  ALEXA_SKILL_ID?: string;
}

const INTENTS: Record<string, { kind: ListKind; read: boolean }> = {
  AddShoppingIntent: { kind: 'shop', read: false },
  AddJobIntent: { kind: 'jobs', read: false },
  ReadShoppingIntent: { kind: 'shop', read: true },
  ReadJobsIntent: { kind: 'jobs', read: true }
};

function say(text: string, end = true, extra: object = {}) {
  return { version: '1.0', response: { outputSpeech: { type: 'PlainText', text }, shouldEndSession: end, ...extra } };
}

/** "milk please" -> "Milk"; drops a trailing "please" and stray list words Alexa sometimes keeps. */
export function tidyItem(raw: string): string {
  let s = raw.trim().replace(/\s+/g, ' ');
  s = s.replace(/\s+(please|thanks|thank you)$/i, '');
  s = s.replace(/\s+(to|on|onto)\s+(the|my|our)\s+(shopping|jobs?|to ?-?dos?)(\s+list)?$/i, '');
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}

/** Joins words the way people say them: "milk, bread and eggs". */
export function spokenList(items: string[]): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;
}

async function tasks<T>(token: string, path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`https://tasks.googleapis.com/tasks/v1${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...init.headers }
  });
  if (res.status === 401) throw new Unlinked();
  if (!res.ok) throw new Error(`Google Tasks ${res.status}`);
  return res.json() as Promise<T>;
}

class Unlinked extends Error {}

async function listId(token: string, kind: ListKind): Promise<string> {
  const r = await tasks<{ items?: { id: string; title: string }[] }>(token, '/users/@me/lists?maxResults=100');
  const found = r.items?.find((l) => l.title.toLowerCase() === LIST_NAMES[kind].toLowerCase());
  if (found) return found.id;
  const made = await tasks<{ id: string }>(token, '/users/@me/lists', { method: 'POST', body: JSON.stringify({ title: LIST_NAMES[kind] }) });
  return made.id;
}

export async function handleAlexa(body: AlexaRequest, env: AlexaEnv, now = Date.now()): Promise<{ status: number; json: object }> {
  const appId = body.context?.System?.application?.applicationId ?? body.session?.application?.applicationId;
  if (!env.ALEXA_SKILL_ID || appId !== env.ALEXA_SKILL_ID) return { status: 403, json: { error: 'wrong_skill' } };
  const ts = Date.parse(body.request.timestamp ?? '');
  if (!Number.isFinite(ts) || Math.abs(now - ts) > 150_000) return { status: 400, json: { error: 'stale_request' } };

  const r = body.request;
  if (r.type === 'SessionEndedRequest') return { status: 200, json: { version: '1.0', response: {} } };
  if (r.type === 'LaunchRequest')
    return { status: 200, json: say('Blackwood Hub. What should I add? For example, add milk to the shopping list.', false) };
  if (r.type !== 'IntentRequest' || !r.intent) return { status: 200, json: say('Sorry, I didn’t catch that.') };

  const name = r.intent.name;
  if (name === 'AMAZON.HelpIntent')
    return { status: 200, json: say('Say, add milk to the shopping list, or add fix the gate to the to-do list. You can also ask what’s on the shopping list.', false) };
  if (name === 'AMAZON.StopIntent' || name === 'AMAZON.CancelIntent' || name === 'AMAZON.NavigateHomeIntent')
    return { status: 200, json: say('OK.') };
  const what = INTENTS[name];
  if (!what) return { status: 200, json: say('Sorry, I can only add to the shopping list or the to-do list. Try, add milk to the shopping list.') };

  const token = body.context?.System?.user?.accessToken ?? body.session?.user?.accessToken;
  if (!token) return { status: 200, json: say('Please link Blackwood Hub to your Google account in the Alexa app first.', true, { card: { type: 'LinkAccount' } }) };

  try {
    const id = await listId(token, what.kind);
    if (what.read) {
      const t = await tasks<{ items?: { title: string; status: string }[] }>(token, `/lists/${id}/tasks?showCompleted=false&maxResults=100`);
      const open = (t.items ?? []).map((x) => x.title.trim()).filter(Boolean);
      if (!open.length) return { status: 200, json: say(`There’s nothing on ${SPOKEN[what.kind]}.`) };
      const shown = open.slice(0, 15);
      const more = open.length > shown.length ? `, and ${open.length - shown.length} more` : '';
      return { status: 200, json: say(`On ${SPOKEN[what.kind]}: ${spokenList(shown)}${more}.`) };
    }
    const item = tidyItem(r.intent.slots?.item?.value ?? '');
    if (!item) return { status: 200, json: say('What should I add?', false) };
    await tasks(token, `/lists/${id}/tasks`, { method: 'POST', body: JSON.stringify({ title: item }) });
    return { status: 200, json: say(`Added ${item.toLowerCase()} to ${SPOKEN[what.kind]}.`) };
  } catch (e) {
    if (e instanceof Unlinked)
      return { status: 200, json: say('Your Google link has expired. Please link Blackwood Hub again in the Alexa app.', true, { card: { type: 'LinkAccount' } }) };
    return { status: 200, json: say('Sorry, I couldn’t reach the lists just now. Please try again.') };
  }
}
