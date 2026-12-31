// lane/env-weather (2026-12-15): the weather on a real (Null) scene — every knob at 0 mounts nothing; on, it writes only its own fields
// (intensities, the grade's global tint / exposure and midtones saturation, the fog's density, the sky's brightness, the wet ground),
// never the light's colours; a per-frame writer (Stonerise's art) is multiplied, never compounded; off and dispose hand every field back.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  Color3, ColorCurves, DirectionalLight, FreeCamera, HemisphericLight, MeshBuilder, NullEngine, PBRMaterial, Scene, StandardMaterial, Vector3,
} from '@babylonjs/core';
import type { LightRigHandle } from '@/lib/babylon/scene/LightRig';

const knobs = new Map<string, number>();
vi.mock('../feel-panel/feel', () => ({ feel: (id: string, def: number) => (knobs.has(id) ? knobs.get(id)! : def) }));
const { mountEnvWeather } = await import('./mount');
const { lookFor, SKIES, STORY_STORM, TIME_LOOK, composeLook } = await import('./plan');

function rig(modeId = 'venice_hub') {
  const scene = new Scene(new NullEngine());
  scene.metadata = { felModeId: modeId };
  const cam = new FreeCamera('cam', new Vector3(-30, 2, -60), scene);
  scene.activeCamera = cam;
  const hemi = new HemisphericLight('fel_hemi', new Vector3(0, 1, 0), scene);
  hemi.intensity = 0.85; hemi.diffuse = new Color3(1, 0.85, 0.63);
  const sun = new DirectionalLight('fel_sun', new Vector3(-1, -2, -1), scene);
  sun.intensity = 2.8; sun.diffuse = new Color3(1, 0.77, 0.54);
  const curves = new ColorCurves();
  curves.globalSaturation = 10; curves.highlightsHue = 30; curves.highlightsDensity = 20;
  scene.fogMode = Scene.FOGMODE_EXP2; scene.fogDensity = 0.004; scene.fogColor = new Color3(0.85, 0.66, 0.51);
  scene.environmentIntensity = 1;
  const lights = { hemi, sun, pipeline: { imageProcessing: { colorCurvesEnabled: true, colorCurves: curves } } } as unknown as LightRigHandle;
  // the ground (env-bake's Venice ground rule), a prop, and a painted sky dome
  const sand = MeshBuilder.CreateGround('venice_sand', { width: 60, height: 60 }, scene);
  const sandMat = new PBRMaterial('sand', scene); sandMat.roughness = 0.9; sandMat.albedoColor = new Color3(0.8, 0.7, 0.5); sand.material = sandMat;
  const box = MeshBuilder.CreateBox('venice_bench', { size: 1 }, scene);
  const boxMat = new PBRMaterial('bench', scene); boxMat.roughness = 0.6; boxMat.albedoColor = new Color3(0.5, 0.3, 0.2); box.material = boxMat;
  const sky = MeshBuilder.CreateSphere('bk_dome', { diameter: 500 }, scene);
  const skyMat = new StandardMaterial('sky', scene); skyMat.emissiveColor = new Color3(0.4, 0.6, 0.95); sky.material = skyMat;
  return { scene, cam, hemi, sun, curves, lights, sandMat, boxMat, skyMat };
}
type R = ReturnType<typeof rig>;
const snap = (r: R) => JSON.stringify({
  sunI: r.sun.intensity, hemiI: r.hemi.intensity, sunC: r.sun.diffuse.asArray(), hemiC: r.hemi.diffuse.asArray(), env: r.scene.environmentIntensity,
  fog: [r.scene.fogDensity, r.scene.fogColor.asArray()],
  curves: [r.curves.globalHue, r.curves.globalDensity, r.curves.globalExposure, r.curves.globalSaturation, r.curves.midtonesSaturation, r.curves.highlightsHue, r.curves.highlightsDensity],
  sand: [r.sandMat.roughness, r.sandMat.albedoColor.asArray()], bench: [r.boxMat.roughness, r.boxMat.albedoColor.asArray()], sky: r.skyMat.emissiveColor.asArray(),
  meshes: r.scene.meshes.map((m) => [m.name, m.isEnabled(false)]),
});

beforeEach(() => { knobs.clear(); });

describe('mountEnvWeather', () => {
  it('every Env · weather knob at its shipped value but the gathering storm (on since 2026-12-30): nothing mounted, nothing touched (today, exactly)', () => {
    knobs.set('env.storyStorm', 0);
    for (const mode of ['venice_hub', 'adventure', 'sanctuary']) {
      const r = rig(mode), before = snap(r);
      const world = mode === 'venice_hub' ? 'venice' : mode === 'adventure' ? 'stonerise' : 'sanctuary';
      const h = mountEnvWeather(r.scene, { world, lights: r.lights, phone: false, storyStorm: () => true });
      expect(h).toBeNull();
      expect(snap(r)).toBe(before);
      expect(r.scene.meshes.length).toBe(3);
    }
  });

  it('rain: the sun dims, the frame greys and cools, the sand soaks (darker, glossier); colours, props and the mood grade untouched; off and dispose hand it all back', () => {
    knobs.set('env.weatherVenice', 2);
    const r = rig(), before = snap(r);
    const h = mountEnvWeather(r.scene, { world: 'venice', lights: r.lights, phone: false })!;
    expect(h).not.toBeNull();
    h.update(1 / 60);
    const L = lookFor('own', SKIES.rain);
    expect(r.sun.intensity).toBeCloseTo(2.8 * L.sunK, 6);
    expect(r.hemi.intensity).toBeCloseTo(0.85 * L.hemiK, 6);
    expect(r.scene.fogDensity).toBeCloseTo(0.004 * L.fogK, 9);
    expect(r.curves.globalDensity).toBeCloseTo(L.density, 6); expect(r.curves.globalExposure).toBeCloseTo(L.exposure, 6);
    expect(r.curves.midtonesSaturation).toBeCloseTo(L.midSat, 6);
    // env-restore's fields: never written
    expect([r.curves.globalSaturation, r.curves.highlightsHue, r.curves.highlightsDensity]).toEqual([10, 30, 20]);
    expect(r.sun.diffuse.asArray()).toEqual([1, 0.77, 0.54]); expect(r.scene.fogColor.asArray()).toEqual([0.85, 0.66, 0.51]);
    // the ground is soaked from the first frame (it has been raining); the bench is not ground
    expect(r.sandMat.roughness).toBeLessThan(0.9); expect(r.sandMat.albedoColor.r).toBeLessThan(0.8);
    expect(r.boxMat.roughness).toBe(0.6); expect(r.boxMat.albedoColor.asArray()).toEqual([0.5, 0.3, 0.2]);
    // the sky greys and dims
    const s = r.skyMat.emissiveColor;
    expect(Math.abs(s.b - s.r)).toBeLessThan(0.55 - 0.1);
    // the rain: two sheets on desktop, drawn; no particle system
    const sheets = r.scene.meshes.filter((m) => /^__envw_rain_/.test(m.name));
    expect(sheets.length).toBe(2); expect(sheets.every((m) => m.isEnabled())).toBe(true);
    expect(r.scene.particleSystems.length).toBe(0);
    const st = h.state();
    expect(st.wetMats).toBe(1); expect(st.puddles).toBe(1); expect(st.skyMats).toBe(1); expect(st.rainAlpha).toBeGreaterThan(0);
    // off: the same frame as before (the sheets are hidden, not removed)
    h.setOn(false);
    const off = JSON.parse(snap(r)), was = JSON.parse(before);
    off.meshes = off.meshes.filter((m: [string, boolean]) => !m[0].startsWith('__envw'));
    expect(off).toEqual(was);
    h.setOn(true); h.update(1 / 60);
    expect(r.sun.intensity).toBeCloseTo(2.8 * L.sunK, 6);
    h.dispose();
    expect(snap(r)).toBe(before);
  });

  it('lane/env-scale: the instanced grass (grass_envs, one low wide box over the world) is never taken for wet ground', () => {
    knobs.set('env.weatherVenice', 2);
    const r = rig();
    const grass = MeshBuilder.CreateGround('grass_envs', { width: 80, height: 80 }, r.scene);
    const grassMat = new StandardMaterial('grass_envs_m', r.scene); grassMat.specularColor = new Color3(0, 0, 0); grass.material = grassMat;
    const h = mountEnvWeather(r.scene, { world: 'venice', lights: r.lights, phone: false })!;
    h.update(1 / 60);
    expect(h.state().wetMats).toBe(1);   // the sand only
    expect(grassMat.specularColor.asArray()).toEqual([0, 0, 0]);
    h.dispose();
  });

  it('a photographed dome (the FELSky plugin): overcast thickens its clouds, fades its sun glow and greys the clouds; off hands them back', () => {
    knobs.set('env.weatherVenice', 1);
    const r = rig();
    const plugin = { cover: 0.22, glow: 0.35, cloudLit: new Color3(1, 0.8, 0.6), cloudShade: new Color3(0.6, 0.5, 0.7) };
    const h = mountEnvWeather(r.scene, { world: 'venice', lights: r.lights, phone: false })!;
    h.update(1 / 60);
    // the plugin arrives after load (mountSkyDome): the next look round picks it up
    (r.skyMat as unknown as { pluginManager: unknown }).pluginManager = { getPlugin: (n: string) => (n === 'FELSky' ? plugin : null) };
    h.update(4.1);
    expect(h.state().skyPlugins).toBe(1);
    expect(plugin.cover).toBeGreaterThan(0.6); expect(plugin.glow).toBeLessThan(0.05);
    expect(Math.abs(plugin.cloudLit.r - plugin.cloudLit.b)).toBeLessThan(0.4 * 0.5);
    h.update(1 / 60);
    const held = plugin.cover;
    h.update(1 / 60);
    expect(plugin.cover).toBe(held);   // not compounded frame on frame
    h.setOn(false);
    expect([plugin.cover, plugin.glow, plugin.cloudLit.asArray(), plugin.cloudShade.asArray()]).toEqual([0.22, 0.35, [1, 0.8, 0.6], [0.6, 0.5, 0.7]]);
    h.dispose();
  });

  it('lane/city-c9: a place grown round the world (the city) brings its own picks: absent = the knobs; its weather, its clock, its local rain', () => {
    // nothing asked: nothing mounted (the city with every life II switch at 0 never calls it, and a clear place with no clock is null)
    expect(mountEnvWeather(rig().scene, { world: 'venice', lights: rig().lights, phone: false, place: { pick: 'clear' } })).toBeNull();
    // the place's pick, not env.weatherVenice; the place's clock, not env.timeOfDay
    knobs.set('env.weatherVenice', 3); knobs.set('env.timeOfDay', 2);
    const r = rig();
    const h = mountEnvWeather(r.scene, { world: 'venice', lights: r.lights, phone: false, place: { pick: 'clear', look: () => TIME_LOOK.dusk } })!;
    h.update(1 / 60);
    expect(h.state().pick).toBe('clear'); expect(h.state().time).toBe('own');
    expect(r.sun.intensity).toBeCloseTo(2.8 * TIME_LOOK.dusk.sunK, 6);
    h.dispose();
    // a local rain where the place rains (the drained Block Court), composed over the world's clear sky, then the clock
    knobs.clear();
    const r2 = rig(), before = snap(r2);
    const h2 = mountEnvWeather(r2.scene, { world: 'venice', lights: r2.lights, phone: false, place: { pick: 'clear', look: () => null, localSky: () => SKIES.rain } })!;
    h2.update(1 / 60);
    expect(r2.sun.intensity).toBeCloseTo(2.8 * composeLook(lookFor('own', SKIES.clear, 1), lookFor('own', SKIES.rain)).sunK, 6);
    expect(h2.state().sky.rain).toBeCloseTo(SKIES.rain.rain, 9);
    h2.dispose();
    expect(snap(r2)).toBe(before);
  });

  it('a phone: one rain sheet, wet ground without puddles; env.rainFx 1 and env.wetGround 1 leave the phone dry and clear', () => {
    knobs.set('env.weatherVenice', 3); knobs.set('env.rainFx', 2);   // phones' rain is opt-in (shipped 1: the hub row is full)
    const r = rig();
    const h = mountEnvWeather(r.scene, { world: 'venice', lights: r.lights, phone: true })!;
    h.update(0.016);
    expect(r.scene.meshes.filter((m) => /^__envw_rain_/.test(m.name)).length).toBe(1);
    expect(h.state().puddles).toBe(0); expect(h.state().wetMats).toBe(1);
    h.dispose();
    knobs.set('env.rainFx', 1); knobs.set('env.wetGround', 1);
    const r2 = rig(), sand0 = r2.sandMat.roughness;
    const h2 = mountEnvWeather(r2.scene, { world: 'venice', lights: r2.lights, phone: true })!;
    h2.update(0.016);
    expect(r2.scene.meshes.some((m) => /^__envw_rain_/.test(m.name))).toBe(false);
    expect(r2.sandMat.roughness).toBe(sand0);
    expect(r2.sun.intensity).toBeLessThan(2.8);   // the sky's light still changes
    h2.dispose();
  });

  it('a per-frame writer (Stonerise blends its sun every frame) is multiplied, never compounded; with no writer, the factor holds', () => {
    knobs.set('env.weatherWorld1', 1);
    const r = rig('adventure');
    const h = mountEnvWeather(r.scene, { world: 'stonerise', lights: r.lights, phone: false })!;
    const k = lookFor('own', SKIES.overcast).sunK;
    for (let i = 0; i < 30; i++) { r.sun.intensity = 2.6; h.update(1 / 60); }
    expect(r.sun.intensity).toBeCloseTo(2.6 * k, 6);
    for (let i = 0; i < 30; i++) h.update(1 / 60);   // the writer stops: no drift
    expect(r.sun.intensity).toBeCloseTo(2.6 * k, 6);
    h.dispose();
    expect(r.sun.intensity).toBeCloseTo(2.6, 9);
  });

  it('Stonerise by the camera: in the hub (weight 0) today\'s light; the time of day is the world\'s, not the hub\'s', () => {
    knobs.set('env.weatherWorld1', 2); knobs.set('env.timeOfDay', 3);
    const r = rig('adventure'), before = snap(r);
    let w = 0;
    const h = mountEnvWeather(r.scene, { world: 'stonerise', lights: r.lights, phone: false, weight: () => w })!;
    h.update(0.016);
    const now = JSON.parse(snap(r)), was = JSON.parse(before);
    now.meshes = now.meshes.filter((m: [string, boolean]) => !m[0].startsWith('__envw')); was.meshes = was.meshes.filter((m: [string, boolean]) => !m[0].startsWith('__envw'));
    expect(now).toEqual(was);
    expect(h.state().rainAlpha).toBe(0);
    w = 1; h.update(0.016);
    expect(r.sun.intensity).toBeCloseTo(2.8 * lookFor('dusk', SKIES.rain).sunK, 6);
    h.dispose();
  });

  it('the gathering storm (env.storyStorm): only after Chapter 1, only near the Stormside gate, and the hub keeps its own hour', () => {
    knobs.set('env.storyStorm', 1);
    const r = rig('adventure');
    let done = false;
    const h = mountEnvWeather(r.scene, { world: 'stonerise', lights: r.lights, phone: false, weight: () => 0, storyStorm: () => done })!;
    expect(h).not.toBeNull();
    r.cam.position.set(STORY_STORM.gate.x, 9, STORY_STORM.gate.z - 4);
    r.cam.computeWorldMatrix(true);
    h.update(0.016);
    expect(r.sun.intensity).toBeCloseTo(2.8, 9);   // Chapter 1 not done: nothing
    done = true; h.update(0.016);
    expect(r.sun.intensity).toBeLessThan(1.5);
    expect(h.state().storm).toBe(1); expect(h.state().rainAlpha).toBeGreaterThan(0);
    r.cam.position.set(0, 2, -30); r.cam.computeWorldMatrix(true);
    h.update(0.016);
    expect(r.sun.intensity).toBeGreaterThan(2.0);
    h.dispose();
    expect(r.sun.intensity).toBeCloseTo(2.8, 9);
  });

  it('the sound beds alone (env.ambientBeds 1): mounted, no light or material touched; silent without an audio context', () => {
    knobs.set('env.ambientBeds', 1);
    const r = rig('sanctuary'), before = snap(r);
    const h = mountEnvWeather(r.scene, { world: 'sanctuary', lights: r.lights, phone: true })!;
    expect(h).not.toBeNull();
    for (let i = 0; i < 10; i++) h.update(0.1);
    expect(snap(r)).toBe(before);
    expect(h.state().beds).toEqual({ wind: 0, crowd: 0, brook: 0, rain: 0 });
    h.dispose();
  });
});
