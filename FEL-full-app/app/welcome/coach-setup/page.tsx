import { getServerSession } from 'next-auth';
import { notFound, redirect } from 'next/navigation';
import { authOptions } from '@/lib/auth';
import { loginPath } from '@/lib/auth/safeNext';
import { prisma } from '@/lib/db';
import { isCoachSetupEnabled } from '@/lib/flags';
import { readDobYear } from '@/lib/privacy/scanSaveGate';
import { AGE_HREF, COACH_SETUP_HREF, coachSetupAccess } from '@/lib/onboarding/coachSetup';
import { welcomeHref } from '@/lib/onboarding/firstRun';
import { CoachSetup } from '@/components/onboarding/coach-setup';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Set up your coaching space — Final Evolution Lab', robots: { index: false } };

/**
 * /welcome/coach-setup — PASSION-1: the five-step coach setup (lib/onboarding/coachSetup.ts). COACH_SETUP_ENABLED off
 * (the default): a 404 for everyone, signed in or not, before anything is read. On: signed-in only, and verified adults
 * only, the same rule as /welcome's teach path. No birth year goes to the age step first; a teen or under 13 is sent to
 * /welcome's teach, which shows train and holds teach in the picker.
 */
export default async function CoachSetupPage() {
  if (!isCoachSetupEnabled()) notFound();
  const session = await getServerSession(authOptions);
  if (!session) redirect(loginPath(COACH_SETUP_HREF));
  const userId = (session.user as { id?: string } | undefined)?.id;
  const access = coachSetupAccess(userId ? await readDobYear(prisma, userId, 'coach_setup_page') : null);
  if (access === 'age_required') redirect(AGE_HREF);
  if (access === 'not_adult') redirect(welcomeHref('teach'));
  return (
    <div className="min-h-screen bg-[#050505]">
      <CoachSetup adult />
    </div>
  );
}
