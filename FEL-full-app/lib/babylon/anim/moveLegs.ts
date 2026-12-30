// moveLegs — THE LEGS KEEP RUNNING UNDER A HANDLE MOVE (HOOPS-GAMEPLAY H2, 2026-10-16).
//
// The owner's ask (H2: "crossing moves look and feel like real change of direction", and the open "choppy / crab walky"): a crossover
// thrown at a jog played a one-shot clip whose feet stand in a dribble stance, while the body kept travelling at 3–4 m/s (the move's
// impulse on top). FootPlanting pins a planted foot until its drift reaches maxDrift (0.32 m) — 0.09 s of travel at a jog — and lets it
// slide from there: the hoops-motion 4c gate read 6–8 cm of planted-foot slide (p90) through every crossing move, and a body that stops
// running for half a second every time it crosses the ball over. In 2K (and in a real crossover at speed) the feet keep their stride;
// the move is the ball, the arms, the hips and the shoulders.
//
// So, while a handle move's beat plays on a body that is MOVING, its legs are the locomotion loop the tree would be playing — at the
// loop's stride-matched rate, from the phase it was at — blended over the move clip's legs by speed (none standing: the clip's own split
// stance and steps; all of it from LEGS_FULL_MPS). The layer writes the leg bones' local rotations right after the clips evaluate
// (insert-first on onAfterAnimationsObservable), so everything after it — LimbDrag (the legs only airborne), FootPlanting (which pins
// these stance feet; they sweep back under the body at the stride's own speed, so the pin holds), the posture layer — reads them as the
// clip's. The hips stay the move's (its yaw is the move). When the beat ends the tree restarts the loop AT this layer's phase
// (PlayOpts.phase01) and the layer fades out under its fade-in: the stride never resets.
//
// The pure parts (which beats, how much, the phase) are exported for the tests; the rig part evaluates the loop group's own leg
// animations (Animation.evaluate) — no clip is played, so the animator's one-current-clip rule is untouched.
import { Quaternion, Vector3 } from '@babylonjs/core';
import type { AnimationGroup, Observer, Scene, Skeleton, TransformNode } from '@babylonjs/core';
import { findBone } from './boneLookup';
import { courtGame } from './clipScope';
import { feel } from '../../feel-panel/feel';

/**
 * lane/motion-3v3-3, knob `anim.pelvisEaseOn` (0 = as before), 1v1 and 3v3 only: THE BODY STOOD UP IN ONE FRAME. Under a defensive reach the loop's low pelvis is
 * written over the clip's; a handle move that starts in the middle of it (a steal, and straight into an in-and-out) let go of that pelvis, and swapped the legs to the
 * other loop's, in one frame: the hips 31 cm up, a knee 62 degrees (3v3 seed 9). At 1 both go over: the pelvis over a tenth of a second, the legs as they do between two loops.
 */
export const PELVIS_EASE_ON = 1;   // on since 2026-12-30 (the owner's "Switch on what's built", as the coordinator passed it on)
export const pelvisEaseOn = (scene: Scene): boolean => feel('anim.pelvisEaseOn', PELVIS_EASE_ON) >= 0.5 && courtGame(scene);
/** The time constant of the pelvis' way out, and how long the old loop's legs take to go (s). */
export const PELVIS_LEFT_TAU_SEC = 0.08, PELVIS_MIX_SEC = 0.14;

/** The leg bones the layer writes (the 22-bone FEL spec's names). */
export const MOVE_LEG_BONES = ['LeftUpLeg', 'LeftLeg', 'LeftFoot', 'LeftToeBase', 'RightUpLeg', 'RightLeg', 'RightFoot', 'RightToeBase'] as const;
/** The handle-move beats the legs run under: the crossing and feint moves a player throws on the move. Not the between-the-legs (its
 *  split stance IS the move — the ball goes through it), not the BTB slide (a committed sideways hop with its own skip), not the stops
 *  (the hesi, PAUSIN', the step-back: their feet plant on purpose), not the size-ups (standing). Both hands' names. */
export const MOVE_LEGS_BEAT = /^bball_(crossover|momentum_cross|behind_back|in_and_out|double_cross|shammgod)_(left|right)$|^bball_pass_(chest|lob|bounce)$/;   // (lane/motion-bar: a man who passes on the run keeps running)
/** Below this ground speed the move's own legs (m/s); from LEGS_FULL_MPS all of the loop's. A jog is ~3.7 (GEARS_HOOPS). */
export const LEGS_ON_MPS = 1.0, LEGS_FULL_MPS = 2.4;
/** Dev: `?nolegs=1` turns the layer off (the A/B on one tree). */
export const MOVE_LEGS_OFF = process.env.NODE_ENV === 'development' && typeof location !== 'undefined' && /[?&]nolegs=1/.test(location.search);
/** The weight follows its target with this time constant (s): in as the move starts, out under the loop's fade-in after it. */
export const LEGS_TAU_SEC = 0.06;

/** How much of the loop's legs at this ground speed (pure): 0 standing, 1 from LEGS_FULL_MPS, smoothstep between. */
export function legsWeightFor(speedMps: number): number {
  if (!(speedMps > LEGS_ON_MPS)) return 0;
  const t = Math.min(1, (speedMps - LEGS_ON_MPS) / (LEGS_FULL_MPS - LEGS_ON_MPS));
  return t * t * (3 - 2 * t);
}
/** The weight's step toward its target (pure, frame-rate independent). */
export function stepLegsWeight(w: number, target: number, dt: number): number {
  if (!(dt > 0)) return w;
  return target + (w - target) * Math.exp(-dt / LEGS_TAU_SEC);
}
/** The loop's phase (0..1) after `dt` at playback `rate` on a loop `durSec` long (pure). */
export function advancePhase(phase: number, dt: number, rate: number, durSec: number): number {
  if (!(durSec > 1e-4) || !(dt > 0)) return phase;
  const p = phase + (dt * Math.max(0, rate)) / durSec;
  return p - Math.floor(p);
}

/** What the tree drives the layer with each frame: the loop under the move (or none) and its stride rate, the body's ground speed. */
export interface LegsDrive { loopClip: string | null; rate: number; speedMps: number; dtSec: number;
  /** hoops-p05 (the defensive beats: basketballTree DEFENSE_LEGS_BEAT): the loop is NOT locked for the beat — a hand-up held through a
   *  slide one way and back needs the loop the body is in now. A change of loop crossfades over `fadeSec` (the old loop's legs keep
   *  stepping under it), never a one-frame swap. A handle move leaves both unset: its loop stays locked, as before. */
  free?: boolean; fadeSec?: number;
  /** hoops-p05: the loop is one the tree plays in REVERSE (the captured backpedal): the phase runs backward. */
  reverse?: boolean }

/**
 * One body's legs layer. `groupOf` resolves a clip name to this body's animation group (the animator's own resolution). Built once per
 * body; idle (no observer work beyond a weight check) whenever the body is not inside a move.
 */
const PER_SKELETON = new WeakMap<Skeleton, MoveLegs>();
export class MoveLegs {
  /** One layer per body: a mode that rebuilds its trees on a reload gets the body's existing layer back (gone with the skeleton). */
  static for(scene: Scene, skeleton: Skeleton, groupOf: (name: string) => AnimationGroup | null, playedName?: (name: string) => string): MoveLegs {
    const had = PER_SKELETON.get(skeleton); if (had) { if (playedName) had.playedName = playedName; return had; }
    const l = new MoveLegs(scene, skeleton, groupOf); PER_SKELETON.set(skeleton, l);   // (it removes its own observer once its legs are disposed)
    if (playedName) l.playedName = playedName;
    return l;
  }
  /** hoops-p05: the name the animator really PLAYS for a loop on this body (a capture for an authored name: opponentMotion.variantFor).
   *  A free (defensive) beat binds that group — the loop the tree was playing, whose playhead seeds the phase and whose stride the tree's
   *  rate is for. A handle move binds the name as asked, as it always did. Unset: the name as asked. */
  private playedName: ((name: string) => string) | null = null;
  private boundFree = false;
  private readonly legs: Set<TransformNode>;
  private obs: Observer<Scene> | null = null;
  private w = 0;
  private target = 0;
  private phase = 0;
  private group: AnimationGroup | null = null;
  private locked = false;
  private clip: string | null = null;
  private tracks: { node: TransformNode; evaluate: (frame: number) => unknown }[] = [];
  /** hoops-p05: the loop's PELVIS (the hips' turn and their place: a slide's low wide stance, the crossover run's opened hips) — written
   *  only under a free (defensive) beat, whose clips stand tall and square: the loop's legs hung from that pelvis floated 4 cm over the
   *  floor and stepped 30° off their line (slide-bench, the hand-up over a slide). A handle move keeps its own hips, as before. */
  private readonly hips: TransformNode | null;
  private hipTracks: { pos: boolean; evaluate: (frame: number) => unknown }[] = [];
  private free = false;
  /** lane/motion-3v3-3 (anim.pelvisEaseOn): how much of the pelvis is still the old loop's after it was let go of, and that loop. */
  private left = 0; private pelvis: { group: AnimationGroup; tracks: { pos: boolean; evaluate: (frame: number) => unknown }[]; phase: number } | null = null;
  private readonly scratchV = new Vector3();
  private readonly scratch = new Quaternion();
  /** hoops-p05: the loop the layer is fading OUT of under a free beat (its legs, its own phase), and how far the fade has got (0..1). */
  private prev: { group: AnimationGroup; tracks: Map<TransformNode, (frame: number) => unknown>; hipTracks: { pos: boolean; evaluate: (frame: number) => unknown }[]; phase: number } | null = null;
  private mix = 1; private mixSec = 0.14;
  private readonly scratchPrev = new Quaternion();

  constructor(private scene: Scene, skeleton: Skeleton, private groupOf: (name: string) => AnimationGroup | null) {
    this.legs = new Set(MOVE_LEG_BONES.map((n) => findBone(skeleton, n)?.getTransformNode()).filter((n): n is TransformNode => !!n));
    this.hips = findBone(skeleton, 'Hips')?.getTransformNode() ?? null;
    // insert-first: right after the clips evaluate, before every other after-animations layer (LimbDrag, FootPlanting, the posture)
    this.obs = scene.onAfterAnimationsObservable.add(() => this.apply(), undefined, true);
  }

  /** The current loop phase (0..1) — the tree restarts the loop here when the move ends. */
  get phase01(): number { return this.phase; }
  /** The weight the layer has the loop's legs at now. */
  get weight(): number { return this.w; }
  /** Is the layer writing (or fading out)? */
  get live(): boolean { return this.w > 1e-3 || this.target > 0; }

  /** The loop clip the layer is (or was last) running. */
  get loopClip(): string | null { return this.clip; }
  /** The phase a loop restarting after the move should take (PlayOpts.phase01): this layer's own for its own clip; for the other hand's
   *  twin (a `_left` loop is its right-hand loop MIRRORED at spawn, so the same stride pose sits half a cycle on) the phase + 0.5; for
   *  any other loop, none. Pure on its inputs. */
  static phaseFor(layerClip: string | null, phase: number, clip: string): number | undefined {
    if (!layerClip) return undefined;
    if (clip === layerClip) return phase;
    if (clip === `${layerClip}_left` || layerClip === `${clip}_left`) return (phase + 0.5) % 1;
    return undefined;
  }
  phaseFor(clip: string): number | undefined { return MoveLegs.phaseFor(this.clip, this.phase, clip); }
  /** Start under a move: seed the phase from the loop's own playhead (it is fading out under the beat) so the stride carries on. The
   *  loop is LOCKED for the move: the ball changing hands flips the tree's loop to its mirrored twin mid-move, and the twin's legs at
   *  the same phase are the other leg forward (the first probe: leg pops at every crossing). */
  begin(loopClip: string | null, free = false): void {
    const old = pelvisEaseOn(this.scene) && loopClip && this.group && this.tracks.length && this.w > 1e-3 ? { group: this.group, tracks: new Map(this.tracks.map((t) => [t.node, t.evaluate])), hipTracks: this.hipTracks, phase: this.phase } : null;   // lane/motion-3v3-3
    this.locked = false; this.prev = null; this.mix = 1; this.setFree(false);
    if (!loopClip) return;
    const g = this.bind(loopClip, free); this.locked = !!g;
    if (old && g) { this.prev = old; this.mix = 0; this.mixSec = PELVIS_MIX_SEC; }
    const f = (g as unknown as { animatables?: { masterFrame?: number }[] } | null)?.animatables?.[0]?.masterFrame;
    if (g && g.isPlaying && Number.isFinite(f) && g.to > g.from) this.phase = Math.min(0.999, Math.max(0, ((f as number) - g.from) / (g.to - g.from)));
  }

  /** Every frame from the tree while a move beat plays (loopClip null when the body would not be in a locomotion loop). */
  drive(d: LegsDrive): void {
    let g: AnimationGroup | null = null;
    if (d.loopClip && d.free) {
      // hoops-p05: a free beat follows the loop the body is in; the loop it leaves fades out under the new one
      if ((d.loopClip !== this.clip || !this.boundFree) && this.group && this.tracks.length && this.w > 1e-3 && (d.fadeSec ?? 0) > 0) {
        this.prev = { group: this.group, tracks: new Map(this.tracks.map((t) => [t.node, t.evaluate])), hipTracks: this.hipTracks, phase: this.phase };
        this.mix = 0; this.mixSec = d.fadeSec as number;
      }
      g = this.bind(d.loopClip, true);
    } else if (d.loopClip) {
      g = this.locked ? this.group : this.bind(d.loopClip);
      if (g && !this.locked) this.locked = true;
    }
    if (d.loopClip) this.setFree(!!d.free);   // (the pelvis rides only under a free beat; it keeps riding while that beat's weight fades)
    this.target = g && !MOVE_LEGS_OFF ? legsWeightFor(d.speedMps) : 0;
    this.w = stepLegsWeight(this.w, this.target, d.dtSec); this.stepLeft(d);
    if (g) this.phase = d.reverse ? 1 - advancePhase(1 - this.phase, d.dtSec, d.rate, this.durSec(g)) : advancePhase(this.phase, d.dtSec, d.rate, this.durSec(g));
    this.stepMix(d);
  }
  private stepMix(d: Omit<LegsDrive, 'loopClip'>): void {
    if (this.prev) {
      this.mix = d.dtSec > 0 ? Math.min(1, this.mix + d.dtSec / Math.max(1e-3, this.mixSec)) : this.mix;
      this.prev.phase = advancePhase(this.prev.phase, d.dtSec, d.rate, this.durSec(this.prev.group));
      if (this.mix >= 1) this.prev = null;
    }
  }
  /** The move is over: fade out (the tree has restarted the loop at phase01). Keeps the phase running while it fades. */
  end(d: Omit<LegsDrive, 'loopClip'>): void {
    this.target = 0; this.locked = false; if (this.prev && pelvisEaseOn(this.scene)) this.stepMix(d); else { this.prev = null; this.mix = 1; }
    this.w = stepLegsWeight(this.w, 0, d.dtSec); this.stepLeft(d);
    if (this.group) this.phase = advancePhase(this.phase, d.dtSec, d.rate, this.durSec(this.group));
    if (this.w < 1e-3) this.w = 0;
  }

  /** The pelvis rides the loop (or lets go of it). anim.pelvisEaseOn: what it has of the loop then fades, instead of going in one frame. */
  private setFree(on: boolean): void {
    if (on === this.free) return;
    if (pelvisEaseOn(this.scene) && this.w > 1e-3) { if (!on && this.group) this.pelvis = { group: this.group, tracks: this.hipTracks, phase: this.phase }; this.left += on ? -this.w : this.w; }
    this.free = on;
  }
  private stepLeft(d: { dtSec: number; rate: number }): void {
    if (!this.left) return; this.left *= Math.exp(-Math.max(0, d.dtSec) / PELVIS_LEFT_TAU_SEC); if (Math.abs(this.left) < 1e-3) { this.left = 0; this.pelvis = null; return; }
    if (this.pelvis) this.pelvis.phase = advancePhase(this.pelvis.phase, d.dtSec, d.rate, this.durSec(this.pelvis.group));
  }
  dispose(): void { if (this.obs) { this.scene.onAfterAnimationsObservable.remove(this.obs); this.obs = null; } }

  private durSec(g: AnimationGroup): number {
    const fps = g.targetedAnimations[0]?.animation.framePerSecond ?? 60;
    return (g.to - g.from) / fps;
  }
  private bind(loopClip: string, free = false): AnimationGroup | null {
    if (loopClip === this.clip && free === this.boundFree) return this.group;
    const g = this.groupOf(free && this.playedName ? this.playedName(loopClip) : loopClip);
    this.clip = loopClip; this.group = g; this.boundFree = free;
    this.tracks = g ? g.targetedAnimations
      .filter((ta) => this.legs.has(ta.target as TransformNode) && ta.animation.targetProperty === 'rotationQuaternion')
      .map((ta) => ({ node: ta.target as TransformNode, evaluate: (frame: number) => ta.animation.evaluate(frame) })) : [];
    this.hipTracks = g && this.hips ? g.targetedAnimations
      .filter((ta) => ta.target === this.hips && (ta.animation.targetProperty === 'rotationQuaternion' || ta.animation.targetProperty === 'position'))
      .map((ta) => ({ pos: ta.animation.targetProperty === 'position', evaluate: (frame: number) => ta.animation.evaluate(frame) })) : [];
    return g;
  }
  /** The pelvis the body had, on its way out (`left` of it). */
  private applyLeft(): void {
    const p = this.pelvis, hips = this.hips; if (!p || !hips || hips.isDisposed() || !(this.left > 0)) return; const frame = p.group.from + p.phase * (p.group.to - p.group.from), w = Math.min(1, this.left);
    for (const t of p.tracks) {
      if (t.pos) { const v = t.evaluate(frame) as Vector3 | null; if (v) Vector3.LerpToRef(hips.position, v, w, hips.position); }
      else { const q = t.evaluate(frame) as Quaternion | null, cur = hips.rotationQuaternion; if (q && cur) { Quaternion.SlerpToRef(cur, q, w, this.scratch); cur.copyFrom(this.scratch); } }
    }
  }
  private apply(): void {
    if (this.left && !this.free) this.applyLeft();
    if (this.w <= 1e-3 || !this.group || !this.tracks.length) return;
    if (this.tracks[0].node.isDisposed()) { this.dispose(); return; }   // the body is gone (a reload rebuilt it)
    const g = this.group, frame = g.from + this.phase * (g.to - g.from);
    const pv = this.prev, pFrame = pv ? pv.group.from + pv.phase * (pv.group.to - pv.group.from) : 0;
    const k = pv ? this.mix * this.mix * (3 - 2 * this.mix) : 1;   // (hoops-p05) the new loop's share while the old one fades out
    for (const t of this.tracks) {
      let q = t.evaluate(frame) as Quaternion | null;
      const cur = t.node.rotationQuaternion;
      if (!q || !cur) continue;
      if (pv) { const qp = pv.tracks.get(t.node)?.(pFrame) as Quaternion | null | undefined; if (qp) { Quaternion.SlerpToRef(qp, q, k, this.scratchPrev); q = this.scratchPrev; } }
      Quaternion.SlerpToRef(cur, q, this.w, this.scratch);
      cur.copyFrom(this.scratch);
    }
    // hoops-p05: under a free beat the loop's pelvis too (its turn, its place), the old loop's fading out under a change like the legs
    const hips = this.hips, w = this.left ? Math.min(1, Math.max(0, this.w + this.left)) : this.w;
    if (!this.free || !hips) return;
    for (const t of this.hipTracks) {
      const pt = pv ? pv.hipTracks.find((x) => x.pos === t.pos) : undefined;
      if (t.pos) {
        const v = t.evaluate(frame) as Vector3 | null; if (!v) continue;
        this.scratchV.copyFrom(v);
        if (pt) { const vp = pt.evaluate(pFrame) as Vector3 | null; if (vp) Vector3.LerpToRef(vp, v, k, this.scratchV); }
        Vector3.LerpToRef(hips.position, this.scratchV, w, hips.position);
      } else {
        let q = t.evaluate(frame) as Quaternion | null; const cur = hips.rotationQuaternion;
        if (!q || !cur) continue;
        if (pt) { const qp = pt.evaluate(pFrame) as Quaternion | null; if (qp) { Quaternion.SlerpToRef(qp, q, k, this.scratchPrev); q = this.scratchPrev; } }
        Quaternion.SlerpToRef(cur, q, w, this.scratch);
        cur.copyFrom(this.scratch);
      }
    }
  }
}
