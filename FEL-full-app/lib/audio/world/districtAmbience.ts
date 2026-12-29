// quality pass 28 (audit Phase 16, world audio) — DISTRICT AMBIENCE, THE MODEL.
//
// From where the player stands, the district map (lib/adventure/city/cityLayout.ts) and the part of the day, the level of seven
// ambience beds. Each district has a recipe in data; near a border the recipes of the districts on both sides are blended by
// distance (so the mix is continuous in space), and the result is slew-limited in time (so a fast travel, a room door or a
// change of the day part is a fade, never a step). Indoors everything is quieter. A voice budget keeps the loudest few.
//
// Every number here is an `assumption:` nobody has heard (docs/FEEL-PANEL.md "quality pass 28").
// Pure: data and arithmetic. No audio, no DOM.
import {
  CITY_COLS, CITY_MIN_X, CITY_MIN_Z, CITY_ROWS, PIECE_M, districtOfCell,
} from '@/lib/adventure/city/cityLayout';
import type { DayPart } from '@/lib/adventure/city/cityLifePeople';

export type AmbienceBed = 'air' | 'crowd' | 'market' | 'water' | 'insects' | 'hum' | 'trees';
/** The beds, in a fixed order (ties in the voice budget go to the earlier one). */
export const AMBIENCE_BEDS: readonly AmbienceBed[] = ['air', 'crowd', 'market', 'water', 'insects', 'hum', 'trees'];
export type BedMix = Record<AmbienceBed, number>;
export const NO_MIX: Readonly<BedMix> = Object.freeze({ air: 0, crowd: 0, market: 0, water: 0, insects: 0, hum: 0, trees: 0 });
export const mixOf = (m: Partial<BedMix>): BedMix => ({ ...NO_MIX, ...m });

/** What the rain lands on in a district (weatherSound.ts reads it). */
export type DistrictGround = 'hard' | 'soft' | 'water';

export interface DistrictRecipe {
  /** Each bed's level here, 0..1, before the day part. */
  mix: Readonly<Partial<BedMix>>;
  ground: DistrictGround;
  /** A bed's level at one day part, in place of `mix × DAY_PART_K` (Floodlight Hill: "quiet by day, roaring at night"). */
  parts?: Readonly<Partial<Record<DayPart, Readonly<Partial<BedMix>>>>>;
}

/**
 * The recipe per district, read off each district's own mood line in cityLayout.ts. All 12 Lanternside districts, Venice (the city's
 * west block) and the three drawn edges (their sound reaches the walkable ground beside them through the border blend).
 * assumption: every level.
 */
export const DISTRICT_RECIPES: Readonly<Record<string, DistrictRecipe>> = Object.freeze({
  // sea to the west, palms, everybody playing
  venice: { mix: { air: 0.6, crowd: 0.5, market: 0.15, water: 0.9, insects: 0.1, hum: 0.1, trees: 0.3 }, ground: 'soft' },
  // a wide stone square round a dry fountain, tall buildings, busy
  crossroads: { mix: { air: 0.3, crowd: 0.7, market: 0.3, insects: 0.1, hum: 0.7, trees: 0.1 }, ground: 'hard' },
  // "quiet by day, roaring at night"
  floodlight: { mix: { air: 0.5, crowd: 0.3, market: 0.1, insects: 0.2, hum: 0.4, trees: 0.2 }, ground: 'hard', parts: { evening: { crowd: 0.7 }, night: { crowd: 0.9 } } },
  // covered market streets, crowded at lunch and dinner
  market: { mix: { air: 0.2, crowd: 0.5, market: 1, insects: 0.05, hum: 0.4 }, ground: 'hard' },
  // rails, sheds and signal gantries
  yard: { mix: { air: 0.5, crowd: 0.05, insects: 0.3, hum: 0.6, trees: 0.1 }, ground: 'hard' },
  // brick warehouses turned into studios, "best at dusk and night"
  soundcheck: { mix: { air: 0.3, crowd: 0.4, market: 0.2, insects: 0.15, hum: 0.6, trees: 0.05 }, ground: 'hard', parts: { night: { crowd: 0.6 } } },
  // lawns and big trees, relaxed
  commons: { mix: { air: 0.5, crowd: 0.35, market: 0.1, insects: 0.7, hum: 0.1, trees: 0.9 }, ground: 'soft' },
  // low-rise flats, chain-link, grey and storm-dimmed
  stormside: { mix: { air: 0.6, crowd: 0.1, market: 0.05, insects: 0.2, hum: 0.5, trees: 0.15 }, ground: 'hard' },
  // a clean campus, "early-morning energy"
  dawnline: { mix: { air: 0.5, crowd: 0.25, insects: 0.3, hum: 0.3, trees: 0.5 }, ground: 'soft', parts: { morning: { crowd: 0.5 } } },
  // stone steps through cedars, calm
  cedar: { mix: { air: 0.5, insects: 0.8, trees: 1 }, ground: 'soft' },
  // cranes, container stacks, the marina
  harbor: { mix: { air: 0.7, crowd: 0.1, market: 0.05, water: 1, insects: 0.05, hum: 0.6 }, ground: 'hard' },
  // open grass and runways, big sky
  skyfield: { mix: { air: 1, insects: 0.5, hum: 0.1, trees: 0.2 }, ground: 'soft' },
  // timber and glass at the foot of the pines
  highpine: { mix: { air: 0.8, crowd: 0.05, insects: 0.5, hum: 0.05, trees: 1 }, ground: 'soft' },
  // ── the edges: drawn, never walked ──
  'edge.bluffs': { mix: { air: 0.9, water: 0.5, insects: 0.3, trees: 0.2 }, ground: 'soft' },
  'edge.harbour': { mix: { air: 0.7, water: 1 }, ground: 'water' },
  'edge.east': { mix: { air: 0.8, insects: 0.6, trees: 0.7 }, ground: 'soft' },
});
/** A district with no recipe (none today: the test holds every district has one) sounds like open air. */
export const FALLBACK_RECIPE: DistrictRecipe = Object.freeze({ mix: { air: 0.5 }, ground: 'hard' as DistrictGround });
export const recipeOf = (districtId: string): DistrictRecipe => DISTRICT_RECIPES[districtId] ?? FALLBACK_RECIPE;

/** How each bed follows the day (× its recipe level). assumption: people by day and evening, insects at night. */
export const DAY_PART_K: Readonly<Record<AmbienceBed, Readonly<Record<DayPart, number>>>> = Object.freeze({
  air: { morning: 1, midday: 1, evening: 1, night: 1 },
  crowd: { morning: 0.5, midday: 0.85, evening: 1, night: 0.35 },
  market: { morning: 0.7, midday: 1, evening: 0.9, night: 0.1 },
  water: { morning: 1, midday: 1, evening: 1, night: 1 },
  insects: { morning: 0.1, midday: 0, evening: 0.35, night: 1 },
  hum: { morning: 0.8, midday: 1, evening: 0.9, night: 0.55 },
  trees: { morning: 1, midday: 1, evening: 1, night: 0.9 },
});

const c01 = (v: number): number => (Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0);

/** One district's mix at a day part, each bed 0..1. */
export function recipeMix(districtId: string, part: DayPart): BedMix {
  const r = recipeOf(districtId), out = mixOf({});
  for (const b of AMBIENCE_BEDS) {
    const at = r.parts?.[part]?.[b];
    out[b] = c01(at !== undefined ? at : (r.mix[b] ?? 0) * DAY_PART_K[b][part]);
  }
  return out;
}

// ── the border blend ─────────────────────────────────────────────────────────────────────────────────────────────────────
/** Inside this distance (m) of a piece edge the piece across it is heard too: half and half on the edge itself, all this piece at
 *  BORDER_BLEND_M in. assumption. (Pieces are 64 m, so the blend bands never overlap.) */
export const BORDER_BLEND_M = 24;

export interface DistrictWeight { id: string; w: number }

/**
 * The districts heard at (x, z) and their shares (sum 1). Bilinear over the piece under the point and the pieces across its
 * nearest two edges, so the shares are continuous everywhere: on an edge both sides give half each. A point outside the city is
 * read at the nearest piece.
 */
export function districtWeights(x: number, z: number, blendM: number = BORDER_BLEND_M): DistrictWeight[] {
  const B = Math.max(1e-6, Math.min(PIECE_M / 2, blendM));
  const fx = (x - CITY_MIN_X) / PIECE_M, fz = (z - CITY_MIN_Z) / PIECE_M;
  const k = Math.max(0, Math.min(CITY_COLS - 1, Math.floor(fx))), r = Math.max(0, Math.min(CITY_ROWS - 1, Math.floor(fz)));
  // metres into this piece from its west / north edge (clamped: outside the city reads as on the rim)
  const ux = Math.max(0, Math.min(PIECE_M, (fx - k) * PIECE_M)), uz = Math.max(0, Math.min(PIECE_M, (fz - r) * PIECE_M));
  const side = (u: number): { step: number; own: number } => {
    const toLow = u, toHigh = PIECE_M - u;
    const d = Math.min(toLow, toHigh);
    return { step: toLow <= toHigh ? -1 : 1, own: d >= B ? 1 : 0.5 + (0.5 * d) / B };
  };
  const sx = side(ux), sz = side(uz);
  const acc = new Map<string, number>();
  const add = (kk: number, rr: number, w: number): void => {
    if (w <= 0) return;
    // past the city's rim there is no piece: the rim piece keeps that share
    const ck = Math.max(0, Math.min(CITY_COLS - 1, kk)), cr = Math.max(0, Math.min(CITY_ROWS - 1, rr));
    const id = districtOfCell(ck, cr)?.id ?? 'none';
    acc.set(id, (acc.get(id) ?? 0) + w);
  };
  add(k, r, sx.own * sz.own);
  add(k + sx.step, r, (1 - sx.own) * sz.own);
  add(k, r + sz.step, sx.own * (1 - sz.own));
  add(k + sx.step, r + sz.step, (1 - sx.own) * (1 - sz.own));
  return [...acc.entries()].map(([id, w]) => ({ id, w }));
}

// ── the target ───────────────────────────────────────────────────────────────────────────────────────────────────────────
/** Every bed × this inside a room. assumption: about 12 dB down. */
export const INDOOR_K = 0.25;

export interface AmbienceAsk {
  x: number;
  z: number;
  part: DayPart;
  /** In a room. */
  indoor: boolean;
  /** The sky (lib/envWeather/plan Sky), or null for clear: people and insects hush in the rain, the wind and the trees rise in a storm. */
  sky?: { cover: number; rain: number; storm: number } | null;
}

/** How the sky moves a bed (× its level). assumption. */
export function skyK(bed: AmbienceBed, sky: { cover: number; rain: number; storm: number } | null | undefined): number {
  if (!sky) return 1;
  const rain = c01(sky.rain), storm = c01(sky.storm);
  switch (bed) {
    case 'crowd': case 'market': return 1 - 0.5 * rain;
    case 'insects': return 1 - 0.9 * rain;
    case 'air': return 1 + 0.4 * storm;
    case 'trees': return 1 + 0.5 * storm;
    default: return 1;
  }
}

/** The level asked of each bed (0..1) at a place and a time: the districts' recipes by their shares, the sky, the room. */
export function ambienceTarget(a: AmbienceAsk): BedMix {
  const out = mixOf({});
  for (const { id, w } of districtWeights(a.x, a.z)) {
    const m = recipeMix(id, a.part);
    for (const b of AMBIENCE_BEDS) out[b] += m[b] * w;
  }
  for (const b of AMBIENCE_BEDS) out[b] = c01(out[b] * skyK(b, a.sky) * (a.indoor ? INDOOR_K : 1));
  return out;
}

// ── the voice budget ─────────────────────────────────────────────────────────────────────────────────────────────────────
/** The most ambience beds sounding at once. assumption: a phone plays three. */
export const BED_VOICES = Object.freeze({ mobile: 3, other: 5 });
export const bedVoices = (tier: string): number => (tier === 'mobile' ? BED_VOICES.mobile : BED_VOICES.other);
/** A bed already sounding is kept over a challenger unless the challenger is this much louder (no flapping at the cut). */
export const BUDGET_HOLD_K = 1.15;

/** The mix with only the loudest `max` beds (by `weight`, a bed's real gain share); the rest are asked to 0 and fade. */
export function budgetBeds(mix: Readonly<BedMix>, max: number, held: ReadonlySet<AmbienceBed> = new Set(), weight: Readonly<BedMix> = BED_GAIN): BedMix {
  const score = (b: AmbienceBed): number => mix[b] * weight[b] * (held.has(b) ? BUDGET_HOLD_K : 1);
  const ranked = AMBIENCE_BEDS.filter((b) => mix[b] > 0).sort((p, q) => score(q) - score(p) || AMBIENCE_BEDS.indexOf(p) - AMBIENCE_BEDS.indexOf(q));
  const keep = new Set(ranked.slice(0, Math.max(0, Math.floor(max))));
  const out = mixOf({});
  for (const b of AMBIENCE_BEDS) out[b] = keep.has(b) ? mix[b] : 0;
  return out;
}

// ── the slew ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
/** The fastest a bed's level (0..1) may rise / fall in a second. assumption: a full fade takes about two / three seconds. */
export const AMBIENCE_RISE_PER_SEC = 0.5;
export const AMBIENCE_FALL_PER_SEC = 0.35;
/** One step of the model never covers more than this (a stalled frame is not a jump). */
export const MAX_STEP_SEC = 0.25;

/** Move `from` toward `to`, no further than the rates allow in `dt`. */
export function slewToward(from: number, to: number, dt: number, risePerSec: number, fallPerSec: number): number {
  const t = Math.max(0, Math.min(MAX_STEP_SEC, Number.isFinite(dt) ? dt : 0));
  const d = to - from;
  return d >= 0 ? from + Math.min(d, risePerSec * t) : from - Math.min(-d, fallPerSec * t);
}

/** The beds' levels over time: starts silent, follows its target no faster than the two rates. */
export class AmbienceSlew {
  private level: BedMix = mixOf({});
  step(target: Readonly<BedMix>, dt: number): BedMix {
    for (const b of AMBIENCE_BEDS) this.level[b] = c01(slewToward(this.level[b], c01(target[b]), dt, AMBIENCE_RISE_PER_SEC, AMBIENCE_FALL_PER_SEC));
    return { ...this.level };
  }
  now(): BedMix { return { ...this.level }; }
  /** The beds above silence. */
  sounding(eps = 1e-4): Set<AmbienceBed> { return new Set(AMBIENCE_BEDS.filter((b) => this.level[b] > eps)); }
  reset(): void { this.level = mixOf({}); }
}

// ── the gains ────────────────────────────────────────────────────────────────────────────────────────────────────────────
/**
 * A bed's node gain at level 1. For scale (lib/envWeather/plan BED_GAIN, measured 2026-12-15): the wind layer 0.028, the distant
 * crowd 0.022; the hub's own ocean bed plays at 0.07. `air` and `crowd` are those two synths at those two figures; the rest are
 * assumption: beside them, the quiet ones (insects, trees) well under.
 */
export const BED_GAIN: Readonly<BedMix> = Object.freeze({ air: 0.028, crowd: 0.022, market: 0.02, water: 0.03, insects: 0.008, hum: 0.03, trees: 0.016 });
/** The beds' summed gain never passes this at volume 1: the loudest bed the game already plays (the ocean, 0.07). assumption. */
export const AMBIENCE_SUM_CAP = 0.07;

/** Each bed's node gain for a mix and the volume knob: level × its base, the whole scaled down together if the sum would pass the cap. */
export function bedGains(mix: Readonly<BedMix>, volume: number): BedMix {
  const v = Math.max(0, Number.isFinite(volume) ? volume : 0);
  const raw = mixOf({});
  let sum = 0;
  for (const b of AMBIENCE_BEDS) { raw[b] = c01(mix[b]) * BED_GAIN[b]; sum += raw[b]; }
  const k = (sum > AMBIENCE_SUM_CAP ? AMBIENCE_SUM_CAP / sum : 1) * v;
  for (const b of AMBIENCE_BEDS) raw[b] *= k;
  return raw;
}
export const sumGains = (g: Readonly<BedMix>): number => AMBIENCE_BEDS.reduce((s, b) => s + g[b], 0);
