/**
 * LANTERNSIDE, PHASE C4 PART A — the arts and the party: the cards (lane/city-c4a; docs/WORLD-LOCATIONS-SPEC.md §6 phase 4 "Arts,
 * party, cards and Nexus", §3.2, §3.4, §3.5; owner card 2026-12-08 pick 6: the doors in the order hoops → the real services → the
 * arts, the cards and the Nexus).
 *
 * Each card is a place of the spec (docs/world-locations.json, phase 4): Soundcheck Row's eight (Groove Academy, The Cypher, The Read,
 * The Scene Vault, Deep Crates, the Maker Loft, The Chair, the Night Rooftop Court), Venice's stage, screen and arcade, and the
 * Commons' lawn, bandshell and clubhouse. It names the place, says one line of what it is, and offers the place's EXISTING games and
 * pages, one tap each (C3's card: cityServiceLinks.ServiceCard, with `mode` on a game's button so it reads as the Play shelf does and
 * its end screen brings you back). A route the app does not have yet (`/create/scene`, `/create/music`) is not offered; a page a
 * server switch keeps closed (the Homebrew Shelf) is offered only while it is on. Each page keeps its own gates (sign-in, age): the
 * card only opens it.
 *
 * `unlock`: the place's story gate (the spec card's `story:` flag). Under env-restore's life level (`world.lifeOn`, shipped 0) a place
 * whose flag is unset is drawn drained and its card says so — and its door still opens every game (owner card 2026-12-08, pick 3: the
 * Lantern Gym's rule, C2). Core places are never drained (owner 2026-12-15).
 *
 * Pure data: type imports only.
 */

import type { ServiceCard, ServiceOpen } from './cityServiceLinks';

export interface ArtsOpen extends ServiceOpen {
  /** A MODE_INFO key: a game (the button names it as the shelf does; its end screen brings you back to the city). */
  mode?: string;
}

/** How the façade stands: a lit door in a building's face, an open-air stand, a shell stage, an outdoor screen, a kiosk building. */
export type ArtsLook = 'door' | 'stand' | 'shell' | 'stage' | 'screen' | 'kiosk' | 'house';

export interface ArtsCard extends Omit<ServiceCard, 'look' | 'opens'> {
  look: ArtsLook;
  opens: readonly ArtsOpen[];
  /** The story flag that relights it (the spec card's `story:` unlock, without the prefix); absent = core (never drained). */
  unlock?: string;
  /** Shown while drained: the door still opens (pick 3). */
  drained?: string;
  /** It has a room behind its door (the spec card's `interior`), built from the shared interior kit. */
  room: boolean;
}

const CH1 = 'Its lights come back with Chapter 1. The door is open now.';
const CH2 = 'Its lights come back with Chapter 2. The door is open now.';

export const ARTS_CARDS: readonly ArtsCard[] = [
  // ── Venice Beach (§3.2): Venice's V3 spots, standing on the seam street out of Venice's park ──
  {
    id: 'ven.stage', name: 'The Boardwalk Stage', district: 'venice', look: 'stage', room: false,
    line: 'An open stage on the boardwalk, a speaker stack beside it.',
    opens: [
      { mode: 'dance', label: 'The Cypher', href: '/play/dance' }, { mode: 'music', label: 'Groove Academy', href: '/play/music' },
      { mode: 'acting', label: 'The Read', href: '/play/acting' },
    ],
    colors: { frame: '#6A4A32', awning: '#7A3FA0', lit: '#FFD27A' },
  },
  {
    id: 'ven.screen', name: 'The Screen (outdoor)', district: 'venice', look: 'screen', room: false,
    line: 'A big screen over the sand.',
    opens: [{ mode: 'whoSceneIt', label: 'Spot the Scene', href: '/play/who-scene-it' }],
    colors: { frame: '#2E2A3A', awning: '#4A3F8A', lit: '#BFD8FF' },
  },
  {
    id: 'ven.arcade', name: 'The Boardwalk Arcade', district: 'venice', look: 'kiosk', room: true,
    line: 'A neon arcade of cabinets.',
    opens: [
      { mode: 'brainBrawl', label: 'Brain Brawl', href: '/play/brain-brawl' },
      { label: 'The Homebrew Shelf', href: '/play/gb-shelf', flag: 'gbShelf' },
    ],
    colors: { frame: '#3A2A5A', awning: '#D0478F', lit: '#7FFFE8' },
  },
  // ── The Commons (§3.4) ──
  {
    id: 'com.lawn', name: 'The Picnic Lawn', district: 'commons', look: 'stand', room: false,
    line: 'Picnic tables under a big tree: room for the whole party.',
    opens: [{ label: 'Your party', href: '/party' }, { label: 'Play with friends', href: '/play/party' }],
    colors: { frame: '#6B5A3E', awning: '#4E7E40', lit: '#F2E6C9' },
  },
  {
    id: 'com.bandshell', name: 'The Bandshell', district: 'commons', look: 'shell', room: false,
    line: 'A shell stage with a big screen and the lawn for seats.',
    opens: [
      { label: 'The big screen', href: '/host' }, { mode: 'brainBrawl', label: 'Brain Brawl', href: '/play/brain-brawl' },
      { mode: 'whoSceneIt', label: 'Spot the Scene', href: '/play/who-scene-it' },
    ],
    colors: { frame: '#E8E2D4', awning: '#3F7FA3', lit: '#FFE9B8' },
  },
  {
    id: 'com.clubhouse', name: 'The Clubhouse', district: 'commons', look: 'house', room: true,
    line: 'A low wooden clubhouse: lockers and the squad board.',
    note: 'Each squad page shows its own members only.',
    opens: [{ label: 'Squads', href: '/squads' }, { label: 'Your team', href: '/team' }],
    colors: { frame: '#5A4632', awning: '#2E6A4A', lit: '#FFF0C8' },
  },
  // ── Soundcheck Row (§3.5) ──
  {
    id: 'sr.studio', name: 'Groove Academy (music studio)', district: 'soundcheck', look: 'door', room: true,
    line: 'A brick studio with a lit ON AIR sign: a desk, pads and speakers.',
    opens: [{ mode: 'music', label: 'Groove Academy', href: '/play/music' }, { label: 'The timing booth', href: '/play/calibrate' }],
    colors: { frame: '#7A3A2A', awning: '#8A3FD0', lit: '#FFD27A' },
    unlock: 'chapter.ch01.done', drained: CH1,
  },
  {
    id: 'sr.cypher', name: 'The Cypher (dance studio)', district: 'soundcheck', look: 'door', room: true,
    line: 'A garage with roll-up doors: a sprung floor and a mirror wall.',
    opens: [{ mode: 'dance', label: 'The Cypher', href: '/play/dance' }],
    colors: { frame: '#5A5F66', awning: '#E0457B', lit: '#7FE7FF' },
    unlock: 'chapter.ch01.done', drained: CH1,
  },
  {
    id: 'sr.theatre', name: 'The Read (theatre)', district: 'soundcheck', look: 'door', room: true,
    line: 'A small black-box theatre with a marquee.',
    opens: [{ mode: 'acting', label: 'The Read', href: '/play/acting' }],
    colors: { frame: '#2A2A2E', awning: '#8A1F2E', lit: '#FFE6A8' },
    unlock: 'chapter.ch02.done', drained: CH2,
  },
  {
    id: 'sr.cinema', name: 'The Scene Vault (cinema)', district: 'soundcheck', look: 'door', room: true,
    line: 'An old cinema with a vertical sign and one screen.',
    opens: [{ mode: 'whoSceneIt', label: 'Spot the Scene', href: '/play/who-scene-it' }],
    colors: { frame: '#3A1E24', awning: '#C0392B', lit: '#FFF1C2' },
    unlock: 'chapter.ch02.done', drained: CH2,
  },
  {
    id: 'sr.records', name: 'Deep Crates (record shop)', district: 'soundcheck', look: 'door', room: true,
    line: 'A narrow shop with sleeves in the window: crates and a listening booth.',
    opens: [{ mode: 'music', label: 'Your songs in Groove Academy', href: '/play/music' }],
    colors: { frame: '#4A3A5A', awning: '#2E8A8A', lit: '#FFE0A0' },
    unlock: 'chapter.ch01.done', drained: CH1,
  },
  {
    id: 'sr.maker', name: 'The Maker Loft', district: 'soundcheck', look: 'door', room: true,
    line: 'A warehouse loft with big windows and workbenches.',
    opens: [{ label: 'Create', href: '/create' }, { label: 'The Creator hub', href: '/creator' }],
    colors: { frame: '#5A5048', awning: '#2E7FB8', lit: '#E8F6FF' },
  },
  {
    id: 'sr.chair', name: 'The Chair (barber and stylist)', district: 'soundcheck', look: 'door', room: true,
    line: 'A barber pole and a stylist\'s window: two chairs and a rail of clothes.',
    opens: [{ label: 'The Closet', href: '/closet' }, { label: 'Your look', href: '/creator' }],
    colors: { frame: '#3A2E28', awning: '#B8432E', lit: '#FFF6E0' },
  },
  {
    id: 'sr.rooftop', name: 'The Night Rooftop Court', district: 'soundcheck', look: 'door', room: false,
    line: 'The goods lift up to a court on the warehouse roof.',
    opens: [
      { mode: 'hoops1v1', label: 'Ones', href: '/play/onevone?location=rooftop' },
      { mode: 'hoops3v3', label: 'Threes', href: '/play/threevthree?location=rooftop' },
    ],
    colors: { frame: '#3A3D44', awning: '#FFD166', lit: '#FFE9A8' },
    unlock: 'chapter.ch02.done', drained: CH2,
  },
];

export const ARTS_IDS: readonly string[] = ARTS_CARDS.map((c) => c.id);
export const artsCardById = (id: string | null | undefined): ArtsCard | undefined => (id ? ARTS_CARDS.find((c) => c.id === id) : undefined);
/** Venice's three stand on the seam street (cityArts.VENICE_ARTS); the others on their dark arches' slots. */
export const isVeniceArts = (id: string): boolean => id.startsWith('ven.');
