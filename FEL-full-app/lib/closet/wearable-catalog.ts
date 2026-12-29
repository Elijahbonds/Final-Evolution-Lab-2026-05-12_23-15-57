/**
 * lib/closet/wearable-catalog.ts
 * ==============================
 * PURE catalog for The Closet. Inclusive face-option ranges are a hard product
 * requirement. Wearables are cosmetic only (no pay-to-win) and bought with
 * COINS. Creator-card skins are applied here but never *bought* here.
 *
 * Season pass cosmetics live in lib/season and are RESOLVED (never listed)
 * here, so an earned item can be equipped and rendered without ever showing up
 * in the coin store.
 */

import { ALL_SEASON_WEARABLES, getSeasonWearable } from '@/lib/season/golden-hour';
// lane/rewards-a: chapter and friends-ladder looks, earned only (resolved like the season items, never listed or bought)
import { ALL_EARNED_LOOKS, getEarnedLook } from '@/lib/rewards/earnedLooks';
import { sanitizeMorphWeights } from '@/lib/creator/look/faceMorphList';

export interface FaceConfig {
  skinTone: string;      // hex
  faceShape: string;
  hairStyle: string;
  hairColor: string;     // hex
  eyeShape: string;
  eyeColor: string;      // hex
  brows: string;
  mouth: string;
  nose: string;
  /** Phase 3 fine-tune: forge morph weights 0..1 keyed by morph name
   *  (faceLong, faceRound, faceSquare, faceHeart, faceDiamond, jawOpen,
   *  browRaise). Optional — a preset-only face is still a full face. */
  sliders?: Partial<Record<string, number>>;
}

// 12+ skin swatches spanning the full inclusive range (hard acceptance item).
export const SKIN_TONES: string[] = [
  '#FBE7D3', '#F3D2B3', '#E7B98F', '#D9A066', '#C68642', '#A9713C',
  '#8D5524', '#6F4321', '#5A351A', '#432818', '#33200F', '#241509',
];

export const FACE_SHAPES = ['Oval', 'Round', 'Square', 'Heart', 'Diamond', 'Long'];
// Textured / protective / cultural styles included by design.
// 2026-10-07 (the hair expansion, owner's four packs): APPEND ONLY — a saved look names these. Every name is a code-built
// shape of its own (lib/babylon/creator/hair; the packs and labels: lib/creator/look/hair.ts). The first row is the
// original fifteen (each now its own silhouette); the rest were added by the expansion.
export const HAIR_STYLES = [
  'Afro', 'Box Braids', 'Locs', 'Cornrows', 'Fade', 'Waves', 'Curly',
  'Straight', 'Wavy', 'Buzz', 'Cropped', 'Bun', 'Ponytail', 'Bald', 'Hijab',
  'Twists', 'Bantu Knots', 'Afro Puffs', 'Durag', 'Headwrap',
  'High-Top Fade', 'Taper', 'Drop Fade', 'Mohawk', 'Frohawk',
  'Long Layered', 'Bob', 'Top Knot', 'Space Buns', 'Pigtails', 'Braided Ponytail',
  'Spiky', 'Swept', 'Mullet', 'Streaks',
];
export const HAIR_COLORS = ['#0B0B0B', '#2B1B0E', '#5A351A', '#8D5524', '#C68642', '#E4C590', '#B0B0B0', '#00E5FF', '#A855F7', '#FF3366'];
export const EYE_SHAPES = ['Almond', 'Round', 'Monolid', 'Hooded', 'Upturned', 'Downturned', 'Wide'];
export const EYE_COLORS = ['#3B2A1A', '#5A3B1A', '#7A5230', '#4A6B4A', '#3A5A7A', '#6B6B6B', '#00E5FF'];
export const BROWS = ['Natural', 'Arched', 'Straight', 'Thick', 'Thin', 'Bold'];
export const MOUTHS = ['Neutral', 'Full', 'Wide', 'Soft', 'Defined'];
export const NOSES = ['Straight', 'Rounded', 'Wide', 'Narrow', 'Button', 'Aquiline'];

/** Forge morph names the sliders may carry — anything else is dropped. The seven the forge bakes today; the Athlete
 *  Creator's rows (lib/creator/schema/appearance.ts) still list exactly these. */
export const FACE_SLIDER_KEYS = ['faceLong', 'faceRound', 'faceSquare', 'faceHeart', 'faceDiamond', 'jawOpen', 'browRaise'] as const;

/** Clamp every slider to 0..1 and drop bad names / non-numbers. Returns undefined when nothing survives so a preset-only
 *  face stays compact. CREATOR-PLAN phase 4c (2026-10-06): DATA-DRIVEN — any morph name that passes the face morph rule
 *  (lib/creator/look/faceMorphList.isFaceMorphName) is kept, the seven known ones first, so a morph phase 5 bakes into the
 *  body is saved without a code change. A face saved before sanitises to exactly what it was. */
export function sanitizeFaceSliders(input: unknown): Partial<Record<string, number>> | undefined {
  const out = sanitizeMorphWeights(input, false);
  return Object.keys(out).length ? out : undefined;
}

export function defaultFace(): FaceConfig {
  return {
    skinTone: SKIN_TONES[4], faceShape: 'Oval', hairStyle: 'Fade', hairColor: HAIR_COLORS[0],
    eyeShape: 'Almond', eyeColor: EYE_COLORS[0], brows: 'Natural', mouth: 'Neutral', nose: 'Straight',
  };
}

export type WearableSlot = 'headwear' | 'tops' | 'shorts' | 'shoes' | 'accessory';
// `name` is STORED (a saved build's gear names it: creator/schema/gear.ts, wallet/dead-buys.ts) and never changes; `label`,
// when set, is what the screens show instead (KIT-NO-HIGH-BOOTS, owner 2026-10-20: "rename the display label only").
export interface Wearable { itemId: string; slot: WearableSlot; name: string; coinPrice: number; accent: string; label?: string }
/** What a screen shows for a wearable: its display label, else its stored name. */
export function wearableLabel(w: Pick<Wearable, 'name' | 'label'>): string { return w.label ?? w.name; }

// TUNE(elijah) — cosmetic catalog + coin pricing.
export const WEARABLES: Wearable[] = [
  // LANG-PASS B20 (owner 2026-12-17): "Nexus" is the engine's and the Studio's name only, so the screens say Lab Visor (display
  // label only; the stored name stays for the ledger and the refund notes, lib/wallet/dead-buys.ts).
  { itemId: 'cap_nexus', slot: 'headwear', name: 'Nexus Visor', label: 'Lab Visor', coinPrice: 300, accent: '#00E5FF' },
  { itemId: 'band_flow', slot: 'headwear', name: 'Flow Headband', coinPrice: 150, accent: '#00FF9D' },
  { itemId: 'top_lab', slot: 'tops', name: 'Lab Compression Tee', coinPrice: 400, accent: '#A855F7' },
  { itemId: 'top_bonds', slot: 'tops', name: 'Bonds Signature Jersey', coinPrice: 700, accent: '#FFD700' },
  // owner 2026-09-05: the first Meshy garment skinned to the rig (kit pack public/models/kits/top_baseball.glb) — the baseball default
  { itemId: 'top_baseball', slot: 'tops', name: 'Diamond Club Jersey', coinPrice: 650, accent: '#1E3A8A' },
  { itemId: 'top_football', slot: 'tops', name: 'Gridiron Jersey', coinPrice: 650, accent: '#7F1D1D' },
  { itemId: 'shorts_court', slot: 'shorts', name: 'Court Shorts', coinPrice: 350, accent: '#00E5FF' },
  { itemId: 'shorts_glitch', slot: 'shorts', name: 'Glitch Shorts', coinPrice: 500, accent: '#FF3366' },
  { itemId: 'shoes_evo', slot: 'shoes', name: 'Evolution Hi-Tops', coinPrice: 800, accent: '#00E5FF', label: 'Evolution Low-Tops' },   // the kit's shoe is a low-cut since KIT-NO-HIGH-BOOTS
  { itemId: 'shoes_flight', slot: 'shoes', name: 'Flight Trainers', coinPrice: 600, accent: '#A855F7' },
  { itemId: 'acc_chain', slot: 'accessory', name: 'Shard Chain', coinPrice: 450, accent: '#C79BFF' },
  { itemId: 'acc_sleeve', slot: 'accessory', name: 'Power Sleeve', coinPrice: 200, accent: '#FF3366' },
];

export const SLOTS: WearableSlot[] = ['headwear', 'tops', 'shorts', 'shoes', 'accessory'];

/**
 * Season pass cosmetics are real wearables, but they are EARNED, never sold.
 * They resolve here so a granted item can be equipped and rendered, while the
 * store listing and the buy route stay coins-only. The `coinPrice: 0` below is
 * not a price — `isPurchasableWearable` decides, and it says no for these.
 */
function seasonAsWearable(w: { itemId: string; slot: WearableSlot; name: string; accent: string }): Wearable {
  return { itemId: w.itemId, slot: w.slot, name: w.name, coinPrice: 0, accent: w.accent };
}

export function getWearable(itemId: string): Wearable | null {
  const store = WEARABLES.find((w) => w.itemId === itemId);
  if (store) return store;
  const season = getSeasonWearable(itemId);
  if (season) return seasonAsWearable(season);
  const earned = getEarnedLook(itemId);
  return earned ? seasonAsWearable(earned) : null;
}

/** Can this be bought with coins? False for anything earned on the season pass. */
export function isPurchasableWearable(itemId: string): boolean {
  return WEARABLES.some((w) => w.itemId === itemId);
}

/** Store listing — coins-only, so season items never show up for sale. */
export function wearablesForSlot(slot: WearableSlot): Wearable[] {
  return WEARABLES.filter((w) => w.slot === slot);
}

/** Everything wearable in a slot, earned items included (closet rendering). */
export function allWearablesForSlot(slot: WearableSlot): Wearable[] {
  return [...WEARABLES, ...ALL_SEASON_WEARABLES.map(seasonAsWearable), ...ALL_EARNED_LOOKS.map(seasonAsWearable)].filter((w) => w.slot === slot);
}
export function defaultEquipped(): Record<WearableSlot, string | null> {
  return { headwear: null, tops: 'top_lab', shorts: 'shorts_court', shoes: 'shoes_flight', accessory: null };
}

/** Jersey ID — the number + name plate rendered on the hero's back in-game. */
export interface JerseyConfig { number: number; name: string }

export function defaultJersey(): JerseyConfig {
  return { number: 0, name: '' };
}

/** Server + client share this: clamp the number to 0–99, name to 12
 *  A–Z/0–9/space/hyphen characters, uppercased. Never throws. */
export function sanitizeJersey(input: unknown): JerseyConfig {
  const raw = (input ?? {}) as Partial<Record<keyof JerseyConfig, unknown>>;
  const n = Number(raw.number);
  const number = Number.isFinite(n) ? Math.min(99, Math.max(0, Math.round(n))) : 0;
  const name = String(raw.name ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9 \-]/g, '')
    .slice(0, 12)
    .trim();
  return { number, name };
}
