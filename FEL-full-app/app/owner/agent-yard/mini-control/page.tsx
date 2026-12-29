import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { requireMiniControlOwner } from '@/lib/hub/miniControl/access';
import { readMiniControl } from '@/lib/hub/miniControl/source';
import { MiniControlLive } from './MiniControlLive';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const fetchCache = 'force-no-store';

/**
 * MINI CONTROL. A phone-friendly, view-only picture of the Mac Mini: memory, processor and graphics use, free disk
 * against the two floors, the loaded local model and its speed, the agent job queue, the heavy-job lock, and the
 * latest screen image.
 *
 * OWNER ONLY, SWITCHED OFF BY DEFAULT: HUB_MINI_CONTROL_ENABLED must be exactly '1', and the caller must be the
 * owner. Anything else is a 404. Never linked, never indexed. Changes nothing on the Mini.
 */
export async function generateMetadata(): Promise<Metadata> {
  const allowed = await requireMiniControlOwner();
  return {
    title: allowed ? 'Mini Control' : 'Not found',
    robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
  };
}

export default async function MiniControlPage() {
  if (!(await requireMiniControlOwner())) notFound();
  // Rendering or prefetching the page does not start screen capture. Only the visible page's client poll does.
  const initial = await readMiniControl();
  return <MiniControlLive initial={initial} />;
}
