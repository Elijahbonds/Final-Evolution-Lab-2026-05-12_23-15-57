import { hasMove, fallbackMove, MOVE_HANDLE, type HandleMove } from './HandleSystem';
import { feel } from '../../feel-panel/feel';   // lane/flick-slices: touch.flickEqualSlices
// StickHandle — the RIGHT STICK as the dribble stick (owner, 2026-09-17: "a flip of the right stick should trigger something
// with the character … reference the old 2K17 dribble system with the ability to momentum and momentum spam, momentum
// behind the back, pausin', steezo roll").
//
// A pure gesture reader: the raw R-stick samples in, gestures out. Four gestures carry the whole vocabulary:
//   FLICK   — a snap from the centre past the flick ring inside a short window (the 2K flick): left / right / up / down
//   HOLD    — the stick parked past the hold ring for a beat: PAUSIN' (the dribble freezes with the ball out)
//   RELEASE — the stick let go after a hold: the explode out of the pause
//   SWEEP   — a half circle around the ring at speed: the STEEZO ROLL (behind the back rolled into the spin)
// The mode reads the gestures while the ball is on the floor; in the air the same stick is the trick stick (untouched).
export type StickDir = 'left' | 'right' | 'up' | 'down';
/** THE 2K PRO STICK (owner, 2026-09-18: "optimize dribble moves with the right stick … look at 2k controls and dribble
 *  tutorials"): the flick's EIGHT ways — the diagonals are their own moves (up-diagonals = size-ups, down-diagonals =
 *  behind the back), not a rounding of the nearest axis. */
export type StickDir8 = StickDir | 'upleft' | 'upright' | 'downleft' | 'downright';
export type StickGesture =
  /** `diagMin` (lane/flick-slices): present only when the flick was read with slices other than DIAG_MIN's (a touch flick at
   *  `touch.flickEqualSlices` 1: equal 45° slices), so stickMoveFor reads the move with the same slices. A pad's and the keys' flicks
   *  never carry it and are exactly what they were. */
  | { kind: 'flick'; dir: StickDir; dir8: StickDir8; x: number; y: number; diagMin?: number }
  | { kind: 'hold'; x: number; y: number }
  | { kind: 'release'; heldSec: number }
  | { kind: 'sweep'; sign: 1 | -1 };

export const STICK = {
  centre: 0.32,      // under this the stick is home
  flick: 0.72,       // past this, from home inside flickSec, is a flick
  flickSec: 0.16,
  hold: 0.6,         // past this for holdSec is a hold (pausin')
  holdSec: 0.26,
  sweepRad: 2.4,     // a sweep must turn this far (≈ 140°) …
  sweepSec: 0.38,    // … inside this long, past the hold ring
} as const;

/** A sweep that resolves inside this of a flick was the same gesture: the flick was the rotation's entry sample. */
export const FLICK_RETRACT_SEC = 0.3;

/** H1 HOOPS-STICK-MOVES (hoops-input-rightstick.md §1, H-01): a push too slow for the flick clock still throws its move
 *  when the stick comes back home within RESOLVE_SEC, aimed by the excursion's PEAK sample (never the release direction). */
export const RESOLVE_SEC = 0.35;
/** H-01: an excursion that has not flicked becomes a hold only after this (> RESOLVE_SEC, so a resolving push is never
 *  stolen by the hold). After a fast flick the "pause after the cross" keeps STICK.holdSec. */
export const HOLD_UNFLICKED_SEC = 0.38;
/** H-03: PAUSIN' releases quietly (no explode) when the stick stays parked this long — a resting thumb can't freeze you.
 *  H2 (owner pick 2026-09-26 Q1, re-confirmed 2026-10-14 decision 10): at most 0.9 s — 1.5 → 0.9. The ball path's hold
 *  (handlePaths PAUSIN_MAX_SEC) was already 0.9; the stick's own clock now agrees with it. */
export const PAUSE_MAX_SEC = 0.9;
/** H-04: a gesture buffered during a spin / gather / finish lives at most this long from capture… */
export const BUSY_BUFFER_MAX_MS = 700;
/** …and for this long after the lock clears (the phase 5 window, same number the modes declare). */
export const BUFFER_AFTER_CLEAR_MS = 220;
/** H-04, pure: is a buffered gesture still live? `lockClearedAtMs` is null while the lock is still on (it does not age then). */
export function bufferLive(capturedAtMs: number, lockClearedAtMs: number | null, nowMs: number): boolean {
  if (nowMs - capturedAtMs > BUSY_BUFFER_MAX_MS) return false;
  if (lockClearedAtMs === null) return true;
  return nowMs - lockClearedAtMs <= BUFFER_AFTER_CLEAR_MS;
}

export class StickHandleReader {
  private mag = 0; private ang = 0;
  private homeAt = 0;            // when the stick was last home
  private wasHome = true;
  private outAt = -1;            // when the stick left home (for the flick window / the hold clock)
  private flicked = false;       // this excursion already flicked
  private held = false;          // a hold has been emitted for this excursion
  private sweepStartAng = 0; private sweepTurn = 0; private sweepAt = -1; private swept = false;
  private peakMag = 0; private peakX = 0; private peakY = 0;   // H-01: the excursion's peak
  private lastX = 0; private lastY = 0;                        // H-03: the last sample, for tick()
  /** H-01: an excursion whose peak stayed under the flick ring and never held — the eye counts these misses. */
  rejects = 0;
  /** lane/flick-slices: the diagonal threshold this stick's flicks are read with (dir8Of). DIAG_MIN for a pad and the keys; the
   *  modes set DIAG_MIN_EQUAL before feeding a touch sample (flickDiagMin, below). Changes no timing, only the eight slices. */
  diagMin: number = DIAG_MIN;
  private flickOf(dir: StickDir, x: number, y: number): StickGesture {
    const dir8 = dir8Of(x, y, this.diagMin);
    return this.diagMin === DIAG_MIN ? { kind: 'flick', dir, dir8, x, y } : { kind: 'flick', dir, dir8, x, y, diagMin: this.diagMin };
  }

  /** Feed one raw sample; returns the gestures it completes (usually none). `now` in seconds. */
  feed(x: number, y: number, now: number): StickGesture[] {
    const out: StickGesture[] = [];
    const mag = Math.hypot(x, y), ang = Math.atan2(y, x);
    const home = mag < STICK.centre;
    if (home) {
      if (!this.wasHome) {
        if (this.held) out.push({ kind: 'release', heldSec: now - this.outAt });
        else if (!this.flicked && !this.swept) {
          // H-01, the slow path: the push came back home — resolve it from its peak, inside RESOLVE_SEC
          if (this.peakMag >= STICK.flick && now - this.outAt <= RESOLVE_SEC) {
            const px = this.peakX, py = this.peakY;
            const dir: StickDir = Math.abs(px) >= Math.abs(py) ? (px > 0 ? 'right' : 'left') : (py > 0 ? 'down' : 'up');
            out.push(this.flickOf(dir, px, py));
          } else if (this.peakMag > STICK.centre) { this.rejects++; }
        }
        this.held = false; this.flicked = false; this.swept = false; this.sweepAt = -1;
      }
      this.peakMag = 0;
      this.homeAt = now; this.wasHome = true; this.outAt = -1;
    } else {
      if (this.wasHome) { this.outAt = now; this.sweepStartAng = ang; this.sweepTurn = 0; this.sweepAt = now; this.wasHome = false; this.peakMag = 0; }
      else {
        // the sweep: accumulate the signed turn around the ring while past the hold ring
        if (mag >= STICK.hold && this.mag >= STICK.hold) {
          let d = ang - this.ang; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
          if (this.sweepAt < 0) { this.sweepAt = now; this.sweepTurn = 0; }
          this.sweepTurn += d;
          if (now - this.sweepAt > STICK.sweepSec) { this.sweepAt = now; this.sweepTurn = d; }   // too slow: restart the clock
          if (!this.swept && Math.abs(this.sweepTurn) >= STICK.sweepRad) { this.swept = true; this.flicked = true; this.held = true; out.push({ kind: 'sweep', sign: this.sweepTurn > 0 ? 1 : -1 }); }
        }
      }
      // H-01: the excursion's peak, its OWN statement (F1, Arena pass: it once captured the sweep's `else` above)
      if (mag > this.peakMag) { this.peakMag = mag; this.peakX = x; this.peakY = y; }
      // the flick: past the ring quickly from home
      if (!this.flicked && !this.swept && mag >= STICK.flick && now - this.outAt <= STICK.flickSec) {
        this.flicked = true;
        const dir: StickDir = Math.abs(x) >= Math.abs(y) ? (x > 0 ? 'right' : 'left') : (y > 0 ? 'down' : 'up');
        out.push(this.flickOf(dir, x, y));
      }
      // the hold: parked past the hold ring for a beat (a flick that stays out becomes a hold too — the pause after the cross)
      const h = this.holdCheck(mag, x, y, now); if (h) out.push(h);
    }
    this.mag = mag; this.ang = ang; this.lastX = x; this.lastY = y;
    return out;
  }
  /** The hold clock: HOLD_UNFLICKED_SEC for an excursion that has not flicked (H-01), STICK.holdSec after a fast flick. */
  private holdCheck(mag: number, x: number, y: number, now: number): StickGesture | null {
    if (this.held || this.swept || this.wasHome || mag < STICK.hold) return null;
    const need = this.flicked ? STICK.holdSec : HOLD_UNFLICKED_SEC;
    if (now - this.outAt < need) return null;
    this.held = true;
    return { kind: 'hold', x, y };
  }
  /** H-03: re-run the hold check on the last sample with no new input (pads and the touch stick only emit on change, so
   *  a still thumb never reached the hold clock). At most one hold per excursion. Pure. */
  tick(now: number): StickGesture[] {
    const h = this.holdCheck(this.mag, this.lastX, this.lastY, now);
    return h ? [h] : [];
  }
  reset(): void { this.mag = 0; this.wasHome = true; this.outAt = -1; this.flicked = false; this.held = false; this.swept = false; this.sweepAt = -1; this.peakMag = 0; this.lastX = 0; this.lastY = 0; }
}

/** The eight ways: a diagonal is anything more than DIAG_MIN off both axes. At 0.42 that is a flick at 45° ± 20.2° (asin 0.42 = 24.8°
 *  off an axis): the four axes get 49.7° slices and the four diagonals 40.3° (measured, lane/padright; the old "± 22.5°" here was the
 *  intent, not the number). A pad's and the keys' flicks keep this. */
export const DIAG_MIN = 0.42;
/** lane/flick-slices (owner card, 2026-12-05 21:00 UTC: "Accept ~94% (equalise the slices for +0.5)"): sin 22.5° — eight equal 45°
 *  slices, the nearest of the eight ways. Read for TOUCH flicks at `touch.flickEqualSlices` 1 (flickDiagMin, below). */
export const DIAG_MIN_EQUAL = Math.sin(Math.PI / 8);
// lane/flick-slices: under the audit's thumb (±12° aim, every way as likely) the best an eight-way reader can do is the nearest way (equal
// 45° slices): 93.92 % of flicks meant, against DIAG_MIN's 93.45 %. Touch flicks take the equal slices; a pad and the keys keep DIAG_MIN.
/** (new) 1 = a TOUCH flick is read with eight equal 45° slices (DIAG_MIN_EQUAL); 0 = DIAG_MIN's slices, as before. A pad and the keys
 *  always read DIAG_MIN, whatever this says. */
export const TOUCH_FLICK_EQUAL_SLICES = 1;
/** The diagonal threshold for a dribble-stick sample. `touch`: the sample came from the touch deck (PressLatency.pressDevice). */
export function flickDiagMin(touch: boolean): number {
  return touch && feel('touch.flickEqualSlices', TOUCH_FLICK_EQUAL_SLICES) >= 0.5 ? DIAG_MIN_EQUAL : DIAG_MIN;
}
/** `diagMin`: the diagonal threshold (DIAG_MIN unless a touch flick reads equal slices). */
export function dir8Of(x: number, y: number, diagMin: number = DIAG_MIN): StickDir8 {
  const ax = Math.abs(x), ay = Math.abs(y), m = Math.hypot(x, y) || 1;
  if (ax / m >= diagMin && ay / m >= diagMin) return y < 0 ? (x > 0 ? 'upright' : 'upleft') : (x > 0 ? 'downright' : 'downleft');
  return ax >= ay ? (x > 0 ? 'right' : 'left') : (y > 0 ? 'down' : 'up');
}

/** WHICH MOVE a gesture is, read off the situation — THE 2K PRO STICK (2K25's own map, measured against the dribble
 *  tutorials; the 2K17 momentum moves kept where they were):
 *    left / right           crossover; at pace (or with the sprint held: the ESCAPE) the momentum cross
 *    down                   the hesitation — the freeze
 *    down-left / down-right behind the back, standing; at pace, or thrown right after another move (the "aggressive" BTB
 *                           the tutorials chain off a hesi / an escape / a cross), the momentum behind the back
 *    up-left / up-right     a SIZE-UP: a rhythm dribble in place, one animation per flick, no travel
 *    up                     the in-and-out (standing under pressure: between the legs)
 *    L2 + any flick         the SPIN, to the flick's side
 *    L2 + down              the STEP-BACK dribble (a squeeze inside its window is the step-back jumper)
 *    sweep                  the steezo roll · hold: PAUSIN' (the mode) · release: the explode */
export type StickMove = 'momentum_cross' | 'momentum_btb' | 'crossover' | 'hesi' | 'in_and_out' | 'between_legs' | 'behind_back' | 'steezo_roll'
  | 'size_up' | 'stepback' | 'snatchback' | 'spin' | 'btb_slide';
export interface StickRead {
  speed01: number; pressured: boolean; sprint: boolean;
  /** Which hand the ball is in. 2K's map is RELATIVE TO IT: "toward" and "away" mean the ball hand's side. Default Right. */
  hand?: 'Left' | 'Right';
  /** R2 / RT held: the ESCAPE — the same gesture, travelling (2K: "hold RT with the same flick for the escape version"). */
  escape?: boolean;
  /** L2 / LT held. Since the 2K remap it changes no stick move; it is read by the post game. */
  brace?: boolean;
  /** Seconds since the last stick move landed (Infinity when none). */
  sinceMoveSec?: number;
  /** H2: a live body inside arm's length (SLIDE_MIN_SPACE_M) — no room to slide. Unset: `pressured` stands in for it. */
  crowded?: boolean;
}
export const MOMENTUM_MIN_SPEED01 = 0.4;
/**
 * THE BTB SLIDE (owner, 2026-10-16: "add a curry slide like behind the back"; on screen it has a generic name, no real names). The
 * behind-the-back flick (down-away) thrown SET — slower than this share of top speed, with no body inside the pressure ring — is the
 * slide: the ball wraps behind the back while the body hops sideways the way the ball went, to make space. At pace, or with a body
 * inside arm's length, it stays the plain behind-the-back; with R2 it is still the momentum wrap. A space move only: it chains like the
 * behind-the-back it is (the decision is behind_back's), no shot window (owner, same round). 0.35 is the read moveFromContext already
 * uses for "space and no hurry".
 * "WITH SPACE" is a body beyond arm's length (SLIDE_MIN_SPACE_M, the 1v1 close-out's ARMS_LENGTH 1.25 m + a hand), not the 2 m pressure
 * ring. assumption, measured: the 1v1 rival settles ~2 m off a set handler and closes inside 2.0 m on any stop (the first reel: 2.07 →
 * under 2.0 in the frame the stick read), so the ring made the slide all but unreachable in 1v1 — and a slide is thrown at a man
 * playing you at arm's length or more, to step off him.
 */
export const SLIDE_MAX_SPEED01 = 0.35;
export const SLIDE_MIN_SPACE_M = 1.3;
/** A behind-the-back thrown inside this much of another move is the AGGRESSIVE one (the momentum wrap). */
export const AGGRESSIVE_BTB_SEC = 0.7;

/**
 * The 2K Pro Stick map (Phase 3 of the hoops upgrade pass, 2026-09-22; docs/SPEC-STICK-2K-DECODE.md is the reference).
 *
 * Written for the ball in the RIGHT hand and mirrored for the left, so "toward" is +x with the ball right and -x with
 * it left. This is the whole difference from the old map, which was absolute: the ball hand exists in ballCarry and
 * nothing read it, so a flick that meant "crossover" with the ball in one hand meant it in the other too, and a hesi
 * lived on DOWN where 2K keeps the step-back.
 *
 *   toward      hesi              up-toward   size-up
 *   away        between the legs  up          in and out
 *   up-away     crossover         down-away   behind the back (SET: the BTB slide — H2)
 *   down        step-back         rotation    spin
 *
 * R2 held is the escape of any of them: crossover → momentum cross, behind the back → momentum wrap, step-back → the
 * SNATCHBACK (a step-back that crosses), rotation → the steezo roll. Speed alone no longer promotes a move: a flick at
 * a jog without R2 is the plain move, as it is in 2K. L2 is no longer a stick modifier at all — the spin lives on the
 * rotation and the step-back on down, which is what frees it.
 */
export function stickMoveFor(g: StickGesture, r: StickRead): { move: StickMove; side: 'left' | 'right' | null } | null {
  const hand = r.hand ?? 'Right';
  const toward: 'left' | 'right' = hand === 'Right' ? 'right' : 'left';
  const away: 'left' | 'right' = hand === 'Right' ? 'left' : 'right';
  const escape = !!r.escape;
  switch (g.kind) {
    case 'flick': {
      // mirror x into the ball-right frame, then read the eight ways there
      const tx = hand === 'Right' ? g.x : -g.x;
      const d8 = dir8Of(tx, g.y, g.diagMin ?? DIAG_MIN);   // lane/flick-slices: the slices the flick was read with (mirroring keeps them)
      if (d8 === 'right') return { move: 'hesi', side: null };
      if (d8 === 'left') return { move: 'between_legs', side: away };
      if (d8 === 'upleft') return { move: escape ? 'momentum_cross' : 'crossover', side: away };
      if (d8 === 'up') return { move: 'in_and_out', side: toward };
      if (d8 === 'downleft') return { move: escape ? 'momentum_btb' : r.speed01 < SLIDE_MAX_SPEED01 && !(r.crowded ?? r.pressured) ? 'btb_slide' : 'behind_back', side: away };   // H2: set, with room = the slide
      if (d8 === 'down') return { move: escape ? 'snatchback' : 'stepback', side: away };
      if (d8 === 'upright') return { move: 'size_up', side: toward };
      // down-toward (F2, H-02 "never a dead stick"): the step-back to the ball side — R2 makes it the snatchback
      return { move: escape ? 'snatchback' : 'stepback', side: toward };
    }
    case 'hold': return null;   // a parked stick is PAUSIN' (the mode freezes the dribble on it)
    case 'sweep': return { move: escape ? 'steezo_roll' : 'spin', side: g.sign > 0 ? 'right' : 'left' };
    case 'release': return null;
  }
}
/** The size-up cycle: each up-diagonal flick pulls the next animation from the package (2K: "flick repeatedly for
 *  size-ups"), no travel — the yoyo, the in-and-out, the between-the-legs, then round again. */
export const SIZE_UP_CYCLE = ['bball_yoyo', 'bball_in_and_out_{side}', 'bball_between_legs_{side}'] as const;
/**
 * The size-up cycle, GATED (Phase 4): yoyo (52) / in-and-out (40) / between-the-legs (45) are three rated moves, and a
 * baseline handle (50) owns two of them. The cycle skips what you do not own, so the handle LOOKS different before it
 * does anything different — the Iverson / Steezo read is mostly silhouette. A handle that owns none of it still gets
 * the in-and-out: a size-up that plays nothing is a dead input, and the in-and-out is the cheapest thing in the cycle.
 */
const SIZE_UP_MOVE = ['yoyo', 'in_and_out', 'between_legs'] as const;
export function sizeUpClipFor(n: number, side: 'left' | 'right', handle: number): string {
  const owned = SIZE_UP_CYCLE.map((c, i) => ({ c, i })).filter(({ i }) => hasMove(SIZE_UP_MOVE[i], handle));
  const pool = owned.length ? owned : [{ c: SIZE_UP_CYCLE[1], i: 1 }];
  return pool[n % pool.length].c.replace('{side}', side);
}
export function sizeUpClip(n: number, side: 'left' | 'right'): string {
  return SIZE_UP_CYCLE[((n % SIZE_UP_CYCLE.length) + SIZE_UP_CYCLE.length) % SIZE_UP_CYCLE.length].replace('{side}', side);
}
/** A step-back dribble opens this window: a squeeze inside it is the STEP-BACK jumper whatever the left stick says. */
export const STEPBACK_WINDOW_SEC = 0.6;

/** PAUSIN' (the 2K21 park spin dunk — owner: "a spin move dunk that kinda defies logic and physics"): the sweep (the spin)
 *  thrown with the turbo, inside dunk range, at pace, becomes the takeoff itself — no gather, the body spins THROUGH the
 *  rise into the flush, and a body in the lane makes it a contact dunk. Off the turbo or out of range it is the roll. */
export const PAUSIN = { range: 4.2, minSpeed: 2.2, minTurbo: 0.08 } as const;
export function pausinWanted(r: { sprint: boolean; dist: number; speed: number; turbo01: number }): boolean {
  return r.sprint && r.turbo01 >= PAUSIN.minTurbo && r.dist <= PAUSIN.range && r.speed >= PAUSIN.minSpeed;
}

/** H1 H-02: the HandleSystem name of a stick move ('snatchback' is 'snatch_back'; size-up has no rating and is free). */
const STICK_TO_HANDLE: Partial<Record<StickMove, HandleMove>> = {
  momentum_cross: 'momentum_cross', momentum_btb: 'momentum_btb', crossover: 'crossover', hesi: 'hesi', in_and_out: 'in_and_out',
  between_legs: 'between_legs', behind_back: 'behind_back', steezo_roll: 'steezo_roll', stepback: 'stepback', snatchback: 'snatch_back', spin: 'spin',
  btb_slide: 'behind_back',   // H2: the slide IS a behind-the-back to the gate and the chain (its body is the mode's)
};
// (the slide is not a fallback target: a refused move falls back to the plain behind-the-back, never to the slide)
const HANDLE_TO_STICK: Partial<Record<HandleMove, StickMove>> = Object.fromEntries(Object.entries(STICK_TO_HANDLE).filter(([k]) => k !== 'btb_slide').map(([k, v]) => [v, k])) as Partial<Record<HandleMove, StickMove>>;
/** H-02: the stick move the handle actually owns — the gesture's own move, or its fallback (never a dead stick). The stick
 *  spin is ungated (H-21). `need` is the rating of the move asked for, for the refuse chip. */
export function ownedStickMove(move: StickMove, handle: number): { move: StickMove; locked: boolean; need: number } {
  const hm = STICK_TO_HANDLE[move];
  if (!hm || move === 'spin' || hasMove(hm, handle)) return { move, locked: false, need: hm ? MOVE_HANDLE[hm] : 0 };
  const fb = fallbackMove(hm, handle);
  return { move: HANDLE_TO_STICK[fb] ?? 'crossover', locked: true, need: MOVE_HANDLE[hm] };
}
