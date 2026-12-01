// CAM-4 (2026-10-22, CAM-2K-HIGH-SPEC) — a hoops dunk keeps one framing from takeoff to feet-down: the rim, the ball and the
// dunker's hands stay in frame on all three aspects, the camera does not orbit round the dunker, and a possession flip asked
// in the air waits for feet-down. Framing only — the flight below is the modes' own (driveDunkPos / driveDunkY), untouched.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Frustum, NullEngine, Scene, TargetCamera, Vector3 } from '@babylonjs/core';
import { CameraDirector, FLIP_SEC } from './CameraDirector';
import { DRIVE_DUNK, driveDunkY } from './Biomech';
import { driveDunkPos } from './DriveFlight';

// 1v1's own geometry (OneVOneMode: RIM; the landing is the modes' `RIM.z + DRIVE_DUNK.landAheadZ`)
const RIM = new Vector3(0, 3.05, -0.6);
const LANDING = { x: RIM.x, z: RIM.z + DRIVE_DUNK.landAheadZ };
const ASPECTS: [number, number][] = [[1280, 800], [390, 844], [844, 390]];
const FPS = 60;

function rig(preset: 'hoops' | 'team', w = 1280, h = 800) {
  const engine = new NullEngine({ renderWidth: w, renderHeight: h, textureSize: 256, deterministicLockstep: false, lockstepMaxSteps: 1 });
  const scene = new Scene(engine);
  (engine as unknown as { getDeltaTime: () => number }).getDeltaTime = () => 1000 / FPS;
  const cam = new TargetCamera('cam', new Vector3(0, 3, -8), scene);
  scene.activeCamera = cam;
  const dir = new CameraDirector(scene, cam, preset);
  return { cam, dir, done: () => { scene.dispose(); engine.dispose(); } };
}
function inFrame(cam: TargetCamera, p: Vector3): boolean {
  return Frustum.IsPointInFrustum(p, Frustum.GetPlanes(cam.getTransformationMatrix(true)));
}
const bearing = (cam: Vector3, s: Vector3): number => Math.atan2(cam.z - s.z, cam.x - s.x);
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/** A takeoff `dist` m from the rim, `deg` off the rim's centre line (+x side), driven in at `speed` m/s. */
function takeoff(dist: number, deg: number, speed: number) {
  const a = (deg * Math.PI) / 180;
  const from = new Vector3(RIM.x + Math.sin(a) * dist, 0, RIM.z + Math.cos(a) * dist);
  const vel = new Vector3(-Math.sin(a) * speed, 0, -Math.cos(a) * speed);
  return { from, vel };
}
/** The dunker's root at flight k (the modes' path; the hand shift ramped to its 0.5 m cap, the farthest it carries the body). */
function rootAt(from: Vector3, k: number): Vector3 {
  const shift = 0.5 * Math.min(1, Math.max(0, (k - 0.25) / 0.3));
  const p = driveDunkPos(from, RIM, LANDING, k, DRIVE_DUNK.resolveK, shift);
  return new Vector3(p.x, driveDunkY(k), p.z);
}
/** What must read from takeoff to rim contact: the ring (centre and both sides), the ball on its way from the chest to the
 *  iron, and the two hands either side of it — plus the dunker's head and feet. Headless proxies, not the rig's bones. */
function mustRead(root: Vector3, k: number): Vector3[] {
  const u = Math.min(1, k / DRIVE_DUNK.resolveK);
  const ball = Vector3.Lerp(root.add(new Vector3(0, 1.3, 0)), RIM.add(new Vector3(0, 0.15, 0)), u * u);
  const toRim = RIM.subtract(root); toRim.y = 0;
  if (toRim.lengthSquared() < 1e-4) toRim.set(0, 0, -1);
  toRim.normalize();
  const side = new Vector3(-toRim.z, 0, toRim.x).scale(0.3);
  return [RIM, RIM.add(new Vector3(0.23, 0, 0)), RIM.add(new Vector3(-0.23, 0, 0)), ball, ball.add(side), ball.subtract(side), root.add(new Vector3(0, 1.85, 0)), root];
}

/** Drive in for a second, take off (holdAir), fly the whole flight; `onAir` runs before each air frame's update. */
function dunk(preset: 'hoops' | 'team', w: number, h: number, dist: number, deg: number, speed: number, onAir?: (r: ReturnType<typeof rig>, f: number) => void) {
  const r = rig(preset, w, h);
  const { from, vel } = takeoff(dist, deg, speed);
  const start = from.subtract(vel.scale(1));
  r.dir.snapTo(start, RIM);
  for (let i = 0; i < FPS; i++) r.dir.update(Vector3.Lerp(start, from, i / (FPS - 1)), vel, RIM);
  r.dir.holdAir(true);
  const frames = Math.ceil(DRIVE_DUNK.flightMs / (1000 / FPS));
  const b0 = bearing(r.cam.position, from);
  let missed = 0, samples = 0, swing = 0, flippedInAir = false;
  for (let f = 1; f <= frames; f++) {
    const k = f / frames;
    const root = rootAt(from, k);
    onAir?.(r, f);
    r.dir.update(root, vel, RIM);
    if (r.dir.flipping) flippedInAir = true;
    swing = Math.max(swing, Math.abs(wrap(bearing(r.cam.position, root) - b0)));
    if (k <= DRIVE_DUNK.resolveK + 1e-9) {
      samples++;
      if (!mustRead(root, k).every((p) => inFrame(r.cam, p))) missed++;
    }
  }
  return { r, missed, samples, swingDeg: (swing * 180) / Math.PI, flippedInAir, landedAt: rootAt(from, 1) };
}

describe('CAM-4 dunk air hold', () => {
  for (const preset of ['hoops', 'team'] as const) {
    for (const [w, h] of ASPECTS) {
      it(`${preset} ${w}x${h}: rim, ball and hands in frame on every frame from takeoff to rim contact; the camera does not orbit round the dunker`, () => {
        let missed = 0, samples = 0, worstSwing = 0;
        for (const dist of [1.0, 1.8, 2.8]) for (const deg of [0, 30, 60, 85, -60]) for (const speed of [0, 6]) {
          const d = dunk(preset, w, h, dist, deg, speed);
          missed += d.missed; samples += d.samples; worstSwing = Math.max(worstSwing, d.swingDeg);
          expect(d.r.dir.airHeld).toBe(true);
          d.r.done();
        }
        expect(samples).toBeGreaterThan(0);
        expect(missed).toBe(0);
        // measured 2° (the dunker's own drift across a lagging camera); without the hold the same flights turned it 35–41°
        expect(worstSwing).toBeLessThan(5);
      });
    }
  }

  it('without the hold the same off-line flight does orbit (the control the hold is measured against)', () => {
    const r = rig('hoops');
    const { from, vel } = takeoff(1.8, 60, 6);
    r.dir.snapTo(from, RIM);
    for (let i = 0; i < FPS; i++) r.dir.update(from, vel, RIM);
    const b0 = bearing(r.cam.position, from);
    let swing = 0;
    const frames = Math.ceil(DRIVE_DUNK.flightMs / (1000 / FPS));
    for (let f = 1; f <= frames; f++) { const root = rootAt(from, f / frames); r.dir.update(root, vel, RIM); swing = Math.max(swing, Math.abs(wrap(bearing(r.cam.position, root) - b0))); }
    expect((swing * 180) / Math.PI).toBeGreaterThan(20);
    r.done();
  });

  it('a flip asked in the air does not run in the air; it starts at feet-down and lands', () => {
    const d = dunk('hoops', 1280, 800, 1.8, 30, 6, (r, f) => { if (f === 3) expect(r.dir.flip(Vector3.Zero(), RIM)).toBe(true); });
    expect(d.flippedInAir).toBe(false);
    expect(d.r.dir.flipPending).toBe(true);
    expect(d.swingDeg).toBeLessThan(5);
    // feet-down: the role changed, so the new framing looks the other way (the defense look past the rival)
    d.r.dir.holdAir(false);
    const foe = new Vector3(0, 0, 7.2);
    d.r.dir.update(d.landedAt, Vector3.Zero(), foe);
    expect(d.r.dir.flipPending).toBe(false);
    expect(d.r.dir.flipping).toBe(true);
    let frames = 0;
    while (d.r.dir.flipping && frames < FLIP_SEC * 3 * FPS) { d.r.dir.update(d.landedAt, Vector3.Zero(), foe); frames++; }
    expect(d.r.dir.flipping).toBe(false);
    expect(frames / FPS).toBeLessThanOrEqual(FLIP_SEC * 2 + 1e-9);
    d.r.done();
  });

  it('an orbit already running at takeoff pauses in the air and resumes at feet-down', () => {
    const r = rig('hoops');
    const me = new Vector3(0, 0, 3);
    r.dir.snapTo(me, new Vector3(0, 0, 9));
    for (let i = 0; i < FPS; i++) r.dir.update(me, Vector3.Zero(), new Vector3(0, 0, 9));
    expect(r.dir.flip(me, RIM)).toBe(true);
    for (let i = 0; i < 20; i++) r.dir.update(me, Vector3.Zero(), RIM);
    expect(r.dir.flipping).toBe(true);
    r.dir.holdAir(true);
    const b0 = bearing(r.cam.position, me);
    for (let i = 0; i < 40; i++) r.dir.update(me, Vector3.Zero(), RIM);
    expect(Math.abs(wrap(bearing(r.cam.position, me) - b0))).toBeLessThan(1e-6);
    expect(r.dir.flipping).toBe(true);
    r.dir.holdAir(false);
    let frames = 0;
    while (r.dir.flipping && frames < FLIP_SEC * 3 * FPS) { r.dir.update(me, Vector3.Zero(), RIM); frames++; }
    expect(r.dir.flipping).toBe(false);
    expect(Math.abs(wrap(bearing(r.cam.position, me) - b0))).toBeGreaterThan(0.2);
    r.done();
  });

  it('a cut (snapTo) in the air drops a flip waiting for feet-down', () => {
    const r = rig('hoops');
    const me = new Vector3(0, 0, 2);
    r.dir.snapTo(me, RIM);
    r.dir.holdAir(true);
    r.dir.flip(me, RIM);
    expect(r.dir.flipPending).toBe(true);
    r.dir.snapTo(me, RIM);
    expect(r.dir.flipPending).toBe(false);
    r.dir.holdAir(false);
    r.dir.update(me, Vector3.Zero(), RIM);
    expect(r.dir.flipping).toBe(false);
    r.done();
  });
});

describe('CAM-4 wiring', () => {
  const src = (f: string) => readFileSync(join(__dirname, '..', 'modes', f), 'utf8');
  for (const [file, fn] of [['OneVOneMode.ts', 'function startDunk('], ['ThreeVThreeMode.ts', 'function startDunk(']] as const) {
    it(`${file}: the hero's dunk holds the air framing from takeoff and lets it go at feet-down`, () => {
      const s = src(file);
      const body = s.slice(s.indexOf(fn));
      const on = body.indexOf('ctx.camDirector.holdAir(true)');
      const tick = body.indexOf('meFlightTick = (realMs');
      const feetDown = body.indexOf('meFlightTick = null;');
      const off = body.indexOf('ctx.camDirector.holdAir(false)');
      expect(on).toBeGreaterThan(0);
      expect(on).toBeLessThan(tick);           // held before the flight's first frame
      expect(off).toBeGreaterThan(feetDown);   // released at feet-down
      expect(off - feetDown).toBeLessThan(400);
    });
  }
  it('the solo Dunk contest keeps its cinematic contest camera (PM call O3) and takes no air hold', () => {
    const s = src('DunkMode.ts');
    expect(s).toMatch(/camPreset:\s*'contest'/);
    expect(s).not.toMatch(/holdAir\(/);
  });
});
