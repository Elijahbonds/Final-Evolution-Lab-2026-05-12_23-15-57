// kitShoe (lane/closet-clothes, 2026-12-29): the kit's shoe, mended. The low shoe every kit body and rival wears (Kit_shoes_shoes_evo, _flight) is a plain grid: 20 columns round the
// foot by eight rows from the sole to the collar, three rows of sole, a tongue and four laces. The pass that fitted it to the body pushed single corners of its inner side up to 7 cm
// towards the other foot, so the toe is crumpled and the shoe is 19 cm wide, on every body and every distance copy of it (~400 files). It hid while the shoe stood in the court.
// Every corner still says where on the grid it is: its UV. So the shoe is put back row by row as a body is dressed: the same rows, columns, length, height, outer side, UVs and colours;
// only the corners' places, their normals and how they share the foot, the toes and the shin are new. The files are not touched, and the locked modes never come here.
import { Matrix, Mesh, Vector3, VertexBuffer, VertexData } from '@babylonjs/core';
import type { AbstractMesh } from '@babylonjs/core';
import { feel } from '@/lib/feel-panel/feel';
import { findBone } from '../anim/boneLookup';
import { isLockedMode, sceneModeId } from '../scene/lookPolicy';
import { urlLook } from '../scene/QualityTier';

/** art.kitShoe: 1 = the mended shoe; 0 = the file's own. On since 2026-12-29, a repair. */
export const KIT_SHOE = 1;
export const kitShoeOn = (): boolean => (urlLook('art.kitShoe') ?? feel('art.kitShoe', KIT_SHOE)) >= 0.5;
/** Locked by the owner, picture for picture: the Dunk Contest and the Dunk Duel, and what scene/lookPolicy.ts locks (Karate Endless, the Physics Arena). They keep the file's own shoe. */
export const oldShoeMode = (id: string | null): boolean => id === 'dunk' || id === 'dunkduel' || isLockedMode(id);

const mix = (a: number, b: number, t: number): number => a + (b - a) * t, ease = (a: number, b: number, x: number): number => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** The upper's rows from the sole to the collar, metres on the male kit body: x from the ankle outwards, y from the shoe's lowest point, z along the foot from the ankle. */
const FRONT = [0.176, 0.1755, 0.166, 0.146, 0.123, 0.101, 0.080, 0.061, 0.046], BACK = [-0.088, -0.090, -0.090, -0.089, -0.088, -0.086, -0.084, -0.082, -0.081];
const HIGH = { front: [0.028, 0.043, 0.058, 0.070, 0.080, 0.090, 0.101, 0.114, 0.127], side: [0.028, 0.041, 0.054, 0.061, 0.071, 0.082, 0.094, 0.107, 0.119], back: [0.028, 0.041, 0.055, 0.066, 0.079, 0.092, 0.106, 0.121, 0.135] };
const WIDE = [1, 1.02, 1.01, 0.98, 0.95, 0.92, 0.9, 0.9, 0.92], SHIN = [0, 0, 0.01, 0.04, 0.08, 0.13, 0.19, 0.25, 0.31];   // the collar gives with the shin, its front half as much: a leaning shin folded it there
/** The whole shoe on that body: outer edge from the ankle, height, its ends along the foot. */
export const SHOE = { out: 0.062, high: 0.150, back: -0.092, front: 0.184 };
export interface ShoePoint { p: [number, number, number]; toe: number; shin: number }
/** How far the inner side of the shoe stands from the ankle, at the heel and at the ball of the foot, on the male kit body's scale. */
export interface ShoeFit { heel: number; ball: number }
export const FIT: ShoeFit = { heel: 0.038, ball: 0.056 };
/** Half the last's width and its middle at `z`: a round heel, widest at the ball of the foot. */
const last = (z: number, f: ShoeFit): { half: number; mid: number } => { const t = ease(-0.05, 0.09, z), inner = mix(f.heel, f.ball, t), outer = mix(0.036, 0.045, t); return { half: (inner + outer) / 2, mid: (outer - inner) / 2 }; };
const ring = (u: number, front: number, back: number, k: number, f: ShoeFit): [number, number] => {
  const a = u * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), mid = (front + back) / 2, z = mid + Math.sign(s) * Math.abs(s) ** 0.86 * (front - back) / 2, w = last(z, f); return [w.mid + Math.sign(c) * Math.abs(c) ** (c < 0 && s < 0 ? 0.42 : 0.66) * w.half * k, z]; };   // (a heel bone sits towards the inner side: that corner is fuller)
const row = (v: number): { i: number; t: number } => { const q = Math.min(8, Math.max(0, v / 0.0775)), i = Math.min(7, Math.floor(q)); return { i, t: q - i }; }, at = (a: readonly number[], r: { i: number; t: number }): number => mix(a[r.i], a[r.i + 1], r.t);
const upper = (u: number, v: number, f: ShoeFit): ShoePoint => { const r = row(v), [x, z] = ring(u, at(FRONT, r), at(BACK, r), at(WIDE, r), f), s = Math.sin(u * Math.PI * 2), y = mix(at(HIGH.side, r), at(s > 0 ? HIGH.front : HIGH.back, r), s * s); return { p: [x, y, z], toe: ease(0.075, 0.135, z), shin: at(SHIN, r) * (s > 0 ? 1 - 0.5 * s * s : 1) }; };
export type ShoePart = 'upper' | 'sole' | 'tread' | 'tongue' | 'lace' | 'bow';
/** Pure: the part each corner is of. The shoe is made of pieces that share no corner, and each piece says what it is by the stretch of the sheet it covers. `n`: which lace from the toe (0-3), which
 *  half of the bow (0, 1); `tread`: the middle of the sole's underside. */
export function shoeParts(I: ArrayLike<number>, uv: ArrayLike<number>): { part: ShoePart; n: number }[] {
  const c = uv.length / 2, up = Array.from({ length: c }, (_, v) => v), root = (v: number): number => { while (up[v] !== v) v = up[v] = up[up[v]]; return v; };
  for (let t = 0; t + 2 < I.length; t += 3) { up[root(I[t + 1])] = root(I[t]); up[root(I[t + 2])] = root(I[t]); }
  const piece = new Map<number, number[]>(); for (let v = 0; v < c; v++) { const k = root(v), q = piece.get(k); if (q) q.push(v); else piece.set(k, [v]); }
  const out: { part: ShoePart; n: number }[] = Array.from({ length: c }, () => ({ part: 'upper', n: 0 })), byRim = new Uint8Array(c); let bows = 0;
  for (let t = 0; t + 2 < I.length; t += 3) { const f = [I[t], I[t + 1], I[t + 2]]; if (f.some((v) => uv[v * 2 + 1] > 0.7)) for (const v of f) byRim[v] = 1; }
  for (const q of piece.values()) {
    const V = q.map((v) => uv[v * 2 + 1]), lo = Math.min(...V), hi = Math.max(...V), wide = Math.max(...q.map((v) => uv[v * 2])); if (hi < 0.7) continue;
    const part: ShoePart = lo < 0.7 ? 'sole' : wide < 0.31 ? 'tongue' : hi - lo > 0.1 ? 'bow' : 'lace', n = part === 'lace' ? Math.min(3, Math.max(0, Math.round((lo - 0.84) / 0.04))) : part === 'bow' ? bows++ % 2 : 0;
    for (const v of q) out[v] = { part: part === 'sole' && !byRim[v] ? 'tread' : part, n };
  }
  return out;
}
/** Pure: where the corner at (u, v) of a part belongs. `right`: both shoes' columns start on the same side of the court and run the same way round, so the right one's are its mirror's read
 *  backwards (else it is inside out). */
export function shoePoint(part: ShoePart, u: number, v: number, n = 0, right = false, fit = FIT): ShoePoint {
  if (part === 'upper') return upper(right ? (1.5 - u) % 1 : u, v, fit);
  if (part === 'tread') return { p: [-0.005, 0.002, 0.045], toe: 0, shin: 0 };
  if (part === 'sole') {   // from the underside's edge up its wall and in under the upper, so no gap shows between them
    const k = v < 0.67 ? 0 : v < 0.78 ? 1 : 2, [x, z] = ring(right ? (1.5 - u) % 1 : u, [0.178, 0.184, 0.171][k], [-0.088, -0.092, -0.086][k], [1.05, 1.12, 0.97][k], fit);
    return { p: [x, [0, 0.021, 0.041][k] + (k ? 0 : 0.004) * ease(0.11, 0.17, z), z], toe: ease(0.075, 0.135, z), shin: 0 };
  }
  if (part === 'tongue') { const t = (v - 0.84) / 0.16, x = (right ? 0.3 - u : u) / 0.15 - 1; return { p: [-0.005 - x * mix(0.021, 0.024, t), mix(0.112, 0.139, t) - 0.004 * x * x, mix(0.047, 0.041, t) - 0.010 * x * x], toe: 0, shin: mix(0.15, 0.2, t) }; }
  const far = u > 0.6 ? 1 : -1, across = right ? -1 : 1;
  if (part === 'bow') { const end = far > 0, top = (v > 0.92) === (n === 1); return { p: [-0.005 + (end ? 0.021 * across * (n ? 1 : -1) : 0), end ? (top ? 0.111 : 0.101) : 0.107, end ? 0.0665 : 0.071], toe: 0, shin: 0.1 }; }
  const c = upper(0.25, 0.0775 * (4 + n * 0.95 + (v - (0.84 + 0.04 * n) > 0.02 ? 0.35 : -0.35)), fit); return { p: [-0.005 + 0.021 * far * across, c.p[1] + 0.0015, c.p[2] - 0.001], toe: c.toe, shin: c.shin };   // a lace: a bar across the front, on it
}
export interface ShoeBody { fit: ShoeFit; side: 1 | -1; ankle: readonly number[]; floor: number; k: readonly [number, number, number]; back: number }
/** Pure: how the shoe on this body is measured against the male kit's: the file's own unit, the foot's length and its outer side. `P`: one foot's corners at the bind pose, `unit`: metres in one of its units. */
export function measureShoe(P: ArrayLike<number>, of: readonly number[], ankle: readonly number[], side: 1 | -1): ShoeBody {
  let lo = Infinity, hi = -Infinity, b = Infinity, f = -Infinity, out = 0; for (const v of of) { const x = (P[v * 3] - ankle[0]) * side, y = P[v * 3 + 1], z = P[v * 3 + 2] - ankle[2]; lo = Math.min(lo, y); hi = Math.max(hi, y); b = Math.min(b, z); f = Math.max(f, z); out = Math.max(out, x); }
  return { fit: FIT, side, ankle, floor: lo, back: b, k: [out / SHOE.out, (hi - lo) / SHOE.high, (f - b) / (SHOE.front - SHOE.back)] };
}
/** Pure: the shoe's inner side for the foot in it: 5 mm clear of the widest the skin is there, and never narrower than FIT. The feet of the bodies differ by more than a centimetre. */
export function fitFoot(b: ShoeBody, skin: ArrayLike<number>): ShoeFit {
  let heel = 0, ball = 0; for (let v = 0; v < skin.length; v += 3) {
    const x = (skin[v] - b.ankle[0]) * b.side / b.k[0], y = (skin[v + 1] - b.floor) / b.k[1]; if (y < 0.03 || y > 0.1 || x > 0 || x < -0.075) continue; const z = (skin[v + 2] - b.ankle[2] - b.back) / b.k[2] + SHOE.back;
    if (z > -0.075 && z < 0.02) heel = Math.max(heel, -x); else if (z > 0.06 && z < 0.14) ball = Math.max(ball, -x); }
  return { heel: Math.max(FIT.heel, heel + 0.005), ball: Math.max(FIT.ball, ball + 0.005) };
}
/** Pure: a point of the pattern on this body, in the file's own units. */
export function onBody(b: ShoeBody, p: readonly [number, number, number]): [number, number, number] { return [b.ankle[0] + b.side * p[0] * b.k[0], b.floor + p[1] * b.k[1], b.ankle[2] + b.back + (p[2] - SHOE.back) * b.k[2]]; }
/** The sock's three rings, metres on the male kit body: height from the shoe's lowest point, half its width, its front and back from the ankle, how much of it is the shin's. Its top
 *  stands 15 mm over the back of the collar (22 mm higher than the file's), so the skin always ends inside it. */
const SOCK = [{ y: 0.072, w: 0.029, f: 0.055, b: -0.074, shin: 0.2 }, { y: 0.108, w: 0.0335, f: 0.036, b: -0.074, shin: 0.55 }, { y: 0.150, w: 0.0345, f: 0.029, b: -0.073, shin: 0.95 }], SOCK_X = 0.0015;
/** Pure: a corner of the sock on ring `y` (0 low to 2 top) at `turn` round the leg (0 = the outer side, .25 the front), and the shin's share of it. `room`: room for a far copy, whose few corners cut across the leg. */
export function sockPoint(y: number, turn: number, room = 0): ShoePoint {
  const i = Math.min(1, Math.max(0, Math.floor(y))), t = Math.min(1, Math.max(0, y - i)), a = SOCK[i], b = SOCK[i + 1], q = (k: keyof typeof a): number => mix(a[k], b[k], t), c = Math.cos(turn * Math.PI * 2), z = Math.sin(turn * Math.PI * 2);
  return { p: [SOCK_X + Math.sign(c) * Math.abs(c) ** 0.8 * (q('w') + room), q('y'), (q('f') + q('b')) / 2 + Math.sign(z) * Math.abs(z) ** 0.86 * ((q('f') - q('b')) / 2 + room)], toe: 0, shin: q('shin') };
}
/** Pure: the full sock's corners by number, 0-65, or null for a far copy. It is two tubes of three rings by eleven corners, in order, both going round the same way; the loader hands them over
 *  as they are or one by one along the 80 faces. Believed only if the corners it calls one are in one place. */
export function sockCorners(P: ArrayLike<number>): number[] | null {
  const n = P.length / 3; if (n === 66) return Array.from({ length: 66 }, (_, v) => v); if (n !== 240) return null; const out: number[] = [];
  for (const foot of [0, 33]) for (const ring of [0, 11]) for (let c = 0; c < 10; c++) { const a = foot + ring + c; out.push(a, a + 11, a + 1, a + 1, a + 11, a + 12); }
  const first = new Map<number, number>(); return out.every((q, v) => { const f = first.get(q); if (f === undefined) { first.set(q, v); return true; } return Math.hypot(P[v * 3] - P[f * 3], P[v * 3 + 1] - P[f * 3 + 1], P[v * 3 + 2] - P[f * 3 + 2]) < 1e-3 * (Math.abs(P[f * 3]) + Math.abs(P[f * 3 + 1]) + 1e-6); }) ? out : null;
}
/** Pure: ring and turn of a corner of the full sock, and (`sockNear`) of a far copy's, by where it is. */
export const sockAt = (corner: number, side: 1 | -1): { y: number; turn: number } => { const k = (corner % 11) / 10; return { y: Math.floor((corner % 33) / 11), turn: side > 0 ? k : 0.5 - k }; };
const sockNear = (x: number, y: number, z: number): { y: number; turn: number } => { const h = y <= SOCK[1].y ? (y - SOCK[0].y) / (SOCK[1].y - SOCK[0].y) : 1 + (y - SOCK[1].y) / (0.128 - SOCK[1].y); return { y: Math.min(2, Math.max(0, h)), turn: Math.atan2(z + 0.02, x) / (Math.PI * 2) }; };

const mended = new WeakSet<AbstractMesh>();
const slotOf = (m: Mesh, name: string): { i: number; at: Vector3 } | null => { const b = findBone(m.skeleton!, name); if (!b) return null; return { i: (b as unknown as { _index: number | null })._index ?? m.skeleton!.bones.indexOf(b), at: Matrix.Invert(b.getAbsoluteInverseBindMatrix()).getTranslation() }; };
/** The body's skin in the shoe's own space at the bind pose: on some files the two have a skeleton each, in units of their own. */
function skinIn(shoe: Mesh, body: AbstractMesh): Float32Array | null {
  const P = body.getVerticesData(VertexBuffer.PositionKind), a = body.skeleton && findBone(body.skeleton, 'LeftFoot'), b = findBone(shoe.skeleton!, 'LeftFoot'); if (!P || !a || !b) return null;
  const m = a.getAbsoluteInverseBindMatrix().multiply(Matrix.Invert(b.getAbsoluteInverseBindMatrix())), out = new Float32Array(P.length), q = new Vector3(); for (let v = 0; v < P.length; v += 3) { Vector3.TransformCoordinatesFromFloatsToRef(P[v], P[v + 1], P[v + 2], m, q); out[v] = q.x; out[v + 1] = q.y; out[v + 2] = q.z; } return out;
}
/** Mend one shoe and its sock on a body that was just dressed. Returns whether it did; anything it does not know (a pack's shoe, a finished body's) is left alone. */
export function mendKitShoe(shoe: AbstractMesh, sock: AbstractMesh | undefined, body?: AbstractMesh): boolean {
  if (!kitShoeOn() || !(shoe instanceof Mesh) || oldShoeMode(sceneModeId(shoe.getScene())) || !shoe.skeleton || mended.has(shoe) || !/^Kit_shoes_shoes_(evo|flight)/.test(shoe.name.replace(/^.*?(?=Kit_)/, ''))) return false;
  const P = shoe.getVerticesData(VertexBuffer.PositionKind), uv = shoe.getVerticesData(VertexBuffer.UVKind), I = shoe.getIndices(), mi = shoe.getVerticesData(VertexBuffer.MatricesIndicesKind), mw = shoe.getVerticesData(VertexBuffer.MatricesWeightsKind), N0 = shoe.getVerticesData(VertexBuffer.NormalKind); if (!P || !uv || !I || !mi || !mw) return false;
  const j = (['Left', 'Right'] as const).map((s) => ({ foot: slotOf(shoe, `${s}Foot`), toe: slotOf(shoe, `${s}ToeBase`), shin: slotOf(shoe, `${s}Leg`) })); if (j.some((q) => !q.foot || !q.toe || !q.shin)) return false;
  const sideAt = (idx: ArrayLike<number>, w: ArrayLike<number>, v: number): number => { let l = 0; for (let k = 0; k < 4; k++) if (idx[v * 4 + k] === j[0].foot!.i || idx[v * 4 + k] === j[0].toe!.i || idx[v * 4 + k] === j[0].shin!.i) l += w[v * 4 + k]; return l > 0.5 ? 0 : 1; };
  const n = P.length / 3, sides = Array.from({ length: n }, (_, v) => sideAt(mi, mw, v)), bodies = [0, 1].map((s) => { const a = j[s].foot!.at, o = j[1 - s].foot!.at; return measureShoe(P, sides.flatMap((q, v) => (q === s ? [v] : [])), a.asArray(), a.x > o.x ? 1 : -1); });
  if (bodies.some((b) => !b.k.every((q) => q > 0 && Number.isFinite(q)))) return false;
  const skin = body && skinIn(shoe, body); if (skin) for (const b of bodies) b.fit = fitFoot(b, skin);
  const out = new Float32Array(P.length), ji = new Float32Array(n * 4), jw = new Float32Array(n * 4);
  const parts = shoeParts(I, uv); for (let v = 0; v < n; v++) { const s = sides[v], b = bodies[s], q = shoePoint(parts[v].part, uv[v * 2], uv[v * 2 + 1], parts[v].n, b.side < 0, b.fit); out.set(onBody(b, q.p), v * 3); ji.set([j[s].foot!.i, j[s].toe!.i, j[s].shin!.i, 0], v * 4); const t = q.toe * (1 - q.shin); jw.set([1 - t - q.shin, t, q.shin, 0], v * 4); }
  // the underside faced up into the shoe: seen from below in a jump, it was open
  const F = Array.from(I); for (let t = 0; t < F.length; t += 3) if (parts[F[t]].part === 'tread' || parts[F[t + 1]].part === 'tread' || parts[F[t + 2]].part === 'tread') { const q = F[t + 1]; F[t + 1] = F[t + 2]; F[t + 2] = q; }
  put(shoe, out, F, N0); shoe.setIndices(F, null, true); shoe.setVerticesData(VertexBuffer.MatricesIndicesKind, ji, false); shoe.setVerticesData(VertexBuffer.MatricesWeightsKind, jw, false); mended.add(shoe);
  if (sock instanceof Mesh) {
    const p = sock.getVerticesData(VertexBuffer.PositionKind), a = sock.getVerticesData(VertexBuffer.MatricesIndicesKind), w = sock.getVerticesData(VertexBuffer.MatricesWeightsKind), i = sock.getIndices();
    if (p && a && w && i) {
      const c = p.length / 3, of = sockCorners(p), o = new Float32Array(p.length), oi = new Float32Array(c * 4), ow = new Float32Array(c * 4);
      for (let v = 0; v < c; v++) {
        const s = sideAt(a, w, of ? of.indexOf(of[v] < 33 ? 12 : 57) : v), b = bodies[s], at = of ? sockAt(of[v], b.side) : sockNear((p[v * 3] - b.ankle[0]) * b.side / b.k[0], (p[v * 3 + 1] - b.floor) / b.k[1], (p[v * 3 + 2] - b.ankle[2] - b.back) / b.k[2] + SHOE.back), q = sockPoint(at.y, at.turn, of ? 0 : mix(-0.006, 0.015, ease(0.3, 1.8, at.y)));
        o.set(onBody(b, q.p), v * 3); oi.set([j[s].foot!.i, j[s].shin!.i, 0, 0], v * 4); ow.set([1 - q.shin, q.shin, 0, 0], v * 4); }
      put(sock, o, i, sock.getVerticesData(VertexBuffer.NormalKind)); sock.setVerticesData(VertexBuffer.MatricesIndicesKind, oi, false); sock.setVerticesData(VertexBuffer.MatricesWeightsKind, ow, false); mended.add(sock);
    }
  }
  return true;
}
/** New places and normals on this clone alone; corners in one place share a normal, facing the way the file's faces did. */
function put(m: Mesh, P: Float32Array, I: ArrayLike<number>, old: ArrayLike<number> | null): void {
  const N = new Float32Array(P.length); VertexData.ComputeNormals(P, I as number[], N); const sum = new Map<string, [number, number, number]>(), key = (v: number): string => `${Math.round(P[v * 3] * 2e3)},${Math.round(P[v * 3 + 1] * 2e3)},${Math.round(P[v * 3 + 2] * 2e3)}`;
  for (let v = 0; v < P.length / 3; v++) { const k = key(v), s = sum.get(k) ?? [0, 0, 0]; for (let q = 0; q < 3; q++) s[q] += N[v * 3 + q]; sum.set(k, s); } let same = 0;
  for (let v = 0; v < P.length / 3; v++) { const s = sum.get(key(v))!, l = Math.hypot(...s) || 1; for (let q = 0; q < 3; q++) { N[v * 3 + q] = s[q] / l; if (old) same += N[v * 3 + q] * old[v * 3 + q]; } } if (same < 0) for (let q = 0; q < N.length; q++) N[q] = -N[q];
  m.makeGeometryUnique(); m.setVerticesData(VertexBuffer.PositionKind, P, false); m.setVerticesData(VertexBuffer.NormalKind, N, false); m.refreshBoundingInfo();
}
