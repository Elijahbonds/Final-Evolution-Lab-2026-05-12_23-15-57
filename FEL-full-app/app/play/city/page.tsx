import type { Metadata } from 'next';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { CityLoader } from './loader';
import { isBinjgbShelfEnabled, isCoachStoreEnabled, isLiveStreamScheduleEnabled } from '@/lib/flags';   // lane/city-c3: a service page that 404s while off is not offered (lane/city-c4a: and the arcade's Homebrew Shelf)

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
  let signedIn = false;
  try { signedIn = !!(await getServerSession(authOptions))?.user; } catch { signedIn = false; }
  return <CityLoader signedIn={signedIn} flags={{ liveSchedule: isLiveStreamScheduleEnabled(), coachStore: isCoachStoreEnabled(), gbShelf: isBinjgbShelfEnabled() }} />;
}
