// The owner's answers of 2026-12-29 on Neck Press and Leg Lift (scripts/library/ownerEntries.ts): what they light, and who may see them.
import { describe, expect, it } from 'vitest';
import { OWNER_ENTRIES, ownerEntry } from '@/scripts/library/ownerEntries';
import { loadLibraryFiles } from './files';
import { demoFor, muscleMap } from './demo';
import { buildIndex, search } from './search/engine';

const ALL = loadLibraryFiles(), by = (id: string) => ALL.find((e) => e.id === id)!;
const found = (q: string, youth: boolean) => search(buildIndex(ALL), q, {}, { youth }).hits.map((h) => h.entry.id);

describe("the owner's Neck Press and Leg Lift", () => {
  it('Neck Press lights the neck, Leg Lift the abs, and nothing else', () => {
    expect([by('neck-press').primaryMuscles, by('neck-press').secondaryMuscles]).toEqual([['neck'], []]);
    expect([by('leg-lift').primaryMuscles, by('leg-lift').secondaryMuscles]).toEqual([['abs'], []]);
    for (const id of ['neck-press', 'leg-lift']) { const m = muscleMap(by(id)); expect(m.primary.length, id).toBeGreaterThan(0); expect(m.secondary, id).toEqual([]); }
  });
  it('Neck Press is for adults only: under 18 the search never shows it, an adult finds it', () => {
    expect(by('neck-press').youthOk).toBe(false);
    expect(found('neck press', false)).toContain('neck-press');
    expect(found('neck press', true)).not.toContain('neck-press');
  });
  it('Leg Lift stays open to everyone', () => {
    expect(by('leg-lift').youthOk).toBe(true);
    expect(found('leg lift', true)).toContain('leg-lift');
  });
  it('the files hold exactly what the owner said, so a re-import of the seed changes nothing', () => {
    for (const id of Object.keys(OWNER_ENTRIES)) expect(ownerEntry(by(id)), id).toEqual(by(id));
    expect(demoFor(by('neck-press'))?.clip).toBe('ex_neck_hold_side');
    expect(demoFor(by('leg-lift'))?.clip).toBe('ex_leg_raise_floor');
  });
});
