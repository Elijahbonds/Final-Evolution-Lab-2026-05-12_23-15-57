// WHAT A FINISHED BODY WEARS ON ITS LIMBS, HEAD AND NECK (lane/builder-bar, 2026-12-25): headbands, wristbands, sleeves, socks, a chain. accessories.ts hangs stiff rings on
// the bones; these are cut from the body's own skin, lifted a millimetre or two off it and moved by the same joints, so a sleeve bends with the elbow and a band sits on this
// head, whatever face, height or build the player made. One mesh for the cloth, one for the chain: two draws for everything worn.

import { BoundingInfo, Color3, Mesh, PBRMaterial, VertexBuffer, VertexData, type Scene, type TransformNode } from '@babylonjs/core';
import { clothFieldOf, type ClothBodyField } from '../creator/clothes/bodyField';
import { blend2, blend3, blendSkin, bodyCMesh, clipKeep, sampleField } from '../creator/clothes/clip';
import { HeadKit } from '../creator/hair/headKit';
import { hoodOpen } from '../creator/hair/styles';
import { headFieldOf, sampleClear, type HeadField } from '../creator/hair/headField';
import { earTop } from '../creator/hair/fineKit';
import { absRest } from '../creator/paint/surfaceMap';
import { bareBoneName } from '../anim/boneLookup';
import type { AccessoryId, Side } from './accessories';
import { applyFabric } from './fabric';

type RGB = readonly [number, number, number];
/** Pieces cut from the skin: `f` is metres outside the piece (under 0 inside it), `lift` how far off the skin it is so many metres in from its edge. */
export interface Cut { id: Piece; f: Float32Array; lift: (inside: number) => number; colour: 'accent' | 'dark' | 'white' | 'scarf' }
/** `scarf`: the layer under the fitted hijab, over the ears, the jaw's corner and the neck and in under the jersey's collar. Cut from the skin, so none shows between hood, hem and
 *  collar however the head turns. */
export type Piece = AccessoryId | 'scarf';
const smooth = (a: number, b: number, x: number): number => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Where each limb piece runs, in joints: 0 at the first, 1 at the next (accessoryFit.TUBE_SPANS, but a sleeve may cross a joint now). */
const ARM: Partial<Record<AccessoryId, [number, number]>> = { armsleeve: [0.34, 1.8], armband: [0.44, 0.545], wristbands: [1.79, 1.94] };
const LEG: Partial<Record<AccessoryId, [number, number]>> = { legsleeve: [1.12, 1.8], kneesleeve: [0.74, 1.3], crewsocks: [1.62, 1.97] };
const cloth = (t: number) => (d: number): number => t * smooth(-0.0002, 0.0022, d) + 0.0007 * smooth(0.0015, 0.0035, d) * smooth(0.0095, 0.0075, d);
const terry = (t: number, half: number) => (d: number): number => 0.0004 + t * Math.sqrt(Math.max(0, 1 - (1 - Math.min(1, d / half)) ** 2));

/** Pure: the pieces of `items` on this body. */
export function cutsOf(F: ClothBodyField, H: HeadField | null, joints: Readonly<Record<string, readonly [number, number, number]>>, items: readonly Piece[], side: Side, under?: ArrayLike<number> | null): Cut[] {
  const out: Cut[] = [], other: Side = side === 'Left' ? 'Right' : 'Left';
  const span = (id: AccessoryId, at: Side, limb: 'arm' | 'leg', [from, to]: [number, number], lift: Cut['lift'], colour: Cut['colour']): void => {
    const J = (limb === 'arm' ? ['Arm', 'ForeArm', 'Hand'] : ['UpLeg', 'Leg', 'Foot']).map((n) => joints[at + n]); if (J.some((q) => !q)) return;
    const d = [0, 1].map((k) => { const v = [0, 1, 2].map((j) => J[k + 1][j] - J[k][j]), l = Math.hypot(...v) || 1; return { v: v.map((q) => q / l), l }; }), f = new Float32Array(F.n), mine = at === 'Left' ? 1 : -1, W = limb === 'arm' ? F.armW : F.legW, W2 = limb === 'arm' ? F.handW : F.footW;
    for (let v = 0; v < F.n; v++) {
      if (F.x[v] * mine < (limb === 'arm' ? 0.02 : 0.001) || W[v] + W2[v] < 0.5) { f[v] = 1; continue; }
      // along the first bone, then the second: metres past each end of the piece
      const s = [0, 1].map((k) => [0, 1, 2].reduce((a, j) => a + (F.P[v * 3 + j] - J[k][j]) * d[k].v[j], 0)), past = (u: number): number => (u < 1 ? (s[1] > 0 && s[0] > d[0].l ? d[0].l + s[1] : s[0]) - u * d[0].l : (s[0] < d[0].l - 0.03 ? s[0] - d[0].l : s[1]) - (u - 1) * d[1].l);
      f[v] = Math.max(-past(from), past(to));
    }
    out.push({ id, f, lift, colour });
  };
  for (const id of items) {
    if (id === 'scarf' && H) {
      const L = H.L, k = new HeadKit(H), f = new Float32Array(F.n).fill(1), near: number[] = [], bare: number[] = [];
      for (let v = 0; v < F.n; v++) {
        const p = [0, 1, 2].map((j) => F.P[v * 3 + j] - H.c[j]), x = p[0] * H.X[0] + p[1] * H.X[1] + p[2] * H.X[2], y = p[0] * H.Y[0] + p[1] * H.Y[1] + p[2] * H.Y[2], z = p[0] * H.Z[0] + p[1] * H.Z[1] + p[2] * H.Z[2]; if (F.handW[v] > 0.05 || y > L.brow + 0.02) continue;
        // outside the hood's opening, a few millimetres in from its edge; and under the jaw
        const a = Math.atan2(x, z), R = Math.hypot(x, z), hole = y > L.chin.y - 0.016 ? (hoodOpen(L, y) + 0.004 / Math.max(R, 0.03) - Math.abs(a)) * R : -0.05, jaw = y < L.chin.y + 0.012 ? R - (k.horiz(a, L.chin.y + 0.012) - 0.016) : 1;
        f[v] = Math.max(Math.min(hole, jaw), (y - L.brow) * 2, L.chin.y - 0.122 - y, Math.abs(x) - 0.108); if (f[v] > 0.02 || y > L.neckTop) continue; (under?.[v] ? near : bare).push(v);
      }
      // under the jersey it goes a finger's breadth and no further: nothing of it can come through the cloth when an arm goes up
      for (const v of near) { let d = 1; for (const q of bare) d = Math.min(d, (F.P[q * 3] - F.P[v * 3]) ** 2 + (F.P[q * 3 + 1] - F.P[v * 3 + 1]) ** 2 + (F.P[q * 3 + 2] - F.P[v * 3 + 2]) ** 2); f[v] = Math.max(f[v], Math.sqrt(d) - 0.012); }
      out.push({ id, f, lift: (d) => 0.0005 + 0.0019 * smooth(0.014, 0.042, d), colour: 'scarf' });
    } else if (id === 'armsleeve') span(id, side, 'arm', ARM.armsleeve!, cloth(0.0013), 'dark');
    else if (id === 'armband') span(id, other, 'arm', ARM.armband!, terry(0.0026, 0.012), 'accent');
    else if (id === 'wristbands') for (const s of ['Left', 'Right'] as const) span(id, s, 'arm', ARM.wristbands!, terry(0.0042, 0.018), 'accent');
    else if (id === 'legsleeve') span(id, other, 'leg', LEG.legsleeve!, cloth(0.0013), 'dark');
    else if (id === 'kneesleeve') span(id, side, 'leg', LEG.kneesleeve!, cloth(0.0022), 'dark');
    else if (id === 'crewsocks') for (const s of ['Left', 'Right'] as const) span(id, s, 'leg', LEG.crewsocks!, cloth(0.0022), 'white');
    else if ((id === 'headband' || id === 'wideband') && H) {
      // level over the forehead and the brows, then down to just above the ears, a touch lower behind
      const k = new HeadKit(H), L = H.L, half = id === 'wideband' ? 0.0205 : 0.0125, y0 = Math.max(mix(L.brow, L.hairFront, 0.6), L.brow + half + 0.004), y1 = Math.max(earTop(k) + half + 0.002, y0 - 0.025), g = (y0 - y1) / Math.max(0.04, L.foreheadZ - 0.032), f = new Float32Array(F.n);
      for (let v = 0; v < F.n; v++) { if (F.headW[v] < 0.5) { f[v] = 1; continue; } const p = [0, 1, 2].map((j) => F.P[v * 3 + j] - H.c[j]), y = p[0] * H.Y[0] + p[1] * H.Y[1] + p[2] * H.Y[2], z = p[0] * H.Z[0] + p[1] * H.Z[1] + p[2] * H.Z[2]; f[v] = Math.abs(y - (y1 + Math.min(y0 - y1, g * Math.max(z, -0.05)))) - half; }
      out.push({ id, f, lift: terry(id === 'wideband' ? 0.0045 : 0.0038, half), colour: 'accent' });
    }
  }
  return out;
}
export interface Worn { P: Float32Array; N: Float32Array; UV: Float32Array; J: Float32Array; W: Float32Array; C: Float32Array; I: Uint32Array }
/** Pure: the cut pieces as one mesh, in rest space. */
export function clothOf(F: ClothBodyField, cuts: readonly Cut[], colours: Record<Exclude<Cut['colour'], 'scarf'>, RGB> & { scarf?: RGB }): Worn | null {
  const P: number[] = [], N: number[] = [], UV: number[] = [], J: number[] = [], W: number[] = [], C: number[] = [], I: number[] = [], body = bodyCMesh(F.n, F.ind);
  for (const c of cuts) {
    const m = clipKeep(body, c.f).mesh; if (!m.tris.length) continue; const at = P.length / 3, p = blend3(m, F.P), n = blend3(m, F.N), uv = blend2(m, F.UV), s = blendSkin(m, F.J, F.W), d = sampleField(m, c.f), col = colours[c.colour] ?? colours.dark; join(p, n);
    for (let v = 0; v < m.n; v++) {
      const l = Math.hypot(n[v * 3], n[v * 3 + 1], n[v * 3 + 2]) || 1, h = c.lift(-d[v]), edge = 0.72 + 0.28 * smooth(0, 0.003, -d[v]);
      for (let j = 0; j < 3; j++) { P.push(p[v * 3 + j] + (n[v * 3 + j] / l) * h); N.push(n[v * 3 + j] / l); } UV.push(uv[v * 2], uv[v * 2 + 1]); for (let j = 0; j < 4; j++) { J.push(s.J[v * 4 + j]); W.push(s.W[v * 4 + j]); } C.push(col[0] * edge, col[1] * edge, col[2] * edge, 1);
    }
    for (const t of m.tris) I.push(at + t);
  }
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
/** Pure: a chain lying round the neck: high behind, on the collarbones in front, its links a rope of beads. */
export function chainOf(F: ClothBodyField, H: HeadField, phone: boolean): Worn {
  const L = H.L, rings = phone ? 96 : 200, sides = phone ? 4 : 6, r = 0.0021, line: number[][] = [], y = (a: number): number => mix(L.neckBase + 0.012, L.neckBase - 0.03, 0.5 + 0.5 * Math.cos(a));
  const raw = (i: number): number[] => { const a = (i / rings) * Math.PI * 2, h = y(a), R = Math.min(0.13, sampleClear(H.clear, a > Math.PI ? a - 2 * Math.PI : a, h)) + r + 0.0016; return [Math.sin(a) * R, h, Math.cos(a) * R]; };
  for (let i = 0; i < rings; i++) { const s = [0, 0, 0]; for (let k = -4; k <= 4; k++) { const q = raw((i + k + rings) % rings); for (let j = 0; j < 3; j++) s[j] += q[j] / 9; } line.push(s); }
  const world = (q: readonly number[], c: boolean): number[] => [0, 1, 2].map((j) => (c ? H.c[j] : 0) + H.X[j] * q[0] + H.Y[j] * q[1] + H.Z[j] * q[2]), P: number[] = [], N: number[] = [], UV: number[] = [], J: number[] = [], W: number[] = [], C: number[] = [], I: number[] = [];
  const near: number[] = []; for (let v = 0; v < F.n; v++) { if (F.armW[v] + F.handW[v] + F.legW[v] > 0.3) continue; const dy = [0, 1, 2].reduce((a, j) => a + (F.P[v * 3 + j] - H.c[j]) * H.Y[j], 0); if (Math.abs(dy - L.neckBase) < 0.07) near.push(v); }
  for (let i = 0; i < rings; i++) {
    const a = line[(i + rings - 1) % rings], b = line[(i + 1) % rings], T = [0, 1, 2].map((j) => b[j] - a[j]), tl = Math.hypot(...T) || 1, t = T.map((q) => q / tl), o = [line[i][0], 0.4 * Math.hypot(line[i][0], line[i][2]), line[i][2]], dt = o[0] * t[0] + o[1] * t[1] + o[2] * t[2], n = o.map((q, j) => q - t[j] * dt), nl = Math.hypot(...n) || 1, u = n.map((q) => q / nl), v = [t[1] * u[2] - t[2] * u[1], t[2] * u[0] - t[0] * u[2], t[0] * u[1] - t[1] * u[0]], R = r * (i % 2 ? 1.12 : 0.62), c = world(line[i], true);
    const best = [-1, -1, -1], bd = [9, 9, 9]; for (const q of near) { const d = (F.P[q * 3] - c[0]) ** 2 + (F.P[q * 3 + 1] - c[1]) ** 2 + (F.P[q * 3 + 2] - c[2]) ** 2; for (let k = 0; k < 3; k++) if (d < bd[k]) { bd.splice(k, 0, d); best.splice(k, 0, q); bd.pop(); best.pop(); break; } }
    const sk = new Map<number, number>(); for (const q of best) if (q >= 0) for (let k = 0; k < 4; k++) sk.set(F.J[q * 4 + k], (sk.get(F.J[q * 4 + k]) ?? 0) + F.W[q * 4 + k]); const top = [...sk].sort((x, z) => z[1] - x[1]).slice(0, 4), sum = top.reduce((x, q) => x + q[1], 0) || 1;
    for (let s = 0; s < sides; s++) { const ph = (s / sides) * Math.PI * 2, d = [0, 1, 2].map((j) => u[j] * Math.cos(ph) + v[j] * Math.sin(ph)), p = world(line[i].map((q, j) => q + d[j] * R), true), m = world(d, false); P.push(...p); N.push(...m); UV.push(i / rings, s / sides); C.push(1, 1, 1, 1); for (let k = 0; k < 4; k++) { J.push(top[k]?.[0] ?? 0); W.push((top[k]?.[1] ?? 0) / sum); } }
    for (let s = 0; s < sides; s++) { const p = i * sides + s, q = i * sides + ((s + 1) % sides), i2 = ((i + 1) % rings) * sides; const A = [p, q, i2 + ((s + 1) % sides), p, i2 + ((s + 1) % sides), i2 + s]; if (F.winding > 0) I.push(...A); else for (let k = 0; k < 6; k += 3) I.push(A[k], A[k + 2], A[k + 1]); }
  }
  return { P: Float32Array.from(P), N: Float32Array.from(N), UV: Float32Array.from(UV), J: Float32Array.from(J), W: Float32Array.from(W), C: Float32Array.from(C), I: Uint32Array.from(I) };
}

const sets = new WeakMap<TransformNode, { sig: string; dispose(): void }>();
/** The accessories on a finished body: `ref` is its one skin, `shaped` a throwaway copy of it with the face the player made (a band goes round that brow). The same set twice is nothing done. */
export function wearOnSkin(root: TransformNode, ref: Mesh, items: readonly AccessoryId[], accentHex: string, phone: boolean, scene: Scene, side: Side = 'Right', shaped?: { key: string; make(): Mesh }, scarf: { hex: string; /** 1 = this vertex is under a garment */ under: ArrayLike<number> | null; key: string } | null = null): Mesh[] {
  const accent = /^#[0-9a-f]{6}$/i.test(accentHex) ? accentHex.toUpperCase() : '#FFD700', sig = `${[...items].sort().join()}|${accent}|${side}|${shaped?.key ?? ''}|${scarf ? scarf.hex + scarf.key : ''}`, had = sets.get(root); if (had?.sig === sig) return [];
  had?.dispose(); sets.delete(root); if (!(items.length || scarf) || !ref.skeleton) return [];
  const fit = shaped?.make() ?? ref, F = clothFieldOf(fit), H = F ? headFieldOf(fit) : null; if (fit !== ref) fit.dispose(); if (!F) return [];
  const joints: Record<string, [number, number, number]> = {}; for (const b of ref.skeleton.bones) { const t = absRest(b).getTranslation(); joints[bareBoneName(b.name)] = [t.x, t.y, t.z]; }
  const a = Color3.FromHexString(accent).toLinearSpace(), rgb = (k: number, lift = 0): RGB => [a.r * k + lift, a.g * k + lift, a.b * k + lift], made: Mesh[] = [], mats: PBRMaterial[] = [];
  const add = (g: Worn, name: string, mat: PBRMaterial): void => {
    const m = new Mesh(`${name}_${root.uniqueId}`, scene), vd = new VertexData(), { scale, offset } = F.local; vd.positions = g.P.map((q, i) => (q - offset[i % 3]) / scale); vd.normals = g.N; vd.uvs = g.UV; vd.indices = g.I; vd.matricesIndices = g.J; vd.matricesWeights = g.W; vd.applyToMesh(m, false);
    m.setVerticesData(VertexBuffer.ColorKind, g.C, false, 4); m.useVertexColors = true; m.hasVertexAlpha = false; m.skeleton = ref.skeleton; m.numBoneInfluencers = 4; m.sideOrientation = ref.sideOrientation; m.parent = ref.parent; m.position.copyFrom(ref.position); m.rotationQuaternion = ref.rotationQuaternion?.clone() ?? null; m.rotation.copyFrom(ref.rotation); m.scaling.copyFrom(ref.scaling);
    m.isPickable = false; m.receiveShadows = true; m.material = mat; m.metadata = { felFinishedAcc: true, felNoShapeCache: true }; const bi = ref.getBoundingInfo(); m.setBoundingInfo(new BoundingInfo(bi.minimum.clone(), bi.maximum.clone(), m.computeWorldMatrix(true))); made.push(m);
  };
  const cut = clothOf(F, cutsOf(F, H, joints, scarf ? [...items, 'scarf'] : items, side, scarf?.under), { accent: rgb(1), dark: rgb(0.12, 0.004), white: [0.78, 0.78, 0.75], ...(scarf ? { scarf: ((c): RGB => [c.r, c.g, c.b])(Color3.FromHexString(scarf.hex).toLinearSpace()) } : {}) });
  if (cut) { const m = new PBRMaterial(`acc_cloth_${root.uniqueId}`, scene); m.metallic = 0; applyFabric(m, 'sock'); m.albedoColor = Color3.White(); mats.push(m); add(cut, 'Acc_cloth', m); }
  if (items.includes('chain') && H) { const m = new PBRMaterial(`acc_chain_${root.uniqueId}`, scene); m.metallic = 1; m.roughness = 0.28; m.albedoColor = new Color3(0.83, 0.61, 0.23); mats.push(m); add(chainOf(F, H, phone), 'Acc_chain', m); }
  const dispose = (): void => { for (const m of made) if (!m.isDisposed()) m.dispose(false, false); for (const m of mats) m.dispose(false, false); }; sets.set(root, { sig, dispose }); root.onDisposeObservable.addOnce(() => { if (sets.get(root)?.sig === sig) { dispose(); sets.delete(root); } });
  return made;
}
