import { b64url, unb64url } from './crypto';

/*
 * Sends a notification to a phone's browser. Encrypted as RFC 8291 (aes128gcm) asks, so Google's push service
 * passes it on without being able to read it, and signed with this service's own key (VAPID, RFC 8292).
 */

export interface Subscription {
  endpoint: string;
  /** The browser's public key and shared secret, base64url. */
  p256dh: string;
  auth: string;
}

export interface VapidKeys {
  /** Uncompressed public point, base64url: what the browser subscribes with. */
  publicKey: string;
  privateJwk: JsonWebKey;
}

type Bytes = Uint8Array<ArrayBuffer>;
const enc = (s: string) => new TextEncoder().encode(s) as Bytes;
/** Who to contact about these messages, as VAPID asks: the app's own address. */
const CONTACT = 'https://mattb2616-dot.github.io/blackwood-hub/';

function join(...parts: Uint8Array[]): Bytes {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

/** Only real browser push services, so that this can't be used to send requests anywhere else. */
export function isPushEndpoint(url: unknown): url is string {
  try {
    const u = new URL(String(url));
    return (
      u.protocol === 'https:' && !u.port && !u.username &&
      /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)$/.test(u.hostname)
    );
  } catch {
    return false;
  }
}

export async function newVapidKeys(): Promise<VapidKeys> {
  const pair = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])) as CryptoKeyPair;
  return {
    publicKey: b64url(new Uint8Array((await crypto.subtle.exportKey('raw', pair.publicKey)) as ArrayBuffer)),
    privateJwk: (await crypto.subtle.exportKey('jwk', pair.privateKey)) as JsonWebKey
  };
}

async function hkdf(salt: Bytes, secret: Bytes, info: Bytes, length: number): Promise<Bytes> {
  const key = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, length * 8));
}

export async function encrypt(sub: Subscription, text: string): Promise<Bytes> {
  const theirs = unb64url(sub.p256dh);
  const pair = (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair;
  const ours = new Uint8Array((await crypto.subtle.exportKey('raw', pair.publicKey)) as ArrayBuffer);
  const theirKey = await crypto.subtle.importKey('raw', theirs, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: theirKey }, pair.privateKey, 256));
  const secret = await hkdf(unb64url(sub.auth), shared, join(enc('WebPush: info\0'), theirs, ours), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const contentKey = await hkdf(salt, secret, enc('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, secret, enc('Content-Encoding: nonce\0'), 12);
  const aes = await crypto.subtle.importKey('raw', contentKey, 'AES-GCM', false, ['encrypt']);
  // 2 marks the end of the last (only) record.
  const box = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, aes, join(enc(text), new Uint8Array([2]))));
  return join(salt, new Uint8Array([0, 0, 16, 0, ours.length]), ours, box);
}

export async function vapidHeader(keys: VapidKeys, endpoint: string, now = Date.now()): Promise<string> {
  const part = (o: object) => b64url(enc(JSON.stringify(o)));
  const text = `${part({ typ: 'JWT', alg: 'ES256' })}.${part({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: CONTACT })}`;
  const key = await crypto.subtle.importKey('jwk', keys.privateJwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc(text)));
  return `vapid t=${text}.${b64url(sig)}, k=${keys.publicKey}`;
}

/** "gone" means the phone has turned notifications off or removed the app, so stop sending to it. */
export async function sendPush(keys: VapidKeys, sub: Subscription, message: object): Promise<'ok' | 'gone' | 'failed'> {
  try {
    const res = await fetch(sub.endpoint, {
      method: 'POST',
      headers: {
        Authorization: await vapidHeader(keys, sub.endpoint),
        'Content-Encoding': 'aes128gcm',
        'Content-Type': 'application/octet-stream',
        // High urgency wakes a sleeping phone. After 10 minutes a reminder is too old to be worth delivering.
        Urgency: 'high',
        TTL: '600'
      },
      body: await encrypt(sub, JSON.stringify(message))
    });
    if (res.ok) return 'ok';
    console.log(`push refused: ${res.status} ${(await res.text()).slice(0, 200)}`);
    return res.status === 404 || res.status === 410 ? 'gone' : 'failed';
  } catch (e) {
    console.log(`push failed: ${e}`);
    return 'failed';
  }
}
