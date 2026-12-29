/**
 * HOMES AND BUILDINGS: the plain blocks round the street, in the street's own clothes (lane/homes-cities; owner 2026-12-28: "integrated
 * seamlessly"). The city's buildings are boxes with windows painted on; beside a street of real fronts they looked like another game. This
 * lays a thin skin over each one: the same trim sheet, paints, frames, sills, bands and cornices as the homes kit, kept light (about a
 * thousand triangles a building). The city's own box stays under it, so nothing is lost far away and nothing about the walking changes.
 * Some of them are shops: wide panes, a sign board, striped awnings, and a rolled-down shutter where the door would be, because a door in
 * this city leads somewhere (docs/handoff/homes-cities.md lists them). Where the city hung a door, a stand or a sign on a wall, that wall's
 * lower part is left as it is. On the roofs: a tiled skirt or a parapet, vents, a water tank; what stands there is solid (roofThings). Pure.
 */
import type { Building } from '@/lib/adventure/city/cityBlocks';
import { Layer, box as boxOf, quad } from './build';
import { LOOKS, hashOf } from './dressLooks';
import { PAINTS, ROOFS, toneRgb } from './lists';
export { hashOf, plainBlock } from './dressLooks';

type RGB = [number, number, number];
/** A floor's height, a window bay's width (m), and how far the skin stands off the box. [TUNE] */
export const DRESS = { floor: 3.2, bay: 3.3, off: 0.12, awning: 1.1, bare: 5 } as const;
/** A building's sides, in the order they are dressed. */
export type Side = 0 | 1 | 2 | 3;   // south (+z), north (-z), east (+x), west (-x)
export interface Mark { minX: number; maxX: number; minZ: number; maxZ: number }
/** The sides the city has already put something on (a door's frame, an awning, a board). */
export function markedSides(b: Mark, marks: readonly Mark[]): ReadonlySet<Side> {
  const R = 0.7, out = new Set<Side>(), hit = (x0: number, x1: number, z0: number, z1: number): boolean => marks.some((m) => m.maxX > x0 && m.minX < x1 && m.maxZ > z0 && m.minZ < z1);
  if (hit(b.minX, b.maxX, b.maxZ - 0.05, b.maxZ + R)) out.add(0); if (hit(b.minX, b.maxX, b.minZ - R, b.minZ + 0.05)) out.add(1); if (hit(b.maxX - 0.05, b.maxX + R, b.minZ, b.maxZ)) out.add(2); if (hit(b.minX - R, b.minX + 0.05, b.minZ, b.maxZ)) out.add(3);
  return out;
}
/** What stands on a dressed roof (m): solid where it is drawn. A tank on the taller ones, a stair hut, vents. */
export interface RoofThing { kind: 'hut' | 'tank' | 'vent'; minX: number; maxX: number; minZ: number; maxZ: number; y0: number; y1: number }
export function roofThings(b: Building): RoofThing[] {
  const s = hashOf(b.id) >>> 3, w = b.maxX - b.minX, d = b.maxZ - b.minZ, out: RoofThing[] = []; if (w < 10 || d < 10) return out;
  const at = (kind: RoofThing['kind'], u: number, v: number, half: number, h: number): void => { const x = b.minX + 2.6 + (w - 5.2) * u, z = b.minZ + 2.6 + (d - 5.2) * v; out.push({ kind, minX: x - half, maxX: x + half, minZ: z - half, maxZ: z + half, y0: b.h, y1: b.h + h }); };
  if (b.h > 9 && s % 3 !== 0) at('tank', (s >> 2) % 2 ? 0.08 : 0.92, (s >> 3) % 2 ? 0.1 : 0.9, 1.1, 3.4);
  if (s % 4 !== 1) at('hut', 0.5, (s >> 4) % 2 ? 0.3 : 0.7, 1.4, 2.3);
  at('vent', (s >> 5) % 2 ? 0.25 : 0.75, 0.5, 0.35, 0.9);
  return out;
}
const mul = (c: RGB, k: number): RGB => [Math.min(1, c[0] * k), Math.min(1, c[1] * k), Math.min(1, c[2] * k)];


/** `night` 0 day .. 1 night (homes.night): the shop windows and two in three of the others are lit, the rest go dark; the same ones every time. */
export function dressBuilding(solid: Layer, glow: Layer, b: Building, marks: readonly Mark[] = [], night = 0): void {
  const pane = (day: number[], k: number, u: number, y: number, shop = false): [number, number, number] => { const lit = shop || (Math.abs(Math.round(u * 7) * 31 + Math.round(y * 3) * 17 + Math.round(b.minX)) % 3) > 0, to = lit ? [1, 0.83 - 0.1 * k, 0.5 - 0.1 * k] : [0.14, 0.18, 0.28]; return [0, 1, 2].map((i) => day[i] + (to[i] - day[i]) * night) as [number, number, number]; };
  const seed = hashOf(b.id), L = LOOKS[seed % LOOKS.length], wall = toneRgb(PAINTS[L[0]].hex), base = toneRgb(PAINTS[L[1]].hex), trim = toneRgb(PAINTS[L[2]].hex), top = toneRgb(ROOFS[L[5]].hex), o = DRESS.off;
  const floors = Math.max(1, Math.round((b.h - 0.6) / DRESS.floor)), fh = (b.h - 0.2) / floors, X0 = b.minX - o, X1 = b.maxX + o, Z0 = b.minZ - o, Z1 = b.maxZ + o, shutters = (seed >> 5) % 3 === 0, boxes = (seed >> 7) % 3 === 0, bare = markedSides(b, marks), shop = seed % 5 < 3, skirt = floors > 1 && (seed >>> 9) % 5 < 2, cloth = toneRgb(PAINTS[[4, 16, 11, 9, 5, 14][(seed >>> 11) % 6]].hex), cream: RGB = [0.95, 0.92, 0.85];
  // each side as its own flat frame: `u` runs along it, `out` away from it
  const sides: ReadonlyArray<readonly [ox: number, oz: number, ux: number, uz: number, nx: number, nz: number, len: number]> = [[X0, Z1, 1, 0, 0, 1, X1 - X0], [X1, Z0, -1, 0, 0, -1, X1 - X0], [X1, Z1, 0, -1, 1, 0, Z1 - Z0], [X0, Z0, 0, 1, -1, 0, Z1 - Z0]];
  sides.forEach(([ox, oz, ux, uz, nx, nz, len], side) => {
    const P = (u: number, y: number, d = 0): [number, number, number] => [ox + ux * u + nx * d, y, oz + uz * u + nz * d];
    const face = (Q: Layer, u0: number, u1: number, y0: number, y1: number, d: number, row: number, lo: RGB, hi: RGB = lo, v1 = 1): void => quad(Q, [P(u0, y0, d), P(u1, y0, d), P(u1, y1, d), P(u0, y1, d)], [nx, 0, nz], row, [[u0, 0], [u1, 0], [u1, v1], [u0, v1]], [lo, lo, hi, hi]);
    const shelf = (u0: number, u1: number, y0: number, y1: number, d: number, c: RGB): void => { face(solid, u0, u1, y0, y1, d, 7, c); quad(solid, [P(u0, y1, 0), P(u1, y1, 0), P(u1, y1, d), P(u0, y1, d)], [0, 1, 0], 7, [[u0, 0], [u1, 0], [u1, 1], [u0, 1]], mul(c, 1.06)); quad(solid, [P(u0, y0, 0), P(u1, y0, 0), P(u1, y0, d), P(u0, y0, d)], [0, -1, 0], 7, [[u0, 0], [u1, 0], [u1, 1], [u0, 1]], mul(c, 0.6)); };
    const bays = Math.max(1, Math.round((len - 1) / DRESS.bay)), bw = len / bays;
    /** The ground floor as a row of shops: a foot, panes from the hip to the sign board, posts between, awnings, one bay rolled shut. */
    const shopFront = (): void => {
      const y0 = 0.5, y1 = Math.min(fh - 0.75, 2.5), shut = (seed >>> (4 + side)) % bays, run = 2 + ((seed >>> 13) % 2);
      for (let i = 0; i < bays; i++) {
        const u0 = i * bw + 0.16, u1 = (i + 1) * bw - 0.16;
        if (i === shut) face(solid, (u0 + u1) / 2 - 0.85, (u0 + u1) / 2 + 0.85, 0.06, y1, 0.03, 1, [0.5, 0.52, 0.55], [0.66, 0.68, 0.7], 2);
        else { quad(glow, [P(u0, y0, 0.02), P(u1, y0, 0.02), P(u1, y1, 0.02), P(u0, y1, 0.02)], [nx, 0, nz], 10, [[0, 0], [0.1, 0], [0.1, 0.1], [0, 0.1]], [[0.32, 0.42, 0.48], [0.32, 0.42, 0.48], [0.6, 0.76, 0.84], [0.6, 0.76, 0.84]].map((c, i) => pane(c, i > 1 ? 1 : 0, u0, y0, true))); face(solid, (u0 + u1) / 2 - 0.03, (u0 + u1) / 2 + 0.03, y0, y1, 0.045, 7, trim); face(solid, u0, u1, 0.32, y0, 0.05, 7, mul(cloth, 0.7)); }
        face(solid, i * bw - 0.02, i * bw + 0.16, 0.06, y1 + 0.1, 0.06, 7, trim); if (i === bays - 1) face(solid, len - 0.16, len + 0.02, 0.06, y1 + 0.1, 0.06, 7, trim);
      }
      face(solid, 0, len, y1, y1 + 0.52, 0.07, 7, mul(cloth, 0.62)); face(solid, 0, len, y1 + 0.52, y1 + 0.6, 0.08, 7, trim);
      for (let a = (seed >>> 6) % 2; a < bays; a += run + 1) {   // every few bays an awning, in stripes, with its hem
        const u0 = a * bw + 0.1, u1 = Math.min(bays, a + run) * bw - 0.1, n = Math.max(3, Math.round((u1 - u0) / 0.95)), D = DRESS.awning, yb = Math.max(2.3, y1 - 0.1), ya = yb + 0.52;
        for (let k = 0; k < n; k++) { const p = u0 + ((u1 - u0) * k) / n, q = u0 + ((u1 - u0) * (k + 1)) / n, c = k % 2 ? cream : cloth; quad(solid, [P(p, yb, D), P(q, yb, D), P(q, ya, 0.08), P(p, ya, 0.08)], [nx * 0.42, 0.9, nz * 0.42], 8, [[p, 0], [q, 0], [q, 1], [p, 1]], c); quad(solid, [P(p, yb, D), P(q, yb, D), P(q, ya, 0.08), P(p, ya, 0.08)], [-nx * 0.42, -0.9, -nz * 0.42], 8, [[p, 0], [q, 0], [q, 1], [p, 1]], mul(c, 0.6)); face(solid, p, q, yb - 0.2, yb, D, 8, c); }
      }
    };
    const low = bare.has(side as Side) ? Math.ceil(DRESS.bare / fh) : 0;   // the city's own door, stand or sign is here: these floors stay as they are
    for (let f = low; f < floors; f++) {
      const y = f * fh, c = f ? wall : base, last = f === floors - 1;
      face(solid, 0, len, y, y + fh, 0, f ? L[3] : L[4], mul(c, f ? 0.97 : 0.8), mul(c, last ? 0.74 : 0.95), Math.min(1, fh / 3));
      if (f === 0 && shop && side < 2) { shopFront(); continue; }
      for (let i = 0; i < bays; i++) {
        if (bays > 3 && ((seed >> (i + side)) & 7) === 0) continue;   // a blind bay here and there
        const wide = f === 0, w = Math.min(bw - 0.9, wide ? 1.9 : 1.15) / 2, u = (i + 0.5) * bw, y0 = y + (wide ? 0.7 : 0.95), y1 = y + Math.min(fh - 0.45, wide ? 2.6 : 2.4), t = 0.09;
        const sky = (q: number): RGB => [0.3 + 0.36 * q, 0.48 + 0.32 * q, 0.58 + 0.32 * q];
        quad(glow, [P(u - w, y0, 0.02), P(u + w, y0, 0.02), P(u + w, y1, 0.02), P(u - w, y1, 0.02)], [nx, 0, nz], 10, [[0, 0], [0.1, 0], [0.1, 0.1], [0, 0.1]], [sky(0.05), sky(0.05), sky(0.75), sky(0.75)].map((c, i) => pane(c, i > 1 ? 1 : 0, u, y0)));
        face(solid, u - w - t, u - w, y0, y1, 0.05, 7, trim); face(solid, u + w, u + w + t, y0, y1, 0.05, 7, trim); face(solid, u - w - t, u + w + t, y1, y1 + t * 1.3, 0.06, 7, trim); if (wide) face(solid, u - 0.03, u + 0.03, y0, y1, 0.045, 7, trim); else face(solid, u - w, u + w, (y0 + y1) / 2 - 0.03, (y0 + y1) / 2 + 0.03, 0.045, 7, trim);
        shelf(u - w - 0.16, u + w + 0.16, y0 - 0.1, y0, 0.16, trim);
        if (f && shutters) for (const s of [-1, 1]) face(solid, u + s * (w + 0.3) - 0.2, u + s * (w + 0.3) + 0.2, y0, y1, 0.055, 1, mul(top, 0.95));
        if (f && boxes && (i + f + side) % 2 === 0) { shelf(u - w, u + w, y0, y0 + 0.2, 0.26, mul(trim, 0.8)); face(solid, u - w + 0.05, u + w - 0.05, y0 + 0.18, y0 + 0.44, 0.2, 9, [0.42, 0.66, 0.34], [0.62, 0.8, 0.42]); }
      }
    }
    if (!low) shelf(-0.06, len + 0.06, 0, 0.32, 0.07, mul(base, 0.62));                                     // the foot
    if (floors > 1 && !low) shelf(-0.05, len + 0.05, fh - 0.14, fh + 0.14, 0.13, trim);                    // over the ground floor
    shelf(-0.18, len + 0.18, b.h - 0.42, b.h + 0.3, 0.26, mul(top, 0.92)); shelf(-0.1, len + 0.1, b.h - 0.62, b.h - 0.42, 0.14, trim);   // the cornice
    if (skirt) { const ys = b.h - 0.62 - fh * 0.42; quad(solid, [P(-0.42, ys, 0.42), P(len + 0.42, ys, 0.42), P(len + 0.12, b.h - 0.5, 0.1), P(-0.12, b.h - 0.5, 0.1)], [nx * 0.96, 0.28, nz * 0.96], 6, [[0, 0], [len, 0], [len, 1], [0, 1]], [mul(top, 0.86), mul(top, 0.86), top, top]); face(solid, -0.42, len + 0.42, ys - 0.12, ys, 0.42, 7, trim); }   // the top floor's brow: a leaning band of tiles
  });
  quad(solid, [[X0, b.h + 0.06, Z0], [X1, b.h + 0.06, Z0], [X1, b.h + 0.06, Z1], [X0, b.h + 0.06, Z1]], [0, 1, 0], 3, [[0, 0], [X1 - X0, 0], [X1 - X0, 1], [0, 1]], mul(top, 0.7));
  for (const r of roofThings(b)) {
    const g: RGB = r.kind === 'hut' ? mul(wall, 0.9) : r.kind === 'tank' ? [0.56, 0.4, 0.28] : [0.62, 0.65, 0.68], y0 = r.kind === 'tank' ? r.y0 + 1.1 : r.y0, row = r.kind === 'hut' ? 3 : 1;
    if (r.kind === 'tank') for (const [x, z] of [[r.minX, r.minZ], [r.maxX - 0.14, r.minZ], [r.minX, r.maxZ - 0.14], [r.maxX - 0.14, r.maxZ - 0.14]]) boxOf(solid, x, x + 0.14, r.y0, y0, z, z + 0.14, 7, [0.3, 0.24, 0.2]);
    boxOf(solid, r.minX, r.maxX, y0, r.y1 - 0.12, r.minZ, r.maxZ, row, g); boxOf(solid, r.minX - 0.1, r.maxX + 0.1, r.y1 - 0.12, r.y1, r.minZ - 0.1, r.maxZ + 0.1, 7, mul(top, 0.9));
  }
}
