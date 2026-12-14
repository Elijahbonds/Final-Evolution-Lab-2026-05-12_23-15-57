// humanAttacker — P2 on the ball in a Side by Side 1v1 (lane/hoops-online, 2026-12-08).
//
// The 1v1 gives the hero ("me") the whole offence — the meter, the moves, the dunks — and the rival's offence is AttackerBrain, a
// script that decides a planar wish, its crossovers, the gather (the block cue) and the shot. Its decision is pluggable
// (AttackerDelegate: hoops-p03's move kit is one), and everything the mode does with it — the body, the dribble, the clips, the poke
// window, the gather, the shot's odds (rivalShotPct against the contest), the dunk — reads that decision. So P2's offence is a
// DELEGATE that reads P2's buttons instead of deciding: the mode, the defence P1 plays against it and the odds stay as they are.
//
//   stick         the drive, camera-relative like P1's (the mode hands `toWorld`), at the rival's drive speed; turbo (R2 / Shift)
//                 at his blow-by speed
//   B (Circle)    a crossover, ball to the other hand — the poke window opens for the defender exactly as on the AI's crossover
//   X (Square)    the shot: pressed, he GATHERS (GATHER_SEC, the block cue) and releases — inside LAYUP_RANGE a layup, a DUNK with
//                 the turbo held; outside it a pull-up jumper
//   the clock     no shot by HUMAN_SHOT_CLOCK_SEC and he pulls up from where he stands (the AI's SHOT_CLOCK_SEC rule, longer)
//
// assumption: P2 has no shot meter (the hero's is drawn and judged for "me" only); his make odds are the rival's (rivalShotPct and the
// contest P1 puts on it). Flagged in the lane report: an even game for two friends, not the same skill test on both sides.
// Pure: no Babylon scene, no DOM.
import { Vector3 } from '@babylonjs/core';
import {
  type AttackDecision, type AttackerBrain, type AttackerDelegate,
  BLOWBY_SPEED, CHECK_HOLD_SEC, CROSSOVER_EXPOSED_FROM, CROSSOVER_EXPOSED_TO, EXPOSURE_LATERAL_SPEED, GATHER_SEC, LAYUP_RANGE,
  LAYUP_STRIDE_SPEED, RIVAL_DRIVE_SPEED, SIDESTEP_SEC, bodySide,
} from '@/lib/babylon/core/BasketballCore';
import type { Intent } from '@/lib/babylon/core/PlayerSlot';
import { RemoteButtons } from '@/lib/net/remoteOffence';
import { feel } from '@/lib/feel-panel/feel';

/** lane/hoops-online knob `hoops.sbsShotClockSec`: P2 with the ball this long pulls up wherever he is. New number (the AI's is 6 s). */
export const HUMAN_SHOT_CLOCK_SEC = 12;
/** The stick under this is no push (the check holds until P2 moves or shoots). */
const STICK_DEAD = 0.18;

export class HumanAttacker implements AttackerDelegate {
  private buttons = new RemoteButtons();
  private crossPrev = false;
  private crossSec = Infinity;
  private crossIsLive = false;
  private gatherSec = 0;
  private pending: 'layup' | 'jumper' | 'dunk' | null = null;
  private hand: 'left' | 'right' = 'right';
  /** The mode's live read of P2's intent and the camera's stick → world mapping (P2 shares P1's screen). */
  constructor(private intent: () => Intent, private toWorld: (moveX: number, moveY: number) => { x: number; z: number }) {}

  reset(b: AttackerBrain): void {
    b.t = 0; b.phase = 'check'; b.containedSec = 0;
    this.buttons.reset(); this.crossPrev = false; this.crossSec = Infinity; this.crossIsLive = false;
    this.gatherSec = 0; this.pending = null;
  }
  /** A whiffed reach opens the lane for the AI; a human decides for himself. */
  blowBy(): void { /* P2 drives where he drives */ }
  noteStolen(): void { /* the AI's caution; a human learns on his own */ }

  decide(b: AttackerBrain, dt: number, self: Vector3, defender: Vector3, hoop: Vector3): AttackDecision {
    b.t += dt;
    const zero = new Vector3(0, 0, 0);
    const it = this.intent();
    const press = this.buttons.read(it);
    if (b.phase === 'released') return { wish: zero, phase: 'released', contained: false, exposure: 0, step: false, crossover: null, shot: null };
    const toRim = new Vector3(hoop.x - self.x, 0, hoop.z - self.z);
    const dist = toRim.length();
    const dir = dist > 1e-4 ? toRim.scale(1 / dist) : new Vector3(0, 0, -1);
    const perp = new Vector3(-dir.z, 0, dir.x);
    const dv = new Vector3(defender.x - self.x, 0, defender.z - self.z);
    const dDist = dv.length();
    const inLane = dDist < 1.5 && Vector3.Dot(dv, dir) > 0 && Vector3.Dot(dv, dir) / Math.max(dDist, 1e-4) > 0.45;
    if (inLane) b.containedSec += dt; else b.containedSec = Math.max(0, b.containedSec - dt * 0.5);

    if (b.phase === 'gather') {
      this.gatherSec += dt;
      const stride = (this.pending === 'layup' || this.pending === 'dunk') && dist > 0.9 ? dir.scale(LAYUP_STRIDE_SPEED) : zero;
      if (this.gatherSec >= GATHER_SEC) { b.phase = 'released'; return { wish: zero, phase: 'released', contained: false, exposure: 0, step: false, crossover: null, shot: this.pending }; }
      return { wish: stride, phase: 'gather', contained: false, exposure: 0, step: false, crossover: null, shot: null, shotPlan: this.pending };
    }

    const turbo = !!(it.turbo || it.sprint);
    const mag = Math.hypot(it.moveX, it.moveY);
    // the check: the ball is his once he moves or shoots, and never before the AI's own check (no instant re-steal after a turnover)
    if (b.phase === 'check') {
      if (b.t < CHECK_HOLD_SEC || (mag < STICK_DEAD && !press.shot)) return { wish: zero, phase: 'check', contained: inLane, exposure: 0, step: false, crossover: null, shot: null };
      b.phase = 'drive';
    }

    // the shot: pressed, or the clock ran out
    if (press.shot || b.t >= feel('hoops.sbsShotClockSec', HUMAN_SHOT_CLOCK_SEC)) {
      this.pending = dist < LAYUP_RANGE ? (turbo && !inLane ? 'dunk' : 'layup') : 'jumper';
      b.phase = 'gather'; this.gatherSec = 0;
      return { wish: zero, phase: 'gather', contained: inLane, exposure: 0, step: false, crossover: null, shot: null, shotPlan: this.pending };
    }

    // the crossover: B (Circle) pressed — the ball to the other hand, exposed while it crosses (the AI's window, the same read)
    const cross = !!it.screen || !!it.takeCharge;
    let crossover: 'left' | 'right' | null = null;
    if (cross && !this.crossPrev && this.crossSec > SIDESTEP_SEC * 0.5) {
      this.hand = this.hand === 'right' ? 'left' : 'right';
      crossover = bodySide(dir, perp.scale(this.hand === 'right' ? 1 : -1));
      this.crossSec = 0; this.crossIsLive = true;
    }
    this.crossPrev = cross;
    this.crossSec += dt;

    const w = this.toWorld(it.moveX, it.moveY);
    const wl = Math.hypot(w.x, w.z);
    const speed = turbo ? BLOWBY_SPEED : RIVAL_DRIVE_SPEED;
    const wish = wl > STICK_DEAD ? new Vector3(w.x / Math.max(1, wl), 0, w.z / Math.max(1, wl)).scale(speed) : zero;
    const lateral = Math.abs(Vector3.Dot(wish, perp));
    const crossing = this.crossIsLive && this.crossSec >= CROSSOVER_EXPOSED_FROM && this.crossSec <= CROSSOVER_EXPOSED_TO;
    if (this.crossSec > CROSSOVER_EXPOSED_TO) this.crossIsLive = false;
    const exposure = crossing ? 1 : Math.min(1, lateral / EXPOSURE_LATERAL_SPEED) * 0.6;
    b.phase = turbo && wl > STICK_DEAD ? 'blowby' : inLane ? 'sidestep' : 'drive';
    return { wish, phase: b.phase, contained: inLane, exposure, step: !!crossover, crossover, shot: null };
  }
}
