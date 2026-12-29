// combatTree — the combat animation blend tree, and the ONE OWNER of a fighter's clips.
//
// Same discipline as basketballTree / boardTree: ONE pure decision function maps combat context to clip + loop + fade,
// one thin class dedupes per-frame play() calls. States cover stance idles (weapon-aware), locomotion, dash, strike by
// WEIGHT, block / parry / guard-impact, hit reactions by weight, knockdown / KO / ring-out fall, the floor hold, the
// get-up, ultimate and celebrate.
//
// ANIM-READABILITY (combat, 2026-09-07). Karate VS / Mixed Combat used to play clips from three places at once: the
// per-frame update (stance / guard step), the swing's own one-shot with an onEnd chain, and the hit / parry / guard-break
// branches. Measured per rendered frame on the fake pad: a parried jab's chained "play the stance" fired from INSIDE the
// animator's fade handler (Babylon raises a group's end observable from stop()), which removed the new fade's observer —
// the stance sat at weight 0 while the react ran out and the hero FROZE in a held pose for 3 s (187 frames under 0.05
// total weight). Every rival strike ended in a one-frame stance flash before the guard step (0.5 m hand pop each time),
// both fighters guard-stepped on the spot, and the block was the stance clip (invisible). Now the tree is the only thing
// that plays on a fighter: it passes its own onEnd for every one-shot, settles a finished one-shot into what the context
// asks for with that one-shot's trigger cleared (a strike that ran out while the stick is held goes straight to the
// guard step — no idle flash), ignores the callback when the tree itself cut the clip (state + token guard), holds the
// floor after a knockdown until the mode lets the fighter rise, and rises through the get-up before any standing state.

import { Quaternion, Vector3 } from '@babylonjs/core';
import type { AnimationGroup, Scene, TransformNode } from '@babylonjs/core';
import { CLIP_ALIASES } from './clipAliases';
import { styleMotionOf, styleVariant } from './styleMotion';
import { AIM_HOLD_SEC, AIM_OUT_SEC, paceStrike, STRIKE_READS, strikeSyncOn, type StrikeRead } from '../combat/strikeReads';   // lane/fight-moves
import type { CharacterAnimator } from './CharacterAnimator';
import { DODGE_FORM_CLIPS, FIGHT_MOVE_CLIPS } from './authored/fightMoves';
import { lowHips } from './importSanitizer';
import { evadePicture, reachStep } from '../combat/modeForms';
import { combatGait } from '../core/StrideMatch';
import { combatRateFor, StrideRateFilter } from '../core/StrideMatch';

/** lane/fight-moves: how much longer than the dodge its clip runs, under the fade that follows (s). [TUNE] */
const EVADE_TAIL_SEC = 0.1;

export type StrikeWeight = 'light' | 'medium' | 'heavy' | 'finisher';

export type CombatAnimState =
  | 'idle' | 'idle_weapon' | 'walk' | 'walk_back' | 'run' | 'run_back' | 'strafe_left' | 'strafe_right' | 'dash'
  | 'strike_light' | 'strike_medium' | 'strike_heavy' | 'strike_finisher'
  | 'block_hold' | 'parry_flash' | 'guard_impact'
  | 'react_light' | 'react_medium' | 'react_heavy' | 'react_launch'
  | 'knockdown' | 'ko' | 'fall' | 'floor' | 'get_up'
  | 'dodge' | 'roll' | 'jump' | 'ultimate' | 'celebrate';

export interface CombatAnimInput {
  speed01: number;
  /** The body's PLANAR SPEED in m/s, for stride matching. speed01 is normalised and cannot pace a stride.
   *  Optional: a mode that has not been wired keeps the old fixed cadence. */
  speedMps?: number;
  /** BIOMECH-WAVE2 (2026-09-09) G2: which way the feet are actually going, relative to the FACING — −1 stepping left,
   *  +1 right, 0 forward-or-back (Biomech.strafeAxis). A lock-on duel spends most of a round travelling sideways and
   *  the only loco this tree had was the forward `karate_guard_step`. 0 (the default) keeps the old behaviour. */
  strafe?: -1 | 0 | 1;
  /** Giving ground: the step plays in reverse rather than walking backwards on a forward cadence. */
  backing?: boolean;
  dashing: boolean;
  hasWeapon: boolean;
  striking: StrikeWeight | null;
  /** The attack's own clip (FightCore's AttackDef.clip); the weight's default clip plays when absent. */
  strikeClip?: string;
  /** THE-HUNDRED-COMBAT-DYNAMICS (2026-09-14): the strike clip's playback rate (the horde's de-lag). Absent = authored. */
  strikeSpeed?: number;
  /** A new swing of the SAME weight (a jab cancelled into a jab) re-enters the strike when this changes. Absent = the
   *  old dedupe: one strike state plays once until it settles. */
  strikeSeq?: number;
  /** lane/fight-moves (combat.strikeSyncV1): when this swing's hit lands, seconds from its start: the clip is paced to have the blow out then. Absent = the clip's own pace. */
  strikeHitSec?: number;
  /** lane/fight-moves (combat.modeStrikesV1): how far the foe is, if this swing can hit it: the body is drawn in to where the blow touches. Absent = it stays. */
  strikeDistM?: number;
  /** The mode turns the body through this strike itself (the horde's spins): the tree does not aim it. */
  strikeTurned?: boolean;
  blocking: boolean;
  parryFlash: boolean;          // one-beat, set on successful parry (the defender)
  guardImpactFlash: boolean;    // one-beat, set when a hit lands on the guard
  hitBy: StrikeWeight | null;   // one-beat; 'finisher' launches (knockdown → floor)
  /** ANIM-WIRING (2026-12-28): this hit's own clip in place of the weight's (a parried attacker reels, he was not struck). */
  hitClip?: string;
  down: boolean;                // knocked down (guard break) — holds the floor
  out: boolean;                 // KO'd / round lost — holds the floor
  /** Ring-out: the body leaves the platform (Mixed Combat). */
  falling?: boolean;
  /** The i-frame dodge roll (Karate endless). */
  dodging?: boolean;
  /** CombatMovement.roll() — a committed ground evade. Outranks everything but the floor family. */
  rolling?: boolean;
  /** CombatMovement airborne — the tuck. */
  airborne?: boolean;
  /** lane/fight-moves (combat.modeDodgesV1): which way a roll, a dash or a dodge travels against the facing (rad, + = right), and how long it lasts: the clip goes that way. Absent = the state's own clip. */
  evadeWay?: number;
  evadeSec?: number;
  /** The dodge's own clip (KARATE-NEO-COOP: the lean with no stick held, the juke with one); the juke plays when absent. */
  dodgeClip?: string;
  ulting: boolean;
  celebrating?: boolean;
}

export interface CombatClipChoice { state: CombatAnimState; clip: string; loop: boolean; fadeSec: number; speedRatio?: number }

/** A fighter giving ground runs the step's own cadence in reverse (CharacterAnimator plays a negative ratio from the
 *  clip's end — the same path the dunk's replayed beats use). */
export const BACK_SPEED = -1;

const CLIP_FOR: Record<CombatAnimState, { clip: string; loop: boolean; fadeSec: number; speedRatio?: number }> = {
  idle:            { clip: 'karate_idle_stance', loop: true, fadeSec: 0.2 },
  idle_weapon:     { clip: 'karate_idle_stance', loop: true, fadeSec: 0.2 },
  walk:            { clip: 'karate_guard_step', loop: true, fadeSec: 0.16 },   // MODE-STICK-FACE: the guard stays up on the walk (was the shared walk, arms at the hips)
  walk_back:       { clip: 'karate_guard_step', loop: true, fadeSec: 0.16, speedRatio: BACK_SPEED },   // BIOMECH-WAVE2: the same cadence, played BACKWARDS — a fighter giving ground steps back, he does not walk forward away from you
  strafe_left:     { clip: 'karate_shuffle_left', loop: true, fadeSec: 0.14 },  // BIOMECH-WAVE2 G2: the lock-on shuffle — the feet never cross, the guard never drops
  strafe_right:    { clip: 'karate_shuffle_right', loop: true, fadeSec: 0.14 },
  dash:            { clip: 'run_forward', loop: true, fadeSec: 0.06 },
  // THE GAIT SPLIT (2026-09-13). Free locomotion above the guard step's ceiling runs instead of stepping —
  // see StrideMatch.combatGait. The fade is slower than the dash's because this is a gait CHANGE a player
  // crosses in both directions while holding one stick, not a committed burst: snapping between a guard step
  // and a run at 0.06 s reads as a twitch every time the thumb wavers on the threshold.
  run:             { clip: 'run_forward', loop: true, fadeSec: 0.18 },
  // giving ground at speed: the run, reversed — the same trick walk_back uses on the guard step, and for the
  // same reason (there is no authored backpedal, and a forward run while travelling backwards is worse)
  run_back:        { clip: 'run_backward', loop: true, fadeSec: 0.18 },
  strike_light:    { clip: 'karate_punch_light', loop: false, fadeSec: 0.06 },
  strike_medium:   { clip: 'karate_kick_roundhouse', loop: false, fadeSec: 0.06 },
  strike_heavy:    { clip: 'karate_punch_heavy', loop: false, fadeSec: 0.06 },
  strike_finisher: { clip: 'karate_counter_throw', loop: false, fadeSec: 0.05 },
  block_hold:      { clip: 'karate_block', loop: true, fadeSec: 0.1 },          // authored high guard (was the stance clip at 1.6× — invisible)
  parry_flash:     { clip: 'karate_parry', loop: false, fadeSec: 0.04 },
  guard_impact:    { clip: 'karate_guard_impact', loop: false, fadeSec: 0.04 },
  // MOVEMENT POLISH (2026-10-06), TUNED: a hit reads its WEIGHT. All three weights played the one flinch at one rate and one fade — a jab
  // and a heavy landed identically (_movement-probe: the same 14.9 cm head snap, the same 20 frames). Rate light 1 → 1.35 (a quick snap
  // the guard recovers from), heavy 1 → 0.82 (the head stays back longer); fade light 0.05 → 0.04, heavy 0.05 → 0.07 (a heavier body
  // takes a frame longer to be moved). The mode's react window (REACT_SEC) still owns the beat: a heavy flinch still running at its end
  // is cut by the next state's fade as before; a light one settles back into the guard inside it. Visual only — no hit, stun or timing.
  react_light:     { clip: 'karate_hit_react', loop: false, fadeSec: 0.04, speedRatio: 1.35 },
  react_medium:    { clip: 'karate_hit_react', loop: false, fadeSec: 0.05 },
  react_heavy:     { clip: 'karate_hit_react', loop: false, fadeSec: 0.07, speedRatio: 0.82 },
  react_launch:    { clip: 'karate_knockdown', loop: false, fadeSec: 0.05 },
  knockdown:       { clip: 'karate_knockdown', loop: false, fadeSec: 0.08 },
  ko:              { clip: 'karate_knockdown', loop: false, fadeSec: 0.1 },
  fall:            { clip: 'football_tackled_fall', loop: false, fadeSec: 0.06 },
  floor:           { clip: 'karate_floor_hold', loop: true, fadeSec: 0.15 },
  get_up:          { clip: 'karate_get_up', loop: false, fadeSec: 0.1 },
  roll:            { clip: 'karate_roll', loop: false, fadeSec: 0.05 },   // 0.05: a roll must leave the guard NOW or the i-frames start after the body has
  jump:            { clip: 'karate_jump', loop: false, fadeSec: 0.07 },
  dodge:           { clip: 'karate_evade', loop: false, fadeSec: 0.1 },    // KARATE-NEO-COOP: the authored slip (was the football juke — the walk at 1.8×); 0.1: the stance → the slip / the lean is a 0.5 m hand move (0.3 m/frame at 0.06, measured)
  ultimate:        { clip: 'karate_counter_throw', loop: false, fadeSec: 0.08 },
  celebrate:       { clip: 'karate_victory_pose', loop: false, fadeSec: 0.2 },
};

const pick = (state: CombatAnimState): CombatClipChoice => ({ state, ...CLIP_FOR[state] });

/** The single decision: combat context in, clip choice out. Pure. */
export function chooseCombatClip(i: CombatAnimInput): CombatClipChoice {
  let state: CombatAnimState;
  if (i.out) state = 'ko';
  else if (i.falling) state = 'fall';
  else if (i.ulting) state = 'ultimate';
  else if (i.hitBy) state = i.hitBy === 'finisher' ? 'react_launch' : (`react_${i.hitBy}` as CombatAnimState);
  else if (i.down) state = 'knockdown';
  // THE ROLL OUTRANKS EVERY STANDING STATE (2026-09-14). It is the committed evade: CombatMovement refuses
  // to let you act during it, so the tree must not let a held guard or a stick direction show through it
  // either — a roll that looks like a walk is a roll the opponent cannot read.
  else if (i.rolling) state = 'roll';
  else if (i.dodging) state = 'dodge';
  // airborne sits BELOW the strike so an air attack still reads as the strike; above locomotion so a jump
  // is never a run with the feet off the floor.
  else if (i.airborne && !i.striking) state = 'jump';
  else if (i.guardImpactFlash) state = 'guard_impact';
  else if (i.parryFlash) state = 'parry_flash';
  else if (i.striking) state = i.striking === 'finisher' ? 'strike_finisher' : (`strike_${i.striking}` as CombatAnimState);
  else if (i.dashing) state = 'dash';
  else if (i.blocking) state = 'block_hold';
  else if (i.celebrating) state = 'celebrate';
  else if (i.speed01 > 0.15) {
    // A GAIT, NOT A SPEED. Sideways movement keeps its shuffle whatever the pace (a fighter circling is
    // circling, and there is no authored running strafe); forward and back pick the gait that can actually
    // cover the ground. Without a measured speed the old fixed cadence stands, so an unwired mode is
    // unchanged.
    const running = i.speedMps !== undefined && combatGait(i.speedMps) === 'run';
    state = i.strafe === -1 ? 'strafe_left'
      : i.strafe === 1 ? 'strafe_right'
      : i.backing ? (running ? 'run_back' : 'walk_back')
      : (running ? 'run' : 'walk');
  }
  else state = i.hasWeapon ? 'idle_weapon' : 'idle';
  const c = pick(state);
  if (i.strikeClip && state.startsWith('strike_')) c.clip = i.strikeClip;
  if (i.strikeSpeed !== undefined && state.startsWith('strike_')) c.speedRatio = i.strikeSpeed;
  if (i.dodgeClip && state === 'dodge') c.clip = i.dodgeClip;
  if (i.hitClip && isReact(state)) { c.clip = i.hitClip; c.speedRatio = undefined; }
  return c;
}

/** States that live on the floor: leaving any of them for a standing state goes through the get-up. */
export const FLOOR_FAMILY: ReadonlySet<CombatAnimState> = new Set<CombatAnimState>(['react_launch', 'knockdown', 'ko', 'fall', 'floor', 'get_up']);
const isOneShot = (s: CombatAnimState): boolean => !CLIP_FOR[s].loop;
const isStrike = (s: CombatAnimState): boolean => s.startsWith('strike_');
const isReact = (s: CombatAnimState): boolean => s.startsWith('react_') && s !== 'react_launch';
/** Standing states a get-up must finish before; a hit, a knockdown or a KO may cut it. */
const RISE_INTERRUPTS: ReadonlySet<CombatAnimState> = new Set<CombatAnimState>(['react_light', 'react_medium', 'react_heavy', 'react_launch', 'knockdown', 'ko', 'fall', 'ultimate']);

/** ANIM-WIRING (2026-12-28): WHICH STAGGERS PUT A BODY ON THE FLOOR. Showdown and Duel read `staggerSec > 0.8` as down, so a parried
 *  attacker (0.9 s) fell for 0.1 s and got up again: the knockdown clip was cut at an eighth of its length, every parry. A guard break
 *  (1.4 s) or a super (1.6 s) floors him, and he rises for the last RISE_AT_SEC of it as before; a shorter stagger stays on its feet
 *  and the mode plays a flinch. */
/** What the attacker whose blow was parried or bounced off a guard does: he reels back on his feet, guard broken (0.75 s, inside the
 *  stagger). The hit react would throw him: its capture leaves the ground. */
export const REEL_CLIP = 'karate_stagger', REEL_SEC = 0.75;
export const FLOOR_FROM_SEC = 1.2, RISE_AT_SEC = 0.8;
export class FloorLatch {
  private on = false;
  read(staggerSec: number): boolean { if (staggerSec > FLOOR_FROM_SEC) this.on = true; else if (staggerSec <= RISE_AT_SEC) this.on = false; return this.on; }
}

/** Where a finished one-shot settles: the down states hold the floor; every other one-shot re-chooses from the context
 *  with its OWN trigger cleared, so a strike that ran out under a held stick lands on the guard step, not an idle flash. */
export function settleAfter(st: CombatAnimState, i: CombatAnimInput): CombatClipChoice {
  switch (st) {
    case 'react_launch': case 'knockdown': case 'ko': case 'fall': return pick('floor');
    case 'strike_light': case 'strike_medium': case 'strike_heavy': case 'strike_finisher': return chooseCombatClip({ ...i, striking: null });
    case 'react_light': case 'react_medium': case 'react_heavy': return chooseCombatClip({ ...i, hitBy: null });
    case 'parry_flash': return chooseCombatClip({ ...i, parryFlash: false });
    case 'guard_impact': return chooseCombatClip({ ...i, guardImpactFlash: false });
    case 'dodge': return chooseCombatClip({ ...i, dodging: false });
    case 'roll': return chooseCombatClip({ ...i, rolling: false });
    case 'jump': return chooseCombatClip({ ...i, airborne: false });
    case 'ultimate': return chooseCombatClip({ ...i, ulting: false });
    case 'celebrate': return chooseCombatClip({ ...i, celebrating: false });
    default: return chooseCombatClip(i);
  }
}

/** The one owner of a fighter's clips (per-frame safe). */
export class CombatAnimTree {
  private current: CombatAnimState | null = null;
  /** A one-shot that ran out while its trigger still holds; re-armed when the trigger drops or the beat is cleared. */
  private spent: CombatAnimState | null = null;
  private token = 0;
  private lastInput: CombatAnimInput | null = null;
  private strikeSeq: number | undefined = undefined;
  /** Fires when a one-shot ENDS on its own (never when the tree cut it) — the mode clears its strike / beat here. */
  onSettle: ((state: CombatAnimState) => void) | null = null;
  /** Stride matching: the rate for the loop that is running, smoothed so a cadence never stutters. */
  private strideFilter = new StrideRateFilter();
  private strideClip: string | null = null;
  private strideAuthored = 1;
  /** The clip the tree's last play() put on the body (null: unknown — a stub animator returns none). */
  private played: AnimationGroup | null = null;
  // ── lane/fight-moves: the blow is out on the hit, and points at the foe ──
  private pace: { contactF: number; startF: number; fps: number; /** The clip's own frames a second, its last frame, how long it used to run (s), the wind-up's rate. */ own: number; toF: number; total: number; wind: number; bear: number; group: AnimationGroup; hit: boolean } | null = null;
  private aim = 0;
  /** How far in the body is drawn (m): now, where this strike began, where it goes. */
  private inNow = 0; private inFrom = 0; private inTo = 0;
  /** How far in this body is, or is on its way to (m): the other fighter's strike leaves it that much room. */
  get drawnInM(): number { return Math.max(this.inNow, this.pace && !this.pace.hit ? this.inTo : 0); }
  private readonly fwd = new Vector3(0, 0, 1);
  private readonly baseP = new Vector3(); private readonly leftP = new Vector3(); private wroteP = false;
  private hips: TransformNode | null = null;
  /** The body is drawn as a mirror image (CharacterLibrary.spawn drops the importer's conversion): a clip's own bearing is then the other way. */
  mirrored = false;
  private readonly up = new Vector3(0, 1, 0);
  private readonly turnQ = new Quaternion();
  constructor(private animator: CharacterAnimator) {}
  private readOf(clip: string): { r: StrikeRead; k: number } | null {
    const style = styleMotionOf(this.animator)?.vocab ?? null;
    if (style && styleVariant(clip, style, this.animator.clipNames) !== clip) return null;   // the style's own move: not measured
    const own = STRIKE_READS[clip]; if (own) return { r: own, k: 1 };
    const al = CLIP_ALIASES[clip], r = al && !this.animator.clipNames?.has(clip) ? STRIKE_READS[al[0]] : undefined;
    return r ? { r, k: al[1] } : null;
  }
  /** Found on the first strike: the hips, which way is up for them, and whether the body is a mirror image. */
  private bindHips(nodes: readonly (TransformNode | null)[]): void {
    if (this.hips) return;
    const n = nodes.find((t) => /(^|[:_])Hips(_|$)/.test(t?.name ?? '')), base = n?.parent as TransformNode | null | undefined;
    if (!n || !base) return;
    this.hips = n;
    const m = base.computeWorldMatrix(true);
    this.mirrored = m.determinant() > 0;
    Vector3.TransformNormalToRef(Vector3.UpReadOnly, m.clone().invert(), this.up); this.up.normalize().scaleInPlace(m.determinant() < 0 ? -1 : 1);
    let top: TransformNode = base; while (top.parent) top = top.parent as TransformNode;
    Vector3.TransformNormalToRef(Vector3.TransformNormal(new Vector3(0, 0, 1), top.computeWorldMatrix(true)).normalize(), m.clone().invert(), this.fwd);   // one metre toward the foe, in the hips' own space
    const scene: Scene = n.getScene();
    const off = scene.onBeforeAnimationsObservable.add(() => { this.takeOff(); this.wrote = this.wroteP = false; });
    const obs = scene.onAfterAnimationsObservable.add(() => {
      const h = this.hips, q = h?.rotationQuaternion; if (!h) return;
      if (this.inNow > 1e-3) { this.baseP.copyFrom(h.position); this.fwd.scaleAndAddToRef(this.inNow, h.position); this.leftP.copyFrom(h.position); this.wroteP = true; }
      if (!q || Math.abs(this.aim) < 1e-3) return;
      this.base.copyFrom(q); Quaternion.RotationAxisToRef(this.up, this.aim, this.turnQ); this.turnQ.multiplyToRef(q, q); this.left.copyFrom(q); this.wrote = true;
    });
    n.onDisposeObservable.addOnce(() => { scene.onBeforeAnimationsObservable.remove(off); scene.onAfterAnimationsObservable.remove(obs); });
  }
  /** Our turn and step come off the hips before the animations run and while a clip starts (it remembers the pose it finds and mixes that in: part of
   *  the turn stayed on the body), and go on again after. */
  private takeOff(): void {
    const h = this.hips, q = h?.rotationQuaternion;
    if (q && this.wrote && q.equals(this.left)) q.copyFrom(this.base);
    if (h && this.wroteP && h.position.equals(this.leftP)) h.position.copyFrom(this.baseP);
  }
  private putOn(): void {
    const h = this.hips, q = h?.rotationQuaternion;
    if (q && this.wrote && q.equals(this.base)) q.copyFrom(this.left);
    if (h && this.wroteP && h.position.equals(this.baseP)) h.position.copyFrom(this.leftP);
  }
  private wrote = false;
  private readonly base = new Quaternion();
  private readonly left = new Quaternion();
  /** Each frame of a paced strike: the rate changes over at the blow, and the turn follows the clip's own playhead. */
  private stepPace(): void {
    const e = this.evade;
    if (e && this.animator.currentGroup === e.group && !this.striking) {   // turned the way it goes, and back to the foe as it comes up
      const k = (this.animator.currentFrame - e.fromF) / Math.max(1, e.toF - e.fromF), u = (x: number): number => { const v = Math.max(0, Math.min(1, x)); return v * v * (3 - 2 * v); };
      this.aim = e.turn * u(k / 0.14) * (1 - u((k - 0.72) / 0.28)); return;
    }
    if (this.evade) { this.evade = null; if (this.hips) lowHips.delete(this.hips); }
    const p = this.pace;
    if (!p || this.animator.currentGroup !== p.group || !this.striking) { this.pace = null; this.inNow = this.inNow < 0.01 ? 0 : this.inNow * 0.82; this.aim = Math.abs(this.aim) < 0.01 ? 0 : this.aim * 0.78; return; }
    const f = this.animator.currentFrame, u = (x: number): number => { const k = Math.max(0, Math.min(1, x)); return k * k * (3 - 2 * k); };
    if (!p.hit && f >= p.contactF - 0.01) { p.hit = true;
      // from where the clip really is: what is left of it, in the time that is left of the strike as it always was
      const gone = (f - p.startF) / (p.own * p.wind), after = ((p.toF - f) / p.own) / Math.max(0.05, p.total - gone);
      p.group.speedRatio = (p.group.speedRatio * after) / p.wind; }
    const since = (f - p.contactF) / p.fps;
    this.inNow = since < 0 ? this.inFrom + (this.inTo - this.inFrom) * u((f - p.startF) / Math.max(0.5, p.contactF - p.startF)) : this.inTo * (1 - u((since - AIM_HOLD_SEC) / AIM_OUT_SEC));
    this.aim = f < p.contactF ? p.bear * u((f - p.startF) / Math.max(0.5, p.contactF - p.startF)) : p.bear * (1 - u(((f - p.contactF) / p.fps - AIM_HOLD_SEC) / AIM_OUT_SEC));
  }
  // ── lane/fight-moves (combat.modeDodgesV1): a dodge's body goes the way it travels ──
  private evade: { turn: number; fromF: number; toF: number; group: AnimationGroup | null } | null = null;
  private built = false;
  private evadeClip(c: CombatClipChoice, i: CombatAnimInput): CombatClipChoice {
    if (c.state !== 'roll' && c.state !== 'dash' && c.state !== 'dodge') return c;
    if (!this.built) {   // the clips are built on the body once, the first time a dodge asks for one
      this.built = true;
      const g = this.animator.groupFor('karate_idle_stance'), node = g?.targetedAnimations[0]?.target as TransformNode | undefined;
      const sk = node?.getScene().skeletons.find((s) => s.bones.some((b) => b.getTransformNode() === node));
      if (g && node && sk) { this.bindHips(sk.bones.map((b) => b.getTransformNode())); for (const [n, build] of Object.entries({ ...DODGE_FORM_CLIPS, karate_dash: FIGHT_MOVE_CLIPS.karate_dash })) if (!this.animator.clipNames.has(n)) { const made = build(node.getScene(), sk); if (made) this.animator.register(made); } }
    }
    const p = evadePicture(c.state === 'dash' ? 'dash' : 'roll', i.evadeWay!, this.mirrored);
    if (!this.animator.clipNames.has(p.clip)) return c;
    if (this.hips && p.clip === 'karate_shoulder_roll') lowHips.add(this.hips);
    this.evade = { turn: p.turn, fromF: 0, toF: 0, group: null };
    return { state: c.state, clip: p.clip, loop: false, fadeSec: 0.05, speedRatio: p.clipSec / ((i.evadeSec ?? p.clipSec) + EVADE_TAIL_SEC) };
  }
  get state(): CombatAnimState | null { return this.current; }
  update(input: CombatAnimInput): CombatAnimState {
    this.lastInput = input;
    // HOOPS MOTION phase 3d (final review): A PLAY FROM OUTSIDE THE TREE ENDED ITS ONE-SHOT. The animator drops a cut clip's end callback,
    // so a one-shot cut by another play() (Showdown's ultimate and Duel's round-end knockdown play on the fighter directly) never settled
    // the tree, and the get-up latch below held the fighter in `get_up` — no strike, walk or guard animated — until he was hit. The body's
    // clip is no longer the one the tree played: that one-shot is over. It settles as if it had run out, and the tree re-enters from the
    // context. Loops are left alone: they have no end to wait for, and re-entering one would fight an owner that plays every frame.
    const was = this.current, on = this.animator.currentGroup;   // (undefined: an animator stub without it — never read as a cut)
    if (was && isOneShot(was) && this.played && on !== undefined && on !== this.played) {
      this.spent = was;
      this.onSettle?.(was);
      this.current = null;
    }
    let c = chooseCombatClip(input);
    if (this.spent && c.state !== this.spent) this.spent = null;
    if (this.spent && c.state === this.spent) c = settleAfter(this.spent, input);
    const cur = this.current;
    if (cur === 'get_up' && !RISE_INTERRUPTS.has(c.state)) return cur;                       // the get-up finishes before any standing state
    if (cur === 'floor' && isReact(c.state)) c = pick('floor');                                // a flinch on the floor stays on the floor
    if (cur && FLOOR_FAMILY.has(cur) && cur !== 'get_up' && !FLOOR_FAMILY.has(c.state)) c = pick('get_up');   // the floor is left through the get-up
    // a cancelled swing into a new one: the same strike state, a new seq — replay from the top (restart), never a dedupe
    const reswing = input.strikeSeq !== undefined && input.strikeSeq !== this.strikeSeq && isStrike(c.state);
    if (input.strikeSeq !== undefined && isStrike(c.state)) this.strikeSeq = input.strikeSeq;
    if (c.state !== cur || (reswing && cur !== null && isStrike(cur))) this.enter(input.evadeWay === undefined ? c : this.evadeClip(c, input), reswing);
    this.stepPace();
    // STRIDE MATCHING, every frame. Set on the RUNNING animation, never through play(): the state-change guard above is
    // what keeps this tree stable, and a per-frame play() would restart the clip every frame.
    if (this.strideClip && input.speedMps !== undefined) {
      const want = combatRateFor(c.state, input.speedMps, this.strideAuthored);
      if (want !== null) this.animator.setPlaybackScale(this.strideClip, this.strideFilter.step(want, 1 / 60));
      // dev diagnostic: how often a MOVING fighter is actually in a stride state at all
      if (process.env.NODE_ENV === 'development' && typeof window !== 'undefined' && input.speedMps > 0.4) {
        const w = window as unknown as { __KVS_STRIDE?: Record<string, number> };
        w.__KVS_STRIDE ??= {};
        const key = want === null ? `refused:${c.state}` : `matched:${c.state}`;
        w.__KVS_STRIDE[key] = (w.__KVS_STRIDE[key] ?? 0) + 1;
      }
    }
    return c.state;
  }
  private enter(c: CombatClipChoice, restart = false): void {
    const st = c.state;
    const tok = ++this.token;
    const onEnd = isOneShot(st) ? () => {
      // Fires on a natural end — and also when a same-clip restart stops this clip (Babylon raises the group's end observable
      // from stop(); a clip the animator cuts for another is retired without it). Only the natural case is ours: the tree must
      // still be sitting in this state.
      if (this.current !== st || this.token !== tok) return;
      this.spent = st;
      this.onSettle?.(st);
      this.enter(settleAfter(st, this.lastInput ?? EMPTY_INPUT));
    } : undefined;
    const opts = { loop: c.loop, fadeSec: c.fadeSec, ...(c.speedRatio === undefined ? {} : { speedRatio: c.speedRatio }), ...(restart ? { restart: true } : {}) };
    const read = isStrike(st) && this.lastInput?.strikeHitSec !== undefined && strikeSyncOn() ? this.readOf(c.clip) : null;
    const pace = read ? paceStrike(read.r, (c.speedRatio ?? 1) * read.k, this.lastInput!.strikeHitSec!) : null;
    if (read && pace) Object.assign(opts, { speedRatio: pace.wind / read.k, from01: Math.min(0.95, pace.startSec / read.r.clipSec) });
    this.takeOff();
    this.played = this.animator.play(c.clip, onEnd ? { ...opts, onEnd } : opts) ?? null;
    this.putOn();
    this.pace = null;
    const g = this.played;
    if (this.evade && !this.evade.group && g) { this.evade.group = g; this.evade.fromF = g.from; this.evade.toF = g.to; }
    if (read && pace && g && g.targetedAnimations?.length) {
      this.bindHips(g.targetedAnimations.map((t) => t.target as TransformNode));
      this.inFrom = this.inNow; this.inTo = this.lastInput?.strikeDistM === undefined ? 0 : reachStep(this.lastInput.strikeDistM, read.r.reachM, this.lastInput.strikeHitSec!);
      const span = g.to - g.from, at = (sec: number): number => g.from + (sec / read.r.clipSec) * span;
      this.pace = { contactF: at(read.r.contactSec), startF: at(pace.startSec), fps: span / read.r.clipSec, own: g.targetedAnimations[0].animation.framePerSecond, toF: g.to, total: span / g.targetedAnimations[0].animation.framePerSecond / ((c.speedRatio ?? 1) * read.k), wind: pace.wind, group: g, hit: false,
        bear: this.lastInput?.strikeTurned ? 0 : (read.r.bearDeg * Math.PI / 180) * (this.mirrored ? 1 : -1) };
    }
    // remember what this loop was authored at, so stride matching can scale it while KEEPING ITS SIGN (walk_back is
    // the guard step at −1: the same cadence played backwards)
    this.strideAuthored = c.speedRatio ?? 1;
    this.strideClip = c.loop ? c.clip : null;
    const r0 = combatRateFor(st, this.lastInput?.speedMps ?? 0, this.strideAuthored);
    if (r0 !== null) this.strideFilter.set(r0);
    this.current = st;
  }
  /** One-beat states must be re-playable: call when the beat ends or a NEW beat of the same kind lands. */
  clearBeat(...states: CombatAnimState[]): void {
    if (this.current && states.includes(this.current)) this.current = null;
    if (this.spent && states.includes(this.spent)) this.spent = null;
  }
  /** True while a strike one-shot is the current state (the mode's "mid-swing"). */
  get striking(): boolean { return this.current !== null && isStrike(this.current); }
  reset(): void { if (this.hips) lowHips.delete(this.hips); this.inNow = 0; this.current = null; this.spent = null; this.lastInput = null; this.played = null; }
}

const EMPTY_INPUT: CombatAnimInput = {
  speed01: 0, dashing: false, hasWeapon: false, striking: null, blocking: false, parryFlash: false,
  guardImpactFlash: false, hitBy: null, down: false, out: false, ulting: false,
};
