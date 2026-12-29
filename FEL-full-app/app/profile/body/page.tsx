import { getServerSession } from 'next-auth';
import { notFound, redirect } from 'next/navigation';
import { authOptions } from '@/lib/auth';
import { loginPath } from '@/lib/auth/safeNext';
import { BodyFrame } from '@/components/prq-real/frame';
import { LazyBodyRating } from '@/components/prq-real/lazy';
import { PROFILE_NAV } from '@/lib/prq-real/nav';
import { prqRealOn } from '@/lib/prq-real/knob';
import { bodyWho } from '@/lib/prq-real/who';

export const dynamic = 'force-dynamic';

/** THE BODY RATING (docs/PRQ-REAL-PLAN.md section 8): the person's own page. A 404 while prq.realOn is 0, and for anyone under 13. */
export default async function BodyPage() {
  if (!prqRealOn()) notFound();
  const session = await getServerSession(authOptions), me = (session?.user as { id?: string } | undefined)?.id;
  if (!me) redirect(loginPath('/profile/body'));
  const who = await bodyWho(me);
  if (!who) notFound();
  return (
    <BodyFrame back={{ href: '/profile', label: 'Profile' }} title="Body rating" lede={who.who === 'adult' ? 'What your body did, against people your age.' : 'What your body did.'}>
      <LazyBodyRating who={who} nav={PROFILE_NAV} />
    </BodyFrame>
  );
}
