// THE SURFACE RULE (lane/one-look, 2026-12-24; docs/ONE-LOOK.md) — no large visible surface is left one flat colour.
//
// Most of what a mode builds is a mesh and a colour: a wall, a cage board, a field, a stand. Editing 400 materials one mode at a time is how
// the modes drifted apart. This is one pass over the finished scene (LightRig.captureVenue, after load() and before the phone's still-set
// merge): it names the KIND of each big still surface from its mesh and material names, its colour and its shape, and gives the material a
// grain, a relief and a slow colour drift of that kind.
//
// HOW. A material plugin on the mode's own material (PBR or Standard): the surface is sampled by WORLD POSITION on the face's main axis, so
// no mesh needs a second UV set and no texture is stretched. One small generated texture a kind a scene, shared (kitSurfaces' where it has
// one). The colour a mode chose stays its colour: the grain is centred on it. No mesh, no draw, no light, no pass; two texture reads.
//
// LEFT ALONE: bodies, balls and what they carry, the marks and the lines, anything see-through, lit from inside, painted with words, or
// already carrying a normal or detail map.
import { Color3, LoadAssetContainerAsync, Material, MaterialPluginBase, Matrix, PBRMaterial, Quaternion, RawTexture, RegisterClass, ShaderLanguage, StandardMaterial, Texture, TransformNode, Vector3, VertexBuffer } from '@babylonjs/core';
import type { AbstractEngine, AbstractMesh, BaseTexture, Mesh, Nullable, Scene, SubMesh, UniformBuffer } from '@babylonjs/core';
import { addStillContacts, type StillContact } from '../visual/contactShadow';
import { encodeDetail } from '../visual/groundTextures';
import { netTexture, uprightNet } from './oneLookField';
import type { Horizon } from './oneLookSky';
import { SURFACE_SIZE, cells, noise, surfaceTexture, type SurfaceKind } from '../visual/kitSurfaces';

const OWN = ['turf', 'court', 'sand', 'snow', 'plaster', 'tartan', 'pads'] as const;
type OwnKind = (typeof OWN)[number];
export type OneKind = OwnKind | 'wood' | 'metal' | 'concrete' | 'stone' | 'leaf' | 'bark' | 'canvas' | 'brick' | 'roofTile';

/** Per kind: metres one repeat covers, how strong its grain reads, the slow drift's metres and strength, relief, roughness swing. */
export interface OneSurface { tileM: number; grain: number; driftM: number; drift: number; bump: number; rough: number }
export const ONE_SURFACE: Record<OneKind, OneSurface> = {
  turf: { tileM: 2.2, grain: 0.3, driftM: 23, drift: 0.22, bump: 0.4, rough: 0.12 },
  court: { tileM: 1.7, grain: 0.13, driftM: 9, drift: 0.09, bump: 0.16, rough: 0.14 },
  sand: { tileM: 2.4, grain: 0.24, driftM: 14, drift: 0.14, bump: 0.6, rough: 0.1 },
  snow: { tileM: 3.4, grain: 0.1, driftM: 18, drift: 0.08, bump: 0.4, rough: 0.14 },
  plaster: { tileM: 3.1, grain: 0.18, driftM: 11, drift: 0.16, bump: 0.3, rough: 0.14 },
  tartan: { tileM: 1.3, grain: 0.18, driftM: 12, drift: 0.1, bump: 0.34, rough: 0.1 },
  pads: { tileM: 1.9, grain: 0.42, driftM: 17, drift: 0.1, bump: 0.9, rough: 0.1 },
  wood: { tileM: 1.8, grain: 0.42, driftM: 7, drift: 0.14, bump: 0.45, rough: 0.2 },
  metal: { tileM: 1.6, grain: 0.2, driftM: 6, drift: 0.1, bump: 0.16, rough: 0.24 },
  concrete: { tileM: 3, grain: 0.32, driftM: 13, drift: 0.17, bump: 0.3, rough: 0.18 },
  stone: { tileM: 2.4, grain: 0.42, driftM: 15, drift: 0.18, bump: 0.7, rough: 0.16 },
  leaf: { tileM: 1.5, grain: 0.42, driftM: 6, drift: 0.22, bump: 0.7, rough: 0.14 },
  bark: { tileM: 1.2, grain: 0.5, driftM: 5, drift: 0.14, bump: 0.7, rough: 0.14 },
  canvas: { tileM: 1.1, grain: 0.2, driftM: 6, drift: 0.12, bump: 0.3, rough: 0.1 },
  brick: { tileM: 2, grain: 0.45, driftM: 9, drift: 0.16, bump: 0.7, rough: 0.16 },
  roofTile: { tileM: 1.6, grain: 0.45, driftM: 9, drift: 0.14, bump: 0.8, rough: 0.16 },
};

/** Growing things take the hour's own green: the kits' leaves are a flat mint and the fields an emerald nothing grows in. The colour's share
 *  of the reference and how light it comes out; only what is already green moves, so chalk, cloth and clay keep their colour. */
export const ONE_GREEN: Partial<Record<OneKind, { ref: string; share: number; light: number }>> = {
  leaf: { ref: '#5f7a34', share: 0.8, light: 0.5 }, turf: { ref: '#5f8a34', share: 0.62, light: 0.9 },
};

const clamp01 = (n: number): number => Math.max(0, Math.min(1, n));
/** Pure: how light one of this file's own surfaces is at (u, v), 0..1. Wraps in both directions. */
export function oneSurfaceAt(kind: OwnKind, u: number, v: number): number {
  const fine = noise(u, v, 96, 96, 71), mid = noise(u, v, 24, 24, 72), soft = noise(u, v, 6, 6, 73);
  switch (kind) {
    case 'turf': {   // blades: short streaks in two directions over clumps
      const a = noise(u, v, 128, 58, 74), b = noise(u, v, 58, 128, 75), c = noise(u, v, 128, 128, 79);
      return clamp01(0.06 + (a + b) * 0.24 + c * 0.24 + fine * 0.12 + mid * 0.1 + soft * 0.06);
    }
    case 'court': return clamp01(0.32 + fine * 0.26 + noise(u, v, 128, 128, 76) * 0.2 + soft * 0.16);   // acrylic: an even sand-paper
    case 'sand': return clamp01(0.2 + (Math.sin((v * 9 + soft * 0.9) * Math.PI * 2) * 0.5 + 0.5) * 0.24 + fine * 0.3 + mid * 0.24);
    case 'snow': return clamp01(0.36 + soft * 0.3 + mid * 0.22 + fine * 0.1);
    case 'plaster': { const [d] = cells(u, v, 12, 77); return clamp01(0.3 + mid * 0.24 + soft * 0.22 + fine * 0.16 + (1 - d) * 0.1); }
    case 'pads': {   // a ballpark's padded wall: one pad a repeat, soft in the middle, a dark seam round it, scuffs
      const e = Math.min(u, 1 - u), f = Math.min(v, 1 - v), seam = Math.min(e, f * 1.6);
      return clamp01((seam < 0.014 ? 0.02 : 0.42 + Math.min(1, seam / 0.12) * 0.16) + (mid - 0.5) * 0.12 + (soft - 0.5) * 0.12 + (fine - 0.5) * 0.08);
    }
    case 'tartan': return clamp01(0.16 + fine * 0.42 + cells(u, v, 40, 78)[1] * 0.36);
  }
}

const owned = new WeakMap<Scene, Map<OwnKind, RawTexture>>();
const isOwn = (k: OneKind): k is OwnKind => (OWN as readonly string[]).includes(k);
/** The scene's one copy of a kind's surface (R light around neutral, G / A normal, B roughness). */
export function oneSurfaceTexture(scene: Scene, kind: OneKind): RawTexture {
  if (!isOwn(kind)) return surfaceTexture(scene, kind as SurfaceKind);
  let m = owned.get(scene);
  if (!m) { m = new Map(); owned.set(scene, m); const gone = m; scene.onDisposeObservable.addOnce(() => { gone.clear(); owned.delete(scene); }); }
  let t = m.get(kind);
  if (!t) {
    const n = SURFACE_SIZE, d = new Uint8ClampedArray(n * n * 4);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const o = (y * n + x) * 4;
      d[o] = d[o + 1] = d[o + 2] = Math.round(50 + oneSurfaceAt(kind, x / n, y / n) * 150); d[o + 3] = 255;
    }
    encodeDetail(d, n, { normal: 2.2, rough: 0.5 });
    t = RawTexture.CreateRGBATexture(new Uint8Array(d.buffer), n, n, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
    t.name = `fel_one_${kind}`; t.wrapU = Texture.WRAP_ADDRESSMODE; t.wrapV = Texture.WRAP_ADDRESSMODE; t.anisotropicFilteringLevel = 4;
    m.set(kind, t);
  }
  return t;
}

export const ONE_SURFACE_PLUGIN = 'FELOneSurface';

export class OneSurfacePlugin extends MaterialPluginBase {
  kind: OneKind = 'concrete';
  /** 1 = the whole grain; less where the material is a painting of its own (a field with its lines). */
  weight = 1;
  /** The dark at a wall's foot: the ground's height, how far it climbs (m), how dark (0 = none). */
  foot: [number, number, number] = [0, 0.5, 0];
  texture: BaseTexture | null = null;
  private readonly green = new Color3(1, 1, 1);
  private _enabled = false;
  constructor(material: Material) { super(material, ONE_SURFACE_PLUGIN, 240, { FEL_ONE: false, FEL_ONE_STD: false }); }
  /** WebGPU's WGSL materials get no code from it, so they keep their plain look (WetSurface says why it must not refuse). */
  isCompatible(): boolean { return true; }
  get isEnabled(): boolean { return this._enabled; }
  set isEnabled(v: boolean) { if (this._enabled === v) return; this._enabled = v; this.markAllDefinesAsDirty(); this._enable(v); }
  isReadyForSubMesh(): boolean { return !this._enabled || !this.texture || this.texture.isReady(); }
  prepareDefines(defines: Record<string, unknown>): void {
    defines.FEL_ONE = this._enabled && !!this.texture;
    defines.FEL_ONE_STD = this._material instanceof StandardMaterial;
  }
  getClassName(): string { return 'FelOneSurfacePlugin'; }
  getActiveTextures(list: BaseTexture[]): void { if (this._enabled && this.texture) list.push(this.texture); }
  hasTexture(t: BaseTexture): boolean { return this.texture === t; }
  getSamplers(samplers: string[]): void { samplers.push('felOneMap'); }
  getUniforms(lang?: ShaderLanguage): { ubo: { name: string; size: number; type: string }[]; fragment?: string } {
    const ubo = [{ name: 'felOneA', size: 4, type: 'vec4' }, { name: 'felOneB', size: 4, type: 'vec4' }, { name: 'felOneC', size: 4, type: 'vec4' }, { name: 'felOneG', size: 4, type: 'vec4' }];
    if (lang === ShaderLanguage.WGSL) return { ubo };
    return { ubo, fragment: '#ifdef FEL_ONE\n uniform vec4 felOneA; uniform vec4 felOneB; uniform vec4 felOneC; uniform vec4 felOneG;\n#endif' };
  }
  bindForSubMesh(ubo: UniformBuffer, _s: Scene, _e: AbstractEngine, _m: SubMesh): void {
    if (!this._enabled || !this.texture) return;
    const S = ONE_SURFACE[this.kind], w = this.weight;
    ubo.updateFloat4('felOneA', 1 / S.tileM, 1 / S.driftM, S.grain * w, S.drift * w);
    ubo.updateFloat4('felOneB', S.bump * w, S.rough * w, 0, 0);
    const G = ONE_GREEN[this.kind];
    if (G) {   // the reference at the light of what it replaces: divided by its own
      const std = this._material instanceof StandardMaterial, c = Color3.FromHexString(G.ref), g = std ? c : c.toLinearSpace();
      g.scaleToRef(G.light / Math.max(1e-3, g.r * 0.2126 + g.g * 0.7152 + g.b * 0.0722), this.green);
    }
    ubo.updateFloat4('felOneG', this.green.r, this.green.g, this.green.b, G ? G.share : 0);
    ubo.updateFloat4('felOneC', this.foot[0], 1 / Math.max(0.05, this.foot[1]), this.foot[2], 0);
    ubo.setTexture('felOneMap', this.texture);
  }
  copyTo(p: MaterialPluginBase): void {
    const o = p as OneSurfacePlugin;
    o.kind = this.kind; o.weight = this.weight; o.foot = [...this.foot]; o.texture = this.texture; o.isEnabled = this._enabled;
  }
  serialize(): Record<string, unknown> { return { name: ONE_SURFACE_PLUGIN, kind: this.kind, weight: this.weight, foot: this.foot, on: this._enabled }; }
  parse(o: Record<string, unknown>, scene: Scene): void {
    if (typeof o.kind === 'string' && o.kind in ONE_SURFACE) this.kind = o.kind as OneKind;
    if (typeof o.weight === 'number') this.weight = o.weight;
    if (Array.isArray(o.foot)) this.foot = o.foot as [number, number, number];
    if (o.on) { this.texture = oneSurfaceTexture(scene, this.kind); this.isEnabled = true; }
  }
  getCustomCode(shaderType: string, lang?: ShaderLanguage): Nullable<Record<string, string>> {
    if (lang === ShaderLanguage.WGSL || shaderType !== 'fragment') return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `
        #ifdef FEL_ONE
          uniform sampler2D felOneMap;
        #endif`,
      CUSTOM_FRAGMENT_BEFORE_LIGHTS: `
        float felOneF = 1.0, felOneR = 0.0;
        #ifdef FEL_ONE
        {
          vec3 oN = normalW, oA = abs(oN);
          // the face's main axis: the floor from above, a wall from its side
          vec3 oU = vec3(1.0, 0.0, 0.0), oV = vec3(0.0, 0.0, 1.0);
          if (oA.y < max(oA.x, oA.z)) { oU = oA.x > oA.z ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0); oV = vec3(0.0, 1.0, 0.0); }
          vec2 oP = vec2(dot(vPositionW, oU), dot(vPositionW, oV));
          vec4 oD = texture2D(felOneMap, oP * felOneA.x);
          vec4 oM = texture2D(felOneMap, vec2(oP.x * 0.8 - oP.y * 0.6, oP.x * 0.6 + oP.y * 0.8) * felOneA.y + 0.37);   // the drift, turned so no grid shows
          felOneF = 1.0 + (oD.r - 0.5) * 2.0 * felOneA.z + (oM.r - 0.5) * 2.0 * felOneA.w;
          float oFoot = (1.0 - oA.y) * felOneC.z * exp(-max(0.0, vPositionW.y - felOneC.x) * felOneC.y);
          felOneF = clamp(felOneF, 0.3, 1.7) * (1.0 - oFoot);
          felOneR = (oD.b - 0.5) * 2.0 * felOneB.y;
          normalW = normalize(oN + (oU * (oD.a - 0.5) + oV * (oD.g - 0.5)) * 2.0 * felOneB.x);
          #ifdef FEL_ONE_STD
            vec3 oC = baseColor.rgb * diffuseColor;
          #else
            vec3 oC = surfaceAlbedo;
          #endif
          if (felOneG.w > 0.0) {
            float oIs = smoothstep(0.04, 0.3, (oC.g - max(oC.r, oC.b)) / max(oC.g, 0.001)) * felOneG.w;
            vec3 oTo = mix(oC, felOneG.rgb * dot(oC, vec3(0.2126, 0.7152, 0.0722)), oIs);
            #ifdef FEL_ONE_STD
              baseColor.rgb *= oTo / max(oC, vec3(0.001));
            #else
              surfaceAlbedo = oTo;
            #endif
          }
          #ifdef FEL_ONE_STD
            baseColor.rgb *= felOneF;
          #else
            surfaceAlbedo *= felOneF * felOneF;   // linear light: the same step the eye sees on a Standard material
          #endif
        }
        #endif`,
      '!float microSurface=reflectivityOut\\.microSurface;': `
        #ifdef FEL_ONE
          reflectivityOut.roughness = clamp(reflectivityOut.roughness + felOneR, 0.04, 1.0);
          reflectivityOut.microSurface = 1.0 - reflectivityOut.roughness;
        #endif
        float microSurface=reflectivityOut.microSurface;`,
      // the colour a venue glows its paint with (the ambient floor rule) carries the grain too, or it washes it out
      CUSTOM_FRAGMENT_BEFORE_FINALCOLORCOMPOSITION: `
        #if defined(FEL_ONE) && !defined(FEL_ONE_STD)
          finalEmissive *= felOneF * felOneF;
        #endif`,
    };
  }
}
RegisterClass('BABYLON.FelOneSurfacePlugin', OneSurfacePlugin);

// ── which surface is which ───────────────────────────────────────────────────────

/** Never dressed: bodies and what they hold, balls, aims and marks, lights, screens, words, water, sky, glass, nets, and the scanned maps. */
export const ONE_LEAVE = /(^|_)(ball|racket|racquet|bat|club|glove|aim|ring|reticle|marker?|trail|glow|led|neon|lamp_?head|lhead|bulb|flood|screen|scoreboard|sign|text|label|logo|glass|net|water|ocean|sea|foam|sky|dome|decal|contact|line|chalk|crowd|fan|card|flame|fire|spark|beam|laser|shadow|hud|arrow|pickup|coin|star|gem|cup|hole)(s|\d|_|$)|^(__|nexus_sky|bk_|fel_|vb_|aim_|ring_|player|ghost|gate|ProxyMesh)|Mesh_\d+$/i;

const NAMES: ReadonlyArray<readonly [RegExp, OneKind]> = [
  [/^(ofwall|park_wall|park_tier)/i, 'pads'],
  [/tartan|running_?track|track_(start|finish)|apron_track/i, 'tartan'],
  [/^green(_|$)|fringe|turf|grass|lawn|fairway|rough|infield|outfield|pitch|gridiron|hedge_?top/i, 'turf'],
  [/bunker|sand|beach|dune|clay|mound|dirt/i, 'sand'],
  [/snow|piste|ice/i, 'snow'],
  [/leaf|leaves|bush|hedge|crown|canopy|frond|palm_c|foliage|tree_?top|shrub/i, 'leaf'],
  [/trunk|bark|palm_t|log/i, 'bark'],
  [/rock|cliff|boulder|stone|mountain|hill|ridge/i, 'stone'],
  [/brick/i, 'brick'],
  [/roof(?!top)|shingle|tile_?roof/i, 'roofTile'],
  [/wood|plank|deck|bench|boardwalk|fence|crate|pier|stage|podium|table|shelf|dugout/i, 'wood'],
  [/tent|awning|flag|banner|canvas|umbrella|parasol|curtain|tarp|cage_(board|wind)|windscreen/i, 'canvas'],
  [/pole|post|rail|truss|steel|metal|mast|beam|goal|frame|gantry|scaffold|barrier/i, 'metal'],
  [/court|floor|mat(_|$)/i, 'court'],
  [/wall|stand|tier|bleacher|step|kerb|curb|path|plaza|concrete|parapet|pillar|column|ramp|tower|building|house|facade|apron|surround|ground|block/i, 'concrete'],
];

export interface OneSurfaceAsk { mesh: string; material: string; rgb: readonly [number, number, number]; flat: boolean; detail?: string }
/** Pure: which kind a surface is, from its names, then its colour (sRGB 0..1) and whether it lies flat. */
export function oneSurfaceKind(a: OneSurfaceAsk): OneKind {
  // a venue's painted floor is white under its picture: the ground detail it was given says what it is
  if (a.flat && a.detail) for (const [re, k] of DETAILS) if (re.test(a.detail)) return k;
  for (const s of [a.mesh, a.material]) for (const [re, k] of NAMES) if (re.test(s)) {
    if ((k === 'concrete' || k === 'court') && a.flat && isGreen(a.rgb)) return 'turf';   // `venue_ground` painted green is a field
    if (k === 'concrete' && a.flat && isTan(a.rgb)) return 'sand';
    if (k === 'stone' && isGreen(a.rgb)) return 'turf';   // a green hill is grass, not rock
    if (k === 'concrete' && !a.flat && /wall|building|house|facade|block/i.test(s)) return 'plaster';
    return k;
  }
  if (isGreen(a.rgb)) return a.flat ? 'turf' : 'leaf';
  if (isTan(a.rgb)) return a.flat ? 'sand' : 'wood';
  return a.flat ? 'concrete' : 'plaster';
}
// (2026-12-27: `detail_court` — an indoor floor, the gym's boards and the night court's gloss of nexus/courtSets.ts. Without it a
// `venue_ground` is concrete by its name, and concrete's slab seams drew a grid of paving on a wood floor.)
const DETAILS: ReadonlyArray<readonly [RegExp, OneKind]> = [[/detail_grass/, 'turf'], [/detail_sand/, 'sand'], [/detail_wood/, 'wood'], [/detail_(snow|ice)/, 'snow'], [/detail_court/, 'court']];
const isGreen = ([r, g, b]: readonly [number, number, number]): boolean => g > r * 1.12 && g > b * 1.12;
const isTan = ([r, g, b]: readonly [number, number, number]): boolean => r > g * 1.02 && g > b * 1.12 && r - b > 0.12;

/** A surface is LARGE from this radius up (metres, world). */
export const ONE_LARGE_M = 0.7;
/** How much of the grain a painted surface (lines, numbers, a mown pattern) takes. */
export const PAINTED_WEIGHT = 0.7;

type AnyMat = PBRMaterial | StandardMaterial;
const isSurfaceMat = (m: unknown): m is AnyMat => (m instanceof PBRMaterial || m instanceof StandardMaterial) && m.getClassName() in { PBRMaterial: 1, StandardMaterial: 1 };

/** The materials a mesh draws with (a merged wall's sub-materials are each their own surface). */
const matsOf = (m: AbstractMesh): Material[] => {
  const mat = m.material as (Material & { subMaterials?: Array<Material | null> }) | null;
  return !mat ? [] : mat.subMaterials ? mat.subMaterials.filter((x): x is Material => !!x) : [mat];
};

/** Grounds another file painted and named for itself that take the grain all the same: the Venice courts' sand, walks and paint, with how much
 *  of it (they carry a picture of their own already). Dry beach sand takes the soft heaps of 'snow':
 *  'sand' has a raked bunker's ripples, and a whole beach of them read as brushed wood. */
export const ONE_GROUNDS: Readonly<Record<string, { kind: OneKind; weight: number }>> = {
  vb_sand_mat: { kind: 'snow', weight: 1.7 }, vb_ground_concrete_mat: { kind: 'concrete', weight: 0.6 }, court_street_mat: { kind: 'court', weight: 1.5 },
};

/** Why a mesh (or one of its materials) is not the surface rule's ('' = it is). */
export function oneSurfaceSkip(m: AbstractMesh, mat: Material | null | undefined = m.material): string {
  const seats = m.name === '__crowd_bleachers' || (!!mat && mat.name in ONE_GROUNDS);   // the steps a crowd sits on are a surface; the crowd is not
  if (m.isDisposed() || !m.name || (!seats && ONE_LEAVE.test(m.name))) return 'name';
  if (m.skeleton || m.morphTargetManager) return 'a body';
  if (m.billboardMode !== 0 || m.infiniteDistance || m.renderingGroupId !== 0) return 'its own pass';
  if (/^vb_rl_|^vb_court_paint_m$/.test(mat?.name ?? '')) return 'has its own surface';   // lane/rich-look: the showcase court's
  if (!isSurfaceMat(mat)) return 'material';
  if (!seats && ONE_LEAVE.test(mat.name)) return 'material name';
  if (mat.needAlphaBlendingForMesh(m) || mat.needAlphaTesting()) return 'see-through';
  if (mat.bumpTexture) return 'has relief';
  if (mat instanceof StandardMaterial && mat.disableLighting) return 'unlit';
  if (mat instanceof PBRMaterial && mat.unlit) return 'unlit';
  if (/^fel_sign/.test(mat.emissiveTexture?.name ?? '')) return 'a sign';
  const e = mat.emissiveColor, a = colourOf(mat);
  if (!mat.emissiveTexture && Math.max(e.r, e.g, e.b) > Math.max(0.35, Math.max(...a) * 0.75)) return 'lit from inside';
  for (let p = m.parent; p; p = p.parent) if ((p as unknown as { skeleton?: unknown }).skeleton) return 'on a body';
  return '';
}
const colourOf = (m: AnyMat): [number, number, number] => {
  const c = m instanceof PBRMaterial ? m.albedoColor.toGammaSpace() : m.diffuseColor;
  return [c.r, c.g, c.b];
};

/** A prop small enough to stand on a blob (its widest side, m), and how dark the blob is. */
export const STILL_MAX_M = 7, STILL_MIN_H = 0.35, STILL_DARK = 0.5;
/** Pure: the blob under a box standing at `low` with these half sizes, or null when it does not stand on the ground, is flat, or is a wall. */
export function stillContactFor(cx: number, cz: number, low: number, ex: number, ey: number, ez: number, groundY: number): StillContact | null {
  if (Math.abs(low - groundY) > 0.3 || ey * 2 < STILL_MIN_H || Math.max(ex, ez) * 2 > STILL_MAX_M || Math.min(ex, ez) < 0.03) return null;
  return { x: cx, y: groundY, z: cz, w: ex * 2 * 1.5 + 0.25, l: ez * 2 * 1.5 + 0.25, strength: STILL_DARK * Math.min(1, 1.8 / Math.max(ex, ez, 0.9) / 2) };
}
/** The still props' blobs a mesh asks for: under itself, or under each copy where it is drawn many times. */
export function stillContacts(m: AbstractMesh, groundY: number): StillContact[] {
  const mesh = m as Mesh, x = mesh.geometry?.extend;
  if (!x) return [];
  const world = m.computeWorldMatrix(true), out: StillContact[] = [];
  for (const w of mesh.hasThinInstances ? mesh.thinInstanceGetWorldMatrices().map((t) => t.multiply(world)) : [world]) {
    const lo = new Vector3(Infinity, Infinity, Infinity), hi = new Vector3(-Infinity, -Infinity, -Infinity);
    for (let k = 0; k < 8; k++) {
      const p = Vector3.TransformCoordinates(new Vector3(k & 1 ? x.maximum.x : x.minimum.x, k & 2 ? x.maximum.y : x.minimum.y, k & 4 ? x.maximum.z : x.minimum.z), w);
      lo.minimizeInPlace(p); hi.maximizeInPlace(p);
    }
    const c = stillContactFor((lo.x + hi.x) / 2, (lo.z + hi.z) / 2, lo.y, (hi.x - lo.x) / 2, (hi.y - lo.y) / 2, (hi.z - lo.z) / 2, groundY);
    if (c) out.push(c);
  }
  return out;
}
/** The most blobs a scene lays (copies in one draw; past this a venue is a forest and nobody counts). */
export const STILL_MOST = 160;

/** A board painted with light (an ad, a scoreboard's frame) in daylight glows at this much of itself, or the sun burns it white. */
export const DAY_BOARD = 0.5;
/** A sign's lit words on a dark face, by day: the words keep this much of their light and the face this much of its paint, so they still read in the sun. */
export const DAY_SIGN = { words: 0.8, face: 0.35 };
/** A venue box's painted crowd in the sun: the light it was given to be seen in the dark greyed it out. */
export const DAY_SEATS = 0.4;
/** The painted walls of a crowd and the bodies in the seats, which at night stand outside every light the venue has. */
const NIGHT_SEATS = /^(wall_mat_|crowd_body_mat|crowd_card_mat)/;
const turnNormals = (m: Mesh): void => { const n = m.getVerticesData(VertexBuffer.NormalKind); if (n) m.setVerticesData(VertexBuffer.NormalKind, Array.from(n, (v) => -v)); };
/** A venue box's four painted walls are planes seen from behind: their normals look outward, so the lamps never lit the crowd painted on them
 *  and the desktop's ambient shade blacked it out. Turn the normals of one that looks away from the field; true when it did. */
export function faceIn(m: Mesh): boolean {
  const n = m.getVerticesData(VertexBuffer.NormalKind);
  if (!n || m.getTotalVertices() !== 4) return false;
  const w = Vector3.TransformNormal(new Vector3(n[0], n[1], n[2]), m.computeWorldMatrix(true)), p = m.getAbsolutePosition(), o = (m.parent as TransformNode | null)?.getAbsolutePosition?.() ?? Vector3.Zero();
  if (w.x * (p.x - o.x) + w.z * (p.z - o.z) <= 0) return false;
  turnNormals(m); return true;
}
/** THINGS A MODE LEFT AS ONE GLOWING COLOUR, by the material they wear: the same size, the same place, a finished surface. */
export const ONE_TRIM: Readonly<Record<string, { paint: TrimKind; repeat: number; glow: number }>> = {
  gp_ring_mat: { paint: 'band', repeat: 10, glow: 0.3 }, gp_pad_mat: { paint: 'springboard', repeat: 1, glow: 0.16 }, gp_fan_mat: { paint: 'turbine', repeat: 1, glow: 0.12 },
};
export type TrimKind = 'band' | 'springboard' | 'turbine';
const TRIM_PX = 128, hexRgb = (h: string): readonly [number, number, number] => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const TRIM = { white: hexRgb('#f6f4ec'), orange: hexRgb('#ff7a1c'), seam: hexRgb('#5a3a22'), cyan: hexRgb('#25c4dc'), rubber: hexRgb('#262d35'), tread: hexRgb('#39434d'), steel: hexRgb('#8d99a3'), dark: hexRgb('#1c242b'), red: hexRgb('#d8392c') };
/** Pure: a trim's colour at (u, v), 0..1. */
export function trimAt(kind: TrimKind, u: number, v: number): readonly [number, number, number] {
  if (kind === 'band') return u < 0.02 || (u > 0.5 && u < 0.52) ? TRIM.seam : u < 0.5 ? TRIM.orange : TRIM.white;   // a hoop to fly through: orange and white bands
  const x = u - 0.5, y = v - 0.5;
  if (kind === 'springboard') {   // black rubber with a tread, a cyan edge, two arrows down the line
    if (Math.max(Math.abs(x), Math.abs(y)) > 0.44) return TRIM.cyan;
    for (const at of [-0.16, 0.12]) if (Math.abs(x) < 0.26 && Math.abs(y - at + Math.abs(x) * 0.8 - 0.08) < 0.045) return TRIM.white;
    return Math.hypot(((u * 14) % 1) - 0.5, ((v * 14) % 1) - 0.5) < 0.24 ? TRIM.tread : TRIM.rubber;
  }
  const r = Math.hypot(x, y), a = Math.atan2(y, x);   // a turbine: a steel rim, five blades with red tips, a hub
  if (r > 0.45) return r < 0.5 ? TRIM.steel : TRIM.rubber;
  if (r < 0.08) return TRIM.steel;
  const blade = (((a / (Math.PI * 2)) * 5 + r * 0.7 + 10) % 1);
  return blade < 0.42 ? (r > 0.37 ? TRIM.red : TRIM.white) : TRIM.dark;
}
const trimTexture = (scene: Scene, kind: TrimKind): RawTexture => {
  const n = TRIM_PX, d = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) d.set([...trimAt(kind, (x + 0.5) / n, (y + 0.5) / n), 255], (y * n + x) * 4);
  const t = RawTexture.CreateRGBATexture(d, n, n, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
  t.name = `fel_one_trim_${kind}`; t.wrapU = Texture.WRAP_ADDRESSMODE; t.wrapV = Texture.WRAP_ADDRESSMODE; t.anisotropicFilteringLevel = 4;
  return t;
};

/** What the land round a venue's own floor is, by what stands on its horizon: a court in a park has grass past its fence, not a bare lot. */
export const ONE_LAND: Partial<Record<Horizon, { kind: OneKind; color: string }>> = { park: { kind: 'turf', color: '#5c7a38' }, desert: { kind: 'sand', color: '#b3875a' }, coast: { kind: 'sand', color: '#cdb58a' } };

/** How far in front of a sign (m) a tree is in its way, and how far past its sides. */
export const SIGN_CLEAR = 34, SIGN_SIDE = 3;
/** Pure: does something standing at `t` hide a sign at `p` whose face looks along (nx, nz) and is `half` wide each side? */
export function hidesSign(p: { x: number; z: number }, nx: number, nz: number, half: number, t: { x: number; z: number }): boolean {
  const dx = t.x - p.x, dz = t.z - p.z, f = dx * nx + dz * nz;
  return f > 0 && f < SIGN_CLEAR && Math.abs(dx * nz - dz * nx) < half + SIGN_SIDE;
}

/** A pane between the lens and the play keeps this much of its milk. */
export const PANE_CLEAR = 0.14;
/** Pure: is this a pane the play is seen through? Plain, upright, large and faint. */
export function isPane(o: { alpha: number; pic: boolean; name: string; half: { x: number; y: number; z: number } }): boolean {
  const { x, y, z } = o.half;
  return o.alpha > 0.03 && o.alpha < 0.55 && !o.pic && y > 0.6 && Math.max(x, z) > 1.5 && /glass|cage|pane|perspex|wall|screen/i.test(o.name);
}

/** Is this a sign whose own light is painted over it? A Standard material ADDS its emissive colour to its emissive picture, so the white the signs
 *  were given (meant as "show the picture as it is") turned every board, hole sign and shot card into a blank white panel. */
export function washedBoard(m: StandardMaterial): boolean {
  const e = m.emissiveColor, hi = Math.max(e.r, e.g, e.b);
  return !!m.emissiveTexture && !m.diffuseTexture && m.disableLighting && hi > 0.3 && hi - Math.min(e.r, e.g, e.b) < 0.1 && (!m.opacityTexture || m.opacityTexture === m.emissiveTexture);
}

export interface OneSurfacesHandle {
  /** What was dressed: material name → kind (probes and the automatic check read it). */
  readonly dressed: ReadonlyMap<string, OneKind>;
  /** How many still props stand on a contact shadow (phones). */
  readonly contacts: number;
  /** Dress what has arrived since (a late prop set); called by itself for a while after the mount. */
  sweep(list?: readonly AbstractMesh[]): number;
  dispose(): void;
}

/** Things a mode moves between rounds (golf's hole): a still blob would stay where the first one stood. */
const PER_ROUND = /^(gp_|green|pole|pin|flag|hole|cup)/;

/** Seconds after the mount that the whole scene is looked over again (a kit's models land after load()); after it, only what a round builds new. */
export const ONE_LATE_S = 20;

/** Dress the scene's large still surfaces. `groundY`: the height things stand at (a flat venue), or null where the ground rolls. */
export function mountOneSurfaces(scene: Scene, groundY: number | null = 0, day = false, land?: Horizon, dimBoards = day): OneSurfacesHandle {
  const dressed = new Map<string, OneKind>(), plugins: OneSurfacePlugin[] = [], done = new WeakSet<Material>();
  const stood = new WeakSet<AbstractMesh>(), at = new TransformNode('fel_one_contacts', scene);
  const phone = (scene.metadata as { felTier?: string } | null)?.felTier === 'mobile';
  let gone = false, contacts = 0, t = 0;
  /** Blobs under the props that stand on the ground: phones only (contactShadow's pool), each mesh asked once. */
  const stand = (): void => {
    if (groundY === null || t > ONE_LATE_S) return;
    const list: StillContact[] = [];
    for (const m of scene.meshes) {
      if (stood.has(m) || !m.isEnabled() || !m.isVisible || PER_ROUND.test(m.name) || oneSurfaceSkip(m, matsOf(m)[0])) continue;
      stood.add(m);
      const c = stillContacts(m, groundY);
      if (c.length <= STILL_MOST - contacts - list.length) list.push(...c);
    }
    contacts += addStillContacts(scene, at, list);
  };
  const undo: Array<() => void> = [], asked = new WeakSet<Material>(), lifted = new WeakSet<BaseTexture>();
  /** A frozen material takes a new number only once it is thawed. */
  const awake = (mat: Material): void => { if (mat.isFrozen) { mat.unfreeze(); scene.executeWhenReady(() => { if (!gone) mat.freeze(); }); } };
  /** Boards that burn white by day, and milk on the panes the play is seen through. */
  const trims = new Map<TrimKind, RawTexture>();
  const trim = (mat: PBRMaterial, T: { paint: TrimKind; repeat: number; glow: number }): void => {
    if (mat.albedoTexture) return;
    let tex = trims.get(T.paint);
    if (!tex) { tex = trimTexture(scene, T.paint); tex.uScale = T.repeat; trims.set(T.paint, tex); }
    const c = mat.albedoColor, e = mat.emissiveColor; awake(mat);
    mat.albedoTexture = tex; mat.emissiveTexture = tex; mat.albedoColor = Color3.White(); mat.emissiveColor = Color3.White().scale(T.glow);
    undo.push(() => { mat.albedoTexture = null; mat.emissiveTexture = null; mat.albedoColor = c; mat.emissiveColor = e; });
  };
  /** The trees a prop set stood in front of its own sign: that copy is drawn at no size. */
  const clearSigns = (list: readonly AbstractMesh[]): void => {
    const signs = scene.meshes.filter((m) => /^vs_board_/.test(m.name));
    if (!signs.length) return;
    const spots = signs.map((m) => {
      const w = m.computeWorldMatrix(true), n = Vector3.TransformNormal(new Vector3(0, 0, -1), w), l = Math.hypot(n.x, n.z) || 1, b = m.getBoundingInfo().boundingBox.extendSize;
      return { p: m.getAbsolutePosition(), nx: n.x / l, nz: n.z / l, half: b.x * m.absoluteScaling.x };
    });
    for (const m of list) {
      const mesh = m as Mesh;
      if (cleared.has(m) || !/^tree_/.test(m.name) || !mesh.hasThinInstances) continue;
      cleared.add(m);
      const world = mesh.thinInstanceGetWorldMatrices(), was = new Float32Array(world.length * 16), now = new Float32Array(world.length * 16); let hid = 0;
      world.forEach((w, i) => {
        w.copyToArray(was, i * 16); const at = w.getTranslation(), hide = spots.some((s) => hidesSign(s.p, s.nx, s.nz, s.half, at));
        if (hide) { Matrix.Compose(Vector3.Zero(), Quaternion.Identity(), at).copyToArray(now, i * 16); hid++; } else w.copyToArray(now, i * 16);
      });
      if (!hid) continue;
      mesh.thinInstanceSetBuffer('matrix', now, 16, true); undo.push(() => { if (!mesh.isDisposed()) mesh.thinInstanceSetBuffer('matrix', was, 16, true); });
    }
  };
  /** The baked palm's middle file ships without its leaf picture (veniceBoardwalk gives it the far file's): every other place that plants it
   *  stood under blank white leaves. The same picture, read once from the same file. */
  let leaves: Promise<BaseTexture | null> | null = null;
  const greenPalm = (mat: PBRMaterial): void => {
    leaves ??= LoadAssetContainerAsync('/models/props/venice/env2/palm_hero_lod2.glb', scene).then((c) => {
      const from = c.materials.find((m) => m.name === 'palm_frond') as PBRMaterial | undefined, tex = from?.albedoTexture ?? null;
      if (from) from.albedoTexture = null;
      if (tex) { const i = c.textures.indexOf(tex); if (i >= 0) c.textures.splice(i, 1); scene.addTexture(tex); undo.push(() => tex.dispose()); }
      c.dispose(); if (gone) { tex?.dispose(); return null; }
      return tex;
    }).catch(() => null);   // no file, no leaves: the palm stays as it was
    void leaves.then((tex) => { if (!tex || gone) return; awake(mat); mat.albedoTexture = tex; undo.unshift(() => { mat.albedoTexture = null; }); });
  };
  const cleared = new WeakSet<AbstractMesh>();
  const quiet = (list: readonly AbstractMesh[]): void => {
    for (const m of list) for (const mat of matsOf(m)) {
      if (mat instanceof PBRMaterial && mat.name === 'palm_frond' && !mat.albedoTexture && !asked.has(mat)) { asked.add(mat); greenPalm(mat); continue; }
      if (mat instanceof PBRMaterial && mat.name in ONE_TRIM) {
        if (/^gp_fan/.test(mat.name)) { if (m.name === 'gp_fan_blades') { const own = mat.clone('gp_fan_face_mat') as PBRMaterial; m.material = own; trim(own, ONE_TRIM[mat.name]); } continue; }   // the post keeps its plain paint
        if (!asked.has(mat)) { asked.add(mat); trim(mat, ONE_TRIM[mat.name]); }
        continue;
      }
      if (asked.has(mat) || !isSurfaceMat(mat) || m.skeleton) continue;
      if (/^wall_/.test(m.name) && faceIn(m as Mesh)) undo.push(() => { turnNormals(m as Mesh); });
      asked.add(mat);
      const e = m.getBoundingInfo().boundingBox.extendSizeWorld, pic = mat.emissiveTexture;
      if (mat instanceof PBRMaterial && m.name === 'net' && mat.alpha < 1 && !mat.albedoTexture) {   // a net, not a sheet of milky glass
        const tex = netTexture(scene), uv0 = uprightNet(m as Mesh), a0 = mat.alpha, c0 = mat.albedoColor, l0 = mat.useAlphaFromAlbedoTexture; awake(mat);
        mat.albedoTexture = tex; mat.useAlphaFromAlbedoTexture = true; mat.albedoColor = Color3.White(); mat.alpha = 1;
        undo.push(() => { mat.albedoTexture = null; mat.useAlphaFromAlbedoTexture = l0; mat.albedoColor = c0; mat.alpha = a0; tex.dispose(); if (uv0 && !m.isDisposed()) (m as Mesh).setVerticesData(VertexBuffer.UVKind, uv0); });
        continue;
      }
      if (day && mat instanceof PBRMaterial && pic && (/^fel_sign/.test(pic.name) || /^wall_mat_/.test(mat.name))) {
        const was = mat.emissiveColor, face = mat.albedoColor, sign = /^fel_sign/.test(pic.name); awake(mat);
        mat.emissiveColor = was.scale(sign ? DAY_SIGN.words : DAY_SEATS); if (sign) mat.albedoColor = face.scale(DAY_SIGN.face);
        undo.push(() => { mat.emissiveColor = was; mat.albedoColor = face; });
        continue;
      }
      if (mat.alpha < 1 && isPane({ alpha: mat.alpha, pic: !!(pic || (mat instanceof PBRMaterial ? mat.albedoTexture : mat.diffuseTexture)), name: `${m.name} ${mat.name}`, half: e })) {
        const was = mat.alpha; awake(mat); mat.alpha = was * PANE_CLEAR; undo.push(() => { mat.alpha = was; });
      } else if (mat instanceof StandardMaterial && washedBoard(mat)) {
        const e0 = mat.emissiveColor, l0 = pic!.level;
        if (!lifted.has(pic!)) { lifted.add(pic!); pic!.level = l0 * Math.max(e0.r, e0.g, e0.b); undo.push(() => { pic!.level = l0; }); }
        awake(mat); mat.emissiveColor = Color3.Black(); undo.push(() => { mat.emissiveColor = e0; });
      } else if (!day && mat instanceof PBRMaterial && NIGHT_SEATS.test(mat.name) && mat.albedoTexture && (!pic || pic === mat.albedoTexture)) {
        const was = mat.emissiveColor; awake(mat);   // a floodlit stand: the light a venue's lamps throw on its crowd
        mat.emissiveTexture = mat.albedoTexture; mat.emissiveColor = Color3.White().scale(/^wall/.test(mat.name) ? (phone ? 0.4 : 0.6) : phone ? 0.2 : 0.4);
        undo.push(() => { mat.emissiveTexture = pic; mat.emissiveColor = was; });
      } else if (dimBoards && pic && e.length() > ONE_LARGE_M && mat instanceof PBRMaterial && !mat.unlit && Math.max(mat.emissiveColor.r, mat.emissiveColor.g, mat.emissiveColor.b) > 0.5 && !/^(sky|nexus_sky|bk_)/.test(m.name)) {
        const was = mat.emissiveColor; awake(mat); mat.emissiveColor = was.scale(DAY_BOARD); undo.push(() => { mat.emissiveColor = was; });
      }
    }
  };
  const sweep = (list: readonly AbstractMesh[] = scene.meshes): number => {
    if (gone || scene.isDisposed) return 0;
    clearSigns(list); stand(); quiet(list);
    const by = new Map<AnyMat, AbstractMesh[]>();
    for (const m of list) for (const mat of matsOf(m)) {
      if (done.has(mat) || mat.name in ONE_TRIM || oneSurfaceSkip(m, mat)) continue;
      (by.get(mat as AnyMat) ?? by.set(mat as AnyMat, []).get(mat as AnyMat)!).push(m);
    }
    let n = 0;
    for (const [mat, meshes] of by) {
      let big = meshes[0], r = 0, low = Infinity;
      for (const m of meshes) {
        const b = m.getBoundingInfo().boundingBox, e = b.extendSizeWorld, l = e.length();
        if (l > r) { r = l; big = m; }
        low = Math.min(low, b.minimumWorld.y);
      }
      if (r < ONE_LARGE_M) continue;
      done.add(mat);
      const e = big.getBoundingInfo().boundingBox.extendSizeWorld, flat = e.y < Math.min(e.x, e.z) * 0.35;
      const tex = mat instanceof PBRMaterial ? mat.albedoTexture : mat.diffuseTexture;
      const detail = mat.detailMap?.isEnabled && !!mat.detailMap.texture;
      const own = land && big.name === 'venue_surround' ? ONE_LAND[land] : undefined, was = mat instanceof PBRMaterial ? mat.albedoColor : null;
      const paved = ONE_GROUNDS[mat.name], kind = paved?.kind ?? own?.kind ?? oneSurfaceKind({ mesh: big.name, material: mat.name, rgb: colourOf(mat), flat, detail: detail ? mat.detailMap.texture!.name : undefined });
      const p = (mat.pluginManager?.getPlugin(ONE_SURFACE_PLUGIN) as OneSurfacePlugin | null | undefined) ?? new OneSurfacePlugin(mat);
      p.kind = kind; p.texture = oneSurfaceTexture(scene, kind);
      p.weight = paved ? paved.weight : (own ? 1 : detail ? 0.5 : tex ? PAINTED_WEIGHT : 1) * (/^green(_|$)/.test(big.name) ? 0.6 : 1);   // a putting green is cut close
      p.foot = [groundY ?? 0, 0.55, groundY !== null && !flat && Math.abs(low - groundY) < 0.4 ? 0.45 : 0];
      const frozen = mat.isFrozen;
      if (frozen) mat.unfreeze();
      if (own && was && mat instanceof PBRMaterial) { mat.albedoColor = Color3.FromHexString(own.color).toLinearSpace(); undo.push(() => { mat.albedoColor = was; }); }
      p.isEnabled = true;
      if (frozen) scene.executeWhenReady(() => { if (!gone) mat.freeze(); });
      plugins.push(p); dressed.set(mat.name, kind); n++;
    }
    return n;
  };
  const first = sweep();
  console.info(`[FEL-ONE] surfaces: ${first} materials dressed, ${contacts} props stood on the ground`);
  let next = 1, fresh: AbstractMesh[] = [];
  const born = scene.onNewMeshAddedObservable.add((m) => { fresh.push(m); });
  const late = scene.onBeforeRenderObservable.add(() => {
    t += Math.min(0.1, scene.getEngine().getDeltaTime() / 1000);
    if (t < next) return;
    next = t + 1;
    if (!fresh.length) return;
    const list = fresh.filter((m) => !m.isDisposed()); fresh = [];
    if (t > ONE_LATE_S) sweep(list); else sweep();
  });
  const stop = (): void => { scene.onNewMeshAddedObservable.remove(born); scene.onBeforeRenderObservable.remove(late); };
  return {
    dressed, sweep, get contacts() { return contacts; },
    dispose() { gone = true; stop(); for (const p of plugins) p.isEnabled = false; plugins.length = 0; for (const u of undo.splice(0)) u(); for (const x of trims.values()) x.dispose(); trims.clear(); at.dispose(); },
  };
}
