// WHERE A NEW BUILDING STANDS (lane/homes-cities). A lamp may land in the middle of the view; a building there covers the court, and the next one stood inside it.
// So a building added from the shelf takes the free ground nearest to where the creator is looking: off the play and the camera's line (the publish check's own
// areas), clear of the buildings already there, its front turned to the court. If all of that is full it lands where it was asked, as anything does. Pure.

import { buildingSize } from './catalog';
import { anyTemplate } from '../homes/allTemplates';
import type { BuildingObject, StudioVenue } from './doc';
import { CORRIDOR_HALF_M, cameraCorridor, touchesArea } from './publishGate';
import { targetOf } from './targets';

export interface BuildingSpot { at: [number, number, number]; ry: number }
/** Steps of the search, how far it goes, and the gap kept between two plots (m). [TUNE] */
export const SPOT = { step: 2, far: 80, gap: 1 } as const;
type Box = readonly [minX: number, maxX: number, minZ: number, maxZ: number];

const sizeOf = (o: Pick<BuildingObject, 'template' | 'doc'>): readonly [number, number] => { const d = o.doc ?? anyTemplate(o.template)?.make(); if (!d) return [2, 2]; const s = buildingSize(d); return [s[0], s[2]]; };
/** The ground a building covers, as a box along the axes (a turned one's outline). */
function boxOf(o: Pick<BuildingObject, 'template' | 'doc'>, x: number, z: number, ry: number, s = 1): Box {
  const [w, d] = sizeOf(o), c = Math.abs(Math.cos(ry)), q = Math.abs(Math.sin(ry)), hx = ((w * c + d * q) * s) / 2, hz = ((w * q + d * c) * s) / 2;
  return [x - hx, x + hx, z - hz, z + hz];
}

export function buildingSpot(v: Pick<StudioVenue, 'base' | 'objects'>, item: Pick<BuildingObject, 'template' | 'doc'>, want: readonly [number, number, number]): BuildingSpot {
  const t = targetOf(v.base.target), play = t?.playArea ?? [], line = t ? cameraCorridor(t) : null;
  const others = v.objects.flatMap((o) => (o.type === 'building' ? [boxOf(o, o.t.p[0], o.t.p[2], o.t.ry, o.t.s)] : []));
  const clear = (b: Box): boolean => {
    if (others.some((o) => b[0] < o[1] + SPOT.gap && b[1] > o[0] - SPOT.gap && b[2] < o[3] + SPOT.gap && b[3] > o[2] - SPOT.gap)) return false;
    for (let x = b[0]; ; x = Math.min(b[1], x + 1)) {
      for (let z = b[2]; ; z = Math.min(b[3], z + 1)) { if (touchesArea([x, z], 0.5, play) || (line && near([x, z], line[0], line[1]) < CORRIDOR_HALF_M)) return false; if (z >= b[3]) break; }
      if (x >= b[1]) break;
    }
    return true;
  };
  let best: BuildingSpot | null = null, bd = Infinity;
  for (let x = -SPOT.far; x <= SPOT.far; x += SPOT.step) for (let z = -SPOT.far; z <= SPOT.far; z += SPOT.step) {
    const d = Math.hypot(x - want[0], z - want[2]);
    if (d >= bd) continue;
    const ry = Math.abs(x) > Math.abs(z) ? (x > 0 ? -Math.PI / 2 : Math.PI / 2) : z > 0 ? Math.PI : 0;   // its front (+z) looks at the court
    if (clear(boxOf(item, x, z, ry))) { best = { at: [x, 0, z], ry }; bd = d; }
  }
  return best ?? { at: [want[0], 0, want[2]], ry: 0 };
}
const near = (p: readonly [number, number], a: readonly [number, number], b: readonly [number, number]): number => { const dx = b[0] - a[0], dz = b[1] - a[1], l = dx * dx + dz * dz, k = l > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / l)) : 0; return Math.hypot(p[0] - a[0] - k * dx, p[1] - a[1] - k * dz); };
