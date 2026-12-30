/**
 * HOMES: what a bigger home is earned by (lane/homes-cities; `homes.unlocks`, on since 2026-12-29; 0 = everything the other switches show is open). By the
 * coordinator's note (docs/HOMES-CITIES-PLAN.md section 12): story chapters and training weeks, never coins. Either road is enough, so
 * somebody who only plays and somebody who only trains both get there, and what is earned is never taken back: a second floor you have
 * stays yours to change. Everything a first home is made of (pieces, colours, templates, a bigger ground floor) is always open. Pure.
 */
import { flagOn } from './trophies';

export type Bigger = 'upstairs' | 'coast';
export interface Need { chapter: number; weeks: number }
/** [TUNE] first values. */
export const NEEDS: Readonly<Record<Bigger, Need>> = { upstairs: { chapter: 1, weeks: 2 }, coast: { chapter: 2, weeks: 4 } };
/** `weeks`: finished training weeks from the player's own record; null: not known (a guest, or that record is off). */
export interface EarnRecord { flags: Readonly<Record<string, unknown>> | null; weeks: number | null }
export interface Earned { open: boolean; /** What is still to do, in plain words (null: nothing). */ line: string | null }

const NAME: Readonly<Record<Bigger, string>> = { upstairs: 'A second floor', coast: 'A plot on the coast' };
export function earned(what: Bigger, r: EarnRecord): Earned {
  const n = NEEDS[what], weeks = r.weeks === null ? null : Math.max(0, Math.floor(Number.isFinite(r.weeks) ? r.weeks : 0));
  if (flagOn(r.flags?.[`chapter.ch0${n.chapter}.done`]) || (weeks ?? 0) >= n.weeks) return { open: true, line: null };
  const left = n.weeks - (weeks ?? 0), train = weeks === null ? `train ${n.weeks} weeks signed in` : left === 1 ? 'train one more week' : `train ${left} more weeks`;
  return { open: false, line: `${NAME[what]}: finish chapter ${n.chapter} of the story, or ${train}.` };
}
/** May this player make it now? What a home already has never locks. */
export const mayHave = (what: Bigger, r: EarnRecord, locks: boolean, has: boolean): Earned => (!locks || has ? { open: true, line: null } : earned(what, r));
