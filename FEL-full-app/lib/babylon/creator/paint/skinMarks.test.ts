// THE SKIN'S OWN MARKS (lane/builder-bar, 2026-12-25): where they sit, that they have no seams, that nothing is drawn without them, and what a face stays like.
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { NullEngine, Scene, SceneLoader, type Mesh } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { ATOMS, type Atom } from './bodyChart';
import { chartForBody, faceOf, surfaceForBody, surfaceMapSteps } from './surfaceMap';
import type { SurfaceMap } from './rasterise';
import { compileLayers, compositeDirty, type ChartInfo } from './composite';
import { marksAt, type FaceFrame } from './skinMarks';
import type { SkinSurface } from './skinSurface';
import type { CreatorSkin } from '../../../creator/look/doc';
import { TONES } from '../../../creator/look/skin';

const SIZE = 1024;
interface B { S: SkinSurface; map: SurfaceMap; info: ChartInfo; F: FaceFrame }
const bodies: Record<string, B> = {};
beforeAll(async () => {
  for (const sex of ['male', 'female']) {
    const g = await SceneLoader.ImportMeshAsync('', `data:model/gltf-binary;base64,${readFileSync(`public/models/candidates/fel-kit-${sex}.glb`).toString('base64')}`, '', new Scene(new NullEngine()), undefined, '.glb'), m = g.meshes.find((q) => q.name === 'Body') as Mesh;
    const a = chartForBody(m)!, it = surfaceMapSteps(m, a, SIZE)!; let map!: SurfaceMap; for (;;) { const r = it.next(); if (r.done) { map = r.value; break; } }
    bodies[sex] = { S: surfaceForBody(m)!, map, info: { radius: a.groups.map((q) => q.radius), extent: a.extent }, F: faceOf(m, g.meshes.find((q) => q.name === 'eyes') as Mesh)! };
  }
}, 60_000);
const rgb = (h: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as [number, number, number];
const draw = (b: B, K: CreatorSkin | null, tone = '#C08661'): Uint8Array => {
  const out = new Uint8Array(SIZE * SIZE * 4), n = b.map.tiles.n;
  compositeDirty({ map: b.map, base: null, flat: rgb(tone), tint: [1, 1, 1], out, aa: b.map.metresPerTexel, radius: b.info.radius }, compileLayers([], b.info, { target: 'skin', suit: false, aa: 0.001, skin: { surface: b.S, map: b.map }, own: K ? { K, F: b.F } : null }), new Uint8Array(n * n).fill(1));
  return out;
};
const share = (b: B, plain: Uint8Array, out: Uint8Array, atom: Atom): number => { const l = ATOMS.indexOf(atom) + 1; let n = 0, k = 0; for (let i = 0; i < SIZE * SIZE; i++) if (b.map.label[i] === l) { n++; if (Math.abs(out[i * 4 + 1] - plain[i * 4 + 1]) > 3) k++; } return k / n; };

describe('skin marks', () => {
  it('the face is found on both bodies: eyes a hand apart, the nose under them', () => { for (const { F } of Object.values(bodies)) { expect(F.half).toBeGreaterThan(0.025); expect(F.half).toBeLessThan(0.035); expect(Math.abs(F.x)).toBeLessThan(0.002); expect(F.k).toBeGreaterThan(0.85); expect(F.k).toBeLessThan(1.35); } });
  it('no marks: nothing is compiled, and a tone rule alone draws nothing', () => { const b = bodies.male; expect(compileLayers([], b.info, { target: 'skin', suit: false, aa: 0.001, skin: { surface: b.S, map: b.map }, own: { K: { tone: 2 }, F: b.F } })).toEqual([]); expect(compileLayers([], b.info, { target: 'garment', suit: false, aa: 0.001, skin: { surface: b.S, map: b.map }, own: { K: { moles: 1 }, F: b.F } })).toEqual([]); });
  it('stubble, lines and scars stay on the face; freckles crowd on it and thin out below', () => {
    for (const b of Object.values(bodies)) {
      const plain = draw(b, null), s = draw(b, { stubble: 1, lines: 1, scars: ['brow', 'cheek', 'forehead', 'chin', 'lip'] }), f = draw(b, { freckles: 1 });
      expect(share(b, plain, s, 'face')).toBeGreaterThan(0.1); for (const a of ['torsoFront', 'torsoBack', 'forearmL', 'handR', 'shinL'] as const) expect(share(b, plain, s, a), a).toBe(0);
      expect(share(b, plain, f, 'face')).toBeGreaterThan(share(b, plain, f, 'torsoBack')); expect(share(b, plain, f, 'forearmL')).toBeGreaterThan(share(b, plain, f, 'shinL'));
    }
  }, 60_000);
  it('has no seam: two places a hair apart carry the same marks, whatever part each is counted to', () => {
    const { F } = bodies.male, a = new Float32Array(4), c = new Float32Array(4); let n = 0;
    for (let i = 0; i < 4000; i++) { const x = ((i * 37) % 200) / 200 - 0.5, y = 0.4 + ((i * 53) % 300) / 300, z = ((i * 71) % 100) / 500; marksAt({ patches: 0.6 }, F, x, y, z, 5, 0.0005, a); marksAt({ patches: 0.6 }, F, x + 1e-5, y, z, 4, 0.0005, c); if (Math.abs(a[1] - c[1]) > 0.1) n++; }
    expect(n).toBeLessThan(8);
  });
  it('never grey: on every tone, with every mark at full, the skin keeps a person\'s hue', () => {
    const b = bodies.female;
    for (const tone of [TONES.rosy[0], TONES.even[5], TONES.golden[8], TONES.even[11]]) {
      const out = draw(b, { freckles: 1, moles: 1, lines: 1, flush: 1, stubble: 1, scars: ['cheek'] }, tone); let grey = 0, n = 0;
      for (let i = 0; i < SIZE * SIZE; i += 7) if (b.map.label[i]) { n++; if (!(out[i * 4] > out[i * 4 + 1] && out[i * 4 + 1] >= out[i * 4 + 2] - 2)) grey++; }
      expect(grey / n, tone).toBeLessThan(0.002);
    }
  }, 60_000);
  it('the same person every time, and another scatter when asked', () => { const b = bodies.male, a = draw(b, { moles: 1 }), c = draw(b, { moles: 1 }), d = draw(b, { moles: 1, seed: 1 }); expect(Buffer.compare(Buffer.from(a), Buffer.from(c))).toBe(0); expect(Buffer.compare(Buffer.from(a), Buffer.from(d))).not.toBe(0); }, 60_000);
});
