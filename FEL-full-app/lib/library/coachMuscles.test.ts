import { describe, expect, it } from 'vitest';
import { coachMuscles } from '@/scripts/library/coachMuscles';
import { loadLibraryFiles } from './files';

const ALL = loadLibraryFiles();
const by = (id: string) => ALL.find((e) => e.id === id)!;

describe("the owner's muscles on three lifts (2026-12-26)", () => {
  it('every entry on file already has them (a new import or batch must run coachMuscles)', () => {
    const off = ALL.filter((e) => { const c = coachMuscles(e); return c.primaryMuscles.join() !== e.primaryMuscles.join() || c.secondaryMuscles.join() !== e.secondaryMuscles.join(); });
    expect(off.map((e) => e.id)).toEqual([]);
  });
  it('squat, Romanian deadlift and push-up as answered', () => {
    expect(by('barbell-squat').primaryMuscles).toEqual(['quads', 'glutes']);
    expect(by('goblet-squat').primaryMuscles).toEqual(['quads', 'glutes']);
    const rdl = by('romanian-deadlift');
    expect(rdl.primaryMuscles).toEqual(['hamstrings', 'glutes']);
    expect([...rdl.primaryMuscles, ...rdl.secondaryMuscles]).not.toContain('calves');
    expect(by('pushups').primaryMuscles).toEqual(['chest', 'triceps']);
  });
  it('leaves quad rehab and sissy squats alone', () => {
    for (const id of ['slant-board-squat', 'weighted-sissy-squat', 'banded-knee-squat']) expect(by(id).primaryMuscles, id).toEqual(['quads']);
  });
});
