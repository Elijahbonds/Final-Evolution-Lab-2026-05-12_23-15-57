/**
 * LANTERNSIDE: the Build Store's building on Soundcheck Row, made here from the owner's picture of 2026-12-31 (lane/homes-cities; `city.storeDoor`,
 * ships 0): grey brick corners, cream plaster, a striped awning, the lit sign with three building blocks, three windows over it, a dark ribbed roof.
 * It stands in the row like a terrace house: its front a little proud of the wall it is in, its roof over the roof behind. Plain data, no Babylon and no
 * file to download: faces in the city's own painted style, only the ones that can be seen. storeDoorModel.ts puts it in the scene.
 * The frame is the door's: metres, the origin on the ground in the middle of the opening on the wall's face, the street at -z. All sizes [TUNE].
 */
import { block, type BlockPiece } from '@/lib/babylon/adventure/world/pieces';
import { STORE_DOOR } from './storeDoor';

export const SHOP = { half: 5.5, h: 12.2, depth: 17, face: -0.42, corner: 4.7, brick: -0.55, door: 1, post: 1.3, awning: { x: 5.3, hi: 4.65, lo: 3.85, out: -1.75 } } as const;
export interface ShopFace { p: readonly (readonly number[])[]; n: readonly [number, number, number]; hex: string }
const C = { cream: '#D9D2C0', dark: '#23272E', roof: '#343A43', rib: '#272C33', sill: '#6E6A68', lintel: '#2A2E35', glass: '#24374F', pane: '#2F4866', gold: '#D9B21E', navy: '#3B4656', stripe: '#EFE7D5', slab: '#8E9296', joint: '#74787C' } as const;
const BRICK = ['#6E747C', '#626870', '#7B828A', '#686E77'] as const;
/** Neon: drawn at its own brightness, day and night. */
export const NEON = { cyan: '#2BE8F2', yellow: '#FFE92E', gold: '#F2C318' } as const;

class Faces {
  readonly list: ShopFace[] = [];
  quad(p: number[][], n: [number, number, number], hex: string): void { this.list.push({ p, n, hex }); }
  /** The five faces of a box that can be seen from the street (never its back); `only` picks some: s street, e, w, t top, b under. */
  box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, hex: string, only = 'sewtb'): void {
    if (only.includes('s')) this.quad([[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]], [0, 0, -1], hex);
    if (only.includes('e')) this.quad([[x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0]], [1, 0, 0], hex);
    if (only.includes('w')) this.quad([[x0, y0, z1], [x0, y0, z0], [x0, y1, z0], [x0, y1, z1]], [-1, 0, 0], hex);
    if (only.includes('t')) this.quad([[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], [0, 1, 0], hex);
    if (only.includes('b')) this.quad([[x0, y0, z1], [x1, y0, z1], [x1, y0, z0], [x0, y0, z0]], [0, -1, 0], hex);
  }
  /** Brickwork on a street face: courses in four greys, every other one half a brick along. */
  bricks(x0: number, x1: number, y0: number, y1: number, z: number, w: number, h: number): void {
    const rows = Math.round((y1 - y0) / h), rh = (y1 - y0) / rows;
    for (let r = 0; r < rows; r++) { let i = r; for (let x = x0 - (r % 2 ? w / 2 : 0); x < x1 - 0.001; x += w) { const a = Math.max(x, x0), b = Math.min(x + w, x1); if (b - a > 0.02) this.box(a, b, y0 + r * rh, y0 + (r + 1) * rh, z, z, BRICK[(i * 7 + r * 3) % 4], 's'); i++; } }
  }
  /** A window on the plaster: dark glass, its cross bars, a lintel over and a sill under. */
  window(x: number, y0: number, y1: number, w: number, bars: boolean): void {
    const z = SHOP.face, a = x - w / 2, b = x + w / 2, m = (y0 + y1) / 2;
    this.box(a, b, y0, y1, z - 0.02, z, C.glass, 's'); this.quad([[a + 0.1, m, z - 0.025], [b - 0.1, m, z - 0.025], [b - 0.1, y1 - 0.1, z - 0.025], [a + 0.1, y1 - 0.1, z - 0.025]], [0, 0, -1], C.pane);
    for (const [p, q] of [[a, a + 0.1], [b - 0.1, b], ...(bars ? [[x - 0.05, x + 0.05]] : [])]) this.box(p, q, y0, y1, z - 0.08, z, C.lintel, 'sew');
    if (bars) this.box(a, b, m - 0.05, m + 0.05, z - 0.07, z, C.lintel, 'stb');
    this.box(a - 0.14, b + 0.14, y1, y1 + 0.18, z - 0.16, z, C.lintel); this.box(a - 0.14, b + 0.14, y0 - 0.2, y0, z - 0.2, z, C.sill);
  }
}
/** The building without its door: everything that never moves and is not lit. */
export function shopFaces(): ShopFace[] {
  const f = new Faces(), { half: X, h: H, depth: D, face: Z, corner: K, brick: B, post: P, awning: A } = SHOP, top = STORE_DOOR.h;
  // the plaster, round the doorway and behind everything on it
  f.box(-K, -P, 1, top, Z, 0, C.cream, 's'); f.box(P, K, 1, top, Z, 0, C.cream, 's'); f.box(-K, K, top, 11, Z, 0, C.cream, 's');
  // the brick: the corners to the roof, and under the shop windows
  for (const s of [-1, 1]) { const a = s < 0 ? -X : K, b = s < 0 ? -K : X, i = s < 0 ? -K : P, j = s < 0 ? -P : K; f.bricks(a, b, 0, 11, B, 0.56, 0.34); f.box(a, b, 0, 11, B, 0, BRICK[1], 'ew'); f.bricks(i, j, 0, 0.95, B + 0.02, 0.62, 0.32); f.box(i, j, 0.95, 1.05, B - 0.06, Z, C.sill, 'stb'); }
  // the shop windows, and the three over the sign
  for (const s of [-1, 1]) f.window(s * 3, 1.25, 3.2, 2.8, false);
  for (const x of [-3.1, 0, 3.1]) f.window(x, 7.5, 9.7, 1.75, true);
  // the awning: striped, down to a gold edge, open underneath
  const n = 17, w = (A.x * 2) / n, run = Z - A.out, len = Math.hypot(run, A.hi - A.lo), ny = run / len, nz = -(A.hi - A.lo) / len;
  for (let i = 0; i < n; i++) { const a = -A.x + i * w, b = a + w, hex = i % 2 ? C.stripe : C.navy; f.quad([[a, A.lo, A.out], [b, A.lo, A.out], [b, A.hi, Z], [a, A.hi, Z]], [0, ny, nz], hex); f.box(a, b, A.lo - 0.24, A.lo, A.out, A.out, hex, 's'); }
  f.quad([[A.x, A.lo, A.out], [-A.x, A.lo, A.out], [-A.x, A.hi, Z], [A.x, A.hi, Z]], [0, -ny, -nz], C.navy);
  for (const s of [-1, 1]) { const x = s * A.x, t = [[x, A.lo, A.out], [x, A.hi, Z], [x, A.lo, Z], [x, A.lo, Z]]; f.quad(s > 0 ? [t[0], t[2], t[1], t[1]] : t, [s, 0, 0], C.navy); }
  // the sign's board (its light is shopNeon's), and the dark roof edge over a gold line
  f.box(-3.95, 3.95, 4.98, 6.68, Z - 0.22, Z, C.dark);
  f.box(-X - 0.15, X + 0.15, 11, H, B - 0.2, 0.25, C.dark); f.box(-X - 0.15, X + 0.15, H - 0.22, H, B - 0.28, B - 0.2, C.rib, 'stbew');
  // the roof, seen over the row and from the air: ribs, two hatches, a low edge
  f.box(-X, X, 10.4, H - 0.3, 0.2, D, C.roof, 'ewt'); f.quad([[X, 10.4, D], [-X, 10.4, D], [-X, H - 0.3, D], [X, H - 0.3, D]], [0, 0, 1], C.rib);
  for (let x = -4.8; x < 5; x += 1.2) f.box(x, x + 0.1, H - 0.3, H - 0.2, 0.25, D, C.rib, 'ewts');
  for (const [x, z] of [[-2.4, 5], [2.2, 11]]) { f.box(x - 0.9, x + 0.9, H - 0.3, H + 0.15, z - 0.8, z + 0.8, C.dark, 'sewt'); f.quad([[x + 0.9, H - 0.3, z + 0.8], [x - 0.9, H - 0.3, z + 0.8], [x - 0.9, H + 0.15, z + 0.8], [x + 0.9, H + 0.15, z + 0.8]], [0, 0, 1], C.dark); }
  // the doorstep's paving
  for (let i = 0; i < 5; i++) f.box(-5.7 + i * 2.28, -5.7 + (i + 1) * 2.28 - 0.05, 0, 0.05, -2.1, Z, i % 2 ? C.slab : C.joint, 't');
  return f.list;
}
/** What is lit: the sign's frame, its three blocks, the line over the awning, the gold edges. A picture, never a word. */
export function shopNeon(): ShopFace[] {
  const f = new Faces(), z = SHOP.face - 0.27, { x: ax, hi, lo, out } = SHOP.awning, line = (a: number, b: number, c: number, d: number, hex: string): void => f.box(a, b, c, d, z, z + 0.05, hex);
  line(-3.8, 3.8, 6.43, 6.55, NEON.cyan); line(-3.8, 3.8, 5.11, 5.23, NEON.cyan); line(-3.8, -3.68, 5.23, 6.43, NEON.cyan); line(3.68, 3.8, 5.23, 6.43, NEON.cyan);
  line(-1.3, -0.45, 5.53, 6.18, NEON.yellow); line(-0.35, 0.55, 5.43, 6.28, NEON.yellow); line(0.65, 1.2, 5.53, 5.95, NEON.yellow);
  f.box(-SHOP.half - 0.1, SHOP.half + 0.1, hi + 0.06, hi + 0.16, SHOP.brick - 0.1, SHOP.brick, NEON.cyan); f.box(-ax, ax, lo - 0.3, lo - 0.24, out - 0.03, out + 0.03, NEON.gold);
  f.box(-SHOP.half - 0.15, SHOP.half + 0.15, 10.86, 11, SHOP.brick - 0.24, SHOP.brick, NEON.gold);
  return f.list;
}
/** The two things of it you can bump into or stand on, in the city: its front, and its roof over the row's. The row's own wall stays solid behind them. */
export function shopSolids(): BlockPiece[] {
  const { x, z } = STORE_DOOR, { half: X, h, depth, brick } = SHOP;
  return [block('city.store.shop', x - X, x + X, z + brick, z + depth, h - 0.3)];
}
