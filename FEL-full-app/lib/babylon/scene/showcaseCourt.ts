// THE SHOWCASE COURT (lane/rich-look, 2026-12-30; docs/RICH-LOOK.md). Owner: "Let's upgrade the graphics too ... the visuals should be rich."
//
// One place, the 1v1 court at Venice, drawn as richly as a browser can: the proof and the recipe for the others. art.showcaseCourt, 0 = nothing of
// it loads and nothing anywhere changes. It is a set BESIDE today's (nexus/veniceBoardwalk.ts, which the locked modes share), never an edit of it:
// core/NexusVenue.ts mounts it instead, for this mode and this place alone.
//
// The set is one Draco file made in code (scripts/art/showcase-court/): one mesh a material, twenty-odd draws, lit once offline. What the bake gives
// is a SHARE, the light that reaches a point over what it would have with nothing round it, so it multiplies the game's own live light (a light map
// on the second UV set for the ground and every flat face, the vertex colour for round things and leaves) and the players' live shadows still land.
import {
  Color3, Color4, Material, Mesh, PBRMaterial, Scene, SceneLoader, StandardMaterial, Texture, TransformNode, Vector3, VertexBuffer, VertexData,
  type AbstractMesh, type ColorCurves, type DefaultRenderingPipeline, type DirectionalLight, type HemisphericLight, type Observer,
} from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { feel } from '@/lib/feel-panel/feel';
import type { QualityTier } from './QualityTier';
import { useSelfHostedKtx2 } from '../core/ktx2Decoder';
import { MESHY_DIR } from '../visual/meshyProps';   // its module points the Draco decoder at this site's files
import { Onlookers } from '../visual/Onlookers';
import { registerWatchers } from '../visual/crowd/crowdLife';
import { captureVenueReflection, type VenueReflectionHandle } from './VenueReflection';
import { mountSunShafts, type SunShaftsHandle } from './SunShafts';
import { SHOWCASE_MODE, type ShowcaseHandle, type ShowcaseLightCtx } from './showcaseHook';
import { sceneModeId } from './lookPolicy';
import { fpsLevel, HEAVY_LEVELS, type HeavyState, startLevel, WAIT_S } from './showcaseLevel';
void MESHY_DIR;

export const SHOWCASE_DIR = '/art/showcase/';
export const showcaseDir = (tier: QualityTier): string => `${SHOWCASE_DIR}${tier === 'mobile' ? 'phone' : 'desk'}/`;
/** Toward the sun, as the bake lit the place (scripts/art/showcase-court/build.py SUN: a test holds the two together). */
export const SHOWCASE_SUN = [-0.80, 0.39, 0.32] as const;
/** What the light maps' white stands for (build.py LMAX), and the vertex colours' (they are stored at half). */
export const SHOWCASE_LMAX = 1.6, SHOWCASE_COLOUR = 2;
/** The light of the evening on the game's own lamps. New look numbers (nobody has signed them off): the ratio of sun to sky is the bake's. */
export const SHOWCASE_LIGHT = {
  sun: '#ffc795', sunIntensity: 6.2, sky: '#b4c6e6', ground: '#8a6a55', hemi: 0.42, env: 0.55, exposure: 1.18, contrast: 1.36, vignette: 1.6, shadow: 0.12,
  skyLevel: 1.18, duskSky: 0.3, duskGlow: '#6b2c4e', duskExposure: 0.2, duskLamps: 2.2, duskHaze: '#d98a80', rim: '#ffb070', rimGain: 1.9, bodyFill: 0.18, haze: '#e9bd98', hazeDensity: 0.0026, bloom: 0.18, bloomThreshold: 0.86,
} as const;

/** The water in 3v3 and 3-Point (a new look number, lane/rich-venice): 1v1 keeps its row in SHOWCASE_SKINS. */
export const SHOWCASE_OPEN_SEA = [0.16, 0.42, 0.58] as const;
/** 3-Point's evening sky (new look numbers, lane/rich-venice): its camera looks up into the bright part of it, where 1v1's pink washed out. */
export const SHOWCASE_HIGH_DUSK = { sky: 0.48, glow: '#802e57' } as const;

interface Skin { t?: string; n?: number; r?: boolean; rough: number; metal?: number; lm?: 'ground' | 'set'; alpha?: 'blend' | 'test'; two?: boolean; tint?: readonly [number, number, number]; glow?: number; env?: number; spec?: number }
const C = (r: number, g = r, b = r): readonly [number, number, number] => [r, g, b];
/** One row a material of the set (the mesh of the same name in court.glb). */
export const SHOWCASE_SKINS: Readonly<Record<string, Skin>> = {
  court: { t: 'court', n: 1, r: true, rough: 1, lm: 'ground' }, paving: { t: 'concrete', n: 0.8, r: true, rough: 1, lm: 'ground' }, path: { t: 'path', n: 0.8, rough: 0.85, lm: 'ground' },
  sand: { t: 'sand', n: 1, rough: 1, lm: 'ground' }, drift: { t: 'drift', rough: 1, lm: 'ground', alpha: 'blend' },
  plaster: { t: 'plaster', n: 0.8, rough: 0.88, lm: 'set' }, brick: { t: 'brick', n: 1, rough: 0.9, lm: 'set' }, planks: { t: 'planks', n: 0.9, rough: 0.78, lm: 'set' }, shutter: { t: 'shutter', n: 1, rough: 0.55, metal: 0.2, lm: 'set' },
  wood: { t: 'wood', n: 0.9, rough: 0.8, lm: 'set' }, concrete: { t: 'concrete', n: 0.8, r: true, rough: 1, lm: 'set' }, sandg: { t: 'sand', rough: 1, lm: 'set' },
  cloth: { rough: 0.92, lm: 'set' }, paint: { rough: 0.42, metal: 0.05, lm: 'set' }, signs: { t: 'signs', rough: 0.6, lm: 'set', glow: 0.1 }, goods: { t: 'signs', rough: 0.75, lm: 'set', glow: 0.22 },
  glass: { t: 'signs', rough: 0.07, tint: C(0.42, 0.42, 0.45), glow: 0.4, spec: 1.6, env: 1.5 }, pane: { rough: 0.06, tint: C(0.3, 0.42, 0.52), alpha: 'blend', spec: 1.6, env: 1.5 },
  bulb: { rough: 1, tint: C(1, 0.74, 0.42), glow: 3 }, fence: { t: 'fence', rough: 0.5, metal: 0.35, alpha: 'blend', two: true }, net: { rough: 0.85 }, net_far: { rough: 0.85 },
  bark: { t: 'bark', n: 1, rough: 0.95 }, leaves: { t: 'leaves', rough: 0.62, alpha: 'test', two: true }, props: { t: 'props', n: 1, r: true, rough: 1 },
  sea: { n: 0.55, rough: 0.16, tint: C(0.035, 0.11, 0.15), env: 1.6 }, foam: { t: 'foam', rough: 1, alpha: 'blend' },
};
/** The names the set's meshes take in the scene. Every one starts `vb_` (the light rig never makes such a mesh cast: the bake holds its shadow). The
 *  court keeps today's name, which the mirror, the scuffs and the varnish look for. `ring` in the painted steel's name keeps the moving net off it: the
 *  net looks for any mesh with corners under the rim, and this one holds the rim itself with half the set's steel. `ring` in the glass's name keeps the
 *  high camera off it (CameraDirector HIGH_NEVER_BLOCKS): both boards are one mesh, so its box runs the whole court at the camera's own height. */
export const showcaseMeshName = (n: string): string => n === 'court' ? 'vb_court_paint' : n === 'paint' ? 'vb_rl_ring_paint' : n === 'pane' ? 'vb_rl_ring_pane' : n === 'sea' ? 'vb_rl_sea' : ['paving', 'path', 'sand'].includes(n) ? `vb_rl_ground_${n}` : `vb_rl_${n}`;

/** The relief and shine maps a phone is sent; the rest are a computer's (scripts/art/showcase-court/encode.mjs MAPS: phone size 0). */
export const SHOWCASE_PHONE_N: ReadonlySet<string> = new Set(['court', 'concrete', 'sand', 'sea']), SHOWCASE_PHONE_R: ReadonlySet<string> = new Set(['court']);
const ALONE: ReadonlySet<string> = new Set(['fence', 'leaves', 'drift', 'foam', 'signs']);
/** Every file the set asks for on a tier. */
export function showcaseFiles(tier: QualityTier): string[] {
  const phone = tier === 'mobile', out = new Set(['court.glb', 'sky.webp', 'lm_ground.ktx2', 'lm_set.ktx2', 'detail.ktx2']);
  for (const [name, s] of Object.entries(SHOWCASE_SKINS)) {
    const b = name === 'sea' ? 'sea' : s.t;
    if (s.t) out.add(ALONE.has(s.t) ? `${s.t}.ktx2` : `${s.t}_d.ktx2`);
    if (s.n && b && (!phone || SHOWCASE_PHONE_N.has(b))) out.add(`${b}_n.ktx2`); if (s.r && s.t && (!phone || SHOWCASE_PHONE_R.has(s.t))) out.add(`${s.t}_r.ktx2`);
  }
  return [...out];
}

function fileTexture(scene: Scene, url: string, srgb: boolean, aniso: number, owned: Texture[]): Texture {
  const t = new Texture(url, scene, false, false, Texture.TRILINEAR_SAMPLINGMODE); t.gammaSpace = srgb; t.anisotropicFilteringLevel = aniso; owned.push(t); return t;
}

/** The sky: a photographed evening on a dome that travels with the camera, its sun where the light comes from, hills and a pier in its haze. */
function skyDome(scene: Scene, dir: string, root: TransformNode, owned: Texture[]): Mesh {
  const P: number[] = [], U: number[] = [], I: number[] = [], E0 = -6, E1 = 90, nu = 48, nv = 20, r = 900;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const a = i / nu * Math.PI * 2, e = (E0 + (E1 - E0) * (j / nv) ** 1.6) * Math.PI / 180;
    P.push(Math.sin(a) * Math.cos(e) * r, Math.sin(e) * r, Math.cos(a) * Math.cos(e) * r); U.push(i / nu, (e * 180 / Math.PI - E0) / (E1 - E0));
    if (i < nu && j < nv) { const k = j * (nu + 1) + i; I.push(k, k + 1, k + nu + 1, k + 1, k + nu + 2, k + nu + 1); }
  }
  const m = new Mesh('vb_rl_sky', scene), v = new VertexData(); v.positions = P; v.uvs = U; v.indices = I; v.applyToMesh(m);
  const mat = new StandardMaterial('vb_rl_sky_m', scene), t = new Texture(`${dir}sky.webp`, scene, false, true, Texture.TRILINEAR_SAMPLINGMODE); owned.push(t); t.wrapV = Texture.CLAMP_ADDRESSMODE;
  t.level = SHOWCASE_LIGHT.skyLevel; mat.disableLighting = true; mat.emissiveTexture = t; mat.diffuseColor = Color3.Black(); mat.specularColor = Color3.Black(); mat.backFaceCulling = false; mat.fogEnabled = false; mat.disableDepthWrite = true;
  // opaque by name, so it never shares a compiled shader with today's hidden domes: 3-Point's phone compiled theirs first, with the sky plugin's extra numbers in it, and every draw of this one was refused (a bare cream sky)
  mat.transparencyMode = Material.MATERIAL_OPAQUE;
  m.material = mat; m.infiniteDistance = true; m.isPickable = false; m.applyFog = false; m.alwaysSelectAsActiveMesh = true; m.parent = root; m.renderingGroupId = 0; m.receiveShadows = false; return m;
}

/** Pure: how far the evening has come (0..1) from the sun's share of its full strength; the game's dusk ends at 0.89 (duskTarget(1).sunK). */
export const eveningOf = (share: number): number => Math.max(0, Math.min(1, (1 - share) / 0.108));

/** The bake holds the set's shade: a mesh of it in a live shadow map would shade the place twice and cost a computer more than half its frame. */
export function dropCasters(meshes: readonly AbstractMesh[], lights: ReadonlyArray<{ getShadowGenerators(): Map<unknown, unknown> | null }>): number {
  let n = 0;
  for (const l of lights) for (const g of l.getShadowGenerators()?.values() ?? []) {
    const gen = g as { getShadowMap(): { renderList: AbstractMesh[] | null } | null; removeShadowCaster(m: AbstractMesh, descendants?: boolean): unknown };
    for (const m of meshes) if (gen.getShadowMap()?.renderList?.includes(m)) { gen.removeShadowCaster(m, false); n++; }
  }
  return n;
}

/** Mount the set under `root`. `fallback` runs if the set's file does not come (the venue's own dressing then stands as before). */
export function mountShowcaseCourt(scene: Scene, root: TransformNode, fallback: () => void): ShowcaseHandle {
  useSelfHostedKtx2();
  const tier = ((scene.metadata as { felTier?: QualityTier } | null)?.felTier ?? 'desktop') as QualityTier, phone = tier === 'mobile', dir = showcaseDir(tier);
  const ones = sceneModeId(scene) === SHOWCASE_MODE; const owned: Texture[] = [], mats: Material[] = [], undo: Array<() => void> = [], hold = new TransformNode('vb_rl_root', scene); hold.parent = root;
  let pin: ((n: number) => void) | null = null;
  let gone = false, level = 0, lit: ShowcaseLightCtx | null = null, up = false, probe: VenueReflectionHandle | null = null, shafts: SunShaftsHandle | null = null;
  const tex = new Map<string, Texture>();
  const map = (file: string, srgb: boolean): Texture => { let t = tex.get(file); if (!t) tex.set(file, t = fileTexture(scene, `${dir}${file}.ktx2`, srgb, phone ? 4 : 12, owned)); return t; };
  const lightMap = (which: 'ground' | 'set'): Texture => { const t = map(`lm_${which}`, true); t.coordinatesIndex = 1; t.level = SHOWCASE_LMAX; t.wrapU = t.wrapV = Texture.CLAMP_ADDRESSMODE; return t; };

  const dress = (mesh: Mesh, name: string, s: Skin): void => {
    const was = mesh.material as PBRMaterial | null, m = new PBRMaterial(`${showcaseMeshName(name)}_m`, scene); mats.push(m);
    if (was) m.sideOrientation = was.sideOrientation; m.invertNormalMapX = true; m.invertNormalMapY = false;   // as the glTF loader sets them for a file's own relief maps
    m.metallic = s.metal ?? 0; m.roughness = s.rough; m.environmentIntensity = (s.env ?? 1) * SHOWCASE_LIGHT.env; if (s.spec) m.metallicF0Factor = Math.min(1, s.spec / 1.6);
    const k = SHOWCASE_COLOUR, c = s.tint ?? C(1); m.albedoColor = new Color3(c[0] * k, c[1] * k, c[2] * k);
    if (s.t) m.albedoTexture = map(ALONE.has(s.t) ? s.t : `${s.t}_d`, true);
    const bump = name === 'sea' ? 'sea' : s.t;
    if (s.n && bump && (!phone || SHOWCASE_PHONE_N.has(bump))) { m.bumpTexture = map(`${bump}_n`, false); m.bumpTexture.level = s.n; }
    if (s.r && s.t && (!phone || SHOWCASE_PHONE_R.has(s.t))) { m.metallicTexture = map(`${s.t}_r`, false); m.metallic = name === 'props' ? 1 : 0; m.roughness = 1; m.useRoughnessFromMetallicTextureAlpha = false; m.useRoughnessFromMetallicTextureGreen = true; m.useMetallnessFromMetallicTextureBlue = true; m.useAmbientOcclusionFromMetallicTextureRed = true; }
    else if (s.r) m.roughness = 0.85;
    if (s.lm) { m.lightmapTexture = lightMap(s.lm); m.useLightmapAsShadowmap = true; }
    if (s.glow) { m.emissiveColor = new Color3(s.glow * (c[0] < 1 && name !== 'bulb' ? 1 : c[0]), s.glow * (name === 'bulb' ? c[1] : 1), s.glow * (name === 'bulb' ? c[2] : 1)); if (s.t) m.emissiveTexture = m.albedoTexture; }
    if (name === 'bulb') m.unlit = false;
    if (s.alpha === 'test') { m.useAlphaFromAlbedoTexture = true; m.albedoTexture!.hasAlpha = true; m.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHATEST; m.alphaCutOff = 0.38; }
    if (s.alpha === 'blend') { m.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND; if (s.t) { m.useAlphaFromAlbedoTexture = true; m.albedoTexture!.hasAlpha = true; } else m.alpha = 0.34; m.disableDepthWrite = true; m.useRadianceOverAlpha = name === 'pane'; m.useSpecularOverAlpha = name === 'pane'; }
    if (s.two) { m.backFaceCulling = false; m.twoSidedLighting = name !== 'leaves'; }
    if (name === 'court') { const d = map('detail', false); m.detailMap.texture = d; m.detailMap.isEnabled = true; m.detailMap.diffuseBlendLevel = 0.35; m.detailMap.bumpLevel = 0.7; m.detailMap.roughnessBlendLevel = 0.3; d.uScale = 22; d.vScale = 36; }
    if (name === 'drift' || name === 'foam') m.zOffset = -2;
    if (phone) m.maxSimultaneousLights = 2;
    // lane/rich-venice: 3v3's high view and 3-Point's look out to sea far more than 1v1's, and the haze there turned the water to sand: theirs is clear water (1v1 as approved)
    if (name === 'sea' && !ones) { m.albedoColor.set(...SHOWCASE_OPEN_SEA); mesh.applyFog = false; }
    mesh.material = m;
  };

  const noCast = (ms: readonly AbstractMesh[]): void => { if (!gone && !scene.isDisposed) dropCasters(ms.filter((m) => !m.isDisposed()), scene.lights as never); };
  const stand = async (): Promise<boolean> => {
    let got: AbstractMesh[] = [];
    try { const r = await SceneLoader.ImportMeshAsync('', dir, 'court.glb', scene); got = r.meshes; } catch (e) { console.warn('[FEL-RICH] the showcase set did not load; today\'s court stands instead:', (e as Error)?.message ?? e); }
    if (gone || scene.isDisposed) { for (const m of got) if (!m.isDisposed()) m.dispose(false, true); return false; }
    if (!got.length) { gone = true; fallback(); hold.dispose(); return false; }
    const old = new Set<Material>();
    for (const m of got) {
      if (!m.parent) m.parent = hold;
      if (!(m instanceof Mesh) || !m.getTotalVertices()) continue;
      const name = m.name.replace(/_primitive\d+$/, ''), skin = SHOWCASE_SKINS[name]; if (!skin) { console.warn(`[FEL-RICH] no skin for "${name}"`); m.setEnabled(false); continue; }
      if (m.material) old.add(m.material); dress(m, name, skin); m.name = showcaseMeshName(name); m.isPickable = skin.lm === 'ground' && name !== 'drift'; m.hasVertexAlpha = false; m.useVertexColors = m.isVerticesDataPresent(VertexBuffer.ColorKind);
      m.receiveShadows = name === 'court' || name === 'paving' || (!phone && (name === 'sand' || name === 'path' || name === 'drift'));
      m.computeWorldMatrix(true); if (name !== 'net') m.freezeWorldMatrix(); if (name !== 'net' && name !== 'net_far') m.doNotSyncBoundingInfo = true;
      if (name === 'fence') m.alphaIndex = 5; else if (name === 'pane') m.alphaIndex = 6; else if (name === 'drift' || name === 'foam') m.alphaIndex = 1;
    }
    for (const m of old) m.dispose(true, true);
    // the light rig met these meshes under the file's own names, before `vb_` kept them off its shadow list (it may judge again on the next frame): out they come
    noCast(got); scene.onBeforeRenderObservable.addOnce(() => { noCast(got); scene.onBeforeRenderObservable.addOnce(() => noCast(got)); });
    const sky = skyDome(scene, dir, hold, owned); mats.push(sky.material!);
    // the sea breathes: its ripples slide, slowly
    const sea = tex.get('sea_n'), foam = tex.get('foam'); let t = 0;
    if (sea) { const o = scene.onBeforeRenderObservable.add(() => { t += scene.getEngine().getDeltaTime() / 1000; sea.uOffset = t * 0.012; sea.vOffset = t * 0.02; if (foam) foam.vOffset = Math.sin(t * 0.45) * 0.05; }); undo.push(() => scene.onBeforeRenderObservable.remove(o)); }
    people();
    up = true; if (lit) shine(lit);
    console.info(`[FEL-RICH] the showcase court stands: ${mats.length} materials, ${owned.length} pictures (${phone ? 'phone' : 'computer'})`);
    return true;
  };

  /** The rail of onlookers, the same people in the same places as today's (and a few on the walk behind, on a computer). */
  const people = (): void => {
    // lane/rich-venice: 3-Point's camera at the first rack stands at the rail itself, so there only its far half is filled (and nobody is a back in the lens)
    const from = sceneModeId(scene) === 'threepoint' ? 5 : 0, rail = Array.from({ length: 9 - from }, (_, i) => new Vector3(10.3 + ((i + from) % 2) * 0.7, 0, -0.6 + (i + from) * 3)), n = phone ? feel('perf.phoneRailBodies', 2) : Infinity;
    const k = Math.max(0, Math.min(5, Math.round(n))), spots = !Number.isFinite(n) ? rail : from ? rail.slice(0, k) : Array.from({ length: k }, (_, i) => rail[Math.round((i + 0.5) / k * 4) * 2]);
    const groups = [new Onlookers(scene, spots, '#2b3550', new Vector3(0, 0, 10.9), {})];
    if (!phone) groups.push(new Onlookers(scene, [new Vector3(-7.4, 0, -4.4), new Vector3(-6.5, 0, -4.7), new Vector3(3.2, 0, -10.8), new Vector3(6.6, 0, -4.6)], '#5a3340', new Vector3(0, 0, 4), { oneBodyPerFrame: true }));
    for (const g of groups) { const life = scene.onBeforeRenderObservable.add(() => g.update(scene.getEngine().getDeltaTime() / 1000)), off = registerWatchers(scene, g); undo.push(() => { scene.onBeforeRenderObservable.remove(life); off(); g.dispose(); }); }
  };

  // ── the light: after the rig has put its own sky, air and mirror up, this place's evening takes their stead ─────────────────────────
  const shine = (L: ShowcaseLightCtx): void => {
    if (gone) return; const V = SHOWCASE_LIGHT;
    const hidden: AbstractMesh[] = scene.meshes.filter((m) => /^(nexus_sky|bk_dome|bk_ring|fel_sky|cloud|sky_)/i.test(m.name) && m.isEnabled()); for (const m of hidden) m.setEnabled(false);
    const was = { mode: scene.fogMode, d: scene.fogDensity, c: scene.fogColor.clone(), clear: scene.clearColor.clone(), sun: L.sun.intensity, sc: L.sun.diffuse.clone(), dir: L.sun.direction.clone(), hemi: L.hemi.intensity, hs: L.hemi.diffuse.clone(), hg: L.hemi.groundColor.clone() };
    L.sun.direction = new Vector3(-SHOWCASE_SUN[0], -SHOWCASE_SUN[1], -SHOWCASE_SUN[2]).normalize(); L.sun.position = L.sun.direction.scale(-34);
    L.sun.intensity = V.sunIntensity; L.sun.diffuse = Color3.FromHexString(V.sun).toLinearSpace(); L.sun.specular = L.sun.diffuse.scale(1); L.hemi.intensity = V.hemi; L.hemi.diffuse = Color3.FromHexString(V.sky).toLinearSpace().scale(1.6); L.hemi.groundColor = Color3.FromHexString(V.ground).toLinearSpace().scale(1.6);
    for (const g of L.sun.getShadowGenerators()?.values() ?? []) { const s = g as { darkness?: number; setDarkness?(v: number): void }; s.setDarkness?.(V.shadow); const m = g.getShadowMap(); if (m && phone) m.resetRefreshCounter(); }
    scene.fogMode = Scene.FOGMODE_EXP2; scene.fogColor = Color3.FromHexString(V.haze); scene.fogDensity = V.hazeDensity; scene.clearColor = Color4.FromHexString(`${V.haze}ff`);
    const ip = L.pipeline.imageProcessing; const grade = { e: L.rest.exposure, v: L.rest.vignette, c: ip.contrast, bw: L.pipeline.bloomWeight, bt: L.pipeline.bloomThreshold, curves: ip.colorCurves as ColorCurves | null };
    L.rest.exposure = V.exposure; L.rest.vignette = V.vignette; ip.exposure = V.exposure; ip.vignetteWeight = V.vignette; ip.contrast = V.contrast; L.pipeline.bloomWeight = phone ? V.bloom * 0.7 : V.bloom; L.pipeline.bloomThreshold = V.bloomThreshold;
    const cc = ip.colorCurves as ColorCurves | null; const cv = cc ? { gs: cc.globalSaturation, hh: cc.highlightsHue, hd: cc.highlightsDensity, sh: cc.shadowsHue, sd: cc.shadowsDensity } : null;
    if (cc) { cc.globalSaturation = 4; cc.highlightsHue = 32; cc.highlightsDensity = 12; cc.shadowsHue = 222; cc.shadowsDensity = 12; }
    undo.push(() => {
      for (const m of hidden) if (!m.isDisposed()) m.setEnabled(true);
      scene.fogMode = was.mode; scene.fogDensity = was.d; scene.fogColor = was.c; scene.clearColor = was.clear; try { L.sun.intensity = was.sun; L.sun.diffuse = was.sc; L.sun.direction = was.dir; L.hemi.intensity = was.hemi; L.hemi.diffuse = was.hs; L.hemi.groundColor = was.hg; L.rest.exposure = grade.e; L.rest.vignette = grade.v; ip.contrast = grade.c; L.pipeline.bloomWeight = grade.bw; L.pipeline.bloomThreshold = grade.bt; if (cc && cv) { cc.globalSaturation = cv.gs; cc.highlightsHue = cv.hh; cc.highlightsDensity = cv.hd; cc.shadowsHue = cv.sh; cc.shadowsDensity = cv.sd; } } catch { /* the rig went first */ }
    });
    // the players in the same evening: less fill from everywhere, so the sun side stands out, and a warm edge from the low sky (light only)
    const rim = scene.getLightByName('fel_kicker') as DirectionalLight | null, fill = scene.getLightByName('fel_body_hemi') as HemisphericLight | null;
    if (rim) { const w = [rim.diffuse, rim.specular] as const; rim.diffuse = Color3.FromHexString(V.rim).scale(V.rimGain); rim.specular = rim.diffuse; undo.push(() => { rim.diffuse = w[0]; rim.specular = w[1]; }); }
    if (fill) { const w = [fill.intensity, fill.diffuse, fill.groundColor] as const; fill.intensity = V.bodyFill; fill.diffuse = L.hemi.diffuse; fill.groundColor = L.hemi.groundColor; undo.push(() => { fill.intensity = w[0]; fill.diffuse = w[1]; fill.groundColor = w[2]; }); }
    // the game's own dusk (court/mount/hoopsDusk.ts) turns the sun down as a match goes on: this place's sky and air go with it, and its lamps come up
    const sky = mats.find((m) => m.name === 'vb_rl_sky_m') as StandardMaterial | undefined, bulb = mats.find((m) => m.name === 'vb_rl_bulb_m') as PBRMaterial | undefined, glow = bulb?.emissiveColor.clone(), day = scene.fogColor.clone(), dusk = Color3.FromHexString(V.duskHaze); let was01 = 0;
    const high = sceneModeId(scene) === 'threepoint', dim = high ? SHOWCASE_HIGH_DUSK.sky : V.duskSky, pink = Color3.FromHexString(high ? SHOWCASE_HIGH_DUSK.glow : V.duskGlow);
    const eve = scene.onBeforeRenderObservable.add(() => {
      const k = eveningOf(L.sun.intensity / V.sunIntensity); if (Math.abs(k - was01) < 0.004) return; was01 = k;
      if (sky?.emissiveTexture) { (sky.emissiveTexture as Texture).level = V.skyLevel * (1 - dim * k); pink.scaleToRef(k, sky.emissiveColor); } Color3.LerpToRef(day, dusk, k, scene.fogColor); L.rest.exposure = ip.exposure = V.exposure * (1 - V.duskExposure * k); if (bulb && glow) glow.scaleToRef(1 + V.duskLamps * k, bulb.emissiveColor);
    });
    undo.push(() => scene.onBeforeRenderObservable.remove(eve));
    // the court is worn acrylic, not varnish: its own roughness map rules, the mirror (a computer's) only answers a low look across it
    const court = mats.find((m) => m.name === 'vb_court_paint_m') as PBRMaterial | undefined; if (court) { court.roughness = 1; if (court.clearCoat) court.clearCoat.isEnabled = false; }
    if (!phone) heavy(L, court ?? null);
  };
  /** Computers only: the picture of the place in the glass and the sea, the mirror under a low camera, light shafts; it steps down by itself. */
  const heavy = (L: ShowcaseLightCtx, court: PBRMaterial | null): void => {
    scene.executeWhenReady(() => { if (!gone && !scene.isDisposed) { try { probe = captureVenueReflection(scene, new Vector3(0, 0.4, 5), 256); } catch (e) { console.warn('[FEL-RICH] no reflection picture', e); } } });
    if (L.tier === 'high') shafts = mountSunShafts(scene, L.tier, 'goldenHour', null, true);
    const mirror = court?.reflectionTexture ?? null, set = (n: number): void => {
      level = n; const L2 = HEAVY_LEVELS[n];
      if (!L2.shafts && shafts) { shafts.dispose(); shafts = null; }
      if (court && mirror && !L2.mirror) court.reflectionTexture = null;
      for (const x of owned) if (x.anisotropicFilteringLevel > 1) x.anisotropicFilteringLevel = L2.aniso;
      console.info(`[FEL-RICH] computer level ${n}: ${L2.shafts ? 'shafts, ' : ''}${L2.mirror ? 'mirror, ' : ''}sharpness ${L2.aniso}`);
    };
    level = startLevel(L.tier); let st: HeavyState = { slow: 0, wait: WAIT_S }; const o: Observer<Scene> = scene.onAfterRenderObservable.add(() => { const r = fpsLevel(st, level, scene.getEngine().getDeltaTime()); st = r.state; if (r.level !== level) set(r.level); });
    undo.push(() => scene.onAfterRenderObservable.remove(o)); set(level); pin = (n) => { scene.onAfterRenderObservable.remove(o); set(n); };
  };

  const ready = stand().catch((e: unknown) => { console.warn('[FEL-RICH] the showcase court stopped half way:', e); return false; });
  const handle: ShowcaseHandle = {
    ready, level: () => level, hold: (n) => pin?.(n),
    light(ctx) { lit = ctx; if (up) shine(ctx); },
    dispose() {
      if (gone && !up) return; gone = true; shafts?.dispose(); probe?.dispose(); for (const u of undo.splice(0).reverse()) { try { u(); } catch { /* the scene went first */ } }
      for (const m of mats) m.dispose(true, false); for (const t of owned) t.dispose(); if (!hold.isDisposed()) hold.dispose();
      const md = scene.metadata as { felShowcase?: unknown } | null; if (md && md.felShowcase === handle) delete md.felShowcase;
    },
  };
  (scene.metadata ??= {}).felShowcase = handle; hold.onDisposeObservable.addOnce(() => { if (!gone) handle.dispose(); });
  return handle;
}
