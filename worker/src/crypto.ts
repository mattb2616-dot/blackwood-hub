/*
 * Locks and unlocks a Google refresh token with AES-GCM, so the service stores nothing:
 * each device keeps its own locked copy, which only this service (holding ENC_KEY) can open.
 */

const enc = new TextEncoder();
const dec = new TextDecoder();

export function b64url(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function unb64url(s: string): Uint8Array<ArrayBuffer> {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** ENC_KEY is 32 random bytes, base64url. */
export async function importKey(encKey: string): Promise<CryptoKey> {
  const raw = unb64url(encKey);
  if (raw.length !== 32) throw new Error('ENC_KEY must be 32 bytes');
  return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

export async function seal(key: CryptoKey, text: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(text)));
  const out = new Uint8Array(iv.length + ct.length);
  out.set(iv);
  out.set(ct, iv.length);
  return 'v1.' + b64url(out);
}

/** Returns null if the box wasn't made with this key or was tampered with. */
export async function open(key: CryptoKey, box: string): Promise<string | null> {
  if (!box.startsWith('v1.')) return null;
  try {
    const raw = unb64url(box.slice(3));
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: raw.slice(0, 12) }, key, raw.slice(12));
    return dec.decode(pt);
  } catch {
    return null;
  }
}

export function newKey(): string {
  return b64url(crypto.getRandomValues(new Uint8Array(32)));
}
