// LADDER-FINALIZE-BLOCK-1 (owner 2026-11-09: "Ladder: leave entries open but pay no prizes until it's fixed").
// Proven, with the real routes (auth and the database mocked; no DATABASE_URL, no network):
//   · POST /api/ladder/results (season finalize + the 500 Lab Credit prize payout) REFUSES for an admin while entries are
//     not tied to real runs: 409, nothing read, nothing finalized, no applyLc, no ledger prize — with entries or without;
//   · the gate is a code constant that is off, checked before anything else the finalize does;
//   · signed out is still 401 and a non-admin still 403;
//   · entries stay open: POST /api/ladder/enter still records a score.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  user: 'admin1' as string | null,
  role: 'admin' as string | null,
  calls: [] as string[],
}));

vi.mock('next-auth', () => ({ getServerSession: vi.fn(async () => (h.user ? { user: { id: h.user } } : null)) }));
vi.mock('@/lib/auth', () => ({ authOptions: {} }));
vi.mock('@/lib/wallet/wallet-service', () => ({ applyLc: vi.fn(async () => { h.calls.push('applyLc'); return {}; }) }));
vi.mock('@/lib/stripe-helpers', () => ({ ledgerLadderPrize: vi.fn(async () => { h.calls.push('ledgerLadderPrize'); return {}; }) }));
const { season } = vi.hoisted(() => ({
  season: () => ({
    id: 's1', weekStart: new Date('2026-11-09T00:00:00Z'), mode: 'dunk', prizePool: 500, finalized: false,
    entries: [{ id: 'e1', userId: 'u-a', bestScore: 220 }, { id: 'e2', userId: 'u-b', bestScore: 210 }, { id: 'e3', userId: 'u-c', bestScore: 200 }],
  }),
}));
vi.mock('@/lib/db', () => {
  const rec = (name: string, out: () => unknown) => vi.fn(async () => { h.calls.push(name); return out(); });
  const ladderSeason = {
    findFirst: rec('ladderSeason.findFirst', season),
    findUnique: rec('ladderSeason.findUnique', () => ({ ...season(), entries: undefined })),
    update: rec('ladderSeason.update', () => ({})),
    create: rec('ladderSeason.create', season),
  };
  const ladderEntry = {
    upsert: rec('ladderEntry.upsert', () => ({ id: 'e9', attempts: 1, bestScore: 150 })),
    update: rec('ladderEntry.update', () => ({})),
  };
  return {
    prisma: {
      user: { findUnique: vi.fn(async () => ({ role: h.role })) },
      ladderSeason, ladderEntry,
      $transaction: vi.fn(async (fn: (tx: unknown) => unknown) => { h.calls.push('$transaction'); return fn({ ladderSeason, ladderEntry }); }),
    },
  };
});

import { POST as finalize } from '@/app/api/ladder/results/route';
import { POST as enter } from '@/app/api/ladder/enter/route';
import { LADDER_ENTRIES_TIED_TO_RUNS, ladderPayoutsAllowed } from '@/lib/ladder-payouts';
import { prisma } from '@/lib/db';

beforeEach(() => { h.user = 'admin1'; h.role = 'admin'; h.calls = []; });

describe('POST /api/ladder/results: season finalize and the Lab Credit payout are blocked', () => {
  it('the gate is off by default (entries are not tied to real runs yet)', () => {
    expect(LADDER_ENTRIES_TIED_TO_RUNS).toBe(false);
    expect(ladderPayoutsAllowed()).toBe(false);
  });

  it('an admin finalize is refused: 409, no season read, nothing finalized, no prize paid', async () => {
    const res = await finalize();
    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.error).toBe('ladder_payouts_paused');
    expect(body).not.toHaveProperty('winners');
    expect(h.calls).toEqual([]);   // no findFirst, no $transaction, no ladderSeason.update, no applyLc, no ledgerLadderPrize
  });

  it('refused again on a retry (no season is finalized behind the refusal, not even an empty one)', async () => {
    (prisma.ladderSeason.findFirst as any).mockImplementationOnce(async () => ({ ...season(), entries: [] }));
    for (let i = 0; i < 3; i++) expect((await finalize()).status).toBe(409);
    expect(h.calls).toEqual([]);
  });

  it('signed out is still 401, a non-admin still 403, and neither reaches the season', async () => {
    h.user = null;
    expect((await finalize()).status).toBe(401);
    h.user = 'u-a'; h.role = 'player';
    expect((await finalize()).status).toBe(403);
    expect(h.calls).toEqual([]);
  });

  it('in the route source, the gate comes before any season read, write or Lab Credit move', () => {
    const src = readFileSync(join(process.cwd(), 'app/api/ladder/results/route.ts'), 'utf8');
    const post = src.slice(src.indexOf('export async function POST'), src.indexOf('export async function GET'));
    const gate = post.indexOf('if (!ladderPayoutsAllowed())');
    expect(gate).toBeGreaterThan(0);
    for (const later of ['ladderSeason.findFirst', '$transaction', 'applyLc(', 'ladderSeason.update']) {
      expect(post.indexOf(later), later).toBeGreaterThan(gate);
    }
  });
});

describe('entries stay open', () => {
  it('POST /api/ladder/enter still records a score while payouts are paused', async () => {
    h.user = 'u-a';
    const res = await enter(new Request('http://fel.local/api/ladder/enter', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ score: 150 }),
    }) as never);
    expect(res.status).toBe(200);
    expect(h.calls).toContain('ladderEntry.upsert');
    expect(h.calls).not.toContain('applyLc');
  });
});
