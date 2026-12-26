/*
 * Daily electricity and gas costs from Octopus Energy.
 * The family's Octopus key arrives locked with ENC_KEY (see crypto.ts) and is only opened here, so nothing is stored
 * and no device holds a readable copy.
 */

/** Octopus's API address since autumn 2026; the older api.octopus.energy is being switched off. */
const API = 'https://api.oegb-kraken.energy/v1';
const HALF_HOUR = 30 * 60_000;
/** Two weeks to compare, plus a few days because readings can arrive late. */
const DAYS = 18;
/**
 * Newer (SMETS2) gas meters report cubic metres. Octopus doesn't say which kind a meter is, so this assumes the newer one.
 * Volume correction x a typical calorific value / 3.6, as on a bill.
 */
const KWH_PER_M3 = (1.02264 * 39.5) / 3.6;

export type Fuel = 'electricity' | 'gas';

export interface Login {
  apiKey: string;
  account: string;
}

export interface FuelDay {
  kwh: number;
  /** Pence including VAT, with the day's standing charge. Null when Octopus has no price for the tariff. */
  pence: number | null;
}

export interface EnergyDay {
  /** London date, YYYY-MM-DD. */
  date: string;
  electricity: FuelDay | null;
  gas: FuelDay | null;
}

export interface FuelStatus {
  /** Whether the account has a meter for this fuel. */
  meter: boolean;
  /** London date of the newest reading in the last couple of weeks. */
  latest: string | null;
  /** Every meter Octopus lists, so that a swapped meter can be told from its replacement. */
  meters: { ending: string; latest: string | null }[];
}

export interface Energy {
  /** Oldest first, up to and including yesterday. A fuel is null on a day whose readings aren't all in. */
  days: EnergyDay[];
  electricity: FuelStatus;
  gas: FuelStatus;
}

interface Agreement {
  tariff_code: string;
  valid_from: string;
  valid_to: string | null;
}
interface Point {
  mpan?: string;
  mprn?: string;
  is_export?: boolean;
  meters?: { serial_number: string }[];
  agreements?: Agreement[];
}
interface Property {
  moved_out_at?: string | null;
  electricity_meter_points?: Point[];
  gas_meter_points?: Point[];
}
interface Reading {
  consumption: number;
  interval_start: string;
}
interface Price {
  value_inc_vat: number;
  valid_from: string | null;
  valid_to: string | null;
  payment_method?: string | null;
}

export class OctopusError extends Error {
  constructor(
    public code: 'octopus_login' | 'octopus_account' | 'octopus_busy' | 'octopus_failed',
    public status: number
  ) {
    super(code);
  }
}

const dateIn = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit' });
const hourIn = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', hour: '2-digit', hourCycle: 'h23' });

/** When a London day starts. In summer that's 23:00 UTC the evening before. */
export function londonMidnight(date: string): number {
  const utc = Date.parse(`${date}T00:00:00Z`);
  return Number(hourIn.format(utc - 60 * 60_000)) === 0 ? utc - 60 * 60_000 : utc;
}

const plusDays = (date: string, n: number) => new Date(Date.parse(`${date}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

async function get<T>(apiKey: string, path: string): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    headers: { Authorization: `Basic ${btoa(`${apiKey}:`)}`, Accept: 'application/json' },
    redirect: 'manual' // never carry the key to another address
  });
  if (res.ok) return res.json();
  if (res.status === 401 || res.status === 403) throw new OctopusError('octopus_login', 422);
  if (res.status === 404) throw new OctopusError('octopus_account', 422);
  if (res.status === 429) throw new OctopusError('octopus_busy', 503);
  throw new OctopusError('octopus_failed', 502);
}

/** "E-1R-VAR-22-11-01-A" -> "VAR-22-11-01": the tariff without its fuel, register count and region. */
export function productOf(tariff: string): string | null {
  return /^[EG]-[^-]+-(.+)-[A-P]$/.exec(tariff)?.[1] ?? null;
}

const covers = (from: string | null, to: string | null, at: number) => (!from || Date.parse(from) <= at) && (!to || at < Date.parse(to));

/** The price at a moment. Where Octopus lists one price per way of paying, uses Direct Debit's. */
function priceAt(prices: Price[], at: number): number | null {
  const now = prices.filter((p) => covers(p.valid_from, p.valid_to, at));
  return (now.find((p) => p.payment_method !== 'NON_DIRECT_DEBIT') ?? now[0])?.value_inc_vat ?? null;
}

interface Tariff {
  unit(at: number): number | null;
  standing(at: number): number | null;
}

async function tariff(apiKey: string, fuel: Fuel, code: string, query: string): Promise<Tariff | null> {
  const product = productOf(code);
  if (!product) return null;
  const list = async (kind: string) =>
    (await get<{ results?: Price[] }>(apiKey, `/products/${encodeURIComponent(product)}/${fuel}-tariffs/${encodeURIComponent(code)}/${kind}/?${query}`)).results ?? [];
  try {
    const twoRate = code.startsWith('E-2R-');
    const [standing, main, night] = await Promise.all([
      list('standing-charges'),
      list(twoRate ? 'day-unit-rates' : 'standard-unit-rates'),
      twoRate ? list('night-unit-rates') : []
    ]);
    return {
      standing: (at) => priceAt(standing, at),
      unit: (at) => {
        // Economy 7: the usual cheap hours, 00:30 to 07:30 GMT all year. Some meters differ a little.
        const minutes = (at / 60_000) % 1440;
        return priceAt(twoRate && minutes >= 30 && minutes < 450 ? night : main, at);
      }
    };
  } catch (e) {
    // A withdrawn tariff has no public prices: still show the energy used. Anything else is worth reporting.
    if (e instanceof OctopusError && e.code === 'octopus_account') return null;
    throw e;
  }
}

async function readFuel(apiKey: string, fuel: Fuel, points: Point[], dates: string[]): Promise<{ status: FuelStatus; days: Map<string, FuelDay> }> {
  const days = new Map<string, FuelDay>();
  const from = londonMidnight(dates[0]);
  const to = londonMidnight(plusDays(dates[dates.length - 1], 1));
  const query = new URLSearchParams({ period_from: new Date(from).toISOString(), period_to: new Date(to).toISOString(), page_size: '1500' }).toString();
  const status: FuelStatus = { meter: points.some((p) => p.meters?.length), latest: null, meters: [] };

  for (const p of points) {
    const id = encodeURIComponent((fuel === 'gas' ? p.mprn : p.mpan) ?? '');
    // After a meter swap the old one stays listed, so read them all and join them up.
    const readings = new Map<number, number>();
    for (const m of p.meters ?? []) {
      if (!m.serial_number) continue;
      const r = await get<{ results?: Reading[] }>(apiKey, `/${fuel}-meter-points/${id}/meters/${encodeURIComponent(m.serial_number)}/consumption/?${query}`).catch((e) => {
        if (e instanceof OctopusError && e.code === 'octopus_account') return { results: [] }; // no readings for this meter
        throw e;
      });
      const results = r.results ?? [];
      for (const x of results) readings.set(Date.parse(x.interval_start), x.consumption);
      status.meters.push({
        ending: m.serial_number.slice(-4),
        latest: results.length ? dateIn.format(Math.max(...results.map((x) => Date.parse(x.interval_start)))) : null
      });
    }
    if (!readings.size) continue;
    const latest = dateIn.format(Math.max(...readings.keys()));
    if (!status.latest || latest > status.latest) status.latest = latest;

    const agreements = (p.agreements ?? []).filter((a) => Date.parse(a.valid_from) < to && (!a.valid_to || Date.parse(a.valid_to) > from));
    const codes = [...new Set(agreements.map((a) => a.tariff_code))];
    const tariffs = new Map(await Promise.all(codes.map(async (c) => [c, await tariff(apiKey, fuel, c, query)] as const)));
    const at = (t: number) => tariffs.get(agreements.find((a) => covers(a.valid_from, a.valid_to, t))?.tariff_code ?? '') ?? null;

    for (const date of dates) {
      const start = londonMidnight(date);
      const end = londonMidnight(plusDays(date, 1));
      let kwh = 0;
      let pence: number | null = at(start)?.standing(start) ?? null;
      let complete = true;
      for (let t = start; t < end; t += HALF_HOUR) {
        const used = readings.get(t);
        if (used === undefined) {
          complete = false;
          break;
        }
        const energy = fuel === 'gas' ? used * KWH_PER_M3 : used;
        kwh += energy;
        const unit = at(t)?.unit(t) ?? null;
        pence = pence === null || unit === null ? null : pence + energy * unit;
      }
      if (!complete) continue;
      const other = days.get(date); // a home can have two electricity supplies
      days.set(date, {
        kwh: kwh + (other?.kwh ?? 0),
        pence: pence === null || other?.pence === null ? null : pence + (other?.pence ?? 0)
      });
    }
  }
  return { status, days };
}

export async function readEnergy({ apiKey, account }: Login, now = Date.now()): Promise<Energy> {
  const a = await get<{ properties?: Property[] }>(apiKey, `/accounts/${encodeURIComponent(account)}/`);
  const homes = (a.properties ?? []).filter((p) => !p.moved_out_at || Date.parse(p.moved_out_at) > now);
  const today = dateIn.format(now);
  const dates = Array.from({ length: DAYS }, (_, i) => plusDays(today, i - DAYS));
  const [electricity, gas] = await Promise.all([
    readFuel(apiKey, 'electricity', homes.flatMap((h) => h.electricity_meter_points ?? []).filter((p) => !p.is_export), dates),
    readFuel(apiKey, 'gas', homes.flatMap((h) => h.gas_meter_points ?? []), dates)
  ]);
  return {
    days: dates.map((date) => ({ date, electricity: electricity.days.get(date) ?? null, gas: gas.days.get(date) ?? null })),
    electricity: electricity.status,
    gas: gas.status
  };
}
