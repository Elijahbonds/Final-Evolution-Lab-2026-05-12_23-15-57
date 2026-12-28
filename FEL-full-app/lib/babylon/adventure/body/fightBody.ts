/**
 * FIGHT BODY (lane/fight-moves, 2026-12-28; Babylon): puts fightLook.ts's choice on a skinned body. movement/view.ts owns the body's clips and
 * asks this first: `step` returns the clip the WHOLE body plays (view.ts plays it in place of the movement clip), or null when the movement
 * clip stands. A strike, guard or cast thrown on the run is the TOP HALF only: the legs keep the running clip and the layer here lays the
 * fight clip's spine, neck, arms and hands over it after the animations of the frame, at exactly the moment the fight's own clock is at.
 * It lives outside combat/ because everything there but view.ts is pure (combat/view.test.ts).
 * It allocates nothing per frame and evaluates nothing while no fight clip is on.
 */

import { Matrix, Quaternion, Vector3 } from '@babylonjs/core';
import type { AnimationGroup, IAnimationKey, Observer, Scene, Skeleton, TransformNode } from '@babylonjs/core';
import type { CharacterAnimator } from '@/lib/babylon/anim/CharacterAnimator';
import { boneNode } from '@/lib/babylon/anim/boneLookup';
import { UPPER_RE } from '@/lib/babylon/anim/captureClip';
import { DODGE_FORM_CLIPS, FIGHT_MOVE_CLIPS } from '@/lib/babylon/anim/authored/fightMoves';
import type { AdventureActor } from '../contracts';
import { dodgeFormsOn } from '../combat/dash';
import { fightStateOf } from '../combat/fightState';
import { FightLook, type FightPose } from '../combat/fightLook';
import { castReadOf, fightBodyOn, targetOf } from '../combat/fightNotes';
import { chargingOf } from '../combat/strikeForms';

/** How fast the top half takes a fight clip and lets go of it, seconds. [TUNE] */
export const OVER_IN_SEC = 0.05, OVER_OUT_SEC = 0.14, OVER_SWAP_SEC = 0.06;

interface OverTrack { node: TransformNode; keys: IAnimationKey[]; i: number; slot: number }
interface OverClip { tracks: OverTrack[]; from: number; fps: number }

/** The top half of one clip over whatever is playing. */
class UpperOver {
  weight = 0;
  private on = false;
  private clip: OverClip | null = null;
  private at = 0;
  private swapT = 1;
  private readonly clips = new Map<string, OverClip | null>();
  private readonly nodes: TransformNode[] = [];
  /** What each bone last showed from this layer, and what it showed when the clip changed under it. */
  private readonly last: Quaternion[] = [];
  private readonly was: Quaternion[] = [];
  /** What each bone had before this layer wrote it, and what it was left with. A clip drives only some of the bones: one that no clip has written
   *  since is put back first, or every frame's turn would add to the last one's (the chest went slowly round). */
  private readonly base: Quaternion[] = [];
  private readonly left: Quaternion[] = [];
  private readonly wrote: boolean[] = [];
  private spineSlots: number[] = [];
  private slotOf(node: TransformNode): number {
    let slot = this.nodes.indexOf(node);
    if (slot < 0) { slot = this.nodes.length; this.nodes.push(node); this.wrote.push(false); for (const l of [this.last, this.was, this.base, this.left]) l.push(new Quaternion()); }
    return slot;
  }
  private keep(slot: number): void { const q = this.nodes[slot].rotationQuaternion; if (q && !this.wrote[slot]) { this.base[slot].copyFrom(q); this.wrote[slot] = true; } }
  private putBack(): void {
    for (let i = 0; i < this.nodes.length; i++) {
      if (!this.wrote[i]) continue;
      const q = this.nodes[i].rotationQuaternion; this.wrote[i] = false;
      if (q && q.equals(this.left[i])) q.copyFrom(this.base[i]);
    }
  }
  private readonly q = new Quaternion();
  private obs: Observer<Scene> | null;
  /** The trunk's turn over the hips, rad: shared by the three spine bones, about the body's own upright. */
  twist = 0;
  private spine: TransformNode[] = [];
  private hips: TransformNode | null = null;
  private readonly up = new Vector3(0, 1, 0);
  private readonly axis = new Vector3();
  private readonly acc = new Quaternion(); private readonly inv = new Quaternion(); private readonly tw = new Quaternion();
  /** The rig's spine, and which way is up in the space the hips hang in (a mirrored root turns the other way round). */
  rig(sk: Skeleton): void {
    this.hips = boneNode(sk, 'Hips') as TransformNode | null;
    this.spine = ['Spine', 'Spine1', 'Spine2'].map((n) => boneNode(sk, n) as TransformNode | null).filter((n): n is TransformNode => !!n);
    this.spineSlots = this.spine.map((n) => this.slotOf(n));
    const base = this.hips?.parent as TransformNode | null; if (!base) return;
    const m = base.computeWorldMatrix(true);
    Vector3.TransformNormalToRef(Vector3.UpReadOnly, Matrix.Invert(m), this.up);
    this.up.normalize().scaleInPlace(m.determinant() < 0 ? -1 : 1);
  }
  constructor(private readonly scene: Scene, private readonly groupOf: (name: string) => AnimationGroup | null) {
    this.obs = scene.onAfterAnimationsObservable.add(() => this.write());
  }
  show(name: string, atSec: number, fresh: boolean): void {
    const c = this.clipOf(name);
    if (!c) { this.on = false; return; }
    if (this.weight > 0.01 && (fresh || c !== this.clip)) { for (let i = 0; i < this.last.length; i++) this.was[i].copyFrom(this.last[i]); this.swapT = 0; }
    this.clip = c; this.at = atSec; this.on = true;
  }
  hide(): void { this.on = false; }
  tick(dt: number): void {
    this.weight = this.on ? Math.min(1, this.weight + dt / OVER_IN_SEC) : Math.max(0, this.weight - dt / OVER_OUT_SEC);
    this.swapT = Math.min(1, this.swapT + dt / OVER_SWAP_SEC);
  }
  private clipOf(name: string): OverClip | null {
    const hit = this.clips.get(name);
    if (hit !== undefined) return hit;
    const g = this.groupOf(name), tracks: OverTrack[] = [];
    if (g) for (const ta of g.targetedAnimations) {
      const node = ta.target as TransformNode;
      if (ta.animation.targetProperty !== 'rotationQuaternion' || !UPPER_RE.test(node.name)) continue;
      tracks.push({ node, keys: ta.animation.getKeys(), i: 0, slot: this.slotOf(node) });
    }
    const c = g && tracks.length ? { tracks, from: g.from, fps: g.targetedAnimations[0].animation.framePerSecond } : null;
    this.clips.set(name, c);
    return c;
  }
  private write(): void {
    this.putBack();
    const c = this.clip, w = this.weight;
    if (!c || w <= 0) return;
    const f = c.from + this.at * c.fps, ease = w * w * (3 - 2 * w), sw = this.swapT;
    for (const t of c.tracks) {
      const k = t.keys, n = k.length, rq = t.node.rotationQuaternion;
      if (!rq || !n) continue;
      this.keep(t.slot);
      let i = t.i < n && k[t.i].frame <= f ? t.i : 0;
      while (i + 1 < n && k[i + 1].frame <= f) i++;
      t.i = i;
      if (i + 1 >= n || f <= k[i].frame) this.q.copyFrom(k[i].value as Quaternion);
      else Quaternion.SlerpToRef(k[i].value as Quaternion, k[i + 1].value as Quaternion, (f - k[i].frame) / (k[i + 1].frame - k[i].frame), this.q);
      if (sw < 1) Quaternion.SlerpToRef(this.was[t.slot], this.q, sw, this.q);
      this.last[t.slot].copyFrom(this.q);
      if (ease >= 1) rq.copyFrom(this.q); else Quaternion.SlerpToRef(rq, this.q, ease, rq);
    }
    this.turnTrunk(this.twist * ease);
    for (let i = 0; i < this.nodes.length; i++) if (this.wrote[i]) this.left[i].copyFrom(this.nodes[i].rotationQuaternion!);
  }
  private turnTrunk(rad: number): void {
    const h = this.hips?.rotationQuaternion; if (!h || !this.spine.length || Math.abs(rad) < 1e-3) return;
    this.acc.copyFrom(h);
    for (const slot of this.spineSlots) this.keep(slot);
    for (const n of this.spine) {
      const q = n.rotationQuaternion; if (!q) return;
      this.inv.copyFrom(this.acc).conjugateInPlace();
      this.up.rotateByQuaternionToRef(this.inv, this.axis);
      Quaternion.RotationAxisToRef(this.axis, rad / this.spine.length, this.tw);
      this.tw.multiplyToRef(q, q);
      this.acc.multiplyToRef(q, this.acc);
    }
  }
  dispose(): void { if (this.obs) { this.scene.onAfterAnimationsObservable.remove(this.obs); this.obs = null; } this.clip = null; this.weight = 0; }
}

export interface FightBody {
  /** The clip the whole body plays now, or null (the movement clip stands; the top half may still be fighting over it). */
  step(a: AdventureActor, speedMps: number, dtSec: number): FightPose | null;
  /** The body's extra turn this frame (rad), or null. */
  readonly yaw: number | null;
  /** -1 while the legs run backwards under a locked body (knob combat.lockFeet), else 1. */
  readonly gait: 1 | -1;
  /** What the top half shows over the legs, for a probe: the clip and its weight. */
  readonly over: { clip: string | null; weight: number };
  dispose(): void;
}

/** Null for a stand-in body (a creature, a test's stub): it has no clips to fight with. */
export function bindFightBody(animator: Pick<CharacterAnimator, 'play' | 'setSpeed'>, scene: Scene | null | undefined): FightBody | null {
  const rig = animator as Partial<CharacterAnimator> as CharacterAnimator;
  if (!scene || !rig.groupFor || !rig.register || !rig.clipNames?.size) return null;
  const look = new FightLook();
  let over: UpperOver | null = null, skeleton: Skeleton | null | undefined;
  let yaw: number | null = null, overSeq = -1, gait: 1 | -1 = 1;
  const shown = { clip: null as string | null, weight: 0 };
  /** This file's own clips are built on the body once, on its first frame (a load frame, never mid-fight). */
  const ready = (): void => {
    if (skeleton !== undefined) return;
    const node = rig.groupFor('idle_stand')?.targetedAnimations[0]?.target as TransformNode | undefined;
    skeleton = scene.skeletons.find((s) => s.bones.some((b) => b.getTransformNode() === node)) ?? null;
    if (!skeleton) return;
    const base = (boneNode(skeleton, 'Hips') as TransformNode | null)?.parent as TransformNode | null;
    // A spawned body is drawn as a mirror image: CharacterLibrary.spawn sets the model's root turn and scale, and with them goes the importer's
    // left-right conversion, so the bones named Right are on the body's left (scripts/probes/fight-moves/sides.ts reads the file, the rig's rows the game).
    look.mirrored = !!base && base.computeWorldMatrix(true).determinant() > 0;
    const own = dodgeFormsOn() ? { ...FIGHT_MOVE_CLIPS, ...DODGE_FORM_CLIPS } : FIGHT_MOVE_CLIPS;
    for (const name of Object.keys(own)) {
      if (rig.clipNames.has(name)) continue;
      const g = own[name](scene, skeleton);
      if (g) rig.register(g);
    }
  };
  return {
    get yaw() { return yaw; },
    get gait() { return gait; },
    get over() { shown.weight = over?.weight ?? 0; if (shown.weight <= 0) shown.clip = null; return shown; },
    step(a, speedMps, dtSec) {
      if (!fightBodyOn()) { yaw = null; gait = 1; over?.hide(); over?.tick(dtSec); return null; }
      ready();
      const fs = fightStateOf(a);
      const p = look.step(a, fs, castReadOf(a), fs.move ? targetOf(a)?.pos ?? null : null, speedMps, dtSec, chargingOf(a));
      yaw = p ? p.yaw : null; gait = p ? p.gait : 1;
      if (p?.upper) {
        if (!over) { over = new UpperOver(scene, (n) => rig.groupFor(n)); if (skeleton) over.rig(skeleton); }
        over.twist = p.twist;
        over.show(p.clip, p.atSec, p.seq !== overSeq);
        overSeq = p.seq; shown.clip = p.clip;
      } else over?.hide();
      over?.tick(dtSec);
      return p && !p.upper ? p : null;
    },
    dispose() { over?.dispose(); over = null; yaw = null; },
  };
}
