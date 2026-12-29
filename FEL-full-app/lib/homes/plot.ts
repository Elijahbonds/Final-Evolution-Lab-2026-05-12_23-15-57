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

/** Where a home stands: the plot's middle, its floor's height, and its quarter turn. Two places have one: Stormside, and (homes.coast) the coast. */
export interface PlotSite { id: 'city' | 'coast'; x: number; y: number; z: number; t: Turn; w: number; d: number }
/** Everything of a home's ground that depends on where it stands. */
export function plotAt(S: PlotSite) {
  /** The plot on the ground: w runs along the street, d away from it. */
  const side = S.t % 2 === 1, hx = (side ? S.d : S.w) / 2, hz = (side ? S.w : S.d) / 2, rect = { minX: S.x - hx, maxX: S.x + hx, minZ: S.z - hz, maxZ: S.z + hz } as const;
  const toWorld = (x: number, z: number): [number, number] => { const [a, b] = turnXZ(x, z, S.t); return [S.x + a, S.z + b]; };
  const toPlot = (x: number, z: number): [number, number] => turnXZ(x - S.x, z - S.z, -S.t);
  const protects = (x: number, z: number, m = 0): boolean => x >= rect.minX - m && x <= rect.maxX + m && z >= rect.minZ - m && z <= rect.maxZ + m;
  const solidOf = (boxes: readonly Box[], top: (b: Box) => number = (b) => (b.y1 - b.y0 < 0.45 ? b.y1 : Math.max(1.2, b.y1)), foot: (b: Box) => number = (b) => b.y0): BlockPiece[] =>
    boxes.map((b) => { const [ax, az] = toWorld(b.minX, b.minZ), [cx, cz] = toWorld(b.maxX, b.maxZ); return block(`home.${b.id}`, Math.min(ax, cx), Math.max(ax, cx), Math.min(az, cz), Math.max(az, cz), S.y + top(b), S.y + foot(b)); });
  return {
    site: S, rect, toWorld, toPlot, protects,
    /** What of the home stands in the street's world: its fences and yard, and its real walls with the doorway open (you walk in: walkIn.ts). Every id starts `home.`: a player's own. */
    homePieces: (d: BuildDoc): BlockPiece[] => solidOf(walkBoxes(d)),
    /** The same on the floor you are on: what your feet meet, and what a line of sight meets (the stairs as steps). On the roof the house is only its roof (homeFloor). */
    storeyPieces(d: BuildDoc, level: number): { feet: BlockPiece[]; sight: BlockPiece[] } {
      const l = level === ON_ROOF ? 0 : level, house = d.parts.map((p) => p.id), all = storeyBoxes(d, l), cells = floorCells(d);
      const feet = level === ON_ROOF ? all.filter((b) => { const [x, z] = cellAt(d, (b.minX + b.maxX) / 2, (b.minZ + b.maxZ) / 2), p = house.find((id) => b.id === id || b.id.startsWith(`${id}.`)), part = p ? d.parts.find((q) => q.id === p) : undefined; return part ? PARTS[part.p].group === 'yard' : !cells.has(cellKey(x, 0, z)); }) : all;
      return { feet: solidOf(feet), sight: solidOf([...all, ...stepBoxes(d, l)]) };
    },
    /** The height of the home's own floor, stairs or roof under a point, on the floor you are on (null: the ground's own). A raised plot is its own ground. */
    homeFloor(d: BuildDoc, level: number): (x: number, z: number) => number | null {
      const cells = floorCells(d);
      return (x, z) => { const y = floorY(d, cells, level, ...toPlot(x, z)); return y !== null ? S.y + y : S.y && protects(x, z) ? S.y : null; };
    },
    /** Would you be shut in something, standing here on this floor (a wall, a thing, or the stairs just put where you stood)? */
    shutIn(d: BuildDoc, level: number, x: number, z: number, feet: number, m = 0.2): boolean {
      if (this.storeyPieces(d, level).feet.some((b) => x > b.minX - m && x < b.maxX + m && z > b.minZ - m && z < b.maxZ + m)) return true;
      const y = this.homeFloor(d, level)(x, z); return y !== null && y - feet > 0.45;
    },
    /** The same as the eye meets it: each thing as high as it is, and a table only its top (you see under it), and what stands on it. */
    sightPieces(d: BuildDoc, level: Level = 0): BlockPiece[] {
      const tables = new Set(d.items.filter((i) => /table/.test(i.k)).map((i) => i.id));
      return solidOf([...walkBoxes(d, level), ...d.items.filter((i) => i.on && levelOf(i.at[1]) === level).map((i) => itemBox(i))], (b) => b.y1, (b) => (tables.has(b.id) ? b.y1 - 0.1 : b.y0));
    },
    /** The front door on the ground: its ring, where you stand when you come out, and the point you face. */
    homeDoorSpot(d: BuildDoc): { ring: [number, number]; back: [number, number]; face: [number, number]; step: [number, number] } {
      const door = frontDoor(d);
      if (!door) return { step: toWorld(0, S.d / 2), ring: toWorld(0, S.d / 2 + 2), back: toWorld(0, S.d / 2 + 4), face: toWorld(0, 0) };
      return { step: toWorld(...edgePoint(d, door.c, door.t, 0)), ring: toWorld(...edgePoint(d, door.c, door.t, 1.7)), back: toWorld(...edgePoint(d, door.c, door.t, 3.9)), face: toWorld(...edgePoint(d, door.c, door.t, -1)) };
    },
  };
}
export type Plot = ReturnType<typeof plotAt>;

export const PLOT = { id: 'city', x: 333, y: 0, z: 288, t: 1 as Turn, w: 32, d: 28 } as const satisfies PlotSite;
export const CITY_PLOT: Plot = plotAt(PLOT);
export const PLOT_RECT = CITY_PLOT.rect;
export const { toWorld, toPlot, homePieces, storeyPieces, homeFloor, sightPieces, homeDoorSpot } = CITY_PLOT;
export const buildProtected = CITY_PLOT.protects;

export interface HomeWorldHook { /** `floor`: the home's own floor, stairs or roof where you are (upstairs.ts); `sight`: what a line of sight meets, when that is not the same. */ set(pieces: readonly BlockPiece[] | null, floor?: ((x: number, z: number) => number | null) | null, sight?: readonly BlockPiece[]): void }
/** The city's world with the home's own solids, which change while you build (the city's index is built once a load). */
export function withHomeWorld<W extends Pick<HubWorld, 'source'>>(world: W, plot: Plot = CITY_PLOT): W & { home: HomeWorldHook } {
  const src = world.source, { protects, rect } = plot;
  let mine: readonly BlockPiece[] | null = null, seen: readonly BlockPiece[] | null = null, floor: ((x: number, z: number) => number | null) | null = null;
  const source: WorldSource = {
    groundY: (x, z) => {
      let y = src.groundY(x, z);
      if (mine && protects(x, z, 1)) for (const p of mine) if (x >= p.minX && x <= p.maxX && z >= p.minZ && z <= p.maxZ && (y === null || p.top > y)) y = p.top;
      if (floor && protects(x, z, 1)) { const f = floor(x, z); if (f !== null && (y === null || f > y)) y = f; }
      return y;
    },
    clear: (a, b) => {
      if (!src.clear(a, b)) return false;
      if (seen && Math.max(a.x, b.x) >= rect.minX - 1 && Math.min(a.x, b.x) <= rect.maxX + 1 && Math.max(a.z, b.z) >= rect.minZ - 1 && Math.min(a.z, b.z) <= rect.maxZ + 1) for (const p of seen) if (segmentHitsBlock(a, b, p)) return false;
      return true;
    },
    rails: src.rails, walls: src.walls, bounds: src.bounds, ...(src.edge ? { edge: src.edge } : {}),
  };
  return { ...world, source, home: { set: (p, f = null, s = p ?? undefined) => { mine = p; floor = p ? f : null; seen = p ? s ?? p : null; } } };
}
