/**
 * ENV · SCALE — the plan (lane/env-scale, 2026-12-15; queued environment lanes item 3, owner pick 2026-12-07: "a real horizon (skyline,
 * hills, distant islands as impostors/cards); GPU-instanced dense foliage and grass; ground decals (cracks, leaves, puddles); scenery
 * LODs via the pipeline; occlusion culling where it pays"). Cross-world: the Venice hub, Stonerise (World 1) and the Sanctuary.
 *
 * Pure: no Babylon, no DOM. The knobs' shipped values, each world's horizon, and where every tuft of grass and every decal goes, so the
 * runtime (./envScale.ts) and the tests read one source.
 *
 *   horizon    far land as one ring of silhouettes round the camera (an impostor: cards of hills, ridges, a skyline, islands), drawn
 *              like the sky (it rides with the eye, so it never comes nearer), coloured by vertex with the air between baked in and the
 *              world's haze laid over its foot. No texture, one draw for every layer of a world.
 *   foliage    dense grass: one blade cluster, GPU thin instances (one draw for thousands), placed only where the world's own rules say
 *              open ground is (never a path, a court, a spawn, a gate, a rail or a monster's spot). Its LOD is in the shader: the far
 *              tufts thin out by distance and are gone past `LOD.grassGone` (no draw, no CPU per tuft).
 *   decals     cracks in the paving and concrete, fallen leaves under trees and along edges, shallow puddles where water would stand.
 *              No graffiti, no letters, no brand: shapes only. Two draws (the matte marks, the wet puddles), no texture.
 *   lod        the worlds' own small still scenery handed to the engine's LOD (`addLODLevel(d, null)`): past the distance at which it
 *              covers less than LOD.propPx pixels it is not drawn. Measured per world (FEEL-PANEL "env-scale").
 *   occlusion  the engine's occlusion queries on the big still scenery (a building, a wall, a stand): a mesh hidden behind another is
 *              not drawn. Each query is a draw of its own: it only pays where a lot hides behind a little (measured).
 *
 * Each knob: 0 = the world exactly as before (nothing built, nothing changed); 1 = desktop and TV; 2 = phones too.
 */

import { blockedBy, hash01 } from '../adventure/world/dress';
import { groundYOf } from '../adventure/world/pieces';
import { COURT, pavingOf, solidsOf } from '../adventure/world/art/stonerisePlan';
import type { StoryWorldSpec } from '../adventure/world/story/spec';
import { SPOTS } from '@/lib/adventure/venice/layout';
import { FLAT_HALF, HEART_TREE, busy, hillY, onPath } from '@/lib/sanctuary/art/plan';
import { FRUIT_TREES } from '@/lib/sanctuary/layout';

// ── the knobs live in ./envScaleKnobs.ts (the light rig loads that one in every mode); re-exported here ──
export { ENV_HORIZON, ENV_FOLIAGE, ENV_DECALS, ENV_LOD, ENV_OCCLUSION, ENV_PARTS, ENV_WORLDS, envReaches, envWorldOf } from './envScaleKnobs';
export type { EnvPart, EnvWorld } from './envScaleKnobs';
import type { EnvWorld } from './envScaleKnobs';

/** The LOD and draw-distance numbers (new numbers; `assumption:` on the look, the owner's eye is the judge). */
export const LOD = Object.freeze({
  /** grass: full density inside `grassFull` m of the camera, thinning to none at `grassGone` (desktop/TV, phones) */
  grassFull: { desktop: 26, mobile: 16 },
  grassGone: { desktop: 60, mobile: 34 },
  /** scenery LOD: a still prop is dropped when it would cover fewer than this many pixels of the screen's height */
  propPx: 1.5,
  /** only props this small (bounding radius, m) are handed to the LOD: anything bigger is a landmark */
  propMaxR: 3,
  /** occlusion: only still scenery at least this big (bounding radius, m) asks whether it is hidden (smaller is not worth a query) */
  occluderMinR: 2.5,
});

// ── the horizon ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** A silhouette layer. Azimuth: 0 = north (−z), 90 = east (+x), 180 = south (+z), 270 = west (−x). Angles in degrees from the eye. */
export interface HorizonLayer {
  id: string;
  kind: 'hills' | 'peaks' | 'skyline' | 'islands';
  /** the arc it spans, clockwise from `az[0]` to `az[1]` (wraps through 0) */
  az: readonly [number, number];
  /** its foot, in degrees below the eye (negative: under the horizon line, so it stands on the sea, the clouds or the land) */
  base: number;
  /** its tops: [low, high] degrees above the foot */
  h: readonly [number, number];
  /** its colour (sRGB) before the air: a far, lit land */
  color: string;
  /** how much of the haze is over its tops (0..1); its foot is always fully in the haze */
  haze: number;
  /** its distance as a share of the ring's radius (the far layer 1, nearer ones less: drawn in front) */
  r: number;
  seed: number;
}

/** Each world's horizon. New look numbers, `assumption:` (the owner's eye is the judge): real-world-INSPIRED for Venice (public
 *  geography only: the coast's hills to the north, the city and the hills inland to the east, a headland south, an island out west),
 *  islands of stone over the sea of cloud for Stonerise, blue ridges behind the green hills for the Sanctuary. */
export const HORIZON: Readonly<Record<EnvWorld, readonly HorizonLayer[]>> = Object.freeze({
  venice: [
    { id: 'coast-hills', kind: 'hills', az: [292, 62], base: -0.5, h: [1.4, 4.6], color: '#6c7a72', haze: 0.55, r: 1, seed: 11 },
    { id: 'inland-hills', kind: 'hills', az: [40, 150], base: -0.4, h: [1.2, 3.0], color: '#7a8478', haze: 0.62, r: 1, seed: 12 },
    { id: 'city', kind: 'skyline', az: [62, 132], base: -0.3, h: [0.5, 2.2], color: '#8e8f93', haze: 0.42, r: 0.96, seed: 13 },
    { id: 'headland', kind: 'hills', az: [150, 212], base: -0.4, h: [0.6, 2.4], color: '#707c78', haze: 0.6, r: 1, seed: 14 },
    { id: 'island', kind: 'islands', az: [236, 264], base: -0.12, h: [0.25, 1.1], color: '#7d8a96', haze: 0.72, r: 1, seed: 15 },
  ],
  stonerise: [
    { id: 'far-peaks', kind: 'peaks', az: [0, 360], base: -3, h: [0.6, 5.2], color: '#a9b6c6', haze: 0.72, r: 1, seed: 21 },
    { id: 'islands', kind: 'islands', az: [0, 360], base: -3.6, h: [0.8, 3.4], color: '#9a8f7e', haze: 0.5, r: 0.95, seed: 22 },
  ],
  sanctuary: [
    { id: 'far-peaks', kind: 'peaks', az: [280, 110], base: -1, h: [3.5, 9], color: '#9fb2c4', haze: 0.7, r: 1, seed: 31 },
    { id: 'ridges', kind: 'hills', az: [0, 360], base: -1.2, h: [1.6, 5.2], color: '#68856e', haze: 0.5, r: 0.96, seed: 32 },
  ],
});

/** The ring's angular step (deg): desktop and TV, phones. */
export const HORIZON_STEP = { desktop: 0.75, mobile: 2 } as const;

/** Pure: is `az` (deg) inside the layer's arc (clockwise from az[0] to az[1]); and how far in (0 at the ends, 1 well inside: the
 *  silhouette's ends taper into the haze instead of stopping as a cliff). */
export function arcIn(l: HorizonLayer, az: number): number {
  const [a0, a1] = l.az;
  const span = ((a1 - a0) % 360 + 360) % 360 || 360;
  const u = ((az - a0) % 360 + 360) % 360;
  if (u > span) return 0;
  if (span >= 360) return 1;
  const edge = Math.min(u, span - u), ramp = Math.min(14, span * 0.25);
  const t = Math.min(1, edge / ramp);
  return t * t * (3 - 2 * t);
}

function vnoise1(x: number, seed: number): number {
  const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f);
  return hash01(i, seed, 5) * (1 - u) + hash01(i + 1, seed, 5) * u;
}

/** Pure: the layer's height above its foot at `az` (deg); 0 = a gap (no land there). Deterministic by the layer's seed. */
export function horizonHeight(l: HorizonLayer, az: number): number {
  const k = arcIn(l, az);
  if (k <= 0) return 0;
  const [h0, h1] = l.h;
  const a = ((az % 360) + 360) % 360;
  if (l.kind === 'skyline') {
    // blocks of a city: a building every ~0.9°, flat tops, a few taller, stepping down at the edges
    const cell = Math.floor(a / 0.9);
    const r = hash01(cell, l.seed, 1);
    const tall = r > 0.88 ? 1 : r > 0.55 ? 0.55 : 0.25 + 0.3 * r;
    return Math.max(0.001, (h0 + (h1 - h0) * tall) * k);
  }
  if (l.kind === 'islands') {
    // humps with flat-ish tops and gaps of open sea/cloud between: a hump every ~9–14°, about 60 % of the arc covered
    const n = vnoise1(a / 11, l.seed) * 0.75 + vnoise1(a / 3.1, l.seed + 1) * 0.25;
    const land = Math.max(0, (n - 0.42) / 0.58);
    if (land <= 0) return 0;
    const top = Math.min(1, land * 2.2);
    return (h0 + (h1 - h0) * vnoise1(a / 5, l.seed + 2)) * top * k;
  }
  const big = vnoise1(a / (l.kind === 'peaks' ? 9 : 16), l.seed), mid = vnoise1(a / 4.2, l.seed + 1), small = vnoise1(a / 1.3, l.seed + 2);
  let n = big * 0.62 + mid * 0.28 + small * 0.1;
  if (l.kind === 'peaks') {
    // ridges: sharpened, and only the highest parts stand clear of the layer in front
    n = Math.pow(Math.max(0, n - 0.18) / 0.82, 1.6);
    if (n < 0.05) return 0;
  }
  return (h0 + (h1 - h0) * n) * k;
}

/** Pure: a world's horizon as one strip per layer on a UNIT ring round the eye (x east, y up, z south as the world's +z): positions,
 *  colours (rgb the layer's sRGB colour, a = how much haze: 1 at the foot), and indices. The runtime scales it by the ring's radius.
 *  A gap (height 0) leaves no triangle. */
export function horizonGeometry(layers: readonly HorizonLayer[], stepDeg: number): { positions: number[]; colors: number[]; indices: number[] } {
  const positions: number[] = [], colors: number[] = [], indices: number[] = [];
  const toRad = Math.PI / 180;
  const hex = (h: string) => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
  // the far layers first (drawn first; the nearer ones over them)
  const order = [...layers].sort((a, b) => b.r - a.r);
  for (const l of order) {
    const [cr, cg, cb] = hex(l.color);
    const n = Math.round(360 / stepDeg);
    let prev = -1;
    for (let i = 0; i <= n; i++) {
      const az = (i * 360) / n;
      const h = horizonHeight(l, az);
      const dx = Math.sin(az * toRad) * l.r, dz = -Math.cos(az * toRad) * l.r;
      const y0 = Math.tan(l.base * toRad) * l.r, y1 = Math.tan((l.base + h) * toRad) * l.r;
      const b = positions.length / 3;
      positions.push(dx, y0, dz, dx, h > 0 ? y1 : y0, dz);
      colors.push(cr, cg, cb, 1, cr, cg, cb, l.haze);
      // a quad to the previous column when either column stands (a gap's edge comes down to the foot)
      if (prev >= 0 && (h > 0 || horizonHeight(l, ((i - 1) * 360) / n) > 0)) indices.push(prev, b, prev + 1, prev + 1, b, b + 1);
      prev = b;
    }
  }
  return { positions, colors, indices };
}

// ── where things go ──────────────────────────────────────────────────────────────────────────────────────────────────────────────

export interface Tuft { x: number; y: number; z: number; yaw: number; s: number }
export type DecalKind = 'crack' | 'leaf' | 'puddle';
export interface Decal { kind: DecalKind; x: number; y: number; z: number; yaw: number; size: number; seed: number }

/** How many of each, desktop/TV and phones (new numbers, `assumption:`; the phone's are held to its rows: FEEL-PANEL "env-scale"). */
export const COUNTS: Readonly<Record<EnvWorld, { tufts: [number, number]; cracks: [number, number]; leaves: [number, number]; puddles: [number, number] }>> = Object.freeze({
  venice: { tufts: [2400, 900], cracks: [90, 45], leaves: [320, 140], puddles: [5, 3] },
  stonerise: { tufts: [9000, 3200], cracks: [150, 70], leaves: [420, 180], puddles: [14, 8] },
  sanctuary: { tufts: [7000, 2400], cracks: [24, 12], leaves: [300, 140], puddles: [5, 3] },
});
export const countOf = (n: [number, number], tier: string): number => (tier === 'mobile' ? n[1] : n[0]);

// Venice: the courts district (layout.ts: x −96..32, z −128..0), its fences (courtsDressing FENCE), the midground islands
// (midground.ts ISLANDS / ISLAND_FOOT) — copies the tests hold to their sources, so this file stays free of Babylon.
export const VENICE = Object.freeze({
  /** the park's concrete (courtsView: the courts district less 4 m each side, y 0), 1 m in */
  concrete: { minX: -91, maxX: 27, minZ: -123, maxZ: -5 },
  /** the band of sand west of the courts (hubWorld V1_MARGIN: the walk's edge at x −110) */
  sand: { minX: -109, maxX: -94, minZ: -140, maxZ: 12 },
  /** the sand's level (courtsView: the sand plane at y −0.02) */
  sandY: -0.02,
  fence: { halfW: 10.5, halfL: 16.5 },
  islands: [[2, -34], [20, -38], [6, -52], [22, -86], [5, -94], [19, -112], [4, -8], [24, -6]] as ReadonlyArray<readonly [number, number]>,
  islandFoot: { w: 5.6, d: 2.8 },
});
const veniceCourts = () => SPOTS.filter((s) => /^court\.(ones|run|flight|arc)$/.test(s.id)).map((s) => ({ x: s.at[0], z: s.at[1] }));
/** Pure: inside a Venice court's fence (plus `pad`), or on the camera hoop's spot. */
export function veniceCourtAt(x: number, z: number, pad = 0): boolean {
  for (const c of veniceCourts()) if (Math.abs(x - c.x) < VENICE.fence.halfW + pad && Math.abs(z - c.z) < VENICE.fence.halfL + pad) return true;
  const cam = SPOTS.find((s) => s.id === 'court.camera');
  return !!cam && Math.hypot(x - cam.at[0], z - cam.at[1]) < 4 + pad;
}
function veniceIslandAt(x: number, z: number, pad: number): boolean {
  for (const [ix, iz] of VENICE.islands) if (Math.abs(x - ix) < VENICE.islandFoot.w / 2 + pad && Math.abs(z - iz) < VENICE.islandFoot.w / 2 + pad) return true;
  return false;
}
const inRect = (r: { minX: number; maxX: number; minZ: number; maxZ: number }, x: number, z: number) => x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ;

/** Pure: the grass a world grows (tier counts). `w1` is Stonerise's world (buildWorld1(); the story's own). */
export function foliageSpots(world: EnvWorld, tier: string, w1?: StoryWorldSpec | null): Tuft[] {
  const n = countOf(COUNTS[world].tufts, tier);
  const out: Tuft[] = [];
  const seed = world === 'venice' ? 101 : world === 'stonerise' ? 201 : 301;
  const push = (k: number, x: number, y: number, z: number) => out.push({ x, y, z, yaw: hash01(k, seed, 3) * Math.PI * 2, s: 0.75 + 0.55 * hash01(k, seed, 4) });
  if (world === 'venice') {
    // dune grass on the sand band west of the courts (two thirds), and weeds along the foot of the courts' fences (the rest)
    const dune = Math.round(n * 0.62);
    for (let k = 0; k < dune * 12 && out.length < dune; k++) {
      const x = VENICE.sand.minX + hash01(k, seed, 1) * (VENICE.sand.maxX - VENICE.sand.minX);
      const z = VENICE.sand.minZ + hash01(k, seed, 2) * (VENICE.sand.maxZ - VENICE.sand.minZ);
      // in clumps: a slow noise keeps most of the sand bare
      if (vnoise1(z / 9 + x / 13, seed) < 0.55) continue;
      // at the back of the beach: thinning to none toward the water (an even lawn to the tide line read wrong on the frozen frame,
      // 2026-12-15; the seaward fifth stays bare sand)
      const land = (x - VENICE.sand.minX) / (VENICE.sand.maxX - VENICE.sand.minX);
      if (land < 0.2 || hash01(k, seed, 9) > (land - 0.2) / 0.8) continue;
      push(k, x, VENICE.sandY, z);
    }
    const courts = veniceCourts();
    for (let k = 0; out.length < n && k < n * 8; k++) {
      const c = courts[Math.floor(hash01(k, seed, 5) * courts.length)];
      const side = Math.floor(hash01(k, seed, 6) * 3), t = hash01(k, seed, 7) * 2 - 1, off = 0.15 + hash01(k, seed, 8) * 0.45;
      const { halfW: w, halfL: l } = VENICE.fence;
      const [x, z] = side === 0 ? [c.x - w - off, c.z + t * l] : side === 1 ? [c.x + t * w, c.z - l - off] : [c.x + t * w, c.z + l + off];
      push(k + 100000, x, 0, z);
    }
    return out;
  }
  if (world === 'stonerise') {
    if (!w1) return out;
    const paving = pavingOf(w1);
    const flats = w1.pieces.filter((p) => p.kind === 'flat');
    const area = flats.reduce((a, p) => a + (p.maxX - p.minX) * (p.maxZ - p.minZ), 0);
    for (let k = 0; out.length < n && k < n * 6; k++) {
      // a flat by its area, then a spot on it
      let pick = hash01(k, seed, 1) * area, f = flats[0];
      for (const p of flats) { const a = (p.maxX - p.minX) * (p.maxZ - p.minZ); if (pick < a) { f = p; break; } pick -= a; }
      const x = f.minX + 0.6 + hash01(k, seed, 2) * (f.maxX - f.minX - 1.2), z = f.minZ + 0.6 + hash01(k, seed, 5) * (f.maxZ - f.minZ - 1.2);
      if (groundYOf(w1.pieces, x, z) !== 0) continue;
      if (paving.some((r) => x > r.x0 - 0.25 && x < r.x1 + 0.25 && z > r.z0 - 0.25 && z < r.z1 + 0.25)) continue;
      if (blockedBy(w1, x, z, false)) continue;
      // in drifts: denser along the edges and in clumps, bare patches between
      if (vnoise1(x / 7 + z / 11, seed) < 0.3) continue;
      push(k, x, 0, z);
    }
    return out;
  }
  // the Sanctuary: the open lawn inside the fence (the garden's own `busy` rule), then the meadow on the hills outside it
  const lawn = Math.round(n * 0.6);
  const half = 26.8;
  for (let k = 0; out.length < lawn && k < lawn * 5; k++) {
    const x = (hash01(k, seed, 1) * 2 - 1) * half, z = (hash01(k, seed, 2) * 2 - 1) * half;
    if (busy(x, z)) continue;
    push(k, x, 0, z);
  }
  for (let k = 0; out.length < n && k < n * 8; k++) {
    const a = hash01(k, seed, 5) * Math.PI * 2, u = hash01(k, seed, 6);
    const r = FLAT_HALF + 1.5 + (70 - FLAT_HALF) * u * u;
    const x = Math.sin(a) * r, z = Math.cos(a) * r;
    if (Math.max(Math.abs(x), Math.abs(z)) < FLAT_HALF + 1) continue;
    if (Math.hypot(x - HEART_TREE.x, z - HEART_TREE.z) < HEART_TREE.trunkR + 1.5) continue;
    if (Math.abs(x) < 4 && z < 0) continue;   // the view back out of the gate stays open (farTrees' own rule)
    push(k + 100000, x, hillY(x, z), z);
  }
  return out;
}

/** Pure: a world's decals (tier counts). Cracks lie in the paving / concrete, leaves under trees and along edges, puddles where water
 *  would stand (a flagstone's hollow, the low corner of a path). Never on a court's playing surface. */
export function decalSpots(world: EnvWorld, tier: string, w1?: StoryWorldSpec | null): Decal[] {
  const c = COUNTS[world];
  const out: Decal[] = [];
  const seed = world === 'venice' ? 111 : world === 'stonerise' ? 211 : 311;
  const add = (kind: DecalKind, k: number, x: number, y: number, z: number, s0: number, s1: number) =>
    out.push({ kind, x, y, z, yaw: hash01(k, seed, 9) * Math.PI * 2, size: s0 + (s1 - s0) * hash01(k, seed, 10), seed: Math.floor(hash01(k, seed, 11) * 1e6) });
  const nC = countOf(c.cracks, tier), nL = countOf(c.leaves, tier), nP = countOf(c.puddles, tier);
  if (world === 'venice') {
    const r = VENICE.concrete;
    const ok = (x: number, z: number) => inRect(r, x, z) && !veniceCourtAt(x, z, 1.2) && !veniceIslandAt(x, z, 0.4);
    for (let k = 0, m = 0; m < nC && k < nC * 10; k++) {
      const x = r.minX + hash01(k, seed, 1) * (r.maxX - r.minX), z = r.minZ + hash01(k, seed, 2) * (r.maxZ - r.minZ);
      if (!ok(x, z)) continue;
      add('crack', k, x, 0.012, z, 1.2, 3.4); m++;
    }
    // leaves: palm litter round the planter islands, and blown along the foot of the fences
    for (let k = 0, m = 0; m < nL && k < nL * 10; k++) {
      const [ix, iz] = VENICE.islands[Math.floor(hash01(k, seed, 3) * VENICE.islands.length)];
      const a = hash01(k, seed, 4) * Math.PI * 2, d = 2.2 + 3.5 * hash01(k, seed, 5);
      const x = ix + Math.cos(a) * d, z = iz + Math.sin(a) * d;
      if (!ok(x, z)) continue;
      add('leaf', k + 20000, x, 0.016, z, 0.14, 0.34); m++;
    }
    // puddles: the low spots of the two corridors between the courts and the gap that crosses them (the drains)
    const lows: Array<[number, number]> = [[-46, -69], [-6, -69], [-46, -12], [-6, -120], [-26, -69]];
    for (let i = 0; i < nP; i++) {
      const [x0, z0] = lows[i % lows.length], x = x0 + (hash01(i, seed, 6) - 0.5) * 3, z = z0 + (hash01(i, seed, 7) - 0.5) * 4;
      if (ok(x, z)) add('puddle', i + 40000, x, 0.01, z, 0.9, 1.9);
    }
    return out;
  }
  if (world === 'stonerise') {
    if (!w1) return out;
    const paving = pavingOf(w1);
    const onCourt = (x: number, z: number) => Math.abs(x) < COURT.baseX + 1 && Math.abs(z - COURT.z) < COURT.halfW + 1.5;
    const area = paving.reduce((a, p) => a + (p.x1 - p.x0) * (p.z1 - p.z0), 0);
    const pick = (u: number) => { let a = u * area; for (const p of paving) { const s = (p.x1 - p.x0) * (p.z1 - p.z0); if (a < s) return p; a -= s; } return paving[0]; };
    const place = (kind: DecalKind, n: number, k0: number, s0: number, s1: number, y: number) => {
      for (let k = 0, m = 0; m < n && k < n * 10; k++) {
        const p = pick(hash01(k + k0, seed, 1));
        const x = p.x0 + 0.5 + hash01(k + k0, seed, 2) * (p.x1 - p.x0 - 1), z = p.z0 + 0.5 + hash01(k + k0, seed, 3) * (p.z1 - p.z0 - 1);
        if (onCourt(x, z) || groundYOf(w1.pieces, x, z) !== 0) continue;
        add(kind, k + k0, x, y, z, s0, s1); m++;
      }
    };
    if (paving.length) { place('crack', nC, 0, 1.0, 2.8, 0.03); place('puddle', nP, 50000, 0.7, 1.6, 0.026); }
    // leaves: blown against the columns' and lanterns' feet and along the causeways' edges
    const { solids, lanterns } = solidsOf(w1);
    const anchors = [...solids.map((s) => ({ x: s.x, z: s.z })), ...lanterns.map((l) => ({ x: l.x, z: l.z }))];
    for (let k = 0, m = 0; m < nL && anchors.length && k < nL * 10; k++) {
      const A = anchors[Math.floor(hash01(k, seed, 4) * anchors.length)];
      const a = hash01(k, seed, 5) * Math.PI * 2, d = 0.6 + 2.6 * hash01(k, seed, 6);
      const x = A.x + Math.cos(a) * d, z = A.z + Math.sin(a) * d;
      if (groundYOf(w1.pieces, x, z) !== 0 || onCourt(x, z)) continue;
      add('leaf', k + 20000, x, 0.035, z, 0.12, 0.3); m++;
    }
    return out;
  }
  // the Sanctuary: leaves under the fruit trees, a few hairline cracks in the plaza's cobbles, puddles on the paths by the pond
  for (let k = 0, m = 0; m < nL && k < nL * 10; k++) {
    const t = FRUIT_TREES[Math.floor(hash01(k, seed, 1) * FRUIT_TREES.length)];
    const a = hash01(k, seed, 2) * Math.PI * 2, d = 0.9 + 3.2 * Math.sqrt(hash01(k, seed, 3));
    const x = t.x + Math.cos(a) * d, z = t.z + Math.sin(a) * d;
    if (Math.max(Math.abs(x), Math.abs(z)) > 27) continue;
    add('leaf', k, x, onPath(x, z) ? 0.03 : 0.02, z, 0.12, 0.28); m++;
  }
  for (let k = 0, m = 0; m < nC && k < nC * 10; k++) {
    const a = hash01(k, seed, 4) * Math.PI * 2, d = 1 + 5.2 * Math.sqrt(hash01(k, seed, 5));
    add('crack', k + 20000, Math.cos(a) * d, 0.095, Math.sin(a) * d, 0.6, 1.6); m++;
  }
  for (let k = 0, m = 0; m < nP && k < nP * 400; k++) {
    // on a path, within 14 m of the pond
    const x = 17 + (hash01(k, seed, 6) * 2 - 1) * 14, z = 17 + (hash01(k, seed, 7) * 2 - 1) * 14;
    if (!onPath(x, z) || Math.hypot(x - 17, z - 17) < 8.2) continue;
    add('puddle', k + 40000, x, 0.032, z, 0.6, 1.2); m++;
  }
  return out;
}

/** Pure: the GPU LOD's keep share for a tuft at distance `d` (1 inside full, 0 past gone, smooth between) — the shader runs the same
 *  curve; a tuft is kept when its own hash is under it. */
export function grassKeep(d: number, tier: string): number {
  const t = tier === 'mobile' ? 'mobile' : 'desktop';
  const f = LOD.grassFull[t], g = LOD.grassGone[t];
  const u = Math.min(1, Math.max(0, (d - f) / (g - f)));
  return 1 - u * u * (3 - 2 * u);
}

/** Pure: the distance past which a prop of bounding radius `r` covers fewer than `px` pixels of a screen `hPx` tall under a vertical
 *  field of view `fov` (rad): the engine's LOD level to nothing goes there. */
export function propDropDistance(r: number, hPx: number, fov: number, px = LOD.propPx): number {
  return (2 * r * hPx) / (2 * Math.tan(fov / 2) * px);
}
