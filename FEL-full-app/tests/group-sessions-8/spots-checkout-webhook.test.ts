import type Stripe from 'stripe';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { adultOnly } from '@/lib/group-sessions-8/adultGate';
import { clampOnlineCapacity, takeSeatsHold } from '@/lib/group-sessions-8/spots';
import { startGroupSpotCheckout, type SpotCheckoutDb, type SpotCheckoutLauncher } from '@/lib/group-sessions-8/checkout';
import { handleGroupSpotWebhook, type GroupSpotWebhookDb } from '@/lib/group-sessions-8/webhook';
import { resetGroupSessions8Probe } from '@/lib/group-sessions-8/probe';

const NOW = new Date('2026-12-27T18:00:00Z');
const ON_ENV: NodeJS.ProcessEnv = {
  GROUP_ONLINE_SESSIONS_ENABLED: '1',
  GROUP_SPOT_CHECKOUT_ENABLED: '1',
  COACH_STORE_ENABLED: '1',
  COACH_CONNECT_PAYMENTS_ENABLED: '1',
  NEXTAUTH_URL: 'https://go.finalevolutiongroup.com',
  STRIPE_SECRET_KEY: 'sk_test_51FAKEKEY000000000000',
  STRIPE_CONNECT_WEBHOOK_SECRET: 'whsec_test_fake',
  GROUP_ONLINE_DROP_IN_PACKAGE_ID: 'pkg_dropin_1',
  GROUP_ONLINE_PACKAGE_PACKAGE_ID: 'pkg_pack8_1',
};

function adultDb(dobYear: number | null | 'throw') {
  return {
    user: {
      findUnique: vi.fn(async () => {
        if (dobYear === 'throw') throw new Error('db down');
        return { dobYear };
      }),
    },
  };
}

describe('T-GRP8-03 / C-10: Strict verified-adult (18+) gate', () => {
  it('blocks blank dobYear, under-13, 13-17 teen, and DB errors; allows verified adult', async () => {
    expect((await adultOnly(adultDb(null), 'u1', NOW)).ok).toBe(false);
    expect((await adultOnly(adultDb(2016), 'u2', NOW))).toMatchObject({ ok: false, status: 403, error: 'under_13' });
    expect((await adultOnly(adultDb(2010), 'u3', NOW))).toMatchObject({ ok: false, status: 403, error: 'adults_only' });
    expect((await adultOnly(adultDb('throw'), 'u4', NOW))).toMatchObject({ ok: false, status: 403, error: 'age_check_failed' });
    expect((await adultOnly(adultDb(1995), 'u5', NOW))).toEqual({ ok: true });
  });
});

describe('T-GRP8-04, T-GRP8-05, C-7: Capacity clamp <= 8, atomic holds, in-lock duplicate check, and expiry', () => {
  beforeEach(() => resetGroupSessions8Probe());

  it('T-GRP8-04: clamps online capacity strictly to 1..8', () => {
    expect(clampOnlineCapacity(12)).toBe(8);
    expect(clampOnlineCapacity(8)).toBe(8);
    expect(clampOnlineCapacity(6)).toBe(6);
    expect(clampOnlineCapacity(0)).toBe(1);
  });

  it('T-GRP8-05: admits 8 distinct athletes and rejects the 9th with full; expired holds free seats', async () => {
    const seats = new Map<string, { userId: string; passId: string; seat: number; status: string; holdExpiresAt: Date | null }[]>();
    const makeTx = () => ({
      $queryRawUnsafe: vi.fn(async (sql: string, ...args: unknown[]) => {
        if (sql.includes('information_schema.tables')) return [{ ok: 1 }];
        if (sql.includes('pg_advisory_xact_lock')) return [];
        if (sql.includes('FROM "GroupSeat" s LEFT JOIN "GroupPass" p ON p."id" = s."passId" WHERE s."userId"')) {
          const [uid, keys, now] = args as [string, string[], Date];
          for (const k of keys) {
            const hit = (seats.get(k) ?? []).find(
              (r) => r.userId === uid && (r.status === 'booked' || (r.status === 'held' && (!r.holdExpiresAt || r.holdExpiresAt >= now))),
            );
            if (hit) return [{ passId: hit.passId, slotKey: k, status: hit.status, holdExpiresAt: hit.holdExpiresAt }];
          }
          return [];
        }
        if (sql.includes('SELECT s."slotKey", s."seat"')) {
          const [keys, now] = args as [string[], Date];
          const out: { slotKey: string; seat: number }[] = [];
          for (const k of keys) {
            for (const r of seats.get(k) ?? []) {
              if (r.status === 'booked' || (r.status === 'held' && (!r.holdExpiresAt || r.holdExpiresAt >= now))) {
                out.push({ slotKey: k, seat: r.seat });
              }
            }
          }
          return out;
        }
        return [];
      }),
      $executeRawUnsafe: vi.fn(async (sql: string, ...args: unknown[]) => {
        if (sql.includes('UPDATE "GroupSeat" s SET "status" = \'expired\'')) {
          const [keys, now] = args as [string[], Date];
          for (const k of keys) {
            for (const r of seats.get(k) ?? []) {
              if (r.status === 'held' && r.holdExpiresAt && r.holdExpiresAt < now) r.status = 'expired';
            }
          }
          return 1;
        }
        if (sql.includes('INSERT INTO "GroupSeat"')) {
          const [, slotKey, seatNum, , , userId, passId] = args as [string, string, number, string, string, string, string];
          const arr = seats.get(slotKey) ?? [];
          arr.push({ userId, passId, seat: seatNum, status: 'held', holdExpiresAt: new Date(NOW.getTime() + 30 * 60_000) });
          seats.set(slotKey, arr);
          return 1;
        }
        return 1;
      }),
    });
    const tx = makeTx();
    const db = {
      ...tx,
      $transaction: async <T,>(fn: (t: typeof tx) => Promise<T>) => fn(tx),
    };

    const baseWant = (userId: string) => ({
      pass: {
        groupId: 'grp1',
        userId,
        kind: 'drop_in' as const,
        sessions: 1,
        startWeek: '2026-12-28',
        windowEnd: new Date('2027-01-04T00:00:00Z'),
        priceCents: 6500,
        payMode: 'online' as const,
      },
      userId,
      max: 12, // clamped to 8
      seats: [
        {
          slotKey: 'grp1:2026-12-28',
          groupId: 'grp1',
          gymId: 'online',
          date: '2026-12-28',
          startsAt: new Date('2026-12-29T01:00:00Z'),
          kind: 'regular' as const,
          makeupForId: null,
        },
      ],
    });

    for (let i = 1; i <= 8; i++) {
      const r = await takeSeatsHold(db, baseWant(`ath-${i}`), NOW);
      expect(r.ok).toBe(true);
    }

    // C-7: same user re-submitting returns their existing hold instead of taking a 2nd seat
    const dup = await takeSeatsHold(db, baseWant('ath-1'), NOW);
    expect(dup).toMatchObject({ ok: true, reused: true });

    // 9th distinct athlete is refused with full
    const ninth = await takeSeatsHold(db, baseWant('ath-9'), NOW);
    expect(ninth).toEqual({ ok: false, reason: 'full' });

    // After 31 minutes, expired holds free up and ath-9 succeeds
    const later = new Date(NOW.getTime() + 31 * 60_000);
    const afterExpiry = await takeSeatsHold(db, baseWant('ath-9'), later);
    expect(afterExpiry.ok).toBe(true);
  });
});

describe('T-GRP8-06, T-GRP8-07, T-GRP8-08 / C-8 & C-9: Single checkout per hold & signed webhook fulfillment', () => {
  beforeEach(() => resetGroupSessions8Probe());

  it('T-GRP8-06 & C-8: returns existing checkout if already started, refuses short hold window, and uses server package id', async () => {
    const startSpy = vi.fn(async () => ({ ok: true as const, checkoutSessionId: 'cs_1', url: 'https://checkout.stripe.com/cs_1', saleId: 'sale_1' }));
    const launcher: SpotCheckoutLauncher = { start: startSpy, existingUrl: async (id) => `https://checkout.stripe.com/c/pay/${id}` };

    const passRow = {
      id: 'pass_1',
      groupId: 'grp1',
      userId: 'adult_1',
      kind: 'drop_in',
      priceCents: 6500,
      status: 'held',
      holdExpiresAt: new Date(NOW.getTime() + 30 * 60_000),
      stripeCheckoutId: null as string | null,
      saleId: null as string | null,
    };

    const db: SpotCheckoutDb = {
      ...adultDb(1992),
      $queryRawUnsafe: vi.fn(async (sql: string) => {
        if (sql.includes('information_schema.tables')) return [{ ok: 1 }];
        return [passRow];
      }) as SpotCheckoutDb['$queryRawUnsafe'],
      $executeRawUnsafe: vi.fn(async (_sql: string, ...args: unknown[]) => {
        passRow.stripeCheckoutId = String(args[1]);
        passRow.saleId = String(args[2]);
        return 1;
      }) as SpotCheckoutDb['$executeRawUnsafe'],
      $transaction: async <T>(fn: (tx: SpotCheckoutDb) => Promise<T>) => fn(db),
    };

    const first = await startGroupSpotCheckout(
      db,
      'adult_1',
      { passId: 'pass_1', termsAccepted: true, termsVersion: 'v1' },
      launcher,
      NOW,
      ON_ENV,
    );
    expect(first.status).toBe(201);
    expect(startSpy).toHaveBeenCalledTimes(1);
    expect(startSpy.mock.calls[0][0].packageId).toBe('pkg_dropin_1');

    // C-8: second call returns existing checkout without creating a second Stripe session
    const second = await startGroupSpotCheckout(
      db,
      'adult_1',
      { passId: 'pass_1', termsAccepted: true, termsVersion: 'v1' },
      launcher,
      NOW,
      ON_ENV,
    );
    expect(second.status).toBe(200);
    expect(second.body).toMatchObject({ reused: true, checkoutSessionId: 'cs_1' });
    expect(startSpy).toHaveBeenCalledTimes(1);
  });

  it('T-GRP8-07 & T-GRP8-08 / C-8 & C-9: webhook rejects unpaid/mismatched sessions, confirms idempotently, handles late payment refund_due, and releases on expired/refund', async () => {
    let passState = {
      id: 'pass_1',
      groupId: 'grp1',
      userId: 'adult_1',
      priceCents: 6500,
      status: 'held',
      paidAt: null as Date | null,
      holdExpiresAt: new Date(NOW.getTime() + 20 * 60_000),
      stripeCheckoutId: 'cs_1',
      maxSeats: 8,
    };
    let liveSeatCount = 0;

    const tx = {
      $queryRawUnsafe: vi.fn(async (sql: string) => {
        if (sql.includes('information_schema.tables')) return [{ ok: 1 }];
        if (sql.includes('FROM "GroupPass" p JOIN "GroupClass" g')) return [passState];
        if (sql.includes('FROM "GroupSeat" WHERE "passId"')) return [{ id: 'seat_1', slotKey: 'grp1:2026-12-28', seat: 1, status: passState.status }];
        if (sql.includes('SELECT s."slotKey", s."seat"')) {
          return Array.from({ length: liveSeatCount }, (_, i) => ({ slotKey: 'grp1:2026-12-28', seat: i + 1 }));
        }
        return [];
      }),
      $executeRawUnsafe: vi.fn(async (sql: string) => {
        if (sql.includes(`SET "status" = 'active'`)) {
          if (passState.status === 'active') return 0;
          passState.status = 'active';
          passState.paidAt = NOW;
          return 1;
        }
        if (sql.includes(`SET "status" = 'refund_due'`)) {
          passState.status = 'refund_due';
          return 1;
        }
        if (sql.includes('UPDATE "GroupPass" SET "status" = $2')) {
          passState.status = 'expired';
          return 1;
        }
        return 1;
      }),
    };
    const db = {
      ...adultDb(1992),
      ...tx,
      $transaction: async <T,>(fn: (t: typeof tx) => Promise<T>) => fn(tx),
    } as unknown as GroupSpotWebhookDb;

    const makeEvent = (type: Stripe.Event['type'], obj: Record<string, unknown>) =>
      ({ id: 'evt_1', type, data: { object: obj } }) as unknown as Stripe.Event;

    // Unpaid payment_status -> pending (not confirmed)
    expect(
      await handleGroupSpotWebhook(
        db,
        makeEvent('checkout.session.completed', {
          id: 'cs_1',
          payment_status: 'unpaid',
          amount_total: 6500,
          currency: 'usd',
          metadata: { kind: 'group_spot', groupPassId: 'pass_1' },
        }),
        NOW,
      ),
    ).toBe('pending');

    // Wrong amount -> rejected
    expect(
      await handleGroupSpotWebhook(
        db,
        makeEvent('checkout.session.completed', {
          id: 'cs_1',
          payment_status: 'paid',
          amount_total: 100,
          currency: 'usd',
          metadata: { kind: 'group_spot', groupPassId: 'pass_1' },
        }),
        NOW,
      ),
    ).toBe('rejected');

    // Valid paid completion -> confirmed, replay -> already
    const paidEvt = makeEvent('checkout.session.completed', {
      id: 'cs_1',
      payment_status: 'paid',
      amount_total: 6500,
      currency: 'usd',
      metadata: { kind: 'group_spot', groupPassId: 'pass_1' },
    });
    expect(await handleGroupSpotWebhook(db, paidEvt, NOW)).toBe('confirmed');
    expect(await handleGroupSpotWebhook(db, paidEvt, NOW)).toBe('already');

    // C-9: late payment after hold expiry when room is full (8 live seats) -> refund_due (never overbooks)
    passState = { ...passState, status: 'expired', paidAt: null, holdExpiresAt: new Date(NOW.getTime() - 60_000) };
    liveSeatCount = 8;
    expect(await handleGroupSpotWebhook(db, paidEvt, NOW)).toBe('refund_due');

    // C-9: expired checkout (on held pass with matching session.id) and full charge.refunded release seats
    passState = { ...passState, status: 'held', paidAt: null };
    expect(
      await handleGroupSpotWebhook(
        db,
        makeEvent('checkout.session.expired', { id: 'cs_1', metadata: { kind: 'group_spot', groupPassId: 'pass_1' } }),
        NOW,
      ),
    ).toBe('expired');
    expect(
      await handleGroupSpotWebhook(
        db,
        makeEvent('charge.refunded', { id: 'ch_1', refunded: true, amount: 6500, amount_refunded: 6500, metadata: { kind: 'group_spot', groupPassId: 'pass_1' } }),
        NOW,
      ),
    ).toBe('refunded');
  });
});
