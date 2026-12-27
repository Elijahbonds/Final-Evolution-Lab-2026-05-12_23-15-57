import { describe, expect, it, afterEach } from 'vitest';
import { Vector3 } from '@babylonjs/core';
import { setFeelUser, setFeelSession, setFeelOverride, resetFeelForTests } from '@/lib/feel-panel/feel';
import { MOODS } from './moods';
import { p5KeyLightOn, phase5KeyMood, phase5ShadowDarkness } from './phase5KeyLight';

const setFeel = (id: string, v: number) => { setFeelUser(true); setFeelSession(null); setFeelOverride(id, v); };
const resetFeel = () => resetFeelForTests();

describe('#25 One clear key light per time of day (look.p5KeyLight)', () => {
  afterEach(() => {
    resetFeel();
  });

  it('switch 0: off for all modes and MOODS[mood] stays unchanged for volleyball', () => {
    expect(p5KeyLightOn('volleyball')).toBe(false);
    expect(MOODS.goldenHour.sunIntensity).toBe(2.4);
    expect(MOODS.goldenHour.hemiIntensity).toBe(0.75);
  });

  it('switch 1, volleyball goldenHour: uses Phase 5 key mood, shadow darkness, and never mutates MOODS', () => {
    setFeel('look.p5KeyLight', 1);
    expect(p5KeyLightOn('volleyball')).toBe(true);
    const m = phase5KeyMood('goldenHour', MOODS.goldenHour);
    const expectedDir = new Vector3(-0.62, -0.5, -0.6).normalize();
    const actualDir = new Vector3(...m.sunDir).normalize();
    expect(actualDir.subtract(expectedDir).length()).toBeLessThan(1e-4);
    expect(m.sunIntensity).toBeCloseTo(2.8, 4);
    expect(m.hemiIntensity).toBeCloseTo(0.6, 4);
    expect(m.sun).toBe('#ffbc72');
    expect(m.sky).toBe('#b8d8e6');
    expect(m.ground).toBe('#8a6a48');
    expect(phase5ShadowDarkness('goldenHour')).toBeCloseTo(0.32, 4);
    expect(MOODS.goldenHour.sunIntensity).toBe(2.4);
  });

  it('switch 1: blocked modes (dunk, dunkduel, karate) and one-look modes (tennis, karate-vs, skateboard) stay unchanged', () => {
    setFeel('look.p5KeyLight', 1);
    for (const m of ['dunk', 'dunkduel', 'karate', 'tennis', 'karate-vs', 'skateboard']) {
      expect(p5KeyLightOn(m), m).toBe(false);
    }
  });
});
