import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { ArenaFeet, DIRECTION, DUNK_RUN, LANDING, LINE_BRAKE, MOVE, PressKeep, directionScale, driveCap, dunkRun, meanCap, moveWeightOn, softLine, type V2 } from './arenaMove';

const H = 1 / 120;
/** One step of v toward wish with at most `cap` m/s² (what ArenaPlayer.drive does on the floor). */
const push = (v: V2, wish: Readonly<V2>, cap: number): void => {
  const dx = wish.x - v.x, dz = wish.z - v.z, d = Math.hypot(dx, dz), k = d > cap * H ? (cap * H) / d : 1;
  v.x += dx * k; v.z += dz * k;
};
const run = (from: Readonly<V2>, wish: Readonly<V2>, steps: number): V2 => {
  const v = { ...from };
  for (let i = 0; i < steps; i++) push(v, wish, driveCap(v, wish));
  return v;
};

describe('the arena feet', () => {
  beforeEach(() => { setFeelUser(true); setFeelSession(null); });
  afterEach(() => resetFeelForTests());

  it('is on by default and the knob turns it off', () => {
    expect(moveWeightOn()).toBe(true);
    setFeelOverride('arena.moveWeightV1', 0);
    expect(moveWeightOn()).toBe(false);
  });

  it('the first step is as quick as before, and the top end is built', () => {
    const still = { x: 0, z: 0 }, sprint = { x: 0, z: 6 };
    expect(driveCap(still, sprint)).toBe(MOVE.rest);
    expect(driveCap(sprint, { x: 0, z: 6.5 })).toBeCloseTo(MOVE.top, 5);
    expect(run(still, sprint, 12).z).toBeGreaterThan(2.4);   // moving 0.1 s in
    expect(run(still, sprint, 24).z).toBeLessThan(5.5);      // 30 m/s² all the way had the whole sprint in 0.2 s
    expect(run(still, sprint, 48).z).toBeCloseTo(6, 1);
  });

  it('stopping and turning round cost more the faster he goes', () => {
    const still = { x: 0, z: 0 }, sprint = { x: 0, z: 6 };
    expect(driveCap(sprint, still)).toBeLessThan(driveCap({ x: 0, z: 2 }, still));
    expect(driveCap(sprint, { x: 0, z: -6 })).toBeCloseTo(MOVE.brake, 5);
    expect(driveCap(sprint, { x: 6, z: 0 })).toBeCloseTo(MOVE.turn, 5);
    expect(driveCap(still, sprint, 28)).toBeCloseTo(28, 5);   // soccer's own push
  });

  it('the dribble predicts where the feet really go, to within a ball radius over a bounce', () => {
    const cases: [V2, V2][] = [[{ x: 0, z: 0 }, { x: 0, z: 6 }], [{ x: 0, z: 6 }, { x: 6, z: 0 }], [{ x: 0, z: 4.4 }, { x: 0, z: 0 }]];
    for (const [v0, wish] of cases) {
      const a = meanCap(v0, wish), v = { ...v0 }, u = { ...v0 };
      let ex = 0, ez = 0;
      for (let i = 0; i < 60; i++) { push(v, wish, driveCap(v, wish)); push(u, wish, a); ex += (v.x - u.x) * H; ez += (v.z - u.z) * H; }
      expect(Math.hypot(ex, ez)).toBeLessThan(0.12);   // BALL_R: measured 0.077 at worst
    }
  });

  it('a slide and a backpedal are a little slower, the front diagonals are not', () => {
    expect(directionScale(0, { x: 0, z: 4 })).toBe(1);
    expect(directionScale(0, { x: 2, z: 2 })).toBe(1);
    expect(directionScale(0, { x: 4, z: 0 })).toBeCloseTo(DIRECTION.side, 5);
    expect(directionScale(0, { x: 0, z: -4 })).toBeCloseTo(DIRECTION.back, 5);
  });

  it('a runner stops at the line, and one over it is walked back', () => {
    const c = { minX: -7, maxX: 7, minZ: -2, maxZ: 11 }, p = { x: 3, z: 5 }, v = { x: 6, z: 0 };
    for (let i = 0; i < 360; i++) { const w = softLine(p, { x: 6, z: 0 }, c); push(v, w, driveCap(v, w)); p.x += v.x * H; }
    expect(p.x).toBeGreaterThan(6.8); expect(p.x).toBeLessThan(7.2);
    expect(softLine({ x: 7.5, z: 5 }, { x: 6, z: 0 }, c).x).toBeLessThan(0);
    expect(softLine({ x: 7, z: 5 }, { x: -6, z: 3 }, c)).toEqual({ x: -6, z: 3 });   // leaving the line is free
    expect(softLine({ x: 0, z: 5 }, { x: 6, z: 0 }, c).x).toBe(6);
    expect(LINE_BRAKE).toBeLessThan(MOVE.brake);   // the feet can do what the line asks
  });

  it('a dunk leaves the floor at the pace that meets the ring', () => {
    const rise = 0.78, vy = 4.6, t = (vy - Math.sqrt(vy * vy - 2 * 9.81 * rise)) / 9.81;
    for (const d of [1.0, 1.3, 1.6]) {
      const r = dunkRun({ x: 0, z: d }, { x: 0, z: 0 }, { x: 0, z: -6 }, vy, rise);
      const left = d + r.z * t;   // how far his feet are from under the ring as the ball clears it
      expect(left).toBeGreaterThan(-0.2); expect(left).toBeLessThan(0.75);
      expect(Math.hypot(r.x, r.z + 6)).toBeLessThanOrEqual(DUNK_RUN.change + 1e-9);
    }
  });

  it('a landing is heavy for a moment, and only after a real jump', () => {
    const f = new ArenaFeet();
    for (let i = 0; i < 4; i++) f.step(false, H);
    f.step(true, H); expect(f.push).toBe(1);
    for (let i = 0; i < 40; i++) f.step(false, H);
    f.step(true, H); expect(f.push).toBe(LANDING.share);
    for (let i = 0; i < 20; i++) f.step(true, H);
    expect(f.push).toBe(1);
  });

  it('a press in the air is kept a moment, and used once', () => {
    const k = new PressKeep();
    expect(k.take(0)).toBe(false);
    k.press(1); expect(k.take(1.1)).toBe(true); expect(k.take(1.1)).toBe(false);
    k.press(2); expect(k.take(2.5)).toBe(false);
  });
});
