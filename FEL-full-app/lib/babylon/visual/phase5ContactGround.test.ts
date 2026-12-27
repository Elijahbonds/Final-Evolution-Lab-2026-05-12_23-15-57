import { describe, expect, it, afterEach } from 'vitest';
import { MeshBuilder, NullEngine, Scene } from '@babylonjs/core';
import { setFeelUser, setFeelSession, setFeelOverride, resetFeelForTests } from '@/lib/feel-panel/feel';
const setFeel = (id: string, v: number) => { setFeelUser(true); setFeelSession(null); setFeelOverride(id, v); };
const resetFeel = () => resetFeelForTests();
import { contactPoolBodies } from './contactShadow';
import { mountPhase5ContactGround } from './phase5ContactGround';

function mkScene(modeId: string, mobile = false): { engine: NullEngine; scene: Scene } {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  scene.metadata = { felModeId: modeId, felTier: mobile ? 'mobile' : 'desktop' };
  return { engine, scene };
}

describe('#26 Grounded contact shadows (look.p5ContactGround)', () => {
  afterEach(() => {
    resetFeel();
  });

  it('switch 0: creates no pool and lays nothing', () => {
    const { engine, scene } = mkScene('volleyball', true);
    const b = MeshBuilder.CreateBox('prop_bench_1', { size: 1 }, scene);
    b.position.y = 0.5;
    expect(mountPhase5ContactGround(scene, 'mobile')).toBeNull();
    expect(contactPoolBodies(scene)).toBe(0);
    scene.dispose(); engine.dispose();
  });

  it('switch 1, mobile: lays contacts for grounded props, skips floating (>0.08m) and midground-footprinted props', () => {
    setFeel('look.p5ContactGround', 1);
    const { engine, scene } = mkScene('volleyball', true);
    for (let i = 0; i < 3; i++) {
      const m = MeshBuilder.CreateBox(`prop_crate_${i}`, { size: 1 }, scene);
      m.position.set(i * 2, 0.5, 0);
    }
    const floating = MeshBuilder.CreateBox('prop_float', { size: 1 }, scene);
    floating.position.set(0, 1.0, 0); // bottom at +0.5 m
    const mid = MeshBuilder.CreateBox('prop_mid', { size: 1 }, scene);
    mid.position.set(8, 0.5, 0);
    mid.metadata = { felMidgroundFootprint: true };

    const h = mountPhase5ContactGround(scene, 'mobile');
    expect(h).not.toBeNull();
    expect(h?.laid).toBe(3);
    expect(contactPoolBodies(scene)).toBe(3);
    h?.dispose(); scene.dispose(); engine.dispose();
  });

  it('switch 1, desktop: builds at most one merged mesh named p5_prop_contacts; blocked modes add nothing', () => {
    setFeel('look.p5ContactGround', 1);
    const { engine, scene } = mkScene('volleyball', false);
    const p1 = MeshBuilder.CreateBox('venue_props_lamp_1', { size: 1 }, scene);
    p1.position.y = 0.5;
    const h = mountPhase5ContactGround(scene, 'desktop');
    expect(h?.mesh?.name).toBe('p5_prop_contacts');
    h?.dispose(); scene.dispose(); engine.dispose();

    for (const blocked of ['dunk', 'dunkduel', 'karate']) {
      const s2 = mkScene(blocked, true);
      const b = MeshBuilder.CreateBox('prop_test', { size: 1 }, s2.scene);
      b.position.y = 0.5;
      expect(mountPhase5ContactGround(s2.scene, 'mobile')).toBeNull();
      s2.scene.dispose(); s2.engine.dispose();
    }
  });
});
