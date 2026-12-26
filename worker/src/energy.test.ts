import { afterEach, describe, expect, it, vi } from 'vitest';
import worker, { type Env } from './index';
import { importKey, newKey, seal } from './crypto';
import { londonMidnight, productOf, readEnergy } from './energy';

const NOW = Date.parse('2026-12-26T20:00:00Z');
const login = { apiKey: 'sk_live_abcdefgh', account: 'A-1234ABCD' };
const E = 'E-1R-VAR-22-11-01-A';
const G = 'G-1R-VAR-22-11-01-A';
const flat = (value_inc_vat: number) => [{ value_inc_vat, valid_from: '2020-01-01T00:00:00Z', valid_to: null, payment_method: null }];

/** Every half hour in [from, to). */
function readings(from: string, to: string, consumption: number) {
  const out = [];
  for (let t = Date.parse(from); t < Date.parse(to); t += 1_800_000) out.push({ consumption, interval_start: new Date(t).toISOString() });
  return out;
}

function octopus(routes: Record<string, unknown>) {
  const f = vi.fn(async (url: string, _init?: RequestInit) => {
    const hit = Object.entries(routes).find(([part]) => url.includes(part));
    return hit ? new Response(JSON.stringify(hit[1])) : new Response('{}', { status: 404 });
  });
  vi.stubGlobal('fetch', f);
  return f;
}
const agreement = (tariff_code: string) => [{ tariff_code, valid_from: '2024-01-01T00:00:00Z', valid_to: null }];
const account = (gas: object[] = []) => ({
  properties: [
    { moved_out_at: '2020-01-01T00:00:00Z', electricity_meter_points: [{ mpan: 'old', meters: [{ serial_number: 'x' }] }] },
    {
      moved_out_at: null,
      electricity_meter_points: [
        { mpan: '111', meters: [{ serial_number: 'E1' }], agreements: agreement(E) },
        { mpan: '222', is_export: true, meters: [{ serial_number: 'X1' }], agreements: agreement(E) }
      ],
      gas_meter_points: gas
    }
  ]
});
const prices = {
  [`${E}/standard-unit-rates`]: { results: flat(25) },
  [`${E}/standing-charges`]: { results: flat(50) },
  [`${G}/standard-unit-rates`]: {
    results: [
      { ...flat(9)[0], payment_method: 'NON_DIRECT_DEBIT' },
      { ...flat(6)[0], payment_method: 'DIRECT_DEBIT' }
    ]
  },
  [`${G}/standing-charges`]: { results: flat(30) }
};

afterEach(() => vi.unstubAllGlobals());

describe('readEnergy', () => {
  it('adds up a day of electricity and says gas has no meter', async () => {
    const f = octopus({ '/accounts/': account(), '/111/': { results: readings('2026-12-20T00:00:00Z', '2026-12-25T12:00:00Z', 0.25) }, ...prices });
    const r = await readEnergy(login, NOW);
    expect(r.days).toHaveLength(18);
    expect(r.days.at(-1)).toEqual({ date: '2026-12-25', electricity: null, gas: null }); // only half the day is in
    expect(r.days.at(-2)).toEqual({ date: '2026-12-24', electricity: { kwh: 12, pence: 350 }, gas: null });
    expect(r.electricity).toEqual({ meter: true, latest: '2026-12-25', meters: [{ ending: 'E1', latest: '2026-12-25' }] });
    expect(r.gas).toEqual({ meter: false, latest: null, meters: [] });
    const urls = f.mock.calls.map((c) => c[0]);
    expect(urls.some((u) => u.includes('/222/') || u.includes('/old/'))).toBe(false);
    expect(urls.every((u) => u.startsWith('https://api.oegb-kraken.energy/v1/'))).toBe(true);
  });

  it('turns gas from cubic metres into kWh at the Direct Debit price', async () => {
    const gas = [{ mprn: '333', meters: [{ serial_number: 'G1' }], agreements: agreement(G) }];
    octopus({ '/accounts/': account(gas), '/333/': { results: readings('2026-12-25T00:00:00Z', '2026-12-26T00:00:00Z', 0.1) }, ...prices });
    const day = (await readEnergy(login, NOW)).days.at(-1)!;
    expect(day.gas!.kwh).toBeCloseTo(53.86, 1);
    expect(day.gas!.pence).toBeCloseTo(30 + day.gas!.kwh * 6);
  });

  it('notices a gas meter that has sent nothing yet', async () => {
    octopus({ '/accounts/': account([{ mprn: '333', meters: [{ serial_number: 'G1' }], agreements: agreement(G) }]), ...prices });
    expect((await readEnergy(login, NOW)).gas).toEqual({ meter: true, latest: null, meters: [{ ending: 'G1', latest: null }] });
  });

  it('reads both meters after a swap and says when each last sent', async () => {
    const gas = [{ mprn: '333', meters: [{ serial_number: 'OLD0001' }, { serial_number: 'NEW0002' }], agreements: agreement(G) }];
    octopus({ '/accounts/': account(gas), '/OLD0001/': { results: readings('2026-12-09T00:00:00Z', '2026-12-14T00:00:00Z', 0.1) }, ...prices });
    const r = await readEnergy(login, NOW);
    expect(r.gas).toEqual({ meter: true, latest: '2026-12-13', meters: [{ ending: '0001', latest: '2026-12-13' }, { ending: '0002', latest: null }] });
  });

  it('gives energy without a cost when the tariff has no public price', async () => {
    octopus({ '/accounts/': account(), '/111/': { results: readings('2026-12-25T00:00:00Z', '2026-12-26T00:00:00Z', 0.25) } });
    expect((await readEnergy(login, NOW)).days.at(-1)!.electricity).toEqual({ kwh: 12, pence: null });
  });

  it('counts the 25-hour day when the clocks go back', async () => {
    octopus({ '/accounts/': account(), '/111/': { results: readings('2026-10-24T23:00:00Z', '2026-10-26T00:00:00Z', 1) }, ...prices });
    const r = await readEnergy(login, Date.parse('2026-10-27T12:00:00Z'));
    expect(r.days.find((d) => d.date === '2026-10-25')!.electricity!.kwh).toBe(50);
  });
});

it('finds London midnight in winter, summer and on both clock changes', () => {
  expect(new Date(londonMidnight('2026-12-25')).toISOString()).toBe('2026-12-25T00:00:00.000Z');
  expect(new Date(londonMidnight('2026-07-01')).toISOString()).toBe('2026-06-30T23:00:00.000Z');
  expect(new Date(londonMidnight('2027-03-28')).toISOString()).toBe('2027-03-28T00:00:00.000Z');
  expect(new Date(londonMidnight('2026-10-25')).toISOString()).toBe('2026-10-24T23:00:00.000Z');
});

it('reads the product out of a tariff code', () => {
  expect(productOf('E-1R-AGILE-24-10-01-C')).toBe('AGILE-24-10-01');
  expect(productOf('nonsense')).toBeNull();
});

describe('/energy', () => {
  const ORIGIN = 'https://mattb2616-dot.github.io';
  const env: Env = { GOOGLE_CLIENT_ID: 'id', GOOGLE_CLIENT_SECRET: 's', ENC_KEY: newKey(), ALLOWED_ORIGINS: ORIGIN };
  const post = (path: string, body: object) =>
    worker.fetch(new Request(`https://auth.example${path}`, { method: 'POST', headers: { Origin: ORIGIN }, body: JSON.stringify(body) }), env);
  const device = async () => seal(await importKey(env.ENC_KEY), 'google-refresh');

  it('locks the key when connecting, then reads with the locked copy', async () => {
    const f = octopus({ '/accounts/A-1234ABCD/': account(), ...prices });
    const key = await device();
    const r = await post('/energy/connect', { key, api_key: login.apiKey, account: login.account });
    const { box } = (await r.json()) as { box: string };
    expect(r.status).toBe(200);
    expect(box).toMatch(/^v1\./);
    f.mockClear();
    expect((await post('/energy', { key, box })).status).toBe(200);
    expect((f.mock.calls[0][1]!.headers as Record<string, string>).Authorization).toBe(`Basic ${btoa(`${login.apiKey}:`)}`);
  });

  it('refuses a device that is not signed in, and a Google key in place of the Octopus one', async () => {
    const f = octopus({});
    expect((await post('/energy', { key: 'v1.AAAA', box: 'v1.AAAA' })).status).toBe(401);
    expect((await post('/energy', { key: await device(), box: await device() })).status).toBe(422);
    expect(f).not.toHaveBeenCalled();
  });

  it('says when Octopus refuses the key', async () => {
    vi.stubGlobal('fetch', async () => new Response('{}', { status: 401 }));
    const r = await post('/energy/connect', { key: await device(), api_key: login.apiKey, account: login.account });
    expect([r.status, await r.json()]).toEqual([422, { error: 'octopus_login' }]);
  });
});
