// Fitness service card 2 (owner, 2026-12-26: "Yes, fix it now"). One real payment is one sale in the ledger, however
// often Stripe delivers an event, in whatever order, and whether the webhook or the buyer's return page ran first.
//
// The fault: a membership's money is recorded on invoice.paid (keyed on the event). A checkout.session.completed that
// found the access already ACTIVE (a redelivery, the event arriving after invoice.paid, or the buyer's return page
// verifying the session) posted the same sale again under the session's key, which the ledger cannot see as a repeat
// because the two keys differ.
//
// Each case prints nothing and asserts the ledger itself: the number of MARKETPLACE_SALE rows and the money in each
// account. The "before the fix" figures are stated beside each assertion; they were measured by running this file
// against the unfixed handler.
//
// Real code: the checkout route, the shared /api/stripe/webhook, lib/coach-store/webhook.ts, verify-checkout and the
// ledger. Faked: Stripe, the session, Prisma (write-spy tables).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { newSpyDb, type SpyDb } from '@/tests/helpers/writeSpyDb';
import {
  ADULT, checkoutSessionFixture, eventFixture, fakeStripe, guardedPrisma, invoiceFixture, jsonRequest, seedBuyers,
  subscriptionFixture, webhookRequest, type FakeStripe,
} from '@/tests/helpers/stripeSales';

const h = vi.hoisted(() => ({
  db: null as unknown as SpyDb,
  stripe: null as unknown as FakeStripe,
  user: null as string | null,
}));

vi.mock('next-auth', () => ({ getServerSession: vi.fn(async () => (h.user ? { user: { id: h.user } } : null)) }));
vi.mock('@/lib/auth', () => ({ authOptions: {} }));
vi.mock('@/lib/db', () => ({ get prisma() { return guardedPrisma(h.db); } }));
vi.mock('@/lib/stripe', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/stripe')>()),
  getStripe: () => h.stripe.client,
}));

const { POST: coachCheckout } = await import('@/app/api/coach-store/checkout/route');
const { POST: webhook } = await import('@/app/api/stripe/webhook/route');
const { verifyCheckoutSession } = await import('@/lib/stripe/verify-checkout');
const { STORE_PRICES } = await import('./storePrices');
const { itemKeyFor } = await import('./manifest');
const { STORE_TERMS_VERSION } = await import('@/lib/store-terms');
const { coachFeeCents } = await import('@/lib/fees');

const COACH = 'coach-elijah';
const ENV: Record<string, string> = {
  STRIPE_SECRET_KEY: 'sk_test_membership_replay_fake',
  STRIPE_WEBHOOK_SECRET: 'whsec_test_fake',
  NEXTAUTH_URL: 'https://fel.test',
  COACH_STORE_ENABLED: '1',
  COACH_STORE_PAYMENTS_ENABLED: '1',
  COACH_STORE_COACH_USER_IDS: COACH,
};
const saved: Record<string, string | undefined> = {};
const ALL_DAY = [0, 1, 2, 3, 4, 5, 6].map((dow) => ({ dow, startMin: 0, endMin: 1440 }));
/** Stripe's card fee in the fake client (tests/helpers/stripeSales.ts). */
const CARD_FEE = 59;

/** The store's coach is on the allow-list, which is a paid plan: FEL's share is 0% unless a test sets a rate. */
function setUp() {
  h.db = newSpyDb();
  h.stripe = fakeStripe();
  h.user = ADULT;
  seedBuyers(h.db);
  (h.db.tables.stripeCustomer ??= []).push({ id: 'sc-adult', userId: ADULT, stripeCustomerId: 'cus_adult' });
  (h.db.tables.instructor ??= []).push({
    id: 'instructor-1', userId: COACH, slug: 'elijah', published: true,
    weeklyHours: ALL_DAY, blackoutDates: [], bufferMinutes: 15, minNoticeHours: 12, maxDaysAhead: 28,
  });
  for (const row of STORE_PRICES) {
    (h.db.tables.marketplaceListing ??= []).push({
      id: `listing-${row.key}`, creatorId: COACH, title: row.title, priceUsd: row.priceCents, active: true,
      listingType: 'COACH_STORE', itemKey: itemKeyFor(row.manifest ?? { kind: 'video_review' }, 'elijah'),
      manifest: JSON.stringify(row.manifest),
    });
  }
  for (const [k, v] of Object.entries(ENV)) { saved[k] = process.env[k]; process.env[k] = v; }
  saved.PLATFORM_FEE_BPS_PRO = process.env.PLATFORM_FEE_BPS_PRO;
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
}

beforeEach(() => setUp());
afterEach(() => {
  for (const k of Object.keys(saved)) { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k]; }
  vi.restoreAllMocks();
});

async function deliver(type: string, object: unknown, id?: string) {
  const res = await webhook(webhookRequest(eventFixture(type, object, id)));
  return { status: res.status, json: await res.json() };
}

/** What the ledger holds: how many sales, and the money in each account (cents; a credit is negative). */
function ledger() {
  const sales = (h.db.tables.ledgerTransaction ?? []).filter((t) => t.kind === 'MARKETPLACE_SALE');
  const accounts = new Map((h.db.tables.ledgerAccount ?? []).map((a) => [a.id, a.type as string]));
  // The write-spy keeps a transaction's nested postings on the row itself.
  const postings = sales.flatMap((t) => (t.postings?.create ?? []) as { accountId: string; amount: number }[]);
  const sum = (type: string) => postings.filter((p) => accounts.get(p.accountId) === type).reduce((n, p) => n + p.amount, 0);
  return {
    sales: sales.length,
    keys: sales.map((t) => t.idempotencyKey as string),
    external: sum('EXTERNAL'),
    fel: sum('PLATFORM_REVENUE'),
    coach: sum('CREATOR_ACCRUAL'),
  };
}

/** The buyer starts a checkout; nothing is delivered yet. Returns the two Stripe objects a delivery carries. */
async function start(key: 'membership' | 'dunking-plyometrics-8wk') {
  const res = await coachCheckout(jsonRequest({ listingId: `listing-${key}`, termsAccepted: true, termsVersion: STORE_TERMS_VERSION }));
  expect(res.status).toBe(200);
  const rowId = (await res.json()).rowId as string;
  const params = h.stripe.created[0];
  for (const row of h.db.tables.programAccess ?? []) if (row.id === rowId) row.createdAt = new Date();
  const membership = key === 'membership';
  const price = params.line_items[0].price_data.unit_amount as number;
  const subId = 'sub_m';
  if (membership) h.stripe.subscriptions[subId] = subscriptionFixture({ id: subId, metadata: params.subscription_data.metadata });
  const session = checkoutSessionFixture({
    id: `cs_${key}`, mode: membership ? 'subscription' : 'payment', amountTotal: price,
    paymentIntent: membership ? null : 'pi_one', subscription: membership ? subId : null, clientReferenceId: ADULT, metadata: params.metadata,
  });
  h.stripe.sessions[session.id] = session as any;
  const invoice = (id: string, reason: 'subscription_create' | 'subscription_cycle' = 'subscription_create') => invoiceFixture({
    id, subscription: subId, paymentIntent: `pi_${id}`, amountPaid: price, billingReason: reason,
    metadata: membership ? params.subscription_data.metadata : {},
  });
  return { rowId, session, invoice, price };
}

const access = (rowId: string) => (h.db.tables.programAccess ?? []).find((r) => r.id === rowId)!;

/** One payment of `price` on a paid coach plan: the buyer's money in, the card fee out, nothing to FEL, the rest to the coach. */
const onePayment = (price: number, n = 1) => ({ sales: n, external: n * (price - CARD_FEE), fel: 0, coach: -n * (price - CARD_FEE) });

describe('coach store membership: one payment is one sale', () => {
  it('the usual order: checkout posts nothing, the invoice posts the sale once', async () => {
    const { rowId, session, invoice, price } = await start('membership');
    await deliver('checkout.session.completed', session);
    expect(ledger().sales).toBe(0);
    expect(access(rowId).status).toBe('ACTIVE');
    await deliver('invoice.paid', invoice('in_1'));
    expect(ledger()).toMatchObject(onePayment(price));
  });

  it('the same checkout event delivered twice, then the invoice: one sale (before the fix: 2)', async () => {
    const { session, invoice, price } = await start('membership');
    await deliver('checkout.session.completed', session, 'evt_same');
    const again = await deliver('checkout.session.completed', session, 'evt_same');
    expect(again.status).toBe(200);
    // Before the fix the second delivery posted a sale of the full price with no card fee: coach +price.
    expect(ledger().sales).toBe(0);
    await deliver('invoice.paid', invoice('in_1'));
    expect(ledger()).toMatchObject(onePayment(price));
  });

  it('the checkout event replayed after invoice.paid: still one sale (before the fix: 2)', async () => {
    const { session, invoice, price } = await start('membership');
    await deliver('checkout.session.completed', session);
    await deliver('invoice.paid', invoice('in_1'));
    const before = ledger();
    // A redelivery carries a new event id for the same session; so does a second, manual resend.
    await deliver('checkout.session.completed', session);
    await deliver('checkout.session.completed', session, 'evt_resend');
    expect(ledger()).toEqual(before);
    expect(ledger()).toMatchObject(onePayment(price));
    expect(ledger().keys.every((k) => k.startsWith('stripe-event:'))).toBe(true);
  });

  it('out of order, invoice.paid before the checkout event: one sale (before the fix: 2), and the access is whole', async () => {
    const { rowId, session, invoice, price } = await start('membership');
    await deliver('invoice.paid', invoice('in_1'));
    expect(access(rowId).status).toBe('ACTIVE');
    expect(ledger()).toMatchObject(onePayment(price));
    await deliver('checkout.session.completed', session);
    expect(ledger()).toMatchObject(onePayment(price));
    // The late checkout event still names the subscription on the row, which a refund is found by.
    expect(access(rowId).stripeSubscriptionId).toBe('sub_m');
    // Its Order is closed too.
    expect((h.db.tables.order ?? []).filter((o) => o.stripeSessionId === session.id).every((o) => o.status === 'PAID')).toBe(true);
  });

  it("the buyer's return page verifying the session after the webhook: one sale (before the fix: 2)", async () => {
    const { session, invoice, price } = await start('membership');
    await deliver('checkout.session.completed', session);
    await deliver('invoice.paid', invoice('in_1'));
    const first = await verifyCheckoutSession(ADULT, session.id);
    const second = await verifyCheckoutSession(ADULT, session.id);
    expect(first).toMatchObject({ ok: true, status: 'fulfilled' });
    expect(second).toMatchObject({ ok: true, status: 'fulfilled' });
    expect(ledger()).toMatchObject(onePayment(price));
  });

  it("the return page first, then the webhook's two events: one sale", async () => {
    const { session, invoice, price } = await start('membership');
    await verifyCheckoutSession(ADULT, session.id);
    expect(ledger().sales).toBe(0);
    await deliver('checkout.session.completed', session);
    await deliver('invoice.paid', invoice('in_1'));
    expect(ledger()).toMatchObject(onePayment(price));
  });

  it('the same invoice.paid event delivered twice: one sale', async () => {
    const { session, invoice, price } = await start('membership');
    await deliver('checkout.session.completed', session);
    await deliver('invoice.paid', invoice('in_1'), 'evt_inv_1');
    const again = await deliver('invoice.paid', invoice('in_1'), 'evt_inv_1');
    expect(again.json.deduped).toBe(true);
    expect(ledger()).toMatchObject(onePayment(price));
  });

  it('a renewal is a second real payment: two sales, and a replayed checkout event adds none', async () => {
    const { session, invoice, price } = await start('membership');
    await deliver('checkout.session.completed', session);
    await deliver('invoice.paid', invoice('in_1'));
    await deliver('invoice.paid', invoice('in_2', 'subscription_cycle'));
    await deliver('checkout.session.completed', session);
    expect(ledger()).toMatchObject(onePayment(price, 2));
  });

  it('when FEL takes a share (5% here) it is taken once, not twice', async () => {
    process.env.PLATFORM_FEE_BPS_PRO = '500';
    const { session, invoice, price } = await start('membership');
    await deliver('checkout.session.completed', session);
    await deliver('invoice.paid', invoice('in_1'));
    await deliver('checkout.session.completed', session);
    const fee = coachFeeCents('pro', 'store_membership', price, { bpsFree: 500, bpsPro: 500 });
    expect(fee).toBeGreaterThan(0);
    // Before the fix: FEL's share and the coach's were both posted twice (fel −2×fee).
    expect(ledger()).toMatchObject({ sales: 1, external: price - CARD_FEE, fel: -fee, coach: -(price - fee - CARD_FEE) });
  });
});

describe('coach store one-off programme: unchanged by the fix', () => {
  it('the checkout event delivered three times and verified twice: one sale, under the session key', async () => {
    const { rowId, session, price } = await start('dunking-plyometrics-8wk');
    await deliver('checkout.session.completed', session, 'evt_a');
    await deliver('checkout.session.completed', session, 'evt_a');
    await deliver('checkout.session.completed', session);
    await verifyCheckoutSession(ADULT, session.id);
    await verifyCheckoutSession(ADULT, session.id);
    expect(access(rowId).status).toBe('ACTIVE');
    expect(ledger()).toMatchObject(onePayment(price));
    expect(ledger().keys).toEqual([`stripe-session:${session.id}`]);
  });

  it('a one-off whose first delivery opened the access but lost its ledger write is repaired by the replay, once', async () => {
    const { session, price } = await start('dunking-plyometrics-8wk');
    await deliver('checkout.session.completed', session);
    // The crash between the status write and the ledger write: the access is ACTIVE and the sale is missing.
    h.db.tables.ledgerTransaction = [];
    h.db.tables.ledgerPosting = [];
    await deliver('checkout.session.completed', session);
    await deliver('checkout.session.completed', session);
    expect(ledger()).toMatchObject(onePayment(price));
  });
});
