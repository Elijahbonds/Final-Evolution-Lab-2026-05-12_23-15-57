// RUN GEARS (2026-12-17): the stride a body is in at a speed.
import { describe, expect, it } from 'vitest';
import { GEAR_CLIPS, GEAR_FROM, GEAR_RATE_MAX, GEAR_RATE_MIN, StridePhase, gearFor, gearOfClip, gearRate, type RunGear } from './runGears';

describe('run gears', () => {
  it('a faster body is in a higher gear, all four of them reachable', () => {
    expect([0, 1.5, 3.5, 6, 10].map((v) => gearFor(v))).toEqual(['idle', 'walk', 'jog', 'run', 'sprint']);
  });
  it('a speed riding an edge never flickers', () => {
    for (const g of ['walk', 'jog', 'run', 'sprint'] as RunGear[]) {
      let cur = gearFor(GEAR_FROM[g] * 1.01); expect(cur).toBe(g);
      for (const k of [0.97, 1.02, 0.94, 1.01, 0.95]) { cur = gearFor(GEAR_FROM[g] * k, cur); expect(cur, g).toBe(g); }
      expect(gearFor(GEAR_FROM[g] * 0.85, g)).not.toBe(g);
    }
  });
  it('a stop drops all the way to standing in one go', () => { expect(gearFor(0, 'sprint')).toBe('idle'); });
  it('the feet keep up with the ground across every gear, inside the rate limits', () => {
    for (let v = 1.2; v <= 14; v += 0.2) {
      const g = gearFor(v) as Exclude<RunGear, 'idle'>, r = gearRate(g, v);
      expect(r).toBeGreaterThanOrEqual(GEAR_RATE_MIN); expect(r).toBeLessThanOrEqual(GEAR_RATE_MAX);
      expect(Math.abs((r * GEAR_CLIPS[g].mps) / v - 1), `${v} m/s`).toBeLessThan(0.02);
    }
  });
  it('a change of gear carries on from the same point of the stride', () => {
    const p = new StridePhase();
    p.step('freerun_jog', 1, 0.35); expect(p.value).toBeCloseTo(0.5);
    p.step('freerun_run', 1, 0.06); expect(p.value).toBeCloseTo(0.6);
    p.step('jump_up', 1, 0.1); expect(p.value).toBe(0);
    expect(gearOfClip('idle_stand')).toBeNull();
  });
});
