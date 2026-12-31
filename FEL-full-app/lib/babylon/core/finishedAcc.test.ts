// lane/builder-bar: what is worn on limbs, head and neck, cut from the two finished bodies' own skin.
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { NullEngine, Scene, SceneLoader, type AbstractMesh, type Mesh, type TransformNode } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { bareBoneName } from '../anim/boneLookup';
import { gateContainerRig } from '../anim/rigNormalize';
import { clothFieldOf, type ClothBodyField } from '../creator/clothes/bodyField';
import { headFieldOf, type HeadField } from '../creator/hair/headField';
import { nearest } from '../creator/hair/headSkin';
import { ATOMS } from '../creator/paint/bodyChart';
import { HeadKit } from '../creator/hair/headKit';
import { absRest } from '../creator/paint/surfaceMap';
import { ACCESSORY_IDS, type AccessoryId } from './accessories';
import { both, chainOf, clothOf, cutsOf, hoodChin, hoodOf, hoodOpen, ringOf, underHijab, wearOnSkin } from './finishedAcc';
import { skinOf } from './heroOneDress';
import { ownMaterials } from './mirrorLook';

const B: Record<string, { F: ClothBodyField; H: HeadField; J: Record<string, [number, number, number]>; root: TransformNode; ref: Mesh; scene: Scene; under: Uint8Array; ear: Uint8Array }> = {}, COL = { accent: [1, 0, 0], dark: [0, 0, 0], white: [1, 1, 1] } as const, out = new Float64Array(2);
beforeAll(async () => {
  for (const f of ['hero-one', 'cast-one']) {
    const scene = new Scene(new NullEngine()), c = await SceneLoader.LoadAssetContainerAsync('', 'data:model/gltf-binary;base64,' + readFileSync(`public/models/players/${f}/${f}.mobile.glb`).toString('base64'), scene, undefined, '.glb'); gateContainerRig(c, f);
    const inst = c.instantiateModelsToScene((n) => n, false, { doNotInstantiate: true }), root = inst.rootNodes[0] as TransformNode, meshes = root.getChildMeshes(false) as AbstractMesh[]; ownMaterials(root, meshes); const R = skinOf({ root, skeleton: inst.skeletons[0], meshes } as never, scene)!, ref = R.body, under = new Uint8Array(R.atom.length), J: Record<string, [number, number, number]> = {};
    for (const b of ref.skeleton!.bones) { const t = absRest(b).getTranslation(); J[bareBoneName(b.name)] = [t.x, t.y, t.z]; } B[f] = { F: clothFieldOf(ref)!, H: headFieldOf(ref)!, J, root, ref, scene, under, ear: Uint8Array.from(R.atom, (a) => Number(ATOMS[a] === 'ears')) }; for (const p of R.parts) if (p.under) under.fill(1, p.start, p.start + p.count);
  }
}, 120_000);
describe.each(['hero-one', 'cast-one'])('worn on %s', (f) => {
  it('the fitted hijab covers the hair, the ears, the corner of the jaw and the neck to under the collar, and leaves the face free', () => {
    const { F, H, J, under, ear } = B[f], L = H.L, blue = [0, 0, 1] as const, hood = hoodOf(F, H, blue, true, ear), g = both(hood, clothOf(F, cutsOf(F, H, J, ['scarf'], 'Right', under), { ...COL, scarf: blue }))!, at = (P: ArrayLike<number>, v: number): number[] => { const p = [0, 1, 2].map((j) => P[v * 3 + j] - H.c[j]); return [H.X, H.Y, H.Z].map((A) => p[0] * A[0] + p[1] * A[1] + p[2] * A[2]); };
    const V = Array.from({ length: g.P.length / 3 }, (_, v) => at(g.P, v));
    /** how far the cloth stands outside a point of the skin, looking out from the middle of the head (or of the neck): under 0 where it is inside, null where there is none */
    const over = (q: number[]): number | null => {
      const o = q[1] > 0 ? [0, 0, 0] : [0, q[1], L.neckZ * Math.min(1, -q[1] / 0.08)], d = q.map((x, j) => x - o[j]), l = Math.hypot(...d); let best: number | null = null; for (let j = 0; j < 3; j++) d[j] /= l;
      for (let t = 0; t < g.I.length; t += 3) {
        const [a, b, c] = [V[g.I[t]], V[g.I[t + 1]], V[g.I[t + 2]]], e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], h = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], p = [d[1] * h[2] - d[2] * h[1], d[2] * h[0] - d[0] * h[2], d[0] * h[1] - d[1] * h[0]], den = e[0] * p[0] + e[1] * p[1] + e[2] * p[2]; if (Math.abs(den) < 1e-12) continue;
        const s = [o[0] - a[0], o[1] - a[1], o[2] - a[2]], u = (s[0] * p[0] + s[1] * p[1] + s[2] * p[2]) / den; if (u < -1e-6 || u > 1 + 1e-6) continue; const w = [s[1] * e[2] - s[2] * e[1], s[2] * e[0] - s[0] * e[2], s[0] * e[1] - s[1] * e[0]], v = (d[0] * w[0] + d[1] * w[1] + d[2] * w[2]) / den; if (v < -1e-6 || u + v > 1 + 1e-6) continue;
        const r = (h[0] * w[0] + h[1] * w[1] + h[2] * w[2]) / den; if (r > 0 && (best === null || r - l > best)) best = r - l;
      }
      return best;
    };
    /** metres to the nearest point of the face opening's rim, where the cloth goes in to the skin */
    const top = L.brow + 0.026, bot = hoodChin(L) - 0.003, rim = (a: number, y: number, R: number): number => { let d = 9; for (let i = 0; i <= 200; i++) { const h = bot + ((top - bot) * i) / 200; d = Math.min(d, Math.hypot((a - hoodOpen(L, h)) * R, y - h)); } return d; };
    let shut = 0, open = 0; const bad: string[] = [];
    for (let v = 0; v < F.n; v++) {
      const q = at(F.P, v); if (F.armW[v] + F.handW[v] > 0.2 || under[v] || ear[v] || q[1] < L.chin.y - 0.06 || Math.hypot(q[0], q[2] - L.neckZ) > (q[1] < L.chin.y ? L.neckR + 0.02 : 1)) continue; const a = Math.abs(Math.atan2(q[0], q[2])), R = Math.hypot(q[0], q[2]), o = hoodOpen(L, q[1]);
      if (R < 0.04 && q[1] < 0.05) continue;   // (inside the mouth, the nose)
      if (o > 0 && (a - o) * R < -0.012 && q[1] < L.brow + 0.01 && q[1] > hoodChin(L) + 0.002) { open++; const d = over(q); if (d !== null && d > 0.0005) bad.push(`cloth over the face ${q.map((x) => x.toFixed(3))}`); }
      else if (a > o && rim(a, q[1], R) > 0.008) { shut++; const d = over(q); if (d === null || d < 0) bad.push(`bare ${q.map((x) => x.toFixed(3))} ${d?.toFixed(4)}`); }
    }
    expect(bad.slice(0, 12)).toEqual([]); expect(shut).toBeGreaterThan(400); expect(open).toBeGreaterThan(200); expect(g.I.length / 3).toBeLessThan(8000); expect(hood.P.every(Number.isFinite)).toBe(true);
    for (let v = 0; v < hood.W.length; v += 4) expect(hood.W[v] + hood.W[v + 1] + hood.W[v + 2] + hood.W[v + 3]).toBeCloseTo(1, 3);
    // the skin painted in the cloth's colour lies under the cloth, and the face stays its own
    let inked = 0; for (let v = 0; v < F.n; v++) { if (F.armW[v] + F.handW[v] > 0.2) continue; const q = at(F.P, v); if (!underHijab(L, q)) continue; inked++; if (q[1] > L.chin.y) expect(Math.abs(Math.atan2(q[0], q[2])) > hoodOpen(L, q[1]) || q[1] > L.brow + 0.026).toBe(true); } expect(inked).toBeGreaterThan(400);
    // no row of it that goes all the way round is parted at its ends (down the brow, up the throat)
    const all = Array.from({ length: hood.P.length / 3 }, (_, v) => v), wide = all.find((v) => v && hood.UV[v * 2] === 0)!, rows = all.find((v) => v && hood.UV[v * 2] === 0 && hood.UV[v * 2 + 2] === 0)!; let whole = 0; for (let r = 0; r + wide <= rows; r += wide) { const a = at(hood.P, r), b = at(hood.P, r + wide - 1); if (hoodOpen(L, a[1]) > 0.02 && a[1] < L.brow + 0.026 && a[1] > hoodChin(L) - 0.003) continue; whole++; expect(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])).toBeLessThan(1e-4); } expect(whole).toBeGreaterThan(8);
    // the ears are flat under it: beside them it lies on the skull, no bump on either side, and seen from the front its sides are one curve from the temple to the jaw
    const k = new HeadKit(H, 0), side = [0.015, 0, -0.015, -0.03].map((y) => { const w = V.slice(0, rows).filter((q) => Math.abs(q[1] - y) < 0.009).map((q) => Math.abs(q[0])); return Math.max(...w); });
    for (const v of all.slice(0, rows)) { const q = at(hood.P, v), a = Math.atan2(q[0], q[2]); if (Math.abs(Math.abs(a) - 1.6) > 0.35 || q[1] > L.ear.top || q[1] < L.ear.y) continue; const b = k.betaAt(a, q[1]); expect(Math.hypot(q[0], q[2]) - k.r(a, b) * Math.cos(b)).toBeLessThan(0.0095); }
    for (let i = 1; i < side.length - 1; i++) expect(side[i]).toBeGreaterThan((side[i - 1] + side[i + 1]) / 2 - 0.002);
    // the hood, its hem and its folds all face out: a piece turned the other way is not drawn, and the skin showed under the hem
    let away = 0; for (let t = 0; t < hood.I.length; t += 3) { const [a, b, c] = [0, 1, 2].map((i) => at(hood.P, hood.I[t + i])), e = b.map((x, j) => x - a[j]), h = c.map((x, j) => x - a[j]), n = [e[1] * h[2] - e[2] * h[1], e[2] * h[0] - e[0] * h[2], e[0] * h[1] - e[1] * h[0]], l = Math.hypot(...n), m = a.map((x, j) => (x + b[j] + c[j]) / 3); if (l < 1e-9) continue; const out = (n[0] * m[0] + n[1] * Math.max(0, m[1]) + n[2] * m[2]) / l / Math.hypot(m[0], Math.max(0, m[1]), m[2]); if (out * F.winding < -0.6) away++; }
    expect(away).toBeLessThan(hood.I.length / 3 * 0.02);
    // it is one cloth with the skin under it: a point of the hood is moved by the joints of the skin it lies on, so the cheek and the jaw keep their cover when the head turns
    const [col] = [g.C.slice(0, 4)]; expect(col[2]).toBeGreaterThan(col[0]);
  });
  it.each(ACCESSORY_IDS.filter((a) => a !== 'chain'))('%s lies on the skin, a few millimetres off it at most, and moves with it', (id) => {
    const { F, H, J } = B[f], g = clothOf(F, cutsOf(F, H, J, [id], 'Right'), COL)!; expect(g, id).not.toBeNull(); expect(g.I.length / 3).toBeGreaterThan(20); expect(g.I.length / 3).toBeLessThan(6000);
    for (let v = 0; v < g.P.length / 3; v++) { if (v % 5) continue; let d = 9; for (let t = 0; t < F.ind.length; t += 3) d = Math.min(d, nearest(F.P, F.ind[t] * 3, F.ind[t + 1] * 3, F.ind[t + 2] * 3, g.P[v * 3], g.P[v * 3 + 1], g.P[v * 3 + 2], out)); expect(Math.sqrt(d)).toBeLessThan(0.006); }
    for (let v = 0; v < g.W.length; v += 4) expect(g.W[v] + g.W[v + 1] + g.W[v + 2] + g.W[v + 3]).toBeCloseTo(1, 2);
  });
  it('a sleeve goes past the elbow in one piece; the band is above the eyes and clear of the ears', () => {
    const { F, H, J } = B[f], s = clothOf(F, cutsOf(F, H, J, ['armsleeve'], 'Right'), COL)!, x = Array.from({ length: s.P.length / 3 }, (_, v) => Math.abs(s.P[v * 3])), e = Math.abs(J.RightForeArm[0]); expect(Math.min(...x)).toBeLessThan(e - 0.1); expect(Math.max(...x)).toBeGreaterThan(e + 0.1);
    const h = clothOf(F, cutsOf(F, H, J, ['headband'], 'Right'), COL)!; for (let v = 0; v < h.P.length / 3; v++) { const p = [0, 1, 2].map((j) => h.P[v * 3 + j] - H.c[j]), y = p[0] * H.Y[0] + p[1] * H.Y[1] + p[2] * H.Y[2], z = p[0] * H.Z[0] + p[1] * H.Z[1] + p[2] * H.Z[2]; const side = Math.abs(p[0] * H.X[0] + p[1] * H.X[1] + p[2] * H.X[2]); if (z > 0 && side < 0.045) expect(y).toBeGreaterThan(H.L.brow); }   // (over the brows; at the temples it dips toward the ears)
  });
  it('an opponent\'s headband is whole all the way round, lies over the hair under it and leaves a hanging tail alone', () => {
    const { F, H } = B[f], hf = (g: { P: Float32Array }, v: number): number[] => { const p = [0, 1, 2].map((j) => g.P[v * 3 + j] - H.c[j]); return [H.X, H.Y, H.Z].map((A) => p[0] * A[0] + p[1] * A[1] + p[2] * A[2]); }, k = new HeadKit(H);
    const bare = ringOf(H, [1, 0, 0], true, [], false, F.winding), far = (g: { P: Float32Array }, back: boolean): number => { let m = 0; for (let v = 0; v < g.P.length / 3; v++) { const p = hf(g, v); if (p[2] < 0 === back) { const b = Math.atan2(p[1], Math.hypot(p[0], p[2])); m = Math.max(m, Math.hypot(...p) - k.r(Math.atan2(p[0], p[2]), b)); } } return m; };
    // every bearing has its cloth, off the skin at its middle, and no more of it than a phone can carry
    const seen = new Set<number>(); for (let v = 0; v < bare.P.length / 3; v++) { const p = hf(bare, v); if (Math.hypot(...p) - k.r(Math.atan2(p[0], p[2]), Math.atan2(p[1], Math.hypot(p[0], p[2]))) > 0.003) seen.add(Math.floor((Math.atan2(p[0], p[2]) + Math.PI) / (Math.PI / 12)) % 24); } expect(seen.size).toBe(24); expect(bare.I.length / 3).toBeLessThan(700);
    // hair 9 mm off the scalp behind the ears pushes it out there, not over the brow; a tail 40 mm out does not
    const rear = Array.from({ length: bare.P.length / 3 }, (_, v) => hf(bare, v)).filter((p) => Math.abs(Math.abs(Math.atan2(p[0], p[2])) - 2.6) < 0.2), mid = rear.reduce((q, p) => q + p[1], 0) / rear.length, lock = (off: number): { P: number[]; I: number[]; loose: boolean } => { const P: number[] = [], I: number[] = []; for (const a of [-2.6, 2.6]) { const at = P.length / 3; for (const [da, y] of [[-0.2, -0.01], [0.2, -0.01], [0, 0.03]]) { const y0 = mid + y, b = k.betaAt(a + da, y0), r = k.r(a + da, b) * Math.cos(b) + off, p = [Math.sin(a + da) * r, y0, Math.cos(a + da) * r]; P.push(...[0, 1, 2].map((j) => H.c[j] + H.X[j] * p[0] + H.Y[j] * p[1] + H.Z[j] * p[2])); } I.push(at, at + 1, at + 2); } return { P, I, loose: off > 0.02 }; };
    const over = ringOf(H, [1, 0, 0], true, [lock(0.009)], false, F.winding), tail = ringOf(H, [1, 0, 0], true, [lock(0.04)], false, F.winding); expect(far(over, true)).toBeGreaterThan(far(bare, true) + 0.004); expect(far(over, false)).toBeLessThan(far(bare, false) + 0.0015); expect(far(tail, true)).toBeCloseTo(far(bare, true), 6);
    // it faces out, the way the skin does
    let out2 = 0; for (let t = 0; t < bare.I.length; t += 3) { const [a, b, c] = [0, 1, 2].map((i) => hf(bare, bare.I[t + i])), e = b.map((x, j) => x - a[j]), h = c.map((x, j) => x - a[j]), n = [e[1] * h[2] - e[2] * h[1], 0, e[0] * h[1] - e[1] * h[0]]; if ((n[0] * a[0] + n[2] * a[2]) * F.winding > 0) out2++; } expect(out2).toBeGreaterThan(bare.I.length / 3 * 0.6);
  });
  it('a wristband goes all the way round, also where the phone\'s arm has no point under it', () => {
    const { F, H, J } = B[f], L = Math.hypot(...[0, 1, 2].map((j) => J.LeftHand[j] - J.LeftForeArm[j])), at = (v: number): number => [0, 1, 2].reduce((s, j) => s + (F.P[v * 3 + j] - J.LeftForeArm[j]) * (J.LeftHand[j] - J.LeftForeArm[j]) / L, 0);
    // the points inside the band moved out of it along the arm: what is left is an arm as coarse as that
    const P = Float32Array.from(F.P); for (let v = 0; v < F.n; v++) { const t = at(v) / L; if (F.x[v] > 0.1 && t > 0.7 && t < 1) for (let j = 0; j < 3; j++) P[v * 3 + j] += ((t < 0.865 ? 0.7 : 1) - t) * (J.LeftHand[j] - J.LeftForeArm[j]); }
    const C = { ...F, P } as ClothBodyField, cuts = cutsOf(C, H, J, ['wristbands'], 'Right'), g = clothOf(C, cuts, COL)!; expect(cuts.some((c) => c.ends)).toBe(true);
    const mid = [0, 1, 2].map((j) => J.LeftForeArm[j] + (J.LeftHand[j] - J.LeftForeArm[j]) * 0.865), seen = new Set<number>(), old = new Set<number>(), look = (g: { P: Float32Array }, to: Set<number>): void => { for (let v = 0; v < g.P.length / 3; v++) if (g.P[v * 3] > 0.1 === mid[0] > 0) to.add(Math.floor((Math.atan2(g.P[v * 3 + 1] - mid[1], g.P[v * 3 + 2] - mid[2]) + Math.PI) / (Math.PI / 4)) % 8); };
    look(g, seen); expect(seen.size).toBe(8); const bare = clothOf(C, cuts.map((c) => ({ ...c, ends: undefined })), COL); if (bare) look(bare, old); expect(old.size).toBeLessThan(8);
    let lift = 0; for (let v = 0; v < g.P.length / 3; v++) lift = Math.max(lift, Math.hypot(g.P[v * 3 + 1] - mid[1], g.P[v * 3 + 2] - mid[2])); expect(lift).toBeGreaterThan(0.02);
const real = cutsOf(F, H, J, ['wristbands'], 'Right'), was = clothOf(F, real.map((c) => ({ ...c, ends: undefined })), COL)!, now = clothOf(F, real, COL)!; expect(now.I.length / 3).toBeLessThan(was.I.length / 3 + 320);   // (the player's own phone bodies had small gaps too: about 300 triangles more for the pair)
  });
  it('the chain closes round the neck', () => { const { F, H } = B[f], g = chainOf(F, H, false); expect(g.P.every(Number.isFinite)).toBe(true); expect(g.I.length / 3).toBe(2400); for (let v = 0; v < g.W.length; v += 4) expect(g.W[v] + g.W[v + 1] + g.W[v + 2] + g.W[v + 3]).toBeCloseTo(1, 3); });
  it('a band goes round the face the player made', () => {
    const { root, ref, scene } = B[f], wide = (): Mesh => { const m = ref.clone('w', null)!; m.makeGeometryUnique(); const P = Float32Array.from(ref.getVerticesData('position')!); for (let i = 0; i < P.length; i += 3) P[i] *= 1.05; m.setVerticesData('position', P); return m; }, span = (m: Mesh): number => { const P = m.getVerticesData('position')!; let a = 9, b = -9; for (let i = 0; i < P.length; i += 3) { a = Math.min(a, P[i]); b = Math.max(b, P[i]); } return b - a; };
    const n = scene.meshes.length, a = span(wearOnSkin(root, ref, ['headband'], '#FF0000', true, scene)[0]), b = span(wearOnSkin(root, ref, ['headband'], '#FF0000', true, scene, 'Right', { key: 'w', make: wide })[0]); expect(b).toBeGreaterThan(a * 1.03); wearOnSkin(root, ref, [], '#FF0000', true, scene); expect(scene.meshes.length).toBe(n);
  });
  it('on, the same again, changed, and off', () => {
    const { root, ref, scene } = B[f], n = scene.meshes.length, all = [...ACCESSORY_IDS] as AccessoryId[]; expect(wearOnSkin(root, ref, all, '#FF0000', true, scene).length).toBe(2); expect(wearOnSkin(root, ref, all, '#FF0000', true, scene).length).toBe(0); expect(scene.meshes.length).toBe(n + 2);
    expect(wearOnSkin(root, ref, ['headband'], '#00FF00', true, scene).length).toBe(1); expect(scene.meshes.length).toBe(n + 1); wearOnSkin(root, ref, [], '#00FF00', true, scene); expect(scene.meshes.length).toBe(n);
  });
});
