// THE GAME'S SIDE OF LIVE PUBLISH (phase 8; the server side is livePublish.ts). Client-safe: no node module, no database.
//
// Before a mode mounts, GameShell asks the players' feed (GET /api/nexus/published) once, with a short timeout, and hands what
// it says to published.ts setLivePublished. Everything that lists or loads a published venue — the splash's place list
// (placeLooks.looksFor), the mode's own place pick (readPlaceLook), the full-depth extras (runtime.ts studioPickFor) — then
// reads the live list beside the reviewed files. Any failure (the switch off on the server, the table not created, a timeout,
// a bad answer) leaves the reviewed JSON alone: the page plays exactly what it did before.
//
// The switch is NEXT_PUBLIC_NEXUS_LIVE_PUBLISH, read by its literal name so `next build` bakes it in. Off (the default): no
// request is made and GameShell does not wait — nothing changes for any player.

import { setLivePublished } from './published';

export const LIVE_FEED_URL = '/api/nexus/published';
/** How long a mode's load waits for the feed before it goes on with the reviewed files. */
export const LIVE_FEED_TIMEOUT_MS = 2500;

export { liveFeedClientOn } from './liveFeedSwitch';

export type FeedOutcome = 'live' | 'fallback';

/**
 * Read the feed and install it. 'live': the feed answered and its publications are now first in every place list (an empty
 * answer means "nothing is live": the reviewed files still show). 'fallback': the reviewed files alone (a list an earlier
 * read installed on this page is dropped, so a failure never keeps serving an old live list).
 */
export async function loadLiveFeed(fetchFn: typeof fetch = (u, i) => fetch(u, i), timeoutMs: number = LIVE_FEED_TIMEOUT_MS): Promise<FeedOutcome> {
  const out = await readFeed(fetchFn, timeoutMs);
  if (out === 'fallback') setLivePublished(null);
  return out;
}

async function readFeed(fetchFn: typeof fetch, timeoutMs: number): Promise<FeedOutcome> {
  const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  try {
    const answer = await Promise.race([
      fetchFn(LIVE_FEED_URL, { cache: 'no-store', credentials: 'same-origin', ...(ctl ? { signal: ctl.signal } : {}) }),
      new Promise<null>((resolve) => { timer = setTimeout(() => { ctl?.abort(); resolve(null); }, timeoutMs); }),
    ]);
    if (!answer || !answer.ok) return 'fallback';
    const j = (await answer.json().catch(() => null)) as { live?: unknown; publications?: unknown } | null;
    if (!j || j.live !== true || !Array.isArray(j.publications)) return 'fallback';
    setLivePublished(j.publications);
    return 'live';
  } catch {
    return 'fallback';
  } finally {
    if (timer) clearTimeout(timer);
  }
}
