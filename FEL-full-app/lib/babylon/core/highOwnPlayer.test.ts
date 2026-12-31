// lane/switch-on-2 (coordinator, 2026-12-30, on the owner's film): in 1v1's view from behind the play (hoops.cam2kHigh) the own player,
// and the ball while he has it, stay WHOLE in the picture at every spot of the half court, and on defence his head and shoulders show
// over the ball handler. A grid of spots, not one bout; then runs at a sprint through the real director.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ArcRotateCamera, NullEngine, Scene, Vector3 } from '@babylonjs/core';

const knobs = new Map<string, number>();
vi.mock('../../feel-panel/feel', () => ({ feel: (id: string, def: number) => (knobs.has(id) ? knobs.get(id)! : def) }));
import { halfWidth, highCamParams, highGuard, highPose, highWant, project, HIGH_OWN_BALL_M, HIGH_OWN_EDGE, HIGH_OWN_REACH_M, type CourtFrame, type HighCamParams, type HighFrame, type P3 } from './HighSidelineCam';
import { CameraDirector } from './CameraDirector';

const COURT: CourtFrame = { rimX: 0, rimZ: -0.6, axisX: 0, axisZ: 1, side: 1 };   // OneVOneMode's ONEVONE_CAM_COURT
const RIM: P3 = { x: 0, y: 3.05, z: -0.6 }, RIM_V = new Vector3(0, 3.05, -0.6);
const FOV = 0.9;
const SCREENS = [['a phone held upright', 390, 844], ['a phone on its side', 844, 390], ['a computer', 1280, 720]] as const;
type V2 = { x: number; z: number };
const me2 = (m: V2, r = true): P3[] => [0, 1.9].map((y) => ({ x: m.x, y, z: m.z, ...(r ? { r: HIGH_OWN_REACH_M } : {}) }));
const foe2 = (f: V2): P3[] => [{ x: f.x, y: 0, z: f.z }, { x: f.x, y: 1.9, z: f.z }];
/** What OneVOneMode.highFrame hands over (its shape is pinned below from the file itself). */
const frameOf = (me: V2, foe: V2, ball: P3 | null, guard: boolean): HighFrame => ({
  play: { x: (me.x + foe.x) / 2, z: (me.z + foe.z) / 2 }, must: [...me2(me), ...(ball ? [ball] : []), ...foe2(foe), RIM], own: ball ? 3 : 2, guard,
});
/** Every 0.5 m of the half court: sideline to sideline, the baseline to well past the arc. */
const SPOTS: V2[] = []; for (let x = -7; x <= 7.001; x += 0.5) for (let z = -1; z <= 9.001; z += 0.5) SPOTS.push({ x, z });
/** The worst share of the half picture used by the sides (1 = the edge) and whether head and feet are inside it. */
function whole(pose: { eye: P3; target: P3 }, fov: number, aspect: number, pts: readonly P3[]): { side: number; up: boolean } {
  let side = 0, up = true;
  for (const q of pts) { const s = project(pose, fov, aspect, q); side = Math.max(side, Math.abs(s.x) + (q.r ?? 0) / halfWidth(pose, fov, aspect, q)); up &&= s.ahead && s.y < 0.98 && s.y > -0.98; }
  return { side, up };
}
/** The rival 1.1 m from the own player, on the side of the rim (guarding him) or out from it (with the ball, guarded). */
const near = (m: V2, out: boolean, turn = 0): V2 => { const a = Math.atan2(m.x - RIM.x, m.z - RIM.z) + turn, s = out ? 1.1 : -1.1; return { x: m.x + Math.sin(a) * s, z: m.z + Math.cos(a) * s }; };

afterEach(() => knobs.clear());

describe('the own player and his ball stay whole in the picture, at every spot of the half court', () => {
  for (const [name, w, h] of SCREENS) {
    const a = w / h;
    it(`${name}: with the ball, 609 spots, the rival in three places, the ball on either side of him`, () => {
      const p = highCamParams(a); let worst = 0, bad = 0;
      for (const m of SPOTS) for (const turn of [0, 1.2, -1.2]) for (const hand of [-0.56, 0.56]) {
        const f = frameOf(m, near(m, false, turn), { x: m.x + hand, y: 1, z: m.z, r: HIGH_OWN_BALL_M }, false);
        const o = highWant(COURT, p, f.play, f.must, FOV, a), r = whole(highPose(COURT, p, o), FOV * (o.zoom ?? 1), a, f.must.slice(0, 3));
        worst = Math.max(worst, r.side); if (r.side > 1 - HIGH_OWN_EDGE + 1e-6 || !r.up) bad++;
      }
      expect({ bad, clear: worst <= 1 - HIGH_OWN_EDGE + 1e-6 }).toEqual({ bad: 0, clear: true });
    });
    it(`${name}: on defence, the same spots`, () => {
      const p = highGuard(highCamParams(a), a, 1); let bad = 0;
      for (const m of SPOTS) for (const turn of [0, 0.8, -0.8]) {
        const f = frameOf(m, near(m, true, turn), null, true), o = highWant(COURT, p, f.play, f.must, FOV, a), r = whole(highPose(COURT, p, o), FOV * (o.zoom ?? 1), a, f.must.slice(0, 2));
        if (r.side > 1 - HIGH_OWN_EDGE + 1e-6 || !r.up) bad++;
      }
      expect(bad).toBe(0);
    });
  }
  it('CONTROL: without his reach in the list (the build the film showed) an upright phone cuts him at some of these spots', () => {
    const a = 390 / 844, p = highCamParams(a); let cut = 0;
    for (const m of SPOTS) {
      const foe = near(m, false), o = highWant(COURT, p, { x: (m.x + foe.x) / 2, z: (m.z + foe.z) / 2 }, [...me2(m, false), ...foe2(foe), RIM], FOV, a);
      if (whole(highPose(COURT, p, o), FOV * (o.zoom ?? 1), a, me2(m)).side > 1) cut++;
    }
    expect(cut).toBeGreaterThan(20);
  });
});

/** How many of the guarding spots show his head and shoulders over the handler, or beside him. The handler: 0.5 m wide, 1.9 m tall; the
 *  own player crouched: shoulders at 1.3 m, 0.4 m across (assumption, from the guard stance's own height). */
function shown(p: HighCamParams, a: number): { share: number; size: number } {
  let ok = 0, n = 0, size = 0;
  for (const m of SPOTS) {
    if (Math.hypot(m.x, m.z + 0.6) < 1.5 || Math.hypot(m.x, m.z + 0.6) > 8) continue;
    const foe = near(m, true), f = frameOf(m, foe, null, true), o = highWant(COURT, p, f.play, f.must, FOV, a), pose = highPose(COURT, p, o), fov = FOV * (o.zoom ?? 1);
    const top = project(pose, fov, a, { x: foe.x, y: 1.9, z: foe.z }), sh = project(pose, fov, a, { x: m.x, y: 1.3, z: m.z });
    const beside = Math.abs(sh.x - top.x) > 0.45 / halfWidth(pose, fov, a, { x: m.x, y: 1.3, z: m.z });
    n++; if (sh.y >= top.y || beside) ok++;
    size += project(pose, fov, a, { x: m.x, y: 1.9, z: m.z }).y - project(pose, fov, a, { x: m.x, y: 0, z: m.z }).y;
  }
  return { share: ok / n, size: size / n / 2 };
}
describe('on defence the own player shows over the ball handler', () => {
  for (const [name, w, h] of SCREENS) it(`${name}: his head and shoulders show at (nearly) every spot; from the height with the ball they do not`, () => {
    const a = w / h, p = highCamParams(a), up = shown(highGuard(p, a, 1), a), low = shown(p, a);
    console.info(`${name}: shown ${(low.share * 100).toFixed(0)} % -> ${(up.share * 100).toFixed(0)} %, his height on the screen ${(low.size * 100).toFixed(1)} % -> ${(up.size * 100).toFixed(1)} %`);
    expect(up.share).toBeGreaterThan(0.97); expect(low.share).toBeLessThan(up.share);
  });
  it('the eye goes up smoothly when the ball changes hands, never turns across the floor, and comes down again', () => {
    const { scene, engine, cam, dir } = rig(390, 844); const me = { x: 0, z: 4 }; let guard = false;
    dir.setHighView({ court: COURT, on: () => true, frame: () => frameOf(me, near(me, guard), null, guard) });
    dir.snapTo(new Vector3(0, 0, 4), RIM_V); const y0 = cam.position.y, bearing = () => { const d = cam.getTarget().subtract(cam.position); return Math.atan2(d.x, d.z); }, b0 = bearing();
    let step = 0, prev = y0; const run = (n: number) => { for (let i = 0; i < n; i++) { dir.update(new Vector3(0, 0, 4), Vector3.Zero(), RIM_V); step = Math.max(step, Math.abs(cam.position.y - prev)); prev = cam.position.y; expect(bearing()).toBeCloseTo(b0, 6); } };
    guard = true; run(150); expect(cam.position.y).toBeGreaterThan(y0 + 2);
    guard = false; run(200); expect(cam.position.y).toBeCloseTo(y0, 0);
    expect(step).toBeLessThan(0.16);   // m a frame at 60 a second
    scene.dispose(); engine.dispose();
  });
});

function rig(w: number, h: number) {
  const engine = new NullEngine({ renderWidth: w, renderHeight: h, textureSize: 512, deterministicLockstep: false, lockstepMaxSteps: 4 });
  const scene = new Scene(engine); (engine as unknown as { getDeltaTime: () => number }).getDeltaTime = () => 1000 / 60;
  const cam = new ArcRotateCamera('c', 0, 1, 10, Vector3.Zero(), scene); cam.fov = FOV;
  const dir = new CameraDirector(scene, cam, 'hoops'); dir.leadEase = false; dir.leadEaseHoopsKnob = true;   // as ModeHarness sets 1v1
  return { engine, scene, cam, dir };
}
describe('in motion, through the director', () => {
  // sprints at 7 m/s: across the court both ways, corner to corner, out to the arc and back, with a sharp turn at the end of each leg
  const LEGS: V2[] = [{ x: -6.5, z: 1 }, { x: 6.5, z: 1 }, { x: -6, z: 7 }, { x: 0, z: 0.5 }, { x: 6.5, z: 6 }, { x: 6.5, z: 0 }, { x: 0, z: 8.5 }, { x: -6.5, z: 0 }];
  for (const [name, w, h] of SCREENS) for (const guard of [false, true]) it(`${name}, ${guard ? 'guarding' : 'with the ball'}: the whole body stays in the picture on every frame of eight sprints`, () => {
    const a = w / h, { scene, engine, cam, dir } = rig(w, h); const me = { ...LEGS[0] };
    const foe = () => near(me, guard), ball = (): P3 | null => (guard ? null : { x: me.x + 0.5, y: 1, z: me.z, r: HIGH_OWN_BALL_M });
    dir.setHighView({ court: COURT, on: () => true, frame: () => frameOf(me, foe(), ball(), guard) });
    dir.snapTo(new Vector3(me.x, 0, me.z), RIM_V); let worst = 0, up = true;
    for (const to of LEGS.slice(1)) {
      for (let i = 0; i < 400; i++) {
        const dx = to.x - me.x, dz = to.z - me.z, d = Math.hypot(dx, dz); if (d < 0.12) break;
        me.x += (dx / d) * (7 / 60); me.z += (dz / d) * (7 / 60);
        dir.update(new Vector3(me.x, 0, me.z), new Vector3((dx / d) * 7, 0, (dz / d) * 7), RIM_V);
        const t = cam.getTarget(), r = whole({ eye: cam.position, target: t }, cam.fov, a, [...me2(me), ...(ball() ? [ball()!] : [])]); worst = Math.max(worst, r.side); up &&= r.up;
      }
    }
    expect(up).toBe(true); expect(worst).toBeLessThanOrEqual(1);
    scene.dispose(); engine.dispose();
  });
});
