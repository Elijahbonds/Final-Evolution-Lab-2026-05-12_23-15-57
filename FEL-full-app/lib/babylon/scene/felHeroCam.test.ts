import { afterEach, describe, expect, it, vi } from 'vitest';
import { NullEngine, Scene, TargetCamera, Vector3 } from '@babylonjs/core';
import { CameraDirector } from '../core/CameraDirector';
import { FEL_HERO_CAM, FEL_HERO_CAM_COLORS, HITSTOP_MAX_MS, clampHitstopMs, felHeroCamOn, felHeroCamProfile } from './felHeroCam';
import { FEEL_KNOBS } from '@/lib/feel-panel/knobs';
import * as feelMod from '@/lib/feel-panel/feel';

const knob = (v: number) => vi.spyOn(feelMod, 'feel').mockImplementation((id, def) => (id === 'look.felHeroCam' ? v : def));
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });
const legacy = () => vi.stubGlobal('window', { location: { search: '?look=legacy' } });
const WAVE = ['skateboard', 'karate-vs', 'dunk', 'dunkduel'];
const within = (v: number, lo: number, hi: number) => { expect(v).toBeGreaterThanOrEqual(lo); expect(v).toBeLessThanOrEqual(hi); };

describe('look.felHeroCam knob', () => {
  it('is appended after look.felBloom with default 1', () => {
    const ids = FEEL_KNOBS.map((k) => k.id);
    expect(ids.indexOf('look.felHeroCam')).toBeGreaterThan(ids.indexOf('look.felBloom'));
    expect(FEEL_KNOBS.find((k) => k.id === 'look.felHeroCam')?.def).toBe(FEL_HERO_CAM);
    expect(FEL_HERO_CAM).toBe(1);
  });
});

describe('felHeroCamOn gating', () => {
  it('is off by default', () => {
    knob(0);
    for (const m of WAVE) expect(felHeroCamOn(m)).toBe(false);
  });
  it('is on in the first wave only', () => {
    knob(1);
    for (const m of WAVE) expect(felHeroCamOn(m)).toBe(true);
    for (const m of ['kart', 'freerun', null, undefined]) expect(felHeroCamOn(m)).toBe(false);
  });
  it('?look=legacy wins over the knob', () => {
    knob(1); legacy();
    for (const m of WAVE) expect(felHeroCamOn(m)).toBe(false);
  });
});

describe('profile', () => {
  it('normal motion sits in the specified ranges', () => {
    const p = felHeroCamProfile(false);
    within(p.fovPunchDeg, 2, 4); within(p.fovPunchMs, 180, 300);
    within(p.lightHitstopMs, 40, 55); within(p.heavyHitstopMs, 70, 90);
    within(p.shakeAmplitude, 0.04, 0.1); within(p.shakeMs, 80, 140);
    expect(p.flashEnabled).toBe(true);
    expect(p.particleScale).toBe(1);
  });
  it('clamps hit-stop to 90 ms (30 ms reduced)', () => {
    expect(HITSTOP_MAX_MS).toBeLessThanOrEqual(90);
    expect(clampHitstopMs(500, false)).toBe(90);
    expect(clampHitstopMs(48, false)).toBe(48);
    expect(clampHitstopMs(500, true)).toBe(30);
    expect(clampHitstopMs(-5, false)).toBe(0);
  });
  it('palette is locked gold / cyan, no purple', () => {
    expect(FEL_HERO_CAM_COLORS).toEqual({ success: '#FFD700', perfect: '#00E5FF' });
    for (const c of Object.values(FEL_HERO_CAM_COLORS)) {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
      expect(r > 100 && b > 100 && g < Math.min(r, b)).toBe(false);
    }
  });
  it('reduced motion: no shake, flash or punch; calm hit-stop; half particles', () => {
    const p = felHeroCamProfile(true);
    expect([p.shakeAmplitude, p.shakeMs, p.fovPunchDeg, p.fovPunchMs]).toEqual([0, 0, 0, 0]);
    expect(p.flashEnabled).toBe(false);
    expect([p.lightHitstopMs, p.heavyHitstopMs, p.hitstopMaxMs]).toEqual([30, 30, 30]);
    expect(p.particleScale).toBe(0.5);
  });
});

describe('CameraDirector wiring', () => {
  const run = (mode: string | null) => {
    const scene = new Scene(new NullEngine());
    if (mode) scene.metadata = { felModeId: mode };
    const cam = new TargetCamera('c', new Vector3(0, 2, -8), scene);
    const d = new CameraDirector(scene, cam);
    const subj = new Vector3(0, 1, 0), vel = new Vector3(0, 0, 0);
    for (let i = 0; i < 5; i++) d.update(subj, vel, null);
    d.setAir(1); d.pulse(1);
    const trace: number[] = [];
    for (let i = 0; i < 5; i++) { d.update(subj, vel, null); trace.push(cam.fov, cam.position.x, cam.position.y, cam.position.z); }
    return trace;
  };
  it('knob 0 is identical to a mode outside the wave; knob 1 changes the first wave only', () => {
    knob(0);
    const base = run('dunk'), other = run('kart');
    expect(base).toEqual(other);
    knob(1);
    expect(run('kart')).toEqual(other);
    expect(run('dunk')).not.toEqual(base);
  });
  it('?look=legacy leaves the camera untouched with the knob on', () => {
    knob(0);
    const base = run('dunk');
    knob(1); legacy();
    expect(run('dunk')).toEqual(base);
  });
});
