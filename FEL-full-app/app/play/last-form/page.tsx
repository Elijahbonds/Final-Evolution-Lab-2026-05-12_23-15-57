import { getServerSession } from 'next-auth';
import { redirect } from 'next/navigation';
import { authOptions } from '@/lib/auth';
import { loginPath } from '@/lib/auth/safeNext';
import { LastFormStanding } from './_components/last-form';

export const dynamic = 'force-dynamic';

// LAST FORM STANDING (lane/hoops-online, 2026-12-08): a short single-elimination hoops bracket — four or eight teams, bots fill the
// rest, you play your games as real 1v1 or 3v3 against the AI (lib/hoops/lastForm.ts). Friends play it online from a party.
export default async function LastFormPage() {
  const session = await getServerSession(authOptions);
  if (!session) redirect(loginPath('/play/last-form'));
  const name = (session.user as { name?: string | null } | undefined)?.name ?? 'YOU';
  return <LastFormStanding playerName={name} />;
}
