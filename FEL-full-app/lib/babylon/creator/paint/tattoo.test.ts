// TATTOOS IN THE SKIN (lane/builder-bar, 2026-12-25): one whole piece over a joint or a part's edge, in proportion; sleeves that close; ink that leaves skin showing.
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { NullEngine, Scene, SceneLoader, type Mesh } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { ATOMS, GROUPS } from './bodyChart';
import { chartForBody, surfaceForBody, surfaceMapSteps, wrapForBody } from './surfaceMap';
import type { SurfaceMap } from './rasterise';
import { compileLayers, compositeDirty, type ChartInfo } from './composite';
import { ART_SIZE, inkArt, isWrapArt, sampleInk } from './tattooArt';
import { frameAt, layOut, spotAt, stencilAt, type SkinSurface } from './skinSurface';
import { TATTOO_ART, type PaintLayer } from '../../../creator/look/doc';
import { sanitizePaintLayer } from '../../../creator/look/sanitize';
import { TATTOO_LABELS, newLayer, updateLayer } from '../../../creator/look/paint';

const SIZE = 1024;
interface B { S: SkinSurface; map: SurfaceMap; info: ChartInfo }
const bodies: Record<string, B> = {};
beforeAll(async () => {
  for (const sex of ['male', 'female']) {
    const g = await SceneLoader.ImportMeshAsync('', `data:model/gltf-binary;base64,${readFileSync(`public/models/candidates/fel-kit-${sex}.glb`).toString('base64')}`, '', new Scene(new NullEngine()), undefined, '.glb'), m = g.meshes.find((q) => q.name === 'Body') as Mesh;
    const a = chartForBody(m)!, b = wrapForBody(m)!, it = surfaceMapSteps(m, a, SIZE, b)!; let map!: SurfaceMap; for (;;) { const r = it.next(); if (r.done) { map = r.value; break; } }
    bodies[sex] = { S: surfaceForBody(m)!, map, info: { radius: a.groups.map((q) => q.radius), extent: a.extent, wrap: { radius: b.groups.map((q) => q.radius), extent: b.extent, round: b.wrap! } } };
  }
}, 60_000);
const T = (over: Record<string, unknown>): PaintLayer => sanitizePaintLayer({ id: 't', type: 'tattoo', art: 'compass', region: 'forearmLeft', colours: ['#101010'], ...over })!;
const draw = (b: B, layers: PaintLayer[], base = 1): Uint8Array => {
  const out = new Uint8Array(SIZE * SIZE * 4), n = b.map.tiles.n;
  compositeDirty({ map: b.map, base: null, flat: [base, base, base], tint: [1, 1, 1], out, aa: b.map.metresPerTexel, radius: b.info.radius }, compileLayers(layers, b.info, { target: 'skin', suit: false, aa: b.map.metresPerTexel, skin: { surface: b.S, map: b.map } }), new Uint8Array(n * n).fill(1));
  return out;
};

describe('the starter set', () => {
  it('every design is drawn, has a name, keeps to its square (a piece) or meets itself (a sleeve), and is not a solid block', () => {
    for (const id of TATTOO_ART) {
      const A = inkArt(id); let ink = 0; let bad = 0; for (const v of A.line) { ink += v; if (!(v >= 0 && v <= 1)) bad++; } expect(bad).toBe(0);
      expect(TATTOO_LABELS[id]).toBeTruthy(); expect(ink / A.line.length, id).toBeGreaterThan(0.01); expect(ink / A.line.length, id).toBeLessThan(0.85); expect(A.tile).toBe(isWrapArt(id));
      const p = new Float32Array(3), q = new Float32Array(3); let worst = 0;
      for (let i = 0; i < 64; i++) { const y = (i / 64) * 2 - 1; if (A.tile) { sampleInk(A, -1, y, p); sampleInk(A, 1, y, q); worst = Math.max(worst, Math.abs(p[0] - q[0])); } else expect(sampleInk(A, 1.001, y, p)).toBe(false); }
      expect(worst, id).toBeLessThan(1e-3);
    }
    expect(ART_SIZE).toBe(256);
  }, 60_000);
});

describe('the stencil', () => {
  // the places a tattoo goes, several of them across the edge of a body part: [region, x, y, the size of the design's half (m)]
  const PLACES: [string, number, number, number][] = [['forearm', 0.5, 0.5, 0.05], ['elbow', 0.2, 0.95, 0.05], ['shoulder', 0.5, 0.9, 0.07], ['chest', 0.75, 0.8, 0.07], ['back', 0.5, 0.75, 0.12], ['thigh', 0.4, 0.6, 0.08], ['calf', 0.9, 0.7, 0.06], ['neck', 0.75, 0.25, 0.03]];
  const REGION: Record<string, [string, string, boolean]> = { forearm: ['armL', 'forearmL', false], elbow: ['armL', 'forearmL', false], shoulder: ['armL', 'upperArmL', false], chest: ['torso', 'torsoFront', false], back: ['torso', 'torsoBack', true], thigh: ['legL', 'thighL', false], calf: ['legL', 'shinL', false], neck: ['head', 'neck', false] };
  for (const sex of ['male', 'female']) it(`${sex}: distances on the stencil are the skin's own, and it reaches all the way across`, () => {
    const { S } = bodies[sex];
    for (const [name, x, y, r] of PLACES) {
      const [g0, atom, back] = REGION[name], g = GROUPS.findIndex((q) => q === g0), a = ATOMS.indexOf(atom as never), e = S.chart.extent, R = S.chart.groups[g].radius;
      const s = spotAt(S, g, ((x - 0.5) * 2 * e[a * 4 + (back ? 3 : 2)]) / R + (back ? Math.PI : 0), e[a * 4] + y * (e[a * 4 + 1] - e[a * 4]))!, uv = layOut(S, s, frameAt(S, g, s), r * 1.42);
      // every edge inside the design: as long on the stencil as on the skin
      const ratio: number[] = []; let lost = 0, seen = 0;
      for (let v = 0; v < S.at.length - 1; v++) {
        const d = Math.hypot(S.Q[v * 3] - s.p[0], S.Q[v * 3 + 1] - s.p[1], S.Q[v * 3 + 2] - s.p[2]), n = S.N[v * 3] * s.n[0] + S.N[v * 3 + 1] * s.n[1] + S.N[v * 3 + 2] * s.n[2];
        if (d < r * 0.8 && n > 0.2) { seen++; if (Number.isNaN(uv[v * 2])) lost++; }
        if (Number.isNaN(uv[v * 2]) || Math.hypot(uv[v * 2], uv[v * 2 + 1]) > r) continue;
        for (let k = S.at[v]; k < S.at[v + 1]; k++) { const q = S.to[k]; if (q < v || Number.isNaN(uv[q * 2])) continue; const L = Math.hypot(S.Q[v * 3] - S.Q[q * 3], S.Q[v * 3 + 1] - S.Q[q * 3 + 1], S.Q[v * 3 + 2] - S.Q[q * 3 + 2]); if (L > 0.002) ratio.push(Math.hypot(uv[v * 2] - uv[q * 2], uv[v * 2 + 1] - uv[q * 2 + 1]) / L); }
      }
      ratio.sort((m, n) => m - n); const pc = (u: number): number => ratio[Math.floor(u * (ratio.length - 1))];
      expect(ratio.length, name).toBeGreaterThan(20); expect(pc(0.5), name).toBeGreaterThan(0.93); expect(pc(0.5), name).toBeLessThan(1.07); expect(pc(0.05), `${name} squeezed`).toBeGreaterThan(0.7); expect(pc(0.95), `${name} stretched`).toBeLessThan(1.35);
      expect(lost / Math.max(1, seen), `${name} holes`).toBeLessThan(0.06);
    }
  }, 30_000);
  it('asks for the same place twice, lays it out once', () => { const { S, map } = bodies.male, g = GROUPS.indexOf('armL'); expect(stencilAt(S, map, g, 0, -0.3, 0.05)).toBe(stencilAt(S, map, g, 0, -0.3, 0.049)); });
});

describe('a tattoo on a body', () => {
  const labels = (b: B, out: Uint8Array): Set<string> => { const s = new Map<string, number>(); for (let i = 0; i < SIZE * SIZE; i++) if (b.map.label[i] && out[i * 4] < 200) { const k = ATOMS[b.map.label[i] - 1]; s.set(k, (s.get(k) ?? 0) + 1); } return new Set([...s].filter(([, n]) => n > 25).map(([k]) => k)); };
  it('runs over the elbow and over the shoulder in one piece, where a stamp is cut', () => {
    for (const b of Object.values(bodies)) {
      expect(labels(b, draw(b, [T({ at: { x: 0.5, y: 0.97, scale: 1 } })]))).toEqual(new Set(['forearmL', 'upperArmL']));
      const top = labels(b, draw(b, [T({ region: 'upperArmLeft', at: { x: 0.5, y: 0.93, scale: 1.4 } })])); expect(top.has('upperArmL') && (top.has('torsoFront') || top.has('torsoBack'))).toBe(true);
    }
  }, 60_000);
  it('sits in the skin: skin shows through the blackest line, on every tone, and a darker skin stays darker under it', () => {
    let last = 256;
    for (const base of [0.95, 0.75, 0.55, 0.35]) { const out = draw(bodies.male, [T({ art: 'bandSolid', region: 'forearmLeft', at: { x: 0.5, y: 0.5, scale: 1 } })], base); let least = 255; for (let i = 0; i < SIZE * SIZE; i++) if (bodies.male.map.label[i]) least = Math.min(least, out[i * 4]); expect(least).toBeGreaterThan(18); expect(least).toBeLessThan(base * 255 * 0.62); expect(least).toBeLessThan(last); last = least; }
  }, 60_000);
  it('a sleeve covers the arm all the way round, fades at its ends, and mirrored it is on both arms', () => {
    const b = bodies.female, one = draw(b, [T({ art: 'sleeveGeo', region: 'armLeft' })]), two = draw(b, [T({ art: 'sleeveGeo', region: 'armLeft', mirror: true })]), share = (o: Uint8Array, atom: string): number => { let n = 0, k = 0; for (let i = 0; i < SIZE * SIZE; i++) if (b.map.label[i] === ATOMS.indexOf(atom as never) + 1) { n++; if (o[i * 4] < 245) k++; } return k / n; };
    expect(share(one, 'forearmL')).toBeGreaterThan(0.8); expect(share(one, 'upperArmL')).toBeGreaterThan(0.7); expect(share(one, 'forearmR')).toBe(0); expect(share(one, 'handL')).toBe(0); expect(share(two, 'forearmR')).toBeGreaterThan(0.8);
  }, 60_000);
  it('is never on clothes, and without the skin to lay it on it draws nothing', () => {
    const l = T({ surface: 'both' }); expect([l.surface, l.wrap]).toEqual(['skin', 2]);
    expect(compileLayers([l], bodies.male.info, { target: 'garment', suit: false, aa: 0.001 })).toEqual([]); expect(compileLayers([l], bodies.male.info, { target: 'skin', suit: false, aa: 0.001 })).toEqual([]);
    expect(sanitizePaintLayer({ id: 'x', type: 'tattoo', art: 'nope', region: 'neck', colours: ['#000'] })).toBeNull();
  });
  it('the editor makes one, changes its design, and turning it into a fill leaves no design behind', () => {
    const l = newLayer([], 'tattoo', ['#101010'])!; expect([l.type, l.art, l.surface, l.wrap]).toEqual(['tattoo', 'rose', 'skin', 2]);
    expect(updateLayer([l], l.id, { art: 'koi' })[0].art).toBe('koi'); expect('art' in updateLayer([l], l.id, { type: 'fill' })[0]).toBe(false);
  });
  it('only the tiles under it are drawn again when it moves', () => {
    const b = bodies.male, n = b.map.tiles.n, o = { target: 'skin' as const, suit: false, aa: 0.001, skin: { surface: b.S, map: b.map } };
    const A = compileLayers([T({ at: { x: 0.5, y: 0.5, scale: 0.6 } })], b.info, o)[0]; expect(A.ink!.on[0].at.size).toBeLessThan(n * n * 0.03); expect(A.sig).not.toBe(compileLayers([T({ at: { x: 0.52, y: 0.5, scale: 0.6 } })], b.info, o)[0].sig);
  });
});
