/**
 * LANTERNSIDE — the rooms of Evolution Hall's wings and of the Nexus Classroom and Help Desk (lane/city-finish, 2026-12-17; the
 * "What is left" line of city-c4b in docs/FEEL-PANEL.md; docs/WORLD-LOCATIONS-SPEC.md §4c, §4d, §5.3 "Interiors: separate light
 * scenes behind doors"). City-c4a's shared interior kit, re-dressed (interior/roomKit: one mesh, no texture, no file); C3's doors
 * (cityServices) and their cards: inside, the desk's ring shows the same card, every page one tap, and the way out.
 *
 *   ev.hall      the hall itself: frames along both walls, a long rug, the card counter
 *   ev.walls     the Frame Walls: four rows of frames (Featured, Rising, Local Legends, Teachers); they fill when the owner picks
 *                the featured cards (the card says so): the frames are drawn, no card is shown in them
 *   ev.print     the Print Studio: the counter, the design screens, a mirror for the pose
 *   ev.teachers  the Teacher Wing: the course boards, tables and chairs (booking, prices and terms stay on the teachers' pages)
 *   nx.classroom the Nexus Classroom: a big screen, build-along benches (the course pages hold the content)
 *   nx.helpdesk  the Nexus Help Desk: the desk and a few chairs; its free drop-in queue needs new storage, so the card keeps saying
 *                it comes later (no queue is built)
 * The rooms whose places need publishing (the Build Floor, the Idea Wall, the Parts Library, the Launch Pad, the Arcade, the Jam
 * Stage, the Pick-up Lobby) and Made by Players stay "opening soon": /studio is held. The Voice Booth Wall is phase 8's.
 *
 * `city.houseRooms` (group "City · cards and Nexus"): 1 = these doors have their room ("Go inside"); 0 = the façade and its card
 * only. A room is ONE mesh and the city is not drawn inside it (the arts' rooms read 35 / 12 on a phone).
 */

import { feel } from '@/lib/feel-panel/feel';
import type { RoomSpec } from './interior/roomKit';
import type { RoomDoor } from './interior/cityRooms';
import type { DoorsOn } from './cityDoors';
import { cityServiceDoors } from './cityServices';

/** city.houseRooms: 1 = Evolution Hall's wings and the Nexus Classroom and Help Desk have a room behind their door. */
export const CITY_HOUSE_ROOMS = 1;
export const cityHouseRoomsOn = (): boolean => feel('city.houseRooms', CITY_HOUSE_ROOMS) >= 0.5;

const W = 16, D = 14;
const DESK: readonly [number, number] = [0, -2.4];
const lights = (c?: string) => [-5, 0, 5].map((x) => ({ kind: 'light' as const, x, z: -1, color: c }));
/** Evolution Hall's palette (cityServiceLinks EV: the gold frame, the plum awning, the warm light). */
const EV_ROOM = { floor: '#6A5A48', wall: '#3A2E5A', trim: '#B8954A', accent: '#7A5AA8', lit: '#FFE7B0' };
/** The Nexus' palette (cityServiceLinks NX: the slate frame, the teal awning, the cool light). */
const NX_ROOM = { floor: '#4A5260', wall: '#2E3A4A', trim: '#1E2630', accent: '#22B8C9', lit: '#D8FBFF' };
/** A row of frames on a side wall (x = ±7.9), facing in. */
const frames = (x: number, n: number, color?: string) => Array.from({ length: n }, (_, i) => ({ kind: 'board' as const, x, z: -5 + i * (8 / Math.max(1, n - 1)), w: 1.6, turn: (x < 0 ? 1 : 3) as 1 | 3, color }));

export const HOUSE_ROOMS: Readonly<Record<string, RoomSpec>> = {
  'ev.hall': {
    id: 'ev.hall', w: W, d: D, desk: DESK, palette: EV_ROOM,
    items: [
      { kind: 'counter', x: 0, z: -4.8, w: 3.6 }, { kind: 'board', x: 0, z: -6.95, w: 6 },
      ...frames(-7.9, 4), ...frames(7.9, 4), { kind: 'rug', x: 0, z: 0, w: 3, d: 10 },
      { kind: 'bench', x: -3.6, z: 1, w: 2.6, d: 0.7 }, { kind: 'bench', x: 3.6, z: 1, w: 2.6, d: 0.7 },
      { kind: 'plant', x: -6.6, z: 5.6 }, { kind: 'plant', x: 6.6, z: 5.6 }, ...lights(),
    ],
  },
  'ev.walls': {
    id: 'ev.walls', w: W, d: D, desk: DESK, palette: EV_ROOM,
    items: [
      // the four rows: Featured on the back wall, Rising and Local Legends on the sides, Teachers beside the door
      ...[-4.5, -1.5, 1.5, 4.5].map((x) => ({ kind: 'board' as const, x, z: -6.95, w: 2.2, color: '#FFE7B0' })),
      ...frames(-7.9, 4, '#E8D2A0'), ...frames(7.9, 4, '#E8D2A0'),
      { kind: 'counter', x: 0, z: -4.6, w: 2.4 }, { kind: 'rug', x: 0, z: -0.5, w: 8, d: 6 }, ...lights(),
    ],
  },
  'ev.print': {
    id: 'ev.print', w: W, d: D, desk: DESK, palette: EV_ROOM,
    items: [
      { kind: 'counter', x: 0, z: -4.8, w: 3.6 }, { kind: 'screen', x: -3.2, z: -6.9, w: 3 }, { kind: 'screen', x: 3.2, z: -6.9, w: 3 },
      { kind: 'mirror', x: -7.9, z: -2, turn: 1 }, { kind: 'chair', x: -6.4, z: -2, turn: 3 },
      { kind: 'table', x: 5.2, z: -1.5, w: 2 }, { kind: 'chair', x: 5.2, z: -0.4 }, { kind: 'shelf', x: 7.65, z: -4.5, turn: 3 },
      { kind: 'rug', x: 0, z: -0.5, w: 6, d: 4 }, ...lights(),
    ],
  },
  'ev.teachers': {
    id: 'ev.teachers', w: W, d: D, desk: DESK, palette: { ...EV_ROOM, floor: '#7A6650', accent: '#3E7A5A' },
    items: [
      { kind: 'board', x: -3.2, z: -6.95, w: 4, color: '#D8E8D0' }, { kind: 'board', x: 3.2, z: -6.95, w: 4, color: '#D8E8D0' },
      { kind: 'counter', x: 0, z: -4.8, w: 2.4 },
      { kind: 'table', x: -4.6, z: -0.6, w: 2.2 }, { kind: 'table', x: 4.6, z: -0.6, w: 2.2 },
      ...[-5.4, -3.8].map((x) => ({ kind: 'chair' as const, x, z: 0.5 })), ...[3.8, 5.4].map((x) => ({ kind: 'chair' as const, x, z: 0.5 })),
      { kind: 'shelf', x: -7.65, z: -4, turn: 1 }, ...frames(7.9, 3), ...lights(),
    ],
  },
  'nx.classroom': {
    id: 'nx.classroom', w: W, d: D, desk: DESK, palette: NX_ROOM,
    items: [
      { kind: 'screen', x: 0, z: -6.9, w: 8 }, { kind: 'counter', x: 0, z: -4.8, w: 2.4 },
      { kind: 'bench', x: -4.6, z: -1.2 }, { kind: 'bench', x: 4.6, z: -1.2 }, { kind: 'bench', x: -4.6, z: 1.8 }, { kind: 'bench', x: 4.6, z: 1.8 },
      { kind: 'shelf', x: -7.65, z: -4, turn: 1 }, { kind: 'board', x: 7.9, z: -3, w: 3, turn: 3 }, ...lights('#C8F4FF'),
    ],
  },
  'nx.helpdesk': {
    id: 'nx.helpdesk', w: W, d: D, desk: DESK, palette: NX_ROOM,
    items: [
      { kind: 'counter', x: 0, z: -4.8, w: 4.2 }, { kind: 'screen', x: 0, z: -6.9, w: 4 },
      ...[-3, -1.5, 1.5, 3].map((x) => ({ kind: 'chair' as const, x, z: 1.4, turn: 2 as const })),
      { kind: 'board', x: -7.9, z: -2, w: 3, turn: 1 }, { kind: 'plant', x: 6.6, z: -5.6 }, { kind: 'plant', x: -6.6, z: 5.6 }, ...lights('#C8F4FF'),
    ],
  },
};

/** The house rooms as the controller takes them (cityRooms.RoomDoor): only behind a door these switches build. */
export function houseRoomDoors(o: DoorsOn): RoomDoor[] {
  return cityServiceDoors(o).filter((d) => HOUSE_ROOMS[d.id]).map((d) => ({ id: d.id, name: d.name, district: d.district, spec: HOUSE_ROOMS[d.id], back: d.back, face: d.face }));
}
/** A house card's room, by the place's id. */
export const houseRoomOf = (id: string | null | undefined): RoomSpec | undefined => (id ? HOUSE_ROOMS[id] : undefined);
