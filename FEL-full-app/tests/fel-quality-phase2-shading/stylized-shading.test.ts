import { readdirSync, readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '@babylonjs/loaders/glTF';
import {
  Color3,
  DirectionalLight,
  Mesh,
  NullEngine,
  PBRMaterial,
  Scene,
  SceneLoader,
  ShaderLanguage,
  Skeleton,
  Texture,
  TransformNode,
  Vector3,
  AssetContainer,
} from '@babylonjs/core';
import { setFeelUser, setFeelSession, setFeelOverride, resetFeelForTests } from '@/lib/feel-panel/feel';
import { expectShipped, onlyPhase2 } from '../quality/phase2Switches';
import { FEEL_KNOB_BY_ID } from '@/lib/feel-panel/knobs';
import { SKIN_TONES } from '@/lib/closet/wearable-catalog';
import { stylizedShadingOn } from '@/lib/babylon/core/stylizedShadingSwitch';
import {
  classifyShadingSurface,
  detectLightingMood,
  FelStylizedShadingPlugin,
  mountStylizedShading,
  RIM_OWN,
  rimShare,
  STYLIZED_RIM_COLORS,
  STYLIZED_SHADING_PLUGIN_NAME,
  STYLIZED_SHADING_PROFILES,
  stylizedRampTone,
  stylizedRimWeight,
} from '@/lib/babylon/core/stylizedShading';
import { applySetFabric, type SetGarment } from '@/lib/babylon/core/kitGarmentSet';
import { CharacterLibrary } from '@/lib/babylon/core/CharacterLibrary';
import { KIT_BODY_URL } from '@/lib/babylon/core/heroBody';

function makeFakeContainer(scene: Scene, tag: string): AssetContainer {
  const container = new AssetContainer(scene);
  const root = new TransformNode(`root_${tag}`, scene);
  const mesh = new Mesh(`Kit_Body_${tag}`, scene);
  mesh.parent = root;
  const mat = new PBRMaterial(`Skin_Mat_${tag}`, scene);
  mesh.material = mat;
  const skel = new Skeleton(`skel_${tag}`, `skel_${tag}`, scene);
  container.rootNodes.push(root);
  container.meshes.push(mesh);
  container.materials.push(mat);
  container.skeletons.push(skel);
  // Stub instantiateModelsToScene so CharacterLibrary.spawn can run cleanly in NullEngine.
  container.instantiateModelsToScene = () => ({
    rootNodes: [root],
    skeletons: [skel],
    animationGroups: [],
    dispose: () => { root.dispose(); },
  });
  return container;
}

const WRITES_ALBEDO = /surfaceAlbedo(\.\w+)?\s*[-+*/]?=(?!=)/;

describe('Quality Phase 2 #11 — stylized shading (Option B) + Cyber N-1/N-2/N-3 polish', () => {
  beforeEach(() => {
    onlyPhase2();
  });

  afterEach(() => {
    resetFeelForTests(); setFeelUser(true); setFeelSession(null);
    vi.restoreAllMocks();
  });

  it('ships ui.stylizedShading and the switches before it as the owner turned them on (2026-12-26), with plain player copy', () => {
    expectShipped('ui.stylizedShading', 'ui.clothingFabric', 'ui.heightSilhouette');
    expect(stylizedShadingOn()).toBe(false);

    const knob = FEEL_KNOB_BY_ID.get('ui.stylizedShading');
    expect(knob).toBeDefined();
    expect(knob?.min).toBe(0);
    expect(knob?.max).toBe(1);
    const copy = `${knob?.label ?? ''} ${knob?.hint ?? ''}`;
    expect(copy).not.toMatch(/\b(inch|inches|nike|adidas|under armour|fortnite|overwatch|valorant|pixar|blender|mixamo|meshy)\b/i);

    setFeelOverride('ui.stylizedShading', 1);
    expect(stylizedShadingOn()).toBe(true);
  });

  it('classifies skin, hair, fabric, and untouched other surfaces accurately', () => {
    expect(classifyShadingSurface('fel_kit_body', 'Skin_Base')).toBe('skin');
    expect(classifyShadingSurface('Elijah_Head', 'Coach_Skin')).toBe('skin');
    expect(classifyShadingSurface('Hair_Afro', 'Hair_Dark')).toBe('hair');
    expect(classifyShadingSurface('Eyebrow_L', 'Brow_Mat')).toBe('hair');
    expect(classifyShadingSurface('Kit_tops_tee', 'Jersey_Mat')).toBe('fabric');
    expect(classifyShadingSurface('Top_Compression_ShortSleeve', 'Mat_Top')).toBe('fabric');
    expect(classifyShadingSurface('Bottom_Training_Shorts', 'Shorts_Fabric')).toBe('fabric');
    expect(classifyShadingSurface('Eye_Left', 'Iris_Mat')).toBe('other');
    expect(classifyShadingSurface('Teeth_Upper', 'Mouth_Mat')).toBe('other');
    expect(classifyShadingSurface('Contact_Shadow_Disc', 'Shadow')).toBe('other');
  });

  it('computes smooth shadow ramps, silhouette rim separation, and golden-hour vs gym moods', () => {
    const skin = STYLIZED_SHADING_PROFILES.skin;
    const low = stylizedRampTone(0.05, skin);
    const mid = stylizedRampTone(0.45, skin);
    const high = stylizedRampTone(0.95, skin);
    expect(low).toBeGreaterThanOrEqual(0.65);
    expect(mid).toBeGreaterThan(low);
    expect(high).toBeGreaterThan(mid);
    expect(high).toBeLessThanOrEqual(1.0);

    // Shadow-side grazing edge gets clear rim; lit front-facing or far (>22m) fades cleanly to 0.
    const edgeShadow = stylizedRimWeight(0.1, -0.5, 3.0, skin);
    const litFront = stylizedRimWeight(0.95, 0.8, 3.0, skin);
    const farAway = stylizedRimWeight(0.1, -0.5, 25.0, skin);
    expect(edgeShadow).toBeGreaterThan(0.1);
    expect(litFront).toBeLessThan(0.001);
    expect(farAway).toBe(0);

    expect(detectLightingMood({ r: 1.0, g: 0.86, b: 0.68 })).toBe('golden');
    expect(detectLightingMood({ r: 0.94, g: 0.96, b: 1.0 })).toBe('gym');
  });

  it('the rim never weighs more on a deep skin than on a middle one: it goes with the skin it lies on', () => {
    const lum = (h: string): number => { const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v > 0.04045 ? ((v + 0.055) / 1.055) ** 2.4 : v / 12.92)); return c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722; };
    const most = rimShare(lum('#C68642')) / lum('#C68642'); expect(rimShare(lum('#C68642'))).toBe(1);
    for (const t of SKIN_TONES) expect(rimShare(lum(t)) / lum(t), t).toBeLessThanOrEqual(most * 1.04);
    for (const P of Object.values(STYLIZED_SHADING_PROFILES)) expect(P.rimOwn).toBe(RIM_OWN);
  });

  it('the light a skin, a hair or a cloth takes from every side adds up to what plain light gives it, so the tone picked stays', () => {
    // over a half-turned ball in even steps of the light's angle: plain light beside the soft ramp at its level (the pictures behind it: scripts/probes/art-on/tone.py)
    for (const [k, P] of Object.entries(STYLIZED_SHADING_PROFILES)) {
      let was = 0, now = 0; for (let a = 0; a <= 100; a++) { const w = Math.cos((a / 100) * (Math.PI / 2)) * 0.5 + 0.5; was += w; now += w * (1 + (P.level * stylizedRampTone(w, P) / Math.max(w, 0.36) - 1) * P.rampStrength); }
      expect(now / was, k).toBeGreaterThan(0.7); expect(now / was, k).toBeLessThan(1.02);
    }
    expect(STYLIZED_SHADING_PROFILES.hair.hairHighlight).toBe(0);
    const engine = new NullEngine(), scene = new Scene(engine);   // so its power a pixel is left out of the shader
    for (const k of ['skin', 'hair', 'fabric'] as const) { const p = new FelStylizedShadingPlugin(new PBRMaterial(k, scene), k), d: Record<string, unknown> = {}; p.isEnabled = true; p.prepareDefines(d); expect(d).toEqual({ FEL_STYLIZED_SHADING: true, FEL_STYLE_HIGHLIGHT: false }); }
    scene.dispose(); engine.dispose();
  });

  it('stays off on a phone, where it made 3v3 slower, unless its own switch says so', () => {
    const engine = new NullEngine(), scene = new Scene(engine), m = new Mesh('Body', scene); m.material = new PBRMaterial('skin', scene); setFeelOverride('ui.stylizedShading', 1);
    const url = '/models/candidates/fel-kit-male.mobile.glb'; scene.metadata = { felModeId: 'threevthree', felTier: 'mobile' }; expect(mountStylizedShading(scene, [m], url)).toBeNull();
    setFeelOverride('ui.phoneLight', 1); const h = mountStylizedShading(scene, [m], url); expect(h).not.toBeNull(); h!.dispose(); setFeelOverride('ui.phoneLight', 0);
    scene.metadata = { felModeId: 'threevthree', felTier: 'desktop' }; const d = mountStylizedShading(scene, [m], url); expect(d).not.toBeNull(); d!.dispose(); scene.dispose(); engine.dispose();
  });

  it('is a zero-touch no-op when OFF, and mounts + restores skin/hair/fabric shading cleanly when ON', () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    const key = new DirectionalLight('sun', new Vector3(-0.4, -0.8, -0.4), scene);
    key.diffuse = new Color3(1.0, 0.85, 0.65); // golden hour

    const skinMesh = new Mesh('Body_Skin', scene);
    const skinMat = new PBRMaterial('Skin_Mat', scene);
    skinMat.roughness = 0.42;
    skinMat.metallic = 0.1;
    skinMat.clearCoat.isEnabled = true;
    skinMesh.material = skinMat;

    const hairMesh = new Mesh('Hair_Locs', scene);
    const hairMat = new PBRMaterial('Hair_Mat', scene);
    hairMat.roughness = 0.72;
    hairMat.metallic = 0.15;
    hairMesh.material = hairMat;

    const fabricMesh = new Mesh('Kit_tops_tee', scene);
    const fabricMat = new PBRMaterial('Jersey_Mat', scene);
    fabricMat.roughness = 0.35;
    fabricMat.metallic = 0.2;
    fabricMat.clearCoat.isEnabled = true;
    fabricMesh.material = fabricMat;

    const eyeMesh = new Mesh('Eye_L', scene);
    const eyeMat = new PBRMaterial('Eye_Mat', scene);
    eyeMat.roughness = 0.12;
    eyeMesh.material = eyeMat;

    const meshes = [skinMesh, hairMesh, fabricMesh, eyeMesh];

    // OFF: zero work, byte-identical material state.
    expect(mountStylizedShading(scene, meshes, '/models/candidates/fel-kit-male.glb')).toBeNull();
    expect(fabricMat.roughness).toBe(0.35);
    expect(fabricMat.clearCoat.isEnabled).toBe(true);

    // ON on non-builder/coach roster body: still null.
    setFeelOverride('ui.stylizedShading', 1);
    expect(mountStylizedShading(scene, meshes, '/models/athletes/roster-1.glb')).toBeNull();

    // ON on builder body under golden-hour lighting:
    const handle = mountStylizedShading(scene, meshes, '/models/candidates/fel-kit-male.fabric.glb');
    expect(handle).not.toBeNull();
    expect(handle?.mood).toBe('golden');
    expect(handle?.plugins.length).toBe(3); // skin + hair + fabric; eye skipped

    expect(skinMat.roughness).toBeGreaterThanOrEqual(0.56);
    expect(skinMat.clearCoat.isEnabled).toBe(false);
    expect(hairMat.roughness).toBeGreaterThanOrEqual(0.38);
    expect(hairMat.roughness).toBeLessThanOrEqual(0.54);
    expect(fabricMat.roughness).toBeGreaterThanOrEqual(0.82);
    expect(fabricMat.metallic).toBe(0);
    expect(fabricMat.clearCoat.isEnabled).toBe(false);
    expect(eyeMat.roughness).toBe(0.12); // untouched

    // Verify GLSL + WGSL custom code never mutates surfaceAlbedo (lane/art-on: it READS it, so the warm lift and the hair shine take the surface's own colour) and matches expected rim color.
    const skinPlugin = handle!.plugins.find((p) => p.surface === 'skin') as FelStylizedShadingPlugin;
    expect(skinPlugin.isCompatible()).toBe(true);
    expect(skinPlugin.rimColor.toHexString().toLowerCase()).toBe(STYLIZED_RIM_COLORS.golden);
    const glsl = skinPlugin.getCustomCode('fragment', ShaderLanguage.GLSL)?.CUSTOM_FRAGMENT_BEFORE_FINALCOLORCOMPOSITION ?? '';
    const wgsl = skinPlugin.getCustomCode('fragment', ShaderLanguage.WGSL)?.CUSTOM_FRAGMENT_BEFORE_FINALCOLORCOMPOSITION ?? '';
    expect(glsl).toContain('FEL_STYLIZED_SHADING');
    expect(glsl).toContain('felWarmBand');
    expect(glsl).not.toMatch(WRITES_ALBEDO);
    expect(glsl).toContain('surfaceAlbedo.rgb *');
    expect(wgsl).toContain('FEL_STYLIZED_SHADING');
    expect(wgsl).not.toMatch(WRITES_ALBEDO);
    expect(wgsl).toContain('surfaceAlbedo.rgb *');

    // Dispose cleanly restores original PBR state and disables plugins.
    handle!.dispose();
    expect(skinMat.roughness).toBe(0.42);
    expect(skinMat.clearCoat.isEnabled).toBe(true);
    expect(hairMat.roughness).toBe(0.72);
    expect(fabricMat.roughness).toBe(0.35);
    expect(fabricMat.metallic).toBe(0.2);
    expect(fabricMat.clearCoat.isEnabled).toBe(true);

    // under gym lighting: a cool rim
    key.diffuse = new Color3(0.95, 0.97, 1.0);
    const gym = mountStylizedShading(scene, meshes, '/models/candidates/fel-kit-female.glb');
    expect(gym?.mood).toBe('gym');
    expect(gym?.plugins[0].rimColor.toHexString().toLowerCase()).toBe(STYLIZED_RIM_COLORS.gym);
    gym!.dispose();
    // never the coach, a scan of a real man (it made his skin 8 to 15 % lighter), nor anybody whose file is his own: the finished two, the rivals, the townsfolk
    const others = readdirSync('public/models', { recursive: true }).map((f) => String(f).replace(/\\/g, '/')).filter((f) => f.endsWith('.glb') && !/^candidates\/fel-kit-(male|female)\./.test(f));
    expect(others.length).toBeGreaterThan(100); for (const f of ['coach/fel-elijah-coach.prep2.glb', 'coach/fel-elijah-coach.prep2.sculpt.glb', 'elijah-meshy.glb']) expect(others).toContain(f);
    expect(others.filter((f) => mountStylizedShading(scene, meshes, `/models/${f}`) !== null)).toEqual([]);
    expect(skinMat.roughness).toBe(0.42);

    scene.dispose();
    engine.dispose();
  });

  // lane/art-on (2026-12-26): the player's look goes on COPIES of the body's materials after the spawn (characterPipeline.ts). The shading could not be
  // copied, the copy threw, and the player stood there in the file's own skin, hair and kit.
  it('a copied material is shaded as its source is, and follows the same key light', () => {
    const engine = new NullEngine(), scene = new Scene(engine), mesh = new Mesh('Body', scene), skin = new PBRMaterial('skin', scene);
    mesh.material = skin;
    setFeelOverride('ui.stylizedShading', 1);
    const handle = mountStylizedShading(scene, [mesh], KIT_BODY_URL.male)!, mine = handle.plugins[0];
    const copy = skin.clone('skin_skin') as PBRMaterial, its = copy.pluginManager!.getPlugin(STYLIZED_SHADING_PLUGIN_NAME) as FelStylizedShadingPlugin;
    expect(its).toBeTruthy(); expect(its).not.toBe(mine);
    expect([its.isEnabled, its.surface, its.profile]).toEqual([true, mine.surface, mine.profile]);
    mine.keyToward.set(0, 0, 1); expect(its.keyToward.z).toBe(1);
    handle.dispose(); scene.dispose(); engine.dispose();
  });

  it('Cyber N-2: revokes every fabric blob URL created by applySetFabric when the scene disposes', () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    const container = new AssetContainer(scene);
    const mesh = new Mesh('Kit_tops_tee', scene);
    const mat = new PBRMaterial('Mat_Top', scene);
    mesh.material = mat;
    container.meshes.push(mesh);
    container.materials.push(mat);

    const created: string[] = [];
    const revoked: string[] = [];
    let seq = 0;
    const origCreate = URL.createObjectURL;
    const origRevoke = URL.revokeObjectURL;
    URL.createObjectURL = vi.fn(() => {
      const u = `blob:fel-fabric-test-${++seq}`;
      created.push(u);
      return u;
    });
    URL.revokeObjectURL = vi.fn((u: string) => {
      revoked.push(u);
    });

    try {
      const dummyBytes = new Uint8Array([137, 80, 78, 71]);
      const g: SetGarment = {
        name: 'Kit_tops_tee',
        target: 'Kit_tops_tee',
        mode: 'replace',
        slot: 'tops',
        items: ['tee'],
        material: 'Mat_Top',
        positions: new Float32Array(9),
        normals: new Float32Array(9),
        uv: null,
        uv2: null,
        joints: new Float32Array(12),
        weights: new Float32Array(12),
        jointNames: [],
        indices: new Uint32Array([0, 1, 2]),
        fabric: {
          color: { bytes: dummyBytes, mime: 'image/png' },
          normal: { bytes: dummyBytes, mime: 'image/png' },
          orm: { bytes: dummyBytes, mime: 'image/png' },
        },
      };

      applySetFabric(container, g, ['Kit_tops_tee'], '/models/kits/sets/fel-kit-male.jerseys.fabric.glb');
      expect(created.length).toBe(3);
      expect(revoked.length).toBe(0);
      expect(mat.albedoTexture).toBeInstanceOf(Texture);

      scene.dispose();
      expect(revoked).toEqual(created);
    } finally {
      URL.createObjectURL = origCreate;
      URL.revokeObjectURL = origRevoke;
      engine.dispose();
    }
  });

  it('Cyber N-1 + N-3: fabric-on ranked/standard-frame fallback never requests .silhouette URLs and keeps scale === 1.0', async () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    scene.metadata = { felModeId: 'dunkduel', felRanked: true, felTier: 'desktop' };

    setFeelOverride('ui.heightSilhouette', 1);
    setFeelOverride('ui.clothingFabric', 1);

    const realLoad = SceneLoader.LoadAssetContainerAsync.bind(SceneLoader);
    const kitData = `data:model/gltf-binary;base64,${readFileSync('public/models/candidates/fel-kit-male.glb').toString('base64')}`;
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, json: async () => null, arrayBuffer: async () => new ArrayBuffer(0) })));

    const requested: string[] = [];
    vi.spyOn(SceneLoader, 'LoadAssetContainerAsync').mockImplementation(((rootUrl: string, filename: string, sc: Scene) => {
      const full = `${rootUrl}${filename}`;
      requested.push(full);
      // Simulate .fabric.glb plain body failing so fallback chain exercises plain non-silhouette recovery.
      if (full.includes('.fabric.glb')) {
        return Promise.reject(new Error('simulated missing fabric copy'));
      }
      return realLoad('', kitData, sc, undefined, '.glb');
    }) as never);

    const spawned = await CharacterLibrary.spawn(scene, '/models/candidates/fel-kit-male.glb', {
      role: 'player',
      modeId: 'dunkduel',
      identity: false,
    });

    expect(requested.some((u) => u.includes('.silhouette'))).toBe(false);
    expect(requested.some((u) => u.endsWith('fel-kit-male.fabric.glb'))).toBe(true);
    expect(requested.some((u) => u.endsWith('fel-kit-male.glb'))).toBe(true);
    expect(spawned.root.scaling.x).toBe(1.0);
    expect(spawned.root.scaling.y).toBe(1.0);
    expect(spawned.root.scaling.z).toBe(1.0);
    spawned.dispose();

    // Cyber N-1: even if a caller passes a direct .silhouette.glb URL in a ranked/standard-frame scene,
    // fallback strips/filters .silhouette so zero .silhouette URLs are ever requested.
    const requestedDirect: string[] = [];
    vi.spyOn(SceneLoader, 'LoadAssetContainerAsync').mockImplementation(((rootUrl: string, filename: string, sc: Scene) => {
      const full = `${rootUrl}${filename}`;
      requestedDirect.push(full);
      if (full.includes('.fabric.glb')) {
        return Promise.reject(new Error('simulated missing fabric copy'));
      }
      return realLoad('', kitData, sc, undefined, '.glb');
    }) as never);

    const spawnedDirect = await CharacterLibrary.spawn(scene, '/models/candidates/fel-kit-female.silhouette.glb', {
      role: 'player',
      modeId: 'dunkduel',
      identity: false,
    });
    expect(requestedDirect.some((u) => u.includes('.silhouette'))).toBe(false);
    expect(spawnedDirect.root.scaling.x).toBe(1.0);
    expect(spawnedDirect.root.scaling.y).toBe(1.0);
    expect(spawnedDirect.root.scaling.z).toBe(1.0);
    spawnedDirect.dispose();

    scene.dispose();
    engine.dispose();
  });
});
