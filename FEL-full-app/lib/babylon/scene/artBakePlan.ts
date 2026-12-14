/**
 * ART · BAKE — the plan (lane/env-bake, 2026-12-08; owner pick 7 Dec: "Baked light + shadow: pre-computed soft light and shadow in
 * corners, under props and between buildings (baked lighting and ambient occlusion), plus reflections that match each place. The
 * biggest jump from 'game-y' to 'real', and it's cheap on phones because it's computed once.").
 *
 * Pure: no Babylon, no DOM. The world specs, the knobs' shipped values, and the maths the offline bake (scripts/art/bake-light.mts)
 * and the runtime (./artBake.ts) share, so both read one source and the tests hold it.
 *
 * WHAT IS BAKED, AND WHY THIS WAY. The worlds' scenery is built in code (no UV2 to hang a classic lightmap on, and the layouts move as
 * lanes land), so the bake is a WORLD-SPACE light map, not a per-mesh one: once per world and tier, the real scene is loaded on the rig
 * and its still scenery rendered straight down into two height fields (everything, and the ground alone); a Node script then traces the
 * sky's visibility over those fields (horizon-based ambient occlusion: for each texel, how much of the sky the surroundings hide) and
 * writes one RGBA map per world (KTX2, UASTC):
 *
 *   R  the ground's light: the open sky the floor sees, darkest in corners, between buildings and UNDER props (a bench, a tower, a
 *      cart: the floor below a thing that stands over it, darker the lower it is)
 *   G  the tops' light: what the top of each thing sees (a roof beside a taller one, a bench seat, a rock)
 *   B  the walls' light, 2 m up: the sky a wall sees across an alley or a court's fence (doubled at runtime: a wall hides its own half)
 *   A  the ground's height (coarse: where a wall's foot is, so a wall darkens toward the ground and fades out with height)
 *
 * At runtime one material plugin per scenery material reads it by the fragment's world position (no UV, no extra draw, one texture
 * fetch): ground materials take R, the tops of things G, the sides a contact gradient times B. Why not vertex AO: the code-built
 * pieces are boxes and planes with a handful of vertices (a 30 m floor has four), so a vertex can't hold a corner's shadow. Why not
 * ray-cast AO per mesh in Node: the meshes only exist in the running scene (the plans are code), and a per-mesh map needs UVs the
 * pieces don't have. The height-field route gets the corners, the alleys and the floor under things from one capture, for one
 * texture fetch a pixel on a phone.
 *
 * Reflections: per area, one capture of the place (the art-courts venue capture's own rule: scenery only, from chest height) taken
 * OFFLINE on the rig, prefiltered (GGX) there and shipped as a Babylon .env; the shiny materials (water, glass, varnish, metal) reflect
 * the world they stand in instead of the mood's 64 px gradient. Nothing is captured on the device: the phone, where the live capture
 * never completes (art-courts' finding), gets it too.
 */

/** Shipped values. 0 = today exactly (nothing loaded, nothing attached); 1 = desktop and TV; 2 = phones too. FEEL-PANEL.md "env-bake". */
export const ART_BAKE_AO = 2;
export const ART_BAKE_REFLECT = 2;
/** The Sanctuary's own gate on both parts (2026-12-14, the measured pass): 0 = the garden keeps today's light even with the two knobs
 *  above on. Ships 0: on the rig its meadow's open grass darkened 7–33 % (the grass tufts are traced as props), its hillsides
 *  darkened (the trace reads a slope's own hill as cover) and the sleeping beds under the shelter wore dark rims — not clearly better,
 *  so it waits for a re-bake (FEEL-PANEL "env-bake", measured). 1 = desktop and TV, 2 = phones too (with art.bakeAo / art.bakeReflect). */
export const ART_BAKE_SANCTUARY = 0;
/** The worlds whose bake has its own gate knob (the id and its shipped value); a world not listed follows the two knobs alone. */
export const BAKE_WORLD_GATE: Readonly<Partial<Record<'venice' | 'stonerise' | 'sanctuary', { id: string; def: number }>>> = Object.freeze({
  sanctuary: { id: 'art.bakeSanctuary', def: ART_BAKE_SANCTUARY },
});

/** How strongly the baked light darkens (0 = none, 1 = the full traced value). New look numbers: the owner's eye is the judge. */
export const BAKE_LOOK = Object.freeze({
  /** desktop and TV; phones (their maps are coarser, so a slightly softer hand reads the same) */
  strength: 1,
  phoneStrength: 0.95,
  /** a wall's foot: the floor's own light beside it (s.r), at least this, rising to 1 by `contactM` up */
  contactFloor: 0.45,
  contactM: 1.1,
  /** the walls' traced light fades out between these heights above their foot (m) */
  wallFadeM: [2.5, 11] as const,
  /** the share of the AO that darkens the direct light too (the hemisphere is a direct light in this engine: the sky's fill); the
   *  rest darkens the image-based fill only */
  direct: 0.8,
  /** specular occlusion: shiny things in a corner reflect less of the sky */
  specular: 0.6,
});

/** Pure: does a knob value reach this tier? 1 = desktop and TV; 2 = every tier (the art-courts rule). */
export function bakeReaches(v: number, tier: string): boolean { return v >= 1.5 || (v >= 0.5 && tier !== 'mobile'); }

/** The bake's tiers: a phone's scenery differs (fewer props, folded kits), so it has its own capture and a coarser map. */
export type BakeTier = 'desktop' | 'mobile';
export const bakeTierOf = (tier: string): BakeTier => (tier === 'mobile' ? 'mobile' : 'desktop');

export interface Rect { minX: number; maxX: number; minZ: number; maxZ: number }

export interface BakeWorldSpec {
  id: 'venice' | 'stonerise' | 'sanctuary';
  /** The mode that shows it (scene.metadata.felModeId). */
  modeId: string;
  /** The map's square on the ground (m). Outside it the light is untouched (faded over the last 4 %). */
  rect: Rect;
  /** The map's size per tier (texels; a power of two each way). */
  res: Record<BakeTier, [number, number]>;
  /** Meshes that are the walkable ground (their tops are the floor layer). Big flat slabs are ground anyway (isGroundShape). */
  groundRe: RegExp;
  /** Never part of the scenery: moving, glowing, see-through or far things (on top of the shared rule, NOT_SCENERY_RE). */
  skipRe: RegExp;
  /** When set, ONLY these are scenery (a world whose actors are plain meshes named by their ids: World 1's monsters, the garden's
   *  creatures). */
  keepRe?: RegExp;
  /** The reflection captures: where each area's picture is taken (x, z; y is the floor's + chest height). */
  probes: Array<{ id: string; x: number; z: number; y?: number }>;
  /** The scenery's knobs: the bake records their values and is set aside when any differs on the device (a prop knob turned off would
   *  leave its shadow behind). */
  knobs: readonly string[];
}

/** A shared rule for the still scenery (the capture and the runtime both use it): not a body, not an effect, not a helper. */
export const NOT_SCENERY_RE = /^(__|fel_|acc_|bk_|nexus_sky|sky|dome|juice_|fx_|burst|trail|spark|glint|mote|ring_|player_ring|.*_contact$|.*shadow.*|.*_cam(block|era)|camblock|hdr|probe|bird|gull|butterfl|shaft|beam|halo|glow|cloud|haze|fog)/i;

export const BAKE_WORLDS: readonly BakeWorldSpec[] = Object.freeze([
  {
    id: 'venice', modeId: 'venice_hub',
    // the park (v1Area -110..46 × -142..14) and its rim: the boardwalk row, the sand to the waterline, the shops across the path
    rect: { minX: -150, maxX: 86, minZ: -182, maxZ: 54 },
    res: { desktop: [1024, 1024], mobile: [512, 512] },
    groundRe: /^(venice_(sand|park|bikepath|boardwalk|ground|walk)|court|vb_(ground|walk|path|deck)|.*(floor|ground|paving|path|sand|plaza)$)/i,
    skipRe: /^(venice_sea|venice_swash|sea|ocean|surf|swash|venice_player|venice_local|venice_life|vl_|locals?_|npc|jogger|shoot|ball|crowd|watcher|walkup|venice_ring|ring)/i,
    probes: [{ id: 'courts', x: -32, z: -64 }, { id: 'beach', x: -128, z: -64 }],
    knobs: ['art.veniceSea', 'art.veniceGround', 'art.veniceProps', 'art.venicePier', 'venue.veniceLookV2', 'venue.hubMidgroundV1', 'venue.coastDoor', 'venue.storyDoor'],
  },
  {
    id: 'stonerise', modeId: 'adventure',
    // World 1: five stone decks over the void from the first gate (z −600) to the arena's lip (z −110)
    rect: { minX: -64, maxX: 64, minZ: -618, maxZ: -98 },
    res: { desktop: [512, 2048], mobile: [256, 1024] },
    // the world's pieces (story_w1_ground: the decks; _block, _wall, _decor), the deck lips, the art's merged stone, iron and folded
    // flora, the nature kit (dress_prop_…: trunks, rocks and the low-poly crowns); never the rails, the party or the monsters
    groundRe: /^(story_w1_ground|dress_w1_lip)/,
    skipRe: /^(w1art_(sky|cloud|bird|banner|glint|paving)|rails_)/,
    keepRe: /^(story_w1_(ground|block|wall|decor)|dress_w1_(lip|cap|post)|w1art_(stone|iron|flora_)|dress_prop_)/,
    probes: [{ id: 'causeway', x: 0, z: -560 }, { id: 'field', x: 0, z: -330 }, { id: 'arena', x: 0, z: -170 }],
    knobs: ['art.world1', 'art.world1Life'],
  },
  {
    id: 'sanctuary', modeId: 'sanctuary',
    // the garden inside its fence (±34 m) and the first roll of the hills
    rect: { minX: -56, maxX: 56, minZ: -56, maxZ: 56 },
    res: { desktop: [512, 512], mobile: [256, 256] },
    // the garden's build (sanct_…), the look pass's land, paths, deck and trees (sanct_art_…, ht_…, its kit's trees and rocks on the hills
    // coast_prop_sanct_…); creatures are named by their ids
    groundRe: /^sanct_(art_land|art_paths|art_deck|ground|court|sand|plaza$|pond_bed)/,
    skipRe: /^sanct_(ball|pond_water|lily|art_(motes|ripples|birds|wings|heads|stems|fall|beam|lanterns)|flowers|hold)/,
    keepRe: /^(sanct_|ht_|coast_prop_sanct_)/,
    probes: [{ id: 'garden', x: 0, z: 0 }],
    knobs: ['art.sanctuaryLight', 'art.sanctuaryGround', 'art.sanctuaryDressing'],
  },
] as BakeWorldSpec[]);

export const bakeWorldFor = (modeId: string | null | undefined): BakeWorldSpec | null => BAKE_WORLDS.find((w) => w.modeId === modeId) ?? null;

/** Pure: is this a big flat slab (a floor, a deck, a court), whatever its name? Ground if it is wide both ways and thin. */
export function isGroundShape(size: { x: number; y: number; z: number }): boolean {
  return Math.min(size.x, size.z) >= 6 && size.y <= 0.6;
}

/** Where the published maps live (under public/). */
export const bakeDir = (world: BakeWorldSpec['id']): string => `/art/bake/${world}`;
export const aoFile = (tier: BakeTier): string => `ao_${tier}.ktx2`;
export const envFile = (probe: string, tier: BakeTier): string => `env_${probe}_${tier}.env`;
export const MANIFEST = 'manifest.json';

/** What the bake writes beside the maps, and the runtime checks. */
export interface BakeManifest {
  world: BakeWorldSpec['id'];
  version: 1;
  bakedAt: string;
  /** git HEAD of the tree that was baked */
  commit: string;
  tiers: Partial<Record<BakeTier, {
    rect: Rect;
    res: [number, number];
    /** the A channel: height = hMin + a * hRange (m) */
    hMin: number; hRange: number;
    /** the meshes the map was traced from (the runtime lights exactly these; a new one is left as it is) */
    meshes: string[];
    /** the ground meshes among them */
    ground: string[];
    /** the knobs' values at the bake (the runtime stands the map down when any differs) */
    knobs: Record<string, number>;
    /** the probes shipped for this tier, and the glossy materials they were measured on */
    probes: Array<{ id: string; x: number; y: number; z: number; size: number }>;
  }>>;
}

/** Pure: the knobs the device has that differ from the bake's (empty = the map matches the scenery). */
export function staleKnobs(baked: Record<string, number>, now: (id: string) => number): string[] {
  return Object.entries(baked).filter(([id, v]) => Math.abs(now(id) - v) > 1e-6).map(([id]) => id);
}

/** Pure: the probe nearest a point (the area the camera is in). */
export function nearestProbe<T extends { x: number; z: number }>(probes: readonly T[], x: number, z: number): T | null {
  let best: T | null = null, d = Infinity;
  for (const p of probes) { const e = (p.x - x) ** 2 + (p.z - z) ** 2; if (e < d) { d = e; best = p; } }
  return best;
}

/** Pure: does a mesh's box on the ground touch the map's square? (The plugin goes only on scenery the map covers.) */
export function touchesRect(r: Rect, b: { minX: number; maxX: number; minZ: number; maxZ: number }): boolean {
  return b.maxX >= r.minX && b.minX <= r.maxX && b.maxZ >= r.minZ && b.minZ <= r.maxZ;
}

// ── the trace (the offline bake's maths; pure and tested) ───────────────────────────────────────────────────────────────────────

/** A height field: `h[j * w + i]` is the top at texel (i, j), x = minX + (i + 0.5) · sx, z = minZ + (j + 0.5) · sz; NaN = nothing (the
 *  void under World 1's islands, the sky past the map). */
export interface HeightField { w: number; h: number; sx: number; sz: number; data: Float32Array }

export interface TraceOptions {
  /** directions round the compass */
  dirs: number;
  /** how far a thing still hides the sky (m) */
  maxM: number;
  /** steps along each direction (spaced closer near the point) */
  steps: number;
}
export const TRACE: TraceOptions = Object.freeze({ dirs: 24, maxM: 14, steps: 24 });

/**
 * Pure: the share of the sky a point at height `y0` over texel (i, j) sees, from the heights round it (horizon-based ambient occlusion:
 * per direction the highest horizon angle θ, occluders fading out toward maxM; visibility = 1 − mean sin θ, cosine-weighted).
 * `skipM`: ignore what lies nearer than this (a point on a thing's own top would otherwise see its own edge's texels).
 */
export function skyVisibility(f: HeightField, i: number, j: number, y0: number, o: TraceOptions = TRACE, skipM = 0, rot = 0): number {
  const tab = stepTable(f, o, rot);
  let occ = 0;
  for (let d = 0; d < o.dirs; d++) {
    let best = 0;
    for (let s = 0; s < o.steps; s++) {
      const q = (d * o.steps + s) * 4;
      const r = tab[q + 2];
      if (r < skipM) continue;
      const ii = i + tab[q], jj = j + tab[q + 1];
      if (ii < 0 || jj < 0 || ii >= f.w || jj >= f.h) break;
      const hh = f.data[jj * f.w + ii];
      if (!(hh > y0)) continue;   // NaN (void) or lower: no cover
      const dy = hh - y0;
      const v = (dy / Math.sqrt(dy * dy + r * r)) * tab[q + 3];
      if (v > best) best = v;
    }
    occ += best;
  }
  return Math.max(0, Math.min(1, 1 - occ / o.dirs));
}

/** Per direction and step: the texel offset (di, dj), the distance r and its fade. Quadratic spacing: dense near the point (contact),
 *  sparse far out. `rot` (0..3) turns the compass by a quarter of a step: neighbouring texels trace different directions, so a thin
 *  pole casts a soft halo after the blur instead of a star of 16 rays. Cached per grid, options and turn. */
const TABLES = new Map<string, Float64Array>();
export const ROTATIONS = 4;
function stepTable(f: HeightField, o: TraceOptions, rot = 0): Float64Array {
  const key = `${f.sx},${f.sz},${o.dirs},${o.steps},${o.maxM},${rot}`;
  let t = TABLES.get(key);
  if (t) return t;
  t = new Float64Array(o.dirs * o.steps * 4);
  const step0 = Math.min(f.sx, f.sz);
  for (let d = 0; d < o.dirs; d++) {
    const a = ((d + (rot + 0.5) / ROTATIONS) / o.dirs) * Math.PI * 2, dx = Math.cos(a), dz = Math.sin(a);
    for (let s = 1; s <= o.steps; s++) {
      const u = s / o.steps, r = Math.max(step0, u * u * o.maxM), q = (d * o.steps + s - 1) * 4;
      t[q] = Math.round((dx * r) / f.sx); t[q + 1] = Math.round((dz * r) / f.sz); t[q + 2] = r; t[q + 3] = 1 - (r / o.maxM) ** 2;
    }
  }
  TABLES.set(key, t);
  return t;
}

/** Pure: the floor under a thing that stands over it (clearance m): a bench's 0.45 m → dark; a 4 m arch → light shade. */
export function underCover(clearance: number): number {
  const t = Math.max(0, Math.min(1, (clearance - 0.2) / 4.8));
  return 0.3 + 0.5 * (t * t * (3 - 2 * t));
}

/** Where a texel counts as covered: the top stands this far over the floor. */
export const COVER_M = 0.25;
/** The walls' channel is traced this far over the floor. */
export const WALL_PROBE_M = 2;

export interface AoChannels { r: Float32Array; g: Float32Array; b: Float32Array; ground: Float32Array }

/**
 * Pure: trace the three light channels from the two height fields (the same grid). `top` = every still thing; `ground` = the floor
 * layer only. Where the floor is missing (NaN) the ground height falls back to the top (a deck's own top is its floor).
 */
export function traceChannels(top: HeightField, groundF: HeightField, o: TraceOptions = TRACE, onRow?: (j: number) => void): AoChannels {
  const n = top.w * top.h;
  const r = new Float32Array(n), g = new Float32Array(n), b = new Float32Array(n), gr = new Float32Array(n);
  const texel = Math.max(top.sx, top.sz);
  for (let j = 0; j < top.h; j++) {
    for (let i = 0; i < top.w; i++) {
      const k = j * top.w + i;
      const t = top.data[k];
      let fl = groundF.data[k];
      if (!(fl === fl)) fl = t;   // NaN floor → the top is the floor (or nothing at all)
      gr[k] = fl;
      if (!(t === t)) { r[k] = 1; g[k] = 1; b[k] = 1; continue; }   // the void: open sky
      const rot = (i + 2 * j) % ROTATIONS;
      const topVis = skyVisibility(top, i, j, t + 0.02, o, texel * 1.5, rot);
      g[k] = topVis;
      const covered = t - fl > COVER_M;
      // the floor under a thing: by its clearance alone (a tree's crown 9 m up shades, it is not a wall round the trunk's foot)
      r[k] = covered ? underCover(t - fl) : topVis;
      b[k] = skyVisibility(top, i, j, fl + WALL_PROBE_M, o, texel * 1.5, rot);
    }
    onRow?.(j);
  }
  return { r, g, b, ground: gr };
}

/** Pure: a separable box blur (radius in texels, `passes` times ≈ a Gaussian) — the shadows' soft edge. */
export function blur(src: Float32Array, w: number, h: number, radius: number, passes = 2): Float32Array {
  if (radius < 1) return src.slice();
  const a = src.slice(), tmp = new Float32Array(src.length);
  const R = Math.round(radius), span = 2 * R + 1;
  for (let p = 0; p < passes; p++) {
    for (let j = 0; j < h; j++) {
      let acc = 0;
      for (let i = -R; i <= R; i++) acc += a[j * w + Math.min(w - 1, Math.max(0, i))];
      for (let i = 0; i < w; i++) {
        tmp[j * w + i] = acc / span;
        acc += a[j * w + Math.min(w - 1, i + R + 1)] - a[j * w + Math.max(0, i - R)];
      }
    }
    for (let i = 0; i < w; i++) {
      let acc = 0;
      for (let j = -R; j <= R; j++) acc += tmp[Math.min(h - 1, Math.max(0, j)) * w + i];
      for (let j = 0; j < h; j++) {
        a[j * w + i] = acc / span;
        acc += tmp[Math.min(h - 1, j + R + 1) * w + i] - tmp[Math.max(0, j - R) * w + i];
      }
    }
  }
  return a;
}

/** Pure: the open ground's light (the 90th percentile of a channel over the texels that have a floor): the bake divides by it, so the
 *  world's open ground keeps the light its own lane tuned (1) and only what is hidden darkens — a garden in a bowl of hills is not
 *  dimmed all over. */
export function openLevel(ch: Float32Array, ground: Float32Array, q = 0.9): number {
  const v: number[] = [];
  for (let k = 0; k < ch.length; k++) if (ground[k] === ground[k]) v.push(ch[k]);
  if (!v.length) return 1;
  v.sort((a, b) => a - b);
  return Math.max(0.05, v[Math.min(v.length - 1, Math.floor(q * v.length))]);
}
/** Pure: divide a channel by its open level, capped at 1. */
export function relativeTo(ch: Float32Array, level: number): Float32Array { return ch.map((x) => Math.min(1, x / level)); }

/** Pure: the A channel's range: the lowest and highest floor in the field (NaN skipped), padded a little. hMin − 1 marks the void. */
export function heightRange(ground: Float32Array): { hMin: number; hRange: number } {
  let lo = Infinity, hi = -Infinity;
  for (const v of ground) { if (!(v === v)) continue; if (v < lo) lo = v; if (v > hi) hi = v; }
  if (!Number.isFinite(lo)) return { hMin: -1, hRange: 2 };
  const hMin = lo - 1;
  return { hMin, hRange: Math.max(2, hi - hMin + 0.5) };
}

/** The traced light's contrast (stored value = visibility ^ AO_CONTRAST): a little more than the physical value, so a contact shadow
 *  reads at a glance on a small screen. New look number; the owner's eye is the judge (1 = the physical trace). */
export const AO_CONTRAST = 1.6;

/** Pure: pack the channels into RGBA8 (row 0 = minZ); the ground's and the tops' light at AO_CONTRAST. */
export function packRgba(c: AoChannels, range: { hMin: number; hRange: number }): Uint8Array {
  const n = c.r.length, out = new Uint8Array(n * 4);
  const q = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255)));
  for (let k = 0; k < n; k++) {
    const fl = c.ground[k];
    out[k * 4] = q(c.r[k] ** AO_CONTRAST); out[k * 4 + 1] = q(c.g[k] ** AO_CONTRAST); out[k * 4 + 2] = q(c.b[k]);   // the walls' channel raw: it is doubled at runtime first, then given the contrast
    out[k * 4 + 3] = fl === fl ? q((fl - range.hMin) / range.hRange) : 0;
  }
  return out;
}

/** Pure: the runtime's light at a fragment (the shader's own formula, in TypeScript, so the tests hold the GLSL's intent).
 *  `s` = the map's RGBA (0..1) at the fragment's outward sample; `up` = 0..1 how much it faces the sky; `isGround` the material's class. */
export function lightAt(s: [number, number, number, number], y: number, up: number, isGround: boolean, range: { hMin: number; hRange: number }): number {
  const L = BAKE_LOOK;
  const floor = range.hMin + s[3] * range.hRange;
  const t = y - floor;
  const contact = Math.max(s[0], L.contactFloor) + (1 - Math.max(s[0], L.contactFloor)) * smooth(0, L.contactM, t);
  const wall = Math.min(1, s[2] * 2) ** AO_CONTRAST;
  const side = contact * (wall + (1 - wall) * smooth(L.wallFadeM[0], L.wallFadeM[1], t));
  const top = isGround ? s[0] : s[1];
  return side + (top - side) * up;
}
function smooth(a: number, b: number, x: number): number { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }
