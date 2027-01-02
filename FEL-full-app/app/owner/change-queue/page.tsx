import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { requireChangeQueueOwner } from '@/lib/hub/changeQueue/access';
import { listRequests } from '@/lib/hub/changeQueue/store';
import { ChangeQueueView } from './ChangeQueueView';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const fetchCache = 'force-no-store';

/**
 * HUB CHANGE QUEUE (docs/HUB-CHANGE-QUEUE.md). P1a: the owner types a game change, sees the dry-run split into at
 * most 5 small jobs, and reviews it. Nothing is run, pushed or merged from this page.
 *
 * OWNER ONLY, SWITCHED OFF BY DEFAULT: HUB_CHANGE_QUEUE_ENABLED must be exactly '1', and the caller must be the
 * pinned Mini Control owner. Anything else is a 404. Never indexed.
 */
export async function generateMetadata(): Promise<Metadata> {
  const allowed = await requireChangeQueueOwner();
  return {
    title: allowed ? 'Change Queue' : 'Not found',
    robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
  };
}

export default async function ChangeQueuePage() {
  if (!(await requireChangeQueueOwner())) notFound();
  const requests = await listRequests();
  return <ChangeQueueView requests={requests} />;
}
