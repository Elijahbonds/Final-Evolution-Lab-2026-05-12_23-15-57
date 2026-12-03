// SERVER ONLY. The story cloud save route's wiring (cloudRoute.ts): the Prisma store, the switch, the age read from the
// DATABASE (never the session or the body), the per-account rate limiter, the account tag and the PII-free log line. The
// route file reads the session itself (lib/api/routeContract.test.ts: the guard is visible in every route) and passes its
// user id in. The Studio save's wiring is the pattern (lib/nexus-studio/cloudDeps.ts).
import 'server-only';
import { prisma } from '@/lib/db';
import { isAdventureCloudSaveEnabled } from '@/lib/flags';
import { rateLimit } from '@/lib/rate-limit';
import { logGateFailure, readDobYear, type GateDb } from '@/lib/privacy/scanSaveGate';
import { saveHash, type AdventureCloudDeps } from './cloudRoute';
import { prismaAdventureStore } from './cloudStore';

/** The signed-in user's id from a session, or null. A query string or a body never chooses it. */
export function sessionUserId(session: unknown): string | null {
  const id = ((session as { user?: { id?: unknown } } | null)?.user)?.id;
  return typeof id === 'string' && id.length > 0 ? id : null;
}

/** The device keeps its sync record under this, so a browser shared by two people never mixes them (never the user id). */
export const adventureAccountTag = (userId: string): string => saveHash(`adventure-save-account:${userId}`);

export function adventureSaveDeps(userId: string | null): AdventureCloudDeps {
  return {
    store: prismaAdventureStore(prisma),
    userId,
    enabled: isAdventureCloudSaveEnabled(),
    dobYear: () => (userId ? readDobYear(prisma as unknown as GateDb, userId, 'adventure_save') : Promise.resolve(null)),
    rateLimit,
    accountTag: adventureAccountTag,
    log: (event, e) => logGateFailure(event, e),
  };
}
