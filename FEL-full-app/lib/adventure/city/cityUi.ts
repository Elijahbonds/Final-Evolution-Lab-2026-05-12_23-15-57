/**
 * LANTERNSIDE: what the city page shows over the scene and what it asks of the scene (lane/city-shell, phase C1). Venice's
 * pattern (hubUi.ts): an external store React reads with useSyncExternalStore, written by the mode only when something changes.
 * The walk-up spot and the player's position are Venice's own stores (hubUi, hubPos), shared: one hub runs on a page.
 *
 *   district   the district the player stands in (the page's place line), written when it changes
 *   travel     a fast-travel ask from the page's map (a stop id), taken by the mode on its next frame
 *
 * Knobs (lib/feel-panel/knobs.ts, group "City · shell"):
 *   city.shellOn    1 = /play/city walks the city (new, the unlisted route only); 0 = a "coming soon" card back to Venice.
 *   city.streamOn   1 = the near rings stream by distance (new); 0 = every piece drawn near (the measuring control, not a way to play).
 */

import { feel } from '@/lib/feel-panel/feel';
import type { DoorsOn } from './cityDoors';
import { cityStormsideOn } from './cityRestoreLinks';   // lane/city-c7: city.stormside (its constant lives there, with city.restore)
import { homesCityOn, homesOn } from '@/lib/homes/knobs';   // lane/homes-cities
import type { LifePaint } from './cityLifePlaces';   // lane/city-c8

/** city.shellOn (owner card 2026-12-08: `/play/city` unlisted until measured; shipped on for the unlisted route only). */
export const CITY_SHELL_ON = 1;
/** city.streamOn: 1 = stream the near rings by distance; 0 = every piece near (the control). */
export const CITY_STREAM_ON = 1;

/** city.phoneParkQuiet: 1 = on a phone, while you are inside Venice's park, the far city and its landmarks are not drawn (at that
 *  distance, 200 m and more through Venice's haze, they are 70–99 % haze colour), so Venice inside the city draws exactly Venice's
 *  frame (its venice_hub phone row is at its limit: the two meshes measured +2 draws over it); they appear as you step onto the
 *  seam street. 0 = drawn there too. Desktop and TV always draw them. */
export const CITY_PHONE_PARK_QUIET = 1;
export const cityPhoneParkQuiet = (): boolean => feel('city.phoneParkQuiet', CITY_PHONE_PARK_QUIET) >= 0.5;

export const cityShellOn = (): boolean => feel('city.shellOn', CITY_SHELL_ON) >= 0.5;
export const cityStreamOn = (): boolean => feel('city.streamOn', CITY_STREAM_ON) >= 0.5;

// ── lane/city-c2 (phase C2 of docs/WORLD-LOCATIONS-SPEC.md §6; owner card 2026-12-08: the doors hoops first, drained doors open,
// party only, the City chip once measured). Group "City · doors". Every switch's 0 = the C1 shell exactly. ─────────────────────

/** city.doorsHoops: 1 = the hoops doors (the Commons Courts, Blossom Park Court, the Lantern Gym, the Physics Arena's door). */
export const CITY_DOORS_HOOPS = 1;
/** city.doorsStory: 1 = the Garden Gate (the Sanctuary) and the gate ring's two dark arches say what they are. */
export const CITY_DOORS_STORY = 1;
/** city.darkArches: 1 = a dark arch, with its name, at every place of the city not built yet (none opens anything). */
export const CITY_DARK_ARCHES = 1;
/** city.returnExits: 1 = the story's gates, the boat and the Sanctuary come back to the city (0 = C1: back to Venice or Play). */
export const CITY_RETURN_EXITS = 1;
/** city.partySeat: 1 = "Play with your party" on the city's courts (the party's host; your party only, no strangers). */
export const CITY_PARTY_SEAT = 1;
/** city.playChip: 1 = the City chip on Play (owner card 2026-12-08: only once /play/city is measured inside its phone row).
 *  Shipped 1 (lane/city-c2, 2026-12-15): measured with phoneSharpen on, every place inside the `city` row both ways (FEEL-PANEL.md). */
export const CITY_PLAY_CHIP = 1;

export const cityDoorsHoopsOn = (): boolean => feel('city.doorsHoops', CITY_DOORS_HOOPS) >= 0.5;
export const cityDoorsStoryOn = (): boolean => feel('city.doorsStory', CITY_DOORS_STORY) >= 0.5;
export const cityDarkArchesOn = (): boolean => feel('city.darkArches', CITY_DARK_ARCHES) >= 0.5;
export const cityReturnExitsOn = (): boolean => feel('city.returnExits', CITY_RETURN_EXITS) >= 0.5;
export const cityPartySeatOn = (): boolean => feel('city.partySeat', CITY_PARTY_SEAT) >= 0.5;
export const cityPlayChipOn = (): boolean => feel('city.playChip', CITY_PLAY_CHIP) >= 0.5;
// ── lane/city-c3 (phase C3 of docs/WORLD-LOCATIONS-SPEC.md §6, "the real services"; owner 2026-12-07 pick 4 "Real services" and
// card 2026-12-08 pick 6, the doors' order). Group "City · services". 0 = C2's city exactly. ──────────────────────────────────

/** city.services: 1 = the real services' doors (Hearth Market, Dawnline Campus, the Fitness Trail, the Callboard, the Inkstand) on
 *  their dark arches' slots, each card opening its real pages, and the "Back to the city" chip on those pages when the city opened
 *  them. 0 = their dark arches (C2) and no chip. Shipped 1 (lane/city-c3): measured inside the `city` phone row (FEEL-PANEL.md). */
export const CITY_SERVICES = 1;
export const cityServicesOn = (): boolean => feel('city.services', CITY_SERVICES) >= 0.5;
// ── lane/city-c4a (phase 4 of docs/WORLD-LOCATIONS-SPEC.md §6, part A: the arts and the party; owner card 2026-12-08 pick 6). Group
// "City · arts". 0 = C3's city exactly. ─────────────────────────────────────────────────────────────────────────────────────────

/** city.arts: 1 = Soundcheck Row's eight, Venice's stage, screen and arcade, and the Commons' lawn, bandshell and clubhouse as lit
 *  façades with cards that open their games and pages (cityArts.ts); 0 = their dark arches (Venice's three: nothing). */
export const CITY_ARTS = 1;   // lane/city-flip: shipped 1, measured inside the city phone row with every switch on (FEEL-PANEL.md "city-flip")
export const cityArtsOn = (): boolean => feel('city.arts', CITY_ARTS) >= 0.5;
/** city.artsRooms: 1 = the nine arts places the spec calls interiors have a room behind their door (the shared interior kit); 0 = the
 *  façade and its card only (C3's rule). Needs city.arts. */
export const CITY_ARTS_ROOMS = 1;   // lane/city-flip: shipped 1, measured inside the city phone row with every switch on (FEEL-PANEL.md "city-flip")
export const cityArtsRoomsOn = (): boolean => cityArtsOn() && feel('city.artsRooms', CITY_ARTS_ROOMS) >= 0.5;
// ── lane/city-c5 (phase 5 of docs/WORLD-LOCATIONS-SPEC.md §6: sports grounds and the fighting quarter). Group "City · sports".
// 0 = today's city exactly. ─────────────────────────────────────────────────────────────────────────────────────────────────

/** city.sports: 1 = Venice's ten V4 spots on the seam street, Floodlight Hill's five, Cedar Steps' five and the Pitch-and-Putt as
 *  lit façades with cards that open their existing games and pages (citySports.ts); 0 = their dark arches (Venice's ten: nothing). */
export const CITY_SPORTS = 1;   // lane/city-flip: shipped 1, measured inside the city phone row with every switch on (FEEL-PANEL.md "city-flip")
export const citySportsOn = (): boolean => feel('city.sports', CITY_SPORTS) >= 0.5;
/** city.sportsRooms: 1 = the five sports places the spec calls interiors have a room behind their door (the shared interior kit);
 *  0 = the façade and its card only. Needs city.sports. */
export const CITY_SPORTS_ROOMS = 1;   // lane/city-flip: shipped 1, measured inside the city phone row with every switch on (FEEL-PANEL.md "city-flip")
export const citySportsRoomsOn = (): boolean => citySportsOn() && feel('city.sportsRooms', CITY_SPORTS_ROOMS) >= 0.5;

// ── lane/city-c6 (phase 6 of docs/WORLD-LOCATIONS-SPEC.md §6: wheels and edges). Group "City · edges". 0 = today's city exactly. ───

/** city.edges: 1 = Harborline's circuit, garage and freight yard, the Airfield and the Cable Car as lit façades with cards that open
 *  their modes, and a start grid for every racing route in the city (cityEdges.ts); 0 = their dark arches and no grid. Shipped 1
 *  (lane/city-c6): measured inside the `city` phone row at every spot it draws (FEEL-PANEL.md, city-c6); Highpine's two wait below. */
export const CITY_EDGES = 1;
export const cityEdgesOn = (): boolean => feel('city.edges', CITY_EDGES) >= 0.5;
/** city.edgesRooms: 1 = Pit Row Garage and the Cable Car have a room behind their door (the shared interior kit); 0 = the façade and
 *  its card only. Needs city.edges. Shipped 1 (lane/city-c6): both rooms measured far inside the row (42 / 17 at worst). */
export const CITY_EDGES_ROOMS = 1;
export const cityEdgesRoomsOn = (): boolean => cityEdgesOn() && feel('city.edgesRooms', CITY_EDGES_ROOMS) >= 0.5;
/** city.edgesHighpine: 1 = Highpine's two too (the Cable Car and its grid); 0 = the Cable Car stays a dark arch and Highpine has no grid
 *  (Venice is drawn from Highpine: over the `city` phone row before city-cull's Venice cull, inside it since). Needs city.edges. */
export const CITY_EDGES_HIGHPINE = 1;   // lane/city-flip: shipped 1, measured inside the city phone row with every switch on (FEEL-PANEL.md "city-flip")
export const cityEdgesHighpineOn = (): boolean => cityEdgesOn() && feel('city.edgesHighpine', CITY_EDGES_HIGHPINE) >= 0.5;

/** C2's switches for the city's world and view (read once per load: what is drawn and what is solid always agree). */
/** The switches (drained false: the life level is read where the city runs, cityLife.ts cityDoorsLive — this module stays lean).
 *  lane/city-c3: and `services`. */
export const cityDoorsOn = (): DoorsOn => ({
  hoops: cityDoorsHoopsOn(), story: cityDoorsStoryOn(), dark: cityDarkArchesOn(), drained: false, services: cityServicesOn(),
  cards: cityCardsOn(), nexus: cityNexusOn(), promos: cityPromosOn(),   // lane/city-c4b
  ...(cityArtsOn() ? { arts: true } : {}),   // lane/city-c4a: arts (absent while off: C3's switches exactly)
  ...(citySportsOn() ? { sports: true } : {}),   // lane/city-c5: sports (absent while off: today's switches exactly)
  ...(cityEdgesOn() ? { edges: true, ...(cityEdgesHighpineOn() ? { edgesHighpine: true } : {}) } : {}),   // lane/city-c6: edges (absent while off)
  ...(cityStormsideOn() ? { stormside: true } : {}),   // lane/city-c7: Stormside's six (absent while off)
  ...(homesOn() ? { home: true } : {}),   // lane/homes-cities: your plot (absent while off)
  ...(homesCityOn() ? { street: true } : {}),   // lane/homes-cities: the street of templates
  ...(cityLifeOn() ? { life: true } : {}),   // lane/city-c8: phase 8 (absent while off: today's switches exactly)
});

// ── lane/city-c4b (phase 4 of docs/WORLD-LOCATIONS-SPEC.md §6, part B: the cards, the Nexus and the house screens). Group
// "City · cards and Nexus". Each 0 = today's city (C3's) exactly. ─────────────────────────────────────────────────────────────

/** city.cards: 1 = Evolution Hall [PLACEHOLDER] and its wings (the Frame Walls, the Print Studio, the Challenge Kiosks, the Teacher
 *  Wing, the Made by Players stand) as doors on their dark arches' slots, each opening the real card pages. */
export const CITY_CARDS = 1;
/** city.nexus: 1 = the Nexus [PLACEHOLDER] campus shell: the campus, the classroom and the help desk open to all; the benches and
 *  rooms behind the Studio's own gates say "open soon" to anyone outside its audience. */
export const CITY_NEXUS = 1;   // lane/city-finish: 1 — the far mesh's hidden faces left out (city.farTrim) make room under its 4500 cap (city-flip: 4532 drained with the arts), and its frames measured inside the city row (FEEL-PANEL.md "city-finish")
/** city.promos: 1 = the Broadcast House [PLACEHOLDER], the Show Board, billboards, stop panels and the Tall Screen, showing FEL's own
 *  house promos (program-guide pickCityPromo; no ads, no tracking). */
export const CITY_PROMOS = 1;
export const cityCardsOn = (): boolean => feel('city.cards', CITY_CARDS) >= 0.5;
export const cityNexusOn = (): boolean => feel('city.nexus', CITY_NEXUS) >= 0.5;
export const cityPromosOn = (): boolean => feel('city.promos', CITY_PROMOS) >= 0.5;

// ── lane/city-c8 (phase 8 of docs/WORLD-LOCATIONS-SPEC.md §6, "Life I: people", WITHOUT the channel on the city's screens: owner
// pick 2026-12-16 "game-life"). Group "City · life". 0 = today's city exactly. ────────────────────────────────────────────────

/** city.lifeNpcs: 1 = people with day schedules at the courts, Blossom Park's bench and the square (the shipped crowd and the
 *  court-life hooper, no new art), the posters and the trophy case by the court doors, and phase 8's five places on their dark
 *  arches' slots and the seam street: the Legends Wall, the Walk of Fame, the Voice Booth Wall, the Radio Tower and the Made-Game
 *  Portals (cityLifeLinks.ts; CARD-SAFE-1 and SPEC-THE-MIC hold there). 0 = their dark arches, nobody added. Ships 1: measured inside
 *  the `city` phone row at every spot it draws (docs/FEEL-PANEL.md, "city-c8"). */
export const CITY_LIFE_NPCS = 1;
export const cityLifeOn = (): boolean => feel('city.lifeNpcs', CITY_LIFE_NPCS) >= 0.5;
/** city.lifePhonePeople: 1 = a phone draws the people too (a few a stand, one body, only near you); 0 = a phone gets the places,
 *  posters and walls but no people. Needs city.lifeNpcs. Desktop and TV always draw them. */
export const CITY_LIFE_PHONE_PEOPLE = 1;
export const cityLifePhonePeopleOn = (): boolean => cityLifeOn() && feel('city.lifePhonePeople', CITY_LIFE_PHONE_PEOPLE) >= 0.5;

export interface CityUiState { district: string | null }

class CityUi {
  private state: CityUiState = { district: null };
  private travelAsk: string | null = null;
  private readonly listeners = new Set<() => void>();
  getSnapshot = (): CityUiState => this.state;
  subscribe = (fn: () => void): (() => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; };
  setDistrict(id: string | null): void {
    if (id === this.state.district) return;
    this.state = { district: id };
    this.listeners.forEach((fn) => fn());
  }
  /** The page's map: go to a stop. The mode takes it on its next frame. */
  travel(stop: string): void { this.travelAsk = stop; }
  takeTravel(): string | null { const t = this.travelAsk; this.travelAsk = null; return t; }
  reset(): void { this.travelAsk = null; this.setDistrict(null); }
  /** lane/city-c8: the walls' frames as the page's cards paint them (the mode repaints its near mesh when this changes; kept across
   *  a reset, so a mode mounted after the cards arrived still paints them). */
  lifePaint: LifePaint | null = null;
  paintLife(p: LifePaint): void { this.lifePaint = p; }
  /** lane/city-c8: the mode draws the city for a phone (no pickup run: the court card does not claim one). */
  lifePhone = false;
}

export const cityUi = new CityUi();
