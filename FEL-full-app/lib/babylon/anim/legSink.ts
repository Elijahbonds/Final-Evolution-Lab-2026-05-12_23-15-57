// legSink — LOWER THE HIPS, KEEP THE FEET (hoops-dip, 2026-10-20). The one rig operation the dip (moveDip) and the stop / start accents
// (locoAccent) share: put the hips at a height over the root (their own x, z kept), then re-solve each leg with the foot planter's two-bone
// IK so its ankle stays where every layer before put it — less `excess` (a clip's rise over the body's own height, whose feet were drawn
// under that height), never under the ankle's floor height, never raised — the knee kept in its own bend plane (forward when straight),
// the foot's turn kept. The HANDS stay where they were too (each arm re-solved from its lowered shoulder, the hand's turn kept): the ball's
// path is the carry's and root-relative, so a hand drawn lower with the body sat in the rising ball's way before the carry's reach took it
// (measured on the rig, dip without this: 1–3 frames of wrist in the ball on a crossover and a momentum cross, −6.4 / −10.5 cm; none at #375).
// Run on the after-animations pass, after the clips and moveLegs, before FootPlanting and the carry.
import { feel } from '../../feel-panel/feel';
import { Quaternion, Vector3 } from '@babylonjs/core';
import type { Scene, Skeleton, TransformNode } from '@babylonjs/core';
import { courtGame } from './clipScope';
import { findBone } from './boneLookup';
import { plantLeg } from './FootPlanting';
import { armChain, reachArm, type ArmChain } from './HandIK';
import { noteTurn } from './footUndo';

export interface SinkRig { hips: TransformNode; root: TransformNode; legs: { hip: TransformNode; knee: TransformNode; ankle: TransformNode; pole?: Vector3 | null }[]; arms: ArmChain[] }

/** hoops-p04b: the knee pole's memory (m). The pole was the clip's own bend (knee less the hip–ankle midpoint), or the ROOT's front once
 *  the bend fell under 1 cm: a leg passing through straight swapped from its own knee plane to the root's in one frame, and the thigh
 *  turned 108–123° (1v1 seed 7, the step-back's trail leg: legSink under the stop accent, then footGlide; the rig's stage tracer). Now the
 *  pole is the clip's bend plus this much of the pole this leg had last frame: the clip's own plane whenever the knee is bent (the solve
 *  stays on the clip), the last plane kept while it passes through straight, and continuous in between. A solver constant, not a feel
 *  number. **assumption:** 1 cm (the old threshold's size). Two earlier tries are measured in the lane report: dropping a "backward" bend
 *  against the root's front (a spin's legs re-solved 74–178° off), and against the leg's own foot (turned-out feet: footGlide 5 → 15 severe). */
export const KNEE_POLE_MEMORY_M = 0.01;
/** The pole for a leg's re-solve (pure): `bend` plus KNEE_POLE_MEMORY_M of `prev` (this leg's pole last frame; the body's front `fwd`
 *  the first time). Unit length; `prev` itself when there is nothing else. */
export function kneePole(bend: Vector3, prev: Vector3 | null | undefined, fwd: Vector3): Vector3 {
  return kneePoleToRef(bend, prev, fwd, new Vector3());
}
const _kpM = new Vector3();
/** kneePole into `out` (hoops-perf: the same maths; `out` may not be an input). */
export function kneePoleToRef(bend: Vector3, prev: Vector3 | null | undefined, fwd: Vector3, out: Vector3): Vector3 {
  const m = prev ?? fwd;
  const b = bend.addToRef(m.scaleToRef(KNEE_POLE_MEMORY_M, _kpM), out);
  return b.lengthSquared() > 1e-12 ? b.normalize() : b.copyFrom(m);
}

/** lane/motion-dunks, knob `anim.polishKnee` (0 = as before): THE KNEE KEEPS ITS SIDE. Each layer that puts a foot somewhere else took the knee's side
 *  from the wrong place: the glide and the foot lock from the middle between the hip and the NEW foot (a foot held a stride away from the clip's, and
 *  the knee swung 117 degrees round in a frame, in every closeout), the plant lock from the front of the body (144 degrees off the leg's own knee in a
 *  spin, all of it gone in the frame it let go). At 1 it is the clip's own knee, carried along as the leg turns to its new foot. */
export const KNEE_SIDE = 0;
export const kneeSideOn = (): boolean => feel('anim.polishKnee', KNEE_SIDE) >= 0.5;
/**
 * lane/motion-3v3-3, knob `anim.legReachOn` (0 = as before), 1v1 and 3v3 only: A HELD FOOT GOES NO FURTHER THAN ITS LEG, WITH THE LEG'S OWN KNEE. Three layers hold a
 * foot on the floor (the planter, the cut's plant lock, the polish pass's foot lock), and the glide's knee was put right alone (anim.glideKneeOn):
 *   - the planter and the plant lock pointed the knee at the front of the BODY, off the leg's own by up to 140 degrees in a turn, and the thigh turned round in the
 *     frame they took the foot or let it go (54 to 77 degrees in the spin layup, 57 in the crossover run, 138 at a catch);
 *   - in a sprint the foot lock held a foot the hips had already run past: the leg snapped straight for one frame, and the knee bent back 53 to 70 degrees in the next.
 *   - a body the game puts 68 cm further on in one frame kept its feet where they had been (a move under 80 cm was not taken for one), the legs pulled out straight;
 *   - a plant he had run past was let go of from far behind him, all of it in the fade's last frame (`FootPlant.pinLeg`).
 * It is what `anim.polishKnee` does, without that knob's other parts (no carry, no change in how a foot is let go).
 */
export const LEG_REACH_ON = 1;   // on since 2026-12-30 (the owner's "Switch on what's built", as the coordinator passed it on)
export const legReachOn = (scene: Scene): boolean => feel('anim.legReachOn', LEG_REACH_ON) >= 0.5 && courtGame(scene);
/** Has the game put this body down elsewhere (`step` m in one frame of `dt` s)? Over `far` always; with the switch on also a shorter move no runner makes. */
export const PUT_M = 0.4, PUT_MPS = 15;
export const putElsewhere = (scene: Scene, step: number, dt: number, far: number): boolean => step > far || (step > PUT_M && step > PUT_MPS * dt && legReachOn(scene));
/** Where the clip's knee stands off the line from hip to ankle (m, world), turned as that line turns to `to`. Nothing for a leg without a line. */
export const kneeSide = (hip: Vector3, knee: Vector3, ankle: Vector3, to: Vector3): Vector3 => kneeSideToRef(hip, knee, ankle, to, new Vector3());
const _ksA = new Vector3(), _ksB = new Vector3(), _ksK = new Vector3(), _ksX = new Vector3(), _ksXk = new Vector3(), _ksXxk = new Vector3();
/** kneeSide into `out` (the same maths; three layers ask it for each held leg in each frame). */
export function kneeSideToRef(hip: Vector3, knee: Vector3, ankle: Vector3, to: Vector3, out: Vector3): Vector3 {
  const a = ankle.subtractToRef(hip, _ksA), b = to.subtractToRef(hip, _ksB), k = knee.subtractToRef(hip, _ksK); if (a.lengthSquared() < 1e-8 || b.lengthSquared() < 1e-8) return out.set(0, 0, 0);
  a.normalize(); b.normalize(); k.subtractInPlace(a.scaleToRef(Vector3.Dot(k, a), _ksX)); const c = Vector3.Dot(a, b); if (c < -0.9999) return out.copyFrom(k);
  const x = Vector3.CrossToRef(a, b, _ksX);   // k + x cross k + x cross (x cross k) / (1 + c): the shortest turn that takes a to b
  const xk = Vector3.CrossToRef(x, k, _ksXk); return k.addToRef(xk, out).addInPlace(Vector3.CrossToRef(x, xk, _ksXxk).scaleInPlace(1 / (1 + c)));
}

/** How much of a pin (`w` of the way from the clip's ankle `a` to `pin`) this leg can hold from `hip`: a pin the body has run past is let go of as far as
 *  the leg is short of it, HOLD_REACH of its length. Held at any distance, the leg was dragged out straight behind him, the foot 65 cm up in the air. */
export const HOLD_REACH = 0.97;
export function holdable(hip: Vector3, a: Vector3, pin: Vector3, w: number, leg: number): number {
  const r = leg * HOLD_REACH, ox = a.x - hip.x, oy = a.y - hip.y, oz = a.z - hip.z, dx = pin.x - a.x, dz = pin.z - a.z, A = dx * dx + dz * dz, C = ox * ox + oy * oy + oz * oz - r * r;
  if (A < 1e-10) return w; const B = ox * dx + oz * dz, D = B * B - A * C; if (D <= 0) return 0;   // (the pin moves the ankle over the floor only: its height is the clip's)
  return Math.min(w, Math.max(0, (Math.sqrt(D) - B) / A));
}

// hoops-perf (2026-11-12): legPole runs per leg per frame (the sink and the foot glide): its intermediates are these scratches, the
// leg's memory is written into its own vector. The returned pole stays a fresh vector (a caller may keep it; legSink.test does): one
// allocation where there were five. Same arithmetic: each ToRef form is its allocating form's maths.
const IDENTITY_Q: Readonly<Quaternion> = Quaternion.Identity();
const _lpPrev = new Vector3(), _lpPole = new Vector3(), _lpInv = new Quaternion();
/** kneePole for one leg, its memory kept in the ROOT's frame (`leg.pole`), so a body that turned since the layer last solved this leg
 *  does not hand it a stale world direction. */
export function legPole(leg: { pole?: Vector3 | null }, bend: Vector3, root: TransformNode, fwd: Vector3): Vector3 {
  root.computeWorldMatrix(true);
  const q = root.absoluteRotationQuaternion ?? IDENTITY_Q;
  const prev = leg.pole ? leg.pole.applyRotationQuaternionToRef(q, _lpPrev) : null;
  const p = kneePoleToRef(bend, prev, fwd, _lpPole);
  const inv = Quaternion.InverseToRef(q, _lpInv);
  if (leg.pole) p.applyRotationQuaternionToRef(inv, leg.pole); else leg.pole = p.applyRotationQuaternion(inv);
  return p.clone();
}

/** The bones the sink moves on this body, or null when it has no hips or not two legs. */
export function sinkRig(skeleton: Skeleton, root: TransformNode): SinkRig | null {
  const hips = findBone(skeleton, 'Hips')?.getTransformNode() ?? null;
  const legs: SinkRig['legs'] = [];
  for (const sd of ['Left', 'Right'] as const) {
    const hip = findBone(skeleton, `${sd}UpLeg`)?.getTransformNode(), knee = findBone(skeleton, `${sd}Leg`)?.getTransformNode(), ankle = findBone(skeleton, `${sd}Foot`)?.getTransformNode();
    if (hip && knee && ankle) legs.push({ hip, knee, ankle, pole: null });   // (hoops-p04b: pole = kneePole's memory)
  }
  const arms = (['Left', 'Right'] as const).map((sd) => armChain(skeleton, sd)).filter((a): a is ArmChain => !!a);
  return hips && legs.length === 2 ? { hips, root, legs, arms } : null;
}

/** Where an ankle goes (its height over the root, pure): where the layers before put it, less the clip's rise over the base (`excess` ≥ 0
 *  only), never under the ankle's floor height — and never raised. */
export function ankleTarget(ankleY: number, excess: number, ankleFloorY: number): number {
  return Math.min(ankleY, Math.max(ankleFloorY, ankleY - Math.max(0, excess)));
}

/** The hips' height and the lower ankle's, over the root, now. */
export function sinkRead(r: SinkRig): { rootY: number; hipsY: number; lowAnkleY: number } {
  r.root.computeWorldMatrix(true); r.hips.computeWorldMatrix(true);
  const rootY = r.root.getAbsolutePosition().y;
  for (const l of r.legs) l.ankle.computeWorldMatrix(true);
  return { rootY, hipsY: r.hips.getAbsolutePosition().y - rootY, lowAnkleY: Math.min(...r.legs.map((l) => l.ankle.getAbsolutePosition().y - rootY)) };
}

const lq = (n: TransformNode): Quaternion => n.rotationQuaternion ?? Quaternion.FromEulerVector(n.rotation);
/** The hips to `hipsOverRoot`, the legs re-solved to keep the feet, the arms to keep the hands (see the header). */
export function sinkHipsKeepFeet(r: SinkRig, hipsOverRoot: number, excess: number, ankleFloorY: number): void {
  const rootY = r.root.getAbsolutePosition().y;
  // the foot's turn below the hips: thigh · shin · foot (local chain; Babylon's a.multiply(b) is outer ∘ inner) — kept through the re-solve
  // without decomposing a world rotation (the importer's reflection: TwoBoneIK's note)
  const before = r.legs.map((l) => ({ p: l.ankle.getAbsolutePosition().clone(), chain: lq(l.hip).multiply(lq(l.knee)).multiply(lq(l.ankle)) }));
  const hands = holdHands(r);
  const hp = r.hips.getAbsolutePosition().clone(); hp.y = rootY + hipsOverRoot; r.hips.setAbsolutePosition(hp); r.hips.computeWorldMatrix(true);
  const yaw = r.root.absoluteRotationQuaternion ? r.root.absoluteRotationQuaternion.toEulerAngles().y : r.root.rotation.y;
  const fwd = new Vector3(Math.sin(yaw), 0, Math.cos(yaw));
  r.legs.forEach((l, i) => {
    for (const n of [l.hip, l.knee, l.ankle]) n.computeWorldMatrix(true);
    const p0 = before[i].p;
    const tgt = new Vector3(p0.x, rootY + ankleTarget(p0.y - rootY, excess, ankleFloorY), p0.z);
    const hipP = l.hip.getAbsolutePosition(), kneeP = l.knee.getAbsolutePosition();
    const bend = kneeP.subtract(hipP.add(tgt).scale(0.5));
    plantLeg(l.hip, l.knee, l.ankle, tgt, legPole(l, bend, r.root, fwd));   // hoops-p04b: the clip's plane, held through straight
    // the foot keeps its turn (the hips only moved, so its turn under the hips is its turn in the world)
    const was = lq(l.ankle);
    l.ankle.rotationQuaternion = Quaternion.Inverse(lq(l.hip).multiply(lq(l.knee))).multiply(before[i].chain);
    noteTurn(l.ankle, was);   // lane/foot-base: this frame only
    l.ankle.computeWorldMatrix(true);
  });
  restoreHands(r, hands, true);
}

export interface HandHold { p: Vector3; chain: Quaternion }
/** Where each hand is now, and its turn under the shoulder (restoreHands puts them back). */
export function holdHands(r: SinkRig): HandHold[] {
  return r.arms.map((a) => { a.hand.computeWorldMatrix(true); return { p: a.hand.getAbsolutePosition().clone(), chain: lq(a.shoulder).multiply(lq(a.elbow)).multiply(lq(a.hand)) }; });
}
/** Each hand back where holdHands found it: the arm re-solved from wherever its shoulder is now, the elbow kept in its own bend plane (back
 *  when straight). `keepTurn`: the hand's turn under the shoulder too — its world turn as well when the frame above the shoulder has only
 *  moved (the sink); after a turn of the chest (a lean) the hand turns with it. */
export function restoreHands(r: SinkRig, held: HandHold[], keepTurn: boolean): void {
  const yaw = r.root.absoluteRotationQuaternion ? r.root.absoluteRotationQuaternion.toEulerAngles().y : r.root.rotation.y;
  const back = new Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
  r.arms.forEach((a, i) => {
    const h = held[i]; if (!h) return;
    for (const n of [a.shoulder, a.elbow, a.hand]) n.computeWorldMatrix(true);
    const sP = a.shoulder.getAbsolutePosition(), eP = a.elbow.getAbsolutePosition();
    const bend = eP.subtract(sP.add(h.p).scale(0.5));
    reachArm(a, h.p, bend.lengthSquared() > 1e-4 ? bend.normalize() : back, 1);
    if (keepTurn) {
      const was = lq(a.hand);
      a.hand.rotationQuaternion = Quaternion.Inverse(lq(a.shoulder).multiply(lq(a.elbow))).multiply(h.chain);
      noteTurn(a.hand, was);   // lane/hand-base: this frame only (no clip keys a hand, so the turns stacked)
    }
    a.hand.computeWorldMatrix(true);
  });
}
