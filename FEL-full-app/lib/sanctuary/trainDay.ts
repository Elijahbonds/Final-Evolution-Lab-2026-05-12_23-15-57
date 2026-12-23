/**
 * lib/sanctuary/trainDay.ts — YOUR PARTNER TRAINS WITH YOU (lane/rewards-c, bundle L2: R4 and R30 of the rewards plan; owner 2026-12-17
 * rw1, "approve the training loop"). Switch: rewards.trainDayPartner (lib/rewards/switches.ts), plan name sanctuary.trainDayOn.
 *
 * On a visit to the garden, every TRAINING DAY (the "Trained today" tick, lib/training-day/core.ts) not yet credited, from today and the
 * TRAIN_DAY_BACK - 1 days before it, gives your partner TRAIN_DAY_XP training XP and TRAIN_DAY_BOND bond, leaning toward the kind you
 * trained, and a "trained with you" heart plays.
 *
 * THE CAPS DO NOT MOVE. Training fills the SAME allowance as care: at most SANCTUARY_TRAIN_DAY_XP (7) training XP and CARE_BOND_DAY (2)
 * bond a (UTC) day, through growth.ts's own careTrain / careBond and their day counters in the save (`sanctuary.t.partner`,
 * `sanctuary.b.partner`). So training never adds a new allowance (plan 3.7 rule 2): a train-only player grows at 4 a day (stage 1 in
 * about 7 days), care tops up the last 3 XP and 1 bond (care + training: stage 1 in about 4 days, the same as care alone today).
 * Several days credited on one visit share that visit's day: what does not fit is not carried over (assumption, flagged: the plan's
 * "up to 3 days back" is read as "a missed visit is not lost", inside the one day's cap).
 *
 * The only new save key is TRAIN_DAY_FLAG (`sanctuary.td.partner`: the last Pacific date credited, so a day pays once).
 *
 * Pure: no Babylon, no DOM, no network. growth.ts is untouched (its careTrain / careBond are reused as they are).
 */
import type { TrainingEvent } from '@/lib/babylon/core/EvolutionGarden';
import type { AdventureSave, PartnerDef } from '@/lib/babylon/adventure/contracts';
import { speciesById } from '@/lib/babylon/adventure/partner/defs';
import type { TrainingKind } from '@/lib/training-day/core';
import { SANCTUARY_TRAIN_DAY_XP, careBond, careTrain, readBondDay, readTrainDay, withBondDay, withTrainDay } from './growth';

/** Training XP one training day gives the partner (inside the 7 a day). (new) */
export const TRAIN_DAY_XP = 4;
/** Bond one training day gives (two of care's 0.5 steps, inside the 2 a day). (new) */
export const TRAIN_DAY_BOND = 1;
/** How many Pacific days a visit looks at: today and the days before it. (new; plan "up to 3 days back") */
export const TRAIN_DAY_BACK = 3;
/** The save key: the last Pacific date (YYYY-MM-DD) whose training was credited. */
export const TRAIN_DAY_FLAG = 'sanctuary.td.partner';

/** What the visit knows: the Pacific date today and the training days (yes per day, and the kinds). Never a number from a row. */
export interface TrainDayInput {
  today: string;
  days: ReadonlyArray<{ day: string; kinds: readonly TrainingKind[] }>;
}

/**
 * The attribute a kind of training leans to (plan 3.2: jump → power, form and mobility → agility, conditioning → speed).
 * assumption: (new) strength (a coach's or a FEL program session) → power, the War line's other attribute.
 */
export const KIND_LEAN: Readonly<Record<TrainingKind, string>> = {
  jump: 'power', form: 'agility', mobility: 'agility', strength: 'power', conditioning: 'speed',
};

/** The Garden family a kind trains for this species: the one feeding the kind's attribute, else the species' first (so every species
 *  grows from every kind; only the lean differs). Null for a character partner or an unknown species. */
export function familyFor(def: PartnerDef, kind: TrainingKind): TrainingEvent['modeFamily'] | null {
  if (def.kind !== 'creature' || !def.creature) return null;
  const bias = speciesById(def.creature.speciesId)?.garden.trainingBias ?? [];
  return (bias.find((b) => b.attr === KIND_LEAN[kind]) ?? bias[0])?.modeFamily ?? null;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 86_400_000;
const shiftDate = (day: string, n: number): string => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d) + n * DAY_MS).toISOString().slice(0, 10);
};

export function readCredited(save: Pick<AdventureSave, 'story'>): string | null {
  const v = save.story.flags[TRAIN_DAY_FLAG];
  return typeof v === 'string' && DATE.test(v) ? v : null;
}

/** The training days a visit credits: inside the last TRAIN_DAY_BACK Pacific days, after the last one credited, oldest first. */
export function dueDays(input: TrainDayInput, credited: string | null): Array<{ day: string; kinds: readonly TrainingKind[] }> {
  if (!DATE.test(input.today)) return [];
  const from = shiftDate(input.today, -(TRAIN_DAY_BACK - 1));
  const byDay = new Map<string, { day: string; kinds: readonly TrainingKind[] }>();
  for (const d of input.days) {
    if (DATE.test(d.day) && d.day >= from && d.day <= input.today && (!credited || d.day > credited) && !byDay.has(d.day)) byDay.set(d.day, d);
  }
  return [...byDay.values()].sort((a, b) => (a.day < b.day ? -1 : 1)).slice(0, TRAIN_DAY_BACK);
}

export interface TrainDayResult {
  save: AdventureSave;
  /** Training days credited by this visit. */
  days: number;
  /** Training XP and bond the partner gained (after the day's caps). */
  xp: number;
  bond: number;
  evolved: boolean;
  before: PartnerDef;
  after: PartnerDef;
}

/**
 * Credit the training days due on this visit (pure: the save in, a new save out). Null when there is nothing to credit: no partner,
 * both switches off, or no training day due. `o.train` and `o.bond` are the garden's own care switches (sanctuary.careTrainOn,
 * sanctuary.careBondOn): training never trains a partner care could not.
 */
export function growFromTraining(save: AdventureSave, input: TrainDayInput, nowMs: number, o: { train: boolean; bond: boolean }): TrainDayResult | null {
  const before = save.partner;
  if (!before || (!o.train && !o.bond)) return null;
  const due = dueDays(input, readCredited(save));
  if (due.length === 0) return null;
  const day = Math.floor(nowMs / DAY_MS);   // the care counters' (UTC) day: training shares it
  let def = before, evolved = false, xp = 0, bond = 0;
  let tDay = readTrainDay(save), bDay = readBondDay(save);
  for (const d of due) {
    if (o.train) {
      const kinds: readonly TrainingKind[] = d.kinds.length > 0 ? d.kinds : ['strength'];   // a day with no kind read: a session
      for (const k of kinds) {
        const fam = familyFor(def, k);
        if (!fam) continue;
        // the kind's share of the day's TRAIN_DAY_XP, fed through careTrain at full quality until it is in (one Garden event is 2 XP ×
        // the species' rate) or the day's cap stops it; careTrain's own cap is the shared 7 a day
        let want = TRAIN_DAY_XP / kinds.length;
        for (let i = 0; i < 8 && want > 1e-6; i++) {
          const cap = Math.min(SANCTUARY_TRAIN_DAY_XP, (tDay.day === day ? tDay.xp : 0) + want);
          const r = careTrain(def, { modeFamily: fam, quality01: 1 }, day, tDay, { dayXp: cap });
          if (!(r.gained > 1e-9)) break;
          def = r.def; tDay = r.day; evolved = evolved || r.evolved; xp += r.gained; want -= r.gained;
        }
      }
    }
    if (o.bond) {
      for (let i = 0; i < TRAIN_DAY_BOND / 0.5; i++) {
        const b = careBond(def, day, bDay);
        def = b.def; bDay = b.day; bond += b.gained;
      }
    }
  }
  let next: AdventureSave = { ...save, partner: def };
  if (o.train) next = withTrainDay(next, tDay);
  if (o.bond) next = withBondDay(next, bDay);
  next = { ...next, story: { ...next.story, flags: { ...next.story.flags, [TRAIN_DAY_FLAG]: due[due.length - 1].day } } };
  return { save: next, days: due.length, xp: Math.round(xp * 1000) / 1000, bond: Math.round(bond * 1000) / 1000, evolved, before, after: def };
}

// ── the "trained with you" line over the garden (app/play/sanctuary/stage.tsx reads it) ──────────────────────────────────────────────
export interface TrainedWith { name: string; days: number; at: number }
let trained: TrainedWith | null = null;
const subs = new Set<() => void>();
export const trainedWithUi = {
  subscribe(f: () => void): () => void { subs.add(f); return () => { subs.delete(f); }; },
  getSnapshot(): TrainedWith | null { return trained; },
  set(v: TrainedWith | null): void { trained = v; for (const f of subs) f(); },
};
/** The line's words: warm and plain, never a number from training, never a health word. */
export const trainedWithText = (t: Pick<TrainedWith, 'name'>): string => `${t.name.replace(/\[PLACEHOLDER\] /g, '')} trained with you`;
