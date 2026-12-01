/**
 * REBIRTH, slice 10's first half (lane/sanctuary-calls; docs/SANCTUARY-PLAN.md §3.10; owner 2026-12-01, "Rebirth": "Yes, build it",
 * which includes the story). A well-cared-for partner at its last stage can start over as a baby and keep part of its growth.
 * Only rebirth is built: the alignment axis and the apex form stay OFF and unnamed (alignment.ts stays a model).
 *
 *   WHO MAY        a creature partner (a character has no stages) at its species' last stage for REBIRTH_AFTER_DAYS days, with
 *                  REBIRTH_HEARTS hearts, a mood of REBIRTH_MOOD, and care on REBIRTH_CARE_DAYS of the last 14 days (the plan's
 *                  rule, alignment.ts canRebirth). A neglected partner cannot. Never automatic: only the player's confirmed press.
 *   WHAT IT KEEPS  its id, name, element, species, every move it knew, its bond and its hearts (the care flags are not touched), and
 *                  REBIRTH_KEEP of every stat it had gained over its species' start. It loses its stage and training XP: a baby again,
 *                  in the garden and in the Adventure (a partner that flew you is a hatchling that cannot carry you until it grows).
 *                  The story's flight is the fusion's, not the mount's, and a story fusion lifts any bond to its minimum, so a baby
 *                  partner cannot strand the story (rebirth.test.ts plays Chapter 1 on a reborn save).
 *   SAVED          story flags in the Adventure save, through its own API (no schema, no save version; an old save reads as never
 *                  reborn):
 *                    sanctuary.rebirth  "1|count|keep|stage|day"  how many rebirths, the share kept, the stage it left, the day
 *                    sanctuary.last     the day it reached its last stage (a number; cleared by a rebirth)
 *                    sanctuary.days     "day|mask"  the days of the last 14 with care that worked (bit i = `day` - i)
 *
 * Pure: the save in, a new save out; the clock is handed in (a UTC day index).
 */

import type { AdventureSave, PartnerDef } from '@/lib/babylon/adventure/contracts';
import { createCreaturePartner, speciesById } from '@/lib/babylon/adventure/partner/defs';
import { PRQ_ATTRS } from '@/lib/prq';
import { REBIRTH_AFTER_DAYS, REBIRTH_CARE_DAYS, REBIRTH_HEARTS, REBIRTH_KEEP, REBIRTH_MOOD, canRebirth, rebirthKeep } from './alignment';
import { hearts, type CareState } from './care';
import { gains } from './growth';

/** sanctuary.rebirthOn: 1 = the partner card offers rebirth to a partner that qualifies; 0 = no rebirth (as before). ON: the owner's
 *  pick of 2026-12-01 ("Yes, build it"). */
export const SANCTUARY_REBIRTH_ON = 1;

export const REBIRTH_FLAG = 'sanctuary.rebirth';
export const LAST_FLAG = 'sanctuary.last';
export const CARE_DAYS_FLAG = 'sanctuary.days';
const WINDOW = 14;

export interface RebirthRecord {
  /** Rebirths so far (0: never, the default for every save written before rebirth existed). */
  count: number;
  /** The share of its gains the partner kept at its last rebirth (0 when never reborn). */
  keep: number;
  /** The stage it left, and the day, at its last rebirth (null when never reborn). */
  fromStage: number | null;
  day: number | null;
}

type Flags = AdventureSave['story']['flags'];
const withFlags = (save: AdventureSave, flags: Flags): AdventureSave => ({ ...save, story: { ...save.story, flags } });
const num = (s: string | undefined, lo: number, hi: number): number | null => {
  if (s === undefined || s === '') return null;
  const n = Number(s);
  return Number.isFinite(n) && n >= lo && n <= hi ? n : null;
};

export const NEVER_REBORN: RebirthRecord = { count: 0, keep: 0, fromStage: null, day: null };

/** The rebirth record; anything missing or junk reads as never reborn (migration-safe). */
export function readRebirth(save: Pick<AdventureSave, 'story'>): RebirthRecord {
  const v = save.story.flags[REBIRTH_FLAG];
  if (typeof v !== 'string' || v.length > 64) return { ...NEVER_REBORN };
  const p = v.split('|');
  if (p.length !== 5 || p[0] !== '1') return { ...NEVER_REBORN };
  const count = num(p[1], 0, 1e4), keep = num(p[2], 0, 1), fromStage = num(p[3], 0, 10), day = num(p[4], 0, 1e7);
  if (count === null || keep === null || fromStage === null || day === null) return { ...NEVER_REBORN };
  return { count: Math.floor(count), keep, fromStage: Math.floor(fromStage), day: Math.floor(day) };
}

/** The partner's last stage (its species' top), or null for a character or an unknown species. */
export function lastStageOf(def: PartnerDef | null): number | null {
  if (!def || def.kind !== 'creature' || !def.creature) return null;
  const sp = speciesById(def.creature.speciesId);
  return sp ? sp.stages - 1 : null;
}

/** The day the partner reached its last stage (null: not there, or not recorded). */
export function readLastSince(save: Pick<AdventureSave, 'story'>): number | null {
  const v = save.story.flags[LAST_FLAG];
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : null;
}

/** Keep `sanctuary.last` in step with the partner: set on the first day seen at its last stage, cleared below it. Null: no change. */
export function syncLastSince(save: AdventureSave, day: number): AdventureSave | null {
  const top = lastStageOf(save.partner);
  const at = top !== null && (save.partner!.creature!.stage >= top);
  const have = readLastSince(save);
  if (at && have === null) return withFlags(save, { ...save.story.flags, [LAST_FLAG]: day });
  if (!at && LAST_FLAG in save.story.flags) {
    const { [LAST_FLAG]: _gone, ...rest } = save.story.flags;
    return withFlags(save, rest);
  }
  return null;
}

function readDays(save: Pick<AdventureSave, 'story'>): { day: number; mask: number } | null {
  const v = save.story.flags[CARE_DAYS_FLAG];
  if (typeof v !== 'string' || v.length > 32) return null;
  const [d, m] = v.split('|');
  const day = num(d, 0, 1e7), mask = num(m, 0, (1 << WINDOW) - 1);
  return day === null || mask === null ? null : { day: Math.floor(day), mask: Math.floor(mask) };
}

/** Record that the partner was cared for on `day`. Null: already recorded. */
export function withCareDay(save: AdventureSave, day: number): AdventureSave | null {
  const r = readDays(save);
  let mask = 1;
  if (r) {
    if (day < r.day) return null;   // a clock that went back changes nothing
    const shift = day - r.day;
    mask = shift >= WINDOW ? 1 : ((r.mask << shift) | 1) & ((1 << WINDOW) - 1);
    if (shift === 0 && (r.mask & 1)) return null;
  }
  return withFlags(save, { ...save.story.flags, [CARE_DAYS_FLAG]: `${day}|${mask}` });
}

/** Days of the last 14 (today included) with care that worked. */
export function careDays14(save: Pick<AdventureSave, 'story'>, today: number): number {
  const r = readDays(save);
  if (!r || today < r.day) return r ? countBits(r.mask) : 0;
  const shift = today - r.day;
  if (shift >= WINDOW) return 0;
  return countBits((r.mask << shift) & ((1 << WINDOW) - 1));
}
function countBits(m: number): number { let n = 0; for (let x = m; x; x &= x - 1) n++; return n; }

/** What the card shows: may it be reborn now, and each condition with how far along it is. */
export interface RebirthView {
  ok: boolean;
  count: number;
  keepPct: number;
  needs: { id: 'stage' | 'days' | 'hearts' | 'mood' | 'care'; done: boolean; have: number; need: number }[];
}

export function rebirthView(save: AdventureSave, care: CareState, today: number): RebirthView | null {
  const def = save.partner;
  const top = lastStageOf(def);
  if (!def || top === null) return null;
  const rec = readRebirth(save);
  const since = readLastSince(save);
  const stage = def.creature!.stage;
  const daysAtLast = since === null || stage < top ? 0 : Math.max(0, today - since);
  const h = hearts(care.aff), days = careDays14(save, today);
  const ok = canRebirth({ lives: rec.count + 1, stage, lastStage: top, bond: def.bond, hearts: h, mood: care.mood, lastSince: stage >= top ? since : null, careDays14: days }, today);
  return {
    ok, count: rec.count, keepPct: Math.round(REBIRTH_KEEP * 100),
    needs: [
      { id: 'stage', done: stage >= top, have: stage, need: top },
      { id: 'days', done: daysAtLast >= REBIRTH_AFTER_DAYS, have: Math.min(daysAtLast, REBIRTH_AFTER_DAYS), need: REBIRTH_AFTER_DAYS },
      { id: 'hearts', done: h >= REBIRTH_HEARTS, have: h, need: REBIRTH_HEARTS },
      { id: 'mood', done: care.mood >= REBIRTH_MOOD, have: Math.round(care.mood), need: REBIRTH_MOOD },
      { id: 'care', done: days >= REBIRTH_CARE_DAYS, have: days, need: REBIRTH_CARE_DAYS },
    ],
  };
}

/**
 * Start the partner over as a baby: the save with the reborn partner and the record, or null when it does not qualify (the card's
 * button is the only caller; nothing calls this on its own). Nothing outside the partner and `sanctuary.*` changes.
 */
export function rebirth(save: AdventureSave, care: CareState, today: number): AdventureSave | null {
  const v = rebirthView(save, care, today);
  const old = save.partner;
  if (!v?.ok || !old || !old.creature) return null;
  const baby = createCreaturePartner({ id: old.id, speciesId: old.creature.speciesId, name: old.name });
  if (!baby) return null;
  const g = gains(old);
  for (const k of PRQ_ATTRS) baby.attrs[k] = Math.min(100, Math.round((baby.attrs[k] + rebirthKeep(g[k])) * 100) / 100);
  baby.name = old.name;
  baby.element = old.element;
  baby.bond = old.bond;
  baby.moves = [...new Set([...old.moves, ...baby.moves])];
  const rec = readRebirth(save);
  const { [LAST_FLAG]: _gone, ...flags } = save.story.flags;
  flags[REBIRTH_FLAG] = `1|${rec.count + 1}|${REBIRTH_KEEP}|${old.creature.stage}|${today}`;
  return { ...save, partner: baby, story: { ...save.story, flags } };
}
