import { getServerSession } from 'next-auth';
import { notFound, redirect } from 'next/navigation';
import { authOptions } from '@/lib/auth';
import { loginPath } from '@/lib/auth/safeNext';
import { BodyFrame } from '@/components/prq-real/frame';
import { LazyTestPage } from '@/components/prq-real/lazy';
import { entryBySlug } from '@/lib/prq-real/entry';
import { PROFILE_NAV } from '@/lib/prq-real/nav';
import { prqRealOn } from '@/lib/prq-real/knob';
import { bodyWho } from '@/lib/prq-real/who';

export const dynamic = 'force-dynamic';

/** One body test: how to do it, and where to type it. */
export default async function BodyTestPage({ params }: { params: { test: string } }) {
  const entry = prqRealOn() ? entryBySlug(params.test) : null;
  if (!entry) notFound();
  const session = await getServerSession(authOptions), me = (session?.user as { id?: string } | undefined)?.id;
  if (!me) redirect(loginPath(`/profile/body/${entry.slug}`));
  const who = await bodyWho(me);
  if (!who) notFound();
  return (
    <BodyFrame back={{ href: '/profile/body', label: 'Body rating' }} title={entry.name} lede={entry.line}>
      <LazyTestPage id={entry.id} who={who} nav={PROFILE_NAV} />
    </BodyFrame>
  );
}
