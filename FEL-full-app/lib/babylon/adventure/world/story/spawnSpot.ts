// lane/lock-swarm: a story fight never sets an enemy on top of the player. A plain fault, always on: a fight starts where its beat says, and the
// player may be standing on one of its spots. The spot moves straight out from the player, or as near to that as there is level ground.
import type { Vec3 } from '../../contracts';

/** [TUNE] The nearest an enemy may appear, and how much higher or lower the new spot may be. */
export const SPAWN_SPOT = { clearM: 4.5, stepM: 1, tries: 9 } as const;

export function spawnSpot(at: Readonly<Vec3>, player: Readonly<Vec3>, groundY: (x: number, z: number) => number | null): Vec3 {
  const dx = at.x - player.x, dz = at.z - player.z, d = Math.hypot(dx, dz);
  if (d >= SPAWN_SPOT.clearM || Math.abs(at.y - player.y) > 4) return { ...at };
  const a0 = d > 0.05 ? Math.atan2(dx, dz) : 0, base = groundY(at.x, at.z), r = SPAWN_SPOT.clearM + 0.05;
  for (let k = 0; k < SPAWN_SPOT.tries; k++) {
    const a = a0 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI / 4), x = player.x + Math.sin(a) * r, z = player.z + Math.cos(a) * r, g = groundY(x, z);
    if (g === null || (base !== null && Math.abs(g - base) > SPAWN_SPOT.stepM)) continue;
    return { x, y: at.y + (base !== null ? g - base : 0), z };
  }
  return { ...at };
}
