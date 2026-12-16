import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { prisma } from '@/lib/db';
import { canWriteHealthData } from '@/lib/privacy/healthWriteGate';
import { ELIJAH_COACH_STORE_HREF } from '@/lib/creator/coachStoreHrefs';
import { isCoachStoreEnabled } from '@/lib/flags';
import { privateBookingAvailable } from '@/lib/sessions/schedule';
import { ResultsPage } from '../_components/results-page';
import { screenOfferFor } from '@/lib/sessions/screenOffer';
import { shardBalance } from '@/lib/sessions/screenOfferServer';

/** Server-only. Rendered when the coach store flag or the screen offer flag is on. */
export async function AdultTrainResults() {
  const session = await getServerSession(authOptions);
  const userId = (session?.user as { id?: string } | undefined)?.id;
  const adult = Boolean(userId) && await canWriteHealthData(prisma, userId as string);
  // SCREEN-OFFER-1: with SCREEN_OFFER_ENABLED on (and the store off), the one offer takes the "Train with Elijah" slot.
  // No seminars are scheduled anywhere yet; /api/v1/sessions passes the same empty list.
  const offer = adult
    ? screenOfferFor({ adult, privateOpen: privateBookingAvailable(new Date(), []), shards: await shardBalance(userId as string) })
    : null;
  const trainWithElijahHref = isCoachStoreEnabled() && adult && !offer ? ELIJAH_COACH_STORE_HREF : null;
  return <ResultsPage trainWithElijahHref={trainWithElijahHref} offer={offer} />;
}
