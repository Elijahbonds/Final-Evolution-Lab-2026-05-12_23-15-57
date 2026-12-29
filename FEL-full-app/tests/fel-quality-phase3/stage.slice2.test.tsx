import { describe, expect, it, afterEach, beforeEach, vi } from 'vitest';
import {
  combatBarsOn,
  combatReactOn,
  combatLockHudOn,
  combatEnergyOn,
  combatCutinsOn,
  combatKoBurstOn,
  resetCombatSlice2ServerFlags,
} from '@/lib/babylon/adventure/combat/barsTuning';

const capturedEffects: Array<() => void | (() => void)> = [];

vi.mock('react', async () => {
  const actual = await vi.importActual<typeof import('react')>('react');
  return {
    ...actual,
    useEffect: (fn: () => void | (() => void)) => { capturedEffects.push(fn); },
    useRef: <T,>(v: T) => ({ current: v }),
    useState: <T,>(v: T | (() => T)) => [typeof v === 'function' ? (v as () => T)() : v, () => {}] as const,
    useSyncExternalStore: <T,>(_sub: unknown, snap: () => T) => snap(),
  };
});
vi.mock('@/lib/babylon', () => ({
  runMode: vi.fn(),
  InputBus: vi.fn(),
}));
vi.mock('@/lib/babylon/modes/registry', () => ({
  MODES: { adventure: {} },
}));

import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { AdventureStoryStage } from '@/app/play/adventure/stage';

describe('AdventureStoryStage Slice 2 server flag wiring (Q-1)', () => {
  beforeEach(() => { setFeelUser(true); setFeelSession(null); setFeelOverride('combat.koBurst', 0); });   // on by its knob since 2026-12-29
  afterEach(() => {
    resetFeelForTests();
    capturedEffects.length = 0;
    resetCombatSlice2ServerFlags();
  });

  it('enables all 6 Slice 2 readers from props on mount and resets all 6 on unmount', () => {
    expect(combatBarsOn()).toBe(false);
    expect(combatReactOn()).toBe(false);
    expect(combatLockHudOn()).toBe(false);
    expect(combatEnergyOn()).toBe(false);
    expect(combatCutinsOn()).toBe(false);
    expect(combatKoBurstOn()).toBe(false);   // its knob held at 0 here: what is tested is the server's flag

    AdventureStoryStage({
      signedIn: false,
      combatBars: true,
      combatReact: true,
      combatLockHud: true,
      combatEnergy: true,
      combatCutins: true,
      combatKoBurst: true,
    });

    const cleanups: Array<() => void> = [];
    for (const fx of capturedEffects) {
      try {
        const ret = fx();
        if (typeof ret === 'function') cleanups.push(ret);
      } catch {
        // Ignore browser-only effects (window/canvas) in node env
      }
    }

    expect(combatBarsOn()).toBe(true);
    expect(combatReactOn()).toBe(true);
    expect(combatLockHudOn()).toBe(true);
    expect(combatEnergyOn()).toBe(true);
    expect(combatCutinsOn()).toBe(true);
    expect(combatKoBurstOn()).toBe(true);

    for (const cleanup of cleanups) {
      try { cleanup(); } catch { /* ignore */ }
    }

    expect(combatBarsOn()).toBe(false);
    expect(combatReactOn()).toBe(false);
    expect(combatLockHudOn()).toBe(false);
    expect(combatEnergyOn()).toBe(false);
    expect(combatCutinsOn()).toBe(false);
    expect(combatKoBurstOn()).toBe(false);   // its knob held at 0 here: what is tested is the server's flag
  });
});
