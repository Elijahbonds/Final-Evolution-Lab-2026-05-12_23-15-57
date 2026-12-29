import { describe, expect, it, afterEach } from 'vitest';
import { NullEngine, PBRMaterial, Scene, Texture } from '@babylonjs/core';
import { setFeelUser, setFeelSession, setFeelOverride, resetFeelForTests } from '@/lib/feel-panel/feel';
const setFeel = (id: string, v: number) => { setFeelUser(true); setFeelSession(null); setFeelOverride(id, v); };
const resetFeel = () => resetFeelForTests();
import {
  DOJO_PLANK_WIDTH_M,
  bboxOverlapRatio,
  mountPhase5CourtSurfaces,
  p5CourtSurfacesOn,
  paintPhase5DojoFloor,
  planPhase5GraffitiStrokes,
} from './phase5CourtSurfaces';

describe('#28 Court and floor materials (look.p5CourtSurfaces)', () => {
  afterEach(() => {
    resetFeel();
  });

  it('switch 0: off for all modes; switch 1 blocks dunk, dunkduel, karate', () => {
    expect(p5CourtSurfacesOn('volleyball')).toBe(false);
    setFeel('look.p5CourtSurfaces', 1);
    expect(p5CourtSurfacesOn('volleyball')).toBe(true);
    for (const b of ['dunk', 'dunkduel', 'karate']) {
      expect(p5CourtSurfacesOn(b), b).toBe(false);
    }
  });

  it('switch 1: dojo floor plank width maps to 0.12 m +- 0.01 with zero dot pattern calls', () => {
    const calls: string[] = [];
    const ctx = {
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      fillRect: () => calls.push('fillRect'),
      strokeRect: () => calls.push('strokeRect'),
      arc: () => calls.push('arc'),
    } as unknown as CanvasRenderingContext2D;
    const res = paintPhase5DojoFloor(ctx, 512, 512, 12, 12);
    expect(Math.abs(res.plankWidthM - DOJO_PLANK_WIDTH_M)).toBeLessThanOrEqual(0.01);
    expect(calls.includes('arc')).toBe(false);
  });

  it('switch 1: graffiti strokes are deterministic and overlap <= 20%', () => {
    const a = planPhase5GraffitiStrokes(512, 256, 1207);
    const b = planPhase5GraffitiStrokes(512, 256, 1207);
    expect(a).toEqual(b);
    for (let i = 0; i < a.length; i++) {
      for (let j = i + 1; j < a.length; j++) {
        expect(bboxOverlapRatio(a[i].bbox, a[j].bbox)).toBeLessThanOrEqual(0.2);
      }
    }
  });

  it('switch 1: skips materials that already have a bump texture', () => {
    setFeel('look.p5CourtSurfaces', 1);
    const engine = new NullEngine();
    const scene = new Scene(engine);
    scene.metadata = { felModeId: 'volleyball' };
    const plain = new PBRMaterial('asphalt_floor', scene);
    plain.roughness = 0.5;
    const bumped = new PBRMaterial('asphalt_bumped', scene);
    bumped.roughness = 0.5;
    bumped.bumpTexture = new Texture('data:,', scene);
    const h = mountPhase5CourtSurfaces(scene, 'desktop');
    expect(plain.roughness).toBeCloseTo(0.88, 3);
    expect(bumped.roughness).toBeCloseTo(0.5, 3);
    h?.dispose(); scene.dispose(); engine.dispose();
  });
});
