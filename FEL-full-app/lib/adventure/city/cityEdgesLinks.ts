/**
 * LANTERNSIDE, PHASE 6 — "wheels and edges": the cards (lane/city-c6; docs/WORLD-LOCATIONS-SPEC.md §6 phase 6, §2.3 "every racing
 * route at its real place", §3.10–3.12; owner picks 2026-12-07 "World first, menus stay" and card 2026-12-08 pick 8: the kart on
 * circuits only).
 *
 * Two kinds of walk-up, one card each (C3's card: cityServiceLinks.ServiceCard, with `mode` on a game's button, as C4a's arts):
 *   places  the five phase-6 places of docs/world-locations.json: Harborline's Harbor Circuit, Pit Row Garage and Freight Yard,
 *           Skyfield's Airfield and Highpine's Cable Car. Each stands on the slot its dark arch had (cityEdges.ts).
 *   grids   every racing route of §2.3's table whose real place is in the city and not already another phase's card: a start grid
 *           (or a start line) that opens the mode on that route. They are not places of the JSON, so their names are
 *           [PLACEHOLDER]s for the owner to name. Not here: the Boardwalk Loop (Venice's boardwalk: Venice's own code, C3's Juice Shack
 *           rule), Beach Sprint's three and Venice Park (city-c5's bike path, stadium and bowl cards), and every route whose place is
 *           outside the city (the Canyon & Sky zone, the Mountain zone, the Coast, the Temple Wilds: the edge places' cards and the
 *           modes' own pickers reach them).
 *
 * A route is picked by the query its mode already reads: `?circuit=` for Velocity Kart and Aero Aces (NEW and additive,
 * core/RaceCourse.readCourse; without it the mode is exactly as before), `?place=` for Free Run (its place look IS its track:
 * placeLooks.readPlaceLook, FreeRunMode), `?venue=` for the board sports (boardVenues.readBoardVenue). Each page keeps its own gates.
 *
 * `unlock`: the spec card's story gate (`story:chapter.ch03.done` for all five places). Under env-restore's life level
 * (`world.lifeOn`, shipped 0) a place whose flag is unset is drawn drained and says so — and its door still opens every game (owner
 * card 2026-12-08, pick 3). A grid in an edge district (Harborline, Skyfield, Highpine) shares its district's gate; the others have none.
 *
 * Pure data: type imports only.
 */

import type { ArtsOpen } from './cityArtsLinks';

/** How the façade stands. Places: a lit door on the arch's slot ('gate', 'roll', 'yard', 'field', 'lift'); grids: 'grid'. */
export type EdgesLook = 'gate' | 'roll' | 'yard' | 'field' | 'lift' | 'grid';

export interface EdgesCard {
  id: string;
  name: string;
  district: string;
  line: string;
  note?: string;
  look: EdgesLook;
  opens: readonly ArtsOpen[];
  colors: { frame: string; awning: string; lit: string };
  /** The story flag that relights it (without the `story:` prefix); absent = never drained. */
  unlock?: string;
  drained?: string;
  /** It has a room behind its door (the spec card's `interior`), from the shared interior kit. */
  room: boolean;
  /** A start grid (not a place of the JSON): where it stands, searched outward from this anchor in its own district (cityEdges). */
  grid?: { anchor: readonly [x: number, z: number] };
}

const CH3 = 'Its lights come back with Chapter 3. The door is open now.';
const CH3_GRID = 'Its lights come back with Chapter 3. The grid is open now.';
const STORY3 = 'chapter.ch03.done';

/** The routes by the ids their modes read (racing/kartCircuits, racing/aeroCircuits, nexus/freeRunTracks, nexus/boardVenues). */
const kart = (id: string, label: string): ArtsOpen => ({ mode: 'velocityKart', label: `Velocity Kart, ${label}`, href: `/play/velocity-kart?circuit=${id}` });
const aero = (id: string, label: string): ArtsOpen => ({ mode: 'aeroAces', label: `Aero Aces, ${label}`, href: `/play/aero-aces?circuit=${id}` });
const run = (id: string, label: string): ArtsOpen => ({ mode: 'freerun', label: `Free Run, ${label}`, href: `/play/freerun?place=${id}` });
const skate = (id: string, label: string): ArtsOpen => ({ mode: 'skateboarding', label: `Venice Lines, ${label}`, href: `/play/skateboard?venue=${id}` });
const snow = (id: string, label: string): ArtsOpen => ({ mode: 'snowboarding', label: `Gate Crasher, ${label}`, href: `/play/snowboard?venue=${id}` });

export const EDGES_CARDS: readonly EdgesCard[] = [
  // ── Harborline (§3.10) ──
  {
    id: 'hb.circuit', name: 'The Harbor Circuit', district: 'harbor', look: 'gate', room: false,
    line: 'The quay, the hump bridge, the marina hairpin: the start grid is on the street.',
    opens: [kart('harbor-run', 'Harbor Run'), { mode: 'velocityKart', label: 'Velocity Kart', href: '/play/velocity-kart' }],
    colors: { frame: '#3A3D44', awning: '#C9A23A', lit: '#FFE9A8' },
    unlock: STORY3, drained: CH3,
  },
  {
    id: 'hb.garage', name: 'Pit Row Garage', district: 'harbor', look: 'roll', room: true,
    line: 'A garage with roll doors: your kart on a lift, the tools on the wall.',
    note: 'Pick your kart on the start screen.',
    opens: [{ mode: 'velocityKart', label: 'Velocity Kart', href: '/play/velocity-kart' }],
    colors: { frame: '#5A5F66', awning: '#B5523B', lit: '#FFD9A0' },
    unlock: STORY3, drained: CH3,
  },
  {
    id: 'hb.freight', name: 'The Freight Yard', district: 'harbor', look: 'yard', room: false,
    line: 'Container stacks and cranes, the gates under them.',
    opens: [run('freight-terminal', 'Freight Terminal Grid'), { mode: 'freerun', label: 'Free Run', href: '/play/freerun' }],
    colors: { frame: '#3F6E8C', awning: '#D9A23A', lit: '#FFE6A0' },
    unlock: STORY3, drained: CH3,
  },
  // ── Skyfield (§3.11) ──
  {
    id: 'sf.airfield', name: 'The Airfield', district: 'skyfield', look: 'field', room: false,
    line: 'Runways, a tower and a plane on the apron.',
    opens: [
      { mode: 'aeroAces', label: 'Aero Aces', href: '/play/aero-aces' }, aero('neon-skyline', 'Neon Skyline'),
      aero('redrock-canyon', 'Red Rock Canyon'), aero('ember-caldera', 'Ember Caldera'),
    ],
    colors: { frame: '#9AA0A8', awning: '#3F7FA3', lit: '#E8F6FF' },
    unlock: STORY3, drained: CH3,
  },
  // ── Highpine Lift (§3.12) ──
  {
    id: 'hp.lift', name: 'The Cable Car', district: 'highpine', look: 'lift', room: true,
    line: 'The base station at the foot of the pines; the cabins go up into the cloud.',
    opens: [
      { mode: 'snowboarding', label: 'Gate Crasher', href: '/play/snowboard' }, snow('alpine-run', 'Alpine Run'),
      snow('night-park', 'Night Park'), snow('glacier', 'Glacier'), { mode: 'bigAir', label: 'Stomp', href: '/play/big-air' },
    ],
    colors: { frame: '#9C7A52', awning: '#2F5A3A', lit: '#FFE9C2' },
    unlock: STORY3, drained: CH3,
  },
  // ── the start grids (§2.3's table, the routes whose place is in the city) ──
  {
    id: 'grid.stadium', name: '[PLACEHOLDER] The Stadium Grid', district: 'floodlight', look: 'grid', room: false,
    line: 'A start grid outside Floodlight Stadium: two straights under the lights.',
    opens: [kart('stadium-oval', 'Stadium Oval')],
    colors: { frame: '#5A6470', awning: '#5B8BD9', lit: '#FFF3C4' },
    grid: { anchor: [640, -236] },
  },
  {
    id: 'grid.rooftop', name: '[PLACEHOLDER] The Rooftop Grid', district: 'soundcheck', look: 'grid', room: false,
    line: 'The goods lift to the warehouse roofs: a kart circuit and a free run up there.',
    opens: [kart('rooftop-circuit', 'Rooftop Circuit'), run('neon-rooftop', 'Neon Rooftop Run')],
    colors: { frame: '#4A3036', awning: '#B0567A', lit: '#7FE7FF' },
    grid: { anchor: [448, -120] },
  },
  {
    id: 'grid.highpine', name: '[PLACEHOLDER] The Mountain Road', district: 'highpine', look: 'grid', room: false,
    line: 'Where the mountain road starts, and the path up to the dam.',
    opens: [kart('alpine-descent', 'Alpine Descent'), kart('summit-climb', 'Summit Climb'), run('hydro-dam', 'Overgrown Hydro-Dam')],
    colors: { frame: '#5A4A3A', awning: '#2F5A3A', lit: '#E8F2FF' },
    unlock: STORY3, drained: CH3_GRID,
    grid: { anchor: [112, -336] },
  },
  {
    id: 'grid.orbit', name: '[PLACEHOLDER] The Orbit Grid', district: 'skyfield', look: 'grid', room: false,
    line: 'A grid on the apron by the Hangar. The ship itself comes later in the story.',
    opens: [kart('orbit-station', 'Orbit Station')],
    colors: { frame: '#6A7078', awning: '#8A6FD0', lit: '#D8E8FF' },
    unlock: STORY3, drained: CH3_GRID,
    grid: { anchor: [960, -56] },
  },
  {
    id: 'grid.plaza', name: '[PLACEHOLDER] The Plaza Line', district: 'crossroads', look: 'grid', room: false,
    line: 'Granite ledges and painted kerbs on the square.',
    opens: [skate('city-plaza', 'City Plaza')],
    colors: { frame: '#8C7E6E', awning: '#F2C14E', lit: '#FFFFFF' },
    grid: { anchor: [572, 24] },
  },
  {
    id: 'grid.warehouse', name: '[PLACEHOLDER] The Warehouse Line', district: 'harbor', look: 'grid', room: false,
    line: 'Poured concrete under the sodium lights.',
    opens: [skate('warehouse', 'The Warehouse')],
    colors: { frame: '#4A4D52', awning: '#E0A040', lit: '#FFC872' },
    unlock: STORY3, drained: CH3_GRID,
    grid: { anchor: [448, 512] },
  },
];

export const EDGES_IDS: readonly string[] = EDGES_CARDS.map((c) => c.id);
/** The five places of the JSON (each on its dark arch's slot); the grids are the rest. */
export const EDGES_PLACE_IDS: readonly string[] = EDGES_CARDS.filter((c) => !c.grid).map((c) => c.id);
/** Highpine's two (the Cable Car and its grid): Venice is drawn from there (inside VENICE_SHOW_M), so that frame is already over the
 *  `city` phone row with the edges off. They wait on their own switch, `city.edgesHighpine`, until it is inside (FEEL-PANEL city-c6). */
export const EDGES_HIGHPINE_IDS: readonly string[] = ['hp.lift', 'grid.highpine'];
/** The edges' walk-ups on under these switches (`edges`, and `edgesHighpine` for Highpine's two). */
export const edgesIdsOn = (o: { edges?: boolean; edgesHighpine?: boolean }): string[] =>
  !o.edges ? [] : EDGES_IDS.filter((id) => o.edgesHighpine || !EDGES_HIGHPINE_IDS.includes(id));
export const edgesCardById = (id: string | null | undefined): EdgesCard | undefined => (id ? EDGES_CARDS.find((c) => c.id === id) : undefined);
