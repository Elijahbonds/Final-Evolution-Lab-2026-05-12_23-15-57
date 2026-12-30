// footGlide — A FOOT ON THE FLOOR DOES NOT SKATE (hoops-dip movement pass, owner 2026-10-20: "foot sliding: measure the feet skating during
// cuts, stops and turns across 1v1 and 3v3, and plant them").
//
// Measured on the rig at #375 (1v1, the stance-foot read: the lower ankle within 3 cm of the body's floor, its travel in the WORLD a frame):
// 93 cm of it through a stop, 107 through a start, 141–165 through a cut and a reversal, 134 through the momentum cross — worst frames
// 9–18 cm. Two kinds, neither of which the foot planter (FootPlanting) holds, by design: it pins a foot the clip keeps STILL relative to the
// body and lets go of one the clip swings (HOOPS-DEPTH S7: pinning a swinging foot popped it at the drift limit):
//   · the SKIM — at a run the loops' swing foot runs its last 20–30 cm along the floor (ankle 2–5 cm up, 9–18 cm a frame) before it lands;
//   · the GLIDE — with the body (nearly) still, at the end of a stop, the start of a start and a turn in place, the loops' crossfade moves
//     BOTH feet at floor height from one stance to the next, 1–4 cm a frame for a quarter second.
// And a clip whose straight leg reaches under the floor (the momentum cross: the ankle 7.5 cm through it).
//
// So, per foot, after every other layer has drawn it:
//   · the body moving (over STILL_BODY_MPS): a foot moving over the floor is drawn OFF it — its ankle at least its floor + a clearance that
//     grows with its world speed (glideLift; nothing under GLIDE_FROM_MPS, so a planted or settling foot is untouched). A skim becomes a
//     swing that clears the floor and lands where it stops.
//   · the body still: a foot that starts to glide is HELD where it stood; when the clip has carried it STEP_TRIGGER_M away (or stopped
//     SETTLE_M away, or lifted it) it STEPS there — a STEP_SEC arc, STEP_LIFT_M high — and never while the other foot is stepping. The
//     glide becomes alternating steps, one foot always on the floor.
//   · no ankle is drawn under its own floor height (each foot's, learnt from it standing still: the rig's two feet stand 2 cm apart).
// The leg is re-solved with the planter's two-bone IK (the knee in its own bend plane), the foot's turn kept. Speeds are read from where
// the layers before drew the foot, never from this layer's own output.
//
// Visual only: nothing here reads or writes a speed, the root, a timer or the ball. Mounted LAST on the after-animations pass (after the
// planter, the dip, the posture and motion layers), so it sees the foot as drawn.
import { Quaternion, Vector3 } from '@babylonjs/core';
import type { Observer, Scene, Skeleton, TransformNode } from '@babylonjs/core';
import { findBone } from './boneLookup';
import { cleanClipsIn, cleanClipsOn } from './cleanMotion';
import { courtGame } from './clipScope';
import { plantLeg } from './FootPlanting';
import { kneeSideToRef, kneeSideOn, legPole, putElsewhere } from './legSink';
import { animDt } from './motionLayers';
import { feel } from '../../feel-panel/feel';
import { noteTurn } from './footUndo';

/** A foot moving over the floor slower than this (m/s) is left where it is drawn: a planted foot, a settling one. (new) */
export const GLIDE_FROM_MPS = 0.5;
/** …and from this speed a moving body's skimming foot gets the full clearance. (new) */
export const GLIDE_FULL_MPS = 2.0;
/** The clearance (m, the ankle over its floor height). (new) */
export const GLIDE_LIFT_M = 0.05;
/** The body counts as still under this ground speed (m/s): its gliding feet are held and stepped, not lifted. (new) */
export const STILL_BODY_MPS = 0.5;
/** A held foot steps once the clip has carried it this far (m) … (new) */
export const STEP_TRIGGER_M = 0.08;
/** … or once the clip's foot has stopped (under SETTLE_MPS) this far from it (m). (new) */
export const SETTLE_M = 0.015;
export const SETTLE_MPS = 0.2;
/** A step's time (s) and its lift at the middle (m). (new) */
export const STEP_SEC = 0.15;
export const STEP_LIFT_M = 0.04;
/** A held foot the leg misses by more than this (m: out of its reach) steps at once. */
export const HELD_MISS_M = 0.01;
/** "On the floor": the foot within this of its floor height (m). */
export const GROUND_M = 0.03;
/** The floor is learnt from a foot standing still (under this speed, m/s) … */
export const FLOOR_STILL_MPS = 0.2;
/** … within this band of heights over the root (m: a planted ankle on these bodies sits 5–8 cm up) … */
export const FLOOR_BAND_M: readonly [number, number] = [0.0, 0.12];
/** … followed over this time constant (s); a still foot more than FLOOR_HOLE_M under it is a leg through the floor, not learnt. */
export const FLOOR_TAU_SEC = 0.5;
export const FLOOR_HOLE_M = 0.02;
/** A move longer than this in one frame (m) is a teleport (a reset, a placement), not a foot or a body moving. */
export const GLIDE_TELEPORT_M = 0.8;

/**
 * PASS-2 (Dec 2 gameplay audit, "plant the feet"): feel knob `anim.stopPlant` default. 0 = off: footGlide exactly as before. 1 = THE STOP
 * PLANT — through a stop one foot stays on the floor:
 *   · a held foot does not step while the OTHER foot is off the floor (the clip has it up), unless the leg can no longer reach it
 *     (HELD_MISS_M). Measured on the stop bench (scripts/probes/hoops-gap/stop-bench.mts): the end of a stop's crossfade stepped the held
 *     foot while the clip had the other one up, so neither was planted and the stepping foot, the lower one, slid 2-5 cm a frame;
 *   · while the body BRAKES (slower than STOP_PLANT_FROM_MPS and slowing), a grounded foot the clip creeps over the floor faster than
 *     STOP_PLANT_HOLD_MPS is HELD where it stood (footGlide only holds once the body is still, and only lifts a foot over GLIDE_FROM_MPS),
 *     and a held foot does not step merely because the body is still moving.
 * Visual only, like the rest of this layer. Off by default until the owner's GO.
 */
export const STOP_PLANT_ON = 0;
/** Is the stop plant on (feel knob `anim.stopPlant`, default off)? */
export function stopPlantOn(): boolean {
  return feel('anim.stopPlant', STOP_PLANT_ON) >= 0.5;
}
/**
 * lane/motion-3v3-2: THE KNEE FLIPPED BEHIND HIM. This layer moves a foot 7 to 27 cm (a skim lifted, a glide held) and took the knee's side from the middle between
 * the hip and the NEW foot. For a leg near straight that point is behind the knee, so the thigh turned 100 to 150 degrees about its own length and back, one frame
 * each way (3v3: the stumble after an ankle breaker, the closeout step, the defensive slide; no clip does it, 18 degrees a frame at most). 1 = the clip's own knee, carried
 * along as the leg turns to its new foot (legSink.kneeSide), whatever `anim.polishKnee` says. Feel knob `anim.glideKneeOn`, 1v1 and 3v3 only. The foot lands where it did.
 */
export const GLIDE_KNEE_ON = 1;   // the owner, "Yes to the picks", 2026-12-29
/** (animPolish's foot lock asks too: it took the knee's side from the same middle, and turned a hesitation's thigh half round and back.) */
export const glideKneeOn = (scene: Scene): boolean => feel('anim.glideKneeOn', GLIDE_KNEE_ON) >= 0.5 && courtGame(scene);
/** The stop plant: the body starts to count as braking under this ground speed (m/s), slowing harder than STOP_PLANT_DECEL_MPS2 … (new) */
export const STOP_PLANT_FROM_MPS = 4.5;
export const STOP_PLANT_DECEL_MPS2 = 3;
/** … and stops counting once it is still, or STOP_PLANT_REGAIN_MPS faster than the slowest it got while braking (it set off again). (new) */
export const STOP_PLANT_REGAIN_MPS = 0.2;
/** The other foot counts as on the floor only while the clip is not lifting it faster than this (m a frame: the probes' "rising"). (new) */
export const STOP_PLANT_RISE_M = 0.002;
/** …and while it brakes, a grounded foot moving faster than this over the floor (m/s) is held. (new) */
export const STOP_PLANT_HOLD_MPS = 0.15;

const smooth = (a: number, b: number, x: number): number => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
/** The root this far over where it stands counts as in the air (m). (lane/motion-bar) */
const AIR_RISE_M = 0.015;
/** A height the root keeps this long is where it stands (s). (lane/motion-bar) */
const AIR_LEVEL_SEC = 0.5;
/** Bodies their mode has in the air right now, by their root (a whole dunk take, modes/DunkMode): no foot of theirs is on a floor, whatever the knob says. The
 *  slam's freeze stopped the root in mid-air, one shoe was locked there, dragged after him down the fall and let go of with a kick. (lane/motion-dunks) */
const flownBodies = new WeakSet<TransformNode>();
export function setBodyFlown(root: TransformNode, on: boolean): void { if (on) flownBodies.add(root); else flownBodies.delete(root); }
/** How far a body is over where it stands: the lowest its root has been, or a height it stays at. 0 while anim.cleanClipsOn is 0. (lane/motion-bar) */
export class AirRise {
  private last = NaN; private level = NaN; private sec = 0;
  constructor(private readonly root: TransformNode | null = null) {}
  /** The rise this frame (m), 0 when it is on the floor. */
  at(rootY: number, dt: number): number {
    this.sec = Math.abs(rootY - this.last) < 1e-4 ? this.sec + dt : 0; this.last = rootY;
    const flown = !!this.root && flownBodies.has(this.root);   // (stopped in the air by the slam is not standing there)
    if (!(rootY >= this.level) || (this.sec > AIR_LEVEL_SEC && !flown)) this.level = rootY;
    const rise = flown || cleanClipsIn(this.root?.getScene?.() ?? {}) ? rootY - this.level : 0; return rise > AIR_RISE_M ? rise : 0;
  }
}
/** The clearance (m) for a foot moving at `speedMps` over the floor (pure). */
export const glideLift = (speedMps: number): number => GLIDE_LIFT_M * smooth(GLIDE_FROM_MPS, GLIDE_FULL_MPS, speedMps);
/** A moving body's ankle height over the root (pure): never under the floor, at least the floor + the clearance while the foot moves. */
export const glideAnkleY = (ankleY: number, floorY: number, speedMps: number): number => Math.max(ankleY, floorY + glideLift(speedMps));
/** A step's lift at progress u (0..1, pure): 0 at both ends. */
export const stepArc = (u: number): number => (u <= 0 || u >= 1 ? 0 : STEP_LIFT_M * Math.sin(Math.PI * u));

export type FootMode = 'free' | 'held' | 'step';
export interface FootState { mode: FootMode; from: { x: number; y: number; z: number }; t: number; drawn: { x: number; y: number; z: number } | null }
export const footIdle = (): FootState => ({ mode: 'free', from: { x: 0, y: 0, z: 0 }, t: 0, drawn: null });
export interface FootIn {
  /** Where the layers before drew the ankle (world), and its height over the root. */
  c: { x: number; y: number; z: number }; h: number;
  /** Its world speed (m/s), this foot's floor height over the root (NaN: not learnt yet), the root's height. */
  v: number; floor: number; rootY: number;
  bodyStill: boolean; otherStepping: boolean; dt: number;
  /** PASS-2 (anim.stopPlant): the stop plant is on, the body is braking, the other foot is on the floor. Read only when `plant` is true. */
  plant?: boolean; braking?: boolean; otherGrounded?: boolean;
}
/** One foot, one frame (pure): where to draw its ankle (world), or null to leave it as the layers before drew it. Mutates `s`. */
export function stepFoot(s: FootState, i: FootIn): { x: number; y: number; z: number } | null {
  const known = Number.isFinite(i.floor);
  const floorW = known ? i.rootY + i.floor : -Infinity;
  const grounded = known && i.h < i.floor + GROUND_M;
  const startStep = () => { s.mode = 'step'; s.t = 0; s.from = { ...(s.drawn ?? i.c) }; };
  if (i.plant) {
    // PASS-2 (anim.stopPlant on): a braking body holds its creeping grounded feet too, and a held foot waits for the other foot to be down
    const braking = !i.bodyStill && !!i.braking;
    if (s.mode === 'held' && !i.bodyStill && !braking) startStep();
    if (s.mode === 'free' && grounded && ((i.bodyStill && i.v > GLIDE_FROM_MPS) || (braking && i.v > STOP_PLANT_HOLD_MPS))) { s.mode = 'held'; s.from = { ...(s.drawn ?? i.c) }; }
  } else {
    if (s.mode === 'held' && !i.bodyStill) startStep();   // the body set off: a held foot steps to where the clip has it
    if (s.mode === 'free' && i.bodyStill && grounded && i.v > GLIDE_FROM_MPS) { s.mode = 'held'; s.from = { ...(s.drawn ?? i.c) }; }
  }
  if (s.mode === 'held') {
    const drift = Math.hypot(i.c.x - s.from.x, i.c.z - s.from.z);
    const waitForOther = !!i.plant && grounded && !i.otherGrounded;   // PASS-2: the other foot is up — this one stays planted
    if (!i.otherStepping && !waitForOther && (!grounded || drift > STEP_TRIGGER_M || (i.v < SETTLE_MPS && drift > SETTLE_M))) startStep();
    else if (i.v < SETTLE_MPS && drift <= SETTLE_M) s.mode = 'free';   // the clip came to rest under the pin: nothing to step
    else { const held = { x: s.from.x, y: Math.max(i.c.y, floorW), z: s.from.z }; s.drawn = { ...held }; return held; }   // held where it stood, at the clip's height (a heel it lifts), never under the floor
  }
  let out: { x: number; y: number; z: number };
  if (s.mode === 'step') {
    s.t += i.dt; const u = Math.min(1, s.t / STEP_SEC), e = u * u * (3 - 2 * u);
    const cy = Math.max(i.c.y, floorW);
    out = { x: s.from.x + (i.c.x - s.from.x) * e, y: s.from.y + (cy - s.from.y) * e + stepArc(u), z: s.from.z + (i.c.z - s.from.z) * e };
    if (u >= 1) s.mode = 'free';
  } else {
    const y = i.bodyStill || !known ? Math.max(i.c.y, floorW) : i.rootY + glideAnkleY(i.h, i.floor, i.v);
    out = { x: i.c.x, y, z: i.c.z };
  }
  s.drawn = { ...out };
  return out.y > i.c.y + 1e-4 || out.x !== i.c.x || out.z !== i.c.z ? out : null;
}

interface Leg { hip: TransformNode; knee: TransformNode; ankle: TransformNode; pole: Vector3 | null; last: Vector3; seen: boolean; floor: number; s: FootState; /** PASS-2: the clip's ankle height over the root last frame and whether it is rising (read only with anim.stopPlant on). */ lastH?: number; rising?: boolean }
const lq = (n: TransformNode): Quaternion => n.rotationQuaternion ?? Quaternion.FromEulerVector(n.rotation);
const PER_SKELETON = new WeakMap<Skeleton, FootGlide>();

/** One body's glide guard. */
export class FootGlide {
  static for(scene: Scene, skeleton: Skeleton, root: TransformNode): FootGlide {
    const had = PER_SKELETON.get(skeleton); if (had) return had;
    const g = new FootGlide(scene, skeleton, root); PER_SKELETON.set(skeleton, g); return g;
  }
  private obs: Observer<Scene> | null;
  private readonly legs: Leg[] = [];
  private lastRoot = new Vector3(); private rootSeen = false; private readonly air: AirRise;
  /** PASS-2 (anim.stopPlant): the root's ground speed on the last frame (m/s), the braking latch and the slowest speed while it held. */
  private lastRootMps = 0; private brakingLatch = false; private brakeMinMps = Infinity;
  /** Each foot's mode and how far it was moved from where the layers before drew it on the last frame (m) — the probe's and the tests' read. */
  modes: FootMode[] = ['free', 'free'];
  moved: [number, number] = [0, 0];
  /** Each foot's floor height over the root (NaN until it has stood still). */
  get floors(): number[] { return this.legs.map((l) => l.floor); }

  constructor(private scene: Scene, skeleton: Skeleton, private root: TransformNode) {
    this.air = new AirRise(root);
    for (const sd of ['Left', 'Right'] as const) {
      const hip = findBone(skeleton, `${sd}UpLeg`)?.getTransformNode(), knee = findBone(skeleton, `${sd}Leg`)?.getTransformNode(), ankle = findBone(skeleton, `${sd}Foot`)?.getTransformNode();
      if (hip && knee && ankle) this.legs.push({ hip, knee, ankle, pole: null, last: new Vector3(), seen: false, floor: NaN, s: footIdle() });
    }
    this.obs = this.legs.length === 2 ? scene.onAfterAnimationsObservable.add(() => this.apply()) : null;
  }
  dispose(): void { if (this.obs) { this.scene.onAfterAnimationsObservable.remove(this.obs); this.obs = null; } }

  // hoops-perf (2026-11-12): the frame's intermediates are this body's own scratches (the 3v3 heap profile had footGlide at ~1.1 MB a
  // game second: a forward vector, the per-leg reads, three arrays, the target, the chain quaternions and the bend vectors every frame).
  // Same arithmetic in the same order: each ToRef form is its allocating form's own maths (Babylon's a.multiply(b) is
  // a.multiplyToRef(b, new)); the foot's input is still a fresh-valued Vector3 read before either leg moves.
  private readonly fwd = new Vector3();
  private readonly ins = [{ p: new Vector3(), v: 0, h: 0 }, { p: new Vector3(), v: 0, h: 0 }];
  private readonly tgt = new Vector3();
  private readonly q1 = new Quaternion(); private readonly q2 = new Quaternion(); private readonly q3 = new Quaternion();
  private readonly b1 = new Vector3(); private readonly b2 = new Vector3();

  private apply(): void {
    if (this.root.isDisposed()) { this.dispose(); return; }   // the body is gone
    const dt = animDt(this.scene.getEngine().getDeltaTime() / 1000, this.scene.animationTimeScale);
    if (!(dt > 0)) return;   // a frame with no time in it: the layers' pose stands
    this.root.computeWorldMatrix(true);
    const rp = this.root.getAbsolutePosition(), rootY = rp.y;
    const rootStep = this.rootSeen ? Math.hypot(rp.x - this.lastRoot.x, rp.z - this.lastRoot.z) : 0;
    this.lastRoot.copyFrom(rp); this.rootSeen = true;
    // lane/motion-bar: a body its mode has in the air (a jump shot's rise, a layup's hop). The floor stayed where it was, so it is that much
    // further under the root; without this the layer held the feet 7 cm under the ROOT and a jump shot flew with its knees bent. Only the
    // cleaned clips let the legs hang (anim.cleanClipsOn): off, or in a locked mode, `rise` is 0 and nothing here changes.
    const rise = this.air.at(rootY, dt), up = rise > 0;
    const placed = putElsewhere(this.scene, rootStep, dt, GLIDE_TELEPORT_M);
    const bodyStill = placed || rootStep / dt < STILL_BODY_MPS;
    // PASS-2 (anim.stopPlant): braking latches when the body, under STOP_PLANT_FROM_MPS, slows harder than STOP_PLANT_DECEL_MPS2; it lets
    // go once the body is still or speeds up again (read only with the knob on: off, none of this runs)
    const plant = stopPlantOn();
    let braking = false;
    if (plant) {
      const rootMps = placed ? 0 : rootStep / dt;
      if (bodyStill) { this.brakingLatch = false; this.brakeMinMps = Infinity; }
      else if (!this.brakingLatch && rootMps < STOP_PLANT_FROM_MPS && (this.lastRootMps - rootMps) / dt > STOP_PLANT_DECEL_MPS2) { this.brakingLatch = true; this.brakeMinMps = rootMps; }
      else if (this.brakingLatch) { this.brakeMinMps = Math.min(this.brakeMinMps, rootMps); if (rootMps > this.brakeMinMps + STOP_PLANT_REGAIN_MPS) { this.brakingLatch = false; this.brakeMinMps = Infinity; } }
      this.lastRootMps = rootMps;
      braking = this.brakingLatch;
    }
    const yaw = this.root.absoluteRotationQuaternion ? this.root.absoluteRotationQuaternion.toEulerAngles().y : this.root.rotation.y;
    const fwd = this.fwd.set(Math.sin(yaw), 0, Math.cos(yaw));
    // the clip's ankles first (both, before either is moved: a step waits on the other foot's mode)
    const ins = this.ins;
    for (let k = 0; k < this.legs.length; k++) {
      const l = this.legs[k];
      l.hip.computeWorldMatrix(true); l.knee.computeWorldMatrix(true); l.ankle.computeWorldMatrix(true);
      const p = ins[k].p.copyFrom(l.ankle.getAbsolutePosition());
      const step = l.seen ? Math.hypot(p.x - l.last.x, p.z - l.last.z) : 0;
      const jumped = placed || step > GLIDE_TELEPORT_M;
      if (jumped) l.s = footIdle();
      l.last.copyFrom(p); l.seen = true;
      const v = jumped ? 0 : step / dt, h = p.y - rootY;
      // (a still foot well under the floor already learnt is a clip's leg through it, not the floor: not learnt)
      if (!up && v < FLOOR_STILL_MPS && h >= FLOOR_BAND_M[0] && h <= FLOOR_BAND_M[1] && !(h < l.floor - FLOOR_HOLE_M))
        l.floor = Number.isFinite(l.floor) ? l.floor + (h - l.floor) * (1 - Math.exp(-dt / FLOOR_TAU_SEC)) : h;
      ins[k].v = v; ins[k].h = h;
      if (plant) { l.rising = !jumped && l.lastH !== undefined && h - l.lastH > STOP_PLANT_RISE_M; l.lastH = h; }   // PASS-2 (knob on only)
    }
    const ownKnee = kneeSideOn(this.scene) || glideKneeOn(this.scene);
    const stepping0 = this.legs[0].s.mode === 'step', stepping1 = this.legs[1].s.mode === 'step';
    for (let i = 0; i < this.legs.length; i++) {
      const l = this.legs[i];
      const o = this.legs[1 - i];
      const tgt = stepFoot(l.s, plant
        ? { c: ins[i].p, h: ins[i].h, v: ins[i].v, floor: up ? l.floor - rise : l.floor, rootY, bodyStill, otherStepping: (i === 0 ? stepping1 : stepping0) || o.s.mode === 'step', dt, plant, braking, otherGrounded: Number.isFinite(o.floor) && ins[1 - i].h < o.floor + GROUND_M && !o.rising }
        : { c: ins[i].p, h: ins[i].h, v: ins[i].v, floor: up ? l.floor - rise : l.floor, rootY, bodyStill, otherStepping: (i === 0 ? stepping1 : stepping0) || this.legs[1 - i].s.mode === 'step', dt });
      this.modes[i] = l.s.mode; this.moved[i] = 0;
      if (!tgt) continue;
      const t = this.tgt.set(tgt.x, tgt.y, tgt.z); this.moved[i] = Vector3.Distance(t, ins[i].p);
      const chain = lq(l.hip).multiplyToRef(lq(l.knee), this.q1).multiplyToRef(lq(l.ankle), this.q2);
      const bend = l.knee.getAbsolutePosition().subtractToRef(l.hip.getAbsolutePosition().addToRef(t, this.b1).scaleInPlace(0.5), this.b2);
      if (ownKnee) kneeSideToRef(l.hip.getAbsolutePosition(), l.knee.getAbsolutePosition(), ins[i].p, t, bend);   // lane/motion-dunks
      const miss = plantLeg(l.hip, l.knee, l.ankle, t, legPole(l, bend, this.root, fwd));   // hoops-p04b: legSink's pole (the clip's plane, held through straight)
      // a held foot the leg can no longer reach (the hips moved off it) steps from where the leg could put it
      if (l.s.mode === 'held' && miss > HELD_MISS_M) { l.ankle.computeWorldMatrix(true); const a = l.ankle.getAbsolutePosition(); l.s.mode = 'step'; l.s.t = 0; l.s.from = { x: a.x, y: a.y, z: a.z }; l.s.drawn = { ...l.s.from }; }
      // the foot keeps its turn (the hips did not move: its turn under the hips is its turn in the world). A FRESH quaternion on the
      // node, as before (a reference anything kept to the old one must not see this write).
      const was = lq(l.ankle);
      l.ankle.rotationQuaternion = Quaternion.InverseToRef(lq(l.hip).multiplyToRef(lq(l.knee), this.q3), this.q3).multiply(chain);
      noteTurn(l.ankle, was);   // lane/foot-base: this frame only (a clip without foot keys stacked it)
      l.ankle.computeWorldMatrix(true);
    }
  }
}
