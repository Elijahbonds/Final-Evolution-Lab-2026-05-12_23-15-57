// lane/finish-p6 (phase 6: "each care change the save records is visible on the partner", SANCTUARY-PLAN §3.3): every field a care
// press writes moves the partner's look, the real care rules and the real growth step write it, and nothing here writes the save.
import { describe, expect, it } from 'vitest';
import { createCreaturePartner } from '@/lib/babylon/adventure/partner/defs';
import { emptyAdventureSave, type AdventureSave } from '@/lib/babylon/adventure/contracts';
import { applyCare, freshCare, type CareAction, type CareState } from './care';
import { growFromCare } from './growth';
import { NEUTRAL_LOOK, easeLook, growthLook, stageProgress, type GrowthLook } from './growthLook';
import type { FruitKind } from './layout';

const DAY = 86_400_000;
const T0 = 20_000 * DAY + 10 * 3_600_000;

function partnerSave(): AdventureSave {
  return { ...emptyAdventureSave(T0), partner: createCreaturePartner({ id: 'partner', speciesId: 'cinderpup' }) };
}

/** One care press through the real rules (care.ts applyCare, growth.ts growFromCare), as the mode does it. */
function care(save: AdventureSave, c: CareState, action: CareAction, fruit: FruitKind | undefined, t: number, last: number | null) {
  const r = applyCare(c, action, { nowMs: t, tSec: t / 1000, lastSec: last, fruit });
  const g = r.outcome === 'ok' ? growFromCare(save, action, fruit, t, { train: true, bond: true, scale: 1 }) : null;
  return { save: g ? g.save : save, care: r.state, ok: r.outcome === 'ok' };
}

const diff = (a: GrowthLook, b: GrowthLook): string[] => (Object.keys(a) as (keyof GrowthLook)[]).filter((k) => Math.abs(a[k] - b[k]) > 1e-6);

describe('growth that shows (lane/finish-p6)', () => {
  it('every care press that changes the save changes the look; the look reads the save and never writes it', () => {
    let save = partnerSave();
    let c = freshCare(T0, true);
    c = { ...c, full: 10 };   // room for three fruit under FULL_REFUSE_AT
    let t = T0;
    const presses: Array<[CareAction, FruitKind | undefined]> = [['pet', undefined], ['feed', 'red'], ['play', undefined], ['feed', 'blue'], ['pet', undefined], ['feed', 'gold']];
    for (const [action, fruit] of presses) {
      t += 10_000;
      const before = growthLook(save.partner, c);
      const frozen = JSON.stringify(save);
      const r = care(save, c, action, fruit, t, null);
      expect(JSON.stringify(save)).toBe(frozen);   // growthLook never wrote it
      expect(r.ok).toBe(true);
      const after = growthLook(r.save.partner, r.care);
      expect(diff(before, after).length, `${action} ${fruit ?? ''}`).toBeGreaterThan(0);
      save = r.save; c = r.care;
    }
  });
  it('each field shows on its own part of the body', () => {
    const base = partnerSave().partner!;
    const c0: CareState = { ...freshCare(T0, true), mood: 55, full: 50, aff: 20 };
    const l0 = growthLook(base, c0);
    expect(diff(l0, growthLook(base, { ...c0, full: 90 }))).toEqual(['belly']);
    expect(diff(l0, growthLook(base, { ...c0, mood: 85 })).sort()).toEqual(['headLift', 'spring']);
    expect(diff(l0, growthLook(base, { ...c0, aff: 21 }))).toEqual(['wag']);
    expect(diff(l0, growthLook({ ...base, bond: base.bond + 0.5 }, c0))).toEqual(['warmth']);
    const xp = { ...base, creature: { ...base.creature!, xp: 3 } };
    expect(diff(l0, growthLook(xp, c0))).toEqual(['size']);
    expect(stageProgress(xp)).toBeCloseTo(3 / 25);
    const strong = { ...base, attrs: { ...base.attrs, power: base.attrs.power + 2 } };
    expect(diff(l0, growthLook(strong, c0))).toEqual(['mass']);
    const quick = { ...base, attrs: { ...base.attrs, speed: base.attrs.speed + 2 } };
    expect(diff(l0, growthLook(quick, c0))).toEqual(['legs']);
    const calm = { ...base, attrs: { ...base.attrs, mental: base.attrs.mental + 2 } };
    expect(diff(l0, growthLook(calm, c0))).toEqual(['crest']);
  });
  it('bounded: a full, happy, five-heart, full-bond partner stays a believable size and shape', () => {
    const p = partnerSave().partner!;
    const l = growthLook({ ...p, bond: 100, creature: { ...p.creature!, xp: 24.9 } }, { ...freshCare(T0, true), mood: 100, full: 100, aff: 100 });
    expect(l.size).toBeLessThanOrEqual(1.17);
    expect(l.belly).toBeLessThanOrEqual(1.12 + 1e-9);
    expect(l.wag).toBeLessThanOrEqual(1.3 + 1e-9);
    expect(l.warmth).toBeLessThanOrEqual(0.24 + 1e-9);
    // a character partner gets the care cues only; no partner and no care is the body as built
    expect(growthLook(null, null)).toEqual(NEUTRAL_LOOK);
  });
  it('eases in over about a third of a second, never in a snap', () => {
    const cur = { ...NEUTRAL_LOOK };
    const want = { ...NEUTRAL_LOOK, belly: 1.12 };
    easeLook(cur, want, 1 / 60);
    expect(cur.belly).toBeGreaterThan(1);
    expect(cur.belly).toBeLessThan(1.02);
    for (let i = 0; i < 30; i++) easeLook(cur, want, 1 / 60);
    expect(cur.belly).toBeGreaterThan(1.1);
  });
});
