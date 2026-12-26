/*
 * What electricity and gas cost each day, from Octopus Energy.
 *
 * The Octopus key is typed once, on one device. The sign-in service (worker/src/energy.ts) checks and locks it, and the
 * locked copy goes in the family's Google Tasks, so every signed-in screen can ask the service for readings.
 */
import { callService, hasDeviceKey } from './google';
import { hub } from './hub.svelte';
import { localDate } from './dates';
import type { Energy, EnergyDay, Fuel } from '../../worker/src/energy';

export type { Energy, EnergyDay, Fuel };

const KEY = 'bh-energy';
/** Octopus brings readings in about once a day and limits calls, so an hourly look is plenty. */
const REFRESH_MS = 60 * 60_000;
const FUELS: Fuel[] = ['electricity', 'gas'];

/** Total pence for a day, or null when there's no cost for it. A fuel whose readings aren't in is left out. */
export function dayCost(d: EnergyDay): number | null {
  const parts = FUELS.map((f) => d[f]?.pence ?? null).filter((p) => p !== null);
  return parts.length ? parts.reduce((a, b) => a + b, 0) : null;
}

/** The last seven days up to the newest one with a cost, oldest first. */
export function lastWeek(days: EnergyDay[]): EnergyDay[] {
  const end = days.findLastIndex((d) => dayCost(d) !== null);
  return end < 0 ? [] : days.slice(Math.max(0, end - 6), end + 1);
}

export interface Change {
  /** Pence over the last seven days, and the seven before. */
  now: number;
  before: number;
  fuels: Fuel[];
}

/**
 * This week against last week, counting only fuels with a cost on all 14 days, so that a new gas meter or a
 * missing day doesn't look like a jump. Null when neither fuel has them all.
 */
export function weekChange(days: EnergyDay[]): Change | null {
  const end = days.findLastIndex((d) => dayCost(d) !== null) + 1;
  if (end < 14) return null;
  const two = days.slice(end - 14, end);
  const fuels = FUELS.filter((f) => two.every((d) => typeof d[f]?.pence === 'number'));
  if (!fuels.length) return null;
  const sum = (ds: EnergyDay[]) => ds.reduce((t, d) => t + fuels.reduce((u, f) => u + d[f]!.pence!, 0), 0);
  return { now: sum(two.slice(7)), before: sum(two.slice(0, 7)), fuels };
}

export const pounds = (pence: number) => `${pence < 0 ? '−' : ''}£${(Math.abs(pence) / 100).toFixed(2)}`;

export function changeText(c: Change): string {
  const diff = c.now - c.before;
  const only = c.fuels.length === 1 ? ` (${c.fuels[0]} only)` : '';
  const share = c.before > 0 ? Math.round((Math.abs(diff) / c.before) * 100) : null;
  if (share === 0 || Math.abs(diff) < 1) return `About the same as the week before${only}`;
  const percent = share === null ? '' : `, ${share}%`;
  return `${diff > 0 ? '▲ Up' : '▼ Down'} ${pounds(Math.abs(diff))}${percent} on the week before${only}`;
}

/** Says in words whether a fuel's meter is on the account and sending readings. */
export function fuelNote(fuel: Fuel, e: Energy): string {
  const name = fuel === 'gas' ? 'Gas' : 'Electricity';
  const s = e[fuel];
  if (!s.meter) return `${name}: no meter on this Octopus account yet.`;
  if (!s.latest) return `${name}: the meter is on your account, but no half-hourly readings have arrived in the last two weeks.`;
  // Readings normally turn up a day or two late. Longer than that, they've stopped.
  const newest = e.days[e.days.length - 1]?.date ?? s.latest;
  const late = localDate(newest).getTime() - localDate(s.latest).getTime() > 3 * 86_400_000;
  return `${name}: ${late ? 'no new readings since' : 'readings are arriving, the latest from'} ${longDay(s.latest)}.`;
}

const longDay = (date: string) => localDate(date).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });

/** One line per meter Octopus lists for a fuel, to compare with the serial number on the meter itself. */
export function meterLines(fuel: Fuel, e: Energy): string[] {
  return (e[fuel].meters ?? []).map(
    (m) => `${fuel === 'gas' ? 'Gas' : 'Electricity'} meter ending ${m.ending}: ${m.latest ? `last reading ${longDay(m.latest)}` : 'no readings in the last two weeks'}`
  );
}

const ERRORS: Record<string, string> = {
  octopus_login: 'Octopus didn’t accept that API key. Copy it again and check nothing is missing.',
  octopus_account: 'Octopus couldn’t find that account number for this key. It looks like A-1234ABCD.',
  octopus_busy: 'Octopus is busy. Try again in an hour.',
  octopus_failed: 'Octopus isn’t answering properly right now. Try again later.',
  bad_box: 'The saved Octopus key can’t be read any more. Paste it again in Settings.',
  not_found: 'The sign-in service hasn’t been updated yet. Try again in a few minutes.'
};

interface Saved {
  at: number;
  data: Energy;
}

function load(): Saved | null {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? 'null');
  } catch {
    return null;
  }
}

class EnergyStore {
  data = $state<Energy | null>(null);
  /** Whether the family account has an Octopus key saved. */
  on = $state(false);
  busy = $state(false);
  error = $state('');
  private at = 0;
  private timer: ReturnType<typeof setInterval> | undefined;

  /** Needs the family account, signed in through the service. */
  get available() {
    return hub.source.kind === 'google' && hasDeviceKey();
  }

  start() {
    const saved = this.available ? load() : null;
    if (saved) {
      this.data = saved.data;
      this.at = saved.data.gas.meters ? saved.at : 0; // saved before meters were listed: fetch again
      this.on = true;
    }
    this.refresh();
    clearInterval(this.timer);
    // Checked every few minutes, so that a phone that was asleep catches up soon after it wakes.
    this.timer = setInterval(() => document.visibilityState === 'visible' && this.refresh(), 5 * 60_000);
  }

  private keep(data: Energy) {
    this.data = data;
    this.at = Date.now();
    this.on = true;
    this.error = '';
    try {
      localStorage.setItem(KEY, JSON.stringify({ at: this.at, data }));
    } catch {
      /* ignore */
    }
  }

  private forget() {
    this.data = null;
    this.on = false;
    this.at = 0;
    localStorage.removeItem(KEY);
  }

  private explain(e: unknown) {
    const message = e instanceof Error ? e.message : String(e);
    const code = message.replace('Sign-in service: ', '');
    this.error = ERRORS[code] ?? message;
  }

  async refresh() {
    if (!this.available) {
      if (hub.source.kind === 'sample' && !hub.settings.connected) this.forget(); // disconnected: don't leave the family's costs behind
      return;
    }
    if (this.busy || Date.now() - this.at < REFRESH_MS) return;
    this.busy = true;
    this.at = Date.now(); // a failure also waits its turn: Octopus limits calls
    try {
      const box = await hub.withSource((s) => s.energyBox());
      if (!box) this.forget();
      else {
        this.on = true;
        this.keep((await callService<{ energy: Energy }>('/energy', { box })).energy);
      }
    } catch (e) {
      this.explain(e); // the last figures stay on screen
    } finally {
      this.busy = false;
    }
  }

  /** Checks and saves an Octopus key for every screen. Returns true when it worked. */
  async connect(apiKey: string, account: string): Promise<boolean> {
    this.busy = true;
    this.error = '';
    try {
      const r = await callService<{ energy: Energy; box: string }>('/energy/connect', { api_key: apiKey.trim(), account: account.trim().toUpperCase() });
      await hub.withSource((s) => s.saveEnergyBox(r.box));
      this.keep(r.energy);
      return true;
    } catch (e) {
      this.explain(e);
      return false;
    } finally {
      this.busy = false;
    }
  }

  async disconnect() {
    this.busy = true;
    try {
      await hub.withSource((s) => s.saveEnergyBox(null));
      this.forget();
      this.error = '';
    } catch (e) {
      this.explain(e);
    } finally {
      this.busy = false;
    }
  }
}

export const energy = new EnergyStore();
