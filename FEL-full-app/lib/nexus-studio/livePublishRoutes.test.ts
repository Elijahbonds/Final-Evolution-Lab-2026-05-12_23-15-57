// finish-p8: the REAL route modules (/studio's layout, the publish routes, the players' feed) with the session, the database's
// role column and the store as stand-ins. Per role: founder and admin open /studio and publish; every other signed-in role gets
// the same 404 a guest gets with the switch off — on the page and on every write route — and a role changed in the database
// after sign-in takes effect on the next request.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../babylon/scene/EnvironmentIBL', () => ({ mountEnvironmentIBL: () => () => {} }));

const m = vi.hoisted(() => ({ session: null as unknown, role: 'admin' as string | null, reads: 0 }));
vi.mock('next-auth', () => ({ getServerSession: vi.fn(async () => m.session) }));
vi.mock('@/lib/auth', () => ({ authOptions: {} }));
vi.mock('@/lib/db', () => ({
  prisma: { user: { findUnique: vi.fn(async () => { m.reads++; return m.role === null ? null : { role: m.role }; }) } },
}));
vi.mock('next/navigation', () => ({
  notFound: () => { throw new Error('NOT_FOUND'); },
  redirect: (to: string) => { throw new Error(`REDIRECT ${to}`); },
}));
vi.mock('@/lib/rate-limit', () => ({ rateLimit: () => ({ ok: true, retryAfterSec: 0 }) }));   // the limiter is the handlers' test's
const mem = vi.hoisted(() => ({ store: null as unknown }));
vi.mock('./publicationStore', async (orig) => {
  const real = await orig<typeof import('./publicationStore')>();
  return { ...real, rawPublicationStore: () => mem.store };
});

import StudioLayout from '@/app/studio/layout';
import * as publishRoute from '@/app/api/studio/publish/route';
import * as unpublishRoute from '@/app/api/studio/publish/unpublish/route';
import * as restoreRoute from '@/app/api/studio/publish/restore/route';
import * as feedRoute from '@/app/api/nexus/published/route';
import { exportVenue } from './exportVenue';
import { resetLiveFeedMemo } from './livePublish';
import { memoryPublicationStore } from './publicationStore';
import { everyKindVenue, placed } from '@/tests/helpers/nexusStudio';

const PHONE = { drawCalls: 65, activeMeshes: 58, textureMb: 53, skinnedBodies: 4 };
const venue = (() => {
  const v = everyKindVenue();
  v.objects = v.objects.filter((o) => o.type !== 'decal');
  v.objects.push(placed('decal:scuff', [-12, 0, 12]));
  return exportVenue(v, null, []);
})();
const post = (o: unknown) => new Request('http://x/api', { method: 'POST', body: JSON.stringify(o) });
const call = async (r: Response) => ({ status: r.status, body: await r.json() });
const openStudio = async (): Promise<string> => { try { await StudioLayout({ children: 'STUDIO' }); return 'OPEN'; } catch (e) { return (e as Error).message; } };
const publishNow = async () => call(await publishRoute.POST(post({ mode: 'tiebreak', venue, phone: PHONE })));
const feed = async () => call(await feedRoute.GET());

let store: ReturnType<typeof memoryPublicationStore>;
beforeEach(() => {
  vi.stubEnv('NEXUS_STUDIO_ENABLED', '1');
  vi.stubEnv('NEXT_PUBLIC_NEXUS_LIVE_PUBLISH', '1');
  store = memoryPublicationStore();
  mem.store = store;
  m.session = { user: { id: 'u1' } };
  m.role = 'admin';
  m.reads = 0;
  resetLiveFeedMemo();
});
afterEach(() => vi.unstubAllEnvs());

describe('per role, on the page and on every write route', () => {
  it('founder and admin: /studio opens, Publish, Unpublish and Restore answer 200, the feed shows the venue', async () => {
    for (const role of ['founder', 'admin']) {
      store.rows.length = 0;
      resetLiveFeedMemo();
      m.role = role;
      expect(await openStudio(), role).toBe('OPEN');
      expect((await publishNow()).status, role).toBe(200);
      expect((await publishNow()).body, role).toMatchObject({ published: { version: 2 }, restore: 1 });
      expect((await feed()).body.publications.map((p: { venue: { name: string } }) => p.venue.name), role).toEqual([venue.name]);
      expect((await call(await restoreRoute.POST(post({ mode: 'tiebreak', venueId: venue.venueId })))).body, role).toMatchObject({ restored: { version: 1 } });
      expect((await call(await unpublishRoute.POST(post({ mode: 'tiebreak', venueId: venue.venueId })))).status, role).toBe(200);
      expect((await feed()).body.publications, role).toEqual([]);
      expect((await call(await publishRoute.GET())).status, role).toBe(200);
    }
  });
  it('every other role (and a session that only CLAIMS admin): the same 404 on the page and on every route; nothing written', async () => {
    // the guest's answers with the switch off: the reference every other answer must equal
    vi.stubEnv('NEXUS_STUDIO_ENABLED', '');
    vi.stubEnv('NEXT_PUBLIC_NEXUS_LIVE_PUBLISH', '');
    m.session = null;
    const guestPage = await openStudio();
    const guestApi = await publishNow();
    expect(guestPage).toBe('NOT_FOUND');
    expect(guestApi).toEqual({ status: 404, body: { error: 'not_found' } });
    vi.stubEnv('NEXUS_STUDIO_ENABLED', '1');
    vi.stubEnv('NEXT_PUBLIC_NEXUS_LIVE_PUBLISH', '1');
    for (const role of ['user', 'mod', 'coach', 'owner', 'Admin', null]) {
      m.session = { user: { id: 'u2', role: 'admin' } };
      m.role = role;
      expect(await openStudio(), String(role)).toBe(guestPage);
      expect(await publishNow(), String(role)).toEqual(guestApi);
      expect(await call(await unpublishRoute.POST(post({ mode: 'tiebreak', venueId: venue.venueId }))), String(role)).toEqual(guestApi);
      expect(await call(await restoreRoute.POST(post({ mode: 'tiebreak', venueId: venue.venueId }))), String(role)).toEqual(guestApi);
      expect(await call(await publishRoute.GET()), String(role)).toEqual(guestApi);
    }
    // signed out with the switch on: the write routes give the same 404 too (the page sends a guest to sign in, as before)
    m.session = null;
    expect(await publishNow()).toEqual(guestApi);
    expect(await openStudio()).toBe('REDIRECT /login?next=%2Fstudio');
    expect(store.rows).toHaveLength(0);
  });
  it('a role changed in the database after sign-in takes effect on the next request, page and routes alike', async () => {
    m.role = 'admin';
    expect(await openStudio()).toBe('OPEN');
    expect((await publishNow()).status).toBe(200);
    m.role = 'user';
    expect(await openStudio()).toBe('NOT_FOUND');
    expect((await publishNow()).status).toBe(404);
    expect((await call(await restoreRoute.POST(post({ mode: 'tiebreak', venueId: venue.venueId })))).status).toBe(404);
    m.role = 'founder';
    expect(await openStudio()).toBe('OPEN');
    expect((await publishNow()).status).toBe(200);
    expect(m.reads).toBe(7);   // one database read per request: never the session's word
  });
});

describe('the switch and the table', () => {
  it('switch off: the feed and the routes are 404 even for the owner, and /studio still opens (the editor is its own switch)', async () => {
    vi.stubEnv('NEXT_PUBLIC_NEXUS_LIVE_PUBLISH', '');
    expect(await feed()).toEqual({ status: 404, body: { error: 'not_found' } });
    expect((await publishNow()).status).toBe(404);
    expect(await openStudio()).toBe('OPEN');
  });
  it('the feed needs no session (public by design) and is never cached by the browser', async () => {
    m.session = null;
    const r = await feedRoute.GET();
    expect(r.status).toBe(200);
    expect(r.headers.get('cache-control')).toBe('no-store');
  });
  it('no table yet: every route 503, the feed says not live (the game keeps the reviewed JSON)', async () => {
    mem.store = { ...memoryPublicationStore(), ready: async () => false };
    expect((await publishNow()).body).toMatchObject({ error: 'publish_not_ready' });
    expect(await feed()).toMatchObject({ status: 503, body: { live: false } });
  });
});
