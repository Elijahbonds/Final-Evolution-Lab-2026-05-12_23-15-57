// FX-PHONE (lane/fx-phone, 2026-12-05; owner card 21:00 UTC: "Hold 18: trim hot-hand and money-ball effects on phones"). 3-Point on a
// phone with `perf.threePointPhoneFxCap` on fires one particle effect, the net splash (18); the rim's sparks and flame give way to light.
// On a NullEngine: the rim held particle-free makes no particles on any make or fire level, and burns in a crown of flame (a mesh); the
// same rim without the option is exactly the old one (the control: the sparks and flames are still there for it to drop). The mode's
// wiring is held by its source, and the splash by the phone row it must fit.
import { beforeAll, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { FreeCamera, NullEngine, Scene, Vector3 } from '@babylonjs/core';
import { installOffscreenShim } from '../../../tests/helpers/canvasShim';
import { mountRimFx } from './RimFx';
import { PHONE_FLAME_CROWN, phoneCrown, flameRate } from './hoopsLook';
import { EffectsKit } from '../visual/EffectsKit';
import { writeMotionPref } from '../../a11y/reducedMotion';

beforeAll(() => installOffscreenShim());
const RIM = new Vector3(0, 3.05, -0.6);
const rig = (tier = 'mobile') => {
  const scene = new Scene(new NullEngine()); new FreeCamera('cam', new Vector3(0, 3, -8), scene);
  scene.metadata = { felTier: tier, felModeId: 'threepoint' };
  return scene;
};
/** Particles fired or queued, over every system (a burst's count is queued until the system's next update). */
const fired = (s: Scene): number => s.particleSystems.reduce((n, ps) => n + ps.getActiveCount() + Math.max(0, ps.manualEmitCount ?? 0), 0);
const MODE = readFileSync('lib/babylon/modes/ThreePointMode.ts', 'utf8');

describe('3-Point on a phone, held to the net splash (perf.threePointPhoneFxCap)', () => {
  it('the rim held particle-free fires nothing on a perfect or a money make, builds no flame, and keeps its ring of light', () => {
    const s = rig(); const h = mountRimFx(s, RIM, 'mobile', { particleFree: true });
    expect(s.particleSystems.some((p) => p.name === 'hoops_flame')).toBe(false);
    h.make('money'); h.make('big'); h.update(1 / 60);
    expect(fired(s)).toBe(0);
    expect(s.meshes.filter((m) => m.name.startsWith('fr_shock_') && m.isEnabled()).length).toBeGreaterThan(0);   // the light still leaves the iron
    h.streak(4, 4); expect(h.fire).toBe(2);
    for (let i = 0; i < 60; i++) h.update(1 / 60);
    expect(fired(s)).toBe(0);
    h.dispose();
  });

  it('control: the same rim without the option is the old one (sparks on a money make, flames on fire)', () => {
    const s = rig(); const h = mountRimFx(s, RIM, 'mobile');
    h.make('money'); expect(fired(s)).toBeGreaterThan(0);
    h.streak(4, 4);
    expect(s.particleSystems.find((p) => p.name === 'hoops_flame')!.emitRate).toBe(flameRate(2, 'mobile'));
    h.dispose();
  });

  it('on fire, a crown of flame stands on the iron (a mesh): low one short of fire, full on fire, flickering, gone when it breaks', () => {
    const s = rig(); const h = mountRimFx(s, RIM, 'mobile', { particleFree: true });
    const crown = s.getMeshByName('hoops_flamecrown')!;
    expect(crown.isEnabled()).toBe(false);
    h.streak(3, 4); h.update(1 / 60);
    expect(crown.isEnabled()).toBe(true);
    const low = crown.scaling.y;
    h.streak(4, 4);
    const ys: number[] = []; for (let i = 0; i < 120; i++) { h.update(1 / 60); ys.push(crown.scaling.y); }
    expect(Math.min(...ys)).toBeGreaterThan(low);                                   // taller on fire than one short of it
    expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan(0.1);                // it flickers
    expect((crown.material as unknown as { alpha: number }).alpha).toBeGreaterThan(PHONE_FLAME_CROWN.alpha[1]);
    expect(crown.position.y - PHONE_FLAME_CROWN.heightM[2] / 2).toBeCloseTo(RIM.y, 5);   // standing on the iron
    h.streak(0, 4); h.update(1 / 60);
    expect(crown.isEnabled()).toBe(false);
    expect(fired(s)).toBe(0);
    h.dispose();
    expect(s.getMeshByName('hoops_flamecrown')).toBeNull();
    expect(s.textures.some((t) => t.name === 'hoops_flamecrown')).toBe(false);
  });

  it('control: without the option there is no crown (desktop and TV keep their flame particles)', () => {
    const s = rig('desktop'); const h = mountRimFx(s, RIM, 'desktop');
    h.streak(4, 4); h.update(1 / 60);
    expect(s.getMeshByName('hoops_flamecrown')).toBeNull();
    h.dispose();
  });

  it('reduced motion: the crown stands still at its height', () => {
    expect(phoneCrown(2, false, 0.3)).toEqual({ height: PHONE_FLAME_CROWN.heightM[2], alpha: PHONE_FLAME_CROWN.alpha[2] });
    expect(phoneCrown(0, true, 1)).toEqual({ height: 0, alpha: 0 });
    writeMotionPref('reduce');
    try {
      const s = rig(); const h = mountRimFx(s, RIM, 'mobile', { particleFree: true });
      const crown = s.getMeshByName('hoops_flamecrown')!;
      h.streak(4, 4);
      const ys: number[] = []; for (let i = 0; i < 90; i++) { h.update(1 / 60); ys.push(crown.scaling.y); }
      expect(Math.max(...ys) - Math.min(...ys)).toBeLessThan(1e-9);
      expect(crown.rotation.y).toBe(0);
      h.dispose();
    } finally { writeMotionPref('system'); }
  });

  it('the one effect left, the net splash, fits the 3-Point phone row (18)', () => {
    const s = rig();
    const ps = EffectsKit.burst(s, RIM, 'net');
    const row = (JSON.parse(readFileSync('lib/babylon/config/mobileBudget.json', 'utf8')) as { modes: Record<string, { budget: { particles: number }; measured: { particles: number } }> }).modes.threepoint;
    expect(ps.manualEmitCount).toBe(18);
    expect(row.budget.particles).toBe(18);
    expect(ps.manualEmitCount).toBeLessThanOrEqual(row.budget.particles);
    expect(row.measured.particles).toBeLessThanOrEqual(row.budget.particles);
  });

  it('ThreePointMode: the cap is read on the phone tier only, and gates the trail, the sparks, the rim and the hot halo', () => {
    expect(MODE).toMatch(/phoneFx = \(ctx\.scene\.metadata as \{ felTier\?: string \} \| null\)\?\.felTier === 'mobile' && feel\('perf\.threePointPhoneFxCap', THREE_POINT_PHONE_FX_CAP\) >= 0\.5;/);
    expect(MODE).toMatch(/if \(phoneFx && level !== 'off'\) return;/);
    expect(MODE).toMatch(/if \(!phoneFx\) EffectsKit\.burst\(ctx\.scene, RIM, 'sparks'\)/);
    expect(MODE).toMatch(/\{ particleFree: phoneFx \}/);
    expect(MODE).toMatch(/hotHalos = phoneFx \? mountBallHalos\(ctx\.scene, HOT_HALO_HEX, HOT_HALO_SIZE\) : null;/);
    expect(MODE).toMatch(/const glowHot = phoneFx && f\.hot && !f\.money;/);
    expect(MODE).toMatch(/if \(phoneFx\) hotMatFor\(mesh\.material\);/);   // the glow's clone is made when the skin lands, before any batch plugin (a later clone threw)
    expect(MODE).toMatch(/f\.money \? p\.money : glowHot \? hotMatFor\(p\.base\) : p\.base/);
    expect(MODE).toMatch(/hotHalos\?\.set\(f\.mesh, f\.hot && !f\.money\);/);
    // every other particle 3-Point fires is the net splash: the bursts in the mode are the net's and the gated sparks
    const bursts = [...MODE.matchAll(/EffectsKit\.burst\(([^;]*?)\)/g)].map((m) => m[1]);
    expect(bursts.length).toBe(2);
    expect(bursts.filter((b) => /'net'/.test(b)).length).toBe(1);
  });
});
