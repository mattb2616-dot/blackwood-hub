import { hub } from './hub.svelte';
import { randomId } from './id';
import { duration, dueSteps, makePlan, mergeStates, parseDinnerVoice, readState, stateText, stepDetail, stepTitle, type Dish, type DinnerState, type Step } from './dinner';

const KEY = 'bh-dinner';
const SYNC_MS = 10_000;
const SNOOZE_MS = 5 * 60_000;

function loadLocal(): DinnerState {
  try {
    return readState(localStorage.getItem(KEY));
  } catch {
    return readState(null);
  }
}

/** The oven timer on this screen. Changes are kept here first, then shared through the family Google account. */
class Dinner {
  state = $state<DinnerState>(loadLocal());
  now = $state(Date.now());
  open = $state(location.hash === '#dinner');
  /** This screen's sound is on. Browsers only allow it after a tap, so it's off again after a reload. */
  sound = $state(false);
  /** The browser has promised to keep this screen on. */
  awake = $state(false);
  /** Shared with the other screens; false when Google can't be reached. */
  shared = $state(true);
  private snoozed = $state<Record<string, number>>({});
  private audio: AudioContext | null = null;
  private lock: { release(): Promise<void> } | null = null;
  private notified = new Set<string>();
  private busy = false;
  private lastSync = 0;
  private lastBeep = 0;

  plan = $derived(makePlan(this.state, this.now));
  /** What this screen should be alerting about. */
  due = $derived(dueSteps(this.plan, this.now).filter((s) => !(this.snoozed[s.key] > this.now)));
  next = $derived(this.plan.steps.find((s) => !s.done) ?? null);
  /** Offered on the home screen in the days around Christmas, and whenever something is cooking. */
  inSeason = $derived.by(() => {
    const d = new Date(this.now);
    return this.plan.started || (d.getMonth() === 11 && d.getDate() >= 18 && d.getDate() <= 26);
  });

  start() {
    window.addEventListener('hashchange', () => {
      this.open = location.hash === '#dinner';
      window.scrollTo(0, 0);
      this.sync();
    });
    document.addEventListener('visibilitychange', () => {
      this.tick();
      if (document.visibilityState !== 'visible') return;
      this.keepAwake();
      this.sync();
    });
    setInterval(() => this.tick(), 1000);
  }

  private tick() {
    this.now = Date.now();
    if (this.due.length) {
      if (this.sound && this.now - this.lastBeep >= 2900) this.beep();
      this.notify();
    }
    const watching = this.open || (this.inSeason && document.visibilityState === 'visible') || this.plan.started;
    // Often while cooking or on this page; otherwise now and then, to notice that someone has started.
    const every = this.open || this.plan.started ? SYNC_MS : SYNC_MS * 6;
    if (watching && this.now - this.lastSync >= every) this.sync();
  }

  /* ---- Changes ---- */

  mark(step: Step, done = true) {
    const at = Date.now();
    this.state.marks[step.key] = { v: done ? at : null, at };
    // Undoing "it's in" also undoes "it's out".
    if (!done && step.kind === 'in') this.state.marks[`${step.dish.id}:out`] = { v: null, at };
    this.changed();
  }

  reset() {
    const at = Date.now();
    for (const k of Object.keys(this.state.marks)) this.state.marks[k] = { v: null, at };
    this.snoozed = {};
    this.changed();
  }

  setDishes(dishes: Dish[]) {
    this.state.dishes = { v: dishes, at: Date.now() };
    this.changed();
  }

  blankDish(): Dish {
    return { id: randomId().slice(0, 8), name: '', where: 'Oven 1', temp: 180, mins: 30, rest: 0 };
  }

  snooze() {
    for (const s of this.due) this.snoozed[s.key] = Date.now() + SNOOZE_MS;
  }

  /** Handles "the pork's in". Returns what to tell the person, or null if it wasn't about the oven. */
  voice(text: string): string | null {
    if (!this.open && !this.inSeason) return null;
    const step = parseDinnerVoice(text, this.plan);
    if (!step) return null;
    this.mark(step);
    return `${step.dish.name}: ${step.kind === 'in' ? `started, for ${duration(step.dish.mins * 60_000)}` : 'done'}`;
  }

  private changed() {
    this.now = Date.now();
    this.keepAwake();
    this.saveLocal();
    this.sync(true);
  }

  private saveLocal() {
    try {
      localStorage.setItem(KEY, stateText(this.state));
    } catch {
      /* ignore */
    }
  }

  /* ---- Sharing ---- */

  private again = false;
  async sync(force = false) {
    if (this.busy) {
      this.again ||= force;
      return;
    }
    if (hub.source.kind !== 'google') {
      this.shared = !hub.settings.connected;
      return;
    }
    this.busy = true;
    this.lastSync = Date.now();
    try {
      await hub.withSource(async (source) => {
        const saved = await source.dinner();
        const remote = saved.map(readState).reduce(mergeStates, readState(null));
        // Anything changed here while waiting for Google is in this.state, so merge with that and not an earlier copy.
        const merged = mergeStates(this.state, remote);
        if (stateText(merged) !== stateText(this.state)) {
          this.state = merged;
          this.saveLocal();
        }
        const text = stateText(merged);
        if (text !== stateText(remote)) await source.saveDinner(text);
      });
      this.shared = true;
    } catch {
      this.shared = false; // the timer carries on here; the next sync tries again
    }
    this.busy = false;
    if (this.again) {
      this.again = false;
      this.sync();
    }
  }

  /* ---- Getting attention ---- */

  /** Called from a tap, which is what lets the browser play sound later. */
  async enableSound() {
    const Ctx = window.AudioContext ?? (window as any).webkitAudioContext;
    if (Ctx) {
      this.audio ??= new Ctx() as AudioContext;
      this.audio.onstatechange = () => (this.sound = this.audio?.state === 'running');
      await this.audio.resume();
      this.sound = this.audio.state === 'running';
      if (this.sound) this.beep();
    }
    this.keepAwake();
    if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission();
  }

  private beep() {
    const a = this.audio;
    if (!a) return;
    this.lastBeep = Date.now();
    [0, 0.25, 0.5].forEach((t, i) => {
      const osc = a.createOscillator();
      const gain = a.createGain();
      osc.type = 'square';
      osc.frequency.value = i === 2 ? 1175 : 880;
      const from = a.currentTime + t;
      gain.gain.setValueAtTime(0.0001, from);
      gain.gain.exponentialRampToValueAtTime(0.35, from + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, from + 0.22);
      osc.connect(gain);
      gain.connect(a.destination);
      osc.start(from);
      osc.stop(from + 0.24);
    });
    if (navigator.vibrate) navigator.vibrate([250, 100, 250]);
  }

  /** A phone notification when the app is in the background. Not reliable once the phone locks: the browser may pause the app. */
  private async notify() {
    if (document.visibilityState === 'visible' || !('Notification' in window) || Notification.permission !== 'granted') return;
    for (const s of this.due) {
      const id = `${s.key}@${s.at}`;
      if (this.notified.has(id)) continue;
      this.notified.add(id);
      const reg = await navigator.serviceWorker?.getRegistration();
      await reg?.showNotification(stepTitle(s), { body: stepDetail(s), tag: s.key, requireInteraction: true, icon: 'icon-192.png' }).catch(() => {});
    }
  }

  /** Keeps the screen on while dinner is cooking, where the browser can. It lets go whenever the app is hidden. */
  private async keepAwake() {
    const api = (navigator as any).wakeLock;
    if (!api) return;
    if (!this.plan.started && !this.sound) {
      await this.lock?.release().catch(() => {});
      return;
    }
    if (this.lock || document.visibilityState !== 'visible') return;
    try {
      const lock = await api.request('screen');
      this.lock = lock;
      this.awake = true;
      lock.addEventListener('release', () => {
        this.lock = null;
        this.awake = false;
      });
    } catch {
      this.awake = false; // battery saver, for example
    }
  }
}

export const dinner = new Dinner();
