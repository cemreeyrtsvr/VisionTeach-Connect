// Web Push on this device (docs/api/push.md). Kept apart from the page so More (logout) can call disablePush too.
import { api } from '@/api/client';
import type { Ok, PushKey } from '@/api/types';

export const pushSupported = () =>
  typeof navigator !== 'undefined' && 'serviceWorker' in navigator && typeof window !== 'undefined' && 'PushManager' in window && 'Notification' in window;

export type PushState = { supported: boolean; permission: NotificationPermission | 'unsupported'; subscribed: boolean };

const keyBytes = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));

/** The service worker is only registered in the production build; do not wait for it forever. */
const ready = () => Promise.race([
  navigator.serviceWorker.ready,
  new Promise<never>((_, no) => setTimeout(() => no(new Error('Bildirim servisi hazır değil. Sayfayı yenileyip tekrar deneyin.')), 6000)),
]);

export async function getPushState(): Promise<PushState> {
  if (!pushSupported()) return { supported: false, permission: 'unsupported', subscribed: false };
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  return { supported: true, permission: Notification.permission, subscribed: !!sub && Notification.permission === 'granted' };
}

/** Call from a click handler: the permission prompt needs a user gesture. */
export async function enablePush() {
  if (!pushSupported()) throw new Error('Bu tarayıcı bildirimleri desteklemiyor.');
  if ((await Notification.requestPermission()) !== 'granted') throw new Error('Bildirim izni verilmedi. Tarayıcı ayarlarından izin verebilirsiniz.');
  const reg = await ready();
  const { key } = await api<PushKey>('/push/key');
  const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) as BufferSource });
  await api<Ok>('/push/subscribe', { body: { subscription: sub.toJSON() } });
}

/** Best effort: never throws (used before logout, where failing must not keep the parent signed in). */
export async function disablePush() {
  try {
    if (!pushSupported()) return;
    const sub = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription();
    if (!sub) return;
    await api<Ok>('/push/unsubscribe', { body: { endpoint: sub.endpoint } }).catch(() => undefined);
    await sub.unsubscribe();
  } catch { /* nothing to undo */ }
}
