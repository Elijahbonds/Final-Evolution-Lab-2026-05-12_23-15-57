/**
 * LANTERNSIDE, PHASE C2 — the first doors (lane/city-c2; docs/WORLD-LOCATIONS-SPEC.md §6 phase 2 "Doors for the most-played"; owner
 * card 2026-12-08: the doors in the order hoops → the real services → the arts, the cards and the Nexus; drained doors still open
 * their game; your party only).
 *
 * Each door is a place card of the spec (§3) given a spot in the city: a walk-up ring, what its card opens (the real pages, their own
 * routes and queries, unchanged), where you come back to after, and what stands there (drawn by vertex colour into the far city's
 * one mesh, so a door adds no draw). Opening a door is the city's flow (cityReturn): `?from=city&spot=<door>` on the page's own
 * route, so the end screen, the game's Leave and the browser's Back come back beside the door.
 *
 *   hoops (city.doorsHoops)  com.courts     The Commons Courts: two outdoor courts, light poles, a bleacher; Threes and Ones
 *                            com.blossom    Blossom Park Court: one court under cherry trees; every hoops mode at ?location=blossom
 *                            fh.lanterngym  The Lantern Gym: an old brick gym, its door between two lanterns. Its story is Chapter 2,
 *                                           which is not built: it stands DRAINED (boarded windows, the door dim) and still opens
 *                                           every game (owner card 2026-12-08, pick 3)
 *                            fh.physics     The Physics Arena's door: a glass hall (door only: the arena is frozen, 2026-12-03)
 *   story (city.doorsStory)  sts.gardengate The Garden Gate: a wooden gate in a hedge round an old tree; the Sanctuary
 *
 * Pure: no Babylon. Every number is a first-cut layout size ([TUNE]), not a tuned feel number.
 */

import { districtOfCell, pieceRect, type Rect } from './cityLayout';
import type { Building, Patch, PropSpot } from './cityBlocks';

/** Which of C2's switches are on (cityUi reads the knobs; the pure code is handed them, so a test can build every mix). */
/** `drained`: the doors that wait on a story flag (`unlock`) are drawn drained — true only under `world.lifeOn` with that flag unset
 *  (cityLife.ts: env-restore's life level, read-only; the owner 2026-12-15: core places are never drained, and none of these is one). */
export interface DoorsOn {
  hoops: boolean; story: boolean; dark: boolean; drained: boolean;
  /** lane/city-c3 (`city.services`): the real services' doors (cityServices.ts) on their dark arches' slots. Absent = off (C2's city).
   *  Optional so every C2 literal stays C2's; it changes no piece (the doors are not solid and not in a lot), so `doorsKey` omits it. */
  services?: boolean;
  /** lane/city-c4b (`city.cards`, `city.nexus`, `city.promos`): Evolution Hall, the Nexus campus shell, the Broadcast House and the
   *  house screens (cityHouse.ts), C3's machinery on their arches' slots. Absent = off. Not solid, in no lot: `doorsKey` omits them. */
  cards?: boolean;
  nexus?: boolean;
  promos?: boolean;
  /** lane/city-c4a (`city.arts`): the arts and the party (cityArts.ts) on their dark arches' slots and Venice's seam street; and the
   *  arts places drawn drained (world.lifeOn, their story flag unset: cityLife.cityDoorsLive). Absent = off. Not in `doorsKey` (no piece changes). */
  arts?: boolean;
  artsDrained?: readonly string[];
  /** lane/city-c5 (`city.sports`): sports grounds and the fighting quarter (citySports.ts) on their dark arches' slots and Venice's
   *  seam street; and the sports places drawn drained (cityLife.cityDoorsLive). Absent = off. Not in `doorsKey` (no piece changes). */
  sports?: boolean;
  sportsDrained?: readonly string[];
  /** lane/city-c6 (`city.edges`): the edges' places (cityEdges.ts) on their dark arches' slots, and the start grids; and those drawn
   *  drained (world.lifeOn, their story flag unset: cityLife.cityDoorsLive). Absent = off. Not in `doorsKey` (no piece changes). */
  edges?: boolean;
  edgesDrained?: readonly string[];
  /** lane/city-c6 (`city.edgesHighpine`): Highpine's two too (the Cable Car and its grid). Absent = off. */
  edgesHighpine?: boolean;
  /** lane/city-c7 (`city.stormside`): Stormside's six story places (cityStormside.ts); their open-air places' blocks are cleared, so
   *  it changes pieces and is in `doorsKey` (as a suffix: every key without it is as before). `stormDrained`: the six drawn drained.
   *  `fountain` (`city.restore`): the square's fountain dry or running as light ('today' or absent: as C1 drew it). */
  stormside?: boolean;
  stormDrained?: readonly string[];
  fountain?: 'today' | 'dry' | 'light';
  /** lane/city-c8 (`city.lifeNpcs`): phase 8's places (cityLifePlaces.ts) on their dark arches' slots and Venice's seam street, the
   *  people, the posters and the card walls. Absent = off. Not in `doorsKey` (no piece changes). */
  life?: boolean;
  lifeDrained?: boolean;
  /** lane/homes-cities (`homes.on`): your plot on piece (7, 11) (lib/homes/plot): two placeholder blocks make room and Your Place's dark
   *  arch goes. Absent = off. It changes a piece, so it is in `doorsKey` (as a suffix: every key without it is as before). */
  home?: boolean;
  /** lane/homes-cities (`homes.city`): the first street made of building templates, on piece (8, 12) (lib/homes/streetSites). Absent = off. */
  street?: boolean;
}
export const DOORS_OFF: DoorsOn = { hoops: false, story: false, dark: false, drained: false };
export const DOORS_ALL: DoorsOn = { hoops: true, story: true, dark: true, drained: false };
export const doorsKey = (o: DoorsOn): string => `${+o.hoops}${+o.story}${+o.dark}${+o.drained}${o.stormside ? 's' : ''}${o.home ? 'h' : ''}${o.street ? 't' : ''}`;   // lane/city-c7: Stormside's cleared blocks; lane/homes-cities: your plot's

export interface DoorOpen {
  /** A MODE_INFO key: the card names the game as the shelf does. */
  mode?: string;
  /** The card's words when there is no mode (a page). */
  label: string;
  /** The page's own route and query, as the spec card lists it (§3). */
  href: string;
}

export interface CityDoor {
  id: string;
  name: string;
  district: string;
  family: 'hoops' | 'story';
  /** The piece the door's lot is on. */
  cell: readonly [k: number, r: number];
  /** The walk-up ring's centre (m). */
  ring: readonly [x: number, z: number];
  /** Where you stand when you come back (`?spot=<id>`), and the point you face. */
  back: readonly [x: number, z: number];
  face: readonly [x: number, z: number];
  /** One line under the name: what it is. */
  line: string;
  opens: readonly DoorOpen[];
  /** The party seat (a mode with an online seat, server/netd partyRules ONLINE_MODES), or none. */
  party?: string;
  /** Shown while the place's story has not relit it: the door still opens (owner card 2026-12-08, pick 3). */
  drained?: string;
  /** The story flag that relights a drained door (the spec card's `unlock`, without its `story:` prefix). */
  unlock?: string;
  /** The door needs a switch of its own page to be on (the Physics Arena's arena.on). */
  needs?: 'arena';
}

// ── where they stand ────────────────────────────────────────────────────────────────────────────────────────────────────────

/** A full outdoor court: 28 × 15 m, its length along x. */
export const COURT_HALF_L = 14;
export const COURT_HALF_W = 7.5;
/** The Commons Courts (com.courts): piece (7, 7), two courts side by side north–south. */
export const COMMONS_COURTS = { cx: 320, zA: 21.5, zB: 42.5 } as const;
/** Blossom Park Court (com.blossom): piece (6, 8), one court under the cherries. */
export const BLOSSOM_COURT = { cx: 256, cz: 96 } as const;
/** The Lantern Gym (fh.lanterngym): piece (11, 3), its door on the south face, toward the Floodlight Hill stop's street. */
export const LANTERN_GYM = { minX: 556, maxX: 596, minZ: -244, maxZ: -212, h: 11, door: 576 } as const;
/** The Physics Arena's hall (fh.physics): piece (13, 3), its door on the south face. */
export const ARENA_HALL = { minX: 684, maxX: 724, minZ: -246, maxZ: -212, h: 14, door: 704 } as const;
/** The Garden Gate (sts.gardengate): piece (8, 11), a hedged garden whose gate faces the Stormside stop's street (x 352). */
export const GARDEN = { minX: 358.5, maxX: 410, minZ: 262.5, maxZ: 314, hedge: 1.2, h: 2.4, gateZ: 288, gateHalf: 2, tree: [384, 288] as const } as const;

/** The routes, as the spec cards list them (§3.4, §3.8, §3.3). */
export const CITY_DOORS: readonly CityDoor[] = [
  {
    id: 'com.courts', name: 'The Commons Courts', district: 'commons', family: 'hoops', cell: [7, 7],
    ring: [COMMONS_COURTS.cx, 9.5], back: [COMMONS_COURTS.cx, 3], face: [COMMONS_COURTS.cx, COMMONS_COURTS.zA],
    line: 'Two park courts under the light poles.',
    opens: [{ mode: 'hoops3v3', label: 'Threes', href: '/play/threevthree' }, { mode: 'hoops1v1', label: 'Ones', href: '/play/onevone' }],
    party: 'threevthree',
  },
  {
    id: 'com.blossom', name: 'Blossom Park Court', district: 'commons', family: 'hoops', cell: [6, 8],
    ring: [BLOSSOM_COURT.cx, 80], back: [BLOSSOM_COURT.cx, 72], face: [BLOSSOM_COURT.cx, BLOSSOM_COURT.cz],
    line: 'The court under the cherry trees.',
    opens: [
      { mode: 'hoops1v1', label: 'Ones', href: '/play/onevone?location=blossom' },
      { mode: 'hoops3v3', label: 'Threes', href: '/play/threevthree?location=blossom' },
      { mode: 'dunkContest', label: 'Flight Night', href: '/play/dunk?location=blossom' },
    ],
  },
  {
    id: 'fh.lanterngym', name: 'The Lantern Gym', district: 'floodlight', family: 'hoops', cell: [11, 3],
    ring: [LANTERN_GYM.door, LANTERN_GYM.maxZ + 4.5], back: [LANTERN_GYM.door, LANTERN_GYM.maxZ + 13], face: [LANTERN_GYM.door, LANTERN_GYM.maxZ - 16],
    line: 'The old brick gym on the hill.',
    opens: [
      { mode: 'hoops3v3', label: 'Threes', href: '/play/threevthree' },
      { mode: 'hoops1v1', label: 'Ones', href: '/play/onevone' },
      { mode: 'volleyball', label: 'Beach Rally', href: '/play/volleyball?place=gym' },
      { label: 'Build your player', href: '/creator/hoops' },
    ],
    party: 'threevthree',
    drained: 'Its lights come back with Chapter 2. The door is open now.',
    unlock: 'chapter.ch02.done',
  },
  {
    id: 'fh.physics', name: 'The Physics Arena', district: 'floodlight', family: 'hoops', cell: [13, 3],
    ring: [ARENA_HALL.door, ARENA_HALL.maxZ + 4.5], back: [ARENA_HALL.door, ARENA_HALL.maxZ + 13], face: [ARENA_HALL.door, ARENA_HALL.maxZ - 17],
    line: 'The sports on real physics.',
    opens: [{ label: 'Go in', href: '/play/arena' }],
    needs: 'arena',
  },
  {
    id: 'sts.gardengate', name: 'The Garden Gate', district: 'stormside', family: 'story', cell: [8, 11],
    ring: [354, GARDEN.gateZ], back: [349.5, GARDEN.gateZ], face: [GARDEN.tree[0], GARDEN.tree[1]],
    line: 'Your partner\'s garden, behind the hedge.',
    opens: [{ label: 'Go to the Sanctuary', href: '/play/sanctuary' }],
  },
];

export const CITY_DOOR_IDS: readonly string[] = CITY_DOORS.map((d) => d.id);
export const cityDoorById = (id: string | null | undefined): CityDoor | undefined => (id ? CITY_DOORS.find((d) => d.id === id) : undefined);
/** A door drawn and described drained: it waits on a flag, and the city is drawn drained (it still opens every game: owner pick 3). */
export const doorDrained = (d: Pick<CityDoor, 'drained' | 'unlock'> | null | undefined, o: DoorsOn): boolean => !!d?.drained && !!d.unlock && o.drained;
export const doorOn = (d: Pick<CityDoor, 'family'>, o: DoorsOn): boolean => (d.family === 'hoops' ? o.hoops : o.story);
export const doorsOnList = (o: DoorsOn): CityDoor[] => CITY_DOORS.filter((d) => doorOn(d, o));
/** The door whose lot is on piece (k, r), when its switch is on. */
export const doorAtCell = (k: number, r: number, o: DoorsOn): CityDoor | undefined => CITY_DOORS.find((d) => doorOn(d, o) && d.cell[0] === k && d.cell[1] === r);

// ── what stands there ───────────────────────────────────────────────────────────────────────────────────────────────────────

function box(id: string, x0: number, x1: number, z0: number, z1: number, h: number, wall: string, roof: string, o: Partial<Building> = {}): Building {
  return { id, minX: Math.min(x0, x1), maxX: Math.max(x0, x1), minZ: Math.min(z0, z1), maxZ: Math.max(z0, z1), h, wall, roof, windows: false, ...o };
}
const patch = (minX: number, maxX: number, minZ: number, maxZ: number, color: string, y: number): Patch => ({ minX, maxX, minZ, maxZ, color, y });

/** A court's paint (ground patches, the far mesh's): the apron, the court, the keys, the lines. */
export function courtPaint(cx: number, cz: number, court = '#3F7FA3', key = '#B5563A'): Patch[] {
  const L = COURT_HALF_L, W = COURT_HALF_W, line = 0.12, out: Patch[] = [];
  out.push(patch(cx - L - 2, cx + L + 2, cz - W - 2, cz + W + 2, '#4C5A63', 0.022));
  out.push(patch(cx - L, cx + L, cz - W, cz + W, court, 0.026));
  for (const s of [-1, 1]) {   // the keys: 5.8 m deep, 4.9 m wide, from each baseline
    const x0 = cx + s * L, x1 = cx + s * (L - 5.8);
    out.push(patch(Math.min(x0, x1), Math.max(x0, x1), cz - 2.45, cz + 2.45, key, 0.03));
  }
  const W8 = '#F2F2F2';
  out.push(patch(cx - L, cx + L, cz - W, cz - W + line, W8, 0.034), patch(cx - L, cx + L, cz + W - line, cz + W, W8, 0.034));
  out.push(patch(cx - L, cx - L + line, cz - W, cz + W, W8, 0.034), patch(cx + L - line, cx + L, cz - W, cz + W, W8, 0.034));
  out.push(patch(cx - line / 2, cx + line / 2, cz - W, cz + W, W8, 0.034));
  return out;
}

/** A hoop at each end of a court: the pole (solid), the arm, the board and the rim (open: never solid). */
export function courtHoops(id: string, cx: number, cz: number): Building[] {
  const L = COURT_HALF_L, out: Building[] = [];
  for (const s of [-1, 1]) {
    const pole = cx + s * (L + 1), board = cx + s * (L - 1.2), rim = cx + s * (L - 1.45);
    out.push(box(`${id}.pole${s}`, pole - 0.15, pole + 0.15, cz - 0.15, cz + 0.15, 3.5, '#3A3D44', '#3A3D44'));
    out.push(box(`${id}.arm${s}`, Math.min(pole, board), Math.max(pole, board), cz - 0.08, cz + 0.08, 3.45, '#3A3D44', '#3A3D44', { open: true, y0: 3.3 }));
    out.push(box(`${id}.board${s}`, board - 0.05, board + 0.05, cz - 0.9, cz + 0.9, 3.95, '#F2F2F2', '#F2F2F2', { open: true, y0: 2.9 }));
    out.push(box(`${id}.rim${s}`, rim - 0.23, rim + 0.23, cz - 0.23, cz + 0.23, 3.07, '#E8622A', '#E8622A', { open: true, y0: 3.03 }));
  }
  return out;
}

/** A light pole (solid) and its lamp bank (open). */
function lightPole(id: string, x: number, z: number): Building[] {
  return [
    box(`${id}`, x - 0.15, x + 0.15, z - 0.15, z + 0.15, 8, '#5A5F66', '#5A5F66'),
    box(`${id}.lamps`, x - 1.2, x + 1.2, z - 0.3, z + 0.3, 8.5, '#FFF3C4', '#FFF3C4', { open: true, y0: 8 }),
  ];
}

/** A door in a wall: two posts and a lintel standing proud of the face, the opening between them (a thin box). `side` is the face
 *  it stands on ('n' = the −z face at `z`, 's' = the +z face at `z`). Axis-aligned, so it joins the far mesh as boxes. */
export function doorFrame(id: string, x: number, z: number, side: 'n' | 's', c: { post: string; lintel: string; opening: string }, w = 3, h = 3.8): Building[] {
  const dir = side === 'n' ? -1 : 1, out = (d: number) => z + dir * d;
  const z0 = (a: number, b: number): [number, number] => [Math.min(out(a), out(b)), Math.max(out(a), out(b))];
  const hw = w / 2;
  const [pz0, pz1] = z0(-0.05, 0.6), [oz0, oz1] = z0(0.12, 0.15);
  return [
    box(`${id}.postL`, x - hw - 0.4, x - hw, pz0, pz1, h, c.post, c.post, { open: true }),
    box(`${id}.postR`, x + hw, x + hw + 0.4, pz0, pz1, h, c.post, c.post, { open: true }),
    box(`${id}.lintel`, x - hw - 0.5, x + hw + 0.5, pz0, pz1, h + 0.5, c.lintel, c.lintel, { open: true, y0: h }),
    box(`${id}.opening`, x - hw + 0.1, x + hw - 0.1, oz0, oz1, h - 0.15, c.opening, c.opening, { open: true }),
  ];
}

/** What a door's lot holds. `replace`: the district's own massing is not built on this piece; otherwise it is, round `avoid`. */
export interface DoorLot { replace: boolean; avoid: Rect[]; canopy?: { wall: string; roof: string }; ground: Patch[]; buildings: Building[]; props: PropSpot[] }

/** The content of a door's piece (null: no door there, or its switch is off). */
export function doorLot(k: number, r: number, o: DoorsOn): DoorLot | null {
  const d = doorAtCell(k, r, o);
  if (!d || !districtOfCell(k, r)) return null;
  const p = pieceRect(k, r);
  switch (d.id) {
    case 'com.courts': {
      const C = COMMONS_COURTS, L = COURT_HALF_L + 2, W = COURT_HALF_W + 2;
      const buildings: Building[] = [...courtHoops('com.courts.a', C.cx, C.zA), ...courtHoops('com.courts.b', C.cx, C.zB)];
      for (const [i, [x, z]] of ([[C.cx - L, C.zA - W], [C.cx + L, C.zA - W], [C.cx - L, C.zB + W], [C.cx + L, C.zB + W]] as const).entries()) buildings.push(...lightPole(`com.courts.light${i}`, x, z));
      buildings.push(box('com.courts.bleacher', C.cx - 12, C.cx + 12, C.zB + W + 0.4, C.zB + W + 3.2, 1.2, '#8A8F96', '#9AA0A8'));
      return {
        replace: false, avoid: [{ minX: C.cx - L - 2, maxX: C.cx + L + 2, minZ: p.minZ, maxZ: C.zB + W + 4 }],
        ground: [...courtPaint(C.cx, C.zA), ...courtPaint(C.cx, C.zB)], buildings, props: [],
      };
    }
    case 'com.blossom': {
      const C = BLOSSOM_COURT, L = COURT_HALF_L + 2, W = COURT_HALF_W + 2;
      return {
        replace: false, avoid: [{ minX: C.cx - L - 1, maxX: C.cx + L + 1, minZ: p.minZ, maxZ: C.cz + W + 1 }],
        canopy: { wall: '#E89AB8', roof: '#F4B6CF' },   // the cherries (the shipped Blossom Park location's look)
        ground: courtPaint(C.cx, C.cz, '#4A8A6A', '#C9708E'),
        buildings: [...courtHoops('com.blossom', C.cx, C.cz), box('com.blossom.bench', C.cx - 1.5, C.cx + 1.5, C.cz + W + 2, C.cz + W + 2.6, 0.5, '#7A5A44', '#8C6A4A')],
        props: [],
      };
    }
    case 'fh.lanterngym': {
      const G = LANTERN_GYM;
      const buildings: Building[] = [box('fh.lanterngym.hall', G.minX, G.maxX, G.minZ, G.maxZ, G.h, '#8A4A32', '#5A3A2E')];
      // drained (world.lifeOn, Chapter 2 not done): boarded windows along the street face; alive, the brick wall as built
      if (o.drained) for (const x of [G.minX + 5, G.minX + 12, G.maxX - 12, G.maxX - 5]) buildings.push(box(`fh.lanterngym.board${x}`, x - 2, x + 2, G.maxZ, G.maxZ + 0.08, 6.2, '#6A5038', '#6A5038', { open: true, y0: 4.2 }));
      buildings.push(...doorFrame('fh.lanterngym.door', G.door, G.maxZ, 's', { post: '#6E3826', lintel: '#5A2E20', opening: '#6E5434' }));
      for (const s of [-1, 1]) buildings.push(box(`fh.lanterngym.lantern${s}`, G.door + s * 2.6 - 0.25, G.door + s * 2.6 + 0.25, G.maxZ + 0.2, G.maxZ + 0.7, 4.7, '#FFC65A', '#FFC65A', { open: true, y0: 4.1 }));
      return { replace: false, avoid: [], ground: [patch(G.minX - 2, G.maxX + 2, G.maxZ, G.maxZ + 8, '#6E6A66', 0.025)], buildings, props: [] };
    }
    case 'fh.physics': {
      const A = ARENA_HALL;
      return {
        replace: false, avoid: [], ground: [patch(A.minX - 2, A.maxX + 2, A.maxZ, A.maxZ + 8, '#8C949E', 0.025)],
        buildings: [box('fh.physics.hall', A.minX, A.maxX, A.minZ, A.maxZ, A.h, '#9CC8DC', '#5F7F8F'), ...doorFrame('fh.physics.door', A.door, A.maxZ, 's', { post: '#E6EEF2', lintel: '#C9D6DC', opening: '#BFE6FF' }, 4, 4.2)],
        props: [],
      };
    }
    case 'sts.gardengate': {
      const G = GARDEN, t = G.hedge, hedge = '#3F6B35', top = '#4E7E40';
      const buildings: Building[] = [
        box('sts.garden.hedge.n', G.minX, G.maxX, G.minZ, G.minZ + t, G.h, hedge, top),
        box('sts.garden.hedge.s', G.minX, G.maxX, G.maxZ - t, G.maxZ, G.h, hedge, top),
        box('sts.garden.hedge.e', G.maxX - t, G.maxX, G.minZ, G.maxZ, G.h, hedge, top),
        box('sts.garden.hedge.wn', G.minX, G.minX + t, G.minZ, G.gateZ - G.gateHalf, G.h, hedge, top),
        box('sts.garden.hedge.ws', G.minX, G.minX + t, G.gateZ + G.gateHalf, G.maxZ, G.h, hedge, top),
        // the gate (closed: the garden is the Sanctuary's page) and a lantern each side
        box('sts.garden.gate', G.minX + 0.4, G.minX + 0.8, G.gateZ - G.gateHalf, G.gateZ + G.gateHalf, 2.1, '#8C6A4A', '#7A5A44'),
        // the old tree over the hedge
        box('sts.garden.canopy.old', G.tree[0] - 8, G.tree[0] + 8, G.tree[1] - 8, G.tree[1] + 8, 15, '#4F8A3E', '#5E9A48', { open: true }),
      ];
      for (const s of [-1, 1]) {
        const z = G.gateZ + s * (G.gateHalf + 0.6);
        buildings.push(box(`sts.garden.lanternpost${s}`, G.minX - 0.6, G.minX - 0.3, z - 0.15, z + 0.15, 2.6, '#3A3D44', '#3A3D44'));
        buildings.push(box(`sts.garden.lantern${s}`, G.minX - 0.75, G.minX - 0.15, z - 0.3, z + 0.3, 3.1, '#FFC65A', '#FFC65A', { open: true, y0: 2.6 }));
      }
      return {
        replace: true, avoid: [],
        ground: [patch(G.minX, G.maxX, G.minZ, G.maxZ, '#78AE5E', 0.01), patch(G.minX - 4.5, G.minX, G.gateZ - G.gateHalf, G.gateZ + G.gateHalf, '#9A9182', 0.025)],
        buildings, props: [{ kind: 'tree', x: G.tree[0], z: G.tree[1], s: 1.8 }],
      };
    }
  }
  return null;
}
