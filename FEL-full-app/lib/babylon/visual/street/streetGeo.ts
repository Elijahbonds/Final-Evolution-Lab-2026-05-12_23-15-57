/**
 * STREET SET: the shapes, as plain arrays. Pure. Each kind has a near and a far shape of the same size and colours.
 * A vertex carries, besides place, normal and place on the sheet: colour rgb = a tint; uv2.x = how much it shines
 * (metal, enamel, glass), 0..1; uv2.y = how much it glows by itself (a lamp's glass), 0..1.
 * Every kind stands at the origin facing +z (a bench's sitter looks to +z; a lamp's arm reaches to +z).
 */
import { Geo, card, tube, type GeoData } from '../nature/natureGeo';
import { add, cross, mul, unit, type V3 } from '../nature/natureMath';
import type { Tile } from '../nature/naturePixels';
import { SIGN_FACES, STREET_TILES as T } from './streetPixels';

export const STREET_KINDS = ['lamp', 'bench', 'bin', 'bollard', 'planter', 'fence', 'bikeRack', 'busStop', 'signPost', 'hydrant'] as const;
export type StreetKind = (typeof STREET_KINDS)[number];
export type StreetLod = 'near' | 'far';
/** The small things a phone stops drawing far off. */
export const STREET_SMALL: readonly StreetKind[] = ['bin', 'bollard', 'bikeRack', 'hydrant'];

type Tint = readonly [number, number, number];
const WHITE: Tint = [1, 1, 1];
/** Run `fn`, then give every vertex it made this shine and glow. */
function finish(g: Geo, gloss: number, glow: number, fn: () => void): void { const from = g.uv2.length; fn(); for (let i = from; i < g.uv2.length; i += 2) { g.uv2[i] = gloss; g.uv2[i + 1] = glow; } }

/** A box from `a` to `b`. Each face is laid on the tile at `uvM` metres a tile (never past its edge). */
function box(g: Geo, a: V3, b: V3, tile: Tile, tint: Tint = WHITE, gloss = 0, uvM = 1.2, faces = 'xXyYzZ'): void {
  const quad = (o: V3, du: V3, dv: V3, n: V3, w: number, h: number): void => {
    const u1 = Math.min(1, w / uvM), v1 = Math.min(1, h / uvM), k = n[1] < -0.5 ? 0.55 : n[1] > 0.5 ? 1 : 0.86, tn: Tint = [tint[0] * k, tint[1] * k, tint[2] * k];
    const i = [g.vert(o, n, tile, 0, 0, tn, 0, gloss, 0), g.vert(add(o, du), n, tile, u1, 0, tn, 0, gloss, 0), g.vert(add(add(o, du), dv), n, tile, u1, v1, tn, 0, gloss, 0), g.vert(add(o, dv), n, tile, 0, v1, tn, 0, gloss, 0)];
    g.quadIdx(i[0], i[1], i[2], i[3]);
  };
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
  if (faces.includes('X')) quad([b[0], a[1], a[2]], [0, 0, dz], [0, dy, 0], [1, 0, 0], dz, dy);
  if (faces.includes('x')) quad([a[0], a[1], b[2]], [0, 0, -dz], [0, dy, 0], [-1, 0, 0], dz, dy);
  if (faces.includes('Y')) quad([a[0], b[1], a[2]], [dx, 0, 0], [0, 0, dz], [0, 1, 0], dx, dz);
  if (faces.includes('y')) quad([a[0], a[1], b[2]], [dx, 0, 0], [0, 0, -dz], [0, -1, 0], dx, dz);
  if (faces.includes('Z')) quad([b[0], a[1], b[2]], [-dx, 0, 0], [0, dy, 0], [0, 0, 1], dx, dy);
  if (faces.includes('z')) quad([a[0], a[1], a[2]], [dx, 0, 0], [0, dy, 0], [0, 0, -1], dx, dy);
}
/** A round part along `pts`. */
function pipe(g: Geo, pts: V3[], radii: number[], sides: number, tile: Tile, tint: Tint, gloss: number, glow = 0): void { finish(g, gloss, glow, () => tube(g, pts, radii, sides, tile, 1.2, () => tint, () => 0)); }
/** A turned upright part: heights and radii, bottom to top. */
function turned(g: Geo, at: V3, profile: [y: number, r: number][], sides: number, tile: Tile, tint: Tint, gloss: number, glow = 0): void {
  pipe(g, profile.map(([y]) => add(at, [0, y, 0])), profile.map(([, r]) => r), sides, tile, tint, gloss, glow);
}
/** A flat disc closing a round part, facing up or down. */
function disc(g: Geo, c: V3, r: number, sides: number, up: boolean, tile: Tile, tint: Tint, gloss: number, glow = 0): void {
  const n: V3 = [0, up ? 1 : -1, 0], mid = g.vert(c, n, tile, 0.5, 0.5, tint, 0, gloss, glow), ring: number[] = [];
  for (let j = 0; j < sides; j++) { const a = (j / sides) * Math.PI * 2; ring.push(g.vert(add(c, [Math.cos(a) * r, 0, Math.sin(a) * r]), n, tile, 0.5 + 0.5 * Math.cos(a), 0.5 + 0.5 * Math.sin(a), tint, 0, gloss, glow)); }
  for (let j = 0; j < sides; j++) g.idx.push(mid, ring[j], ring[(j + 1) % sides]);
}
/** A flat panel seen from both sides, its picture a part of a tile. */
function panel(g: Geo, c: V3, right: V3, up: V3, tile: Tile, part: readonly [number, number, number, number], tint: Tint, gloss: number): void {
  const sub: Tile = [tile[0] + tile[2] * part[0], tile[1] + tile[3] * part[1], tile[2] * part[2], tile[3] * part[3]], n = unit(cross(up, right));
  finish(g, gloss, 0, () => { card(g, c, right, up, sub, () => n, tint, () => 0, 0, 0); card(g, add(c, mul(n, -0.004)), mul(right, -1), up, sub, () => mul(n, -1), tint, () => 0, 0, 0); });
}
const meta = (h: number, w: number): Pick<GeoData, 'crownY' | 'crownR' | 'trunkR' | 'fronds'> => ({ crownY: h, crownR: w, trunkR: Math.min(0.3, w), fronds: false });
const IRON: Tint = [1, 1, 1], WHOLE = [0, 0, 1, 1] as const;

function lamp(near: boolean): GeoData {
  const g = new Geo(), s = near ? 9 : 4, H = 5.6;
  turned(g, [0, 0, 0], near ? [[0, 0.17], [0.08, 0.17], [0.12, 0.13], [0.7, 0.11], [0.78, 0.13], [0.86, 0.09], [H, 0.055]] : [[0, 0.15], [0.8, 0.1], [H, 0.055]], s, T.metalDark, IRON, 0.5);
  const arm: V3[] = [], n = near ? 7 : 3; for (let i = 0; i <= n; i++) { const a = (i / n) * 1.45; arm.push([0, H + Math.sin(a) * 0.7, (1 - Math.cos(a)) * 1.15]); }
  pipe(g, arm, arm.map(() => 0.04), near ? 6 : 3, T.metalDark, IRON, 0.5);
  const tip = arm[n], head: V3 = add(tip, [0, -0.05, 0.22]);
  turned(g, add(head, [0, -0.26, 0]), [[0, 0.3], [0.1, 0.27], [0.2, 0.16], [0.28, 0.05]], near ? 9 : 5, T.metalDark, IRON, 0.5);
  disc(g, add(head, [0, -0.255, 0]), 0.27, near ? 9 : 5, false, T.lens, WHITE, 0.6, 1);
  if (near) turned(g, add(head, [0, -0.36, 0]), [[0, 0.1], [0.05, 0.2], [0.1, 0.26]], 9, T.lens, [1, 0.96, 0.86], 0.6, 0.8);
  return g.done(meta(1.2, 0.35));
}
function bench(near: boolean): GeoData {
  const g = new Geo(), L = 1.8, wood: Tint = [1, 0.98, 0.95];
  for (const x of [-L / 2 + 0.18, L / 2 - 0.24]) {
    box(g, [x, 0, -0.26], [x + 0.06, 0.42, -0.2], T.metalDark, IRON, 0.5, 1.2, near ? 'xXyYzZ' : 'xXzZ'); box(g, [x, 0, 0.2], [x + 0.06, 0.42, 0.26], T.metalDark, IRON, 0.5, 1.2, near ? 'xXyYzZ' : 'xXzZ');
    box(g, [x, 0.38, -0.3], [x + 0.06, 0.44, 0.28], T.metalDark, IRON, 0.5); box(g, [x, 0.42, -0.32], [x + 0.06, 0.92, -0.26], T.metalDark, IRON, 0.5, 1.2, near ? 'xXyYzZ' : 'xXzZ');
    if (near) box(g, [x - 0.01, 0.62, -0.3], [x + 0.07, 0.66, 0.22], T.metalDark, IRON, 0.5);
  }
  if (near) { for (let i = 0; i < 5; i++) { const z = -0.2 + i * 0.098; box(g, [-L / 2, 0.44, z], [L / 2, 0.475, z + 0.085], T.wood, wood, 0.12, 1.8, 'xXYzZ'); } for (let i = 0; i < 3; i++) { const y = 0.56 + i * 0.125; box(g, [-L / 2, y, -0.27], [L / 2, y + 0.1, -0.24], T.wood, wood, 0.12, 1.8); } }
  else { box(g, [-L / 2, 0.44, -0.2], [L / 2, 0.475, 0.28], T.wood, wood, 0.12, 1.8, 'xXYzZ'); box(g, [-L / 2, 0.56, -0.27], [L / 2, 0.91, -0.24], T.wood, wood, 0.12, 1.8, 'xXzZ'); }
  return g.done(meta(0.4, 0.9));
}
function bin(near: boolean): GeoData {
  const g = new Geo(), s = near ? 12 : 6;
  turned(g, [0, 0, 0], near ? [[0.06, 0.24], [0.1, 0.27], [0.82, 0.29], [0.86, 0.31], [0.92, 0.31], [0.95, 0.27]] : [[0.06, 0.25], [0.95, 0.3]], s, T.plastic, WHITE, 0.25);
  disc(g, [0, 0.95, 0], near ? 0.27 : 0.3, s, true, T.plastic, [0.12, 0.13, 0.12], 0);
  if (near) { turned(g, [0, 0, 0], [[0, 0.1], [0.06, 0.1]], 8, T.metalDark, IRON, 0.5); turned(g, [0, 0.5, 0], [[0, 0.295], [0.07, 0.297]], s, T.steel, WHITE, 0.7); }
  return g.done(meta(0.5, 0.32));
}
function bollard(near: boolean): GeoData {
  const g = new Geo(), s = near ? 10 : 5;
  turned(g, [0, 0, 0], near ? [[0, 0.13], [0.06, 0.13], [0.1, 0.095], [0.62, 0.085]] : [[0, 0.12], [0.62, 0.085]], s, T.metalDark, IRON, 0.5);
  turned(g, [0, 0.62, 0], [[0, 0.088], [0.12, 0.088]], s, T.band, WHITE, 0.4);
  turned(g, [0, 0.74, 0], near ? [[0, 0.085], [0.05, 0.1], [0.1, 0.095], [0.16, 0.05], [0.18, 0.01]] : [[0, 0.09], [0.18, 0.02]], s, T.metalDark, IRON, 0.5);
  return g.done(meta(0.45, 0.14));
}
function planter(near: boolean): GeoData {
  const g = new Geo(), w = 0.85, d = 0.32, h = 0.62, t = 0.06;
  if (near) {
    box(g, [-w, 0, -d], [w, h, -d + t], T.concrete); box(g, [-w, 0, d - t], [w, h, d], T.concrete); box(g, [-w, 0, -d + t], [-w + t, h, d - t], T.concrete, WHITE, 0, 1.2, 'xXY'); box(g, [w - t, 0, -d + t], [w, h, d - t], T.concrete, WHITE, 0, 1.2, 'xXY');
    box(g, [-w - 0.02, 0, -d - 0.02], [w + 0.02, 0.07, d + 0.02], T.concrete, [0.82, 0.82, 0.82], 0, 1.2, 'xXYzZ');
    box(g, [-w + t, h - 0.1, -d + t], [w - t, h - 0.05, d - t], T.soil, WHITE, 0, 0.8, 'Y');
  } else { box(g, [-w, 0, -d], [w, h, d], T.concrete, WHITE, 0, 1.2, 'xXzZ'); box(g, [-w, h - 0.05, -d], [w, h, d], T.soil, [0.8, 0.8, 0.8], 0, 0.8, 'Y'); }
  return g.done(meta(0.4, 0.8));
}
function fence(near: boolean): GeoData {
  const g = new Geo(), w = 1.2, h = 1.1, s = near ? 6 : 3;
  for (const x of [-w, w]) turned(g, [x, 0, 0], [[0, 0.035], [h + 0.06, 0.035]], s, T.steel, WHITE, 0.6);
  for (const y of [0.12, h]) pipe(g, [[-w, y, 0], [w, y, 0]], [0.025, 0.025], s, T.steel, WHITE, 0.6);
  if (near) for (const x of [-w, w]) disc(g, [x, h + 0.06, 0], 0.035, s, true, T.steel, WHITE, 0.6);
  // the wire: the picture repeats twice along the panel
  for (const x of [-w / 2, w / 2]) panel(g, [x, (h + 0.12) / 2, 0], [w / 2, 0, 0], [0, (h - 0.12) / 2, 0], T.mesh, WHOLE, WHITE, 0.5);
  return g.done(meta(0.6, 0.3));
}
function bikeRack(near: boolean): GeoData {
  const g = new Geo(), n = near ? 8 : 3;
  for (const x of [-0.7, 0, 0.7]) {
    const pts: V3[] = [[x, 0, -0.32], [x, 0.5, -0.32]]; for (let i = 0; i <= n; i++) { const a = Math.PI * (i / n); pts.push([x, 0.5 + Math.sin(a) * 0.32, -Math.cos(a) * 0.32]); } pts.push([x, 0, 0.32]);
    pipe(g, pts, pts.map(() => 0.026), near ? 6 : 3, T.steel, WHITE, 0.75);
    if (near) for (const z of [-0.32, 0.32]) disc(g, [x, 0.012, z], 0.07, 8, true, T.steel, [0.8, 0.8, 0.8], 0.6);
  }
  return g.done(meta(0.4, 0.5));
}
function busStop(near: boolean): GeoData {
  const g = new Geo(), w = 1.7, d = 0.7, h = 2.35;
  for (const [x, z] of (near ? [[-w, -d], [w, -d], [-w, d], [w, d]] : [[-w, -d], [w, -d]]) as [number, number][]) box(g, [x - 0.04, 0, z - 0.04], [x + 0.04, h, z + 0.04], T.metalDark, IRON, 0.5, 1.2, 'xXzZ');
  box(g, [-w - 0.15, h, -d - 0.12], [w + 0.15, h + 0.09, d + 0.3], T.metalDark, [0.9, 0.95, 0.92], 0.5, 2.4);
  if (near) box(g, [-w - 0.15, h + 0.09, -d - 0.12], [w + 0.15, h + 0.11, d + 0.3], T.steel, WHITE, 0.7, 2.4, 'Y');
  // the back: a poster between two panes of wire
  panel(g, [0, 1.25, -d], [0.6, 0, 0], [0, 0.8, 0], T.poster, WHOLE, WHITE, 0.35);
  for (const x of [-1.15, 1.15]) panel(g, [x, 1.25, -d], [0.52, 0, 0], [0, 0.8, 0], T.mesh, WHOLE, WHITE, 0.5);
  if (near) { panel(g, [-w, 1.25, 0], [0, 0, d - 0.06], [0, 0.8, 0], T.mesh, WHOLE, WHITE, 0.5); for (const y of [0.42, 2.08]) box(g, [-w, y, -d - 0.02], [w, y + 0.05, -d + 0.02], T.metalDark, IRON, 0.5, 2.4); }
  box(g, [-1.2, 0.46, -d + 0.12], [1.2, 0.5, -d + 0.48], T.wood, [1, 0.98, 0.95], 0.12, 1.8, near ? 'xXyYzZ' : 'YZ');
  if (near) for (const x of [-1, 1]) box(g, [x - 0.03, 0, -d + 0.26], [x + 0.03, 0.46, -d + 0.34], T.metalDark, IRON, 0.5, 1.2, 'xXzZ');
  // its sign, on the roof's corner
  panel(g, [w + 0.15, h + 0.5, d + 0.3], [0.28, 0, 0], [0, 0.28, 0], T.signs, [SIGN_FACES.bus[0], SIGN_FACES.bus[1], 0.5, 0.5], WHITE, 0.4);
  if (near) box(g, [w + 0.13, h, d + 0.28], [w + 0.17, h + 0.24, d + 0.32], T.steel, WHITE, 0.6, 1.2, 'xXzZ');
  return g.done(meta(h, 1.6));
}
function signPost(near: boolean): GeoData {
  const g = new Geo(), h = 2.7;
  turned(g, [0, 0, 0], [[0, 0.036], [h, 0.036]], near ? 7 : 3, T.steel, WHITE, 0.65);
  if (near) disc(g, [0, h, 0], 0.036, 7, true, T.steel, WHITE, 0.65);
  panel(g, [0, h - 0.36, 0.04], [0.33, 0, 0], [0, 0.33, 0], T.signs, [SIGN_FACES.ahead[0], SIGN_FACES.ahead[1], 0.5, 0.5], WHITE, 0.4);
  if (near) panel(g, [0, h - 1.02, 0.04], [0.26, 0, 0], [0, 0.26, 0], T.signs, [SIGN_FACES.cycle[0], SIGN_FACES.cycle[1], 0.5, 0.5], WHITE, 0.4);
  return g.done(meta(h - 0.4, 0.3));
}
function hydrant(near: boolean): GeoData {
  const g = new Geo(), s = near ? 10 : 5, red: Tint = [1, 1, 1];
  turned(g, [0, 0, 0], near ? [[0, 0.15], [0.05, 0.15], [0.07, 0.105], [0.5, 0.1], [0.53, 0.125], [0.57, 0.125], [0.6, 0.09], [0.68, 0.06], [0.72, 0.03], [0.76, 0.035], [0.78, 0.01]] : [[0, 0.14], [0.08, 0.1], [0.55, 0.11], [0.76, 0.02]], s, T.enamel, red, 0.55);
  for (const dx of [-1, 1]) pipe(g, [[0, 0.4, 0], [dx * (near ? 0.19 : 0.215), 0.4, 0]], [0.05, 0.05], near ? 7 : 4, T.enamel, red, 0.55);
  if (near) { for (const dx of [-1, 1]) pipe(g, [[dx * 0.19, 0.4, 0], [dx * 0.215, 0.4, 0]], [0.06, 0.06], 7, T.steel, WHITE, 0.7); pipe(g, [[0, 0.36, 0], [0, 0.36, 0.2]], [0.065, 0.065], 8, T.enamel, red, 0.55); pipe(g, [[0, 0.36, 0.2], [0, 0.36, 0.225]], [0.075, 0.075], 8, T.steel, WHITE, 0.7); }
  return g.done(meta(0.4, 0.2));
}

const BUILD: Record<StreetKind, (near: boolean) => GeoData> = { lamp, bench, bin, bollard, planter, fence, bikeRack, busStop, signPost, hydrant };
const cache = new Map<string, GeoData>();
/** The shape of a kind at a distance. Built once and kept. */
export function streetGeo(kind: StreetKind, lod: StreetLod): GeoData {
  const key = `${kind}:${lod}`; let g = cache.get(key); if (!g) { g = BUILD[kind](lod === 'near'); cache.set(key, g); } return g;
}
