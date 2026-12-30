/**
 * LANTERNSIDE, PHASE C2 — the dark arches (lane/city-c2; WORLD-LOCATIONS-SPEC §2.6 and §6: every place of the ecosystem has its spot
 * in the city, and the ones not built yet are there, dark, until their phase builds them).
 *
 *   place arches (city.darkArches)  one dark door, in a stone frame on a building's street face (or standing on its own where a lot
 *                                   has no building: a park, a yard), for every place of `docs/world-locations.json` in the city's
 *                                   districts that no phase has built yet. Walking up shows its name, that it is not built yet, and
 *                                   the way every game and page is reached today: the Play menu (the city is never a step in front of
 *                                   a game). A dark arch opens nothing.
 *   gate arches (city.doorsStory)   the gate ring's two dark arches (C1 drew them): walking up says what each waits for.
 *
 * Placed by rule, so every load and every phone builds the same city: a district's places, in the spec's order, take the street
 * faces of its pieces nearest its stop first. Venice is not touched (Venice draws its own). Drawn by vertex colour into the far
 * city's one mesh (cityView), so the arches add no draw; they are not solid (a frame on a wall, half a metre deep).
 * Pure: no Babylon. Every number is [TUNE].
 */

import { CITY_DISTRICTS, CITY_STOPS, GATE_ARCHES, isVeniceCell, pieceRect, type GateArch } from './cityLayout';
import { cityPieces, isSquarePiece, lotOf, type Building, type PieceContent } from './cityBlocks';
import { CITY_PLACES, type CityPlace } from './cityPlaces';
import { CITY_DOORS, doorAtCell, doorFrame, doorOn, type DoorsOn } from './cityDoors';
import { SERVICE_IDS, houseIdsOn } from './cityServiceLinks';   // lane/city-c3: the real services' places, doors on their arches' slots (lane/city-c4b: and the house's)
import { ARTS_IDS } from './cityArtsLinks';
import { SPORTS_CITY_IDS } from './citySportsLinks';   // lane/city-c5: sports grounds and the fighting quarter, on their arches' slots too   // lane/city-c4a: the arts and the party, doors on their arches' slots too
import { edgesIdsOn } from './cityEdgesLinks';   // lane/city-c6: the edges' places, doors on their arches' slots too
import { STORMSIDE_IDS } from './cityRestoreLinks';   // lane/city-c7: Stormside's six, built on their own lots (cityStormside)
import { LIFE_IDS } from './cityLifeLinks';   // lane/city-c8: phase 8's places, doors on their arches' slots too

export interface DarkArch {
  id: string;
  name: string;
  district: string;
  kind: 'place' | 'gate';
  /** The arch's base, on the face it stands on (place arches face north, −z). */
  x: number;
  z: number;
  /** On a building's face (true) or standing on its own (false). */
  onWall: boolean;
  /** The walk-up's centre: 2.5 m in front. */
  ring: readonly [x: number, z: number];
  /** The card's line. */
  note: string;
}

/** Things the spec lists that are not places with a door of their own: screens and boards on other places' walls. */
export const CITY_FIXTURES: ReadonlySet<string> = new Set(['xr.tallscreen', 'xr.billboards', 'xr.stoppanels', 'bc.showboard', 'fh.jumbotron', 'mk.diner.tv', 'sts.home.tv']);
/** What C1 built: the square, the Map Stone, the gate ring (Stonerise lit). */
export const C1_BUILT: ReadonlySet<string> = new Set(['xr.square', 'xr.mapstone', 'xr.gates']);

export const DARK_PLACE_NOTE = 'Not built yet. It opens in a later part of the city. Every game and page is on the Play menu now.';
export const GATE_NOTES: Readonly<Record<string, string>> = {
  'xr.gate.lantern': 'Dark until its chapter of the story is reached. The story opens at the Stonerise gate.',
  'xr.gate.side': 'This arch stays dark for now.',
};

/** The city's places no phase has built yet (with C2's switches as given; lane/city-c3: and the real services' places once
 *  `city.services` builds them). */
export function unbuiltPlaces(o: DoorsOn): CityPlace[] {
  const built = new Set([...C1_BUILT, ...CITY_DOORS.filter((d) => doorOn(d, o)).map((d) => d.id), ...(o.services ? SERVICE_IDS : []), ...houseIdsOn(o), ...(o.arts ? ARTS_IDS : []), ...edgesIdsOn(o)]);   // lane/city-c4a: arts (lane/city-c6: edges)
  if (o.sports) for (const id of SPORTS_CITY_IDS) built.add(id);   // lane/city-c5: sports
  if (o.stormside) for (const id of STORMSIDE_IDS) built.add(id);   // lane/city-c7: Stormside's six
  if (o.life) for (const id of LIFE_IDS) built.add(id);   // lane/city-c8: phase 8's places (cityLifePlaces), on their arches' slots
  if (o.home) built.add('sts.home');   // lane/homes-cities: Your Place is a real house on its own plot
  return CITY_PLACES.filter((p) => !built.has(p.id) && !CITY_FIXTURES.has(p.id));
}

/** Arch slots along a street (m from the piece's west edge): midway between the street lamps (cityBlocks: every 16 m from 8). */
const SLOTS = [16, 32, 48] as const;
/** The arch's width (the door) and the gap a front needs at each side of it. */
const ARCH_W = 3, ARCH_CLEAR = 2.2;
/** In front of an arch: the walk-up's centre (m). */
export const ARCH_RING_OUT = 2.5;

interface Front { x: number; z: number; onWall: boolean }

/** The street faces of one piece an arch can stand on (north faces, onto open ground), else two spots standing on their own. */
export function frontsOf(p: PieceContent): Front[] {
  const pr = pieceRect(p.k, p.r), lot = lotOf(p.k, p.r), out: Front[] = [];
  const solid = p.buildings.filter((b) => !b.open && !b.landmark && b.h >= 4 && b.maxX - b.minX >= ARCH_W + 2 * ARCH_CLEAR)
    .sort((a, b) => a.minZ - b.minZ || a.minX - b.minX);
  for (const b of solid) {
    // the face looks onto open ground: nothing solid in front of it within 4 m
    const blocked = p.buildings.some((q) => q !== b && !q.open && q.minX < b.maxX && q.maxX > b.minX && q.maxZ > b.minZ - 4 && q.maxZ <= b.minZ + 0.01);
    if (blocked) continue;
    const cx = (b.minX + b.maxX) / 2;
    const xs = SLOTS.map((s) => pr.minX + s).filter((x) => x >= b.minX + ARCH_CLEAR && x <= b.maxX - ARCH_CLEAR);
    const x = xs.length ? xs.reduce((a, c) => (Math.abs(c - cx) < Math.abs(a - cx) ? c : a)) : cx;
    out.push({ x, z: b.minZ, onWall: true });
  }
  if (out.length) return out;
  // standing on its own at the lot's street edge, clear of the trunks and the lamps
  for (const s of SLOTS) {
    const x = pr.minX + s, z = lot.minZ + 2.5;
    const clear = !p.props.some((q) => Math.hypot(q.x - x, q.z - z) < 3) && !p.buildings.some((b) => !b.open && x > b.minX - 3 && x < b.maxX + 3 && z > b.minZ - 3 && z < b.maxZ + 3);
    if (clear) out.push({ x, z, onWall: false });
  }
  return out;
}

const cache = new Map<string, DarkArch[]>();

/**
 * Every place arch's slot, the real services' places included whatever `city.services` says (lane/city-c3): a service door takes
 * the slot its dark arch had, so switching the services on or off moves no other arch (and no ring).
 */
function placeSlots(o: DoorsOn): readonly DarkArch[] {
  const key = `slots${+o.hoops}${+o.story}`;   // the slots do not depend on whether the arches are drawn
  const hit = cache.get(key);
  if (hit) return hit;
  const out: DarkArch[] = [];
  const pieces = cityPieces({ ...o, stormside: false, home: false, street: false });   // lane/city-c7: the slots as if Stormside were not built (no arch moves)
  const places = unbuiltPlaces({ ...o, services: false, cards: false, nexus: false, promos: false, arts: false, sports: false, edges: false, edgesHighpine: false, stormside: false, life: false, home: false });   // lane/city-c4b: the house's too (lane/city-c4a: the arts' slots stay put too; lane/city-c5: the sports'; lane/city-c6: the edges'; lane/city-c7: Stormside's; lane/city-c8: the life places')
  for (const d of CITY_DISTRICTS) {
    const mine = places.filter((p) => p.district === d.id);
    if (!mine.length) continue;
    const stop = CITY_STOPS.find((s) => s.district === d.id)!;
    const own = pieces.filter((p) => p.district === d.id && !isVeniceCell(p.k, p.r) && !isSquarePiece(p.k, p.r) && !doorAtCell(p.k, p.r, o));
    const dist = (p: PieceContent) => { const q = pieceRect(p.k, p.r); return Math.hypot((q.minX + q.maxX) / 2 - stop.at[0], (q.minZ + q.maxZ) / 2 - stop.at[1]); };
    const fronts = own.sort((a, b) => dist(a) - dist(b) || a.r - b.r || a.k - b.k).flatMap(frontsOf);
    mine.forEach((pl, i) => {
      const f = fronts[i];
      if (!f) return;   // city.test.ts holds that every place has its arch
      out.push({ id: `dark.${pl.id}`, name: pl.name, district: d.id, kind: 'place', x: f.x, z: f.z, onWall: f.onWall, ring: [f.x, f.z - ARCH_RING_OUT], note: DARK_PLACE_NOTE });
    });
  }
  cache.set(key, out);
  return out;
}

/** lane/city-c3: the slot a place's arch stands on (undefined: no slot). The services' doors stand on theirs, arches drawn or not. */
export const archSlotOf = (placeId: string, o: DoorsOn): DarkArch | undefined => placeSlots(o).find((a) => a.id === `dark.${placeId}`);

/** Every dark arch (place arches with city.darkArches, gate arches with city.doorsStory). lane/city-c3: with city.services on, the
 *  real services' places are doors, not dark arches (cityServices.ts), on the same slots. */
export function cityDarkArches(o: DoorsOn): readonly DarkArch[] {
  const key = `${+o.hoops}${+o.story}${+o.dark}${+!!o.services}${+!!o.cards}${+!!o.nexus}${+!!o.promos}${+!!o.arts}${+!!o.sports}${+!!o.edges}${+!!o.edgesHighpine}${+!!o.life}${o.stormside ? 's' : ''}${o.home ? 'h' : ''}`;   // lane/city-c8: life   // lane/city-c7: stormside   // `drained` changes no arch (lane/city-c4b: the house's switches do; lane/city-c4a: `arts` does; lane/city-c6: `edges` does)
  const hit = cache.get(key);
  if (hit) return hit;
  const out: DarkArch[] = [];
  if (o.story) for (const a of GATE_ARCHES.filter((g) => !g.lit)) out.push(gateArch(a));
  if (o.dark) {
    const dark = new Set(unbuiltPlaces(o).map((p) => `dark.${p.id}`));
    out.push(...placeSlots(o).filter((a) => dark.has(a.id)));
  }
  cache.set(key, out);
  return out;
}

function gateArch(a: GateArch): DarkArch {
  // the ring stands 3 m in front of the arch, toward the fountain (as the Stonerise gate's)
  const rx = a.x - Math.sin(a.yaw) * 3, rz = a.z + Math.cos(a.yaw) * 3;
  return { id: a.id, name: a.name, district: 'crossroads', kind: 'gate', x: a.x, z: a.z, onWall: false, ring: [rx, rz], note: GATE_NOTES[a.id] ?? GATE_NOTES['xr.gate.side'] };
}

export const darkArchById = (id: string | null | undefined, o: DoorsOn): DarkArch | undefined => (id ? cityDarkArches(o).find((a) => a.id === id) : undefined);

/** The place arches as boxes for the far mesh (the gate arches are C1's own geometry). */
export function darkArchBoxes(arches: readonly DarkArch[]): Building[] {
  return arches.filter((a) => a.kind === 'place').flatMap((a) => doorFrame(a.id, a.x, a.z, 'n', { post: '#6B6E75', lintel: '#5E6168', opening: '#262A32' }, ARCH_W, 3.8));
}
