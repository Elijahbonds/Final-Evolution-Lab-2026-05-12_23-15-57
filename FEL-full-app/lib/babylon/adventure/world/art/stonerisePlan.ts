/**
 * STONERISE, THE PLAN (lane/env-world1, 2026-12-05; docs/PLAN-ART-10PHASE.md phase 8, "Story worlds: World 1"). Pure: numbers and
 * places, no Babylon. The view is world/art/stonerise.ts.
 *
 * World 1 is Stonerise (the owner's name, card v14): "a stone world you climb out of". The look this plan builds, in the story's own
 * terms (mostly fantasy, real heart, hopeful): sunlit stone islands over a sea of morning cloud; old flagstone causeways between them;
 * an amphitheatre at the top whose floor is an old court, worn, with a rim at each end — the first court the hero climbs to. Lanterns
 * along the way (the Lamplighter keeps the lights on), banners on the old posts (Stonebanner's), birds over the drops.
 *
 * VIEW ONLY. Nothing here is a piece: no collision, no sight line, no spawn, no encounter and no trigger changes (the sim reads the
 * pieces; `blockedBy` from the dressing holds every solid prop clear of what you play with, and the tests hold every place to it).
 * The hub (Crossroads Court) keeps today's look: the mood blends in only south of the void between them (`stoneriseWeight`).
 */

import { blockedBy, hash01 } from '../dress';
import { groundYOf } from '../pieces';
import { RIM_HEIGHT_M } from '../../../core/courtDims';
import type { StoryWorldSpec } from '../story/spec';

/** art.world1: 0 = World 1 as before (nothing built); 1 = desktop and TV; 2 = phones too. */
export const ART_WORLD1 = 2;
/** art.world1Life: the moving things (sway, banners, birds, the cloud sea's drift, the light motes) — 0 none, 1 desktop/TV, 2 phones too. */
export const ART_WORLD1_LIFE = 2;

/** Which tiers a 0/1/2 knob reaches (pure). */
export function artOn(level: number, phone: boolean): boolean {
  return level >= 2 || (level >= 1 && !phone);
}

// ── the mood ────────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** How much of Stonerise's light the camera is in: 1 south of `full` (World 1), 0 north of `none` (the hub's side of the void). */
export const WEIGHT_Z = { full: -112, none: -58 } as const;
export function stoneriseWeight(camZ: number): number {
  const t = (WEIGHT_Z.none - camZ) / (WEIGHT_Z.none - WEIGHT_Z.full);
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
}

/** Stonerise's light (new look numbers, all `assumption:` on the look; the owner's eye is the judge). The hub keeps the mood's own. */
export const STONERISE_MOOD = {
  /** the sun: a warm late-morning white, a touch under the daylight mood's 2.6 (the sky's own sun is soft) */
  sun: '#fff1dc', sunIntensity: 2.35,
  /** the sky light from above, and the bounce from below: warm stone, not the mood's grey (#5a5a52) */
  hemiSky: '#d4e6ff', hemiGround: '#a08a6a', hemiIntensity: 0.95,
  /** the air: EXP2 in the horizon's colour, thicker than the daylight haze (0.0028) so the islands ahead step back */
  fog: '#c9d8ea', fogDensity: 0.0042,
} as const;

// ── the surfaces ────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Metres one tile covers (the textures' own scale: aerial grass 15 m was too coarse up close, so 7). */
export const TILE_M = { grass: 7, cliff: 4.2, wall: 2.6, paving: 2.4 } as const;
/** The UVs the dressing projects (dress.ts TOP_TILE_M.grass, STONE_TILE_M): a texture's scale is set against them. */
export const DRESS_TILE_M = { top: 4, stone: 5 } as const;
/** The surfaces' tints (sRGB): the moss photograph calmed (at white it read acid yellow under the sun), the stone a little warm. */
export const TINT = { grass: '#aab59c', cliff: '#e8dccb', wall: '#e6ddd0', paving: '#e6e0d6', lip: '#7d6c58' } as const;

// ── the places ──────────────────────────────────────────────────────────────────────────────────────────────────────────────

export interface Rect { x0: number; x1: number; z0: number; z1: number }
/** The flagstone causeway down each lane and the field, and the arena's court floor (ground-level overlays: nothing to trip on). */
export function pavingOf(w: StoryWorldSpec): Rect[] {
  if (w.id !== 'w1') return [];
  const out: Rect[] = [];
  for (const p of w.pieces) {
    if (p.kind !== 'flat') continue;
    const wide = p.maxX - p.minX;
    if (wide >= 50) out.push({ x0: p.minX + 3, x1: p.maxX - 3, z0: p.minZ + 4, z1: p.maxZ - 3 });            // the arena floor
    else out.push({ x0: -2.2, x1: 2.2, z0: p.minZ + 1.2, z1: p.maxZ - 1.2 });                                 // a causeway
  }
  return out;
}

/** The arena's old court: two half-courts facing each other along x, each rim hung off a side wall (the wall is a solid piece). */
export const COURT = { z: -145, halfW: 7.5, baseX: 28.6, rimX: 27.3, rimY: RIM_HEIGHT_M, keyW: 4.9, ftDist: 5.8, arcR: 6.75 } as const;

export type SolidKind = 'pillar' | 'arch' | 'post';
export interface Solid { kind: SolidKind; x: number; z: number; h: number; r: number; yaw: number }
export interface Lantern { x: number; z: number; h: number }
export interface Banner { x: number; z: number; h: number; yaw: number; phase: number }

/** Broken columns along the lanes' edges, an arch over the start, lantern posts along the causeways, banner posts in the field. */
export function solidsOf(w: StoryWorldSpec): { solids: Solid[]; lanterns: Lantern[]; banners: Banner[] } {
  const solids: Solid[] = [], lanterns: Lantern[] = [], banners: Banner[] = [];
  if (w.id !== 'w1') return { solids, lanterns, banners };
  const ok = (x: number, z: number, tall = true) => groundYOf(w.pieces, x, z) === 0 && !blockedBy(w, x, z, tall);
  // the first gate's arch: two piers and a lintel behind the start (z −599), the party walks out from under it
  for (const x of [-4.2, 4.2]) solids.push({ kind: 'arch', x, z: -598.6, h: 6.4, r: 0.75, yaw: 0 });
  const flats = w.pieces.filter((p) => p.kind === 'flat');
  flats.forEach((p, fi) => {
    const wide = p.maxX - p.minX >= 50, field = !wide && p.maxX - p.minX >= 30;
    // columns: both edges, every ~15 m, broken at random heights
    const edgeIn = wide ? 1.4 : 0.9;
    for (const [si, x] of [[0, p.minX + edgeIn], [1, p.maxX - edgeIn]] as const) {
      for (let z = p.minZ + 6, k = 0; z < p.maxZ - 4; z += 14 + 4 * hash01(fi, si, k), k++) {
        const h = 1.4 + 3.6 * hash01(fi * 7 + si, k, 3);
        if (ok(x, z)) solids.push({ kind: 'pillar', x, z, h, r: 0.42, yaw: hash01(fi, k, 9) * Math.PI });
      }
    }
    // lanterns: beside the causeway (or round the arena), every ~22 m, alternating sides
    if (!wide) {
      for (let z = p.minZ + 9, k = 0; z < p.maxZ - 6; z += field ? 26 : 20, k++) {
        const x = (k % 2 ? 1 : -1) * 3.4;
        if (ok(x, z, false)) lanterns.push({ x, z, h: 2.6 });
      }
    } else {
      for (const x of [-24, 24]) for (const z of [-170, -124]) if (ok(x, z, false)) lanterns.push({ x, z, h: 3.2 });
    }
    // banners: on tall posts in the field's outer margin, and either side of the arena's mouth
    if (field) for (let z = p.minZ + 20, k = 0; z < p.maxZ - 12; z += 34, k++) {
      for (const x of [p.minX + 2.2, p.maxX - 2.2]) if (ok(x, z)) banners.push({ x, z, h: 5.2, yaw: x < 0 ? Math.PI / 2 : -Math.PI / 2, phase: hash01(k, x, 5) * 6.28 });
    }
    if (wide) for (const x of [-9, 9]) if (ok(x, -177)) banners.push({ x, z: -177, h: 6, yaw: 0, phase: hash01(x, 1, 6) * 6.28 });
  });
  return { solids, lanterns, banners };
}

/** The birds: a few loose flocks circling over the voids (centre, radius, height, count). */
export const FLOCKS: ReadonlyArray<{ x: number; z: number; r: number; y: number; n: number; speed: number }> = [
  { x: 22, z: -490, r: 26, y: 14, n: 5, speed: 0.22 },
  { x: -30, z: -360, r: 32, y: 18, n: 6, speed: 0.18 },
  { x: 18, z: -250, r: 40, y: 24, n: 4, speed: 0.15 },
  { x: -12, z: -80, r: 30, y: 12, n: 5, speed: 0.2 },
];
