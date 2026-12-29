/**
 * LANTERNSIDE: leaving the city for a game and coming back, arriving, and the last position (lane/city-shell, phase C1;
 * WORLD-LOCATIONS-SPEC §5.4 and §5.6). Venice's flow (lib/adventure/venice/hubReturn.ts), generalised, never replacing it:
 *
 *   launch   a Venice court in the city opens its mode's own page with `?from=city&spot=<id>` (and `?location=venice`, which the
 *            hoops modes read), so the end screen brings you back to the city, beside that court. Venice's own page keeps
 *            `?from=venice` and its own mark (`fel.hub.return`): the two never mix.
 *   return   a return mark in sessionStorage (`fel.city.return`: { spot, route, at }, 3 h), every access in try/catch.
 *   arrive   `?spot=` (back from a game or the story) beats `?at=<stop>` (the map, a link) beats the last position beats the square.
 *   save     the last position in localStorage (`fel.city.pos`: { x, z, yaw, t }), local only like Venice's marks, no table. On load
 *            it is used only where a player can stand (the mode checks it against the city's world), else the nearest stop.
 *            `assumption:` the brief asks for the last position; ADVENTURE-PLAN's rule ("saves record a named spawn, never raw
 *            coordinates") is for the Adventure's save file, which the city does not write — and the checked fallback keeps
 *            a bad position from ever stranding anyone.
 * Pure apart from the storage it is handed.
 */

import { loginPath } from '@/lib/auth/safeNext';
import { SPOTS } from '@/lib/adventure/venice/layout';
import { V1_SPOT_IDS } from '@/lib/adventure/venice/hubWorld';
import { PIER_SPOT_ID } from '@/lib/adventure/venice/coastDoor';
import { COAST_ROUTE } from '@/lib/adventure/coast/door';   // lane/city-c2: the boat's page, by its own constant
import { STORY_SPOT_ID } from '@/lib/adventure/venice/storyDoor';
import { CITY_STOPS, MAP_STONE, STONERISE_ROUTE, STONERISE_SPOT_ID, stopById } from './cityLayout';
import { CITY_DOOR_IDS, type CityDoor } from './cityDoors';   // lane/city-c2: the doors come back beside themselves
import { CITY_RETURN_KEY as RETURN_KEY, CITY_ROUTE as ROUTE, FROM_CITY as FROM } from './cityLinks';   // lane/city-c2: one source
import { HOUSE_IDS, SERVICE_IDS } from './cityServiceLinks';   // lane/city-c3: the real services' doors come back beside themselves too (lane/city-c4b: and the house's)
import { ARTS_IDS } from './cityArtsLinks';   // lane/city-c4a: and the arts'
import { SPORTS_IDS } from './citySportsLinks';   // lane/city-c5: and the sports places'
import { EDGES_IDS } from './cityEdgesLinks';   // lane/city-c6: and the edges' (places and start grids)
import { STORMSIDE_IDS, relightFromCityHref } from './cityRestoreLinks';   // lane/city-c7: and Stormside's six; a finished game relights its place
import { LIFE_IDS } from './cityLifeLinks';   // lane/city-c8: and the life places'
import { ERRAND_IDS } from './cityErrands';   // lane/city-c9
import { STREET_SPOTS } from '@/lib/homes/streetSites';
import { STORE_SPOT } from './storeDoor';   // lane/homes-cities: and the Build Store's door
import { HOME_SPOT } from '@/lib/homes/plotCell';   // lane/homes-cities: and your own door

export const CITY_ROUTE = ROUTE;
export const FROM_PARAM = 'from';
export const FROM_CITY = FROM;
export const SPOT_PARAM = 'spot';
export const AT_PARAM = 'at';
export const CITY_RETURN_KEY = RETURN_KEY;
export const CITY_POS_KEY = 'fel.city.pos';
/** A return mark older than this is ignored (Venice's 3 h). [TUNE] */
export const CITY_RETURN_TTL_MS = 3 * 60 * 60 * 1000;
/** How often the mode writes the last position while you move (s). [TUNE] */
export const CITY_SAVE_EVERY_S = 2;

export interface StoreLike { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }
export interface CityReturnMark { spot: string; route: string; at: number }
export interface CityPos { x: number; z: number; yaw: number; t: number }

const session = (): StoreLike | null => { try { return typeof window !== 'undefined' ? window.sessionStorage : null; } catch { return null; } };
const local = (): StoreLike | null => { try { return typeof window !== 'undefined' ? window.localStorage : null; } catch { return null; } };

/** The spots a city arrival can name: Venice's four courts (and the camera hoop's id), the boat, the Lamplit Gate, and the city's
 *  (lane/city-c2: and its doors, whichever switch is on: a way back is never refused). */
export const CITY_SPOT_IDS: readonly string[] = [...V1_SPOT_IDS, PIER_SPOT_ID, STORY_SPOT_ID, STONERISE_SPOT_ID, MAP_STONE.id, ...CITY_DOOR_IDS, STORE_SPOT, ...SERVICE_IDS, ...HOUSE_IDS, ...ARTS_IDS, ...SPORTS_IDS, ...EDGES_IDS, ...STORMSIDE_IDS, ...LIFE_IDS, ...ERRAND_IDS, HOME_SPOT, ...STREET_SPOTS];   // lane/city-c5: SPORTS_IDS (lane/city-c6: edges)   // lane/city-c7: STORMSIDE_IDS   // lane/city-c8: LIFE_IDS   // lane/city-c9: ERRAND_IDS (the Laundromat, the Photo Booth, the Mailbox)
export const isCitySpot = (id: string | null | undefined): id is string => !!id && CITY_SPOT_IDS.includes(id);
/** The spots that are Venice's own (Venice's code puts you there). */
export const isVeniceSpot = (id: string): boolean => (V1_SPOT_IDS as readonly string[]).includes(id) || id === PIER_SPOT_ID || id === STORY_SPOT_ID;

/** The page a Venice court opens from the city: its own route, told it came from the city. */
export function cityLaunchHref(s: { id: string; route: string; kind: string }, href = s.route): string {
  const [path, query = ''] = href.split('?');
  const q = new URLSearchParams(query);
  q.set(FROM_PARAM, FROM_CITY);
  q.set(SPOT_PARAM, s.id);
  if (s.kind === 'court') q.set('location', 'venice');
  return `${path}?${q.toString()}`;
}

/** Every mode a Venice spot offers from the city (hubReturn.launchChoices' rule, with the city's return). */
export function cityLaunchChoices(s: { id: string; route: string; kind: string; modes: readonly string[] }, info: Record<string, { name: string; href: string } | undefined>): Array<{ mode: string; label: string; href: string }> {
  const seen = new Set<string>();
  return s.modes.flatMap((mode) => {
    const meta = info[mode];
    const route = meta?.href ?? s.route;
    if (!route || seen.has(route)) return [];
    seen.add(route);
    return [{ mode, label: meta?.name ?? mode, href: cityLaunchHref(s, route) }];
  });
}

export const cityNavigationHref = (href: string, signedIn: boolean): string => (signedIn ? href : loginPath(href));

/** The Stonerise gate's door: the story's own route as the Play tab's Story door opens it (nothing in the story changes). */
export const stoneriseEntryHref = (): string => STONERISE_ROUTE;

/** lane/travel: tiebreak is played on tennis's page (its own only forwards), so the mark names the page the end screen is on. */
const playedAt = (route: string): string => (route === '/play/tiebreak' ? '/play/tennis' : route);
/** lane/travel: a game opened from the map's Modes tab comes back to where you stood (the city's saved position), not beside a door. */
export const CITY_HERE = 'city.here';

export function writeCityReturn(spot: string, href: string, now: number, store: StoreLike | null = session()): void {
  const route = playedAt(href.split('?')[0]);
  try { store?.setItem(CITY_RETURN_KEY, JSON.stringify({ spot, route, at: now } satisfies CityReturnMark)); } catch { /* convenience only */ }
}

export function readCityReturn(now: number, store: StoreLike | null = session()): CityReturnMark | null {
  try {
    const raw = store?.getItem(CITY_RETURN_KEY);
    if (!raw) return null;
    const m = JSON.parse(raw) as Partial<CityReturnMark>;
    if (typeof m.spot !== 'string' || typeof m.route !== 'string' || typeof m.at !== 'number') return null;
    if ((!isCitySpot(m.spot) && m.spot !== CITY_HERE) || now - m.at > CITY_RETURN_TTL_MS || now < m.at) return null;
    return { spot: m.spot, route: m.route, at: m.at };
  } catch { return null; }
}

export function clearCityReturn(store: StoreLike | null = session()): void { try { store?.removeItem(CITY_RETURN_KEY); } catch { /* fine */ } }

/** The city page that puts the player back at `spot`. */
export const cityHrefFor = (spot: string): string => `${CITY_ROUTE}?${SPOT_PARAM}=${encodeURIComponent(spot)}`;
/** The city page that opens at a stop (the map's fast travel from outside, a link). */
export const cityAtHref = (stop: string): string => `${CITY_ROUTE}?${AT_PARAM}=${encodeURIComponent(stop)}`;

/** The end screen's "back to the city": the city href when this game was opened from the city (the query, or the mark naming
 *  this page's route), else null. */
export function cityReturnHref(pathname: string, search: string, now: number, store: StoreLike | null = session()): string | null {
  let q: URLSearchParams;
  try { q = new URLSearchParams(search); } catch { q = new URLSearchParams(); }
  const spot = q.get(SPOT_PARAM);
  if (q.get(FROM_PARAM) === FROM_CITY && isCitySpot(spot)) return cityHrefFor(spot);
  const m = readCityReturn(now, store);
  return m && m.route === pathname ? (m.spot === CITY_HERE ? CITY_ROUTE : cityHrefFor(m.spot)) : null;
}

/** As cityReturnHref, and the mark is used up (the next game opened from the shelf does not come back here).
 *  lane/city-c7 (city.restore): this is the end screen of a game opened from the city, so the story place it was opened from is
 *  relit by play (owner pick 3; the city's own device save, cityRestoreLinks.markRelit; nothing when the switch is off). */
export function consumeCityReturnHref(pathname: string, search: string, now: number, store: StoreLike | null = session()): string | null {
  const href = cityReturnHref(pathname, search, now, store);
  if (href) { clearCityReturn(store); relightFromCityHref(href, now); }
  return href;
}

// ── arriving ─────────────────────────────────────────────────────────────────────────────────────────────────────────────

export type Arrival =
  | { kind: 'spot'; spot: string }            // back from a game, the boat or a gate: beside that place
  | { kind: 'stop'; stop: string }            // `?at=<stop>`
  | { kind: 'saved'; pos: CityPos }           // the last position (checked by the mode)
  | { kind: 'first' };                        // the square

export function readSavedPos(store: StoreLike | null = local()): CityPos | null {
  try {
    const raw = store?.getItem(CITY_POS_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as Partial<CityPos>;
    if (![p.x, p.z, p.yaw, p.t].every((v) => typeof v === 'number' && Number.isFinite(v))) return null;
    return { x: p.x!, z: p.z!, yaw: p.yaw!, t: p.t! };
  } catch { return null; }
}

export function writeSavedPos(pos: CityPos, store: StoreLike | null = local()): void {
  try { store?.setItem(CITY_POS_KEY, JSON.stringify({ x: Math.round(pos.x * 10) / 10, z: Math.round(pos.z * 10) / 10, yaw: Math.round(pos.yaw * 100) / 100, t: pos.t })); } catch { /* convenience only */ }
}

export function arrivalFrom(search: string, saved: CityPos | null): Arrival {
  let q: URLSearchParams;
  try { q = new URLSearchParams(search); } catch { q = new URLSearchParams(); }
  const spot = q.get(SPOT_PARAM);
  if (isCitySpot(spot)) return { kind: 'spot', spot };
  const at = q.get(AT_PARAM);
  if (at && stopById(at)) return { kind: 'stop', stop: at };
  if (saved) return { kind: 'saved', pos: saved };
  return { kind: 'first' };
}

/** The nearest stop to a point (a saved position that cannot be stood on falls back here). */
export function nearestStop(x: number, z: number): string {
  let best = CITY_STOPS[0], bd = Infinity;
  for (const s of CITY_STOPS) { const d = Math.hypot(s.at[0] - x, s.at[1] - z); if (d < bd) { bd = d; best = s; } }
  return best.id;
}

/** Venice's own spots exist in the city with their Venice ids (layout.ts SPOTS), so the courts' cards read as on /play/venice. */
export const veniceSpotById = (id: string) => SPOTS.find((s) => s.id === id);

// ── lane/city-c2: the doors, the ways back, the party ────────────────────────────────────────────────────────────────────

/** A door's page, told it came from the city (`?from=city&spot=<door>`); the page's own query is kept (`?location=blossom`). */
export function cityDoorHref(door: Pick<CityDoor, 'id'>, href: string): string {
  const [path, query = ''] = href.split('?');
  const q = new URLSearchParams(query);
  q.set(FROM_PARAM, FROM_CITY);
  q.set(SPOT_PARAM, door.id);
  return `${path}?${q.toString()}`;
}

/** city.returnExits: the story's two gates and the boat, from the city, carry the city's way back (the story's exit, the coast's
 *  boat back and the end screens read it). */
export const cityStoryHref = (spot: string): string => `${STONERISE_ROUTE}?${new URLSearchParams({ [FROM_PARAM]: FROM_CITY, [SPOT_PARAM]: spot }).toString()}`;
export const cityCoastHref = (): string => `${COAST_ROUTE}?${new URLSearchParams({ [FROM_PARAM]: FROM_CITY, [SPOT_PARAM]: PIER_SPOT_ID }).toString()}`;
