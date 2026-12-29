/**
 * WHO MAY SEE THE PROBLEMS & IMPROVEMENTS BOARD. Server-only: this reads the switch and the session.
 *
 * Two gates, both fail closed, and a refusal is a 404 (never a 403), the same as the agent yard:
 *   1. HUB_PROBLEM_BOARD_ENABLED must be exactly '1'. Off means nobody sees the board, not even the owner,
 *      and not even on a local dev server.
 *   2. The caller must be the owner: a local `next dev` server (the owner's own machine), or an admin session
 *      through requireAdmin(), the strictest identity this app has.
 */
import 'server-only';
import { requireAdmin } from '@/lib/admin/requireAdmin';
import { isLocalDev } from '@/lib/agents/yardAccess';
import { problemBoardEnabled } from './switch';

export async function requireProblemBoardOwner(env: Record<string, string | undefined> = process.env): Promise<boolean> {
  if (!problemBoardEnabled(env)) return false;
  if (isLocalDev()) return true;
  try {
    return (await requireAdmin()) !== null;
  } catch {
    return false;
  }
}
