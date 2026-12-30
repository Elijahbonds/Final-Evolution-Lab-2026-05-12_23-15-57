/**
 * NATURE SET: the shapes, as plain arrays. Pure: no engine. Every kind has a near shape and a far shape with the same
 * outline, the same height and the same colours, so the change between them is hard to see.
 *
 * What a vertex carries besides its place, its normal and its place on the sheet:
 *   colour rgb   a tint (darker low and inside the crown: the shade a leaf stands in)
 *   colour a     how far the wind bends it, 0..1 (nothing at the foot, most at the top)
 *   uv2.x        how much it flutters on its own, 0..1 (leaves only; 0 marks wood and stone)
 *   uv2.y        where in the flutter it starts, 0..1
 */
import { TILES, type Tile, type TileName } from './naturePixels';
import { add, cross, dot, lerp, mul, rngOf, smooth, sub, unit, type Rng, type V3 } from './natureMath';

export const NATURE_KINDS = ['palmTall', 'palmFeather', 'shadeTree', 'bloomTree', 'cypress', 'bush', 'bushBloom', 'grass', 'flowers', 'stone'] as const;
export type NatureKind = (typeof NATURE_KINDS)[number];
export type NatureLod = 'near' | 'far';
export type NatureClass = 'tree' | 'small' | 'grass';
/** What each kind is: trees and small things have a far shape drawn at any distance; grass is drawn near only. */
export const KIND_CLASS: Record<NatureKind, NatureClass> = {
  palmTall: 'tree', palmFeather: 'tree', shadeTree: 'tree', bloomTree: 'tree', cypress: 'tree', bush: 'small', bushBloom: 'small', stone: 'small', grass: 'grass', flowers: 'grass',
};
export const TREE_KINDS: readonly NatureKind[] = NATURE_KINDS.filter((k) => KIND_CLASS[k] === 'tree');

export interface GeoData {
  positions: Float32Array; normals: Float32Array; uvs: Float32Array; colors: Float32Array; uvs2: Float32Array; indices: Uint32Array;
  tris: number;
  /** Metres: its height, half its width, and for shade: the crown's middle height and radius and the trunk's radius. */
  height: number; halfWidth: number; crownY: number; crownR: number; trunkR: number;
  /** Its shade is thrown by fronds (a star), not a full crown. */
  fronds: boolean;
}

const PAD = 0.02;
const UP: V3 = [0, 1, 0];
type Tint = readonly [number, number, number];

export class Geo {
  p: number[] = []; n: number[] = []; uv: number[] = []; c: number[] = []; uv2: number[] = []; idx: number[] = [];
  vert(pos: V3, nor: V3, tile: Tile, u: number, v: number, tint: Tint, sway: number, flutter: number, phase: number): number {
    const i = this.p.length / 3;
    this.p.push(pos[0], pos[1], pos[2]); this.n.push(nor[0], nor[1], nor[2]);
    this.uv.push(tile[0] + tile[2] * (PAD + u * (1 - 2 * PAD)), tile[1] + tile[3] * (PAD + v * (1 - 2 * PAD)));
    this.c.push(Math.min(1, tint[0]), Math.min(1, tint[1]), Math.min(1, tint[2]), Math.min(1, Math.max(0, sway))); this.uv2.push(flutter, phase);
    return i;
  }
  quadIdx(a: number, b: number, c: number, d: number): void { this.idx.push(a, b, c, a, c, d); }
  done(meta: Pick<GeoData, 'crownY' | 'crownR' | 'trunkR' | 'fronds'>): GeoData {
    let h = 0, w = 0; for (let i = 0; i < this.p.length; i += 3) { h = Math.max(h, this.p[i + 1]); w = Math.max(w, Math.hypot(this.p[i], this.p[i + 2])); }
    return {
      positions: new Float32Array(this.p), normals: new Float32Array(this.n), uvs: new Float32Array(this.uv), colors: new Float32Array(this.c), uvs2: new Float32Array(this.uv2),
      indices: new Uint32Array(this.idx), tris: this.idx.length / 3, height: h, halfWidth: w, ...meta,
    };
  }
}

/** A round limb along `pts`, `radii` thick. The bark runs up and back down the tile so no seam shows along it. */
export function tube(g: Geo, pts: V3[], radii: number[], sides: number, tile: Tile, barkM: number, tint: (t: number) => Tint, sway: (p: V3) => number): void {
  let X: V3 = unit(cross(unit(sub(pts[1], pts[0])), [0.3, 0.1, 0.95])), along = 0; const first = g.p.length / 3;
  for (let i = 0; i < pts.length; i++) {
    const T = unit(sub(pts[Math.min(pts.length - 1, i + 1)], pts[Math.max(0, i - 1)]));
    X = unit(sub(X, mul(T, dot(X, T)))); const B = cross(T, X);
    if (i > 0) along += Math.hypot(...sub(pts[i], pts[i - 1]));
    const vv = along / barkM, tri = 1 - Math.abs((vv % 2) - 1), tn = tint(i / (pts.length - 1)), sw = sway(pts[i]);
    for (let j = 0; j <= sides; j++) {
      const a = (j / sides) * Math.PI * 2, nrm = add(mul(X, Math.cos(a)), mul(B, Math.sin(a)));
      g.vert(add(pts[i], mul(nrm, radii[i])), nrm, tile, j / sides, tri, tn, sw, 0, 0);
    }
  }
  for (let i = 0; i < pts.length - 1; i++) for (let j = 0; j < sides; j++) { const a = first + i * (sides + 1) + j; g.quadIdx(a, a + 1, a + sides + 2, a + sides + 1); }
}

/** A flat card: centre, half-width and half-height vectors. Its normals are given per corner, so a crown shades as one round thing. */
export function card(g: Geo, c: V3, ax: V3, ay: V3, tile: Tile, normal: (p: V3) => V3, tint: Tint, sway: (p: V3) => number, flutter: number, phase: number, tintTop: Tint = tint): void {
  const corners: [V3, number, number][] = [[sub(sub(c, ax), ay), 0, 0], [sub(add(c, ax), ay), 1, 0], [add(add(c, ax), ay), 1, 1], [add(sub(c, ax), ay), 0, 1]];
  const i = corners.map(([p, u, v]) => g.vert(p, normal(p), tile, u, v, v ? tintTop : tint, sway(p), flutter * (v ? 1 : 0.6), phase));
  g.quadIdx(i[0], i[1], i[2], i[3]);
}

/** A palm frond: a strip that leaves the crown at `elev` and bends down under its own weight, folded along its spine. */
function frond(g: Geo, base: V3, az: number, elev: number, L: number, droop: number, W: number, segs: number, folded: boolean, tile: Tile, tint: Tint, sway0: number, phase: number): void {
  const side: V3 = [-Math.sin(az), 0, Math.cos(az)]; let p = base; const rows: number[][] = [];
  for (let s = 0; s <= segs; s++) {
    const t = s / segs, e = elev - droop * Math.pow(t, 1.35), dir: V3 = [Math.cos(az) * Math.cos(e), Math.sin(e), Math.sin(az) * Math.cos(e)];
    if (s > 0) p = add(p, mul(dir, L / segs));
    const nUp = unit(add(mul(cross(side, dir), 0.6), mul(UP, 0.7))), sw = sway0 + 0.3 * t * t, fl = 0.12 + 0.6 * t, k = 0.86 + 0.2 * t, tn: Tint = [tint[0] * k, tint[1] * k, tint[2] * k];
    const sag = mul(UP, -W * 0.2), half = mul(side, W * 0.5);
    const row = [g.vert(add(sub(p, half), sag), unit(add(nUp, mul(side, -0.5))), tile, t, 0, tn, sw, fl, phase)];
    if (folded) row.push(g.vert(p, nUp, tile, t, 0.5, tn, sw, fl * 0.8, phase));
    row.push(g.vert(add(add(p, half), sag), unit(add(nUp, mul(side, 0.5))), tile, t, 1, tn, sw, fl, phase));
    rows.push(row);
  }
  for (let s = 0; s < segs; s++) for (let j = 0; j < rows[s].length - 1; j++) g.quadIdx(rows[s][j], rows[s][j + 1], rows[s + 1][j + 1], rows[s + 1][j]);
}

interface PalmSpec { H: number; r0: number; r1: number; lean: number; fronds: number; L: number; droop: number; skirt: number; nuts: number; sway: number }
const PALMS: Record<'palmTall' | 'palmFeather', PalmSpec> = {
  // tall and thin with a small crown and a skirt of old fronds, as a street palm stands
  palmTall: { H: 11.5, r0: 0.25, r1: 0.16, lean: 0.07, fronds: 20, L: 2.5, droop: 1.5, skirt: 9, nuts: 0, sway: 0.75 },
  // lower, its trunk curved, long feather fronds
  palmFeather: { H: 6.6, r0: 0.27, r1: 0.19, lean: 0.2, fronds: 17, L: 3.5, droop: 1.75, skirt: 3, nuts: 5, sway: 0.5 },
};

function palm(kind: 'palmTall' | 'palmFeather', lod: NatureLod, r: Rng): GeoData {
  const s = PALMS[kind], g = new Geo(), near = lod === 'near', rings = near ? 12 : 3, sides = near ? 9 : 5, leanAz = 0.6;
  const at = (t: number): V3 => { const b = s.lean * s.H * (t * t + 0.25 * Math.sin(t * 3.1) * (1 - t)); return [Math.cos(leanAz) * b, t * s.H, Math.sin(leanAz) * b]; };
  const sway = (p: V3): number => s.sway * Math.pow(Math.max(0, p[1]) / s.H, 1.7) * 0.6;
  const pts: V3[] = [], radii: number[] = [];
  for (let i = 0; i <= rings; i++) { const t = i / rings; pts.push(at(t)); radii.push(lerp(s.r0, s.r1, t) * (1 + 0.38 * Math.pow(1 - Math.min(1, t / 0.06), 2)) * (1 + 0.3 * smooth(0.9, 0.99, t))); }
  tube(g, pts, radii, sides, TILES.palmBark, 1.4, (t) => { const k = 0.72 + 0.28 * smooth(0, 0.35, t); return [k, k, k]; }, sway);
  const top = at(1), n = near ? s.fronds : Math.round(s.fronds * 0.65), segs = near ? 6 : 3, sw0 = sway(top);
  for (let i = 0; i < n; i++) {
    const u = (i + 0.5) / n, az = i * 2.39996 + r() * 0.4, elev = lerp(1.25, -0.35, Math.pow(u, 0.85)) + (r() - 0.5) * 0.16, L = s.L * (0.82 + 0.3 * r()) * (near ? 1 : 1.06);
    const young = 1 - u, tint: Tint = [0.78 + 0.22 * young, 0.8 + 0.2 * young, 0.72 + 0.14 * young];
    frond(g, add(top, [0, 0.12 * young, 0]), az, elev, L, s.droop * (0.75 + 0.5 * u), L * (near ? 0.46 : 0.54), segs, true, TILES.frond, tint, sw0, r());
  }
  const skirt = near ? s.skirt : Math.round(s.skirt * 0.45);
  for (let i = 0; i < skirt; i++) { const az = i * 2.39996 + 1 + r() * 0.5, L = s.L * (0.62 + 0.2 * r()); frond(g, add(top, [0, -0.25 - 0.3 * r(), 0]), az, -0.75 - 0.35 * r(), L, 0.7, L * 0.5, near ? 3 : 1, false, TILES.dryFrond, [0.82, 0.8, 0.76], sw0, r()); }
  if (near) for (let i = 0; i < s.nuts; i++) { // coconuts: a small round under the crown
    const az = i * 1.3 + r(), c: V3 = add(top, [Math.cos(az) * 0.26, -0.3 - 0.1 * r(), Math.sin(az) * 0.26]), rr = 0.13;
    const v: V3[] = [[0, 1, 0], [1, 0, 0], [0, 0, 1], [-1, 0, 0], [0, 0, -1], [0, -1, 0]], id = v.map((d) => g.vert(add(c, mul(d, rr)), d, TILES.plain, 0.5, 0.5, [0.36, 0.3, 0.16], sw0, 0, 0));
    for (const [a, b, d] of [[0, 1, 2], [0, 2, 3], [0, 3, 4], [0, 4, 1], [5, 2, 1], [5, 3, 2], [5, 4, 3], [5, 1, 4]]) g.idx.push(id[a], id[b], id[d]);
  }
  return g.done({ crownY: s.H - 0.4, crownR: s.L * 0.8, trunkR: s.r0, fronds: true });
}

interface CrownSpec { H: number; fork: number; r0: number; cy: number; rx: number; ry: number; cards: [number, number]; size: [number, number]; branches: number; tiles: [TileName, number][]; sway: number; warm: Tint }
const CROWNS: Record<'shadeTree' | 'bloomTree', CrownSpec> = {
  // the broad street tree that shades a pavement
  shadeTree: { H: 9.4, fork: 3.2, r0: 0.34, cy: 6.3, rx: 4.1, ry: 3, cards: [190, 34], size: [0.3, 0.44], branches: 6, tiles: [['leaf', 1]], sway: 0.4, warm: [1, 1, 0.94] },
  // lower and spreading, in flower: the hopeful one
  bloomTree: { H: 6.8, fork: 2.3, r0: 0.24, cy: 4.9, rx: 3.5, ry: 1.95, cards: [170, 30], size: [0.3, 0.42], branches: 7, tiles: [['blossom', 0.9], ['leaf', 1]], sway: 0.45, warm: [1, 0.98, 1] },
};

function crownTree(kind: 'shadeTree' | 'bloomTree', lod: NatureLod, r: Rng): GeoData {
  const s = CROWNS[kind], g = new Geo(), near = lod === 'near', C: V3 = [0.15, s.cy, -0.1];
  const sway = (p: V3): number => s.sway * Math.pow(Math.max(0, p[1]) / s.H, 1.6) * 0.6;
  const wood = (t: number): Tint => { const k = 0.6 + 0.4 * smooth(0, 0.3, t); return [k, k * 0.97, k * 0.93]; };
  const trunkTop: V3 = [0.12, s.fork, 0.06], tp: V3[] = [], tr: number[] = [], rings = near ? 6 : 2;
  for (let i = 0; i <= rings; i++) { const t = i / rings; tp.push([0.12 * t + 0.07 * Math.sin(t * 4), t * s.fork, 0.06 * t]); tr.push(s.r0 * lerp(1, 0.66, t) * (1 + 0.8 * Math.pow(1 - Math.min(1, t / 0.12), 2))); }
  tube(g, tp, tr, near ? 10 : 5, TILES.treeBark, 1.6, wood, sway);
  const limb = (to: V3, r0: number, sides: number, segs: number): void => {
    const pts: V3[] = [], rad: number[] = [], mid: V3 = [lerp(trunkTop[0], to[0], 0.5), lerp(trunkTop[1], to[1], 0.5) - 0.12 * (to[1] - trunkTop[1]), lerp(trunkTop[2], to[2], 0.5)];
    for (let i = 0; i <= segs; i++) { const t = i / segs, a = 1 - t; pts.push([a * a * trunkTop[0] + 2 * a * t * mid[0] + t * t * to[0], a * a * trunkTop[1] + 2 * a * t * mid[1] + t * t * to[1], a * a * trunkTop[2] + 2 * a * t * mid[2] + t * t * to[2]]); rad.push(lerp(r0, r0 * 0.16, Math.pow(t, 0.8))); }
    tube(g, pts, rad, sides, TILES.treeBark, 1.6, () => [0.62, 0.6, 0.57], sway);
  };
  if (near) {
    for (let i = 0; i < s.branches; i++) { const az = (i / s.branches) * 6.283 + r() * 0.5, up = 0.1 + 0.5 * r(); limb([C[0] + Math.cos(az) * s.rx * 0.72, C[1] + (up - 0.3) * s.ry, C[2] + Math.sin(az) * s.rx * 0.72], s.r0 * 0.42, 5, 4); }
    limb([C[0], C[1] + s.ry * 0.55, C[2]], s.r0 * 0.5, 6, 4);
  } else limb([C[0], C[1] + s.ry * 0.3, C[2]], s.r0 * 0.6, 4, 1);
  const n = s.cards[near ? 0 : 1];
  for (let i = 0; i < n; i++) {
    // points spread evenly over the crown's shell, pulled a little inward, none hanging far below the middle
    const y = 1 - ((i + 0.5) / n) * 1.62, rad = Math.sqrt(Math.max(0, 1 - y * y)), az = i * 2.39996 + r() * 0.5, d: V3 = [Math.cos(az) * rad, y, Math.sin(az) * rad];
    const f = near ? 0.62 + 0.36 * Math.pow(r(), 0.5) : 0.6 + 0.12 * r(), lump = 1 + 0.2 * Math.sin(az * 3 + y * 4) + 0.13 * Math.sin(az * 5.3 + 1.7) * Math.cos(y * 3.1);
    const c: V3 = [C[0] + d[0] * s.rx * f * lump, C[1] + d[1] * s.ry * f * lump, C[2] + d[2] * s.rx * f * lump];
    const size = s.rx * lerp(s.size[0], s.size[1], r()) * (near ? 1 : 1.6), face = unit(add(d, [(r() - 0.5) * 0.9, (r() - 0.5) * 0.5 + 0.15, (r() - 0.5) * 0.9]));
    const side = unit(cross(UP, face)), upv = cross(face, side), roll = (r() - 0.5) * 1.2, ax = add(mul(side, Math.cos(roll) * size), mul(upv, Math.sin(roll) * size)), ay = add(mul(upv, Math.cos(roll) * size), mul(side, -Math.sin(roll) * size));
    const pickTile = r(), tile = TILES[(s.tiles.find(([, p]) => pickTile <= p) ?? s.tiles[0])[0]];
    const shade = (0.5 + 0.5 * smooth(-0.7, 0.75, d[1])) * (0.72 + 0.28 * smooth(0.6, 0.95, f)), tint: Tint = [s.warm[0] * shade, s.warm[1] * shade, s.warm[2] * shade];
    card(g, c, ax, ay, tile, (p) => unit(add(unit(sub(p, C)), [0, 0.35, 0])), tint, sway, 0.55, r());
  }
  return g.done({ crownY: s.cy, crownR: s.rx * 0.92, trunkR: s.r0, fronds: false });
}

const CYPRESS = { H: 9.2, R: 0.98, foot: 0.5, cards: [110, 16] as const };
function cypress(lod: NatureLod, r: Rng): GeoData {
  const s = CYPRESS, g = new Geo(), near = lod === 'near';
  const radius = (t: number): number => s.R * 2.05 * Math.pow(t + 0.02, 0.38) * Math.pow(1 - t, 0.82);
  const sway = (p: V3): number => 0.5 * Math.pow(Math.max(0, p[1]) / s.H, 2) * 0.6;
  tube(g, [[0, 0, 0], [0, s.foot + 0.5, 0]], [0.17, 0.13], near ? 7 : 4, TILES.treeBark, 1.4, () => [0.6, 0.56, 0.52], sway);
  // a dark body inside, so the sky never shows through the sprays
  const rings = near ? 8 : 4, sides = near ? 7 : 5, pts: V3[] = [], rad: number[] = [];
  for (let i = 0; i <= rings; i++) { const t = i / rings; pts.push([0.05 * Math.sin(t * 5), s.foot + t * (s.H - s.foot), 0]); rad.push(Math.max(0.02, radius(t) * 0.8)); }
  tube(g, pts, rad, sides, TILES.hull, 2.2, (t) => { const k = 0.62 + 0.38 * t; return [k, k, k]; }, sway);
  const n = s.cards[near ? 0 : 1];
  for (let i = 0; i < n; i++) {
    const t = 0.03 + 0.9 * Math.pow((i + r() * 0.6) / n, 0.9), az = i * 2.39996, rr = radius(t), out: V3 = [Math.cos(az), 0, Math.sin(az)], y = s.foot + t * (s.H - s.foot);
    const w = (near ? 0.5 : 0.95) * (0.35 + rr) * (0.8 + 0.4 * r()), h = w * (near ? 1.5 : 1.9), c: V3 = [out[0] * rr * 0.84, y + h * 0.3, out[2] * rr * 0.84], roll = (r() - 0.5) * 0.5;
    const side0: V3 = [-out[2], 0, out[0]], lean0 = unit(add(UP, mul(out, 0.3 - 0.5 * t))), side = add(mul(side0, Math.cos(roll)), mul(lean0, Math.sin(roll))), lean = add(mul(lean0, Math.cos(roll)), mul(side0, -Math.sin(roll))), k = 0.66 + 0.34 * t, kk = Math.min(1, k + 0.2);
    card(g, c, mul(side, w * 0.5), mul(lean, h * 0.5), TILES.needle, () => unit(add(out, [0, 0.45, 0])), [k * 0.92, k * 0.95, k * 0.9], sway, 0.3, r(), [kk, kk, kk * 0.96]);
  }
  return g.done({ crownY: s.H * 0.5, crownR: s.R * 1.05, trunkR: 0.5, fronds: false });
}

function bush(tile: TileName, lod: NatureLod, r: Rng): GeoData {
  const g = new Geo(), near = lod === 'near', n = near ? 18 : 6, R = 0.95, C: V3 = [0, 0.35, 0];
  const sway = (p: V3): number => 0.1 * Math.max(0, p[1]);
  for (let i = 0; i < n; i++) {
    const y = 0.95 - ((i + 0.5) / n) * 0.85, rad = Math.sqrt(1 - y * y), az = i * 2.39996 + r() * 0.4, d: V3 = [Math.cos(az) * rad, y, Math.sin(az) * rad], f = near ? 0.55 + 0.4 * r() : 0.5;
    const c: V3 = [d[0] * R * f, 0.35 + d[1] * 0.8 * f, d[2] * R * f], size = (near ? 0.52 : 0.9) * (0.85 + 0.3 * r()), face = unit(add(d, [(r() - 0.5) * 0.7, 0.2, (r() - 0.5) * 0.7]));
    const side = unit(cross(UP, face)), upv = cross(face, side), shade = 0.62 + 0.38 * smooth(0, 0.9, d[1]);
    card(g, c, mul(side, size), mul(upv, size), TILES[tile], (p) => unit(add(unit(sub(p, C)), [0, 0.4, 0])), [shade, shade, shade], sway, 0.4, r());
  }
  return g.done({ crownY: 0.6, crownR: 1, trunkR: 0.6, fronds: false });
}

function tuft(tile: TileName, r: Rng): GeoData {
  const g = new Geo(), w = 0.5, h = 0.3;
  for (let i = 0; i < 3; i++) {
    const az = i * 1.047 + r() * 0.3, side: V3 = [Math.cos(az), 0, Math.sin(az)], off: V3 = [(r() - 0.5) * 0.16, 0, (r() - 0.5) * 0.16], lean: V3 = [(r() - 0.5) * 0.16, 1, (r() - 0.5) * 0.16];
    // lit as the ground is (its normal is up), darker at the foot where the blades shade each other
    card(g, add(off, [0, h * 0.5, 0]), mul(side, w), mul(lean, h * 0.5), TILES[tile], () => UP, [0.6, 0.62, 0.58], (p) => 0.16 * smooth(0.05, h, p[1]), 0.5, r(), [1, 1, 1]);
  }
  return g.done({ crownY: 0.3, crownR: 0, trunkR: 0, fronds: false });
}

function stone(lod: NatureLod, r: Rng): GeoData {
  const g = new Geo(), t = (1 + Math.sqrt(5)) / 2;
  let verts: V3[] = ([[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]] as V3[]).map(unit);
  let faces: [number, number, number][] = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  for (let s = 0; s < (lod === 'near' ? 2 : 0); s++) {
    const cache = new Map<string, number>(), mid = (a: number, b: number): number => { const k = a < b ? `${a}_${b}` : `${b}_${a}`; let i = cache.get(k); if (i === undefined) { i = verts.length; verts.push(unit(add(verts[a], verts[b]))); cache.set(k, i); } return i; };
    faces = faces.flatMap(([a, b, c]) => { const ab = mid(a, b), bc = mid(b, c), ca = mid(c, a); return [[a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]] as [number, number, number][]; });
  }
  const ph = [r() * 6, r() * 6, r() * 6, r() * 6], bump = (p: V3): number => 0.2 * Math.sin(p[0] * 2.3 + ph[0]) * Math.sin(p[1] * 2.9 + ph[1]) + 0.16 * Math.sin(p[2] * 3.1 + ph[2] + p[0]) + 0.08 * Math.sin(p[0] * 7 + p[1] * 6 + ph[3]) * Math.sin(p[2] * 8);
  verts = verts.map((p) => { const k = 1 + bump(p), q: V3 = [p[0] * k * 0.62, p[1] * k * 0.4, p[2] * k * 0.5]; q[1] = Math.max(q[1], -0.16) + 0.14; return q; });
  const nrm: V3[] = verts.map(() => [0, 0, 0]);
  for (const [a, b, c] of faces) { const fn = cross(sub(verts[b], verts[a]), sub(verts[c], verts[a])); for (const i of [a, b, c]) nrm[i] = add(nrm[i], fn); }
  // each face is laid on the rock picture from the side it mostly faces, so the picture never smears round a corner
  for (const [a, b, c] of faces) {
    const fn = unit(cross(sub(verts[b], verts[a]), sub(verts[c], verts[a]))), ax = Math.abs(fn[0]), ay = Math.abs(fn[1]), az = Math.abs(fn[2]);
    const uvOf = (p: V3): [number, number] => (ay >= ax && ay >= az ? [p[0] * 0.7 + 0.5, p[2] * 0.7 + 0.5] : ax >= az ? [p[2] * 0.7 + 0.5, p[1] * 0.9 + 0.3] : [p[0] * 0.7 + 0.5, p[1] * 0.9 + 0.3]);
    const id = [a, b, c].map((i) => { const p = verts[i], [u, v] = uvOf(p), k = 0.5 + 0.5 * smooth(0, 0.3, p[1]); return g.vert(p, unit(nrm[i]), TILES.rock, Math.min(1, Math.max(0, u)), Math.min(1, Math.max(0, v)), [k, k, k], 0, 0, 0); });
    g.idx.push(id[0], id[1], id[2]);
  }
  return g.done({ crownY: 0.2, crownR: 0.5, trunkR: 0.5, fronds: false });
}

const cache = new Map<string, GeoData>();
/** The shape of a kind at a distance. Built once and kept: the same arrays every time. */
export function natureGeo(kind: NatureKind, lod: NatureLod): GeoData {
  const key = `${kind}:${lod}`, had = cache.get(key); if (had) return had;
  const r = rngOf(NATURE_KINDS.indexOf(kind) * 977 + 13);   // one seed for both distances: the same tree, drawn twice
  const made = kind === 'palmTall' || kind === 'palmFeather' ? palm(kind, lod, r) : kind === 'shadeTree' || kind === 'bloomTree' ? crownTree(kind, lod, r)
    : kind === 'cypress' ? cypress(lod, r) : kind === 'bush' || kind === 'bushBloom' ? bush(kind, lod, r) : kind === 'stone' ? stone(lod, r) : tuft(kind, r);
  cache.set(key, made); return made;
}
