import { callService } from './google';

/*
 * Notifications that arrive with the app closed. This device subscribes with its browser, and the sign-in service sends
 * the reminders at the right time (worker/src/reminders.ts). "home" groups the family's devices together.
 */

export type PushState = 'unsupported' | 'off' | 'blocked' | 'on';

/** The service worker, if there is one. The fridge's old browser has none, and nor does a development copy. */
async function registration(): Promise<ServiceWorkerRegistration | null> {
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return null;
  // On the very first visit it's still being set up, so give it a moment.
  return Promise.race([navigator.serviceWorker.ready, new Promise<null>((done) => setTimeout(() => done(null), 15_000))]);
}

export async function pushState(): Promise<PushState> {
  const reg = await registration();
  if (!reg) return 'unsupported';
  if (Notification.permission === 'denied') return 'blocked';
  return Notification.permission === 'granted' && (await reg.pushManager.getSubscription()) ? 'on' : 'off';
}

function keyBytes(s: string): Uint8Array<ArrayBuffer> {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** Call from a tap, with permission already asked for. */
export async function turnOnPush(home: string): Promise<void> {
  const reg = await navigator.serviceWorker.ready;
  const { publicKey } = await callService<{ publicKey: string }>('/push/key', { home });
  // An old subscription may belong to another key, which the browser refuses to swap.
  await (await reg.pushManager.getSubscription())?.unsubscribe();
  const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) });
  const { endpoint, keys } = sub.toJSON();
  try {
    await callService('/push/subscribe', { home, sub: { endpoint, p256dh: keys?.p256dh, auth: keys?.auth } });
  } catch (e) {
    await sub.unsubscribe();
    throw e;
  }
}

export async function turnOffPush(home: string): Promise<void> {
  const sub = await (await registration())?.pushManager.getSubscription();
  if (!sub) return;
  await sub.unsubscribe();
  await callService('/push/unsubscribe', { home, endpoint: sub.endpoint });
}

export async function testPush(home: string): Promise<void> {
  const sub = await (await registration())?.pushManager.getSubscription();
  await callService('/push/test', { home, endpoint: sub?.endpoint });
}

/** Clears a step's notification once it's been done. */
export async function clearNotification(tag: string) {
  const shown = await (await registration())?.getNotifications({ tag });
  shown?.forEach((n) => n.close());
}
