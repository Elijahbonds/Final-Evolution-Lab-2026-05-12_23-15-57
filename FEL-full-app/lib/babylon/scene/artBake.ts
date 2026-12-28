/**
 * ART · BAKE — the runtime (lane/env-bake, 2026-12-08; the plan and the why: ./artBakePlan.ts).
 *
 * Mounted once by the light rig after load (LightRig.captureVenue, beside art-courts), for the three worlds that have a bake
 * (Venice hub, Stonerise / World 1 in the story, the Sanctuary). Two knobs, group "Art · bake"; 0 = today exactly (no file is fetched,
 * no material is touched). 1 = desktop and TV, 2 = phones too.
 *
 *   art.bakeAo        the baked light: corners, the floor under props and the ground between buildings darken softly, walls darken
 *                     toward their foot and across narrow gaps. One plugin per scenery material reads the world's map by position
 *                     (public/art/bake/<world>/ao_<tier>.ktx2): no draw, no mesh, one texture fetch a pixel. Only the meshes the map
 *                     was traced from are lit by it (a thing added since is left as it is), and the map stands down when one of the
 *                     world's scenery knobs differs from the bake's (its shadow would stay behind).
 *   art.bakeReflect   each area's own reflection: the shiny materials (water, glass, varnish, metal: PBR at roughness ≤ 0.5, metal,
 *                     clear coat) reflect a picture of the place taken offline (env_<area>_<tier>.env, prefiltered), the nearest
 *                     area's as the camera moves. No capture on the device.
 *
 * THE SAME-FRAME A/B. On a probe's run (dev, or an agent run on a loopback host) `window.__FEL_ART_BAKE__` switches both parts on the
 * frozen frame (set / setAll / state), and carries the offline bake's capture (scripts/art/bake-light.mts).
 */

import { CubeTexture, MaterialPluginBase, MultiMaterial, PBRMaterial, ShaderLanguage, StandardMaterial, Texture } from '@babylonjs/core';
import type { AbstractEngine, AbstractMesh, BaseTexture, Material, Nullable, Observer, Scene, SubMesh, UniformBuffer } from '@babylonjs/core';
import { feel } from '@/lib/feel-panel/feel';
import { devOrAgentHooks } from '@/lib/agentRunHooks';
import { sceneModeId } from './lookPolicy';
import { glslOnlyBlocked } from '../core/webgpuRoute/glslGuard';   // quality pass 27: GLSL-only effects stay off under WebGPU (WebGL unchanged)
import {
  AO_CONTRAST, ART_BAKE_AO, ART_BAKE_REFLECT, ART_BAKE_SANCTUARY, BAKE_LOOK, MANIFEST, NOT_SCENERY_RE, aoFile, bakeDir, bakeReaches, bakeTierOf, bakeWorldFor, envFile, nearestProbe, staleKnobs,
  type BakeManifest, type BakeTier, type BakeWorldSpec,
} from './artBakePlan';

export type ArtBakePart = 'ao' | 'reflect';
export const ART_BAKE_PARTS: readonly ArtBakePart[] = ['ao', 'reflect'];
/** Each knob read by its own literal id (the feel panel's catalogue test finds them so). */
const KNOB: Record<ArtBakePart, () => number> = { ao: () => feel('art.bakeAo', ART_BAKE_AO), reflect: () => feel('art.bakeReflect', ART_BAKE_REFLECT) };
export const artBakeKnob = (p: ArtBakePart): number => KNOB[p]();
/** A world's own gate (artBakePlan BAKE_WORLD_GATE), read by its literal id; 2 (every tier) for a world without one. */
const WORLD_GATE: Partial<Record<BakeWorldSpec['id'], () => number>> = { sanctuary: () => feel('art.bakeSanctuary', ART_BAKE_SANCTUARY) };
export const artBakeWorldGate = (w: BakeWorldSpec['id']): number => WORLD_GATE[w]?.() ?? 2;

// ── the baked light (a material plugin: every scenery material of the world) ───────────────────────────────────────────────────
const AO_PLUGIN = 'FELBakeAo';
const L = BAKE_LOOK;
const f = (n: number) => n.toFixed(4);
/** The fragment's light from the map (GLSL; the same formula as artBakePlan.lightAt). */
const AO_FN = `
  float felBakeLight(vec3 pw, vec3 nw) {
    float up = smoothstep(0.55, 0.85, nw.y);
    // a side samples just outside its own footprint (the map holds the thing's top over it); a top samples where it stands
    vec2 xz = pw.xz + nw.xz * (felBakeL.x * 1.6 + 0.08) * (1.0 - up);
    vec2 uv = (xz - felBakeRect.xy) * felBakeRect.zw;
    vec4 s = texture2D(felBakeAo, uv);
    vec2 e = min(uv, 1.0 - uv);
    float edge = smoothstep(0.0, 0.04, min(e.x, e.y));
    float t = pw.y - (felBakeK.z + s.a * felBakeK.w);
    // a wall's foot is as dark as the floor beside it (a corner dark, a thin disc on open grass barely), never darker than the floor
    float contact = mix(max(s.r, ${f(L.contactFloor)}), 1.0, smoothstep(0.0, ${f(L.contactM)}, t));
    float wall = pow(min(1.0, s.b * 2.0), ${f(AO_CONTRAST)});
    float side = contact * (wall + (1.0 - wall) * smoothstep(${f(L.wallFadeM[0])}, ${f(L.wallFadeM[1])}, t));
    float top = mix(s.g, s.r, felBakeK.y);
    float ao = mix(side, top, up);
    return mix(1.0, ao, felBakeK.x * edge);
  }`;

class BakeAoPlugin extends MaterialPluginBase {
  texture: Texture | null = null;
  rect: [number, number, number, number] = [0, 0, 1, 1];
  k: [number, number, number, number] = [0, 0, 0, 1];
  texelM = 0.25;
  private _enabled = false;
  constructor(material: Material) { super(material, AO_PLUGIN, 290, { FEL_BAKE_AO: false, FEL_BAKE_STD: false }); }
  isCompatible(lang?: ShaderLanguage): boolean { return lang !== ShaderLanguage.WGSL; }
  get isEnabled(): boolean { return this._enabled; }
  set isEnabled(v: boolean) { if (this._enabled === v) return; this._enabled = v; this.markAllDefinesAsDirty(); this._enable(v); }
  isReadyForSubMesh(): boolean { return !this._enabled || !this.texture || this.texture.isReady(); }
  prepareDefines(defines: Record<string, unknown>): void {
    defines.FEL_BAKE_AO = this._enabled && !!this.texture;
    defines.FEL_BAKE_STD = this._material instanceof StandardMaterial;
  }
  getClassName(): string { return 'BakeAoPlugin'; }
  getSamplers(samplers: string[]): void { samplers.push('felBakeAo'); }
  getUniforms(): { ubo: { name: string; size: number; type: string }[]; fragment: string } {
    return {
      ubo: [{ name: 'felBakeRect', size: 4, type: 'vec4' }, { name: 'felBakeK', size: 4, type: 'vec4' }, { name: 'felBakeL', size: 4, type: 'vec4' }],
      fragment: `#ifdef FEL_BAKE_AO
        uniform vec4 felBakeRect;
        uniform vec4 felBakeK;
        uniform vec4 felBakeL;
      #endif`,
    };
  }
  bindForSubMesh(ubo: UniformBuffer, _s: Scene, _e: AbstractEngine, _m: SubMesh): void {
    if (!this._enabled || !this.texture) return;
    ubo.updateFloat4('felBakeRect', ...this.rect);
    ubo.updateFloat4('felBakeK', ...this.k);
    ubo.updateFloat4('felBakeL', this.texelM, L.direct, L.specular, 0);
    ubo.setTexture('felBakeAo', this.texture);
  }
  getCustomCode(shaderType: string, lang?: ShaderLanguage): Nullable<Record<string, string>> {
    if (lang === ShaderLanguage.WGSL || shaderType !== 'fragment') return null;
    const normal = `
      vec3 felBakeN = vec3(0.0, 1.0, 0.0);
      #ifdef NORMAL
        felBakeN = normalize(vNormalW);
        if (!gl_FrontFacing) felBakeN = -felBakeN;
      #endif
      float felAo = felBakeLight(vPositionW, felBakeN);`;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `
        #ifdef FEL_BAKE_AO
          uniform sampler2D felBakeAo;
          ${AO_FN}
        #endif`,
      CUSTOM_FRAGMENT_MAIN_BEGIN: `
        #ifdef FEL_BAKE_AO
          ${normal}
        #endif`,
      // PBR: the sky's fill (the hemisphere, here a direct light) and the image-based fill darken by the light; the sun's direct share
      // keeps (1 − direct) of it; the reflections by the specular share
      CUSTOM_FRAGMENT_BEFORE_FINALCOLORCOMPOSITION: `
        #if defined(FEL_BAKE_AO) && !defined(UNLIT)
          finalDiffuse *= mix(1.0, felAo, felBakeL.y);
          finalAmbient *= felAo;
          #ifdef REFLECTION
            finalIrradiance *= felAo;
            finalRadianceScaled *= mix(1.0, felAo, felBakeL.z);
          #endif
        #endif`,
      // StandardMaterial (the Sanctuary's phone surfaces): the lit colour before the fog
      CUSTOM_FRAGMENT_BEFORE_FOG: `
        #if defined(FEL_BAKE_AO) && defined(FEL_BAKE_STD)
          color.rgb *= mix(1.0, felAo, felBakeL.y);
        #endif`,
    };
  }
}

/** Pure: does a material reflect the area's picture? PBR, glossy or metal or clear-coated, without a reflection of its own.
 *  A material whose metal / roughness come from a map (metallicTexture) is judged by its clear coat only: its two numbers are then the
 *  map's multipliers (World 1's grass, cliffs and paving carry metallic 1, roughness 1 over a rough map), not its gloss — the 2026-12-14
 *  rig found them swapped, and the area's picture then dimmed World 1's open ground 8–13 % through the image-based fill. */
export function wantsAreaReflection(m: { getClassName?(): string; roughness?: number | null; metallic?: number | null; reflectionTexture?: unknown; metallicTexture?: unknown; clearCoat?: { isEnabled?: boolean } } | null): boolean {
  if (!m || m.getClassName?.() !== 'PBRMaterial' || m.reflectionTexture) return false;
  if (m.metallicTexture) return !!m.clearCoat?.isEnabled;
  const r = typeof m.roughness === 'number' ? m.roughness : 1;
  return r <= 0.5 || (typeof m.metallic === 'number' && m.metallic >= 0.5) || !!m.clearCoat?.isEnabled;
}

export interface ArtBake {
  readonly world: BakeWorldSpec['id'];
  set(part: ArtBakePart, on: boolean): void;
  setAll(on: boolean): void;
  state(): { world: string; tier: BakeTier; ao: { knob: number; on: boolean; materials: number; stale: string[] }; reflect: { knob: number; on: boolean; materials: number; area: string | null } };
  dispose(): void;
}

interface Hook {
  /** the offline bake's capture (dev / agent runs only): scripts/art/bake-light.mts */
  capture?(opts?: Record<string, unknown>): Promise<unknown>;
  scan?(): unknown;
  live?: ArtBake | null;
}

/** Publish the probe and bake seam (dev / agent runs). The capture code is loaded only when a bake asks for it. */
function publishHook(scene: Scene, spec: BakeWorldSpec | null, live: ArtBake | null): void {
  if (typeof window === 'undefined' || !devOrAgentHooks()) return;
  const w = window as unknown as { __FEL_ART_BAKE__?: Hook };
  w.__FEL_ART_BAKE__ = {
    live,
    async capture(opts) {
      if (!spec) throw new Error('no bake world for this mode');
      const m = await import('./artBakeCapture');
      return m.captureBake(scene, spec, opts ?? {});
    },
    scan() {
      if (!spec) return null;
      return import('./artBakeCapture').then((m) => m.scanScenery(scene, spec));
    },
  };
}

/** Mount the bake for this scene's world. Null when the mode has no bake, or both knobs are 0 for this tier. */
export function mountArtBake(scene: Scene, tier: string): ArtBake | null {
  const spec = bakeWorldFor(sceneModeId(scene));
  const gate = !!spec && bakeReaches(artBakeWorldGate(spec.id), tier);
  // quality pass 27: the baked ground light is a GLSL-only plugin that says so (isCompatible), and Babylon THROWS when such a
  // plugin is attached to a WGSL material; that throw would land in this scene's scan. Under WebGPU the part stays off. WebGL: unchanged.
  const aoWanted = gate && bakeReaches(artBakeKnob('ao'), tier) && !glslOnlyBlocked(scene, 'the baked ground light');
  const reflWanted = gate && bakeReaches(artBakeKnob('reflect'), tier);
  if (!spec || (!aoWanted && !reflWanted)) { publishHook(scene, spec, null); return null; }
  const btier = bakeTierOf(tier);
  const base = bakeDir(spec.id);
  let disposed = false;
  let manifest: BakeManifest['tiers'][BakeTier] | null = null;
  let aoTex: Texture | null = null;
  const plugins = new Map<Material, BakeAoPlugin>();
  let aoOn = false, reflOn = false;
  let stale: string[] = [];
  const envs = new Map<string, CubeTexture>();
  const swapped = new Map<PBRMaterial, BaseTexture | null>();
  let area: string | null = null;
  let baked = new Set<string>(), groundSet = new Set<string>();
  const observers: Array<() => void> = [];
  let dirty = true, lastScan = -1e9, areaSec = 0;

  const scenerySkins = (): Set<Material> => {
    const s = new Set<Material>();
    for (const m of scene.meshes as AbstractMesh[]) if (m.skeleton && m.material) s.add(m.material);
    return s;
  };
  const matsOf = (m: AbstractMesh): Material[] => {
    const mt = m.material;
    if (!mt) return [];
    if (mt instanceof MultiMaterial) return mt.subMaterials.filter((x): x is Material => !!x);
    return [mt];
  };

  /** Attach the light to the materials of the baked meshes that have landed (the deferred scenery comes later). */
  const scan = (): void => {
    if (!manifest) return;
    const skins = scenerySkins();
    for (const m of scene.meshes as AbstractMesh[]) if ((m as AbstractMesh & { bakedVertexAnimationManager?: unknown }).bakedVertexAnimationManager || /^__/.test(m.name)) for (const mt of matsOf(m)) skins.add(mt);
    const groundOf = new Map<Material, { g: number; n: number }>();
    for (const m of scene.meshes as AbstractMesh[]) {
      if (!baked.has(m.name) || m.skeleton) continue;
      for (const mt of matsOf(m)) {
        if (skins.has(mt) || !(mt instanceof PBRMaterial || mt instanceof StandardMaterial)) continue;
        const c = groundOf.get(mt) ?? { g: 0, n: 0 };
        c.n++; if (groundSet.has(m.name)) c.g++;
        groundOf.set(mt, c);
      }
    }
    const r = manifest.rect, [rw, rh] = manifest.res;
    const sx = (r.maxX - r.minX) / rw, sz = (r.maxZ - r.minZ) / rh;
    const strength = btier === 'mobile' ? L.phoneStrength : L.strength;
    for (const [mt, c] of groundOf) {
      if (plugins.has(mt)) continue;
      const p = new BakeAoPlugin(mt);
      p.texture = aoTex;
      p.rect = [r.minX, r.minZ, 1 / (r.maxX - r.minX), 1 / (r.maxZ - r.minZ)];
      p.k = [strength, c.g * 2 >= c.n ? 1 : 0, manifest.hMin, manifest.hRange];
      p.texelM = Math.max(sx, sz);
      p.isEnabled = aoOn;
      plugins.set(mt, p);
    }
    if (reflOn) applyReflections(true);
  };

  const currentEnv = (): CubeTexture | null => (area ? envs.get(area) ?? null : null);
  const applyReflections = (on: boolean): void => {
    if (!on) {
      for (const [mt, prev] of swapped) { try { mt.reflectionTexture = prev; } catch { /* gone */ } }
      swapped.clear();
      return;
    }
    const env = currentEnv();
    if (!env) return;
    const skins = scenerySkins();
    const vatMats = new Set<Material>();
    for (const m of scene.meshes as AbstractMesh[]) if ((m as AbstractMesh & { bakedVertexAnimationManager?: unknown }).bakedVertexAnimationManager || /^__/.test(m.name)) for (const mt of matsOf(m)) vatMats.add(mt);
    for (const m of scene.meshes as AbstractMesh[]) {
      // the place's own shiny things only: never a body (a skeleton, a baked crowd body animated by its vertex texture, a player's
      // accessory) — the watchers' crowd vanished in the first rig run with their glossy parts swapped (FEEL-PANEL "env-bake")
      if (m.skeleton || (m as AbstractMesh & { bakedVertexAnimationManager?: unknown }).bakedVertexAnimationManager || NOT_SCENERY_RE.test(m.name)) continue;
      // and, where the world names its scenery (keepRe), only that (2026-12-14): World 1's monsters and the garden's creatures are plain
      // meshes. Not skipRe: the sea and the pond are left out of the light map (they move) but are the first things that should reflect.
      if (spec.keepRe && !spec.keepRe.test(m.name)) continue;
      for (const mt of matsOf(m)) {
        if (!(mt instanceof PBRMaterial) || skins.has(mt) || vatMats.has(mt)) continue;
        if (swapped.has(mt)) { if (mt.reflectionTexture !== env) mt.reflectionTexture = env; continue; }
        if (!wantsAreaReflection(mt)) continue;
        swapped.set(mt, mt.reflectionTexture);
        mt.reflectionTexture = env;
      }
    }
  };

  const tick = scene.onBeforeRenderObservable.add(() => {
    if (disposed || !manifest) return;
    const now = performance.now();
    if (dirty && now - lastScan > 500) { dirty = false; lastScan = now; scan(); }
    // the nearest area's picture (four times a second)
    if (reflOn && envs.size > 1 && (areaSec += scene.getEngine().getDeltaTime() / 1000) > 0.25) {
      areaSec = 0;
      const cam = scene.activeCamera;
      const p = cam ? nearestProbe(manifest.probes, cam.globalPosition.x, cam.globalPosition.z) : null;
      if (p && p.id !== area && envs.get(p.id)?.isReady()) { area = p.id; applyReflections(true); }
    }
  });
  observers.push(() => scene.onBeforeRenderObservable.remove(tick));
  const added: Observer<AbstractMesh> = scene.onNewMeshAddedObservable.add(() => { dirty = true; });
  observers.push(() => scene.onNewMeshAddedObservable.remove(added));

  const handle: ArtBake = {
    world: spec.id,
    set(part, on) {
      if (part === 'ao') { aoOn = on && aoWanted && !!aoTex && !stale.length; for (const p of plugins.values()) p.isEnabled = aoOn; }
      else { reflOn = on && reflWanted && envs.size > 0; applyReflections(reflOn); }
    },
    setAll(on) { handle.set('ao', on); handle.set('reflect', on); },
    state() {
      return {
        world: spec.id, tier: btier,
        ao: { knob: artBakeKnob('ao'), on: aoOn, materials: plugins.size, stale },
        reflect: { knob: artBakeKnob('reflect'), on: reflOn, materials: swapped.size, area },
      };
    },
    dispose() {
      disposed = true;
      for (const o of observers) o();
      applyReflections(false);
      for (const p of plugins.values()) { try { p.isEnabled = false; p.dispose(); } catch { /* gone */ } }
      plugins.clear();
      aoTex?.dispose(); aoTex = null;
      for (const e of envs.values()) e.dispose();
      envs.clear();
      const w = typeof window !== 'undefined' ? (window as unknown as { __FEL_ART_BAKE__?: Hook }) : null;
      if (w?.__FEL_ART_BAKE__?.live === handle) w.__FEL_ART_BAKE__.live = null;
    },
  };
  publishHook(scene, spec, handle);

  // the manifest, then the maps (nothing changes on screen until they are ready)
  void (async () => {
    let m: BakeManifest | null = null;
    try { const r = await fetch(`${base}/${MANIFEST}`); if (r.ok) m = (await r.json()) as BakeManifest; } catch { /* none */ }
    if (disposed) return;
    manifest = m?.tiers?.[btier] ?? null;
    if (!manifest) { console.info(`[FEL-BAKE] ${spec.id}: no ${btier} bake shipped; nothing changed`); return; }
    baked = new Set(manifest.meshes); groundSet = new Set(manifest.ground);
    stale = staleKnobs(manifest.knobs, (id) => feel(id, manifest!.knobs[id]));
    if (aoWanted && stale.length) console.info(`[FEL-BAKE] ${spec.id}: the baked light stands down — scenery knobs differ from the bake: ${stale.join(', ')}`);
    if (aoWanted && !stale.length) {
      const t = new Texture(`${base}/${aoFile(btier)}`, scene, { noMipmap: false, invertY: false, samplingMode: Texture.TRILINEAR_SAMPLINGMODE });
      t.wrapU = Texture.CLAMP_ADDRESSMODE; t.wrapV = Texture.CLAMP_ADDRESSMODE; t.gammaSpace = false;
      aoTex = t;
      t.onLoadObservable.addOnce(() => {
        if (disposed) return;
        aoOn = true;
        for (const p of plugins.values()) p.isEnabled = true;
        dirty = true; lastScan = -1e9;
        console.info(`[FEL-BAKE] ${spec.id}: baked light on (${btier}, ${manifest!.res.join('×')})`);
      });
    }
    if (reflWanted) {
      for (const p of manifest.probes) {
        const e = CubeTexture.CreateFromPrefilteredData(`${base}/${envFile(p.id, btier)}`, scene);
        e.name = `fel_bake_env_${p.id}`;
        envs.set(p.id, e);
      }
      const first = manifest.probes[0];
      const e0 = first ? envs.get(first.id) : null;
      e0?.onLoadObservable.addOnce(() => {
        if (disposed) return;
        const cam = scene.activeCamera;
        area = (cam ? nearestProbe(manifest!.probes, cam.globalPosition.x, cam.globalPosition.z)?.id : null) ?? first.id;
        if (!envs.get(area)?.isReady()) area = first.id;
        reflOn = true; applyReflections(true);
        console.info(`[FEL-BAKE] ${spec.id}: area reflections on (${swapped.size} shiny materials, area ${area})`);
      });
    }
  })();
  return handle;
}
