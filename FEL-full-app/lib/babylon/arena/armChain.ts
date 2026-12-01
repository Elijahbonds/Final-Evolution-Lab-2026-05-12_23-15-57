// PHYSICS ARENA — a body's arms as a two-bone chain (pure; owner 2026-12-01, physics hands: "Turn on, then add arms").
//
// The physics hands (arenaPhysics.ArenaHands) are spheres moved to where the hands are; the arms join each one to its shoulder, so
// the ball and the other bodies meet a forearm and an upper arm, not only a palm. Each arm is two capsules (upper arm, forearm)
// laid along this chain every physics step: the shoulder rides the body, the hand end is the physics hand's own position, and the
// elbow is solved by two-bone IK (the shared rig's rule: the elbow bends down, out and a little back). When the hand is farther
// than an arm's length (a contest's hands go up to 2.5 m on a hop), the chain stays on the hand and the shoulder end is drawn
// toward it: the contact that matters is at the hand end. Without arena.physicsArms nothing reads this.

import type { P3 } from './hoopGeometry';

/** The arm (m), for the arena's 1.92 m body (anthropometric shares of the height: the shoulder 0.81, the upper arm 0.18, the forearm
 *  to the middle of the palm 0.20). Radii: an upper arm and a forearm with their sleeve of muscle. */
export const ARM = Object.freeze({ shoulderUp: 1.55, shoulderSide: 0.2, upper: 0.34, fore: 0.38, upperR: 0.055, foreR: 0.045 });

/** Where a shoulder is: `side` +1 the right, -1 the left, of a body facing `yaw` (0 = +z, the arena's convention). */
export function shoulderPoint(feet: Readonly<P3>, yaw: number, side: 1 | -1): P3 {
  const fz = Math.cos(yaw), fx = Math.sin(yaw), rx = fz, rz = -fx;
  return { x: feet.x + rx * ARM.shoulderSide * side, y: feet.y + ARM.shoulderUp, z: feet.z + rz * ARM.shoulderSide * side };
}

export interface ArmPose { shoulder: P3; elbow: P3; hand: P3 }

/** The chain from the shoulder to the hand: the elbow by two-bone IK, the bones their lengths. `upper` / `fore` default to ARM. */
export function armChain(shoulder: Readonly<P3>, hand: Readonly<P3>, yaw: number, side: 1 | -1, upper = ARM.upper, fore = ARM.fore): ArmPose {
  const fx = Math.sin(yaw), fz = Math.cos(yaw), rx = fz * side, rz = -fx * side;
  let vx = hand.x - shoulder.x, vy = hand.y - shoulder.y, vz = hand.z - shoulder.z;
  let d = Math.hypot(vx, vy, vz);
  if (d < 1e-6) { vx = rx; vy = 0; vz = rz; d = 1; }
  let dx = vx / d, dy = vy / d, dz = vz / d;
  const reach = (upper + fore) * 0.999, near = Math.abs(upper - fore) + 0.02;
  // out of reach: the chain is anchored at the hand, straight, and its shoulder end drawn toward the hand
  let s: P3 = { x: shoulder.x, y: shoulder.y, z: shoulder.z };
  if (d > reach) { s = { x: hand.x - dx * reach, y: hand.y - dy * reach, z: hand.z - dz * reach }; d = reach; }
  if (d < near) { d = near; s = { x: hand.x - dx * d, y: hand.y - dy * d, z: hand.z - dz * d }; }
  // the elbow: along the line by the law of cosines, then off it toward the pole (down, out to his side, a little back)
  const a = (upper * upper - fore * fore + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, upper * upper - a * a));
  let px = rx * 0.5 - fx * 0.25, py = -1, pz = rz * 0.5 - fz * 0.25;
  const along = px * dx + py * dy + pz * dz;
  px -= dx * along; py -= dy * along; pz -= dz * along;
  let pn = Math.hypot(px, py, pz);
  if (pn < 1e-4) {   // the arm points straight down the pole: bend it out to his side
    px = rx; py = 0; pz = rz;
    const al = px * dx + pz * dz; px -= dx * al; py -= dy * al; pz -= dz * al; pn = Math.hypot(px, py, pz) || 1;
  }
  px /= pn; py /= pn; pz /= pn;
  dx *= a; dy *= a; dz *= a;
  return { shoulder: s, elbow: { x: s.x + dx + px * h, y: s.y + dy + py * h, z: s.z + dz + pz * h }, hand: { x: hand.x, y: hand.y, z: hand.z } };
}
