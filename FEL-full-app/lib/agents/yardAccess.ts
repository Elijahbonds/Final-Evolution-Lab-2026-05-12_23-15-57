/**
 * WHO MAY SEE THE AGENT YARD (docs/AGENT-YARD.md). Server-only: this reads the session.
 *
 * Owner, 2026-12-28: the yard should be reachable in a real build, not only in `next dev`. That is an exposure
 * change, so it is gated twice and fails closed on both:
 *
 *   1. AGENT_YARD_ENABLED must be on. Unset is off, so deploying this code changes nothing until the owner turns
 *      it on deliberately. (`next dev` skips this: a local dev server is the owner's own machine.)
 *   2. The caller must be an admin — `requireAdmin()`, the same role gate /coach/admin and /api/admin use. It is
 *      the strictest identity this app has.
 *
 * A refusal is a 404, never a 403. The yard shows branch names, commit subjects and lane state: a 403 would confirm
 * to anyone asking that there is something here to find, and there is no reason to tell them.
 */
import { requireAdmin } from '@/lib/admin/requireAdmin';

/** True only on a local `next dev` server, where the owner is the only person who can reach the port. */
export function isLocalDev(): boolean {
  return process.env.NODE_ENV === 'development';
}

/** The flag. Unset = off, so a deploy of this code shows the yard to nobody until the owner says so. */
export function isAgentYardEnabled(): boolean {
  const v = (process.env.AGENT_YARD_ENABLED ?? '').trim().toLowerCase();
  return v === '1' || v === 'true' || v === 'on' || v === 'yes';
}

/**
 * The gate itself. Returns true when this caller may see the yard, false otherwise — and the caller answers a 404
 * either way, so the two refusals are indistinguishable from outside.
 */
export async function requireYardOwner(): Promise<boolean> {
  if (isLocalDev()) return true;
  if (!isAgentYardEnabled()) return false;
  return (await requireAdmin()) !== null;
}
