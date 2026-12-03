// STORY CLOUD SAVE (owner 2026-12-03: "Yes, add it"; docs/CLOUD-SAVE-OWNER-STEPS.md): the account copy of the Adventure save,
// the route's logic. app/api/adventure/save/route.ts reads the session, builds the deps (cloudDeps.ts), calls one of these
// and returns its answer. The store is the Prisma one (cloudStore.ts) there and an in-memory one in tests; both keep the
// same revision rule.
//
// THE TABLE IS AdventureSave (prisma/schema.prisma, prisma/pending/2026-10-07-adventure-save.sql): one row per account
// (userId), the document's version, the document (the same versioned, sanitised, 48 KB-capped save the device keeps:
// save.ts), and updatedAt. updatedAt is the REVISION: every write stamps a new, strictly later one, and a write names the
// revision it was based on (`baseRev`, its ISO string; null for "I saw no row"). A write whose base is not the row's
// current revision changes nothing and answers 409 with the account's copy, so two devices can never overwrite each other
// blind. No new column was needed for it.
//
// THE ORDER OF CHECKS (the Studio save's order, lib/nexus-studio/cloudRoute.ts):
//   1. the switch, ADVENTURE_CLOUD_SAVE_ENABLED: off, every verb is a 404, before the session is read;
//   2. signed in, else 401;
//   3. a rate limit per account, else 429;
//   4. a VERIFIED ADULT (User.dobYear read from the database, the strict rule lib/age/ageRules.ts isVerifiedAdultStrict),
//      else a neutral 403 `device_only`. A teen, an unknown age, a missing year: the save stays on the device, and the
//      AdventureSave table is neither read nor written for them;
//   5. writes: the body capped, parsed, and through the save's own reader (readAdventureSave: the version gate, the shape
//      gate, the size cap, the sanitiser), then the revision.
//
// Logs carry a fixed event name and an error's class name only (lib/privacy/scanSaveGate.ts logGateFailure): never a user
// id or the document. Pure: no prisma, no next/*.

import { ADVENTURE_SAVE_MAX_BYTES, type AdventureSave } from '../contracts';
import { verifiedAdult } from '@/lib/privacy/verifiedAdult';
import { readAdventureSave, type SaveRefusal } from './save';

/** One account's stored row, as the store reads it. */
export interface StoredAdventureSave { version: number; doc: unknown; updatedAt: Date }

export type AdventurePut = { ok: true; updatedAt: Date } | { ok: false; current: StoredAdventureSave | null };

/** One account's save. Every method is scoped by userId; a store never reads across accounts. */
export interface AdventureCloudStore {
  get(userId: string): Promise<StoredAdventureSave | null>;
  /** Compare and set: create when `base` is null and no row exists; update only when the row's updatedAt is `base`; the new
   *  updatedAt is `now`, or 1 ms after the old one when the clock has not moved past it. Anything else changes nothing and
   *  answers the row as it is (null when there is none). */
  put(userId: string, row: { version: number; doc: AdventureSave }, base: Date | null, now: Date): Promise<AdventurePut>;
}

export interface AdventureCloudDeps {
  store: AdventureCloudStore;
  /** The signed-in account, from the session. Null for a guest. */
  userId: string | null;
  /** ADVENTURE_CLOUD_SAVE_ENABLED, read per request on the server. */
  enabled: boolean;
  /** User.dobYear from the database (lib/privacy/scanSaveGate.ts readDobYear). Never the session or the body. */
  dobYear: () => Promise<number | null>;
  /** lib/rate-limit.ts rateLimit, injected. */
  rateLimit: (key: string, limit: number, windowMs: number) => { ok: boolean; retryAfterSec: number };
  /** An opaque per-account tag for the device's sync record (never the user id itself). */
  accountTag: (userId: string) => string;
  now?: Date;
  log?: (event: string, e?: unknown) => void;
}

export interface CloudAnswer { status: number; body: unknown; headers?: Record<string, string> }

/** The device pushes on its own save points (a checkpoint, every 30 s of play, leaving): a handful a minute at most. */
export const ADVENTURE_CLOUD_RATE = {
  write: { minute: { limit: 12, windowMs: 60_000 }, day: { limit: 1_500, windowMs: 86_400_000 } },
  read: { minute: { limit: 30, windowMs: 60_000 } },
} as const;

/** A PUT body is `{ baseRev, save }`: the save's cap plus room for the envelope. */
export const ADVENTURE_CLOUD_BODY_MAX = ADVENTURE_SAVE_MAX_BYTES + 1_024;

/** cyrb53 of a string, base 36 (the Studio save's hash53). Not a security hash: a content fingerprint, and the account tag. */
export function saveHash(s: string): string {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const ch = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

/** A revision as the API carries it: the row's updatedAt, as an ISO string with milliseconds. */
export const revOf = (d: Date): string => d.toISOString();
const REV = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
/** A revision the client sent: null (no row seen), or an ISO time that round-trips exactly. Undefined when it is neither. */
export function parseRev(v: unknown): Date | null | undefined {
  if (v === null) return null;
  if (typeof v !== 'string' || !REV.test(v)) return undefined;
  const d = new Date(v);
  return Number.isFinite(d.getTime()) && d.toISOString() === v ? d : undefined;
}

const NO_STORE = { 'Cache-Control': 'no-store' };
const answer = (status: number, body: unknown, headers: Record<string, string> = {}): CloudAnswer => ({ status, body, headers: { ...NO_STORE, ...headers } });
export const NOT_FOUND: CloudAnswer = answer(404, { error: 'not_found' });

/** The account's copy as the API sends it: sanitised again on the way out. A row this build cannot read (a newer version,
 *  after a rollback) is sent as `save: null` with its revision and the reason, so the device never overwrites it. */
function copyOut(row: StoredAdventureSave | null, now: Date): { save: AdventureSave | null; rev: string | null; unreadable?: SaveRefusal } {
  if (!row) return { save: null, rev: null };
  const r = readAdventureSave(row.doc, now.getTime());
  return r.ok ? { save: r.save, rev: revOf(row.updatedAt) } : { save: null, rev: revOf(row.updatedAt), unreadable: r.reason };
}

/** The switch, sign-in, the rate limit and the age rule: the gate both verbs start with. */
async function gate(d: AdventureCloudDeps, kind: 'read' | 'write'): Promise<{ userId: string; now: Date } | CloudAnswer> {
  if (!d.enabled) return NOT_FOUND;
  if (!d.userId) return answer(401, { error: 'Unauthorized' });
  for (const [name, w] of Object.entries(ADVENTURE_CLOUD_RATE[kind])) {
    const rl = d.rateLimit(`adventure-save:${kind}:${name}:${d.userId}`, w.limit, w.windowMs);
    if (!rl.ok) return answer(429, { error: 'rate_limited' }, { 'Retry-After': String(rl.retryAfterSec) });
  }
  const now = d.now ?? new Date();
  // readDobYear never throws (a failed read is null); a dobYear dep that does is still not an adult
  let dob: number | null = null;
  try { dob = await d.dobYear(); } catch (e) { d.log?.('adventure_save_age_read_failed', e); dob = null; }
  if (!verifiedAdult(dob, now)) return answer(403, { error: 'device_only' });
  return { userId: d.userId, now };
}

async function guarded(d: AdventureCloudDeps, event: string, run: () => Promise<CloudAnswer>): Promise<CloudAnswer> {
  try { return await run(); } catch (e) {
    // a missing table (the SQL not applied: Prisma P2021) lands here too: the device copy stands
    d.log?.(event, e);
    return answer(503, { error: 'save_unavailable' });
  }
}

/** GET /api/adventure/save → { account, save, rev } (save and rev null when the account has none). */
export async function getAdventureCloudSave(d: AdventureCloudDeps): Promise<CloudAnswer> {
  const g = await gate(d, 'read');
  if ('status' in g) return g;
  return guarded(d, 'adventure_save_get_failed', async () =>
    answer(200, { account: d.accountTag(g.userId), ...copyOut(await d.store.get(g.userId), g.now) }));
}

/** PUT /api/adventure/save { baseRev, save } → { account, rev } | 409 { error: 'conflict', account, current }. */
export async function putAdventureCloudSave(d: AdventureCloudDeps, bodyText: string): Promise<CloudAnswer> {
  const g = await gate(d, 'write');
  if ('status' in g) return g;
  if (new TextEncoder().encode(bodyText).length > ADVENTURE_CLOUD_BODY_MAX) return answer(413, { error: 'save_too_large' });
  let body: unknown;
  try { body = JSON.parse(bodyText); } catch { return answer(400, { error: 'bad_json' }); }
  const b = (body && typeof body === 'object' && !Array.isArray(body) ? body : {}) as { baseRev?: unknown; save?: unknown };
  const base = parseRev(b.baseRev);
  if (base === undefined) return answer(400, { error: 'bad_base_rev' });
  const read = readAdventureSave(b.save, g.now.getTime());
  if (!read.ok) {
    if (read.reason === 'oversize') return answer(413, { error: 'save_too_large' });
    if (read.reason === 'version') return answer(400, { error: 'bad_version' });
    return answer(400, { error: 'invalid_save' });
  }
  return guarded(d, 'adventure_save_put_failed', async () => {
    const put = await d.store.put(g.userId, { version: read.save.version, doc: read.save }, base, g.now);
    const account = d.accountTag(g.userId);
    if (!put.ok) return answer(409, { error: 'conflict', account, current: copyOut(put.current, g.now) });
    return answer(200, { account, rev: revOf(put.updatedAt) });
  });
}
