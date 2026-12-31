// lane/travel: turn right round on an upright phone and you stay in the picture. The look-ahead pointed sideways while the camera was still
// swinging, and put the player past the edge (the film: 24 degrees off centre, the edge at about 11).
import { describe, expect, it, vi } from 'vitest';
import { NullEngine, Scene, TargetCamera, Vector3 } from '@babylonjs/core';

vi.mock('../../feel-panel/feel', () => ({ feel: (_id: string, def: number) => def }));
import { CameraDirector, OPEN_WORLD_IN_VIEW } from './CameraDirector';

/** Run one way, then the other. The furthest the player stood from the middle, in half-widths of the picture (1 = the edge), and where the camera ended. */
function turnBack(keep: number, w = 390, h = 844) {
  const engine = new NullEngine({ renderWidth: w, renderHeight: h, textureSize: 512, deterministicLockstep: false, lockstepMaxSteps: 1 }), scene = new Scene(engine);
  (engine as unknown as { getDeltaTime: () => number }).getDeltaTime = () => 1000 / 60;
  const cam = new TargetCamera('cam', new Vector3(0, 3, -7), scene), dir = new CameraDirector(scene, cam, 'runner');
  dir.keepInView = keep;
  const pos = new Vector3(0, 0, 0); let vz = 9, most = 0;
  dir.snapTo(pos, new Vector3(0, 0, 10));
  for (let i = 0; i < 420; i++) {
    if (i >= 180) vz = Math.max(-9, vz - 0.5);
    pos.z += vz / 60;
    dir.update(pos, new Vector3(i >= 180 ? 0.02 : 0, 0, vz), null);
    const a = cam.rotation.y, b = Math.atan2(pos.x - cam.position.x, pos.z - cam.position.z);
    const off = Math.abs(Math.tan(Math.atan2(Math.sin(a - b), Math.cos(a - b)))), half = Math.tan(cam.fov / 2) * (w / h);
    if (i > 60) most = Math.max(most, off / half);
  }
  const end = cam.position.subtract(pos); scene.dispose(); engine.dispose();
  return { most, end };
}

describe('the open world keeps you in the picture', () => {
  it('upright phone: off the edge before, inside it now', () => {
    expect(turnBack(0).most).toBeGreaterThan(1);
    expect(turnBack(OPEN_WORLD_IN_VIEW).most).toBeLessThan(0.7);
  });
  it('the camera ends behind you exactly as it did', () => {
    const a = turnBack(0).end, b = turnBack(OPEN_WORLD_IN_VIEW).end;
    expect(Vector3.Distance(a, b)).toBeLessThan(0.05);
  });
});
