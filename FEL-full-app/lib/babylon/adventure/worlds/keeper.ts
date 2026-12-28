/**
 * QUALITY PASS 26: THE KEEPER. What actually closes a registered world.
 *
 * WHY A RIM IS NOT ENOUGH. On the ground a block is a wall (a run stops at a step taller than `stepUp`). In the AIR it is not:
 * a falling body whose feet are below the ground under it is put ON that ground (movement/air.ts tryLand), and there is no
 * sideways test. So a body that jumps into a block of ANY height lands on its top. That is the engine as it has always been (the
 * hub's rim and Stonerise's arena walls behave the same way; this pass changes neither), and it means no wall of boxes can hold a
 * jumping player in. worlds.test.ts shows it: without the keeper the scripted player is over a 4 m rim in six seconds.
 *
 * WHAT THE KEEPER DOES. A body that was on a registered world's kept ground (its footprint less the rim, spec.ts `keep`) and is
 * found just outside it is put back at the edge, with the part of its speed that points outward taken away. Its height is left
 * alone, so a body that had landed on the rim's top drops back to the floor on the next step. A body found FAR outside (more than
 * `keepSnapM`) was moved by a gate or a respawn, and is let go. A body that never was inside is never touched, so the hub,
 * Stonerise and Stormside Courts are exactly as they were, and so is a flight toward the world from outside.
 *
 * The one caller is the story runtime's tick (world/story/runtime.ts), and only when the map holds a registered world: with
 * `worlds.proving` 0 no keeper is made. Pure: no Babylon. assumption: nobody has seen what being put back looks like.
 */

import type { Vec3 } from '../contracts';
import { registeredKeeps } from './registry';
import type { CompiledWorld } from './spec';
import { WORLD_LINT } from './switches';

type Keep = CompiledWorld['keep'];
interface Body { id: string; pos: Vec3; vel: Vec3 }

export class WorldKeeper {
  /** How many times a body was put back (the tests read it). */
  kept = 0;
  private readonly inside = new Map<string, Keep>();

  constructor(private readonly keeps: readonly Keep[]) {}

  /** Call once a step for each body of the party, after movement. True when the body was put back. */
  keep(a: Body): boolean {
    const p = a.pos, was = this.inside.get(a.id);
    if (!was) {
      for (const k of this.keeps) if (p.x >= k.minX && p.x <= k.maxX && p.z >= k.minZ && p.z <= k.maxZ) { this.inside.set(a.id, k); break; }
      return false;
    }
    const ox = Math.max(was.minX - p.x, 0, p.x - was.maxX), oz = Math.max(was.minZ - p.z, 0, p.z - was.maxZ);
    if (ox === 0 && oz === 0) return false;
    if (ox > WORLD_LINT.keepSnapM || oz > WORLD_LINT.keepSnapM) { this.inside.delete(a.id); return false; }
    if (p.x < was.minX) { p.x = was.minX; if (a.vel.x < 0) a.vel.x = 0; } else if (p.x > was.maxX) { p.x = was.maxX; if (a.vel.x > 0) a.vel.x = 0; }
    if (p.z < was.minZ) { p.z = was.minZ; if (a.vel.z < 0) a.vel.z = 0; } else if (p.z > was.maxZ) { p.z = was.maxZ; if (a.vel.z > 0) a.vel.z = 0; }
    this.kept++;
    return true;
  }
}

/** The keeper for a map with these worlds, or null when none of them is a registered world (as it ships). */
export function worldKeeperFor(worldIds: readonly string[]): WorldKeeper | null {
  const keeps = registeredKeeps(worldIds);
  return keeps.length ? new WorldKeeper(keeps) : null;
}
