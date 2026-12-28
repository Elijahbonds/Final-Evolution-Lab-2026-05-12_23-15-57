/**
 * FIGHT LOOK (lane/fight-moves, 2026-12-28): which FIGHT clip is on a body now, as a pure decision (no Babylon).
 *
 * WHY. The Adventure's one clip chooser (movement/look.ts) reads the movement state only, so a strike, a guard, a parry, a dodge and a cast
 * all landed while the fighter stood or ran: the numbers were there and the body was not. This reads the fight record beside it
 * (fightState.ts) and says what the body does; body/fightBody.ts puts it on, and movement/view.ts asks it before its own choice.
 *
 * THE STRIKE LANDS WHEN THE HIT DOES. Each clip's CONTACT (the frame the fist or foot is out) was measured on the hero
 * (scripts/probes/fight-moves/clips.ts). The clip is started so that it reaches its contact exactly at the move's `startupSec`, the instant
 * index.ts resolves the hit; after it the clip runs on at the book's own rate (HordeDynamics MOVES[].speed) as the follow-through.
 * Nothing here changes a number of the fight: it only reads.
 */

import { MOVES, type HordeMove, type MoveId } from '@/lib/babylon/core/HordeDynamics';
import { feel } from '@/lib/feel-panel/feel';
import type { AdventureActor, SpellShape } from '../contracts';
import { DODGE_FORMS, dodgeFormOf } from './dash';
import type { CastRead } from './fightNotes';
import type { FightState } from './fightState';
import { DODGE } from './tuning';

/** Knob `combat.lockFeet` (lane/lock-swarm owns its row and the locked pace; the body's half is here): 1 = with a hard lock the legs run the way
 *  the body goes while the trunk stays on the foe, hands up; 0 = the forward run plays whichever way the locked body slides, as before. */
const LOCK_FEET_KNOB = 'combat.lockFeet';   // a name, not a literal in feel(): the row is not on this branch yet, and knobs.test.ts wants one for every literal
let lockFeetForced: boolean | null = null;
/** Tests and films: switch it without the knob's row, which arrives with lane/lock-swarm (null = the knob again). */
export function forceLockFeet(v: boolean | null): void { lockFeetForced = v; }
export const lockFeetOn = (): boolean => lockFeetForced ?? feel(LOCK_FEET_KNOB, 0) >= 0.5;

/** A strike clip as measured on the hero: its length, the moment of contact, the part that hits, how far out it is then (m from the body's
 *  middle), where it points then (deg off the front, + = the body's right as the file has it), and whether the move needs the legs (a kick is never thrown by the top half alone). */
export interface StrikeRead { clipSec: number; contactSec: number; limb: 'LeftHand' | 'RightHand' | 'LeftFoot' | 'RightFoot' | 'RightForeArm'; reachM: number; legs: boolean; bearDeg: number }
export const STRIKE_READS: Readonly<Record<string, StrikeRead>> = {
  jab: { clipSec: 0.45, contactSec: 0.2, limb: 'LeftHand', reachM: 0.45, legs: false, bearDeg: 0 },
  karate_cross: { clipSec: 0.48, contactSec: 0.2, limb: 'RightHand', reachM: 0.48, legs: false, bearDeg: 37 },
  hook: { clipSec: 0.63, contactSec: 0.23, limb: 'RightHand', reachM: 0.37, legs: false, bearDeg: 3 },
  uppercut: { clipSec: 0.5, contactSec: 0.32, limb: 'RightHand', reachM: 0.3, legs: false, bearDeg: 27 },
  karate_heavy: { clipSec: 0.6, contactSec: 0.3, limb: 'RightHand', reachM: 0.39, legs: false, bearDeg: 45 },
  karate_hammer: { clipSec: 0.62, contactSec: 0.45, limb: 'RightHand', reachM: 0.63, legs: false, bearDeg: 3 },
  karate_rush: { clipSec: 0.9, contactSec: 0.25, limb: 'RightHand', reachM: 0.36, legs: true, bearDeg: 14 },
  karate_elbow: { clipSec: 0.42, contactSec: 0.17, limb: 'RightForeArm', reachM: 0.34, legs: false, bearDeg: 17 },
  karate_spin_elbow: { clipSec: 0.6, contactSec: 0.37, limb: 'RightForeArm', reachM: 0.5, legs: true, bearDeg: 17 },
  high_kick: { clipSec: 0.66, contactSec: 0.38, limb: 'RightFoot', reachM: 0.72, legs: true, bearDeg: 1 },
  roundhouse: { clipSec: 0.8, contactSec: 0.4, limb: 'RightFoot', reachM: 0.74, legs: true, bearDeg: 0 },
  karate_whirl: { clipSec: 0.85, contactSec: 0.5, limb: 'RightFoot', reachM: 0.65, legs: true, bearDeg: 29 },
  karate_typhoon: { clipSec: 1, contactSec: 0.55, limb: 'RightFoot', reachM: 0.52, legs: true, bearDeg: 66 },
  karate_backspin: { clipSec: 0.64, contactSec: 0.2, limb: 'LeftFoot', reachM: 0.81, legs: true, bearDeg: -79 },
};

/**
 * HOW EACH SPELL LEAVES THE BODY (magic's picture reads this: which hand, and when). `releaseSec` is the clip's release moment; the clip is
 * paced so that it falls on the spell's own `castSec`, the step magic/index.ts lands the spell and emits `spell:cast`. So: on the frame
 * `spell:cast` arrives, the spell leaves `hand` (a bone name on the hero; 'both' = the middle of the two hands).
 */
export interface SpellPose { clip: string; clipSec: number; releaseSec: number; hand: 'RightHand' | 'both' }
export const SPELL_POSE: Readonly<Record<SpellShape, SpellPose>> = {
  bolt: { clip: 'karate_cast_throw', clipSec: 0.56, releaseSec: 0.22, hand: 'RightHand' },
  cone: { clip: 'karate_cast_push', clipSec: 0.7, releaseSec: 0.3, hand: 'both' },
  wall: { clip: 'karate_cast_push', clipSec: 0.7, releaseSec: 0.3, hand: 'both' },
  nova: { clip: 'karate_cast_raise', clipSec: 0.8, releaseSec: 0.3, hand: 'both' },
  zone: { clip: 'karate_cast_raise', clipSec: 0.8, releaseSec: 0.3, hand: 'both' },
  self: { clip: 'karate_cast_raise', clipSec: 0.8, releaseSec: 0.3, hand: 'both' },
  grab: { clip: 'karate_cast_throw', clipSec: 0.56, releaseSec: 0.22, hand: 'RightHand' },
};
/** The lift while it is held, in the hand it is held by. */
export const HOLD_CLIP = 'karate_cast_hold';

// ── [TUNE] the look's own numbers (pictures only) ──
/** A wind-up is never played faster than this: past it the clip starts further in. */
export const WIND_MAX = 2;
/** Over this ground speed (m/s) a hand strike, a guard or a cast is thrown by the top half while the legs run on. */
export const RUNNING_MPS = 2.2;
export const GUARD_WALK_MPS = 0.8;
/** How long a finished strike or cast may run out its clip while the body stands. */
export const TAIL_SEC = 0.4;
export const PARRY_SEC = 0.34, GUARD_HIT_SEC = 0.24;
/** A stagger this long is the reel (guard broken, parried); a shorter one is the flinch. */
export const REEL_SEC = 0.6;
/** How far the trunk twists over running legs to its target (rad): the legs keep running where the body goes. */
export const TWIST_MAX = 1.15;
/** Locked footwork: past the first the legs run backwards instead of turning further, under the second they turn round again (rad). */
export const BACK_PEDAL_RAD = 1.95, FRONT_RUN_RAD = 1.5, LEGS_TURN_MAX = 1.3;
/** A roll whose way is within this of straight back is the backstep (rad from the front). */
export const BACK_RAD = 2.36;

/** How long a body takes to turn to the way it rolls. */
export const ROLL_TURN_SEC = 0.08;

export type FightKind = 'strike' | 'cast' | 'lift' | 'guard' | 'guardHit' | 'parry' | 'hit' | 'reel' | 'thrown' | 'roll' | 'backstep' | 'dash' | 'stance';
export interface FightPose {
  kind: FightKind; clip: string; loop: boolean; fadeSec: number; speedRatio: number;
  /** Where in the clip the body is now, seconds; and the clip's length. */
  atSec: number; clipSec: number;
  /** A new number = a new play, even of the same clip (a jab out of a jab). */
  seq: number;
  /** True: the top half only, over whatever the legs are doing. */
  upper: boolean;
  /** The body's extra turn about the vertical (rad), or null to leave it. */
  yaw: number | null;
  /** Upper only: how far the trunk turns over the hips (rad), and whether the legs run backwards (-1). */
  twist: number; gait: 1 | -1;
}

const wrap = (x: number): number => Math.atan2(Math.sin(x), Math.cos(x));
const smooth = (k: number): number => { const u = Math.max(0, Math.min(1, k)); return u * u * (3 - 2 * u); };

/** Where a strike clip is `t` seconds into a move whose hit lands at `startupSec`, and the rate it runs at. */
export function strikeAt(move: Pick<HordeMove, 'clip' | 'speed'>, t: number, startupSec: number): { atSec: number; rate: number } {
  const r = STRIKE_READS[move.clip];
  if (!r) return { atSec: Math.max(0, t) * move.speed, rate: move.speed };
  const wind = Math.min(WIND_MAX, r.contactSec / Math.max(0.02, startupSec));
  return t < startupSec ? { atSec: r.contactSec - wind * (startupSec - Math.max(0, t)), rate: wind }
    : { atSec: Math.min(r.clipSec, r.contactSec + move.speed * (t - startupSec)), rate: move.speed };
}

/** [TUNE] How long the turn that aims a strike is held after the hit, and how long it takes to go. */
export const AIM_HOLD_SEC = 0.07, AIM_OUT_SEC = 0.25;
/**
 * The body's turn (rad) `t` seconds into a strike, so that the fist or foot POINTS AT THE FOE on the hit frame: the clips strike off their own front
 * (the cross 37 degrees, the heavy 45, the back kick 79), so they used to land beside the foe, and the spinning ones with the leg pointing away.
 * A straight strike turns in with the wind-up and back after the hit; a spinning one goes through the same angle and on, round.
 */
export function aimTurn(bearRad: number, spinRad: number, t: number, startupSec: number, spinSec: number): number {
  const into = bearRad * smooth(t / Math.max(0.02, startupSec)), after = t - startupSec;
  if (after <= 0) return into;
  if (!spinRad) return bearRad * (1 - smooth((after - AIM_HOLD_SEC) / AIM_OUT_SEC));
  const end = (bearRad < 0 ? -1 : 1) * Math.abs(spinRad);
  return bearRad + (end - bearRad) * smooth(after / Math.max(0.15, spinSec));
}

/** One body's memory between frames: what changed since the last one is what starts a clip. */
export class FightLook {
  /** The body is drawn as a mirror image (body/fightBody.ts reads it off the rig): a step to its right is then the clip named for the left. */
  mirrored = false;
  private seq = 0;
  private prevStun = 0; private stunLen = 0; private prevCounter = 0; private prevStam = 0;
  private prevMove: unknown = null; private prevMoveT = 0; private prevRoll = 0; private prevDash = 0; private prevCasts = 0; private wasCasting = false; private wasHolding = false;
  private parryT = 0; private guardHitT = 0; private loopT = 0; private tailT = 0; private hitT = 0;
  private rollBack = false;
  private turn = 0; private prevFacing = 0; private legs = 0; private gait: 1 | -1 = 1;
  private readonly out: FightPose = { kind: 'stance', clip: '', loop: false, fadeSec: 0.1, speedRatio: 1, atSec: 0, clipSec: 1, seq: 0, upper: false, yaw: null, twist: 0, gait: 1 };

  /** The fight clip for this frame, or null: the movement's own clip stands. `target` is what the swing or the lock is on. */
  /** One frame. A pose for the top half gets its trunk turned to the target here, and (knob) legs that run the way the body goes. */
  step(a: AdventureActor, fs: FightState, cast: CastRead | null, target: { x: number; z: number } | null, speedMps: number, dt: number, charging = false): FightPose | null {
    const o = this.choose(a, fs, cast, target, speedMps, dt, charging);
    if (!o) { this.legs = 0; this.gait = 1; return null; }
    o.twist = 0; o.gait = 1;
    if (!o.upper) { this.legs = 0; this.gait = 1; return o; }
    const want = o.yaw ?? 0;
    if (lockFeetOn() && a.lock?.hard && a.state === 'ground' && speedMps > GUARD_WALK_MPS) {
      const way = wrap(Math.atan2(a.vel.x, a.vel.z) - a.facingYaw);
      if (Math.abs(way) > BACK_PEDAL_RAD) this.gait = -1; else if (Math.abs(way) < FRONT_RUN_RAD) this.gait = 1;
      const legs = Math.max(-LEGS_TURN_MAX, Math.min(LEGS_TURN_MAX, this.gait > 0 ? way : wrap(way + Math.PI)));
      this.legs += (legs - this.legs) * (1 - Math.exp(-14 * Math.max(0, dt)));
      o.gait = this.gait;
    } else this.legs *= Math.exp(-14 * Math.max(0, dt));
    o.yaw = this.legs; o.twist = Math.max(-TWIST_MAX, Math.min(TWIST_MAX, wrap(want - this.legs)));
    return o;
  }

  private choose(a: AdventureActor, fs: FightState, cast: CastRead | null, target: { x: number; z: number } | null, speedMps: number, dt: number, charging: boolean): FightPose | null {
    const o = this.out, st = a.state;
    const stunUp = a.stunSec > this.prevStun + 0.02;
    if (stunUp) { this.stunLen = a.stunSec; this.hitT = 0; }
    const evading = fs.rollSec > 0 || fs.dashSec > 0 || fs.homingSec > 0;
    const parried = fs.counterSec > this.prevCounter + 0.01 && fs.guardWasHeld && !evading;
    const stam = a.stats.stamina.cur;
    const blocked = fs.guardWasHeld && !fs.move && !evading && !parried && this.prevStam - stam > 1;
    const newSwing = !!fs.move && (fs.move !== this.prevMove || fs.moveT < this.prevMoveT);
    const newRoll = fs.rollSec > this.prevRoll, newDash = fs.dashSec > this.prevDash;
    this.prevStun = a.stunSec; this.prevCounter = fs.counterSec; this.prevStam = stam;
    this.prevMove = fs.move; this.prevMoveT = fs.moveT; this.prevRoll = fs.rollSec; this.prevDash = fs.dashSec;
    this.parryT = parried ? PARRY_SEC : Math.max(0, this.parryT - dt);
    this.guardHitT = blocked ? GUARD_HIT_SEC : Math.max(0, this.guardHitT - dt);
    this.hitT += dt; this.loopT += dt;
    const faced = wrap(a.facingYaw - this.prevFacing);
    this.prevFacing = a.facingYaw;

    const casting = cast?.casting ?? null, casts = cast?.casts ?? 0, holding = !!cast?.holding;
    const released = casts !== this.prevCasts && this.wasCasting, letGo = this.wasHolding && !holding;
    const newCast = !!casting && !this.wasCasting;
    this.prevCasts = casts; this.wasCasting = !!casting; this.wasHolding = holding;

    if (st === 'ko' || !(a.stats.hp.cur > 0) || st === 'grind' || st === 'wallrun') return this.none();
    const air = st === 'air', aloft = st === 'flight' || st === 'riding';
    const running = air || aloft || (speedMps > RUNNING_MPS && !((a.moveLockSec ?? 0) > 0));

    if (st === 'stunned' || a.stunSec > 0) {
      if (st !== 'stunned') return this.none();
      if (stunUp) this.seq++;
      const thrown = fs.airSec > 0, reel = !thrown && this.stunLen >= REEL_SEC;
      const sec = thrown ? 0.7 : reel ? 0.75 : 0.3;
      return this.set(thrown ? 'thrown' : reel ? 'reel' : 'hit', thrown ? 'karate_knockdown' : reel ? 'karate_stagger' : 'karate_hit_react', false, 0.05, 1, Math.min(sec, this.hitT), sec, false, null);
    }
    if (fs.rollSec > 0) {
      if (newRoll) this.seq++;
      const rel = wrap(Math.atan2(fs.rollDirX, fs.rollDirZ) - a.facingYaw);
      if (newRoll) this.rollBack = Math.abs(rel) > BACK_RAD;   // asked once: the facing turns with the foe during the roll
      const back = this.rollBack;
      const form = dodgeFormOf(a);
      if (form) {   // knob combat.dodgeFormsV1: the dodge's own body; the roll and the tuck turn the way they go, a step keeps its eyes on the foe
        const f = DODGE_FORMS[form], shape = !this.mirrored ? f : form === 'stepLeft' ? DODGE_FORMS.stepRight : form === 'stepRight' ? DODGE_FORMS.stepLeft : f, turns = form === 'roll' || form === 'airTuck', at = Math.max(0, f.sec - fs.rollSec);
        this.tailT = TAIL_SEC;
        return this.set(turns ? 'roll' : 'backstep', shape.clip, false, 0.04, 1, at, f.clipSec, false, turns ? rel * smooth(at / ROLL_TURN_SEC) : 0);
      }
      const at = Math.max(0, DODGE.rollSec - fs.rollSec);
      return this.set(back ? 'backstep' : 'roll', back ? 'karate_ground_lean' : 'karate_ground_roll', false, 0.05, 1, at, DODGE.rollSec, false, back ? 0 : rel * smooth(at / ROLL_TURN_SEC));
    }
    if (fs.dashSec > 0 || fs.homingSec > 0) {
      if (newDash || o.kind !== 'dash') { this.seq++; this.loopT = 0; }
      // the homing dash outlasts the clip's lunge: it is held at its longest until the body arrives
      return this.set('dash', 'karate_dash', false, 0.05, fs.homingSec > 0 ? 0.35 : 1, Math.min(0.2, this.loopT), 0.36, false, 0);
    }
    const yawTo = (cap: number): number => {
      const want = target ? Math.max(-cap, Math.min(cap, wrap(Math.atan2(target.x - a.pos.x, target.z - a.pos.z) - a.facingYaw))) : 0;
      this.turn = wrap(this.turn - faced);   // the facing moved under the body: the picture turns on from where it was
      this.turn += wrap(want - this.turn) * (1 - Math.exp(-28 * Math.max(0, dt)));
      return this.turn;
    };
    if (fs.move) {
      if (newSwing) { this.seq++; if (o.yaw === null) this.turn = 0; }
      const m: HordeMove = MOVES[fs.move.id as MoveId], r = STRIKE_READS[m.clip], p = strikeAt(m, fs.moveT, fs.move.startupSec);
      const upper = running && !r?.legs;
      const aim = aimTurn(((r?.bearDeg ?? 0) * Math.PI / 180) * (this.mirrored ? 1 : -1), ((m.spinDeg ?? 0) * Math.PI) / 180, fs.moveT, fs.move.startupSec, m.spinSec ?? 0.45);
      this.tailT = TAIL_SEC;
      return this.set('strike', m.clip, false, 0.04, charging ? 0.01 : p.rate, p.atSec, r?.clipSec ?? 0.6, upper, yawTo(upper ? TWIST_MAX : Math.PI) + aim);
    }
    if (casting || released || holding || letGo) {
      if (holding) {
        if (o.kind !== 'lift') { this.seq++; this.loopT = 0; }
        return this.set('lift', HOLD_CLIP, true, 0.1, 1, this.loopT % 1, 1, running, yawTo(running ? TWIST_MAX : Math.PI));
      }
      const p = casting ? SPELL_POSE[casting.shape] : letGo ? SPELL_POSE.grab : null;
      if (p) {
        if (newCast || letGo) this.seq++;
        const sec = casting ? Math.max(0.05, casting.castSec) : 0.1, wind = Math.min(WIND_MAX, p.releaseSec / sec);
        const at = casting ? Math.max(0, p.releaseSec - wind * Math.max(0, sec - (cast?.castT ?? 0))) : p.releaseSec;
        this.tailT = TAIL_SEC;
        return this.set('cast', p.clip, false, 0.05, casting ? wind : 1, at, p.clipSec, running, yawTo(running ? TWIST_MAX : Math.PI));
      }
    }
    if (this.parryT > 0) {
      if (parried) this.seq++;
      return this.set('parry', 'karate_parry', false, 0.03, 1, PARRY_SEC - this.parryT, PARRY_SEC, running, null);
    }
    if (this.guardHitT > 0) {
      if (blocked) this.seq++;
      return this.set('guardHit', 'karate_guard_impact', false, 0.03, 1, GUARD_HIT_SEC - this.guardHitT, GUARD_HIT_SEC, running, null);
    }
    if (fs.guardWasHeld && !air && !aloft) {
      if (o.kind !== 'guard' || o.seq !== this.seq) { this.seq++; this.loopT = 0; }
      return this.set('guard', 'karate_block', true, 0.08, 1, this.loopT % 0.9, 0.9, speedMps > GUARD_WALK_MPS, null);
    }
    // a strike, a cast or a dodge runs its clip out while the body stands; a body that walks off drops it
    if ((o.kind === 'strike' || o.kind === 'cast' || o.kind === 'roll' || o.kind === 'backstep') && o.clip && this.tailT > 0) {
      this.tailT -= dt;
      const rate = o.kind === 'strike' ? Math.max(1, o.speedRatio) : 1, at = o.atSec + rate * dt;
      const slow = o.kind === 'roll' || o.kind === 'backstep' ? Infinity : GUARD_WALK_MPS;   // a dodge's own way carries on under its last steps
      if (!running && speedMps < slow && at < o.clipSec) return this.set(o.kind, o.clip, false, o.fadeSec, o.kind === 'strike' ? o.speedRatio : 1, at, o.clipSec, o.upper, o.yaw === null ? null : wrap(o.yaw) * Math.exp(-12 * dt));
    }
    if (a.lock?.hard && st === 'ground' && speedMps > GUARD_WALK_MPS && lockFeetOn()) {
      if (o.kind !== 'stance' || !o.clip) { this.seq++; this.loopT = 0; }
      return this.set('stance', 'karate_idle_stance', true, 0.2, 1, this.loopT % 1, 1, true, 0);
    }
    if (a.lock?.hard && st === 'ground' && speedMps < 0.5) {
      if (o.kind !== 'stance' || !o.clip) { this.seq++; this.loopT = 0; }
      return this.set('stance', 'karate_idle_stance', true, 0.2, 1, 0, 1, false, null);
    }
    return this.none();
  }

  private none(): null { this.out.clip = ''; this.out.kind = 'stance'; this.out.yaw = null; this.tailT = 0; return null; }

  private set(kind: FightKind, clip: string, loop: boolean, fadeSec: number, speedRatio: number, atSec: number, clipSec: number, upper: boolean, yaw: number | null): FightPose {
    const o = this.out;
    o.kind = kind; o.clip = clip; o.loop = loop; o.fadeSec = fadeSec; o.speedRatio = speedRatio; o.atSec = atSec; o.clipSec = clipSec; o.seq = this.seq; o.upper = upper; o.yaw = yaw;
    return o;
  }
}
