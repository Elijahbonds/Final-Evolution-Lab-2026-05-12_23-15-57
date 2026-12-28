import { getServerSession } from 'next-auth';
import { redirect } from 'next/navigation';
import { authOptions } from '@/lib/auth';
import { loginPath } from '@/lib/auth/safeNext';
import { ThreeVThreeLoader } from './_components/loader';
import { hoopsHandChangeSmoothEnabled, hoopsContactReactVariedEnabled, hoopsSwatLiveBoardEnabled, hoopsRimNetFeelEnabled, hoopsShotBodyFeelEnabled } from '@/lib/flags';

export const dynamic = 'force-dynamic';

export default async function ThreeVThreePage() {
  const session = await getServerSession(authOptions);
  if (!session) redirect(loginPath('/play/threevthree'));
  return (
    <ThreeVThreeLoader
      handChangeSmoothOn={hoopsHandChangeSmoothEnabled()}
      contactReactVariedOn={hoopsContactReactVariedEnabled()}
      swatLiveBoardOn={hoopsSwatLiveBoardEnabled()}
      rimNetFeelOn={hoopsRimNetFeelEnabled()}
      shotBodyFeelOn={hoopsShotBodyFeelEnabled()}
    />
  );
}
