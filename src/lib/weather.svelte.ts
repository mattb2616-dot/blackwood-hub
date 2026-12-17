/*
 * Today's and tomorrow's weather, for a postcode set in Settings (kept on this device).
 *
 * Source, in order:
 *   1. The Met Office's own forecast (Met Office DataHub, site-specific daily), through the sign-in service
 *      in worker/, which holds the Met Office API key. Used when that service has a key.
 *   2. Open-Meteo's copy of the Met Office model (UKMO). Needs no key, so the tile works before (1) is set up.
 * Postcodes become a place via postcodes.io (free, no key).
 */
import { AUTH_URL } from './google';

const KEY = 'bh-weather';
const REFRESH_MS = 30 * 60_000;

export interface Place {
  postcode: string;
  name: string;
  lat: number;
  lon: number;
}

export interface DayForecast {
  /** Local date, YYYY-MM-DD. */
  date: string;
  /** Short words for the weather, e.g. "Light rain". */
  text: string;
  icon: string;
  /** °C, rounded. */
  high: number;
  low: number;
  /** Chance of rain or snow, %. */
  rain: number;
  /** Strongest wind of the day, mph. */
  wind: number;
}

export interface Forecast {
  source: 'Met Office' | 'Met Office model via Open-Meteo';
  days: DayForecast[];
}

/* Met Office "significant weather" codes. Odd/even pairs are night/day versions of the same thing. */
const MET: Record<number, [string, string]> = {
  [-1]: ['Trace rain', '🌦️'],
  0: ['Clear', '🌙'],
  1: ['Sunny', '☀️'],
  2: ['Partly cloudy', '☁️'],
  3: ['Partly cloudy', '⛅'],
  5: ['Mist', '🌫️'],
  6: ['Fog', '🌫️'],
  7: ['Cloudy', '☁️'],
  8: ['Overcast', '☁️'],
  9: ['Light showers', '🌦️'],
  10: ['Light showers', '🌦️'],
  11: ['Drizzle', '🌧️'],
  12: ['Light rain', '🌧️'],
  13: ['Heavy showers', '🌧️'],
  14: ['Heavy showers', '🌧️'],
  15: ['Heavy rain', '🌧️'],
  16: ['Sleet showers', '🌨️'],
  17: ['Sleet showers', '🌨️'],
  18: ['Sleet', '🌨️'],
  19: ['Hail showers', '🌨️'],
  20: ['Hail showers', '🌨️'],
  21: ['Hail', '🌨️'],
  22: ['Light snow showers', '🌨️'],
  23: ['Light snow showers', '🌨️'],
  24: ['Light snow', '❄️'],
  25: ['Heavy snow showers', '❄️'],
  26: ['Heavy snow showers', '❄️'],
  27: ['Heavy snow', '❄️'],
  28: ['Thundery showers', '⛈️'],
  29: ['Thundery showers', '⛈️'],
  30: ['Thunder', '⛈️']
};

/* WMO codes, as Open-Meteo gives them. */
function wmo(code: number): [string, string] {
  if (code === 0) return ['Sunny', '☀️'];
  if (code <= 2) return ['Partly cloudy', '⛅'];
  if (code === 3) return ['Overcast', '☁️'];
  if (code <= 48) return ['Fog', '🌫️'];
  if (code <= 55) return ['Drizzle', '🌧️'];
  if (code <= 57) return ['Freezing drizzle', '🌧️'];
  if (code === 61) return ['Light rain', '🌧️'];
  if (code <= 65) return ['Heavy rain', '🌧️'];
  if (code <= 67) return ['Freezing rain', '🌧️'];
  if (code <= 75 || code === 77) return [code === 71 ? 'Light snow' : 'Snow', '❄️'];
  if (code <= 82) return [code === 80 ? 'Light showers' : 'Heavy showers', '🌦️'];
  if (code <= 86) return ['Snow showers', '🌨️'];
  return ['Thunder', '⛈️'];
}

const MS_TO_MPH = 2.23694;
const KMH_TO_MPH = 0.621371;
const n = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
const max = (...vs: unknown[]) => Math.max(0, ...(vs.map(n).filter((v) => v !== undefined) as number[]));

/** Local date as YYYY-MM-DD. */
export function ymd(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

interface MetDay {
  time?: string;
  daySignificantWeatherCode?: number;
  nightSignificantWeatherCode?: number;
  dayMaxScreenTemperature?: number;
  nightMinScreenTemperature?: number;
  dayProbabilityOfPrecipitation?: number;
  nightProbabilityOfPrecipitation?: number;
  midday10MWindSpeed?: number;
  midnight10MWindSpeed?: number;
  midday10MWindGust?: number;
}

/** Reads a Met Office DataHub "daily" answer. Its series starts the day before today; we keep `from` onwards. */
export function fromMetOffice(json: unknown, from: string): DayForecast[] {
  const series = (json as { features?: { properties?: { timeSeries?: MetDay[] } }[] })?.features?.[0]?.properties?.timeSeries ?? [];
  return series
    .filter((d) => typeof d.time === 'string' && d.time.slice(0, 10) >= from)
    .map((d) => {
      const code = n(d.daySignificantWeatherCode) ?? n(d.nightSignificantWeatherCode) ?? 7;
      const [text, icon] = MET[code] ?? ['Mixed', '🌥️'];
      return {
        date: d.time!.slice(0, 10),
        text,
        icon,
        high: Math.round(n(d.dayMaxScreenTemperature) ?? NaN),
        low: Math.round(n(d.nightMinScreenTemperature) ?? NaN),
        rain: Math.round(max(d.dayProbabilityOfPrecipitation, d.nightProbabilityOfPrecipitation)),
        wind: Math.round(max(d.midday10MWindSpeed, d.midnight10MWindSpeed) * MS_TO_MPH)
      };
    });
}

/** Reads an Open-Meteo "daily" answer (asked for in km/h). */
export function fromOpenMeteo(json: unknown, from: string): DayForecast[] {
  const d = (json as { daily?: Record<string, unknown[]> })?.daily;
  const at = (k: string, i: number) => n(d?.[k]?.[i]);
  return ((d?.time ?? []) as string[])
    .map((date, i) => {
      const [text, icon] = wmo(at('weather_code', i) ?? 3);
      return {
        date,
        text,
        icon,
        high: Math.round(at('temperature_2m_max', i) ?? NaN),
        low: Math.round(at('temperature_2m_min', i) ?? NaN),
        rain: Math.round(at('precipitation_probability_max', i) ?? 0),
        wind: Math.round((at('wind_speed_10m_max', i) ?? 0) * KMH_TO_MPH)
      };
    })
    .filter((x) => x.date >= from);
}

/** Tidies a UK postcode or outward code ("sw1a1aa" -> "SW1A 1AA", "sw1a" -> "SW1A"). */
export function tidyPostcode(raw: string): string {
  const s = raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
  return s.length > 4 ? `${s.slice(0, -3)} ${s.slice(-3)}` : s;
}

async function findPlace(raw: string): Promise<Place> {
  const postcode = tidyPostcode(raw);
  if (postcode.length < 2) throw new Error('Type a postcode, like SW1A 1AA, or just the first half.');
  const full = postcode.includes(' ');
  const res = await fetch(`https://api.postcodes.io/${full ? 'postcodes' : 'outcodes'}/${encodeURIComponent(postcode)}`);
  if (res.status === 404) throw new Error(`Couldn’t find the postcode ${postcode}.`);
  if (!res.ok) throw new Error(`Postcode lookup failed (${res.status}).`);
  const r = (await res.json()).result as { latitude: number; longitude: number; admin_district?: string | string[]; parish?: string };
  const district = Array.isArray(r.admin_district) ? r.admin_district[0] : r.admin_district;
  return { postcode, name: district ?? postcode, lat: r.latitude, lon: r.longitude };
}

async function metOffice(p: Place, from: string): Promise<DayForecast[] | null> {
  if (!AUTH_URL) return null;
  try {
    const res = await fetch(`${AUTH_URL}/weather`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lat: p.lat, lon: p.lon })
    });
    if (!res.ok) return null; // e.g. no Met Office key on the service yet
    const days = fromMetOffice(await res.json(), from);
    return days.length ? days : null;
  } catch {
    return null;
  }
}

async function openMeteo(p: Place, from: string): Promise<DayForecast[]> {
  const q = new URLSearchParams({
    latitude: p.lat.toFixed(2),
    longitude: p.lon.toFixed(2),
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max',
    timezone: 'Europe/London',
    forecast_days: '3',
    models: 'ukmo_seamless'
  });
  const res = await fetch(`https://api.open-meteo.com/v1/forecast?${q}`);
  if (!res.ok) throw new Error(`Weather service returned ${res.status}`);
  return fromOpenMeteo(await res.json(), from);
}

function load(): Place | null {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? 'null');
  } catch {
    return null;
  }
}

class Weather {
  place = $state<Place | null>(load());
  forecast = $state<Forecast | null>(null);
  error = $state('');
  busy = $state(false);
  private timer: ReturnType<typeof setInterval> | undefined;

  start() {
    clearInterval(this.timer);
    this.refresh();
    this.timer = setInterval(() => this.refresh(), REFRESH_MS);
  }

  async refresh() {
    const p = this.place;
    if (!p) return;
    const from = ymd(new Date());
    try {
      const met = await metOffice(p, from);
      const days = met ?? (await openMeteo(p, from));
      this.forecast = { source: met ? 'Met Office' : 'Met Office model via Open-Meteo', days: days.slice(0, 2) };
      this.error = '';
    } catch (e) {
      // Keep the last forecast on screen; it's better than nothing.
      this.error = e instanceof Error ? e.message : String(e);
    }
  }

  /** Looks up a postcode, saves it on this device and fetches the forecast. Empty turns weather off. */
  async setPostcode(raw: string) {
    this.error = '';
    if (!raw.trim()) {
      this.place = null;
      this.forecast = null;
      localStorage.removeItem(KEY);
      clearInterval(this.timer);
      return;
    }
    this.busy = true;
    try {
      this.place = await findPlace(raw);
      localStorage.setItem(KEY, JSON.stringify(this.place));
      this.start();
    } catch (e) {
      this.error = e instanceof Error ? e.message : String(e);
    } finally {
      this.busy = false;
    }
  }
}

export const weather = new Weather();
