/**
 * GROWTH THAT SHOWS, slice 3 (lane/sanctuary; docs/SANCTUARY-PLAN.md §3.3). Two halves, switched apart:
 *
 *   CARE TRAINS (sanctuary.careTrainOn, ON since the owner's pick of 2026-12-01, "Care makes partners stronger: Turn it on").
 *     Each care action that worked becomes one Evolution Garden training event through the Garden's own trainFromEvent (each
 *     species' bias decides what grows, and its thresholds decide the stage; the def is kept in step with the Adventure's own
 *     companionOf / syncDefFromCompanion, not trainCreature, whose 0.1 is the Adventure's per-hit scale), at
 *     sanctuary.careTrainScale, at most SANCTUARY_TRAIN_DAY_XP training XP a (UTC) day, so a stage takes days of care, never one
 *     visit, and one day can never move more than one stage.
 *       red fruit → combat · blue fruit → board · gold fruit → precision · play → court · a pet → rhythm (half)
 *     A character partner is not trained here (it has no species; the Adventure trains it in play).
 *
 *   THE BODY SHOWS IT (sanctuary.growthLookOn, ON: a look in the garden only). The branch is the line the partner's TRAINING leans to,
 *   the Evolution Colosseum's own rule (FusionColosseum.evolutionBranch: strength / power → War; speed / agility → Swift; the rest →
 *   Sage) applied to what it has GAINED over its species' starting stats, so two partners of one species raised differently look
 *   different. Shown from stage 1; a hatchling has no line yet.
 *
 * Pure: no Babylon, no clock. Every number [TUNE]; the line names are the code's own [TUNE] words.
 */

import { Companion, trainFromEvent, type TrainingEvent } from '@/lib/babylon/core/EvolutionGarden';
import type { AdventureSave, PartnerDef } from '@/lib/babylon/adventure/contracts';
import { PRQ_ATTRS, type PrqAttr } from '@/lib/prq';
import { companionOf, syncDefFromCompanion } from '@/lib/babylon/adventure/partner/evolution';
import { speciesById } from '@/lib/babylon/adventure/partner/defs';
import type { Branch } from './body';
import type { CareAction } from './care';
import type { FruitKind } from './layout';

/** sanctuary.careTrainOn: 1 = care trains the partner (stats, stage); 0 = care is the garden's only (slices 1–2). ON: the owner's
 *  decision of 2026-12-01 ("Care makes partners stronger": "Turn it on"). Read once per visit (the next load). */
export const SANCTUARY_CARE_TRAIN_ON = 1;
/** sanctuary.careTrainScale: a care event's quality multiplier. The Adventure's per-hit scale is 0.1 (one event a hit); care is a
 *  handful of events a visit, so it is 1 (a matching fruit is the Garden's full-quality session event: 2 XP × the species' rate). */
export const SANCTUARY_CARE_TRAIN_SCALE = 1;
/** Training XP a day from care, at most. The Garden's stages come at 25 and 50 XP: stage 1 in about four days of care, stage 2 in
 *  about seven. */
export const SANCTUARY_TRAIN_DAY_XP = 7;
/** sanctuary.growthLookOn: 1 = the partner's body shows the line its training leans to (War: horns and mass; Swift: longer legs and
 *  ears, bigger wings; Sage: a glowing crest) and the card names it; 0 = no line marks (the body still shows its stage's size). */
export const SANCTUARY_GROWTH_LOOK_ON = 1;

export const CARE_FAMILY: Readonly<Record<string, { family: TrainingEvent['modeFamily']; q: number }>> = {
  red: { family: 'combat', q: 1 }, blue: { family: 'board', q: 1 }, gold: { family: 'precision', q: 1 },
  play: { family: 'court', q: 1 }, pet: { family: 'rhythm', q: 0.5 },
  // lane/finish-p6 (sanctuary.trainOn, 0 until the owner says): a drill is the plan's climb-wall training (§3.3: `board`), inside the
  // same 7 XP a day — it adds a way to spend the day's training, never more of it
  train: { family: 'board', q: 1 },
};

/** The training event one care action is, or null. */
export function careEvent(action: CareAction, fruit: FruitKind | undefined, scale: number): TrainingEvent | null {
  const key = action === 'feed' ? fruit : action;
  const row = key ? CARE_FAMILY[key] : undefined;
  if (!row) return null;
  return { modeFamily: row.family, quality01: Math.max(0, Math.min(1, row.q * scale)) };
}

export const TRAIN_FLAG = 'sanctuary.t.partner';
export interface TrainDay { day: number; xp: number }
export function readTrainDay(save: Pick<AdventureSave, 'story'>): TrainDay {
  const v = save.story.flags[TRAIN_FLAG];
  if (typeof v !== 'string' || v.length > 32) return { day: 0, xp: 0 };
  const [d, x] = v.split('|').map(Number);
  return Number.isFinite(d) && Number.isFinite(x) && d >= 0 && x >= 0 ? { day: Math.floor(d), xp: Math.min(1e3, x) } : { day: 0, xp: 0 };
}
export function withTrainDay(save: AdventureSave, t: TrainDay): AdventureSave {
  return { ...save, story: { ...save.story, flags: { ...save.story.flags, [TRAIN_FLAG]: `${t.day}|${Math.round(t.xp * 1000) / 1000}` } } };
}

export interface CareTrainResult { def: PartnerDef; gained: number; evolved: boolean; stage: number; day: TrainDay }

/**
 * Train a creature partner with one care action: a COPY of `def` comes back (the caller saves it). Over the day's cap, or for a
 * character partner, nothing changes. The Garden's own one-stage-at-a-time rule holds, and the day's cap means at most one stage a day.
 */
export function careTrain(def: PartnerDef, ev: TrainingEvent | null, day: number, today: TrainDay, o: { dayXp?: number } = {}): CareTrainResult {
  const cap = o.dayXp ?? SANCTUARY_TRAIN_DAY_XP;
  const t: TrainDay = today.day === day ? { ...today } : { day, xp: 0 };
  const copy = JSON.parse(JSON.stringify(def)) as PartnerDef;
  const stage0 = copy.creature?.stage ?? 0;
  const c = companionOf(copy);
  if (!ev || !c || t.xp >= cap) return { def: copy, gained: 0, evolved: false, stage: stage0, day: t };
  // the Garden's rule, at the fraction of the event that fits in what is left of the day (trainFromEvent is linear in quality)
  const left = cap - t.xp;
  const probe = companionOf(JSON.parse(JSON.stringify(def)) as PartnerDef)!;
  const full = trainFromEvent(probe, ev);
  const q = full > left + 1e-9 ? ev.quality01 * (left / full) : ev.quality01;
  const gained = trainFromEvent(c, { modeFamily: ev.modeFamily, quality01: q });
  syncDefFromCompanion(copy, c);
  t.xp += gained;
  return { def: copy, gained, evolved: c.stage > stage0, stage: c.stage, day: t };
}

/** What the partner has gained over its species' starting stats, per attribute. */
export function gains(def: PartnerDef): Record<PrqAttr, number> {
  const out = {} as Record<PrqAttr, number>;
  const sp = def.kind === 'creature' && def.creature ? speciesById(def.creature.speciesId) : null;
  const base = sp ? new Companion(sp.garden).stats : null;
  for (const k of PRQ_ATTRS) out[k] = base ? Math.max(0, def.attrs[k] - base[k]) : 0;
  return out;
}

/** The line a creature partner's training leans to (null: a hatchling, a character, or nothing trained yet). */
export function branchOf(def: PartnerDef): Branch | null {
  if (def.kind !== 'creature' || !def.creature || def.creature.stage < 1) return null;
  const g = gains(def);
  let top: PrqAttr | null = null;
  for (const k of PRQ_ATTRS) if (g[k] > 0.01 && (top === null || g[k] > g[top])) top = k;
  if (!top) return null;
  return top === 'strength' || top === 'power' ? 'war' : top === 'speed' || top === 'agility' ? 'swift' : 'sage';
}

/** [PLACEHOLDER] the line's name on the card (FusionColosseum.evolutionBranch's [TUNE] words). */
export const BRANCH_LABEL: Readonly<Record<Branch, string>> = { war: '[PLACEHOLDER] War line', swift: '[PLACEHOLDER] Swift line', sage: '[PLACEHOLDER] Sage line' };

/** sanctuary.careBondOn: 1 = care raises the partner's bond (its fusion tier), a little a day; 0 = bond grows only in the Adventure.
 *  ON: the owner's decision of 2026-12-01 ("Care makes partners stronger": "Turn it on"). Read once per visit (the next load). */
export const SANCTUARY_CARE_BOND_ON = 1;
/** Bond per care action that worked, and at most this much a day (the bond is 0..100; the first fusion tier is at 10). */
export const CARE_BOND_PER = 0.5;
export const CARE_BOND_DAY = 2;
export const BOND_FLAG = 'sanctuary.b.partner';

export function readBondDay(save: Pick<AdventureSave, 'story'>): TrainDay {
  const v = save.story.flags[BOND_FLAG];
  if (typeof v !== 'string' || v.length > 32) return { day: 0, xp: 0 };
  const [d, x] = v.split('|').map(Number);
  return Number.isFinite(d) && Number.isFinite(x) && d >= 0 && x >= 0 ? { day: Math.floor(d), xp: Math.min(CARE_BOND_DAY, x) } : { day: 0, xp: 0 };
}
export function withBondDay(save: AdventureSave, t: TrainDay): AdventureSave {
  return { ...save, story: { ...save.story, flags: { ...save.story.flags, [BOND_FLAG]: `${t.day}|${Math.round(t.xp * 1000) / 1000}` } } };
}

/** One care action's bond: a COPY of `def` with the bond raised, within the day's allowance and the bond's 0..100. */
export function careBond(def: PartnerDef, day: number, today: TrainDay): { def: PartnerDef; day: TrainDay; gained: number } {
  const t: TrainDay = today.day === day ? { ...today } : { day, xp: 0 };
  const copy = JSON.parse(JSON.stringify(def)) as PartnerDef;
  const gained = Math.max(0, Math.min(CARE_BOND_PER, CARE_BOND_DAY - t.xp, 100 - copy.bond));
  copy.bond = Math.round((copy.bond + gained) * 1000) / 1000;
  t.xp += gained;
  return { def: copy, day: t, gained };
}

export interface GrowOptions { train: boolean; bond: boolean; scale: number }
export interface GrowResult { save: AdventureSave; evolved: boolean; before: PartnerDef; after: PartnerDef }

/**
 * One care action that worked, on the partner: training (within SANCTUARY_TRAIN_DAY_XP a day) and bond (within CARE_BOND_DAY a
 * day), each behind its switch. The day's counts live in the save (`sanctuary.t.partner`, `sanctuary.b.partner`), so a reload on the
 * same day does not reset the caps. Null: nothing to do (both switches off, or no partner). Pure: the save in, a new save out.
 */
export function growFromCare(save: AdventureSave, action: CareAction, fruit: FruitKind | undefined, nowMs: number, o: GrowOptions): GrowResult | null {
  const before = save.partner;
  if (!before || (!o.train && !o.bond)) return null;
  const day = Math.floor(nowMs / 86_400_000);
  let def = before, evolved = false, next = save;
  if (o.train) {
    const r = careTrain(def, careEvent(action, fruit, o.scale), day, readTrainDay(save));
    def = r.def; evolved = r.evolved;
    next = withTrainDay(next, r.day);
  }
  if (o.bond) {
    const b = careBond(def, day, readBondDay(save));
    def = b.def;
    next = withBondDay(next, b.day);
  }
  return { save: { ...next, partner: def }, evolved, before, after: def };
}
