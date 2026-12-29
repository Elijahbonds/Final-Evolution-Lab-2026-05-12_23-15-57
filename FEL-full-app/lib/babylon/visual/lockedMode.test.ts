// Karate Endless looks and plays as it did before lane/magic-fx (owner, 2026-12-29): the shared files leave it alone, and the other modes keep what was mended.
import { afterEach, describe, expect, it } from 'vitest';
import { FreeCamera, MeshBuilder, NullEngine, PBRMaterial, Scene, Vector3, VertexBuffer, type StandardMaterial } from '@babylonjs/core';
import { installOffscreenShim } from '../../../tests/helpers/canvasShim';
import { resetFeelOverride, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { mountCombatFx } from '../combat/combatFx';
import { surfaceKitMesh } from './kitSurfaces';
import { fxKitOf } from './magicFx/kit';
import { modeIsLocked } from './lockedMode';

installOffscreenShim();
const OTHERS = ['karate-vs', 'showdown', 'duel', 'mixed-combat'];
const mk = (felModeId?: string): Scene => { const s = new Scene(new NullEngine()); s.metadata = { felTier: 'mobile', felModeId }; new FreeCamera('c', new Vector3(0, 2, -6), s); return s; };
const ALL = ['fx.magicOne', 'fx.hitsOne', 'fx.fightOne', 'fx.clearOne', 'fx.auraOne'];
afterEach(() => { for (const k of ALL) resetFeelOverride(k); setFeelUser(false); });

describe('the locked mode', () => {
  it('is Karate Endless and no other', () => { expect(modeIsLocked(mk('karate'))).toBe(true); for (const m of [...OTHERS, undefined]) expect(modeIsLocked(mk(m)), String(m)).toBe(false); });
  it('keeps the crack material it had on a phone: its own copies, not the painted texture; the others wear the painted one', () => {
    const wears = (id: string): boolean => { const s = mk(id); mountCombatFx(s); const m = s.getMeshByName('cfx_cracks')!.material as StandardMaterial, own = s.getMaterialByName('cfx_crack_m_0') as StandardMaterial, r = m.opacityTexture === own.opacityTexture; s.dispose(); return r; };
    expect(wears('karate')).toBe(false); for (const m of OTHERS) expect(wears(m), m).toBe(true);
  });
  it('keeps its kit models as they were loaded, tangents and all; the others lose the tangents nothing reads', () => {
    const left = (id: string): boolean => { const s = mk(id), b = MeshBuilder.CreateBox('column', { size: 1 }, s); b.material = new PBRMaterial('colormap', s); b.setVerticesData(VertexBuffer.TangentKind, new Float32Array(24 * 4)); surfaceKitMesh(s, b, 'mini-arena', 'column'); const r = b.isVerticesDataPresent(VertexBuffer.TangentKind); s.dispose(); return r; };
    expect(left('karate')).toBe(true); for (const m of OTHERS) expect(left(m), m).toBe(false);
  });
  it('never builds the new effects, with every switch of theirs on: hits, slams, smoke, debris, the blink and the aura are the old ones', () => {
    setFeelUser(true); setFeelSession(null); for (const k of ALL) expect(setFeelOverride(k, 1), k).not.toBeNull();
    const s = mk('karate'), fx = mountCombatFx(s), at = new Vector3(0, 1, 0); fx.hit(at, { x: 0, z: 2 }, 'special'); fx.slam(at, 1); fx.puff(at); fx.debris(at); fx.blink(at, new Vector3(3, 0, 0)); fx.aura('me', s.getTransformNodeByName('cfx_dock')!, 1, '#ffd36b'); for (let i = 0; i < 30; i++) fx.tick(1 / 60);
    expect(fxKitOf(s) === null).toBe(true); expect(s.getMeshByName('cfx_aura_me')!.isEnabled()).toBe(true); expect(s.particleSystems.some((p) => p.name.startsWith('cfx_star_') && p.manualEmitCount > 0)).toBe(true); s.dispose();
  });
});
