import { describe, expect, it, afterEach } from 'vitest';
import { MeshBuilder, NullEngine, Scene, StandardMaterial } from '@babylonjs/core';
import { setFeelUser, setFeelSession, setFeelOverride, resetFeelForTests } from '@/lib/feel-panel/feel';
const setFeel = (id: string, v: number) => { setFeelUser(true); setFeelSession(null); setFeelOverride(id, v); };
const resetFeel = () => resetFeelForTests();
import {
  P5_BOARD_EDGE_COLOR,
  P5_BOARD_EDGE_INTENSITY,
  mountPhase5NightArena,
} from './phase5NightArena';

function mkScene(modeId: string): { engine: NullEngine; scene: Scene } {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  scene.metadata = { felModeId: modeId };
  return { engine, scene };
}

describe('#29 Night arena lighting (look.p5NightArena)', () => {
  afterEach(() => {
    resetFeel();
  });

  it('switch 0: creates no p5_night_pools or p5_board_edge', () => {
    const { engine, scene } = mkScene('onevone');
    MeshBuilder.CreateBox('flood_1', { size: 1 }, scene);
    expect(mountPhase5NightArena(scene, 'nightGame', 'desktop')).toBeNull();
    expect(scene.getMeshByName('p5_night_pools')).toBeNull();
    expect(scene.getMeshByName('p5_board_edge')).toBeNull();
    scene.dispose(); engine.dispose();
  });

  it('switch 1, night, allowed mode with two floods & hoop: builds one pools mesh + cyan edge strip', () => {
    setFeel('look.p5NightArena', 1);
    const { engine, scene } = mkScene('onevone');
    MeshBuilder.CreateBox('flood_left', { size: 1 }, scene).position.set(-4, 6, 0);
    MeshBuilder.CreateBox('flood_right', { size: 1 }, scene).position.set(4, 6, 0);
    const hoop = MeshBuilder.CreateBox('meshy_hoop_0_board', { width: 1.8, height: 1.1, depth: 0.1 }, scene);
    hoop.material = new StandardMaterial('hoop_mat', scene);

    const h = mountPhase5NightArena(scene, 'nightGame', 'desktop');
    expect(h?.poolsMesh?.name).toBe('p5_night_pools');
    expect(h?.poolCount).toBe(2);
    expect(h?.boardEdgeMesh?.name).toBe('p5_board_edge');
    expect((h?.boardEdgeMesh?.metadata as { edgeColor: string; edgeIntensity: number }).edgeColor).toBe(P5_BOARD_EDGE_COLOR);
    expect((h?.boardEdgeMesh?.metadata as { edgeColor: string; edgeIntensity: number }).edgeIntensity).toBe(P5_BOARD_EDGE_INTENSITY);
    h?.dispose(); scene.dispose(); engine.dispose();
  });

  it('switch 1: day mood and blocked modes (dunk, dunkduel, karate) add nothing', () => {
    setFeel('look.p5NightArena', 1);
    const sDay = mkScene('onevone');
    MeshBuilder.CreateBox('flood_1', { size: 1 }, sDay.scene);
    expect(mountPhase5NightArena(sDay.scene, 'daylight', 'desktop')).toBeNull();
    sDay.scene.dispose(); sDay.engine.dispose();

    for (const blocked of ['dunk', 'dunkduel', 'karate']) {
      const sb = mkScene(blocked);
      MeshBuilder.CreateBox('flood_1', { size: 1 }, sb.scene);
      expect(mountPhase5NightArena(sb.scene, 'nightGame', 'desktop')).toBeNull();
      sb.scene.dispose(); sb.engine.dispose();
    }
  });
});
