/**
 * HOMES AND BUILDINGS: the plain blocks round the street, in the street's own clothes (lane/homes-cities; owner 2026-12-28: "integrated
 * seamlessly"). The city's buildings are boxes with windows painted on; beside a street of real fronts they looked like another game. This
 * lays a thin skin over each one: the same trim sheet, paints, frames, sills, bands and cornices as the homes kit, kept light (about a
 * thousand triangles a building). The city's own box stays under it, so nothing is lost far away and nothing about the walking changes.
 * It has no doors: a door in this city leads somewhere (docs/handoff/homes-cities.md lists them). Pure.
 */
import type { Building } from '@/lib/adventure/city/cityBlocks';
import { Layer, quad } from './build';
import { PAINTS, ROOFS, toneRgb } from './lists';

type RGB = [number, number, number];
/** What a building may wear: its wall's paint, its ground floor's, its trim's (PAINTS), its walls' rows of the sheet (upper, ground), its cornice's (ROOFS). */
const LOOKS: ReadonlyArray<readonly [wall: number, base: number, trim: number, row: number, baseRow: number, roof: number]> = [
  [4, 0, 1, 2, 3, 5], [2, 20, 19, 0, 3, 0], [15, 1, 0, 1, 0, 2], [5, 19, 0, 2, 0, 5], [10, 0, 1, 1, 3, 1], [0, 18, 11, 0, 2, 6], [20, 21, 1, 2, 3, 1], [7, 0, 12, 0, 3, 3], [3, 1, 19, 0, 2, 0], [13, 1, 17, 1, 3, 2],
];
export const hashOf = (id: string): number => { let h = 2166136261; for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619); return (h ^ (h >>> 13)) >>> 0; };
/** A floor's height, a window bay's width (m), and how far the skin stands off the box. [TUNE] */
export const DRESS = { floor: 3.2, bay: 3.3, off: 0.12 } as const;
const mul = (c: RGB, k: number): RGB => [Math.min(1, c[0] * k), Math.min(1, c[1] * k), Math.min(1, c[2] * k)];

/** Is this one of the plain blocks (a grown box with painted windows, standing on the ground)? */
export const plainBlock = (b: Building): boolean => !!b.windows && !b.open && !b.landmark && !(b.y0 ?? 0) && b.h >= 5 && b.h <= 40 && b.maxX - b.minX > 5 && b.maxZ - b.minZ > 5;

export function dressBuilding(solid: Layer, glow: Layer, b: Building): void {
  const seed = hashOf(b.id), L = LOOKS[seed % LOOKS.length], wall = toneRgb(PAINTS[L[0]].hex), base = toneRgb(PAINTS[L[1]].hex), trim = toneRgb(PAINTS[L[2]].hex), top = toneRgb(ROOFS[L[5]].hex), o = DRESS.off;
  const floors = Math.max(1, Math.round((b.h - 0.6) / DRESS.floor)), fh = (b.h - 0.2) / floors, X0 = b.minX - o, X1 = b.maxX + o, Z0 = b.minZ - o, Z1 = b.maxZ + o, shutters = (seed >> 5) % 3 === 0, boxes = (seed >> 7) % 3 === 0;
  // each side as its own flat frame: `u` runs along it, `out` away from it
  const sides: ReadonlyArray<readonly [ox: number, oz: number, ux: number, uz: number, nx: number, nz: number, len: number]> = [[X0, Z1, 1, 0, 0, 1, X1 - X0], [X1, Z0, -1, 0, 0, -1, X1 - X0], [X1, Z1, 0, -1, 1, 0, Z1 - Z0], [X0, Z0, 0, 1, -1, 0, Z1 - Z0]];
  sides.forEach(([ox, oz, ux, uz, nx, nz, len], side) => {
    const P = (u: number, y: number, d = 0): [number, number, number] => [ox + ux * u + nx * d, y, oz + uz * u + nz * d];
    const face = (Q: Layer, u0: number, u1: number, y0: number, y1: number, d: number, row: number, lo: RGB, hi: RGB = lo, v1 = 1): void => quad(Q, [P(u0, y0, d), P(u1, y0, d), P(u1, y1, d), P(u0, y1, d)], [nx, 0, nz], row, [[u0, 0], [u1, 0], [u1, v1], [u0, v1]], [lo, lo, hi, hi]);
    const shelf = (u0: number, u1: number, y0: number, y1: number, d: number, c: RGB): void => { face(solid, u0, u1, y0, y1, d, 7, c); quad(solid, [P(u0, y1, 0), P(u1, y1, 0), P(u1, y1, d), P(u0, y1, d)], [0, 1, 0], 7, [[u0, 0], [u1, 0], [u1, 1], [u0, 1]], mul(c, 1.06)); quad(solid, [P(u0, y0, 0), P(u1, y0, 0), P(u1, y0, d), P(u0, y0, d)], [0, -1, 0], 7, [[u0, 0], [u1, 0], [u1, 1], [u0, 1]], mul(c, 0.6)); };
    const bays = Math.max(1, Math.round((len - 1) / DRESS.bay)), bw = len / bays;
    for (let f = 0; f < floors; f++) {
      const y = f * fh, c = f ? wall : base, last = f === floors - 1;
      face(solid, 0, len, y, y + fh, 0, f ? L[3] : L[4], mul(c, f ? 0.97 : 0.8), mul(c, last ? 0.74 : 0.95), Math.min(1, fh / 3));
      for (let i = 0; i < bays; i++) {
        if (bays > 3 && ((seed >> (i + side)) & 7) === 0) continue;   // a blind bay here and there
        const wide = f === 0, w = Math.min(bw - 0.9, wide ? 1.9 : 1.15) / 2, u = (i + 0.5) * bw, y0 = y + (wide ? 0.7 : 0.95), y1 = y + Math.min(fh - 0.45, wide ? 2.6 : 2.4), t = 0.09;
        const sky = (q: number): RGB => [0.3 + 0.36 * q, 0.48 + 0.32 * q, 0.58 + 0.32 * q];
        quad(glow, [P(u - w, y0, 0.02), P(u + w, y0, 0.02), P(u + w, y1, 0.02), P(u - w, y1, 0.02)], [nx, 0, nz], 10, [[0, 0], [0.1, 0], [0.1, 0.1], [0, 0.1]], [sky(0.05), sky(0.05), sky(0.75), sky(0.75)]);
        face(solid, u - w - t, u - w, y0, y1, 0.05, 7, trim); face(solid, u + w, u + w + t, y0, y1, 0.05, 7, trim); face(solid, u - w - t, u + w + t, y1, y1 + t * 1.3, 0.06, 7, trim); if (wide) face(solid, u - 0.03, u + 0.03, y0, y1, 0.045, 7, trim); else face(solid, u - w, u + w, (y0 + y1) / 2 - 0.03, (y0 + y1) / 2 + 0.03, 0.045, 7, trim);
        shelf(u - w - 0.16, u + w + 0.16, y0 - 0.1, y0, 0.16, trim);
        if (f && shutters) for (const s of [-1, 1]) face(solid, u + s * (w + 0.3) - 0.2, u + s * (w + 0.3) + 0.2, y0, y1, 0.055, 1, mul(top, 0.95));
        if (f && boxes && (i + f + side) % 2 === 0) { shelf(u - w, u + w, y0, y0 + 0.2, 0.26, mul(trim, 0.8)); face(solid, u - w + 0.05, u + w - 0.05, y0 + 0.18, y0 + 0.44, 0.2, 9, [0.42, 0.66, 0.34], [0.62, 0.8, 0.42]); }
      }
    }
    shelf(-0.06, len + 0.06, 0, 0.32, 0.07, mul(base, 0.62));                                     // the foot
    if (floors > 1) shelf(-0.05, len + 0.05, fh - 0.14, fh + 0.14, 0.13, trim);                    // over the ground floor
    shelf(-0.18, len + 0.18, b.h - 0.42, b.h + 0.3, 0.26, mul(top, 0.92)); shelf(-0.1, len + 0.1, b.h - 0.62, b.h - 0.42, 0.14, trim);   // the cornice
  });
  quad(solid, [[X0, b.h + 0.06, Z0], [X1, b.h + 0.06, Z0], [X1, b.h + 0.06, Z1], [X0, b.h + 0.06, Z1]], [0, 1, 0], 3, [[0, 0], [X1 - X0, 0], [X1 - X0, 1], [0, 1]], mul(top, 0.7));
}
