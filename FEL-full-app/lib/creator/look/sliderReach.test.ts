// EVERY FACE SLIDER MOVES WHAT ITS NAME SAYS (lane/builder-bar, 2026-12-27). Measured on both finished heads, in millimetres, with the slider at its end: "Jaw width" once moved the chin
// and left the jaw where it was, and "Length" made the face wider and no longer, and no test knew. A number here is the least that counts as the thing its name promises.
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { NullEngine, Scene, SceneLoader, type AbstractMesh, type TransformNode } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { gateContainerRig } from '@/lib/babylon/anim/rigNormalize';
import { finishedRef, shapedRef } from '@/lib/babylon/core/finishedRef';
import { ownMaterials } from '@/lib/babylon/core/mirrorLook';
import { headFieldOf } from '@/lib/babylon/creator/hair/headField';
import { FINE_SHAPES, SHAPE_ALSO, START_FACES, humanShapes, shapeAmounts } from './faces';

type V = [number, number, number];
interface Head { rest: V[]; at: (s: Record<string, number>, /** the files' own shapes, as named there */ raw?: boolean) => V[]; chin: number; mouth: number; nose: number; front: number }
const heads: Record<string, Head> = {};
beforeAll(async () => {
  for (const f of ['hero-one', 'cast-one']) {
    const scene = new Scene(new NullEngine()), c = await SceneLoader.LoadAssetContainerAsync('', 'data:model/gltf-binary;base64,' + readFileSync(`public/models/players/${f}/${f}.glb`).toString('base64'), scene, undefined, '.glb'); gateContainerRig(c, f);
    const root = c.instantiateModelsToScene((n) => n, false, { doNotInstantiate: true }).rootNodes[0] as TransformNode, meshes = root.getChildMeshes(false) as AbstractMesh[]; ownMaterials(root, meshes);
    const R = finishedRef(root, meshes, scene)!, H = headFieldOf(R.body)!, { scale: s, offset: o } = H.local;
    const mm = (P: ArrayLike<number>): V[] => Array.from({ length: P.length / 3 }, (_, i) => { const d = [0, 1, 2].map((k) => P[i * 3 + k] * s + o[k] - H.c[k]); return [H.X, H.Y, H.Z].map((A) => 1000 * (d[0] * A[0] + d[1] * A[1] + d[2] * A[2])) as V; });
    const rest = mm(R.body.getVerticesData('position')!), front = Math.max(...rest.filter((p) => Math.abs(p[0]) < 5 && p[1] > H.L.mouth.y * 1000 && p[1] < H.L.brow * 1000).map((p) => p[2]));
    heads[f] = { rest, at: (w, raw) => { const m = shapedRef(R, raw ? w : shapeAmounts(w), scene), out = mm(m.getVerticesData('position')!); m.dispose(); return out; }, chin: H.L.chin.y * 1000, mouth: H.L.mouth.y * 1000, nose: H.L.subnasal * 1000, front };
  }
}, 120_000);

/** How far the skin in a box of the face goes (its mean over the tenth that goes furthest), along one way; both sides of the face count as one width. */
const PLACES: Record<string, (h: Head, p: V) => boolean> = {
  nose: (h, p) => Math.abs(p[0]) > 8 && Math.abs(p[0]) < 32 && Math.abs(p[1] - h.nose - 6) < 14 && p[2] > h.front - 45,
  mouth: (h, p) => Math.abs(p[0]) > 18 && Math.abs(p[0]) < 36 && Math.abs(p[1] - h.mouth) < 8 && p[2] > h.front - 50,
  chin: (h, p) => Math.abs(p[0]) < 32 && p[1] > h.chin - 6 && p[1] < h.chin + 16 && p[2] > h.front - 50,
  jaw: (h, p) => Math.abs(p[0]) > 36 && p[1] > h.chin + 10 && p[1] < h.chin + 40 && p[2] < h.front - 55 && p[2] > h.front - 90,
};
function moved(f: string, s: Record<string, number>, place: string, way: 'wide' | 'up' | 'out', raw = false): number {
  const h = heads[f], Q = h.at(s, raw), d = h.rest.flatMap((p, i) => (PLACES[place](h, p) ? [way === 'wide' ? 2 * Math.sign(p[0]) * (Q[i][0] - p[0]) : way === 'up' ? Q[i][1] - p[1] : Q[i][2] - p[2]] : [])).sort((a, b) => Math.abs(b) - Math.abs(a));
  const n = Math.max(3, Math.round(d.length / 10)); expect(d.length, place).toBeGreaterThan(20); return d.slice(0, n).reduce((a, b) => a + b, 0) / n;
}
/** [slider, where, which way, the least, in mm; under 0 = the other way] */
const REACH: readonly [string, string, 'wide' | 'up' | 'out', number][] = [
  ['jawWide', 'jaw', 'wide', 6], ['jawNarrow', 'jaw', 'wide', -5], ['faceSquare', 'jaw', 'wide', 10], ['faceLong', 'chin', 'up', -7], ['chinLong', 'chin', 'up', -9], ['chinShort', 'chin', 'up', 5], ['chinStrong', 'chin', 'out', 5],
  ['noseWide', 'nose', 'wide', 9], ['noseNarrow', 'nose', 'wide', -4], ['mouthWide', 'mouth', 'wide', 7], ['mouthSmall', 'mouth', 'wide', -6], ['mouthHigh', 'mouth', 'up', 3.5], ['mouthLow', 'mouth', 'up', -3.5],
];
describe.each(['hero-one', 'cast-one'])('%s: a face slider at its end', (f) => {
  it.each(REACH)('%s moves the %s %s by %d mm or more', (k, place, way, least) => { const got = moved(f, { [k]: 1 }, place, way); console.info(`${f} ${k} ${place} ${got.toFixed(1)}`); if (least < 0) expect(got).toBeLessThanOrEqual(least); else expect(got).toBeGreaterThanOrEqual(least); });
  it('Eyes tilt up lifts the outside of the eye over the inside, Eyes tilt down drops it; narrow and heavy go as far as their opposites', () => {
    // the lids' own places: what a blink moves, its inner and its outer third
    const h = heads[f], shut = h.at({ eyeBlinkLeft: 1 }, true), lid = h.rest.map((p, i) => ({ p, i, d: p[1] - shut[i][1] })).filter((q) => q.d > 3), X = lid.map((q) => Math.abs(q.p[0])), a = Math.min(...X), b = Math.max(...X), y = lid.reduce((s, q) => s + q.p[1], 0) / lid.length, side = Math.sign(lid[0].p[0]);
    const eye = h.rest.map((p, i) => ({ x: p[0] * side, p, i })).filter((q) => q.x > a - 9 && q.x < b + 9 && Math.abs(q.p[1] - y + 4) < 10 && q.p[2] > h.front - 45), rise = (k: string, inner: boolean): number => { const Q = h.at({ [k]: 1 }), d = eye.filter((q) => (inner ? q.x < a + 3 : q.x > b - 3)).map((q) => Q[q.i][1] - q.p[1]).sort((m, n) => Math.abs(n) - Math.abs(m)), n = Math.max(3, Math.round(d.length / 10)); return d.slice(0, n).reduce((m, v) => m + v, 0) / n; };
    expect(rise('eyesUpturned', false) - rise('eyesUpturned', true)).toBeGreaterThan(1.5); expect(rise('eyesDownturned', false) - rise('eyesDownturned', true)).toBeLessThan(-1.5);
    const top = lid.filter((q) => q.d > 8), open = (k: string): number => { const Q = h.at({ [k]: 1 }); return top.reduce((m, q) => m + Q[q.i][1] - q.p[1], 0) / top.length; }; expect(open('eyesRound')).toBeGreaterThan(1); expect(open('eyesSmall')).toBeLessThan(-0.9);
  });
  it('the mouth goes up and down between a nose and a chin that stay; thin lips come 3 mm closer and stay shut; the bow has its two peaks', () => {
    const h = heads[f], mid = (k: string, lo: number, hi: number, x0 = 0, x1 = 6): number[] => { const Q = h.at({ [k]: 1 }); return h.rest.flatMap((p, i) => (Math.abs(p[0]) >= x0 && Math.abs(p[0]) < x1 && p[1] > h.mouth + lo && p[1] < h.mouth + hi && p[2] > h.front - 32 ? [Q[i][1] - p[1]] : [])); };
    for (const k of ['mouthHigh', 'mouthLow']) { expect(Math.max(...mid(k, h.nose - h.mouth - 1, h.nose - h.mouth + 8).map(Math.abs)), `${k} nose`).toBeLessThan(1); expect(Math.max(...mid(k, h.chin - h.mouth, h.chin - h.mouth + 10).map(Math.abs)), `${k} chin`).toBeLessThan(1); }
    const thin = mid('lipsThin', -18, 18, 0, 14); expect(Math.max(...thin) - Math.min(...thin)).toBeGreaterThan(3); expect(Math.max(...mid('lipsBow', 2, 18, 2, 12))).toBeGreaterThan(1.2); expect(Math.min(...mid('lipsFlat', 2, 18, 2, 12))).toBeLessThan(-1.2);
  });
  it('Length makes a face longer, not wider at the jaw', () => { expect(Math.abs(moved(f, { faceLong: 1 }, 'jaw', 'wide'))).toBeLessThan(4); expect(moved(f, { faceLong: 1 }, 'jaw', 'wide', true), 'the file’s own').toBeGreaterThan(7); });
  it('(the control: the files’ own jaw shape alone leaves the jaw where it was)', () => {
    const h = heads[f]; expect(h.at({})).toEqual(h.rest); expect(Math.abs(moved(f, { jawWide: 1.5 }, 'jaw', 'wide', true))).toBeLessThan(4); expect(moved(f, { jawWide: 1.5 }, 'chin', 'wide', true)).toBeGreaterThan(9);
  });
});
it('a face without those sliders is what it was, and the starting faces that change are these', () => {
  const plain = (k: string): boolean => !Object.keys(SHAPE_ALSO).some((s) => humanShapes(START_FACES.find((q) => q.id === k)!.shapes)[s]);
  expect(START_FACES.filter((q) => plain(q.id)).map((q) => q.label)).toEqual(['Round and warm', 'Wide mouth', 'Silver', 'Open and bright']);
  expect(Object.keys(SHAPE_ALSO).every((k) => k in FINE_SHAPES || k === 'faceLong')).toBe(true); expect(shapeAmounts({ faceSquare: 1, chinLong: 1, faceHeart: 1, noseFlat: 1 })).toEqual({ faceSquare: 1, chinLong: 1, faceHeart: 1, noseAquiline: -0.8 });
});
