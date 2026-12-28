import { describe, expect, it } from 'vitest';
import { GuardHeavyBuffer, pickDriveTier } from './tiers';

describe('Drive tier selection (#18)', () => {
  const always = () => true;

  it('picks Ultimate on >= 0.6 s hold with full Drive, Finisher on <= 25% HP or poise break, Special on >= 1 seg', () => {
    expect(pickDriveTier({ drive: 100, canSpend: always, heavyHeldSec: 0.6, lockedTarget: null })?.tier).toBe('ultimate');
    expect(pickDriveTier({
      drive: 70, canSpend: always, heavyHeldSec: 0.1,
      lockedTarget: { hpCur: 25, hpMax: 100, poiseBroken: false, isBoss: false },
    })?.tier).toBe('finisher');
    expect(pickDriveTier({
      drive: 70, canSpend: always, heavyHeldSec: 0.1,
      lockedTarget: { hpCur: 90, hpMax: 100, poiseBroken: true, isBoss: false },
    })?.tier).toBe('finisher');
    expect(pickDriveTier({
      drive: 40, canSpend: always, heavyHeldSec: 0.1,
      lockedTarget: { hpCur: 90, hpMax: 100, poiseBroken: false, isBoss: false },
    })?.tier).toBe('special');
  });

  it('refuses Finisher during boss phase i-frames and keeps plunge in hang', () => {
    const pick = pickDriveTier({
      drive: 70, canSpend: always, heavyHeldSec: 0.1,
      lockedTarget: { hpCur: 20, hpMax: 100, poiseBroken: true, isBoss: true, bossPhaseIframe: true },
    });
    expect(pick?.tier).toBe('special'); // never finisher during boss phase iframe
    expect(pickDriveTier({ drive: 100, canSpend: always, heavyHeldSec: 0.8, lockedTarget: null, inHang: true })).toBeNull();
  });

  it('buffers Heavy for 0.15 s on guard release when no tier fires', () => {
    const b = new GuardHeavyBuffer();
    b.onHeavyPressWhileGuard(10.0);
    expect(b.shouldFireBufferedOnGuardRelease(10.12)).toBe(true);
    b.onHeavyPressWhileGuard(20.0);
    expect(b.shouldFireBufferedOnGuardRelease(20.2)).toBe(false);
  });
});
