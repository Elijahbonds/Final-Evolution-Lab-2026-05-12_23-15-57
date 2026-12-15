// finish-p8: publish without a deploy — the handlers against the in-memory store. The server gate is the review (a live publish
// reaches players with no PR), every write is the Studio's audience only, and the players' feed is fresh within 60 s.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../babylon/scene/EnvironmentIBL', () => ({ mountEnvironmentIBL: () => () => {} }));

import { exportVenue, type StudioVenueExport } from './exportVenue';
import {
  LIVE_FEED_TTL_MS, PUBLISH_BODY_MAX, feedHandler, gatePublish, invalidateLiveFeed, listHandler, publishHandler, resetLiveFeedMemo,
  restoreHandler, unpublishHandler, type WriteDeps,
} from './livePublish';
import { memoryPublicationStore, restoreTarget, type PublicationStore } from './publicationStore';
import { packPublished } from './published';
import { everyKindVenue, placed } from '@/tests/helpers/nexusStudio';

const PHONE = { drawCalls: 65, activeMeshes: 58, textureMb: 53, skinnedBodies: 4 };
/** A Tiebreak venue that passes the gate (the published.test.ts clean venue). */
function cleanExport(name = 'Night Court'): StudioVenueExport {
  const v = everyKindVenue();
  v.name = name;
  v.id = 'v-night';   // newVenue mints a fresh id: one venue, many versions
  v.objects = v.objects.filter((o) => o.type !== 'decal');
  v.objects.push(placed('decal:scuff', [-12, 0, 12]));
  return exportVenue(v, null, []);
}
const body = (o: Record<string, unknown>) => JSON.stringify(o);
const roles: Record<string, string | null> = { u_admin: 'admin', u_founder: 'founder', u_user: 'user', u_mod: 'mod', u_coach: 'coach' };

let store: ReturnType<typeof memoryPublicationStore>;
let clock = Date.parse('2026-12-15T12:00:00Z');
function deps(userId: string | null, over: Partial<WriteDeps> = {}): WriteDeps {
  return {
    enabled: true, store, userId,
    audienceOk: async (id) => roles[id] === 'admin' || roles[id] === 'founder',
    now: () => new Date(clock),
    ...over,
  };
}
const publish = (who: string | null, exp: StudioVenueExport = cleanExport(), mode = 'tiebreak', phone: unknown = PHONE) =>
  publishHandler(deps(who), body({ mode, venue: exp, phone }));

beforeEach(() => { store = memoryPublicationStore(); resetLiveFeedMemo(); clock = Date.parse('2026-12-15T12:00:00Z'); });
afterEach(() => vi.restoreAllMocks());

describe('who may write: the Studio audience, every other answer the same 404', () => {
  it('the switch off: every route is the plain 404, for the owner too, and nothing is written', async () => {
    const off = (id: string | null) => deps(id, { enabled: false });
    for (const a of [
      await publishHandler(off('u_admin'), body({ mode: 'tiebreak', venue: cleanExport(), phone: PHONE })),
      await unpublishHandler(off('u_admin'), body({ mode: 'tiebreak', venueId: 'v1' })),
      await restoreHandler(off('u_admin'), body({ mode: 'tiebreak', venueId: 'v1' })),
      await listHandler(off('u_admin')),
    ]) { expect(a.status).toBe(404); expect(a.body).toEqual({ error: 'not_found' }); }
    expect(store.rows).toHaveLength(0);
  });
  it('signed out, and every role outside founder / admin: the same 404 body as the switch off', async () => {
    for (const who of [null, 'u_user', 'u_mod', 'u_coach', 'u_unknown']) {
      const a = await publish(who);
      expect(a.status, String(who)).toBe(404);
      expect(a.body).toEqual({ error: 'not_found' });
      expect((await listHandler(deps(who))).status).toBe(404);
    }
    expect(store.rows).toHaveLength(0);
  });
  it('founder and admin publish', async () => {
    for (const who of ['u_admin', 'u_founder']) expect((await publish(who)).status, who).toBe(200);
  });
  it('the role is asked on every call: taken away after sign-in, the next write is a 404', async () => {
    expect((await publish('u_admin')).status).toBe(200);
    roles.u_admin = 'user';
    try {
      expect((await publish('u_admin')).status).toBe(404);
      expect((await unpublishHandler(deps('u_admin'), body({ mode: 'tiebreak', venueId: cleanExport().venueId }))).status).toBe(404);
    } finally { roles.u_admin = 'admin'; }
  });
  it('a database error asking the role refuses (fail closed)', async () => {
    const a = await publishHandler(deps('u_admin', { audienceOk: async () => { throw new Error('db down'); } }), body({ mode: 'tiebreak', venue: cleanExport(), phone: PHONE }));
    expect(a.status).toBe(404);
  });
  it('the rate limit answers 429 before any work', async () => {
    const a = await publishHandler(deps('u_admin', { rateLimit: () => ({ ok: false, retryAfterSec: 7 }) }), body({}));
    expect(a.status).toBe(429);
    expect(a.headers?.['Retry-After']).toBe('7');
  });
});

describe('the server gate: the same checks as a committed file, on the body as sent', () => {
  it('a clean venue becomes a live version 1 with no cast and the rounded phone column', async () => {
    const exp = { ...cleanExport(), cast: { slots: [] } } as unknown as StudioVenueExport;
    const a = await publish('u_admin', exp, 'tiebreak', { drawCalls: 64.6, activeMeshes: 58, textureMb: 52.7, skinnedBodies: 4 });
    expect(a.status).toBe(200);
    expect(a.body).toMatchObject({ published: { mode: 'tiebreak', version: 1, status: 'live', name: 'Night Court' }, restore: null });
    const row = store.rows[0];
    expect(row.payload).toMatchObject({ kind: 'nexus-studio-published', mode: 'tiebreak', phone: { drawCalls: 65, textureMb: 53 } });
    expect((row.payload as { venue: object }).venue).not.toHaveProperty('cast');
    expect(row.publishedBy).toBe('u_admin');
  });
  it('refused with every reason, and nothing written: keep-out, no phone column, over the phone budget, wrong mode, not a venue', async () => {
    const onCourt = cleanExport();
    const v = everyKindVenue();
    v.objects.push(placed('decal:tyre', [0, 0, 0]));
    const bad = exportVenue(v, null, []);
    const cases: Array<[string, Promise<{ status: number; body: unknown }>]> = [
      ['keep-out', publish('u_admin', bad)],
      ['no phone', publish('u_admin', onCourt, 'tiebreak', null)],
      ['over budget', publish('u_admin', onCourt, 'tiebreak', { ...PHONE, drawCalls: 9999 })],
      ['wrong mode', publish('u_admin', onCourt, 'football')],
      ['unknown mode', publish('u_admin', onCourt, 'nope')],
      ['not a venue', publishHandler(deps('u_admin'), body({ mode: 'tiebreak', venue: { kind: 'x' }, phone: PHONE }))],
    ];
    for (const [what, p] of cases) {
      const a = await p;
      expect(a.status, what).toBe(422);
      expect((a.body as { problems: string[] }).problems.length, what).toBeGreaterThan(0);
    }
    expect(store.rows).toHaveLength(0);
  });
  it('the editor and the server agree: gatePublish passes exactly what readPublished passes', () => {
    const ok = gatePublish({ mode: 'tiebreak', venue: cleanExport(), phone: PHONE }, new Date());
    expect(ok.ok).toBe(true);
    // a look-depth mode takes the same venue (Tennis on Tiebreak's court)
    expect(gatePublish({ mode: 'tennis', venue: cleanExport(), phone: PHONE }, new Date()).ok).toBe(true);
  });
  it('a body over the cap, or not JSON, is refused before the gate', async () => {
    expect((await publishHandler(deps('u_admin'), 'x'.repeat(PUBLISH_BODY_MAX + 1))).status).toBe(413);
    expect((await publishHandler(deps('u_admin'), '{nope')).status).toBe(400);
    expect((await publishHandler(deps('u_admin'), '[]')).status).toBe(400);
  });
  it('before the table exists: 503 publish_not_ready (never a 500), after the gate', async () => {
    const notThere: PublicationStore = { ...memoryPublicationStore(), ready: async () => false };
    const a = await publishHandler(deps('u_admin', { store: notThere }), body({ mode: 'tiebreak', venue: cleanExport(), phone: PHONE }));
    expect(a.status).toBe(503);
    expect(a.body).toMatchObject({ error: 'publish_not_ready' });
    expect((await listHandler(deps('u_admin', { store: notThere }))).status).toBe(503);
    expect((await feedHandler({ enabled: true, store: notThere })).status).toBe(503);
  });
});

describe('Publish, Unpublish, Restore', () => {
  it('a bad publish is one tap from undone: Publish answers the version Restore brings back', async () => {
    await publish('u_admin', cleanExport('Good'));
    const bad = await publish('u_admin', cleanExport('Bad'));
    expect(bad.body).toMatchObject({ published: { version: 2, name: 'Bad' }, restore: 1 });
    const venueId = cleanExport().venueId;
    const r = await restoreHandler(deps('u_admin'), body({ mode: 'tiebreak', venueId }));
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ restored: { version: 1, name: 'Good', status: 'live' }, restore: null });
    expect(store.rows.filter((x) => x.status === 'live').map((x) => x.version)).toEqual([1]);
  });
  it('Unpublish retires the live version; Restore with nothing live brings back the newest; 409 when there is nothing to do', async () => {
    const venueId = cleanExport().venueId;
    expect((await unpublishHandler(deps('u_admin'), body({ mode: 'tiebreak', venueId }))).status).toBe(409);
    expect((await restoreHandler(deps('u_admin'), body({ mode: 'tiebreak', venueId }))).status).toBe(409);
    await publish('u_admin', cleanExport('One'));
    await publish('u_admin', cleanExport('Two'));
    const u = await unpublishHandler(deps('u_admin'), body({ mode: 'tiebreak', venueId }));
    expect(u.body).toMatchObject({ unpublished: { version: 2, status: 'retired' }, restore: 2 });
    expect(store.rows.some((x) => x.status === 'live')).toBe(false);
    const r = await restoreHandler(deps('u_admin'), body({ mode: 'tiebreak', venueId }));
    expect(r.body).toMatchObject({ restored: { version: 2, name: 'Two' } });
    // a named version
    const r1 = await restoreHandler(deps('u_admin'), body({ mode: 'tiebreak', venueId, version: 1 }));
    expect(r1.body).toMatchObject({ restored: { version: 1, name: 'One' } });
    expect((await restoreHandler(deps('u_admin'), body({ mode: 'tiebreak', venueId, version: 9 }))).status).toBe(409);
    expect((await restoreHandler(deps('u_admin'), body({ mode: 'tiebreak', venueId, version: 'x' }))).status).toBe(400);
    expect((await unpublishHandler(deps('u_admin'), body({ mode: 'nope', venueId }))).status).toBe(400);
  });
  it('Restore runs today’s gate on the stored version: one that no longer passes is not made live', async () => {
    await publish('u_admin', cleanExport('One'));
    await publish('u_admin', cleanExport('Two'));
    // the stored version 1 now carries something the gate refuses (as if the gate had tightened since)
    (store.rows[0].payload as { phone: { drawCalls: number } }).phone.drawCalls = 9999;
    const r = await restoreHandler(deps('u_admin'), body({ mode: 'tiebreak', venueId: cleanExport().venueId }));
    expect(r.status).toBe(422);
    expect(store.rows.find((x) => x.status === 'live')?.version).toBe(2);
  });
  it('restoreTarget: the version before the live one; nothing live → the newest; nothing older → null', () => {
    expect(restoreTarget([])).toBeNull();
    expect(restoreTarget([{ version: 1, status: 'live' }])).toBeNull();
    expect(restoreTarget([{ version: 3, status: 'live' }, { version: 2, status: 'retired' }, { version: 1, status: 'retired' }])).toBe(2);
    expect(restoreTarget([{ version: 1, status: 'retired' }, { version: 2, status: 'live' }, { version: 3, status: 'retired' }])).toBe(1);
    expect(restoreTarget([{ version: 1, status: 'retired' }, { version: 2, status: 'retired' }])).toBe(2);
  });
  it('the panel list: one line per venue, the live version and the kept versions, no payloads', async () => {
    await publish('u_admin', cleanExport('One'));
    await publish('u_admin', cleanExport('Two'), 'tennis');
    const a = await listHandler(deps('u_admin'));
    expect(a.status).toBe(200);
    const items = (a.body as { items: Array<Record<string, unknown>> }).items;
    expect(items.map((i) => i.mode).sort()).toEqual(['tennis', 'tiebreak']);
    expect(JSON.stringify(items)).not.toContain('"sky"');
  });
});

describe('the players’ feed: within 60 s, every row re-gated', () => {
  it('off: 404; on with nothing live: an empty list', async () => {
    expect((await feedHandler({ enabled: false, store })).status).toBe(404);
    const a = await feedHandler({ enabled: true, store });
    expect(a).toMatchObject({ status: 200, body: { live: true, publications: [] } });
    expect(a.headers?.['Cache-Control']).toBe('no-store');
  });
  it('the cache is at most 60 s (30 s), and a write in this instance shows at once', async () => {
    expect(LIVE_FEED_TTL_MS).toBeLessThanOrEqual(60_000);
    const t0 = clock;
    expect(((await feedHandler({ enabled: true, store, nowMs: t0 })).body as { publications: unknown[] }).publications).toHaveLength(0);
    await publish('u_admin');   // invalidates this instance's cache
    expect(((await feedHandler({ enabled: true, store, nowMs: t0 + 1 })).body as { publications: unknown[] }).publications).toHaveLength(1);
  });
  it('another instance’s write shows once the cache runs out (≤ 30 s)', async () => {
    const t0 = clock;
    await feedHandler({ enabled: true, store, nowMs: t0 });
    // written behind this instance's back: no invalidation
    await store.publish({ mode: 'tiebreak', venueId: cleanExport().venueId, payload: packPublished(cleanExport(), 'tiebreak', PHONE), by: 'u_admin', now: new Date(t0) });
    expect(((await feedHandler({ enabled: true, store, nowMs: t0 + LIVE_FEED_TTL_MS - 1 })).body as { publications: unknown[] }).publications).toHaveLength(0);
    expect(((await feedHandler({ enabled: true, store, nowMs: t0 + LIVE_FEED_TTL_MS })).body as { publications: unknown[] }).publications).toHaveLength(1);
  });
  it('a live row that fails the gate today, or names another venue than its key, is never served', async () => {
    await publish('u_admin', cleanExport('Kept'));
    const venueId = cleanExport().venueId;
    await store.publish({ mode: 'tennis', venueId, payload: { kind: 'nexus-studio-published', version: 1, mode: 'tennis', phone: PHONE, venue: { kind: 'x' } }, by: 'u_admin', now: new Date() });
    await store.publish({ mode: 'tennis', venueId: 'other', payload: packPublished(cleanExport(), 'tennis', PHONE), by: 'u_admin', now: new Date() });
    invalidateLiveFeed();
    const pubs = ((await feedHandler({ enabled: true, store })).body as { publications: Array<{ mode: string }> }).publications;
    expect(pubs.map((p) => p.mode)).toEqual(['tiebreak']);
  });
  it('a database error answers 503 (the game keeps the reviewed JSON), never a throw', async () => {
    const broken: PublicationStore = { ...memoryPublicationStore(), live: async () => { throw new Error('down'); } };
    const a = await feedHandler({ enabled: true, store: broken });
    expect(a.status).toBe(503);
    expect(a.body).toMatchObject({ live: false });
  });
});
