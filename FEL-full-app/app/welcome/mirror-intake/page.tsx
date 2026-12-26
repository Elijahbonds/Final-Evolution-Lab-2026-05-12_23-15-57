import { getServerSession } from 'next-auth';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { authOptions } from '@/lib/auth';
import { loginPath } from '@/lib/auth/safeNext';
import { prisma } from '@/lib/db';
import { isCoachMirrorIntakeEnabled } from '@/lib/flags';
import { readDobYear } from '@/lib/privacy/scanSaveGate';
import { INTAKE_AGE_HREF, TEEN_FREE_LINK, INTAKE_COPY as C, MIRROR_INTAKE_HREF, intakeAccess } from '@/lib/coach/mirrorIntake';
import { MirrorIntake } from '@/components/mirror/mirror-intake';
import { Title } from '@/components/ui/fel/title';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Movement check — Final Evolution Lab', robots: { index: false, follow: false } };

/**
 * /welcome/mirror-intake — PASSION-3 (lib/coach/mirrorIntake.ts). COACH_MIRROR_INTAKE_ENABLED off (the default): a 404 for
 * everyone before anything is read. On: signed-in only. A verified adult gets the link to the existing Quick Screen and the
 * matched free program; 13–17 get free training only (no camera link, no intake); under 13 never enters; no birth year
 * goes to the age step. The only server read is the viewer's own birth year.
 */
export default async function MirrorIntakePage() {
  if (!isCoachMirrorIntakeEnabled()) notFound();
  const session = await getServerSession(authOptions);
  if (!session) redirect(loginPath(MIRROR_INTAKE_HREF));
  const userId = (session.user as { id?: string } | undefined)?.id;
  // A session with no user id gets the stop card here, not the age step: /age sends an id-less session to login, which sends it back (a loop; Cyber F4).
  if (!userId) {
    return <main className="mx-auto max-w-xl px-4 py-16 text-white" data-mirror-intake="no-user">{C.blocked}</main>;
  }
  const access = intakeAccess(await readDobYear(prisma, userId, 'mirror_intake_page'));
  if (access === 'age_required') redirect(INTAKE_AGE_HREF);
  if (access === 'blocked') {
    return <main className="mx-auto max-w-xl px-4 py-16 text-white" data-mirror-intake="blocked">{C.blocked}</main>;
  }
  if (access === 'teen') {
    return (
      <main className="mx-auto max-w-xl px-4 py-8 text-white" data-mirror-intake="teen">
        <Title>{C.teenHeading}</Title>
        <p className="mt-2 text-[13.5px] text-fel-white-70">{C.teenLine}</p>
        <Link href={TEEN_FREE_LINK.href} className="mt-4 inline-block text-sm font-bold text-[#F5C518] underline" data-intake-free>{C.teenCta}</Link>
      </main>
    );
  }
  return (
    <div className="min-h-screen bg-fel-bg">
      <MirrorIntake />
    </div>
  );
}
