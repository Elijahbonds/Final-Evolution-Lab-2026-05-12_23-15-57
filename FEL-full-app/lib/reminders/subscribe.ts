/**
 * lib/reminders/subscribe.ts — saying yes to reminders on a device, and taking it back. The routes' logic, kept apart
 * from Next so it runs in a test against the stand-in stores.
 *
 * Yes is refused unless ALL hold: reminders are switched on; the account is a verified adult (never under 18, never an
 * unknown age: checked on the server from the database, the browser's word is not asked); the device's push address,
 * key and secret are well formed; its time zone is one the server can read; and the table exists.
 * Taking it back is always allowed while the switch is on, for any age: nobody is ever kept subscribed.
 */
import { accountBirth, isBirthAdult, type BirthStore } from '@/lib/age/accountBirth';
import { REMINDER_CONSENT_COPY } from './config';
import { localClock } from './eligibility';
import type { SubscriptionStore } from './store';
import { validTarget } from './webPush';

export interface SubscribeDeps {
  enabled: boolean;
  birth: BirthStore;
  /** lib/flags.ts isBirthDateEnabled() */
  dateOn: boolean;
  store: SubscriptionStore;
  now: Date;
}

export type SubscribeResult = { status: 200; body: { ok: true } } | { status: 400 | 403 | 404 | 503; body: { error: string } };

/** Push services FEL sends to are public https hosts. A local or bare-IP address is refused: it would make the server call inward. */
export function publicPushHost(endpoint: string): boolean {
  let host: string;
  try { host = new URL(endpoint).hostname.toLowerCase(); } catch { return false; }
  if (!host.includes('.') || host.endsWith('.local') || host.endsWith('.internal') || host === 'localhost') return false;
  if (/^[0-9.]+$/.test(host) || host.includes(':') || host.startsWith('[')) return false;
  return true;
}

export async function subscribe(deps: SubscribeDeps, userId: string, body: unknown): Promise<SubscribeResult> {
  if (!deps.enabled) return { status: 404, body: { error: 'not_found' } };
  const birth = await accountBirth(deps.birth, userId, { dateOn: deps.dateOn });
  if (!isBirthAdult(deps.now, birth)) return { status: 403, body: { error: 'adults_only' } };
  const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const keys = (b.keys && typeof b.keys === 'object' ? b.keys : {}) as Record<string, unknown>;
  const device = { endpoint: b.endpoint, p256dh: keys.p256dh, auth: keys.auth } as { endpoint: string; p256dh: string; auth: string };
  if (!validTarget(device) || device.endpoint.length > 2048 || !publicPushHost(device.endpoint)) return { status: 400, body: { error: 'bad_subscription' } };
  const timeZone = typeof b.timeZone === 'string' ? b.timeZone.trim() : '';
  if (timeZone.length > 64 || !localClock(deps.now, timeZone)) return { status: 400, body: { error: 'bad_time_zone' } };
  if (!(await deps.store.ready())) return { status: 503, body: { error: 'not_ready' } };
  const saved = await deps.store.save(userId, { ...device, timeZone, consentCopy: REMINDER_CONSENT_COPY });
  return saved ? { status: 200, body: { ok: true } } : { status: 503, body: { error: 'not_ready' } };
}

/** Forget one device of this person, or all of them when no address is given. */
export async function unsubscribe(deps: Pick<SubscribeDeps, 'enabled' | 'store'>, userId: string, body: unknown): Promise<SubscribeResult> {
  if (!deps.enabled) return { status: 404, body: { error: 'not_found' } };
  const endpoint = (body && typeof body === 'object' ? (body as Record<string, unknown>).endpoint : undefined);
  if (typeof endpoint === 'string' && endpoint) await deps.store.remove(endpoint, userId);
  else await deps.store.removeAll(userId);
  return { status: 200, body: { ok: true } };
}
