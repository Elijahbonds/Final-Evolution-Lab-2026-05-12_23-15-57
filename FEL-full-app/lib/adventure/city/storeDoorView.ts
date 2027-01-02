/** LANTERNSIDE: the Build Store's door in the scene (lane/homes-cities; `city.storeDoor`): made as you come near, let go when you are far, opening as
 *  you walk up, with its ring and its walk-up. The model is storeDoorModel.ts's. CityMode makes it only with the switch at 1. */
import { Mesh, TransformNode, type InstancedMesh, type Scene } from '@babylonjs/core';
import type { BlockPiece } from '@/lib/babylon/adventure/world/pieces';
import type { Spot } from '@/lib/adventure/venice/layout';
import { WALKUP_DWELL, WALKUP_HOLD } from '@/lib/adventure/venice/hubSolids';
import { feel } from '@/lib/feel-panel/feel';
import { CITY_STORE_DOOR, STORE_CARD, STORE_DOOR, STORE_NEAR, STORE_SPOT, storeWants } from './storeDoor';
import { SHOP, shopSolids } from './storeShop';
import { mountStoreDoor, type DoorLoader, type DoorModelSpec } from './storeDoorModel';

export const cityStoreDoorOn = (): boolean => feel('city.storeDoor', CITY_STORE_DOOR) >= 0.5;
const SPOT: Spot = { id: STORE_SPOT, label: STORE_CARD.name, district: 'soundcheck', at: [STORE_DOOR.ring[0], STORE_DOOR.ring[1]], radius: STORE_NEAR.ring, modes: [], route: '', kind: 'plaza' };
/** The camera goes through the city's walls, which are drawn from outside only: inside the building, on its way round you, it does not see the shop's inside either. */
const inShop = (e: { x: number; y: number; z: number }): boolean => e.z > STORE_DOOR.z + SHOP.brick && e.z < STORE_DOOR.z + SHOP.depth && Math.abs(e.x - STORE_DOOR.x) < SHOP.half + 3 && e.y < SHOP.h - 1.2;
export interface StoreDoorView { frame(dt: number, x: number, y: number, z: number): void; spots(): Spot[]; spot(x: number, z: number, dt: number): Spot | null; setOn(on: boolean): void; stats(): { drawn: boolean; open: number; model: string | null }; dispose(): void }
export function mountStoreDoorView(o: { scene: Scene; parent: TransformNode; tier: string; away(): boolean; /** the city's ground: what the shop is, solid, joins it once */ ground?: { add(p: BlockPiece): void }; spec?: DoorModelSpec; load?: DoorLoader }): StoreDoorView {
  const at = new TransformNode('city_store_door_at', o.scene); at.parent = o.parent; at.position.set(STORE_DOOR.x, 0, STORE_DOOR.z);
  if (o.ground) for (const p of shopSolids()) o.ground.add(p);
  const [show, hide] = STORE_NEAR.show[o.tier === 'mobile' ? 'phone' : 'desktop'], master = o.scene.getMeshByName('venice_ring');
  let door: ReturnType<typeof mountStoreDoor> | null = null, ring: InstancedMesh | null = null, on = true, want = false, open = 0, near = false, dwell = 0;
  if (master instanceof Mesh) { ring = master.createInstance(`venice_ring_${STORE_SPOT}`); ring.parent = o.parent; ring.position.set(STORE_DOOR.ring[0], 0.08, STORE_DOOR.ring[1]); ring.isPickable = false; ring.setEnabled(false); }
  const letGo = (): void => { door?.dispose(); door = null; ring?.setEnabled(false); open = 0; want = near = false; dwell = 0; };
  return {
    frame(dt, x, y, z) {
      const d = Math.hypot(x - STORE_DOOR.x, z - STORE_DOOR.z);
      if (!on || o.away() || d > hide) { if (door) letGo(); return; }
      if (!door) { if (d > show) return; door = mountStoreDoor(o.scene, at, o.spec, o.load); ring?.setEnabled(true); }
      const eye = o.scene.activeCamera?.position; at.setEnabled(!(eye && (inShop(eye) || Math.abs(eye.x - STORE_DOOR.x) < STORE_DOOR.w / 2 + STORE_NEAR.eye && eye.z > STORE_DOOR.z - STORE_NEAR.eye - 0.6 && eye.y < STORE_DOOR.h + 1)));   // turned round at the step, the camera backs into the doorway: it does not stand between
      want = storeWants(d, want, y); const to = want ? 1 : 0, step = dt / STORE_NEAR.swing, was = open; open = open < to ? Math.min(to, open + step) : Math.max(to, open - step);
      if (open !== was) door.setOpen(open * open * (3 - 2 * open));
    },
    spots: () => [SPOT],
    spot(x, z, dt) {
      const d = Math.hypot(x - SPOT.at[0], z - SPOT.at[1]);
      if (!door || d > SPOT.radius + (near ? WALKUP_HOLD * 0.5 : 0)) { near = false; dwell = 0; return null; }
      if (!near && (dwell += dt) >= WALKUP_DWELL) near = true;
      return near ? SPOT : null;
    },
    setOn(v) { on = v; if (!v && door) letGo(); },
    stats: () => ({ drawn: !!door, open, model: door?.kind ?? null }),
    dispose() { letGo(); ring?.dispose(); at.dispose(); },
  };
}
