/**
 * WHO MAY SEE THE PROBLEMS & IMPROVEMENTS BOARD. Server-only: this reads the switch and the session.
 *
 * Two gates, both fail closed, and a refusal is a 404 (never a 403), the same as the agent yard:
 *   1. HUB_PROBLEM_BOARD_ENABLED must be exactly '1'. Off means nobody sees the board, not even the owner,
 *      and not even on a local dev server.
 *   2. The caller must be the owner: an admin session through requireAdmin(), the strictest identity this app has.
 *      This applies in every mode, including a local development server on 127.0.0.1. There is no development bypass.
 */
import 'server-only';
import { requireAdmin } from '@/lib/admin/requireAdmin';
import { problemBoardEnabled } from './switch';

export async function requireProblemBoardOwner(env: Record<string, string | undefined> = process.env): Promise<boolean> {
  if (!problemBoardEnabled(env)) return false;
  try {
    const admin = await requireAdmin();
    return admin !== null && admin.role === 'admin';
  } catch {
    return false;
  }
}
