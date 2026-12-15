import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { listHandler, publishHandler } from '@/lib/nexus-studio/livePublish';
import { livePublishDeps, respond, sessionUserId } from '@/lib/nexus-studio/liveDeps';

export const dynamic = 'force-dynamic';

/**
 * Publish without a deploy (finish-p8; lib/nexus-studio/livePublish.ts). Behind NEXT_PUBLIC_NEXUS_LIVE_PUBLISH (off: 404).
 *   POST { mode, venue: StudioVenueExport, phone: { drawCalls, activeMeshes, textureMb, skinnedBodies } }
 *        → { published: { mode, venueId, version, … }, restore: <the version one Restore tap brings back, or null> }
 *   GET  → { live: true, items: PublicationSummary[] }   (the Studio's publish panel)
 * In order: the switch → signed in → the Studio's audience, the role read from the database (all three: the same 404) → a
 * per-account limit → a capped body → the SERVER GATE (sanitiser, no cast, the mode match, keep-out, phone budget,
 * readability: 422 with every reason) → the table (503 publish_not_ready until the owner creates it).
 */
export async function POST(req: Request) {
  const userId = sessionUserId(await getServerSession(authOptions));
  const text = await req.text().catch(() => '');
  return respond(await publishHandler(livePublishDeps(userId), text));
}

export async function GET() {
  const userId = sessionUserId(await getServerSession(authOptions));
  return respond(await listHandler(livePublishDeps(userId)));
}
