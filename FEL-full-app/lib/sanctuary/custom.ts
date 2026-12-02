/**
 * MAKE IT YOURS, slice 4 (lane/sanctuary; docs/SANCTUARY-PLAN.md §3.4): the partner's name, a tint and an accessory, and the partner
 * card's data. Every choice is free and chosen: an option opens with HEARTS (care) and nothing else — never money, never a roll, never
 * an item. Tints and accessories ship ON since the owner's pick of 2026-12-01 ("Colours and accessories": "Turn them on"), chosen on
 * the partner card (LookPicker.tsx); renaming ships ON (it is the player's own word, through the jersey-name sanitiser the picker
 * already uses). assumption: placeholder palette until the owner picks colours (the four tints below stay [PLACEHOLDER]).
 *
 * Saved as story flags in the Adventure save (no schema): the name in the partner itself (PartnerDef.name, a field the save already
 * sanitises), the look in `sanctuary.look` ("tint|accessory"), the first visit in `sanctuary.since` (epoch minutes).
 *
 * Pure: no Babylon.
 */

import type { AdventureSave, PartnerDef } from '@/lib/babylon/adventure/contracts';
import { partnerFormLabel, partnerName, speciesById } from '@/lib/babylon/adventure/partner/defs';
import { PRQ_ATTRS, type PrqAttr } from '@/lib/prq';
import { BRANCH_LABEL, branchOf } from './growth';
import { hearts, type CareState } from './care';

/** sanctuary.renameOn: 1 = rename your partner on its card; 0 = the name from the picker only. */
export const SANCTUARY_RENAME_ON = 1;
/** sanctuary.tintOn: 1 = choose a tint on the partner card (opened by hearts); 0 = the element's colour. ON: the owner's pick of
 *  2026-12-01 ("Turn them on"). The palette is still a placeholder. */
export const SANCTUARY_TINT_ON = 1;
/** sanctuary.accessoriesOn: 1 = choose an accessory on the partner card (opened by hearts); 0 = none. ON: the owner's pick of
 *  2026-12-01 ("Turn them on"). */
export const SANCTUARY_ACCESSORIES_ON = 1;

/** [PLACEHOLDER] tints: the element's own colour, then four more, each opened at a heart count. The owner picks the palette. */
export const TINTS: readonly { id: string; label: string; hex: string | null; hearts: number }[] = [
  { id: 'element', label: 'Its own colour', hex: null, hearts: 0 },
  { id: 'cream', label: '[PLACEHOLDER] Cream', hex: '#f5e6c8', hearts: 1 },
  { id: 'moss', label: '[PLACEHOLDER] Moss', hex: '#6b8e4e', hearts: 2 },
  { id: 'dusk', label: '[PLACEHOLDER] Dusk', hex: '#6d5a9e', hearts: 3 },
  { id: 'coral', label: '[PLACEHOLDER] Coral', hex: '#f08a7e', hearts: 4 },
];
/** [PLACEHOLDER] accessories, built from primitives (no new art), each opened at a heart count. */
export const ACCESSORIES: readonly { id: string; label: string; hearts: number }[] = [
  { id: 'none', label: 'None', hearts: 0 },
  { id: 'scarf', label: '[PLACEHOLDER] Scarf', hearts: 1 },
  { id: 'bow', label: '[PLACEHOLDER] Bow', hearts: 2 },
  { id: 'cap', label: '[PLACEHOLDER] Cap', hearts: 3 },
  { id: 'bell', label: '[PLACEHOLDER] Bell', hearts: 4 },
];

export const LOOK_FLAG = 'sanctuary.look';
export const SINCE_FLAG = 'sanctuary.since';
export interface PartnerLook { tint: string; accessory: string }

export const unlocked = (need: number, aff: number): boolean => hearts(aff) >= need;

export function readLook(save: Pick<AdventureSave, 'story'>): PartnerLook {
  const v = save.story.flags[LOOK_FLAG];
  const [t, a] = typeof v === 'string' && v.length <= 64 ? v.split('|') : [];
  return { tint: TINTS.some((x) => x.id === t) ? t : 'element', accessory: ACCESSORIES.some((x) => x.id === a) ? a : 'none' };
}

export interface LookOption { id: string; label: string; hearts: number; open: boolean; selected: boolean }
export interface TintOption extends LookOption { hex: string | null }

/** What the picker shows for a partner with `heartCount` hearts: every option, opened or not (by hearts only), and which is worn. */
export function lookOptions(heartCount: number, look: PartnerLook): { tints: TintOption[]; accessories: LookOption[] } {
  return {
    tints: TINTS.map((t) => ({ ...t, open: heartCount >= t.hearts, selected: t.id === look.tint })),
    accessories: ACCESSORIES.map((a) => ({ ...a, open: heartCount >= a.hearts, selected: a.id === look.accessory })),
  };
}

/** The save with a new look, or null when the choice is unknown or not yet opened by hearts. */
export function withLook(save: AdventureSave, look: PartnerLook, aff: number): AdventureSave | null {
  const t = TINTS.find((x) => x.id === look.tint), a = ACCESSORIES.find((x) => x.id === look.accessory);
  if (!t || !a || !unlocked(t.hearts, aff) || !unlocked(a.hearts, aff)) return null;
  return { ...save, story: { ...save.story, flags: { ...save.story.flags, [LOOK_FLAG]: `${t.id}|${a.id}` } } };
}

/** The save with the partner renamed (the jersey-name sanitiser; an empty or junk name keeps the old one), or null for no partner. */
export function withPartnerName(save: AdventureSave, raw: unknown): AdventureSave | null {
  if (!save.partner) return null;
  const clean = partnerName(raw);
  const name = clean === partnerName('') ? save.partner.name : clean;
  return { ...save, partner: { ...save.partner, name } };
}

export function withSince(save: AdventureSave, nowMs: number): AdventureSave | null {
  if (typeof save.story.flags[SINCE_FLAG] === 'number') return null;
  return { ...save, story: { ...save.story, flags: { ...save.story.flags, [SINCE_FLAG]: Math.floor(nowMs / 60_000) } } };
}

export interface PartnerCard {
  name: string;
  species: string;
  form: string;
  line: string | null;
  hearts: number;
  bond: number;
  top: { attr: PrqAttr; value: number }[];
  daysTogether: number;
  /** The tint and accessory it wears (the save's; the picker shows them). */
  look: PartnerLook;
}

/** The partner card: who it is, how it has grown, how long you have been together. */
export function partnerCard(def: PartnerDef, care: CareState, save: Pick<AdventureSave, 'story'>, nowMs: number): PartnerCard {
  const sp = def.kind === 'creature' && def.creature ? speciesById(def.creature.speciesId) : null;
  const since = save.story.flags[SINCE_FLAG];
  const line = branchOf(def);
  const top = [...PRQ_ATTRS].map((attr) => ({ attr, value: Math.round(def.attrs[attr]) })).sort((a, b) => b.value - a.value || a.attr.localeCompare(b.attr)).slice(0, 3);
  return {
    name: def.name, species: sp ? sp.label.replace('[TUNE] ', '') : 'A friend from your Creator looks', form: partnerFormLabel(def),
    line: line ? BRANCH_LABEL[line] : null, hearts: hearts(care.aff), bond: Math.round(def.bond), top,
    daysTogether: typeof since === 'number' ? Math.max(0, Math.floor((nowMs / 60_000 - since) / 1440)) : 0,
    look: readLook(save),
  };
}
