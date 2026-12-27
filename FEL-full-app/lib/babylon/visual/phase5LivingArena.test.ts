import { describe, expect, it, afterEach } from 'vitest';
import { NullEngine, Scene } from '@babylonjs/core';
import { setFeelUser, setFeelSession, setFeelOverride, resetFeelForTests } from '@/lib/feel-panel/feel';
const setFeel = (id: string, v: number) => { setFeelUser(true); setFeelSession(null); setFeelOverride(id, v); };
const resetFeel = () => resetFeelForTests();
import { mountPhase5LivingArena } from './phase5LivingArena';

function mkScene(modeId: string): { engine: NullEngine; scene: Scene } {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  scene.metadata = { felModeId: modeId };
  return { engine, scene };
}

describe('#30 Living arenas (venue.p5LivingArena)', () => {
  afterEach(() => {
    resetFeel();
  });

  it('switch 0: none of p5_benches, p5_fence, p5_signs exists', () => {
    const { engine, scene } = mkScene('onevone');
    expect(mountPhase5LivingArena(scene, 'desktop', { location: 'blossom' })).toBeNull();
    expect(scene.getMeshByName('p5_benches')).toBeNull();
    expect(scene.getMeshByName('p5_fence')).toBeNull();
    expect(scene.getMeshByName('p5_signs')).toBeNull();
    scene.dispose(); engine.dispose();
  });

  it('switch 1, 1v1 at Blossom: builds benches, fence, signs; crowd 36 desktop / 16 mobile; zero seats in camera line; strict palette', () => {
    setFeel('venue.p5LivingArena', 1);
    const sDesk = mkScene('onevone');
    const hd = mountPhase5LivingArena(sDesk.scene, 'desktop', { location: 'blossom', cameraZ: 16 });
    expect(hd?.benches.name).toBe('p5_benches');
    expect(hd?.fence.name).toBe('p5_fence');
    expect(hd?.signs.name).toBe('p5_signs');
    expect(hd?.crowdSeats.length).toBe(36);
    for (const seat of hd?.crowdSeats ?? []) {
      expect(seat.z).toBeLessThan(12);
    }
    expect(hd?.signPalette).toEqual(['#FFD700', '#00E5FF', '#1d2430']);
    hd?.dispose(); sDesk.scene.dispose(); sDesk.engine.dispose();

    const sMob = mkScene('onevone');
    const hm = mountPhase5LivingArena(sMob.scene, 'mobile', { location: 'blossom' });
    expect(hm?.crowdSeats.length).toBe(16);
    hm?.dispose(); sMob.scene.dispose(); sMob.engine.dispose();
  });

  it('switch 1: blocked modes (dunk, dunkduel, karate) and Venice location add nothing', () => {
    setFeel('venue.p5LivingArena', 1);
    for (const b of ['dunk', 'dunkduel', 'karate']) {
      const sb = mkScene(b);
      expect(mountPhase5LivingArena(sb.scene, 'desktop')).toBeNull();
      sb.scene.dispose(); sb.engine.dispose();
    }
    const sv = mkScene('onevone');
    expect(mountPhase5LivingArena(sv.scene, 'desktop', { location: 'venice' })).toBeNull();
    sv.scene.dispose(); sv.engine.dispose();
  });
});
