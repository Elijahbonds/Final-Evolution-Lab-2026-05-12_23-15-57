/**
 * ONE MAP FOR EVERY PLACE (lane/travel, world.seams; docs/WORLD-SEAMS.md step 3). Pure: metres on one sheet, north up, the sea to the west. The
 * city keeps its own coordinates; the others are placed round it here and nowhere else, so a place can move on the map by one number.
 * Only what is reachable is on it: a place whose door is switched off is left out.
 */
import { CITY_RECT, CITY_STOPS } from '@/lib/adventure/city/cityLayout';
import { cityAtHref, cityCoastHref, cityStoryHref } from '@/lib/adventure/city/cityReturn';
import { STORY_SPOT_ID } from '@/lib/adventure/venice/storyDoor';
import { PLACES } from './crossings';
import { WORLD, type WorldPlace } from './islands';

/** assumption (WORLD-SEAMS part 2): the Coast north of the city on the same shore past about 600 m of sea; the Sanctuary an island past the Coast; the
 *  story over the hills, through the clouds. [TUNE] */
const COAST_OFF = { x: -160, z: CITY_RECT.minZ - 600 - PLACES.coast.rect.maxZ } as const;
export const SANCTUARY_AT = { x: -760, z: -1330 } as const;
export const STORY_AT = { x: 760, z: -1330 } as const;

export const MAP_RECT = { minX: -1120, maxX: CITY_RECT.maxX + 40, minZ: -1560, maxZ: CITY_RECT.maxZ + 40 } as const;

/** The sheet's own colours: the sea and the sand as the city's and the Coast's maps have them. */
export const MAP_INK = { sea: '#1E5A86', land: '#E8D3A8', shallows: '#6FB7C9', sanctuary: '#3F7D4E', story: '#6D5BA8' } as const;

/** Where a point of a place is on the sheet. */
export const onSheet = (p: WorldPlace, x: number, z: number): { x: number; z: number } => (p === 'coast' ? { x: x + COAST_OFF.x, z: z + COAST_OFF.z } : p === 'sanctuary' ? { ...SANCTUARY_AT } : { x, z });

export type GoId = 'coast' | 'sanctuary' | 'story' | `stop:${string}`;
export interface MapPlace { go: GoId; name: string; /** how you get there from here */ way: string; x: number; z: number; big: boolean }
export interface MapDoors { sanctuary: boolean; story: string | null }

/** Every place you can go to from `here`, the big ones first. You are not offered the place you are in. */
export function mapPlaces(here: WorldPlace, doors: MapDoors): MapPlace[] {
  const out: MapPlace[] = [];
  if (here !== 'coast') { const r = PLACES.coast.rect, c = onSheet('coast', (r.minX + r.maxX) / 2, (r.minZ + r.maxZ) / 2); out.push({ go: 'coast', name: PLACES.coast.name, way: 'By boat', ...c, big: true }); }
  if (doors.sanctuary && here !== 'sanctuary') out.push({ go: 'sanctuary', name: WORLD.sanctuary.name, way: 'Your partner’s garden', x: SANCTUARY_AT.x, z: SANCTUARY_AT.z, big: true });
  if (doors.story) out.push({ go: 'story', name: doors.story, way: 'The story', x: STORY_AT.x, z: STORY_AT.z, big: true });
  for (const s of CITY_STOPS) out.push({ go: `stop:${s.id}`, name: s.name, way: here === 'city' ? 'Go to' : 'By boat', x: s.at[0], z: s.at[1], big: false });
  return out;
}

/** A stop's own page, for a Coast that was opened on its own and has no city to sail to. */
export const stopAddress = (stop: string): string => cityAtHref(stop);

/** From the garden: which place to sail to (and the stop to step out at), and the address when there is no world to sail in. Pure. */
export function goFromGarden(id: GoId): { sail?: 'city' | 'coast'; stop?: string; href?: string } {
  if (id === 'coast') return { sail: 'coast', href: cityCoastHref() };
  if (id === 'story') return { href: cityStoryHref(STORY_SPOT_ID) };
  if (id === 'sanctuary') return {};
  const stop = id.slice(5);
  return { sail: 'city', stop, href: cityAtHref(stop) };
}

/** Where you are, told by the place you are in (half a metre or a small turn at a time). */
export interface WorldPos { place: WorldPlace; x: number; z: number; yaw: number }
class WorldPosStore {
  private state: WorldPos | null = null;
  private readonly listeners = new Set<() => void>();
  getSnapshot = (): WorldPos | null => this.state;
  subscribe = (fn: () => void): (() => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; };
  set(place: WorldPlace, x: number, z: number, yaw: number): void {
    const s = this.state;
    if (s && s.place === place && Math.abs(s.x - x) < 0.5 && Math.abs(s.z - z) < 0.5 && Math.abs(s.yaw - yaw) < 0.05) return;
    this.state = { place, x, z, yaw }; this.listeners.forEach((fn) => fn());
  }
  reset(): void { if (this.state) { this.state = null; this.listeners.forEach((fn) => fn()); } }
}
export const worldPos = new WorldPosStore();
