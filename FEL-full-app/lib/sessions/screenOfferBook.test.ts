// SCREEN-OFFER-1 (FE PM 2026-12-12): a non-adult can't reach a bookable state from the screen's offer card. New file.
//   1. The server hands the card to nobody but a verified adult (adult-train.tsx), with the switch on and the store off.
//   2. The booking the card points to, POST /api/v1/sessions/book for a private 1-on-1, refuses a non-adult (403) before
//      any slot is held or any shard moves, and refuses a signed-out visitor (401).
// Only the session, the database, the age check and the wallet are stand-ins; the route and adult-train run for real.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactElement } from 'react';

const m = vi.hoisted(() => ({
  session: null as unknown,
  adult: false,
  shards: 0 as number | null,
  held: [] as unknown[],
  spent: [] as unknown[],
}));

vi.mock('next-auth', () => ({ getServerSession: async () => m.session }));
vi.mock('@/lib/auth', () => ({ authOptions: {} }));
vi.mock('@/lib/privacy/healthWriteGate', () => ({ canWriteHealthData: async () => m.adult }));
vi.mock('@/lib/privacy/coachShare', () => ({ recordCoachShare: async () => false }));
vi.mock('@/lib/sessions/privateHold', () => ({
  holdPrivateSlot: async (_db: unknown, a: unknown) => { m.held.push(a); return { id: 'h1' }; },
}));
vi.mock('@/lib/wallet/wallet-service', () => ({
  spend: async (_db: unknown, a: unknown) => { m.spent.push(a); return { spent: { currency: 'shards', amount: 900 }, balances: {} }; },
  readWallet: async () => ({ coins: 0, shards: 0, lc: 0 }),
  WalletError: class WalletError extends Error { code = ''; },
}));
vi.mock('@/lib/db', () => ({
  prisma: {
    wallet: { findUnique: async () => (m.shards === null ? null : { shards: BigInt(m.shards) }) },
    sessionBooking: {
      findFirst: async () => null,
      count: async () => 0,
      create: async ({ data }: any) => ({ id: 'b1', ...data }),
      update: async ({ data }: any) => ({ id: 'h1', ...data }),
    },
  },
}));

import { POST as BOOK } from '@/app/api/v1/sessions/book/route';
import { AdultTrainResults } from '@/app/play/mirror/assess/results/adult-train';
import { privateSlots } from '@/lib/sessions/schedule';
import { getSku } from '@/lib/wallet/catalog';

const PRICE = getSku('private_1on1')!.unitPrice;
const book = () => BOOK(new Request('http://fel.test/api/v1/sessions/book', {
  method: 'POST', headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ idempotency_key: 'k-screen-offer-1', kind: 'private_1on1', sessionKey: privateSlots(new Date(), 8)[0].sessionKey }),
}) as any);
const results = async () => ((await AdultTrainResults()) as ReactElement<{ offer: unknown; trainWithElijahHref: unknown }>).props;

beforeEach(() => {
  m.session = { user: { id: 'u1' } }; m.adult = false; m.shards = 0; m.held = []; m.spent = [];
  vi.stubEnv('SCREEN_OFFER_ENABLED', 'true');
  vi.stubEnv('COACH_STORE_ENABLED', '');
});
afterEach(() => { vi.unstubAllEnvs(); });

describe('the card is never handed to a non-adult', () => {
  it('signed in, not a verified adult → no card, no link', async () => {
    const p = await results();
    expect(p.offer).toBeNull();
    expect(p.trainWithElijahHref).toBeNull();
  });
  it('signed out → no card', async () => {
    m.session = null;
    expect((await results()).offer).toBeNull();
  });
  it('a verified adult → the card, with the shortfall against the catalog price', async () => {
    m.adult = true; m.shards = 100;
    const o = (await results()).offer as { href: string; shortShards: number | null; topUpHref: string | null };
    expect(o.href).toBe('/sessions');
    expect(o.shortShards).toBe(PRICE - 100);
    expect(o.topUpHref).toBe('/wallet');
  });
  it('a verified adult with the store on → no card, today\'s "Train with Elijah" link', async () => {
    m.adult = true;
    vi.stubEnv('COACH_STORE_ENABLED', 'true');
    const p = await results();
    expect(p.offer).toBeNull();
    expect(p.trainWithElijahHref).toBeTruthy();
  });
  it('a verified adult with no wallet row yet reads 0 shards, and creates nothing', async () => {
    m.adult = true; m.shards = null;
    expect(((await results()).offer as { shortShards: number }).shortShards).toBe(PRICE);
  });
  it('a failed balance read → the card with no shortfall line (the book route still checks the balance)', async () => {
    m.adult = true;
    const real = m.shards; m.shards = 0;
    const db = (await import('@/lib/db')).prisma as unknown as { wallet: { findUnique: () => Promise<unknown> } };
    const keep = db.wallet.findUnique;
    db.wallet.findUnique = async () => { throw new Error('db down'); };
    try {
      const o = (await results()).offer as { shortShards: number | null; topUpHref: string | null };
      expect(o.shortShards).toBeNull();
      expect(o.topUpHref).toBeNull();
    } finally { db.wallet.findUnique = keep; m.shards = real; }
  });
});

describe('the booking the card points to refuses a non-adult', () => {
  it('not a verified adult → 403 before any hold or charge', async () => {
    const res = await book();
    expect(res.status).toBe(403);
    expect((await res.json()).error).toBe('minors_cannot_book_private');
    expect(m.held).toHaveLength(0);
    expect(m.spent).toHaveLength(0);
  });
  it('signed out → 401, nothing held or charged', async () => {
    m.session = null;
    const res = await book();
    expect(res.status).toBe(401);
    expect(m.held).toHaveLength(0);
    expect(m.spent).toHaveLength(0);
  });
  it('a verified adult gets through to the hold (the same route, for contrast)', async () => {
    m.adult = true;
    const res = await book();
    expect(res.status).toBe(200);
    expect(m.held).toHaveLength(1);
  });
});
