// Karate Endless plays and looks as it does on main (owner, 2026-12-29: "exactly as it is"): none of this lane's effects reaches it, whatever their switches say.
import { afterEach, describe, expect, it } from 'vitest';
import { FreeCamera, NullEngine, Scene, Vector3 } from '@babylonjs/core';
import { installOffscreenShim } from '../../../../tests/helpers/canvasShim';
import { resetFeelOverride, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { mountCombatFx } from '../../combat/combatFx';
import { fxKitOf } from './kit';

installOffscreenShim();
const mk = (felModeId?: string): Scene => { const s = new Scene(new NullEngine()); s.metadata = { felTier: 'mobile', felModeId }; new FreeCamera('c', new Vector3(0, 2, -6), s); return s; };
const ALL = ['fx.magicOne', 'fx.hitsOne', 'fx.fightOne', 'fx.clearOne', 'fx.auraOne'];
afterEach(() => { for (const k of ALL) resetFeelOverride(k); setFeelUser(false); });

describe('Karate Endless', () => {
  it('never builds the new effects, with every switch of theirs on: hits, slams, smoke, debris, the blink and the aura are the old ones', () => {
    setFeelUser(true); setFeelSession(null); for (const k of ALL) expect(setFeelOverride(k, 1), k).not.toBeNull();
    const s = mk('karate'), fx = mountCombatFx(s), at = new Vector3(0, 1, 0); fx.hit(at, { x: 0, z: 2 }, 'special'); fx.slam(at, 1); fx.puff(at); fx.debris(at); fx.blink(at, new Vector3(3, 0, 0)); fx.aura('me', s.getTransformNodeByName('cfx_dock')!, 1, '#ffd36b'); for (let i = 0; i < 30; i++) fx.tick(1 / 60);
    expect(fxKitOf(s) === null).toBe(true); expect(s.getMeshByName('cfx_aura_me')!.isEnabled()).toBe(true); expect(s.particleSystems.some((p) => p.name.startsWith('cfx_star_') && p.manualEmitCount > 0)).toBe(true); s.dispose();
  });
});
