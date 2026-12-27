import { describe, expect, it, vi } from 'vitest';
import type Stripe from 'stripe';
import { resetGroupBookingProbe, takeSeats } from '@/lib/group-booking/store';
import { resetGroupSessions8Probe } from '@/lib/group-sessions-8/probe';
import { startGroupSpotCheckout, type SpotCheckoutDb, type SpotCheckoutLauncher } from '@/lib/group-sessions-8/checkout';
import { handleGroupSpotWebhook, type GroupSpotWebhookDb } from '@/lib/group-sessions-8/webhook';
import { getLobby, getSignals, postLobby, postSignal, type RoomDb } from '@/lib/group-sessions-8/roomServer';
import { resolveByeTarget } from '@/components/group-sessions-8/group-room';

const ALL_ON_ENV: NodeJS.ProcessEnv = {
  GROUP_ONLINE_SESSIONS_ENABLED: '1',
  GROUP_SPOT_CHECKOUT_ENABLED: '1',
  COACH_CONNECT_PAYMENTS_ENABLED: '1',
  STRIPE_SECRET_KEY: 'sk_test_dummy',
  NEXTAUTH_URL: 'https://go.finalevolutiongroup.com',
  GROUP_ONLINE_DROP_IN_PACKAGE_ID: 'pkg-dropin',
};

const NOW = new Date('2026-12-27T18:00:00Z');
const ADULT_DOB = new Date('1995-05-01T00:00:00Z');
const SLOT = 'grp1:2026-12-28';

describe('B-1: Checkout metadata, advisory lock, existingUrl, and strict USD webhook check', () => {
  it('locks pass, passes metadata + expiresAtEpochSec, saves cs_ id, and reuses existingUrl', async () => {
    resetGroupSessions8Probe();
    const lockCalls: string[] = [];
    let savedCheckoutId: string | null = null;
    const db = {
      user: {
        findUnique: async () => ({ dobYear: 1995 }),
      },
      $queryRawUnsafe: async (sql: string, ...args: unknown[]) => {
        if (sql.includes('information_schema.tables') || sql.includes('to_regclass')) return [{ ok: 1 }];
        if (sql.includes('pg_advisory_xact_lock')) {
          lockCalls.push(String(args[0]));
          return [];
        }
        if (sql.includes('FROM "GroupPass"')) {
          return [{
            id: 'pass-1',
            groupId: 'grp1',
            userId: 'u-1',
            kind: 'drop_in',
            priceCents: 6500,
            status: 'held',
            holdExpiresAt: new Date(NOW.getTime() + 30 * 60_000),
            stripeCheckoutId: savedCheckoutId,
            saleId: null,
          }];
        }
        return [];
      },
      $executeRawUnsafe: async (sql: string, ...args: unknown[]) => {
        if (sql.includes('SET "stripeCheckoutId"')) savedCheckoutId = String(args[1]);
        return 1;
      },
      $transaction: async <T>(fn: (tx: unknown) => Promise<T>) => fn(db),
    } as unknown as SpotCheckoutDb;

    let capturedMeta: Record<string, string> | null = null;
    const launcher: SpotCheckoutLauncher = {
      start: async (args) => {
        capturedMeta = args.metadata;
        expect(args.priceCents).toBe(6500);
        expect(args.expiresAtEpochSec).toBeGreaterThanOrEqual(Math.floor((NOW.getTime() + 30 * 60_000) / 1000));
        return { ok: true, checkoutSessionId: 'cs_test_123', url: 'https://checkout.stripe.com/c/pay/cs_test_123', saleId: null };
      },
      existingUrl: async (id) => `https://checkout.stripe.com/c/pay/${id}`,
    };

    const first = await startGroupSpotCheckout(db, 'u-1', { passId: 'pass-1', termsAccepted: true, termsVersion: 'v1' }, launcher, NOW, ALL_ON_ENV);
    expect(first.status).toBe(201);
    expect(first.body.checkoutSessionId).toBe('cs_test_123');
    expect(lockCalls).toEqual(['pass-1']);
    expect(capturedMeta).toEqual({
      kind: 'group_spot',
      groupPassId: 'pass-1',
      groupId: 'grp1',
      userId: 'u-1',
      expectedCents: '6500',
    });

    const second = await startGroupSpotCheckout(db, 'u-1', { passId: 'pass-1', termsAccepted: true, termsVersion: 'v1' }, launcher, NOW, ALL_ON_ENV);
    expect(second.status).toBe(200);
    expect(second.body.reused).toBe(true);
    expect(second.body.url).toBe('https://checkout.stripe.com/c/pay/cs_test_123');
  });

  it('fails closed when webhook session currency is empty or non-usd', async () => {
    const db = {
      user: { findUnique: async () => ({ dobYear: 1995 }) },
      $queryRawUnsafe: vi.fn(),
      $executeRawUnsafe: vi.fn(),
      $transaction: vi.fn(),
    } as unknown as GroupSpotWebhookDb;

    for (const currency of ['', null, 'eur']) {
      const ev = {
        type: 'checkout.session.completed',
        data: {
          object: {
            id: 'cs_test_1',
            payment_status: 'paid',
            currency,
            amount_total: 6500,
            metadata: { kind: 'group_spot', groupPassId: 'pass-1' },
          },
        },
      } as unknown as Stripe.Event;
      expect(await handleGroupSpotWebhook(db, ev, NOW)).toBe('rejected');
    }
  });
});

describe('B-2: Guarded expiry, full-only refund, and in-transaction pass re-read', () => {
  it('rejects checkout.session.expired with mismatched session.id and noops on active pass', async () => {
    resetGroupSessions8Probe();
    const exec = vi.fn().mockResolvedValue(1);
    const makeDb = (status: string) => ({
      user: { findUnique: async () => ({ dobYear: 1995 }) },
      $queryRawUnsafe: async (sql: string) => {
        if (sql.includes('information_schema.tables') || sql.includes('to_regclass')) return [{ ok: 1 }];
        if (sql.includes('FROM "GroupPass"')) {
          return [{ id: 'pass-1', groupId: 'grp1', userId: 'u-1', priceCents: 6500, status, paidAt: status === 'active' ? NOW : null, holdExpiresAt: null, stripeCheckoutId: 'cs_real', maxSeats: 8 }];
        }
        return [];
      },
      $executeRawUnsafe: exec,
      $transaction: async <T>(fn: (tx: unknown) => Promise<T>) => fn(makeDb(status)),
    }) as unknown as GroupSpotWebhookDb;

    const wrongIdEv = {
      type: 'checkout.session.expired',
      data: { object: { id: 'cs_wrong', metadata: { kind: 'group_spot', groupPassId: 'pass-1' } } },
    } as unknown as Stripe.Event;
    expect(await handleGroupSpotWebhook(makeDb('held'), wrongIdEv, NOW)).toBe('rejected');
    expect(exec).not.toHaveBeenCalled();

    const activePassEv = {
      type: 'checkout.session.expired',
      data: { object: { id: 'cs_real', metadata: { kind: 'group_spot', groupPassId: 'pass-1' } } },
    } as unknown as Stripe.Event;
    expect(await handleGroupSpotWebhook(makeDb('active'), activePassEv, NOW)).toBe('noop');
    expect(exec).not.toHaveBeenCalled();
  });

  it('ignores partial charge.refunded and releases seats only on full refund', async () => {
    resetGroupSessions8Probe();
    const exec = vi.fn().mockResolvedValue(1);
    const db = {
      user: { findUnique: async () => ({ dobYear: 1995 }) },
      $queryRawUnsafe: async (sql: string) => ((sql.includes('information_schema.tables') || sql.includes('to_regclass')) ? [{ ok: 1 }] : []),
      $executeRawUnsafe: exec,
      $transaction: async <T>(fn: (tx: unknown) => Promise<T>) => fn(db),
    } as unknown as GroupSpotWebhookDb;

    const partialEv = {
      type: 'charge.refunded',
      data: { object: { refunded: false, amount: 2000, amount_refunded: 500, metadata: { kind: 'group_spot', groupPassId: 'pass-1' } } },
    } as unknown as Stripe.Event;
    expect(await handleGroupSpotWebhook(db, partialEv, NOW)).toBe('noop');
    expect(exec).not.toHaveBeenCalled();

    const fullEv = {
      type: 'charge.refunded',
      data: { object: { refunded: true, amount: 2000, amount_refunded: 2000, metadata: { kind: 'group_spot', groupPassId: 'pass-1' } } },
    } as unknown as Stripe.Event;
    expect(await handleGroupSpotWebhook(db, fullEv, NOW)).toBe('refunded');
    expect(exec).toHaveBeenCalled();
  });

  it('re-reads GroupPass inside locked $transaction and returns already if concurrent webhook won', async () => {
    let passReadCount = 0;
    const db = {
      user: { findUnique: async () => ({ dobYear: 1995 }) },
      $queryRawUnsafe: async (sql: string) => {
        if (sql.includes('FROM "GroupPass"')) {
          passReadCount++;
          return [{
            id: 'pass-1',
            groupId: 'grp1',
            userId: 'u-1',
            priceCents: 6500,
            status: passReadCount === 1 ? 'held' : 'active',
            paidAt: passReadCount === 1 ? null : NOW,
            holdExpiresAt: new Date(NOW.getTime() + 60_000),
            stripeCheckoutId: 'cs_live',
            maxSeats: 8,
          }];
        }
        if (sql.includes('FROM "GroupSeat"')) return [{ id: 'seat-1', slotKey: SLOT, seat: 1, status: 'held' }];
        return [];
      },
      $executeRawUnsafe: vi.fn().mockResolvedValue(1),
      $transaction: async <T>(fn: (tx: unknown) => Promise<T>) => fn(db),
    } as unknown as GroupSpotWebhookDb;

    const ev = {
      type: 'checkout.session.completed',
      data: { object: { id: 'cs_live', payment_status: 'paid', currency: 'usd', amount_total: 6500, metadata: { kind: 'group_spot', groupPassId: 'pass-1' } } },
    } as unknown as Stripe.Event;
    expect(await handleGroupSpotWebhook(db, ev, NOW)).toBe('already');
    expect(passReadCount).toBe(2);
  });
});

describe('B-3, B-4, N-1..N-4: Room security hardening', () => {
  it('resolveByeTarget ignores athlete-forged removedPeerId and honors coachPeerId', () => {
    const forged = { fromPeerId: 'peer-athlete-1', payload: JSON.stringify({ type: 'peer_removed', removedPeerId: 'peer-athlete-2' }) };
    expect(resolveByeTarget(forged, 'peer-coach')).toBe('peer-athlete-1');
    const legit = { fromPeerId: 'peer-coach', payload: JSON.stringify({ type: 'peer_removed', removedPeerId: 'peer-athlete-2' }) };
    expect(resolveByeTarget(legit, 'peer-coach')).toBe('peer-athlete-2');
  });

  it('rejects athlete forged bye with removedPeerId, empty peerId, scheduled signaling, ended mutations, non-online groups, and broadcasts bye on mid-session revocation', async () => {
    resetGroupSessions8Probe();

    let roomState = 'live';
    let enrolled = true;
    let sessionMode = 'online';
    const insertedSignals: { from: string; to: string; kind: string; payload: string }[] = [];

    const db = {
      user: {
        findUnique: async () => ({ dobYear: 1995 }),
        findMany: async () => [{ id: 'u-1', name: 'Alex Jordan' }, { id: 'coach-1', name: 'Coach' }],
      },
      $queryRawUnsafe: async (sql: string) => {
        if (sql.includes('information_schema.tables') || sql.includes('to_regclass')) return [{ ok: 1 }];
        if (sql.includes('FROM "GroupClass"')) return [{ id: 'grp1', ownerId: 'coach-1', trainerUserId: 'coach-1', sessionMode, startsAt: NOW }];
        if (sql.includes('FROM "GroupSeat"')) return enrolled ? [{ id: 's1' }] : [];
        if (sql.includes('FROM "GroupRoomState"')) return [{ state: roomState, spotlightPeerId: null }];
        if (sql.includes('FROM "GroupRoomPeer"') && sql.includes('"userId" = $2')) {
          return [{ peerId: 'peer-a1', userId: 'u-1', role: 'athlete', leftAt: null, removedAt: null }];
        }
        if (sql.includes('FROM "GroupRoomPeer"') && sql.includes('"removedAt" IS NULL')) {
          return [
            { peerId: 'peer-coach', userId: 'coach-1', role: 'coach', ready: true },
            { peerId: 'peer-a2', userId: 'u-2', role: 'athlete', ready: true },
          ];
        }
        return [];
      },
      $executeRawUnsafe: async (sql: string, ...args: unknown[]) => {
        if (sql.includes('INSERT INTO "GroupRoomSignal"')) {
          insertedSignals.push({ from: String(args[1]), to: String(args[2]), kind: String(args[3]), payload: String(args[4]) });
        }
        return 1;
      },
      $transaction: async <T>(fn: (tx: unknown) => Promise<T>) => fn(db),
    } as unknown as RoomDb;

    // B-3: athlete forged bye with removedPeerId -> 403 coach_only_signal
    const forgedRes = await postSignal(
      db,
      'u-1',
      { session: SLOT, peerId: 'peer-a1', toPeerId: 'peer-a2', kind: 'bye', payload: { type: 'peer_removed', removedPeerId: 'peer-a2' } },
      NOW,
      ALL_ON_ENV,
    );
    expect(forgedRes.status).toBe(403);
    expect(forgedRes.body.error).toBe('coach_only_signal');

    // N-3: empty peerId -> 400 peer_id_required
    expect((await getSignals(db, 'u-1', SLOT, 0, null, NOW, ALL_ON_ENV)).status).toBe(400);
    expect((await postSignal(db, 'u-1', { session: SLOT, peerId: '', toPeerId: 'peer-a2', kind: 'bye', payload: {} }, NOW, ALL_ON_ENV)).status).toBe(400);

    // N-3: signaling while room is scheduled -> 409 room_not_open
    roomState = 'scheduled';
    const schedRes = await postSignal(db, 'u-1', { session: SLOT, peerId: 'peer-a1', toPeerId: 'peer-a2', kind: 'bye', payload: {} }, NOW, ALL_ON_ENV);
    expect(schedRes.status).toBe(409);
    expect(schedRes.body.error).toBe('room_not_open');

    // N-4: ended room is terminal in postLobby
    roomState = 'ended';
    const reviveRes = await postLobby(db, 'coach-1', { session: SLOT, action: 'open' }, NOW, ALL_ON_ENV);
    expect(reviveRes.status).toBe(409);
    expect(reviveRes.body.error).toBe('room_ended');

    // B-4: mid-session revocation broadcasts bye to remaining peers
    roomState = 'live';
    enrolled = false;
    const revRes = await getSignals(db, 'u-1', SLOT, 0, 'peer-a1', NOW, ALL_ON_ENV);
    expect(revRes.status).toBe(404);
    expect(insertedSignals.length).toBe(1);
    expect(insertedSignals[0].kind).toBe('bye');
    expect(insertedSignals[0].from).toBe('peer-coach');
    expect(insertedSignals[0].to).toBe('peer-a2');
    expect(insertedSignals[0].payload).toContain('seat_revoked');

    // N-1: non-online group rejected by getLobby
    enrolled = true;
    sessionMode = 'in_person';
    expect((await getLobby(db, 'u-1', SLOT, NOW, ALL_ON_ENV)).status).toBe(404);
  });
});

describe('B-5: Pay-later store.takeSeats inside-lock duplicate-user check', () => {
  it('returns already_booked when user already holds a seat in the locked slot', async () => {
    resetGroupBookingProbe();
    const db = {
      $queryRawUnsafe: async (sql: string) => {
        if (sql.includes('information_schema.tables') || sql.includes('to_regclass')) return [{ ok: 1 }];
        if (sql.includes('pg_advisory_xact_lock')) return [];
        if (sql.includes('FROM "GroupSeat"')) return [{ userId: 'u-1', status: 'booked' }];
        return [];
      },
      $executeRawUnsafe: vi.fn().mockResolvedValue(1),
      $transaction: async <T>(fn: (tx: unknown) => Promise<T>) => fn(db),
    };

    const res = await takeSeats(
      db as never,
      {
        pass: { groupId: 'grp1', userId: 'u-1', kind: 'drop_in', sessions: 1, startWeek: 1, windowEnd: '2026-12-28', priceCents: 6500, payMode: 'later' },
        userId: 'u-1',
        max: 8,
        seats: [{ slotKey: SLOT, groupId: 'grp1', gymId: 'gym1', date: '2026-12-28', startsAt: NOW, kind: 'regular', makeupForId: null }],
      },
      NOW.getTime(),
    );
    expect(res).toEqual({ ok: false, reason: 'already_booked' });
  });
});
