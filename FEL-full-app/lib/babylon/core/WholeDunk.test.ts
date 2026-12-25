import { describe, expect, it } from 'vitest';
import { BETWEEN_LEGS as T, SLOWEST, WHOLE_DUNK_ON, joinAt, realSecs, slowFor, worldRate } from './WholeDunk';
import { CAPTURED_MOVES } from '../anim/authored/capturedMoves';
import { EASTBAY_TIMING } from '../anim/authored/timing';

const data = CAPTURED_MOVES[T.clip], way = data.way!, z = (k: number): number => -way[k * 3 + 2] / 1000, y = (life: number): number => way[Math.round((life - T.t0) * data.fps) * 3 + 1] / 1000;
describe('the whole dunk (lane/motion-dunks)', () => {
  it('ships off', () => expect(WHOLE_DUNK_ON).toBe(0));
  it('the take covers every moment it names, with a place for his hips on every frame', () => {
    expect(way.length / 3).toBeGreaterThanOrEqual(Math.round((T.end - T.t0) * data.fps));
    const m = [T.t0, T.off, T.callBy, T.slowFrom, T.slowTo, T.ring, T.down, T.end]; expect([...m].sort((a, b) => a - b)).toEqual(m);
  });
  it('the world is at full speed on the floor, at the slam and in the fall, and slowest in the air before it', () => {
    for (const l of [T.t0, T.off, T.ring, 1.5, T.down, T.end]) expect(worldRate(T, l, 0.5)).toBe(1);
    for (const l of [T.slowFrom, 1.02, T.slowTo]) expect(worldRate(T, l, 0.5)).toBeCloseTo(0.5, 6);
    let last = 1; for (let l = T.t0; l < T.end; l += 1 / 240) { const r = worldRate(T, l, 0.5); expect(Math.abs(r - last)).toBeLessThan(0.05); last = r; }   // no jump in the world's speed
  });
  it('the ball meets the ring just after the slam window closes, off the launch line, and the world never crawls', () => {
    const from = joinAt(T, way, data.fps, 2.78), real = EASTBAY_TIMING.extend + 0.15 + 0.02, min = slowFor(T, from, real);
    expect(realSecs(T, from, T.ring, min)).toBeCloseTo(real, 2); expect(min).toBeGreaterThan(0.4); expect(slowFor(T, from, 99)).toBe(SLOWEST); expect(slowFor(T, from, 0.1)).toBe(1);
  });
  it('the run meets the take where his hips are as far from the ring, without a step between frames', () => {
    let last = -1; for (let d = 3.35; d > 2.7; d -= 0.01) { const l = joinAt(T, way, data.fps, d); expect(l).toBeGreaterThanOrEqual(last); if (last >= 0) expect(l - last).toBeLessThan(1 / 60); last = l; }
    const k = (joinAt(T, way, data.fps, 2.78) - T.t0) * data.fps, a = Math.floor(k); expect(z(a) + (z(a + 1) - z(a)) * (k - a)).toBeCloseTo(2.78, 2);
  });
  it('he rises and falls as gravity has it: nothing in the air is stretched', () => {
    const h = 0.1; for (const l of [0.95, 1.1, 1.2, 1.45]) { const g = (y(l + h) - 2 * y(l) + y(l - h)) / (h * h); expect(g, `at ${l}`).toBeLessThan(-6); expect(g, `at ${l}`).toBeGreaterThan(-13.5); }
  });
});
