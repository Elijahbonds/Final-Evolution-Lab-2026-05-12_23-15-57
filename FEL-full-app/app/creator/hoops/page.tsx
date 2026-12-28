import { getServerSession } from 'next-auth';
import { redirect } from 'next/navigation';
import { authOptions } from '@/lib/auth';
import { loginPath } from '@/lib/auth/safeNext';
import HoopsBuilder from './_components/hoops-builder';
// quality pass 5 (#51, progress.playerCard): the player card under the builder. At 0 nothing is drawn and the age is not read.
import { PlayerCard } from '@/components/progress/player-card';
import { playerCardOn } from '@/lib/progress/switches';
import { prisma } from '@/lib/db';
import { readDobYear } from '@/lib/privacy/scanSaveGate';
import { verifiedAdult } from '@/lib/privacy/verifiedAdult';

export const dynamic = 'force-dynamic';

// THE HOOPS BUILDER (lane/hoops-builder, owner 2026-11-12): a position, a playing height and five ratings, raised with points earned
// by playing. Part of the Creator: it lives in the athlete's one build record (lib/creator/hoops/hoopsBuild.ts).
export default async function HoopsBuilderPage() {
  const session = await getServerSession(authOptions);
  if (!session) redirect(loginPath('/creator/hoops'));
  // sharing the card is for verified adults only (the closet page's read); anyone else, and an unknown age, gets a card that cannot be shared
  const userId = (session.user as { id?: string } | undefined)?.id;
  const cardOn = playerCardOn();
  const adult = cardOn && userId ? verifiedAdult(await readDobYear(prisma, userId, 'player_card_page')) : false;
  return (
    <div className="min-h-screen bg-fel-bg pb-40 text-white md:pb-20">
      <HoopsBuilder />
      {cardOn && <PlayerCard adult={adult} />}
    </div>
  );
}
