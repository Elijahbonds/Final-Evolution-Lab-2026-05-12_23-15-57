import { describe, expect, it } from 'vitest';
import { Vector3 } from '@babylonjs/core';
import { BETWEEN_LEGS as T, SLAM_BOUNCE_M, SLOWEST, WHOLE_DUNK_ON, WholeBody, joinAt, realSecs, slamBounceMps, slowFor, wholeCamSpot, worldRate } from './WholeDunk';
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
