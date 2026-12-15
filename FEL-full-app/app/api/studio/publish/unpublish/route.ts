import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { unpublishHandler } from '@/lib/nexus-studio/livePublish';
import { livePublishDeps, respond, sessionUserId } from '@/lib/nexus-studio/liveDeps';

export const dynamic = 'force-dynamic';

/**
 * Unpublish (finish-p8; lib/nexus-studio/livePublish.ts): POST { mode, venueId } retires the live version, so the mode's place list
 * is the shipped one again on the next splash (≤ 30 s on another server instance). Same gate as Publish; 409 when nothing is live.
 */
export async function POST(req: Request) {
  const userId = sessionUserId(await getServerSession(authOptions));
  const text = await req.text().catch(() => '');
  return respond(await unpublishHandler(livePublishDeps(userId), text));
}
