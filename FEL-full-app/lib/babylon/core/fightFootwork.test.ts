import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { FIGHT_STEP, stepFeet, stepScale, weighStep } from './fightFootwork';

describe('fight footwork', () => {
  beforeEach(() => { setFeelUser(true); setFeelSession(null); });
  afterEach(() => resetFeelForTests());

  it('closing is the fastest step, across a shade slower, back slower again', () => {
    expect(stepScale(0, 1, 0, 5)).toBe(1);
    expect(stepScale(1, 0, 0, 5)).toBeCloseTo(FIGHT_STEP.side, 5);
    expect(stepScale(0, -1, 0, 5)).toBeCloseTo(FIGHT_STEP.back, 5);
    expect(stepScale(0, 0, 0, 5)).toBe(1);
    let last = 1;   // smooth all the way round: no jump, only ever slower toward the back
    for (let d = 0; d <= 180; d += 5) {
      const a = (d * Math.PI) / 180, k = stepScale(Math.sin(a), Math.cos(a), 0, 1);
      expect(k).toBeLessThanOrEqual(last + 1e-9); expect(last - k).toBeLessThan(0.02);
      last = k;
    }
  });

  it('a pursuer gains on a fighter who only backs off', () => {
    const me = { x: 0, z: 0 }, foe = { x: 0, z: 3 }, chase = { x: 0, z: 3.4 }, flee = { x: 0, z: 3.4 };
    weighStep(chase, me, foe); weighStep(flee, foe, me);
    expect(chase.z).toBeCloseTo(3.4, 5);
    expect(flee.z).toBeCloseTo(3.4 * FIGHT_STEP.back, 5);
  });

  it('the walk starts over a few frames, and the knob gives the old one back', () => {
    const v = stepFeet({ x: 0, z: 0 }, { x: 0, z: 4 }, 1 / 60);
    expect(v.z).toBeGreaterThan(0.5); expect(v.z).toBeLessThan(2);
    for (let i = 0; i < 12; i++) stepFeet(v, { x: 0, z: 4 }, 1 / 60);
    expect(v.z).toBeGreaterThan(3.8);
    setFeelOverride('combat.fightWeightV1', 0);
    expect(stepFeet({ x: 0, z: 0 }, { x: 0, z: 4 }, 1 / 60).z).toBe(4);
    const w = { x: 0, z: -4 }; weighStep(w, { x: 0, z: 0 }, { x: 0, z: 3 });
    expect(w.z).toBe(-4);
  });

  it('both fighters in both versus modes go by it, and The Hundred ramps', () => {
    for (const f of ['KarateVSMode', 'MixedCombatMode']) {
      const s = readFileSync(`lib/babylon/modes/${f}.ts`, 'utf8');
      expect(s).toContain('weighStep(moveVel, player.root.position, rival.root.position)');
      expect(s).toContain('weighStep(foeVel, rival.root.position, player.root.position)');
      expect(s).toContain('stepFeet(foeFeetS, foeVel, sdtRoom)');
    }
    expect(readFileSync('lib/babylon/modes/KarateEndlessMode.ts', 'utf8')).toContain('stepFeet(heroFeetS, vel, dtHero)');
  });
});
