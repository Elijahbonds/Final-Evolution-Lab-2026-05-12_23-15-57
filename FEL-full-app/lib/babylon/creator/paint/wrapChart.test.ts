// THE SECOND CHART on the real bodies (lane/builder-bar, 2026-12-25): one forearm tattoo, drawn once and in proportion, and every layer saved before drawn where it was.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { NullEngine, Scene, SceneLoader, type Mesh } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { ATOMS, ATOM_COUNT, ATOM_GROUP, GROUPS, GROUP_COUNT, classify, roundAt, type BodyChart, type SkinInput } from './bodyChart';
import { chartForBody, fullIndices, restSkin, surfaceMapSteps, wrapForBody } from './surfaceMap';
import type { SurfaceMap } from './rasterise';
import { compileLayers, compositeDirty, type ChartInfo } from './composite';
import { sanitizePaintLayer } from '../../../creator/look/sanitize';
import type { PaintLayer } from '../../../creator/look/doc';

const BODIES = {
  man: 'public/models/candidates/fel-kit-male.glb', woman: 'public/models/candidates/fel-kit-female.glb',
  finished: 'public/models/players/hero-one/hero-one.glb', finishedPhone: 'public/models/players/hero-one/hero-one.mobile.glb',
};
const SIZE = 1024;
const load = async (file: string): Promise<Mesh> => {
  const s = new Scene(new NullEngine());
  const g = await SceneLoader.ImportMeshAsync('', `data:model/gltf-binary;base64,${readFileSync(file).toString('base64')}`, '', s, undefined, '.glb');
  return g.meshes.find((m) => m.name === 'Body') as Mesh;
};
const run = (it: Generator<void, SurfaceMap, void>): SurfaceMap => { for (;;) { const r = it.next(); if (r.done) return r.value; } };
const info = (a: BodyChart, b: BodyChart | null): ChartInfo => ({ radius: a.groups.map((g) => g.radius), extent: a.extent, wrap: b?.wrap ? { radius: b.groups.map((g) => g.radius), extent: b.extent, round: b.wrap } : null });
const draw = (map: SurfaceMap, chart: ChartInfo, layers: PaintLayer[]): Uint8Array => {
  const out = new Uint8Array(SIZE * SIZE * 4), n = map.tiles.n;
  compositeDirty({ map, base: null, flat: [1, 1, 1], tint: [1, 1, 1], out, aa: map.metresPerTexel, radius: chart.radius }, compileLayers(layers, chart, { target: 'skin', suit: false, aa: map.metresPerTexel }), new Uint8Array(n * n).fill(1));
  return out;
};
const layer = (over: Record<string, unknown>): PaintLayer => sanitizePaintLayer({ id: 'l1', type: 'stamp', stamp: 'circle', region: 'forearmLeft', surface: 'skin', colours: ['#000000'], at: { x: 0.5, y: 0.55, scale: 0.45 }, ...over })!;
/** The skin area inked (m²), its middle, how wide and tall it is ON THE SKIN, and how many separate pieces it is in. */
const inked = (mesh: Mesh, skin: SkinInput, out: Uint8Array): { area: number; pieces: number; long: number; short: number } => {
  const uv = mesh.getVerticesData('uv')!, F = fullIndices(mesh)!, P = skin.P;
  const pts: number[][] = []; let area = 0;
  for (let i = 0; i + 2 < F.length; i += 3) {
    const v = [F[i], F[i + 1], F[i + 2]], e = [1, 2].map((k) => [0, 1, 2].map((q) => P[v[k] * 3 + q] - P[v[0] * 3 + q]));
    const A = Math.hypot(e[0][1] * e[1][2] - e[0][2] * e[1][1], e[0][2] * e[1][0] - e[0][0] * e[1][2], e[0][0] * e[1][1] - e[0][1] * e[1][0]) / 2;
    const n = Math.max(1, Math.ceil(Math.sqrt(A) / 0.0015)); let hit = 0;
    for (let a = 0; a < n; a++) for (let b = 0; b < n - a; b++) {
      const x = (a + 1 / 3) / n, y = (b + 1 / 3) / n, z = 1 - x - y, u = uv[v[0] * 2] * z + uv[v[1] * 2] * x + uv[v[2] * 2] * y, w = uv[v[0] * 2 + 1] * z + uv[v[1] * 2 + 1] * x + uv[v[2] * 2 + 1] * y;
      const o = (Math.min(SIZE - 1, Math.floor(w * SIZE)) * SIZE + Math.min(SIZE - 1, Math.floor(u * SIZE))) * 4;
      if (out[o] < 128) { hit++; pts.push([0, 1, 2].map((q) => P[v[0] * 3 + q] * z + P[v[1] * 3 + q] * x + P[v[2] * 3 + q] * y)); }
    }
    area += (A * hit) / ((n * (n + 1)) / 2);
  }
  // pieces: points within 8 mm of each other are one
  const seen = new Uint8Array(pts.length); let pieces = 0;
  for (let i = 0; i < pts.length; i++) {
    if (seen[i]) continue; pieces++; const q = [i]; seen[i] = 1;
    while (q.length) { const a = pts[q.pop()!]; for (let j = 0; j < pts.length; j++) if (!seen[j] && Math.hypot(pts[j][0] - a[0], pts[j][1] - a[1], pts[j][2] - a[2]) < 0.008) { seen[j] = 1; q.push(j); } }
  }
  // its longest and its shortest reach across: the farthest pair of points, and the spread square to it
  let long = 0, d = [1, 0, 0]; const sub = pts.filter((_, i) => i % Math.max(1, Math.floor(pts.length / 400)) === 0);
  for (const a of sub) for (const b of sub) { const l = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); if (l > long) { long = l; d = [(a[0] - b[0]) / l, (a[1] - b[1]) / l, (a[2] - b[2]) / l]; } }
  return { area, pieces, long, short: long ? (4 * area) / (Math.PI * long) : 0 };
};

describe('the chart that follows the elbow', () => {
  for (const [who, file] of Object.entries(BODIES)) {
    it(`${who}: a round forearm tattoo is one round piece of the size it says, all the way round the arm`, async () => {
      const body = await load(file), first = chartForBody(body)!, second = wrapForBody(body)!, skin = restSkin(body)!;
      const map = run(surfaceMapSteps(body, first, SIZE, second)!), chart = info(first, second);
      const want = Math.PI * 0.027 ** 2;   // 12 cm x 0.45 across
      for (const x of [0.5, 0.25, 0.75, 0.38, 0.62]) {
        const m = inked(body, skin, draw(map, chart, [layer({ wrap: 2, at: { x, y: 0.55, scale: 0.45 } })]));
        expect(m.pieces, `x ${x}`).toBe(1);
        expect(m.area / want, `x ${x} area`).toBeGreaterThan(0.72); expect(m.area / want, `x ${x} area`).toBeLessThan(1.3);
        expect(m.long / m.short, `x ${x} shape`).toBeLessThan(1.45);
      }
    }, 60_000);

    it(`${who}: no skin of an arm or leg is folded over another on it, and a limb closes on itself`, async () => {
      const body = await load(file), second = wrapForBody(body)!, skin = restSkin(body)!, F = fullIndices(body)!, c = classify(second, skin);
      for (const limb of ['armL', 'armR', 'legL', 'legR'] as const) {
        const g = GROUPS.indexOf(limb); let up = 0, down = 0;
        for (let i = 0; i + 2 < F.length; i += 3) {
          const v = [F[i], F[i + 1], F[i + 2]];
          if (!v.every((q) => { let w = 0; for (let a = 0; a < ATOM_COUNT; a++) if (ATOM_GROUP[a] === g && !ATOMS[a].startsWith('hand')) w += c.atomW[q * ATOM_COUNT + a]; return w > 0.6; })) continue;
          const wr = (a: number): number => a - 2 * Math.PI * Math.floor((a + Math.PI) / (2 * Math.PI)), A = v.map((q) => c.ang[q * GROUP_COUNT + g]), T = v.map((q) => c.t[q * GROUP_COUNT + g]), R = roundAt(second, g, T[0]);
          const s = (wr(A[1] - A[0]) * R * (T[2] - T[0]) - wr(A[2] - A[0]) * R * (T[1] - T[0])) / 2;
          if (s > 0) up += s; else down -= s;
        }
        expect(Math.min(up, down) / Math.max(up, down), limb).toBeLessThan(0.012);
      }
    }, 60_000);
  }

  it('a layer saved before (no chart named) is drawn to the byte as it was, alone or beside a new one, and keeps no new field', async () => {
    for (const file of [BODIES.man, BODIES.woman]) {
      const body = await load(file), first = chartForBody(body)!, second = wrapForBody(body)!;
      const old = [
        layer({}), layer({ id: 'l2', region: 'armRight', stamp: 'star', mirror: true, at: { x: 0.3, y: 0.4, rot: 25, scale: 1, stretch: 1.3 } }),
        layer({ id: 'l3', type: 'pattern', stamp: undefined, pattern: 'web', region: 'legLeft' }), layer({ id: 'l4', type: 'text', text: 'TEAM', region: 'torsoBack' }),
      ];
      for (const l of old) expect('wrap' in l).toBe(false);
      const before = draw(run(surfaceMapSteps(body, first, SIZE)!), info(first, null), old);
      const map = run(surfaceMapSteps(body, first, SIZE, second)!);
      expect(Buffer.compare(draw(map, info(first, second), old), before)).toBe(0);
      // a new tattoo on the other shin changes only the other shin
      const both = draw(map, info(first, second), [...old, layer({ id: 'l5', region: 'shinRight', wrap: 2 })]), shin = ATOMS.indexOf('shinR') + 1;
      let moved = 0, elsewhere = 0;
      for (let i = 0; i < SIZE * SIZE; i++) if (both[i * 4] !== before[i * 4]) { if (map.label[i] === shin) moved++; else elsewhere++; }
      expect(moved).toBeGreaterThan(50); expect(elsewhere).toBe(0);
    }
  }, 60_000);
});
