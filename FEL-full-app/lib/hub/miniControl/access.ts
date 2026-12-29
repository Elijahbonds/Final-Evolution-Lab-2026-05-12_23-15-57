/**
 * WHO MAY SEE MINI CONTROL. Server-only: this reads the switch and the session.
 *
 * Three gates, all fail closed, and a refusal is a 404 (never a 403):
 *   1. HUB_MINI_CONTROL_ENABLED must be exactly '1'. Off means nobody sees the page, not even the owner,
 *      and not even on a local dev server.
 *   2. The caller must have an admin session through requireAdmin(). This applies in every mode,
 *      including a local development server on 127.0.0.1. There is no development bypass.
 *   3. The email in that server-verified session must match the server-only MINI_CONTROL_OWNER_EMAIL.
 *      An unset or blank value, or a session without an email, refuses access.
 */
import 'server-only';
import { requireAdmin } from '@/lib/admin/requireAdmin';
import { miniControlEnabled } from './switch';

export async function requireMiniControlOwner(env: Record<string, string | undefined> = process.env): Promise<boolean> {
  if (!miniControlEnabled(env)) return false;
  try {
    // Only the server process environment configures the owner. No request or caller-supplied environment does.
    const configured: unknown = process.env.MINI_CONTROL_OWNER_EMAIL;
    if (typeof configured !== 'string') return false;
    const owner = configured.trim().toLowerCase();
    if (!owner) return false;

    const admin = await requireAdmin();
    if (admin === null || admin.role !== 'admin') return false;
    const email: unknown = (admin as { email?: unknown }).email;
    if (typeof email !== 'string') return false;
    const sessionEmail = email.trim().toLowerCase();
    return sessionEmail.length > 0 && sessionEmail === owner;
  } catch {
    return false;
  }
}
