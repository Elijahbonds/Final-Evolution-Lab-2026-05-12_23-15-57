// WHAT A FINISHED BODY WEARS ON ITS LIMBS, HEAD AND NECK (lane/builder-bar, 2026-12-25): headbands, wristbands, sleeves, socks, a chain. accessories.ts hangs stiff rings on
// the bones; these are cut from the body's own skin, lifted a millimetre or two off it and moved by the same joints, so a sleeve bends with the elbow and a band sits on this
// head, whatever face, height or build the player made. One mesh for the cloth, one for the chain: two draws for everything worn.

import { BoundingInfo, Color3, Mesh, PBRMaterial, VertexBuffer, VertexData, type Scene, type TransformNode } from '@babylonjs/core';
import { clothFieldOf, type ClothBodyField } from '../creator/clothes/bodyField';
import { blend2, blend3, blendSkin, bodyCMesh, clipKeep, sampleField, type CMesh } from '../creator/clothes/clip';
import { HeadKit } from '../creator/hair/headKit';
import { headFieldOf, sampleClear, type HeadField, type HeadLandmarks } from '../creator/hair/headField';
import { bandLine } from '../creator/hair/fineKit';
import { absRest, restSkin } from '../creator/paint/surfaceMap';
import { CHAIN_THICK, hang, lieOf, linksOf } from './finishedChain';
import { bareBoneName } from '../anim/boneLookup';
import type { AccessoryId, Side } from './accessories';
import { applyFabric } from './fabric';

type RGB = readonly [number, number, number];
/** Pieces cut from the skin: `f` is metres outside the piece (under 0 inside it), `lift` how far off the skin it is so many metres in from its edge. */
export interface Cut { id: Piece; f: Float32Array; lift: (inside: number) => number; colour: 'accent' | 'dark' | 'white' | 'scarf' | 'sleeve'; /** where it starts and where it ends, metres past each: set where the body is too coarse for f (steppedOver) */ ends?: readonly [Float32Array, Float32Array] }
/** `scarf`: the neck of the fitted hijab, from under the hood's hem (hoodOf) in under the jersey's collar. */
export type Piece = AccessoryId | 'scarf';
const smooth = (a: number, b: number, x: number): number => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Where each limb piece runs, in joints: 0 at the first, 1 at the next (accessoryFit.TUBE_SPANS, but a sleeve may cross a joint now). */
const ARM: Partial<Record<AccessoryId, [number, number]>> = { armsleeve: [0.34, 1.8], armband: [0.44, 0.545], wristbands: [1.79, 1.94] };
const LEG: Partial<Record<AccessoryId, [number, number]>> = { legsleeve: [1.12, 1.8], kneesleeve: [0.74, 1.3], crewsocks: [1.62, 1.97] };
const cloth = (t: number) => (d: number): number => t * smooth(-0.0002, 0.0022, d) + 0.0007 * smooth(0.0015, 0.0035, d) * smooth(0.0095, 0.0075, d);
const terry = (t: number, half: number) => (d: number): number => 0.0004 + t * Math.sqrt(Math.max(0, 1 - (1 - Math.min(1, d / half)) ** 2));

/** Whether some triangle of a phone's coarse limb reaches past both ends of a piece at once: cut by its points alone, the piece had holes there (Kite's wristbands were two scraps). */
function steppedOver(F: ClothBodyField, [a, b]: readonly [Float32Array, Float32Array]): boolean {
  for (let t = 0; t < F.ind.length; t += 3) { const q = [F.ind[t], F.ind[t + 1], F.ind[t + 2]]; if (q.some((v) => a[v] === 1 && b[v] === 1)) continue; if (q.some((v) => a[v] > 0) && q.some((v) => b[v] > 0)) return true; }
  return false;
}
/** The piece in two halves, cut at each end and along its middle, so a round band still has a middle to be round in. */
function strips(body: CMesh, [a, b]: readonly [Float32Array, Float32Array]): CMesh[] {
  const cut = (m: CMesh, f: Float32Array): CMesh => clipKeep(m, sampleField(m, f)).mesh, m = cut(cut(body, a), b), s = a.map((q, i) => (b[i] - q) / 2); return [cut(m, s), cut(m, s.map((q) => -q))];
}
/** Pure: an opponent's headband, one round of cloth drawn tight over the head and the hair under it (cut from a phone's coarse skin it was lumps and scraps behind the ear, with hair through it). It lies on whatever hair stands under it, an afro too (that one is drawn in where the band goes: fineStyles.ts); hair that hangs is let past from 14 mm off the scalp (assumption). */
export function ringOf(H: HeadField, rgb: RGB, phone: boolean, hair: readonly { P: ArrayLike<number>; I: ArrayLike<number>; /** it hangs and swings: a tail */ loose?: boolean }[], wide = false, winding: 1 | -1 = 1): Worn {
  const k = new HeadKit(H), { half, at } = bandLine(k, wide), cols = phone ? 48 : 96, rows = phone ? [-1, -0.62, 0, 0.62, 1] : [-1, -0.9, -0.62, -0.32, 0, 0.32, 0.62, 0.9, 1], TAU = Math.PI * 2, t = wide ? 0.0045 : 0.0038;
  const reach = (a: number, y: number): number => { const b = k.betaAt(a, y); return k.r(a, b) * Math.cos(b); }, ang = Array.from({ length: cols }, (_, c) => (c / cols) * TAU);
  const mid = ang.map((a) => { let y = at(0); for (let i = 0; i < 5; i++) y = at(Math.cos(a) * reach(a, y)); return y; }); for (let i = 0; i < (phone ? 3 : 12); i++) mid.splice(0, cols, ...mid.map((y, c) => (mid[(c + cols - 1) % cols] + 2 * y + mid[(c + 1) % cols]) / 4));   // (one easy line: no corner over the temple)
  const skin = rows.map((v) => ang.map((a, c) => reach(a, mid[c] + v * half)));
  let need = ang.map(() => 0);
  for (const { P, I, loose } of hair) for (let i = 0; i + 2 < I.length; i += 3) {
    const q = [0, 1, 2].map((e) => { const p = [0, 1, 2].map((j) => P[I[i + e] * 3 + j] - H.c[j]); return [H.X, H.Y, H.Z].map((A) => p[0] * A[0] + p[1] * A[1] + p[2] * A[2]); }); if (Math.max(q[0][1], q[1][1], q[2][1]) < mid[0] - 0.06 || Math.min(q[0][1], q[1][1], q[2][1]) > mid[0] + 0.03) continue;
    for (const [u, v] of [[0, 0], [1, 0], [0, 1], [0.5, 0], [0, 0.5], [0.5, 0.5], [0.34, 0.33]]) {
      const p = [0, 1, 2].map((j) => q[0][j] + u * (q[1][j] - q[0][j]) + v * (q[2][j] - q[0][j])), c = Math.round((((Math.atan2(p[0], p[2]) + TAU) % TAU) / TAU) * cols) % cols, s = (p[1] - mid[c]) / half; if (Math.abs(s) > 1.1) continue;
      const x = Math.hypot(p[0], p[2]) - reach(ang[c], p[1]); if (x > need[c] && x < (loose ? 0.014 : 0.045)) need[c] = x;
    }
  }
  const by = (q: readonly number[], c: number, d: number): number => q[(c + d + cols) % cols], r0 = phone ? 1 : 2; need = need.map((_, c) => { let m = 0; for (let d = -r0; d <= r0; d++) m = Math.max(m, by(need, c, d)); return m; }); for (let i = 0; i < r0 * 2; i++) need = need.map((q, c) => (by(need, c, -1) + 2 * q + by(need, c, 1)) / 4);
  const P: number[] = [], N: number[] = [], UV: number[] = [], J: number[] = [], W: number[] = [], C: number[] = [], I: number[] = [], dir = (v: readonly number[]): number[] => [0, 1, 2].map((j) => H.X[j] * v[0] + H.Y[j] * v[1] + H.Z[j] * v[2]);
  // the rows: in under the band at its lower edge, over its round face, and in again: no gap shows between the edge and the head
  const face = rows.map((v, r) => { const own = ang.map((_, c) => skin[r][c] + need[c]), R = tight(own.map((q, c) => [Math.sin(ang[c]) * q, Math.cos(ang[c]) * q]), ang); return R.map((q) => q + 0.0006 + t * Math.sqrt(Math.max(0, 1 - v * v))); });
  const all = [{ v: -0.86, R: skin[0].map((q) => q - 0.003), e: 0.6 }, ...rows.map((v, r) => ({ v, R: face[r], e: 0.72 + 0.28 * smooth(0, 0.003, (1 - Math.abs(v)) * half) })), { v: 0.86, R: skin[rows.length - 1].map((q) => q - 0.003), e: 0.6 }];
  all.forEach(({ v, R, e }, r) => { for (let c = 0; c <= cols; c++) {
    const o = c % cols, a = ang[o], y = mid[o] + v * half; P.push(...dir([Math.sin(a) * R[o], y, Math.cos(a) * R[o]]).map((q, j) => q + H.c[j])); N.push(...dir([Math.sin(a), 0, Math.cos(a)])); UV.push((c / cols) * 3, (v * half) / 0.19); J.push(H.joints.head, 0, 0, 0); W.push(1, 0, 0, 0); C.push(rgb[0] * e, rgb[1] * e, rgb[2] * e, 1);
    if (r && c) { const z = P.length / 3 - 1, w = z - 1, u = z - cols - 1, q = u - 1; if (winding > 0) I.push(q, z, w, q, u, z); else I.push(q, w, z, q, z, u); }
  } });
  return { P: Float32Array.from(P), N: lit(P, I, N), UV: Float32Array.from(UV), J: Float32Array.from(J), W: Float32Array.from(W), C: Float32Array.from(C), I: Uint32Array.from(I) };
}
/** Pure: the pieces of `items` on this body. */
export function cutsOf(F: ClothBodyField, H: HeadField | null, joints: Readonly<Record<string, readonly [number, number, number]>>, items: readonly Piece[], side: Side, under?: ArrayLike<number> | null, legEnd = LEG.legsleeve![1]): Cut[] {
  const out: Cut[] = [], other: Side = side === 'Left' ? 'Right' : 'Left';
  const span = (id: AccessoryId, at: Side, limb: 'arm' | 'leg', [from, to]: [number, number], lift: Cut['lift'], colour: Cut['colour']): void => {
    const J = (limb === 'arm' ? ['Arm', 'ForeArm', 'Hand'] : ['UpLeg', 'Leg', 'Foot']).map((n) => joints[at + n]); if (J.some((q) => !q)) return;
    const d = [0, 1].map((k) => { const v = [0, 1, 2].map((j) => J[k + 1][j] - J[k][j]), l = Math.hypot(...v) || 1; return { v: v.map((q) => q / l), l }; }), f = new Float32Array(F.n), ends: [Float32Array, Float32Array] = [new Float32Array(F.n).fill(1), new Float32Array(F.n).fill(1)], mine = at === 'Left' ? 1 : -1, W = limb === 'arm' ? F.armW : F.legW, W2 = limb === 'arm' ? F.handW : F.footW;
    for (let v = 0; v < F.n; v++) {
      if (F.x[v] * mine < (limb === 'arm' ? 0.02 : 0.001) || W[v] + W2[v] < 0.5) { f[v] = 1; continue; }
      // along the first bone, then the second: metres past each end of the piece
      const s = [0, 1].map((k) => [0, 1, 2].reduce((a, j) => a + (F.P[v * 3 + j] - J[k][j]) * d[k].v[j], 0)), past = (u: number): number => (u < 1 ? (s[1] > 0 && s[0] > d[0].l ? d[0].l + s[1] : s[0]) - u * d[0].l : (s[0] < d[0].l - 0.03 ? s[0] - d[0].l : s[1]) - (u - 1) * d[1].l);
      ends[0][v] = -past(from); ends[1][v] = past(to); f[v] = Math.max(ends[0][v], ends[1][v]);
    }
    out.push({ id, f, lift, colour, ...(steppedOver(F, ends) ? { ends } : {}) });
  };
  for (const id of items) {
    if (id === 'scarf' && H) {
      const L = H.L, top = hoodHem(H) + 0.016, f = new Float32Array(F.n).fill(1), near: number[] = [], bare: number[] = [];
      for (let v = 0; v < F.n; v++) {
        const p = [0, 1, 2].map((j) => F.P[v * 3 + j] - H.c[j]), x = p[0] * H.X[0] + p[1] * H.X[1] + p[2] * H.X[2], y = p[0] * H.Y[0] + p[1] * H.Y[1] + p[2] * H.Y[2], z = p[0] * H.Z[0] + p[1] * H.Z[1] + p[2] * H.Z[2]; if (F.handW[v] > 0.05 || y > L.chin.y + 0.02) continue;
        f[v] = Math.max(Math.min(y - top, Math.max(y - top - 0.029, 0.014 - (Math.abs(Math.atan2(x, z)) - hoodOpen(L, y)) * Math.hypot(x, z))), L.chin.y - 0.158 - y, Math.hypot(x, z - L.neckZ) - L.neckR - 0.07); if (f[v] > 0.02) continue; (under?.[v] ? near : bare).push(v);   // (the neck's own skin: a shoulder in an armhole is as bare)
      }
      // (beside the throat it goes on up under the hood: where the hood gives in a turn of the head, it is this cloth that shows)
      // under the jersey it goes on for 10 mm, less where the arm moves it, and soon in under the skin there: a phone's jersey is coarse, and more of it came through when an arm went up
      for (const v of near) { let d = 1; for (const q of bare) d = Math.min(d, (F.P[q * 3] - F.P[v * 3]) ** 2 + (F.P[q * 3 + 1] - F.P[v * 3 + 1]) ** 2 + (F.P[q * 3 + 2] - F.P[v * 3 + 2]) ** 2); f[v] = Math.max(f[v], 1.8 * Math.sqrt(d) - 0.018 + 0.03 * F.armW[v]); }
      // (its end lies under the jersey everywhere: ended at the collar's own height, it went in to the skin in the open and left slits there)
      out.push({ id, f, lift: (d) => mix(-0.005, 0.0018, smooth(0, 0.016, d)), colour: 'scarf' });
    } else if (id === 'armsleeve') span(id, side, 'arm', ARM.armsleeve!, cloth(0.0013), 'sleeve');
    else if (id === 'armband') span(id, other, 'arm', ARM.armband!, terry(0.0026, 0.012), 'accent');
    else if (id === 'wristbands') for (const s of ['Left', 'Right'] as const) span(id, s, 'arm', ARM.wristbands!, terry(0.0042, 0.018), 'accent');
    else if (id === 'legsleeve') span(id, other, 'leg', [LEG.legsleeve![0], legEnd], cloth(0.0013), 'dark');
    else if (id === 'kneesleeve') span(id, side, 'leg', LEG.kneesleeve!, cloth(0.0022), 'dark');
    else if (id === 'crewsocks') for (const s of ['Left', 'Right'] as const) span(id, s, 'leg', LEG.crewsocks!, cloth(0.0022), 'white');
    else if ((id === 'headband' || id === 'wideband') && H) {
      // level over the forehead and the brows, then down to just above the ears, a touch lower behind
      const { half, at } = bandLine(new HeadKit(H), id === 'wideband'), f = new Float32Array(F.n);
      for (let v = 0; v < F.n; v++) { if (F.headW[v] < 0.5) { f[v] = 1; continue; } const p = [0, 1, 2].map((j) => F.P[v * 3 + j] - H.c[j]), y = p[0] * H.Y[0] + p[1] * H.Y[1] + p[2] * H.Y[2], z = p[0] * H.Z[0] + p[1] * H.Z[1] + p[2] * H.Z[2]; f[v] = Math.abs(y - at(z)) - half; }
      out.push({ id, f, lift: terry(id === 'wideband' ? 0.0045 : 0.0038, half), colour: 'accent' });
    }
  }
  return out;
}
export interface Worn { P: Float32Array; N: Float32Array; UV: Float32Array; J: Float32Array; W: Float32Array; C: Float32Array; I: Uint32Array }
/** Pure: the cut pieces as one mesh, in rest space. */
export function clothOf(F: ClothBodyField, cuts: readonly Cut[], colours: Record<Exclude<Cut['colour'], 'scarf' | 'sleeve'>, RGB> & { scarf?: RGB; /** none: a dark one */ sleeve?: RGB }): Worn | null {
  const P: number[] = [], N: number[] = [], UV: number[] = [], J: number[] = [], W: number[] = [], C: number[] = [], I: number[] = [], body = bodyCMesh(F.n, F.ind);
  for (const c of cuts) {
    const parts = c.ends ? strips(body, c.ends) : [clipKeep(body, c.f).mesh]; for (const m of parts) {
    if (!m.tris.length) continue; const at = P.length / 3, p = blend3(m, F.P), n = blend3(m, F.N), uv = blend2(m, F.UV), s = blendSkin(m, F.J, F.W), d = c.ends ? sampleField(m, c.ends[0]).map((q, i, _, e = sampleField(m, c.ends![1])) => Math.max(q, e[i])) : sampleField(m, c.f), col = colours[c.colour] ?? colours.dark; join(p, n);
    for (let v = 0; v < m.n; v++) {
      const l = Math.hypot(n[v * 3], n[v * 3 + 1], n[v * 3 + 2]) || 1, h = c.lift(-d[v]), edge = 0.72 + 0.28 * smooth(0, 0.003, -d[v]);
      for (let j = 0; j < 3; j++) { P.push(p[v * 3 + j] + (n[v * 3 + j] / l) * h); N.push(n[v * 3 + j] / l); } UV.push(uv[v * 2], uv[v * 2 + 1]); for (let j = 0; j < 4; j++) { J.push(s.J[v * 4 + j]); W.push(s.W[v * 4 + j]); } C.push(col[0] * edge, col[1] * edge, col[2] * edge, 1);
    }
    for (const t of m.tris) I.push(at + t);
    if (c.id !== 'scarf') continue;
    // the skin under a jersey is a part of its own, up to 3 mm off the bare skin beside it: each open edge of the neck's cloth runs on a little way under its neighbour, or skin showed between them
    const key = (v: number): string => [0, 1, 2].map((j) => Math.round(P[(at + v) * 3 + j] * 4000)).join(), times = new Map<string, number>(), T = m.tris, open: [number, number, number][] = [], id = (u: number, v: number): string => { const x = key(u), y = key(v); return x < y ? `${x}|${y}` : `${y}|${x}`; };
    for (let t = 0; t < T.length; t += 3) for (let e = 0; e < 3; e++) { const k = id(T[t + e], T[t + ((e + 1) % 3)]); times.set(k, (times.get(k) ?? 0) + 1); }
    for (let t = 0; t < T.length; t += 3) for (let e = 0; e < 3; e++) { const u = T[t + e], v = T[t + ((e + 1) % 3)]; if (times.get(id(u, v)) === 1 && Math.min(-d[u], -d[v]) > 0.004) open.push([u, v, T[t + ((e + 2) % 3)]]); }
    for (const [u, v, w] of open) {
      const q = (x: number): number[] => [0, 1, 2].map((j) => P[(at + x) * 3 + j]), A = q(u), E = q(v).map((x, j) => x - A[j]), G = q(w).map((x, j) => x - A[j]), ee = E.reduce((x, y) => x + y * y, 0) || 1, k = G.reduce((x, y, j) => x + y * E[j], 0) / ee, away = G.map((x, j) => k * E[j] - x), l = Math.hypot(...away) || 1, o = P.length / 3;
      for (const x of [u, v]) { const y = at + x; for (let j = 0; j < 3; j++) { P.push(P[y * 3 + j] + (away[j] / l) * 0.006 - N[y * 3 + j] * 0.003); N.push(N[y * 3 + j]); } UV.push(UV[y * 2], UV[y * 2 + 1]); for (let j = 0; j < 4; j++) { J.push(J[y * 4 + j]); W.push(W[y * 4 + j]); C.push(C[y * 4 + j]); } }
      I.push(at + v, at + u, o, at + v, o, o + 1);
    }
  } }
  if (!I.length) return null; return { P: Float32Array.from(P), N: lit(P, I, N), UV: Float32Array.from(UV), J: Float32Array.from(J), W: Float32Array.from(W), C: Float32Array.from(C), I: Uint32Array.from(I) };
}
/** Points of the skin that lie on each other (a seam of its picture, or where two of its parts meet, up to 0.6 mm apart) get one place and one normal: lifted cloth would part there. */
function join(p: Float32Array, n: Float32Array): void {
  const c = p.length / 3, R = 0.0006, cell = (v: number, d: readonly number[] = [0, 0, 0]): string => [0, 1, 2].map((j) => Math.floor(p[v * 3 + j] / R) + d[j]).join(), grid = new Map<string, number[]>(), group = new Int32Array(c).fill(-1);
  for (let v = 0; v < c; v++) { const k = cell(v), g = grid.get(k); if (g) g.push(v); else grid.set(k, [v]); }
  const P = Float32Array.from(p), N = Float32Array.from(n);
  for (let v = 0; v < c; v++) {
    if (group[v] >= 0) continue; const mine: number[] = []; for (let x = -1; x < 2; x++) for (let y = -1; y < 2; y++) for (let z = -1; z < 2; z++) for (const q of grid.get(cell(v, [x, y, z])) ?? []) if (group[q] < 0 && Math.hypot(P[q * 3] - P[v * 3], P[q * 3 + 1] - P[v * 3 + 1], P[q * 3 + 2] - P[v * 3 + 2]) <= R) mine.push(q);
    const a = [0, 0, 0, 0, 0, 0]; for (const q of mine) { group[q] = v; for (let j = 0; j < 3; j++) { a[j] += P[q * 3 + j] / mine.length; a[j + 3] += N[q * 3 + j]; } }
    if (mine.length > 1 && Math.hypot(a[3], a[4], a[5]) > 0.1) for (const q of mine) for (let j = 0; j < 3; j++) { p[q * 3 + j] = a[j]; n[q * 3 + j] = a[j + 3]; }
  }
}
/** Normals of the lifted cloth (a terry band is round), welded by place, facing the way the skin does. */
function lit(P: readonly number[], I: readonly number[], N0: readonly number[]): Float32Array {
  const n = P.length / 3, id = new Map<string, number>(), w = new Int32Array(n), S = new Float32Array(P.length), out = new Float32Array(P.length);
  for (let v = 0; v < n; v++) { const k = [0, 1, 2].map((j) => Math.round(P[v * 3 + j] * 2e4)).join(); if (!id.has(k)) id.set(k, v); w[v] = id.get(k)!; }
  for (let t = 0; t < I.length; t += 3) { const [a, b, c] = [I[t] * 3, I[t + 1] * 3, I[t + 2] * 3], u = [0, 1, 2].map((j) => P[b + j] - P[a + j]), q = [0, 1, 2].map((j) => P[c + j] - P[a + j]), g = [u[1] * q[2] - u[2] * q[1], u[2] * q[0] - u[0] * q[2], u[0] * q[1] - u[1] * q[0]]; for (const v of [I[t], I[t + 1], I[t + 2]]) for (let j = 0; j < 3; j++) S[w[v] * 3 + j] += g[j]; }
  for (let v = 0; v < n; v++) { const o = w[v] * 3, l = Math.hypot(S[o], S[o + 1], S[o + 2]) || 1, s = S[o] * N0[v * 3] + S[o + 1] * N0[v * 3 + 1] + S[o + 2] * N0[v * 3 + 2] < 0 ? -1 : 1; for (let j = 0; j < 3; j++) out[v * 3 + j] = (s * S[o + j]) / l; }
  return out;
}
/** The hijab's face opening at a height: how far to each side it reaches, from just above the brow to under the chin, wide to the cheeks' edge (the same opening the long drape has). */
/** The opening's lowest point: on the chin's own edge. (Lower, it ran on under the chin, and with the head up a notch of skin showed at the throat.) */
export const hoodChin = (L: HeadLandmarks): number => L.chin.y + 0.004;
export function hoodOpen(L: HeadLandmarks, y: number): number { const top = L.brow + 0.026, bot = hoodChin(L), h = (top - bot) / 2; return (64 * Math.PI / 180) * Math.sqrt(Math.max(0, 1 - ((y - (top + bot) / 2) / h) ** 2)); }
/** Whether the fitted hijab lies over a point of the skin (head frame), well inside its edges: such skin is painted in the cloth's colour, so a point of it that comes through in a pose is not seen. */
export function underHijab(L: HeadLandmarks, p: readonly number[]): boolean {
  const [x, y, z] = p, o = hoodOpen(L, y), t = Math.abs(Math.atan2(x, z)), w = 64 * Math.PI / 180, top = L.brow + 0.026, half = (top - hoodChin(L)) / 2;
  if (y > L.chin.y) return (o > 0 && (t - o) * Math.hypot(x, z) > 0.011) || (!o && (t > w + 0.15 || y > top - half + half * Math.sqrt(Math.max(0, 1 - (t / w) ** 2)) + 0.022));
  return y > L.chin.y - 0.115 && (o ? (Math.abs(Math.atan2(x, z)) - o) * Math.hypot(x, z) > 0.016 : y < L.chin.y - 0.032 || z < L.chin.z - 0.03) && Math.hypot(x, z - L.neckZ) < L.neckR + 0.055;
}
/** The height of the hood's lower hem, on the neck (head frame). */
export const hoodHem = (H: HeadField): number => Math.min(H.L.neckTop, H.L.chin.y) - 0.03;
/**
 * Pure: the hood of the fitted hijab: one cloth from the crown to the neck, drawn tight round the head as a stretched knit lies (over the ears, not into them), open at the face.
 * Its edge goes in to the skin, and every point moves with the skin under it, so no gap opens at the cheek or the jaw's corner when the head turns.
 * `ear`: 1 = this vertex is an ear, taken off while the hood is on: a knit presses the ears flat, and drawn over them whole it stood out in two bumps.
 * On it lie a stitched hem round the face and, round the neck, a soft turn of the same cloth in two or three folds.
 */
export function hoodOf(F: ClothBodyField, H: HeadField, rgb: RGB, phone: boolean, ear: ArrayLike<number> | null = null): Worn {
  const L = H.L, k = new HeadKit(H, 0), full = !ear, hem = hoodHem(H), cols = phone ? 48 : 72, TAU = Math.PI * 2, o0 = L.brow + 0.026, o1 = hoodChin(L), lift = phone ? 0.0034 : 0.0026;
  // the rows, by their height in front: over the crown (null: by elevation), then close together where the opening starts and ends, so its edge is round
  const crown = phone ? 6 : 10, steps = phone ? 14 : 20, rows: { b?: number; y?: number }[] = [], bTop = k.betaAt(0, o0 + 0.013, full); for (let i = 0; i <= crown; i++) rows.push({ b: mix(89.97 * (Math.PI / 180), bTop, i / crown) }); for (const up of [0.0085, 0.0045, 0]) rows.push({ b: k.betaAt(0, o0 + up, full) });
  for (let i = 1; i <= steps; i++) { const y = mix(o0, o1, 0.5 - 0.5 * Math.cos((Math.PI * i) / steps)); rows.push(y > 0 ? { b: k.betaAt(0, y, full) } : { y }); } for (let i = 1, n = phone ? 4 : 6; i <= n; i++) rows.push({ y: mix(o1, hem, i / n) });
  // under the chin the skin itself is asked, not its map: that one lies up to 8 mm outside it there, and the opening's lower edge hung out as a lip
  const low3: number[][] = []; for (let t = 0; t < F.ind.length; t += 3) { if (F.armW[F.ind[t]] + F.handW[F.ind[t]] + F.legW[F.ind[t]] > 0.3 || ear?.[F.ind[t]] || ear?.[F.ind[t + 1]] || ear?.[F.ind[t + 2]]) continue; const q = [0, 1, 2].flatMap((i) => { const v = F.ind[t + i], p = [0, 1, 2].map((j) => F.P[v * 3 + j] - H.c[j]); return [H.X, H.Y, H.Z].map((A) => p[0] * A[0] + p[1] * A[1] + p[2] * A[2]); }); if (Math.max(q[1], q[4], q[7]) > L.neckBase - 0.05 && Math.min(q[1], q[4], q[7]) < L.chin.y + 0.05) low3.push(q); }
  const cuts = new Map<number, number[][]>(), cutAt = (mm: number): number[][] => {   // the skin's outline at a height, once a millimetre
    let out = cuts.get(mm); if (out) return out; const y = mm / 1000 + 1e-6; out = [];
    for (const q of low3) {
      const p: number[] = []; for (let i = 0; i < 9; i += 3) { const j = (i + 3) % 9, h = q[i + 1] - y, g = q[j + 1] - y; if (h * g < 0) { const w = h / (h - g); p.push(mix(q[i], q[j], w), mix(q[i + 2], q[j + 2], w)); } } if (p.length === 4) out.push(p);
    }
    cuts.set(mm, out); return out;
  };
  const under = (a: number, y: number): number => {
    const dx = Math.sin(a), dz = Math.cos(a); let R = 0;
    for (const [ax, az, bx, bz] of cutAt(Math.round(y * 1000))) { const ex = bx - ax, ez = bz - az, den = dx * ez - dz * ex; if (Math.abs(den) < 1e-9) continue; const t = (ax * ez - az * ex) / den, s = Math.abs(ex) > Math.abs(ez) ? (dx * t - ax) / ex : (dz * t - az) / ez; if (t > R && t < 0.13 && s > -0.01 && s < 1.01) R = t; }
    return R;
  };
  const level = (a: number, y: number): number => { if (full || y < L.ear.bottom - 0.004) return k.horiz(a, y); const b = k.betaAt(a, y), q = k.r(a, b); return Math.abs(q * Math.sin(b) - y) < 0.004 ? q * Math.cos(b) : k.horiz(a, y); };   // (the head without its ears)
  const flat = (a: number, y: number): number => { const R = level(a, y), w = smooth(L.chin.y + 0.012, L.chin.y, y); if (y > L.chin.y + 0.045) return R; const u = under(a, y); return u ? mix(Math.min(Math.max(R, u), R + 0.006), Math.min(R, u), w) : R; };   // (and at the jaw's corner, where the map lies up to 5 mm inside)
  const reach = (row: { b?: number; y?: number }, a: number): [number, number] => { if (row.b !== undefined) { const q = k.r(a, row.b, full); return [q * Math.cos(row.b), q * Math.sin(row.b)]; } return [flat(a, row.y!), row.y!]; };
  // over the ears: the furthest the skin comes a little way round a point, so no rim of an ear stands through the cloth between two of its points
  const swell = (row: { b?: number; y?: number }, a: number, y: number, R: number): number => {
    const t = Math.abs(a > Math.PI ? a - TAU : a); if (!full || t < 1.05 || t > 2.3 || y > L.ear.top + 0.03 || y < L.ear.bottom - 0.03) return R; let m = R;
    for (const dy of [-0.007, 0, 0.007]) for (const da of [-0.12, -0.06, 0, 0.06, 0.12]) m = Math.max(m, reach(row.b !== undefined ? { b: row.b + dy / 0.09 } : { y: row.y! + dy }, a + da)[0]); return mix(R, m + 0.0045, smooth(L.ear.top + 0.03, L.ear.top + 0.006, y) * smooth(L.ear.bottom - 0.03, L.ear.bottom - 0.006, y));
  };
  /** metres from the opening's edge, for a point outside it: along its own height, and up or down to the edge */
  const away = (t: number, y: number, R: number, o: number): number => {
    const w = 64 * Math.PI / 180, h = o > 0 ? Math.max(0, t - o) * R : 9, v = t < w ? Math.max(0, Math.abs(y - (o0 + o1) / 2) - ((o0 - o1) / 2) * Math.sqrt(1 - (t / w) ** 2)) : 9; return h < 1e-6 || v < 1e-6 ? 0 : (h * v) / Math.hypot(h, v);
  };
  const at: number[][][] = [], skin: number[][][] = [], edge: number[][] = [], ang: number[][] = []; let before: number[] | null = null;
  for (const row of rows) {
    // the opening's half-width here: the height depends a little on the bearing, so it is asked again at the answer
    let o = 0; for (let i = 0; i < 6; i++) o = (o + hoodOpen(L, reach(row, o)[1])) / 2; if (row.b !== undefined && reach(row, 0)[1] >= o0 - 1e-4) o = 0;
    const a = Array.from({ length: cols + 1 }, (_, c) => o + (c / cols) * (TAU - 2 * o)), q = a.map((x) => reach(row, x)), pts = q.map(([R0, y], c) => { const R = swell(row, a[c], y, R0); return [Math.sin(a[c]) * R, Math.cos(a[c]) * R]; }), R = tight(pts, a), cb = row.b === undefined ? 1 : Math.cos(row.b), sb = row.b === undefined ? 0 : Math.sin(row.b);
    const rise: number[] = [], low = row.y === undefined ? 0 : smooth(hem + 0.03, hem, row.y);
    const out = q.map(([R0], c) => { const e = away(Math.min(a[c], TAU - a[c]), q[c][1], R0, o); edge[at.length] ??= []; edge[at.length].push(e); const jaw = row.y === undefined ? 0 : smooth(L.chin.y + 0.045, L.chin.y + 0.02, row.y), h = mix(mix(-0.003, -0.0012, jaw), lift, smooth(0, mix(0.005, 0.004, jaw), e)); rise.push(h * sb); return mix(mix(R0, R[c], smooth(0, 0.02, e)), R0, low) + h * cb; });
    // under the jaw the cloth spans to the neck; it does not follow the skin into the corner
    if (before && row.y !== undefined && row.y < L.chin.y + 0.02) { const dy = Math.abs(row.y - at[at.length - 1][0][1]); for (let c = 0; c <= cols; c++) if (edge[at.length][c] > 0.004) out[c] = mix(Math.max(out[c], before[c] - dy * mix(6, 1.7, smooth(0.35, 1, Math.min(a[c], TAU - a[c])))), out[c], low); }   // (and closes on the throat at its hem: held to that slope, it hung out under the chin as a lip)
    before = out; at.push(out.map((x, c) => [Math.sin(a[c]) * x, q[c][1] + rise[c], Math.cos(a[c]) * x])); ang.push(a); skin.push(q.map(([x, y], c) => [Math.sin(a[c]) * x, y, Math.cos(a[c]) * x]));
  }
  // the points of the skin under the cloth: between the cloth's own points the skin bulges, and the cloth must know it
  const bulge: number[][] = []; for (let v = 0; v < F.n; v++) {
    if (F.armW[v] + F.handW[v] + F.legW[v] > 0.3 || ear?.[v]) continue; const p = [0, 1, 2].map((j) => F.P[v * 3 + j] - H.c[j]), q = [H.X, H.Y, H.Z].map((A) => p[0] * A[0] + p[1] * A[1] + p[2] * A[2]); if (q[1] < hem + 0.002 || (q[1] < L.chin.y && Math.hypot(q[0], q[2] - L.neckZ) > L.neckR + 0.03)) continue;
    bulge.push(q);
  }
  // from the temple to the jaw, and from the back of the head to the neck, the cloth is drawn straight: it spans what the head has hollow there, so its outline is one curve.
  // (at one bearing at a time: beside the opening the points of two rows do not lie over each other)
  if (!full) {
    const K = cols * 2, T: number[][] = Array.from({ length: K }, (_, b) => at.map((row, r) => { const a = (b / K) * TAU, g = ang[r], x = ((a - g[0]) / (g[cols] - g[0])) * cols; if (x < 0 || x > cols) return 0; const c = Math.min(cols - 1, Math.floor(x)); return mix(Math.hypot(row[c][0], row[c][2]), Math.hypot(row[c + 1][0], row[c + 1][2]), x - c); }));
    const Y = at.map((row) => row[cols >> 1][1]), up: number[][] = T.map((q) => q.map(() => 0));
    // where the skin stands out between two of the cloth's points, all four round it move out with it, before the cloth is drawn straight: moved later it stood as a lump beside a dent
    for (const [x, y, z] of bulge) {
      let r = 0; while (r < Y.length - 1 && Y[r + 1] > y) r++; if (r >= Y.length - 1 || y > Y[r]) continue; const g = ((Math.atan2(x, z) + TAU) % TAU) / TAU * K, b = Math.floor(g) % K, n = (b + 1) % K, u = (y - Y[r]) / (Y[r + 1] - Y[r] || 1e-9), v = g - Math.floor(g), q = [T[b][r], T[n][r], T[b][r + 1], T[n][r + 1]]; if (!q.every(Boolean)) continue;
      const d = Math.min(0.006, Math.hypot(x, z) + lift * 0.25 - mix(mix(q[0], q[1], v), mix(q[2], q[3], v), u)); if (d > 0) for (const [c, i] of [[b, r], [n, r], [b, r + 1], [n, r + 1]]) up[c][i] = Math.max(up[c][i], d);
    }
    for (let b = 0; b < K; b++) for (let i = 0; i < Y.length; i++) T[b][i] += up[b][i];
    const floor = T.map((q) => [...q]);
    const span = (): void => { for (const q of T) {
      const top: number[] = [], own = [...q]; for (let i = 0; i < Y.length; i++) { if (!q[i]) { top.length = 0; continue; } while (top.length > 1) { const a = top[top.length - 2], b = top[top.length - 1]; if ((Y[b] - Y[a]) * (own[i] - own[a]) - (own[b] - own[a]) * (Y[i] - Y[a]) > 0) break; top.pop(); } top.push(i); }
      for (let n = 1; n < top.length; n++) for (let m = top[n - 1] + 1; m < top[n]; m++) q[m] = mix(own[m], Math.max(own[m], mix(own[top[n - 1]], own[top[n]], (Y[m] - Y[top[n - 1]]) / (Y[top[n]] - Y[top[n - 1]] || 1e-9))), 0.78);
    } };
    span();
    for (let t = 0; t < 10; t++) { const was = T.map((q) => [...q]); for (let b = 0; b < K; b++) for (let i = 1; i < Y.length - 1; i++) { const q = was[b], l = was[(b + K - 1) % K][i], n = was[(b + 1) % K][i]; if (q[i - 1] && q[i] && q[i + 1] && l && n) T[b][i] = Math.max(floor[b][i], q[i] * 0.4 + (q[i - 1] + q[i + 1] + l + n) * 0.15); } }
    span();   // (again: beside a point the skin holds out, the smoothing sank the cloth back in)
    for (let r = 0; r < at.length; r++) for (let c = 0; c <= cols; c++) {
      const x = (ang[r][c] / TAU) * K, b = Math.floor(x) % K, u = T[b][r], v = T[(b + 1) % K][r]; if (!u || !v) continue; const R = Math.hypot(at[r][c][0], at[r][c][2]), z = mix(R, Math.max(R, mix(u, v, x - Math.floor(x))), smooth(0.003, 0.02, edge[r][c])); at[r][c][0] = Math.sin(ang[r][c]) * z; at[r][c][2] = Math.cos(ang[r][c]) * z;
    }
  }
  // a light pass across the rows: a knit has no creases of its own; the opening's edge and the hem stay
  for (let t = 0; t < 2; t++) {
    const was = at.map((row) => row.map((p) => Math.hypot(p[0], p[2])));
    for (let r = 1; r < at.length - 1; r++) for (let c = 0; c <= cols; c++) {
      const w = 0.3 * smooth(0.006, 0.016, Math.min(edge[r - 1][c], edge[r][c], edge[r + 1][c])); if (!w) continue; const x = Math.max(mix(was[r][c], (was[r - 1][c] + was[r + 1][c]) / 2, w), Math.min(was[r][c], Math.hypot(skin[r][c][0], skin[r][c][2]) + lift * 0.7));
      at[r][c][0] = Math.sin(ang[r][c]) * x; at[r][c][2] = Math.cos(ang[r][c]) * x;
    }
  }
  const P: number[] = [], UV: number[] = [], J: number[] = [], W: number[] = [], C: number[] = [], I: number[] = [], N0: number[] = [], dir = (v: readonly number[]): number[] => [0, 1, 2].map((j) => H.X[j] * v[0] + H.Y[j] * v[1] + H.Z[j] * v[2]);
  // the cloth's points lie off the skin, but between them the skin bulges further than a flat triangle: such a triangle is moved out until every point of the skin is under it
  const slope = at.map((row) => { const e = row.map((p) => Math.atan2(p[1], Math.hypot(p[0], p[2]))); return [Math.min(...e) - 0.06, Math.max(...e) + 0.06]; });   // (which rows a point can lie between, by its elevation)
  const PUSH = 0.006, out3 = at.map((row) => row.map(() => 0));   // (at most so far: beside the opening only one corner of a triangle can give, and it grew into a spike)
  for (let t = 0, moved = 1; t < 8 && moved; t++) { moved = 0; for (const q of bulge) {
    const b0 = (Math.atan2(q[0], q[2]) + TAU) % TAU, y0 = q[1], len = Math.hypot(q[0], q[2]), up = y0 > 0 ? y0 / Math.hypot(len, y0) : 0, across = y0 > 0 ? len / Math.hypot(len, y0) : 1; if (len < 0.03 && y0 < 0.05) continue;
    const el = Math.atan2(y0, len); for (let r = 1; r < at.length; r++) {
      if (el > slope[r - 1][1] || el < slope[r][0]) continue; const spot = (row: number): [number, number, number, number, number] | null => { const g = ang[row], x = ((b0 - g[0]) / (g[cols] - g[0])) * cols; if (x < 0 || x > cols) return null; const c = Math.min(cols - 1, Math.floor(x)), w = x - c, A = at[row][c], B = at[row][c + 1]; return [c, mix(Math.hypot(A[0], A[2]), Math.hypot(B[0], B[2]), w), mix(A[1], B[1], w), Math.min(edge[row][c], edge[row][c + 1]), w]; };
      const a = spot(r - 1), b = spot(r); if (!a || !b) continue;
      // where the line out from the head's middle (from the neck's, under it) meets this strip of cloth, seen at the point's own bearing
      const oy = y0 > 0 ? 0 : y0, ex = b[1] - a[1], ey = b[2] - a[2], den = across * ey - up * ex; if (Math.abs(den) < 1e-9) continue; const k0 = (a[1] * ey - (a[2] - oy) * ex) / den, s = Math.abs(ey) > Math.abs(ex) ? (oy + up * k0 - a[2]) / ey : (across * k0 - a[1]) / ex; if (k0 <= 0 || s < -0.001 || s > 1.001) continue;
      const e = mix(a[3], b[3], s), in0 = y0 < L.chin.y + 0.045 ? smooth(0.0005, 0.004, e) : smooth(0.001, 0.005, e), want = lift * 0.85 * in0 - 0.003 * (1 - in0), R = (row: number, c: number): number => Math.hypot(at[row][c][0], at[row][c][2]), fold = R(r - 1, a[0]) - R(r - 1, a[0] + 1) - R(r, b[0]) + R(r, b[0] + 1);
      // (the two triangles of a cell, not the curved patch between its corners)
      const flat = s < b[4] ? s * (1 - b[4]) * fold : b[4] * (1 - s) * fold, miss = want - (k0 + flat * across - Math.hypot(len, y0 > 0 ? y0 : 0)); if (miss <= 1e-5 || miss > 0.02) continue; moved = 1;
      for (const [row, k0] of [[r - 1, a[0]], [r, b[0]]] as const) for (const c of [k0, k0 + 1]) { const m = Math.min(miss * smooth(0.0005, 0.006, edge[row][c]), PUSH - out3[row][c]), g = ang[row][c]; if (m <= 0) continue; out3[row][c] += m; at[row][c][0] += Math.sin(g) * across * m; at[row][c][2] += Math.cos(g) * across * m; at[row][c][1] += up * m; }
      break;
    }
  }
    for (let r = 0; r < at.length; r++) if (ang[r][0] < 1e-6) { const x = Math.hypot(at[r][0][0], at[r][0][2]) > Math.hypot(at[r][cols][0], at[r][cols][2]) ? at[r][0] : at[r][cols]; at[r][0] = [...x]; at[r][cols] = [...x]; }   // (the two ends of a closed row are one place)
  }
  const near: number[] = [], cell = 0.02, grid = new Map<number, number[]>(), key = (x: number, y: number, z: number): number => (Math.floor(x / cell) + 512) * 1048576 + (Math.floor(y / cell) + 512) * 1024 + Math.floor(z / cell) + 512;
  for (let v = 0; v < F.n; v++) { if (F.armW[v] + F.handW[v] + F.legW[v] > 0.3) continue; const y = [0, 1, 2].reduce((s, j) => s + (F.P[v * 3 + j] - H.c[j]) * H.Y[j], 0); if (y < L.neckBase - 0.08 || ear?.[v]) continue; near.push(v); const id = key(F.P[v * 3], F.P[v * 3 + 1], F.P[v * 3 + 2]), g = grid.get(id); if (g) g.push(v); else grid.set(id, [v]); }
  /** One point of the cloth (head frame) that moves with the skin at `on`. */
  const put = (p0: readonly number[], on: readonly number[], shade: number, u: number, v0: number): void => {
    const s = dir(on).map((q, j) => q + H.c[j]); P.push(...dir(p0).map((q, j) => q + H.c[j])); N0.push(...dir([p0[0], Math.max(p0[1], 0), p0[2]])); UV.push(u, v0);
    let pool: number[] = []; for (let x = -1; x < 2; x++) for (let y = -1; y < 2; y++) for (let z = -1; z < 2; z++) { const g = grid.get(key(s[0] + x * cell, s[1] + y * cell, s[2] + z * cell)); if (g) pool = pool.concat(g); } if (pool.length < 4) pool = near;
    const best: number[][] = []; for (const v of pool) { const d = (F.P[v * 3] - s[0]) ** 2 + (F.P[v * 3 + 1] - s[1]) ** 2 + (F.P[v * 3 + 2] - s[2]) ** 2; if (best.length === 4 && d >= best[3][0]) continue; let i = best.length; while (i && best[i - 1][0] > d) i--; best.splice(i, 0, [d, v]); best.length = Math.min(best.length, 4); }
    const sk = new Map<number, number>(); for (const [d, v] of best) for (let j = 0; j < 4; j++) sk.set(F.J[v * 4 + j], (sk.get(F.J[v * 4 + j]) ?? 0) + F.W[v * 4 + j] / (Math.sqrt(d) + 0.002));
    const top = [...sk].sort((x, y) => y[1] - x[1]).slice(0, 4), sum = top.reduce((x, q) => x + q[1], 0) || 1; for (let j = 0; j < 4; j++) { J.push(top[j]?.[0] ?? 0); W.push((top[j]?.[1] ?? 0) / sum); }
    C.push(rgb[0] * shade, rgb[1] * shade, rgb[2] * shade, 1);
  };
  /** Two triangles between a row and the one before it, `n` points a row, the last of them just put. */
  const quad = (n: number): void => { const z = P.length / 3 - 1, w = z - 1, u = z - n, q = u - 1; if (F.winding > 0) I.push(q, w, z, q, z, u); else I.push(q, z, w, q, u, z); };
  for (let r = 0; r < at.length; r++) for (let c = 0; c <= cols; c++) { put(at[r][c], skin[r][c], 0.74 + 0.26 * smooth(0, 0.005, r === at.length - 1 ? 0 : edge[r][c]), (c / cols) * 3, r / 12); if (r && c) quad(cols + 1); }
  if (full) return { P: Float32Array.from(P), N: lit(P, I, N0), UV: Float32Array.from(UV), J: Float32Array.from(J), W: Float32Array.from(W), C: Float32Array.from(C), I: Uint32Array.from(I) };
  /** How far out the hood lies at a bearing and height; 0 where it is open or ends */
  const hood = (a0: number, y: number): number => {
    const a = (a0 + TAU) % TAU; let up: number[] | null = null; for (let r = 0; r < at.length; r++) { const g = ang[r], x = ((a - g[0]) / (g[cols] - g[0])) * cols; if (x < 0 || x > cols) { up = null; continue; } const c = Math.min(cols - 1, Math.floor(x)), w = x - c, A = at[r][c], B = at[r][c + 1], q = [mix(Math.hypot(A[0], A[2]), Math.hypot(B[0], B[2]), w), mix(A[1], B[1], w)]; if (up && up[1] >= y && q[1] <= y) return mix(up[0], q[0], (up[1] - y) / (up[1] - q[1] || 1e-9)); up = q; } return 0;
  };
  const bare = (a: number, y: number): number => (y > L.ear.bottom ? level(a, y) : flat(a, y));
  { // the hem round the face: a folded edge with a line of stitches, and the cloth under it is not seen to end
    const n = phone ? 72 : 216, mid = (o0 + o1) / 2, half = (o0 - o1) / 2, w = 64 * Math.PI / 180, light = Math.max(...rgb) < 0.12, thread = light ? 1.75 : 0.6;
    const cut = phone ? [[-0.0006, -0.002], [0.0004, 0.0018], [0.0028, 0.0012], [0.0056, 0.0011], [0.0088, -0.0007]] : [[-0.0006, -0.002], [0.0002, 0.0014], [0.0018, 0.0014], [0.0044, 0.0012], [0.0053, 0.0013], [0.0062, 0.001], [0.0086, -0.0007]], seam = phone ? 3 : 4;
    const ring: { a: number; y: number; own: number; base: number }[][] = cut.map(() => []);
    for (let i = 0; i <= n; i++) {
      const f = (i / n) * TAU, a0 = w * Math.sin(f), y0 = mid + half * Math.cos(f), R0 = bare(a0, y0) || 0.08, g = [Math.sin(f) / (w * R0), Math.cos(f) / half], l = Math.hypot(...g);
      cut.forEach(([d, h], j) => {
        const a = a0 + ((g[0] / l) * d) / R0, y = y0 + (g[1] / l) * d, own = bare(a, y) || R0, base = j < 2 ? own : Math.max(hood(a, y), own + 0.0024 * smooth(0, 0.004, d)), x = base + h;
        ring[j].push({ a, y, own, base: x });
      });
    }
    // (even along its length: at the corner of the jaw the skin under it steps in, and its outline was ragged from behind)
    for (const q of ring) for (let t = 0; t < (phone ? 3 : 14); t++) { const was = q.map((p) => p.base); for (let i = 0; i < n; i++) q[i].base = Math.max(was[i] - 0.0012, was[i] * 0.5 + (was[(i + n - 1) % n] + was[i + 1]) * 0.25); q[n].base = q[0].base; }
    for (let i = 0; i <= n; i++) cut.forEach((_, j) => { const { a, y, own, base: x } = ring[j][i]; put([Math.sin(a) * x, y, Math.cos(a) * x], [Math.sin(a) * own, y, Math.cos(a) * own], j < 2 ? 0.7 : j === seam ? (phone ? 0.72 : i % 3 ? thread : 0.7) : j > seam ? 0.78 : 1, i / 24, j / 8); if (i && j) quad(cut.length); });
  }
  { // round the neck it lies loose, in soft folds that hang a little under the chin and at the nape
    const n = phone ? 32 : 72, m = phone ? 14 : 26, prev: number[][] = [], on: number[][] = [], tall = Array.from({ length: n + 1 }, (_, c) => { const q = 0.5 + 0.5 * Math.cos((c / n) * TAU); return [mix(L.nape - 0.012, L.chin.y - 0.012, q), mix(L.neckBase + 0.006, L.neckBase - 0.042, q * q)]; });
    const y = (r: number, c: number): number => mix(tall[c][0], tall[c][1], r / m);
    for (let r = 0; r <= m; r++) {
      const own = tall.map((_, c) => under((c / n) * TAU, y(r, c)) || prev[r - 1]?.[c] || 0.05), span = own.map((x, c) => { const b = prev[r - 1]?.[c], dy = r ? y(r - 1, c) - y(r, c) : 0; return Math.max(hood((c / n) * TAU, y(r, c)), b ? Math.min(Math.max(x + 0.002, b - 0.8 * dy), b + 0.7 * dy) : x + 0.002); });   // (where the shoulder comes out it goes in under it: it never lies out on it, or an arm raised pushed it through the jersey)
      on.push(own); prev.push(tight(span.map((x, c) => [Math.sin((c / n) * TAU) * x, Math.cos((c / n) * TAU) * x]), span.map((_, c) => (c / n) * TAU)));
    }
    for (let t = 0; t < 3; t++) { const was = prev.map((row) => [...row]); for (let r = 1; r < m; r++) for (let c = 0; c <= n; c++) prev[r][c] = was[r][c] * 0.5 + (was[r - 1][c] + was[r + 1][c]) * 0.25; }
    for (let r = 2; r < m; r++) for (let c = 0; c <= n; c++) prev[r][c] = Math.max(prev[r][c], hood((c / n) * TAU, y(r, c)) + 0.0004);   // (over the hood's own end, which came through where it smoothed in)
    for (let r = 0; r <= m; r++) for (let c = 0; c <= n; c++) {
      const a = (c / n) * TAU, v = r / m, q = Math.cos(a), sag = 2.7 * v + 0.42 * q * q * q + 0.1 * Math.sin(2 * a + 0.8), wave = (0.5 + 0.5 * Math.sin(TAU * sag)) ** 1.4, body = Math.sin(Math.PI * Math.min(1, v * 1.02)) ** 0.6, h = mix(-0.0014, 0.0022 + (0.0018 + (q > 0 ? 0.0032 : 0.0014) * q * q) * wave, body) - 0.012 * smooth(0.86, 1, v), x = prev[r][c] + h;
      put([Math.sin(a) * x, y(r, c), Math.cos(a) * x], [Math.sin(a) * on[r][c], y(r, c), Math.cos(a) * on[r][c]], mix(1, 0.62 + 0.38 * wave, body), (c / n) * 3, r / 12); if (r && c) quad(n + 1);
    }
  }
  return { P: Float32Array.from(P), N: lit(P, I, N0), UV: Float32Array.from(UV), J: Float32Array.from(J), W: Float32Array.from(W), C: Float32Array.from(C), I: Uint32Array.from(I) };
}
/** The distance of a cloth drawn tight round a row of points (x, z seen from above, in the order of their bearings `a`), at each of the bearings. */
function tight(p: readonly number[][], a: readonly number[]): number[] {
  const order = p.map((_, i) => i).sort((i, j) => p[i][0] - p[j][0] || p[i][1] - p[j][1]), turn = (o: number, u: number, v: number): number => (p[u][0] - p[o][0]) * (p[v][1] - p[o][1]) - (p[u][1] - p[o][1]) * (p[v][0] - p[o][0]);
  const half = (list: number[]): number[] => { const h: number[] = []; for (const i of list) { while (h.length > 1 && turn(h[h.length - 2], h[h.length - 1], i) <= 0) h.pop(); h.push(i); } h.pop(); return h; }, hull = [...half(order), ...half([...order].reverse())];
  return a.map((x, i) => { const d = [Math.sin(x), Math.cos(x)]; let R = Math.hypot(...p[i]); for (let e = 0; e < hull.length; e++) { const u = p[hull[e]], v = p[hull[(e + 1) % hull.length]], ex = v[0] - u[0], ez = v[1] - u[1], den = d[0] * ez - d[1] * ex; if (Math.abs(den) < 1e-9) continue; const t = (u[0] * ez - u[1] * ex) / den, s = Math.abs(ex) > Math.abs(ez) ? (d[0] * t - u[0]) / ex : (d[1] * t - u[1]) / ez; if (t > 0 && s >= -1e-6 && s <= 1.000001) R = Math.max(R, t); } return R; });
}
/** Two worn pieces as one mesh. */
export function both(a: Worn | null, b: Worn | null): Worn | null {
  if (!a || !b) return a ?? b; const at = a.P.length / 3, cat = (x: Float32Array, y: Float32Array): Float32Array => { const o = new Float32Array(x.length + y.length); o.set(x); o.set(y, x.length); return o; }, I = new Uint32Array(a.I.length + b.I.length); I.set(a.I); b.I.forEach((v, i) => { I[a.I.length + i] = v + at; });
  return { P: cat(a.P, b.P), N: cat(a.N, b.N), UV: cat(a.UV, b.UV), J: cat(a.J, b.J), W: cat(a.W, b.W), C: cat(a.C, b.C), I };
}
/** What a chain hangs over: a garment's rest places, its triangles, its joints and weights. */
export type Over = Parameters<typeof lieOf>[0][number];
function hungOver(F: ClothBodyField, H: HeadField, rings: number, over: readonly Over[]): { P: number[][]; J: number[]; W: number[] } {
  const L = H.L, n = F.bones.length; let r = 0; for (let i = 0; i < 24; i++) r += sampleClear(H.clear, (i / 12 - 1) * Math.PI, L.neckBase + 0.035) / 24;
  const k = { c: H.c, X: H.X, Y: H.Y, Z: H.Z, base: L.neckBase, r: Math.min(r, L.neckR * 1.25), z: L.neckZ };
  return linksOf(hang(lieOf([{ P: F.P, I: F.ind, J: F.J, W: F.W }, ...over], k), k, n), rings, n);
}
/** Pure: a chain lying round the neck: high behind, on the collarbones in front, its links a rope of beads. */
export function chainOf(F: ClothBodyField, H: HeadField, phone: boolean, over: readonly Over[] = []): Worn {
  const L = H.L, rings = phone ? 96 : 200, sides = phone ? 4 : 6, r = over.length ? CHAIN_THICK : 0.0021, line: number[][] = [], y = (a: number): number => mix(L.neckBase + 0.012, L.neckBase - 0.03, 0.5 + 0.5 * Math.cos(a));
  const raw = (i: number): number[] => { const a = (i / rings) * Math.PI * 2, h = y(a), R = Math.min(0.13, sampleClear(H.clear, a > Math.PI ? a - 2 * Math.PI : a, h)) + r + 0.0016; return [Math.sin(a) * R, h, Math.cos(a) * R]; };
  for (let i = 0; i < rings; i++) { const s = [0, 0, 0]; for (let k = -4; k <= 4; k++) { const q = raw((i + k + rings) % rings); for (let j = 0; j < 3; j++) s[j] += q[j] / 9; } line.push(s); }
  // (over a shirt it hangs on the shirt: finishedChain.ts)
  const hung = over.length ? hungOver(F, H, rings, over) : null; if (hung) hung.P.forEach((q, i) => { const d = [0, 1, 2].map((j) => q[j] - H.c[j]); line[i] = [H.X, H.Y, H.Z].map((e) => d[0] * e[0] + d[1] * e[1] + d[2] * e[2]); });
  const world = (q: readonly number[], c: boolean): number[] => [0, 1, 2].map((j) => (c ? H.c[j] : 0) + H.X[j] * q[0] + H.Y[j] * q[1] + H.Z[j] * q[2]), P: number[] = [], N: number[] = [], UV: number[] = [], J: number[] = [], W: number[] = [], C: number[] = [], I: number[] = [];
  const near: number[] = []; for (let v = 0; v < F.n; v++) { if (F.armW[v] + F.handW[v] + F.legW[v] > 0.3) continue; const dy = [0, 1, 2].reduce((a, j) => a + (F.P[v * 3 + j] - H.c[j]) * H.Y[j], 0); if (Math.abs(dy - L.neckBase) < 0.07) near.push(v); }
  for (let i = 0; i < rings; i++) {
    const a = line[(i + rings - 1) % rings], b = line[(i + 1) % rings], T = [0, 1, 2].map((j) => b[j] - a[j]), tl = Math.hypot(...T) || 1, t = T.map((q) => q / tl), o = [line[i][0], 0.4 * Math.hypot(line[i][0], line[i][2]), line[i][2]], dt = o[0] * t[0] + o[1] * t[1] + o[2] * t[2], n = o.map((q, j) => q - t[j] * dt), nl = Math.hypot(...n) || 1, u = n.map((q) => q / nl), v = [t[1] * u[2] - t[2] * u[1], t[2] * u[0] - t[0] * u[2], t[0] * u[1] - t[1] * u[0]], R = r * (i % 2 ? 1.12 : 0.62), c = world(line[i], true);
    const best = [-1, -1, -1], bd = [9, 9, 9]; if (!hung) for (const q of near) { const d = (F.P[q * 3] - c[0]) ** 2 + (F.P[q * 3 + 1] - c[1]) ** 2 + (F.P[q * 3 + 2] - c[2]) ** 2; for (let k = 0; k < 3; k++) if (d < bd[k]) { bd.splice(k, 0, d); best.splice(k, 0, q); bd.pop(); best.pop(); break; } }
    const sk = new Map<number, number>(); for (const q of best) if (q >= 0) for (let k = 0; k < 4; k++) sk.set(F.J[q * 4 + k], (sk.get(F.J[q * 4 + k]) ?? 0) + F.W[q * 4 + k]); const top = hung ? [0, 1, 2, 3].map((k) => [hung.J[i * 4 + k], hung.W[i * 4 + k]]) : [...sk].sort((x, z) => z[1] - x[1]).slice(0, 4), sum = top.reduce((x, q) => x + q[1], 0) || 1;
    for (let s = 0; s < sides; s++) { const ph = (s / sides) * Math.PI * 2, d = [0, 1, 2].map((j) => u[j] * Math.cos(ph) + v[j] * Math.sin(ph)), p = world(line[i].map((q, j) => q + d[j] * R), true), m = world(d, false); P.push(...p); N.push(...m); UV.push(i / rings, s / sides); C.push(1, 1, 1, 1); for (let k = 0; k < 4; k++) { J.push(top[k]?.[0] ?? 0); W.push((top[k]?.[1] ?? 0) / sum); } }
    for (let s = 0; s < sides; s++) { const p = i * sides + s, q = i * sides + ((s + 1) % sides), i2 = ((i + 1) % rings) * sides; const A = [p, q, i2 + ((s + 1) % sides), p, i2 + ((s + 1) % sides), i2 + s]; if (F.winding > 0) I.push(...A); else for (let k = 0; k < 6; k += 3) I.push(A[k], A[k + 2], A[k + 1]); }
  }
  return { P: Float32Array.from(P), N: Float32Array.from(N), UV: Float32Array.from(UV), J: Float32Array.from(J), W: Float32Array.from(W), C: Float32Array.from(C), I: Uint32Array.from(I) };
}

const sets = new WeakMap<TransformNode, { sig: string; dispose(): void }>();
/** The accessories on a finished body: `ref` is its one skin, `shaped` a throwaway copy of it with the face the player made (a band goes round that brow). The same set twice is nothing done. */
export function wearOnSkin(root: TransformNode, ref: Mesh, items: readonly AccessoryId[], accentHex: string, phone: boolean, scene: Scene, side: Side = 'Right', shaped?: { key: string; make(): Mesh }, scarf: { hex: string; /** 1 = this vertex is under a garment */ under: ArrayLike<number> | null; /** 1 = an ear, taken off under the hood */ ear?: ArrayLike<number> | null; key: string } | null = null, on: { /** what a chain hangs over */ over: readonly Mesh[]; /** 1 = this vertex is skin that shows: pieces are cut from nothing else (a phone's sleeve stands in for the arm under it, and the arm sleeve was cut from the shirt too) */ bare: ArrayLike<number>; /** the arm sleeve's own colour */ sleeve?: string; /** the hair a headband goes round */ hair?: readonly Mesh[] } | null = null): Mesh[] {
  const accent = /^#[0-9a-f]{6}$/i.test(accentHex) ? accentHex.toUpperCase() : '#FFD700', sig = `${[...items].sort().join()}|${accent}|${side}|${shaped?.key ?? ''}|${scarf ? scarf.hex + scarf.key : ''}${on ? on.over.map((m) => `|${m.uniqueId}`).join('') + (on.sleeve ?? '') + (on.hair ?? []).map((m) => `|${m.uniqueId}`).join('') : ''}`, had = sets.get(root); if (had?.sig === sig) return [];
  had?.dispose(); sets.delete(root); if (!(items.length || scarf) || !ref.skeleton) return [];
  const fit = shaped?.make() ?? ref, F = clothFieldOf(fit), own = F ? headFieldOf(fit) : null, was = own && fit !== ref ? headFieldOf(ref) : null, H = own && was ? { ...own, plain: { H: was, at: (p: [number, number, number]) => p } } : own; if (fit !== ref) fit.dispose();   // (the plain head: where the ear's top is, earTop)
  if (!F) return [];
  const joints: Record<string, [number, number, number]> = {}; for (const b of ref.skeleton.bones) { const t = absRest(b).getTranslation(); joints[bareBoneName(b.name)] = [t.x, t.y, t.z]; }
  const a = Color3.FromHexString(accent).toLinearSpace(), rgb = (k: number, lift = 0): RGB => [a.r * k + lift, a.g * k + lift, a.b * k + lift], made: Mesh[] = [], mats: PBRMaterial[] = [];
  const add = (g: Worn, name: string, mat: PBRMaterial): void => {
    const m = new Mesh(`${name}_${root.uniqueId}`, scene), vd = new VertexData(), { scale, offset } = F.local; vd.positions = g.P.map((q, i) => (q - offset[i % 3]) / scale); vd.normals = g.N; vd.uvs = g.UV; vd.indices = g.I; vd.matricesIndices = g.J; vd.matricesWeights = g.W; vd.applyToMesh(m, false);
    m.setVerticesData(VertexBuffer.ColorKind, g.C, false, 4); m.useVertexColors = true; m.hasVertexAlpha = false; m.skeleton = ref.skeleton; m.numBoneInfluencers = 4; m.sideOrientation = ref.sideOrientation; m.parent = ref.parent; m.position.copyFrom(ref.position); m.rotationQuaternion = ref.rotationQuaternion?.clone() ?? null; m.rotation.copyFrom(ref.rotation); m.scaling.copyFrom(ref.scaling);
    m.isPickable = false; m.receiveShadows = true; m.material = mat; m.metadata = { felFinishedAcc: true, felNoShapeCache: true, felNoInk: true }; m.renderOutline = false; const bi = ref.getBoundingInfo(); m.setBoundingInfo(new BoundingInfo(bi.minimum.clone(), bi.maximum.clone(), m.computeWorldMatrix(true))); made.push(m);
  };
  const c = scarf ? Color3.FromHexString(scarf.hex).toLinearSpace() : null, knit: RGB = c ? [c.r, c.g, c.b] : [0, 0, 0];
  const band = on && H ? items.find((q) => q === 'headband' || q === 'wideband') : undefined, flat = items.filter((q) => q !== band), cuts = cutsOf(F, H, joints, scarf ? [...flat, 'scarf'] : flat, side, scarf?.under, on ? 1.66 : undefined);   // (an opponent's leg sleeve stops short of his sock: run into it, its end was torn by the sock's coarse edge on a phone)
  if (on) for (const q of cuts) for (let v = 0; v < F.n; v++) if (!on.bare[v]) q.f[v] = 1;
  const meshOf = (g: Mesh): { P: ArrayLike<number>; I: ArrayLike<number>; J: ArrayLike<number>; W: ArrayLike<number> }[] => { const q = restSkin(g), I = g.getIndices(); return q && I ? [{ P: q.P, I, J: q.J, W: q.W }] : []; };
  const ring = band ? ringOf(H!, rgb(1), phone, (on!.hair ?? []).flatMap((m) => meshOf(m).map((q) => ({ ...q, loose: !!(m.metadata as { felHairSway?: boolean } | null)?.felHairSway }))), band === 'wideband', F.winding) : null;
  const cut = both(both(ring, clothOf(F, cuts, { accent: rgb(1), dark: rgb(0.12, 0.004), white: [0.78, 0.78, 0.75], scarf: knit, sleeve: on?.sleeve ? (Color3.FromHexString(on.sleeve).toLinearSpace().asArray() as unknown as RGB) : rgb(0.12, 0.004) })), scarf && H ? hoodOf(F, H, knit, phone, scarf.ear) : null);
  // (dull: the low sun drew small bright spots on it that read as skin. The hood has no weave: its rows run together at the crown, and the ribs drew stripes over the brow)
  if (cut) { const m = new PBRMaterial(`acc_cloth_${root.uniqueId}`, scene); m.metallic = 0; applyFabric(m, 'sock', { weave: !scarf }); m.specularIntensity = 0; if (scarf) m.sheen.isEnabled = false; m.albedoColor = Color3.White(); mats.push(m); add(cut, 'Acc_cloth', m); }
  if (items.includes('chain') && H) { const m = new PBRMaterial(`acc_chain_${root.uniqueId}`, scene); m.metallic = 1; m.roughness = 0.28; m.albedoColor = new Color3(0.83, 0.61, 0.23); mats.push(m); add(chainOf(F, H, phone, (on?.over ?? []).flatMap(meshOf)), 'Acc_chain', m); }
  const dispose = (): void => { for (const m of made) if (!m.isDisposed()) m.dispose(false, false); for (const m of mats) m.dispose(false, false); }; sets.set(root, { sig, dispose }); root.onDisposeObservable.addOnce(() => { if (sets.get(root)?.sig === sig) { dispose(); sets.delete(root); } });
  return made;
}
