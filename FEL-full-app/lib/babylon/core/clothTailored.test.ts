import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import sharp from 'sharp';
import { AssetContainer, Mesh, NullEngine, PBRMaterial, RawTexture, Scene, VertexData } from '@babylonjs/core';
import { CLOTH_TAILORED, allTailored, isTailored, letGo, rivalSetUrl, tailoredSetUrl, tuckShorts, uniformSetUrl, wholeIndices } from './clothTailored';
import { isLockedMode } from '../scene/lookPolicy';
import { sportKitDefault } from './sportKitDefaults';
import { kitBodyOf, noSewnIn, parseGarmentSet, type SetGarment } from './kitGarmentSet';

const read = (f: string): SetGarment[] => { const b = readFileSync(`public${f}`); return parseGarmentSet(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer); };
const glbMeshNames = (f: string): string[] => { const b = readFileSync(f), j = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()) as { nodes: { name?: string; mesh?: number }[] }; return j.nodes.filter((n) => n.mesh != null).map((n) => n.name ?? ''); };
/** Points at one place are one point (a seam splits them for the chart). */
function welded(g: SetGarment): Uint32Array {
  const at = new Map<string, number>(), w = new Uint32Array(g.positions.length / 3);
  for (let v = 0; v < w.length; v++) { const k = [0, 1, 2].map((c) => Math.round(g.positions[v * 3 + c] * 2e3)).join(); if (!at.has(k)) at.set(k, at.size); w[v] = at.get(k)!; }
  return g.indices.map((i) => w[i]);
}

describe('the tailor\'s garments (art.clothTailored)', () => {
  it('ships on (the owner, 2026-12-29)', () => { expect(CLOTH_TAILORED).toBe(1); });
  it('gives each kit body its set, the light one to phones and far copies, and leaves other bodies and quality-phase copies alone', () => {
    const of = (u: string) => tailoredSetUrl(u, kitBodyOf(u));
    expect(of('/models/candidates/fel-kit-male.glb')).toBe('/models/kits/sets/fel-kit-male.tailored.glb');
    expect(of('/models/candidates/fel-kit-female.mobile.glb')).toBe('/models/kits/sets/fel-kit-female.tailored.mobile.glb');
    expect(of('/models/candidates/fel-kit-female.mobile-ktx2.glb')).toBe('/models/kits/sets/fel-kit-female.tailored.mobile.glb');
    expect(of('/models/candidates/fel-kit-male.lod1.glb')).toBe('/models/kits/sets/fel-kit-male.tailored.mobile.glb');
    expect(of('/models/candidates/fel-kit-male.lod3.glb')).toBeNull();
    expect(rivalSetUrl('/models/rivals/umber.glb', false)).toBe('/models/kits/sets/rivals/umber.tailored.glb');
    expect(rivalSetUrl('/models/rivals/umber.glb', true)).toBe('/models/kits/sets/rivals/umber.tailored.mobile.glb');
    expect(rivalSetUrl('/models/rivals/umber.lod2.glb', false)).toBeNull();
    expect(rivalSetUrl('/models/candidates/fel-kit-male.glb', false)).toBeNull();
    expect(of('/models/candidates/fel-kit-male.fabric.glb')).toBeNull();
    expect(of('/models/rivals/umber.glb')).toBeNull();
  });
  it('a rival keeps the shirt colour its own file ships, and its shorts stay white for the game to tint', async () => {
    const middle = async (bytes: Uint8Array): Promise<number[]> => { const { data, info } = await sharp(Buffer.from(bytes)).removeAlpha().raw().toBuffer({ resolveWithObject: true }); return [0, 1, 2].map((c) => { const v = Array.from({ length: data.length / info.channels }, (_, k) => data[k * info.channels + c]).sort((x, y) => x - y); return v[v.length >> 1]; }); };
    for (const who of ['ace', 'echo', 'tusk', 'volt']) {
      const b = readFileSync(`public/models/rivals/${who}.glb`), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n).toString()); const mesh = j.nodes.find((q: { name?: string; mesh?: number }) => q.mesh != null && q.name?.startsWith('Kit_tops_')).mesh;
      const t = j.textures[j.materials[j.meshes[mesh].primitives[0].material].pbrMetallicRoughness.baseColorTexture.index], v = j.bufferViews[j.images[t.extensions?.EXT_texture_webp?.source ?? t.source].bufferView];
      const ships = await middle(b.subarray(28 + n + (v.byteOffset ?? 0), 28 + n + (v.byteOffset ?? 0) + v.byteLength));
      for (const g of read(`/models/kits/sets/rivals/${who}.tailored.mobile.glb`)) {
        const is = await middle(g.fabric!.color!.bytes);
        if (g.tailored!.cloth === 'shorts') expect(Math.max(...is) - Math.min(...is), who).toBeLessThan(6);
        else is.forEach((c, k) => { expect(c, `${who} ${ships} ${is}`).toBeLessThan(ships[k] + 12); expect(c, `${who} ${ships} ${is}`).toBeGreaterThan(ships[k] * .7 - 4); });
      }
    }
  });
  it('football fetches its own shirt, no other mode does (baseball\'s is off: it tears in the stance), and each file holds the two, sewn on the T-shirt', () => {
    const u = '/models/candidates/fel-kit-male.mobile.glb';
    expect(uniformSetUrl(u, kitBodyOf(u), 'football')).toBe('/models/kits/sets/fel-kit-male.uniforms.tailored.mobile.glb');
    for (const m of ['onevone', 'dunk', 'baseball', 'derby', null]) expect(uniformSetUrl(u, kitBodyOf(u), m)).toBeNull();
    expect(uniformSetUrl('/models/rivals/ace.glb', null, 'football')).toBeNull();
    for (const who of ['male', 'female']) for (const tier of ['', '.mobile']) {
      const set = read(`/models/kits/sets/fel-kit-${who}.uniforms.tailored${tier}.glb`), names = glbMeshNames(`public/models/candidates/fel-kit-${who}.glb`);
      expect(set.map((g) => [g.items[0], g.mode])).toEqual([['top_football', 'replace'], ['top_baseball', 'add']]);
      for (const g of set) { expect(names).toContain(g.mode === 'add' ? g.target : 'Kit_tops_top_lab'); expect(g.indices.length / 3).toBeLessThanOrEqual(tier ? 1800 : 8000); expect(g.uv2 != null).toBe(g.items[0] === 'top_football'); }
    }
  });
  it('leaves out the shorts that lie well under a tailored shirt while one is worn, and gives them back under any other top', () => {
    const scene = new Scene(new NullEngine());
    for (const who of ['male', 'female']) {
      const set = read(`/models/kits/sets/fel-kit-${who}.tailored.mobile.glb`), g = set.find((q) => q.slot === 'shorts')!, [a, n] = g.tailored!.tuck!, m = new Mesh(who, scene), vd = new VertexData();
      vd.positions = g.positions; vd.normals = g.normals; vd.indices = g.indices; vd.applyToMesh(m); m.metadata = { felTailored: g.tailored };
      const whole = Array.from(m.getIndices()!), ys = (from: number, to: number) => whole.slice(from * 3, to * 3).map((v) => g.positions[v * 3 + 1]);
      expect(n).toBeGreaterThan(40); const mean = (v: number[]) => v.reduce((x, y) => x + y, 0) / v.length; expect(mean(ys(a, a + n))).toBeGreaterThan(mean(ys(0, a)) + 0.1);   // the waist, not the legs
      expect(tuckShorts(m, true)).toBe(true); expect(m.getIndices()!.length).toBe(whole.length - n * 3); expect(Array.from(wholeIndices(m)!)).toEqual(whole);
      expect(tuckShorts(m, true)).toBe(true); expect(m.getIndices()!.length).toBe(whole.length - n * 3);
      expect(tuckShorts(m, false)).toBe(false); expect(Array.from(m.getIndices()!)).toEqual(whole);
    }
    scene.dispose();
  });
  it('gives back the pictures of the clothes it replaced, but never one still worn or one that is not the body\'s own', () => {
    const scene = new Scene(new NullEngine()), c = new AssetContainer(scene), tex = () => RawTexture.CreateRGBATexture(new Uint8Array(4), 1, 1, scene), gone: string[] = [];
    const old = tex(), shared = tex(), library = tex(), a = new PBRMaterial('a', scene), b = new PBRMaterial('b', scene);
    for (const [n, t] of Object.entries({ old, shared, library })) t.onDisposeObservable.add(() => gone.push(n));
    b.albedoTexture = shared; a.albedoTexture = tex(); c.materials.push(a, b); c.textures.push(old, shared);
    letGo(c, [old, shared, library]);
    expect(gone).toEqual(['old']); expect(c.textures).toEqual([shared]); scene.dispose();
  });
  it('leaves the locked modes their clothes: Karate Endless "exactly as it is" (owner, 2026-12-29), asked before a file is fetched and before one is put on', () => {
    for (const id of ['karate', 'physics_arena', 'physics_arena_3v3']) { expect(isLockedMode(id), id).toBe(true); expect(noSewnIn(id), id).toBe(true); }
    for (const id of ['karate-vs', 'showdown', 'duel', 'mixedcombat', 'onevone', null, undefined, '']) expect(isLockedMode(id), String(id)).toBe(false);
    const src = readFileSync('lib/babylon/core/kitGarmentSet.ts', 'utf8'); expect(src.match(/tailoredFor\(url\)/g)).toHaveLength(2);
    expect(src).toContain('...(noSewnIn(runningMode()) ? [] : tailoredFor(url))]) void fetchSet(u)'); expect(src).toContain('...(noSewnIn(sceneModeId(container.scene)) ? [] : tailoredFor(url))]');
  });
  it('leaves baseball and the derby the clothes they had, everybody in them: the sewn shirts open at the back shoulder in the batting stance (scripts/probes/clothes-check)', () => {
    for (const id of ['baseball', 'derby']) { expect(noSewnIn(id), id).toBe(true); expect(sportKitDefault(id).tops).toBe('top_lab'); }
    for (const id of ['football', 'tennis', 'city', 'dunk', 'onevone', null]) expect(noSewnIn(id), String(id)).toBe(false);
  });
  it('marks what it dressed', () => {
    expect(isTailored({ metadata: { felTailored: { side: 1 } } })).toBe(true);
    expect(isTailored({ metadata: null })).toBe(false);
    expect(allTailored([])).toBe(false);
  });
  for (const body of ['male', 'female'] as const) for (const tier of ['', '.mobile'] as const) describe(`${body}${tier || ' (computers)'}`, () => {
    const set = read(`/models/kits/sets/fel-kit-${body}.tailored${tier}.glb`);
    it('holds the court short, the hoops jersey and the two T-shirts, inside the limits of docs/CAST-ONE.md', () => {
      expect(set.map((g) => g.items.join())).toEqual(['shorts_court,shorts_glitch', 'top_basketball', 'top_lab,top_bonds']);
      const tris = (i: number) => set[i].indices.length / 3;
      if (tier) { expect(tris(0) + tris(1)).toBeLessThanOrEqual(3400); expect(tris(0) + tris(2)).toBeLessThanOrEqual(3400); }
      else { expect(tris(0)).toBeLessThanOrEqual(6000); expect(tris(1)).toBeLessThanOrEqual(8000); expect(tris(2)).toBeLessThanOrEqual(8000); }
      for (const g of set) { expect(g.mode).toBe('replace'); expect(g.tailored).toBeTruthy(); expect(g.fabric?.color).toBeTruthy(); expect(!!g.fabric?.normal).toBe(!tier); expect(!!g.fabric?.folds).toBe(!tier); }   // a phone wears one picture a garment
    });
    it('is sewn: no edge has three faces, and the open edges are only the turned-in insides (neck, arms or cuffs, hem; waist, two legs)', () => {
      for (const [k, g] of set.entries()) {
        const I = welded(g), n = new Map<string, number>(), next = new Map<number, number[]>();
        for (let t = 0; t < I.length; t += 3) for (const [a, b] of [[I[t], I[t + 1]], [I[t + 1], I[t + 2]], [I[t + 2], I[t]]]) { if (a === b) continue; const key = a < b ? `${a}:${b}` : `${b}:${a}`; n.set(key, (n.get(key) ?? 0) + 1); }
        for (const [key, c] of n) { expect(c).toBeLessThanOrEqual(2); if (c === 1) { const [a, b] = key.split(':').map(Number); (next.get(a) ?? next.set(a, []).get(a)!).push(b); (next.get(b) ?? next.set(b, []).get(b)!).push(a); } }
        let loops = 0; const seen = new Set<number>();
        for (const s of next.keys()) { if (seen.has(s)) continue; loops++; const q = [s]; while (q.length) { const a = q.pop()!; if (seen.has(a)) continue; seen.add(a); q.push(...next.get(a)!); } }
        expect(loops, g.name).toBe(k === 0 ? 3 : 4);
      }
    });
    it('weighs each point fully, on bones of the rig', () => {
      for (const g of set) { expect(g.jointNames.length).toBe(22); for (let v = 0; v < g.weights.length; v += 4) expect(g.weights[v] + g.weights[v + 1] + g.weights[v + 2] + g.weights[v + 3]).toBeCloseTo(1, 3); }
    });
  });
  it('every rival has the carried garments on its own body: a top and shorts, sharing the kit set\'s folds', () => {
    const who = readdirSync('public/models/rivals').filter((f) => /^[a-z]+\.glb$/.test(f)).map((f) => f.slice(0, -4)); expect(who.length).toBe(24);
    for (const w of who) for (const phone of [false, true]) {
      const set = read(rivalSetUrl(`/models/rivals/${w}.glb`, phone)!), names = new Set(glbMeshNames(`public/models/rivals/${w}.glb`));
      expect(set.map((g) => g.slot).sort(), w).toEqual(['shorts', 'tops']);
      for (const g of set) {
        expect(names.has(g.target), `${w} ${g.target}`).toBe(true); expect(g.fabric?.color).toBeTruthy();
        if (phone) expect(g.indices.length / 3).toBeLessThanOrEqual(g.slot === 'shorts' ? 560 : 860); else { expect(g.tailored?.share?.[0]).toMatch(/fel-kit-(fe)?male\.tailored\.glb$/); expect(g.fabric?.normal ?? null).toBeNull(); }
      }
    }
  });
});
