/**
 * LANTERNSIDE, PHASE C4 PART A — the arts and the party: where they stand, what is drawn, their rooms (lane/city-c4a;
 * docs/WORLD-LOCATIONS-SPEC.md §6 phase 4, §5.3; the cards are cityArtsLinks.ts).
 *
 *   façades  Soundcheck Row's eight and the Commons' three take the slots their dark arches had (cityArches.archSlotOf), as C3's
 *            services did, so switching `city.arts` moves nothing else. A door in a building's face is a lit door (its frame, a
 *            coloured lintel, the opening lit: the arch's own four boxes, re-coloured, so the far mesh does not grow); the lawn is a
 *            stand, the bandshell a shell with its screen, the clubhouse a low house behind its door. Venice's three (the stage, the
 *            screen, the arcade) stand on the seam street out of Venice's park, at Venice's own spots' x (layout.ts stage.cypher,
 *            screen.night, arcade.cabinets): Venice's code is not touched and draws nothing there. All drawn by vertex colour into
 *            the far city's ONE mesh (cityView.farGeometry): no draw, no texture, no file. Not solid (C3's rule): a façade on a wall.
 *   drained  a place with a story gate (`unlock`) is drawn drained — its opening dark, its lintel grey — under env-restore's life level
 *            (`world.lifeOn`, shipped 0) while its flag is unset; its door still opens (pick 3). artsDrained reads it (cityLife).
 *   rooms    the nine places the spec calls interiors get a room from the shared interior kit (interior/roomKit), each re-dressed:
 *            the studio's desk and booth, the dance floor's mirror, the theatre's stage, the cinema's screen, the record crates, the
 *            loft's benches, the barber's chairs, the arcade's cabinets, the clubhouse's lockers. Behind `city.artsRooms`.
 *
 * Pure: no Babylon. Every number is a first-cut layout size ([TUNE]), not a tuned feel number.
 */

import type { Building } from './cityBlocks';
import { archSlotOf } from './cityArches';
import { doorFrame, type DoorsOn } from './cityDoors';
import { BACK_OUT, clearAt } from './cityServices';
import { CITY_RING_R } from './cityLayout';
import { ARTS_CARDS, artsCardById, type ArtsCard } from './cityArtsLinks';
import { shade, type RoomSpec } from './interior/roomKit';
import type { RoomDoor } from './interior/cityRooms';

export interface ArtsDoor extends ArtsCard {
  /** The façade's base (its face looks north, −z). */
  x: number;
  z: number;
  onWall: boolean;
  ring: readonly [x: number, z: number];
  back: readonly [x: number, z: number];
  face: readonly [x: number, z: number];
  /** Drawn drained now (world.lifeOn on, its story flag unset). */
  isDrained: boolean;
}

/** An arts door's gold ring shows only within this many metres of the player (cityView closeRings). Its lit façade is the sign from
 *  further off; eight rings on one street, all shown, measured +5 active meshes sideways on Soundcheck Row. [TUNE] */
export const ARTS_RING_SHOW_M = 24;

/** Venice's three on the seam street (cityLayout SEAM: x 46–160, z −32…−8): the stage and the screen on its north side (their faces
 *  at z −32), the arcade on its south side (its face at z −8, looking north across the street). [TUNE] */
export const VENICE_ARTS: Readonly<Record<string, { x: number; z: number; ring: readonly [number, number]; back: readonly [number, number]; face: readonly [number, number] }>> = {
  'ven.stage': { x: 74, z: -32, ring: [74, -27], back: [74, -19.5], face: [74, -36] },
  'ven.screen': { x: 118, z: -32, ring: [118, -27], back: [118, -19.5], face: [118, -38] },
  'ven.arcade': { x: 98, z: -8, ring: [98, -13], back: [98, -20.5], face: [98, -4] },
};

const cache = new Map<string, ArtsDoor[]>();

/** The arts' doors with these switches (none unless `city.arts` is on). */
export function cityArtsDoors(o: DoorsOn): readonly ArtsDoor[] {
  if (!o.arts) return [];
  const drained = new Set(o.artsDrained ?? []);
  const key = `${+o.hoops}${+o.story}|${[...drained].sort().join(',')}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const out: ArtsDoor[] = [];
  for (const c of ARTS_CARDS) {
    const isDrained = !!c.unlock && drained.has(c.id);
    const v = VENICE_ARTS[c.id];
    if (v) { out.push({ ...c, x: v.x, z: v.z, onWall: false, ring: v.ring, back: v.back, face: v.face, isDrained }); continue; }
    const slot = archSlotOf(c.id, o);
    if (!slot) continue;   // cityArts.test.ts holds that every arts place has its slot
    const [dx, dz] = BACK_OUT.find(([a, b]) => clearAt(slot.x + a, slot.z - b, o)) ?? [0, CITY_RING_R + 2];
    out.push({ ...c, x: slot.x, z: slot.z, onWall: slot.onWall, ring: slot.ring, back: [slot.x + dx, slot.z - dz], face: [slot.x, slot.z], isDrained });
  }
  cache.set(key, out);
  return out;
}

export const artsDoorById = (id: string | null | undefined, o: DoorsOn): ArtsDoor | undefined => (id ? cityArtsDoors(o).find((d) => d.id === id) : undefined);

/** The places drawn drained: under the life switch, those whose story flag is unset (`unset(flag)`: env-restore's lifeFromFlags < 1). */
export function artsDrained(lifeOn: boolean, unset: (flag: string) => boolean): string[] {
  if (!lifeOn) return [];
  return ARTS_CARDS.filter((c) => !!c.unlock && unset(c.unlock)).map((c) => c.id);
}

const box = (id: string, x0: number, x1: number, z0: number, z1: number, y0: number, h: number, wall: string, roof = wall): Building =>
  ({ id, minX: Math.min(x0, x1), maxX: Math.max(x0, x1), minZ: Math.min(z0, z1), maxZ: Math.max(z0, z1), y0, h, wall, roof, windows: false, open: true });

/** The arts' façades as boxes for the far mesh. A door is the arch's four boxes re-coloured; the others as their looks draw them. */
export function artsDoorBoxes(doors: readonly ArtsDoor[]): Building[] {
  const out: Building[] = [];
  for (const d of doors) {
    const { frame, awning, lit } = d.colors, x = d.x, z = d.z, id = `arts.${d.id}`;
    const lintel = d.isDrained ? '#4A4F5C' : awning, glow = d.isDrained ? '#2E2A26' : lit;
    switch (d.look) {
      case 'door':
        out.push(...doorFrame(id, x, z, 'n', { post: frame, lintel, opening: glow }, 3, 3.8));
        break;
      case 'house':   // a low wooden house behind its door (the door on its north face)
        out.push(box(`${id}.body`, x - 4, x + 4, z + 0.6, z + 6.6, 0, 3.4, frame, shade(frame, -0.2)));
        out.push(...doorFrame(id, x, z + 0.6, 'n', { post: shade(frame, 0.2), lintel, opening: glow }, 2.4, 2.8));
        break;
      case 'stand':   // two posts, the board, a roof
        for (const s of [-1, 1]) out.push(box(`${id}.post${s}`, x + s * 1.9 - 0.12, x + s * 1.9 + 0.12, z - 0.9, z - 0.66, 0, 3.4, frame));
        out.push(box(`${id}.board`, x - 1.8, x + 1.8, z - 0.82, z - 0.74, 0.9, 3.0, glow, frame));
        out.push(box(`${id}.roof`, x - 2.3, x + 2.3, z - 1.5, z - 0.2, 3.4, 3.6, lintel));
        break;
      case 'shell':   // the bandshell: its back wall, a low deck, the roof, the screen inside it
        out.push(box(`${id}.back`, x - 4.5, x + 4.5, z + 3, z + 3.6, 0, 5.4, frame));
        out.push(box(`${id}.deck`, x - 4.5, x + 4.5, z + 0.6, z + 3, 0, 0.4, shade(frame, -0.25)));
        out.push(box(`${id}.roof`, x - 5, x + 5, z + 0.2, z + 3.6, 5.4, 5.8, lintel, frame));
        out.push(box(`${id}.screen`, x - 3, x + 3, z + 2.9, z + 3, 1.6, 4.4, glow));
        break;
      case 'stage':   // Venice's stage: a deck, its back wall, a roof, a speaker stack
        out.push(box(`${id}.deck`, x - 6, x + 6, z - 6, z, 0, 0.6, shade(frame, -0.1)));
        out.push(box(`${id}.back`, x - 6, x + 6, z - 8, z - 6, 0, 5.5, lintel));
        out.push(box(`${id}.roof`, x - 6.6, x + 6.6, z - 8, z - 2, 5.5, 5.8, frame));
        out.push(box(`${id}.speakers`, x + 6.4, x + 7.8, z - 1.6, z - 0.2, 0, 2.4, '#24262B'));
        break;
      case 'screen':   // Venice's outdoor screen: two posts and the panel, facing the street
        for (const s of [-1, 1]) out.push(box(`${id}.post${s}`, x + s * 8.2 - 0.2, x + s * 8.2 + 0.2, z - 4.4, z - 4, 0, 8.8, frame));
        out.push(box(`${id}.panel`, x - 8, x + 8, z - 4.3, z - 4.1, 2.6, 8.6, glow, frame));
        break;
      case 'kiosk':   // Venice's arcade: its body, the lit doorway, the sign band (its face at z, looking north)
        out.push(box(`${id}.body`, x - 6, x + 6, z, z + 7, 0, 5, frame, shade(frame, -0.2)));
        out.push(box(`${id}.opening`, x - 1.5, x + 1.5, z - 0.12, z, 0, 3.2, glow));
        out.push(box(`${id}.sign`, x - 5, x + 5, z - 0.16, z, 3.6, 4.6, lintel));
        break;
    }
  }
  return out;
}

// ── the rooms (the shared interior kit, re-dressed) ──────────────────────────────────────────────────────────────────────

const W = 16, D = 14;
/** The desk ring every arts room has, in front of its counter (or stage, or screen). */
const DESK: readonly [number, number] = [0, -2.4];
const lights = (c?: string) => [-5, 0, 5].map((x) => ({ kind: 'light' as const, x, z: -1, color: c }));

export const ARTS_ROOMS: Readonly<Record<string, RoomSpec>> = {
  'sr.studio': {
    id: 'sr.studio', w: W, d: D, desk: DESK,
    palette: { floor: '#5A4636', wall: '#3B3346', trim: '#2A2630', accent: '#8A3FD0', lit: '#FFD27A' },
    items: [
      { kind: 'counter', x: 0, z: -4.8, w: 3.6, d: 1 }, { kind: 'chair', x: 0, z: -3.9, turn: 2 },
      { kind: 'speaker', x: -2.8, z: -5.2 }, { kind: 'speaker', x: 2.8, z: -5.2 },
      { kind: 'screen', x: 0, z: -6.9, w: 3, color: '#E0453A' },   // the ON AIR light over the glass
      { kind: 'booth', x: -5.6, z: -4.6, w: 3.2, d: 3.6 }, { kind: 'rug', x: 0, z: -0.5, w: 6, d: 4 },
      { kind: 'shelf', x: 7.65, z: 0, turn: 3 }, { kind: 'speaker', x: 6.8, z: -5.8 }, ...lights(),
    ],
  },
  'sr.cypher': {
    id: 'sr.cypher', w: W, d: D, desk: DESK,
    palette: { floor: '#B08A5A', wall: '#2E2A38', trim: '#1E1C24', accent: '#E0457B', lit: '#7FE7FF' },
    items: [
      { kind: 'mirror', x: 0, z: -6.95, w: 12 }, { kind: 'counter', x: 0, z: -5, w: 2.4 },
      { kind: 'screen', x: -7.9, z: 0, w: 6, turn: 1 }, { kind: 'speaker', x: -6.8, z: -6 }, { kind: 'speaker', x: 6.8, z: -6 },
      { kind: 'bench', x: 7.3, z: 1, w: 3, d: 0.8, turn: 3 }, { kind: 'rug', x: 0, z: -1, w: 7, d: 5, color: '#C99A62' }, ...lights('#BFF4FF'),
    ],
  },
  'sr.theatre': {
    id: 'sr.theatre', w: W, d: D, desk: DESK,
    palette: { floor: '#2A2A2E', wall: '#1E1E24', trim: '#3A3A44', accent: '#8A1F2E', lit: '#FFE6A8' },
    items: [
      { kind: 'stage', x: 0, z: -5.2, w: 11, d: 3.4 }, { kind: 'seats', x: -4.6, z: 0, w: 5 }, { kind: 'seats', x: 4.6, z: 0, w: 5 },
      { kind: 'seats', x: -4.6, z: 1.4, w: 5 }, { kind: 'seats', x: 4.6, z: 1.4, w: 5 },
      { kind: 'light', x: -3, z: -5, color: '#FFE6A8' }, { kind: 'light', x: 3, z: -5, color: '#FFE6A8' }, { kind: 'light', x: 0, z: -2 },
    ],
  },
  'sr.cinema': {
    id: 'sr.cinema', w: W, d: D, desk: DESK,
    palette: { floor: '#3A1E24', wall: '#2A1A22', trim: '#4A2A32', accent: '#C0392B', lit: '#FFF1C2' },
    items: [
      { kind: 'screen', x: 0, z: -6.9, w: 10, color: '#DDE8FF' }, { kind: 'seats', x: -4.6, z: 0, w: 5 }, { kind: 'seats', x: 4.6, z: 0, w: 5 },
      { kind: 'seats', x: -4.6, z: 1.4, w: 5 }, { kind: 'seats', x: 4.6, z: 1.4, w: 5 },
      { kind: 'counter', x: -6.6, z: -3.5, w: 2.4, turn: 1 }, { kind: 'board', x: 7.9, z: -2, w: 3, turn: 3, color: '#E8C26A' }, ...lights('#FFE2B0'),
    ],
  },
  'sr.records': {
    id: 'sr.records', w: W, d: D, desk: DESK,
    palette: { floor: '#6A4A32', wall: '#4A3A5A', trim: '#2E2430', accent: '#2E8A8A', lit: '#FFE0A0' },
    items: [
      { kind: 'counter', x: 0, z: -4.8 }, { kind: 'booth', x: -5.8, z: -5, w: 2.6, d: 2.6 },
      ...[-5.6, -4.4].flatMap((x) => [-2, -0.8, 0.4].map((z) => ({ kind: 'crate' as const, x, z }))),
      ...[4.4, 5.6].flatMap((x) => [-2, -0.8, 0.4].map((z) => ({ kind: 'crate' as const, x, z, color: '#C9708E' }))),
      { kind: 'shelf', x: 7.65, z: -4, turn: 3 }, { kind: 'shelf', x: 3.6, z: -6.7 }, ...lights(),
    ],
  },
  'sr.maker': {
    id: 'sr.maker', w: W, d: D, desk: DESK,
    palette: { floor: '#8C8C88', wall: '#B8B0A0', trim: '#5A5048', accent: '#2E7FB8', lit: '#E8F6FF' },
    items: [
      { kind: 'board', x: 0, z: -6.95, w: 8, color: '#D8C9A8' }, { kind: 'counter', x: 0, z: -5, w: 2.4 },
      { kind: 'bench', x: -5, z: -3 }, { kind: 'bench', x: 5, z: -3 }, { kind: 'bench', x: -5, z: 0.6 }, { kind: 'bench', x: 5, z: 0.6 },
      { kind: 'screen', x: 7.9, z: -3.5, w: 3, turn: 3 }, { kind: 'shelf', x: -7.65, z: -4.5, turn: 1 }, ...lights(),
    ],
  },
  'sr.chair': {
    id: 'sr.chair', w: W, d: D, desk: DESK,
    palette: { floor: '#D8D0C0', wall: '#E8E0D0', trim: '#3A2E28', accent: '#B8432E', lit: '#FFF6E0' },
    items: [
      { kind: 'mirror', x: -3.6, z: -6.95 }, { kind: 'mirror', x: 3.6, z: -6.95 },
      { kind: 'chair', x: -3.6, z: -5.6, w: 0.8, d: 0.8 }, { kind: 'chair', x: 3.6, z: -5.6, w: 0.8, d: 0.8 },
      { kind: 'rack', x: 7.4, z: -1, w: 3, turn: 3 }, { kind: 'counter', x: -6.6, z: 0, w: 2.2, turn: 1 },
      { kind: 'plant', x: 6.8, z: 3.8 }, ...lights(),
    ],
  },
  'ven.arcade': {
    id: 'ven.arcade', w: W, d: D, desk: DESK,
    palette: { floor: '#2A1E3A', wall: '#1E1430', trim: '#3A2A5A', accent: '#D0478F', lit: '#7FFFE8' },
    items: [
      ...[-4.8, -3.2, -1.6, 0, 1.6, 3.2].map((z) => ({ kind: 'cabinet' as const, x: -7.2, z, turn: 1 as const })),
      ...[-4.8, -3.2, -1.6, 0, 1.6, 3.2].map((z, i) => ({ kind: 'cabinet' as const, x: 7.2, z, turn: 3 as const, color: i % 2 ? '#3FA6D8' : '#F2C14E' })),
      { kind: 'counter', x: 0, z: -5 }, { kind: 'shelf', x: 0, z: -6.7, w: 4 }, ...lights('#FF8AD0'),
    ],
  },
  'com.clubhouse': {
    id: 'com.clubhouse', w: W, d: D, desk: DESK,
    palette: { floor: '#8A6A48', wall: '#C8B89A', trim: '#5A4632', accent: '#2E6A4A', lit: '#FFF0C8' },
    items: [
      { kind: 'board', x: 0, z: -6.95, w: 5 }, { kind: 'table', x: 0, z: -5, w: 2.4 },
      { kind: 'locker', x: -7.65, z: -3, turn: 1 }, { kind: 'locker', x: -7.65, z: 1, turn: 1 },
      { kind: 'shelf', x: 7.65, z: -3, turn: 3, color: '#E8C26A' }, { kind: 'bench', x: 5.6, z: 1.6, w: 2.6, d: 0.7, turn: 3 }, ...lights(),
    ],
  },
};

/** The arts' rooms as the controller takes them (cityRooms.RoomDoor), with these switches. */
export function artsRoomDoors(o: DoorsOn): RoomDoor[] {
  return cityArtsDoors(o).filter((d) => d.room && ARTS_ROOMS[d.id]).map((d) => ({ id: d.id, name: d.name, district: d.district, spec: ARTS_ROOMS[d.id], back: d.back, face: d.face }));
}

/** A card's room, by the place's id. */
export const artsRoomOf = (id: string | null | undefined): RoomSpec | undefined => (artsCardById(id)?.room ? ARTS_ROOMS[id!] : undefined);
