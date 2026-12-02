// Growth that shows (slice 3, docs/SANCTUARY-PLAN.md §4's bar): a headless month of daily care per species and diet. Stages arrive on
// the Garden's thresholds over days, never more than one a day; the diet picks the line; the same care replays the same partner; a
// diet the species does not take to grows nothing.
import { describe, expect, it } from 'vitest';
import { createCreaturePartner, createCharacterPartner } from '@/lib/babylon/adventure/partner/defs';
import type { PartnerDef } from '@/lib/babylon/adventure/contracts';
import type { CareAction } from './care';
import type { FruitKind } from './layout';
import {
  CARE_BOND_DAY, SANCTUARY_CARE_BOND_ON, SANCTUARY_CARE_TRAIN_ON, SANCTUARY_CARE_TRAIN_SCALE, SANCTUARY_TRAIN_DAY_XP, branchOf, careEvent, careTrain, gains,
  growFromCare, readBondDay, readTrainDay, type TrainDay,
} from './growth';
import { emptyAdventureSave } from '@/lib/babylon/adventure/contracts';
import { adventureSavePolicy } from '@/lib/babylon/adventure/save/policy';
import { storeAdventureSave, type SaveStorage } from '@/lib/babylon/adventure/save/deviceStore';
import { FEEL_KNOB_BY_ID } from '@/lib/feel-panel/knobs';
import { GardenKeeper } from './save';

type Diet = { action: CareAction; fruit?: FruitKind };
/** Thirty days of six care actions a day; the stage each evening. */
function month(speciesId: string, diet: Diet): { def: PartnerDef; stages: number[] } {
  let def = createCreaturePartner({ id: 'partner', speciesId })!;
  let today: TrainDay = { day: 0, xp: 0 };
  const stages: number[] = [];
  for (let day = 1; day <= 30; day++) {
    for (let i = 0; i < 6; i++) {
      const r = careTrain(def, careEvent(diet.action, diet.fruit, SANCTUARY_CARE_TRAIN_SCALE), day, today);
      def = r.def; today = r.day;
    }
    stages.push(def.creature!.stage);
  }
  return { def, stages };
}

const firstDay = (stages: number[], s: number) => stages.findIndex((x) => x >= s) + 1;

describe('care trains the partner (sanctuary.careTrainOn)', () => {
  const cases: Array<[string, Diet, 'war' | 'swift' | 'sage']> = [
    ['cinderpup', { action: 'feed', fruit: 'red' }, 'war'],
    ['cinderpup', { action: 'play' }, 'swift'],
    ['strideraptor', { action: 'feed', fruit: 'blue' }, 'swift'],
    ['strideraptor', { action: 'feed', fruit: 'gold' }, 'sage'],
    ['gardenite', { action: 'pet' }, 'sage'],
    ['gardenite', { action: 'feed', fruit: 'gold' }, 'sage'],
  ];
  for (const [sp, diet, line] of cases) {
    it(`${sp} raised on ${diet.fruit ?? diet.action}: stage 1 in days, stage 2 in about a week or two, the ${line} line`, () => {
      const { def, stages } = month(sp, diet);
      const s1 = firstDay(stages, 1), s2 = firstDay(stages, 2);
      expect(s1).toBeGreaterThanOrEqual(3);
      expect(s1).toBeLessThanOrEqual(8);
      expect(s2).toBeGreaterThan(s1);
      expect(s2).toBeLessThanOrEqual(20);
      for (let d = 1; d < stages.length; d++) expect(stages[d] - stages[d - 1]).toBeLessThanOrEqual(1);
      expect(branchOf(def)).toBe(line);
    });
  }

  it('the same care replays the same partner', () => {
    expect(month('strideraptor', { action: 'play' }).def).toEqual(month('strideraptor', { action: 'play' }).def);
  });

  it('two partners of one species raised differently look different', () => {
    expect(branchOf(month('cinderpup', { action: 'feed', fruit: 'red' }).def)).not.toBe(branchOf(month('cinderpup', { action: 'play' }).def));
  });

  it('a diet the species does not take to grows nothing (a pup cares little for blue fruit)', () => {
    const { def, stages } = month('cinderpup', { action: 'feed', fruit: 'blue' });
    expect(stages.at(-1)).toBe(0);
    expect(Object.values(gains(def)).every((g) => g === 0)).toBe(true);
    expect(branchOf(def)).toBeNull();
  });

  it('one day never trains more than the day\'s cap, however much you care', () => {
    let def = createCreaturePartner({ id: 'partner', speciesId: 'cinderpup' })!;
    let today: TrainDay = { day: 0, xp: 0 };
    for (let i = 0; i < 500; i++) { const r = careTrain(def, careEvent('feed', 'red', 1), 1, today); def = r.def; today = r.day; }
    expect(today.xp).toBeCloseTo(SANCTUARY_TRAIN_DAY_XP, 6);
    expect(def.creature!.stage).toBe(0);
  });

  it('the input is never changed in place; a character partner is not trained here', () => {
    const def = createCreaturePartner({ id: 'partner', speciesId: 'gardenite' })!;
    const before = JSON.stringify(def);
    careTrain(def, careEvent('pet', undefined, 1), 1, { day: 0, xp: 0 });
    expect(JSON.stringify(def)).toBe(before);
    const ch = createCharacterPartner({ id: 'partner', creatorSlotId: 'slot-0', element: 'fire' });
    const r = careTrain(ch, careEvent('play', undefined, 1), 1, { day: 0, xp: 0 });
    expect(r.gained).toBe(0);
    expect(r.def).toEqual(ch);
    expect(branchOf(ch)).toBeNull();
  });

  it('a hatchling has no line yet', () => {
    expect(branchOf(createCreaturePartner({ id: 'partner', speciesId: 'cinderpup' })!)).toBeNull();
  });
});

// The owner's pick of 2026-12-01 ("Care makes partners stronger": "Turn it on"): both switches ship ON. The daily caps hold through the
// mode's own step (growFromCare) and the real save, across reloads on the same day; a new day opens a new allowance.
describe('care makes partners stronger (owner 2026-12-01: ON)', () => {
  const DAY = 86_400_000;
  const T = Date.UTC(2026, 11, 1, 9);
  function memory(): SaveStorage { const m = new Map<string, string>(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); } }; }
  const ON = { train: true, bond: true, scale: SANCTUARY_CARE_TRAIN_SCALE };
  /** One visit: load the save, care `n` times, each stored the mode's way. */
  function visit(storage: SaveStorage, now: number, n: number, o = ON) {
    const k = new GardenKeeper({ now: () => now, policy: adventureSavePolicy({ signedIn: false }), storage });
    for (let i = 0; i < n; i++) k.update((sv) => growFromCare(sv, i % 2 ? 'play' : 'feed', 'red', now + i * 1000, o)?.save ?? null);
    return k.doc;
  }
  const seed = (storage: SaveStorage) => storeAdventureSave({ ...emptyAdventureSave(T), partner: createCreaturePartner({ id: 'partner', speciesId: 'cinderpup' }) }, { now: T, policy: adventureSavePolicy({ signedIn: false }), storage });

  it('ships ON: the code constants and the feel knobs agree', () => {
    expect(SANCTUARY_CARE_TRAIN_ON).toBe(1);
    expect(SANCTUARY_CARE_BOND_ON).toBe(1);
    expect(FEEL_KNOB_BY_ID.get('sanctuary.careTrainOn')!.def).toBe(1);
    expect(FEEL_KNOB_BY_ID.get('sanctuary.careBondOn')!.def).toBe(1);
  });

  it('the day\'s caps hold across a reload on the same day (the counts live in the save), and a new day opens a new allowance', () => {
    const storage = memory();
    seed(storage);
    const bond0 = createCreaturePartner({ id: 'partner', speciesId: 'cinderpup' })!.bond;
    visit(storage, T, 300);
    const d1 = visit(storage, T + 3_600_000, 300);   // the same day, a second load
    expect(readTrainDay(d1).xp).toBeCloseTo(SANCTUARY_TRAIN_DAY_XP, 6);
    expect(readBondDay(d1).xp).toBeCloseTo(CARE_BOND_DAY, 6);
    expect(d1.partner!.bond - bond0).toBeCloseTo(CARE_BOND_DAY, 6);
    expect(d1.partner!.creature!.stage).toBe(0);
    const d2 = visit(storage, T + DAY, 300);
    expect(readTrainDay(d2).day).toBe(Math.floor((T + DAY) / DAY));
    expect(d2.partner!.bond - bond0).toBeCloseTo(2 * CARE_BOND_DAY, 6);
    expect(gains(d2.partner!).power + gains(d2.partner!).strength).toBeGreaterThan(gains(d1.partner!).power + gains(d1.partner!).strength);
  });

  it('switched off it does nothing: no partner change, no flag', () => {
    const save = { ...emptyAdventureSave(T), partner: createCreaturePartner({ id: 'partner', speciesId: 'cinderpup' }) };
    expect(growFromCare(save, 'feed', 'red', T, { train: false, bond: false, scale: 1 })).toBeNull();
    expect(growFromCare({ ...save, partner: null }, 'feed', 'red', T, ON)).toBeNull();
  });
});
