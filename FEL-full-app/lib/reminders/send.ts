/**
 * lib/reminders/send.ts — send one reminder to one person's devices, if the rule allows it.
 *
 * NOTHING CALLS THIS YET. No feature raises a reminder and no scheduler runs (docs/PROPOSAL-INSTALLABLE-APP.md,
 * docs/SWITCH-ON-SESSION.md). It is the edge the owner asked for: when a caller exists and the switch is on, this
 * is the only way a reminder leaves.
 *
 * For each device, in this order:
 *   1. the rule (./eligibility.ts): switch on, a verified adult (never under 18, never an unknown age), not a type the
 *      person switched off, the person's own clock known, outside quiet hours, under the daily limit;
 *   2. the day's count is claimed in the store, atomically, BEFORE the message is sent, so two sends at once cannot both
 *      pass the limit (a claim whose send then fails is not given back: the limit errs low);
 *   3. the message is encrypted to that device and posted to its push service.
 * A push service answering 404 or 410 means the person removed the app or the permission: the device is forgotten.
 *
 * THE WORDS ARE FIXED, one line per type (REMINDER_WORDS). A caller cannot pass text, so nothing a coach or another
 * person typed, and no health word, body number or name, can reach a lock screen.
 */
import { isBirthAdult } from '@/lib/age/accountBirth';
import type { Birth } from '@/lib/age/ageOn';
import { DEFAULT_DAILY_LIMIT, localClock, reminderDecision, type ReminderRefusal, type ReminderType } from './eligibility';
import type { SubscriptionStore } from './store';
import { buildPushRequest, validTarget, type PushRequest, type VapidKeys } from './webPush';

/** DRAFT words for the owner to approve. What a lock screen shows. */
export const REMINDER_WORDS: Readonly<Record<ReminderType, { body: string; url: string }>> = {
  training_day: { body: 'Your session is ready.', url: '/train' },
  coach_message: { body: 'Your coach sent you a message.', url: '/train' },
  session_soon: { body: 'Your live session starts soon.', url: '/train' },
  checkin_due: { body: 'Your weekly check-in is open.', url: '/train' },
  review_ready: { body: 'Your form review is ready.', url: '/train' },
};
export const REMINDER_TITLE = 'Final Evolution Lab';

export interface SendDeps {
  store: SubscriptionStore;
  /** The account's birth from the database: a full date, a year, or null. */
  readBirth(userId: string): Promise<Birth>;
  /** Post one request to a push service. Resolves with the HTTP status; may reject. */
  post(req: PushRequest): Promise<{ status: number }>;
  keys: VapidKeys | null;
  /** remindersOn() */
  enabled: boolean;
  now: Date;
  dailyLimit?: number;
}

export interface SendReport {
  sent: number;
  failed: number;
  /** Devices forgotten because the push service said they are gone. */
  removed: number;
  skipped: Partial<Record<ReminderRefusal | 'no_devices' | 'not_ready' | 'bad_device', number>>;
}

const dayOf = (c: { year: number; month: number; day: number }): string =>
  `${c.year}-${String(c.month).padStart(2, '0')}-${String(c.day).padStart(2, '0')}`;

/** Send `type` to every device of `userId` that the rule allows. Never throws. */
export async function sendReminder(deps: SendDeps, userId: string, type: ReminderType): Promise<SendReport> {
  const report: SendReport = { sent: 0, failed: 0, removed: 0, skipped: {} };
  const skip = (why: keyof SendReport['skipped']) => { report.skipped[why] = (report.skipped[why] ?? 0) + 1; };
  const words = REMINDER_WORDS[type];
  if (!deps.enabled || !deps.keys || !words) { skip('off'); return report; }

  let birth: Birth = null;
  try { birth = await deps.readBirth(userId); } catch { birth = null; }
  // Decided before any device is read: no adult, no reminder, and no row of theirs is even listed.
  if (!isBirthAdult(deps.now, birth)) { skip('not_adult'); return report; }

  if (!(await deps.store.ready().catch(() => false))) { skip('not_ready'); return report; }
  const devices = await deps.store.list(userId).catch(() => []);
  if (devices.length === 0) { skip('no_devices'); return report; }

  const limit = deps.dailyLimit ?? DEFAULT_DAILY_LIMIT;
  const payload = JSON.stringify({ title: REMINDER_TITLE, body: words.body, url: words.url, tag: type });
  for (const d of devices) {
    if (!validTarget(d)) { skip('bad_device'); continue; }
    const clock = localClock(deps.now, d.timeZone);
    const today = clock ? dayOf(clock) : null;
    const decision = reminderDecision({
      type, now: deps.now, birth, optedIn: true, typesOff: d.typesOff, timeZone: d.timeZone,
      sentToday: d.sentLocalDay === today ? d.sentToday : 0, dailyLimit: limit, enabled: true,
    });
    if (!decision.send) { skip(decision.why); continue; }
    if (!(await deps.store.claimSend(d.endpoint, today!, limit).catch(() => false))) { skip('daily_limit'); continue; }
    try {
      const res = await deps.post(buildPushRequest(d, payload, deps.keys, deps.now.getTime()));
      if (res.status === 404 || res.status === 410) {
        await deps.store.remove(d.endpoint).catch(() => false);
        report.removed += 1;
      } else if (res.status >= 200 && res.status < 300) report.sent += 1;
      else report.failed += 1;
    } catch {
      report.failed += 1;
    }
  }
  return report;
}
