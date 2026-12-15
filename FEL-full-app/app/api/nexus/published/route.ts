import { feedHandler } from '@/lib/nexus-studio/livePublish';
import { liveFeedDeps, respond } from '@/lib/nexus-studio/liveDeps';

export const dynamic = 'force-dynamic';

/**
 * The players' feed of live Studio publications (finish-p8; lib/nexus-studio/livePublish.ts feedHandler). Public by design
 * (lib/api/routeContract.test.ts PUBLIC_BY_DESIGN): a publication is the game's own content, served to every player of the
 * mode, with no account id and no look code in it. Off (NEXT_PUBLIC_NEXUS_LIVE_PUBLISH unset): 404, and the game never asks.
 * 503 until the owner creates the table; the game then keeps the reviewed JSON. Cached ≤ 30 s per instance, never in the browser.
 */
export async function GET() {
  return respond(await feedHandler(liveFeedDeps()));
}
