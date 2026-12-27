// lane/art-on (2026-12-26): what a phone loads with the eight quality switches on. ui.phoneFullBodies 0 = the light files.
import { readFileSync } from 'node:fs';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { NullEngine, Scene, SceneLoader } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { setFeelOverride, setFeelSession, setFeelUser, resetFeelForTests } from '@/lib/feel-panel/feel';

const h = vi.hoisted(() => ({ face: {} as Record<string, unknown>, coily: false }));
vi.mock('@/lib/babylon/core/playerIdentity', async (orig) => {
  const real = await orig<typeof import('@/lib/babylon/core/playerIdentity')>();
  return { ...real, resolveIdentity: vi.fn(async () => { const id = real.identityFrom(null, { body: 'kit-male', guest: true } as never, null); return { ...id, custom: true, face: { ...id.face, ...h.face }, creator: h.coily ? { v: 1, parts: [], paint: [], colours: {}, shape: { face: {}, body: {} }, flags: {}, hair: { coachCoily: true } } as never : null }; }) };
});
import { CharacterLibrary } from '@/lib/babylon/core/CharacterLibrary';
import { DEFAULT_HERO_URL } from '@/lib/babylon/core/athleteRoster';
import { lookNeedsFaceCopy } from '@/lib/babylon/core/faceMorphs';
import { fabricLoadUrl } from '@/lib/babylon/core/clothingFabricSwitch';

const asked: string[] = [], real = SceneLoader.LoadAssetContainerAsync.bind(SceneLoader);
beforeAll(() => {
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 404, json: async () => null })));
  vi.spyOn(SceneLoader, 'LoadAssetContainerAsync').mockImplementation(((root: string, file: string, scene: Scene) => { asked.push(root + file); return real('', 'data:model/gltf-binary;base64,' + readFileSync('public' + root + file).toString('base64'), scene, undefined, '.glb'); }) as never);
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterAll(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); resetFeelForTests(); });
afterEach(() => { h.face = {}; h.coily = false; asked.length = 0; resetFeelForTests(); });

const EIGHT = ['closetBuilderTabs', 'closetFaceMorphs', 'heightSilhouette', 'clothingFabric', 'stylizedShading', 'cleanRigging', 'anatomicalSculpt', 'muscleDeformation'];
let hairMaps: string[] = [];
async function spawn(tier: string, mode: string, full = 0): Promise<{ file: string; coachHair: number; coachMaps: number }> {
  setFeelUser(true); setFeelSession(null); for (const k of EIGHT) setFeelOverride(`ui.${k}`, 1); setFeelOverride('ui.phoneFullBodies', full); setFeelOverride('art.heroOne', 0);
  const scene = new Scene(new NullEngine()); scene.metadata = { felTier: tier, felModeId: mode };
  const c = await CharacterLibrary.spawn(scene, DEFAULT_HERO_URL, { role: 'player' });
  const out = { file: asked.find((u) => /\/fel-kit-male[^/]*\.glb$/.test(u) && !/sets/.test(u))!.split('/').pop()!, coachHair: c.meshes.filter((m) => /^CoachHair_/.test(m.name)).length, coachMaps: scene.textures.filter((t) => /coach_coily/i.test(t.name)).length }; hairMaps = scene.textures.map((t) => t.name).filter((n) => /hair/i.test(n));
  scene.dispose(); return out;
}

it('a sculpted copy wears the photographed skin of the tone the player picked, and keeps its own relief', async () => {
  setFeelUser(true); setFeelSession(null); for (const k of EIGHT) setFeelOverride(`ui.${k}`, k === 'anatomicalSculpt' ? 1 : 0); setFeelOverride('art.heroOne', 0);
  const scene = new Scene(new NullEngine()); scene.metadata = { felTier: 'desktop', felModeId: 'onevone' };
  const c = await CharacterLibrary.spawn(scene, DEFAULT_HERO_URL, { role: 'player' }), skin = c.meshes.find((m) => /^Body(_c\d+)?$/.test(m.name))!.material as unknown as { metadata: { felSkin?: string }; bumpTexture: { name: string }; albedoTexture: { name: string } };
  expect(asked[0]).toMatch(/fel-kit-male\.sculpt\.glb$/); expect(skin.metadata.felSkin).toBeTruthy();
  expect(skin.albedoTexture.name).toMatch(/\/models\/skins\//); expect(skin.bumpTexture.name).not.toMatch(/detail-normal/); scene.dispose();
}, 60_000);

describe('a phone in a match', () => {
  it('a plain look loads the very file it loads with every switch off', async () => {
    expect(await spawn('mobile', 'onevone')).toEqual({ file: 'fel-kit-male.mobile.glb', coachHair: 0, coachMaps: 0 });
  }, 60_000);
  it('a look with a face feature loads the face copy, without the coach hairstyle it does not wear', async () => {
    h.face = { nose: 'Wide' };
    expect(await spawn('mobile', 'onevone')).toEqual({ file: 'fel-kit-male.mobile.face.glb', coachHair: 0, coachMaps: 0 });
  }, 60_000);
  it('a player who wears the coach hairstyle has it', async () => {
    h.coily = true; const r = await spawn('mobile', 'onevone');
    expect([r.file, r.coachHair]).toEqual(['fel-kit-male.mobile.face.glb', 1]); expect(r.coachMaps).toBeGreaterThan(0);
    // only its colour (5.6 MB), and the kit's own hairstyles give theirs back (8.4 MB): 17 MB on top would break the 3v3 row
    expect(hairMaps).toEqual([expect.stringMatching(/coach_coily.*Base Color/i)]);
  }, 60_000);
  it('3v3: however many face features are about, one body at most is the face copy, the player\'s own', async () => {
    setFeelUser(true); setFeelSession(null); for (const k of EIGHT) setFeelOverride(`ui.${k}`, 1); setFeelOverride('ui.phoneFullBodies', 0); setFeelOverride('art.heroOne', 0); h.face = { nose: 'Wide', mouth: 'Full' };
    const scene = new Scene(new NullEngine()); scene.metadata = { felTier: 'mobile', felModeId: 'threevthree' };
    await CharacterLibrary.spawn(scene, DEFAULT_HERO_URL, { role: 'player' }); for (let i = 0; i < 5; i++) await CharacterLibrary.spawn(scene, DEFAULT_HERO_URL, { role: 'opponent', rosterSeed: `other ${i}` });
    const bodies = asked.filter((u) => /\/models\/candidates\/fel-kit-/.test(u)).map((u) => u.split('/').pop()!); scene.dispose();
    expect(bodies.filter((u) => u.includes('.face')), bodies.join()).toEqual(['fel-kit-male.mobile.face.glb']); expect(asked.length).toBeGreaterThan(5);   // (the others wear the roster's bodies)
  }, 120_000);
  it('at 1, and on a computer, the full copies load', async () => {
    expect((await spawn('mobile', 'onevone', 1)).file).toBe('fel-kit-male.mobile.face.fabric.glb'); asked.length = 0;
    expect((await spawn('desktop', 'onevone')).file).toBe('fel-kit-male.face.fabric.glb');
  }, 120_000);
});

// step 5 of the brief: the new bodies with the eight on are the new bodies with the eight off
describe.each([['desktop', 'hero-one.glb'], ['mobile', 'hero-one.mobile.glb']])('the finished body (art.heroOne) on a %s', (tier, file) => {
  it('asks for no copy of today\'s body, is not shaded twice, and nothing bends it', async () => {
    const seen = [];
    for (const on of [0, 1]) {
      setFeelUser(true); setFeelSession(null); for (const k of EIGHT) setFeelOverride(`ui.${k}`, on); setFeelOverride('ui.phoneFullBodies', on); setFeelOverride('art.heroOne', 2); asked.length = 0;
      const scene = new Scene(new NullEngine()); scene.metadata = { felTier: tier, felModeId: 'onevone' };
      const c = await CharacterLibrary.spawn(scene, DEFAULT_HERO_URL, { role: 'player' });
      seen.push({ asked: asked.map((u) => u.split('/').pop()), steps: scene.onAfterAnimationsObservable.observers.length, height: c.root.scaling.y,
        plugins: scene.materials.map((m) => `${m.name.replace(/_c\d+/, '')}: ${((m.pluginManager as unknown as { _plugins?: { name: string }[] })?._plugins ?? []).map((p) => p.name).sort().join(' ')}`).sort() });
      scene.dispose();
    }
    expect(seen[0].asked).toContain(file); expect(seen[0].asked.join(' ')).not.toMatch(/fel-kit/); expect(seen[1]).toEqual(seen[0]);
  }, 120_000);
});

it('says which looks need the face copy, and which files stay light', () => {
  const plain = { faceShape: 'Round', brows: 'Natural', eyeShape: 'Almond', mouth: 'Neutral', nose: 'Straight' };
  expect(lookNeedsFaceCopy(null)).toBe(false); expect(lookNeedsFaceCopy({ face: plain })).toBe(false);
  expect(lookNeedsFaceCopy({ face: { ...plain, sliders: { jawOpen: 0.4 } } })).toBe(false);
  expect(lookNeedsFaceCopy({ face: { ...plain, sliders: { noseWidth: -0.3 } } })).toBe(true); expect(lookNeedsFaceCopy({ face: { ...plain, eyeShape: 'Hooded' } })).toBe(true);
  expect(fabricLoadUrl('/models/coach/fel-elijah-coach.prep2.mobile.glb', true)).toBe('/models/coach/fel-elijah-coach.prep2.mobile.glb');
  expect(fabricLoadUrl('/models/coach/fel-elijah-coach.prep2.glb', true)).toBe('/models/coach/fel-elijah-coach.prep2.fabric.glb');
});
