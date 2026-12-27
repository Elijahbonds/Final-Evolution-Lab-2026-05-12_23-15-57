import { describe, expect, it } from 'vitest';
import { DriveStore } from './drive';

describe('DriveStore (#18)', () => {
  it('seeds once from stats.special, never mutates stats.special, and enforces exact gains + anti-spam', () => {
    const d = new DriveStore();
    const special = { val: 0.5 };
    expect(d.seedFromSpecial('p1', special.val, 0)).toBe(50);
    expect(d.seedFromSpecial('p1', 0.9, 1)).toBe(50); // seeded once
    expect(special.val).toBe(0.5);

    d.onDown('p1');
    expect(d.valueOf('p1')).toBe(0);
    expect(d.onCleanHit('p1', { heavy: false, comboCount: 1, targetId: 'm1', targetHpAfter: 90, moveId: 'L1', nowSec: 1 })).toBe(4);
    // Repeat same move+target within 1.5 s -> 0.5x then 0.25x
    expect(d.onCleanHit('p1', { heavy: false, comboCount: 2, targetId: 'm1', targetHpAfter: 80, moveId: 'L1', nowSec: 1.5 })).toBe(2);
    expect(d.onCleanHit('p1', { heavy: false, comboCount: 3, targetId: 'm1', targetHpAfter: 70, moveId: 'L1', nowSec: 2.0 })).toBe(1.5); // (4+2)*0.25
    expect(d.onCleanHit('p1', { heavy: true, comboCount: 3, targetId: 'm2', targetHpAfter: 50, moveId: 'H1', nowSec: 2.5 })).toBe(9); // 7+2
    expect(d.onParry('p1', 3)).toBe(6);
    expect(d.onPerfectDodge('p1', 4)).toBe(5);
    expect(d.onTakeCleanHit('p1', 5)).toBe(2);
    expect(d.onBlocked()).toBe(0);
    expect(d.onHitAgainstZeroHp()).toBe(0);
  });

  it('decays after 6 s at -3/s, enforces 1.0 s spend lockout, and resets on down', () => {
    const d = new DriveStore();
    d.seedFromSpecial('p1', 1, 0);
    d.tick('p1', 5, 5);
    expect(d.valueOf('p1')).toBe(100);
    d.tick('p1', 2, 8);
    expect(d.valueOf('p1')).toBe(94);

    expect(d.spend('p1', 1)).toBe(true);
    expect(d.canSpend('p1', 1)).toBe(false); // 1.0 s lockout
    d.tick('p1', 1.0, 9);
    expect(d.canSpend('p1', 1)).toBe(true);

    d.onDown('p1');
    expect(d.valueOf('p1')).toBe(0);
  });
});
