import type { Metadata } from 'next';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { CityLoader } from './loader';
import { isBinjgbShelfEnabled, isCoachStoreEnabled, isLiveStreamScheduleEnabled } from '@/lib/flags';   // lane/city-c3: a service page that 404s while off is not offered (lane/city-c4a: and the arcade's Homebrew Shelf)
// lane/city-c4b: the Nexus benches follow the Studio's own gate (the flag, then the account's role from the database), read here
import { isNexusLivePublishEnabled, isStudioCloudSaveEnabled, isStudioModesEnabled } from '@/lib/flags';
import { prisma } from '@/lib/db';
import { studioAudienceOk } from '@/lib/nexus-studio/audience';
import type { ServiceFlags } from '@/lib/adventure/city/cityServiceLinks';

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

export default async function CityPage() {
  let signedIn = false, userId: string | null = null;
  try {
    const user = (await getServerSession(authOptions))?.user as { id?: string } | undefined;
    signedIn = !!user; userId = user?.id ?? null;
  } catch { signedIn = false; }
  return <CityLoader signedIn={signedIn} flags={{ liveSchedule: isLiveStreamScheduleEnabled(), coachStore: isCoachStoreEnabled(), gbShelf: isBinjgbShelfEnabled(), ...(await studioFlags(userId)) }} />;
}

/** lane/city-c4b: which Studio pages this account may open (/studio is a 404 for anyone outside its audience, so the city offers
 *  it to nobody else: the benches say "open soon"). studioAudienceOk is false at once while NEXUS_STUDIO_ENABLED is off (no read). */
async function studioFlags(userId: string | null): Promise<Partial<ServiceFlags>> {
  let studio = false;
  try { studio = await studioAudienceOk(prisma, userId); } catch { studio = false; }
  return { studio, studioSave: studio && isStudioCloudSaveEnabled(), studioModes: studio && isStudioModesEnabled(), studioPublish: studio && isNexusLivePublishEnabled() };
}
