/**
 * WHO MAY USE THE HUB CHANGE QUEUE. Server-only: this reads the switch and the session.
 *
 * Two gates, both fail closed, and a refusal is a 404 (never a 403), the same as Mini Control:
 *   1. HUB_CHANGE_QUEUE_ENABLED must be exactly '1'. Off means nobody sees the page, not even the owner.
 *   2. The caller must be the pinned owner: the SAME check Mini Control uses, requirePinnedMiniControlOwner()
 *      from lib/hub/miniControl/access.ts (admin session whose email matches MINI_CONTROL_OWNER_EMAIL).
 *      It is imported, not copied, so the two pages can never drift apart.
 */
import 'server-only';
import { requirePinnedMiniControlOwner } from '@/lib/hub/miniControl/access';
import { changeQueueEnabled } from './switch';

type Env = Record<string, string | undefined>;

export async function requireChangeQueueOwner(env: Env = process.env): Promise<boolean> {
  if (!changeQueueEnabled(env)) return false;
  return requirePinnedMiniControlOwner();
}

/**
 * A state-changing request must come from this site's own pages: sec-fetch-site same-origin, the same rule the
 * Mini Control API applies to its reads.
 */
export function isSameOriginRequest(request: Request | undefined | null): boolean {
  try {
    return !!request && request.headers.get('sec-fetch-site') === 'same-origin';
  } catch {
    return false;
  }
}
