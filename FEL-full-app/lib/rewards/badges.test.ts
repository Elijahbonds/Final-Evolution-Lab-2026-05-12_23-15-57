// lane/rewards-b (rewards plan R13, R28): mastery badges and the card frame. Both ship 0; display only, nothing granted or stored.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { cardFrameTier, masteryBadgeTiers, masteryBadges } from './badges';
import { TIERS } from '@/lib/mastery/mastery-core';
import { REWARDS_CARD_FRAME, REWARDS_MASTERY_BADGES } from './switches';

describe('mastery badges (R13)', () => {
  it('ships 1 (owner, 2026-12-30: turn those switches on)', () => { expect(REWARDS_MASTERY_BADGES).toBe(1); });
  it('one badge per tier reached, lowest first; unranked or junk is none; never past the top tier', () => {
    expect(masteryBadgeTiers(0)).toEqual([]);
    expect(masteryBadgeTiers(3)).toEqual([1, 2, 3]);
    expect(masteryBadgeTiers(99)).toHaveLength(TIERS.length);
    expect(masteryBadgeTiers(NaN)).toEqual([]);
    expect(masteryBadgeTiers(-2)).toEqual([]);
    expect(masteryBadges([{ mode: 'hoops', tier: 2 }, { mode: 'golf', tier: 0 }])).toEqual([
      { mode: 'hoops', tier: 1, name: TIERS[0] }, { mode: 'hoops', tier: 2, name: TIERS[1] },
    ]);
  });
  it('the profile shows the old single badge at 0 (the switch guards the new list)', () => {
    expect(readFileSync('components/profile-v2/badges-section.tsx', 'utf8')).toMatch(/masteryBadgesOn\(\)/);
  });
});

describe('the card frame (R28)', () => {
  it('ships 0 (waits on world spec #12)', () => { expect(REWARDS_CARD_FRAME).toBe(0); });
  it('steps with real progress only, never down a step it does not meet', () => {
    expect(cardFrameTier({ trainingWeeks: 0, measuredGain: true, topMasteryTier: 5 })).toBe(0);
    expect(cardFrameTier({ trainingWeeks: 1, measuredGain: false, topMasteryTier: 0 })).toBe(1);
    expect(cardFrameTier({ trainingWeeks: 1, measuredGain: false, topMasteryTier: 3 })).toBe(2);
    expect(cardFrameTier({ trainingWeeks: 8, measuredGain: false, topMasteryTier: 0 })).toBe(2);
    expect(cardFrameTier({ trainingWeeks: 8, measuredGain: true, topMasteryTier: 0 })).toBe(3);
  });
});
