// quality pass 6, item #45: where "last time" comes from. The reveal reads the re-screen an adult chose to keep, through a new
// read-only GET beside the existing save. It stands behind the SAME gate as the save (canSaveScanNumbers): signed in, a verified
// adult, opted in. A teen, an unknown age and an adult who never opted in are refused, and the read writes nothing.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ session: null as unknown, prisma: null as any }));
vi.mock('next-auth', () => ({ getServerSession: async () => h.session }));
vi.mock('@/lib/auth', () => ({ authOptions: {} }));
vi.mock('@/lib/db', () => ({ prisma: new Proxy({}, { get: (_t, p) => (p === 'then' ? undefined : h.prisma[p]) }) }));

import { GET } from '@/app/api/mirror/screen-history/route';
import { loadLastAdultScreen } from '@/lib/privacy/screenHistoryClient';
import { newSpyDb, seedUser, spyPrisma, writesOf } from '@/tests/helpers/writeSpyDb';
import { buildReveal, runFromSaved } from './rescreenReveal';

const UID = 'u-reveal-1';
const YEAR = new Date().getFullYear();
function db(dobYear: number | null, optedIn: boolean) {
  const d = newSpyDb();
  seedUser(d, UID, dobYear);
  if (optedIn) (d.tables.scanSaveOptIn ??= []).push({ id: 'opt-1', userId: UID, scope: 'jump_numbers', granted: true, revokedAt: null, coachShares: null });
  const scan = (id: string, kind: string, at: string, userId = UID) => ({ id, userId, kind, createdAt: new Date(at), metrics: { runId: id, checks: [{ id: 'ohs.kneeCave', band: 'yellow' }], flags: [], jumpBestIn: 18 } });
  d.tables.workoutScan = [
    scan('run-old', 'rescreen', '2026-10-01T10:00:00Z'), scan('run-new', 'rescreen', '2026-11-20T10:00:00Z'), scan('run-mid', 'rescreen', '2026-11-01T10:00:00Z'),
    scan('run-older', 'rescreen', '2026-09-01T10:00:00Z'), scan('mirror-1', 'mirror_screen', '2026-12-01T10:00:00Z'), scan('theirs', 'rescreen', '2026-12-10T10:00:00Z', 'someone-else'),
  ];
  h.prisma = spyPrisma(d);
  return d;
}

describe('GET /api/mirror/screen-history', () => {
  beforeEach(() => { h.session = { user: { id: UID } }; vi.spyOn(console, 'warn').mockImplementation(() => {}); });

  it('signed out: 401', async () => {
    db(1990, true); h.session = null;
    expect((await GET()).status).toBe(401);
  });
  it.each([['a 15-year-old', YEAR - 15, true], ['an unknown age', null, true], ['a year gap of exactly 18', YEAR - 18, true], ['an adult who has not opted in', 1990, false]] as const)('%s: refused, no rows handed back', async (_n, dobYear, opted) => {
    const d = db(dobYear, opted);
    const res = await GET();
    expect(res.status).toBe(403);
    expect(JSON.stringify(await res.json())).not.toContain('run-');
    expect(writesOf(d)).toEqual([]);
  });
  it('an opted-in adult: their own re-screens only, newest first, at most 3, and nothing is written', async () => {
    const d = db(1990, true);
    const res = await GET();
    expect(res.status).toBe(200);
    const body = (await res.json()) as { runs: { at: string; metrics: { runId: string } }[] };
    expect(body.runs.map((r) => r.metrics.runId)).toEqual(['run-new', 'run-mid', 'run-old']);
    expect(body.runs[0].at).toBe('2026-11-20T10:00:00.000Z');
    expect(writesOf(d)).toEqual([]);
  });
  it('a failed read: 503 and no rows', async () => {
    const d = db(1990, true);
    const real = spyPrisma(d);
    h.prisma = new Proxy(real, { get: (t, p) => (p === 'workoutScan' ? { findMany: async () => { throw new Error('db down'); } } : t[p]) });
    const res = await GET();
    expect(res.status).toBe(503);
    expect((await res.json()).runs).toEqual([]);
  });
});

describe('loadLastAdultScreen', () => {
  const json = (body: unknown, ok = true) => ({ ok, json: async () => body }) as Response;
  const runs = [{ at: '2026-12-22T09:00:00.000Z', metrics: { runId: 'today', checks: [{ id: 'ohs.kneeCave', band: 'green' }] } }, { at: '2026-11-20T10:00:00.000Z', metrics: { runId: 'run-new', checks: [{ id: 'ohs.kneeCave', band: 'yellow' }], jumpBestIn: 18 } }];
  const fetcher = (status: unknown, history: unknown = { runs }) => vi.fn(async (url: RequestInfo | URL) => (String(url) === '/api/account/scan-save' ? json(status) : json(history)));

  it('an opted-in verified adult gets the newest run that is not today\'s own', async () => {
    const f = fetcher({ verifiedAdult: true, optedIn: true });
    const last = await loadLastAdultScreen('today', f as unknown as typeof fetch);
    expect(last).toEqual(runs[1]);
    expect(f.mock.calls.map((c) => String(c[0]))).toEqual(['/api/account/scan-save', '/api/mirror/screen-history']);
    // and it feeds the reveal
    const reveal = buildReveal(runFromSaved(last!.metrics, last!.at), { checks: [{ id: 'ohs.kneeCave', band: 'green' }], trust: [{ id: 'ohs.kneeCave', level: 'high', reasons: [] }] })!;
    expect(reveal.rows[0]).toMatchObject({ last: 'Yellow', today: 'Green', verdict: 'win', trust: 'medium' });
    expect(reveal.lastAt).toBe('2026-11-20T10:00:00.000Z');
  });
  it.each([['not a verified adult', { verifiedAdult: false, optedIn: true }], ['not opted in', { verifiedAdult: true, optedIn: false }], ['a truthy non-boolean', { verifiedAdult: 'yes', optedIn: 1 }], ['an empty answer', {}]])('%s: null, and the history is never asked for', async (_n, status) => {
    const f = fetcher(status);
    expect(await loadLastAdultScreen('today', f as unknown as typeof fetch)).toBeNull();
    expect(f).toHaveBeenCalledTimes(1);
  });
  it('only today\'s run saved, a refused read, junk and a thrown fetch are all null', async () => {
    expect(await loadLastAdultScreen('today', fetcher({ verifiedAdult: true, optedIn: true }, { runs: [runs[0]] }) as unknown as typeof fetch)).toBeNull();
    expect(await loadLastAdultScreen('today', fetcher({ verifiedAdult: true, optedIn: true }, { runs: 'x' }) as unknown as typeof fetch)).toBeNull();
    expect(await loadLastAdultScreen('today', fetcher({ verifiedAdult: true, optedIn: true }, { runs: [null, { at: 1 }] }) as unknown as typeof fetch)).toBeNull();
    const refused = vi.fn(async (url: RequestInfo | URL) => (String(url) === '/api/account/scan-save' ? json({ verifiedAdult: true, optedIn: true }) : json({}, false)));
    expect(await loadLastAdultScreen('today', refused as unknown as typeof fetch)).toBeNull();
    expect(await loadLastAdultScreen('today', (async () => { throw new Error('offline'); }) as unknown as typeof fetch)).toBeNull();
  });
});
