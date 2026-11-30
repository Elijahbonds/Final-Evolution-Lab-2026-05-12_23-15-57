// CAM-2 (2026-10-21, CAM-2K-HIGH-SPEC) — the possession flip: on a role change the camera ORBITS round the subject to behind the
// new offense, one way round, inside the bearing rate cap, with no jump in position. snapTo (the true reset) still cuts.
import { describe, expect, it } from 'vitest';
import { Frustum, NullEngine, Scene, TargetCamera, Vector3 } from '@babylonjs/core';
import { CameraDirector, FLIP_SEC, MAX_BEARING_RATE } from './CameraDirector';

// 1v1's own geometry (OneVOneMode: RIM, MY_SPAWN, CHECK_ME, CHECK_FOE)
const RIM = new Vector3(0, 3.05, -0.6);
const MY_SPAWN = new Vector3(0, 0, 5);
const CHECK_ME = new Vector3(0, 0, 7.2), CHECK_FOE = new Vector3(0, 0, 9.2);
/** The defense objective: 1.5 m past the rival toward the rim (OneVOneMode's `look`). */
function defenseLook(foe: Vector3): Vector3 {
  const past = RIM.subtract(foe); past.y = 0; past.normalize();
  return foe.add(past.scale(1.5));
}

function rig(fps = 60) {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  (engine as unknown as { getDeltaTime: () => number }).getDeltaTime = () => 1000 / fps;
  const cam = new TargetCamera('cam', new Vector3(0, 3, -8), scene);
  const dir = new CameraDirector(scene, cam, 'hoops');
  return { engine, scene, cam, dir, dt: 1 / fps, done: () => { scene.dispose(); engine.dispose(); } };
}

const bearing = (cam: Vector3, subject: Vector3): number => Math.atan2(cam.z - subject.z, cam.x - subject.x);
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
function inFrame(cam: TargetCamera, p: Vector3): boolean {
  const planes = Frustum.GetPlanes(cam.getTransformationMatrix(true));
  return Frustum.IsPointInFrustum(p, planes);
}

interface Trace { bearings: number[]; steps: number[]; heroIn: boolean[]; ballIn: boolean[]; frames: number; flipFrames: number }
/** Settle on `from` framing, then change role (teleport to `to`) and flip; record every frame until the orbit lands + 30. */
function run(opts: { fps?: number; from: [Vector3, Vector3]; to: [Vector3, Vector3]; ball: Vector3; useFlip?: boolean }): Trace & { landed: Vector3; subject: Vector3; flipped: boolean } {
  const r = rig(opts.fps);
  const [s0, o0] = opts.from, [s1, o1] = opts.to;
  const zero = Vector3.Zero();
  r.dir.snapTo(s0, o0);
  for (let i = 0; i < 120; i++) r.dir.update(s0, zero, o0);
  const flipped = opts.useFlip === false ? (r.dir.snapTo(s1, o1), false) : r.dir.flip(s1, o1);
  const t: Trace = { bearings: [bearing(r.cam.position, s1)], steps: [], heroIn: [], ballIn: [], frames: 0, flipFrames: 0 };
  let prev = r.cam.position.clone();
  const maxFrames = Math.ceil((FLIP_SEC * 3) / r.dt);
  for (let i = 0; i < maxFrames; i++) {
    r.dir.update(s1, zero, o1);
    t.frames++;
    if (r.dir.flipping) t.flipFrames = t.frames;
    t.bearings.push(bearing(r.cam.position, s1));
    t.steps.push(Vector3.Distance(prev, r.cam.position));
    prev = r.cam.position.clone();
    t.heroIn.push(inFrame(r.cam, s1.add(new Vector3(0, 1.0, 0))));
    t.ballIn.push(inFrame(r.cam, opts.ball));
    if (!r.dir.flipping && t.frames > t.flipFrames + 30) break;
  }
  const landed = r.cam.position.clone();
  r.done();
  return { ...t, landed, subject: s1, flipped };
}

const toDefense = () => ({ from: [MY_SPAWN, RIM] as [Vector3, Vector3], to: [CHECK_ME, defenseLook(CHECK_FOE)] as [Vector3, Vector3], ball: CHECK_FOE.add(new Vector3(0.3, 1.0, 0)) });
const toOffense = () => ({ from: [CHECK_ME, defenseLook(CHECK_FOE)] as [Vector3, Vector3], to: [MY_SPAWN, RIM] as [Vector3, Vector3], ball: MY_SPAWN.add(new Vector3(0.3, 1.0, 0)) });

describe('CAM-2 possession flip', () => {
  for (const [name, mk] of [['offense -> defense', toDefense], ['defense -> offense', toOffense]] as const) {
    describe(name, () => {
      const tr = run(mk());

      it('orbits (flip() takes it), and the orbit lands within FLIP_SEC', () => {
        expect(tr.flipped).toBe(true);
        expect(tr.flipFrames).toBeGreaterThan(0);
        expect(tr.flipFrames / 60).toBeLessThanOrEqual(FLIP_SEC + 1 / 60 + 1e-9);
      });

      it('the bearing turns one way only (monotone) and never faster than MAX_BEARING_RATE in a frame', () => {
        const d = tr.bearings.slice(1, tr.flipFrames + 1).map((b, i) => wrap(b - tr.bearings[i]));
        const sign = Math.sign(d.reduce((a, b) => a + b, 0));
        expect(sign).not.toBe(0);
        for (const x of d) {
          expect(x * sign).toBeGreaterThanOrEqual(-1e-6);
          expect(Math.abs(x)).toBeLessThanOrEqual(MAX_BEARING_RATE / 60 + 1e-6);
        }
        // and it really went round: most of a half-turn
        expect(Math.abs(d.reduce((a, b) => a + b, 0))).toBeGreaterThan(Math.PI * 0.8);
      });

      it('position is continuous — no frame jumps (a cut moves metres in one frame)', () => {
        const maxStep = Math.max(...tr.steps);
        expect(maxStep).toBeLessThan(0.45);   // measured 0.38 (offense -> defense); the follow lag alone stepped 0.71 on the first frame
      });

      it('the hero and the ball stay in frame on every frame of the transition', () => {
        expect(tr.heroIn.every(Boolean)).toBe(true);
        expect(tr.ballIn.every(Boolean)).toBe(true);
      });

      it('lands where snapTo would have cut to (behind the new offense)', () => {
        const cut = run({ ...mk(), useFlip: false });
        expect(Vector3.Distance(tr.landed, cut.landed)).toBeLessThan(0.25);
      });
    });
  }

  it('on defense the landed camera sits behind you, on the rim side, looking out at the handler', () => {
    const tr = run(toDefense());
    expect(tr.landed.z).toBeLessThan(CHECK_ME.z);
  });

  it('holds the rate cap at 30 fps too', () => {
    const tr = run({ ...toDefense(), fps: 30 });
    const d = tr.bearings.slice(1, tr.flipFrames + 1).map((b, i) => wrap(b - tr.bearings[i]));
    for (const x of d) expect(Math.abs(x)).toBeLessThanOrEqual(MAX_BEARING_RATE / 30 + 1e-6);
    expect(tr.flipFrames / 30).toBeLessThanOrEqual(FLIP_SEC + 1 / 30 + 1e-9);
  });

  it('a snap (true reset) mid-orbit ends the orbit and cuts', () => {
    const r = rig();
    r.dir.snapTo(MY_SPAWN, RIM);
    for (let i = 0; i < 60; i++) r.dir.update(MY_SPAWN, Vector3.Zero(), RIM);
    expect(r.dir.flip(CHECK_ME, defenseLook(CHECK_FOE))).toBe(true);
    for (let i = 0; i < 10; i++) r.dir.update(CHECK_ME, Vector3.Zero(), defenseLook(CHECK_FOE));
    expect(r.dir.flipping).toBe(true);
    r.dir.snapTo(MY_SPAWN, RIM);
    expect(r.dir.flipping).toBe(false);
    r.done();
  });

  it('with no seat to orbit from (camera on top of the subject) flip() falls back to the cut', () => {
    const r = rig();
    r.dir.snapTo(MY_SPAWN, RIM);
    const onTop = r.cam.position.clone(); onTop.y = 0;
    expect(r.dir.flip(onTop, RIM)).toBe(false);
    expect(r.dir.flipping).toBe(false);
    r.done();
  });
});
