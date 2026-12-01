// BallHandling — Mode 1 Phase 3: dribble state machine, pass system, and
// animation-synced shot release. Pure logic (headless-testable); modes wire
// it to clips, BallSim, and HUD.
//
//   DribbleStateMachine — idle / speed / crossover / protect, chosen from
//     speed + defender proximity each frame. Maps states to clips so the
//     blend tree reads the dribble, not just "run vs idle".
//   PassSystem — target-lock assist (stick aim snaps to the best teammate
//     in the cone) + chest-vs-bounce selection (a defender in the lane
//     corridor forces the bounce pass) + a real ball flight (PassFlight)
//     instead of teleporting possession.
//   ShotReleaseSync — paces the jumpshot clip so its contact frame lands
//     exactly on the meter's green center: what you SEE is what you TIME.

import { Vector3 } from '@babylonjs/core';
// HOOPS-SOUND (phase 11a, 2026-11-12): PassFlight's catch
import { SoundKit } from '../audio/SoundKit';
import { PASS_CATCH_SOUND_ON, PASS_CATCH_VOL } from '../audio/dribbleSound';
import { feel } from '../../feel-panel/feel';

// ── Dribble state machine ──────────────────────────────────────────────────
export type DribbleState = 'idle' | 'speed' | 'crossover' | 'protect';

export interface DribbleStateInput {
  speed01: number;
  crossover: boolean;
  /** Distance to nearest live defender (Infinity when none). */
  nearestDefender: number;
}

/** Protect range: tight defender + slow/stationary handler = back-down. */
export const PROTECT_RANGE = 1.4;
const SPEED_ENTER = 0.15;
const CROSSOVER_HOLD_SEC = 0.45;

export class DribbleStateMachine {
  state: DribbleState = 'idle';
  private crossoverLeft = 0;

  update(dt: number, i: DribbleStateInput): DribbleState {
    this.crossoverLeft = Math.max(0, this.crossoverLeft - dt);
    if (i.crossover) {
      this.state = 'crossover';
      this.crossoverLeft = CROSSOVER_HOLD_SEC;
    } else if (this.state === 'crossover' && this.crossoverLeft > 0) {
      // hold the crossover state until the burst reads
    } else if (i.speed01 > SPEED_ENTER) {
      this.state = 'speed';
    } else if (i.nearestDefender < PROTECT_RANGE) {
      this.state = 'protect';
    } else {
      this.state = 'idle';
    }
    return this.state;
  }
}

/** Clip for each state — registry names (resolver-backed, always real). */
export const DRIBBLE_CLIP: Record<DribbleState, string> = {
  idle: 'idle_stand',
  speed: 'bball_dribble_run',
  crossover: 'football_juke_left',   // hard lateral plant reads as the shake
  protect: 'bball_defend_stance',    // low, wide, ball shielded
};

// ── Passing ────────────────────────────────────────────────────────────────
export type PassType = 'chest' | 'bounce' | 'lob';

/** A lob is only on when the target is cutting to the rim: this close, moving toward it. */
export const LOB_RIM_RADIUS = 3.4;
export const LOB_MIN_CUT_SPEED = 1.2;

export interface PassContext { rim?: Vector3; targetVel?: Vector3 }

/** Assist cone half-angle for stick-aimed target lock. */
export const PASS_LOCK_CONE_RAD = (40 * Math.PI) / 180;

export interface PassTarget { id: string; pos: Vector3 }

/**
 * Target-lock assist: given the stick aim direction, pick the teammate
 * inside the cone closest to the aim line. No aim (or nobody in the cone)
 * falls back to the most-open teammate (max distance to nearest defender).
 * Returns null with no teammates.
 */
export function lockTarget(
  passer: Vector3, aimX: number, aimY: number,
  teammates: PassTarget[], defenders: Vector3[],
): PassTarget | null {
  if (!teammates.length) return null;
  const aimMag = Math.hypot(aimX, aimY);
  if (aimMag > 0.3) {
    const aim = new Vector3(aimX, 0, -aimY).normalize();
    let best: PassTarget | null = null;
    let bestScore = -Infinity;
    for (const tm of teammates) {
      const to = tm.pos.subtract(passer); to.y = 0;
      const dist = to.length();
      if (dist < 0.5) continue;
      const dir = to.normalize();
      const angle = Math.acos(Math.max(-1, Math.min(1, Vector3.Dot(dir, aim))));
      if (angle > PASS_LOCK_CONE_RAD) continue;
      // prefer tight alignment, mild preference for nearer targets
      const score = -angle * 2 - dist * 0.05;
      if (score > bestScore) { bestScore = score; best = tm; }
    }
    if (best) return best;
  }
  // Fallback: most open (largest nearest-defender distance).
  let open: PassTarget | null = null;
  let openD = -Infinity;
  for (const tm of teammates) {
    const d = defenders.length
      ? Math.min(...defenders.map((f) => Vector3.Distance(f, tm.pos)))
      : Infinity;
    if (d > openD) { openD = d; open = tm; }
  }
  return open;
}

/** A defender standing in the pass lane corridor forces the bounce pass. */
export function choosePassType(passer: Vector3, target: Vector3, defenders: Vector3[], ctx: PassContext = {}): PassType {
  const lane = target.subtract(passer); lane.y = 0;
  const len = lane.length();
  if (len < 0.001) return 'chest';
  const dir = lane.normalize();
  let corridorBlocked = false;
  for (const d of defenders) {
    const rel = d.subtract(passer); rel.y = 0;
    const along = Vector3.Dot(rel, dir);
    if (along < 0.3 || along > len - 0.3) continue;      // behind passer / past target
    const lateral = rel.subtract(dir.scale(along)).length();
    if (lateral < 0.7) { corridorBlocked = true; break; }  // in the corridor
  }
  // THE ALLEY-OOP (3v3 D7, 2026-09-03): a teammate cutting hard to the rim,
  // inside the restricted circle's reach, gets the ball above the iron — a lob
  // goes over a corridor defender, which is exactly when a chest pass cannot.
  if (ctx.rim && ctx.targetVel) {
    const toRim = ctx.rim.subtract(target); toRim.y = 0;
    const near = toRim.length() <= LOB_RIM_RADIUS;
    const cutting = toRim.length() > 0.01 && Vector3.Dot(ctx.targetVel, toRim.normalize()) >= LOB_MIN_CUT_SPEED;
    if (near && cutting) return 'lob';
  }
  return corridorBlocked ? 'bounce' : 'chest';
}

/** Base ball speed per pass type, m/s before a speed multiplier (the sling, HOOPS KINETIC 3v3) — the same numbers
 *  PassFlight.start already used inline; named here so leadPoint can solve against the real flight speed instead
 *  of guessing one. */
export const PASS_SPEED: Record<PassType, number> = { chest: 14, lob: 9, bounce: 10 };

/**
 * HOOPS-10PHASE-2 phase 6: lead a moving target. Thrown AT a cutter's current spot, the ball arrives behind him —
 * he has to break stride or reach back for it. A real pass leads the runner: aim where he WILL be when the ball
 * gets there. The catch is that "when it gets there" depends on the distance, which depends on the lead point —
 * circular, so this iterates the flight-time equation (duration = distance / speed) a few times against the
 * predicted position; it converges to sub-centimetre on a court in 3 passes. A standing target (targetVel ≈ 0)
 * converges to itself on the first pass, so this is a strict superset of "no lead" rather than a separate mode.
 */
export function leadPoint(from: Vector3, targetPos: Vector3, targetVel: Vector3, passSpeed: number): Vector3 {
  let lead = targetPos.clone();
  for (let i = 0; i < 3; i++) {
    const dist = Vector3.Distance(from, lead);
    const t = passSpeed > 0 ? dist / passSpeed : 0;
    lead = targetPos.add(targetVel.scale(t));
  }
  return lead;
}

/** Real pass flight — chest is flat and fast, bounce dips to the floor at
 *  the midpoint and skips up. step() returns true on arrival (catch). */
export class PassFlight {
  active = false;
  private from = new Vector3(); private to = new Vector3();
  private t = 0; private duration = 0.3; private type: PassType = 'chest';
  private aim = new Vector3(); private live: Vector3 | null = null;   // hoops-p05b: the aim as thrown, and the receiver's live catch point
  /** hoops-calls (owner 2026-12-01, hoops/passVariants): which pass this is — today's auto pass, or a lob / bounce the player chose.
   *  Every start without options is 'auto', so a pass the mode throws for anyone else never carries a chosen pass's rules. */
  variant: 'auto' | 'lobPass' | 'bouncePass' = 'auto';
  private apexM: number | null = null;
  /** How far through its flight the ball is (0 at the throw, 1 at the catch). */
  get progress01(): number { return this.t; }

  start(from: Vector3, to: Vector3, type: PassType, speedMult = 1, opts?: { variant?: 'auto' | 'lobPass' | 'bouncePass'; apexM?: number }): void {   // HOOPS KINETIC 3v3: a SLING-PASS flies faster
    this.from.copyFrom(from); this.to.copyFrom(to); this.aim.copyFrom(to); this.live = null;
    this.type = type;
    this.variant = opts?.variant ?? 'auto';
    this.apexM = opts?.apexM !== undefined && Number.isFinite(opts.apexM) ? opts.apexM : null;
    const dist = Vector3.Distance(from, to);
    this.duration = Math.max(0.14, dist / (PASS_SPEED[type] * speedMult));
    this.t = 0;
    this.active = true;
  }

  /**
   * hoops-p05b: THE PASS ARRIVES IN THE HANDS. The flight flew to the point it was aimed at on the throw (the receiver led at the ball's
   * speed), and the catch was given wherever the receiver really was when it got there: a receiver who did not run the lead's line caught
   * a ball up to 1.5 m from his palms (3v3 seed 7, the hero's pass to mate1: palms 1.14 / 1.48 m off the ball on the catch frame), drawn
   * into the hand in one frame (1.67 m). Called each frame of the flight with the receiver's catch point, the flight's end eases from
   * the thrown aim onto it (smoothstep in the flight's own progress: none at the throw, all of it at the catch), so the ball's path
   * bends smoothly and lands on him. The flight's time is the throw's (catch timing unchanged). Not called (or null): the flight as it was.
   */
  homeTo(live: Vector3 | null): void {
    if (!this.active || !live) return;
    (this.live ??= new Vector3()).copyFrom(live);
  }

  step(dt: number, ball: Vector3): boolean {
    if (!this.active) return true;
    this.t = Math.min(1, this.t + dt / this.duration);
    const k = this.t;
    if (this.live) { const s = k * k * (3 - 2 * k); this.to.set(this.aim.x + (this.live.x - this.aim.x) * s, this.aim.y + (this.live.y - this.aim.y) * s, this.aim.z + (this.live.z - this.aim.z) * s); }
    ball.x = this.from.x + (this.to.x - this.from.x) * k;
    ball.z = this.from.z + (this.to.z - this.from.z) * k;
    if (this.type === 'chest') {
      ball.y = this.from.y + (this.to.y - this.from.y) * k + Math.sin(k * Math.PI) * 0.15;
    } else if (this.type === 'lob' && this.apexM !== null) {
      // hoops-calls: the LOB PASS the player chose — over the hands in its middle, down into the catcher's (hoops/passVariants)
      ball.y = this.from.y + (this.to.y - this.from.y) * k + Math.sin(k * Math.PI) * this.apexM;
    } else if (this.type === 'lob') {
      // up and over: arrives ABOVE the catcher's reach so the finish is a dunk
      ball.y = this.from.y + (this.to.y + 1.3 - this.from.y) * k + Math.sin(k * Math.PI) * 1.4;
    } else {
      // down to the floor by k=0.5, skip back up to chest height by k=1
      if (k < 0.5) {
        const u = k * 2;
        ball.y = this.from.y + (0.05 - this.from.y) * u;
      } else {
        const u = (k - 0.5) * 2;
        ball.y = 0.05 + (this.to.y - 0.05) * u;
      }
    }
    // HOOPS-SOUND (phase 11a, 2026-11-12): every pass that arrives is heard in the hands (the 3v3 pass played the menu's click,
    // ThreeVThreeMode's uiTick at the throw, and nothing at the catch). A bounce pass's floor hit is the ball watcher's (anim/ballCarry.ts).
    // Knob hoops.passCatchSoundOn (0: no catch sound, as before).
    if (this.t >= 1) { this.active = false; catchSound(); return true; }
    return false;
  }
}

/** HOOPS-SOUND (phase 11a): the catch. */
function catchSound(): void {
  if (feel('hoops.passCatchSoundOn', PASS_CATCH_SOUND_ON) < 0.5) return;
  SoundKit.play('catch', { volume: feel('hoops.passCatchVol', PASS_CATCH_VOL), tag: 'pass' });
}

// ── Animation-synced shot release ──────────────────────────────────────────
/** Fraction of the jumpshot clip where the ball visually leaves the hand. */
export const RELEASE_FRAME_01 = 0.45;

/**
 * Pace the jumpshot clip so the visual release frame lands exactly on the
 * meter's green center. Returns the speedRatio to play the clip at.
 *   clipTimeToRelease = RELEASE_FRAME_01 * clipDurationSec / speedRatio
 *   meterTimeToGreen  = greenCenter * meterDurationSec
 * Solve so they're equal: speedRatio = RELEASE_FRAME_01 * clip / (green * meter).
 */
export function syncedShotSpeed(
  clipDurationSec: number, meterDurationSec: number, greenCenter01: number, releaseFrame01: number = RELEASE_FRAME_01,
): number {
  const target = greenCenter01 * meterDurationSec;
  if (target <= 0 || clipDurationSec <= 0) return 1;
  return (releaseFrame01 * clipDurationSec) / target;
}
