// lane/rewards-c (R4, rewards.trainDayPartner): THE HEADLESS SIM, the proof the switch ships on.
//   1. The caps hold: care and training together never give more than 7 training XP or 2 bond in a (UTC) day, over a long random run
//      of visits, training days, missed days, several visits a day and any amount of care.
//   2. The pace: a train-only player reaches stage 1 in about 7 days (exactly 7 here); care + training in about 4 (exactly 4), the
//      same day as care alone today. For every species.
//   3. No key outside sanctuary.* changes: a visit's training writes only the partner and the save's `sanctuary.*` flags.
// Plus: a day pays once; up to 3 days back; the lean follows the kind; a character partner gets its bond only; both switches off: nothing.
import { describe, expect, it } from 'vitest';
import { emptyAdventureSave, type AdventureSave, type PartnerDef } from '@/lib/babylon/adventure/contracts';
import { createCreaturePartner, speciesById } from '@/lib/babylon/adventure/partner/defs';
import type { TrainingKind } from '@/lib/training-day/core';
import { ptDay } from '@/lib/wallet/dailyKey';
import { CARE_BOND_DAY, CARE_FAMILY, SANCTUARY_TRAIN_DAY_XP, branchOf, gains, growFromCare } from './growth';
import { TRAIN_DAY_BACK, TRAIN_DAY_BOND, TRAIN_DAY_FLAG, TRAIN_DAY_XP, dueDays, familyFor, growFromTraining, trainedWithText } from './trainDay';
import type { CareAction } from './care';
import type { FruitKind } from './layout';

const SPECIES = ['cinderpup', 'strideraptor', 'gardenite'] as const;
const ON = { train: true, bond: true };
const DAY_MS = 86_400_000;
/** Noon in California on day n of the sim (20:00 UTC: the Pacific date and the UTC date are the same date). */
const noon = (n: number, h = 20): number => Date.UTC(2026, 0, 5 + n, h);

const xpOf = (d: PartnerDef | null | undefined): number => ((d?.creature as { xp?: number } | undefined)?.xp ?? 0);
const stageOf = (d: PartnerDef | null | undefined): number => d?.creature?.stage ?? 0;

function saveWith(speciesId: string): AdventureSave {
  const s = emptyAdventureSave(0);
  s.partner = createCreaturePartner({ id: 'partner', speciesId })!;
  return s;
}

/** The care that feeds this species (a fruit or play the species has a family for), as the garden's own growFromCare does it. */
function careFor(speciesId: string): { action: CareAction; fruit?: FruitKind } {
  const fams = new Set(speciesById(speciesId)!.garden.trainingBias.map((b) => b.modeFamily));
  for (const k of ['red', 'blue', 'gold'] as const) if (fams.has(CARE_FAMILY[k].family)) return { action: 'feed', fruit: k };
  return { action: 'play' };
}

function care(save: AdventureSave, speciesId: string, nowMs: number, times: number): AdventureSave {
  const c = careFor(speciesId);
  let s = save;
  for (let i = 0; i < times; i++) s = growFromCare(s, c.action, c.fruit, nowMs + i * 1000, { ...ON, scale: 1 })?.save ?? s;
  return s;
}

function visit(save: AdventureSave, nowMs: number, days: Array<{ day: string; kinds: TrainingKind[] }>): AdventureSave {
  return growFromTraining(save, { today: ptDay(new Date(nowMs)), days }, nowMs, ON)?.save ?? save;
}

/** Days (1-based) until stage 1 for a routine. */
function daysToStage1(speciesId: string, routine: { train: boolean; care: boolean }): number {
  let s = saveWith(speciesId);
  for (let n = 1; n <= 30; n++) {
    const t = noon(n);
    if (routine.train) s = visit(s, t, [{ day: ptDay(new Date(t)), kinds: ['conditioning'] }]);
    if (routine.care) s = care(s, speciesId, t + 60_000, 12);
    if (stageOf(s.partner) >= 1) return n;
  }
  return Infinity;
}

describe('R4: your partner trains with you (headless sim)', () => {
  it('the pace: train only reaches stage 1 on day 7; care + training on day 4, the same day as care alone', () => {
    const rows: string[] = [];
    for (const sp of SPECIES) {
      const trainOnly = daysToStage1(sp, { train: true, care: false });
      const careOnly = daysToStage1(sp, { train: false, care: true });
      const both = daysToStage1(sp, { train: true, care: true });
      rows.push(`${sp}: train only ${trainOnly}, care only ${careOnly}, care + train ${both}`);
      expect(trainOnly, sp).toBe(7);
      expect(careOnly, sp).toBe(4);
      expect(both, sp).toBe(careOnly);
    }
    console.log(`[rewards-c sim] days to stage 1\n  ${rows.join('\n  ')}`);
  });

  it('a training day gives exactly 4 XP and 1 bond, and care tops up only the last 3 XP and 1 bond of the day', () => {
    for (const sp of SPECIES) {
      const t = noon(1);
      const a = visit(saveWith(sp), t, [{ day: ptDay(new Date(t)), kinds: ['jump'] }]);
      expect(xpOf(a.partner), sp).toBeCloseTo(TRAIN_DAY_XP, 6);
      expect(a.partner!.bond, sp).toBeCloseTo(TRAIN_DAY_BOND, 6);
      const b = care(a, sp, t + 60_000, 20);
      expect(xpOf(b.partner), sp).toBeCloseTo(SANCTUARY_TRAIN_DAY_XP, 6);
      expect(b.partner!.bond, sp).toBeCloseTo(CARE_BOND_DAY, 6);
    }
  });

  it('the caps hold over 120 random days: never more than 7 XP or 2 bond a UTC day, care and training together', () => {
    let seed = 0x5eed;
    const rnd = () => { seed = (seed * 1103515245 + 12345) >>> 0; return seed / 2 ** 32; };
    const kinds: TrainingKind[] = ['jump', 'form', 'strength', 'conditioning', 'mobility'];
    let worstXp = 0, worstBond = 0, credited = 0;
    for (const sp of SPECIES) {
      let s = saveWith(sp);
      const trained: Array<{ day: string; kinds: TrainingKind[] }> = [];
      for (let n = 1; n <= 120; n++) {
        if (rnd() < 0.6) trained.push({ day: ptDay(new Date(noon(n))), kinds: [kinds[Math.floor(rnd() * 5)], kinds[Math.floor(rnd() * 5)]] });
        const xp0 = xpOf(s.partner), bond0 = s.partner!.bond;
        const visits = rnd() < 0.3 ? 0 : 1 + Math.floor(rnd() * 3);   // some days no visit at all; some days three
        for (let v = 0; v < visits; v++) {
          // a visit any time of the UTC day (the Pacific date can be the day before)
          const t = Date.UTC(2026, 0, 5 + n) + Math.floor(rnd() * (DAY_MS - 3_600_000));
          if (rnd() < 0.5) s = care(s, sp, t, Math.floor(rnd() * 8));
          const f0 = s.story.flags[TRAIN_DAY_FLAG];
          s = visit(s, t + 1000, trained);
          if (s.story.flags[TRAIN_DAY_FLAG] !== f0) credited++;
          if (rnd() < 0.5) s = care(s, sp, t + 2000, Math.floor(rnd() * 8));
        }
        worstXp = Math.max(worstXp, xpOf(s.partner) - xp0);
        worstBond = Math.max(worstBond, s.partner!.bond - bond0);
        expect(xpOf(s.partner) - xp0, `${sp} day ${n}`).toBeLessThanOrEqual(SANCTUARY_TRAIN_DAY_XP + 1e-6);
        expect(s.partner!.bond - bond0, `${sp} day ${n}`).toBeLessThanOrEqual(CARE_BOND_DAY + 1e-6);
      }
    }
    expect(credited).toBeGreaterThan(100);
    console.log(`[rewards-c sim] 3 species x 120 days: most XP in a day ${worstXp.toFixed(3)} (cap ${SANCTUARY_TRAIN_DAY_XP}), most bond ${worstBond.toFixed(3)} (cap ${CARE_BOND_DAY})`);
  });

  it('no key outside sanctuary.* changes: only the partner and the sanctuary.* flags', () => {
    const s0 = saveWith('cinderpup');
    s0.story.flags['chapter.ch01.done'] = true;
    s0.player.xp = 1234;
    const t = noon(3);
    const s1 = growFromTraining(s0, { today: ptDay(new Date(t)), days: [{ day: ptDay(new Date(t)), kinds: ['jump'] }] }, t, ON)!.save;
    const strip = (s: AdventureSave) => ({ ...s, partner: null, story: { ...s.story, flags: Object.fromEntries(Object.entries(s.story.flags).filter(([k]) => !k.startsWith('sanctuary.'))) } });
    expect(strip(s1)).toEqual(strip(s0));
    const changed = Object.keys(s1.story.flags).filter((k) => s1.story.flags[k] !== s0.story.flags[k]);
    expect(changed.every((k) => k.startsWith('sanctuary.'))).toBe(true);
    expect(changed).toContain(TRAIN_DAY_FLAG);
    expect(s0.partner!.bond).toBe(0);   // the input save is not touched
  });

  it('a training day pays once; a missed visit is caught up to 3 days back, inside the day of the visit', () => {
    const t = noon(10);
    const today = ptDay(new Date(t));
    const back = (n: number) => ptDay(new Date(t - n * DAY_MS));
    const days = [5, 4, 3, 2, 1, 0].map((n) => ({ day: back(n), kinds: ['form' as TrainingKind] }));
    expect(dueDays({ today, days }, null).map((d) => d.day)).toEqual([back(2), back(1), today]);
    expect(TRAIN_DAY_BACK).toBe(3);
    const r = growFromTraining(saveWith('strideraptor'), { today, days }, t, ON)!;
    expect(r.days).toBe(3);
    expect(r.xp).toBeCloseTo(SANCTUARY_TRAIN_DAY_XP, 6);   // 3 days × 4 = 12, the day's cap is 7
    expect(r.bond).toBeCloseTo(CARE_BOND_DAY, 6);
    expect(r.save.story.flags[TRAIN_DAY_FLAG]).toBe(today);
    expect(growFromTraining(r.save, { today, days }, t + 3_600_000, ON)).toBeNull();   // the same day again: nothing
    // tomorrow, the same list: nothing new to credit
    expect(growFromTraining(r.save, { today: ptDay(new Date(t + DAY_MS)), days }, t + DAY_MS, ON)).toBeNull();
  });

  it('the lean follows the kind: jump grows power (the War line), conditioning grows speed (the Swift line)', () => {
    const grow = (kind: TrainingKind) => {
      let s = saveWith('cinderpup');
      for (let n = 1; n <= 8; n++) s = visit(s, noon(n), [{ day: ptDay(new Date(noon(n))), kinds: [kind] }]);
      return s.partner!;
    };
    const j = grow('jump'), c = grow('conditioning');
    expect(gains(j).power).toBeGreaterThan(0);
    expect(gains(j).speed).toBe(0);
    expect(branchOf(j)).toBe('war');
    expect(gains(c).speed).toBeGreaterThan(0);
    expect(branchOf(c)).toBe('swift');
    // a species without the kind's family still grows, through its own first family
    expect(familyFor(saveWith('gardenite').partner!, 'jump')).toBe(speciesById('gardenite')!.garden.trainingBias[0].modeFamily);
  });

  it('a character partner gets its bond only; both switches off, or no partner: nothing', () => {
    const t = noon(1);
    const inp = { today: ptDay(new Date(t)), days: [{ day: ptDay(new Date(t)), kinds: ['jump' as TrainingKind] }] };
    const ch = emptyAdventureSave(0);
    ch.partner = { id: 'partner', kind: 'character', name: 'ACE', element: 'fire', attrs: { strength: 50, speed: 50, endurance: 50, agility: 50, power: 50, flexibility: 50, recovery: 50, mental: 50 }, bond: 0, moves: [] };
    const r = growFromTraining(ch, inp, t, ON)!;
    expect(r.xp).toBe(0);
    expect(r.after.bond).toBeCloseTo(1, 6);
    expect(r.after.attrs).toEqual(ch.partner.attrs);
    expect(growFromTraining(saveWith('cinderpup'), inp, t, { train: false, bond: false })).toBeNull();
    expect(growFromTraining(emptyAdventureSave(0), inp, t, ON)).toBeNull();
    expect(growFromTraining(saveWith('cinderpup'), { today: inp.today, days: [] }, t, ON)).toBeNull();
  });

  it('the line is warm and plain', () => {
    expect(trainedWithText({ name: '[PLACEHOLDER] Hearthpup' })).toBe('Hearthpup trained with you');
  });
});
