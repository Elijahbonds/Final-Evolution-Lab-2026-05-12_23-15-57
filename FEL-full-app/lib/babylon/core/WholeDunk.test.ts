import { describe, expect, it } from 'vitest';
import { Vector3 } from '@babylonjs/core';
import { AUT_TAKE as A, gapLeft, sideLeft, BETWEEN_LEGS as T, SCOOP_360 as S, SCOOP_ONE as S1, SCOOP_LOB as L, LOB_SCOOP_LEAD, lobMeetSec, SLAM_BOUNCE_M, SLOWEST, WHOLE_DUNK_ON, WholeBody, joinAt, realSecs, slamBounceMps, slowFor, wholeCamSpot, worldRate } from './WholeDunk';
import { RIM_CUT_OFFSET, rimCutSpot } from './dunkCamFraming';
import { CAPTURED_MOVES } from '../anim/authored/capturedMoves';
import { EASTBAY_TIMING } from '../anim/authored/timing';

const data = CAPTURED_MOVES[T.clip], way = data.way!, z = (k: number): number => -way[k * 3 + 2] / 1000, y = (life: number): number => way[Math.round((life - T.t0) * data.fps) * 3 + 1] / 1000;
describe('the whole dunk (lane/motion-dunks)', () => {
  it('ships on: the owner has seen it with the other dunks left alone, and said yes (2026-12-26)', () => expect(WHOLE_DUNK_ON).toBe(1));
  it('the take covers every moment it names, with a place for his hips on every frame', () => {
    expect(way.length / 3).toBeGreaterThanOrEqual(Math.round((T.end - T.t0) * data.fps));
    const m = [T.t0, T.off, T.slowFrom, T.slowTo, T.ring, T.down, T.end]; expect([...m].sort((a, b) => a - b)).toEqual(m);
  });
  it('the world is at full speed on the floor, at the slam and in the fall, and slowest in the air before it', () => {
    for (const l of [T.t0, T.off, T.ring, 1.5, T.down, T.end]) expect(worldRate(T, l, 0.5)).toBe(1);
    for (const l of [T.slowFrom, 1.02, T.slowTo]) expect(worldRate(T, l, 0.5)).toBeCloseTo(0.5, 6);
    let last = 1; for (let l = T.t0; l < T.end; l += 1 / 240) { const r = worldRate(T, l, 0.5); expect(Math.abs(r - last)).toBeLessThan(0.05); last = r; }   // no jump in the world's speed
  });
  it('the ball meets the ring just after the slam window closes, off the launch line, and the world never crawls', () => {
    const from = joinAt(T, way, data.fps, 2.78), real = EASTBAY_TIMING.extend + 0.15 + 0.02, min = slowFor(T, from, real);
    expect(realSecs(T, from, T.ring, min)).toBeCloseTo(real, 2); expect(min).toBeGreaterThan(0.4); expect(slowFor(T, from, 99)).toBe(SLOWEST); expect(slowFor(T, from, 0.1)).toBe(1);
    for (const clip of [0.12, 0.3, 0.5]) { const left = real - clip, m = slowFor(T, T.off, left); expect(realSecs(T, T.off, T.ring, m), `called @${clip}`).toBeCloseTo(left, 2); expect(m, `called @${clip}`).toBeGreaterThan(0.35); }   // called in the air
  });
  it('the run meets the take where his hips are as far from the ring, without a step between frames', () => {
    let last = -1; for (let d = 3.35; d > 2.7; d -= 0.01) { const l = joinAt(T, way, data.fps, d); expect(l).toBeGreaterThanOrEqual(last); if (last >= 0) expect(l - last).toBeLessThan(1 / 60); last = l; }
    const k = (joinAt(T, way, data.fps, 2.78) - T.t0) * data.fps, a = Math.floor(k); expect(z(a) + (z(a + 1) - z(a)) * (k - a)).toBeCloseTo(2.78, 2);
  });
  it('he rises and falls as gravity has it: nothing in the air is stretched', () => {
    const h = 0.1; for (const l of [0.95, 1.1, 1.2, 1.45]) { const g = (y(l + h) - 2 * y(l) + y(l - h)) / (h * h); expect(g, `at ${l}`).toBeLessThan(-6); expect(g, `at ${l}`).toBeGreaterThan(-13.5); }
  });
  it('the lift to the ring comes in over the whole rise and is gone at the floor: no step in his speed', () => {
    const b = new WholeBody(T, data, { targetedAnimations: [] } as never, null as never), at = (l: number, n: number): number => { b.nudge.set(0, n, 0); return b.way(l, new Vector3()).y; }, up = (l: number) => at(l, 0.29) - at(l, 0);
    expect(up(T.off)).toBeCloseTo(0, 6); expect(up(T.ring)).toBeCloseTo(0.29, 6); expect(up(T.down)).toBeCloseTo(0, 6);
    let last = 0; for (let l = T.off; l < T.down - 2 / 120; l += 1 / 120) {   // (to the last frame before the feet are down)
      const v = up(l + 1 / 120) - up(l); expect(Math.abs(v - last) * 120).toBeLessThan(0.12); last = v; }   // m/s from one frame to the next
  });
  it('the camera: on the same side as today, further back, aimed lower; further still on an upright phone', () => {
    const rim = { x: 0, y: 3.05, z: -10.28 }, far = (p: { x: number; z: number }) => Math.hypot(p.x - rim.x, p.z - rim.z), now = rimCutSpot(rim, 16 / 9), w = wholeCamSpot(rim, RIM_CUT_OFFSET, 16 / 9), u = wholeCamSpot(rim, RIM_CUT_OFFSET, 390 / 844);
    expect(far(w.at) - far(now.at)).toBeCloseTo(1.2, 3); expect(w.aimH).toBeLessThan(now.aimH); expect(far(u.at)).toBeGreaterThan(far(w.at));
    expect(Math.atan2(w.at.x - rim.x, w.at.z - rim.z)).toBeCloseTo(Math.atan2(now.at.x - rim.x, now.at.z - rim.z), 6);
  });
  it('the ball comes back up to about a waist, not to the ring', () => { const r = 0.12; expect(r + slamBounceMps(r) ** 2 / (2 * 9.81)).toBeCloseTo(SLAM_BOUNCE_M, 6); expect(SLAM_BOUNCE_M).toBeLessThan(1.1); });
});

describe('the 360 scoop off the dribble', () => {
  const d = CAPTURED_MOVES[S.clip], w = d.way!, y2 = (l: number): number => w[Math.round((l - S.t0) * d.fps) * 3 + 1] / 1000;
  it('covers every moment it names, in order', () => { expect(w.length / 3).toBeGreaterThanOrEqual(Math.round((S.end - S.t0) * d.fps)); const m = [S.t0, S.off, S.slowFrom, S.slowTo, S.ring, S.down, S.end]; expect([...m].sort((a, b) => a - b)).toEqual(m); });
  it('he rises and falls as gravity has it, over the whole flight (his hips dip and lift on the way as the knee comes up)', () => { const h = 0.27; for (const l of [0.85, 0.95, 1.05]) { const g = (y2(l + h) - 2 * y2(l) + y2(l - h)) / (h * h); expect(g, `at ${l}`).toBeLessThan(-6.5); expect(g, `at ${l}`).toBeGreaterThan(-11); } });
  it('one turn, one way: from the first stride to the floor the hips go round once and never back', () => {
    const f = (r: readonly number[]): number => { const [x, y, z, q] = r.slice(0, 4).map((v) => v / 1000); return Math.atan2(2 * (x * z + y * q), 1 - 2 * (x * x + y * y)); };
    const frames = d.q; let sum = 0, last = f(frames[0]), back = 0;
    for (let k = 1; k <= Math.round((S.down - S.t0) * d.fps); k++) { const a = f(frames[k]); let st = a - last; st = Math.atan2(Math.sin(st), Math.cos(st)); sum += st; if (Math.sign(st) !== Math.sign(sum)) back += Math.abs(st); last = a; }
    expect(Math.abs(sum) * 180 / Math.PI).toBeGreaterThan(360); expect(Math.abs(sum) * 180 / Math.PI).toBeLessThan(500); expect(back * 180 / Math.PI).toBeLessThan(15);
  });
  it('called as the feet leave the floor it still meets the ring just after the slam window closes, and the world never crawls', () => {
    for (const clip of [0.3, 0.4, 0.5]) { const real = EASTBAY_TIMING.extend + 0.16 - clip, min = slowFor(S, S.off, real); expect(realSecs(S, S.off, S.ring, min)).toBeCloseTo(real, 2); expect(min).toBeGreaterThan(0.35); }
  });
});

describe('the 360 scoop off a lob', () => {
  const D = CAPTURED_MOVES[L.clip], hips = (life: number): number[] => [0, 1, 2].map((c) => D.way![Math.round((life - L.t0) * D.fps) * 3 + c] / 1000), run = (life: number): number[] => [0, 1, 2].map((c) => way[Math.round((life - T.t0) * data.fps) * 3 + c] / 1000);
  it('he meets the ball before the feet leave the floor, as he did, and its moments come in order', () => {
    expect(L.meet!).toBeLessThan(L.off); expect(L.off - L.meet!).toBeCloseTo(0.1, 2);
    const m = [L.t0, L.meet!, L.off, L.slowFrom, L.slowTo, L.ring, L.down, L.end]; expect([...m].sort((a, b) => a - b)).toEqual(m); expect(D.way!.length / 3).toBeGreaterThanOrEqual(Math.round((L.end - L.t0) * D.fps));
  });
  it('from the line it is met a quarter to a third of a second on, where today it is 0.62', () => {
    for (const [dist, s] of [[2.6, 0.23], [2.9, 0.29], [3.2, 0.35]]) expect(lobMeetSec(T, L, joinAt(T, way, data.fps, dist))).toBeCloseTo(s, 1);
  });
  it('where he goes over to it the run-in has him in the same crouch, a foot away at most', () => {
    const a = run(T.off - L.off - LOB_SCOOP_LEAD), b = hips(0); expect(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])).toBeLessThan(0.3);
  });
  it('the slam window stays where it is: the world slows just enough for the ball to be at the ring as it shuts', () => {
    const from = L.off, left = 0.8, min = slowFor(L, from, left); expect(min).toBeGreaterThan(SLOWEST); expect(realSecs(L, from, L.ring, min)).toBeCloseTo(left, 2);
  });
});

describe('AUT 360 (lane/motion-dunks)', () => {
  const w = CAPTURED_MOVES[A.clip].way!, fps = CAPTURED_MOVES[A.clip].fps, y = (l: number): number => w[Math.round((l - A.t0) * fps) * 3 + 1] / 1000;
  it('the take covers every moment it names, both hands on the ball', () => {
    expect(w.length / 3).toBeGreaterThanOrEqual(Math.round((A.end - A.t0) * fps)); const m = [A.t0, A.off, A.slowFrom, A.slowTo, A.ring, A.down, A.end]; expect([...m].sort((a, b) => a - b)).toEqual(m); expect(A.both).toBe(true);
  });
  it('he falls as gravity has it over the flight', () => { const h = 0.27, l = 0.75, g = (y(l + h) - 2 * y(l) + y(l - h)) / (h * h); expect(g).toBeLessThan(-6); expect(g).toBeGreaterThan(-13.5); });
  it('the ground today\'s jump had over the take is given up by the ring, never taken back, and he is still coming in as the ball goes over', () => {
    let last = 1; for (let l = A.off; l <= A.ring + 1e-9; l += 0.01) { const k = gapLeft(A, A.off, l); expect(k).toBeLessThanOrEqual(last + 1e-9); last = k; } expect(gapLeft(A, A.off, A.ring)).toBe(0); expect(gapLeft(A, A.off, A.ring - 0.07)).toBeGreaterThan(0.08);
    expect(gapLeft(T, T.off, T.slowTo)).toBe(0); expect(gapLeft(T, T.off, (T.off + T.slowTo) / 2)).toBeCloseTo(0.5, 6);   // the others as they were
  });
  it('the ball is at the ring when the slam wants it, called anywhere it may be called', () => { for (const clip of [0.3, 0.4, 0.5]) { const real = EASTBAY_TIMING.extend + 0.16 - clip, min = slowFor(A, A.off, real); expect(realSecs(A, A.off, A.ring, min), `called @${clip}`).toBeGreaterThan(real - 0.35); expect(min).toBeGreaterThanOrEqual(SLOWEST); } });
});

describe('the 360 scoop off one foot (lane/motion-dunks, anim.spinBodyOn)', () => {
  const one = CAPTURED_MOVES[S1.clip], two = CAPTURED_MOVES[S.clip], n = one.way!.length / 3, at = (d: typeof one, sec: number): number[] => { const f = Math.round((sec - S.t0) * d.fps) * 3; return [0, 1, 2].map((c) => d.way![f + c] / 1000); };
  it('keeps every second of the scoop, and its way from where the ball is taken to the ring', () => {
    expect({ ...S1, clip: S.clip }).toEqual(S); expect(two.way!.length / 3).toBe(n);
    for (let sec = 1.0; sec < S.end - 0.02; sec += 0.05) at(one, sec).forEach((v, c) => expect(v).toBeCloseTo(at(two, sec)[c], 2));
  });
  it('one foot after the other: the last thing on the floor before the flight is one foot, for a fifth of a second', () => {
    const f = one.floor!, up = f.indexOf('-'), last = f.slice(0, up).match(/([a-z])\1*$/)![0]; expect(last[0]).toMatch(/[lr]/); expect(last.length).toBeGreaterThanOrEqual(5); expect(two.floor!.slice(0, two.floor!.search(/-{20}/))).toMatch(/b+$/);
    expect(f.slice(0, up - last.length)).toContain(last[0] === 'l' ? 'r' : 'l');
  });
});

describe('the sideways gap between the run and the take is closed in the air, not under planted shoes', () => {
  it('whole till the feet leave, at an even speed after that, gone before the body is at the net', () => {
    for (const t of [T, S, S1, A]) {
      expect(sideLeft(t, t.t0)).toBe(1); expect(sideLeft(t, t.off - 0.06)).toBe(1); expect(sideLeft(t, t.off)).toBeGreaterThan(0.9); expect(sideLeft(t, t.slowTo - 0.06)).toBeCloseTo(0, 9); expect(sideLeft(t, t.end)).toBeCloseTo(0, 9);
      let last = 1, step = 0; for (let l = t.off - 0.06; l < t.slowTo; l += 0.005) { const k = sideLeft(t, l); expect(k).toBeLessThanOrEqual(last + 1e-12); step = Math.max(step, last - k); last = k; }
      expect(step * (t.slowTo - t.off)).toBeLessThan(0.005 * 1.6);   // never more than 1.6 times the even speed
    }
  });
});
