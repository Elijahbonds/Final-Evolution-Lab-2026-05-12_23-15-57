/**
 * lib/stream/program-guide.ts
 * ===========================
 * PURE config for the LIVE tab: programming line-up, advertising inventory and
 * creator-highlight rotation. Provider-agnostic — an actual HLS URL is resolved
 * at runtime (hlsUrlResolver) and requires a real streaming provider; when none
 * is configured the tab shows the schedule + on-demand cards.
 */

export interface StreamProgram {
  id: string;
  title: string;
  host: string;
  category: 'HIIT' | 'Plyometrics' | 'Isometrics' | 'Corrective' | 'Education' | 'Pilates' | 'Dance';
  blurb: string;
  accent: string;
  live?: boolean;
}

// TUNE(elijah) — programming line-up.
export const PROGRAMS: StreamProgram[] = [
  { id: 'eb_hiit', title: 'Elijah Bonds HIIT', host: 'Elijah Bonds', category: 'HIIT', blurb: 'High-intensity intervals for real athletes.', accent: '#FF3366', live: true },
  { id: 'eb_plyo', title: 'Regressed & Progressed Plyometrics', host: 'Elijah Bonds', category: 'Plyometrics', blurb: 'Scaled jump training from the ground up.', accent: '#00E5FF' },
  { id: 'eb_iso', title: 'Isometrics Lab', host: 'Elijah Bonds', category: 'Isometrics', blurb: 'Position-specific strength you can feel.', accent: '#00FF9D' },
  { id: 'eb_smr', title: 'Corrective Self-Myofascial Release', host: 'Elijah Bonds', category: 'Corrective', blurb: 'Release strategies + biomechanical education.', accent: '#A855F7' },
  { id: 'eb_biomech', title: 'Biomechanics with Practical Application', host: 'Elijah Bonds', category: 'Education', blurb: 'Understand the why, then apply it.', accent: '#FFD700' },
  { id: 'pilates_flow', title: 'Pilates Flow', host: 'FEL Studio', category: 'Pilates', blurb: 'Control, breath, core.', accent: '#00FF9D' },
  { id: 'dance_cardio', title: 'Dance Cardio', host: 'FEL Studio', category: 'Dance', blurb: 'Move, sweat, smile.', accent: '#FF3366' },
];

// lane/city-c4b: `city` is the city's own house placement (Lanternside's billboards, stop panels, Show Board and Tall Screen;
// docs/WORLD-LOCATIONS-SPEC.md §4f). pickAd never picks it, so the Live tab is exactly as before.
export interface AdSlot { id: string; placement: 'banner_live_tab' | 'preroll' | 'schedule_sponsor' | 'city'; label: 'AD' | 'SPONSORED' | 'FEL'; weight: number; headline: string; cta: string; href: string }

// House ads (label 'FEL') fill unsold inventory. First-party impressions only.
// MIRROR-COACH P1 (2026-09-25): the house_workout ad ("Get a plan animated with YOUR avatar", → /workout) is gone. The
// plans are off sale (owner decision #3), nothing ever animated one, and the avatar was drawn from sample numbers.
export const AD_SLOTS: AdSlot[] = [
  { id: 'house_scan', placement: 'banner_live_tab', label: 'FEL', weight: 3, headline: 'Run your System Scan', cta: 'Scan now', href: '/try' },
  // lane/adv-phone (2026-12-08): the card is BUILT in the editor on /profile/edit (its #card section); /cards is the boost-card
  // shelf, where nothing about a Creator Card can be made. program-guide.test.ts holds every house promo to a page that does its job.
  { id: 'house_card', placement: 'banner_live_tab', label: 'FEL', weight: 2, headline: 'Build your Creator Card', cta: 'Create', href: '/profile/edit#card' },
  // lane/city-c4b (docs/WORLD-LOCATIONS-SPEC.md §4f "Promos and the studio"; owner 2026-12-07 later: in-house promos only, "No ads ever"
  // stays): the curated house list for the city's billboards, stop panels, Show Board and Tall Screen. House entries only (`label:
  // 'FEL'`), our own things, each opening a real page or a place of the city (`/play/city?at=<stop>`: the city walks you there).
  // No price, no tracking, no third party, nothing personalised: picked by weight and day (pickCityPromo).
  { id: 'house_city_card', placement: 'city', label: 'FEL', weight: 3, headline: 'Build your Creator Card', cta: 'Design your card', href: '/profile/edit#card' },
  { id: 'house_city_courts', placement: 'city', label: 'FEL', weight: 3, headline: 'Run 3v3 under the lights at the Commons Courts', cta: 'Go to the Commons', href: '/play/city?at=commons' },
  { id: 'house_city_story', placement: 'city', label: 'FEL', weight: 2, headline: 'The Stonerise gate is open on the square', cta: 'Go to the square', href: '/play/city?at=crossroads' },
  { id: 'house_city_challenge', placement: 'city', label: 'FEL', weight: 2, headline: 'Beat my card: send a friend a challenge', cta: 'Your challenges', href: '/profile/challenges' },
  { id: 'house_city_learn', placement: 'city', label: 'FEL', weight: 1, headline: 'The Playbook, one lesson at a time', cta: 'Learn', href: '/learn' },
  { id: 'house_city_live', placement: 'city', label: 'FEL', weight: 1, headline: 'The FEL channel: the guide and what is on', cta: 'The Live page', href: '/live' },
];

/** lane/city-c4b: the city's house promos (placement `city`, label `FEL` only; never an `AD` or `SPONSORED` slot). */
export function cityPromos(slots: readonly AdSlot[] = AD_SLOTS): AdSlot[] {
  return slots.filter((s) => s.placement === 'city' && s.label === 'FEL');
}

/** lane/city-c4b: the promo a city surface shows on a day (UTC day number): weighted, deterministic, the same for everyone (nothing
 *  personalised, nothing tracked). Each surface starts at its own place in the list, so the screens round you differ. */
export function pickCityPromo(surface: number, day: number, slots: readonly AdSlot[] = AD_SLOTS): AdSlot | null {
  const pool = cityPromos(slots);
  if (!pool.length) return null;
  const total = pool.reduce((a, s) => a + s.weight, 0);
  const seed = Math.abs(Math.imul(Math.floor(day) + 1, 2654435761) ^ Math.imul(Math.floor(surface) + 7, 40503)) >>> 0;
  let r = (seed % 1000) / 1000 * total;
  for (const s of pool) { r -= s.weight; if (r < 0) return s; }
  return pool[pool.length - 1];
}

/** Deterministic weighted pick (seeded) so SSR and tests are stable. */
export function pickAd(slots: AdSlot[], seed: number): AdSlot | null {
  const pool = slots.filter((s) => s.placement === 'banner_live_tab');
  if (!pool.length) return null;
  const total = pool.reduce((a, s) => a + s.weight, 0);
  let r = ((seed % 1000) / 1000) * total;
  for (const s of pool) { r -= s.weight; if (r <= 0) return s; }
  return pool[0];
}

/** Watch-XP drip: capped, requires interaction every 5 min (anti-idle). */
export function watchXp(minutesWatched: number, interactedWithinLast5: boolean): number {
  if (!interactedWithinLast5) return 0;
  const capped = Math.min(30, Math.max(0, minutesWatched)); // TUNE(elijah)
  return Math.floor(capped * 2);
}
