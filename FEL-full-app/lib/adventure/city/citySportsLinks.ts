/**
 * LANTERNSIDE, PHASE 5 — sports grounds and the fighting quarter: the cards (lane/city-c5; docs/WORLD-LOCATIONS-SPEC.md §6 phase 5,
 * §3.2, §3.4, §3.8, §3.9; owner 2026-12-07 pick 1 "World first, menus stay" and card 2026-12-08: drained doors still open their game).
 *
 * Each card is a phase-5 place of the spec (docs/world-locations.json): Venice's ten V4 spots (the Bowl, the Break, the Nets, Beach
 * Bowl, Beach Pitch, the Paddle Courts, the Start Line, the Ring, the Weight Pen, the Sandlot), Floodlight Hill's five (Triumph Arena,
 * Floodlight Stadium, Hilltop Ballpark, the Clay Courts, the Hall of Banners), Cedar Steps' five (Cedar Dojo, the Ring Hall, the Neon
 * Cage, the Tournament Yard, Canopy Court) and the Commons' Pitch-and-Putt. It names the place, says one line of what it is, and
 * offers the place's EXISTING games and pages, one tap each (C4a's card: `mode` on a game's button, so it reads as the Play shelf does
 * and its end screen brings you back beside the door). A query is added only where the mode already reads it: a place look
 * (`?place=`, lib/babylon/nexus/placeLooks.ts), a combat arena (`?arena=`, lib/babylon/combat/arenas.ts) or a court location
 * (`?location=`, lib/babylon/nexus/courtLocations.ts). No mode file changes to be opened.
 *
 * Gates stay the page's own (owner rules: kids follow the age rules; never add or loosen a gate). The combat modes check sign-in and
 * the account's birth date on their own pages (the body fight is 18+, FN-BOX-1); Triumph Arena's page serves a teen the practice
 * Arena (ARENA-AGE-1). The card says so and the page decides: the city opens the page exactly as the Play shelf does.
 *
 * `unlock`: the place's story gate (the spec card's `story:` flag). Under env-restore's life level (`world.lifeOn`, shipped 0) a place
 * whose flag is unset is drawn drained and its card says so — and its door still opens every game (owner card 2026-12-08, pick 3: the
 * Lantern Gym's rule, C2). Venice's places are core: never drained (owner 2026-12-15).
 *
 * Every name is the spec's (owner card 2026-12-08: the drafted names). Pure data: type imports only.
 */

import type { ArtsOpen } from './cityArtsLinks';
import type { ServiceCard } from './cityServiceLinks';

export type SportsOpen = ArtsOpen;

/**
 * How the façade stands (citySports.sportsDoorBoxes draws each):
 *   spot   Venice's V4 spots on the seam street: a board on two posts under a little roof, with the sport's own prop beside it
 *   gate   a venue's gate in its wall: a wide lit frame, a sign band over it, banners or a turnstile row
 *   door   a lit door in a building's face (the dark arch's own boxes, re-coloured)
 *   dojo   the dojo's door under a deep shrine roof, a lantern each side
 *   house  a low hall behind its door (the Ring Hall)
 *   stair  a basement stair head with a neon-lit door (the Neon Cage)
 *   torii  a gate of two posts and two beams, a gravel ring behind it (the Tournament Yard)
 *   court  a court's gate: a header on two posts, the court painted behind it (the Clay Courts, Canopy Court)
 *   tee    the first tee: a hole board, a tee box, a putting green and its flag (the Pitch-and-Putt)
 */
export type SportsLook = 'spot' | 'gate' | 'door' | 'dojo' | 'house' | 'stair' | 'torii' | 'court' | 'tee';

/** The sport's own small prop beside a Venice spot's board. */
export type SpotProp = 'ramp' | 'board' | 'net' | 'goalposts' | 'goal' | 'paddle' | 'startline' | 'ring' | 'rack' | 'backstop';

export interface SportsCard extends Omit<ServiceCard, 'look' | 'opens'> {
  look: SportsLook;
  opens: readonly SportsOpen[];
  /** The story flag that relights it (the spec card's `story:` unlock, without the prefix); absent = core (never drained). */
  unlock?: string;
  /** Shown while drained: the door still opens (pick 3). */
  drained?: string;
  /** It has a room behind its door (the spec card's `interior`), built from the shared interior kit (city.sportsRooms). */
  room: boolean;
  /** A Venice spot's prop. */
  prop?: SpotProp;
}

const CH1 = 'Its lights come back with Chapter 1. The door is open now.';
const CH3 = 'Its lights come back with Chapter 3. The door is open now.';
/** The combat modes' own rule, said on their cards (the pages check it; the city never does). */
const FIGHT_NOTE = 'Each fight keeps its own sign-in and age rules on its own page.';

export const SPORTS_CARDS: readonly SportsCard[] = [
  // ── Venice Beach (§3.2): the V4 spots, on the seam street out of Venice's park (Venice's park is Venice's own code) ──
  {
    id: 'ven.skate', name: 'The Bowl (skate park)', district: 'venice', look: 'spot', prop: 'ramp', room: false,
    line: 'A concrete bowl and a street section by the sand.',
    opens: [{ mode: 'skateboarding', label: 'Venice Lines', href: '/play/skateboard' }],
    colors: { frame: '#6E6A72', awning: '#8E8A94', lit: '#E8E4EC' },
  },
  {
    id: 'ven.bowl', name: 'Beach Bowl', district: 'venice', look: 'spot', prop: 'goalposts', room: false,
    line: 'A gridiron drawn on the sand, palms on the sideline.',
    opens: [{ mode: 'football', label: 'Breakaway', href: '/play/football?place=beach-bowl' }],
    colors: { frame: '#7A6040', awning: '#CDB27A', lit: '#FFF1C8' },
  },
  {
    id: 'ven.nets', name: 'The Nets (beach volleyball)', district: 'venice', look: 'spot', prop: 'net', room: false,
    line: 'Two sand courts with nets, a lifeguard tower behind.',
    opens: [{ mode: 'volleyball', label: 'Beach Rally', href: '/play/volleyball' }],
    colors: { frame: '#8A6A40', awning: '#E0C88F', lit: '#FFF6DC' },
  },
  {
    id: 'ven.pitch', name: 'Beach Pitch', district: 'venice', look: 'spot', prop: 'goal', room: false,
    line: 'A small pitch by the water with one goal and a keeper who stays all day.',
    opens: [{ mode: 'soccer', label: 'Twelve Yards', href: '/play/soccer?place=beach-pitch' }],
    colors: { frame: '#5A6A40', awning: '#C9B77A', lit: '#EAF6DC' },
  },
  {
    id: 'ven.ring', name: 'The Ring (outdoor gym)', district: 'venice', look: 'spot', prop: 'ring', room: false,
    line: 'A raised ring at the outdoor gym. The fighting quarter holds their indoor homes.',
    note: FIGHT_NOTE,
    opens: [
      { mode: 'karateVersus', label: 'Rival Rounds', href: '/play/karate-vs' }, { mode: 'mixedcombat', label: 'Ring\'s Edge', href: '/play/mixedcombat' },
      { mode: 'duel', label: 'Duel', href: '/play/duel' }, { mode: 'showdown', label: 'Showdown', href: '/play/showdown' },
    ],
    colors: { frame: '#5A3A34', awning: '#B5463A', lit: '#FFE3D0' },
  },
  {
    id: 'ven.weights', name: 'The Weight Pen', district: 'venice', look: 'spot', prop: 'rack', room: false,
    line: 'Racks and bars under the sun.',
    opens: [{ label: 'Train', href: '/train' }],
    colors: { frame: '#4A4E56', awning: '#8A6A3A', lit: '#F2E6C9' },
  },
  {
    id: 'ven.paddle', name: 'The Paddle Courts', district: 'venice', look: 'spot', prop: 'paddle', room: false,
    line: 'Small hard courts with low walls.',
    opens: [{ mode: 'tennis', label: 'Match Point', href: '/play/tennis' }, { mode: 'tiebreak', label: 'Tiebreak Blitz', href: '/play/tiebreak' }],
    colors: { frame: '#2E5A3E', awning: '#3F8F5A', lit: '#E6F6EA' },
  },
  {
    id: 'ven.bikepath', name: 'The Start Line (bike path)', district: 'venice', look: 'spot', prop: 'startline', room: false,
    line: 'A painted start line on the bike path.',
    opens: [{ mode: 'sprint', label: 'Beach Sprint', href: '/play/sprint?place=beach-dash' }],
    colors: { frame: '#3A3F46', awning: '#3B6BB5', lit: '#E8F0FF' },
  },
  {
    id: 'ven.sandlot', name: 'The Sandlot', district: 'venice', look: 'spot', prop: 'backstop', room: false,
    line: 'A dusty diamond with a backstop and a kids\' game you can join.',
    opens: [
      { mode: 'baseball', label: 'Baseball', href: '/play/baseball?place=sandlot' },
      { mode: 'derby', label: 'Moonshot Derby', href: '/play/derby?place=sandlot' },
    ],
    colors: { frame: '#6A5A3A', awning: '#9A8A4A', lit: '#F6EAC8' },
  },
  {
    id: 'ven.break', name: 'The Break (surf)', district: 'venice', look: 'spot', prop: 'board', room: false,
    line: 'The surf south of the pier, the lineup marked by a buoy.',
    opens: [{ mode: 'surfing', label: 'The Break', href: '/play/surf' }],
    colors: { frame: '#2F5A7A', awning: '#2F6F99', lit: '#DDF2FF' },
  },
  // ── Floodlight Hill (§3.8): the big stages, on the hill's venues (the Physics Arena is C2's door, frozen: not here) ──
  {
    id: 'fh.arena', name: 'Triumph Arena', district: 'floodlight', look: 'gate', room: true,
    line: 'A modern arena bowl: the duels, the contests on the big stage and the ladder.',
    note: 'The Practice Duels page keeps its own rules: a teen gets free practice duels there.',
    opens: [
      { label: 'Practice Duels', href: '/arena' }, { mode: 'dunkContest', label: 'Flight Night', href: '/play/dunk' },
      { mode: 'threePoint', label: 'Downtown', href: '/play/threepoint' }, { label: 'The ladder', href: '/ladder' },
    ],
    colors: { frame: '#3A4250', awning: '#5B8BD9', lit: '#FFF3C4' },
    unlock: 'chapter.ch03.done', drained: CH3,
  },
  {
    id: 'fh.banners', name: 'The Hall of Banners', district: 'floodlight', look: 'door', room: true,
    line: 'Inside the arena concourse: banners and trophy cases.',
    opens: [{ label: 'The ladder', href: '/ladder' }, { label: 'Weekly challenges', href: '/signature' }],
    colors: { frame: '#4A3A2A', awning: '#C9A23A', lit: '#FFE9B0' },
    unlock: 'chapter.ch03.done', drained: CH3,
  },
  {
    id: 'fh.stadium', name: 'Floodlight Stadium', district: 'floodlight', look: 'gate', room: false,
    line: 'A big stadium with a track round its pitch.',
    opens: [
      { mode: 'football', label: 'Breakaway', href: '/play/football' }, { mode: 'football', label: 'Breakaway in The Dome', href: '/play/football?place=dome-night' },
      { mode: 'soccer', label: 'Twelve Yards', href: '/play/soccer' }, { mode: 'sprint', label: 'Beach Sprint', href: '/play/sprint' },
      { mode: 'sprint', label: 'Beach Sprint, Night Meet', href: '/play/sprint?place=night-meet' }, { label: 'Live events', href: '/live' },
    ],
    colors: { frame: '#3A4048', awning: '#2E7D46', lit: '#F2FFF4' },
    unlock: 'chapter.ch03.done', drained: CH3,
  },
  {
    id: 'fh.ballpark', name: 'Hilltop Ballpark', district: 'floodlight', look: 'gate', room: false,
    line: 'A ballpark with a scoreboard over the outfield.',
    opens: [
      { mode: 'baseball', label: 'Baseball', href: '/play/baseball' },
      { mode: 'derby', label: 'Moonshot Derby, Night Game', href: '/play/derby?place=night-dome' },
    ],
    colors: { frame: '#4A3A30', awning: '#B5463A', lit: '#FFF1D8' },
    unlock: 'chapter.ch03.done', drained: CH3,
  },
  {
    id: 'fh.clay', name: 'The Clay Courts', district: 'floodlight', look: 'court', room: false,
    line: 'Red clay and grass courts behind a low gate.',
    opens: [
      { mode: 'tennis', label: 'Match Point on Red Clay', href: '/play/tennis?place=clay' },
      { mode: 'tennis', label: 'Match Point on The Lawn', href: '/play/tennis?place=grass' },
      { mode: 'tiebreak', label: 'Tiebreak Blitz on clay', href: '/play/tiebreak?place=clay' },
    ],
    colors: { frame: '#5A4A3A', awning: '#B5502A', lit: '#FFF1E6' },
    unlock: 'chapter.ch03.done', drained: CH3,
  },
  // ── Cedar Steps (§3.9): the fighting quarter on the wooded hill ──
  {
    id: 'cs.dojo', name: 'Cedar Dojo', district: 'cedar', look: 'dojo', room: true,
    line: 'A shrine-roofed dojo at the top of the steps: a wooden floor, paper walls.',
    note: FIGHT_NOTE,
    opens: [
      { mode: 'karateEndless', label: 'The Hundred', href: '/play/karate' },
      { mode: 'karateVersus', label: 'Rival Rounds', href: '/play/karate-vs?arena=dojo' },
    ],
    colors: { frame: '#5A3A2A', awning: '#8A2E24', lit: '#FFE2A8' },
    unlock: 'chapter.ch01.done', drained: CH1,
  },
  {
    id: 'cs.ringhall', name: 'The Ring Hall', district: 'cedar', look: 'house', room: true,
    line: 'A hall at the steps\' bend with a ring inside.',
    note: FIGHT_NOTE,
    opens: [{ mode: 'mixedcombat', label: 'Ring\'s Edge', href: '/play/mixedcombat' }],
    colors: { frame: '#6A5040', awning: '#B5463A', lit: '#FFE6C8' },
    unlock: 'chapter.ch01.done', drained: CH1,
  },
  {
    id: 'cs.cage', name: 'The Neon Cage', district: 'cedar', look: 'stair', room: true,
    line: 'A basement door with neon: the octagon of ropes below.',
    note: FIGHT_NOTE,
    opens: [{ mode: 'duel', label: 'Duel', href: '/play/duel?arena=cage' }],
    colors: { frame: '#2A2E38', awning: '#22D3EE', lit: '#BFF6FF' },
    unlock: 'chapter.ch01.done', drained: CH1,
  },
  {
    id: 'cs.yard', name: 'The Tournament Yard', district: 'cedar', look: 'torii', room: false,
    line: 'A shrine courtyard ring for the tournaments.',
    note: FIGHT_NOTE,
    opens: [{ mode: 'showdown', label: 'Showdown', href: '/play/showdown' }],
    colors: { frame: '#A8322A', awning: '#3A2A24', lit: '#D8CFC0' },
    unlock: 'chapter.ch01.done', drained: CH1,
  },
  {
    id: 'cs.canopy', name: 'Canopy Court', district: 'cedar', look: 'court', room: false,
    line: 'A court in the trees at the forest edge. Moss calls the games.',
    opens: [
      { mode: 'hoops1v1', label: 'Ones', href: '/play/onevone?location=canopy' },
      { mode: 'hoops3v3', label: 'Threes', href: '/play/threevthree?location=canopy' },
    ],
    colors: { frame: '#4A5A34', awning: '#6E8A3A', lit: '#EAF6D8' },
    unlock: 'chapter.ch01.done', drained: CH1,
  },
  // ── The Commons (§3.4) ──
  {
    id: 'com.green', name: 'The Pitch-and-Putt', district: 'commons', look: 'tee', room: false,
    line: 'Nine short holes along the park edge. The first tee is here.',
    opens: [{ mode: 'golf', label: 'The Loop', href: '/play/golf' }],
    colors: { frame: '#5A4632', awning: '#3B8A4E', lit: '#F2F6E0' },
    unlock: 'chapter.ch01.done', drained: CH1,
  },
];

export const SPORTS_IDS: readonly string[] = SPORTS_CARDS.map((c) => c.id);
export const sportsCardById = (id: string | null | undefined): SportsCard | undefined => (id ? SPORTS_CARDS.find((c) => c.id === id) : undefined);
/** Venice's ten stand on the seam street (citySports.VENICE_SPORTS); the rest on their dark arches' slots. */
export const isVeniceSports = (id: string): boolean => id.startsWith('ven.');
/** The sports' places that are city places (not Venice's): their dark arches give way to them while `city.sports` is on. */
export const SPORTS_CITY_IDS: readonly string[] = SPORTS_IDS.filter((id) => !isVeniceSports(id));
