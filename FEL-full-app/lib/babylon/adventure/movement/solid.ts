/**
 * WALLS FOR A BODY OFF THE GROUND (lane/travel, 2026-12-28; docs/TRAVEL-PLAN.md section 1, fault 4).
 *
 * The ground's run stops at a step taller than `stepUp`. The air and flight had no such rule: the feet passed into a building's face,
 * the landing check found the roof above them, and the body was on that roof one tick later (measured: 10.48 m up in a tick). This is
 * the ground's own rule for a body in the air: a face stops the part of the move that goes into it, and the rest slides along.
 *
 * What counts as a face, both must hold:
 *   the ground at the new spot is more than `stepUp` above the feet (so a jump still lands on what it could land on before), and
 *   it rises that much more than the ground at the old spot, past a 45 degree climb (so a hill flown at speed is a hill, not a wall).
 * WHERE. Only where the place asks (MovementSystemOptions.solidAir): the hub, the city, the coast and the Sanctuary. The story and the
 * royale keep the old air: Chapter 1's chasm quietly relies on it (a player who falls short is put up on the far deck from as deep as
 * 24 m under it; progress.test.ts, resuming at b04-arrival, never gets across without that). Written up in docs/handoff/travel.md.
 *
 * A body that is already under a top (a gate that closed on it) is not held: it comes out the way it did before.
 *
 * Pure: no Babylon, no clock, no allocation.
 */

import type { AdventureActor } from '../contracts';
import type { StepEnv } from './body';
import type { WorldBounds } from '../flight/params';

/** Is the spot (x, z), `moved` metres from ground at height `from`, inside a face for feet at height `feet`? */
function face(env: StepEnv, x: number, z: number, feet: number, from: number | null, moved: number): boolean {
  const gy = env.world.groundY(x, z);
  if (gy === null) return false;
  const step = env.p.ground.stepUp;
  return gy - feet > step && (from === null || gy - from > step + moved);
}

/**
 * Hold a body that moved from (px, py, pz) out of any face it entered: it keeps the free axis, and the blocked one's velocity is gone.
 * Returns true when something was in the way.
 */
export function holdOut(a: AdventureActor, px: number, py: number, pz: number, env: StepEnv): boolean {
  if (!env.solidAir) return false;
  const nx = a.pos.x, nz = a.pos.z;
  const moved = Math.hypot(nx - px, nz - pz);
  if (moved < 1e-9) return false;
  const feet = Math.max(py, a.pos.y), from = env.world.groundY(px, pz);
  if (!face(env, nx, nz, feet, from, moved)) return false;
  if (env.flow && a.state === 'flight' && thinAt(env, nx, nz, feet + env.p.ground.stepUp)) return false;   // a post: brushed past
  if (env.flow && a.state === 'flight' && env.world.edge?.(nx, nz)) return false;   // the sea is flown over: boxFlight lifts the body
  const xFree = nx !== px && !face(env, nx, pz, feet, from, moved);
  const zFree = nz !== pz && !face(env, px, nz, feet, from, moved);
  // an outside corner leaves both axes free: the larger one is the way the body was going
  const keepX = xFree && (!zFree || Math.abs(nx - px) >= Math.abs(nz - pz));
  if (!keepX) { a.pos.x = px; a.vel.x = 0; }
  if (keepX || !zFree) { a.pos.z = pz; a.vel.z = 0; }
  return true;
}

/** lane/travel (flow): a flyer coming at a face loses at most this much of its pace a second (m/s²: 1.9 m/s in a frame; 2.4 for a face seen late), and stops this short. It plans
 *  on a gentler one, so a corner seen late still leaves room. */
const EASE_DECEL = 115, EASE_LATE = 145, EASE_PLAN = 70, EASE_GAP_M = 0.35, EASE_STEP_M = 0.15, EASE_FAR_STEP_M = 0.6, EASE_NEAR_M = 3;

/**
 * A flyer sees the building coming: the part of its velocity that goes into a face ahead is eased off over the last metres instead of being
 * gone in one frame (measured in the city: 25.7 m/s). The part along the face is untouched, so a slant still slides. Buildings stand square
 * to the axes, so each axis answers for itself; holdOut stays the last word. Returns true when it slowed anything.
 */
export function easeToFace(a: AdventureActor, env: StepEnv, dt: number, hadX: number, hadZ: number): boolean {
  if (!env.solidAir || !env.flow) return false;
  const vx = a.vel.x, vz = a.vel.z;
  let x = slowed(vx, hadX, ahead(a, env, vx, 0, dt), dt), z = slowed(vz, hadZ, ahead(a, env, 0, vz, dt), dt);
  if (x === vx && z === vz && vx !== 0 && vz !== 0) {
    // neither way alone meets anything and the two together do: an outside corner. The lesser part gives way, and he goes past it
    const d = ahead(a, env, vx, vz, dt);
    if (d < Infinity) { if (Math.abs(vx) < Math.abs(vz)) x = slowed(vx, hadX, 0, dt); else z = slowed(vz, hadZ, 0, dt); }
  }
  a.vel.x = x; a.vel.z = z;
  return x !== vx || z !== vz;
}
/** The pace `v` with `d` metres to go: what can still be eased off before the face. Pace he already `had` is taken off a little a step;
 *  pace only just asked for (a burst, a take-off at a wall) is never given. */
const slowed = (v: number, had: number, d: number, dt: number): number => {
  if (d === Infinity) return v;
  const was = Math.max(0, had * Math.sign(v)), most = d < 0.6 ? EASE_DECEL : Math.min(EASE_LATE, Math.max(EASE_DECEL, (was * was) / (2 * d)));   // seen late: firmer
  return Math.sign(v) * Math.min(Math.abs(v), Math.max(Math.sqrt(2 * EASE_PLAN * d), was - most * dt));
};
/** The same along a run's own heading (a fast landing's run-out at a building): the speed left. */
export const easedRun = (a: AdventureActor, env: StepEnv, hx: number, hz: number, speed: number, had: number, dt: number): number =>
  (env.solidAir && env.flow ? slowed(speed, had, ahead(a, env, hx * speed, hz * speed, dt), dt) : speed);
/** The same for a body with shoulders: a corner he is drifting toward is seen before it is straight ahead. A side already against a wall he slides
 *  along does not count. */
function ahead(a: AdventureActor, env: StepEnv, vx: number, vz: number, dt: number): number {
  const sp = Math.hypot(vx, vz);
  if (sp < 1) return Infinity;
  let d = ray(a, env, 0, 0, vx, vz, dt);
  for (const s of SHOULDERS_M) d = Math.min(d, ray(a, env, (-vz / sp) * s, (vx / sp) * s, vx, vz, dt, Math.abs(s) < 0.5));   // the inner two only matter close up
  return d;
}
/** Somebody sinking toward a roof's edge he would just clear is taken not to (m): his nose may still go down. */
const SINK_KEEP_M = 0.6;
const SHOULDERS_M = [0.3, -0.3, 0.9, -0.9] as const;
/** Metres to the first face (or the world's side) along (vx, vz) within the easing distance, less the gap it stops short by; else Infinity. */
function ray(a: AdventureActor, env: StepEnv, ox: number, oz: number, vx: number, vz: number, dt: number, near = false): number {
  const sp = Math.hypot(vx, vz), x0 = a.pos.x + ox, z0 = a.pos.z + oz;
  const ux = vx / sp, uz = vz / sp, fall = Math.min(0, a.vel.y) / sp, step = env.p.ground.stepUp, over = a.vel.y < 0 ? step - SINK_KEEP_M : step, bd = env.bounds;
  const all = (sp * sp) / (2 * EASE_PLAN) + sp * dt * 2 + EASE_GAP_M + EASE_FAR_STEP_M, reach = near ? Math.min(all, EASE_NEAR_M) : all;
  let from = env.world.groundY(x0, z0) ?? -Infinity;
  const side = ox * -uz + oz * ux, phase = side > 0.5 ? EASE_FAR_STEP_M / 3 : side < -0.5 ? -EASE_FAR_STEP_M / 3 : 0;
  if ((ox !== 0 || oz !== 0) && from > a.pos.y + step) return Infinity;
  for (let d = 0, by = 0, far = false; ;) {
    by = d < EASE_NEAR_M ? EASE_STEP_M : EASE_FAR_STEP_M;   // finer near: a garden wall is 0.2 m thick
    if (by === EASE_FAR_STEP_M && !far) { far = true; by += phase; }   // far off, the three rays' samples lie between one another's
    d += by;
    if (d > reach) break;
    const px = x0 + ux * d, pz = z0 + uz * d, feet = Math.max(a.pos.y + fall * d, Math.min(a.pos.y, from));   // a dive is followed down, as far as the ground under it
    if (bd && (px < bd.minX + SIDE_KEEP_M || px > bd.maxX - SIDE_KEEP_M || pz < bd.minZ + SIDE_KEEP_M || pz > bd.maxZ - SIDE_KEEP_M)) return Math.max(0, d - by);
    const g = env.world.groundY(px, pz);
    if (g === null) { from = -Infinity; continue; }
    // a face, by holdOut's own rule: above the feet, and rising more than a 45 degree hill would
    if (g > feet + over && g - from > step + by && !env.world.edge?.(px, pz) && !thinAt(env, px, pz, Math.min(g - 0.1, feet + step))) return Math.max(0, d - by - EASE_GAP_M);
    from = g;
  }
  return Infinity;
}
/** How far inside the world's sides a player is kept (m): the movement system's own clamp. */
export const SIDE_KEEP_M = 0.5;
/** Put a body that is past a side back on it, and take the speed that carried it out. Corners are both sides at once. */
export function keepInside(a: AdventureActor, bd: WorldBounds): void {
  if (a.pos.x < bd.minX + SIDE_KEEP_M) { a.pos.x = bd.minX + SIDE_KEEP_M; if (a.vel.x < 0) a.vel.x = 0; } else if (a.pos.x > bd.maxX - SIDE_KEEP_M) { a.pos.x = bd.maxX - SIDE_KEEP_M; if (a.vel.x > 0) a.vel.x = 0; }
  if (a.pos.z < bd.minZ + SIDE_KEEP_M) { a.pos.z = bd.minZ + SIDE_KEEP_M; if (a.vel.z < 0) a.vel.z = 0; } else if (a.pos.z > bd.maxZ - SIDE_KEEP_M) { a.pos.z = bd.maxZ - SIDE_KEEP_M; if (a.vel.z > 0) a.vel.z = 0; }
}
/** A post, a lamp, a tree trunk (under 1 m through both ways): somebody flying past brushes it, he does not stop dead on it. */
export function thinAt(env: StepEnv, x: number, z: number, top: number): boolean {
  for (const [dx, dz] of AROUND) { const g = env.world.groundY(x + dx, z + dz); if (g === null || g > top) return false; }
  return true;
}
const AROUND = [[0.8, 0], [-0.8, 0], [0, 0.8], [0, -0.8]] as const;
