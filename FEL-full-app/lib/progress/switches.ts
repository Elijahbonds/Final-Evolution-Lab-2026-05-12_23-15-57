/**
 * lib/progress/switches.ts — quality pass 5 (Phase 9, Progression and Retention): the switches. One constant per switch, each a
 * `progress.*` row in lib/feel-panel/knobs.ts (group "Progression"), `def` = the constant.
 *
 * Every one ships 0: each is a new surface nobody has seen on a screen yet (this pass was built headless), and item #61 asks for
 * off by default in its own words. 0 = the app exactly as before: nothing drawn, nothing read, nothing stored.
 *
 * NOTHING HERE PAYS. No switch in this file is read by a payout, a price or a score: they turn words and device-kept progress on
 * and off. `feel()` returns the constant on the server, in tests and wherever the feel panel is closed.
 */
import { feel } from '@/lib/feel-panel/feel';

const on = (v: number): boolean => v >= 0.5;

/** #48: the Teammate grade (3v3) and the Form grade (1v1, dunk contest, 3-point) on the end card, with its top 2 reasons. */
export const PROGRESS_FOCUS_GRADE = 0;
/** #49: the closet lists every look that can be earned or bought, each with how it is earned in plain words. Built at 0: the
 *  earned looks still carry placeholder names the owner has not set. */
export const PROGRESS_UNLOCK_WORDS = 0;
/** #50: daily and weekly challenges, counted on this device from runs the server accepted. Progress and a "Done" line only. */
export const PROGRESS_CHALLENGES = 0;
/** #51: the player card (build label, look, best results) on the hoops builder page. Private; sharing is a second, opt-in step. */
export const PROGRESS_PLAYER_CARD = 0;
/** #61: the year grid, the monthly hours bars and the countdown to a target date on Train. */
export const PROGRESS_YEAR_GRID = 0;

export const focusGradeOn = (): boolean => on(feel('progress.focusGrade', PROGRESS_FOCUS_GRADE));
export const unlockWordsOn = (): boolean => on(feel('progress.unlockWords', PROGRESS_UNLOCK_WORDS));
export const challengesOn = (): boolean => on(feel('progress.challenges', PROGRESS_CHALLENGES));
export const playerCardOn = (): boolean => on(feel('progress.playerCard', PROGRESS_PLAYER_CARD));
export const yearGridOn = (): boolean => on(feel('progress.yearGrid', PROGRESS_YEAR_GRID));
