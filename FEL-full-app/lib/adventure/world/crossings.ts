/**
 * WHERE THE PLACES LIE AND WHERE YOU CROSS (lane/travel, world.seams; docs/WORLD-SEAMS.md). Pure.
 *
 * The city (with Venice's park) and the Coast both have land to the east and open sea to the west: neighbours on one shore. The Coast lies up the
 * shore and a little out to sea, so you leave the city over its western sea or its northern side and come out over the Coast's land or along its
 * beach, going the way you were going. The other sides lead nowhere yet and stay as they are.
 *
 * Only somebody FLYING crosses here. On the way to such a side: the next place starts to build (`near`), the air thickens (`veil`), and past the
 * line the change is made (`cross`). All distances are to the side, in metres.
 */
import { COAST_ROUTE } from '@/lib/adventure/coast/door';
import { CITY_ROUTE } from '@/lib/adventure/city/cityLinks';

export type PlaceId = 'city' | 'coast';
export type Side = 'w' | 'e' | 'n' | 's';   // north is -z, as on the city's map
export interface Rect { minX: number; maxX: number; minZ: number; maxZ: number }
export interface Motion { x: number; y: number; z: number; vx: number; vy: number; vz: number }

/** assumption: every distance is a first cut. [TUNE] near 280 m: 7 s in a cruise, 20 s flying gently. `lift` in m/s. */
export const CROSS = { near: 280, veil: 120, full: 60, line: 45, arrive: 55, floorY: 34, lift: 18 } as const;

export interface Exit<P extends string = PlaceId> { side: Side; to: P; into: Side; /** the stretch of the far side you may arrive on */ span: readonly [number, number] }
export interface Place<P extends string = PlaceId> { id: P; name: string; route: string; rect: Rect; exits: readonly Exit<P>[]; /** the air you fly out of and into */ air: readonly [number, number, number] }

/** The rectangles are cityLayout's CITY_RECT and the Coast's bounds (crossings.test.ts holds them to those). */
export const PLACES: Record<PlaceId, Place> = {
  city: {
    id: 'city', name: 'Lanternside', route: CITY_ROUTE, rect: { minX: -160, maxX: 1184, minZ: -448, maxZ: 640 }, air: [1, 0.87, 0.74],
    exits: [{ side: 'w', to: 'coast', into: 'e', span: [-130, 130] }, { side: 'n', to: 'coast', into: 's', span: [-120, 120] }],
  },
  coast: {
    id: 'coast', name: 'The Coast', route: COAST_ROUTE, rect: { minX: -320, maxX: 192, minZ: -192, maxZ: 192 }, air: [0.88, 0.95, 1],
    exits: [{ side: 'e', to: 'city', into: 'w', span: [-300, 300] }, { side: 's', to: 'city', into: 'n', span: [-100, 700] }],
  },
};

const toSide = (r: Rect, s: Side, x: number, z: number): number => (s === 'w' ? x - r.minX : s === 'e' ? r.maxX - x : s === 'n' ? z - r.minZ : r.maxZ - z);
const outward = (s: Side, m: Pick<Motion, 'vx' | 'vz'>): number => (s === 'w' ? -m.vx : s === 'e' ? m.vx : s === 'n' ? -m.vz : m.vz);

/** The places and the ways between them. Asked for none, these two (./islands has more). */
export type Places<P extends string> = Readonly<Record<P, Place<P>>>;
const two = <P extends string>(): Places<P> => PLACES as unknown as Places<P>;

export interface Approach<P extends string = PlaceId> { exit: Exit<P>; /** metres to the side */ d: number; /** 0 clear air .. 1 nothing but cloud */ veil: number; near: boolean; cross: boolean }
/** The nearest crossing side for a flyer at `m`, or null when none is within reach. */
export function approach<P extends string = PlaceId>(place: P, m: Motion, places: Places<P> = two<P>()): Approach<P> | null {
  const p = places[place];
  let best: Exit<P> | null = null, d = Infinity;
  // the nearest side, but a side you are flying out of right now comes first (in a corner the nearer one may be the one you only pass along)
  let heading = false;
  for (const e of p.exits) {
    const q = toSide(p.rect, e.side, m.x, m.z), h = q <= CROSS.line && outward(e.side, m) > 0.5;
    if (h === heading ? q < d : h) { d = q; best = e; heading = h; }
  }
  if (!best || d > CROSS.near) return null;
  const out = outward(best.side, m);
  const k = Math.min(1, Math.max(0, (CROSS.veil - d) / (CROSS.veil - CROSS.full)));
  return { exit: best, d, veil: k * k * (3 - 2 * k), near: out > 1, cross: d <= CROSS.line && out > 0.5 };
}

/** Held in the cloud until the next place stands: you keep your pace and the world waits (metres back inside the line; 0 = none). */
export function heldBack<P extends string = PlaceId>(place: P, e: Exit<P>, m: { x: number; z: number }, places: Places<P> = two<P>()): { x: number; z: number } {
  const r = places[place].rect, d = toSide(r, e.side, m.x, m.z), back = d < CROSS.line - 5 ? CROSS.line - 5 - d : 0;
  return { x: m.x + (e.side === 'w' ? back : e.side === 'e' ? -back : 0), z: m.z + (e.side === 'n' ? back : e.side === 's' ? -back : 0) };
}

/** Where you come out: the same height (never under `floorY`), pace and heading, just inside the far place's side. */
export function comeOut<P extends string = PlaceId>(from: P, e: Exit<P>, m: Motion, places: Places<P> = two<P>()): Motion {
  const a = places[from].rect, b = places[e.to].rect, along = e.side === 'w' || e.side === 'e';
  const lo = along ? a.minZ : a.minX, hi = along ? a.maxZ : a.maxX, t = Math.min(1, Math.max(0, ((along ? m.z : m.x) - lo) / (hi - lo)));
  const at = e.span[0] + (e.span[1] - e.span[0]) * t, i = CROSS.arrive;
  return {
    x: e.into === 'w' ? b.minX + i : e.into === 'e' ? b.maxX - i : at, z: e.into === 'n' ? b.minZ + i : e.into === 's' ? b.maxZ - i : at,
    y: Math.max(CROSS.floorY, m.y), vx: m.vx, vy: m.vy, vz: m.vz,
  };
}
