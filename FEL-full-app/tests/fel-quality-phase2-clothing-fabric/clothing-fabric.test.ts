// lane/fel-quality-phase2-clothing-fabric: fabric copies load only while ui.clothingFabric is on, and a ranked or standard-frame
// load whose plain body fails never falls back to a silhouette copy.
import { readFileSync, statSync } from 'node:fs';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { NullEngine, Scene, SceneLoader } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { FEEL_KNOB_BY_ID } from '@/lib/feel-panel/knobs';
import { CharacterLibrary } from '@/lib/babylon/core/CharacterLibrary';
import { faceFarLodUrl, faceMorphLoadUrl } from '@/lib/babylon/core/faceMorphSwitch';
import { garmentSetsFor } from '@/lib/babylon/core/kitGarmentSet';
import { isBuilderBodyUrl, isCoachBodyUrl, kitOfSilhouetteCopy } from '@/lib/babylon/core/heightSilhouetteSwitch';
import { CLOTHING_FABRIC, fabricCopyOf, fabricLoadUrl, sourceOfFabricCopy } from '@/lib/babylon/core/clothingFabricSwitch';

const realLoad = SceneLoader.LoadAssetContainerAsync.bind(SceneLoader);
const asked: string[] = [];
let fail = new Set<string>();
let kitData = '';
beforeAll(() => {
  kitData = `data:model/gltf-binary;base64,${readFileSync('public/models/candidates/fel-kit-male.glb').toString('base64')}`;
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, json: async () => null, arrayBuffer: async () => new ArrayBuffer(0) })));
  vi.spyOn(SceneLoader, 'LoadAssetContainerAsync').mockImplementation(((root: string, file: string, scene: Scene) => {
    const url = `${root}${file}`;
    asked.push(url);
    if (fail.has(url)) return Promise.reject(new Error('404'));
    return realLoad('', kitData, scene, undefined, '.glb');
  }) as never);
});
afterEach(() => { resetFeelForTests(); asked.length = 0; fail = new Set(); });

const fabricOn = () => { setFeelUser(true); setFeelSession(null); setFeelOverride('ui.clothingFabric', 1); };
const silOn = () => { setFeelUser(true); setFeelSession(null); setFeelOverride('ui.heightSilhouette', 1); };

function glbJson(file: string) {
  const b = readFileSync(file);
  const jl = b.readUInt32LE(12);
  return JSON.parse(b.subarray(20, 20 + jl).toString('utf8'));
}
function garmentMats(file: string, re: RegExp) {
  const js = glbJson(file);
  const out: { name: string; mat: any; uv: boolean }[] = [];
  for (const n of js.nodes) {
    if (n.mesh == null || !re.test(n.name ?? '')) continue;
    for (const pr of js.meshes[n.mesh].primitives) out.push({ name: n.name, mat: js.materials[pr.material], uv: pr.attributes.TEXCOORD_0 != null });
  }
  return out;
}

describe('clothing fabric', () => {
  it('ships off by default and leaves the other builder switches off', () => {
    expect(CLOTHING_FABRIC).toBe(0);
    expect(FEEL_KNOB_BY_ID.get('ui.clothingFabric')?.def).toBe(0);
    expect(FEEL_KNOB_BY_ID.get('ui.heightSilhouette')?.def).toBe(0);
    expect(FEEL_KNOB_BY_ID.get('ui.closetFaceMorphs')?.def).toBe(0);
    expect(FEEL_KNOB_BY_ID.get('ui.closetBuilderTabs')?.def).toBe(0);
    const u = '/models/candidates/fel-kit-male.glb';
    expect(fabricLoadUrl(u)).toBe(u);
    expect(faceMorphLoadUrl(u, false)).toBe(u);
  });

  it('loads fabric copies of the kit bodies, the coach body, the garment sets and the top packs while on', () => {
    fabricOn();
    const bodies = [
      '/models/candidates/fel-kit-male.glb', '/models/candidates/fel-kit-female.glb',
      '/models/candidates/fel-kit-male.mobile.glb', '/models/candidates/fel-kit-female.lod2.face.glb',
      '/models/coach/fel-elijah-coach.prep2.glb', '/models/coach/fel-elijah-coach.prep2.mobile.glb',
    ];
    for (const u of bodies) {
      const f = fabricCopyOf(u)!;
      expect(f).toBe(u.replace(/\.glb$/, '.fabric.glb'));
      expect(sourceOfFabricCopy(f)).toBe(u);
      expect(faceMorphLoadUrl(u, false)).toBe(f);
      expect(statSync(`public${f}`).size).toBeGreaterThan(0);
    }
    expect(faceMorphLoadUrl('/models/elijah-meshy.glb', false)).toBe('/models/elijah-meshy.glb');
    const fab = '/models/candidates/fel-kit-male.fabric.glb';
    expect(isBuilderBodyUrl(fab)).toBe(true);
    expect(isCoachBodyUrl('/models/coach/fel-elijah-coach.prep2.fabric.glb')).toBe(true);
    expect(garmentSetsFor(fab, { shorts: true, jerseys: true })).toEqual([
      '/models/kits/sets/fel-kit-male.shorts1p.fabric.glb',
      '/models/kits/sets/fel-kit-male.jerseys.fabric.glb',
    ]);
    for (const u of ['/models/kits/sets/fel-kit-male.shorts1p.fabric.glb', '/models/kits/sets/fel-kit-female.jerseys.fabric.glb', '/models/kits/top_baseball.fabric.glb', '/models/kits/top_football.fabric.glb']) {
      expect(statSync(`public${u}`).size).toBeGreaterThan(0);
    }
    silOn();
    setFeelOverride('ui.clothingFabric', 1);
    const sil = '/models/candidates/fel-kit-male.silhouette.fabric.glb';
    expect(faceMorphLoadUrl('/models/candidates/fel-kit-male.glb', false)).toBe(sil);
    expect(kitOfSilhouetteCopy(sil)).toBe('/models/candidates/fel-kit-male.glb');
    expect(faceFarLodUrl(sil)).toBe('/models/candidates/fel-kit-male.lod3.silhouette.fabric.glb');
    expect(garmentSetsFor(sil, { shorts: true, jerseys: true })).toEqual([
      '/models/kits/sets/fel-kit-male.shorts1p.silhouette.fabric.glb',
      '/models/kits/sets/fel-kit-male.jerseys.silhouette.fabric.glb',
    ]);
  });

  it('gives the kit tops and shorts, the sets, the packs and the coach garments albedo, normal and ORM maps', () => {
    const files: [string, RegExp][] = [
      ['public/models/candidates/fel-kit-male.fabric.glb', /^Kit_(tops|shorts)_/],
      ['public/models/candidates/fel-kit-female.fabric.glb', /^Kit_(tops|shorts)_/],
      ['public/models/candidates/fel-kit-male.silhouette.fabric.glb', /^Kit_(tops|shorts)_/],
      ['public/models/kits/sets/fel-kit-male.jerseys.fabric.glb', /^Kit_tops_/],
      ['public/models/kits/sets/fel-kit-female.shorts1p.fabric.glb', /^Kit_shorts_/],
      ['public/models/kits/top_baseball.fabric.glb', /^Kit_tops_/],
      ['public/models/kits/top_football.fabric.glb', /^Kit_tops_/],
      ['public/models/coach/fel-elijah-coach.prep2.fabric.glb', /^(Top_compression|Bottom_training_shorts|Shoe_lowcut)$/],
    ];
    for (const [file, re] of files) {
      const gs = garmentMats(file, re);
      expect(gs.length).toBeGreaterThan(0);
      for (const g of gs) {
        expect(g.uv).toBe(true);
        const pbr = g.mat.pbrMetallicRoughness;
        expect(pbr.baseColorTexture).toBeTruthy();
        expect(pbr.metallicRoughnessTexture).toBeTruthy();
        expect(g.mat.normalTexture).toBeTruthy();
      }
    }
  });

  it('falls back to the picked body, never a silhouette copy, when a standard-frame plain body will not load', async () => {
    silOn();
    const scene = new Scene(new NullEngine());
    scene.metadata = { felTier: 'desktop', felModeId: 'onevone' };
    fail = new Set(['/models/candidates/fel-kit-male.glb']);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await CharacterLibrary.spawn(scene, '/models/candidates/fel-kit-male.glb', { identity: false, role: 'player' } as any).catch(() => null);
    warn.mockRestore();
    scene.dispose();
    const bodies = asked.filter((u) => /fel-kit-male/.test(u));
    expect(bodies[0]).toBe('/models/candidates/fel-kit-male.glb');
    expect(bodies.some((u) => u.includes('.silhouette.glb'))).toBe(false);
  });

  it('falls back to the picked body, never a silhouette copy, when a ranked plain body will not load', async () => {
    silOn();
    const scene = new Scene(new NullEngine());
    scene.metadata = { felTier: 'desktop', felRanked: true };
    fail = new Set(['/models/candidates/fel-kit-male.glb']);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await CharacterLibrary.spawn(scene, '/models/candidates/fel-kit-male.glb', { identity: false, role: 'player' } as any).catch(() => null);
    warn.mockRestore();
    scene.dispose();
    const bodies = asked.filter((u) => /fel-kit-male/.test(u));
    expect(bodies[0]).toBe('/models/candidates/fel-kit-male.glb');
    expect(bodies.some((u) => u.includes('.silhouette.glb'))).toBe(false);
  });
});
