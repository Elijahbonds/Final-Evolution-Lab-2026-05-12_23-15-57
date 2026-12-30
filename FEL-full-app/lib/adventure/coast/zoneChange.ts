/**
 * THE COAST AS A PLACE MAGIC CAN CHANGE (lane/world-change): its materials, what is never touched, what stands on the sand. Pure.
 */
import { coastPlotRect } from './coastPlotOn';   // lane/homes-cities
import type { ChangePlace } from '@/lib/adventure/change/cast';
import type { KeepOut } from '@/lib/adventure/change/state';
import type { Material } from '@/lib/adventure/change/table';
import { BOAT_AT, DECKS, ISLANDS, SEA_Y, deckAt, surfaceY, terrainY, zoneProps, type PropPlace } from './zoneLayout';
import { SPORT_SPOTS, TOWNSFOLK, townSolids } from './zoneTown';
import { COAST_EVENT_SPOTS } from './coastGround';
import { zoneFinds } from './zoneFinds';
import { COAST_GATE_AT } from '@/lib/sanctuary/coastGate';

/** Wet: the ground is lower than this (m). */
export const WATER_Y = -0.05;
/** Sand up to here, turf above (zoneView terrainColor's own line). */
export const SAND_Y = 1.9;
const PROP_M = 1.2;
const reef = ISLANDS.find((i) => i.look === 'rocks');

const box = (id: string, x: number, z: number, r: number, why: KeepOut['why']): KeepOut => ({ id, minX: x - r, maxX: x + r, minZ: z - r, maxZ: z + r, why });

/** Houses and the market are homes; decks are roads; the games' grounds, the townsfolk, the boat, the gate and (`glass`) the sea glass keep their floor. */
/** The boat is a road too: ice may lie round its hull (a cast straight off the end of the dock passes it), stone may not. */
export function coastKeepOuts(glass = false): KeepOut[] {
  return [
    ...townSolids().map((s): KeepOut => ({ id: s.id, minX: s.minX - 0.5, maxX: s.maxX + 0.5, minZ: s.minZ - 0.5, maxZ: s.maxZ + 0.5, why: 'home' })),
    ...DECKS.map((d): KeepOut => ({ id: d.id, minX: d.minX, maxX: d.maxX, minZ: d.minZ, maxZ: d.maxZ, why: 'road' })),
    ...SPORT_SPOTS.map((s) => box(s.id, s.at[0], s.at[1], s.radius * 0.8, 'spot')),
    ...COAST_EVENT_SPOTS.map((s) => box(s.id, s.at[0], s.at[1], s.r, 'spot')),   // the coast's activities start there (coast.events)
    ...TOWNSFOLK.map((s) => box(s.id, s.at[0], s.at[1], 1.2, 'people')),
    ...(glass ? zoneFinds().map((f) => box(f.id, f.x, f.z, 0.4, 'spot')) : []),
    { id: 'boat', minX: BOAT_AT[0] - 6.5, maxX: BOAT_AT[0] + 3, minZ: BOAT_AT[1] + 1.6, maxZ: BOAT_AT[1] + 5.2, why: 'road' },
    ...(coastPlotRect() ? [{ id: 'home.plot', ...coastPlotRect()!, why: 'home' as const }] : []),   // lane/homes-cities: magic never harms a home
    box('gate', COAST_GATE_AT[0], COAST_GATE_AT[1], 1.5, 'spot'),
  ];
}

const CELL = 8;
const keyOf = (x: number, z: number): string => `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;

/** `extra`: more standing props (coast.richGround). `animals`: where the herd stands now. */
export function coastPlace(o: { extra?: readonly PropPlace[]; animals?: () => readonly { x: number; z: number }[]; /** has this prop been broken or burnt? */ gone?: (p: PropPlace) => boolean; stops?: ChangePlace['stops']; /** how grey the land is here, 0..1 (zoneGrey) */ grey?: (x: number, z: number) => number } = {}): ChangePlace {
  const near = new Map<string, PropPlace[]>();
  for (const p of [...zoneProps(), ...(o.extra ?? [])]) { const k = keyOf(p.x, p.z), l = near.get(k); if (l) l.push(p); else near.set(k, [p]); }
  /** The nearest prop within a cell of here. */
  const prop = (x: number, z: number): { p: PropPlace | null; d: number } => {
    let best: PropPlace | null = null, d = Infinity;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const p of near.get(keyOf(x + i * CELL, z + j * CELL)) ?? []) { if (o.gone?.(p)) continue; const q = Math.hypot(p.x - x, p.z - z); if (q < d) { d = q; best = p; } }
    return { p: best, d };
  };
  const materialAt = (x: number, z: number): Material => {
    if (deckAt(x, z)) return 'wood';
    const y = terrainY(x, z);
    if (surfaceY(x, z) > y + 0.02 && y < WATER_Y) return 'ice';
    if (y < WATER_Y) return 'water';
    const n = prop(x, z);
    if (n.p && n.d < PROP_M) return n.p.model.startsWith('rock') ? 'rock' : n.p.model.startsWith('palm') ? 'wood' : 'plants';
    if ((o.grey?.(x, z) ?? 0) > 0.5) return 'grey';
    if (reef && y > 2.4 && Math.hypot(x - reef.at[0], z - reef.at[1]) < reef.radius + 2) return 'rock';
    return y < SAND_Y ? 'sand' : 'ground';
  };
  return {
    cls: 'wild', seaY: SEA_Y, terrainY, surfaceY, materialAt,
    ...(o.stops ? { stops: o.stops } : {}),
    deckAt: (x, z) => !!deckAt(x, z),
    propDist: (x, z) => prop(x, z).d,
    someoneAt: (x, z, r) => TOWNSFOLK.some((t) => Math.hypot(t.at[0] - x, t.at[1] - z) < r) || !!o.animals?.().some((a) => Math.hypot(a.x - x, a.z - z) < r),
  };
}
