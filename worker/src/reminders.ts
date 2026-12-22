import { isPushEndpoint, newVapidKeys, sendPush, type Subscription, type VapidKeys } from './webpush';

/*
 * The family's oven timer reminders, as a Cloudflare Durable Object: a small store with an alarm clock.
 * The app sends the steps still to come each time something changes; this wakes up when one is due and notifies every
 * phone that asked. It keeps only those steps, the phones' push addresses and its own signing key.
 *   key          ->  {publicKey}   what a browser needs to subscribe
 *   subscribe    {sub}
 *   unsubscribe  {endpoint}
 *   plan         {rev, steps}      replaces the steps, unless a newer plan is already here
 *   test         {endpoint}        one notification to one phone in 10 seconds, time enough to lock it
 */

export interface Reminder {
  /** The step, e.g. "pork:in". Used to replace the step's earlier notification. */
  tag: string;
  at: number;
  title: string;
  body: string;
}

interface Plan {
  rev: number;
  steps: Reminder[];
}

/** The part of Cloudflare's storage used here. */
export interface Storage {
  get<T>(key: string): Promise<T | undefined>;
  put(key: string, value: unknown): Promise<void>;
  setAlarm(at: number): Promise<void>;
  deleteAlarm(): Promise<void>;
}

const MIN = 60_000;
/** A step nobody has marked as done gets one more nudge. */
const AGAIN = 5 * MIN;
/** Too late to be useful, for example after an outage. */
const STALE = 15 * MIN;
const MAX_PHONES = 10;

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const text = (v: unknown, max: number): v is string => typeof v === 'string' && v.length > 0 && v.length <= max;

export class Reminders {
  private storage: Storage;
  constructor(ctx: { storage: Storage }) {
    this.storage = ctx.storage;
  }

  private async keys(): Promise<VapidKeys> {
    let keys = await this.storage.get<VapidKeys>('vapid');
    if (!keys) await this.storage.put('vapid', (keys = await newVapidKeys()));
    return keys;
  }

  private phones = async () => (await this.storage.get<Subscription[]>('phones')) ?? [];

  async fetch(req: Request): Promise<Response> {
    const input = (await req.json()) as { sub?: Subscription; endpoint?: string; rev?: number; steps?: Reminder[] };
    const phones = await this.phones();
    switch (new URL(req.url).pathname) {
      case '/push/key':
        return json({ publicKey: (await this.keys()).publicKey });
      case '/push/subscribe': {
        const { sub } = input;
        if (!sub || !isPushEndpoint(sub.endpoint) || !text(sub.p256dh, 200) || !text(sub.auth, 100)) return json({ error: 'bad_subscription' }, 400);
        const phone = { endpoint: sub.endpoint, p256dh: sub.p256dh, auth: sub.auth };
        await this.storage.put('phones', [...phones.filter((p) => p.endpoint !== sub.endpoint), phone].slice(-MAX_PHONES));
        return json({ ok: true });
      }
      case '/push/unsubscribe':
        await this.storage.put('phones', phones.filter((p) => p.endpoint !== input.endpoint));
        return json({ ok: true });
      case '/push/plan': {
        const { rev, steps } = input;
        if (typeof rev !== 'number' || !Array.isArray(steps) || steps.length > 100) return json({ error: 'bad_plan' }, 400);
        if (!steps.every((s) => text(s.tag, 100) && Number.isFinite(s.at) && text(s.title, 300) && typeof s.body === 'string')) return json({ error: 'bad_plan' }, 400);
        const old = await this.storage.get<Plan>('plan');
        if (old && old.rev > rev) return json({ ok: true, ignored: true });
        await this.storage.put('plan', { rev, steps: steps.map(({ tag, at, title, body }) => ({ tag, at, title, body: body.slice(0, 1000) })) });
        await this.wind();
        return json({ ok: true });
      }
      case '/push/test':
        if (!phones.some((p) => p.endpoint === input.endpoint)) return json({ error: 'not_subscribed' }, 409);
        await this.storage.put('test', { endpoint: input.endpoint, at: Date.now() + 10_000 });
        await this.wind();
        return json({ ok: true });
    }
    return json({ error: 'not_found' }, 404);
  }

  /** The times each step should still be sent at. "sent" counts what's gone out, by step and time. */
  private waiting(plan: Plan | undefined, sent: Record<string, number>) {
    return (plan?.steps ?? [])
      .map((step) => ({ step, id: `${step.tag}@${step.at}` }))
      .filter(({ id }) => (sent[id] ?? 0) < 2)
      .map((w) => ({ ...w, at: w.step.at + (sent[w.id] ? AGAIN : 0) }));
  }

  /** Sets the alarm for whatever comes next. */
  private async wind() {
    const now = Date.now();
    const test = await this.storage.get<{ at: number } | null>('test');
    const sent = (await this.storage.get<Record<string, number>>('sent')) ?? {};
    const times = this.waiting(await this.storage.get<Plan>('plan'), sent).map((w) => w.at).filter((at) => at > now - STALE);
    if (test) times.push(test.at);
    if (times.length) await this.storage.setAlarm(Math.max(now, Math.min(...times)));
    else await this.storage.deleteAlarm();
  }

  async alarm() {
    const now = Date.now();
    const plan = await this.storage.get<Plan>('plan');
    const sent = (await this.storage.get<Record<string, number>>('sent')) ?? {};
    const due = this.waiting(plan, sent).filter((w) => w.at <= now && w.at > now - STALE);
    const test = await this.storage.get<{ endpoint: string; at: number } | null>('test');
    const testDue = test && test.at <= now ? test : null;
    // Noted before sending: if this is cut short and run again, a missed notification still has its second nudge,
    // which is better than the same one arriving over and over.
    const ids = new Set(plan?.steps.map((s) => `${s.tag}@${s.at}`));
    const kept = Object.fromEntries(Object.entries(sent).filter(([id]) => ids.has(id)));
    for (const { id } of due) kept[id] = (kept[id] ?? 0) + 1;
    await this.storage.put('sent', kept);
    if (testDue) await this.storage.put('test', null);

    const keys = await this.keys();
    const gone = new Set<string>();
    const send = async (phone: Subscription, message: object) => {
      let r = await sendPush(keys, phone, message);
      if (r === 'failed') r = await sendPush(keys, phone, message);
      if (r === 'gone') gone.add(phone.endpoint);
    };
    await Promise.all(
      (await this.phones()).flatMap((phone) => [
        ...due.map(({ step }) => send(phone, { title: step.title, body: step.body, tag: step.tag })),
        ...(testDue?.endpoint === phone.endpoint
          ? [send(phone, { title: 'Notifications are working', body: 'Dinner reminders will look like this.', tag: 'test', test: true })]
          : [])
      ])
    );
    if (gone.size) await this.storage.put('phones', (await this.phones()).filter((p) => !gone.has(p.endpoint)));
    await this.wind();
  }
}
