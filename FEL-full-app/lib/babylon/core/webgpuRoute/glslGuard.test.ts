// GLSL-only effects under WebGPU (quality pass 27). No GPU: a NullEngine flagged as WebGPU is what the app's own WebGPU
// test uses (lib/babylon/core/webgpuPlugins.test.ts). What is held: each guard keeps its effect off under WebGPU with a
// counted, logged reason, and under WebGL answers false after one boolean read, so WebGL builds what it always built.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { FreeCamera, NullEngine, PostProcess, Scene, Vector3 } from '@babylonjs/core';
import { glslOnlyBlocked } from './glslGuard';
import { _resetRouteCounters, routeCounters } from './counters';
import { addHeatSource, mountHeatHaze } from '../../scene/HeatHaze';

function stage(webgpu: boolean) {
  const engine = new NullEngine();
  if (webgpu) (engine as unknown as { _isWebGPU: boolean })._isWebGPU = true;
  const scene = new Scene(engine);
  const cam = new FreeCamera('c', new Vector3(0, 2, -10), scene);
  scene.activeCamera = cam;
  return { engine, scene, cam };
}
let open: Array<{ engine: NullEngine; scene: Scene }> = [];
const s = (webgpu: boolean) => { const x = stage(webgpu); open.push(x); return x; };
let info: ReturnType<typeof vi.spyOn>;

beforeEach(() => { _resetRouteCounters(); info = vi.spyOn(console, 'info').mockImplementation(() => {}); });
afterEach(() => {
  for (const x of open) { x.scene.dispose(); x.engine.dispose(); }
  open = [];
  delete (globalThis as unknown as { window?: unknown }).window;   // the haze tests' stand-in page
  vi.restoreAllMocks();
});

describe('glslOnlyBlocked', () => {
  it('WebGL: false, nothing counted, nothing logged (the effect is built as before)', () => {
    const { scene, engine } = s(false);
    expect(glslOnlyBlocked(scene, 'x')).toBe(false);
    expect(glslOnlyBlocked(engine, 'x')).toBe(false);
    expect(glslOnlyBlocked(null, 'x')).toBe(false);
    expect(glslOnlyBlocked({ getEngine() { throw new Error('disposed'); } }, 'x')).toBe(false);
    expect(routeCounters().glslBlocked).toEqual({});
    expect(info).not.toHaveBeenCalled();
  });
  it('WebGPU: true, counted every time, logged once per effect with the reason', () => {
    const { scene, engine } = s(true);
    expect(glslOnlyBlocked(scene, 'the heat haze')).toBe(true);
    expect(glslOnlyBlocked(engine, 'the heat haze')).toBe(true);
    expect(glslOnlyBlocked(scene, 'the baked ground light')).toBe(true);
    expect(routeCounters().glslBlocked).toEqual({ 'the heat haze': 2, 'the baked ground light': 1 });
    expect(info).toHaveBeenCalledTimes(2);
    expect(String(info.mock.calls[0][0])).toMatch(/the heat haze: off under WebGPU \(written in GLSL only; WebGL is unchanged\)/);
  });
});

describe('the heat haze pass (a GLSL-only PostProcess)', () => {
  const win = () => { (globalThis as unknown as { window: unknown }).window = { location: { search: '' }, matchMedia: () => ({ matches: false }), localStorage: { getItem: () => null }, addEventListener() {}, removeEventListener() {} }; };
  const chain = (cam: FreeCamera) => ((cam as unknown as { _postProcesses: Array<PostProcess | null> })._postProcesses).filter((p): p is PostProcess => !!p);
  const PIT = { x: 0, y: 0.2, z: 0, halfWidth: 1.6, height: 3.4, strength: 1 };

  it('WebGPU: not mounted (no pass joins the camera\'s chain), and the scene says what is missing', () => {
    win();
    const { scene, cam } = s(true);
    addHeatSource(scene, { ...PIT });
    expect(mountHeatHaze(scene, 'desktop', cam)).toBeNull();
    expect(mountHeatHaze(scene, 'desktop', cam, true)).toBeNull();
    expect(chain(cam)).toEqual([]);
    expect(scene.metadata.felGlslOff).toEqual(['the heat haze over fire and lava', 'the heat haze over fire and lava']);   // the proof record reads this
  });
  it('WebGL: mounted exactly as before, and nothing is written on the scene', () => {
    win();
    const { scene, cam } = s(false);
    addHeatSource(scene, { ...PIT });
    const h = mountHeatHaze(scene, 'desktop', cam)!;
    expect(h).not.toBeNull();
    expect(chain(cam).map((p) => p.name)).toEqual(['fel_heat_haze']);
    h.dispose();
    expect(scene.metadata?.felGlslOff).toBeUndefined();
  });
  it('the guard sits after every older gate (tier, motion, sources): a scene that never had the pass is not counted as blocked', () => {
    win();
    const { scene, cam } = s(true);
    expect(mountHeatHaze(scene, 'desktop', cam)).toBeNull();   // no source
    addHeatSource(scene, { ...PIT });
    expect(mountHeatHaze(scene, 'mobile', cam)).toBeNull();    // a phone never had it
    expect(scene.metadata?.felGlslOff).toBeUndefined();
  });
});

describe('the baked ground light (a GLSL-only plugin Babylon refuses to attach to a WGSL material)', () => {
  it('its part is not wanted under WebGPU, decided before anything is fetched or attached', () => {
    const src = readFileSync('lib/babylon/scene/artBake.ts', 'utf8');
    expect(src).toMatch(/const aoWanted = gate && bakeReaches\(artBakeKnob\('ao'\), tier\) && !glslOnlyBlocked\(scene, 'the baked ground light'\);/);
    expect(src.indexOf('!glslOnlyBlocked(scene')).toBeLessThan(src.indexOf('fetch('));
    // and the plugin still says what it is, so the guard is the only thing standing between it and Babylon's throw
    expect(src).toMatch(/isCompatible\(lang\?: ShaderLanguage\): boolean \{ return lang !== ShaderLanguage\.WGSL; \}/);
  });
});

describe('every material plugin in the app knows about WGSL', () => {
  // Babylon hands a plugin's getCustomCode straight into the material's shader. A plugin that says isCompatible() for every
  // language and then returns GLSL breaks a WGSL material's compile. This pass found three that did (the grass and the horizon
  // haze in scene/envScale.ts, the sway in adventure/world/art/stonerise.ts) and gave each a WGSL "no code" branch.
  const walk = (dir: string, out: string[] = []): string[] => {
    for (const e of readdirSync(dir)) {
      const p = join(dir, e);
      if (statSync(p).isDirectory()) walk(p, out);
      else if (/\.tsx?$/.test(p) && !/\.test\.tsx?$/.test(p)) out.push(p);
    }
    return out;
  };
  const files = walk('lib').filter((f) => /extends MaterialPluginBase/.test(readFileSync(f, 'utf8')));

  it('finds the plugins (a scan that finds none proves nothing)', () => {
    expect(files.length).toBeGreaterThanOrEqual(20);
  });
  it.each(files)('%s: each plugin class either hands WGSL no code, hands it WGSL code, or refuses WGSL outright', (file) => {
    const src = readFileSync(file, 'utf8');
    const classes = src.split(/(?=^(?:export )?class \w+ extends MaterialPluginBase)/m).filter((c) => /^(?:export )?class \w+ extends MaterialPluginBase/.test(c));
    expect(classes.length).toBeGreaterThan(0);
    for (const c of classes) {
      const name = c.match(/class (\w+)/)![1];
      const body = c.slice(0, c.search(/\n}\n/) + 1 || c.length);   // the class only, not the rest of the file
      const knows = /ShaderLanguage\.WGSL|shaderLanguage === (?:WGSL|1|0)\b|lang === (?:WGSL|1)\b/.test(body);
      expect(knows, `${name} in ${file} returns shader code without asking which language the material speaks`).toBe(true);
    }
  });
});
