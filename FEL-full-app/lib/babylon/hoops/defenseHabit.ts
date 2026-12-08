// THE RIVAL READS HOW YOU DEFEND (lane/game-ai-teams, owner pick 2026-12-07 "smarter teams": rival offence that adapts to the player's
// defence — "if the player keeps sagging, the rival shoots more; if the player crowds, the rival drives more").
//
// What the rival had (hoops/rivalOffense, hoops/teamOffense3v3): reads of THIS frame (a man tight, closing, sagging in the lane) and a
// memory of which MOVE cleared the lane. Nothing remembered the defender's CUSHION from one possession to the next, so a player who sat
// 2.5 m off every possession got the same mix of moves and finishes as one who stood in his chest (the sag read was one roll a
// possession at a fixed rate; a crowding defender got the same patient size-up and the same pull-up clock).
//
// THE HABIT. Each possession the attacker samples how far his man plays off him while the man is in front of him (between him and the
// rim, within HABIT_SAMPLE_M). At the possession's end the mean of those samples moves a running cushion (HABIT_EMA per possession).
// `lean()` maps the running cushion to −1 (crowds: at or inside CROWD_M) … 0 (between the two) … +1 (sags: at or past SAG_M), ramped in
// over the first HABIT_WARM_POSS possessions (one possession is not a habit). The tier decides how much he does with it: × the tier's
// adaptRate (core/Difficulty: ROOKIE 0 — he never adapts, PRO 0.35, ELITE 0.75) × the knob's strength.
//
// What the lean changes is the brains' (rivalOffense / teamOffense3v3): a sagger is shot over (the sag read taken more often, a rhythm
// pull-up off the size-up); a crowder is driven (a shorter size-up, the go moves weighted up, more moves before he settles for the
// pull-up). No make chance, contest, timing or body number is touched: he chooses differently, the shot's odds are the shot's.
// Pure: numbers in, numbers out (defenseHabit.test.ts).
import { feel } from '../../feel-panel/feel';
import type { Tier } from '../core/Difficulty';
import { profileFor } from '../core/Difficulty';

/** 1 = the rival reads the defender's cushion across possessions and adapts; 0 = the game before exactly (no read, no draw). Knob
 *  `hoops.rivalHabitOn`. SHIPPED ON by lane/game-ai-teams (measured: docs/FEEL-PANEL.md "Hoops · smarter teams"; flagged). */
export const RIVAL_HABIT_ON = 1;
/** How hard the read leans (× the tier's adaptRate). Knob `hoops.rivalHabitK`. */
export const RIVAL_HABIT_K = 1;
/** A running cushion at or past this (m, planar) is a SAG: he shoots over it. Knob `hoops.rivalHabitSagM`. */
export const RIVAL_HABIT_SAG_M = 1.9;
/** A running cushion at or inside this (m) is a CROWD: he drives it. Knob `hoops.rivalHabitCrowdM`. */
export const RIVAL_HABIT_CROWD_M = 1.2;

export const rivalHabitOn = (): boolean => feel('hoops.rivalHabitOn', RIVAL_HABIT_ON) >= 0.5;
const habitK = (): number => feel('hoops.rivalHabitK', RIVAL_HABIT_K);
const sagM = (): number => feel('hoops.rivalHabitSagM', RIVAL_HABIT_SAG_M);
const crowdM = (): number => feel('hoops.rivalHabitCrowdM', RIVAL_HABIT_CROWD_M);

/** A man further than this (m) is not guarding him: not sampled (a recovery, a man on the floor). */
export const HABIT_SAMPLE_M = 4.5;
/** The running cushion moves this share of the way to a possession's mean. */
export const HABIT_EMA = 0.45;
/** The lean ramps in over this many sampled possessions. */
export const HABIT_WARM_POSS = 2;
/** A possession needs this much sampled time (s) to count. */
export const HABIT_MIN_SEC = 0.5;
/** Where the running cushion starts (m): between crowd and sag, so the first possessions lean nowhere. */
export const HABIT_NEUTRAL_M = 1.6;

/** A defender's cushion habit, kept by the attacker's brain across possessions. */
export class DefenseHabit {
  /** The running cushion (m). */
  cushion = HABIT_NEUTRAL_M;
  /** Possessions that counted. */
  seen = 0;
  private sum = 0; private sec = 0;
  /** One frame: his man `dist` (m) off him; `inFront` = the man is on his rim side. */
  sample(dt: number, dist: number, inFront: boolean): void {
    if (!inFront || !(dist < HABIT_SAMPLE_M) || !(dt > 0)) return;
    this.sum += dist * dt; this.sec += dt;
  }
  /** The possession is over: fold its mean cushion into the running one. */
  endPossession(): void {
    if (this.sec >= HABIT_MIN_SEC) {
      const m = this.sum / this.sec;
      this.cushion += (m - this.cushion) * HABIT_EMA;
      this.seen++;
    }
    this.sum = 0; this.sec = 0;
  }
  /** −1 (crowds) … +1 (sags), ramped in over the first possessions. 0 with the knob off. */
  lean(): number {
    if (!rivalHabitOn()) return 0;
    const warm = Math.min(1, this.seen / HABIT_WARM_POSS);
    const s = sagM(), c = crowdM(), mid = (s + c) / 2;
    if (!(s > c)) return 0;
    let l = this.cushion >= mid ? (this.cushion - mid) / (s - mid) : -(mid - this.cushion) / (mid - c);
    l = Math.max(-1, Math.min(1, l));
    return l * warm;
  }
  /** The sag line (m): a man at least this far off is sagging now (the knob's). */
  sagLine(): number { return sagM(); }
  /** The lean the brain acts on: lean × the tier's adaptRate × the knob (ROOKIE 0: he never adapts). */
  act(tier: Tier): number { return this.lean() * profileFor(tier).adaptRate * habitK(); }
}
