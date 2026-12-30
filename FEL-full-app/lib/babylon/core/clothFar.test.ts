// art.clothFar: the tailor's shirt on the Coast's townsfolk's light bodies. No heavier than the shirt it takes the place of, theirs alone, there alone (lane/cloth-bar, 2026-12-30; on since the same day).
import fs from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { CLOTH_FAR, FAR_FOLK, farSetUrl } from './clothTailored';
import { parseGarmentSet } from './kitGarmentSet';
import { MODES } from '../modes/registry';

type Glb = { buffers: unknown[]; nodes: { name?: string; mesh?: number }[]; meshes: { primitives: { attributes: Record<string, number>; indices: number; material: number }[] }[]; accessors: { count: number; bufferView: number }[]; bufferViews: { byteLength: number; byteStride?: number; byteOffset?: number }[]; materials: { pbrMetallicRoughness: { baseColorTexture: { index: number } } }[]; textures: { extensions: Record<string, { source: number }> }[]; images: { bufferView: number }[] };
const json = (f: string): Glb => { const b = fs.readFileSync(f); return JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()); };
const old = (who: string): { tris: number; bytes: number } => {
  const j = json(`public/models/rivals/${who}.lod2.glb`), p = j.meshes[j.nodes.find((n) => n.name?.startsWith('Kit_tops') && n.mesh != null)!.mesh!].primitives[0];
  const views = new Map(Object.values(p.attributes).map((a) => [j.accessors[a].bufferView, j.accessors[a].count * (j.bufferViews[j.accessors[a].bufferView].byteStride ?? 0)])), n = j.accessors[p.indices].count;
  const image = j.images[j.textures[j.materials[p.material].pbrMetallicRoughness.baseColorTexture.index].extensions.KHR_texture_basisu.source];
  return { tris: n / 3, bytes: [...views.values()].reduce((a, b) => a + b, 0) + n * 2 + j.bufferViews[image.bufferView].byteLength };
};
const file = (who: string): string => `public/models/kits/sets/far/${who}.far.glb`;
const parse = (f: string) => { const b = fs.readFileSync(f); return parseGarmentSet(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer); };

afterEach(() => resetFeelForTests());
describe('the townsfolk\'s sewn shirt on a phone', () => {
  it('ships on; at 0 nothing is asked for', () => { expect(CLOTH_FAR).toBe(1); expect(farSetUrl('/models/rivals/tusk.lod2.glb', 'coast_zone')).not.toBeNull(); setFeelUser(true); setFeelSession(null); setFeelOverride('art.clothFar', 0); for (const w of FAR_FOLK) expect(farSetUrl(`/models/rivals/${w}.lod2.glb`, 'coast_zone')).toBeNull(); });
  it('at 1: these four, on this body file, on the Coast and in no other mode', () => {
    setFeelUser(true); setFeelSession(null); setFeelOverride('art.clothFar', 1); expect(Object.keys(MODES)).toContain('coast_zone');
    for (const w of FAR_FOLK) {
      expect(farSetUrl(`/models/rivals/${w}.lod2.glb`, 'coast_zone')).toBe(`/models/kits/sets/far/${w}.far.glb`); expect(fs.existsSync(file(w))).toBe(true);
      for (const u of [`/models/rivals/${w}.glb`, `/models/rivals/${w}.lod1.glb`]) expect(farSetUrl(u, 'coast_zone')).toBeNull();
      for (const m of [...Object.keys(MODES).filter((k) => k !== 'coast_zone'), 'karate-vs', null, undefined]) expect(farSetUrl(`/models/rivals/${w}.lod2.glb`, m), String(m)).toBeNull();
    }
    expect(farSetUrl('/models/rivals/ace.lod2.glb', 'coast_zone')).toBeNull();
    setFeelOverride('art.clothTailored', 0); expect(farSetUrl('/models/rivals/tusk.lod2.glb', 'coast_zone')).toBeNull();
  });
  for (const who of FAR_FOLK) it(`${who}: no more triangles or bytes than the shirt in the body file, and it is a shirt`, () => {
    const was = old(who), [g, ...more] = parse(file(who)); expect(more).toEqual([]); expect(was.tris).toBeGreaterThan(100);
    expect(g.indices.length / 3).toBeLessThanOrEqual(was.tris); expect(fs.statSync(file(who)).size).toBeLessThanOrEqual(was.bytes);
    const n = g.positions.length / 3; expect(Math.max(...g.indices)).toBeLessThan(n); expect(g.fabric?.color).toBeTruthy();
    for (let i = 0; i < n; i++) { expect(Math.hypot(...g.normals.slice(i * 3, i * 3 + 3))).toBeCloseTo(1, 1); expect(g.weights.slice(i * 4, i * 4 + 4).reduce((a, b) => a + b, 0)).toBeCloseTo(1, 4); }
  });
  for (const who of FAR_FOLK) it(`${who}: as large as the full phone shirt it was thinned from (through the wrong skeleton it came out a tenth too small, inside the body)`, () => {
    const [g] = parse(file(who)), f = parse(`public/models/kits/sets/rivals/${who}.tailored.mobile.glb`).find((q) => q.name === g.name)!;
    const size = (p: Float32Array, c: number): number => { let lo = 9, hi = -9; for (let i = c; i < p.length; i += 3) { lo = Math.min(lo, p[i]); hi = Math.max(hi, p[i]); } return hi - lo; };
    for (const c of [0, 1]) { const r = size(g.positions, c) / size(f.positions, c); expect(r).toBeGreaterThan(0.96); expect(r).toBeLessThan(1.1); }
  });
});
