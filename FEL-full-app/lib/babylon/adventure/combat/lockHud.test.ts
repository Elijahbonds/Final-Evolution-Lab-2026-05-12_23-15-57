import { describe, expect, it } from 'vitest';
import { formatLockDistance, HitPopupPool, PerfectBlockTracker, ViewComboCounter } from './lockHud';
import type { DamageEvent } from '../contracts';

describe('lockHud (#17)', () => {
  it('rounds lock distance to whole metres and hides when unlocked or behind camera', () => {
    expect(formatLockDistance({ x: 0, z: 0 }, { x: 8.4, z: 0 }, { hardLocked: true })).toBe('LOCK: 8m');
    expect(formatLockDistance({ x: 0, z: 0 }, { x: 7.6, z: 0 }, { hardLocked: true })).toBe('LOCK: 8m');
    expect(formatLockDistance({ x: 0, z: 0 }, { x: 8, z: 0 }, { hardLocked: false })).toBeNull();
    expect(formatLockDistance({ x: 0, z: 0 }, { x: 8, z: 0 }, { hardLocked: true, inFrontOfCamera: false })).toBeNull();
  });

  it('tracks combo >= 2 hits with 1.1 s decay window', () => {
    const c = new ViewComboCounter();
    c.onLandedHit();
    expect(c.visible).toBe(false);
    c.onLandedHit();
    expect(c.label).toBe('2 HITS');
    c.tick(1.2);
    expect(c.visible).toBe(false);
    expect(c.count).toBe(0);
  });

  it('caps hit popups at 8 and scales light/heavy/finisher + outcome labels', () => {
    const pool = new HitPopupPool();
    const base: DamageEvent = { sourceId: 'p1', targetId: 'm1', amount: 10, outcome: 'hit', element: 'fire', launch: false, finisher: false };
    expect(pool.pushFromDamage(base, 'p1', false)?.scale).toBe(1.0);
    expect(pool.pushFromDamage({ ...base, amount: 25 }, 'p1', false)?.scale).toBe(1.25);
    expect(pool.pushFromDamage({ ...base, finisher: true }, 'p1', false)?.scale).toBe(1.5);
    expect(pool.pushFromDamage({ ...base, outcome: 'blocked' }, 'p1', false)?.text).toBe('BLOCK');
    expect(pool.pushFromDamage({ ...base, outcome: 'guardBreak' }, 'p1', false)?.text).toBe('GUARD BREAK');
    expect(pool.pushFromDamage({ ...base, sourceId: 'm1', targetId: 'p1', outcome: 'parried' }, 'p1', false)?.text).toBe('PERFECT');
    for (let i = 0; i < 6; i++) pool.pushFromDamage(base, 'p1', false);
    expect(pool.list().length).toBe(8);
  });

  it('expands perfect-block ring from 0.6 to 1.6 m over 220 ms', () => {
    const pb = new PerfectBlockTracker();
    pb.trigger();
    const r0 = pb.tick(0.11, false);
    expect(r0.active).toBe(true);
    expect(r0.radiusM).toBeCloseTo(0.6, 2);
    const r1 = pb.tick(0.11, false);
    expect(r1.radiusM).toBeCloseTo(1.1, 2);
    expect(pb.tick(0.05, false).active).toBe(false);
  });
});
