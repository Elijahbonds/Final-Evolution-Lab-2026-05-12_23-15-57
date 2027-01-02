import type { Metadata } from 'next';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { CityLoader } from './loader';
import { prisma } from '@/lib/db';
import { readDobYear } from '@/lib/privacy/scanSaveGate';
import { isBuildStoreV1Enabled } from '@/lib/build-store-v1/flags';
import { buildStoreAccess } from '@/lib/build-store-v1/gate';
import { isCoachStoreEnabled, isLiveStreamScheduleEnabled } from '@/lib/flags';   // lane/city-c3: a service page that 404s while off is not offered

export const dynamic = 'force-dynamic';

/**
 * LANTERNSIDE, THE CITY SHELL (lane/city-shell, phase C1 of docs/WORLD-LOCATIONS-SPEC.md; owner card 2026-12-08): the home city
 * grown round Venice — Venice as built on its west side, the districts round it as a streamed placeholder shell, Crossroads Court's
 * square with the gate ring (the Stonerise gate opens the story), the city map with fast travel. UNLISTED until it is measured on a
 * phone (owner card 2026-12-08): linked from no menu, not indexed, behind `city.shellOn` (0 = a "coming soon" card back to
 * Venice). /play/venice is unchanged. No sign-in wall: a guest walks as the default athlete. Party only, like Venice.
 */
export const metadata: Metadata = {
  title: 'Lanternside',
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
};

/** lane/homes-cities (city.storeDoor): would the Build Store's own page let this visitor in? Its switch and its gate, asked as it asks them; signed out, it
 *  shows its sign-in first. False while its switch is off (no read at all), and on any trouble: then the door says "Opens soon". */
async function storeOpenFor(userId: string | null): Promise<boolean> {
  if (!isBuildStoreV1Enabled()) return false;
  if (!userId) return true;
  try { return buildStoreAccess({ storeOn: true, dobYear: await readDobYear(prisma, userId, 'build_store_v1_city_door') }).kind !== 'not-found'; } catch { return false; }
}

export default async function CityPage() {
  let signedIn = false, userId: string | null = null;
  try { const user = (await getServerSession(authOptions))?.user as { id?: string } | undefined; signedIn = !!user; userId = user?.id ?? null; } catch { signedIn = false; }
  return <CityLoader signedIn={signedIn} flags={{ liveSchedule: isLiveStreamScheduleEnabled(), coachStore: isCoachStoreEnabled() }} storeOpen={await storeOpenFor(userId)} />;
}
