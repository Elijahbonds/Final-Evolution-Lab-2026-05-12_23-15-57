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

/** assumption: jumping helps you finish over a defender, sprinting and changing direction are speed, strength holds your ground on defense.
 *  2026-12-29: agility stands in for speed, because no sprint has a table yet, so Speed is never rated. The higher of the two counts, never both. */
export const NUDGES: readonly (readonly [BodyRating, HoopsRatingId])[] = [['jump', 'finishing'], ['speed', 'speed'], ['agility', 'speed'], ['strength', 'defense']];

export type Rated = readonly { id: BodyRating; rating: number | null }[];

/** The points a body rating adds: 0 at 75 and under, all of them at 99. */
export const nudgePoints = (rating: number | null, points = feel('prq.casualPoints', PRQ_CASUAL_POINTS)): number =>
  (rating === null ? 0 : Math.max(0, Math.min(1, (rating - RATING_MID) / (RATING_MAX - RATING_MID))) * points);

export function nudgeAthlete(a: HoopsAthlete, body: Rated): HoopsAthlete {
  const ratings = { ...a.ratings };
  for (const [from, to] of NUDGES) {
    const add = nudgePoints(body.find((r) => r.id === from)?.rating ?? null);
    if (add > 0) ratings[to] = Math.max(ratings[to], Math.min(HOOPS_MAX, a.ratings[to] + add));
  }
  return { ...a, ratings };
}

// ── one visit's try, for the owner's own account (owner 2026-12-29: "after it has been tried on a phone") ──────────────────────────
/** `?playtest=1&mybody=me` plays this run with your own results; `mybody=60` to `99` plays it as a body with that rating everywhere. Null:
 *  not asked for. Only a playtest run, which pays nothing and records no score, and only after the server says this account may
 *  (app/api/prq/try/route.ts). It lives in the address and is kept nowhere. */
export function bodyTry(search: string): { as: number | null } | null {
  const q = new URLSearchParams(search), v = q.get('mybody');
  if (!v || q.get('playtest') !== '1') return null;
  const n = Number(v);
  return { as: Number.isFinite(n) && n >= 60 && n <= RATING_MAX ? n : null };
}

/** What a run was told about the body behind it. */
export interface CasualBody { ratings: Rated; /** the try was asked for and this account may not */ refused?: boolean; /** a try, not the shipped switch */ trying?: boolean }
export const NO_BODY: CasualBody = { ratings: [] };

// ── what the start card says: read from the run itself, so it cannot name a number the game does not play ───────────────────────────
const NAME: Partial<Record<HoopsRatingId, string>> = { finishing: 'Finishing', speed: 'Speed', defense: 'Defense' };
/** `null`: nothing to say (no test, a teen, signed out, a rating-free run). */
export function bodyLine(before: HoopsAthlete, after: HoopsAthlete, body: CasualBody): string | null {
  if (body.refused) return 'This try is not open for your account.';
  if (body.ratings.every((r) => r.rating === null)) return null;
  const ups = (Object.keys(NAME) as HoopsRatingId[]).flatMap((id) => { const d = Math.round(after.ratings[id] - before.ratings[id]); return d >= 1 ? [`${NAME[id]} +${d}`] : []; });
  return `${body.trying ? 'Trying it, this visit only. ' : ''}${ups.length ? `From your body rating: ${ups.join(', ')}` : 'Your body rating changes nothing in this game yet. A rating over 75 adds a little.'}`;
}

let line: string | null = null;
const hear = new Set<() => void>();
export const saidLine = (): string | null => line;
export const sayLine = (next: string | null): void => { if (next !== line) { line = next; for (const f of hear) f(); } };
export const onLine = (f: () => void): (() => void) => { hear.add(f); return () => { hear.delete(f); }; };
