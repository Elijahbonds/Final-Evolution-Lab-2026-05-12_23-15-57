// SHIP-FIX-1 F1/F2 (Cyber SHIP-2026-11-30, /workspace/fel-cyber/SHIP-2026-11-30-PR-REVIEW.md): POST /api/sessions, DRIVEN (no
// database), with the Physics Arena server XP switch ARENA_XP_ENABLED (lib/flags.ts) off and on. Off (the default): an arena
// run is recorded unpaid (NO_RULES) — no XP, no shards, no Lab Credits, no season XP. On: paid XP as before. Every other mode
// is unchanged. The mocks below are copied verbatim from lib/sessions-route.test.ts (lines 17-237); that file is not edited.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  profile: {} as Record<string, unknown>,
  updates: [] as Array<Record<string, unknown>>,
  sessions: [] as Array<Record<string, unknown>>,
  lc: [] as Array<Record<string, unknown>>,
  prqRows: [] as Array<Record<string, unknown>>,
  season: [] as Array<Record<string, unknown>>,
  mastery: [] as Array<Record<string, unknown>>,
  events: [] as Array<Record<string, unknown>>,
  /** MUSIC-SUITE P2 FIX PASS: the duels the route can find (competitionMatch.findUnique), by id. */
  matches: {} as Record<string, Record<string, unknown>>,
  /** MUSIC-SUITE P3: the creation branch's conditional streak writes (prisma.playerProfile.updateMany). */
  creationWrites: [] as Array<{ where: Record<string, unknown>; data: Record<string, unknown> }>,
  /** MUSIC-SUITE P3: when set, the profile a request reads (a stale read racing another request); h.profile is the row. */
  staleRead: null as Record<string, unknown> | null,
  /** STREAK-CLAIM-RACE: the play path's conditional streak writes inside the paying transaction (tx.playerProfile.updateMany). */
  streakWrites: [] as Array<{ where: Record<string, unknown>; data: Record<string, unknown> }>,
  /** MUSIC-SUITE P6 FIX PASS: the duels' MatchEvents (attempts, the pay-once claim) and the row locks the claim took. */
  matchEvents: [] as Array<{ matchId: string; userId: string | null; eventType: string; payload: string; seq: number; createdAt: Date }>,
  locks: [] as string[],
  /** MERGE (2026-09-28): runs when the paying transaction takes a duel's row lock — a rival session committing its claim
   *  between this post's early check and its own claim (the race the lock exists for). */
  onLock: null as ((matchId: string) => void) | null,
  /** ECONOMY-SESSIONS-HARDEN: the SessionRun rows, by id; the SessionGrant ledger (unique on user, run, grant); the wallet's
   *  session earns; every write in order (to prove the ledger is written before any balance). */
  runs: {} as Record<string, Record<string, unknown>>,
  grants: [] as Array<Record<string, unknown>>,
  wallet: [] as Array<Record<string, unknown>>,
  writes: [] as string[],
  /** The score rules the route checks against (null = open: any integer score, any length, every catalogue mode). */
  rules: null as Record<string, unknown> | null,
}));

vi.mock('next-auth', () => ({ getServerSession: async () => ({ user: { id: 'u1' } }) }));
vi.mock('@/lib/auth', () => ({ authOptions: {} }));
vi.mock('@/lib/db', () => {
  const runUpdateMany = async ({ where, data }: { where: { id: string; status?: string }; data: Record<string, unknown> }) => {
    const r = h.runs[where.id];
    if (!r || (where.status !== undefined && r.status !== where.status)) return { count: 0 };
    Object.assign(r, data);
    h.writes.push(`run:${String(data.status)}`);
    return { count: 1 };
  };
  const tx = {
    sessionRun: {
      updateMany: runUpdateMany,
      update: async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => { Object.assign(h.runs[where.id], data); h.writes.push('run:result'); return h.runs[where.id]; },
    },
    sessionGrant: {
      createMany: async ({ data }: { data: Array<Record<string, unknown>> }) => {
        for (const row of data) {
          if (h.grants.some((g) => g.userId === row.userId && g.runId === row.runId && g.grantType === row.grantType)) throw Object.assign(new Error('Unique constraint failed'), { code: 'P2002' });
        }
        h.grants.push(...data.map((d) => ({ ...d })));
        h.writes.push('grants');
        return { count: data.length };
      },
      update: async ({ where, data }: { where: { userId_runId_grantType: Record<string, string> }; data: Record<string, unknown> }) => {
        const k = where.userId_runId_grantType;
        const g = h.grants.find((x) => x.userId === k.userId && x.runId === k.runId && x.grantType === k.grantType);
        if (!g) throw new Error(`no grant row ${JSON.stringify(k)}`);
        Object.assign(g, data);
        return g;
      },
    },
    playerProfile: {
      // PRQ-ATTR-RACE: the paying transaction's read under the row lock sees the row as committed (h.profile), never h.staleRead
      findUnique: async () => ({ ...h.profile }),
      update: async ({ data }: { data: Record<string, unknown> }) => {
        h.writes.push('profile');
        h.updates.push(data);
        // MUSIC-SUITE P3: the streak fields persist, so the next request reads what this one wrote
        for (const k of ['streakDays', 'lastStreakAt', 'lastActiveAt'] as const) if (data[k] !== undefined) h.profile[k] = data[k];
        // PRQ-ATTR-RACE: so do the PRQ attributes (a literal number is what the row then holds)
        for (const k of ['strength', 'speed', 'endurance', 'agility', 'power', 'flexibility', 'recovery', 'mental']) if (typeof data[k] === 'number') h.profile[k] = data[k];
        const plain = Object.fromEntries(Object.entries(data).filter(([, v]) => typeof v === 'number'));
        return { ...h.profile, ...plain, labCredits: 100 };
      },
      // STREAK-CLAIM-RACE: matches only while the row still holds what the request saw — a Date equal to the row's, or
      // { lt } below it (Postgres compares the timestamps); a request that lost the race to a committed write matches nothing
      updateMany: async ({ where, data }: { where: Record<string, unknown>; data: Record<string, unknown> }) => {
        h.streakWrites.push({ where, data });
        const ms = (v: unknown) => (v === null || v === undefined ? null : new Date(v as Date).getTime());
        for (const k of ['lastStreakAt', 'lastActiveAt'] as const) {
          const w = where[k];
          if (w === undefined) continue;
          const row = ms(h.profile[k]);
          const lt = w !== null && typeof w === 'object' && !(w instanceof Date) ? ms((w as { lt?: unknown }).lt) : undefined;
          if (lt !== undefined ? !(row !== null && lt !== null && row < lt) : row !== ms(w)) return { count: 0 };
        }
        h.writes.push('lastStreakAt' in where ? 'profile:streak' : 'profile:active');
        Object.assign(h.profile, data);
        return { count: 1 };
      },
    },
    gameSession: {
      create: async ({ data }: { data: Record<string, unknown> }) => { h.writes.push('session'); h.sessions.push(data); return { id: 's1', ...data }; },
      aggregate: async ({ where, _sum }: { where: { userId: string; createdAt?: { gte: Date } }; _sum: { xp?: boolean; shards?: boolean } }) => {
        const since = where.createdAt?.gte?.getTime() ?? 0;
        const rows = h.sessions.filter((s) => s.userId === where.userId && (!since || new Date(String(s.createdAt ?? 0)).getTime() >= since));
        return { _sum: { xp: rows.reduce((n, s) => n + Number(s.xp ?? 0), 0), shards: rows.reduce((n, s) => n + Number(s.shards ?? 0), 0) } };
      },
    },
    walletLedgerEntry: {
      aggregate: async () => ({ _sum: { delta: 0 } }),
    },
    prqEntry: { findFirst: async () => null },
    // MUSIC-SUITE P6 FIX PASS: the pay-once claim (lib/arena-music.ts claimMusicSessionPay): the duel's row lock, then its events
    competitionMatch: {
      updateMany: async ({ where }: { where: { id: string } }) => {
        h.locks.push(where.id);
        h.writes.push('duel:lock');
        h.onLock?.(where.id);
        return { count: h.matches[where.id] ? 1 : 0 };
      },
    },
    matchEvent: {
      findFirst: async ({ where }: { where: Record<string, unknown> }) => {
        const rows = h.matchEvents.filter((e) => Object.entries(where).every(([k, v]) => (e as Record<string, unknown>)[k] === v));
        return rows.length ? { id: 'e', seq: Math.max(...rows.map((e) => e.seq)) } : null;
      },
      create: async ({ data }: { data: Record<string, unknown> }) => { h.writes.push(`event:${String(data.eventType)}`); h.matchEvents.push({ ...(data as never), createdAt: new Date() }); return data; },
    },
    // ECONOMY-CAPS security fix: the daily-cap check locks the user's PlayerProfile row first (SELECT … FOR UPDATE).
    // The mock answers it and records the lock order so a test can assert the lock precedes the sum.
    $queryRawUnsafe: async (sql: string, ...args: unknown[]) => {
      if (/FOR UPDATE/.test(sql)) { h.writes.push('profile:lock'); return [{ '?column?': 1 }]; }
      throw new Error(`unexpected raw SQL in test: ${sql} (${args.length} args)`);
    },
  };
  // PRQ-ATTR-RACE: the PlayerProfile row lock. A transaction's SELECT … FOR UPDATE holds it until the transaction ends,
  // and another transaction's FOR UPDATE waits for that — as Postgres makes it wait for the commit. Without this, two
  // runs racing through Promise.all both "locked" at once and a read under the lock could not be told from a stale one.
  let rowLock: Promise<void> | null = null;
  const transaction = async (fn: (t: typeof tx) => unknown) => {
    let held = false;
    let release = () => {};
    const t = {
      ...tx,
      $queryRawUnsafe: async (sql: string, ...args: unknown[]) => {
        if (/FOR UPDATE/.test(sql) && !held) {
          while (rowLock) await rowLock;
          rowLock = new Promise<void>((r) => { release = () => { rowLock = null; r(); }; });
          held = true;
        }
        return tx.$queryRawUnsafe(sql, ...args);
      },
    };
    try { return await fn(t); } finally { if (held) release(); }
  };
  return {
    prisma: {
      $transaction: transaction,
      // RATE-LIMIT-WIRE: the finish gate's count of the user's recorded finishes (GameSession [userId, createdAt])
      gameSession: {
        count: async ({ where }: { where: { userId: string; createdAt: { gte: Date } } }) => h.sessions
          .filter((s) => s.userId === where.userId && new Date(String(s.createdAt ?? new Date())).getTime() >= where.createdAt.gte.getTime()).length,
      },
      sessionRun: {
        findUnique: async ({ where }: { where: { id: string } }) => (h.runs[where.id] ? { ...h.runs[where.id] } : null),
        updateMany: runUpdateMany,
      },
      competitionMatch: { findUnique: async ({ where }: { where: { id: string } }) => (h.matches[where.id] ? { id: where.id, ...h.matches[where.id] } : null) },
      // MUSIC-SUITE P6 FIX PASS: readMusicAttempt / the early pay-once check read the duel's events
      matchEvent: {
        findMany: async ({ where }: { where: { matchId: string; userId: string; eventType: { in: string[] } } }) => h.matchEvents
          .filter((e) => e.matchId === where.matchId && e.userId === where.userId && where.eventType.in.includes(e.eventType))
          .sort((a, b) => a.seq - b.seq),
        findFirst: async ({ where }: { where: Record<string, unknown> }) =>
          (h.matchEvents.some((e) => Object.entries(where).every(([k, v]) => (e as Record<string, unknown>)[k] === v)) ? { id: 'e' } : null),
      },
      // MUSIC-SUITE P3: matches only while the row still has the lastStreakAt the request read (Postgres equality on a Date)
      playerProfile: {
        updateMany: async ({ where, data }: { where: Record<string, unknown>; data: Record<string, unknown> }) => {
          h.creationWrites.push({ where, data });
          const seen = where.lastStreakAt;
          if (seen !== undefined && new Date(seen as Date).getTime() !== new Date(h.profile.lastStreakAt as Date).getTime()) return { count: 0 };
          Object.assign(h.profile, data);
          return { count: 1 };
        },
      },
    },
  };
});
vi.mock('@/lib/wallet/wallet-service', () => ({
  applyLc: async (_tx: unknown, a: Record<string, unknown>) => { h.writes.push('lc'); h.lc.push(a); return { balanceAfter: 100 + Number(a.delta) }; },
  // the run's wallet earns: 40 coins completed, 2 shards won (the rules' floors), priced by the real caps in wallet tests
  sessionWalletGrant: async (_tx: unknown, a: Record<string, unknown>) => {
    h.writes.push(`wallet:${String(a.reasonCode)}`);
    h.wallet.push(a);
    const won = a.reasonCode === 'MODE_SESSION_WON';
    return { currency: won ? 'shards' : 'coins', granted: won ? 2 : 40, capped: false, entryId: `e${h.wallet.length}` };
  },
}));
vi.mock('@/lib/profile-service', () => ({ getOrCreateProfile: async () => ({ ...(h.staleRead ?? h.profile) }) }));
vi.mock('@/lib/prq-entries', () => ({ createPrqEntry: async (_tx: unknown, row: Record<string, unknown>) => { h.prqRows.push(row); } }));
vi.mock('@/lib/season/season-service', () => ({
  addSeasonXp: async (a: Record<string, unknown>, o: { db?: unknown; deferTierRewards?: boolean } = {}) => { h.writes.push(`season:${o.db ? 'tx' : 'nodb'}`); h.season.push(a); return null; },
  bookSeasonTierUps: async () => {},
}));
vi.mock('@/lib/mastery/mastery-service', () => ({
  recordMastery: async (_u: string, a: Record<string, unknown>, o: { db?: unknown; emit?: boolean } = {}) => { h.writes.push(`mastery:${o.db ? 'tx' : 'nodb'}`); h.mastery.push(a); return null; },
  emitMasteryUps: async () => {},
}));
// the score rules, opened wide unless a test sets h.rules (the real table has its own tests)
vi.mock('@/lib/sessions/modeScoreRules', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/sessions/modeScoreRules')>();
  const { MODE_INFO } = await import('@/lib/game-data');
  const open = Object.fromEntries(Object.keys(MODE_INFO).map((k) => [k, {
    maxScore: Number.MAX_SAFE_INTEGER, maxScorePerSecond: Number.POSITIVE_INFINITY, minDurationMs: 0, maxDurationMs: 7 * 86_400_000, enabled: true,
    measured: { runs: 0, maxScore: 0, maxScorePerSecond: 0, minSec: 0, maxSec: 0, sources: [] },
  }]));
  return {
    ...actual,
    checkRunScore: (o: Parameters<typeof actual.checkRunScore>[0]) => actual.checkRunScore(o, (h.rules ?? open) as never),
  };
});
vi.mock('@/lib/analytics-server', () => ({ recordServerEvent: async (e: Record<string, unknown>) => { h.events.push(e); } }));
vi.mock('@/lib/move/formWrite', () => ({ writeFormPlan: async () => null }));

import { POST } from '@/app/api/sessions/route';
import { canonicalModeKey } from '@/lib/game-data';
import { MODE_SCORE_RULES } from '@/lib/sessions/modeScoreRules';
import { ARENA_SESSION_KEYS, type ArenaBasket } from '@/lib/sessions/arenaScore';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach } from 'vitest';

let runSeq = 0;
/** An open run the server started `durationSec` ago, as POST /api/sessions/start leaves it. */
function openRun(mode: string, durationSec = 120, o: Record<string, unknown> = {}): string {
  const id = `run_sf1_${String(++runSeq).padStart(6, '0')}`;
  const now = Date.now();
  h.runs[id] = {
    id, userId: 'u1', mode: canonicalModeKey(mode), status: 'open', payoutEligible: true, ineligibleReason: null,
    startedAt: new Date(now - durationSec * 1000), expiresAt: new Date(now + 60 * 60 * 1000), result: null, ...o,
  };
  return id;
}
async function post(body: Record<string, unknown>) {
  const res = await POST({ json: async () => body } as never);
  return { status: res.status, body: await res.json() };
}
/** 11–4 (lib/sessions/arenaScore.integration.test.ts): nine 1s and a 2 of mine, four 1s of his, 3 s apart. */
function baskets(seq: string): ArenaBasket[] {
  return [...seq].map((c, i) => ({ t: 4 + i * 3, side: c.toLowerCase() === 'm' ? 'me' : 'foe', shot: true, fromM: c === c.toUpperCase() ? 7.3 : 3.9 }));
}
const WIN = baskets('mmfmmfmmMfmfmm');
const arenaWin = (runId: string) => ({ runId, mode: 'arenaHoops', score: 11, opponentScore: 4, won: true, duration: 120, played: true, stats: { arena: { v: 1, baskets: WIN } } });
function expectNothingPaid(label = '') {
  expect(h.updates, `${label} profile`).toEqual([]);
  expect(h.sessions, `${label} session row`).toEqual([]);
  expect(h.lc, `${label} lc`).toEqual([]);
  expect(h.wallet, `${label} wallet`).toEqual([]);
  expect(h.grants, `${label} ledger`).toEqual([]);
  expect(h.season, `${label} season`).toEqual([]);
  expect(h.mastery, `${label} mastery`).toEqual([]);
}

beforeEach(() => {
  const streakedAt = new Date(Date.now() - 1000);
  h.profile = { userId: 'u1', streakDays: 3, lastStreakAt: streakedAt, lastActiveAt: streakedAt, labCredits: 100, strength: 50, speed: 50, endurance: 50, agility: 50, power: 50, flexibility: 50, recovery: 50, mental: 50 };
  for (const k of ['updates', 'sessions', 'lc', 'prqRows', 'season', 'mastery', 'events', 'creationWrites', 'streakWrites', 'grants', 'wallet', 'writes'] as const) h[k] = [];
  h.matches = {};
  h.staleRead = null;
  h.matchEvents = [];
  h.locks = [];
  h.onLock = null;
  h.runs = {};
  // the real score rules: the arena keys have derived rules there (the open table above has MODE_INFO keys only)
  h.rules = MODE_SCORE_RULES as unknown as Record<string, unknown>;
  vi.unstubAllEnvs();
  delete process.env.ARENA_XP_ENABLED;
});
afterEach(() => { vi.unstubAllEnvs(); });

describe('SHIP-FIX-1 F1: POST /api/sessions with the server arena XP switch OFF (unset or empty)', () => {
  for (const v of [undefined, '']) {
    it(`(${v === undefined ? 'unset' : 'empty'}) a won arena game on a paid run is recorded unpaid, NO_RULES: no XP, no credits, nothing paid`, async () => {
      if (v !== undefined) vi.stubEnv('ARENA_XP_ENABLED', v);
      const runId = openRun('arenaHoops', 120);
      const r = await post(arenaWin(runId));
      expect(r.status).toBe(200);
      expect(r.body).toMatchObject({ ok: true, paid: false, reason: 'NO_RULES', sessionId: null, xp: 0, shards: 0, credits: 0, coins: 0, season: null });
      expect(h.runs[runId]).toMatchObject({ status: 'recorded', score: 11 });
      expectNothingPaid('arena off');
      // a retry is the same answer, still unpaid
      expect((await post(arenaWin(runId))).body).toEqual({ ...r.body, replayed: true });
      expectNothingPaid('arena off retry');
    });
  }

  it('a run the start already marked unpaid (NO_RULES) stays unpaid', async () => {
    const runId = openRun('arenaHoops', 120, { payoutEligible: false, ineligibleReason: 'NO_RULES' });
    const r = await post(arenaWin(runId));
    expect(r.body).toMatchObject({ ok: true, paid: false, reason: 'NO_RULES', xp: 0, credits: 0 });
    expectNothingPaid('started unpaid');
  });

  it('every arena key: recorded unpaid (the score as sent, checked against its rule)', async () => {
    for (const mode of ARENA_SESSION_KEYS) {
      const runId = openRun(mode, 120);
      const r = await post({ runId, mode, score: 1, opponentScore: 0, won: false, duration: 120, played: true, stats: { arena: { v: 1 } } });
      expect(r.body, mode).toMatchObject({ ok: true, paid: false, reason: 'NO_RULES', xp: 0, credits: 0 });
      expect(h.runs[runId], mode).toMatchObject({ status: 'recorded' });
    }
    expectNothingPaid('all keys');
  });

  it('a mode that is not the arena pays exactly as before (XP and season XP)', async () => {
    h.rules = null;   // the open table, as lib/sessions-route.test.ts pays dunkContest
    const runId = openRun('dunkContest', 120);
    const r = await post({ runId, mode: 'dunkContest', score: 240, won: true, duration: 120 });
    expect(r.body).toMatchObject({ ok: true, paid: true });
    expect(Number(r.body.xp)).toBeGreaterThan(0);
    expect(h.sessions).toHaveLength(1);
    expect(h.season).toHaveLength(1);
    expect(h.season[0]).toMatchObject({ mode: 'dunkContest' });
  });
});

// lane/owner-calls (2026-12-01): with the switch ON an arena run pays its own XP and progress and NO season XP (it used to add season
// XP here, and a season tier-up books Lab Credits). Owner 2026-11-24: "XP and progress only, no LC" (c), the arena's "own mode keys" (a).
// assumption: arena progress is its own track, separate from the season.
describe('SHIP-FIX-1 F1/F2 + owner-calls: with the switch ON, arena XP is paid; season XP and Lab Credits never', () => {
  it('a won arena game: paid XP, no Lab Credits, no shards, no wallet coins, zero season XP (its grant settled at 0, arenaNoSeason)', async () => {
    vi.stubEnv('ARENA_XP_ENABLED', '1');
    const runId = openRun('arenaHoops', 120);
    const r = await post(arenaWin(runId));
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ ok: true, paid: true, credits: 0, shards: 0, coins: 0, season: null });
    expect(Number(r.body.xp)).toBeGreaterThan(0);
    expect(h.sessions).toHaveLength(1);
    expect(h.season).toEqual([]);   // the season service was never called (before 2026-12-01: one call, mode arenaHoops)
    expect(h.lc).toEqual([]);
    expect(h.wallet).toEqual([]);
    const seasonGrant = h.grants.find((g) => g.grantType === 'season_xp');
    expect(seasonGrant?.amount).toBe(0);
    expect(seasonGrant?.metadata).toEqual({ arenaNoSeason: true });
  });
  it('every arena key: zero season XP and zero Lab Credits with the switch ON', async () => {
    vi.stubEnv('ARENA_XP_ENABLED', '1');
    for (const mode of ARENA_SESSION_KEYS) {
      const runId = openRun(mode, 120);
      // whatever the score rebuild answers for this bare log (paid, or refused), nothing reaches the season or the credits
      const r = await post({ runId, mode, score: 1, opponentScore: 0, won: false, duration: 120, played: true, stats: { arena: { v: 1 } } });
      expect([200, 422], mode).toContain(r.status);
    }
    expect(h.season).toEqual([]);
    expect(h.lc).toEqual([]);
  });
  it('a mode that is not the arena pays exactly as before with the switch ON (XP and season XP)', async () => {
    vi.stubEnv('ARENA_XP_ENABLED', '1');
    h.rules = null;   // the open table, as lib/sessions-route.test.ts pays dunkContest
    const runId = openRun('dunkContest', 120);
    const r = await post({ runId, mode: 'dunkContest', score: 240, won: true, duration: 120 });
    expect(r.body).toMatchObject({ ok: true, paid: true });
    expect(Number(r.body.xp)).toBeGreaterThan(0);
    expect(h.season).toHaveLength(1);
    expect(h.season[0]).toMatchObject({ mode: 'dunkContest' });
  });
});

describe('SHIP-FIX-1 F2: the season XP call is gated by the same switch', () => {
  it('route.ts adds season XP only when seasonXpAllowed(run.mode, arenaXpOn), read from isArenaXpEnabled()', () => {
    const src = readFileSync(join(process.cwd(), 'app/api/sessions/route.ts'), 'utf8');
    expect(src).toMatch(/const arenaXpOn = isArenaXpEnabled\(\);/);
    expect(src).toMatch(/const seasonOk = seasonXpAllowed\(run\.mode, arenaXpOn\);/);
    expect(src).toMatch(/const season = floorOnly \|\| !seasonOk \? null : await addSeasonXp\(/);
    // the only addSeasonXp call in the route is that one
    expect(src.match(/await addSeasonXp\(/g)).toHaveLength(1);
  });
});
