/**
 * lib/reminders/config.ts — the reminders switch and FEL's push keys, read from the environment. Server only.
 *
 * OFF unless REMINDERS_ENABLED is on AND all three key settings are present and well formed. With it off the routes
 * are 404s and the sender sends nothing. The owner sets these at switch-on (docs/SWITCH-ON-SESSION.md); the private
 * key is a secret and is never logged, returned or sent to a browser.
 */
import { fromB64url, type VapidKeys } from './webPush';

const on = (v: string | undefined): boolean => ['1', 'true', 'on', 'yes'].includes((v ?? '').trim().toLowerCase());

/** The key pair, or null when any part is missing or the wrong size. */
export function vapidKeysFromEnv(env: NodeJS.ProcessEnv = process.env): VapidKeys | null {
  const publicKey = (env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? '').trim();
  const privateKey = (env.VAPID_PRIVATE_KEY ?? '').trim();
  const subject = (env.VAPID_SUBJECT ?? '').trim();
  if (!publicKey || !privateKey || !/^(mailto:.+@.+|https:\/\/.+)/.test(subject)) return null;
  const pub = fromB64url(publicKey);
  if (pub.length !== 65 || pub[0] !== 4 || fromB64url(privateKey).length !== 32) return null;
  return { publicKey, privateKey, subject };
}

/** Are reminders switched on, with keys to send them? */
export function remindersOn(env: NodeJS.ProcessEnv = process.env): boolean {
  return on(env.REMINDERS_ENABLED) && vapidKeysFromEnv(env) !== null;
}

/** The version of the opt-in words a person agreed to, stored with their device. Change it when the words change. */
export const REMINDER_CONSENT_COPY = 'reminders-draft-2026-12-27';
