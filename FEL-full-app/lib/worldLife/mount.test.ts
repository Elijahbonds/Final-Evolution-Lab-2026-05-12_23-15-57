// lane/env-restore (2026-12-14): the life level on a real (Null) scene — at life 1 nothing is written; drained, it takes away and only
// takes away; another writer's per-frame light is respected (own-or-adopt); back to life hands every field back exactly.
import { describe, expect, it } from 'vitest';
import {
  Color3, ColorCurves, DirectionalLight, HemisphericLight, Matrix, MeshBuilder, NullEngine, ParticleSystem, PBRMaterial, Scene, TransformNode, Vector3,
} from '@babylonjs/core';
import type { LightRigHandle } from '@/lib/babylon/scene/LightRig';
import { mountWorldLife, type LifeBed } from './mount';
import { kitBed, SANCTUARY_GROUPS, STONERISE_GROUPS, VENICE_GROUPS } from './worlds';

function rig() {
  const scene = new Scene(new NullEngine());
  const hemi = new HemisphericLight('fel_hemi', new Vector3(0, 1, 0), scene);
  hemi.diffuse = new Color3(1, 0.85, 0.63); hemi.groundColor = new Color3(0.29, 0.25, 0.22);
  const sun = new DirectionalLight('fel_sun', new Vector3(-1, -2, -1), scene);
  sun.diffuse = new Color3(1, 0.77, 0.54);
  const curves = new ColorCurves();
  curves.globalSaturation = 10; curves.highlightsHue = 30; curves.highlightsDensity = 20; curves.shadowsHue = 15; curves.shadowsDensity = 10;
  scene.fogMode = Scene.FOGMODE_EXP2; scene.fogColor = new Color3(0.85, 0.66, 0.51);
  const lights = { hemi, sun, pipeline: { imageProcessing: { colorCurvesEnabled: true, colorCurves: curves } } } as unknown as LightRigHandle;
  return { scene, hemi, sun, curves, lights };
}
const snap = (r: ReturnType<typeof rig>) => JSON.stringify({
  sun: r.sun.diffuse.asArray(), hemi: r.hemi.diffuse.asArray(), ground: r.hemi.groundColor.asArray(), fog: r.scene.fogColor.asArray(),
  curves: [r.curves.globalSaturation, r.curves.highlightsHue, r.curves.highlightsDensity, r.curves.highlightsSaturation, r.curves.shadowsHue, r.curves.shadowsDensity, r.curves.shadowsSaturation],
  enabled: r.scene.meshes.map((m) => [m.name, m.isEnabled(false), (m as { thinInstanceCount?: number }).thinInstanceCount ?? 0]),
  nodes: r.scene.transformNodes.map((n) => [n.name, n.isEnabled(false)]),
  glow: r.scene.materials.map((m) => (m as PBRMaterial).emissiveIntensity ?? null),
  ps: r.scene.particleSystems.map((p) => p.emitRate),
});

function flock(scene: Scene, name: string, n: number, staticBuffer = false) {
  const m = MeshBuilder.CreatePlane(name, { size: 1 }, scene);
  const buf = new Float32Array(n * 16);
  for (let i = 0; i < n; i++) Matrix.Translation(i, 0, 0).copyToArray(buf, i * 16);
  m.thinInstanceSetBuffer('matrix', buf, 16, staticBuffer);
  return m;
}

describe('mountWorldLife', () => {
  it('with the phone\'s cached shadow map on, a static flock keeps its count (the cache would draw it live from then on); one that moves still thins', () => {
    const r = rig();
    const heads = flock(r.scene, 'sanct_art_heads', 40, true), wings = flock(r.scene, 'sanct_art_wings', 24);
    (r.lights as unknown as { shadowCache: object | null }).shadowCache = {};
    const life = mountWorldLife(r.scene, r.lights, { id: 't', level: () => 0, groups: [...SANCTUARY_GROUPS] });
    life.force(0, true); life.update(0.016);
    expect(heads.thinInstanceCount).toBe(40);
    expect(wings.thinInstanceCount).toBeLessThan(24);
    life.dispose();
    expect(wings.thinInstanceCount).toBe(24);
    // no cache (desktop): the static flock thins too
    const r2 = rig();
    const heads2 = flock(r2.scene, 'sanct_art_heads', 40, true);
    const life2 = mountWorldLife(r2.scene, r2.lights, { id: 't', level: () => 0, groups: [...SANCTUARY_GROUPS] });
    life2.force(0, true); life2.update(0.016);
    expect(heads2.thinInstanceCount).toBeLessThan(40);
    life2.dispose();
    expect(heads2.thinInstanceCount).toBe(40);
  });

  it('at life 1 nothing is ever written: the frame is today\'s', () => {
    const r = rig();
    flock(r.scene, 'venice_gulls', 6);
    const before = snap(r);
    const life = mountWorldLife(r.scene, r.lights, { id: 't', level: () => 1, groups: [...VENICE_GROUPS] });
    for (let i = 0; i < 30; i++) life.update(0.1);
    expect(snap(r)).toBe(before);
    expect(life.drawn).toBe(1);
    expect(life.state().written).toBe(0);
    life.dispose();
    expect(snap(r)).toBe(before);
  });

  it('drained: the grade and the light lean cool and grey, people thin, signs go — and life 1 hands it all back exactly', () => {
    const r = rig();
    const gulls = flock(r.scene, 'venice_gulls', 6);
    const wings = flock(r.scene, 'sanct_art_wings', 24);
    const rim = MeshBuilder.CreateTorus('sanct_rim', {}, r.scene);
    const locals = [0, 1].map((i) => { const n = new TransformNode(`venice_local_stroll_${i}`, r.scene); MeshBuilder.CreateBox(`b${i}`, {}, r.scene).parent = n; return n; });
    const glowMat = new PBRMaterial('w1art_iron_m', r.scene); glowMat.emissiveIntensity = 2.2;
    const ps = new ParticleSystem('w1art_glints', 10, r.scene); ps.emitRate = 14;
    const before = snap(r);
    let level = 1;
    const life = mountWorldLife(r.scene, r.lights, {
      id: 't', level: () => level, groups: [...VENICE_GROUPS, ...SANCTUARY_GROUPS], glows: /^w1art_iron_m$/, particles: /^w1art_glints$/,
    });
    life.force(0, true);
    life.update(0.016);
    expect(r.curves.globalSaturation).toBeLessThan(10);
    expect(r.sun.diffuse.b / r.sun.diffuse.r).toBeGreaterThan(0.54);
    expect(r.scene.fogColor.b / r.scene.fogColor.r).toBeGreaterThan(0.51 / 0.85);
    expect(gulls.thinInstanceCount).toBe(2);
    expect(wings.thinInstanceCount % 2).toBe(0);
    expect(wings.thinInstanceCount).toBeLessThan(24);
    expect(rim.isEnabled(false)).toBe(false);
    expect(locals.filter((n) => n.isEnabled(false)).length).toBe(1);
    expect(glowMat.emissiveIntensity).toBeCloseTo(2.2 * 0.25, 6);
    expect(ps.emitRate).toBeLessThan(14);
    // never takes the intensity or a light's direction: the phone's cached shadow map stays baked
    expect(r.sun.intensity).toBe(1);
    life.force(1, true);
    life.update(0.016);
    expect(snap(r)).toBe(before);
    life.dispose();
  });

  it('own-or-adopt: a writer that sets the light every frame (Stonerise\'s blend) keeps its value as the base; nothing accumulates', () => {
    const r = rig();
    const life = mountWorldLife(r.scene, r.lights, { id: 't', level: () => 0 });
    life.force(0, true);
    const theirs = new Color3(1, 0.9, 0.8);
    const seen: number[] = [];
    for (let i = 0; i < 20; i++) {
      r.sun.diffuse.copyFrom(theirs);   // the other writer, every frame
      life.update(0.016);
      seen.push(r.sun.diffuse.b);
    }
    expect(new Set(seen.map((v) => v.toFixed(6))).size).toBe(1);   // the same drained value every frame: no drift
    life.force(1, true); life.update(0.016);
    expect(r.sun.diffuse.asArray()).toEqual(theirs.asArray());
    life.dispose();
  });

  it('a group re-matched while drained finds what landed late; a body the owner hid stays hidden after', () => {
    const r = rig();
    const life = mountWorldLife(r.scene, r.lights, { id: 't', level: () => 0, groups: [...STONERISE_GROUPS] });
    life.force(0, true); life.update(0.016);
    const birds = flock(r.scene, 'w1art_birds', 10);
    for (let i = 0; i < 70; i++) life.update(0.016);
    expect(birds.thinInstanceCount).toBe(2);
    life.force(1, true); life.update(0.016);
    expect(birds.thinInstanceCount).toBe(10);
    life.dispose();
  });

  it('the bed: scaled while drained, handed back to today\'s level, and never while something else drives it', () => {
    const calls: number[] = [];
    let momentum = false;
    const bed: LifeBed = kitBed({ ambientKind: () => 'wind', bedFollowsMomentum: () => momentum, setAmbientLevel: (v) => calls.push(v) });
    const r = rig();
    const life = mountWorldLife(r.scene, r.lights, { id: 't', level: () => 0, bed });
    life.force(0, true); life.update(0.016);
    expect(calls.length).toBe(1);
    expect(0.35 + calls[0] * 2.2).toBeCloseTo(0.55, 6);
    life.update(0.016);
    expect(calls.length).toBe(1);   // unchanged: not written again
    life.force(1, true); life.update(0.016);
    expect(0.35 + calls[calls.length - 1] * 2.2).toBeCloseTo(1, 9);
    momentum = true;
    const n = calls.length;
    life.force(0, true); life.update(0.016);
    expect(calls.length).toBe(n);
    life.dispose();
  });

  it('a world that fills none of the frame (weight 0) draws today\'s look; the shootaround\'s sounds go with it', () => {
    const r = rig();
    const before = snap(r);
    const life = mountWorldLife(r.scene, r.lights, { id: 't', level: () => 0, weight: () => 0 });
    life.update(0.016);
    expect(snap(r)).toBe(before);
    expect(life.soundGain()).toBe(1);
    life.dispose();
  });
});
