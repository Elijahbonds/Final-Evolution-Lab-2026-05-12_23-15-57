/**
 * Dodge, the Storm dash, and the homing dash to the lock (plan A2: "Storm dash and the homing dash to the lock";
 * "dodge i-frames from EvadeMoves, perfect dodge from DodgeRead").
 *
 *   tap, unlocked → the Storm dash. A1 moves the body (it is a movement verb); A2 grants its short i-frames and
 *                   charges the stamina. Offence: short, cheap, cancels.
 *   tap, locked   → the ROLL (EvadeMoves): further, longer i-frames that end before the roll does, a cooldown. A2
 *                   drives the body through `impulse` for the roll's length. Defence: a commitment.
 *   double tap, locked → the HOMING DASH to the lock (StormCombat's chakra dash): it closes at 12.5 m/s and stops
 *                   at 1.5 m, so the string that follows starts in reach.
 * A dodge needs its whole stamina cost (an empty bar cannot dodge). A dodge started inside DodgeRead's window before
 * an incoming strike is PERFECT: a riposte window and a slow-mo beat (NeoCombatCore's latch, so it cannot chain).
 */

import { dodgeReward } from '@/lib/babylon/core/DodgeRead';
import { SLOWMO } from '@/lib/babylon/core/NeoCombatCore';
import { feel } from '@/lib/feel-panel/feel';
import type { ActorId, AdventureActor, AdventureBus, AdventureWorld } from '../contracts';
import { requestPlanarVel } from './damage';
import type { FightState } from './fightState';
import { spendStaminaAll } from './stamina';
import { DODGE, STAMINA } from './tuning';

export type DodgeKind = 'dash' | 'roll';

// ── lane/fight-moves (2026-12-28): FIVE DODGES IN PLACE OF ONE ────────────────────────────────────────────────────────────────────────────
/** Knob `combat.dodgeFormsV1`: 1 = a locked dodge takes the shape its direction asks for (below); 0 = one roll for every way, as before. */
export const DODGE_FORMS_V1 = 1;   // on: owner 2026-12-28 (docs/OWNER-DECISIONS.md)
export const dodgeFormsOn = (): boolean => feel('combat.dodgeFormsV1', DODGE_FORMS_V1) >= 0.5;
export type DodgeForm = 'roll' | 'stepLeft' | 'stepRight' | 'backstep' | 'airTuck';
/**
 * [TUNE] One row a dodge: how long it holds the body, how long it protects (from the press), when the next may start, and the speed it
 * leaves at and arrives at (m/s, a straight line between; the body keeps the last one, where the old roll stopped dead).
 * Way = (from + to) / 2 x sec: the roll 3.1 m (as before), a sidestep 2.5 m (TUNED from 1.95: the short one left the player in reach), the backstep 2.0 m.
 * Protection ends while the body is still down or still leaving: the roll's while the back is on the floor (its clip at 0.26 s), a step's
 * before the lead foot has settled. A shorter dodge protects for less and is ready again sooner; every one costs the same stamina.
 */
export const DODGE_FORMS: Readonly<Record<DodgeForm, { clip: string; clipSec: number; sec: number; iframeSec: number; cooldownSec: number; from: number; to: number }>> = {
  roll: { clip: 'karate_shoulder_roll', clipSec: 0.6, sec: DODGE.rollSec, iframeSec: DODGE.rollIframeSec, cooldownSec: DODGE.rollCooldownSec, from: 9, to: 5.8 },
  stepLeft: { clip: 'karate_side_step_left', clipSec: 0.36, sec: 0.3, iframeSec: 0.18, cooldownSec: 0.55, from: 12.5, to: 4 },
  stepRight: { clip: 'karate_side_step_right', clipSec: 0.36, sec: 0.3, iframeSec: 0.18, cooldownSec: 0.55, from: 12.5, to: 4 },
  backstep: { clip: 'karate_back_step', clipSec: 0.42, sec: 0.34, iframeSec: 0.2, cooldownSec: 0.55, from: 9.5, to: 2.5 },
  airTuck: { clip: 'karate_air_tuck', clipSec: 0.46, sec: DODGE.rollSec, iframeSec: DODGE.rollIframeSec, cooldownSec: DODGE.rollCooldownSec, from: DODGE.rollSpeed, to: DODGE.rollSpeed },
};
/** A stick within this of straight sideways is the sidestep (rad either side of 90 degrees). */
export const SIDE_HALF_RAD = 0.56;
/** Which dodge a press is: no stick = the backstep (eyes on the foe); the stick sideways = the sidestep; any other way = the roll that way;
 *  off the ground = the tuck. `rel` is the way against the facing (rad, + = the body's right). */
export function dodgeFormFor(rel: number, hasStick: boolean, grounded: boolean): DodgeForm {
  if (!grounded) return 'airTuck';
  if (!hasStick) return 'backstep';
  return Math.abs(Math.abs(rel) - Math.PI / 2) <= SIDE_HALF_RAD ? (rel > 0 ? 'stepRight' : 'stepLeft') : 'roll';
}
const forms = new WeakMap<AdventureActor, DodgeForm>();
/** The dodge a body is in (or was last in), or null: the old roll. */
export const dodgeFormOf = (a: AdventureActor): DodgeForm | null => forms.get(a) ?? null;

/**
 * [TUNE] The shipped roll's push (m/s, a straight line from the first to the second over DODGE.rollSec). It was 7.4 all the way and then 0 in one
 * frame: the body stopped dead. Now it leaves faster and arrives slower, and the run takes over from there (it brakes at 16 m/s²). Same time, same
 * protection, and with no stick held the whole way, coast included, is within 15 cm of what it was (dash.test.ts).
 */
export const ROLL_PUSH = { from: 8.8, to: 3.6 } as const;

export interface DodgeResult { ok: boolean; perfect: boolean; reason?: 'stamina' | 'cooldown' | 'stunned' }

/**
 * Start a dodge. `dirX/dirZ` is the world direction (the stick; zero = backwards from facing, the souls backstep).
 * Emits the perfect dodge's slow-mo as `time:scale` (the host owns the clock).
 */
export function startDodge(actor: AdventureActor, fs: FightState, kind: DodgeKind, dirX: number, dirZ: number,
  bus: AdventureBus): DodgeResult {
  if (actor.stunSec > 0 || actor.stats.hp.cur <= 0) return { ok: false, perfect: false, reason: 'stunned' };
  if (kind === 'roll' && (fs.rollCooldownSec > 0 || fs.rollSec > 0)) return { ok: false, perfect: false, reason: 'cooldown' };
  if (!spendStaminaAll(actor, fs, STAMINA.dodge)) return { ok: false, perfect: false, reason: 'stamina' };
  const hasStick = Math.hypot(dirX, dirZ) > 0.2, rel = Math.atan2(dirX, dirZ) - actor.facingYaw;
  const form = kind === 'roll' && dodgeFormsOn() ? dodgeFormFor(Math.atan2(Math.sin(rel), Math.cos(rel)), hasStick, actor.grounded) : null;
  const iframes = form ? DODGE_FORMS[form].iframeSec : kind === 'roll' ? DODGE.rollIframeSec : DODGE.dashIframeSec;
  actor.iframeSec = Math.max(actor.iframeSec, iframes);
  fs.iframeCause = 'dodge';
  fs.move = null;            // a dodge cancels the swing (the dash is a cancel: StormCombat)
  fs.homingSec = 0;
  fs.dashSec = 0;
  if (kind === 'dash' && actor.grounded && actor.state === 'ground') {
    // The Storm dash moves the body (A4: A1 has no ground dash of its own, so the burst is driven here through the
    // impulse while moveLockSec holds A1's steering — the same path as the roll). It never brakes a run.
    const l = Math.hypot(dirX, dirZ);
    if (l > 0.2) { fs.dashDirX = dirX / l; fs.dashDirZ = dirZ / l; }
    else { fs.dashDirX = Math.sin(actor.facingYaw); fs.dashDirZ = Math.cos(actor.facingYaw); }
    fs.dashSpeed = Math.max(DODGE.dashSpeed, Math.hypot(actor.vel.x, actor.vel.z));
    fs.dashSec = DODGE.dashSec;
    fs.moveLockSec = Math.max(fs.moveLockSec, DODGE.dashSec);
  }
  if (kind === 'roll') {
    const l = Math.hypot(dirX, dirZ);
    if (l > 0.2) { fs.rollDirX = dirX / l; fs.rollDirZ = dirZ / l; }
    else { fs.rollDirX = -Math.sin(actor.facingYaw); fs.rollDirZ = -Math.cos(actor.facingYaw); }
    fs.rollSec = DODGE.rollSec;
    fs.rollCooldownSec = DODGE.rollCooldownSec;
    fs.moveLockSec = Math.max(fs.moveLockSec, DODGE.rollSec);
    forms.delete(actor);
    if (form) {
      forms.set(actor, form);
      const f = DODGE_FORMS[form];
      fs.rollSec = f.sec; fs.rollCooldownSec = f.cooldownSec; fs.moveLockSec = f.sec;
    }
  }
  const reward = dodgeReward(Number.isFinite(fs.incomingSec) ? fs.incomingSec : null);
  if (reward.perfect) {
    fs.perfectDodges++;
    fs.counterSec = Math.max(fs.counterSec, reward.counterSec);
    if (fs.slowMo.fire('perfectDodge')) {
      bus.emit('time:scale', { byId: actor.id, world: SLOWMO.scale, self: 1, sec: reward.slowMoSec });
    }
  }
  return { ok: true, perfect: reward.perfect };
}

/** Start the homing dash to the lock. Refused without a target or while stunned. Costs a dodge's stamina. */
export function startHoming(actor: AdventureActor, fs: FightState, targetId: ActorId | null): boolean {
  if (!targetId || actor.stunSec > 0 || actor.stats.hp.cur <= 0) return false;
  // The double tap's first tap already paid for a dash; the homing burst is the same press continued.
  fs.rollSec = 0;
  fs.dashSec = 0;
  fs.homingSec = DODGE.homingMaxSec;
  fs.homingTarget = targetId;
  fs.moveLockSec = Math.max(fs.moveLockSec, DODGE.homingMaxSec);
  return true;
}

/**
 * Drive the body for the roll or the homing dash this step (through `impulse`). Returns 'arrived' on the step the
 * homing dash reaches its stop distance, 'expired' when it ran out first, else null.
 */
export function stepDodgeMotion(actor: AdventureActor, fs: FightState, world: AdventureWorld, dt: number): 'arrived' | 'expired' | null {
  if (fs.dashSec > 0) {
    fs.dashSec = Math.max(0, fs.dashSec - dt);
    // the burst holds its speed to the end; A1 then runs on from it (the run keeps what the dash gave)
    requestPlanarVel(actor, fs.dashDirX * fs.dashSpeed, fs.dashDirZ * fs.dashSpeed);
    return null;
  }
  if (fs.rollSec > 0) {
    fs.rollSec = Math.max(0, fs.rollSec - dt);
    const form = forms.get(actor), f = form ? DODGE_FORMS[form] : null;
    const p = f ?? ROLL_PUSH, v = p.to + (p.from - p.to) * (fs.rollSec / (f ? f.sec : DODGE.rollSec));   // it hands its last speed on to the run
    requestPlanarVel(actor, fs.rollDirX * v, fs.rollDirZ * v);
    return null;
  }
  if (fs.homingSec > 0) {
    const t = fs.homingTarget ? world.actors.get(fs.homingTarget) : undefined;
    fs.homingSec = Math.max(0, fs.homingSec - dt);
    if (!t || t.stats.hp.cur <= 0) { fs.homingSec = 0; fs.moveLockSec = 0; requestPlanarVel(actor, 0, 0); return 'expired'; }
    const dx = t.pos.x - actor.pos.x, dz = t.pos.z - actor.pos.z;
    const d = Math.hypot(dx, dz);
    const stop = DODGE.homingStopM + t.radius * 0.5;
    if (d <= stop) {
      fs.homingSec = 0; fs.moveLockSec = 0;
      requestPlanarVel(actor, 0, 0);
      return 'arrived';
    }
    // Never overshoot the stop distance in one step.
    const v = Math.min(DODGE.homingSpeed, (d - stop) / Math.max(dt, 1e-3));
    requestPlanarVel(actor, (dx / d) * v, (dz / d) * v);
    if (fs.homingSec === 0) { fs.moveLockSec = 0; return 'expired'; }
  }
  return null;
}
