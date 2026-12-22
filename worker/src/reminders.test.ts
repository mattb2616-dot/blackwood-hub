import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import worker, { type Env } from './index';
import { b64url, importKey, newKey, seal, unb64url } from './crypto';
import { Reminders, type Storage } from './reminders';
import { encrypt, isPushEndpoint, newVapidKeys, vapidHeader } from './webpush';

const ORIGIN = 'https://mattb2616-dot.github.io';
const MIN = 60_000;
const T = 1_800_000_000_000;

/** A phone's side: makes a subscription and opens what's sent to it, following RFC 8291 from the receiving end. */
async function phone(name: string) {
  const pair = (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair;
  const pub = new Uint8Array((await crypto.subtle.exportKey('raw', pair.publicKey)) as ArrayBuffer);
  const auth = crypto.getRandomValues(new Uint8Array(16));
  const utf = (s: string) => new TextEncoder().encode(s);
  const hkdf = async (salt: Uint8Array<ArrayBuffer>, ikm: Uint8Array<ArrayBuffer>, info: Uint8Array<ArrayBuffer>, n: number) =>
    new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']), n * 8));
  return {
    sub: { endpoint: `https://fcm.googleapis.com/fcm/send/${name}`, p256dh: b64url(pub), auth: b64url(auth) },
    async read(body: Uint8Array<ArrayBuffer>) {
      const salt = body.slice(0, 16);
      const sender = body.slice(21, 21 + body[20]);
      const key = await crypto.subtle.importKey('raw', sender, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
      const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: key }, pair.privateKey, 256));
      const secret = await hkdf(auth, shared, new Uint8Array([...utf('WebPush: info\0'), ...pub, ...sender]), 32);
      const aes = await crypto.subtle.importKey('raw', await hkdf(salt, secret, utf('Content-Encoding: aes128gcm\0'), 16), 'AES-GCM', false, ['decrypt']);
      const iv = await hkdf(salt, secret, utf('Content-Encoding: nonce\0'), 12);
      const out = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, aes, body.slice(21 + body[20])));
      return JSON.parse(new TextDecoder().decode(out.slice(0, -1)));
    }
  };
}

function setup(status: (url: string) => number = () => 201) {
  const data = new Map<string, unknown>();
  let alarm: number | null = null;
  const storage: Storage = {
    get: async <X>(k: string) => structuredClone(data.get(k)) as X | undefined,
    put: async (k, v) => void data.set(k, structuredClone(v)),
    setAlarm: async (at) => void (alarm = at),
    deleteAlarm: async () => void (alarm = null)
  };
  const sent: { url: string; body: Uint8Array<ArrayBuffer>; headers: Record<string, string> }[] = [];
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    sent.push({ url, body: init.body as Uint8Array<ArrayBuffer>, headers: init.headers as Record<string, string> });
    return new Response(null, { status: status(url) });
  });
  const box = new Reminders({ storage });
  const env: Env = {
    GOOGLE_CLIENT_ID: 'id', GOOGLE_CLIENT_SECRET: 's', ENC_KEY: ENC, ALLOWED_ORIGINS: ORIGIN,
    REMINDERS: { idFromName: (n) => n, get: () => ({ fetch: (url, init) => box.fetch(new Request(url, init)) }) }
  };
  const call = async (path: string, body: object, over: object = {}) => {
    const key = await seal(await importKey(ENC), 'refresh');
    const r = await worker.fetch(
      new Request(`https://auth.example/push/${path}`, { method: 'POST', headers: { Origin: ORIGIN }, body: JSON.stringify({ key, home: 'aHR0cHM6Ly9saXN0LWlk', ...body, ...over }) }),
      env
    );
    return { status: r.status, body: (await r.json()) as Record<string, unknown> };
  };
  return {
    call, sent,
    alarm: () => alarm,
    /** Moves the clock on, ringing the alarm each time it's due, as Cloudflare does. */
    async until(at: number) {
      while (alarm !== null && alarm <= at) {
        vi.setSystemTime(alarm);
        alarm = null;
        await box.alarm();
      }
      vi.setSystemTime(at);
    }
  };
}
const ENC = newKey();
const step = (tag: string, mins: number) => ({ tag, at: T + mins * MIN, title: `Put in ${tag}`, body: 'For 1 hr.' });

beforeEach(() => vi.useFakeTimers({ now: T, toFake: ['Date'] }));
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('oven reminders', () => {
  it('reach every phone at the right minute, readable only by that phone', async () => {
    const s = setup();
    const [a, b] = [await phone('a'), await phone('b')];
    await s.call('subscribe', { sub: a.sub });
    await s.call('subscribe', { sub: b.sub });
    expect((await s.call('plan', { rev: 1, steps: [step('pork:in', 15)] })).status).toBe(200);
    await s.until(T + 15 * MIN - 1);
    expect(s.sent).toEqual([]);
    await s.until(T + 15 * MIN);
    expect(s.sent.map((x) => x.url).sort()).toEqual([a.sub.endpoint, b.sub.endpoint]);
    const toA = s.sent.find((x) => x.url === a.sub.endpoint)!;
    expect(await a.read(toA.body)).toEqual({ title: 'Put in pork:in', body: 'For 1 hr.', tag: 'pork:in' });
    await expect(b.read(toA.body)).rejects.toThrow();
    expect(toA.headers.Urgency).toBe('high');
  });

  it('nudge once more if nobody marks the step, then stop', async () => {
    const s = setup();
    await s.call('subscribe', { sub: (await phone('a')).sub });
    await s.call('plan', { rev: 1, steps: [step('pork:in', 15)] });
    await s.until(T + 60 * MIN);
    expect(s.sent.length).toBe(2);
    expect(s.alarm()).toBeNull();
  });

  it('stop as soon as the step is marked or the timer is cleared', async () => {
    const s = setup();
    await s.call('subscribe', { sub: (await phone('a')).sub });
    await s.call('plan', { rev: 1, steps: [step('pork:in', 15), step('potatoes:in', 25)] });
    await s.until(T + 16 * MIN);
    await s.call('plan', { rev: 2, steps: [step('potatoes:in', 25)] });
    await s.until(T + 24 * MIN);
    expect(s.sent.length).toBe(1);
    await s.call('plan', { rev: 3, steps: [] });
    expect(s.alarm()).toBeNull();
  });

  it('ignore a plan from a screen that’s behind', async () => {
    const s = setup();
    await s.call('plan', { rev: 5, steps: [] });
    expect((await s.call('plan', { rev: 4, steps: [step('pork:in', 1)] })).body.ignored).toBe(true);
    expect(s.alarm()).toBeNull();
  });

  it('forget a phone that has turned notifications off', async () => {
    const s = setup((url) => (url.endsWith('gone') ? 410 : 201));
    await s.call('subscribe', { sub: (await phone('gone')).sub });
    await s.call('subscribe', { sub: (await phone('a')).sub });
    await s.call('plan', { rev: 1, steps: [step('pork:in', 1)] });
    await s.until(T + 30 * MIN);
    expect(s.sent.filter((x) => x.url.endsWith('gone')).length).toBe(1);
    expect(s.sent.filter((x) => x.url.endsWith('/a')).length).toBe(2);
  });

  it('send a test to the phone that asked, without disturbing the plan', async () => {
    const s = setup();
    const [a, b] = [await phone('a'), await phone('b')];
    expect((await s.call('test', { endpoint: a.sub.endpoint })).status).toBe(409);
    await s.call('subscribe', { sub: a.sub });
    await s.call('subscribe', { sub: b.sub });
    await s.call('plan', { rev: 1, steps: [step('pork:in', 15)] });
    await s.call('test', { endpoint: a.sub.endpoint });
    await s.until(T + 10_000);
    expect(s.sent.map((x) => x.url)).toEqual([a.sub.endpoint]);
    expect((await a.read(s.sent[0].body)).test).toBe(true);
    expect(s.alarm()).toBe(T + 15 * MIN);
  });

  it('refuse strangers and anything that isn’t a push address', async () => {
    const s = setup();
    expect((await s.call('key', {}, { key: 'v1.nope' })).status).toBe(401);
    expect((await s.call('key', {}, { home: '../x' })).status).toBe(400);
    expect((await s.call('subscribe', { sub: { ...(await phone('a')).sub, endpoint: 'https://example.com/x' } })).status).toBe(400);
    for (const bad of ['http://fcm.googleapis.com/x', 'https://fcm.googleapis.com.evil.example/x', 'https://fcm.googleapis.com:8080/x', '']) expect(isPushEndpoint(bad)).toBe(false);
  });

  it('keep one signing key, and sign so the push service can check it', async () => {
    const s = setup();
    const first = (await s.call('key', {})).body.publicKey as string;
    expect((await s.call('key', {})).body.publicKey).toBe(first);
    const keys = await newVapidKeys();
    const [, t, k] = /^vapid t=(.+), k=(.+)$/.exec(await vapidHeader(keys, 'https://fcm.googleapis.com/fcm/send/a', T))!;
    const [h, p, sig] = t.split('.');
    const pub = await crypto.subtle.importKey('raw', unb64url(k), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    expect(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pub, unb64url(sig), new TextEncoder().encode(`${h}.${p}`))).toBe(true);
    expect(JSON.parse(new TextDecoder().decode(unb64url(p)))).toMatchObject({ aud: 'https://fcm.googleapis.com' });
  });
});

it('makes a different box every time', async () => {
  const { sub } = await phone('a');
  expect(b64url(await encrypt(sub, 'x'))).not.toBe(b64url(await encrypt(sub, 'x')));
});
