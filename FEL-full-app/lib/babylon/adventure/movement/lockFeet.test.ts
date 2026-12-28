// lane/lock-swarm: the feet of a locked body (combat.lockFeet, 0 by default).
import { describe, expect, it } from 'vitest';
import { REAL_CLIPS } from '@/lib/babylon/anim/clipRegistry';
import { LOCK_FEET_ON } from '../combat/swarmTuning';
import { LOCK_FEET, LockFeet, lockStep, lockedPace } from './lockFeet';
import { moveClip } from './look';

const at = (deg: number, mps: number) => { const r = (deg * Math.PI) / 180; return { vel: { x: Math.sin(r) * mps, y: 0, z: Math.cos(r) * mps }, facingYaw: 0 }; };
describe('combat.lockFeet', () => {
  it('ships off', () => expect(LOCK_FEET_ON).toBe(0));
  it('steps the way it goes, with clips that exist, at a rate its feet can carry', () => {
    const f = new LockFeet(), real = new Set<string>(REAL_CLIPS as readonly string[]);
    const want: [number, number, string][] = [[90, 2, 'karate_shuffle_right'], [-90, 2, 'karate_shuffle_left'], [90, 4.5, 'freerun_jog'], [180, 2, 'karate_guard_step'], [180, 3.9, 'freerun_jog'], [0, 0, 'guard']];
    for (const [deg, v, clip] of want) { f.reset(); const o = moveClip(); expect(f.choose(at(deg, v), o)).toBe(true); expect(o.clip, `${deg} ${v}`).toBe(clip); expect(real.has(o.clip), o.clip).toBe(true); expect(Math.abs(o.speedRatio)).toBeLessThanOrEqual(1.71); expect(o.speedRatio < 0).toBe(deg === 180); }
    f.reset(); expect(f.choose(at(10, 5), moveClip())).toBe(false);   // ahead: the run as it was
  });
  it('turns the hips to the way it goes, never past the limit, and does not flicker on a border', () => {
    const f = new LockFeet(); f.choose(at(80, 4.5), moveClip()); expect(f.hips).toBeCloseTo(LOCK_FEET.hipsMax, 5); f.choose(at(-50, 4.5), moveClip()); expect(f.hips).toBeLessThan(0);
    const b = LOCK_FEET.forwardRad; expect(lockStep(b + 0.05, 'ahead')).toBe('ahead'); expect(lockStep(b - 0.05, 'right')).toBe('right');
  });
  it('slows sideways and backwards, not ahead', () => {
    expect(lockedPace({ x: 0, z: 1, mag: 1 }, 0)).toBe(1); expect(lockedPace({ x: 1, z: 0, mag: 1 }, 0)).toBeCloseTo(LOCK_FEET.sidePace, 2); expect(lockedPace({ x: 0, z: -1, mag: 1 }, 0)).toBeCloseTo(LOCK_FEET.backPace, 2);
  });
});
