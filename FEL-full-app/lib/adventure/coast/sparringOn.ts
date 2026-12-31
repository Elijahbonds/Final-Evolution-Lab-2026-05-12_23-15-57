/**
 * THE SPARRING RING, drawn and wired (lane/world-integrate): the ring on the ground (one draw), the foes' bodies (built when they rise, gone when they go),
 * and the combat system's own foes. What strikes and spells look like is the city's own (host/showMoves), already in the scene.
 */
import { Color3, MeshBuilder, StandardMaterial, type Scene } from '@babylonjs/core';
import type { AdventureHost } from '@/lib/babylon/adventure/host/AdventureHost';
import { MONSTERS } from '@/lib/babylon/adventure/combat/monsters/defs';
import { buildMonsterBody, placeBody, type PlaceholderBody } from '@/lib/babylon/adventure/world/view';
import { terrainY } from './zoneLayout';
import { RING, Sparring } from './sparring';

export interface SparringMount { spar: Sparring; frame(dt: number): void; leave(): void; dispose(): void }

export function mountSparring(scene: Scene, host: AdventureHost, say: (line: string) => void): SparringMount {
  const ring = MeshBuilder.CreateTorus('__spar_ring', { diameter: RING.r * 2, thickness: 0.12, tessellation: 40 }, scene), mat = new StandardMaterial('__spar_ring_mat', scene);
  mat.disableLighting = true; mat.emissiveColor = new Color3(0.95, 0.45, 0.25); ring.material = mat; ring.isPickable = false; ring.position.set(RING.x, terrainY(RING.x, RING.z) + 0.1, RING.z);
  const bodies = new Map<string, PlaceholderBody>();
  const drop = (id: string): void => { bodies.get(id)?.dispose(); bodies.delete(id); };
  const spar = new Sparring({
    now: () => host.tSec, say,
    me: () => ({ x: host.player.pos.x, z: host.player.pos.z, grounded: host.player.grounded, hp: host.player.stats.hp.cur }),
    spawn: (id, x, z) => { host.spawnMonster(MONSTERS.swarm, id, { x, y: host.world.groundY(x, z) ?? 0, z }); },
    hpOf: (id) => host.world.actors.get(id)?.stats.hp.cur ?? null,
    despawn: (id) => { host.despawn(id); drop(id); },
    stand: () => { host.bus.emit('revive', { actorId: host.playerId, byId: host.playerId, hpRatio: 1 }); },
  });
  let last = host.tSec;
  const off = host.onTick(() => { const dt = host.tSec - last; last = host.tSec; if (on) spar.step(dt); });
  let on = false;
  return {
    spar,
    frame() {
      on = true;
      for (const a of host.world.actors.values()) {
        if (!a.id.startsWith('spar.')) continue;
        let b = bodies.get(a.id); if (!b) { b = buildMonsterBody(scene, a, 'swarm', (id) => host.combat.telegraphOf(id)); bodies.set(a.id, b); }
        placeBody(b.root, a); if (a.stats.hp.cur <= 0) b.pose.scaling.scaleInPlace(0.92);
      }
      mat.alpha = spar.phase === 'quiet' ? 0.9 : 0.35;
    },
    leave() { if (on && spar.phase === 'fight') spar.end(); on = false; for (const id of [...bodies.keys()]) drop(id); },
    dispose() { off(); this.leave(); ring.dispose(); mat.dispose(); },
  };
}
