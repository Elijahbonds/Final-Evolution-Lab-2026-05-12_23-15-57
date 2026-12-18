/**
 * FINDING YOUR WAY ON THE COAST, open-world pass phase 3 (lane/open-world-2, 2026-12-08). The zone is 640 × 384 m of mostly sea
 * with three islands, a town and four sports spots, and until now the page showed nothing of where any of it is: a new arrival
 * on the dock saw Palm Key and nothing else. Venice has a mini-map (app/play/venice/wayfinding.tsx, venue.veniceWayfinding); this
 * is the Coast's, in the Coast's own files:
 *
 *   THE MAP      the land and the wadeable shallows as they really are (sampled from zoneLayout, the same functions you stand
 *                on), the dock and the bridge, the boat, the sports spots, the townsfolk with a quest to give, and you.
 *   THE GOAL     where your quest sends you: the thing a TAKEN quest asks for (the Reef Stone's island, the beach net, the
 *                Shellhopper's shallows); with none taken, the nearest of the townsfolk who has one to give. A gold mark on the
 *                map, a line to it from you, and one spoken line (distance and compass point) for a screen reader.
 *   NO DEAD ENDS every spot, every creature's home and every island is reachable ON FOOT from the dock (`reachableFrom`, a
 *                flood over the ground a person can stand on, the houses out). Held by the test, so a layout change that
 *                strands something fails there.
 *
 * `coast.wayfinding` ships 0 (off): nobody has seen where the map sits on a phone yet. Pure: no Babylon, no DOM.
 */

import { DECKS, ISLANDS, SEA_Y, ZONE_MAX_X, ZONE_MAX_Z, ZONE_MIN_X, ZONE_MIN_Z, ZONE_SPOTS, inZoneAt, terrainY, walkable, zoneGrown, zoneIslands } from './zoneLayout';
import { SPORT_SPOTS, TOWNSFOLK, buildingTopAt } from './zoneTown';
import { ZONE_CREATURES } from './zoneCreatures';
import type { QuestEntry } from './zoneQuests';

/** coast.wayfinding: 1 = the mini-map and the quest goal on the page; 0 = neither (the zone before this pass). */
export const COAST_WAYFINDING = 0;

// ── where you are (the mode writes it, the page reads it) ────────────────────────────────────────────────────────────

export interface ZonePos { x: number; z: number; yaw: number }
class ZonePosStore {
  private state: ZonePos | null = null;
  private readonly listeners = new Set<() => void>();
  getSnapshot = (): ZonePos | null => this.state;
  subscribe = (fn: () => void): (() => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; };
  /** Only a real move tells the page (0.5 m, or a turn of 0.05 rad). */
  set(x: number, z: number, yaw: number): void {
    const s = this.state;
    if (s && Math.abs(s.x - x) < 0.5 && Math.abs(s.z - z) < 0.5 && Math.abs(s.yaw - yaw) < 0.05) return;
    this.state = { x, z, yaw };
    this.listeners.forEach((fn) => fn());
  }
  reset(): void { if (this.state) { this.state = null; this.listeners.forEach((fn) => fn()); } }
}
/** Null while the knob is off or no zone is running: the page draws no map. */
export const zonePos = new ZonePosStore();

// ── the map ──────────────────────────────────────────────────────────────────────────────────────────────────────────

/** The map's size on the page (px): the zone's 640 × 384 m, north (−z) up, the open sea (−x) on the left. */
export const MAP_W = 120;
export const MAP_H = (MAP_W * (ZONE_MAX_Z - ZONE_MIN_Z)) / (ZONE_MAX_X - ZONE_MIN_X);
const SCALE = MAP_W / (ZONE_MAX_X - ZONE_MIN_X);

/** A world point on the map (px). */
export function toZoneMap(x: number, z: number): [number, number] {
  return [(x - ZONE_MIN_X) * SCALE, (z - ZONE_MIN_Z) * SCALE];
}

/** The map samples the ground every this many metres. */
export const MAP_CELL_M = 8;
export type MapKind = 'land' | 'shallows';
/** One horizontal run of like cells, in px: a single rect on the map. */
export interface MapRun { kind: MapKind; x: number; y: number; w: number; h: number }

let runsCache: { grown: boolean; runs: MapRun[] } | null = null;
/** The land (dry ground) and the shallows you can wade, as row runs. Sampled once per zone shape. */
export function mapRuns(): MapRun[] {
  if (runsCache && runsCache.grown === zoneGrown()) return runsCache.runs;
  const runs: MapRun[] = [];
  const cell = MAP_CELL_M, px = cell * SCALE;
  for (let z = ZONE_MIN_Z; z < ZONE_MAX_Z; z += cell) {
    let open: MapRun | null = null;
    for (let x = ZONE_MIN_X; x < ZONE_MAX_X; x += cell) {
      const cx = x + cell / 2, cz = z + cell / 2;
      const kind: MapKind | null = !inZoneAt(cx, cz) ? null : terrainY(cx, cz) >= SEA_Y ? 'land' : walkable(cx, cz) ? 'shallows' : null;
      if (open && kind === open.kind) { open.w += px; continue; }
      open = kind ? { kind, x: (x - ZONE_MIN_X) * SCALE, y: (z - ZONE_MIN_Z) * SCALE, w: px, h: px } : null;
      if (open) runs.push(open);
    }
  }
  runsCache = { grown: zoneGrown(), runs };
  return runs;
}

export interface MapMark { id: string; kind: 'boat' | 'sport' | 'person'; x: number; y: number; label: string }
const plain = (s: string): string => s.replace('[PLACEHOLDER] ', '');

/** The marks the map carries: the boat, the sports spots, and the townsfolk whose quest is still on offer. */
export function mapMarks(quests: readonly Pick<QuestEntry, 'id' | 'state'>[]): MapMark[] {
  const at = (p: readonly [number, number]) => toZoneMap(p[0], p[1]);
  const out: MapMark[] = [];
  for (const s of ZONE_SPOTS) { const [x, y] = at(s.at); out.push({ id: s.id, kind: 'boat', x, y, label: plain(s.label) }); }
  for (const s of SPORT_SPOTS) { const [x, y] = at(s.at); out.push({ id: s.id, kind: 'sport', x, y, label: `${s.game}: ${plain(s.label)}` }); }
  for (const p of TOWNSFOLK) {
    if (!p.questId || quests.find((q) => q.id === p.questId)?.state !== 0) continue;
    const [x, y] = at(p.at); out.push({ id: p.id, kind: 'person', x, y, label: plain(p.name) });
  }
  return out;
}

/** The decks as map lines (px): [x1, y1, x2, y2] along each deck's long side. */
export function mapDecks(): [number, number, number, number][] {
  return DECKS.map((d) => { const zc = (d.minZ + d.maxZ) / 2; const [x1, y1] = toZoneMap(d.minX, zc), [x2, y2] = toZoneMap(d.maxX, zc); return [x1, y1, x2, y2]; });
}

// ── the goal ─────────────────────────────────────────────────────────────────────────────────────────────────────────

export interface Goal { id: string; label: string; x: number; z: number; why: 'quest' | 'offer' }

const creatureHome = (id: string): readonly [number, number] => ZONE_CREATURES.find((c) => c.id === id)!.home;
/** Where each quest sends you (zoneQuests QUESTS: the thing its `done` reads). */
const QUEST_PLACE: Record<string, { label: string; at: () => readonly [number, number] }> = {
  'q.reefstone': { label: plain(ISLANDS[1].name), at: () => creatureHome('reefstone') },
  'q.net': { label: plain(SPORT_SPOTS.find((s) => s.id === 'volley.net')!.label), at: () => SPORT_SPOTS.find((s) => s.id === 'volley.net')!.at },
  'q.shell': { label: 'the Shellhopper', at: () => creatureHome('shellhopper') },
};
export const questPlaceIds = (): string[] => Object.keys(QUEST_PLACE);

/**
 * Where to go now: the nearest place a TAKEN quest asks for; with none taken, the nearest of the townsfolk with a quest on
 * offer; with nothing left, null (the map is the guide).
 */
export function goalFor(quests: readonly Pick<QuestEntry, 'id' | 'state'>[], me: { x: number; z: number }): Goal | null {
  let best: Goal | null = null, bd = Infinity;
  const take = (g: Goal) => { const d = Math.hypot(g.x - me.x, g.z - me.z); if (d < bd) { bd = d; best = g; } };
  for (const q of quests) {
    const p = q.state === 1 ? QUEST_PLACE[q.id] : undefined;
    if (p) { const [x, z] = p.at(); take({ id: q.id, label: p.label, x, z, why: 'quest' }); }
  }
  if (best) return best;
  for (const t of TOWNSFOLK) {
    if (t.questId && quests.find((q) => q.id === t.questId)?.state === 0) take({ id: t.id, label: plain(t.name), x: t.at[0], z: t.at[1], why: 'offer' });
  }
  return best;
}

const POINTS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'] as const;
/** The compass point from (x, z) toward (tx, tz): north is −z, east is +x (the zone's frame). */
export function compassTo(x: number, z: number, tx: number, tz: number): (typeof POINTS)[number] {
  const a = Math.atan2(tx - x, -(tz - z));   // 0 = north, clockwise
  return POINTS[((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8];
}

/** The one line a screen reader hears: where the goal is, or what the map shows. */
export function wayStatus(goal: Goal | null, me: { x: number; z: number } | null): string {
  if (!goal || !me) return 'Coast map: the dock, the town, the islands and the sports spots.';
  const d = Math.hypot(goal.x - me.x, goal.z - me.z);
  const m = d < 10 ? 'right here' : `${Math.round(d / 10) * 10} metres ${compassTo(me.x, me.z, goal.x, goal.z)}`;
  return goal.why === 'quest' ? `Your quest: ${goal.label}, ${m}.` : `${goal.label} has a quest for you, ${m}.`;
}

// ── no dead ends ─────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * Everywhere a person can WALK to from (x, z): a 4-way flood over cells of `cell` metres that are standable (zoneLayout
 * walkable) and not inside a building. Returns a test for a point. (It reads the ground plan only: the sim's 0.45 m step is
 * the headless walks' business, coast.test.ts.)
 */
export function reachableFrom(x: number, z: number, cell = 2): (px: number, pz: number) => boolean {
  const cols = Math.ceil((ZONE_MAX_X - ZONE_MIN_X) / cell), rows = Math.ceil((ZONE_MAX_Z - ZONE_MIN_Z) / cell);
  const idx = (wx: number, wz: number): number => {
    const i = Math.floor((wx - ZONE_MIN_X) / cell), j = Math.floor((wz - ZONE_MIN_Z) / cell);
    return i < 0 || j < 0 || i >= cols || j >= rows ? -1 : j * cols + i;
  };
  const open = (k: number): boolean => {
    const cx = ZONE_MIN_X + ((k % cols) + 0.5) * cell, cz = ZONE_MIN_Z + (Math.floor(k / cols) + 0.5) * cell;
    return walkable(cx, cz) && buildingTopAt(cx, cz) === null;
  };
  const seen = new Uint8Array(cols * rows);
  const start = idx(x, z);
  const stack: number[] = [];
  if (start >= 0 && open(start)) { seen[start] = 1; stack.push(start); }
  while (stack.length) {
    const k = stack.pop()!, i = k % cols;
    const next = [i > 0 ? k - 1 : -1, i < cols - 1 ? k + 1 : -1, k - cols, k + cols];
    for (const n of next) if (n >= 0 && n < seen.length && !seen[n] && open(n)) { seen[n] = 1; stack.push(n); }
  }
  return (px, pz) => { const k = idx(px, pz); return k >= 0 && seen[k] === 1; };
}

/** Every place the zone sends you, by name: the spots, the townsfolk, the creatures' homes, the islands' tops. */
export function zonePlaces(): { id: string; at: readonly [number, number] }[] {
  return [
    ...ZONE_SPOTS.map((s) => ({ id: s.id, at: s.at })),
    ...SPORT_SPOTS.map((s) => ({ id: s.id, at: s.at })),
    ...TOWNSFOLK.map((s) => ({ id: s.id, at: s.at })),
    ...ZONE_CREATURES.map((c) => ({ id: `creature.${c.id}`, at: c.home })),
    ...zoneIslands().map((i) => ({ id: `island.${i.id}`, at: i.at })),
  ];
}
