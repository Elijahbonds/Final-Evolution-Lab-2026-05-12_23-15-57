/**
 * LANTERNSIDE — THE FAR MESH'S HIDDEN FACES (lane/city-finish, 2026-12-17; FEEL-PANEL.md "city-finish").
 *
 * The far city is ONE mesh of boxes (cityView.farGeometry): every box draws its roof and four walls. Where a box is set against
 * another — a door's posts and lintel on a building's wall (every door, arch and façade in the city), a hoop's arm in its pole, a
 * gym's boards on its wall — some of those faces lie INSIDE the other box: no camera outside it can see them, yet each costs two
 * triangles. Those are the far mesh's cheapest triangles: leaving them out changes no pixel.
 *
 * The rule (pure, `hiddenBoxFaces`): a face of an untapered box is hidden when the whole face lies inside (or on the surface of)
 * another untapered box that stands on the ground (y0 ≤ 0: its open bottom is at or under the ground, so nothing can look up into
 * it) — and not on that box's own outer face looking the same way (two coplanar faces looking out the same way both show), and not
 * a roof level with that box's roof. A tapered box (a crown, a hill) is never trimmed and never hides another's face.
 *
 * `city.farTrim` (group "City · shell"): 1 = the hidden faces are left out of the far mesh (the same picture, measured pixel for
 * pixel: the evidence frames); 0 = every box draws all five faces (before). It made room under the far mesh's 4500-triangle cap
 * (scripts/city-budget-tests.ts) for the Nexus with the arts on, drawn drained (city-flip: 4532, 32 over).
 */

import { feel } from '@/lib/feel-panel/feel';

/** city.farTrim: 1 = the far mesh leaves out the box faces that lie inside another box (no pixel changes); 0 = every face. */
export const CITY_FAR_TRIM = 1;
export const cityFarTrimOn = (): boolean => feel('city.farTrim', CITY_FAR_TRIM) >= 0.5;

/** A far-mesh box as cityView's Geo.box draws it (y0 absent = 0), with its taper (0 = a plain box). */
export interface FarBox { minX: number; maxX: number; minZ: number; maxZ: number; h: number; y0?: number; taper?: number }

/** The face bits of a box, in Geo.box's drawing order: the roof, then the north, east, south and west walls. */
export const FACE = { top: 1, n: 2, e: 4, s: 8, w: 16 } as const;

const EPS = 1e-6;
/** The grid the solids are bucketed by (m): a face looks only at the solids in the cells it touches. */
const CELL = 32;

/** Pure: for each box (in order), the bit mask of its faces that lie inside another grounded, untapered box (0 = draw all five). */
export function hiddenBoxFaces(boxes: readonly FarBox[]): number[] {
  const solids: number[] = [];
  boxes.forEach((b, i) => { if (!b.taper && (b.y0 ?? 0) <= 0.001 && b.h > EPS) solids.push(i); });
  const grid = new Map<string, number[]>();
  const cells = (x0: number, x1: number, z0: number, z1: number, fn: (k: string) => void) => {
    for (let a = Math.floor(x0 / CELL); a <= Math.floor(x1 / CELL); a++) for (let c = Math.floor(z0 / CELL); c <= Math.floor(z1 / CELL); c++) fn(`${a},${c}`);
  };
  for (const i of solids) { const b = boxes[i]; cells(b.minX, b.maxX, b.minZ, b.maxZ, (k) => { const l = grid.get(k); if (l) l.push(i); else grid.set(k, [i]); }); }
  return boxes.map((a, ai) => {
    if (a.taper) return 0;
    const y0 = a.y0 ?? 0;
    const faces: Array<{ bit: number; x0: number; x1: number; z0: number; z1: number; fy0: number; fy1: number }> = [
      { bit: FACE.top, x0: a.minX, x1: a.maxX, z0: a.minZ, z1: a.maxZ, fy0: a.h, fy1: a.h },
      { bit: FACE.n, x0: a.minX, x1: a.maxX, z0: a.minZ, z1: a.minZ, fy0: y0, fy1: a.h },
      { bit: FACE.e, x0: a.maxX, x1: a.maxX, z0: a.minZ, z1: a.maxZ, fy0: y0, fy1: a.h },
      { bit: FACE.s, x0: a.minX, x1: a.maxX, z0: a.maxZ, z1: a.maxZ, fy0: y0, fy1: a.h },
      { bit: FACE.w, x0: a.minX, x1: a.minX, z0: a.minZ, z1: a.maxZ, fy0: y0, fy1: a.h },
    ];
    let mask = 0;
    for (const f of faces) {
      const seen = new Set<number>();
      let hid = false;
      cells(f.x0, f.x1, f.z0, f.z1, (k) => {
        if (hid) return;
        for (const bi of grid.get(k) ?? []) {
          if (bi === ai || seen.has(bi)) continue;
          seen.add(bi);
          const b = boxes[bi];
          if (f.x0 < b.minX - EPS || f.x1 > b.maxX + EPS || f.z0 < b.minZ - EPS || f.z1 > b.maxZ + EPS || f.fy0 < (b.y0 ?? 0) - EPS || f.fy1 > b.h + EPS) continue;
          // on b's own outer face looking the same way: both show (left alone)
          if (f.bit === FACE.n && Math.abs(f.z0 - b.minZ) < EPS) continue;
          if (f.bit === FACE.s && Math.abs(f.z0 - b.maxZ) < EPS) continue;
          if (f.bit === FACE.w && Math.abs(f.x0 - b.minX) < EPS) continue;
          if (f.bit === FACE.e && Math.abs(f.x0 - b.maxX) < EPS) continue;
          if (f.bit === FACE.top && Math.abs(a.h - b.h) < EPS) continue;
          hid = true; break;
        }
      });
      if (hid) mask |= f.bit;
    }
    return mask;
  });
}
