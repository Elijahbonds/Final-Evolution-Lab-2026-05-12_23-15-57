import { p7GlassProps } from '@/lib/ui/phase7/readableFloor';
import { isP7PurpleGlassOn } from '@/lib/ui/phase7/switches';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { loginPath } from '@/lib/auth/safeNext';
import { prisma } from '@/lib/db';
import { isCoachFeeCardEnabled, isCoachStoreEnabled } from '@/lib/flags';
import { FEE_CARD_COPY, FEE_CARD_LINK } from '@/lib/coach-business/feeCard';
import { isStoreCoach } from '@/lib/coach-store/gate';
import { isMissingTable, logStoreUnavailable } from '@/lib/coach-store/gate';
import { HoursEditor } from '@/components/coach-store/hours-editor';
import type { WeeklyWindow } from '@/lib/coach-store/slots';
import { Title } from '@/components/ui/fel/title';

export const dynamic = 'force-dynamic';

export default async function CoachHoursSettingsPage() {
  if (!isCoachStoreEnabled()) notFound();
  const session = await getServerSession(authOptions);
  const userId = (session?.user as { id?: string } | undefined)?.id;
  if (!userId) redirect(loginPath('/coach/dashboard/settings'));
  if (!(await isStoreCoach(userId))) notFound();

  let instructor: { weeklyHours: unknown; blackoutDates: unknown } | null = null;
  try {
    instructor = await prisma.instructor.findUnique({ where: { userId }, select: { weeklyHours: true, blackoutDates: true } });
  } catch (err) {
    if (!isMissingTable(err)) throw err;
    logStoreUnavailable();
    return <main {...p7GlassProps()} className="px-4 py-8 text-white">Coach store is not set up yet.</main>;
  }

  if (!instructor) {
    return <main className="mx-auto max-w-3xl px-4 py-8 text-white">Your coach profile isn&apos;t set up yet.</main>;
  }

  const weeklyHours = Array.isArray(instructor.weeklyHours) ? (instructor.weeklyHours as WeeklyWindow[]) : [];
  const blackoutDates = Array.isArray(instructor.blackoutDates) ? (instructor.blackoutDates as string[]) : [];

  return (
    <main {...p7GlassProps()} className={`${isP7PurpleGlassOn() ? 'p7-glass-shell ' : ''}mx-auto max-w-3xl px-4 py-8 text-white`}>
      <Title>Hours and days off</Title>
      <p className="mt-2 text-sm">All times Pacific.</p>
      <HoursEditor initialWeeklyHours={weeklyHours} initialBlackoutDates={blackoutDates} />
      {isCoachFeeCardEnabled() ? (
        <p className="mt-6 text-base"><Link href={FEE_CARD_LINK.href} className="underline" data-fee-card-link>{FEE_CARD_COPY.businessLink}</Link></p>
      ) : null}
    </main>
  );
}
