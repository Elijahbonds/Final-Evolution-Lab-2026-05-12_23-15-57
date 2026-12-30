// FootPlanting — two-foot IK planting for every GLB hero.
//
// Ship pass, Phase 2 (owner decision 2026-09-02): movement stays code-driven
// (no root motion), so the honest fix for feet sliding under a moving root is
// to PIN each foot where it touched down for as long as the clip keeps it on
// the ground. The clip still decides when a foot is down; we only stop the
// planted one from skating.
//
// Contact is read from the clip's own ankle height above the character root
// (a pure state machine, unit-tested); the pin is a two-bone IK on the hip and
// knee NODES (UpLeg / Leg) toward the recorded world point, knee pole thrown
// forward so it never flips sideways. The lock releases when the clip lifts
// the foot or the leg would overstretch.
//
// 2026-09-03: this used Babylon's BoneIKController, which writes bone matrices
// directly; on this glTF rig (bones linked to TransformNodes) the composed
// matrix decomposed into NON-UNIFORM SCALE on thigh and shin (0.94/0.85/0.91)
// and the body flew apart. The solver is now pure and node-space
// (TwoBoneIK.ts): it returns world rotation deltas which land as local
// rotationQuaternions, so scale is never touched.

import { Quaternion, Vector3 } from '@babylonjs/core';
import type { AbstractMesh, Bone, Scene, Skeleton, TransformNode } from '@babylonjs/core';
import { findBone } from './boneLookup';
import { courtGame } from './clipScope';
import { kneePoleToRef, kneeSideOn, legReachOn } from './legSink';   // lane/motion-3v3-3
import { localAfterWorldDelta, solveChainInFrame } from './TwoBoneIK';
import { feel } from '../../feel-panel/feel';

export type Side = 'Left' | 'Right';

// ── pure contact logic ──────────────────────────────────────────────────────

export interface ContactParams {
  /** Ankle height above root at or below which the foot counts as down (m). */
  downAt: number;
  /** Ankle height above which a planted foot is released (m). Hysteresis. */
  upAt: number;
  /** Max distance the animated ankle may drift from the pin before we let go
   *  (the leg would overstretch — a slide beats a hyper-extended knee). */
  maxDrift: number;
  /** HOOPS-DEPTH S7: the clip's SWING speed (m/s) — how fast it carries the foot FORWARD relative to the body, along the body's
   *  travel (or at all, when the body is still) — at or below which a low foot may plant, and above which a planted one is
   *  let go. A stance foot goes back under the body or stays put; a swing foot goes forward past it. */
  plantSpeed?: number;
  liftSpeed?: number;
}


/**
 * HOOPS-DEPTH S7 (2026-09-23): THE FEET POPPED. Contact was read from the ankle's HEIGHT alone, and a defensive shuffle
 * keeps both feet low: the swing foot was pinned like the stance foot, held while the body moved on (7 cm a frame in a
 * live 1v1 slide), and let go at the drift limit — where the pin still had 0.65 of its weight, so the foot jumped
 * 30–43 cm back to the clip in ONE frame, every step (foot-plant probe: planted-foot travel p90 29 cm a frame; the clip on
 * its own never moves a foot more than 14 cm a frame at the live rate). Now: a foot plants only when the clip is not
 * swinging it forward (`plantSpeed`), a swung one is let go (`liftSpeed`), and the pin's weight reaches 0 AT the drift limit.
 * (A foot the clip holds still relative to the body is a STANCE foot: it is pinned, and a clip that never steps still
 * slides smoothly at the drift limit instead of popping.)
 */
export const DEFAULT_CONTACT: ContactParams = { downAt: 0.09, upAt: 0.15, maxDrift: 0.32, plantSpeed: 0.6, liftSpeed: 1.5 };

/** The clip's swing speed for one foot this frame (pure): its motion RELATIVE TO THE ROOT, along the root's travel when the root
 *  is moving (a stance foot sweeps back under the body: negative), its whole relative speed when the root is still. m/s. */
export function swingSpeed(rootStep: { x: number; z: number }, relStep: { x: number; z: number }, dt: number): number {
  if (!(dt > 0)) return 0;
  const rs = Math.hypot(rootStep.x, rootStep.z);
  if (rs / dt > 0.3) return (relStep.x * rootStep.x + relStep.z * rootStep.z) / rs / dt;
  return Math.hypot(relStep.x, relStep.z) / dt;
}

export interface ContactState {
  planted: boolean;
  /** Pin in world space (only meaningful while planted). */
  pin: { x: number; y: number; z: number };
}

/**
 * Advance one foot's contact state. `ankleHeight` is the clip-driven ankle
 * height above the root, `ankleWorld` its animated world position this frame.
 * Returns the new state; when `planted` is true the caller drives IK to `pin`.
 */
export function stepContact(
  s: ContactState,
  ankleHeight: number,
  ankleWorld: { x: number; y: number; z: number },
  p: ContactParams = DEFAULT_CONTACT,
  /** The clip's swing speed this frame (m/s, swingSpeed); omitted = height alone decides, as before. */
  clipSpeed?: number,
): ContactState {
  const moving = (lim: number | undefined) => clipSpeed !== undefined && lim !== undefined && Number.isFinite(clipSpeed) && clipSpeed > lim;
  if (!s.planted) {
    if (ankleHeight <= p.downAt && !moving(p.plantSpeed)) return { planted: true, pin: { ...ankleWorld } };
    return s;
  }
  if (ankleHeight >= p.upAt || moving(p.liftSpeed)) return { planted: false, pin: s.pin };
  const dx = ankleWorld.x - s.pin.x, dz = ankleWorld.z - s.pin.z;
  if (Math.hypot(dx, dz) > p.maxDrift) return { planted: false, pin: s.pin };
  return s;
}

/** Blend weight for the pin: full up to half the drift limit, then eased to NOTHING at the limit, so the release there is
 *  continuous. (It used to hold ≥ 0.65 at the edge, which is the one-frame pop HOOPS-DEPTH S7 measured.) */
export function pinWeight(driftM: number, maxDrift: number): number {
  if (!(maxDrift > 0) || driftM <= maxDrift * 0.5) return 1;
  const t = Math.min(1, (driftM - maxDrift * 0.5) / (maxDrift * 0.5));
  return 1 - t * t * (3 - 2 * t);
}
/** A pin let go by the clip (a lift, a swing) fades out over this long instead of dropping in one frame. */
export const RELEASE_FADE_SEC = 0.1;
/**
 * GAMEPLAY-CLEAN P3 (2026-11-03): THE SOLVE ITSELF ENGAGES AND LETS GO OVER A BLEND, feel knob `anim.plantEngageSec`.
 *
 * The pin's own weight was blended (pinWeight, the release fade) — but only as a lerp of the TARGET between the clip's ankle and the
 * pin, and the two-bone solve that lands it rebuilds the whole leg with its knee toward the root's FORWARD at any weight. So the
 * first frame the layer solved, the leg jumped from the clip's knee direction to the pole's, even with the foot where the clip had it;
 * and the frame it stopped (a pin within 2 mm of the clip, a fade run out) it jumped back. Measured on Derby's batter, standing still
 * in `baseball_stance` (knees open toward the plate, not toward the root's forward): the right thigh 25.4–25.6° in ONE frame, then
 * held, four times in 14 s, the foot moving under 3 mm; in the swing's stride the left thigh 40–62° a frame. The clip alone never
 * does it (clip-smooth's §4d). Now the KNEE POLE eases over this long: from the clip's own knee direction when the layer starts
 * solving a leg (a solve that changes nothing) to the root's forward, and back when it stops; the pin's target is solved at full
 * weight throughout, so a plant holds exactly as hard. 0 = the old one-frame engage and release exactly. The pin, its weight
 * curve and its release fade are unchanged.
 */
export const PLANT_ENGAGE_SEC = 0.1;
/**
 * GAMEPLAY-CLEAN P4 (2026-11-03): THE RELEASE EASES IN ROTATION, feel knob `anim.plantReleaseSec` (default RELEASE_FADE_SEC's 0.1 s).
 *
 * A let-go pin faded by moving its TARGET from the pin back onto the clip's ankle over RELEASE_FADE_SEC, each frame a full solve to
 * that target. When the release comes with a jump in the clip or the root — a take-off (the root rising past AIRBORNE_VY lifts every
 * pin), a landing that drops the root 0.36 m in a frame, the TD spike cutting the hurdle, a get-up off the floor — the solve to a
 * target the new pose no longer reaches rebuilt the leg in one frame: Football Rush's thighs 41–70° a frame there (29° with the
 * planter off). Now the leg lets go in ROTATION: the hip and knee the layer last wrote are held and slerped onto the clip's over
 * this long, so a release can never move the leg more than the clip itself plus 1/this of the gap a frame. 0 = the old target fade
 * exactly. The engage (anim.plantEngageSec), the pin and its weight are unchanged.
 */
export const PLANT_RELEASE_SEC = RELEASE_FADE_SEC;

/**
 * GAMEPLAY-CLEAN P5 (2026-11-10): A FOOT THAT PLANTS AGAIN CARRIES ITS RELEASE THROUGH, feel knob `anim.plantReplantEase` (1 on).
 *
 * P4's rotation release holds the leg the layer last wrote and slerps it onto the clip's over PLANT_RELEASE_SEC. A foot that planted
 * AGAIN inside that time ENDED the release on the spot (`relLeft = 0`) — and the release had also zeroed the engage, so the new plant's
 * first solve is the clip's own pose: the leg jumped the rest of the way from the held pose to the clip in ONE frame, then eased back
 * out to the pole. It happens every time a pin is let go and taken straight back: a stance foot sliding to the drift limit (released
 * there, low and still, so planted again on the next frame — "a clip that never steps slides smoothly at the drift limit", S7), a
 * one-frame airborne read on a landing or a step down. Measured headless on a stance with its knees turned out 40°, the root sliding
 * at 0.5–3 m/s: the thigh 33.5° in a frame at every release (6.4° with P4 off; 40° before P3) — P4 had put back most of the pop P3
 * took out, on this path only. Now the release carries on under the new plant: the held hip and knee keep slerping onto whatever the
 * layer solves this frame (the clip's pose at first, the pinned one as the engage comes back), for what is left of the release time.
 * 0 = a replant ends the release at once, exactly as P4 shipped. The pin, its weight, the engage and the release time are unchanged.
 */
export const PLANT_REPLANT_EASE_ON = 1;

/** The solve's engage weight one frame on (pure): toward 1 while the layer solves the leg, toward 0 when it stops, at 1/`sec` a second
 *  — a hard step at `sec` ≤ 0 (the old behaviour). */
export function stepEngage(w: number, solving: boolean, dt: number, sec: number): number {
  const want = solving ? 1 : 0;
  if (!(sec > 0)) return want;
  const k = Math.max(0, dt) / sec;
  return want > w ? Math.min(want, w + k) : Math.max(want, w - k);
}
/**
 * GAMEPLAY-CLEAN P5 (2026-11-10): A SEATED BODY HOLDS NO PIN, feel knob `anim.plantSeatedOff` (1 on). Every spawned hero carries this
 * layer (CharacterLibrary.spawn), and contact is read from the clip's ankle height over the root: a pilot sitting in a cockpit has
 * his ankles at the root's height, so the layer read his feet as DOWN and pinned them to the world while the plane flew on at
 * 14–30 m/s — let go at the drift limit a frame later, pinned again, every few frames. Aero Aces in play (the rig, 14 s): knees 51–63°
 * and thighs 22–40° in one frame, 2–3 hard pops a run; with `?noplant=1` none, every bone under 1.3° a frame. A mode that seats its
 * body says so (setPlantingSeated); the layer then treats the body as AIRBORNE (MOVEMENT POLISH below): a pin it holds is let go
 * through the release, and none is taken. A body not marked seated runs exactly as before. 0 = the mark is ignored.
 */
export const PLANT_SEATED_OFF_ON = 1;
const seatedBodies = new WeakSet<Skeleton>();
/** A mode that seats this body in a vehicle (a cockpit, a kart) marks it: its feet hold no pin until unmarked. */
export function setPlantingSeated(skeleton: Skeleton, seated: boolean): void { if (seated) seatedBodies.add(skeleton); else seatedBodies.delete(skeleton); }

/**
 * LIBRARY (2026-12-27, owner: "Yes make both fixes.."): A LEG WHOSE KNEE IS ON THE FLOOR IS NOT STOOD ON, feel knob
 * `anim.plantDownOff` (SHIPS 0: off until the owner has seen game modes before and after).
 * Contact is read from ankle height and speed alone, so a kneeling or lying body's ankle (2.6 to 8.7 cm up in the library's 55
 * floor flows) reads as a planted foot: the layer pins the leg where it was laid and drags it up to the drift limit as the flow
 * slides it to the next position (stage: push-up T 1.49 m, dog-spider-inchworm 0.74, kneeling reach rock 0.53).
 * The rule is PER LEG and read off the rig: the knee joint under PLANT_DOWN_KNEE_AT over the root. A lunge's front leg (knee
 * up) is still planted while its rear leg (knee down) is not. A standing, squatting or lunging leg never gets there (lowest
 * planted knee: squat 0.38 m, deep squat rock 0.32, reverse lunge 0.32).
 * ONLY A BODY THAT ASKS: measured over all 259 non-library authored clips on both kit bodies, any rig-read "down" rule also
 * changes 8 to 12 signed-off game clips (karate knockdown / floor hold / get-up, the keeper's dive and rise, the free-run
 * slide, skate bail, the tackled fall, the splits celebration). So the rule applies only to a body marked with
 * setPlantingFloorAware (the exercise library's stage marks its athlete); every other body is untouched with the knob on.
 * Such a leg is treated as AIRBORNE for the layer, exactly as a seated body's (P5): a pin it holds is let go through the
 * release, and none is taken.
 */
export const PLANT_DOWN_OFF_ON = 0;
/** knee joint height over the root (m) under which that leg is lying or kneeling (a kneeling knee joint: 0.05 to 0.11) */
export const PLANT_DOWN_KNEE_AT = 0.16;
const floorAwareBodies = new WeakSet<Skeleton>();
/** A stage whose body lies and kneels (the exercise library) marks it: with `anim.plantDownOff` on, a leg whose knee is down is not planted. */
export function setPlantingFloorAware(skeleton: Skeleton, on: boolean): void { if (on) floorAwareBodies.add(skeleton); else floorAwareBodies.delete(skeleton); }
/** The rule itself (pure): is this leg lying or kneeling? */
export function legIsDown(kneeHeight: number, kneeAt: number = PLANT_DOWN_KNEE_AT): boolean { return kneeHeight < kneeAt; }

/** MOVEMENT POLISH (2026-10-06): a root moving vertically faster than this (m/s) is in the air — a jump, a drop — and holds no pin. A
 *  walking body's root does not bob (the clips carry the bob below it); steps and ramps move it well under this. */
export const AIRBORNE_VY = 1.2;

// ── one writer per leg ──────────────────────────────────────────────────────
/**
 * HOOPS MOTION phase 3d (S30): ONE LEG-IK WRITER DURING A PLANT. A plant-and-cut lock (basketballTree.FootPlant: the dribbler's cut, 0.18 s)
 * holds a foot where it is in the WORLD while the body turns on it — and this layer's pin rides the root's yaw about the root (turning in
 * place is not fought), so the two held that foot in two places, each solving the same leg every frame of the lock, and at the lock's end
 * the foot left the lock's pin for this layer's in one frame. The lock now CLAIMS its leg: this layer skips a claimed leg (its contact state
 * still reads the clip), and when the claim ends it takes the foot over from where the lock held it — its pin re-seeded there if the clip
 * still has the foot down, faded out from there if not. Keyed by skeleton (the lock and this layer share nothing else).
 */
const legClaims = new WeakMap<Skeleton, Map<Side, Vector3>>();
/** Another writer owns this leg (its pin in the world) until releaseLeg. */
export function claimLeg(skeleton: Skeleton, side: Side, pinWorld: Vector3): void {
  let m = legClaims.get(skeleton); if (!m) { m = new Map(); legClaims.set(skeleton, m); }
  m.set(side, pinWorld.clone());
}
export function releaseLeg(skeleton: Skeleton, side: Side): void { legClaims.get(skeleton)?.delete(side); }
/**
 * lane/motion-3v3: THE CUT GAVE THE FOOT BACK TWICE. The plant-and-cut lock fades its pin onto the clip's own ankle before it lets go (hoops.plantReleaseFadeSec),
 * but the claim still named the place where the lock had TAKEN the foot, so on the next frame this layer picked the foot up from there: a foot that had
 * already caught up with the running body jumped back to the cut and let go again. A lock that has faded out says so, and the layer starts from the clip.
 * Knob `anim.plantHandBackOn` (0 = as it was), 1v1 and 3v3 only. The Physics Arena is frozen and keeps the old hand-over, whatever the knob says.
 */
export const PLANT_HAND_BACK_ON = 1;   // the owner, "Yes to the picks", 2026-12-29
const legLetGo = new WeakMap<Skeleton, Set<Side>>();
export function legFadedOut(skeleton: Skeleton, side: Side): void { let s = legLetGo.get(skeleton); if (!s) { s = new Set(); legLetGo.set(skeleton, s); } s.add(side); }
export function legClaimed(skeleton: Skeleton, side: Side): boolean { return !!legClaims.get(skeleton)?.has(side); }

// ── runtime ─────────────────────────────────────────────────────────────────

export interface FootPlantingOpts {
  /** Character root (moved by the movement model). */
  root: TransformNode;
  /** Intensity 0..1 — 0 disables (mobile can pass 0). Default 1. */
  intensity?: number;
  params?: ContactParams;
}

export interface FootPlantingHandle {
  dispose(): void;
  readonly debug: { left: ContactState; right: ContactState };
}

function bone(sk: Skeleton, name: string): Bone | undefined {
  return findBone(sk, name) ?? undefined;   // tolerant resolver (Gate 0 E1)
}

function parentRot(n: TransformNode): Quaternion {
  const p = n.parent as TransformNode | null;
  return p && 'absoluteRotationQuaternion' in p ? p.absoluteRotationQuaternion.clone() : Quaternion.Identity();
}

/** Apply a world-space rotation delta to a node as a LOCAL rotationQuaternion,
 *  blended by w. Never touches position or scale. */
export function applyWorldDelta(n: TransformNode, delta: Quaternion, w = 1): void {
  n.computeWorldMatrix(true);
  const local = localAfterWorldDelta(parentRot(n), n.absoluteRotationQuaternion.clone(), delta);
  const cur = n.rotationQuaternion ?? Quaternion.FromEulerVector(n.rotation);
  n.rotationQuaternion = w >= 1 ? local : Quaternion.Slerp(cur, local, w);
  n.computeWorldMatrix(true);
}

/** Solve and apply one leg: rotate hip and knee so the ankle lands on
 *  `target` (world), knee toward `pole`. Knee first — its delta is defined on
 *  the pre-aim pose — then the hip, which the knee inherits. Returns the
 *  ankle's remaining miss in metres. */
/** P3 (pure, given the nodes): the knee pole at engage `e` — the clip's own knee direction (the knee off the hip–ankle line, world)
 *  slerped toward `forward` by `e`. A straight leg has no knee direction of its own: `forward`. Written into `out`. */
export function engagePole(leg: { hip: TransformNode; knee: TransformNode; ankle: TransformNode }, forward: Vector3, e: number, out: Vector3): Vector3 {
  leg.hip.computeWorldMatrix(true); leg.knee.computeWorldMatrix(true); leg.ankle.computeWorldMatrix(true);
  const h = leg.hip.getAbsolutePosition(), k = leg.knee.getAbsolutePosition(), a = leg.ankle.getAbsolutePosition();
  const ax = a.x - h.x, ay = a.y - h.y, az = a.z - h.z; const len2 = ax * ax + ay * ay + az * az;
  const kx = k.x - h.x, ky = k.y - h.y, kz = k.z - h.z;
  const t = len2 > 1e-8 ? (kx * ax + ky * ay + kz * az) / len2 : 0;
  let bx = kx - ax * t, by = ky - ay * t, bz = kz - az * t; const bl = Math.hypot(bx, by, bz);
  const f = forward.length() > 1e-8 ? forward : Vector3.Forward();
  if (bl < 1e-3 || e >= 1) return out.copyFrom(f);   // the pole the layer always used, as given (no renormalise: bit for bit at engage 1)
  bx /= bl; by /= bl; bz /= bl;
  const fl = f.length();
  out.set(bx + (f.x / fl - bx) * e, by + (f.y / fl - by) * e, bz + (f.z / fl - bz) * e);
  return out.length() > 1e-6 ? out.normalize() : out.copyFrom(f).normalize();
}

export function plantLeg(hip: TransformNode, knee: TransformNode, ankle: TransformNode, target: Vector3, pole: Vector3, weight = 1): number {
  // solved in the rig's own frame — see TwoBoneIK.solveChainInFrame (handedness); `weight` slerps the solve's rotations (P3: the engage)
  return solveChainInFrame(hip, knee, ankle, target, pole, weight).miss;
}

/** Dev probes only: `?noplant=1` mounts no foot planting (the A/B, like `?noposture=1` and `?nomotion=1`). */
export const PLANT_OFF = process.env.NODE_ENV === 'development' && typeof location !== 'undefined' && /[?&]noplant=1/.test(location.search);

export function mountFootPlanting(scene: Scene, skinned: AbstractMesh, skeleton: Skeleton, opts: FootPlantingOpts): FootPlantingHandle {
  void skinned;   // kept in the signature: callers pass it, and a per-mesh solver may want it again
  const intensity = opts.intensity ?? 1;
  const params = opts.params ?? DEFAULT_CONTACT;
  const debug = { left: { planted: false, pin: { x: 0, y: 0, z: 0 } }, right: { planted: false, pin: { x: 0, y: 0, z: 0 } } };
  if (intensity <= 0 || PLANT_OFF) return { dispose() { /* off */ }, debug };

  // The pin is stored in the ROOT's frame at plant time and rebuilt each frame
  // with the root's CURRENT yaw but its PLANT-TIME position: root translation
  // (the thing that makes feet skate) is resisted; code-driven turning in place
  // is not fought, or every facing change would wind the legs up.
  type Leg = { side: Side; hip: TransformNode; knee: TransformNode; ankle: TransformNode; pinLocal: Vector3; rootAtPlant: Vector3;
    prevClip: Vector3 | null; prevRoot: Vector3 | null; fadeLeft: number; fadeW: number; fadeTarget: Vector3; claimPin: Vector3 | null;
    /** P3: the solve's engage weight (stepEngage). */
    engage: number;
    /** lane/motion-3v3-3 (anim.legReachOn): the leg's own knee direction last frame, for a leg that passes through straight. */
    own?: Vector3;
    /** P4: the hip / knee rotations the layer wrote last (and on which frame), and a rotation release in flight (held pose, time left). */
    outHip: Quaternion; outKnee: Quaternion; outFrame: number; relHip: Quaternion; relKnee: Quaternion; relLeft: number };
  const legs: Leg[] = [];
  for (const side of ['Left', 'Right'] as Side[]) {
    const hip = bone(skeleton, `${side}UpLeg`)?.getTransformNode() ?? null;
    const knee = bone(skeleton, `${side}Leg`)?.getTransformNode() ?? null;
    const ankle = bone(skeleton, `${side}Foot`)?.getTransformNode() ?? null;
    if (!hip || !knee || !ankle) continue;
    legs.push({ side, hip, knee, ankle, pinLocal: new Vector3(), rootAtPlant: new Vector3(), prevClip: null, prevRoot: null, fadeLeft: 0, fadeW: 0, fadeTarget: new Vector3(), claimPin: null, engage: 0,
      outHip: new Quaternion(), outKnee: new Quaternion(), outFrame: -2, relHip: new Quaternion(), relKnee: new Quaternion(), relLeft: 0 });
  }
  if (legs.length === 0) return { dispose() { /* no legs */ }, debug };

  // RIG-PERF (2026-10-16): no garbage per frame. The root's pose, each clip ankle, the swing steps and the contact read go through
  // the scratches below instead of fresh clones and literals (the same values, the same arithmetic); the legs loop is indexed.
  // A contact state still changes object only when stepContact makes a new one, as before.
  const target = new Vector3(), pole = new Vector3();
  let frameNo = 0;   // P4: the layer's own frame count (a release holds only a pose written on the frame before)
  const rootPos = new Vector3(), ankle = new Vector3(), rel = new Vector3();
  const rootRot = new Quaternion(), rootInv = new Quaternion();
  const rootStepS = { x: 0, z: 0 }, relStep = { x: 0, z: 0 }, ankleXYZ = { x: 0, y: 0, z: 0 };
  const obs = scene.onAfterAnimationsObservable.add(() => {
    opts.root.computeWorldMatrix(true);
    rootPos.copyFrom(opts.root.getAbsolutePosition());
    rootRot.copyFrom(opts.root.absoluteRotationQuaternion);
    const dt = Math.min(0.1, Math.max(1e-4, scene.getEngine().getDeltaTime() / 1000));
    const engageSec = feel('anim.plantEngageSec', PLANT_ENGAGE_SEC);
    const releaseSec = feel('anim.plantReleaseSec', PLANT_RELEASE_SEC);
    const replantEase = feel('anim.plantReplantEase', PLANT_REPLANT_EASE_ON) >= 0.5;
    frameNo++;
    // (LIBRARY: read once a frame, and only for a body that asked; every other body does no work here)
    const floorAware = floorAwareBodies.has(skeleton) && feel('anim.plantDownOff', PLANT_DOWN_OFF_ON) >= 0.5;
    for (let li = 0; li < legs.length; li++) {
      const leg = legs[li];
      leg.ankle.computeWorldMatrix(true);
      ankle.copyFrom(leg.ankle.getAbsolutePosition());   // the CLIP's ankle (the pin below is written after the clips, and they overwrite it next frame)
      const pc = leg.prevClip, pr = leg.prevRoot;
      let rootStep: { x: number; z: number } | null = null;
      if (pr) { rootStepS.x = rootPos.x - pr.x; rootStepS.z = rootPos.z - pr.z; rootStep = rootStepS; }
      let clipSpeed: number | undefined;
      if (pc && pr && rootStep) { relStep.x = (ankle.x - rootPos.x) - (pc.x - pr.x); relStep.z = (ankle.z - rootPos.z) - (pc.z - pr.z); clipSpeed = swingSpeed(rootStep, relStep, dt); }
      const jumped = !!rootStep && Math.hypot(rootStep.x, rootStep.z) > 2;   // a teleport (a reset)
      // MOVEMENT POLISH (2026-10-06): A BODY IN THE AIR HAS NO PLANTED FOOT. The contact reads the ankle's height above the ROOT, and a
      // jump lifts the root with the ankle — so the foot planted at take-off stayed pinned to the floor's XZ while the body flew on, and
      // let go only at the drift limit (Free Run's take-off at 6 m/s: the trailing foot dragged back, then caught up 34 cm/frame² in a
      // frame on a hard jump, 25 with this, _movement-probe). The root rising or falling faster than AIRBORNE_VY lifts every pin (with the release fade).
      // (P5: a body its mode has seated is airborne for this layer — no pin is taken, a held one is let go)
      const flying = (seatedBodies.has(skeleton) && feel('anim.plantSeatedOff', PLANT_SEATED_OFF_ON) >= 0.5) || (!!pr && Math.abs(rootPos.y - pr.y) / dt > AIRBORNE_VY)
        || (floorAware && (leg.knee.computeWorldMatrix(true), legIsDown(leg.knee.getAbsolutePosition().y - rootPos.y)));
      leg.prevClip = pc ?? new Vector3(); leg.prevClip.copyFrom(ankle); leg.prevRoot = pr ?? new Vector3(); leg.prevRoot.copyFrom(rootPos);
      if (jumped) { debug[leg.side === 'Left' ? 'left' : 'right'] = { planted: false, pin: { x: ankle.x, y: ankle.y, z: ankle.z } }; leg.fadeLeft = 0; leg.claimPin = null; leg.engage = 0; leg.relLeft = 0; continue; }   // a teleport: nothing to hold
      const key = leg.side === 'Left' ? 'left' : 'right';
      const prev = debug[key];
      let next: ContactState;
      if (flying) next = prev.planted ? { planted: false, pin: prev.pin } : prev;   // an unplanted state is kept as it is (it was copied to the same values)
      else { ankleXYZ.x = ankle.x; ankleXYZ.y = ankle.y; ankleXYZ.z = ankle.z; next = stepContact(prev, ankle.y - rootPos.y, ankleXYZ, params, clipSpeed); }
      debug[key] = next;
      // S30: a claimed leg is the claimant's (the contact state above still reads the clip); the claim's end hands the foot over from its pin
      const claim = legClaims.get(skeleton)?.get(leg.side);
      if (claim) { (leg.claimPin ??= new Vector3()).copyFrom(claim); leg.fadeLeft = 0; leg.engage = 1; leg.relLeft = 0; continue; }   // (the claimant solves the leg, its knee to the forward: the hand-over carries on from there)
      let handover = false;
      if (leg.claimPin && legLetGo.get(skeleton)?.delete(leg.side) && feel('anim.plantHandBackOn', PLANT_HAND_BACK_ON) >= 0.5 && courtGame(skeleton.getScene())) {   // the lock has already let the foot go to the clip
        leg.claimPin = null; handover = true; if (kneeSideOn(skeleton.getScene())) leg.engage = 0;
        if (next.planted) { leg.rootAtPlant.copyFrom(rootPos); ankle.subtractToRef(rootPos, rel).applyRotationQuaternionToRef(Quaternion.InverseToRef(rootRot, rootInv), leg.pinLocal); }
      }
      if (leg.claimPin) {
        handover = true;
        if (kneeSideOn(skeleton.getScene())) leg.engage = 0;   // lane/motion-dunks: the claimant drew the leg with its own knee: carry on from there
        if (next.planted) { leg.rootAtPlant.copyFrom(rootPos); leg.claimPin.subtractToRef(rootPos, rel).applyRotationQuaternionToRef(Quaternion.InverseToRef(rootRot, rootInv), leg.pinLocal); }
        else { leg.fadeLeft = RELEASE_FADE_SEC; leg.fadeW = intensity; leg.fadeTarget.copyFrom(leg.claimPin); }
        leg.claimPin = null;
      }
      if (!next.planted) {
        // P4: let go in ROTATION — the leg the layer wrote last frame, slerped onto the clip's (PLANT_RELEASE_SEC)
        if (prev.planted && !handover && releaseSec > 0 && leg.outFrame === frameNo - 1) {
          leg.relHip.copyFrom(leg.outHip); leg.relKnee.copyFrom(leg.outKnee); leg.relLeft = releaseSec; leg.fadeLeft = 0; leg.engage = 0;
        }
        if (leg.relLeft > 0) {
          leg.relLeft = Math.max(0, leg.relLeft - dt);
          const k = releaseSec > 0 ? 1 - leg.relLeft / releaseSec : 1;
          Quaternion.SlerpToRef(leg.relHip, leg.hip.rotationQuaternion!, k, leg.hip.rotationQuaternion!);
          Quaternion.SlerpToRef(leg.relKnee, leg.knee.rotationQuaternion!, k, leg.knee.rotationQuaternion!);
          leg.hip.computeWorldMatrix(true); leg.knee.computeWorldMatrix(true); leg.ankle.computeWorldMatrix(true);
          continue;
        }
        // let go by the clip: the pin FADES instead of dropping — a planted foot the clip lifts or swings eases onto the clip
        if (prev.planted && !handover) leg.fadeLeft = RELEASE_FADE_SEC;
        if (leg.fadeLeft > 0 && leg.fadeW > 0.001) {
          if (flying && rootStep) { leg.fadeTarget.x += rootStep.x; leg.fadeTarget.z += rootStep.z; }   // (polish) a pin let go in the air fades out WITH the body
          leg.fadeLeft = Math.max(0, leg.fadeLeft - dt);
          const w = leg.fadeW * (leg.fadeLeft / RELEASE_FADE_SEC);
          if (w > 0.001) { target.copyFrom(leg.fadeTarget); target.y = ankle.y; Vector3.LerpToRef(ankle, target, w, target); solveEngaged(leg, target, true, dt, engageSec); continue; }
        }
        solveEngaged(leg, ankle, false, dt, engageSec);
        continue;
      }
      leg.fadeLeft = 0;
      if (!(replantEase && releaseSec > 0)) leg.relLeft = 0;   // (P4: a foot that plants again ends a release in flight; P5: it carries it through — carryRelease)
      if (!prev.planted && !handover) {
        // touchdown: remember where the foot is, in the root's frame
        leg.rootAtPlant.copyFrom(rootPos);
        ankle.subtractToRef(rootPos, rel).applyRotationQuaternionToRef(Quaternion.InverseToRef(rootRot, rootInv), leg.pinLocal);
      }
      leg.pinLocal.applyRotationQuaternionToRef(rootRot, target).addInPlace(leg.rootAtPlant);
      target.y = ankle.y;   // the clip's height (a heel lift inside the window still reads)
      const drift = Math.hypot(ankle.x - target.x, ankle.z - target.z);
      const w = pinWeight(drift, params.maxDrift) * intensity;
      leg.fadeW = w; leg.fadeTarget.copyFrom(target);   // what a release fades out from
      if (w <= 0.001 || drift < 0.002) { solveEngaged(leg, ankle, false, dt, engageSec); carryRelease(leg, dt, releaseSec); continue; }
      Vector3.LerpToRef(ankle, target, w, target);
      solveEngaged(leg, target, true, dt, engageSec);
      carryRelease(leg, dt, releaseSec);
    }
  });
  /** P5: a release still in flight when its foot planted again — the held hip and knee go on slerping onto what the layer wrote this
   *  frame (the clip's pose, or the new plant's solve), over what is left of the release. Nothing when no release is in flight. */
  function carryRelease(leg: Leg, dt: number, releaseSec: number): void {
    if (!(leg.relLeft > 0)) return;
    leg.relLeft = Math.max(0, leg.relLeft - dt);
    const k = releaseSec > 0 ? 1 - leg.relLeft / releaseSec : 1;
    Quaternion.SlerpToRef(leg.relHip, leg.hip.rotationQuaternion!, k, leg.hip.rotationQuaternion!);
    Quaternion.SlerpToRef(leg.relKnee, leg.knee.rotationQuaternion!, k, leg.knee.rotationQuaternion!);
    leg.hip.computeWorldMatrix(true); leg.knee.computeWorldMatrix(true); leg.ankle.computeWorldMatrix(true);
    leg.outHip.copyFrom(leg.hip.rotationQuaternion!); leg.outKnee.copyFrom(leg.knee.rotationQuaternion!); leg.outFrame = frameNo;   // what a later release holds
  }
  /** P3: solve the leg with its KNEE POLE eased by the engage. The pin's target is solved at full weight (the plant is as strong as
   *  ever); what blends is where the solve throws the knee: from the clip's own knee (engage 0 — a solve toward the clip's ankle
   *  with the clip's knee IS the clip's pose: nothing moves) to the root's forward (engage 1, the layer as it was). Not solving
   *  while the engage runs out: toward the clip's ankle, the knee easing back to the clip's. Nothing once the engage is spent. */
  const ownK = new Vector3(), ownA = new Vector3();
  function solveEngaged(leg: Leg, to: Vector3, solving: boolean, dt: number, engageSec: number): void {
    leg.engage = stepEngage(leg.engage, solving, dt, engageSec);
    if (leg.engage <= 0.001) return;
    if (to !== target) target.copyFrom(to);
    if (legReachOn(scene)) {   // lane/motion-3v3-3: the leg's own knee, never turned to the body's front
      leg.hip.computeWorldMatrix(true); leg.knee.computeWorldMatrix(true); leg.ankle.computeWorldMatrix(true); const h = leg.hip.getAbsolutePosition(), k = leg.knee.getAbsolutePosition().subtractToRef(h, ownK), a = leg.ankle.getAbsolutePosition().subtractToRef(h, ownA);
      k.subtractInPlace(a.scaleInPlace(Vector3.Dot(k, a) / Math.max(1e-8, a.lengthSquared()))); kneePoleToRef(k, leg.own, opts.root.forward, pole); (leg.own ??= new Vector3()).copyFrom(pole);
    } else engagePole(leg, opts.root.forward, leg.engage, pole);
    plantLeg(leg.hip, leg.knee, leg.ankle, target, pole, 1);
    leg.outHip.copyFrom(leg.hip.rotationQuaternion!); leg.outKnee.copyFrom(leg.knee.rotationQuaternion!); leg.outFrame = frameNo;   // P4: what a release holds
  }
  return {
    debug,
    dispose() { scene.onAfterAnimationsObservable.remove(obs); },
  };
}
