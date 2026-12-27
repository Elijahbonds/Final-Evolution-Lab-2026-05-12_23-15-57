import { getServerSession } from 'next-auth';
import { redirect } from 'next/navigation';
import { authOptions } from '@/lib/auth';
import { loginPath } from '@/lib/auth/safeNext';
import { OneVOneLoader } from './_components/loader';
import { hoopsHandChangeSmoothEnabled, hoopsContactReactVariedEnabled, hoopsSwatLiveBoardEnabled, hoopsRimNetFeelEnabled, hoopsShotBodyFeelEnabled } from '@/lib/flags';

export const dynamic = 'force-dynamic';

export default async function OneVOnePage() {
  const session = await getServerSession(authOptions);
  if (!session) redirect(loginPath('/play/onevone'));
  return (
    <OneVOneLoader
      handChangeSmoothOn={hoopsHandChangeSmoothEnabled()}
      contactReactVariedOn={hoopsContactReactVariedEnabled()}
      swatLiveBoardOn={hoopsSwatLiveBoardEnabled()}
      rimNetFeelOn={hoopsRimNetFeelEnabled()}
      shotBodyFeelOn={hoopsShotBodyFeelEnabled()}
    />
  );
}
