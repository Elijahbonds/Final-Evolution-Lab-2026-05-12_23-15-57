/**
 * HOMES: your plot in the city (lane/homes-cities; coordinator 2026-12-28: the first plot in Stormside, opposite the partner's garden).
 * City piece (7, 11): the lot's east half, its gate on the street the Garden Gate looks onto (x 352). The west blocks stay.
 * A plot's own frame has its street side at +z; this one's street is east, so it stands a quarter turn round (turn 1).
 * PROTECTED: `buildProtected(x, z)` is the one question another lane asks before it changes the ground (magic never harms a home).
 * Pure.
 */
import { block, segmentHitsBlock, type BlockPiece } from '@/lib/babylon/adventure/world/pieces';
import type { HubWorld } from '@/lib/adventure/venice/hubWorld';
import type { WorldSource } from '@/lib/babylon/adventure/host/hostWorld';
import { cellAt, cellKey, edgePoint, floorCells, frontDoor, levelOf, type BuildDoc, type Level, type Turn } from './doc';
import { PARTS } from './catalog';
import { itemBox, turnXZ, walkBoxes, type Box } from './plan';
import { ON_ROOF, floorY, stepBoxes, storeyBoxes } from './upstairs';

export const PLOT = { x: 333, z: 288, t: 1 as Turn, w: 32, d: 28 } as const;
/** The plot on the city's ground: w runs along the street (z), d away from it (x). */
export const PLOT_RECT = { minX: PLOT.x - PLOT.d / 2, maxX: PLOT.x + PLOT.d / 2, minZ: PLOT.z - PLOT.w / 2, maxZ: PLOT.z + PLOT.w / 2 } as const;
export const toWorld = (x: number, z: number): [number, number] => { const [a, b] = turnXZ(x, z, PLOT.t); return [PLOT.x + a, PLOT.z + b]; };
export const toPlot = (x: number, z: number): [number, number] => turnXZ(x - PLOT.x, z - PLOT.z, -PLOT.t);
export const buildProtected = (x: number, z: number, m = 0): boolean => x >= PLOT_RECT.minX - m && x <= PLOT_RECT.maxX + m && z >= PLOT_RECT.minZ - m && z <= PLOT_RECT.maxZ + m;

/** What of the home stands in the street's world: its fences and yard, and its real walls with the doorway open (you walk in: walkIn.ts). Every id starts `home.`: a player's own. */
export const homePieces = (d: BuildDoc): BlockPiece[] => solidOf(walkBoxes(d));
/** The same on the floor you are on: what your feet meet, and what a line of sight meets (the stairs as steps). On the roof the house is only its roof (homeFloor). */
export function storeyPieces(d: BuildDoc, level: number): { feet: BlockPiece[]; sight: BlockPiece[] } {
  const l = level === ON_ROOF ? 0 : level, house = new Set(d.parts.map((p) => p.id)), all = storeyBoxes(d, l), cells = floorCells(d);
  const feet = level === ON_ROOF ? all.filter((b) => { const [x, z] = cellAt(d, (b.minX + b.maxX) / 2, (b.minZ + b.maxZ) / 2), p = [...house].find((id) => b.id === id || b.id.startsWith(`${id}.`)), part = p ? d.parts.find((q) => q.id === p) : undefined; return part ? PARTS[part.p].group === 'yard' : !cells.has(cellKey(x, 0, z)); }) : all;
  return { feet: solidOf(feet), sight: solidOf([...all, ...stepBoxes(d, l)]) };
}
/** The height of the home's own floor, stairs or roof under a point of the city, on the floor you are on (null: the ground's own). */
export const homeFloor = (d: BuildDoc, level: number): ((x: number, z: number) => number | null) => { const cells = floorCells(d); return (x, z) => floorY(d, cells, level, ...toPlot(x, z)); };
function solidOf(boxes: readonly Box[]): BlockPiece[] {
  return boxes.map((b) => { const [ax, az] = toWorld(b.minX, b.minZ), [cx, cz] = toWorld(b.maxX, b.maxZ); return block(`home.${b.id}`, Math.min(ax, cx), Math.max(ax, cx), Math.min(az, cz), Math.max(az, cz), b.y1 - b.y0 < 0.45 ? b.y1 : Math.max(1.2, b.y1), b.y0); });
}
/** The same as the eye meets it: each thing as high as it is, and a table only its top (you see under it), and what stands on it. */
export function sightPieces(d: BuildDoc, level: Level = 0): BlockPiece[] {
  const tables = new Set(d.items.filter((i) => /table/.test(i.k)).map((i) => i.id));
  return [...walkBoxes(d, level), ...d.items.filter((i) => i.on && levelOf(i.at[1]) === level).map((i) => itemBox(i))].map((b) => { const [ax, az] = toWorld(b.minX, b.minZ), [cx, cz] = toWorld(b.maxX, b.maxZ); return block(`home.${b.id}`, Math.min(ax, cx), Math.max(ax, cx), Math.min(az, cz), Math.max(az, cz), b.y1, tables.has(b.id) ? b.y1 - 0.1 : b.y0); });
}
/** The front door on the ground: its ring, where you stand when you come out, and the point you face. */
export function homeDoorSpot(d: BuildDoc): { ring: [number, number]; back: [number, number]; face: [number, number]; step: [number, number] } {
  const door = frontDoor(d);
  if (!door) return { step: toWorld(0, PLOT.d / 2), ring: toWorld(0, PLOT.d / 2 + 2), back: toWorld(0, PLOT.d / 2 + 4), face: toWorld(0, 0) };
  return { step: toWorld(...edgePoint(d, door.c, door.t, 0)), ring: toWorld(...edgePoint(d, door.c, door.t, 1.7)), back: toWorld(...edgePoint(d, door.c, door.t, 3.9)), face: toWorld(...edgePoint(d, door.c, door.t, -1)) };
}

export interface HomeWorldHook { /** `floor`: the home's own floor, stairs or roof where you are (upstairs.ts); `sight`: what a line of sight meets, when that is not the same. */ set(pieces: readonly BlockPiece[] | null, floor?: ((x: number, z: number) => number | null) | null, sight?: readonly BlockPiece[]): void }
/** The city's world with the home's own solids, which change while you build (the city's index is built once a load). */
export function withHomeWorld<W extends HubWorld>(world: W): W & { home: HomeWorldHook } {
  const src = world.source;
  let mine: readonly BlockPiece[] | null = null, seen: readonly BlockPiece[] | null = null, floor: ((x: number, z: number) => number | null) | null = null;
  const source: WorldSource = {
    groundY: (x, z) => {
      let y = src.groundY(x, z);
      if (mine && buildProtected(x, z, 1)) for (const p of mine) if (x >= p.minX && x <= p.maxX && z >= p.minZ && z <= p.maxZ && (y === null || p.top > y)) y = p.top;
      if (floor && buildProtected(x, z, 1)) { const f = floor(x, z); if (f !== null && (y === null || f > y)) y = f; }
      return y;
    },
    clear: (a, b) => {
      if (!src.clear(a, b)) return false;
      if (seen && Math.max(a.x, b.x) >= PLOT_RECT.minX - 1 && Math.min(a.x, b.x) <= PLOT_RECT.maxX + 1 && Math.max(a.z, b.z) >= PLOT_RECT.minZ - 1 && Math.min(a.z, b.z) <= PLOT_RECT.maxZ + 1) for (const p of seen) if (segmentHitsBlock(a, b, p)) return false;
      return true;
    },
    rails: src.rails, walls: src.walls, bounds: src.bounds,
  };
  return { ...world, source, home: { set: (p, f = null, s = p ?? undefined) => { mine = p; floor = p ? f : null; seen = p ? s ?? p : null; } } };
}
