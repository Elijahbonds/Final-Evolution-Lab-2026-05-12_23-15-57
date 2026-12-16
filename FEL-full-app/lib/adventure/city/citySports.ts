/**
 * LANTERNSIDE, PHASE 5 — sports grounds and the fighting quarter: where they stand, what is drawn, their rooms (lane/city-c5;
 * docs/WORLD-LOCATIONS-SPEC.md §6 phase 5, §5.3; the cards are citySportsLinks.ts).
 *
 *   far      Floodlight Hill's five, Cedar Steps' five and the Pitch-and-Putt take the slots their dark arches had
 *            (cityArches.archSlotOf), as C3's services and C4a's arts did, so switching `city.sports` moves nothing else. Each is
 *            drawn in the far city's ONE mesh as the arch's own four boxes re-coloured (its posts, lintel and lit opening; a gate is
 *            wider, a torii red): the dark arch leaves the far mesh as the door joins it, so the far mesh does not grow by one
 *            triangle (coordinator 2026-12-16: the shared far mesh is at 4,492 of its 4,500-triangle cap with every phase-4 switch
 *            on; that cap is never raised).
 *   near     everything else — Venice's ten V4 spots on the seam street (a board on two posts under a little roof, and the
 *            sport's own prop: a ramp, goalposts, a net, a rack...) and each venue's extras (a sign band, a floodlight mast, the
 *            dojo's roof and lanterns, a court's paint and net, the tee's flag) — is drawn by citySportsView.ts into ONE small
 *            mesh of its own, built only from the places on the pieces the phone's near rings hold (C3's near-only rule, per
 *            piece) and hidden in Venice's park on a phone (the quiet rule). No texture, no file. Not solid (C3's rule).
 *   rings    a sports ring shows only while it is the nearest sports ring within SPORTS_RING_SHOW_M (the seam street has ten in a
 *            row beside Venice's frame, already close to the `city` row): one ring at most, ever.
 *   drained  a place with a story gate (`unlock`) is drawn drained — its opening dark, its lintel grey, its lamps off — under
 *            env-restore's life level (`world.lifeOn`, shipped 0) while its flag is unset; its door still opens (pick 3).
 *   rooms    the five places the spec calls interiors (Triumph Arena, the Hall of Banners, Cedar Dojo, the Ring Hall, the Neon Cage)
 *            get a room from the shared interior kit (interior/roomKit, lane/city-c4a), re-dressed. Behind `city.sportsRooms`.
 *
 * Pure: no Babylon. Every number is a first-cut layout size ([TUNE]), not a tuned feel number.
 */

import type { Building, Patch } from './cityBlocks';
import { archSlotOf } from './cityArches';
import { doorFrame, type DoorsOn } from './cityDoors';
import { BACK_OUT, clearAt } from './cityServices';
import { CITY_MIN_X, CITY_MIN_Z, CITY_RING_R, PIECE_M } from './cityLayout';
import { SPORTS_CARDS, sportsCardById, type SportsCard } from './citySportsLinks';
import { shade, type RoomSpec } from './interior/roomKit';
import type { RoomDoor } from './interior/cityRooms';

export interface SportsDoor extends SportsCard {
  /** The façade's base: an arch slot (its face looks north, −z), or a Venice spot's board on the seam street. */
  x: number;
  z: number;
  onWall: boolean;
  /** A Venice spot: which side of the seam street it stands on (+1: the north side, looking south; −1: the south side). */
  side: 1 | -1 | 0;
  ring: readonly [x: number, z: number];
  back: readonly [x: number, z: number];
  face: readonly [x: number, z: number];
  /** Drawn drained now (world.lifeOn on, its story flag unset). */
  isDrained: boolean;
}

/** A sports ring shows only while it is the nearest one within this many metres (citySportsView). Its own way back is 7 m off. [TUNE] */
export const SPORTS_RING_SHOW_M = 12;

/** Venice's ten on the seam street (cityLayout SEAM: x 46–160, z −32…−8), clear of C4a's stage (x 68–82), screen (110–127) and
 *  arcade (92–104): the north side's boards face south from z −32, the south side's face north from z −8. [TUNE] */
export const VENICE_SPORTS: Readonly<Record<string, { x: number; side: 1 | -1 }>> = {
  'ven.skate': { x: 52, side: 1 }, 'ven.bowl': { x: 61, side: 1 }, 'ven.ring': { x: 88, side: 1 }, 'ven.weights': { x: 97, side: 1 },
  'ven.sandlot': { x: 137, side: 1 }, 'ven.bikepath': { x: 147, side: 1 },
  'ven.nets': { x: 56, side: -1 }, 'ven.pitch': { x: 66, side: -1 }, 'ven.paddle': { x: 76, side: -1 }, 'ven.break': { x: 120, side: -1 },
};
const SEAM_N = -32, SEAM_S = -8;

const cache = new Map<string, SportsDoor[]>();

/** The sports doors with these switches (none unless `city.sports` is on). */
export function citySportsDoors(o: DoorsOn): readonly SportsDoor[] {
  if (!o.sports) return [];
  const drained = new Set(o.sportsDrained ?? []);
  const key = `${+o.hoops}${+o.story}|${[...drained].sort().join(',')}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const out: SportsDoor[] = [];
  for (const c of SPORTS_CARDS) {
    const isDrained = !!c.unlock && drained.has(c.id);
    const v = VENICE_SPORTS[c.id];
    if (v) {
      const f = v.side === 1 ? SEAM_N : SEAM_S, s = v.side;   // s: +1 the street is south of the board (+z)
      out.push({ ...c, x: v.x, z: f, onWall: false, side: s, ring: [v.x, f + s * 4], back: [v.x, f + s * 11], face: [v.x, f - s * 1], isDrained });
      continue;
    }
    const slot = archSlotOf(c.id, o);
    if (!slot) continue;   // citySports.test.ts holds that every non-Venice place has its slot
    const [dx, dz] = BACK_OUT.find(([a, b]) => clearAt(slot.x + a, slot.z - b, o)) ?? [0, CITY_RING_R + 2];
    out.push({ ...c, x: slot.x, z: slot.z, onWall: slot.onWall, side: 0, ring: slot.ring, back: [slot.x + dx, slot.z - dz], face: [slot.x, slot.z], isDrained });
  }
  cache.set(key, out);
  return out;
}

export const sportsDoorById = (id: string | null | undefined, o: DoorsOn): SportsDoor | undefined => (id ? citySportsDoors(o).find((d) => d.id === id) : undefined);

/** The places drawn drained: under the life switch, those whose story flag is unset (`unset(flag)`: env-restore's lifeFromFlags < 1). */
export function sportsDrained(lifeOn: boolean, unset: (flag: string) => boolean): string[] {
  if (!lifeOn) return [];
  return SPORTS_CARDS.filter((c) => !!c.unlock && unset(c.unlock)).map((c) => c.id);
}

/** The piece a place stands on (the near rings' unit). */
export const sportsPieceOf = (d: Pick<SportsDoor, 'x' | 'z' | 'side'>): [k: number, r: number] =>
  [Math.floor((d.x - CITY_MIN_X) / PIECE_M), Math.floor((d.z + (d.side ? d.side * 4 : 0) - CITY_MIN_Z) / PIECE_M)];

const box = (id: string, x0: number, x1: number, z0: number, z1: number, y0: number, h: number, wall: string, roof = wall): Building =>
  ({ id, minX: Math.min(x0, x1), maxX: Math.max(x0, x1), minZ: Math.min(z0, z1), maxZ: Math.max(z0, z1), y0, h, wall, roof, windows: false, open: true });

/** Each look's door in the far mesh: its width and height (m), and its posts' colour if not the card's frame. [TUNE] */
const DOOR_SIZE: Readonly<Record<string, { w: number; h: number; post?: string; lintel?: string }>> = {
  gate: { w: 4.4, h: 4.6 }, door: { w: 3, h: 3.8 }, dojo: { w: 3, h: 3.6 }, house: { w: 3, h: 3.6 }, stair: { w: 2.6, h: 3.2 },
  torii: { w: 3.6, h: 4.2, post: '#B8322A', lintel: '#2A2426' }, court: { w: 3.4, h: 3.6 }, tee: { w: 3, h: 3.4 },
};

/** The far mesh's share: each non-Venice place as its dark arch's four boxes, re-coloured (and the same count: the far mesh does not
 *  grow). Venice's spots draw nothing here. */
export function sportsDoorBoxes(doors: readonly SportsDoor[]): Building[] {
  const out: Building[] = [];
  for (const d of doors) {
    if (d.side) continue;
    const s = DOOR_SIZE[d.look] ?? DOOR_SIZE.door;
    const { frame, awning, lit } = d.colors;
    const lintel = d.isDrained ? '#4A4F5C' : s.lintel ?? awning, glow = d.isDrained ? '#2E2A26' : lit;
    out.push(...doorFrame(`sports.${d.id}`, d.x, d.z, 'n', { post: s.post ?? frame, lintel, opening: glow }, s.w, s.h));
  }
  return out;
}

export interface SportsNear { boxes: Building[]; patches: Patch[] }

/** The near mesh's share for one place: a Venice spot's whole stand and prop, or a venue's extras round its far-mesh door. */
export function sportsNearOf(d: SportsDoor): SportsNear {
  const boxes: Building[] = [], patches: Patch[] = [];
  const { frame, awning, lit } = d.colors, id = `sportsn.${d.id}`;
  const glow = d.isDrained ? '#2E2A26' : lit, band = d.isDrained ? '#4A4F5C' : awning;
  if (d.side) {
    // a Venice spot: `at(dx, dd)` is dx along the street and dd metres back from the street (away from it)
    const s = d.side, x = d.x, f = d.z;
    const zb = (dd: number) => f - s * dd;
    const B = (n: string, x0: number, x1: number, d0: number, d1: number, y0: number, h: number, c: string, r = c) => boxes.push(box(`${id}.${n}`, x + x0, x + x1, zb(d0), zb(d1), y0, h, c, r));
    for (const k of [-1, 1]) B(`post${k}`, k * 1.9 - 0.12, k * 1.9 + 0.12, 0.3, 0.55, 0, 3.2, frame);
    B('board', -1.8, 1.8, 0.4, 0.48, 1.0, 2.8, glow, frame);
    B('roof', -2.3, 2.3, 0, 1.2, 3.2, 3.4, band);
    const P = frame, L = glow;
    switch (d.prop) {
      case 'ramp': B('deck', -2.2, 2.2, 2, 4.6, 0, 1.2, shade(P, 0.15)); B('coping', -2.2, 2.2, 1.9, 2.1, 1.2, 1.3, L); break;
      case 'board': B('board1', -0.35, 0.35, 1.6, 1.75, 0, 2.6, L, P); B('board2', 0.8, 1.4, 1.7, 1.85, 0, 2.3, band, P); break;
      case 'net': for (const k of [-1, 1]) B(`pole${k}`, k * 3 - 0.06, k * 3 + 0.06, 2.4, 2.52, 0, 2.5, P); B('net', -3, 3, 2.44, 2.48, 1.5, 2.4, L); break;
      case 'goalposts': for (const k of [-1, 1]) B(`up${k}`, k * 1.5 - 0.07, k * 1.5 + 0.07, 2.4, 2.54, 0, 4.6, L); B('bar', -1.5, 1.5, 2.4, 2.54, 1.6, 1.75, L); break;
      case 'goal': for (const k of [-1, 1]) B(`post${k}g`, k * 2.4 - 0.07, k * 2.4 + 0.07, 2.4, 2.54, 0, 2.2, L); B('bar', -2.4, 2.4, 2.4, 2.54, 2.05, 2.2, L); break;
      case 'paddle': for (const k of [-1, 1]) B(`pole${k}`, k * 2.6 - 0.05, k * 2.6 + 0.05, 2.4, 2.5, 0, 1.0, P); B('net', -2.6, 2.6, 2.43, 2.47, 0.45, 0.92, L); break;
      case 'startline': for (const k of [-1, 1]) B(`post${k}s`, k * 2.2 - 0.08, k * 2.2 + 0.08, 2.4, 2.56, 0, 3.0, P); B('banner', -2.2, 2.2, 2.44, 2.52, 2.3, 3.0, L); break;
      case 'ring': B('mat', -2.2, 2.2, 1.6, 5.8, 0, 0.5, shade(P, 0.1), L); for (const k of [-1, 1]) B(`corner${k}`, k * 2.2 - 0.08, k * 2.2 + 0.08, 1.6, 1.76, 0, 1.6, band); B('rope', -2.2, 2.2, 1.64, 1.72, 1.3, 1.38, L); break;
      case 'rack': for (const k of [-1, 1]) B(`up${k}`, k * 1 - 0.06, k * 1 + 0.06, 2.2, 2.34, 0, 1.8, P); B('bar', -1.5, 1.5, 2.22, 2.32, 1.4, 1.5, L); break;
      case 'backstop': for (const k of [-1, 1]) B(`post${k}b`, k * 2.5 - 0.08, k * 2.5 + 0.08, 2.4, 2.56, 0, 3.6, P); B('fence', -2.5, 2.5, 2.46, 2.5, 0.3, 3.6, shade(P, -0.25)); break;
    }
    return { boxes, patches };
  }
  // a venue's extras round its far-mesh door (the door faces north; `behind` is +z, onto its own lot; an arch on a wall has none)
  const s = DOOR_SIZE[d.look] ?? DOOR_SIZE.door, x = d.x, z = d.z, hw = s.w / 2;
  const B = (n: string, x0: number, x1: number, z0: number, z1: number, y0: number, h: number, c: string, r = c) => boxes.push(box(`${id}.${n}`, x + x0, x + x1, z + z0, z + z1, y0, h, c, r));
  switch (d.look) {
    case 'gate':   // a sign band over the gate; a floodlight mast beside it (the stadium and the ballpark)
      B('sign', -hw - 0.6, hw + 0.6, -0.35, 0.35, s.h + 0.6, s.h + 1.5, band, frame);
      if (d.id !== 'fh.arena') { B('mast', hw + 2.2, hw + 2.5, 1.6, 1.9, 0, 12, '#5A5F66'); B('lamps', hw + 1.4, hw + 3.3, 1.5, 2.0, 12, 13, glow, frame); }
      break;
    case 'door':   // the Hall of Banners: a banner each side of its door
      B('banner1', -hw - 1.4, -hw - 0.6, -0.12, -0.04, 1.2, 3.8, band); B('banner2', hw + 0.6, hw + 1.4, -0.12, -0.04, 1.2, 3.8, glow);
      break;
    case 'dojo':   // a deep shrine roof over the door, a lantern each side
      B('roof', -3.2, 3.2, -1.6, 0.4, s.h + 0.5, s.h + 0.85, '#2A2426', band);
      for (const k of [-1, 1]) B(`lantern${k}`, k * 2.4 - 0.25, k * 2.4 + 0.25, -0.85, -0.35, 1.5, 2.3, glow, '#2A2426');
      break;
    case 'house':   // the Ring Hall: its sign band
      B('sign', -hw - 0.8, hw + 0.8, -0.3, 0.3, s.h + 0.6, s.h + 1.4, band, frame);
      break;
    case 'stair':   // the Neon Cage: a neon band over the stair head and a run of cage fence beside it
      B('neon', -hw - 0.3, hw + 0.3, -0.42, -0.3, s.h + 0.6, s.h + 0.85, glow);
      B('fence', hw + 0.9, hw + 3.4, -0.05, 0.05, 0, 2.4, '#3A3F48');
      break;
    case 'torii':   // the Tournament Yard: the top beam and the tie beam, a gravel ring behind
      B('kasagi', -hw - 1.1, hw + 1.1, -0.35, 0.35, s.h + 0.7, s.h + 1.05, '#2A2426', s.post);
      B('nuki', -hw - 0.5, hw + 0.5, -0.18, 0.18, s.h - 1.0, s.h - 0.7, s.post ?? frame);
      if (!d.onWall) patches.push({ minX: x - 4, maxX: x + 4, minZ: z + 1.2, maxZ: z + 7.2, color: '#B9B2A2', y: 0.02 });
      break;
    case 'court':   // the court's header, its paint behind the gate and its net
      B('header', -hw - 0.5, hw + 0.5, -0.3, 0.3, s.h + 0.5, s.h + 1.2, band, frame);
      if (!d.onWall) {
        patches.push({ minX: x - 5, maxX: x + 5, minZ: z + 1.2, maxZ: z + 15.2, color: d.id === 'fh.clay' ? '#B5573A' : '#3E7A52', y: 0.02 });
        B('net', -5, 5, 8.16, 8.24, 0.4, 1.0, '#E8E4EC');
      }
      break;
    case 'tee':   // the first tee: the hole's board, the flag on its pole
      B('board', -hw - 1.3, -hw - 0.5, -0.6, -0.5, 0.9, 2.1, glow, frame);
      B('pole', hw + 1.6, hw + 1.66, -1.0, -0.94, 0, 2.6, '#E8E4EC'); B('flag', hw + 1.66, hw + 2.46, -1.0, -0.94, 2.0, 2.5, band);
      break;
  }
  return { boxes, patches };
}

// ── the rooms (the shared interior kit, re-dressed) ──────────────────────────────────────────────────────────────────────

const W = 16, D = 14;
const DESK: readonly [number, number] = [0, -2.4];
const lights = (c?: string) => [-5, 0, 5].map((x) => ({ kind: 'light' as const, x, z: -1, color: c }));

export const SPORTS_ROOMS: Readonly<Record<string, RoomSpec>> = {
  'fh.arena': {   // Triumph Arena's floor: a court in the middle, seats down both sides, the scoreboard
    id: 'fh.arena', w: W, d: D, desk: DESK,
    palette: { floor: '#7A5A3A', wall: '#2A2E3A', trim: '#1E2028', accent: '#E0453A', lit: '#FFE6A8' },
    items: [
      { kind: 'screen', x: 0, z: -6.9, w: 6, color: '#F2C14E' }, { kind: 'counter', x: 0, z: -4.8, w: 3 },
      { kind: 'rug', x: 0, z: 0.4, w: 8, d: 5, color: '#B5803E' },
      { kind: 'seats', x: -6.6, z: -2, w: 4, turn: 1 }, { kind: 'seats', x: 6.6, z: -2, w: 4, turn: 3 },
      { kind: 'seats', x: -6.6, z: 2, w: 4, turn: 1 }, { kind: 'seats', x: 6.6, z: 2, w: 4, turn: 3 }, ...lights('#FFF1C2'),
    ],
  },
  'fh.banners': {   // the Hall of Banners: banners on the walls, the trophy shelves, the ladder board
    id: 'fh.banners', w: W, d: D, desk: DESK,
    palette: { floor: '#5A4636', wall: '#3A2E3A', trim: '#2A2026', accent: '#C9A227', lit: '#FFE6A8' },
    items: [
      { kind: 'board', x: 0, z: -6.95, w: 6, color: '#C9A227' }, { kind: 'counter', x: 0, z: -4.8, w: 2.4 },
      { kind: 'board', x: -7.9, z: -3, w: 3, turn: 1, color: '#8A1F2E' }, { kind: 'board', x: 7.9, z: -3, w: 3, turn: 3, color: '#2E5A8A' },
      { kind: 'shelf', x: -7.65, z: 1.5, turn: 1, color: '#E8C26A' }, { kind: 'shelf', x: 7.65, z: 1.5, turn: 3, color: '#E8C26A' },
      { kind: 'rug', x: 0, z: -0.5, w: 4, d: 6, color: '#8A1F2E' }, ...lights(),
    ],
  },
  'cs.dojo': {   // Cedar Dojo: the mat, the scroll, the weapons rack, a bench and a pine
    id: 'cs.dojo', w: W, d: D, desk: DESK,
    palette: { floor: '#B89A6A', wall: '#E8E0D0', trim: '#3A2E28', accent: '#B8322A', lit: '#FFF1D0' },
    items: [
      { kind: 'board', x: 0, z: -6.95, w: 3, color: '#F4EEE0' }, { kind: 'table', x: 0, z: -5, w: 2 },
      { kind: 'rug', x: 0, z: 0.2, w: 9, d: 6, color: '#C8B88A' },
      { kind: 'rack', x: -7.4, z: -2, w: 3, turn: 1 }, { kind: 'bench', x: 7.3, z: -1, w: 3, d: 0.8, turn: 3 },
      { kind: 'plant', x: -6.8, z: 4 }, { kind: 'plant', x: 6.8, z: 4 }, ...lights('#FFE2B0'),
    ],
  },
  'cs.ringhall': {   // the Ring Hall: the ring, its seats, the fight card
    id: 'cs.ringhall', w: W, d: D, desk: DESK,
    palette: { floor: '#2A2A2E', wall: '#1E1E24', trim: '#3A3A44', accent: '#E0453A', lit: '#FFE6A8' },
    items: [
      { kind: 'stage', x: 0, z: -5.1, w: 7, d: 3.2, color: '#3A5A8A' }, { kind: 'board', x: -7.9, z: -3, w: 3, turn: 1, color: '#E0453A' },
      { kind: 'seats', x: -4.8, z: 1.2, w: 4.6 }, { kind: 'seats', x: 4.8, z: 1.2, w: 4.6 },
      { kind: 'speaker', x: 6.8, z: -5.8 }, { kind: 'locker', x: 7.65, z: -1.5, turn: 3 },
      { kind: 'light', x: -2.5, z: -5 }, { kind: 'light', x: 2.5, z: -5 }, { kind: 'light', x: 0, z: -1 },
    ],
  },
  'cs.cage': {   // the Neon Cage: the cage floor under neon, the lockers, a bench
    id: 'cs.cage', w: W, d: D, desk: DESK,
    palette: { floor: '#24262B', wall: '#16141E', trim: '#2A2A34', accent: '#3FE0D0', lit: '#7FFFE8' },
    items: [
      { kind: 'stage', x: 0, z: -5.1, w: 7, d: 3.2, color: '#3A3F48' }, { kind: 'screen', x: 0, z: -6.9, w: 5, color: '#D0478F' },
      { kind: 'locker', x: -7.65, z: -2, turn: 1 }, { kind: 'locker', x: -7.65, z: 1.5, turn: 1 },
      { kind: 'bench', x: 7.3, z: 0, w: 3, d: 0.8, turn: 3 }, { kind: 'speaker', x: 6.8, z: -5.8 }, ...lights('#8AF0FF'),
    ],
  },
};

/** The sports rooms as the controller takes them (cityRooms.RoomDoor), with these switches. */
export function sportsRoomDoors(o: DoorsOn): RoomDoor[] {
  return citySportsDoors(o).filter((d) => d.room && SPORTS_ROOMS[d.id]).map((d) => ({ id: d.id, name: d.name, district: d.district, spec: SPORTS_ROOMS[d.id], back: d.back, face: d.face }));
}

/** A card's room, by the place's id. */
export const sportsRoomOf = (id: string | null | undefined): RoomSpec | undefined => (sportsCardById(id)?.room ? SPORTS_ROOMS[id!] : undefined);
