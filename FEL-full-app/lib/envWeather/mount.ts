/**
 * ENV · WEATHER — the weather, drawn and heard (lane/env-weather, 2026-12-15). Babylon. The plan (what each knob means, the look
 * numbers, the areas) is ./plan.ts; the rain sheet ./rain.ts; the sound ./beds.ts.
 *
 * THE HOOK: each world's mode calls mountEnvWeather once in its load and envWeatherFrame every frame after its own art has written
 * the light (Stonerise's art blends the light by the camera every frame). It tears itself down with the scene. With every Env · weather
 * knob at 0 nothing is mounted (mountEnvWeather returns null before touching anything).
 *
 * OWN-OR-ADOPT. Every field this writes is a slot (as env-restore's): if the field no longer holds what this wrote last, someone else
 * wrote it, and that is the new base; this writes base × the look. Off (or disposed) hands every field its base exactly once. The
 * fields are ones env-restore never writes (it greys the light's colours, the grade's global saturation and highlights / shadows, and
 * the glows; this scales the light's intensities and tints the grade's global hue, density and exposure and the midtones'
 * saturation), so the two compose without either adopting the other's write.
 *
 * THE BAKE (env-bake): the sun never moves (its light map is the sky's occlusion, the same at every hour; the phone's cached shadow map
 * stays baked); time of day and clouds TINT over it — the image-based light and the area pictures dim with the sky through the scene's
 * environment intensity, the pictures themselves are never swapped. Wet ground keeps whatever reflection its material had.
 */
import { Color3, PBRMaterial, StandardMaterial, type AbstractMesh, type ColorCurves, type Material, type Scene } from '@babylonjs/core';
import { feel } from '../feel-panel/feel';
import { devOrAgentHooks } from '../agentRunHooks';
import type { LightRigHandle } from '../babylon/scene/LightRig';
import { NOT_SCENERY_RE, bakeWorldFor, isGroundShape } from '../babylon/scene/artBakePlan';
import { wetSurface, type WetSurfaceHandle } from '../babylon/visual/WetSurface';
import {
  CLEAR, WET_LOOK, ENV_AMBIENT_BEDS, ENV_RAIN_FX, ENV_STORY_STORM, ENV_TIME_OF_DAY, ENV_WEATHER_SANCTUARY, ENV_WEATHER_VENICE, ENV_WEATHER_WORLD1, ENV_WET_GROUND, IDENTITY, STORY_STORM,
  bedMixAt, composeLook, isIdentity, lookFor, pickOf, rainAlpha, reaches, skyBedScale, skyFor, stepWet, stormWeight, timeOf, wetMaterial, wetTarget,
  type BedLayer, type Look, type Sky, type TimeOfDay, type WeatherPick, type WeatherWorld,
} from './plan';
import { bedGain, drainLook } from '../worldLife/level';   // env-restore's bed drain (read only): the places' layers follow the world's bed
import { mountRain, type RainSheet } from './rain';
import { measureBeds, mountBeds, type Beds } from './beds';

export interface EnvWeatherSpec {
  world: WeatherWorld;
  lights: LightRigHandle | null | undefined;
  phone: boolean;
  /** This world's share of the frame at the camera, 0..1 (Stonerise: its blend by the camera's z; absent = 1). */
  weight?: () => number;
  /** The story only: is the storm gathering at the Stormside Courts gate (Chapter 1 done)? Read-only. */
  storyStorm?: () => boolean;
  /** lane/city-c9: a place grown round this world (the city round Venice) brings its own picks instead of the world's knobs. */
  place?: EnvWeatherPlace;
}

/**
 * lane/city-c9 (`city.lifeTime`, `city.weather`): the city is Venice's world grown round (its coordinates, its sky dome), so it reuses
 * Venice's weather (the areas, the rain sheet, the wet ground, the beds) with its OWN weather pick (not `env.weatherVenice`), its
 * clock's look composed over the world's (the hour is the city's, `env.timeOfDay` is not read), and a local sky that rains where a
 * place does (the drained Block Court). Absent = the world's knobs exactly (every mode but the city).
 */
export interface EnvWeatherPlace {
  pick: WeatherPick;
  /** The clock's look now (null or absent: today's light). */
  look?: (sky: Sky) => Look | null;   // `sky`: the world's weather this frame (the city lifts a rainy night)
  /** A local sky at the camera (the drained Block Court's rain), already weighted; absent: none can rain locally. */
  localSky?: (x: number, z: number) => Sky | null;
}

export interface EnvWeatherState {
  world: WeatherWorld; on: boolean; pick: WeatherPick; time: TimeOfDay; sky: Sky; wet: number; weight: number; storm: number;
  look: Look; rain: boolean; rainAlpha: number; wetMats: number; puddles: number; skyMats: number; skyPlugins: number; beds: Record<string, number> | null;
}

export interface EnvWeather {
  update(dt: number): void;
  /** Probe: the same frame with the weather off (every field handed back) and on again. */
  setOn(on: boolean): void;
  /** Probe: hold a pick, an hour, or a wetness (null = the knob's own); the wetness snaps to the new sky. */
  force(o: { pick?: WeatherPick | null; time?: TimeOfDay | null; wet?: number | null }): void;
  freeze(f: boolean): void;
  state(): EnvWeatherState;
  dispose(): void;
}

// ── slots ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
class NumSlot {
  private base = 0;
  private wrote: number | null = null;
  constructor(private readonly get: () => number, private readonly set: (v: number) => void) {}
  /** The base now (the field as found unless it still holds this slot's last write), without writing. */
  baseNow(): number {
    const cur = this.get();
    if (this.wrote === null || Math.abs(cur - this.wrote) > 1e-6) { this.base = cur; this.wrote = null; }
    return this.base;
  }
  /** Write f(base); the base is the field as found unless it still holds this slot's last write. */
  apply(f: (base: number) => number): void {
    const cur = this.get();
    if (this.wrote === null || Math.abs(cur - this.wrote) > 1e-6) this.base = cur;
    const v = f(this.base);
    if (this.wrote !== null && Math.abs(cur - this.wrote) <= 1e-6 && Math.abs(v - this.wrote) <= 1e-7) return;
    if (Math.abs(v - cur) > 1e-9) this.set(v);
    this.wrote = v;
  }
  restore(): void {
    if (this.wrote === null) return;
    if (Math.abs(this.get() - this.wrote) <= 1e-6 && Math.abs(this.base - this.wrote) > 1e-9) this.set(this.base);
    this.wrote = null;
  }
}

/** A photographed dome's cloud cover under a full overcast (its plugin's `cover`, 0..1; the bakes ship 0–0.38). assumption: a look. */
const SKY_CLOUD_MAX = 0.85;
const SKY_RE = /^(bk_dome|bk_ring|w1art_sky|sky_sanct_dome|.*sky.*dome.*|.*_sky|sky)$/i;
// lane/env-scale: grass_envs (the instanced grass) spans the world as one low, wide box, a ground shape; it stays dry
const NOT_WET_RE = /sea|ocean|water|pond|swash|surf|glass|net|rim|backboard|hoop|pole|fence|sky|dome|cloud|grass_envs/i;

/** Mount the weather for a world, or null when every knob that reaches it is 0 (nothing touched). */
export function mountEnvWeather(scene: Scene, spec: EnvWeatherSpec): EnvWeather | null {
  // each knob read by its literal id (the catalogue test finds every read by its text)
  const knobPick = pickOf(spec.world === 'venice' ? feel('env.weatherVenice', ENV_WEATHER_VENICE)
    : spec.world === 'stonerise' ? feel('env.weatherWorld1', ENV_WEATHER_WORLD1) : feel('env.weatherSanctuary', ENV_WEATHER_SANCTUARY));
  const knobTime = timeOf(feel('env.timeOfDay', ENV_TIME_OF_DAY));
  const place = spec.place ?? null;   // lane/city-c9: the city's own picks (its weather knob, its clock), else the world's knobs
  const pick = place ? place.pick : knobPick;
  const time: TimeOfDay = place ? 'own' : knobTime;
  const beds = feel('env.ambientBeds', ENV_AMBIENT_BEDS) >= 0.5;
  const storyStormOn = spec.world === 'stonerise' && !!spec.storyStorm && feel('env.storyStorm', ENV_STORY_STORM) >= 0.5;
  const rainOn = reaches(feel('env.rainFx', ENV_RAIN_FX), spec.phone);
  const wetOn = reaches(feel('env.wetGround', ENV_WET_GROUND), spec.phone);
  const lookOn = pick !== 'clear' || time !== 'own' || storyStormOn || !!place?.look || !!place?.localSky;
  if (!lookOn && !beds) return null;
  const mayRain = pick === 'rain' || pick === 'storm' || pick === 'changing' || storyStormOn || !!place?.localSky;
  const L = spec.lights ?? null;

  // the fields
  const slots: NumSlot[] = [];
  const slot = (get: () => number, set: (v: number) => void) => { const s = new NumSlot(get, set); slots.push(s); return s; };
  const sunI = L ? slot(() => L.sun.intensity, (v) => { L.sun.intensity = v; }) : null;
  const hemiI = L ? slot(() => L.hemi.intensity, (v) => { L.hemi.intensity = v; }) : null;
  const envI = slot(() => scene.environmentIntensity, (v) => { scene.environmentIntensity = v; });
  const fogD = slot(() => scene.fogDensity, (v) => { scene.fogDensity = v; });
  const curves = (): ColorCurves | null => L?.pipeline?.imageProcessing?.colorCurvesEnabled ? L.pipeline.imageProcessing.colorCurves : null;
  const cv = <K extends 'globalHue' | 'globalDensity' | 'globalExposure' | 'midtonesSaturation'>(k: K) =>
    slot(() => curves()?.[k] ?? 0, (v) => { const c = curves(); if (c) c[k] = v; });
  const gHue = cv('globalHue'), gDen = cv('globalDensity'), gExp = cv('globalExposure'), mSat = cv('midtonesSaturation');

  // the sky domes: their colours greyed toward their own luminance and dimmed (StandardMaterial emissive / diffuse, PBR albedo /
  // emissive), a texture's level dimmed
  // A photographed dome (SkyDome.ts's FELSky plugin, Venice's bk_dome) cannot be greyed by a colour: its plugin's own numbers are —
  // the cloud layer thickens over it (desktop; a phone compiles no clouds), the sun's glow fades, the clouds' colours grey. All
  // uniforms (no define changes), written as slots like every other field.
  interface SkyMat { colors: Array<[NumSlot, NumSlot, NumSlot]>; levels: NumSlot[]; plugin: { cover: NumSlot; glow: NumSlot; cloud: Array<[NumSlot, NumSlot, NumSlot]> } | null }
  const skyMats = new Map<Material, SkyMat>();
  // the dome's plugin is mounted after load (SkyDome.ts mountSkyDome), so a dome already held is looked at again until it has one
  const pluginOf = (mat: Material): SkyMat['plugin'] => {
    const pl = (mat as { pluginManager?: { getPlugin(n: string): unknown } }).pluginManager?.getPlugin('FELSky') as
      { cover?: number; glow?: number; cloudLit?: Color3; cloudShade?: Color3 } | null | undefined;
    if (!pl || typeof pl.cover !== 'number' || typeof pl.glow !== 'number') return null;
    const cs = (c: Color3 | undefined) => (c ? [new NumSlot(() => c.r, (v) => { c.r = v; }), new NumSlot(() => c.g, (v) => { c.g = v; }), new NumSlot(() => c.b, (v) => { c.b = v; })] as [NumSlot, NumSlot, NumSlot] : null);
    return {
      cover: new NumSlot(() => pl.cover as number, (v) => { pl.cover = v; }),
      glow: new NumSlot(() => pl.glow as number, (v) => { pl.glow = v; }),
      cloud: [cs(pl.cloudLit), cs(pl.cloudShade)].filter((x): x is [NumSlot, NumSlot, NumSlot] => !!x),
    };
  };
  const scanSky = () => {
    for (const m of scene.meshes) {
      if (!SKY_RE.test(m.name) || !m.material) continue;
      const held = skyMats.get(m.material);
      if (held) { if (!held.plugin) held.plugin = pluginOf(m.material); continue; }
      const mat = m.material as Material & Record<string, unknown>;
      if (mat.isFrozen) mat.unfreeze();
      const sm: SkyMat = { colors: [], levels: [], plugin: pluginOf(mat) };
      for (const key of ['emissiveColor', 'diffuseColor', 'albedoColor']) {
        if (!(mat[key] instanceof Color3)) continue;
        // a colour is a uniform, bound every frame (no define changes): written in place, nothing marked dirty
        const ch = (c: 'r' | 'g' | 'b') => new NumSlot(() => (mat[key] as Color3)[c], (v) => { (mat[key] as Color3)[c] = v; });
        sm.colors.push([ch('r'), ch('g'), ch('b')]);
      }
      for (const key of ['emissiveTexture', 'diffuseTexture', 'albedoTexture']) {
        const t = mat[key] as { level?: number } | null | undefined;
        if (t && typeof t.level === 'number') sm.levels.push(new NumSlot(() => t.level as number, (v) => { t.level = v; }));
      }
      skyMats.set(mat, sm);
    }
  };

  // wet ground: the world's ground (env-bake's ground rule, or any big flat slab of scenery), PBR or Standard
  interface WetMat { m: Material; pbr: PBRMaterial | null; std: StandardMaterial | null; rough: NumSlot | null; col: NumSlot[]; spec: NumSlot[]; specP: NumSlot | null; canPuddle: boolean; puddles: WetSurfaceHandle | null }
  const wetMats = new Map<Material, WetMat>();
  const bakeSpec = bakeWorldFor(scene.metadata && (scene.metadata as { felModeId?: string }).felModeId);
  const isGround = (mesh: AbstractMesh): boolean => {
    if (!mesh.material || NOT_SCENERY_RE.test(mesh.name) || NOT_WET_RE.test(mesh.name) || NOT_WET_RE.test(mesh.material.name)) return false;
    if (bakeSpec?.skipRe.test(mesh.name)) return false;
    if (bakeSpec?.groundRe.test(mesh.name)) return true;
    if ((mesh as { skeleton?: unknown }).skeleton) return false;
    const e = mesh.getBoundingInfo().boundingBox.extendSizeWorld;
    return isGroundShape({ x: e.x * 2, y: e.y * 2, z: e.z * 2 });
  };
  const scanWet = () => {
    if (!wetOn || !mayRain) return;
    for (const mesh of scene.meshes) {
      const mat = mesh.material;
      if (!mat || wetMats.has(mat) || !isGround(mesh)) continue;
      const pbr = mat instanceof PBRMaterial ? mat : null, std = mat instanceof StandardMaterial ? mat : null;
      if (!pbr && !std) continue;
      if (mat.isFrozen) mat.unfreeze();
      const col: NumSlot[] = [], specS: NumSlot[] = [];
      const c = pbr ? () => pbr.albedoColor : () => std!.diffuseColor;
      for (const ch of ['r', 'g', 'b'] as const) col.push(new NumSlot(() => c()[ch], (v) => { c()[ch] = v; }));
      if (std) for (const ch of ['r', 'g', 'b'] as const) specS.push(new NumSlot(() => std.specularColor[ch], (v) => { std.specularColor[ch] = v; }));
      wetMats.set(mat, {
        m: mat, pbr, std, col, spec: specS,
        rough: pbr ? new NumSlot(() => pbr.roughness ?? 1, (v) => { pbr.roughness = v; }) : null,
        specP: std ? new NumSlot(() => std.specularPower, (v) => { std.specularPower = v; }) : null,
        // standing water: desktop and TV (a shader branch a phone skips); attached while the ground is wet and taken off when the
        // weather is off, so off is today's shader exactly (left on at wet 0, Venice desktop's off -> off2 moved 1.3 % of the pixels
        // against the control's 0.5 %)
        canPuddle: !!pbr && !spec.phone, puddles: null,
      });
    }
  };
  let rescan = true;
  const added = scene.onNewMeshAddedObservable.add(() => { rescan = true; });

  const rain: RainSheet | null = mayRain && rainOn ? mountRain(scene, spec.phone) : null;
  const sound: Beds | null = beds || mayRain ? mountBeds() : null;
  const drainSound = sound ? drainLook().sound : 1;   // world.drainSound, read once a load (as env-restore reads it)

  let on = true, disposed = false, frozen = false, scanSec = 0, wallT = Date.now() / 1000;
  let forcedPick: WeatherPick | null = null, forcedTime: TimeOfDay | null = null, forcedWet: number | null = null;
  let wetDrawn = -1, rescanned = false;
  let wet = -1;   // -1: not yet set (the first frame starts soaked if it is already raining: it has been raining)
  let last: EnvWeatherState | null = null;

  const writeLook = (look: Look) => {
    const id = isIdentity(look);
    if (id && !last?.look) return;
    sunI?.apply((b) => b * look.sunK);
    hemiI?.apply((b) => b * look.hemiK);
    envI.apply((b) => b * look.envK);
    if (scene.fogMode !== 0) fogD.apply((b) => b * look.fogK);
    // a tint over today's: today's own global tint (none in any mood: A9.3 sets the split-tone only) plus this one
    gHue.apply((b) => (look.density > 0.01 ? look.hue : b));
    gDen.apply((b) => b + look.density);
    gExp.apply((b) => b + look.exposure);
    mSat.apply((b) => b + look.midSat);
    for (const sm of skyMats.values()) {
      for (const [r, g, b] of sm.colors) {
        const lum = r.baseNow() * 0.2126 + g.baseNow() * 0.7152 + b.baseNow() * 0.0722;
        for (const c of [r, g, b]) c.apply((x) => (x + (lum - x) * look.skyGrey) * look.skyK);
      }
      for (const l of sm.levels) l.apply((x) => x * look.skyK);
      if (sm.plugin) {
        const g = look.skyGrey;
        sm.plugin.cover.apply((x) => x + (Math.max(x, SKY_CLOUD_MAX) - x) * Math.min(1, g / 0.75));
        sm.plugin.glow.apply((x) => x * (1 - Math.min(1, g / 0.75)));
        for (const [r, gg, b] of sm.plugin.cloud) {
          const lum = r.baseNow() * 0.2126 + gg.baseNow() * 0.7152 + b.baseNow() * 0.0722;
          for (const c of [r, gg, b]) c.apply((x) => (x + (lum - x) * g) * look.skyK);
        }
      }
    }
  };

  const restoreAll = () => {
    for (const s of slots) s.restore();
    for (const sm of skyMats.values()) {
      for (const c of sm.colors) for (const x of c) x.restore();
      for (const x of sm.levels) x.restore();
      if (sm.plugin) { sm.plugin.cover.restore(); sm.plugin.glow.restore(); for (const c of sm.plugin.cloud) for (const x of c) x.restore(); }
    }
    for (const w of wetMats.values()) { w.rough?.restore(); for (const x of [...w.col, ...w.spec]) x.restore(); w.specP?.restore(); w.puddles?.dispose(); w.puddles = null; }
    wetDrawn = -1;
    rain?.update(0, { x: 0, y: 0, z: 0 }, 0, 0);
    last = null;
  };

  const handle: EnvWeather = {
    update(dt) {
      if (disposed) return;
      if (!frozen) wallT += dt;
      scanSec += dt;
      if (rescan || scanSec > 4) { const n = wetMats.size + skyMats.size; scanSky(); scanWet(); rescanned ||= wetMats.size + skyMats.size !== n; rescan = false; scanSec = 0; }
      if (!on) return;
      const cam = scene.activeCamera;
      const cp = cam ? cam.globalPosition : null;
      const w = Math.max(0, Math.min(1, spec.weight ? spec.weight() : 1));
      const p = forcedPick ?? pick, t = forcedTime ?? time;
      const worldSky = skyFor(p, spec.world, wallT);
      const stormW = storyStormOn && spec.storyStorm!() && cp ? stormWeight(cp.x, cp.z) * (1 - w) : 0;
      // the world's sky by its weight, the gathering storm by its own (the hub keeps its own hour: the time of day is the world's)
      const loc = place?.localSky && cp ? place.localSky(cp.x, cp.z) : null;   // lane/city-c9: a place's own rain (the Block Court)
      const sky: Sky = {
        cover: Math.max(worldSky.cover * w, STORY_STORM.sky.cover * stormW, loc?.cover ?? 0),
        rain: Math.max(worldSky.rain * w, STORY_STORM.sky.rain * stormW, loc?.rain ?? 0),
        storm: Math.max(worldSky.storm * w, STORY_STORM.sky.storm * stormW, loc?.storm ?? 0),
      };
      let look = composeLook(lookFor(t, worldSky, w), lookFor('own', STORY_STORM.sky, stormW));
      if (place) {   // lane/city-c9: the local rain's look over the world's sky (never doubled), then the clock's
        if (loc) look = composeLook(look, lookFor('own', { cover: Math.max(0, loc.cover - worldSky.cover * w), rain: Math.max(0, loc.rain - worldSky.rain * w), storm: Math.max(0, loc.storm - worldSky.storm * w) }));
        const clock = place.look?.(worldSky) ?? null;
        if (clock) look = composeLook(look, clock);
      }
      writeLook(look);
      // the ground soaks and dries
      const target = wetTarget(sky);
      wet = forcedWet ?? (wet < 0 ? target : stepWet(wet, target, frozen ? 0 : dt));
      // the materials take the wetness in steps of 1 % (a soak is a slow curve: no write every frame)
      const wq = Math.round(wet * 100) / 100;
      if (wq !== wetDrawn || rescanned) { wetDrawn = wq; rescanned = false; for (const m of wetMats.values()) {
        if (m.rough) m.rough.apply((b) => wetMaterial(b, wq).roughness);
        const k = wetMaterial(0, wq).albedoK;
        for (const c of m.col) c.apply((b) => b * k);
        for (const s of m.spec) s.apply((b) => Math.max(b, WET_LOOK.specular * wq + b * (1 - wq)));
        m.specP?.apply((b) => (b < WET_LOOK.specPower ? b + (WET_LOOK.specPower - b) * wq : b));
        if (!m.puddles && m.canPuddle && m.pbr && wq > 0) m.puddles = wetSurface(m.pbr);
        m.puddles?.set(wq);
      } }
      const ra = rainAlpha(sky);
      if (rain && cp) rain.update(dt, cp, ra, sky.storm);
      if (sound) {
        // env-restore's life (when it is mounted): the living layers at its people share, the place's own at its bed's gain
        const wl = (scene.metadata as { felWorldLife?: { drawn?: number; soundGain?(): number } } | null)?.felWorldLife;
        const life = wl?.soundGain?.() ?? 1;
        const place = wl && typeof wl.drawn === 'number' ? Math.min(1, bedGain(wl.drawn, drainSound)) : 1;
        let mix: Record<BedLayer, number> | null = null;
        if (beds && cp) {
          mix = bedMixAt(spec.world, cp.x, cp.z);
          const k = skyBedScale(sky);
          for (const l of Object.keys(mix) as BedLayer[]) mix[l] *= k[l] * w;
        }
        sound.update(dt, { mix, sky, life, place, weatherSound: lookOn });
      }
      last = {
        world: spec.world, on, pick: p, time: t, sky, wet, weight: w, storm: stormW, look, rain: !!rain, rainAlpha: rain ? ra : 0,
        wetMats: wetMats.size, puddles: [...wetMats.values()].filter((m) => m.puddles).length, skyMats: skyMats.size,
        skyPlugins: [...skyMats.values()].filter((m) => m.plugin).length, beds: sound ? sound.levels() : null,
      };
    },
    setOn(v) {
      if (v === on) return;
      on = v;
      if (!v) { restoreAll(); sound?.update(0, { mix: null, sky: CLEAR, life: 1, weatherSound: false }); }
      else handle.update(0);
    },
    force(o) {
      if (o.pick !== undefined) forcedPick = o.pick;
      if (o.time !== undefined) forcedTime = o.time;
      if (o.wet !== undefined) forcedWet = o.wet;
      if (o.pick !== undefined && o.wet === undefined) wet = -1;   // the ground as that sky leaves it
      handle.update(0);
    },
    freeze(f) { frozen = f; rain?.freeze(f); },
    state: () => last ?? {
      world: spec.world, on, pick: forcedPick ?? pick, time: forcedTime ?? time, sky: CLEAR, wet: Math.max(0, wet), weight: 0, storm: 0, look: IDENTITY,
      rain: !!rain, rainAlpha: 0, wetMats: wetMats.size, puddles: 0, skyMats: skyMats.size, skyPlugins: [...skyMats.values()].filter((m) => m.plugin).length, beds: sound ? sound.levels() : null,
    },
    dispose() {
      if (disposed) return;
      try { restoreAll(); } catch { /* the scene went first */ }
      disposed = true;
      scene.onNewMeshAddedObservable.remove(added);
      for (const w of wetMats.values()) w.puddles?.dispose();
      rain?.dispose(); sound?.dispose();
      if (REG.get(scene) === handle) REG.delete(scene);
      const g = typeof window !== 'undefined' ? (window as unknown as { __FEL_ENV_WEATHER__?: { live: EnvWeather | null } }).__FEL_ENV_WEATHER__ : undefined;
      if (g?.live === handle) g.live = null;
    },
  };
  REG.get(scene)?.dispose();
  REG.set(scene, handle);
  scene.onDisposeObservable.addOnce(() => handle.dispose());
  console.info(`[FEL-WEATHER] ${place ? 'city on ' : ''}${spec.world}: ${pick}, ${time}${storyStormOn ? ', the gathering storm' : ''}${beds ? ', beds' : ''}${rain ? `, rain sheet ×${rain.meshes.length}` : ''}${wetOn && mayRain ? ', wet ground' : ''}`);
  if (typeof window !== 'undefined' && devOrAgentHooks()) {
    (window as unknown as { __FEL_ENV_WEATHER__?: unknown }).__FEL_ENV_WEATHER__ = { live: handle, measureBeds };
  }
  return handle;
}

const REG = new WeakMap<Scene, EnvWeather>();

/** The mode's per-frame call (after its own art): a no-op where nothing is mounted. */
export function envWeatherFrame(scene: Scene, dt: number): void { REG.get(scene)?.update(dt); }
