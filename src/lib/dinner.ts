/*
 * The Christmas dinner oven timer: what goes in the oven, when, and at what temperature.
 * Everything is worked back from one moment, when all the dishes are ready together. That moment is fixed
 * when the dish that takes longest goes in; until then it's shown as if that were happening now.
 */

export const PLACES = ['Oven 1', 'Oven 2', 'Oven 3', 'Air fryer', 'Hob'] as const;

export interface Dish {
  id: string;
  name: string;
  where: (typeof PLACES)[number];
  /** Oven °C without a fan, as packets give it first; fan ovens want 20 less. Ignored on the hob. */
  temp: number;
  /** Minutes cooking. */
  mins: number;
  /** Minutes between being done and being eaten. */
  rest: number;
  /** Shown when it starts, e.g. "Cover with foil". */
  note?: string;
  /** Has no "take it out" step of its own, like fat heating for the potatoes that go into it. */
  startOnly?: boolean;
  /** Shown when it should be done. */
  after?: string;
  /** Where the recipe came from. */
  link?: string;
}

/** A value and when it was set, so that two screens changing things at once can be merged: the newer one wins. */
interface Stamped<T> {
  v: T;
  at: number;
}

export interface DinnerState {
  dishes: Stamped<Dish[]>;
  /** When each step was done (ms), keyed "dishId:in" or "dishId:out". null means not done, or undone. */
  marks: Record<string, Stamped<number | null>>;
}

export interface Step {
  key: string;
  kind: 'in' | 'out';
  dish: Dish;
  /** When it was done, or should be. */
  at: number;
  done: boolean;
  /** Dishes in the same oven at the same time that want a different temperature. */
  clash: Dish[];
}

export interface Plan {
  started: boolean;
  steps: Step[];
  /** When everything will be ready to eat. */
  ready: number | null;
}

/**
 * Christmas 2026, spread over three ovens. Packet and recipe times are for one dish in an uncrowded oven, so there's
 * 5 to 10 minutes extra on each: the pigs in blankets and stuffings are the longest time on their Tesco packets
 * (28, 35 and 30 minutes) plus 5, and the potatoes are Good Food's ultimate roast potatoes (50 minutes) plus 10.
 * The pork is an estimate for reheating a big batch, so it says to check. The sprout bake is already made up: its recipe says
 * 15 minutes at 180°C, and it gets 20 at the pork's 200°C because it will have cooled down.
 */
export const DEFAULT_DISHES: Dish[] = [
  { id: 'parboil', name: 'Potatoes (parboil)', where: 'Hob', temp: 0, mins: 20, rest: 65, note: 'Turn on ovens 1 and 2 to 200°C (180°C fan) now too. Bring the potatoes to the boil in salted water, then simmer for 2 minutes.', after: 'Drain, shake to roughen the edges and dust with flour.' },
  { id: 'fat', name: 'Duck fat', where: 'Oven 1', temp: 200, mins: 10, rest: 60, startOnly: true, note: 'Put the duck fat in the roasting tin and heat it, ready for the potatoes.' },
  { id: 'pork', name: 'Pulled pork', where: 'Oven 2', temp: 200, mins: 60, rest: 10, note: 'Spread it out, add a splash of stock and cover tightly with foil. Stir halfway.', after: 'It must be steaming hot all the way through. If not, give it longer. Keep it covered.' },
  { id: 'potatoes', name: 'Roast potatoes', where: 'Oven 1', temp: 200, mins: 60, rest: 0, note: 'Take care, the duck fat will be very hot. Lower them in, in one layer, and turn to coat. Turn them every 15 to 20 minutes. Turn oven 3 on to 200°C (180°C fan) now too.', after: 'They should be golden and crisp.' },
  { id: 'sausagemeat', name: 'Apple and honey stuffing', where: 'Oven 3', temp: 200, mins: 40, rest: 5, note: 'If you roll it into balls, turn them now and then.', after: 'Check it’s steaming hot with no raw meat inside.' },
  { id: 'stuffing', name: 'Chestnut and cranberry stuffing balls', where: 'Oven 3', temp: 200, mins: 35, rest: 5, note: 'On greaseproof paper. Swap the trays round halfway.', after: 'Check they’re steaming hot with no raw meat inside.' },
  { id: 'pigs', name: 'Pigs in blankets', where: 'Oven 3', temp: 200, mins: 33, rest: 7, note: 'On greaseproof paper.', after: 'Check they’re steaming hot with no raw meat inside.' },
  { id: 'sproutbake', name: 'Brussels sprout bake', where: 'Oven 2', temp: 200, mins: 20, rest: 5, note: 'On the shelf next to the pork. Look at it after 15 minutes. Straight from the fridge it may need about 10 minutes more.', after: 'It should be brown and bubbling, and hot in the middle. If not, give it a bit longer.' },
  { id: 'gravy', name: 'Gravy', where: 'Hob', temp: 0, mins: 5, rest: 0, note: 'Boil the kettle, then stir the water into the granules as it says on the tub.' }
];

const MIN = 60_000;
/** Marks older than this are from an earlier day (a practice run, say) and are ignored. */
const STALE = 12 * 60 * MIN;

export function newState(): DinnerState {
  return { dishes: { v: DEFAULT_DISHES, at: 0 }, marks: {} };
}

/** Reads a saved state. Anything unreadable, or never changed by anyone, comes back as the built-in one. */
export function readState(text: string | null | undefined): DinnerState {
  const s = newState();
  try {
    const raw = JSON.parse(text || '{}') as Partial<DinnerState>;
    if (raw.dishes?.at && Array.isArray(raw.dishes.v)) {
      // The sprouts on the hob became a sprout bake on the day, so change them in a list edited before that too.
      const bake = DEFAULT_DISHES.find((d) => d.id === 'sproutbake')!;
      s.dishes = { at: raw.dishes.at, v: raw.dishes.v.map((d) => (d.id === 'sprouts' ? bake : d)) };
    }
    if (raw.marks && typeof raw.marks === 'object') s.marks = raw.marks;
  } catch {
    /* not ours */
  }
  return s;
}

export function mergeStates(a: DinnerState, b: DinnerState): DinnerState {
  const newer = <T>(x: Stamped<T>, y: Stamped<T> | undefined) => (y && y.at > x.at ? y : x);
  const marks = { ...b.marks };
  for (const k of Object.keys(a.marks)) marks[k] = newer(a.marks[k], b.marks[k]);
  return { dishes: newer(a.dishes, b.dishes), marks };
}

/** The same text for the same state, whatever order the marks were made in. */
export function stateText(s: DinnerState): string {
  const marks: DinnerState['marks'] = {};
  for (const k of Object.keys(s.marks).sort()) marks[k] = { v: s.marks[k].v, at: s.marks[k].at };
  return JSON.stringify({ dishes: { v: s.dishes.v, at: s.dishes.at }, marks });
}

const total = (d: Dish) => (d.mins + d.rest) * MIN;

export function makePlan(s: DinnerState, now: number): Plan {
  const dishes = [...s.dishes.v].sort((a, b) => total(b) - total(a));
  if (!dishes.length) return { started: false, steps: [], ready: null };
  const mark = (key: string) => {
    const v = s.marks[key]?.v ?? null;
    return v !== null && now - v < STALE ? v : null;
  };
  const ins = dishes.map((d) => mark(`${d.id}:in`)).filter((v): v is number => v !== null);
  const started = ins.length > 0;

  const target = (started ? (mark(`${dishes[0].id}:in`) ?? Math.min(...ins)) : now) + total(dishes[0]);
  const times = dishes.map((d) => {
    const inDone = mark(`${d.id}:in`);
    const outDone = inDone === null ? null : mark(`${d.id}:out`);
    const inAt = inDone ?? target - total(d);
    return { d, inDone, outDone, inAt, outAt: outDone ?? inAt + d.mins * MIN };
  });
  const steps: Step[] = [];
  for (const t of times) {
    const clash = times
      .filter((o) => o !== t && o.d.where === t.d.where && t.d.where !== 'Hob' && o.d.temp !== t.d.temp && o.inAt < t.outAt && o.outAt > t.inAt)
      .map((o) => o.d);
    steps.push({ key: `${t.d.id}:in`, kind: 'in', dish: t.d, at: t.inAt, done: t.inDone !== null, clash });
    if (!t.d.startOnly) steps.push({ key: `${t.d.id}:out`, kind: 'out', dish: t.d, at: t.outAt, done: t.outDone !== null, clash: [] });
  }
  steps.sort((a, b) => a.at - b.at);
  return { started, steps, ready: Math.max(...times.map((t) => t.outAt + t.d.rest * MIN)) };
}

/** Steps that should happen now. Nothing is due until the first dish is in, or comes out before it went in. */
export function dueSteps(plan: Plan, now: number): Step[] {
  if (!plan.started) return [];
  const isIn = (d: Dish) => plan.steps.some((s) => s.key === `${d.id}:in` && s.done);
  return plan.steps.filter((s) => !s.done && s.at <= now && (s.kind === 'in' || isIn(s.dish)));
}

/** "2 hr 5 min", rounded up, so "1 min" shows until the moment itself. */
export function duration(ms: number): string {
  const m = Math.max(0, Math.ceil(ms / MIN));
  const h = Math.floor(m / 60);
  return [h ? `${h} hr` : '', m % 60 || !h ? `${m % 60} min` : ''].filter(Boolean).join(' ');
}

/**
 * Finds the step a spoken phrase means: "the pork's in", "sprouts are done", or just "it's in" for the next one.
 * null when it isn't about the oven, or names something that isn't on the list.
 */
export function parseDinnerVoice(text: string, plan: Plan): Step | null {
  const t = text.toLowerCase().replace(/[’']/g, '').replace(/[.?!,]/g, ' ').replace(/\s+/g, ' ').trim();
  if (/^(please )?(add|put|remember)\b.*\blist\b/.test(t)) return null;
  const m = /^(.*?)\s*\b(in|on|started|out|off|done|ready|finished)( of)?( the (oven|hob))?( now)?$/.exec(t);
  if (!m) return null;
  const kind = /^(in|on|started)$/.test(m[2]) ? 'in' : 'out';
  const left = plan.steps.filter((s) => !s.done && s.kind === kind);
  const isIn = (d: Dish) => plan.steps.some((s) => s.key === `${d.id}:in` && s.done);
  const possible = left.filter((s) => s.kind === 'in' || isIn(s.dish));
  const stem = (w: string) => w.replace(/s$/, '');
  const filler = /^(it|the|thi|that|they|theyre|theyve|are|i|ha|have|gone|ju|just|been|put|taken|i've|ive|weve|we|now|a|went|come|came|my|our|and|of|first|next|thing|one|ok|okay)$/;
  const said = m[1].split(' ').map(stem).filter((w) => w && !filler.test(w));
  if (!said.length) return m[1] ? (possible[0] ?? null) : null;
  // The dish with most of its words said: "roast potatoes" beats "roast parsnips".
  // "In" and "out" suggest the oven, "on" and "off" the hob: that decides between parboiling and roasting the potatoes.
  const place = /^(on|off)$/.test(m[2]) ? true : /^(in|out)$/.test(m[2]) ? false : null;
  let best: Step | null = null;
  let most = 0;
  for (const s of possible) {
    const n = s.dish.name.toLowerCase().split(/[^a-z]+/).filter((w) => w && said.includes(stem(w))).length;
    const score = n && n + (place === (s.dish.where === 'Hob') ? 0.5 : 0);
    if (score > most) [best, most] = [s, score];
  }
  return best;
}

export type DishPic = 'pot' | 'stuffing' | 'pig' | 'potato' | 'sprout' | 'gravy' | 'fat' | 'meat' | 'pudding';

const PICS: [RegExp, DishPic][] = [
  [/boil/, 'pot'],
  [/\b(fat|oil|lard)\b/, 'fat'],
  [/stuffing/, 'stuffing'],
  [/pigs|sausage|chipolata/, 'pig'],
  [/potato|roastie|parsnip/, 'potato'],
  [/sprout|cabbage/, 'sprout'],
  [/gravy|sauce|custard/, 'gravy'],
  [/pork|turkey|beef|ham|gammon|chicken|goose|lamb/, 'meat']
];

/** The drawing for a dish, picked from its name so that dishes added in the app get one too. */
export function dishPic(name: string): DishPic {
  return PICS.find(([words]) => words.test(name.toLowerCase()))?.[1] ?? 'pudding';
}

/** What to do, in a few words. */
export function stepVerb(s: Step): string {
  if (s.dish.where === 'Hob') return s.kind === 'in' ? 'On the hob' : 'Should be done';
  return `${s.kind === 'in' ? 'Put in' : 'Take out of'} ${s.dish.where.toLowerCase()}`;
}

/** What the person taps once it's done. */
export function stepButton(s: Step): string {
  if (s.dish.where === 'Hob') return s.kind === 'in' ? 'It’s on' : 'It’s done';
  return s.kind === 'in' ? 'It’s in' : 'It’s out';
}

export const isOven = (d: Dish) => d.where.startsWith('Oven');

/** "200°C (180°C fan)"; '' on the hob. */
export function dishTemp(d: Dish): string {
  if (d.where === 'Hob') return '';
  return `${d.temp}°C${isOven(d) ? ` (${d.temp - 20}°C fan)` : ''}`;
}

export function stepTitle(s: Step): string {
  const temp = s.kind === 'in' ? dishTemp(s.dish) : '';
  return `${stepVerb(s)}: ${s.dish.name}${temp && `, ${temp}`}`;
}

export function stepDetail(s: Step): string {
  if (s.kind === 'in') return [`For ${duration(s.dish.mins * MIN)}.`, s.dish.note].filter(Boolean).join(' ');
  return s.dish.after ?? (s.dish.where === 'Hob' ? '' : 'Check it’s cooked through.');
}

/** "12:34", or "1:02:03" from an hour up. Counts whole seconds, reaching 00:00 at the moment itself. */
export function countdown(ms: number): string {
  const t = Math.max(0, Math.ceil(ms / 1000));
  const p = (n: number) => String(n).padStart(2, '0');
  const h = Math.floor(t / 3600);
  return `${h ? `${h}:` : ''}${p(Math.floor(t / 60) % 60)}:${p(t % 60)}`;
}

/** What the phones should be told, and when: the steps this app would alert for if nothing more were marked. */
export function reminders(plan: Plan): { tag: string; at: number; title: string; body: string }[] {
  return dueSteps(plan, Infinity).map((s) => ({ tag: s.key, at: s.at, title: stepTitle(s), body: stepDetail(s) }));
}

/** When the state last changed, so that an out-of-date screen can't replace a newer plan. */
export function revision(s: DinnerState): number {
  return Math.max(s.dishes.at, ...Object.keys(s.marks).map((k) => s.marks[k].at));
}
