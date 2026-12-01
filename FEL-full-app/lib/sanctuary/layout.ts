/**
 * THE SANCTUARY'S LAYOUT, slice 1 (lane/sanctuary; docs/SANCTUARY-PLAN.md §3.1; owner 2026-11-25: "improve the sanctuary to feel like
 * the chao gardens" — a feel benchmark only, nothing copied). A 60 × 60 m walled garden laid out after the greybox
 * (docs/world-concepts/partner-garden-greybox.jpg): the feeding plaza in the centre, a half court north-west, a pond north-east, a
 * climb wall east, a sand pit west, the rest shelter and the gate south, fruit trees around the plaza, crystals.
 *
 * +z is north (a yaw of 0 faces +z). The ground is flat (y 0) except the plaza (a low stone disc), the solids (a tree trunk, a post,
 * the climb wall's ledges, the fence), whose tops the movement sim treats as steps it cannot climb unless they are low, and the pond
 * (not walkable: the edge turns a body back, as the Coast's water does).
 *
 * Pure: no Babylon, no clock, no Math.random. Every name is [PLACEHOLDER]; every number [TUNE].
 */

import type { Vec3 } from '@/lib/babylon/adventure/contracts';

export const GARDEN_HALF = 30;
/** The fence: a band this wide just inside the edge, too tall to jump. */
export const FENCE_BAND = 1;
export const FENCE_TOP = 3;
/** Creatures stay this far inside the fence. */
export const INNER_HALF = 27;

export interface Circle { x: number; z: number; r: number }
export interface Rect { minX: number; maxX: number; minZ: number; maxZ: number }
export type SolidKind = 'trunk' | 'post' | 'ledge' | 'shelter' | 'basket' | 'crystal' | 'rim';
export interface Solid extends Rect { id: string; kind: SolidKind; top: number }

export const PLAZA: Circle = { x: 0, z: 0, r: 7 };
export const PLAZA_Y = 0.08;
export const POND: Circle = { x: 17, z: 17, r: 7 };
/** The pond's water sits this far below the grass (drawn); a body never stands in it. */
export const POND_Y = -0.35;
export const SAND: Circle = { x: -18, z: -2, r: 6 };
export const COURT: Rect = { minX: -27, maxX: -11, minZ: 11, maxZ: 27 };
/** The court's rim: on the court's north edge, facing south. */
export const RIM_AT: readonly [number, number] = [-19, 25.2];
export const SHELTER: Rect = { minX: -6, maxX: 6, minZ: -27, maxZ: -20 };
/** Where a tired creature lies down: under the shelter's roof. */
export const SLEEP_SPOTS: readonly (readonly [number, number])[] = [[-4, -23.5], [-1.5, -24.5], [1.5, -24.5], [4, -23.5], [-2.8, -22], [2.8, -22], [0, -22.5], [0, -25.5]];
export const GATE_X = 0;
/** The climb wall, east: ledges stepping up toward the fence. */
export const CLIMB: Rect = { minX: 21, maxX: 28, minZ: -8, maxZ: 6 };

export type FruitKind = 'red' | 'blue' | 'gold';
export const FRUIT_KINDS: readonly FruitKind[] = ['red', 'blue', 'gold'];
/** [PLACEHOLDER] names, by colour (the owner names the fruit). */
export const FRUIT_LABEL: Readonly<Record<FruitKind, string>> = { red: '[PLACEHOLDER] Red fruit', blue: '[PLACEHOLDER] Blue fruit', gold: '[PLACEHOLDER] Gold fruit' };

/** [PLACEHOLDER] fruit colours (the owner's palette call). */
export const FRUIT_COLOR: Readonly<Record<FruitKind, string>> = { red: '#e11d48', blue: '#3b82f6', gold: '#f59e0b' };

export interface FruitTree { id: string; x: number; z: number; fruit: FruitKind; model: 'oak' | 'default' | 'detailed'; scale: number; yaw: number }

/** Six fruit trees around the plaza, two of each fruit. */
export const FRUIT_TREES: readonly FruitTree[] = [0, 1, 2, 3, 4, 5].map((k) => {
  const a = (k / 6) * Math.PI * 2 + 0.35;
  const r = 11.5;
  const fruit = FRUIT_KINDS[k % 3];
  return { id: `tree${k}`, x: +(Math.sin(a) * r).toFixed(2), z: +(Math.cos(a) * r).toFixed(2), fruit, model: (['oak', 'default', 'detailed'] as const)[k % 3], scale: 3.2 + (k % 2) * 0.4, yaw: k * 1.1 };
});
/** How close to a tree's trunk you pick its fruit (m). */
export const PICK_R = 2.4;
export const TRUNK_HALF = 0.35;
export const TRUNK_TOP = 6;

/** Crystal clusters (glowing procedural shapes): by the pond, the court, the climb wall. */
export const CRYSTALS: readonly { id: string; x: number; z: number; h: number }[] = [
  { id: 'cr0', x: 9.5, z: 24.5, h: 1.6 }, { id: 'cr1', x: 25.5, z: 10.5, h: 2.0 }, { id: 'cr2', x: -8.5, z: 23.5, h: 1.3 },
  { id: 'cr3', x: 25, z: -12.5, h: 1.7 }, { id: 'cr4', x: -25, z: -16, h: 1.5 }, { id: 'cr5', x: 12, z: -18, h: 1.2 },
];

function climbLedges(): Solid[] {
  // five ledges east to west, each 0.55 m higher: a jump up each (the movement sim steps 0.45 m without one)
  const out: Solid[] = [];
  for (let k = 0; k < 5; k++) {
    const maxX = CLIMB.maxX, minX = maxX - (5 - k) * 1.4;
    out.push({ id: `ledge${k}`, kind: 'ledge', minX, maxX, minZ: CLIMB.minZ + k * 0.6, maxZ: CLIMB.maxZ - k * 0.6, top: 0.55 * (k + 1) });
  }
  return out;
}

/** Everything a body cannot walk through, tallest last (groundY takes the highest top under a point). */
export const SOLIDS: readonly Solid[] = [
  ...FRUIT_TREES.map((t) => ({ id: t.id, kind: 'trunk' as const, minX: t.x - TRUNK_HALF, maxX: t.x + TRUNK_HALF, minZ: t.z - TRUNK_HALF, maxZ: t.z + TRUNK_HALF, top: TRUNK_TOP })),
  // the shelter's four posts (its roof is drawn above head height: you walk under it)
  ...([[-5.6, -26.6], [5.6, -26.6], [-5.6, -20.4], [5.6, -20.4]] as const).map(([x, z], k) => ({ id: `post${k}`, kind: 'post' as const, minX: x - 0.2, maxX: x + 0.2, minZ: z - 0.2, maxZ: z + 0.2, top: 3.2 })),
  // the rim's pole
  { id: 'rimPole', kind: 'rim', minX: RIM_AT[0] - 0.2, maxX: RIM_AT[0] + 0.2, minZ: RIM_AT[1] + 0.9, maxZ: RIM_AT[1] + 1.3, top: 3.4 },
  // the fruit basket in the plaza's middle
  { id: 'basket', kind: 'basket', minX: -0.7, maxX: 0.7, minZ: -0.7, maxZ: 0.7, top: 0.7 },
  ...CRYSTALS.map((c) => ({ id: c.id, kind: 'crystal' as const, minX: c.x - 0.6, maxX: c.x + 0.6, minZ: c.z - 0.6, maxZ: c.z + 0.6, top: c.h })),
  ...climbLedges(),
];

const inRect = (r: Rect, x: number, z: number): boolean => x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ;
const inCircle = (c: Circle, x: number, z: number, pad = 0): boolean => Math.hypot(x - c.x, z - c.z) <= c.r + pad;

export function inPond(x: number, z: number, pad = 0): boolean { return inCircle(POND, x, z, pad); }

/** The highest solid's top under (x, z), or null. */
export function solidTop(x: number, z: number): number | null {
  let top: number | null = null;
  for (const s of SOLIDS) if (inRect(s, x, z) && (top === null || s.top > top)) top = s.top;
  return top;
}

/** The ground under (x, z) for the movement sim: the fence, a solid's top, the pond's floor, the plaza, the grass. */
export function gardenGroundY(x: number, z: number): number {
  if (Math.abs(x) >= GARDEN_HALF - FENCE_BAND || Math.abs(z) >= GARDEN_HALF - FENCE_BAND) return FENCE_TOP;
  const s = solidTop(x, z);
  if (s !== null) return s;
  if (inPond(x, z)) return POND_Y;
  if (inCircle(PLAZA, x, z)) return PLAZA_Y;
  return 0;
}

/** May a person stand at (x, z)? Not in the pond, inside the fence. (Solids stop them on their own.) */
export function walkable(x: number, z: number): boolean {
  return Math.abs(x) < GARDEN_HALF - FENCE_BAND && Math.abs(z) < GARDEN_HALF - FENCE_BAND && !inPond(x, z);
}

/** May a creature stand at (x, z)? Flat open ground: inside the inner fence, out of the pond (with a margin), off every solid. */
export function creatureCanStand(x: number, z: number): boolean {
  if (Math.abs(x) > INNER_HALF || Math.abs(z) > INNER_HALF) return false;
  if (inPond(x, z, 0.6)) return false;
  for (const s of SOLIDS) if (x >= s.minX - 0.45 && x <= s.maxX + 0.45 && z >= s.minZ - 0.45 && z <= s.maxZ + 0.45) return false;
  return true;
}

/** The ground a creature's feet are drawn on. */
export function creatureY(x: number, z: number): number { return inCircle(PLAZA, x, z) ? PLAZA_Y : 0; }

/** Where you arrive: inside the gate, north of the shelter, facing the plaza. */
export const ARRIVAL: { pos: Vec3; yaw: number } = { pos: { x: 0, y: 0, z: -16 }, yaw: 0 };

/** The garden's areas, for a creature's home. */
export const AREAS = { plaza: PLAZA, pond: POND, sand: SAND, court: { x: (COURT.minX + COURT.maxX) / 2, z: (COURT.minZ + COURT.maxZ) / 2, r: 7 }, climb: { x: 17, z: -2, r: 6 }, shelter: { x: 0, z: -18, r: 5 } } as const;
export type AreaId = keyof typeof AREAS;

/** A fixed hash in [0, 1): the same (a, b, c) always gives the same number (no Math.random anywhere in the garden). */
export function hash01(a: number, b: number, c: number): number {
  let h = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(c | 0, 2147483647)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
