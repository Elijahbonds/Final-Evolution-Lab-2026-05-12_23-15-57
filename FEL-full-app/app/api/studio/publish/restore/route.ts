import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { restoreHandler } from '@/lib/nexus-studio/livePublish';
import { livePublishDeps, respond, sessionUserId } from '@/lib/nexus-studio/liveDeps';

export const dynamic = 'force-dynamic';

/**
 * Restore (finish-p8; lib/nexus-studio/livePublish.ts): POST { mode, venueId, version? } makes an earlier version live again. With
 * no version: the one before the live version, or, with nothing live, the newest (the undo of an Unpublish). The stored version
 * passes today's server gate first (422 otherwise). Same gate as Publish; 409 when there is nothing to restore.
 */
export async function POST(req: Request) {
  const userId = sessionUserId(await getServerSession(authOptions));
  const text = await req.text().catch(() => '');
  return respond(await restoreHandler(livePublishDeps(userId), text));
}
