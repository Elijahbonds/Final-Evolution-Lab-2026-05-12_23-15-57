// lane/lock-swarm: the pace of a locked body (combat.lockFeet, 0 by default). Which way its legs run is the fight body's (fightLook.test, fightBody.test).
import { describe, expect, it } from 'vitest';
import { LOCK_FEET_ON } from '../combat/swarmTuning';
import { LOCK_FEET, lockedPace } from './lockFeet';

describe('combat.lockFeet', () => {
  it('ships off', () => expect(LOCK_FEET_ON).toBe(0));
  it('slows sideways and backwards, not ahead', () => {
    expect(lockedPace({ x: 0, z: 1, mag: 1 }, 0)).toBe(1); expect(lockedPace({ x: 1, z: 0, mag: 1 }, 0)).toBeCloseTo(LOCK_FEET.sidePace, 2); expect(lockedPace({ x: 0, z: -1, mag: 1 }, 0)).toBeCloseTo(LOCK_FEET.backPace, 2);
  });
});
