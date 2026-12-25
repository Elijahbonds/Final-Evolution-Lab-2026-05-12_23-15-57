import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { HELPER, LEVEL, MUSCLE_TIMING, QUIET_PARTS, levelAt, levels, musclePlan } from './muscleTiming';
import { MUSCLE_LAYER } from './muscleLayerKnob';
import { MUSCLES } from './vocab';
import { MUSCLE_PLAIN, plainLabel } from './musclePlain';

// a squat's knee as the loop moves it: straight 170°, down in 1.1 s, 0.25 s at the bottom (70°), up in 0.9 s, 0.45 s standing
const SEC = 2.7, N = 54, ease = (u: number) => u * u * (3 - 2 * u);
const knee = Array.from({ length: N }, (_, i) => { const t = (i / N) * SEC; return t < 1.1 ? 170 - 100 * ease(t / 1.1) : t < 1.35 ? 70 : t < 2.25 ? 70 + 100 * ease((t - 1.35) / 0.9) : 170; });
const at = (c: readonly number[], sec: number) => levelAt(c, sec / SEC);

describe('muscleTiming (lane/muscle-view)', () => {
  it('a muscle is brightest while it opens its joint, dimmer giving way, and nearly dark standing', () => {
    const c = levels(knee, SEC); const up = at(c, 1.8), down = at(c, 0.55), stand = at(c, 2.5), bottom = at(c, 1.22);
    expect(up).toBeGreaterThan(0.9); expect(down).toBeGreaterThan(0.35); expect(down).toBeLessThan(0.6); expect(stand).toBeLessThan(0.2);
    expect(up).toBeGreaterThan(bottom); expect(bottom).toBeGreaterThan(stand); expect(Math.max(...c)).toBeLessThanOrEqual(1); expect(Math.min(...c)).toBeGreaterThan(0);
  });
  it('the colour follows the effort: strongest coming out of the bottom, less near the top', () => {
    const c = levels(knee, SEC); expect(at(c, 1.7)).toBeGreaterThan(at(c, 2.05) + 0.05); expect(at(c, 0.8)).toBeGreaterThan(at(c, 0.3));
  });
  it('every muscle the library names has plain words, and the label holds two at most', () => {
    for (const m of MUSCLES) { expect(MUSCLE_PLAIN[m.id].name.length, m.id).toBeLessThan(30); expect(MUSCLE_PLAIN[m.id].does, m.id).toMatch(/^[A-Z][^!]{5,60}\.$/); }
    expect(plainLabel(['quads'])).toBe('Front of the thighs'); expect(plainLabel(['quads', 'glutes', 'calves'])).toBe('Front of the thighs and butt');
  });
  it('never jumps: it comes on over more than one drawn frame', () => {
    const c = levels(knee, SEC); for (let i = 0; i < N; i++) expect(Math.abs(c[i] - c[(i + 1) % N])).toBeLessThan(0.36);
  });
  it('a joint that does not move means a hold, evenly lit', () => { expect(new Set(levels(knee.map(() => 90), SEC))).toEqual(new Set([LEVEL.hold])); });
  it('a push-up lights the front of the shoulder, not all of it; the chest leads', () => {
    const p = musclePlan('ex_pushup', { primary: ['chest'], secondary: ['delts', 'triceps'] }, { elbow: knee }, SEC);
    expect(p.quiet).toEqual(QUIET_PARTS.ex_pushup); expect(p.muscles.every((m) => m.curve)).toBe(true); expect(p.phase!.filter((x) => x === 'work').length).toBeGreaterThan(8); expect(p.phase![Math.round((0.55 / SEC) * N)]).toBe('ease');
  });
  it('a loop that was not checked says which muscles, and nothing about when', () => {
    const p = musclePlan('ex_curl', { primary: ['biceps'], secondary: ['forearms'] }, { elbow: knee }, SEC); expect(p.phase).toBeNull(); expect(p.muscles.map((m) => m.curve)).toEqual([null, null]);
  });
  it('names real muscles only, and a helper is always dimmer than a main muscle', () => {
    const keys = new Set(Object.values(MUSCLES).map((m) => (m as { anatomyKey: string }).anatomyKey)); for (const t of Object.values(MUSCLE_TIMING)) for (const k of Object.keys(t)) expect(keys.has(k), k).toBe(true); expect(HELPER).toBeLessThan(0.8);
  });
  it('ships off, and at 0 the stage only reaches the layer through a lazy import', () => {
    expect(MUSCLE_LAYER).toBe(0); const stage = readFileSync('components/library/exercise-stage.tsx', 'utf8');
    expect(stage).toMatch(/import type \{ MuscleLayerHandle \}/); expect(stage.match(/muscleLayer'/g)?.length).toBe(2); expect(stage).toContain("import('@/lib/babylon/library/muscleLayer')");
  });
});
