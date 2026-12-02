import type { Metadata } from 'next';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { SanctuaryLoader } from './loader';

export const dynamic = 'force-dynamic';

/**
 * THE SANCTUARY, slices 1–2 (owner 2026-11-25: "Let's improve the sanctuary to feel like the chao gardens and improve the whole partner
 * customizable monster partner experience"; docs/SANCTUARY-PLAN.md): the partner's home garden. Your partner and the garden's creatures
 * live here; you feed, pet and play with them. UNLISTED (the owner OKs the listing): not indexed and linked from no menu, picker or
 * mode list. No sign-in wall: a guest's garden lives in the device's Adventure save.
 * DOORS (owner 2026-12-01, "Add a door now"; sanctuary.doorsOn, lib/sanctuary/door.ts): Play's Sanctuary chip and the partner picker's
 * "meet them at the Sanctuary". Still not indexed (as Venice and the Arena are not) and still in no mode picker: a place, not a game.
 */
export const metadata: Metadata = {
  title: 'The Sanctuary',
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
};

export default async function SanctuaryPage() {
  let signedIn = false;
  try { signedIn = !!(await getServerSession(authOptions))?.user; } catch { signedIn = false; }
  return <SanctuaryLoader signedIn={signedIn} />;
}
