/**
 * lib/reminders/store.ts — where a person's reminder devices are kept: the seam, a stand-in, and the real one.
 *
 * THE TABLE DOES NOT EXIST. Reminders need one new table, "PushSubscription", and only the owner adds a table
 * (docs/SWITCH-ON-SESSION.md has its SQL and the steps). So:
 *   - SubscriptionStore is the seam every caller uses;
 *   - memorySubscriptionStore() is the stand-in the tests run on;
 *   - sqlSubscriptionStore(db) is the real one, written against the proposed table with raw, parameterised SQL behind a
 *     probe (the lib/age/userDob.ts pattern): until the table is there `ready()` is false, every read is empty and
 *     every write is skipped. It needs no change to prisma/schema.prisma or the committed client to start working.
 *
 * A device row is written only for a verified adult; the routes check that, and the sender checks again on every send.
 */
import { pendingProbe, type RawDb } from '@/lib/coach/pendingSchema';
import { REMINDER_TYPES, type ReminderType } from './eligibility';

/** One device a person said yes on. */
export interface ReminderDevice {
  endpoint: string;
  p256dh: string;
  auth: string;
  /** IANA time zone read on the device when they said yes. */
  timeZone: string;
  typesOff: ReminderType[];
  /** The person's local day of the last send, 'YYYY-MM-DD', and how many were sent that day. */
  sentLocalDay: string | null;
  sentToday: number;
}

export interface NewDevice { endpoint: string; p256dh: string; auth: string; timeZone: string; consentCopy: string }

export interface SubscriptionStore {
  /** Can anything be stored? False until the table exists. */
  ready(): Promise<boolean>;
  list(userId: string): Promise<ReminderDevice[]>;
  /** Add or refresh this device for this person. True when stored. */
  save(userId: string, device: NewDevice): Promise<boolean>;
  /** Forget a device. With `userId`, only if it is theirs. True when a row went. */
  remove(endpoint: string, userId?: string): Promise<boolean>;
  /** Forget every device of a person (turning reminders off everywhere, or deleting the account). */
  removeAll(userId: string): Promise<number>;
  /**
   * Count one send against the device's day, only if that keeps it within `limit`. One atomic step, so two sends at
   * once cannot both pass. True when this send may go.
   */
  claimSend(endpoint: string, localDay: string, limit: number): Promise<boolean>;
}

const cleanTypes = (v: unknown): ReminderType[] =>
  (Array.isArray(v) ? v : []).filter((t): t is ReminderType => (REMINDER_TYPES as readonly unknown[]).includes(t));

/** The tests' stand-in. Also what a preview without the table behaves like if `ready` is false. */
export function memorySubscriptionStore(opts: { ready?: boolean } = {}): SubscriptionStore & { rows: Map<string, ReminderDevice & { userId: string; consentCopy: string }> } {
  const rows = new Map<string, ReminderDevice & { userId: string; consentCopy: string }>();
  const isReady = opts.ready ?? true;
  return {
    rows,
    async ready() { return isReady; },
    async list(userId) { return isReady ? [...rows.values()].filter((r) => r.userId === userId).map(({ userId: _u, consentCopy: _c, ...d }) => ({ ...d, typesOff: [...d.typesOff] })) : []; },
    async save(userId, d) {
      if (!isReady) return false;
      const old = rows.get(d.endpoint);
      rows.set(d.endpoint, { ...d, userId, typesOff: old && old.userId === userId ? old.typesOff : [], sentLocalDay: old && old.userId === userId ? old.sentLocalDay : null, sentToday: old && old.userId === userId ? old.sentToday : 0 });
      return true;
    },
    async remove(endpoint, userId) {
      const r = rows.get(endpoint);
      if (!isReady || !r || (userId !== undefined && r.userId !== userId)) return false;
      return rows.delete(endpoint);
    },
    async removeAll(userId) {
      let n = 0;
      for (const [k, r] of rows) if (r.userId === userId) { rows.delete(k); n += 1; }
      return n;
    },
    async claimSend(endpoint, localDay, limit) {
      const r = rows.get(endpoint);
      if (!isReady || !r || !Number.isInteger(limit)) return false;
      const sent = r.sentLocalDay === localDay ? r.sentToday : 0;
      if (sent >= limit) return false;
      r.sentLocalDay = localDay; r.sentToday = sent + 1;
      return true;
    },
  };
}

export const PUSH_TABLE = 'PushSubscription';

const probe = pendingProbe(
  'push_subscription',
  `SELECT 1 AS "ok" FROM information_schema.tables WHERE table_schema = current_schema() AND table_name = '${PUSH_TABLE}' LIMIT 1`,
);
/** Tests only: forget the cached probe. */
export function resetPushProbe(): void { probe.reset(); }

/** The statements, exported so a test can read them: every value is a parameter, never spliced in. */
export const PUSH_SQL = {
  list: `SELECT "endpoint", "p256dh", "auth", "timeZone", "typesOff", "sentLocalDay", "sentToday" FROM "${PUSH_TABLE}" WHERE "userId" = $1 ORDER BY "createdAt" LIMIT 20`,
  save: `INSERT INTO "${PUSH_TABLE}" ("id", "userId", "endpoint", "p256dh", "auth", "timeZone", "consentCopy") VALUES ($1, $2, $3, $4, $5, $6, $7) `
    + `ON CONFLICT ("endpoint") DO UPDATE SET "userId" = EXCLUDED."userId", "p256dh" = EXCLUDED."p256dh", "auth" = EXCLUDED."auth", "timeZone" = EXCLUDED."timeZone", "consentCopy" = EXCLUDED."consentCopy", `
    + `"typesOff" = CASE WHEN "${PUSH_TABLE}"."userId" = EXCLUDED."userId" THEN "${PUSH_TABLE}"."typesOff" ELSE '{}' END, `
    + `"sentToday" = CASE WHEN "${PUSH_TABLE}"."userId" = EXCLUDED."userId" THEN "${PUSH_TABLE}"."sentToday" ELSE 0 END`,
  remove: `DELETE FROM "${PUSH_TABLE}" WHERE "endpoint" = $1`,
  removeOwn: `DELETE FROM "${PUSH_TABLE}" WHERE "endpoint" = $1 AND "userId" = $2`,
  removeAll: `DELETE FROM "${PUSH_TABLE}" WHERE "userId" = $1`,
  claim: `UPDATE "${PUSH_TABLE}" SET "sentToday" = CASE WHEN "sentLocalDay" = $2 THEN "sentToday" + 1 ELSE 1 END, "sentLocalDay" = $2, "lastSentAt" = NOW() `
    + `WHERE "endpoint" = $1 AND (CASE WHEN "sentLocalDay" = $2 THEN "sentToday" ELSE 0 END) < $3`,
} as const;

/** The real store. Never throws: a failed statement logs one line with no personal data and answers empty or false. */
export function sqlSubscriptionStore(db: RawDb, newId: () => string = () => `ps_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`): SubscriptionStore {
  const run = async <T>(event: string, fallback: T, work: () => Promise<T>): Promise<T> => {
    try {
      if (!(await probe.ready(db))) return fallback;
      return await work();
    } catch (e) {
      probe.fail(event, e);
      return fallback;
    }
  };
  return {
    ready: () => run('push_ready_failed', false, async () => true),
    list: (userId) => run('push_list_failed', [] as ReminderDevice[], async () => {
      const rows = await db.$queryRawUnsafe<Array<Record<string, unknown>>>(PUSH_SQL.list, userId);
      return (rows ?? []).map((r) => ({
        endpoint: String(r.endpoint), p256dh: String(r.p256dh), auth: String(r.auth), timeZone: String(r.timeZone),
        typesOff: cleanTypes(r.typesOff),
        sentLocalDay: typeof r.sentLocalDay === 'string' ? r.sentLocalDay : null,
        sentToday: typeof r.sentToday === 'number' && Number.isInteger(r.sentToday) && r.sentToday >= 0 ? r.sentToday : Number.MAX_SAFE_INTEGER,
      }));
    }),
    save: (userId, d) => run('push_save_failed', false, async () =>
      (await db.$executeRawUnsafe(PUSH_SQL.save, newId(), userId, d.endpoint, d.p256dh, d.auth, d.timeZone, d.consentCopy)) >= 1),
    remove: (endpoint, userId) => run('push_remove_failed', false, async () =>
      (userId === undefined ? await db.$executeRawUnsafe(PUSH_SQL.remove, endpoint) : await db.$executeRawUnsafe(PUSH_SQL.removeOwn, endpoint, userId)) >= 1),
    removeAll: (userId) => run('push_remove_all_failed', 0, () => db.$executeRawUnsafe(PUSH_SQL.removeAll, userId)),
    claimSend: (endpoint, localDay, limit) => run('push_claim_failed', false, async () =>
      Number.isInteger(limit) && (await db.$executeRawUnsafe(PUSH_SQL.claim, endpoint, localDay, limit)) === 1),
  };
}
