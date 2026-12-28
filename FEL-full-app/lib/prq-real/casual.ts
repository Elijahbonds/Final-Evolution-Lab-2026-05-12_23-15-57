// A real body result in a CASUAL hoops run (docs/PRQ-REAL-PLAN.md section 7). Pure.
//
// It raises the builder's own ratings a little, so it moves play only through the bands lib/babylon/hoops/ratings.ts already has.
// Never down: a rating at or under the middle person's 75, and no result at all, both play exactly today's numbers. A ranked, staked,
// arena, challenge, online or party run never gets here (ratedPlay.loadRatedTuning returns today's numbers before it asks for anything).
import { feel } from '../feel-panel/feel';
import { RATING_MAX as HOOPS_MAX, type HoopsAthlete, type HoopsRatingId } from '../babylon/hoops/ratings';
import { RATING_MAX, RATING_MID } from './curve';
import type { BodyRating } from './tests';

/** 1 = a real body result nudges casual hoops. Knob `prq.casualOn`. */
export const PRQ_CASUAL_ON = 0;
/** assumption: builder points a 99 adds (of the 40 from 50 to 90), so a quarter of a band at the very top. Knob `prq.casualPoints`. */
export const PRQ_CASUAL_POINTS = 10;
export const prqCasualOn = (): boolean => feel('prq.casualOn', PRQ_CASUAL_ON) >= 0.5;

/** assumption: jumping helps you finish over a defender, sprinting is speed, strength holds your ground on defense. */
export const NUDGES: readonly (readonly [BodyRating, HoopsRatingId])[] = [['jump', 'finishing'], ['speed', 'speed'], ['strength', 'defense']];

/** The points a body rating adds: 0 at 75 and under, all of them at 99. */
export const nudgePoints = (rating: number | null, points = feel('prq.casualPoints', PRQ_CASUAL_POINTS)): number =>
  (rating === null ? 0 : Math.max(0, Math.min(1, (rating - RATING_MID) / (RATING_MAX - RATING_MID))) * points);

export function nudgeAthlete(a: HoopsAthlete, body: readonly { id: BodyRating; rating: number | null }[]): HoopsAthlete {
  const ratings = { ...a.ratings };
  for (const [from, to] of NUDGES) {
    const add = nudgePoints(body.find((r) => r.id === from)?.rating ?? null);
    if (add > 0) ratings[to] = Math.max(ratings[to], Math.min(HOOPS_MAX, ratings[to] + add));
  }
  return { ...a, ratings };
}
