import { getServerSession } from 'next-auth';
import { notFound, redirect } from 'next/navigation';
import { authOptions } from '@/lib/auth';
import { loginPath } from '@/lib/auth/safeNext';
import { prisma } from '@/lib/db';
import { isCoachReferralTrackingEnabled } from '@/lib/flags';
import { coachReferralView } from '@/lib/marketing/coachReferral';
import { COACH_REFERRALS_HREF, REFERRAL_COPY as C } from '@/lib/marketing/coachReferralCore';
import { CoachReferralCard } from '@/components/marketing/coach-referral-card';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Referral link — Final Evolution Lab', robots: { index: false, follow: false } };

const stop = (marker: string, text: string) => (
  <main className="mx-auto max-w-xl px-4 py-16 text-white" data-coach-referral={marker}>{text}</main>
);

/**
 * /profile/referrals — PASSION-4 (lib/marketing/coachReferral.ts). COACH_REFERRAL_TRACKING_ENABLED off (the default): a 404
 * for everyone before anything is read. On: signed-in only (signed out goes to sign-in and back). Only a verified adult sees
 * the link and counts; everyone else, and a session with no user id, gets one stop line with no links. The only reads are the
 * viewer's own birth year, own code and counts. Nothing is written by viewing the page (the code is made by the button's POST).
 */
export default async function CoachReferralsPage() {
  if (!isCoachReferralTrackingEnabled()) notFound();
  const session = await getServerSession(authOptions);
  if (!session) redirect(loginPath(COACH_REFERRALS_HREF));
  const userId = (session.user as { id?: string } | undefined)?.id;
  if (!userId || typeof userId !== 'string') return stop('no-user', C.adultsOnly);
  let result;
  try {
    result = await coachReferralView(prisma, userId, { create: false });
  } catch {
    return stop('unavailable', C.unavailable);
  }
  if (result.kind === 'adults_only') return stop('adults-only', C.adultsOnly);
  return (
    <div className="min-h-screen bg-[#050505]" data-coach-referral="open">
      <CoachReferralCard initial={result.view} />
    </div>
  );
}
