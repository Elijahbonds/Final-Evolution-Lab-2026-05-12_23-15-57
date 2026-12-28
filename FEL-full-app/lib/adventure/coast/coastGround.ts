/**
 * QUALITY PASS 25 (audit Phase 15, third pass: "the Coast and islands as story ground") — the Coast described as GROUND that a
 * story, a helping event or a roaming group can be put on, as data. docs/COAST-AND-ISLANDS.md is the map in words.
 *
 *   what      the Coast & Islands zone already exists as geometry (zoneLayout.ts: a mainland beach, a harbour town, Palm Key,
 *             Reef Rock, Gull Key, a bridge, two wading lines). What it did not have is a list another system can read to ask
 *             "where can a scene stand, where is it safe to walk, what is at this place". This file is that list:
 *               places       ten named places, each with standable spots, what is there, how you get there, what it needs
 *               walk lines   polylines a person can walk end to end on the real ground (the test walks every metre of each)
 *               anchors      story anchors (for side stories), event spots (coastEvents.ts) and roaming-zone candidates
 *   read only everything is laid from zoneLayout's and zoneTown's own numbers and NOTHING there is changed. No new art, no
 *             new mesh, no new file to download: this is a description of ground that is already drawn.
 *   switch    `coast.ground` (ships 0). With it 0 `groundAnchors()` hands out nothing, so a system that asks gets an empty
 *             list and the Coast is exactly as before. The data itself is plain constants (the tests read them directly).
 *   tide      there is NO tide and no clock on the Coast today (CoastZoneMode has neither; the sandbar is "this zone's low
 *             water", always). So a place carries only the day parts it suits, from the device's clock (`coastPartAt`, the same
 *             four bands the city uses: the test holds the two together). A tide state would be new behaviour: an owner call.
 *   names     every name is the zone's own [PLACEHOLDER] name or the agent's draft: the owner names things in this game.
 *
 * Pure: no Babylon, no DOM, no storage. assumption: every spot, radius, yaw and line here is a first cut, unseen and unwalked
 * by a person (the tests hold them to the ground plan, not to anyone's eye).
 */

import { feel } from '@/lib/feel-panel/feel';
import type { RoamZone } from '@/lib/babylon/adventure/roam/data';
import { GULL_KEY, ISLANDS, SANDBANK, SANDBAR, SEA_Y, arrivalSpawn, surfaceY, walkable, zoneGrown } from './zoneLayout';
import { ALL_SPOTS, buildingTopAt } from './zoneTown';
import { ZONE_CREATURES } from './zoneCreatures';
import { reachableFrom } from './zoneWayfinding';

/** coast.ground: 1 = the Coast's anchors are handed to whoever asks (stories, events, roaming); 0 = nobody gets any. */
export const COAST_GROUND = 0;
export const coastGroundOn = (): boolean => feel('coast.ground', COAST_GROUND) >= 0.5;

// ── the day part (the device's clock; the Coast has no clock of its own) ───────────────────────────────────────────────────

export type CoastPart = 'morning' | 'midday' | 'evening' | 'night';
export const COAST_PARTS: readonly CoastPart[] = ['morning', 'midday', 'evening', 'night'];
/** The city's bands (cityLifePeople dayPartAt), restated so the Coast page does not load the city: 5–11, 11–16, 16–21, night. */
export function coastPartAt(hour: number): CoastPart {
  const h = Number.isFinite(hour) ? ((hour % 24) + 24) % 24 : 12;
  return h >= 5 && h < 11 ? 'morning' : h >= 11 && h < 16 ? 'midday' : h >= 16 && h < 21 ? 'evening' : 'night';
}
/** `?daypart=` (the city's own override, for a look at another hour) or the clock. */
export function coastPartOf(search: string, now: Date): CoastPart {
  try {
    const p = new URLSearchParams(search).get('daypart');
    if (p && (COAST_PARTS as readonly string[]).includes(p)) return p as CoastPart;
  } catch { /* the clock */ }
  return coastPartAt(now.getHours() + now.getMinutes() / 60);
}
/** Whole local days since 1970 (cityMemory dayOf's rule, restated; the test holds the two together). */
export function coastDayOf(now: Date): number {
  return Math.floor((now.getTime() - now.getTimezoneOffset() * 60000) / 86400000);
}

// ── the places ─────────────────────────────────────────────────────────────────────────────────────────────────────────────

export type Pt = readonly [x: number, z: number];
export type GroundKind = 'mainland' | 'town' | 'deck' | 'island' | 'shallows';
export interface GroundSpot { id: string; at: Pt; /** what a person standing here is beside or looking at */ note: string }
export interface GroundPlace {
  id: string;
  /** The zone's own placeholder name, or a draft. */
  name: string;
  kind: GroundKind;
  /** Its middle and roughly how far it reaches (m). */
  at: Pt;
  radius: number;
  /** One line: what it is like there (a writing note, not art direction that exists). */
  mood: string;
  /** How a person gets there today, on foot. */
  reach: string;
  /** The day parts it suits best (a hint for whoever places a scene). */
  parts: readonly CoastPart[];
  /** Only there while the zone is grown (coast.zoneGrow, ships 1). */
  grownOnly?: boolean;
  /** Dry or wadeable spots a person or a scene can stand on, clear of every spot ring and wall. */
  stand: readonly GroundSpot[];
  /** What is already there (existing spot ids from zoneTown / zoneLayout, creature ids from zoneCreatures). */
  has: readonly string[];
  /** What it would need drawn before it could carry a finished scene. */
  needsArt: string;
}

const palm = ISLANDS[0].at, reef = ISLANDS[1].at, gull = GULL_KEY.at;
/** Reef Rock's high ground. NOT its centre: the island's waterline wobbles with the angle, so at the very middle the terrain
 *  pinches (a step of about 2 m inside one metre, measured by this file's check). A spot stands a few metres off it. */
export const REEF_HIGH: Pt = [-119, 67];
/** Gull Key pinches at its middle the same way (about 0.6 m inside one metre): its spot stands 4 m off it. */
export const GULL_HIGH: Pt = [-258, 146];
const mid = (a: Pt, b: Pt, t: number): Pt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

export const COAST_PLACES: readonly GroundPlace[] = [
  { id: 'landing', name: '[PLACEHOLDER] The Landing', kind: 'deck', at: [64, 24], radius: 24,
    mood: 'Arrivals and goodbyes. Boards underfoot, the boat rocking at the far end.',
    reach: 'You arrive here: the boat from Venice (or from the city) ties up at its seaward end.', parts: ['morning', 'midday', 'evening', 'night'],
    stand: [{ id: 'landing.mid', at: [62, 24], note: 'Half way along the jetty, the sea on both sides.' }, { id: 'landing.foot', at: [84, 28], note: 'On the sand at the foot of the jetty, south side.' }],
    has: ['dock.venice', 'creature.shellhopper'],
    needsArt: 'A harbour worth arriving at: mooring posts, crates, a lamp. Today it is planks, posts and one boat.' },
  { id: 'town', name: '[PLACEHOLDER] The Harbour Town', kind: 'town', at: [128, 24], radius: 44,
    mood: 'One street, four houses and a market strip. Small enough that everyone knows everyone.',
    reach: 'Straight inland from the Landing along the street.', parts: ['morning', 'midday', 'evening'],
    stand: [{ id: 'town.street', at: [104, 24], note: 'The middle of the street, houses to the south, the market to the north.' }, { id: 'town.market', at: [118, 17], note: 'In front of the market stalls.' }, { id: 'town.top', at: [160, 24], note: 'The top of the street, looking back down to the sea.' }],
    has: ['npc.harbour', 'npc.kid', 'npc.vendor', 'kart.start'],
    needsArt: 'The houses are coloured boxes with gable roofs (stand-ins). The market is the shipped Venice boardwalk kit.' },
  { id: 'beach.north', name: 'The North Beach', kind: 'mainland', at: [78, -70], radius: 60,
    mood: 'Wide open sand, the net up, a long walk with the water beside you.',
    reach: 'North along the sand from the Landing, past the bridge.', parts: ['morning', 'midday', 'evening'],
    stand: [{ id: 'beach.north.net', at: [80, -30], note: 'Beside the beach net, courtside.' }, { id: 'beach.north.far', at: [76, -110], note: 'The quiet far end of the beach.' }],
    has: ['volley.net', 'npc.coach', 'creature.embergull'],
    needsArt: 'Nothing lives on the sand but palms and rocks: towels, driftwood and a lifeguard chair would make it a beach.' },
  { id: 'beach.south', name: 'The South Beach', kind: 'mainland', at: [84, 80], radius: 60,
    mood: 'Where the waves come in. Boards on the sand, salt in the air.',
    reach: 'South along the sand from the Landing.', parts: ['morning', 'midday', 'evening'],
    stand: [{ id: 'beach.south.break', at: [88, 54], note: 'Above the Break, watching the sets.' }, { id: 'beach.south.far', at: [84, 120], note: 'The far south sand.' }],
    has: ['surf.break'],
    needsArt: 'The surf spot is a ground ring and a stretched ball standing in for a board. No waves break on this shore yet.' },
  { id: 'backfield', name: 'The Back Field', kind: 'mainland', at: [182, -90], radius: 60,
    mood: 'Level grass behind the dunes, out of sight of the water. Room to run.',
    reach: 'Inland over the dunes from either beach, or up the street and turn.', parts: ['morning', 'midday', 'evening', 'night'],
    stand: [{ id: 'backfield.north', at: [182, -100], note: 'Open grass, the dunes to the west.' }, { id: 'backfield.south', at: [182, 110], note: 'Open grass south of the town.' }],
    has: [],
    needsArt: 'It is flat grass with a few bushes: the least dressed ground in the zone, and the only level open ground.' },
  { id: 'bridge', name: '[PLACEHOLDER] The Boardwalk Bridge', kind: 'deck', at: [28, -36], radius: 44,
    mood: 'A long narrow walk over clear water, the island growing ahead of you.',
    reach: 'From the north beach, straight out west.', parts: ['morning', 'midday', 'evening', 'night'],
    stand: [{ id: 'bridge.mid', at: [28, -36], note: 'The middle of the bridge, water under the boards.' }],
    has: [],
    needsArt: 'Planks and posts only. No rail, no lamps.' },
  { id: 'palmkey', name: '[PLACEHOLDER] Palm Key', kind: 'island', at: palm, radius: 34,
    mood: 'The friendly island: palms, a low hill, a view of everything.',
    reach: 'Over the Boardwalk Bridge.', parts: ['morning', 'midday', 'evening', 'night'],
    stand: [{ id: 'palmkey.top', at: [palm[0], palm[1]], note: 'The top of the hill: the lookout.' }, { id: 'palmkey.bridgehead', at: [-20, -40], note: 'Where the bridge comes ashore.' }, { id: 'palmkey.south', at: [-48, -18], note: 'The south shore, where the sandbar starts.' }],
    has: ['golf.tee', 'creature.palmglider'],
    needsArt: 'A lookout needs something to mark it (a bench, a rail, a spyglass). The hill is bare terrain.' },
  { id: 'sandbar', name: 'The Sandbar', kind: 'shallows', at: mid(SANDBAR.from, SANDBAR.to, 0.5), radius: 50,
    mood: 'Knee-deep water over pale sand, open sea either side. You walk on the water.',
    reach: 'Wade from Palm Key\'s south shore. It is always low water here.', parts: ['morning', 'midday', 'evening', 'night'],
    stand: [{ id: 'sandbar.mid', at: mid(SANDBAR.from, SANDBAR.to, 0.5), note: 'Half way across, in the shallows.' }],
    has: [],
    needsArt: 'Tide pools, starfish and marker posts would make the line read. With coast.richGround on, the crest is paler.' },
  { id: 'reefrock', name: '[PLACEHOLDER] Reef Rock', kind: 'island', at: reef, radius: 24,
    mood: 'Steep, rocky and a little wild. The place a secret would be.',
    reach: 'Wade the Sandbar from Palm Key.', parts: ['morning', 'midday', 'evening'],
    stand: [{ id: 'reefrock.high', at: REEF_HIGH, note: 'High on the rock, a few metres short of its pinched top.' }, { id: 'reefrock.landing', at: [-116, 62], note: 'Where the sandbar comes ashore.' }],
    has: ['creature.reefstone'],
    needsArt: 'Rocks from the nature kit on a bare cone. A cave mouth, a wreck or a beacon would give a story somewhere to end.' },
  { id: 'gullkey', name: '[PLACEHOLDER] Gull Key', kind: 'island', at: gull, radius: 15, grownOnly: true,
    mood: 'A speck of sand at the edge of the map. Nobody comes here by accident.',
    reach: 'Wade the sandbank west from Reef Rock: the longest walk in the zone.', parts: ['morning', 'midday', 'evening'],
    stand: [{ id: 'gullkey.high', at: GULL_HIGH, note: 'The high sand of the islet, beside its middle.' }],
    has: [],
    needsArt: 'A few palms on a mound. It wants one thing worth the walk.' },
];
export const placeById = (id: string): GroundPlace | undefined => COAST_PLACES.find((p) => p.id === id);
/** The places that exist now (Gull Key only while the zone is grown). */
export const coastPlaces = (): GroundPlace[] => COAST_PLACES.filter((p) => !p.grownOnly || zoneGrown());

// ── the walk lines ─────────────────────────────────────────────────────────────────────────────────────────────────────────

export interface WalkLine {
  id: string;
  name: string;
  from: string;
  to: string;
  /** The line, corner by corner. A person can walk it end to end either way. */
  pts: readonly Pt[];
  /** Part of it is through wadeable water. */
  wade: boolean;
  grownOnly?: boolean;
}

export const WALK_LINES: readonly WalkLine[] = [
  { id: 'landing-town', name: 'The street', from: 'landing', to: 'town', wade: false, pts: [[56, 24], [92, 24], [164, 24]] },
  { id: 'landing-northbeach', name: 'North along the sand', from: 'landing', to: 'beach.north', wade: false, pts: [[84, 18], [78, -10], [78, -32], [74, -52], [72, -88], [76, -110]] },
  { id: 'landing-southbeach', name: 'South along the sand', from: 'landing', to: 'beach.south', wade: false, pts: [[84, 28], [86, 44], [88, 54], [86, 90], [84, 120]] },
  { id: 'northbeach-palmkey', name: 'Over the bridge', from: 'beach.north', to: 'palmkey', wade: false, pts: [[78, -32], [70, -36], [-12, -36], [-20, -40], [palm[0], palm[1]]] },
  { id: 'palmkey-reefrock', name: 'The sandbar wade', from: 'palmkey', to: 'reefrock', wade: true, pts: [[palm[0], palm[1]], [-48, -18], SANDBAR.from, SANDBAR.to, [-116, 62], REEF_HIGH] },
  { id: 'reefrock-gullkey', name: 'The sandbank wade', from: 'reefrock', to: 'gullkey', wade: true, grownOnly: true, pts: [REEF_HIGH, [-124, 60], [-136, 68], SANDBANK.from, SANDBANK.to, GULL_HIGH] },
  { id: 'town-backfield', name: 'Up the street and north', from: 'town', to: 'backfield', wade: false, pts: [[164, 24], [182, 6], [182, -100]] },
];
export const walkLines = (): WalkLine[] => WALK_LINES.filter((l) => !l.grownOnly || zoneGrown());

/** Points every `stepM` along a polyline, both ends included. */
export function alongLine(pts: readonly Pt[], stepM = 1): Pt[] {
  const out: Pt[] = [];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(len / stepM));
    for (let k = i === 1 ? 0 : 1; k <= n; k++) out.push(mid(a, b, k / n));
  }
  return out;
}
export const lineLength = (pts: readonly Pt[]): number => pts.slice(1).reduce((m, b, i) => m + Math.hypot(b[0] - pts[i][0], b[1] - pts[i][1]), 0);

// ── the anchors ────────────────────────────────────────────────────────────────────────────────────────────────────────────

export type AnchorKind = 'story' | 'event' | 'roam';
export interface GroundAnchor {
  id: string;
  kind: AnchorKind;
  place: string;
  at: Pt;
  /** Room around it that is clear, standable ground (m). */
  r: number;
  /** The way a person standing here should face (rad, the zone's yaw: atan2(dx, dz)). */
  yaw: number;
  parts: readonly CoastPart[];
  /** What it is for, one line. */
  use: string;
  grownOnly?: boolean;
}
const face = (from: Pt, to: Pt): number => Math.atan2(to[0] - from[0], to[1] - from[1]);
const ALL_DAY: readonly CoastPart[] = COAST_PARTS;

/**
 * STORY ANCHORS, for pass 24's side stories and any later chapter: a place to stand two or three people and a camera, with
 * 3 m of clear ground. Exported for the story files to read; no story file is edited from here.
 */
export const COAST_STORY_ANCHORS: readonly GroundAnchor[] = [
  { id: 'story.landing.arrive', kind: 'story', place: 'landing', at: [62, 24], r: 1.5, yaw: face([62, 24], [100, 24]), parts: ALL_DAY, use: 'An arrival or a send-off: someone waiting on the jetty as the boat comes in.' },
  { id: 'story.town.street', kind: 'story', place: 'town', at: [104, 24], r: 3, yaw: face([104, 24], [60, 24]), parts: ['morning', 'midday', 'evening'], use: 'A talk in the street: a request, some news, a hand-off.' },
  { id: 'story.town.top', kind: 'story', place: 'town', at: [160, 24], r: 3, yaw: face([160, 24], [60, 24]), parts: ['morning', 'midday', 'evening'], use: 'A look back over the town to the sea: the start or the end of a day.' },
  { id: 'story.beach.north', kind: 'story', place: 'beach.north', at: [76, -110], r: 3, yaw: face([76, -110], [0, -110]), parts: ['morning', 'evening'], use: 'A quiet talk at the far end of the beach, facing the water.' },
  { id: 'story.beach.south', kind: 'story', place: 'beach.south', at: [88, 54], r: 3, yaw: face([88, 54], [40, 54]), parts: ['morning', 'midday', 'evening'], use: 'Watching the water above the Break: a lesson, a dare, a first try.' },
  { id: 'story.palmkey.lookout', kind: 'story', place: 'palmkey', at: [palm[0], palm[1]], r: 3, yaw: face(palm, reef), parts: ALL_DAY, use: 'The lookout: a mentor points out Reef Rock and what lies past it.' },
  { id: 'story.reefrock.high', kind: 'story', place: 'reefrock', at: REEF_HIGH, r: 2, yaw: face(REEF_HIGH, gull), parts: ['morning', 'midday', 'evening'], use: 'The far point of a side story: something found, something returned, a promise kept.' },
  { id: 'story.gullkey.end', kind: 'story', place: 'gullkey', at: GULL_HIGH, r: 2, yaw: face(GULL_HIGH, reef), parts: ['morning', 'midday', 'evening'], use: 'The end of the map: a last scene, looking back the whole way you came.', grownOnly: true },
];

/** EVENT SPOTS: where a helping event may put its marker (coastEvents.ts uses three; the rest are free). */
export const COAST_EVENT_SPOTS: readonly GroundAnchor[] = [
  { id: 'event.beach.cleanup', kind: 'event', place: 'beach.north', at: [74, -52], r: 2.5, yaw: 0, parts: ['morning', 'midday', 'evening'], use: 'The beach tidy-up starts here (coastEvents beach-tidy).' },
  { id: 'event.palmkey.lanterns', kind: 'event', place: 'palmkey', at: [-48, -18], r: 2.5, yaw: face([-48, -18], SANDBAR.to), parts: ['evening', 'night'], use: 'The lantern wade starts here (coastEvents lantern-wade).' },
  { id: 'event.palmkey.guide', kind: 'event', place: 'palmkey', at: [-20, -40], r: 2.5, yaw: face([-20, -40], palm), parts: ['morning', 'midday', 'evening'], use: 'The lookout walk starts here (coastEvents lookout-walk).' },
  { id: 'event.town.market', kind: 'event', place: 'town', at: [118, 17], r: 2.5, yaw: 0, parts: ['morning', 'midday'], use: 'Free: a market errand (carry, fetch, set up a stall).' },
  { id: 'event.beach.south', kind: 'event', place: 'beach.south', at: [86, 90], r: 2.5, yaw: 0, parts: ['morning', 'midday', 'evening'], use: 'Free: a surf-side event (wax the boards, flag the safe water).' },
];

/**
 * ROAMING ZONE CANDIDATES, in pass 18's own shape (roam/data.ts RoamZone: flat ground, a rectangle, the groups that may turn
 * up). NOT in ROAM_ZONES and not mounted: roaming runs inside the Adventure's story worlds, and the Coast is not one of them
 * (worldId 'coast' is this file's label, no world has it). They are here so that, IF the owner wants restless foes on the
 * Coast at all, the ground is already picked: the Back Field, level to a few centimetres, out of sight of the Landing, far
 * from the town, every spot and every creature's home. Only the two gentlest groups (a level 1 player can meet both rows).
 */
export const COAST_ROAM_WORLD = 'coast';
export const COAST_ROAM_ZONES: readonly RoamZone[] = [
  { id: 'coast.backfield.north', worldId: COAST_ROAM_WORLD, minX: 176, maxX: 190, minZ: -170, maxZ: -40, y: 3.4, encounters: ['roam.swarmlings', 'roam.skitters'] },
  { id: 'coast.backfield.south', worldId: COAST_ROAM_WORLD, minX: 176, maxX: 190, minZ: 70, maxZ: 170, y: 3.4, encounters: ['roam.swarmlings'] },
];
/** The Landing and the town are safe ground: no candidate zone may come this near either (m). */
export const ROAM_KEEP_OFF_M = 40;
export const ROAM_ANCHORS: readonly GroundAnchor[] = COAST_ROAM_ZONES.map((z) => ({
  id: `roam.${z.id}`, kind: 'roam' as const, place: 'backfield', at: [(z.minX + z.maxX) / 2, (z.minZ + z.maxZ) / 2] as Pt, r: Math.min(z.maxX - z.minX, z.maxZ - z.minZ) / 2, yaw: 0, parts: ALL_DAY,
  use: 'A candidate roaming zone (not wired: the owner decides whether restless foes belong on the Coast).',
}));

export const ALL_ANCHORS: readonly GroundAnchor[] = [...COAST_STORY_ANCHORS, ...COAST_EVENT_SPOTS, ...ROAM_ANCHORS];

/**
 * What another system gets when it asks for the Coast's anchors: NOTHING with `coast.ground` 0 (the Coast as before), else the
 * anchors of that kind that exist now and suit this day part.
 */
export function groundAnchors(kind?: AnchorKind, part?: CoastPart): GroundAnchor[] {
  if (!coastGroundOn()) return [];
  return ALL_ANCHORS.filter((a) => (!kind || a.kind === kind) && (!part || a.parts.includes(part)) && (!a.grownOnly || zoneGrown()));
}
/** The named place a point is in (nearest middle whose reach covers it), or null: for a prompt that says where you are. */
export function placeAt(x: number, z: number): GroundPlace | null {
  let best: GroundPlace | null = null, bd = Infinity;
  for (const p of coastPlaces()) { const d = Math.hypot(x - p.at[0], z - p.at[1]); if (d <= p.radius && d / p.radius < bd) { best = p; bd = d / p.radius; } }
  return best;
}

// ── the ground check (the tests run it; an author adding a spot runs it too) ───────────────────────────────────────────────

/** The movement sim's step-up (lib/babylon/adventure/movement: 0.45 m). A walk line never asks for more in one metre. */
export const SIM_STEP_M = 0.45;
/** A spot keeps this far outside every existing spot's ring (m), so a scene never stands on a door. */
export const OFF_RING_M = 1;

let reachCache: { grown: boolean; fn: (x: number, z: number) => boolean } | null = null;
/** Can a person walk here from the Landing (zoneWayfinding's flood, the houses out)? */
export function reachable(x: number, z: number): boolean {
  if (!reachCache || reachCache.grown !== zoneGrown()) { const s = arrivalSpawn().pos; reachCache = { grown: zoneGrown(), fn: reachableFrom(s.x, s.z) }; }
  return reachCache.fn(x, z);
}
/** Why a point cannot carry a spot ('' = it can): off the walkable ground, in a wall, cut off, or on a spot's ring. */
export function spotProblem(x: number, z: number, opts: { offRings?: boolean } = {}): string {
  if (!walkable(x, z)) return 'not walkable';
  if (buildingTopAt(x, z) !== null) return 'inside a building';
  if (!reachable(x, z)) return 'cannot be walked to from the Landing';
  if (opts.offRings !== false) for (const s of ALL_SPOTS) if (Math.hypot(x - s.at[0], z - s.at[1]) < s.radius + OFF_RING_M) return `on the ring of ${s.id}`;
  return '';
}
/** Is the water here over a wader's ankles (below the sea's surface)? */
export const wet = (x: number, z: number): boolean => surfaceY(x, z) < SEA_Y;

/** Empty = the whole description stands on the real ground. */
export function validateCoastGround(): string[] {
  const errs: string[] = [];
  const ids = new Set<string>();
  const once = (id: string) => { if (ids.has(id)) errs.push(`${id}: used twice`); ids.add(id); };
  for (const p of coastPlaces()) {
    once(p.id);
    if (!p.stand.length) errs.push(`${p.id}: nowhere to stand`);
    for (const s of p.stand) { once(s.id); const why = spotProblem(s.at[0], s.at[1]); if (why) errs.push(`${s.id}: ${why}`); }
    for (const h of p.has) if (!ALL_SPOTS.some((s) => s.id === h) && !ZONE_CREATURES.some((c) => `creature.${c.id}` === h)) errs.push(`${p.id}: unknown spot ${h}`);
  }
  for (const l of walkLines()) {
    once(l.id);
    if (!placeById(l.from) || !placeById(l.to)) errs.push(`${l.id}: unknown place`);
    let prev: number | null = null, wetSeen = false;
    for (const [x, z] of alongLine(l.pts, 1)) {
      if (!walkable(x, z)) { errs.push(`${l.id}: not walkable at ${x.toFixed(0)}, ${z.toFixed(0)}`); break; }
      if (buildingTopAt(x, z) !== null) { errs.push(`${l.id}: through a building at ${x.toFixed(0)}, ${z.toFixed(0)}`); break; }
      const y = surfaceY(x, z);
      if (prev !== null && Math.abs(y - prev) > SIM_STEP_M) { errs.push(`${l.id}: a step of ${Math.abs(y - prev).toFixed(2)} m at ${x.toFixed(0)}, ${z.toFixed(0)}`); break; }
      prev = y; wetSeen ||= y < SEA_Y;
    }
    if (wetSeen !== l.wade) errs.push(`${l.id}: wade is ${l.wade} but the line ${wetSeen ? 'does' : 'does not'} cross water`);
  }
  for (const a of ALL_ANCHORS) {
    if (a.grownOnly && !zoneGrown()) continue;
    once(a.id);
    if (!placeById(a.place)) errs.push(`${a.id}: unknown place ${a.place}`);
    if (a.kind === 'roam') continue;
    for (const [dx, dz] of [[0, 0], [a.r, 0], [-a.r, 0], [0, a.r], [0, -a.r]] as const) {
      const why = spotProblem(a.at[0] + dx, a.at[1] + dz, { offRings: dx === 0 && dz === 0 });
      if (why) { errs.push(`${a.id}: ${why}${dx || dz ? ' (within its clear room)' : ''}`); break; }
    }
  }
  for (const z of COAST_ROAM_ZONES) {
    once(z.id);
    if (!(z.maxX - z.minX >= 8 && z.maxZ - z.minZ >= 8)) errs.push(`${z.id}: too small`);
    let bad = '';
    for (let x = z.minX; x <= z.maxX && !bad; x += 2) for (let zz = z.minZ; zz <= z.maxZ && !bad; zz += 2) {
      if (spotProblem(x, zz)) bad = spotProblem(x, zz);
      else if (Math.abs(surfaceY(x, zz) - z.y) > 0.05) bad = `not level at ${x}, ${zz} (${surfaceY(x, zz).toFixed(2)} m)`;
    }
    if (bad) errs.push(`${z.id}: ${bad}`);
    for (const s of ALL_SPOTS) {
      const dx = Math.max(z.minX - s.at[0], 0, s.at[0] - z.maxX), dz = Math.max(z.minZ - s.at[1], 0, s.at[1] - z.maxZ);
      if (Math.hypot(dx, dz) < ROAM_KEEP_OFF_M) errs.push(`${z.id}: within ${ROAM_KEEP_OFF_M} m of ${s.id}`);
    }
  }
  return errs;
}
