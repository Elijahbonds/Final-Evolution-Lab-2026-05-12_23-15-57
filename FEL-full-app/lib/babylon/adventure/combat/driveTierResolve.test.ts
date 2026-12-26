import { describe, expect, it, afterEach } from 'vitest';
import { createCombatSystem, type CombatSystem } from './index';
import { createArena, makeActor } from './testArena';
import { setCombatSlice2ServerFlags, resetCombatSlice2ServerFlags } from './barsTuning';
import type { DamageEvent } from '../contracts';

const run = (c: CombatSystem) => ({ aiInputs: [c.aiInputs], moveLockOf: c.moveLockOf, takeWarp: c.takeWarp });

function swingDamage(withDriveTier: boolean): { dmg: number; via: string | undefined; driveAfter: number; secondDmg: number } {
  const ar = createArena();
  const c = createCombatSystem({ seed: 11 });
  const me = ar.add(makeActor('me', { x: 0, z: 0 }));
  const foe = ar.add(makeActor('dummy', { x: 0, z: 1.3 }, { kind: 'monster', team: -1, hp: 500, poise: 1000, facingYaw: Math.PI }));
  const hits: DamageEvent[] = [];
  ar.bus.on('damage', (e) => { if (e.outcome === 'hit') hits.push(e); });
  setCombatSlice2ServerFlags({ combatBars: true, combatEnergy: true });
  me.stats.special = withDriveTier ? 1 : 0; // 100% Drive vs 0% Drive under energy ON
  if (withDriveTier) {
    ar.input('me').guardHeld = true;
    ar.step([c], 2, run(c));
    ar.input('me').guardHeld = true;
    ar.input('me').attackHeavy = true;
    ar.step([c], 1, run(c));
    ar.input('me').guardHeld = false;
    ar.input('me').attackHeavy = false;
  } else {
    ar.input('me').attackHeavy = true;
    ar.step([c], 1, run(c));
    ar.input('me').attackHeavy = false;
  }
  ar.step([c], 40, run(c));
  const firstDmg = 500 - foe.stats.hp.cur;

  // Follow-up plain heavy (no guard) proves armedDriveTier was cleared after consumption
  const hpBeforeSecond = foe.stats.hp.cur;
  ar.step([c], 45, run(c));
  ar.input('me').attackHeavy = true;
  ar.step([c], 1, run(c));
  ar.input('me').attackHeavy = false;
  ar.step([c], 40, run(c));
  const secondDmg = hpBeforeSecond - foe.stats.hp.cur;

  return {
    dmg: firstDmg,
    via: hits[0]?.via,
    driveAfter: c.driveOf('me'),
    secondDmg,
  };
}

describe('Drive tier consumption in resolveSwing (Q-2)', () => {
  afterEach(() => {
    resetCombatSlice2ServerFlags();
  });

  it('applies Guard + Heavy Drive tier damage multiplier and clears armedDriveTier after consumption', () => {
    const plain = swingDamage(false);
    const boosted = swingDamage(true);

    expect(plain.dmg).toBeGreaterThan(0);
    expect(boosted.dmg).toBeGreaterThan(plain.dmg);
    expect(boosted.via).toBe('drive:SP-01');
    expect(boosted.driveAfter).toBeLessThan(100);
    expect(boosted.secondDmg).toBe(plain.dmg);
  });
});
