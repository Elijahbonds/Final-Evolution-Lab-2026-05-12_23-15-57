import { describe, expect, it, afterEach } from 'vitest';
import { Color3, MeshBuilder, NullEngine, Scene, StandardMaterial } from '@babylonjs/core';
import { setFeelUser, setFeelSession, setFeelOverride, resetFeelForTests } from '@/lib/feel-panel/feel';
const setFeel = (id: string, v: number) => { setFeelUser(true); setFeelSession(null); setFeelOverride(id, v); };
const resetFeel = () => resetFeelForTests();
import { mountPhase5SkyHaze, PHASE5_HAZE_TABLE } from './phase5SkyHaze';

function mkScene(modeId: string): { engine: NullEngine; scene: Scene } {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  scene.metadata = { felModeId: modeId };
  scene.fogMode = Scene.FOGMODE_NONE;
  return { engine, scene };
}

describe('#27 Cohesive skies, distance haze & palms (look.p5SkyHaze)', () => {
  afterEach(() => {
    resetFeel();
  });

  it('switch 0: fog unchanged across karate-vs, volleyball, and dunk', () => {
    for (const m of ['karate-vs', 'volleyball', 'dunk']) {
      const { engine, scene } = mkScene(m);
      expect(mountPhase5SkyHaze(scene, 'goldenHour')).toBeNull();
      expect(scene.fogMode).toBe(Scene.FOGMODE_NONE);
      scene.dispose(); engine.dispose();
    }
  });

  it('switch 1, karate-vs with felBake dojo attaches plugin; other bakes do not', () => {
    setFeel('look.p5SkyHaze', 1);
    const s1 = mkScene('karate-vs');
    const dome1 = MeshBuilder.CreateSphere('bk_dome', { diameter: 20 }, s1.scene);
    dome1.material = new StandardMaterial('dome_mat', s1.scene);
    dome1.metadata = { felBake: 'dojo' };
    const h1 = mountPhase5SkyHaze(s1.scene, 'dojoWarm');
    expect(h1?.dojoPluginAttached).toBe(true);
    h1?.dispose(); s1.scene.dispose(); s1.engine.dispose();

    const s2 = mkScene('karate-vs');
    const dome2 = MeshBuilder.CreateSphere('bk_dome', { diameter: 20 }, s2.scene);
    dome2.material = new StandardMaterial('dome_mat2', s2.scene);
    dome2.metadata = { felBake: 'beach' };
    const h2 = mountPhase5SkyHaze(s2.scene, 'dojoWarm');
    expect(h2?.dojoPluginAttached).toBe(false);
    h2?.dispose(); s2.scene.dispose(); s2.engine.dispose();
  });

  it('switch 1: sets EXP2 haze when fog is none, never overrides existing EXP2, replaces palm stubs, blocks dunk/karate', () => {
    setFeel('look.p5SkyHaze', 1);
    const s1 = mkScene('volleyball');
    const stub1 = MeshBuilder.CreateCylinder('stub_palm_1', { height: 5 }, s1.scene);
    const stub2 = MeshBuilder.CreateCylinder('stub_palm_2', { height: 5 }, s1.scene);
    const h1 = mountPhase5SkyHaze(s1.scene, 'goldenHour');
    expect(s1.scene.fogMode).toBe(Scene.FOGMODE_EXP2);
    expect(s1.scene.fogDensity).toBeCloseTo(PHASE5_HAZE_TABLE.goldenHour!.density, 6);
    expect(h1?.palmsMesh?.name).toBe('p5_palms');
    expect(stub1.isEnabled()).toBe(false);
    expect(stub2.isEnabled()).toBe(false);
    h1?.dispose();
    expect(stub1.isEnabled()).toBe(true);
    s1.scene.dispose(); s1.engine.dispose();

    const s2 = mkScene('volleyball');
    s2.scene.fogMode = Scene.FOGMODE_EXP2;
    s2.scene.fogDensity = 0.009;
    s2.scene.fogColor = Color3.FromHexString('#112233');
    const h2 = mountPhase5SkyHaze(s2.scene, 'goldenHour');
    expect(h2?.fogApplied).toBe(false);
    expect(s2.scene.fogDensity).toBeCloseTo(0.009, 6);
    h2?.dispose(); s2.scene.dispose(); s2.engine.dispose();

    for (const blocked of ['dunk', 'dunkduel', 'karate']) {
      const sb = mkScene(blocked);
      expect(mountPhase5SkyHaze(sb.scene, 'goldenHour')).toBeNull();
      sb.scene.dispose(); sb.engine.dispose();
    }
  });

  it('R3-Q-2: skips p5_sky_dome replacement on felLookFirstWave modes (skateboard, karate-vs)', () => {
    setFeel('look.p5SkyHaze', 1);
    for (const m of ['skateboard', 'karate-vs']) {
      const { engine, scene } = mkScene(m);
      const bk = MeshBuilder.CreateSphere('bk_dome', { diameter: 20 }, scene);
      const h = mountPhase5SkyHaze(scene, 'goldenHour');
      expect(h, m).not.toBeNull();
      expect(h?.skyDome, m).toBeNull();
      expect(bk.isEnabled(), m).toBe(true);
      h?.dispose();
      scene.dispose();
      engine.dispose();
    }
  });

  it('R3-N-1: hides known sky dome names on uncovered modes without touching loc_orbit_dome', () => {
    setFeel('look.p5SkyHaze', 1);
    const { engine, scene } = mkScene('volleyball');
    const bk = MeshBuilder.CreateSphere('bk_dome', { diameter: 20 }, scene);
    const orbit = MeshBuilder.CreateSphere('loc_orbit_dome', { diameter: 10 }, scene);
    const h = mountPhase5SkyHaze(scene, 'goldenHour');
    expect(h?.skyDome?.name).toBe('p5_sky_dome');
    expect(bk.isEnabled()).toBe(false);
    expect(orbit.isEnabled()).toBe(true);
    h?.dispose();
    expect(bk.isEnabled()).toBe(true);
    expect(orbit.isEnabled()).toBe(true);
    scene.dispose();
    engine.dispose();
  });
});
