// PUBLISH WITHOUT A DEPLOY: the route handlers (phase 8 of docs/PLAN-FINISH-10PHASE.md; NEXUS-ROADMAP §2.2; owner Q1 A,
// 2026-10-20: "committed JSON first, then live publish").
//
// Behind ONE switch, NEXT_PUBLIC_NEXUS_LIVE_PUBLISH (lib/flags.ts isNexusLivePublishEnabled), default OFF. Off, every route here
// is the same 404 as a route that does not exist and the game never asks for the live list: publishing stays the reviewed JSON
// file the owner commits (published.ts), byte for byte as before.
//
// On:
//   POST /api/studio/publish             Publish: the server gate, then a new live version (the previous one retired).
//   POST /api/studio/publish/unpublish   Unpublish: the live version retired; the mode's shipped places are the list again.
//   POST /api/studio/publish/restore     Restore: the version before the live one (or a named one) live again — one tap.
//   GET  /api/studio/publish             The Studio panel's list (every published venue, its versions, which is live).
//   GET  /api/nexus/published            The players' feed: every live publication, read by the game before a mode loads.
//
// THE SERVER GATE IS THE REVIEW. A live publish reaches players with no PR, so the server runs every check the editor and CI run
// on a committed file — readPublished (published.ts): the export's sanitiser, the cast stripped, the mode / target / spec match,
// and the publish gate (publishGate.ts: keep-out, phone budget, readability) — on the body as sent, before a row is written.
// A Restore re-runs it on the stored version (a gate tightened since is honoured). The feed re-reads every live row through it
// again, and the game reads the feed through it once more (published.ts allPublished): a row that fails is never served.
//
// WHO. The Studio's audience (audience.ts: founder, admin), the role read from the DATABASE on every call. Signed out, or any
// other role: the same 404 the switch gives (so a write route does not confirm it exists). A database error refuses.
//
// HOW FAST. The feed is cached in each server instance for LIVE_FEED_TTL_MS (30 s) and dropped at once on a write in the same
// instance; the browser does not cache it (no-store). So a player who opens the mode's splash sees a publish within 30 s on any
// instance — inside the plan's 60 s.

import { publishDepth, publishModesFor, readPublished, packPublished, type PublishedVenue } from './published';
import { sanitizeVenueExport } from './exportVenue';
import type { PhoneSample } from './publishGate';
import { restoreTarget, type PublicationRow, type PublicationStore } from './publicationStore';
import { targetOf } from './targets';

/** The players' feed is cached this long per server instance (≤ 60 s: the plan's "within 60 s"). */
export const LIVE_FEED_TTL_MS = 30_000;
/** A publish body: a venue export and its phone column. The share route's cap. */
export const PUBLISH_BODY_MAX = 400_000;
/** Writes per account per minute (owner-only; a guard against a stuck button, not a quota). */
export const PUBLISH_RATE = { limit: 12, windowMs: 60_000 } as const;

export interface Answer { status: number; body: unknown; headers?: Record<string, string> }
const json = (status: number, body: unknown, headers?: Record<string, string>): Answer => ({ status, body, headers: { 'Cache-Control': 'no-store', ...(headers ?? {}) } });
const notFound = (): Answer => json(404, { error: 'not_found' });
const notReady = (): Answer => json(503, { error: 'publish_not_ready', message: 'Live publishing is built but its table is not created yet. The owner creates it (docs/OWNER-RUNBOOK.md, "Owner steps for live Studio"). Check and download still works.' });

export interface WriteDeps {
  /** isNexusLivePublishEnabled() */
  enabled: boolean;
  store: PublicationStore;
  /** The session's user id (never from the body), or null. */
  userId: string | null;
  /** audience.ts studioAudienceOk, bound to the database: the flag, then the role read fresh. */
  audienceOk(userId: string): Promise<boolean>;
  rateLimit?(key: string, limit: number, windowMs: number): { ok: boolean; retryAfterSec?: number };
  now?(): Date;
  log?(event: string, e: unknown): void;
}

/** The gate every write passes: the switch, a session, the audience (all three refusals the same 404), then the rate. */
async function admit(d: WriteDeps): Promise<Answer | string> {
  if (!d.enabled || !d.userId) return notFound();
  if (!(await d.audienceOk(d.userId).catch(() => false))) return notFound();
  const rl = d.rateLimit?.(`studio-publish:${d.userId}`, PUBLISH_RATE.limit, PUBLISH_RATE.windowMs);
  if (rl && !rl.ok) return json(429, { error: 'rate_limited' }, { 'Retry-After': String(rl.retryAfterSec ?? 60) });
  return d.userId;
}

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
type Parsed = { ok: true; body: Record<string, unknown> } | { ok: false; answer: Answer };
function parseBody(text: string): Parsed {
  if (text.length > PUBLISH_BODY_MAX) return { ok: false, answer: json(413, { error: 'body_too_large' }) };
  try {
    const b: unknown = JSON.parse(text || '{}');
    return isObj(b) ? { ok: true, body: b } : { ok: false, answer: json(400, { error: 'invalid_body' }) };
  } catch {
    return { ok: false, answer: json(400, { error: 'invalid_json' }) };
  }
}
const KEY = /^[a-z0-9][a-z0-9_-]{0,63}$/i;
const keyOf = (b: Record<string, unknown>): { mode: string; venueId: string } | null =>
  typeof b.mode === 'string' && typeof b.venueId === 'string' && publishDepth(b.mode) && KEY.test(b.venueId) ? { mode: b.mode, venueId: b.venueId } : null;

/** What the Studio shows after a write: the row, without its payload. */
export const rowView = (r: PublicationRow) => ({
  mode: r.mode, venueId: r.venueId, version: r.version, status: r.status, name: (r.payload as PublishedVenue | null)?.venue?.name ?? '',
  createdAt: r.createdAt.toISOString(), liveAt: r.liveAt?.toISOString() ?? null, endedAt: r.endedAt?.toISOString() ?? null,
});

/**
 * The server gate, pure: the body's venue and phone column → a publication, or every reason it is refused. The same checks as a
 * committed file at load (readPublished), run on the publication exactly as it will be stored.
 */
export function gatePublish(body: Record<string, unknown>, now: Date): { ok: true; pub: PublishedVenue } | { ok: false; problems: string[] } {
  const mode = typeof body.mode === 'string' ? body.mode : '';
  const venue = sanitizeVenueExport(body.venue);
  if (!venue || !targetOf(venue.target)) return { ok: false, problems: ['This is not a venue a mode can play.'] };
  if (!publishModesFor(venue.target).some((m) => m.mode === mode)) return { ok: false, problems: [`A ${venue.target} venue cannot be published to "${mode}".`] };
  const p = isObj(body.phone) ? body.phone : null;
  if (!p) return { ok: false, problems: ['Measure the venue on Phone first: a publication carries its phone column.'] };
  const phone: PhoneSample = { drawCalls: Number(p.drawCalls), activeMeshes: Number(p.activeMeshes), textureMb: Number(p.textureMb), skinnedBodies: Number(p.skinnedBodies) };
  // packPublished drops the cast and rounds the column; readPublished then runs the sanitiser and the gate on the result
  const r = readPublished(JSON.parse(JSON.stringify(packPublished(venue, mode, phone, now))));
  return r.ok ? { ok: true, pub: r.pub } : { ok: false, problems: r.problems };
}

export async function publishHandler(d: WriteDeps, text: string): Promise<Answer> {
  const who = await admit(d);
  if (typeof who !== 'string') return who;
  const parsed = parseBody(text);
  if (!parsed.ok) return parsed.answer;
  const g = gatePublish(parsed.body, d.now?.() ?? new Date());
  if (!g.ok) return json(422, { error: 'publish_refused', problems: g.problems });
  if (!(await d.store.ready())) return notReady();
  try {
    const row = await d.store.publish({ mode: g.pub.mode, venueId: g.pub.venue.venueId, payload: g.pub, by: who, now: d.now?.() ?? new Date() });
    invalidateLiveFeed();
    const history = await d.store.history(row.mode, row.venueId);
    return json(200, { published: rowView(row), restore: restoreTarget(history) });
  } catch (e) {
    d.log?.('studio_publish_failed', e);
    return (await d.store.ready()) ? json(500, { error: 'publish_failed' }) : notReady();
  }
}

export async function unpublishHandler(d: WriteDeps, text: string): Promise<Answer> {
  const who = await admit(d);
  if (typeof who !== 'string') return who;
  const parsed = parseBody(text);
  if (!parsed.ok) return parsed.answer;
  const k = keyOf(parsed.body);
  if (!k) return json(400, { error: 'invalid_body' });
  if (!(await d.store.ready())) return notReady();
  try {
    const row = await d.store.unpublish({ ...k, by: who, now: d.now?.() ?? new Date() });
    if (!row) return json(409, { error: 'not_live', message: 'Nothing of this venue is live.' });
    invalidateLiveFeed();
    return json(200, { unpublished: rowView(row), restore: restoreTarget(await d.store.history(k.mode, k.venueId)) });
  } catch (e) {
    d.log?.('studio_unpublish_failed', e);
    return (await d.store.ready()) ? json(500, { error: 'unpublish_failed' }) : notReady();
  }
}

export async function restoreHandler(d: WriteDeps, text: string): Promise<Answer> {
  const who = await admit(d);
  if (typeof who !== 'string') return who;
  const parsed = parseBody(text);
  if (!parsed.ok) return parsed.answer;
  const b = parsed.body;
  const k = keyOf(b);
  if (!k) return json(400, { error: 'invalid_body' });
  if (b.version !== undefined && !(Number.isInteger(b.version) && (b.version as number) > 0)) return json(400, { error: 'invalid_version' });
  if (!(await d.store.ready())) return notReady();
  try {
    const history = await d.store.history(k.mode, k.venueId);
    const version = (b.version as number | undefined) ?? restoreTarget(history);
    const target = history.find((r) => r.version === version);
    if (version === null || !target) return json(409, { error: 'nothing_to_restore', message: 'There is no earlier version of this venue to restore.' });
    // the stored version passes TODAY's gate, or it is not made live again
    const again = readPublished(target.payload);
    if (!again.ok) return json(422, { error: 'restore_refused', problems: again.problems });
    const row = await d.store.makeLive({ ...k, version, by: who, now: d.now?.() ?? new Date() });
    if (!row) return json(409, { error: 'nothing_to_restore' });
    invalidateLiveFeed();
    return json(200, { restored: rowView(row), restore: restoreTarget(await d.store.history(k.mode, k.venueId)) });
  } catch (e) {
    d.log?.('studio_restore_failed', e);
    return (await d.store.ready()) ? json(500, { error: 'restore_failed' }) : notReady();
  }
}

/** The Studio panel's list. 404 off or outside the audience; 503 until the table exists (the panel then says why). */
export async function listHandler(d: WriteDeps): Promise<Answer> {
  if (!d.enabled || !d.userId || !(await d.audienceOk(d.userId).catch(() => false))) return notFound();
  if (!(await d.store.ready())) return notReady();
  try {
    return json(200, { live: true, items: await d.store.summaries(50) });
  } catch (e) {
    d.log?.('studio_publish_list_failed', e);
    return notReady();
  }
}

// ── the players' feed ────────────────────────────────────────────────────────────────────────────────────────────────

let feedMemo: { at: number; pubs: PublishedVenue[] } | null = null;
/** A write in this instance shows on its next feed at once. */
export function invalidateLiveFeed(): void { feedMemo = null; }

/**
 * GET /api/nexus/published. Off: 404 (the game is not asking: its own switch is the same variable). On: every live publication
 * that passes readPublished today, newest live first. Before the table exists, or on a database error: 503, and the game keeps
 * the reviewed JSON. No session needed: a publication is the game's own content, with no account id and no look code in it.
 */
export async function feedHandler(d: { enabled: boolean; store: PublicationStore; nowMs?: number; log?(event: string, e: unknown): void }): Promise<Answer> {
  if (!d.enabled) return notFound();
  const now = d.nowMs ?? Date.now();
  if (feedMemo && now - feedMemo.at < LIVE_FEED_TTL_MS) return json(200, { live: true, publications: feedMemo.pubs });
  if (!(await d.store.ready(now))) return json(503, { live: false, error: 'publish_not_ready' });
  try {
    const pubs: PublishedVenue[] = [];
    for (const row of await d.store.live()) {
      const r = readPublished(row.payload);
      if (r.ok && r.pub.mode === row.mode && r.pub.venue.venueId === row.venueId) pubs.push(r.pub);
      else d.log?.('studio_feed_row_refused', new Error(r.ok ? 'key_mismatch' : 'gate'));
    }
    feedMemo = { at: now, pubs };
    return json(200, { live: true, publications: pubs });
  } catch (e) {
    d.log?.('studio_feed_failed', e);
    return json(503, { live: false, error: 'feed_unavailable' });
  }
}

/** Tests: forget the feed cache. */
export function resetLiveFeedMemo(): void { feedMemo = null; }
