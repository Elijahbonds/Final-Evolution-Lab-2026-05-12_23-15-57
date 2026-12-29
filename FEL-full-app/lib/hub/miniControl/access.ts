/**
 * WHO MAY SEE MINI CONTROL. Server-only: this reads the switch and the session.
 *
 * Two gates, both fail closed, and a refusal is a 404 (never a 403), the same as the Problems & Improvements board:
 *   1. HUB_MINI_CONTROL_ENABLED must be exactly '1'. Off means nobody sees the page, not even the owner,
 *      and not even on a local dev server.
 *   2. The caller must be the owner: an admin session through requireAdmin(), the strictest identity this app has.
 *      This applies in every mode, including a local development server on 127.0.0.1. There is no development bypass.
 */
import 'server-only';
import { requireAdmin } from '@/lib/admin/requireAdmin';
import { miniControlEnabled } from './switch';

export async function requireMiniControlOwner(env: Record<string, string | undefined> = process.env): Promise<boolean> {
  if (!miniControlEnabled(env)) return false;
  try {
    const admin = await requireAdmin();
    return admin !== null && admin.role === 'admin';
  } catch {
    return false;
  }
}
