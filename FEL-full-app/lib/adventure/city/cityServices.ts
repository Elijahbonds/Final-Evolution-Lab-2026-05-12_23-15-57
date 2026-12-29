/**
 * LANTERNSIDE, PHASE C3 — the real services' doors in the city (lane/city-c3; docs/WORLD-LOCATIONS-SPEC.md §6 phase 3 "The real
 * services": façades and door cards first, rooms after; §5.3: "Doors to real pages … may ship as a façade and a door card, with the
 * room behind added later").
 *
 * Each phase-3 place of the city's districts (cityServiceLinks SERVICE_CARDS: Hearth Market's three restaurants, the Bazaar, Shard &
 * Coin, the Ledger House, the Boost Counter and the Pressroom; Dawnline Campus's gym, field, Recovery Room, library, Coach House and
 * office, camp and drill court; the Commons' Fitness Trail; Crossroads Court's Callboard and Inkstand) stands on the slot its dark
 * arch had (cityArches archSlotOf), so turning `city.services` on or off moves nothing else. Where the arch was a dark door, the
 * service is a lit one: its frame in the place's colours, the opening lit, an awning and a lit sign band over it ('door'); an
 * open-air place is a stand: two posts, its board, a roof and a header ('stand'). Drawn by vertex colour into the far city's ONE mesh
 * (cityView.farGeometry), like the doors and arches of C2: no draw, no texture, no file. Not solid (a façade on a wall, half a
 * metre deep at most), so no street changes. Each has a gold ring (an instance of Venice's ring master) and a card that opens its
 * real pages (stage.tsx), and a way back beside it (cityReturn, CityMode.cityArrival).
 *
 * Pure: no Babylon. Every number is a first-cut layout size ([TUNE]), not a tuned feel number.
 */

import { CITY_RING_R } from './cityLayout';
import { cityPieces, type Building, type PieceContent } from './cityBlocks';
import { archSlotOf } from './cityArches';
import { doorFrame, type DoorsOn } from './cityDoors';
import { SERVICE_CARDS, allHouseCards, type ServiceCard } from './cityServiceLinks';
import { houseFixtureSpot } from './cityHouse';   // lane/city-c4b: where the house's promo surfaces stand (no arch of their own)

export interface ServiceDoor extends ServiceCard {
  /** The door's base on the face it stands on (it faces north, −z, as the arch did). */
  x: number;
  z: number;
  onWall: boolean;
  /** The walk-up's centre (the arch's: 2.5 m in front). */
  ring: readonly [x: number, z: number];
  /** Where you stand when you come back (`?spot=<id>`), outside the ring, and the point you face (the door). */
  back: readonly [x: number, z: number];
  face: readonly [x: number, z: number];
}

/** Where the way back may stand, as (across, out) from the door (m), first clear one wins: straight out toward the street's middle,
 *  else (a door down a narrow gap between two buildings) to the side, along the gap. Every one is outside the 4 m ring. */
export const BACK_OUT: ReadonlyArray<readonly [dx: number, dz: number]> = [[0, 9], [0, 8], [0, 7.5], [6, 3.5], [-6, 3.5], [7, 3.5], [-7, 3.5]];

/** Is (x, z) clear of every solid the city builds (buildings and props), with half a metre to spare? Pure: the same data the sim
 *  stands on (cityWorld.citySolids). */
export function clearAt(x: number, z: number, o: DoorsOn, m = 0.6): boolean {   // lane/city-c4a: exported, the arts doors' ways back use it too (lane/city-c4b: `m`, the margin, C3's 0.6 by default)
  const near = m <= CELL_REACH - 0.4 ? solidsNear(cityPieces(o), x, z) : allSolids(cityPieces(o));
  for (const b of near.buildings) if (x > b.minX - m && x < b.maxX + m && z > b.minZ - m && z < b.maxZ + m) return false;
  for (const q of near.props) if (Math.hypot(q.x - x, q.z - z) < m + 0.4) return false;
  return true;
}

// The load of the city asks clearAt some 1,500 times (racks, errands, kickers), and each question used to read every solid of the city: about
// 0.6 s on a computer in the first run of the code, more on a phone (lane/join-16, 2026-12-29). So the solids lie in a grid, each in every cell it reaches
// into with CELL_REACH to spare; the answer is the same (cityServices.test.ts asks both ways).
const CELL_M = 16, CELL_REACH = 2.5;
interface Solids { buildings: PieceContent['buildings'][number][]; props: PieceContent['props'][number][] }
const NO_SOLIDS: Solids = { buildings: [], props: [] }, grids = new WeakMap<readonly PieceContent[], Map<number, Solids>>(), whole = new WeakMap<readonly PieceContent[], Solids>();
const cellOf = (i: number, k: number): number => (i + 4096) * 8192 + (k + 4096);
function allSolids(pieces: readonly PieceContent[]): Solids {
  let w = whole.get(pieces);
  if (!w) whole.set(pieces, (w = { buildings: pieces.flatMap((p) => p.buildings.filter((b) => !b.open)), props: pieces.flatMap((p) => p.props) }));
  return w;
}
function solidsNear(pieces: readonly PieceContent[], x: number, z: number): Solids {
  let grid = grids.get(pieces);
  if (!grid) {
    grids.set(pieces, (grid = new Map()));
    const g = grid, put = (minX: number, maxX: number, minZ: number, maxZ: number, add: (c: Solids) => void): void => {
      for (let i = Math.floor((minX - CELL_REACH) / CELL_M); i <= Math.floor((maxX + CELL_REACH) / CELL_M); i++) for (let k = Math.floor((minZ - CELL_REACH) / CELL_M); k <= Math.floor((maxZ + CELL_REACH) / CELL_M); k++) {
        let c = g.get(cellOf(i, k));
        if (!c) g.set(cellOf(i, k), (c = { buildings: [], props: [] }));
        add(c);
      }
    };
    const all = allSolids(pieces);
    for (const b of all.buildings) put(b.minX, b.maxX, b.minZ, b.maxZ, (c) => c.buildings.push(b));
    for (const q of all.props) put(q.x, q.x, q.z, q.z, (c) => c.props.push(q));
  }
  return grid.get(cellOf(Math.floor(x / CELL_M), Math.floor(z / CELL_M))) ?? NO_SOLIDS;
}

/** lane/city-c4b: the house doors' ways back (C3's, with two nearer straight-out spots first tried after C3's three). */
export const HOUSE_BACK_OUT: ReadonlyArray<readonly [dx: number, dz: number]> = [[0, 9], [0, 8], [0, 7.5], [0, 7], [0, 6.5], [6, 3.5], [-6, 3.5], [7, 3.5], [-7, 3.5]];

const cache = new Map<string, ServiceDoor[]>();

/** The services' doors with these switches (none unless `city.services` is on). lane/city-c4b: and the house's doors and screens,
 *  each under its own switch (`city.cards`, `city.nexus`, `city.promos`), the same machinery. */
export function cityServiceDoors(o: DoorsOn): readonly ServiceDoor[] {
  if (!o.services && !o.cards && !o.nexus && !o.promos) return [];
  const key = `${+o.hoops}${+o.story}${+!!o.services}${+!!o.cards}${+!!o.nexus}${+!!o.promos}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const out: ServiceDoor[] = [];
  // lane/city-c4b: the house's cards, after C3's (on their arches' slots; the promo surfaces where cityHouse places them)
  const house = allHouseCards().filter((c) => o[c.knob]);
  for (const c of [...(o.services ? SERVICE_CARDS : []), ...house]) {
    const fix = house.includes(c as never) ? houseFixtureSpot(c.id, o) : undefined;
    if (fix) { out.push({ ...c, x: fix.x, z: fix.z, onWall: false, ring: fix.ring, back: fix.back, face: fix.face }); continue; }
    const slot = archSlotOf(c.id, o);
    if (!slot) continue;   // cityServices.test.ts holds that every service has its slot
    const ring = slot.ring;
    // lane/city-c4b: a house door's way back keeps 1.5 m off every wall (one in a 10 m alley stood 0.75 m off the far wall, which the
    // walk test could not reach); C3's doors keep their own rule and spots
    const isHouse = house.includes(c as never);
    const [dx, dz] = (isHouse ? HOUSE_BACK_OUT : BACK_OUT).find(([a, b]) => clearAt(slot.x + a, slot.z - b, o, isHouse ? 1.5 : 0.6)) ?? [0, CITY_RING_R + 2];
    out.push({ ...c, x: slot.x, z: slot.z, onWall: slot.onWall, ring, back: [slot.x + dx, slot.z - dz], face: [slot.x, slot.z] });
  }
  cache.set(key, out);
  return out;
}

export const serviceDoorById = (id: string | null | undefined, o: DoorsOn): ServiceDoor | undefined => (id ? cityServiceDoors(o).find((d) => d.id === id) : undefined);

const box = (id: string, x0: number, x1: number, z0: number, z1: number, y0: number, h: number, wall: string, roof = wall): Building =>
  ({ id, minX: x0, maxX: x1, minZ: Math.min(z0, z1), maxZ: Math.max(z0, z1), y0, h, wall, roof, windows: false, open: true });

/** The façades as boxes for the far mesh: a lit door with an awning and a sign band (6 boxes), or a stand (5). */
export function serviceDoorBoxes(doors: readonly ServiceDoor[]): Building[] {
  const out: Building[] = [];
  for (const d of doors) {
    const { frame, awning, lit } = d.colors, x = d.x, z = d.z, id = `svc.${d.id}`;
    if (d.look === 'door') {
      out.push(...doorFrame(id, x, z, 'n', { post: frame, lintel: frame, opening: lit }, 3, 3.8));
      out.push(box(`${id}.awning`, x - 2.6, x + 2.6, z - 1.7, z - 0.05, 4.35, 4.55, awning));      // the awning over the door
      out.push(box(`${id}.sign`, x - 2.2, x + 2.2, z - 0.2, z - 0.02, 4.7, 5.6, lit, frame));       // the lit sign band above it
    } else if (d.look === 'stand') {
      for (const s of [-1, 1]) out.push(box(`${id}.post${s}`, x + s * 1.9 - 0.12, x + s * 1.9 + 0.12, z - 0.9, z - 0.66, 0, 3.4, frame));
      out.push(box(`${id}.board`, x - 1.8, x + 1.8, z - 0.82, z - 0.74, 0.9, 3.0, lit, frame));      // the board (cork, covers, a map)
      out.push(box(`${id}.roof`, x - 2.3, x + 2.3, z - 1.5, z - 0.2, 3.4, 3.6, awning));            // a little roof over it
      out.push(box(`${id}.header`, x - 2.1, x + 2.1, z - 0.86, z - 0.7, 3.08, 3.36, awning, frame));  // the name strip (not 3.05: courtDims.hu.test.ts keeps rim-height literals out)
    } else out.push(...houseBoxes(d));   // lane/city-c4b
  }
  return out;
}

/** lane/city-c4b: the house's looks. A door that opens soon is a door frame in its own colours round a dark opening (the same four
 *  boxes as the dark arch it replaces: no triangle added); a stop panel and the Show Board one slab; a billboard a post and its
 *  board; the Tall Screen nothing (its tower is the screen). Each slab faces its ring. */
function houseBoxes(d: ServiceDoor): Building[] {
  const { frame, awning, lit } = d.colors, x = d.x, z = d.z, id = `svc.${d.id}`;
  if (d.look === 'soon') return doorFrame(id, x, z, 'n', { post: frame, lintel: awning, opening: lit }, 3, 3.8);
  const nx = d.ring[0] - x, nz = d.ring[1] - z, alongX = Math.abs(nz) >= Math.abs(nx);   // the slab spans across its normal
  const slab = (sid: string, half: number, y0: number, y1: number, col: string, deep = 0.08): Building => (alongX
    ? box(sid, x - half, x + half, z - deep, z + deep, y0, y1, col, frame)
    : box(sid, x - deep, x + deep, z - half, z + half, y0, y1, col, frame));
  switch (d.look) {
    case 'panel': return [slab(`${id}.panel`, 0.8, 0.3, 2.5, lit)];
    case 'board': return [slab(`${id}.board`, 1.3, 0.4, 2.7, lit)];
    case 'billboard': return [box(`${id}.pole`, x - 0.16, x + 0.16, z - 0.16, z + 0.16, 0, 4.2, frame), slab(`${id}.face`, 2.6, 4.2, 7.0, lit, 0.12)];
    default: return [];   // 'screen'
  }
}
