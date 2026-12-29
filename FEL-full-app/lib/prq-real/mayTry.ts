// Who may try the body rating in casual games for one visit while prq.casualOn is 0: the owner's own account, by any of the settings that
// already say who that is. FEEL_PANEL_USERS (user ids), FEL_SCAN_OWNER_EMAILS, or the owner / admin role. Closed when none of them says yes,
// and when the account cannot be read. The answer is a yes or no about the asker alone; no address leaves the server.
import { parseOwnerEmails } from '../babylon/core/heroBody';
import { prisma } from '../db';
import { isFeelPanelUser } from '../flags';

export async function mayTryBody(userId: string, env: NodeJS.ProcessEnv = process.env): Promise<boolean> {
  if (isFeelPanelUser(userId, env)) return true;
  try {
    const u = await prisma.user.findUnique({ where: { id: userId }, select: { role: true, email: true } });
    return u?.role === 'owner' || u?.role === 'admin' || (!!u?.email && parseOwnerEmails(env.FEL_SCAN_OWNER_EMAILS).has(u.email.trim().toLowerCase()));
  } catch { return false; }
}
