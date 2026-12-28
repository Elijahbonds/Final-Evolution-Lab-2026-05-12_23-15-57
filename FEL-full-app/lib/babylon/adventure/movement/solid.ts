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
  if (env.flow && a.state === 'flight' && env.world.edge?.(nx, nz)) return false;   // the sea is flown over: boxFlight lifts the body
  const xFree = nx !== px && !face(env, nx, pz, feet, from, moved);
  const zFree = nz !== pz && !face(env, px, nz, feet, from, moved);
  // an outside corner leaves both axes free: the larger one is the way the body was going
  const keepX = xFree && (!zFree || Math.abs(nx - px) >= Math.abs(nz - pz));
  if (!keepX) { a.pos.x = px; a.vel.x = 0; }
  if (keepX || !zFree) { a.pos.z = pz; a.vel.z = 0; }
  return true;
}
