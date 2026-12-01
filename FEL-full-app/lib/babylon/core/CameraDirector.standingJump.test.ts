// lane/venice-arrival (owner 2026-12-01: arriving at Venice "loses the player on arrival"). The follow camera took its bearing from the
// subject's velocity once the speed passed FOLLOW_VEL_MIN, and flattened it afterwards. A jump on the spot has all of its speed in y: the
// flattened bearing is (0, 0, 0), the camera's wanted seat is straight above the player, the follow eases the eye in toward it, and the
// pitch cap then drags it down to the chest. Measured on the phone rig (improve-audit r1 / r2, 2 of 2 Venice arrivals): FrameGuard found
// the eye 0.03 m and 0.69 m from the player's chest, hero mid-jump at the spawn. The bearing now comes from the GROUND speed.
import { describe, expect, it, vi } from 'vitest';
import { NullEngine, Scene, TargetCamera, Vector3 } from '@babylonjs/core';

const knobs = new Map<string, number>();
vi.mock('../../feel-panel/feel', () => ({ feel: (id: string, def: number) => knobs.get(id) ?? def }));
import { CameraDirector } from './CameraDirector';

type Run = { minFlat: number; minDist: number; endFlat: number; yawSwingDeg: number };

/** A player standing at `at`, the camera snapped behind them; then `frames` of the given velocity (a jump: up, then down), then standing. */
function jump(vel: (i: number) => Vector3, opts: { frames?: number; fps?: number } = {}): Run {
  const fps = opts.fps ?? 60, frames = opts.frames ?? Math.round(0.7 * fps);
  const engine = new NullEngine();
  const scene = new Scene(engine);
  (engine as unknown as { getDeltaTime: () => number }).getDeltaTime = () => 1000 / fps;
  const cam = new TargetCamera('cam', new Vector3(0, 3, -8), scene);
  const dir = new CameraDirector(scene, cam, 'runner');
  const at = new Vector3(12, 0, -20);
  dir.snapTo(at.clone(), new Vector3(-44, 0, -69));   // Venice's cold start: behind the player, looking at the courts
  const yaw0 = Math.atan2(cam.position.x - at.x, cam.position.z - at.z);
  let minFlat = Infinity, minDist = Infinity, swing = 0;
  const p = at.clone();
  for (let i = 0; i < frames + Math.round(0.5 * fps); i++) {
    const v = i < frames ? vel(i) : Vector3.Zero();
    p.y = i < frames ? Math.max(0, p.y + v.y / fps) : 0;
    p.x += v.x / fps; p.z += v.z / fps;
    dir.update(p.clone(), v, null);
    const flat = Math.hypot(cam.position.x - p.x, cam.position.z - p.z);
    minFlat = Math.min(minFlat, flat);
    minDist = Math.min(minDist, Vector3.Distance(cam.position, p.add(new Vector3(0, 1.2, 0))));
    const yaw = Math.atan2(cam.position.x - p.x, cam.position.z - p.z);
    swing = Math.max(swing, Math.abs(Math.atan2(Math.sin(yaw - yaw0), Math.cos(yaw - yaw0))));
  }
  const endFlat = Math.hypot(cam.position.x - p.x, cam.position.z - p.z);
  scene.dispose(); engine.dispose();
  return { minFlat, minDist, endFlat, yawSwingDeg: (swing * 180) / Math.PI };
}

/** A standing jump: 5 m/s up, gravity down, no ground speed at all. */
const standing = (fps = 60) => (i: number) => new Vector3(0, 5 - (14 * i) / fps, 0);

describe('CameraDirector: a jump on the spot keeps the camera where it was (camera.flatFollowBearing)', () => {
  it('today (knob 0): the eye dives into the player — the bug', () => {
    knobs.set('camera.flatFollowBearing', 0);
    const r = jump(standing());
    knobs.clear();
    expect(r.minDist).toBeLessThan(1.5);     // the eye within a metre and a half of the chest: the player fills or leaves the frame
  });
  it('fixed (the default): the camera holds its seat behind the player through the jump, at 60 and at 4 frames a second', () => {
    for (const fps of [60, 4]) {
      const r = jump(standing(fps), { fps });
      expect(r.minFlat).toBeGreaterThan(6.5);   // the runner preset's 7.5 m, less the lag's ease
      expect(r.minDist).toBeGreaterThan(6);
      expect(r.yawSwingDeg).toBeLessThan(1);
    }
  });
  it('a jump with ground speed (a running jump) is unchanged: the bearing still follows the run', () => {
    const run = (i: number) => new Vector3(4, 5 - (14 * i) / 60, 0);
    knobs.set('camera.flatFollowBearing', 0);
    const before = jump(run);
    knobs.clear();
    const after = jump(run);
    expect(after.minFlat).toBeCloseTo(before.minFlat, 6);
    expect(after.yawSwingDeg).toBeCloseTo(before.yawSwingDeg, 6);
    expect(after.endFlat).toBeCloseTo(before.endFlat, 6);
  });
  it('walking on flat ground (no vertical speed) is unchanged', () => {
    const walk = () => new Vector3(0, 0, 3);
    knobs.set('camera.flatFollowBearing', 0);
    const before = jump(walk);
    knobs.clear();
    const after = jump(walk);
    expect(after.minFlat).toBeCloseTo(before.minFlat, 6);
    expect(after.yawSwingDeg).toBeCloseTo(before.yawSwingDeg, 6);
  });
});
