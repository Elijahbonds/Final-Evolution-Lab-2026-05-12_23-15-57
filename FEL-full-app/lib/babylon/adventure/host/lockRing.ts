/**
 * THE LOCK RING OFF THE FACE (lane/monster-bar, knob combat.lockRingLow, ships 0). The ring that marks a locked foe was hung in front of it, turned to the
 * camera, 0.9 m across: on a small foe or a flyer that is right over the face. With this on it lies flat under the body instead: on the ground
 * round the feet, or just below a foe that is in the air, as wide as the body needs. A lock on a weak point is unchanged: that ring says
 * where to hit. The lock itself (lock.ts: what is picked, where blows are sent) is not read or changed here.
 */
import type { Mesh } from '@babylonjs/core';

/** combat.lockRingLow: 1 = the lock ring lies under the foe; 0 = in front of it, as before. */
export const COMBAT_LOCK_RING_LOW = 0;
/** How far outside the body it runs (m), how high over the ground it lies and how far under a flyer (m), and its smallest width across (m). [new; by eye] */
export const RING = { roomM: 0.28, overM: 0.07, underM: 0.12, leastM: 0.9 } as const;
/** The ring as it is made (view.ts): this wide across. */
const MADE_M = 0.9;

export interface RingPlace { x: number; y: number; z: number; size: number }
/** Where the ring lies for this foe, and how much bigger than it was made. Pure. */
export function ringUnder(t: { pos: { x: number; y: number; z: number }; radius: number; grounded?: boolean }, out: RingPlace): RingPlace {
  out.x = t.pos.x; out.z = t.pos.z; out.y = t.pos.y + (t.grounded === false ? -RING.underM : RING.overM);
  out.size = Math.max(RING.leastM, (t.radius + RING.roomM) * 2) / MADE_M; return out;
}

const AT: RingPlace = { x: 0, y: 0, z: 0, size: 1 };
/** Lay the ring under `t`, or (null) hang it to the camera again as it was. */
export function layRing(ring: Mesh, t: Parameters<typeof ringUnder>[0] | null): void {
  const flat = !!t; if ((ring.billboardMode === 0) !== flat) { ring.billboardMode = flat ? 0 : 7; ring.rotation.x = flat ? 0 : Math.PI / 2; ring.scaling.setAll(1); }
  if (!t) return;
  ringUnder(t, AT); ring.position.set(AT.x, AT.y, AT.z); ring.scaling.set(AT.size, 1, AT.size);
}
