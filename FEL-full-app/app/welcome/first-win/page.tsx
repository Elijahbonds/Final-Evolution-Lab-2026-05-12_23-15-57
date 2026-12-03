import { getServerSession } from 'next-auth';
import { notFound, redirect } from 'next/navigation';
import { authOptions } from '@/lib/auth';
import { loginPath } from '@/lib/auth/safeNext';
import { prisma } from '@/lib/db';
import { isCoachFirstWinEnabled } from '@/lib/flags';
import { readDobYear } from '@/lib/privacy/scanSaveGate';
import { FIRST_WIN_AGE_HREF, FIRST_WIN_COPY as C, MIRROR_FIRST_WIN_HREF, firstWinAccess } from '@/lib/onboarding/mirrorFirstWin';
import { MirrorFirstWin } from '@/components/onboarding/mirror-first-win';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Your first win — Final Evolution Lab', robots: { index: false, follow: false } };

const stop = (marker: string) => (
  <main className="mx-auto max-w-xl px-4 py-16 text-white" data-first-win-page={marker}>{C.blocked}</main>
);

/**
 * /welcome/first-win — PASSION-5 (lib/onboarding/mirrorFirstWin.ts). COACH_FIRST_WIN_ENABLED off (the default): a 404 for everyone
 * before anything is read. On: signed-in only (signed out goes to sign-in and back). Adults and 13–17 get the one free step; 13 and
 * under, and a session with no user id, get one stop line with no links; no birth year goes to the age step. The only server read is
 * the viewer's own birth year (one column). Nothing is written here.
 */
export default async function FirstWinPage() {
  if (!isCoachFirstWinEnabled()) notFound();
  const session = await getServerSession(authOptions);
  if (!session) redirect(loginPath(MIRROR_FIRST_WIN_HREF));
  const userId = (session.user as { id?: string } | undefined)?.id;
  if (!userId || typeof userId !== 'string') return stop('no-user');
  const access = firstWinAccess(await readDobYear(prisma, userId, 'first_win_page'));
  if (access === 'age_required') redirect(FIRST_WIN_AGE_HREF);
  if (access === 'blocked') return stop('blocked');
  return (
    <div className="min-h-screen bg-[#050505]" data-first-win-page={access}>
      <MirrorFirstWin />
    </div>
  );
}
