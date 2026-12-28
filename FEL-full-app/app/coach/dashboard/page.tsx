import { p7GlassProps } from '@/lib/ui/phase7/readableFloor';
import { isP7PurpleGlassOn } from '@/lib/ui/phase7/switches';
import { notFound, redirect } from 'next/navigation';
import Link from 'next/link';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { loginPath } from '@/lib/auth/safeNext';
import { prisma } from '@/lib/db';
import { isCoachStoreEnabled } from '@/lib/flags';
import { isStoreCoach } from '@/lib/coach-store/gate';
import { isMissingTable, logStoreUnavailable } from '@/lib/coach-store/gate';
import { reviewUrgency } from '@/lib/coach-store/reviews';
import { reviewHref, reviewStudioOpen } from '@/lib/coach-store/reviewLink';
import { PAIN_LINE } from '@/lib/coach-store/constants';
import { SyncWithStripe } from '@/components/coach-store/sync-stripe';
import { platformFeePolicy } from '@/lib/coach-business/config';
import { platformFeeLabel } from '@/lib/coach-business/fees';
import { readCoachPlan } from '@/lib/coach-business/planServer';
import { planDb } from '@/lib/coach-business/server';
import { sellerNeedsBirthYear } from '@/lib/seller/server';
import { SellerBirthYearPrompt } from '@/components/seller/birth-year-prompt';
import { Title } from '@/components/ui/fel/title';

export const dynamic = 'force-dynamic';

export default async function DashboardPage() {
  if (!isCoachStoreEnabled()) notFound();
  const session = await getServerSession(authOptions);
  const userId = (session?.user as { id?: string } | undefined)?.id;
  if (!userId) redirect(loginPath('/coach/dashboard'));
  // SELLER-18-1 v2: a coach with no birth year is asked for one — instead of a 404 once SELLER_ADULT_GATE_ENABLED refuses
  // them, and as a line on the dashboard while it is off. Anyone else without the gate's yes still gets the 404.
  const askYear = await sellerNeedsBirthYear(userId, 'coach_store');
  if (!(await isStoreCoach(userId))) {
    if (askYear) return <main {...p7GlassProps()} className="mx-auto max-w-3xl px-4 py-8 text-white"><SellerBirthYearPrompt next="/coach/dashboard" /></main>;
    notFound();
  }
  const now = new Date();
  let bookings: Awaited<ReturnType<typeof prisma.booking.findMany>> = [];
  try {
    bookings = await prisma.booking.findMany({ where: { coachUserId: userId }, orderBy: { dueAt: 'asc' } });
  } catch (err) {
    if (!isMissingTable(err)) throw err;
    logStoreUnavailable();
    return <main className="px-4 py-8 text-white">Coach store is not set up yet.</main>;
  }
  const feeLabel = platformFeeLabel(platformFeePolicy(), await readCoachPlan(planDb(), userId).catch(() => 'free' as const));
  const earned = bookings.filter((b) => b.status === 'PAID').reduce((n, b) => n + (b.priceCents - b.platformFeeCents - b.stripeFeeCents), 0);
  return (
    <main {...p7GlassProps()} className={`${isP7PurpleGlassOn() ? 'p7-glass-shell ' : ''}mx-auto max-w-3xl px-4 py-8 text-white`}>
      <Title>Today</Title>
      <p className="mt-2 text-sm">All times Pacific.</p>
      {askYear ? <SellerBirthYearPrompt next="/coach/dashboard" /> : null}
      <p className="mt-2 text-sm"><Link className="underline" href="/coach/dashboard/settings">Hours and days off</Link></p>
      <p className="mt-2"><SyncWithStripe /></p>
      <p className="mt-2 text-sm">Balance (accrued) ${(earned / 100).toFixed(2)}. Payouts are manual for now.</p>
      {/* owner call 5 (2026-10-27): the fee is read from the coach-business fee config (lib/coach-business/config.ts
          platformFeePolicy, the coach's plan) — the business dashboard's own "FEL keeps {fee}" — never a typed number */}
      <p className="mt-1 text-sm text-fel-white-60">FEL keeps {feeLabel}. Stripe&apos;s card fee comes out of your share.</p>
      <ul className="mt-4 space-y-2 text-sm">
        {bookings.map((b) => (
          <li key={b.id} className="rounded-xl border border-fel-wire-10 p-3">
            {b.kind} · {b.status}
            {b.painYes ? <span className="ml-2 rounded bg-red-500/30 px-2">Pain — {PAIN_LINE}</span> : null}
            {b.dueAt ? <span className="ml-2">{reviewUrgency(b.dueAt, now)}</span> : null}
            {reviewStudioOpen(b) ? <Link className="ml-2 underline" href={reviewHref(b.id)}>Open review</Link> : null}
          </li>
        ))}
      </ul>
    </main>
  );
}
