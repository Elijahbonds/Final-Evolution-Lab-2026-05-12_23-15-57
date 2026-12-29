// FULL COURT — positions from the build (five-on-five foundations, owner 2026-12-25: "Your build decides"). Pure.
//
// The owner: a player does not pick a 5-on-5 position; his build does — his playing height and his five ratings
// (hoops/ratings.ts HoopsAthlete: speed, handle, shooting, finishing, defense; 5'10"–6'8"). Five players go in, five different
// positions come out: PG, SG, SF, PF, C, each exactly once, whoever the five are.
//
// HOW: every player gets one SIZE number — his height, moved a little by how his ratings lean (finishing and defense make him play
// bigger, speed and handle smaller). The five are put in order of it. The biggest is the centre, the next the power forward, the
// middle one the small forward. The two smallest are the guards: the one whose handle beats his shooting by more is the point.
// Equal players keep the order they came in (the seat order), so five identical builds are PG, SG, SF, PF, C in that order and the
// answer never depends on anything but the builds and their order.
//
// It reads ratings; it changes none. In an online game the ratings do not change play (hoops/ratings.ts rule 3: a party or online
// run plays today's numbers), so there the position is the only thing the build decides. The shared Profile object is not touched:
// the caller hands in the five athletes.
// EVERY NUMBER HERE IS NEW and none has been felt by the owner.
import type { HoopsAthlete, HoopsRatings } from '../ratings';
import { ROLE_IDS, type Role } from './roles';

/** What `positionsFromBuilds` reads of a player: his playing height (inches) and his five ratings. A HoopsAthlete fits. */
export type PositionBuild = Pick<HoopsAthlete, 'heightIn' | 'ratings'>;

/** A rating point of lean toward the big man's ratings counts as this many inches of height. 0.1: a ten-point lean is an inch, so
 *  height decides between players of different heights and the ratings decide between players of the same height. */
export const SIZE_IN_PER_RATING = 0.1;

/** How big he plays (inches): his height, plus his lean — finishing and defense against speed and handle. */
export function sizeIndex(b: PositionBuild): number {
  const r: HoopsRatings = b.ratings;
  return b.heightIn + SIZE_IN_PER_RATING * ((r.finishing + r.defense) - (r.speed + r.handle)) / 2;
}
/** How much more of a point guard than a shooting guard he is: his handle over his shooting. */
export function pointIndex(b: PositionBuild): number { return b.ratings.handle - b.ratings.shooting; }

/**
 * Five builds → five positions, one each. `out[i]` is the position of `builds[i]`.
 * Fewer or more than five: the first five are placed and the rest get the positions again from the top (a caller with a bench).
 */
export function positionsFromBuilds(builds: readonly PositionBuild[]): Role[] {
  const out: Role[] = builds.map(() => 'SF');
  for (let start = 0; start < builds.length; start += 5) {
    const idx = builds.slice(start, start + 5).map((_, i) => start + i);
    // smallest first; equal sizes keep the order they came in
    const bySize = [...idx].sort((a, b) => sizeIndex(builds[a]) - sizeIndex(builds[b]) || a - b);
    const order: Role[] = ['PG', 'SG', 'SF', 'PF', 'C'];
    if (bySize.length >= 2) {
      // the two smallest are the guards: the better point runs it. A tie keeps the smaller (then the earlier) at the point.
      const [g0, g1] = bySize;
      if (pointIndex(builds[g1]) > pointIndex(builds[g0])) { bySize[0] = g1; bySize[1] = g0; }
    }
    // a short hand (fewer than five): fill from the point up, so there is always someone to bring the ball up
    bySize.forEach((who, k) => { out[who] = order[k]; });
  }
  return out;
}

/** The same answer as seats: `seats[k]` is the index of the build that plays ROLE_IDS[k] (the point first). Five builds. */
export function seatsFromBuilds(builds: readonly PositionBuild[]): number[] {
  const roles = positionsFromBuilds(builds.slice(0, 5));
  return ROLE_IDS.map((r) => roles.indexOf(r)).filter((i) => i >= 0);
}
