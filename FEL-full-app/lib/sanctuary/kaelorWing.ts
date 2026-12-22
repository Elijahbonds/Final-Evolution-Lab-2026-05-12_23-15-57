/**
 * KAELOR'S WINGS, REBUILT (lane/kaelor-wings, 2026-12-22; the owner's card on the Kaelor line: "Rebuild the wings as real wing shapes,
 * then show me"). The first frame (kaelorLine.ts, lane/models-k) laid a membrane flat over three thin finger cylinders and lifted it
 * in a V, so from the side, the front and the play camera the skin was nearly edge-on and the wing read as thin yellow sticks.
 *
 * A wing here is one plane through the shoulder, raised and swept back, and turned so its face shows to the side, the front, the back
 * and the camera above (its normal about (0.70, 0.58, 0.42) out, up and back: no view down an axis sees it edge-on):
 *
 *   leading edge   a bone from inside the shoulder through the elbow to the wrist, then on to the outer tip (thick at the root)
 *   fingers        three more spars fanned back from the wrist to the trailing edge (four tips with the leading one)
 *   membrane       a fan from the wrist to every tip, each span between two tips cut in toward the wrist (the scallops), the last
 *                  one running in to a root on the flank behind the shoulder; it sags a little between the spars, which shades it
 *   both faces     two layers, each wound to face its own side, so neither side is culled
 *   thumb          a small claw forward at the wrist
 *
 * Each wing is at most three meshes hanging straight from the stage's own wing node (no node per bone): the spars (with any finish
 * marks in their colour), the membrane, and Court's painted lines. The garden's trim merges by node and material and the bake by node,
 * so a wing costs a phone two or three draws trimmed and nothing extra baked. Geometry is built once; nothing here runs per frame.
 */

import { Mesh, VertexData, type Scene } from '@babylonjs/core';

export type V3 = [number, number, number];

const add3 = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub3 = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul3 = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s];
const dot3 = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross3 = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm3 = (a: V3): V3 => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const lerp3 = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** The right wing's span direction (shoulder to tip: out, up, a little back) and the chord's lean (back, down, a little out), in the
 *  body's space (+x right, +y up, +z the body's front). The left wing is its mirror. [new, this lane] */
export const WING_SPAN_DIR: V3 = [0.66, 0.66, -0.2];
export const WING_CHORD_DIR: V3 = [0.3, -0.3, -0.9];

/** The wing's own axes: d along the span, c along the chord (made square to d), n their face's normal (out, up and back). Pure. */
export function wingAxes(): { d: V3; c: V3; n: V3 } {
  const d = norm3(WING_SPAN_DIR);
  const c0 = norm3(WING_CHORD_DIR);
  const c = norm3(sub3(c0, mul3(d, dot3(c0, d))));
  return { d, c, n: norm3(cross3(d, c)) };
}

/** The outline in the wing's plane, in spans: u out along d, v back along c (negative v is forward). [new, this lane] */
export const WING_ELBOW: readonly [number, number] = [0.4, -0.05];
export const WING_WRIST: readonly [number, number] = [0.7, 0.02];
/** The four tips: the leading edge's (outermost), then three fingers fanned back to the body. [new, this lane] */
export const WING_TIPS: readonly (readonly [number, number])[] = [[1.0, 0.2], [0.9, 0.56], [0.66, 0.8], [0.34, 0.88]];
/** How deep a scallop cuts in toward the wrist (share of the way from the span's middle), the last one (to the root) shallower. */
export const SCALLOP_DEPTH = 0.3, SCALLOP_LAST = 0.18;
/** How far the membrane sags between two spars (share of the span), on the face's back side. [new, this lane] */
export const BILLOW = 0.035;
/** How far the membrane's normals lean up (added to each, then made unit): the face under the wing (out, down, forward) would
 *  otherwise turn from the sun and read near black from the front and the three-quarter view; a thin skin lit from above reads
 *  as one. [new, this lane] */
export const SKIN_UP = 0.7;
/** Bone radii in body scale k: the leading edge at the shoulder, at the wrist, a finger at the wrist; tips taper to a point. */
export const BONE_R = { root: 0.04, wrist: 0.03, finger: 0.022, tip: 0.005 } as const;

/** The marks a finish draws on the wing: veins (Ember) and bands (Sand) in the spars' colour; Court's lines in a colour of their own. */
export type WingMarks = 'veins' | 'bands' | 'lines' | null;

export interface WingGeo { positions: number[]; normals: number[]; indices: number[] }
export interface WingParts { bone: WingGeo; skin: WingGeo; lines: WingGeo | null; area: number }

const SAMPLES = 5;   // boundary points inside each scallop (odd: one at its middle)
const RINGS = [0.25, 0.5, 0.75, 1];   // the fan's rings, from the wrist (0) to the edge (1)
const SIDES = 6;   // a bone's ring

interface Geo { p: number[]; n: number[]; i: number[] }
const geo = (): Geo => ({ p: [], n: [], i: [] });

/** Babylon's face normal for a triangle (VertexData.ComputeNormals: (a-b)x(c-b)); a triangle is pushed so this points along `want`. */
function tri(g: Geo, a: number, b: number, c: number, want: V3): void {
  const P = (j: number): V3 => [g.p[j * 3], g.p[j * 3 + 1], g.p[j * 3 + 2]];
  const pa = P(a), pb = P(b), pc = P(c);
  const f = cross3(sub3(pa, pb), sub3(pc, pb));
  if (dot3(f, want) >= 0) g.i.push(a, b, c); else g.i.push(a, c, b);
}
const vert = (g: Geo, p: V3, n: V3 = [0, 1, 0]): number => { g.p.push(p[0], p[1], p[2]); g.n.push(n[0], n[1], n[2]); return g.p.length / 3 - 1; };

/** A tapering bone along `path` (radii per point), its rings square to the wing's face so it shows on both sides, capped at both ends. */
function tube(g: Geo, path: V3[], radii: number[], n: V3): void {
  const rings: number[] = [];
  for (let j = 0; j < path.length; j++) {
    const t = norm3(sub3(path[Math.min(path.length - 1, j + 1)], path[Math.max(0, j - 1)]));
    const a = norm3(cross3(t, n)), b = norm3(cross3(a, t));
    rings.push(g.p.length / 3);
    for (let s = 0; s < SIDES; s++) {
      const th = (s / SIDES) * Math.PI * 2;
      const dir = add3(mul3(a, Math.cos(th)), mul3(b, Math.sin(th)));
      vert(g, add3(path[j], mul3(dir, radii[j])), dir);
    }
  }
  for (let j = 0; j + 1 < path.length; j++) {
    for (let s = 0; s < SIDES; s++) {
      const a0 = rings[j] + s, a1 = rings[j] + ((s + 1) % SIDES), b0 = rings[j + 1] + s, b1 = rings[j + 1] + ((s + 1) % SIDES);
      const out: V3 = [g.n[a0 * 3] + g.n[b1 * 3], g.n[a0 * 3 + 1] + g.n[b1 * 3 + 1], g.n[a0 * 3 + 2] + g.n[b1 * 3 + 2]];
      tri(g, a0, b0, b1, out); tri(g, a0, b1, a1, out);
    }
  }
  for (const [j, sgn] of [[0, -1], [path.length - 1, 1]] as const) {
    const t = mul3(norm3(sub3(path[Math.min(path.length - 1, j + 1)], path[Math.max(0, j - 1)])), sgn);
    const c = vert(g, path[j], t);
    for (let s = 0; s < SIDES; s++) tri(g, c, rings[j] + s, rings[j] + ((s + 1) % SIDES), t);
  }
}

/**
 * The right wing's parts (sx 1) or the left's (sx -1, the mirror), in the wing node's space: the shoulder at the origin, `span` m
 * from the shoulder to the outer tip along the leading edge, `chord` m the outline's unit back along the chord (Sand's longer wings
 * are longer in span, not in chord, so a glider's wing stays inside the road capsule's reach), `root` the membrane's back root on
 * the flank (the right wing's, in the same space), `k` the body's scale (the bones' thickness). Pure.
 */
export function kaelorWingParts(sx: 1 | -1, span: number, chord: number, root: V3, k: number, marks: WingMarks): WingParts {
  const { d, c, n } = wingAxes();
  const at = (uv: readonly [number, number]): V3 => add3(mul3(d, uv[0] * span), mul3(c, uv[1] * chord));
  const W = at(WING_WRIST), E = at(WING_ELBOW), S0: V3 = [0, 0, 0];
  const tips = WING_TIPS.map(at);

  // the boundary, from the leading tip round the trailing edge to the root, the shoulder and the elbow; each with its sag weight
  const edge: { p: V3; w: number }[] = [];
  const scallop = (A: V3, B: V3, depth: number): void => {
    const mid = lerp3(A, B, 0.5), pull = sub3(W, mid);
    for (let s = 1; s <= SAMPLES; s++) {
      const u = s / (SAMPLES + 1), sw = Math.sin(Math.PI * u);
      edge.push({ p: add3(lerp3(A, B, u), mul3(pull, depth * sw)), w: sw });
    }
  };
  for (let i = 0; i < tips.length; i++) {
    edge.push({ p: tips[i], w: 0 });
    scallop(tips[i], i + 1 < tips.length ? tips[i + 1] : root, i + 1 < tips.length ? SCALLOP_DEPTH : SCALLOP_LAST);
  }
  edge.push({ p: root, w: 0 }, { p: S0, w: 0 }, { p: E, w: 0 });
  const tipAt = tips.map((_, i) => i * (SAMPLES + 1));   // each tip's index on the boundary

  // the membrane surface: from the wrist (t 0) to boundary point b (t 1), sagging back between the spars
  const surf = (b: number, t: number): V3 => add3(lerp3(W, edge[b].p, t), mul3(n, -BILLOW * chord * edge[b].w * Math.sin(Math.PI * t)));

  // ── the membrane: two layers a hair apart, each facing its own side
  const skin = geo();
  const eps = 0.003 * k;
  let area = 0;
  for (const side of [1, -1] as const) {
    const off = mul3(n, side * eps), want = mul3(n, side);
    const w0 = vert(skin, add3(W, off));
    const ring: number[][] = RINGS.map((t) => edge.map((_, b) => vert(skin, add3(surf(b, t), off))));
    for (let b = 0; b + 1 < edge.length; b++) {
      tri(skin, w0, ring[0][b], ring[0][b + 1], want);
      for (let r = 0; r + 1 < RINGS.length; r++) {
        tri(skin, ring[r][b], ring[r + 1][b], ring[r + 1][b + 1], want);
        tri(skin, ring[r][b], ring[r + 1][b + 1], ring[r][b + 1], want);
      }
    }
  }
  for (let j = 0; j < skin.i.length / 2; j += 3) {
    const P = (q: number): V3 => [skin.p[q * 3], skin.p[q * 3 + 1], skin.p[q * 3 + 2]];
    const a = P(skin.i[j]), b = P(skin.i[j + 1]), cc = P(skin.i[j + 2]);
    area += Math.hypot(...cross3(sub3(b, a), sub3(cc, a))) / 2;
  }

  // ── the bones: the leading edge (from inside the shoulder), the three fingers from the wrist, the thumb's claw
  const bone = geo();
  const R = BONE_R;
  const inShoulder = add3(mul3(d, -0.06 * span), [0, -0.01 * k, 0]);
  tube(bone, [inShoulder, S0, E, W, lerp3(W, tips[0], 0.5), tips[0]], [R.root * k, R.root * k, 0.034 * k, R.wrist * k, 0.016 * k, R.tip * k], n);
  for (let i = 1; i < tips.length; i++) {
    const from = lerp3(W, tips[i], -0.03);
    tube(bone, [from, lerp3(W, tips[i], 0.5), tips[i]], [R.finger * k, 0.013 * k, R.tip * k], n);
  }
  tube(bone, [W, add3(W, add3(mul3(c, -0.1 * chord), mul3(d, 0.03 * span))), add3(W, add3(mul3(c, -0.16 * chord), mul3(d, 0.02 * span)))], [0.024 * k, 0.012 * k, 0.002 * k], n);

  // ── the finish's marks, on the membrane's surface (between its layers, thick enough to show on both faces)
  let lines: Geo | null = null;
  const mids = tipAt.map((ti) => ti + Math.ceil(SAMPLES / 2));   // the middle of each scallop
  if (marks === 'veins') {
    // Ember: a glowing vein from the wrist into the middle of every span, in the spars' colour
    for (const b of mids) tube(bone, [W, ...RINGS.slice(0, 3).map((t) => surf(b, t))], [0.012 * k, 0.01 * k, 0.008 * k, 0.004 * k], n);
  } else if (marks === 'bands') {
    // Sand: two gold bands across the membrane
    for (const t of [0.5, 0.75]) {
      const pts = edge.slice(0, mids[mids.length - 1] + 1).map((_, b) => surf(b, t));
      tube(bone, pts, pts.map(() => 0.012 * k), n);
    }
  } else if (marks === 'lines') {
    // Court: two straight lines and an arc, crisp and light, in a colour of their own
    lines = geo();
    for (const b of [mids[0], mids[2]]) tube(lines, [W, ...RINGS.slice(0, 3).map((t) => surf(b, t))], [0.008 * k, 0.008 * k, 0.008 * k, 0.008 * k], n);
    const pts = edge.slice(0, mids[mids.length - 1] + 1).map((_, b) => surf(b, 0.5));
    tube(lines, pts, pts.map(() => 0.008 * k), n);
  }

  const out = (g: Geo): WingGeo => {
    if (sx === 1) return { positions: g.p, normals: g.n, indices: g.i };
    // the left wing: mirrored in x, each triangle wound back so its face still looks out
    const p = g.p.slice(), nn = g.n.slice(), ix = g.i.slice();
    for (let j = 0; j < p.length; j += 3) { p[j] = -p[j]; nn[j] = -nn[j]; }
    for (let j = 0; j < ix.length; j += 3) { const t = ix[j + 1]; ix[j + 1] = ix[j + 2]; ix[j + 2] = t; }
    return { positions: p, normals: nn, indices: ix };
  };
  // the membrane's normals from its winding (smooth across the sag), leaned up (SKIN_UP); the bones keep their own (round)
  const sk = out(skin);
  VertexData.ComputeNormals(sk.positions, sk.indices, sk.normals);
  for (let j = 0; j < sk.normals.length; j += 3) {
    const v = norm3([sk.normals[j], sk.normals[j + 1] + SKIN_UP, sk.normals[j + 2]]);
    sk.normals[j] = v[0]; sk.normals[j + 1] = v[1]; sk.normals[j + 2] = v[2];
  }
  return { bone: out(bone), skin: sk, lines: lines ? out(lines) : null, area };
}

/** A mesh of one part's geometry. */
export function wingMesh(scene: Scene, name: string, g: WingGeo): Mesh {
  const m = new Mesh(name, scene);
  const vd = new VertexData();
  vd.positions = g.positions; vd.normals = g.normals; vd.indices = g.indices;
  vd.applyToMesh(m);
  return m;
}
