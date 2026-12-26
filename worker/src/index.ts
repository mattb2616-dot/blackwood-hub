import { importKey, open, seal } from './crypto';
import { handleAlexa } from './alexa';
import { OctopusError, readEnergy, type Login } from './energy';

export { Reminders } from './reminders';

/*
 * Keeps Blackwood Hub signed in to Google.
 *   POST /exchange {code, redirect_uri}  ->  {access_token, expires_in, key}   after a Google sign-in on a device
 *   POST /refresh  {key}   ->  {access_token, expires_in}        whenever the hour-long token runs out
 *   POST /alexa                                                  the private Alexa skill (see alexa.ts)
 *   POST /weather  {lat, lon, hourly?}  ->  the Met Office DataHub daily or hourly forecast (site-specific), using MET_OFFICE_API_KEY
 *   POST /push/... {key, home}  ->  oven timer notifications (see reminders.ts). "home" is the family's Google Tasks list for the timer
 *   POST /energy/connect {key, api_key, account}  ->  {energy, box}   checks an Octopus key and hands it back locked
 *   POST /energy  {key, box}  ->  {energy}                       daily electricity and gas costs (see energy.ts)
 * "key" is the device's Google refresh token, locked with ENC_KEY. Nothing is stored here, except by the reminders.
 * To cut every device off, remove Blackwood Hub at myaccount.google.com/permissions.
 */

export interface Env {
  GOOGLE_CLIENT_ID: string;
  GOOGLE_CLIENT_SECRET: string;
  ENC_KEY: string;
  ALLOWED_ORIGINS: string;
  ALEXA_SKILL_ID?: string;
  /** Optional. From datahub.metoffice.gov.uk (Site Specific forecast, free plan). Without it /weather answers 501. */
  MET_OFFICE_API_KEY?: string;
  /** One store per family (reminders.ts). */
  REMINDERS?: { idFromName(name: string): unknown; get(id: unknown): { fetch(url: string, init: RequestInit): Promise<Response> } };
}

/** Marks a locked Octopus login, so it can't be mistaken for a locked Google key. */
const OCTOPUS = 'octopus:';

const MET_OFFICE = 'https://data.hub.api.metoffice.gov.uk/sitespecific/v0/point';

/**
 * The free Met Office plan allows 360 calls a day, so answers are cached for 30 minutes per spot and kind.
 * Places are rounded to about 1 km, which also keeps the exact address out of the request.
 */
async function metOffice(env: Env, lat: number, lon: number, hourly: boolean): Promise<{ status: number; body: unknown }> {
  const q = new URLSearchParams({
    latitude: lat.toFixed(2),
    longitude: lon.toFixed(2),
    excludeParameterMetadata: 'true',
    includeLocationName: 'true'
  });
  const url = `${MET_OFFICE}/${hourly ? 'hourly' : 'daily'}?${q}`;
  const cache = (globalThis as unknown as { caches?: { default: Cache } }).caches?.default;
  const hit = await cache?.match(url);
  if (hit) return { status: 200, body: await hit.json() };
  const res = await fetch(url, { headers: { apikey: env.MET_OFFICE_API_KEY!, Accept: 'application/json' } });
  if (!res.ok) return { status: 502, body: { error: `met_office_${res.status}` } };
  const body = await res.json();
  await cache?.put(url, new Response(JSON.stringify(body), { headers: { 'Cache-Control': 'max-age=1800' } }));
  return { status: 200, body };
}

interface GoogleToken {
  access_token?: string;
  expires_in?: number;
  refresh_token?: string;
  scope?: string;
  error?: string;
}

function reply(body: unknown, status: number, origin: string | null): Response {
  const h: Record<string, string> = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
  if (origin) {
    h['Access-Control-Allow-Origin'] = origin;
    h['Access-Control-Allow-Methods'] = 'POST, OPTIONS';
    h['Access-Control-Allow-Headers'] = 'Content-Type';
    h['Access-Control-Max-Age'] = '86400';
    h['Vary'] = 'Origin';
  }
  return new Response(body === null ? null : JSON.stringify(body), { status, headers: h });
}

async function google(env: Env, params: Record<string, string>): Promise<{ status: number; body: GoogleToken }> {
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, ...params })
  });
  return { status: res.status, body: (await res.json()) as GoogleToken };
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const origin = req.headers.get('Origin');
    const allowed = env.ALLOWED_ORIGINS.split(',').map((s) => s.trim());
    const ok = origin !== null && allowed.includes(origin);
    const path = new URL(req.url).pathname;

    if (req.method === 'GET' && path === '/') return reply({ service: 'blackwood-hub-auth', ok: true }, 200, null);
    if (req.method === 'POST' && path === '/alexa') {
      let body;
      try {
        body = await req.json();
      } catch {
        return reply({ error: 'bad_request' }, 400, null);
      }
      const out = await handleAlexa(body as Parameters<typeof handleAlexa>[0], env);
      return reply(out.json, out.status, null);
    }
    if (!ok) return reply({ error: 'origin_not_allowed' }, 403, null);
    if (req.method === 'OPTIONS') return reply(null, 204, origin);
    if (req.method !== 'POST') return reply({ error: 'method_not_allowed' }, 405, origin);

    let input: { code?: string; key?: string; redirect_uri?: string; lat?: unknown; lon?: unknown; hourly?: unknown; home?: unknown; api_key?: unknown; account?: unknown; box?: unknown };
    try {
      input = await req.json();
    } catch {
      return reply({ error: 'bad_request' }, 400, origin);
    }

    if (path === '/weather') {
      const { lat, lon } = input;
      if (typeof lat !== 'number' || typeof lon !== 'number' || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
        return reply({ error: 'bad_request' }, 400, origin);
      }
      if (!env.MET_OFFICE_API_KEY) return reply({ error: 'no_met_office_key' }, 501, origin);
      const w = await metOffice(env, lat, lon, input.hourly === true);
      return reply(w.body, w.status, origin);
    }

    const key = await importKey(env.ENC_KEY);

    if (path.startsWith('/push/') && typeof input.key === 'string') {
      if (!(await open(key, input.key))) return reply({ error: 'bad_key' }, 401, origin);
      // The list's id is long, random and only visible to the family's own account, so it's what keeps families apart.
      if (typeof input.home !== 'string' || !/^[\w-]{16,200}$/.test(input.home)) return reply({ error: 'bad_home' }, 400, origin);
      if (!env.REMINDERS) return reply({ error: 'no_reminders' }, 501, origin);
      const { key: _, home, ...rest } = input;
      const res = await env.REMINDERS.get(env.REMINDERS.idFromName(home as string)).fetch(`https://reminders${path}`, { method: 'POST', body: JSON.stringify(rest) });
      return reply(await res.json(), res.status, origin);
    }

    if ((path === '/energy' || path === '/energy/connect') && typeof input.key === 'string') {
      if (!(await open(key, input.key))) return reply({ error: 'bad_key' }, 401, origin);
      let login: Login;
      if (path === '/energy/connect') {
        const { api_key, account } = input;
        if (typeof api_key !== 'string' || !/^[\w-]{10,200}$/.test(api_key)) return reply({ error: 'octopus_login' }, 422, origin);
        if (typeof account !== 'string' || !/^A-[0-9A-Z]{6,12}$/.test(account)) return reply({ error: 'octopus_account' }, 422, origin);
        login = { apiKey: api_key, account };
      } else {
        const saved = typeof input.box === 'string' ? await open(key, input.box) : null;
        if (!saved?.startsWith(OCTOPUS)) return reply({ error: 'bad_box' }, 422, origin);
        login = JSON.parse(saved.slice(OCTOPUS.length));
      }
      try {
        const energy = await readEnergy(login);
        const box = path === '/energy/connect' ? await seal(key, OCTOPUS + JSON.stringify(login)) : undefined;
        return reply({ energy, box }, 200, origin);
      } catch (e) {
        if (e instanceof OctopusError) return reply({ error: e.code }, e.status, origin);
        return reply({ error: 'octopus_failed' }, 502, origin);
      }
    }

    if (path === '/exchange' && typeof input.code === 'string') {
      // The app sends Google back to its own page; that address must be on the same site that called us.
      const back = input.redirect_uri ?? '';
      if (!back.startsWith(origin + '/')) return reply({ error: 'bad_redirect_uri' }, 400, origin);
      const g = await google(env, { code: input.code, grant_type: 'authorization_code', redirect_uri: back });
      if (!g.body.access_token) return reply({ error: g.body.error ?? 'exchange_failed' }, 400, origin);
      if (!g.body.refresh_token) return reply({ error: 'no_refresh_token' }, 400, origin);
      return reply(
        { access_token: g.body.access_token, expires_in: g.body.expires_in ?? 3600, key: await seal(key, g.body.refresh_token) },
        200,
        origin
      );
    }

    if (path === '/refresh' && typeof input.key === 'string') {
      const refresh = await open(key, input.key);
      if (!refresh) return reply({ error: 'bad_key' }, 401, origin);
      const g = await google(env, { refresh_token: refresh, grant_type: 'refresh_token' });
      // invalid_grant: the family removed access in their Google account, or it expired. The device must sign in again.
      if (!g.body.access_token) return reply({ error: g.body.error ?? 'refresh_failed' }, g.body.error === 'invalid_grant' ? 401 : 502, origin);
      return reply({ access_token: g.body.access_token, expires_in: g.body.expires_in ?? 3600 }, 200, origin);
    }

    return reply({ error: 'not_found' }, 404, origin);
  }
};
