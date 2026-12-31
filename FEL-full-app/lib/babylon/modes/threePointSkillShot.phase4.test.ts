import { describe, it, expect, afterEach } from 'vitest';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '../../feel-panel/feel';
import { Vector3 } from '@babylonjs/core';
import { resolveThreePointShot } from './threePointSkillShot';
import { JUMP_GREEN_SCALE } from '../hoops/rulebook';
import { FEEL_KNOB_BY_ID } from '../../feel-panel/knobs';
import { rimDecides } from '../core/RimDecides';
import { SHOT_QUALITY_PCT } from '../core/BasketballCore';
import { setHoopsPhase4ServerFlags, resetHoopsPhase4ServerFlags } from '../hoops/phase4Switches';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const RIM = new Vector3(0, 3.05, -0.6);
const TO_SHOOTER = new Vector3(0, 0, 7.24);

afterEach(() => { resetHoopsPhase4ServerFlags(); resetFeelForTests(); });

describe('#22 One honest shot rule in the 3-point contest (hoops.threePtSkillShotOn)', () => {
  it('switch 0 reproduces today rimDecides result for a fixed seed', () => {
    setFeelUser(true); setFeelSession(null); setFeelOverride('hoops.threePtSkillShotOn', 0);   // it ships 1 since 2026-12-30
    const r1 = mulberry32(42);
    const r2 = mulberry32(42);
    const out = resolveThreePointShot({
      rim: RIM,
      toShooter: TO_SHOOTER,
      quality: 'good',
      offsetSec: 0.03,
      greenHalfSec: 0.055,
      q01: 0.85,
      bias: { short: -0.8 },
      powerBonus: 0.04,
      rand: r1,
    });
    const expected = rimDecides(RIM, TO_SHOOTER, Math.min(0.97, SHOT_QUALITY_PCT.good + 0.04), 0.85, { short: -0.8 }, r2);
    expect(out.usedSkillRule).toBe(false);
    expect(out.verdict.made).toBe(expected.made);
    expect(out.verdict.radial).toBeCloseTo(expected.radial, 6);
  });

  it('switch 1: 1,000 seeded perfect releases all make; early/late miss; random presser <= 15%', () => {
    setHoopsPhase4ServerFlags({ threePtSkillShotOn: true });
    const greenHalfSec = 0.055; // ~110 ms open three green window

    // 1,000 perfect releases -> 1,000 makes
    let perfectMakes = 0;
    for (let i = 0; i < 1000; i++) {
      const rand = mulberry32(1000 + i);
      const res = resolveThreePointShot({
        rim: RIM,
        toShooter: TO_SHOOTER,
        quality: 'perfect',
        offsetSec: (rand() - 0.5) * 0.02,
        greenHalfSec,
        q01: 0.95,
        bias: { short: 0 },
        powerBonus: 0.05,
        rand,
      });
      if (res.verdict.made) perfectMakes++;
    }
    expect(perfectMakes).toBe(1000);

    // Every early and late release misses
    for (const quality of ['early', 'late', 'brick'] as const) {
      const res = resolveThreePointShot({
        rim: RIM,
        toShooter: TO_SHOOTER,
        quality,
        offsetSec: quality === 'early' ? -0.14 : 0.14,
        greenHalfSec,
        q01: 0.4,
        bias: { short: quality === 'early' ? 0.8 : -0.8 },
        powerBonus: 0.05,
        rand: mulberry32(77),
      });
      expect(res.verdict.made).toBe(false);
    }

    // Seeded random presser over a 1.0 s meter cycle makes <= 15%
    const prng = mulberry32(2026);
    let randMakes = 0;
    const N = 1000;
    for (let i = 0; i < N; i++) {
      const offsetSec = (prng() - 0.5) * 1.0; // uniform across 1.0 s
      const absOff = Math.abs(offsetSec);
      const quality = absOff <= greenHalfSec * 0.35 ? 'perfect' : absOff <= greenHalfSec ? 'good' : offsetSec < 0 ? 'early' : 'late';
      const res = resolveThreePointShot({
        rim: RIM,
        toShooter: TO_SHOOTER,
        quality,
        offsetSec,
        greenHalfSec,
        q01: 0.6,
        bias: { short: offsetSec < 0 ? 0.8 : -0.8 },
        powerBonus: 0,
        rand: prng,
      });
      if (res.verdict.made) randMakes++;
    }
    expect(randMakes / N).toBeLessThanOrEqual(0.15);
  });

  it('keeps hoops.jumpGreenScale at 1', () => {
    expect(JUMP_GREEN_SCALE).toBe(1);
    expect(FEEL_KNOB_BY_ID.get('hoops.jumpGreenScale')?.def).toBe(1);
  });
});
