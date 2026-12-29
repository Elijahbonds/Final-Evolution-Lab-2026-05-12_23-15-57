import { afterEach, describe, expect, it } from 'vitest';
import {
  COMBAT_BARS_ON, COMBAT_CUTINS_ON, COMBAT_ENERGY_ON, COMBAT_KO_BURST_ON, COMBAT_LOCK_HUD_ON, COMBAT_REACT_ON,
  combatBarsOn, combatCutinsOn, combatEnergyOn, combatKoBurstOn, combatLockHudOn, combatReactOn,
  resetCombatSlice2ServerFlags, setCombatSlice2ServerFlags,
} from './barsTuning';

describe('FEL Quality Phase 3 Slice 2 switch contract', () => {
  afterEach(() => resetCombatSlice2ServerFlags());

  it('defaults 5 switches to 0 / OFF and the KO light burst to 1 (owner, 2026-12-29)', () => {
    expect([COMBAT_BARS_ON, COMBAT_REACT_ON, COMBAT_LOCK_HUD_ON, COMBAT_ENERGY_ON, COMBAT_CUTINS_ON, COMBAT_KO_BURST_ON]).toEqual([0, 0, 0, 0, 0, 1]);
    expect(combatBarsOn()).toBe(false);
    expect(combatReactOn()).toBe(false);
    expect(combatLockHudOn()).toBe(false);
    expect(combatEnergyOn()).toBe(false);
    expect(combatCutinsOn()).toBe(false);
    expect(combatKoBurstOn()).toBe(true);
  });

  it('enforces energy -> bars and cutins -> energy dependencies', () => {
    setCombatSlice2ServerFlags({ combatEnergy: true, combatCutins: true });
    expect(combatEnergyOn()).toBe(false);
    expect(combatCutinsOn()).toBe(false);

    setCombatSlice2ServerFlags({ combatBars: true });
    expect(combatEnergyOn()).toBe(true);
    expect(combatCutinsOn()).toBe(true);

    setCombatSlice2ServerFlags({ combatEnergy: false });
    expect(combatEnergyOn()).toBe(false);
    expect(combatCutinsOn()).toBe(false);
  });
});
