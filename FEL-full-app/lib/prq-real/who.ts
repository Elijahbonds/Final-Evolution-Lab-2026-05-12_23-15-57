// Whose body screens these are, for a server page: the account's hash and its age group, never the raw id. Null: under 13, or no birth year,
// so there is nothing to show.
import 'server-only';
import { prisma } from '@/lib/db';
import { ownerKey } from '@/lib/profile-v2/athletePoster';
import { whoIs } from './score';

export async function bodyWho(userId: string): Promise<{ owner: string; who: 'adult' | 'teen'; dobYear: number | null } | null> {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { dobYear: true } }).catch(() => null);
  const dobYear = user?.dobYear ?? null, who = whoIs(dobYear, new Date());
  return who === 'none' ? null : { owner: ownerKey(userId), who, dobYear: who === 'adult' ? dobYear : null };
}
