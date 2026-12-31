/**
 * QUALITY PASS 17 (audit Phase 13, "shield breaks, ring-outs, light-burst KOs as win conditions"; built 2026-12-23): the
 * eight switches and the five numbers a hand can turn, alone in a file with nothing of the fight behind it, so a page's HUD
 * can read one without pulling the combat code into its bundle. Feel knobs, group "Adventure · win conditions (pass 17)".
 * What each one does is in combat/winConditions.ts. EVERY SWITCH SHIPS 0, and a switch at 0 is the fight as it was before
 * the pass (combat/winConditions.test.ts replays the existing fights and compares them step for step).
 *
 *   advWin.posture        a posture meter per fighter; when it fills the fighter is opened for a short window
 *   advWin.shield         a foe with an aura must have it broken before its health moves
 *   advWin.knockback      knockback reads the target's posture; a guarded hit pushes the guard back a little
 *   advWin.ringOut        an arena that declares a ring can be won by pushing a foe out of it
 *   advWin.postureFinish  a finisher on an opened foe ends the fight (a boss drops to its next phase)
 *   advWin.result         every end of a fight writes one result record and ends in the light burst
 *   advWin.airFollow      a launcher lifts an opened foe for two air hits
 *   advWin.hud            the posture bar, the aura pips, the ring edge warning and the result line
 *
 * assumption: every number here is a starting value nobody has felt.
 */

import { feel } from '@/lib/feel-panel/feel';

export const WIN_POSTURE = 1;
export const WIN_SHIELD = 1;
export const WIN_KNOCKBACK = 1;
export const WIN_RING_OUT = 0;
export const WIN_POSTURE_FINISH = 1;
export const WIN_RESULT = 1;
export const WIN_AIR_FOLLOW = 1;
export const WIN_HUD = 1;
/** Posture and auras only where a boss is in it (1) / every named foe (0). Owner 2026-12-30 asked for the feature; crowds measured 7 to 23 % harder with it, so assumption: bosses only. */
export const WIN_BOSSES_ONLY = 1;

/** The size of a posture meter: it breaks when it is full. */
export const POSTURE_MAX = 100;
/** Posture lost per second once a fighter has been left alone for a beat. */
export const POSTURE_DRAIN_PER_SEC = 14;
/** How long a fighter stays open after a posture break, seconds. */
export const POSTURE_BREAK_SEC = 1.6;
/** Knockback multiplier (1 = the push each move already had). */
export const KNOCKBACK_SCALE = 1;
/** How long a fighter pushed to the ring edge teeters there, seconds: a second push inside it sends them out. */
export const RING_TEETER_SEC = 0.9;

export const postureOn = (): boolean => feel('advWin.posture', WIN_POSTURE) >= 0.5;
export const shieldOn = (): boolean => feel('advWin.shield', WIN_SHIELD) >= 0.5;
export const knockbackOn = (): boolean => feel('advWin.knockback', WIN_KNOCKBACK) >= 0.5;
export const ringOutOn = (): boolean => feel('advWin.ringOut', WIN_RING_OUT) >= 0.5;
export const postureFinishOn = (): boolean => feel('advWin.postureFinish', WIN_POSTURE_FINISH) >= 0.5;
export const winResultOn = (): boolean => feel('advWin.result', WIN_RESULT) >= 0.5;
export const airFollowOn = (): boolean => feel('advWin.airFollow', WIN_AIR_FOLLOW) >= 0.5;
export const winHudOn = (): boolean => feel('advWin.hud', WIN_HUD) >= 0.5;

export const winBossesOnly = (): boolean => feel('advWin.bossesOnly', WIN_BOSSES_ONLY) >= 0.5;

export const postureMax = (): number => Math.max(1, feel('advWin.postureMax', POSTURE_MAX));
export const postureDrainPerSec = (): number => Math.max(0, feel('advWin.postureDrainPerSec', POSTURE_DRAIN_PER_SEC));
export const postureBreakSec = (): number => Math.max(0.3, feel('advWin.postureBreakSec', POSTURE_BREAK_SEC));
export const knockbackScale = (): number => Math.max(0, feel('advWin.knockbackScale', KNOCKBACK_SCALE));
export const ringTeeterSec = (): number => Math.max(0, feel('advWin.teeterSec', RING_TEETER_SEC));

/** One aura pip on the HUD stands for this much aura. */
export const SHIELD_PIP = 20;
/** The most pips the HUD draws. */
export const SHIELD_PIPS_MAX = 8;
