/**
 * THE MARKS, IN DRAWS THAT ARE ALREADY THERE (lane/world-change). The Coast lets its marks into its own sand; the story's floor is one flat
 * paved slab and the city and Venice have no draw left on a phone. So there the marks are painted by the magic effects' own pen
 * (visual/magicFx: two draws a scene, shared by every spell): no mesh, no material and no draw of ours.
 *
 * `fx.magicOne` 0 = there is no pen and so nothing to see: the mounts ask first and leave the ground alone.
 */
import type { Scene } from '@babylonjs/core';
import { holdKit } from '@/lib/babylon/visual/magicFx/worldMarks';
import { BODY, type RGB } from '@/lib/babylon/visual/magicFx/batch';
import type { FxKit, Painter } from '@/lib/babylon/visual/magicFx/kit';
import type { Tile } from '@/lib/babylon/visual/magicFx/atlas';
import { flowerSpots } from './shapes';
import { amountOf, familyOf, type ChangeField } from './state';
import type { StampKind } from './table';

/** Picture, colour, strength, and size against the mark's own radius (the pictures fade before their edge). First cuts [TUNE]. */
const LOOK: Partial<Record<StampKind, { t: Tile; c: RGB; a: number; k: number }[]>> = {
  scorch: [{ t: 'scorch', c: [0.12, 0.09, 0.08], a: 0.8, k: 2.3 }],
  bare: [{ t: 'scorch', c: [0.2, 0.15, 0.1], a: 0.75, k: 2.3 }],
  glaze: [{ t: 'pool', c: [0.78, 0.92, 1], a: 0.5, k: 2.4 }, { t: 'frost', c: [0.95, 0.99, 1], a: 0.85, k: 2 }],
  puddle: [{ t: 'pool', c: [0.2, 0.3, 0.38], a: 0.7, k: 2.4 }, { t: 'ripple', c: [0.62, 0.78, 0.88], a: 0.3, k: 1.7 }],
  bloom: [{ t: 'pool', c: [0.3, 0.6, 0.24], a: 0.6, k: 2.4 }],
  sway: [{ t: 'swirl', c: [0.86, 0.95, 0.88], a: 0.3, k: 2.1 }],
  charge: [{ t: 'crack', c: [1, 0.93, 0.45], a: 0.6, k: 2 }],
  dim: [{ t: 'pool', c: [0.2, 0.14, 0.32], a: 0.6, k: 2.5 }],
  chalk: [{ t: 'ring', c: [0.96, 0.94, 0.9], a: 0.6, k: 1.9 }, { t: 'sigil', c: [0.96, 0.94, 0.9], a: 0.4, k: 1.4 }],
};
const PETAL: readonly RGB[] = [[1, 0.84, 0.3], [1, 0.5, 0.66], [1, 1, 1], [0.7, 0.55, 1]];
/** The most marks and flowers drawn at once: the pen is shared with a whole fight, and a phone's holds 704 quads. */
export const PEN_MARKS = { phone: 8, desk: 16 } as const, PEN_FLOWERS = { phone: 24, desk: 60 } as const;
/** Farther than this from the player a mark is not drawn (m). */
export const PEN_FAR_M = 45;

/** Quads this field would cost now (tests hold it under a share of the pen). */
export function penQuads(phone: boolean): number { return (phone ? PEN_MARKS.phone : PEN_MARKS.desk) * 2 + (phone ? PEN_FLOWERS.phone : PEN_FLOWERS.desk) * 2; }

/** How far over the ground you stand on the marks lie (m). A city street is painted in layers up to 5 cm over it (cityDress, cityDressDistricts):
 *  at the story's height the marks lay under the paving and only the flowers showed (seen in the first pictures). */
export const OVER_M = { floor: 0.026, street: 0.062 } as const;
export function paintMarks(k: FxKit, field: ChangeField, at: { x: number; z: number }, over: number = OVER_M.floor): void {
  let left = k.phone ? PEN_MARKS.phone : PEN_MARKS.desk, lift = over;
  for (let q = field.list.length - 1; q >= 0 && left > 0; q--) {
    const s = field.list[q], look = LOOK[s.k];
    if (!look || Math.hypot(s.x - at.x, s.z - at.z) > PEN_FAR_M) continue;
    const a = amountOf(s, field.t); left--; lift += 0.0004;
    for (const l of look) { k.pen.flat(BODY, l.t, s.x, s.y + lift, s.z, s.r * l.k, s.yaw + s.x * 1.7 + s.z, l.c, l.a * a); lift += 0.0004; }
  }
}
export function paintFlowers(k: FxKit, field: ChangeField, at: { x: number; z: number }): void {
  let left = k.phone ? PEN_FLOWERS.phone : PEN_FLOWERS.desk;
  for (let q = field.list.length - 1; q >= 0 && left > 0; q--) {
    const s = field.list[q];
    if (s.k !== 'bloom' || Math.hypot(s.x - at.x, s.z - at.z) > PEN_FAR_M) continue;
    const a = amountOf(s, field.t);
    for (const [x, z, size, , hue] of flowerSpots(s)) {
      if (left-- <= 0) break;
      const h = 0.34 * size * a; k.pen.stand(BODY, 'leaf', x, s.y + 0.01, z, 0, h, 0, h * 0.5, [0.3, 0.6, 0.26], 0.95); k.pen.sprite(BODY, 'star', x, s.y + h + 0.03, z, h * 0.85, h * 0.85, hue * 6, PETAL[Math.floor(hue * 4) % 4], 1);
    }
  }
}

/** Paints a field's marks each frame until disposed. `at`: where the player is. */
export function mountMarks(scene: Scene, field: ChangeField, at: () => { x: number; z: number }, over: number = OVER_M.floor): { dispose(): void } {
  const k = holdKit(scene), any = (): boolean => field.list.some((s) => familyOf(s.k) === 'mark');
  const p: Painter = { ground: (kit) => { if (any()) paintMarks(kit, field, at(), over); }, air: (kit) => { if (any()) paintFlowers(kit, field, at()); } };
  const off = k.add(p);
  return { dispose: off };
}
