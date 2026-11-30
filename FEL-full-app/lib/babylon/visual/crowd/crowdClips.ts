// crowdClips — what a fan in the stands does (w3-crowds, A9.9).
//
// The five crowd bodies (`public/models/crowd/*.glb`) carry no clips (`builtAtSpawn`), so the vocabulary is AUTHORED, the way
// the quiz podium's and the kart driver's are (anim/poseClip.ts): torso, legs and head as bone eulers through the shared bind
// frame. The baker (crowdBake.ts) builds each clip on the live skeleton
// once, samples it into the vertex-animation texture and throws the animation away — a fan never runs a clip on the CPU.
//
// Ten clips in two postures, each starting and ending on its posture's REST so that any clip may follow any other of the
// same posture without a pop (crowdVat.ts switches a fan from one range to the next at a row boundary):
//   seated   — sit_idle (loop), sit_clap (loop), sit_cheer, sit_groan, rise (→ standing)
//   standing — stand_idle (loop), stand_clap (loop), stand_cheer (loop: a jumping cheer), stand_groan, sit_down (→ seated)
//
// THE ARMS DO NOT MOVE, and that is the asset, not a choice. The five bodies were cut from one Meshy sheet with their arms
// down (one holds a drink) and skin-transferred from the T-pose hero; the transfer weighted the hanging arms to the TORSO
// (measured off the GLBs: of ~5,000 vertices a body, the forearms and hands carry 0–40 between them, the spine 1,000–2,000).
// Rotating an arm bone moves a shoulder's worth of skin and tears it. So every reaction is legs, hips, spine and head — which
// is most of how a crowd reads from the field anyway: a seated fan who comes up off the seat and rocks back is cheering; a
// standing one who bounces is jumping; a body that folds forward with its head down is groaning; a rhythmic bob is applause.
// Arm-raising cheers and real claps need the bodies re-skinned: [ART].
//
// Sign conventions, from the seated driver (anim/authored/seated.ts) and the podium: UpLeg[0] NEGATIVE raises the thigh,
// Leg[0] POSITIVE bends the knee, Spine/Neck[0] POSITIVE pitches forward, [1] turns, [2] tilts. No wrist targets: the arms
// keep their bind pose, carried by the torso.
//
// Heights. Seated, the pelvis drops SEAT_DROP: thighs level, shins down — the hip joint sits ~0.53 m over the feet, the seat
// under it ~0.45 m (`SEAT_TOP_M`, the bench crowdStands lays under a seated row).

import type { AnimationGroup, Scene, Skeleton } from '@babylonjs/core';
import { buildPoseClip, type Deg3, type PoseKey } from '../../anim/poseClip';
import type { CrowdClipName } from './crowdVat';

/** How far the hips drop when a fan sits (m). */
export const SEAT_DROP = 0.42;
/** The seat's top over the fan's feet (m): where BakedCrowd lays the bench. */
export const SEAT_TOP_M = 0.45;

/** One forge front-row body's seat tuning: its OWN hips drop (m) and the leg + foot keys that put its shared seated clips' ankles and soles on v4's planted ones
 *  (3D Art, SEATDROP-SPEC.md sha1 93247ed5, measured in Babylon 9.23.0 on the real body GLBs; probe: seatdrop-spec/tools/seatdrop_probe.mjs, exit 0 only if every row passes).
 *  `seated` = every sit key without its own legs (sit_idle, sit_clap, sit_cheer start/end and 1.38-1.6, sit_groan, rise 0, sit_down end).
 *  `perch` = sit_cheer 0.16-1.12 and the rise 0.28 / sit_down 0.3 mid keys. Left and right differ ON PURPOSE (they match v4's own, unsymmetric, planted feet): do not symmetrise. */
export interface SeatTuning { drop: number; seated: Readonly<Record<string, Deg3>>; perch: Readonly<Record<string, Deg3>> }
/** Per-body seat tuning for the four forge front-row rivals (v4 assets, not v4.2). Any other body (the Meshy back row, a cast fan) has none and keeps SEAT_DROP and the old legs. */
export const SEAT_TUNING: Readonly<Record<string, SeatTuning>> = {
  halo: {
    drop: 0.3533,
    seated: { LeftUpLeg: [-78.92, 0, 9.85], LeftLeg: [76.25, 0, 0], LeftFoot: [-1.3, 0, 0], RightUpLeg: [-78.89, 0, -9.9], RightLeg: [76.37, 0, 0], RightFoot: [-1.35, 0, 0] },
    perch: { LeftUpLeg: [-43.23, 0, 7.85], LeftLeg: [41.72, 0, 0], LeftFoot: [5.63, 0, 0], RightUpLeg: [-43.19, 0, -7.88], RightLeg: [41.79, 0, 0], RightFoot: [5.52, 0, 0] },
  },
  quill: {
    drop: 0.3558,
    seated: { LeftUpLeg: [-79.57, 0, 9.92], LeftLeg: [77.02, 0, 0], LeftFoot: [-3.04, 0, 0], RightUpLeg: [-79.45, 0, -8.83], RightLeg: [81.05, 0, 0], RightFoot: [-7.15, 0, 0] },
    perch: { LeftUpLeg: [-44.09, 0, 7.9], LeftLeg: [43.19, 0, 0], LeftFoot: [5.02, 0, 0], RightUpLeg: [-43.92, 0, -6.99], RightLeg: [46.97, 0, 0], RightFoot: [1, 0, 0] },
  },
  sol: {
    drop: 0.3766,
    seated: { LeftUpLeg: [-83.58, 0, 11.64], LeftLeg: [81.19, 0, 0], LeftFoot: [-4.98, 0, 0], RightUpLeg: [-83.18, 0, -12.72], RightLeg: [86.99, 0, 0], RightFoot: [-14.74, 0, 0] },
    perch: { LeftUpLeg: [-48.91, 0, 9.17], LeftLeg: [50.99, 0, 0], LeftFoot: [2.13, 0, 0], RightUpLeg: [-47.93, 0, -9.52], RightLeg: [55.69, 0, 0], RightFoot: [-3.52, 0, 0] },
  },
  yara: {
    drop: 0.345,
    seated: { LeftUpLeg: [-79.45, 0, 7.23], LeftLeg: [70.6, 0, 0], LeftFoot: [4.42, 0, 0], RightUpLeg: [-79.77, 0, -10.04], RightLeg: [77.34, 0, 0], RightFoot: [-1.44, 0, 0] },
    perch: { LeftUpLeg: [-44.34, 0, 6.24], LeftLeg: [37.19, 0, 0], LeftFoot: [11.16, 0, 0], RightUpLeg: [-44.34, 0, -7.99], RightLeg: [43.69, 0, 0], RightFoot: [4.78, 0, 0] },
  },
};
/** Each forge front-row rival's OWN hips drop (m), read off SEAT_TUNING (one source). SEAT_DROP above stays the one value of the Meshy back-row bodies
 *  (and of any body not listed here). */
export const SEAT_DROP_BY_BODY: Readonly<Record<string, number>> = Object.fromEntries(Object.entries(SEAT_TUNING).map(([k, v]) => [k, v.drop]));
/** The hips drop for a body key (m): its own when it has one, else the shared SEAT_DROP. */
export function seatDropFor(key: string | undefined): number {
  return seatTuningFor(key)?.drop ?? SEAT_DROP;
}
/** The seat tuning for a body key: its own when it has one, else undefined (the old legs and SEAT_DROP). */
export function seatTuningFor(key: string | undefined): SeatTuning | undefined {
  return key !== undefined && Object.prototype.hasOwnProperty.call(SEAT_TUNING, key) ? SEAT_TUNING[key] : undefined;
}
const SEATED_LEGS: Record<string, Deg3> = { LeftUpLeg: [-86, 0, 7], RightUpLeg: [-86, 0, -7], LeftLeg: [84, 0, 0], RightLeg: [84, 0, 0] };
/** Up off the seat: thighs at ~55°, weight over the feet (a seated fan's leap, and the middle of a rise). */
const PERCH_LEGS: Record<string, Deg3> = { LeftUpLeg: [-52, 0, 6], RightUpLeg: [-52, 0, -6], LeftLeg: [56, 0, 0], RightLeg: [56, 0, 0] };
/** The drop and legs the keys being built use (set by crowdClipKeys for the length of one call; always the SEAT_DROP / old-legs defaults outside it). */
const seat: { drop: number; seated: Readonly<Record<string, Deg3>>; perch: Readonly<Record<string, Deg3>> } = { drop: SEAT_DROP, seated: SEATED_LEGS, perch: PERCH_LEGS };
const STAND_LEGS: Record<string, Deg3> = { LeftUpLeg: [-6, 0, 4], LeftLeg: [10, 0, 0], RightUpLeg: [-6, 0, -4], RightLeg: [10, 0, 0] };
const BOUNCE_LEGS: Record<string, Deg3> = { LeftUpLeg: [-26, 0, 5], LeftLeg: [44, 0, 0], RightUpLeg: [-26, 0, -5], RightLeg: [44, 0, 0] };
const TOE_LEGS: Record<string, Deg3> = { LeftUpLeg: [-2, 0, 4], LeftLeg: [2, 0, 0], RightUpLeg: [-2, 0, -4], RightLeg: [2, 0, 0], LeftFoot: [-22, 0, 0], RightFoot: [-22, 0, 0] };

interface K { spine?: number; twist?: number; neck?: Deg3; y?: number; legs?: Record<string, Deg3>; hips?: Deg3; hold?: boolean }
const sitKey = (t: number, o: K = {}): PoseKey => ({
  t, bones: { Hips: o.hips ?? [0, 0, 0], Spine: [o.spine ?? 6, o.twist ?? 0, 0], Neck: o.neck ?? [0, 0, 0], ...(o.legs ?? seat.seated) },
  hipsY: -seat.drop + (o.y ?? 0), hold: o.hold,
});
const standKey = (t: number, o: K = {}): PoseKey => ({
  t, bones: { Hips: o.hips ?? [0, 0, 0], Spine: [o.spine ?? 3, o.twist ?? 0, 0], Neck: o.neck ?? [0, 0, 0], ...(o.legs ?? STAND_LEGS) },
  hipsY: o.y ?? 0, hold: o.hold,
});

// ── seated ───────────────────────────────────────────────────────────────────────────────────────────────────────
function sitIdle(): PoseKey[] {
  // a breath, a glance one way, a glance back: a person watching, not a statue
  return [sitKey(0), sitKey(1.0, { spine: 8, neck: [2, 10, 0], y: 0.004 }), sitKey(2.0, { spine: 6.5, neck: [-2, -8, 0] }), sitKey(3.0)];
}
function sitClap(): PoseKey[] {
  // applause, as these bodies can give it: a rhythmic rock forward and back with the head nodding on it
  const ks: PoseKey[] = [sitKey(0)];
  [0.15, 0.3, 0.45, 0.6, 0.75, 0.9].forEach((t, i) => ks.push(sitKey(t, { spine: i % 2 ? 4 : 13, neck: [i % 2 ? -6 : 6, 0, 0], y: i % 2 ? 0.01 : 0 })));
  ks.push(sitKey(1.2));
  return ks;
}
function sitCheer(): PoseKey[] {
  // up off the seat, rocked back with the head thrown up, bounced twice, and down
  return [
    sitKey(0),
    sitKey(0.16, { spine: 16, neck: [6, 0, 0], legs: seat.perch, y: 0.2 }),
    sitKey(0.34, { spine: -12, neck: [-24, 0, 0], legs: seat.perch, y: 0.27 }),
    sitKey(0.58, { spine: -4, neck: [-14, 8, 0], legs: seat.perch, y: 0.2 }),
    sitKey(0.82, { spine: -12, neck: [-24, -6, 0], legs: seat.perch, y: 0.27 }),
    sitKey(1.12, { spine: -2, neck: [-12, 0, 0], legs: seat.perch, y: 0.18 }),
    sitKey(1.38, { spine: 10, neck: [-2, 0, 0], y: 0.02 }),
    sitKey(1.6),
  ];
}
function sitGroan(): PoseKey[] {
  // thrown back by it, then folded forward with the head hung and shaking
  return [
    sitKey(0),
    sitKey(0.2, { spine: -10, neck: [-18, 0, 0] }),
    sitKey(0.5, { spine: 30, neck: [34, 0, 0], hold: true }),
    sitKey(0.85, { spine: 32, neck: [36, 14, 0] }),
    sitKey(1.15, { spine: 32, neck: [36, -14, 0] }),
    sitKey(1.5, { spine: 18, neck: [16, 0, 0] }),
    sitKey(1.8),
  ];
}

// ── standing ─────────────────────────────────────────────────────────────────────────────────────────────────────
function rise(): PoseKey[] {
  return [sitKey(0), { t: 0.28, bones: { Hips: [0, 0, 0], Spine: [26, 0, 0], Neck: [-12, 0, 0], ...seat.perch }, hipsY: -seat.drop + 0.2 }, standKey(0.6)];
}
function sitDown(): PoseKey[] {
  return [standKey(0), { t: 0.3, bones: { Hips: [0, 0, 0], Spine: [24, 0, 0], Neck: [-10, 0, 0], ...seat.perch }, hipsY: -seat.drop + 0.2 }, sitKey(0.6)];
}
function standIdle(): PoseKey[] {
  return [standKey(0), standKey(1.0, { spine: 4.5, neck: [2, 10, 0], hips: [0, 0, 2], y: -0.006 }), standKey(2.0, { spine: 3.5, neck: [-2, -8, 0], hips: [0, 0, -2] }), standKey(3.0)];
}
function standClap(): PoseKey[] {
  // the applause bounce: a dip at the knees on every beat, the head nodding
  const ks: PoseKey[] = [standKey(0)];
  [0.15, 0.3, 0.45, 0.6, 0.75, 0.9].forEach((t, i) => ks.push(standKey(t, { spine: i % 2 ? 3 : 8, neck: [i % 2 ? -6 : 5, 0, 0], legs: i % 2 ? STAND_LEGS : BOUNCE_LEGS, y: i % 2 ? 0 : -0.06 })));
  ks.push(standKey(1.2));
  return ks;
}
function standCheer(): PoseKey[] {
  // the jump: down into the knees, up onto the toes with the head thrown back, down, up again — a loop
  return [
    standKey(0),
    standKey(0.15, { spine: 12, neck: [4, 0, 0], legs: BOUNCE_LEGS, y: -0.12 }),
    standKey(0.33, { spine: -10, neck: [-22, 0, 0], legs: TOE_LEGS, y: 0.16 }),
    standKey(0.55, { spine: 10, neck: [0, 6, 0], legs: BOUNCE_LEGS, y: -0.12 }),
    standKey(0.77, { spine: -10, neck: [-22, -6, 0], legs: TOE_LEGS, y: 0.16 }),
    standKey(1.0, { spine: 8, neck: [-2, 0, 0], legs: BOUNCE_LEGS, y: -0.08 }),
    standKey(1.2),
  ];
}
function standGroan(): PoseKey[] {
  return [
    standKey(0),
    standKey(0.2, { spine: -12, neck: [-20, 0, 0], y: 0.01 }),
    standKey(0.45, { spine: 28, neck: [30, 0, 0], legs: BOUNCE_LEGS, y: -0.08, hold: true }),   // doubled over
    standKey(0.85, { spine: 26, neck: [32, 16, 0], legs: BOUNCE_LEGS, y: -0.08 }),
    standKey(1.2, { spine: 14, neck: [16, -10, 0], twist: 10 }),   // …and turning away
    standKey(1.6),
  ];
}

/** The keys of one clip. Pure data. `seatDrop` is how far the hips drop when seated (default SEAT_DROP): every seated key, and the seated half of rise / sit_down,
 *  sits that far down, and the rise 0.28 / sit_down 0.3 mid keys sit 0.2 m above it (the cheer perch; at 0.42 that is the old -0.22). `tune` is a forge front-row
 *  body's SEAT_TUNING entry (seatTuningFor(key)): its `drop` replaces `seatDrop`, its `seated` / `perch` legs and feet replace SEATED_LEGS / PERCH_LEGS. Without
 *  `tune` the legs are the old ones, so the Meshy back row and any cast fan are unchanged. */
export function crowdClipKeys(name: CrowdClipName, seatDrop: number = SEAT_DROP, tune?: SeatTuning): PoseKey[] {
  const was = { ...seat };
  seat.drop = tune ? tune.drop : seatDrop;
  seat.seated = tune?.seated ?? SEATED_LEGS;
  seat.perch = tune?.perch ?? PERCH_LEGS;
  try { return crowdClipKeysAt(name); } finally { seat.drop = was.drop; seat.seated = was.seated; seat.perch = was.perch; }
}
function crowdClipKeysAt(name: CrowdClipName): PoseKey[] {
  switch (name) {
    case 'sit_idle': return sitIdle();
    case 'sit_clap': return sitClap();
    case 'sit_cheer': return sitCheer();
    case 'sit_groan': return sitGroan();
    case 'rise': return rise();
    case 'stand_idle': return standIdle();
    case 'stand_clap': return standClap();
    case 'stand_cheer': return standCheer();
    case 'stand_groan': return standGroan();
    case 'sit_down': return sitDown();
  }
}

/** Build one crowd clip on a live skeleton (the baker samples it, then disposes it). */
export function buildCrowdClip(scene: Scene, sk: Skeleton, name: CrowdClipName, seconds: number, seatDrop: number = SEAT_DROP, tune?: SeatTuning): AnimationGroup | null {
  const keys = crowdClipKeys(name, seatDrop, tune);
  return buildPoseClip(scene, sk, `crowd_${name}`, seconds, keys, { smooth: true });
}
