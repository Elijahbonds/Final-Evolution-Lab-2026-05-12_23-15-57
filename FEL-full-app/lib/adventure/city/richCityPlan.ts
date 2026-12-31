/**
 * THE RICH CITY: the plan (pure, no scene). Where the lamps, trees, benches and beds stand at Crossroads Court and on the street
 * to the market, and the light that reaches the ground there. The streets are read off the city's own 64 m grid.
 */
import { castersOf, type NaturePlacement } from '@/lib/babylon/visual/nature/natureField';
import { hash2 } from '@/lib/babylon/visual/nature/natureMath';
import { paintControl, type Pixels } from '@/lib/babylon/visual/nature/naturePixels';
import type { StreetPlacement } from '@/lib/babylon/visual/street/streetField';
import { ROAD_HALF, cityPieces, type Building, type PieceContent } from './cityBlocks';
import type { DoorsOn } from './cityDoors';
import { FOUNTAIN, SQUARE } from './cityLayout';

/** The pieces drawn richly: Crossroads Court's sixteen and the row of the street to the market. */
export const RICH_CELLS = { k0: 10, k1: 13, r0: 5, r1: 8, street: 9 } as const;
export const RICH_RECT = { minX: 480, maxX: 736, minZ: -128, maxZ: 192 } as const;
export const inRichRect = (x: number, z: number, e = 0): boolean => x >= RICH_RECT.minX - e && x <= RICH_RECT.maxX + e && z >= RICH_RECT.minZ - e && z <= RICH_RECT.maxZ + e;
export const isRichPiece = (p: Pick<PieceContent, 'k' | 'r'>): boolean => p.k >= RICH_CELLS.k0 && p.k <= RICH_CELLS.k1 && p.r >= RICH_CELLS.r0 && p.r <= RICH_CELLS.street;

/** The plaza: half its side (m), the beds' ring round the fountain, and each bed from one angle to another (degrees, 0 = east, 90 = south). */
export const PLAZA_HALF = 64 - ROAD_HALF;
export const BED_IN = 27, BED_OUT = 35.5;
export const BEDS: ReadonlyArray<readonly [number, number]> = [[12, 74], [106, 168], [192, 224], [316, 348]];
/** The palms' line, in from the plaza's edge, and their step along it. */
export const PALM_LINE = 53, PALM_STEP = 16, PALM_FIRST = 12;

const RAD = Math.PI / 180;
const onRing = (r: number, deg: number): [number, number] => [FOUNTAIN.x + Math.cos(deg * RAD) * r, FOUNTAIN.z + Math.sin(deg * RAD) * r];
export const inBed = (x: number, z: number, inset = 0): boolean => {
  const dx = x - FOUNTAIN.x, dz = z - FOUNTAIN.z, r = Math.hypot(dx, dz), a = (Math.atan2(dz, dx) / RAD + 360) % 360, e = (inset / Math.max(1, r)) / RAD;
  return r > BED_IN + inset && r < BED_OUT - inset && BEDS.some(([p, q]) => a > p + e && a < q - e);
};

/** The palms round the plaza: rows along all four sides, open where the paths come in. */
export function palmSpots(): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) for (const t of [-1, 1]) {
    const a = t * (PALM_FIRST + i * PALM_STEP);
    out.push([SQUARE.x + a, SQUARE.z + s * PALM_LINE], [SQUARE.x + s * PALM_LINE, SQUARE.z + a]);
  }
  return out;
}

export function naturePlan(): NaturePlacement[] {
  const out: NaturePlacement[] = [];
  palmSpots().forEach(([x, z], i) => out.push({ kind: 'palmTall', x, z, yaw: hash2(i, 1, 9) * 6.28, scale: 0.92 + 0.16 * hash2(i, 2, 9), tall: 0.92 + 0.22 * hash2(i, 3, 9) }));
  BEDS.forEach(([a, b], j) => {
    const n = Math.max(2, Math.round((b - a) / 17));
    for (let i = 0; i < n; i++) { const [x, z] = onRing(31.3, a + (b - a) * (i + 0.5) / n); out.push({ kind: (i + j) % 3 === 1 ? 'bloomTree' : 'shadeTree', x, z, yaw: hash2(i, j, 4) * 6.28, scale: 0.9 + 0.2 * hash2(i, j, 5) }); }
    const m = Math.round((b - a) / 4.2);
    for (let i = 0; i < m; i++) { const [x, z] = onRing(i % 2 ? BED_OUT - 1.3 : BED_IN + 1.3, a + 3 + (b - a - 6) * (i + 0.5) / m); out.push({ kind: hash2(i, j, 6) > 0.6 ? 'bushBloom' : 'bush', x, z, yaw: hash2(i, j, 7) * 6.28, scale: 0.75 + 0.35 * hash2(i, j, 8) }); }
    for (let i = 0; i < 150; i++) { const [x, z] = onRing(BED_IN + 0.7 + (BED_OUT - BED_IN - 1.4) * hash2(i, j, 11), a + 1.5 + (b - a - 3) * hash2(i, j, 12)); out.push({ kind: hash2(i, j, 13) > 0.72 ? 'flowers' : 'grass', x, z, yaw: hash2(i, j, 14) * 6.28, scale: 0.8 + 0.6 * hash2(i, j, 15) }); }
  });
  return out;
}

/** The lamps, on the spots of today's posts (those are solid; the spots are read from the same data), and what else the pavement holds. */
export function streetPlan(doors?: DoorsOn): StreetPlacement[] {
  const out: StreetPlacement[] = [];
  for (const p of cityPieces(doors)) if (isRichPiece(p)) for (const q of p.props) if (q.kind === 'lamp') out.push({ kind: 'lamp', x: q.x, z: q.z, yaw: q.x % 64 < 40 ? 0 : 1.57, scale: q.s });
  for (const [a, b] of BEDS) {
    const n = b - a > 40 ? 3 : 2;
    for (let i = 0; i < n; i++) { const deg = a + (b - a) * (i + 0.5) / n, [x, z] = onRing(BED_IN - 1, deg); out.push({ kind: 'bench', x, z, yaw: -deg * RAD - Math.PI / 2 }); }
    const [bx, bz] = onRing(BED_IN - 0.9, a + 1.5); out.push({ kind: 'bin', x: bx, z: bz });
  }
  return out;
}

/** Every building that can throw shade on the rich ground. */
export const shadeBuildings = (doors?: DoorsOn): Building[] => cityPieces(doors).filter((p) => p.k >= 8 && p.k <= 15 && p.r >= 3 && p.r <= 11).flatMap((p) => p.buildings.filter((b) => !b.open && b.h > 2));

/** A tower's shade is thrown as from this height at most: in truth the towers would lay the whole square, and the spot where a player arrives, in shade all day. [TUNE] */
export const SHADE_TOP = 18;

/** One pixel a metre: r = the sun that reaches the ground, g = open sky (dark at the foot of a wall). */
export function paintCityShade(sunTo: readonly [number, number, number], buildings: readonly Building[], plants: readonly NaturePlacement[]): Pixels {
  const R = RICH_RECT, w = R.maxX - R.minX, h = R.maxZ - R.minZ, lit = new Float32Array(w * h).fill(1), open = new Float32Array(w * h).fill(1);
  const trees = paintControl(w, R.minX, R.minZ, w, w, () => ({ paving: 1 }), castersOf(plants), sunTo).data;
  for (let i = 0; i < w * w; i++) lit[i] = trees[i * 4 + 3] / 255;
  const kx = -sunTo[0] / Math.max(0.12, sunTo[1]), kz = -sunTo[2] / Math.max(0.12, sunTo[1]);
  for (const b of buildings) {
    const top = Math.min(SHADE_TOP, b.h), ex = kx * top, ez = kz * top;
    const x0 = Math.max(0, Math.floor(Math.min(b.minX, b.minX + ex) - R.minX)), x1 = Math.min(w - 1, Math.ceil(Math.max(b.maxX, b.maxX + ex) - R.minX));
    const z0 = Math.max(0, Math.floor(Math.min(b.minZ, b.minZ + ez) - R.minZ)), z1 = Math.min(h - 1, Math.ceil(Math.max(b.maxZ, b.maxZ + ez) - R.minZ));
    for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) {
      // back along the sun from here: does the line meet the walls below the roof?
      const x = R.minX + i + 0.5, z = R.minZ + j + 0.5; let t0 = 0, t1 = top;
      for (const [p, k, lo, hi] of [[x, kx, b.minX, b.maxX], [z, kz, b.minZ, b.maxZ]] as const) {
        if (Math.abs(k) < 1e-6) { if (p < lo || p > hi) t1 = -1; continue; }
        const a = (p - lo) / k, c = (p - hi) / k; t0 = Math.max(t0, Math.min(a, c)); t1 = Math.min(t1, Math.max(a, c));
      }
      if (t0 <= t1) lit[j * w + i] = 0;
    }
    const e = 3.5;
    for (let j = Math.max(0, Math.floor(b.minZ - e - R.minZ)); j <= Math.min(h - 1, Math.ceil(b.maxZ + e - R.minZ)); j++) for (let i = Math.max(0, Math.floor(b.minX - e - R.minX)); i <= Math.min(w - 1, Math.ceil(b.maxX + e - R.minX)); i++) {
      const x = R.minX + i + 0.5, z = R.minZ + j + 0.5, d = Math.hypot(Math.max(b.minX - x, 0, x - b.maxX), Math.max(b.minZ - z, 0, z - b.maxZ));
      open[j * w + i] = Math.min(open[j * w + i], 0.5 + 0.5 * Math.min(1, d / e));
    }
  }
  const soft = (a: Float32Array): Float32Array => { const o = new Float32Array(w * h); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { let s = 0, n = 0; for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) { const x = i + u, y = j + v; if (x >= 0 && y >= 0 && x < w && y < h) { s += a[y * w + x]; n++; } } o[j * w + i] = s / n; } return o; };
  const l = soft(lit), s = soft(open), data = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) { data[i * 4] = Math.round(l[i] * 255); data[i * 4 + 1] = Math.round(s[i] * 255); data[i * 4 + 2] = 0; data[i * 4 + 3] = 255; }
  return { w, h, data };
}
