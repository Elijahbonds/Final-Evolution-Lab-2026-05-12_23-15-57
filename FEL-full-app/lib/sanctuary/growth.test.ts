// Growth that shows (slice 3, docs/SANCTUARY-PLAN.md §4's bar): a headless month of daily care per species and diet. Stages arrive on
// the Garden's thresholds over days, never more than one a day; the diet picks the line; the same care replays the same partner; a
// diet the species does not take to grows nothing.
import { describe, expect, it } from 'vitest';
import { createCreaturePartner, createCharacterPartner } from '@/lib/babylon/adventure/partner/defs';
import type { PartnerDef } from '@/lib/babylon/adventure/contracts';
import type { CareAction } from './care';
import type { FruitKind } from './layout';
import { SANCTUARY_CARE_TRAIN_SCALE, SANCTUARY_TRAIN_DAY_XP, branchOf, careEvent, careTrain, gains, type TrainDay } from './growth';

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
