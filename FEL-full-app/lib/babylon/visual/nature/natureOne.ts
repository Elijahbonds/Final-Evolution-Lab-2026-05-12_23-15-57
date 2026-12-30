/**
 * THE NATURE SET (lane/rich-nature, 2026-12-30; the owner: "Our open world looks blocky: simple palms, flat ground").
 * Palms and three other trees with real trunks and leaves that move in the wind, bushes, grass, stones, and a ground of
 * sand, grass, dirt and paving that blends at its edges. Warm late sun. Every model and every texture is made in code in
 * this folder: nothing is downloaded and no file is added under public/.
 *
 *   natureOne.ts       this file: the switch, the tiers, the light
 *   natureMath.ts      seeded numbers and tiling noise
 *   naturePixels.ts    the painted textures (one leaf-and-bark sheet, four ground surfaces), as plain pixels
 *   natureGeo.ts       the shapes, near and far, as plain arrays
 *   natureMaterial.ts  one material for every plant and stone: wind, sun through the leaves, haze
 *   natureField.ts     the batches: one draw per kind per distance, however many stand there
 *   natureGround.ts    the ground: four surfaces blended by their own height, with the trees' shade on it
 *   natureShowcase.ts  the small test scene (the only place this is shown)
 *
 * Knob art.natureOne: 0. Nothing in the city, the Coast or Venice reads this folder; `mountNature` and `mountNatureGround`
 * return null while the switch is 0, so a caller keeps what it draws today.
 */
import { feel } from '@/lib/feel-panel/feel';

/** art.natureOne: 1 = the nature set is built where a scene asks for it; 0 = nothing of it is built. */
export const ART_NATURE_ONE = 0;
export function natureOneOn(): boolean { return feel('art.natureOne', ART_NATURE_ONE) >= 0.5; }

/** The two builds. A phone gets half-size textures, a nearer switch to the far shapes, less grass and no moving shade. */
export type NatureTier = 'desktop' | 'mobile';
export function natureTierOf(scene: { metadata?: unknown } | null | undefined): NatureTier {
  return (scene?.metadata as { felTier?: string } | null | undefined)?.felTier === 'mobile' ? 'mobile' : 'desktop';
}

/** Everything a tier decides, in one row each [TUNE]. */
export interface NatureBudget {
  /** The leaf-and-bark sheet's side, and one ground surface's side (pixels). */
  atlasPx: number; groundPx: number;
  /** A tree nearer than this is the near shape (m); beyond, the far one. */
  treeNearM: number;
  /** Bushes and stones: near shape inside this (m). */
  smallNearM: number;
  /** Grass is drawn inside this (m), and this share of what was placed is kept. */
  grassM: number; grassKeep: number;
  /** Metres between ground vertices. */
  groundCellM: number;
  /** Normal maps on the ground, and the shade that moves with the wind. */
  groundNormals: boolean; movingShade: boolean;
}
export const NATURE_BUDGET: Record<NatureTier, NatureBudget> = {
  desktop: { atlasPx: 1024, groundPx: 512, treeNearM: 48, smallNearM: 26, grassM: 42, grassKeep: 1, groundCellM: 1.5, groundNormals: true, movingShade: true },
  mobile: { atlasPx: 512, groundPx: 256, treeNearM: 28, smallNearM: 12, grassM: 16, grassKeep: 0.45, groundCellM: 3, groundNormals: false, movingShade: false },
};
/** Leaving the near ring takes this much further than entering it, so a tree on the line does not flicker. */
export const LOD_HYSTERESIS = 1.12;

export type Rgb = readonly [number, number, number];

/** The light the set is drawn in. Directions are unit vectors; `sunTo` points TOWARD the sun. Colours are linear 0..1. */
export interface NatureLook {
  sunTo: readonly [number, number, number];
  sun: Rgb; sky: Rgb; bounce: Rgb;
  /** Haze: its colour, and the distances it starts and is full (m). */
  haze: Rgb; hazeFrom: number; hazeTo: number;
  /** The wind's heading on the ground (x, z), and its strength 0..1. */
  wind: readonly [number, number]; windStrength: number;
}
/** Late afternoon, the sun low in the west: gold on what it reaches, a clear blue in the shade. [TUNE] */
export const LATE_SUN: NatureLook = {
  sunTo: norm3([-0.62, 0.46, -0.42]),
  sun: [2.0, 1.36, 0.74], sky: [0.26, 0.4, 0.68], bounce: [0.42, 0.3, 0.17],
  haze: [0.95, 0.66, 0.42], hazeFrom: 70, hazeTo: 520,
  wind: [0.86, 0.5], windStrength: 0.55,
};

export function norm3(v: readonly [number, number, number]): [number, number, number] {
  const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l];
}

/** Light to the screen, as the shaders do it (a filmic curve, then gamma). For the sky and the tests. */
export function toScreen(v: number): number { const x = Math.max(0, v) * 0.72; return Math.pow(Math.min(1, Math.max(0, (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14))), 0.4545); }
