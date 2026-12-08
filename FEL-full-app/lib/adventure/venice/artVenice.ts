/**
 * ART · VENICE (lane/env-venice, 2026-12-05; docs/PLAN-ART-10PHASE.md phase 7, "Venice: the hub and its courts at console grade").
 * The owner, 5 Dec: "The models and the environments still need big updates … Story mode, Venice, the sanctuary, etc." — and his
 * pick: build in-engine now (light, sky, water, materials, foliage, props, life) with code and CC0 files; his art agent makes the hero
 * models from docs/ART-BRIEF-VENICE.md and we swap them in.
 *
 * Mounted once by the hub (VeniceHubMode.load, one line) and fed its frames. Each part has its own knob in the feel panel's
 * "Art · Venice" group; every knob's 0 is the hub exactly as before (nothing is built, nothing is changed). Where a part has a phone
 * cost it reads 0 = off, 1 = desktop and TV, 2 = phones too (the art-courts rule):
 *
 *   art.veniceSea       the living sea (./veniceSea): swell, chop, breaking surf, the swash up the sand, wet sand, the sun's glitter
 *                       (desktop). One mesh for the old one, no texture: the phone pays nothing.
 *   art.veniceSun       the golden hour over the ocean: the sun brought down and round to the west-south-west, low over the water,
 *                       warmer and a little stronger (a lower sun lights the ground less); the sky's painted sunset turned to stand
 *                       where that light comes from and held there (it used to drift round the horizon), the sky's glow and clouds
 *                       aimed at it. No draw, no texture.
 *   art.veniceGround    the park's concrete, the sand and the bike path: a slow weathering in the shader (worn patches, damp and dry
 *                       drifts, every tier, no texture) and, on desktop and TV, CC0 photo sets in place of the painted tiles
 *                       (Poly Haven, public/textures/venice/CREDITS.md): colour, normal and roughness/AO.
 *   art.venicePalmSway  the palms' fronds in the sea wind (a vertex sway on the fronds' own material, every copy, every tier: no draw).
 *
 * THE SAME-FRAME A/B. On a probe's run (dev, or an agent run on a loopback host) the hub publishes `window.__FEL_ART_VENICE__`
 * (setAll / set / state): scripts/probes/env-venice/shots.mjs renders one frozen frame with the art on, off, and on again. Off puts back
 * exactly what was there.
 */

import { Color3, MaterialPluginBase, Mesh, PBRMaterial, ShaderLanguage, Texture, Vector3 } from '@babylonjs/core';
import type { AbstractEngine, AbstractMesh, DirectionalLight, HemisphericLight, Material, Nullable, Observer, Scene, SubMesh, TransformNode, UniformBuffer } from '@babylonjs/core';
import { feel } from '@/lib/feel-panel/feel';
import { devOrAgentHooks } from '@/lib/agentRunHooks';
import { courtsRect, v1Area } from './hubWorld';
import { mountVeniceSea, type VeniceSea } from './veniceSea';
import { mountVeniceDressing, mountVenicePier, type VeniceDressing, type VenicePier } from './veniceDressing';
import { BOAT_STOP, JETTY } from './coastDoor';
import { mountVeniceLocals, type VeniceLocals } from './veniceLocals';

/** Shipped values (0 = the hub as before; 1 = desktop and TV; 2 = phones too). Set from the phone row's measurement: FEEL-PANEL.md
 *  "env-venice". */
export const VENICE_SEA = 2;
export const VENICE_SUN = 2;
export const VENICE_GROUND = 2;
export const VENICE_PALM_SWAY = 2;
/** The beach's furniture (./veniceDressing): one draw; desktop and TV (the phone row is at 66 of 66 draws). */
export const VENICE_PROPS = 1;
/** The beach's traffic (./veniceLocals): desktop and TV only (bodies cost a phone draws it does not have). */
export const VENICE_LOCALS = 1;
/** The boat landing in wood (./veniceDressing mountVenicePier): one mesh for the placeholder's one, every tier. */
export const VENICE_PIER = 2;

export type ArtVenicePart = 'sea' | 'sun' | 'ground' | 'palmSway' | 'props' | 'locals' | 'pier';
export const ART_VENICE_PARTS: readonly ArtVenicePart[] = ['sea', 'sun', 'ground', 'palmSway', 'props', 'locals', 'pier'];
/** Each knob read by its own literal id (the feel panel's catalogue test finds them so). */
const KNOB: Record<ArtVenicePart, () => number> = {
  sea: () => feel('art.veniceSea', VENICE_SEA), sun: () => feel('art.veniceSun', VENICE_SUN), ground: () => feel('art.veniceGround', VENICE_GROUND),
  palmSway: () => feel('art.venicePalmSway', VENICE_PALM_SWAY), props: () => feel('art.veniceProps', VENICE_PROPS), locals: () => feel('art.veniceLocals', VENICE_LOCALS),
  pier: () => feel('art.venicePier', VENICE_PIER),
};

/** Pure: does a knob value reach this tier? 1 = desktop and TV; 2 = every tier. (art.veniceLocals is 0 / 1: desktop and TV only.) */
export function artReaches(v: number, tier: string): boolean { return v >= 1.5 || (v >= 0.5 && tier !== 'mobile'); }
/** The knob's value for this load (the feel panel, then the shipped value). */
export const artVeniceKnob = (part: ArtVenicePart): number => KNOB[part]();

/** The golden-hour sun (new look numbers; the owner's eye is the judge). `toward`: the unit direction TO the sun — west-south-west,
 *  low over the water (≈ 32° up). Today's mood sun is in the east-south-east at ≈ 55° up, opposite the sea. */
export const SUN_LOOK = Object.freeze({ toward: [-0.78, 0.53, 0.34] as const, intensity: 2.8, color: '#ffc48a', hemi: 0.85 });
/** Where the dome's photograph (public/backdrops/baked/beach.jpg) has its sun: u across the 1024-px bake. */
export const BAKE_SUN_U = 0.332;

/** Pure: the dome's rotation (rad) that stands the bake's painted sun in the direction (tx, tz). Babylon's sphere puts u at azimuth
 *  −2πu and a rotation r takes r off it: φ = −2πu − r. */
export function domeYawForSun(tx: number, tz: number, sunU = BAKE_SUN_U): number {
  const r = -2 * Math.PI * sunU - Math.atan2(tz, tx);
  return ((r % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
}

/** The CC0 ground sets (desktop and TV). Paths under public/; `tileM` is the photo's real size on the ground (m). */
export const GROUND_SETS = Object.freeze({
  sand: { dir: '/textures/venice/sand_01', tileM: 3.0 },
  concrete: { dir: '/textures/venice/brushed_concrete_03', tileM: 2.4 },
  asphalt: { dir: '/textures/venice/asphalt_02', tileM: 3.0 },
});

/** Each photo's linear multiplier, so its average lands on the place's colour (the photos are darker and browner than a sun-bleached
 *  beach park): (target sRGB / the photo's mean sRGB)^2.2 per channel, measured on the 1k maps. Targets: sand (0.78, 0.70, 0.56),
 *  concrete (0.58, 0.56, 0.53), asphalt (0.33, 0.34, 0.36); the first cut (concrete 0.66) washed out under the haze on the frames. New
 *  look numbers. */
export const GROUND_TINT: Record<keyof typeof GROUND_SETS, [number, number, number]> = {
  sand: [1.5, 1.48, 1.72], concrete: [2.05, 2.55, 3.45], asphalt: [0.85, 0.89, 1.17],
};

// ── the ground's weathering (every tier) ───────────────────────────────────────────────────────────────────────────────────────
const GROUND_PLUGIN = 'FELVeniceGround';
class GroundPlugin extends MaterialPluginBase {
  kind = 0;   // 0 sand, 1 concrete, 2 asphalt
  /** The slab's expansion joints drawn in (desktop: the photo concrete has none; the phone's painted tile has its own seams). */
  joints = 0;
  private _enabled = false;
  constructor(material: Material) { super(material, GROUND_PLUGIN, 270, { FEL_VGROUND: false }); }
  isCompatible(): boolean { return true; }
  get isEnabled(): boolean { return this._enabled; }
  set isEnabled(v: boolean) { if (this._enabled === v) return; this._enabled = v; this.markAllDefinesAsDirty(); this._enable(v); }
  prepareDefines(defines: Record<string, unknown>): void { defines.FEL_VGROUND = this._enabled; }
  getClassName(): string { return 'VeniceGroundPlugin'; }
  getUniforms(lang?: ShaderLanguage): { ubo: { name: string; size: number; type: string }[]; fragment?: string } {
    const ubo = [{ name: 'felVgKind', size: 2, type: 'vec2' }];
    if (lang === ShaderLanguage.WGSL) return { ubo };
    return { ubo, fragment: `#ifdef FEL_VGROUND
      uniform vec2 felVgKind;
    #endif` };
  }
  bindForSubMesh(ubo: UniformBuffer, _s: Scene, _e: AbstractEngine, _m: SubMesh): void { if (this._enabled) ubo.updateFloat2('felVgKind', this.kind, this.joints); }
  getCustomCode(shaderType: string, lang?: ShaderLanguage): Nullable<Record<string, string>> {
    if (lang === ShaderLanguage.WGSL || shaderType !== 'fragment') return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `
        #ifdef FEL_VGROUND
          float felVgHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          float felVgNoise(vec2 p) {
            vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
            return mix(mix(felVgHash(i), felVgHash(i + vec2(1.0, 0.0)), f.x), mix(felVgHash(i + vec2(0.0, 1.0)), felVgHash(i + vec2(1.0, 1.0)), f.x), f.y);
          }
          float felVgFbm(vec2 p) { return (felVgNoise(p) * 2.0 + felVgNoise(p * 2.07 + vec2(13.1, -7.3)) + felVgNoise(p * 4.3 + vec2(-3.7, 21.9)) * 0.5) / 3.5; }
        #endif`,
      CUSTOM_FRAGMENT_UPDATE_ALPHA: `
        #ifdef FEL_VGROUND
        {
          vec2 p = vPositionW.xz;
          float n = felVgFbm(p * 0.035), f = felVgNoise(p * 0.23 + vec2(50.0, -20.0));
          vec3 k = vec3(1.0);
          if (felVgKind.x < 0.5) {
            // sand: damp and dry drifts tens of metres across, a fine ripple of tone
            float v = 0.86 + 0.22 * n + 0.06 * (f - 0.5);
            k = vec3(v * (1.0 + 0.03 * (n - 0.5)), v, v * (1.0 - 0.04 * (n - 0.5)));
          } else if (felVgKind.x < 1.5) {
            // concrete: sun-bleached and worn patches, oil-dark stains here and there, the slab's expansion joints (4 m)
            float v = 0.84 + 0.24 * n + 0.07 * (f - 0.5);
            float stain = smoothstep(0.78, 0.92, felVgNoise(p * 0.11 + vec2(7.0, 3.0))) * 0.18;
            vec2 gj = abs(fract(p / 4.0 + 0.5) - 0.5) * 4.0;
            vec2 fw = max(fwidth(p), vec2(1e-4));
            vec2 jj = 1.0 - smoothstep(fw * 0.5, fw * 1.5 + 0.018, gj);
            float joint = max(jj.x, jj.y) * felVgKind.y * (1.0 - smoothstep(0.25, 0.9, max(fw.x, fw.y)));
            k = vec3(v * (1.0 + 0.015 * (1.0 - n)), v, v * (1.0 - 0.025 * (1.0 - n))) * (1.0 - stain) * (1.0 - 0.32 * joint);
          } else {
            // asphalt: the wheel tracks lighter, the edges darker
            float v = 0.9 + 0.16 * n + 0.05 * (f - 0.5);
            k = vec3(v);
          }
          surfaceAlbedo *= k;
        }
        #endif`,
    };
  }
}

// ── the palms in the wind (every tier) ─────────────────────────────────────────────────────────────────────────────────────────
/** The wind in the fronds (new look numbers): the tips' sway (m), its rate (rad/s), the sea breeze's direction (from the west). */
export const SWAY = Object.freeze({ amp: 0.32, rate: 1.35, wind: [0.93, -0.37] as const });
const SWAY_PLUGIN = 'FELPalmSway';
class SwayPlugin extends MaterialPluginBase {
  time = 0;
  private _enabled = false;
  constructor(material: Material) { super(material, SWAY_PLUGIN, 280, { FEL_VSWAY: false }); }
  isCompatible(): boolean { return true; }
  get isEnabled(): boolean { return this._enabled; }
  set isEnabled(v: boolean) { if (this._enabled === v) return; this._enabled = v; this.markAllDefinesAsDirty(); this._enable(v); }
  prepareDefines(defines: Record<string, unknown>): void { defines.FEL_VSWAY = this._enabled; }
  getClassName(): string { return 'PalmSwayPlugin'; }
  getUniforms(lang?: ShaderLanguage): { ubo: { name: string; size: number; type: string }[]; vertex?: string } {
    const ubo = [{ name: 'felSwayWind', size: 4, type: 'vec4' }];
    if (lang === ShaderLanguage.WGSL) return { ubo };
    return { ubo, vertex: `#ifdef FEL_VSWAY
      uniform vec4 felSwayWind;
    #endif` };
  }
  bindForSubMesh(ubo: UniformBuffer, _s: Scene, _e: AbstractEngine, _m: SubMesh): void {
    if (this._enabled) ubo.updateFloat4('felSwayWind', SWAY.wind[0], SWAY.wind[1], SWAY.amp, this.time);
  }
  getCustomCode(shaderType: string, lang?: ShaderLanguage): Nullable<Record<string, string>> {
    if (lang === ShaderLanguage.WGSL || shaderType !== 'vertex') return null;
    return {
      // after the world position (every copy's own base: finalWorld's origin), before the projection
      CUSTOM_VERTEX_UPDATE_WORLDPOS: `
        #ifdef FEL_VSWAY
        {
          vec3 felBase = finalWorld[3].xyz;
          float felRad = length(worldPos.xz - felBase.xz);
          float felH = worldPos.y - felBase.y;
          float felK = smoothstep(0.35, 3.4, felRad) * smoothstep(2.0, 4.5, felH);
          float felPh = dot(felBase.xz, vec2(0.13, 0.071));
          float felT = felSwayWind.w;
          float felGust = 0.62 + 0.38 * sin(felT * 0.29 + felPh * 0.5);
          float felS = sin(felT * ${SWAY.rate.toFixed(3)} + felPh) * 0.65 + sin(felT * 2.9 + felPh * 1.7 + felRad * 0.8) * 0.35;
          worldPos.xz += felSwayWind.xy * (felS * felK * felSwayWind.z * felGust);
          worldPos.y += sin(felT * 3.7 + felPh + felRad * 1.3) * 0.5 * felK * felSwayWind.z * 0.35 * felGust;
          vPositionW = vec3(worldPos);
        }
        #endif`,
    };
  }
}

export interface ArtVenice {
  /** Every frame: the water's and the wind's clocks. */
  update(dt: number): void;
  /** Once the deferred scenery (the palms) has landed. */
  afterScenery(): void;
  setAll(on: boolean): void;
  set(part: ArtVenicePart, on: boolean): void;
  state(): Record<ArtVenicePart, { knob: number; on: boolean }> & { tier: string };
  dispose(): void;
}

interface Part { on: boolean; apply(on: boolean): void; dispose(): void }

/** Mount the hub's art pass. `root`: the courts view's root (the old sea is under it). Returns null when every knob is 0 for this tier. */
export function mountArtVenice(scene: Scene, root: TransformNode): ArtVenice | null {
  const tier = (scene.metadata as { felTier?: string } | null)?.felTier ?? 'desktop';
  const want = (p: ArtVenicePart) => artReaches(artVeniceKnob(p), tier);
  if (!ART_VENICE_PARTS.some(want)) return null;
  const parts = new Map<ArtVenicePart, Part>();
  const toward = new Vector3(...SUN_LOOK.toward).normalize();
  const sunColor = Color3.FromHexString(SUN_LOOK.color);
  let sea: VeniceSea | null = null;
  let t = 0;
  const observers: Observer<Scene>[] = [];

  // ── the sea ──
  if (want('sea')) {
    const old = scene.getMeshByName('venice_sea');
    const a = v1Area();
    const sandMinX = a.minX - 40;   // courtsView's sand: (a.minX + a.maxX) / 2 + 20 ± (a.maxX − a.minX + 120) / 2
    sea = mountVeniceSea(scene, root, { westX: a.minX - 640, shoreX: sandMinX, minZ: (a.minZ + a.maxZ) / 2 - 450, maxZ: (a.minZ + a.maxZ) / 2 + 450, seaY: -0.4, sandY: -0.02, glitter: tier !== 'mobile' });
    sea.setSun(want('sun') ? toward : new Vector3(0.6, 1, 0.35).normalize(), want('sun') ? sunColor : Color3.FromHexString('#ffb36b'));
    const s = sea;
    const part: Part = { on: true, apply(on) { this.on = on; s.mesh.setEnabled(on); old?.setEnabled(!on); }, dispose() { s.dispose(); old?.setEnabled(true); } };
    part.apply(true);
    parts.set('sea', part);
  }

  // ── the golden-hour sun ──
  if (want('sun')) {
    const sun = scene.getLightByName('fel_sun') as DirectionalLight | null;
    const hemi = scene.getLightByName('fel_hemi') as HemisphericLight | null;
    const was = sun ? { dir: sun.direction.clone(), pos: sun.position.clone(), intensity: sun.intensity, diffuse: sun.diffuse.clone() } : null;
    const hemiWas = hemi?.intensity ?? null;
    const domeYaw = domeYawForSun(toward.x, toward.z);
    let skyWas: Vector3 | null = null;
    const skyPlugin = (): { sun: Vector3 } | null => {
      const m = scene.getMeshByName('bk_dome')?.material as (Material & { pluginManager?: { getPlugin(n: string): unknown } }) | undefined;
      return (m?.pluginManager?.getPlugin('FELSky') as { sun: Vector3 } | undefined) ?? null;
    };
    // the dome: the backdrop drifts it a little every frame; while the sun part holds it, `natural` keeps the drift it would have had,
    // so switching the part off puts the sky back where it would be without it
    let natural: number | null = null, forced: number | null = null;
    const part: Part = {
      on: false,
      apply(on) {
        this.on = on;
        if (sun && was) {
          if (on) { sun.direction.copyFrom(toward.scale(-1)); sun.position.copyFrom(toward.scale(30)); sun.intensity = SUN_LOOK.intensity; sun.diffuse.copyFrom(sunColor); }
          else { sun.direction.copyFrom(was.dir); sun.position.copyFrom(was.pos); sun.intensity = was.intensity; sun.diffuse.copyFrom(was.diffuse); }
        }
        if (hemi && hemiWas !== null) hemi.intensity = on ? SUN_LOOK.hemi : hemiWas;
        const p = skyPlugin();
        if (p) { if (!skyWas) skyWas = p.sun.clone(); p.sun.copyFrom(on ? toward : skyWas); }
        const dome = scene.getMeshByName('bk_dome');
        if (dome) {
          if (on) { if (natural === null) natural = dome.rotation.y; dome.rotation.y = forced = domeYaw; }
          else if (natural !== null && forced !== null) { natural += dome.rotation.y - forced; dome.rotation.y = natural; natural = null; forced = null; }
        }
        sea?.setSun(on ? toward : new Vector3(0.6, 1, 0.35).normalize(), on ? sunColor : Color3.FromHexString('#ffb36b'));
        (scene.metadata as { felShadowCache?: { invalidate?(r?: string): void } } | null)?.felShadowCache?.invalidate?.('art.veniceSun');
      },
      dispose() { if (this.on) this.apply(false); },
    };
    // the dome's sunset stands where the light comes from (the backdrop drifts it every frame: this runs after it and holds it); the
    // sky plugin mounts after load, so its sun is aimed once it exists
    let aimed = false;
    observers.push(scene.onBeforeRenderObservable.add(() => {
      if (!part.on) return;
      const dome = scene.getMeshByName('bk_dome');
      if (dome) {
        if (natural === null) natural = dome.rotation.y;
        else if (forced !== null) natural += dome.rotation.y - forced;   // the drift the backdrop added since the last hold
        dome.rotation.y = forced = domeYaw;
      }
      if (!aimed) { const p = skyPlugin(); if (p) { aimed = true; if (!skyWas) skyWas = p.sun.clone(); p.sun.copyFrom(toward); } }
    }));
    part.apply(true);
    parts.set('sun', part);
  }

  // ── the ground ──
  if (want('ground')) {
    const desk = tier !== 'mobile';
    const surfaces: Array<{ name: string; kind: 0 | 1 | 2; set: keyof typeof GROUND_SETS; w: number; d: number }> = [];
    const a = v1Area(), c = courtsRect();
    surfaces.push({ name: 'venice_sand', kind: 0, set: 'sand', w: a.maxX - a.minX + 120, d: a.maxZ - a.minZ + 120 });
    surfaces.push({ name: 'venice_park', kind: 1, set: 'concrete', w: c.maxX - c.minX - 8, d: c.maxZ - c.minZ - 8 });
    surfaces.push({ name: 'venice_bikepath', kind: 2, set: 'asphalt', w: 8, d: a.maxZ - a.minZ + 120 });
    const undo: Array<() => void> = [];
    const plugins: GroundPlugin[] = [];
    const swaps: Array<{ on(): void; off(): void }> = [];
    for (const s of surfaces) {
      const mesh = scene.getMeshByName(s.name);
      const mat = mesh?.material;
      if (!(mat instanceof PBRMaterial)) continue;
      const p = new GroundPlugin(mat); p.kind = s.kind; p.joints = desk && s.kind === 1 ? 1 : 0; plugins.push(p);
      if (desk) {
        const set = GROUND_SETS[s.set];
        const uS = s.w / set.tileM, vS = s.d / set.tileM;
        const tex = (suffix: string, srgb: boolean): Texture => {
          const x = new Texture(`${set.dir}_${suffix}.ktx2`, scene, false, true, Texture.TRILINEAR_SAMPLINGMODE);
          x.uScale = uS; x.vScale = vS; x.anisotropicFilteringLevel = 8; x.gammaSpace = srgb; return x;
        };
        const albedo = tex('diff', true), normal = tex('nor_gl', false), arm = tex('arm', false);
        const was = { albedo: mat.albedoTexture, bump: mat.bumpTexture, metal: mat.metallicTexture, rough: mat.roughness, colour: mat.albedoColor.clone(), g: mat.useRoughnessFromMetallicTextureGreen, b: mat.useMetallnessFromMetallicTextureBlue, r: mat.useAmbientOcclusionFromMetallicTextureRed, inv: mat.invertNormalMapY };
        const tint = new Color3(...GROUND_TINT[s.set]);
        swaps.push({
          on() {
            mat.albedoTexture = albedo; mat.bumpTexture = normal; mat.metallicTexture = arm; mat.roughness = 1; mat.metallic = 0;
            mat.useRoughnessFromMetallicTextureGreen = true; mat.useMetallnessFromMetallicTextureBlue = true; mat.useAmbientOcclusionFromMetallicTextureRed = true;
            mat.albedoColor = tint; mat.invertNormalMapY = false;
          },
          off() {
            mat.albedoTexture = was.albedo; mat.bumpTexture = was.bump; mat.metallicTexture = was.metal; mat.roughness = was.rough; mat.albedoColor = was.colour;
            mat.useRoughnessFromMetallicTextureGreen = was.g; mat.useMetallnessFromMetallicTextureBlue = was.b; mat.useAmbientOcclusionFromMetallicTextureRed = was.r; mat.invertNormalMapY = was.inv;
          },
        });
        undo.push(() => { albedo.dispose(); normal.dispose(); arm.dispose(); });
      }
    }
    const part: Part = {
      on: false,
      apply(on) { this.on = on; for (const p of plugins) p.isEnabled = on; for (const s of swaps) (on ? s.on : s.off)(); },
      dispose() { this.apply(false); for (const p of plugins) { try { p.dispose(); } catch { /* gone */ } } for (const u of undo) u(); },
    };
    part.apply(true);
    parts.set('ground', part);
  }

  // ── the palms (they land with the deferred scenery) ──
  const sway: SwayPlugin[] = [];
  const swayPart: Part = { on: false, apply(on) { this.on = on; for (const p of sway) p.isEnabled = on; }, dispose() { this.apply(false); for (const p of sway) { try { p.dispose(); } catch { /* gone */ } } } };
  if (want('palmSway')) parts.set('palmSway', swayPart);
  // ── the beach's furniture and traffic (after the deferred scenery: the load stays as quick as it was) ──
  let dressing: VeniceDressing | null = null, locals: VeniceLocals | null = null;
  const propsPart: Part = { on: false, apply(on) { this.on = on; dressing?.setEnabled(on); }, dispose() { dressing?.dispose(); dressing = null; } };
  const localsPart: Part = { on: false, apply(on) { this.on = on; locals?.setEnabled(on); }, dispose() { locals?.dispose(); locals = null; } };
  if (want('props')) parts.set('props', propsPart);
  if (tier !== 'mobile' && artVeniceKnob('locals') >= 0.5) parts.set('locals', localsPart);
  let pier: VenicePier | null = null;
  const pierPart: Part = {
    on: false,
    apply(on) { this.on = on; if (!pier) return; pier.setEnabled(on); scene.getMeshByName('venice_boat_landing')?.setEnabled(!on); },
    dispose() { if (pier) { scene.getMeshByName('venice_boat_landing')?.setEnabled(true); pier.dispose(); pier = null; } },
  };
  if (want('pier')) parts.set('pier', pierPart);

  const handle: ArtVenice = {
    update(dt) {
      t += Math.max(0, Math.min(0.1, dt));
      sea?.update(dt);
      for (const p of sway) p.time = t;
      if (localsPart.on) locals?.update(dt);
    },
    afterScenery() {
      if (parts.has('props') && !dressing) { dressing = mountVeniceDressing(scene, root, { shadows: tier !== 'mobile' }); propsPart.apply(true); }
      const landing = scene.getMeshByName('venice_boat_landing');
      if (parts.has('pier') && !pier && landing) { pier = mountVenicePier(scene, landing.parent as TransformNode | null, JETTY, BOAT_STOP.z); pierPart.apply(true); }
      if (parts.has('locals') && !locals) { const l = mountVeniceLocals(scene, root); locals = l; localsPart.apply(true); void l.ready.then((n) => console.info(`[VENICE] art: ${n} locals`)); }
      if (!parts.has('palmSway') || sway.length) return;
      const mats = new Set<Material>();
      for (const m of scene.meshes as AbstractMesh[]) {
        const mt = m.material;
        if (mt instanceof PBRMaterial && /frond/i.test(mt.name) && (/palm/i.test(m.name) || m instanceof Mesh)) mats.add(mt);
      }
      for (const mt of mats) { const p = new SwayPlugin(mt); p.time = t; sway.push(p); }
      swayPart.apply(true);
      console.info(`[VENICE] art: palm sway on ${sway.length} frond material(s)`);
    },
    setAll(on) { for (const p of parts.values()) p.apply(on); },
    set(part, on) { parts.get(part)?.apply(on); },
    state() {
      const out = { tier } as Record<ArtVenicePart, { knob: number; on: boolean }> & { tier: string };
      for (const k of ART_VENICE_PARTS) out[k] = { knob: artVeniceKnob(k), on: !!parts.get(k)?.on };
      return out;
    },
    dispose() {
      for (const o of observers) scene.onBeforeRenderObservable.remove(o);
      for (const p of parts.values()) p.dispose();
      parts.clear();
      if (typeof window !== 'undefined' && (window as unknown as { __FEL_ART_VENICE__?: unknown }).__FEL_ART_VENICE__ === handle) delete (window as unknown as { __FEL_ART_VENICE__?: unknown }).__FEL_ART_VENICE__;
    },
  };
  if (typeof window !== 'undefined' && devOrAgentHooks()) (window as unknown as { __FEL_ART_VENICE__?: unknown }).__FEL_ART_VENICE__ = handle;
  console.info(`[VENICE] art: ${[...parts.keys()].join(', ')} on ${tier}`);
  return handle;
}
