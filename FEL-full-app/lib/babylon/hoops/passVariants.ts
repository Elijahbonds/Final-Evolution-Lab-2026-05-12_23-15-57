// PASS VARIANTS (owner 2026-12-01, open-calls card row `pass-controls`: "Hold = lob, double-tap = bounce — Yes, build it"; lane
// hoops-calls). HOOPS-GAP-PLAN §3 #4 / §6 #3: the 3v3 pass TYPE was always chosen for you (core/BallHandling choosePassType: a defender
// in the lane → a bounce, a cutter at the rim → the alley-oop lob, else a chest pass). With `hoops.passVariantsOn` the PASS button reads
// the press itself:
//   a plain TAP    → today's pass, exactly (the stick's man or the most open one; the auto pick of its type);
//   a HOLD         → a LOB: thrown over the defenders on a high arc, slower, so a man near the catch can take it (a cutter at the rim
//                    still gets today's alley-oop, which IS the lob);
//   a DOUBLE TAP   → a BOUNCE pass: under a high hand — only a man right on its line, getting low, can take it.
// One button, every device: the touch deck's PASS, the keyboard's J and the pad's A all reach LocalInputSource as the same A press and
// release (core/PlayerSlot: `pass` the press edge, `passHeld` the level), and this reader runs on those two.
//
// THE COST, said plainly: a press cannot be told apart from the start of a hold or of a double tap at the instant it lands. Today the
// ball leaves on the press frame (no wind-up), so there is no "ball not yet gone" moment to turn into a bounce. With the switch on, a
// plain tap is thrown when the double-tap window closes (`hoops.passDoubleTapMs` after the press, or at the release if the tap was held
// longer than that) — every plain pass waits that long. That wait is a feel call for the owner; the switch is OFF until he makes it.
// THE CONFLICT, also said plainly: a held PASS is the PASS FAKE today (owner 2026-09-13, core/PlayerSlot PASS_FAKE_HOLD_MS). With the
// switch on the hold is the lob, so the mode does not sell the fake. (In play the fake is rarely reached today: the press throws the
// pass on its own frame, so a hold has nothing left to fake with — it fires only on a hold that began while a pass could not be thrown.)
import { feel } from '../../feel-panel/feel';
import { reachTop } from './blocks';

/** 1 = the PASS button reads tap / hold / double tap (above); 0 = every press is the pass on its own frame (as before 2026-12-01).
 *  Knob `hoops.passVariantsOn`. ON (owner 2026-12-01, round 2, pass variants: "Try it, shorter double-tap (120 ms)"; the owner accepts
 *  that the hold is the lob and no longer the pass fake; was 0). */
export const PASS_VARIANTS_ON = 1;
/** A press held this long (ms) is a LOB, thrown at that moment (not on the release). Longer than a tap (the pass fake read 180). Knob `hoops.passLobHoldMs`. */
export const PASS_LOB_HOLD_MS = 200;
/** A second press this soon (ms, press to press) is a BOUNCE pass; a plain tap is thrown when this has gone by (the wait). Knob `hoops.passDoubleTapMs`.
 *  120 (owner 2026-12-01, round 2: "shorter double-tap (120 ms)"; was 170): a plain pass waits about 120 ms + a frame. */
export const PASS_DOUBLE_TAP_MS = 120;
/** The lob's ball speed (m/s): slower than the chest pass (14) and the alley-oop lob (9) — the time a man near the catch needs. Knob `hoops.lobPassSpeedMps`. */
export const LOB_PASS_SPEED_MPS = 8;
/** How far the lob rises above the straight line at its middle (m): from chest height it tops out near 3.2 m, over a standing man's
 *  reach (blocks.reachTop, 2.4 m). Knob `hoops.lobPassApexM`. */
export const LOB_PASS_APEX_M = 2.0;
/** From this share of the flight the lob is coming down to the catcher: a man this close to the ball (m) takes it (the slow ball gives
 *  him the time to get there). Knobs `hoops.lobCatchFrom01`, `hoops.lobCatchPickM`. */
export const LOB_CATCH_FROM_01 = 0.7;
export const LOB_CATCH_PICK_M = 1.1;
/** The bounce pass's ball speed (m/s) — core/BallHandling PASS_SPEED.bounce, the same number. Knob `hoops.bouncePassSpeedMps`. */
export const BOUNCE_PASS_SPEED_MPS = 10;
/** A bounce pass is taken only by a man this close to the ball (m): it goes under a high hand (the chest pass's man takes it at 0.8). Knob `hoops.bouncePickM`. */
export const BOUNCE_PICK_M = 0.45;
/** The chest pass's pick (m): ThreeVThreeMode's 0.8, named here for the lob's ends (below the reach, near the passer). */
export const CHEST_PICK_M = 0.8;

export const passVariantsOn = (): boolean => feel('hoops.passVariantsOn', PASS_VARIANTS_ON) >= 0.5;
export const passLobHoldMs = (): number => feel('hoops.passLobHoldMs', PASS_LOB_HOLD_MS);
export const passDoubleTapMs = (): number => feel('hoops.passDoubleTapMs', PASS_DOUBLE_TAP_MS);
export const lobPassSpeedMps = (): number => feel('hoops.lobPassSpeedMps', LOB_PASS_SPEED_MPS);
export const lobPassApexM = (): number => feel('hoops.lobPassApexM', LOB_PASS_APEX_M);
export const lobCatchFrom01 = (): number => feel('hoops.lobCatchFrom01', LOB_CATCH_FROM_01);
export const lobCatchPickM = (): number => feel('hoops.lobCatchPickM', LOB_CATCH_PICK_M);
export const bouncePassSpeedMps = (): number => feel('hoops.bouncePassSpeedMps', BOUNCE_PASS_SPEED_MPS);
export const bouncePickM = (): number => feel('hoops.bouncePickM', BOUNCE_PICK_M);

/** What the press asked for. */
export type PassPress = 'tap' | 'lob' | 'bounce';
/** The flight a pass is: today's auto pass (any type), or one of the two the player chose. */
export type PassVariant = 'auto' | 'lobPass' | 'bouncePass';

/**
 * The PASS button's reader, one frame at a time. `edge`: a new press this frame (fed only while the pass could be thrown, so a press
 * made off the ball or mid-shot never starts one); `held`: the button is down now; `nowMs`: the frame's clock. Returns the pass to throw
 * on this frame, or null.
 *   press … released before the hold, no second press by the double-tap window → 'tap' (when the window closes, or at the release)
 *   press … held to the hold                                                     → 'lob' (at that moment)
 *   press … a second press inside the double-tap window                          → 'bounce' (on the second press)
 */
export class PassGesture {
  private st: 'idle' | 'down' | 'up' = 'idle';
  private t0 = 0;
  /** A press is being read (nothing thrown yet). */
  get pending(): boolean { return this.st !== 'idle'; }
  /** Forget a press being read (the ball was lost, a shot started, the possession ended). */
  reset(): void { this.st = 'idle'; }
  step(edge: boolean, held: boolean, nowMs: number, holdMs = passLobHoldMs(), doubleMs = passDoubleTapMs()): PassPress | null {
    if (this.st === 'idle') {
      if (!edge) return null;
      this.st = 'down'; this.t0 = nowMs; edge = false;
    }
    if (this.st === 'down') {
      if (edge) return this.done('bounce');   // a second press with no release seen between (one frame held both): still a double tap
      if (held) return nowMs - this.t0 >= holdMs ? this.done('lob') : null;
      this.st = 'up';
    }
    if (edge) return this.done('bounce');
    return nowMs - this.t0 >= doubleMs ? this.done('tap') : null;
  }
  private done(p: PassPress): PassPress { this.st = 'idle'; return p; }
}

/** A defender as the pass's pick reads him: planar root, and whether he can reach at all (not stunned, not on the floor). */
export interface PassFoe { x: number; z: number; live: boolean }

/**
 * Which defender (index) takes a CHOSEN pass this frame, or -1. Planar distance, as the chest pass's pick (the ball flies at chest
 * height; a 3-D distance would measure his feet).
 *   lobPass:    over every hand while the ball is above a standing man's reach (blocks.reachTop); below it, near the passer, the chest
 *               pass's 0.8 m; coming down to the catcher (from `lobCatchFrom01` of the flight), `lobCatchPickM` — the catch is where a
 *               lob is lost.
 *   bouncePass: only `bouncePickM` — under the hands, it is taken only by a man right on its line.
 */
export function variantPicker(kind: Exclude<PassVariant, 'auto'>, k01: number, ball: { x: number; y: number; z: number }, foes: readonly PassFoe[]): number {
  let r: number;
  if (kind === 'lobPass') {
    if (ball.y > reachTop({ x: 0, z: 0, jumpAge: Infinity, handsUp: true })) return -1;
    r = k01 >= lobCatchFrom01() ? lobCatchPickM() : CHEST_PICK_M;
  } else r = bouncePickM();
  let best = -1, bestD = Infinity;
  for (let i = 0; i < foes.length; i++) {
    const f = foes[i];
    if (!f.live) continue;
    const d = Math.hypot(f.x - ball.x, f.z - ball.z);
    if (d < r && d < bestD) { best = i; bestD = d; }
  }
  return best;
}

/** The banner a chosen pass's throw shows (the auto pass says nothing new). */
export function variantCall(kind: PassVariant): string {
  return kind === 'lobPass' ? 'LOB PASS' : kind === 'bouncePass' ? 'BOUNCE PASS!' : '';
}
