import { afterEach, describe, expect, it, vi } from 'vitest';
import worker, { type Env } from './index';
import { importKey, newKey, seal } from './crypto';

const ORIGIN = 'https://mattb2616-dot.github.io';
const env: Env = { GOOGLE_CLIENT_ID: 'id', GOOGLE_CLIENT_SECRET: 'secret', ENC_KEY: newKey(), ALLOWED_ORIGINS: `${ORIGIN},http://localhost:5173` };
const post = (path: string, body: unknown, origin = ORIGIN) =>
  worker.fetch(new Request(`https://auth.example${path}`, { method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }), env);

function fakeGoogle(body: object, status = 200) {
  const f = vi.fn(async () => new Response(JSON.stringify(body), { status }));
  vi.stubGlobal('fetch', f);
  return f;
}

afterEach(() => vi.unstubAllGlobals());

describe('auth worker', () => {
  it('refuses other websites', async () => {
    const r = await post('/refresh', { key: 'x' }, 'https://evil.example');
    expect(r.status).toBe(403);
    expect(r.headers.get('Access-Control-Allow-Origin')).toBeNull();
  });

  it('answers the browser preflight', async () => {
    const r = await worker.fetch(new Request('https://auth.example/refresh', { method: 'OPTIONS', headers: { Origin: ORIGIN } }), env);
    expect(r.status).toBe(204);
    expect(r.headers.get('Access-Control-Allow-Origin')).toBe(ORIGIN);
  });

  it('exchanges a code and hands back a locked key, then refreshes with it', async () => {
    const f = fakeGoogle({ access_token: 'a1', expires_in: 3599, refresh_token: 'refresh-token-1' });
    const r = await post('/exchange', { code: 'c', redirect_uri: `${ORIGIN}/blackwood-hub/` });
    const body = (await r.json()) as { access_token: string; key: string };
    expect(r.status).toBe(200);
    expect(body.access_token).toBe('a1');
    expect(body.key).not.toContain('refresh-token-1');
    const sent = new URLSearchParams(String((f.mock.calls[0] as unknown[])[1] && ((f.mock.calls[0] as unknown[])[1] as RequestInit).body));
    expect(sent.get('redirect_uri')).toBe(`${ORIGIN}/blackwood-hub/`);
    expect(sent.get('client_secret')).toBe('secret');

    const g = fakeGoogle({ access_token: 'a2', expires_in: 3599 });
    const r2 = await post('/refresh', { key: body.key });
    expect(r2.status).toBe(200);
    expect(((await r2.json()) as { access_token: string }).access_token).toBe('a2');
    const sent2 = new URLSearchParams(String(((g.mock.calls[0] as unknown[])[1] as RequestInit).body));
    expect(sent2.get('refresh_token')).toBe('refresh-token-1');
  });

  it('only sends Google back to the calling site', async () => {
    const r = await post('/exchange', { code: 'c', redirect_uri: 'https://evil.example/' });
    expect(r.status).toBe(400);
  });

  it('says 401 when Google has revoked access', async () => {
    const box = await seal(await importKey(env.ENC_KEY), 'refresh-token-1');
    fakeGoogle({ error: 'invalid_grant' }, 400);
    expect((await post('/refresh', { key: box })).status).toBe(401);
  });

  it('says 401 for a key it did not make', async () => {
    expect((await post('/refresh', { key: 'v1.AAAA' })).status).toBe(401);
  });

  it('needs a refresh token from Google', async () => {
    fakeGoogle({ access_token: 'a1', expires_in: 3599 });
    const r = await post('/exchange', { code: 'c', redirect_uri: `${ORIGIN}/blackwood-hub/` });
    expect(r.status).toBe(400);
    expect(((await r.json()) as { error: string }).error).toBe('no_refresh_token');
  });
});

describe('weather', () => {
  it('says so when there is no Met Office key', async () => {
    const r = await post('/weather', { lat: 51.5, lon: -0.12 });
    expect(r.status).toBe(501);
  });

  it('refuses nonsense places and other websites', async () => {
    const withKey = { ...env, MET_OFFICE_API_KEY: 'k' };
    const ask = (body: unknown, origin = ORIGIN) =>
      worker.fetch(new Request('https://auth.example/weather', { method: 'POST', headers: { Origin: origin }, body: JSON.stringify(body) }), withKey);
    expect((await ask({ lat: 'x', lon: 0 })).status).toBe(400);
    expect((await ask({ lat: 91, lon: 0 })).status).toBe(400);
    expect((await ask({ lat: 51.5, lon: -0.12 }, 'https://evil.example')).status).toBe(403);
  });

  it('asks the Met Office with the key and a rounded place', async () => {
    const f = fakeGoogle({ features: [{ properties: { timeSeries: [] } }] });
    const r = await worker.fetch(
      new Request('https://auth.example/weather', { method: 'POST', headers: { Origin: ORIGIN }, body: JSON.stringify({ lat: 51.50123, lon: -0.12456 }) }),
      { ...env, MET_OFFICE_API_KEY: 'k' }
    );
    expect(r.status).toBe(200);
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toContain('latitude=51.50&longitude=-0.12');
    expect((init.headers as Record<string, string>).apikey).toBe('k');
    expect(url).toContain('/point/daily?');
  });

  it('asks for the hourly forecast when told to', async () => {
    const f = fakeGoogle({ features: [{ properties: { timeSeries: [] } }] });
    await worker.fetch(
      new Request('https://auth.example/weather', { method: 'POST', headers: { Origin: ORIGIN }, body: JSON.stringify({ lat: 51.5, lon: -0.12, hourly: true }) }),
      { ...env, MET_OFFICE_API_KEY: 'k' }
    );
    expect((f.mock.calls[0] as unknown as [string])[0]).toContain('/point/hourly?');
  });
});
