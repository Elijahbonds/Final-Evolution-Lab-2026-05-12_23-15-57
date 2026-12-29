/**
 * THE LOCK RING OFF THE FACE (lane/monster-bar, knob combat.lockRingLow, ships 0). The ring that marks a locked foe was hung in front of it, turned to the
 * camera, 0.9 m across: on a small foe or a flyer that is right over the face. With this on it lies flat under the body instead: on the ground
 * round the feet, or just below a foe that is in the air, as wide as the body needs. A lock on a weak point is unchanged: that ring says
 * where to hit. While a wind-up's red mark lies under it the ring gives way: thin and at a third of its strength, so the mark is what you see (any foe's mark). Under a foe in the air a phone always draws it so. The lock itself (lock.ts: what is picked, where blows are sent) is not read or changed here.
 */
import type { Mesh } from '@babylonjs/core';

/** combat.lockRingLow: 1 = the lock ring lies under the foe; 0 = in front of it, as before. */
export const COMBAT_LOCK_RING_LOW = 0;
/** How far outside the body it runs (m), how high over the ground it lies and how far under a flyer (m), and its smallest width across (m). [new; by eye] */
export const RING = { roomM: 0.28, overM: 0.07, underM: 0.12, leastM: 0.9, thinM: 0.018, quiet: 0.33 } as const;   // thinM was 0.05 all the time
/** The ring as it is made (view.ts): this wide across. */
const MADE_M = 0.9;

export interface RingPlace { x: number; y: number; z: number; size: number }
/** Where the ring lies for this foe, and how much bigger than it was made. Pure. */
export function ringUnder(t: { pos: { x: number; y: number; z: number }; radius: number; grounded?: boolean }, out: RingPlace): RingPlace {
  out.x = t.pos.x; out.z = t.pos.z; out.y = t.pos.y + (t.grounded === false ? -RING.underM : RING.overM);
  out.size = Math.max(RING.leastM, (t.radius + RING.roomM) * 2) / MADE_M; return out;
}

/** Does a foe's wind-up mark lie under the ring? `at` = the ring's place, `reach` = its radius (m). A mark reaches as far as its blow (4 m at most, a burst its whole range). */
export function markUnder(at: { x: number; z: number }, reach: number, foes: Iterable<{ id: string; kind: string; pos: { x: number; z: number }; stats: { hp: { cur: number } } }>, tellOf: (id: string) => { phase: string; kind: string; range: number } | null): boolean {
  for (const f of foes) {
    if ((f.kind !== 'monster' && f.kind !== 'boss') || !(f.stats.hp.cur > 0)) continue;
    const t = tellOf(f.id); if (!t || t.phase !== 'windup') continue;
    if (Math.hypot(f.pos.x - at.x, f.pos.z - at.z) < reach + Math.max(0.4, t.kind === 'nova' ? t.range : Math.min(t.range, 4))) return true;
  }
  return false;
}

const AT: RingPlace = { x: 0, y: 0, z: 0, size: 1 };
/** Lay the ring under `t`, or (null) hang it to the camera again as it was. */
export function layRing(ring: Mesh, t: Parameters<typeof ringUnder>[0] | null): void {
  const flat = !!t; if ((ring.billboardMode === 0) !== flat) { ring.billboardMode = flat ? 0 : 7; ring.rotation.x = flat ? 0 : Math.PI / 2; ring.scaling.setAll(1); }
  if (!t) return;
  ringUnder(t, AT); ring.position.set(AT.x, AT.y, AT.z); ring.scaling.set(AT.size, 1, AT.size);
}
