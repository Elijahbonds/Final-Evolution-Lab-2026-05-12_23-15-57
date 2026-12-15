// SERVER ONLY. The live-publish routes' wiring (livePublish.ts has the handlers): the switch, the store on the database, the
// Studio's audience with the role read from the DATABASE on every call, the per-account limiter and the PII-free log line.
// The route files read the session themselves (lib/api/routeContract.test.ts: the guard is visible in every route).
import { prisma } from '@/lib/db';
import { isNexusLivePublishEnabled } from '@/lib/flags';
import { rateLimit } from '@/lib/rate-limit';
import { logPendingFailure } from '@/lib/coach/pendingSchema';
import { studioAudienceOk } from './audience';
import type { Answer, WriteDeps } from './livePublish';
import { rawPublicationStore, type PublicationStore, type RawTxDb } from './publicationStore';

/** The signed-in user's id from a session, or null. A query string or a body never chooses it. */
export function sessionUserId(session: unknown): string | null {
  const id = ((session as { user?: { id?: unknown } } | null)?.user)?.id;
  return typeof id === 'string' && id.length > 0 ? id : null;
}

/** The store on the app's database (raw SQL against the proposed table; inert until the owner creates it). */
export function publicationStore(): PublicationStore { return rawPublicationStore(prisma as unknown as RawTxDb); }

export function livePublishDeps(userId: string | null): WriteDeps {
  return {
    enabled: isNexusLivePublishEnabled(),
    store: publicationStore(),
    userId,
    audienceOk: (id) => studioAudienceOk(prisma, id),
    rateLimit,
    log: logPendingFailure,
  };
}

export function liveFeedDeps() {
  return { enabled: isNexusLivePublishEnabled(), store: publicationStore(), log: logPendingFailure };
}

/** A handler's answer as the route's response. */
export function respond(a: Answer): Response {
  return Response.json(a.body, { status: a.status, headers: a.headers });
}
