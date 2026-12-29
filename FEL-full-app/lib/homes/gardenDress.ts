/**
 * HOMES AND BUILDINGS: the partner's garden opposite your gate, planted (lane/homes-cities; owner's review of the street's picture: the green
 * ground reads as a bare block). The city's hedges, lawn and gate stay where they are and stay as solid as they were; over them go mown
 * grass, leaves on the hedges, a stone path from the gate to the old tree and round it, flowers and benches. Pure.
 */
import { GARDEN } from '@/lib/adventure/city/cityDoors';
import type { Kit } from './kitFile';
import { box, buildThing, quad, type HomeGeometry, type Layer } from './build';

type RGB = [number, number, number];
export const GARDEN_PIECE = [8, 11] as const;
/** The path's half width, the round's inner and outer edge about the tree, the tree's size against the kit's (m). [TUNE] */
export const PLANT = { half: 1.5, inner: 6.4, outer: 9.4, tree: 3.2, strip: 0.6 } as const;
/** What is planted: thing, place, quarter turn, paint. Clear of the path, and of the gate's ring and way back. */
export const PLANTED: ReadonlyArray<readonly [k: 'bush' | 'garden' | 'yard_bench' | 'tree', x: number, z: number, t: number, col: number]> = [
  ...[363, 367, 371].flatMap((x, i) => [['bush', x, GARDEN.gateZ - 2.6, 0, [7, 22, 8][i]], ['bush', x, GARDEN.gateZ + 2.6, 0, [22, 7, 5][i]]] as const),
  ['yard_bench', 384, 277.2, 0, 18], ['yard_bench', 384, 298.8, 2, 18], ['yard_bench', 394.8, 288, 3, 18],
  ['garden', 376, 299.5, 0, 18], ['garden', 392, 276.5, 0, 18], ['garden', 402, 288, 1, 18], ['garden', 376, 276.5, 0, 18], ['garden', 392, 299.5, 0, 18],
  ['tree', 403, 270, 0, 16], ['tree', 366, 270, 0, 16], ['tree', 403, 306, 0, 16], ['tree', 366, 306, 0, 16],
];

export function gardenDress(kit: Kit): HomeGeometry {
  const G = GARDEN, t = G.hedge, [tx, tz] = G.tree, thing = (k: (typeof PLANTED)[number][0], col: number): HomeGeometry => buildThing(kit, { k, col, t: 0 }, 1);
  const out: HomeGeometry = { solid: thing('bush', 7).solid, glow: thing('bush', 7).glow, shade: thing('bush', 7).shade }; for (const L of Object.values(out) as Layer[]) { L.pos = []; L.nrm = []; L.uv = []; L.col = []; L.idx = []; }
  const S = out.solid, flat = (x0: number, x1: number, z0: number, z1: number, y: number, row: number, c: RGB, v = 1): void => quad(S, [[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]], [0, 1, 0], row, [[x0, 0], [x1, 0], [x1, v], [x0, v]], c);
  // the lawn: strips of grass, mown up and down
  const X0 = G.minX + t, X1 = G.maxX - t, Z0 = G.minZ + t, Z1 = G.maxZ - t, n = Math.ceil((Z1 - Z0) / PLANT.strip), d = (Z1 - Z0) / n;
  for (let i = 0; i < n; i++) { const k = Math.floor(i / 5) % 2; flat(X0, X1, Z0 + i * d, Z0 + (i + 1) * d, 0.028, 9, k ? [0.5, 0.74, 0.36] : [0.42, 0.65, 0.3]); }
  // the path: from the street through the gate to the round, and the round itself
  const stone: RGB = [0.78, 0.73, 0.64], edge: RGB = [0.6, 0.55, 0.47], P = PLANT;
  flat(G.minX - 1.4, tx - P.inner - 0.8, G.gateZ - P.half, G.gateZ + P.half, 0.036, 3, stone); for (const s of [-1, 1]) flat(X0, tx - P.outer + 0.3, G.gateZ + s * P.half - 0.1, G.gateZ + s * P.half + 0.1, 0.042, 7, edge);
  const ring = (r0: number, r1: number, y: number, row: number, c: RGB): void => { const N = 24; for (let i = 0; i < N; i++) { const a = (i / N) * Math.PI * 2, b = ((i + 1) / N) * Math.PI * 2, q = (g: number, r: number): [number, number, number] => [tx + Math.cos(g) * r, y, tz + Math.sin(g) * r], w = (r1 * Math.PI * 2) / N; quad(S, [q(a, r0), q(b, r0), q(b, r1), q(a, r1)], [0, 1, 0], row, [[i * w, 0], [(i + 1) * w, 0], [(i + 1) * w, 1], [i * w, 1]], i % 2 ? c : [c[0] * 0.95, c[1] * 0.95, c[2] * 0.95]); } };
  ring(P.inner, P.outer, 0.04, 3, stone); ring(P.outer - 0.1, P.outer + 0.1, 0.044, 7, edge); ring(P.inner - 0.1, P.inner + 0.1, 0.044, 7, edge);
  ring(2.2, 3.4, 0.05, 9, [0.86, 0.62, 0.72]);   // flowers at its foot
  // the hedges: leaves on every side you can see, darker at the foot
  const o = 0.06, green = (y: number): RGB => { const k = 0.55 + (0.42 * y) / G.h; return [0.42 * k, 0.72 * k, 0.32 * k]; };
  const hedge = (x0: number, x1: number, z0: number, z1: number): void => {
    const rows = 4, h = (G.h + o) / rows, side = (a: [number, number], b: [number, number], nx: number, nz: number): void => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let i = 0; i < rows; i++) quad(S, [[a[0], i * h, a[1]], [b[0], i * h, b[1]], [b[0], (i + 1) * h, b[1]], [a[0], (i + 1) * h, a[1]]], [nx, 0, nz], 9, [[i * 0.37, 0], [L + i * 0.37, 0], [L + i * 0.37, 1], [i * 0.37, 1]], [green(i * h), green(i * h), green((i + 1) * h), green((i + 1) * h)]); };
    side([x0 - o, z0 - o], [x1 + o, z0 - o], 0, -1); side([x1 + o, z1 + o], [x0 - o, z1 + o], 0, 1); side([x1 + o, z0 - o], [x1 + o, z1 + o], 1, 0); side([x0 - o, z1 + o], [x0 - o, z0 - o], -1, 0);
    const wide = x1 - x0 > z1 - z0, W = wide ? z1 - z0 + 2 * o : x1 - x0 + 2 * o; for (let i = 0; i < 2; i++) { const a = -o + (i * W) / 2, b = a + W / 2, y = G.h + o, c = green(G.h * 1.1); if (wide) quad(S, [[x0 - o, y, z0 + a], [x1 + o, y, z0 + a], [x1 + o, y, z0 + b], [x0 - o, y, z0 + b]], [0, 1, 0], 9, [[x0, 0], [x1, 0], [x1, 1], [x0, 1]], c); else quad(S, [[x0 + a, y, z0 - o], [x0 + b, y, z0 - o], [x0 + b, y, z1 + o], [x0 + a, y, z1 + o]], [0, 1, 0], 9, [[z0, 0], [z0, 1], [z1, 1], [z1, 0]], c); }
  };
  hedge(G.minX, G.maxX, G.minZ, G.minZ + t); hedge(G.minX, G.maxX, G.maxZ - t, G.maxZ); hedge(G.maxX - t, G.maxX, G.minZ + t, G.maxZ - t); hedge(G.minX, G.minX + t, G.minZ + t, G.gateZ - G.gateHalf); hedge(G.minX, G.minX + t, G.gateZ + G.gateHalf, G.maxZ - t);
  // what is planted, and the old tree
  const cache = new Map<string, HomeGeometry>();
  for (const [k, x, z, q, col] of PLANTED) { const g = cache.get(`${k}.${col}`) ?? thing(k, col); cache.set(`${k}.${col}`, g); for (const n2 of ['solid', 'glow', 'shade'] as const) out[n2].add(g[n2], x, z, q); }
  const old = thing('tree', 16).solid; for (const [yaw, y, k] of [[0.4, 0, 1], [1.5, 0.9, 0.94], [2.7, -0.6, 1.06]] as const) S.place(old, [tx, y, tz], yaw, P.tree * k);   // three crowns on one trunk
  // the gate: boards with their rails between two posts, and a beam over it
  const w0 = G.gateZ - G.gateHalf, w1 = G.gateZ + G.gateHalf, wood: RGB = [0.66, 0.47, 0.31], dark: RGB = [0.45, 0.31, 0.2];
  for (const [x, nx] of [[G.minX + 0.36, -1], [G.minX + 0.84, 1]] as const) for (let i = 0; i < 8; i++) { const a = w0 + ((w1 - w0) * i) / 8, b = w0 + ((w1 - w0) * (i + 1)) / 8, c: RGB = i % 2 ? wood : [wood[0] * 0.88, wood[1] * 0.88, wood[2] * 0.88]; quad(S, [[x, 0.05, a + 0.02], [x, 0.05, b - 0.02], [x, 2.12, b - 0.02], [x, 2.12, a + 0.02]], [nx, 0, 0], 7, [[a, 0], [b, 0], [b, 1], [a, 1]], c); }
  for (const y of [0.4, 1.55]) box(S, G.minX + 0.3, G.minX + 0.9, y, y + 0.18, w0, w1, 7, dark);
  for (const z of [w0, w1]) box(S, G.minX + 0.35, G.minX + 0.85, 0, 3.1, z - 0.22, z + 0.22, 7, dark); box(S, G.minX + 0.25, G.minX + 0.95, 3.1, 3.36, w0 - 0.7, w1 + 0.7, 7, wood);
  return out;
}
