import { getServerSession } from 'next-auth';
import { redirect } from 'next/navigation';
import { authOptions } from '@/lib/auth';
import { loginPath } from '@/lib/auth/safeNext';
import { SignatureView } from '@/components/signature-view';
import { Title } from '@/components/ui/fel/title';

export const dynamic = 'force-dynamic';

/**
 * M13 Step 3 — weekly Signature Challenge hub. Three seeded hoops challenges
 * (same for everyone this week), 1 attempt/day each, with live leaderboards.
 */
export default async function SignaturePage() {
  const session = await getServerSession(authOptions);
  if (!session) redirect(loginPath('/signature'));
  return (
    <div className="min-h-screen bg-fel-bg pb-20">
      <main className="mx-auto max-w-[900px] px-4 py-8">
        <Title>
          SIGNATURE <span className="text-fel-gold">CHALLENGE</span>
        </Title>
        <p className="mt-1 font-sans text-[16px] leading-[1.5] text-fel-white-60">
          Three seeded hoops challenges — same for every athlete this week. One shot a day. Climb the board.
        </p>
        <SignatureView />
      </main>
    </div>
  );
}
