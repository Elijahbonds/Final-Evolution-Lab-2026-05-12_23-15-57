#!/usr/bin/env -S npx tsx
// CITY SHELL PHONE BUDGET GUARD (lane/city-shell, 2026-12-08; WORLD-LOCATIONS-SPEC §5.8 "The guard") — the venice-hub guard's shape
// (scripts/venice-hub-budget-tests.ts) for Lanternside's shell: no browser, deterministic, it reads the layout and the view's source.
//
// WHAT IT HOLDS.
//   * NO FILES. The shell is drawn by vertex colour from the layout: it loads no model and no image. Its only textures are two it
//     paints (the 64² window tile and the 1024 × 512 sign atlas, ~2.8 MB with mips), made the first time a city piece comes near —
//     so a walk round Venice's courts never pays for them (Venice's row is at its texture limit's edge).
//   * THE DRAWS BY DESIGN. The far city is ONE mesh and the landmarks ONE; the near rings add at most four (the facades, the lamp
//     posts, the tree trunks, the signs: each one merged mesh or one thin-instanced master). From Venice's courts no city piece is
//     near on a phone, so the city adds exactly two meshes there — measured two draws over Venice's row, so a phone inside Venice's
//     park draws neither (city.phoneParkQuiet): Venice inside the city is Venice's frame. The browser rig
//     (scripts/probes/city-shell/perf.sh) measures it; this file holds the design that makes it so.
//   * THE NEAR RINGS' SIZE. The facade quads at the busiest stop, phone and desktop, held to the computed figure + 5 %.
// ITS OWN CONTROL: every piece near at once (city.streamOn 0) must come out OVER the facade cap. A guard that cannot see the
// regression it was built for fails.
//
//   npx tsx scripts/city-budget-tests.ts
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { CITY_STOPS, cellKey, cityTiersAround, isVeniceCell, ringsFor } from '../lib/adventure/city/cityLayout';
import { cityPieces } from '../lib/adventure/city/cityBlocks';
import { CITY_SPORTS } from '../lib/adventure/city/cityUi';   // lane/city-c5
import { CITY_ARTS, CITY_CARDS, CITY_DARK_ARCHES, CITY_DOORS_HOOPS, CITY_DOORS_STORY, CITY_NEXUS, CITY_PHONE_PARK_QUIET, CITY_PROMOS, CITY_SERVICES, CITY_STREAM_ON } from '../lib/adventure/city/cityUi';
// lane/city-c2 (phase C2): the doors and the dark arches, as shipped
import { DOORS_OFF, type DoorsOn } from '../lib/adventure/city/cityDoors';
import { farGeometry } from '../lib/adventure/city/cityView';
import { CITY_FAR_TRIM } from '../lib/adventure/city/cityFarTrim';   // lane/city-finish
import { CITY_HOUSE_ROOMS, houseRoomDoors } from '../lib/adventure/city/cityHouseRooms';   // lane/city-finish
import { CITY_STORMSIDE } from '../lib/adventure/city/cityRestoreLinks';   // lane/city-finish
import { citySportsDoors } from '../lib/adventure/city/citySports';   // lane/city-c5
import { sportsNearAt, sportsNearGeometry } from '../lib/adventure/city/citySportsView';   // lane/city-c5
import { cityStormDoors } from '../lib/adventure/city/cityStormside';   // lane/city-c7
import { stormNearAt, stormNearGeometry } from '../lib/adventure/city/cityRestoreView';   // lane/city-c7
// lane/city-c8: the life places (phase 8, Life I: people), their near mesh and the people's caps
import { cityLifeDoors, lifeFixtures } from '../lib/adventure/city/cityLifePlaces';
import { crowdGroups, lifeNearAt, lifeNearGeometry, standsNear } from '../lib/adventure/city/cityLifeView';
import { DAY_PARTS, PHONE_MAX_PEOPLE } from '../lib/adventure/city/cityLifePeople';
import { v1Area, v1Spots } from '../lib/adventure/venice/hubWorld';
// lane/city-cull: the frames facing Venice (Venice's pieces culled from the city by the haze's own distance)
import { CITY_VENICE_BATCH, CITY_VENICE_CULL, VENICE_CULL_HYST_M, veniceBatchKey, veniceBatchable, veniceCullable, veniceCulled, type BatchTraits } from '../lib/adventure/city/cityVeniceCull';
import { pieceAt } from '../lib/adventure/city/cityLayout';
import { doorsOnList } from '../lib/adventure/city/cityDoors';
import { cityServiceDoors, clearAt } from '../lib/adventure/city/cityServices';
import { cityArtsDoors } from '../lib/adventure/city/cityArts';
import { HAZE_DENSITY } from '../lib/babylon/scene/Atmosphere';
import { ZONE_HAZE, zoneHazeDensity } from '../lib/adventure/zoneHaze';
// lane/city-c6 (phase 6, wheels and edges): the doors on the arches' boxes, the rest near-only
import { CITY_EDGES, CITY_EDGES_HIGHPINE } from '../lib/adventure/city/cityUi';
import { cityEdgesDoors } from '../lib/adventure/city/cityEdges';
import { edgesNearAt, edgesNearGeometry } from '../lib/adventure/city/cityEdgesView';
// lane/city-c9 (phase 9, life II): the racks and the three small places (near only), the ridden vehicle, the routines' people
import { bikeRacks } from '../lib/adventure/city/cityVehicles';
import { ERRAND_IDS, ERRAND_PLACES } from '../lib/adventure/city/cityErrands';
import { rideNearAt, rideNearGeometry, vehicleGeometry } from '../lib/adventure/city/cityRideView';
import { cityLifeTwoPlan, routineDoorsOf } from '../lib/adventure/city/cityLifeTwo';
import { cityDarkArches } from '../lib/adventure/city/cityArches';
// lane/city-flip: the switches held at 0 for the phone row turned on (measured), and their rooms in the record
import { CITY_ARTS_ROOMS, CITY_EDGES_ROOMS, CITY_SPORTS_ROOMS } from '../lib/adventure/city/cityUi';
import { artsRoomDoors } from '../lib/adventure/city/cityArts';
import { sportsRoomDoors } from '../lib/adventure/city/citySports';
import { edgesRoomDoors } from '../lib/adventure/city/cityEdges';
// lane/city-c10 (phase 10, Together): the party's figures (one mesh) and their places among the phone's six people
import { CITY_PRESENCE, PHONE_FRIENDS_MAX, DESKTOP_FRIENDS_MAX } from '../lib/adventure/city/cityPresence';
import { TRIS_PER_FIGURE } from '../lib/adventure/city/cityPresenceView';
import { LIFE_STANDS } from '../lib/adventure/city/cityLifePeople';

let failed = 0, passed = 0;
const ok = (c: boolean, msg: string) => { if (c) passed++; else { failed++; console.error(`  ✗ ${msg}`); } };
const MB = 1048576;

/** C2's switches as they ship (lane/city-c2); lane/city-c3: and the real services' doors (city.services). */
export const SHIPPED_DOORS: DoorsOn = {
  hoops: CITY_DOORS_HOOPS === 1, story: CITY_DOORS_STORY === 1, dark: CITY_DARK_ARCHES === 1, drained: false, services: CITY_SERVICES === 1,
  cards: Number(CITY_CARDS) === 1, nexus: Number(CITY_NEXUS) === 1, promos: Number(CITY_PROMOS) === 1,   // lane/city-c4b: the house, as shipped
  arts: (CITY_ARTS as number) === 1,   // lane/city-c4a: arts (a literal 0 while it ships off)
  ...((CITY_SPORTS as number) === 1 ? { sports: true } : {}),   // lane/city-c5: sports, as shipped (absent while off)
  ...((CITY_EDGES as number) === 1 ? { edges: true, ...((CITY_EDGES_HIGHPINE as number) === 1 ? { edgesHighpine: true } : {}) } : {}),   // lane/city-c6: edges, as shipped (absent while off)
};

/** The facade quads the near rings draw for a player at (x, z) on a tier (cityView.facadeGeometry's rule: a window building's 4 walls). */
export function facadeQuadsAt(x: number, z: number, tier: string, streamOn = true, doors: DoorsOn = SHIPPED_DOORS): number {
  const tiers = cityTiersAround(x, z, ringsFor(tier));
  let n = 0;
  for (const p of cityPieces(doors)) {
    if (isVeniceCell(p.k, p.r)) continue;
    if (streamOn && (tiers.get(cellKey(p.k, p.r)) ?? 'far') === 'far') continue;
    for (const b of p.buildings) if (b.windows && !b.open && b.h >= 4) n += 4;
  }
  return n;
}
export function nearPiecesAt(x: number, z: number, tier: string): number {
  const tiers = cityTiersAround(x, z, ringsFor(tier));
  let n = 0;
  for (const [k, t] of tiers) { const [a, b] = k.split(',').map(Number); if (t !== 'far' && !isVeniceCell(a, b)) n++; }
  return n;
}

// ── lane/city-cull (2026-12-16): THE FRAMES FACING VENICE ─────────────────────────────────────────────────────────────────────────
// city-c4a and city-c4b found the city's phone frame over its row on Soundcheck Row and beside the Nexus campus (77 / 56 at the stop,
// 68–69 / 57–58 beside Groove Academy, 72 / 60 at the campus, against 76 / 56) on the frames facing west: Venice streams in as ONE
// scene inside VENICE_SHOW_M of its park, so the whole of it — four 78 k-vertex hoops, the courts, rings, pier, kit and watchers — was
// drawn from 300–500 m. Nothing here saw it: this file held the design, and the browser rigs measured the frame where a pad walked.
// What holds it now:
//   * the cull (city.veniceCull): from the city, a piece of Venice past VENICE_HIDE_M from the camera is drawn by no camera — the haze
//     leaves it ~2 % of its colour there, so the picture is the same; its pure rule and its wiring are checked below;
//   * the one-mesh sets (city.veniceBatch): from Commons and Highpine (~180 m from the park) every piece is inside that distance and the
//     frames facing Venice read 60 / 61 active meshes; Venice's hoops, rings and court paint (one shape each, several meshes) are drawn
//     from the city as one mesh a set with a thin copy per member — the same picture; its pure rule and its wiring are checked below;
//   * THE MODEL: from each city place where Venice streams in, how many of Venice's four courts (the heavy part of its frame) a camera
//     within CAM_REACH_M of you draws — with the cull, and without it (the CONTROL: at Soundcheck's stop, all four);
//   * THE RECORD (scripts/probes/city-cull/record.jsonl, written by scripts/probes/city-cull/sweep.sh: the phone rig turning the camera a
//     full circle, both ways up, every switch on): at the three places of the finding and, on each city piece Venice is drawn from, the
//     place the model says draws the most of Venice, every frame is inside the row; and the record's CONTROL (the cull off at Soundcheck)
//     reads over it, so the rig sees what it guards. A new place nearer Venice changes the model's pick, and the record must be re-run.
/** How far from the player the camera can stand (m): the runner rig's follow distance and the shoulder, rounded up. */
export const CAM_REACH_M = 12;
/** city-c6's Highpine spots (its finding, with its switches off: the Cable Car `hp.lift` 72 / 62 sideways, the Mountain Road grid
 *  `grid.highpine` 71 / 59): their doors' ways back (cityEdges; a `spot=` arrival stands there whatever the switch). */
export const HIGHPINE_EDGE_PLACES = [
  { id: 'hp.lift', place: 'spot=hp.lift', x: 48, z: -385.5 },
  { id: 'grid.highpine', place: 'spot=grid.highpine', x: 112, z: -343 },
] as const;
/** The places of the finding (city-c4a, city-c4b; city-c5: the seam street's east end, its ven.bikepath door's way back, 147, -21 —
 *  77 / 56 sideways with its sports off; a `spot=` arrival stands there whatever the sports switch): the record must hold them
 *  whatever the model picks. */
export const CULL_FINDING_PLACES = ['at=soundcheck', 'spot=sr.studio', 'spot=nx.campus', 'spot=ven.bikepath', ...HIGHPINE_EDGE_PLACES.map((p) => p.place)] as const;
/** Every switch on (the record's rows): the house, the Nexus and the arts as well as what ships. */
export const ALL_SWITCHES: DoorsOn = { ...SHIPPED_DOORS, cards: true, nexus: true, promos: true, arts: true };
const distToRect = (x: number, z: number, r: { minX: number; maxX: number; minZ: number; maxZ: number }): number =>
  Math.hypot(Math.max(r.minX - x, 0, x - r.maxX), Math.max(r.minZ - z, 0, z - r.maxZ));
/** Venice's courts as rectangles (the court, 16 × 28 m, with its hoop, ring, paint and watchers). */
export function veniceCourts(): Array<{ id: string; minX: number; maxX: number; minZ: number; maxZ: number }> {
  return v1Spots().map((s) => ({ id: s.id, minX: s.at[0] - 8, maxX: s.at[0] + 8, minZ: s.at[1] - 14, maxZ: s.at[1] + 14 }));
}
/** THE MODEL: the courts of Venice drawn from a player at (x, z) — none when Venice is not streamed in (past VENICE_SHOW_M of its
 *  park); with the cull, only a court whose nearest point is within the hide distance of a camera CAM_REACH_M from the player. */
export function veniceCourtsDrawn(x: number, z: number, cull: boolean, hideM: number, showM: number): number {
  if (distToRect(x, z, v1Area()) >= showM) return 0;
  return veniceCourts().filter((c) => !cull || !veniceCulled(distToRect(x, z, c) - CAM_REACH_M, hideM, false)).length;
}
/** Every city place you can arrive at (a stop, a door's way back) outside Venice's park where Venice streams in. */
export function veniceFacingPlaces(o: DoorsOn, showM: number): Array<{ place: string; x: number; z: number; piece: string }> {
  const all: Array<{ place: string; x: number; z: number }> = [
    ...CITY_STOPS.map((s) => ({ place: `at=${s.id}`, x: s.at[0], z: s.at[1] })),
    ...[...doorsOnList(o), ...cityServiceDoors(o), ...cityArtsDoors(o), ...citySportsDoors(o), ...cityEdgesDoors(o)].map((d) => ({ place: `spot=${d.id}`, x: d.back[0], z: d.back[1] })),   // lane/city-flip: the sports' and the edges' doors too (they ship)
  ];
  return all.filter((p) => { const d = distToRect(p.x, p.z, v1Area()); return d > 0 && d < showM; })
    .map((p) => ({ ...p, piece: String(pieceAt(p.x, p.z) ?? '?') }));
}
/** The record must hold: the finding's places, and per city piece (64 m: one piece's content) the place the model says draws the most of
 *  Venice (the nearest to the park wins a tie). */
export function cullRecordPlaces(hideM: number, showM: number): string[] {
  const best = new Map<string, { place: string; n: number; d: number }>();
  for (const p of veniceFacingPlaces(ALL_SWITCHES, showM)) {
    const n = veniceCourtsDrawn(p.x, p.z, true, hideM, showM), d = distToRect(p.x, p.z, v1Area());
    const b = best.get(p.piece);
    if (!b || n > b.n || (n === b.n && d < b.d)) best.set(p.piece, { place: p.place, n, d });
  }
  return [...new Set([...CULL_FINDING_PLACES, ...[...best.values()].map((b) => b.place)])];
}
/** lane/city-flip: the city's switches the record's rows are measured with, at their shipped values. */
export const FLIP_SWITCHES: Readonly<Record<string, number>> = {
  'city.arts': CITY_ARTS, 'city.artsRooms': CITY_ARTS_ROOMS, 'city.nexus': CITY_NEXUS, 'city.sports': CITY_SPORTS, 'city.sportsRooms': CITY_SPORTS_ROOMS,
  'city.edges': CITY_EDGES, 'city.edgesHighpine': CITY_EDGES_HIGHPINE,
  // lane/city-finish: city-c10's party presence (ships 0): its rows (three friends round you, `&fake=3`) are printed, not held, as
  // every switch shipped 0 is here; the record's shipped rows carry it at 0
  'city.presence': CITY_PRESENCE,
};
/** lane/city-flip: the places the record must hold for the switches city-flip ships at 1 — each door they add (its way back, where a
 *  `spot=` arrival stands), each room behind one (`room=`), and the stop nearest each door. */
export function flipRecordPlaces(): string[] {
  const on = (k: string) => FLIP_SWITCHES[k] === 1, all: DoorsOn = { ...ALL_SWITCHES, sports: true, edges: true, edgesHighpine: true };
  const nexusIds = new Set(cityServiceDoors({ ...all, nexus: false }).map((d) => d.id)), hpIds = new Set(cityEdgesDoors({ ...all, edgesHighpine: false }).map((d) => d.id));
  const doors: Array<{ id: string; back: readonly [number, number] }> = [
    ...(on('city.arts') ? cityArtsDoors(all) : []), ...(on('city.nexus') ? cityServiceDoors(all).filter((d) => !nexusIds.has(d.id)) : []),
    ...(on('city.sports') ? citySportsDoors(all) : []), ...(on('city.edges') && on('city.edgesHighpine') ? cityEdgesDoors(all).filter((d) => !hpIds.has(d.id)) : []),
  ];
  const rooms = [
    ...(on('city.arts') && on('city.artsRooms') ? artsRoomDoors(all) : []), ...(on('city.sports') && on('city.sportsRooms') ? sportsRoomDoors(all) : []),
    ...(on('city.edges') && on('city.edgesHighpine') && CITY_EDGES_ROOMS === 1 ? edgesRoomDoors(all).filter((d) => !hpIds.has(d.id)) : []),
    // lane/city-finish: Evolution Hall's wings and the Nexus Classroom and Help Desk, when their rooms ship (the Nexus's two with it)
    ...((CITY_HOUSE_ROOMS as number) === 1 ? houseRoomDoors({ ...all, nexus: on('city.nexus') }) : []),
  ];
  const nearestStop = (x: number, z: number) => CITY_STOPS.reduce((b, s) => (Math.hypot(s.at[0] - x, s.at[1] - z) < Math.hypot(b.at[0] - x, b.at[1] - z) ? s : b));
  // lane/city-finish: Stormside ships 1 (the owner, card c-storm): its stop and the Laundromat that follows it, measured with it on
  const storm = (CITY_STORMSIDE as number) === 1 ? ['at=stormside', 'spot=sts.laundromat'] : [];
  return [...new Set([...doors.map((d) => `spot=${d.id}`), ...rooms.map((d) => `spot=${d.id}&room=${d.id}`), ...doors.map((d) => `at=${nearestStop(d.back[0], d.back[1]).id}`), ...storm])];
}
/** lane/city-finish: a record row's place without what the rig adds to the frame (friends round you, a ride, the hour, the weather):
 *  those rows draw more than the place alone, so they hold it too (a superset, as every-switch-on rows are). */
export function recordPlace(place: string): string {
  const q = new URLSearchParams(place);
  for (const k of ['fake', 'ride', 'daypart', 'hour', 'weather']) q.delete(k);
  return q.toString();
}
export interface CullRecordRow { place: string; feel: Record<string, number>; profile: string; drawsMax: number; meshesMax: number; headings: number; errors: number; date: string }

/** The two painted textures, RGBA with mips (× 1.33). */
export const CITY_TEX_MB = ((64 * 64 + 1024 * 512) * 4 * 1.33) / MB;
/** lane/city-c6: the edges' near mesh's cap, phone and desktop: its busiest figure + 5 % (computed 2026-12-16: 546 / 604). */
export const EDGES_NEAR_TRIS_MAX = { mobile: 574, desktop: 635 } as const;
/** The facade quads' cap, phone and desktop: the busiest stop's figure + 5 % (computed 2026-12-08). */
export const FACADE_QUADS_MAX = { mobile: 404, desktop: 551 } as const;

/** lane/city-c8: the life places' near mesh's cap, phone and desktop: its busiest figure + 5 % (computed 2026-12-16: 424 / 554). */
const LIFE_NEAR_TRIS_MAX = { mobile: 446, desktop: 582 } as const;
/** lane/city-c5: the sports' near mesh's cap, phone and desktop: its busiest figure + 5 % (computed 2026-12-16: 742 / 824). */
export const SPORTS_NEAR_TRIS_MAX = { mobile: 780, desktop: 866 } as const;

/** lane/city-c9: the racks' and errand places' near mesh's cap, phone and desktop: its busiest figure + 5 % (computed 2026-12-17: 360 / 780). */
const RIDE_NEAR_TRIS_MAX = { mobile: 378, desktop: 819 } as const;

const isMain = (() => { try { return resolve(process.argv[1] ?? '') === resolve(new URL(import.meta.url).pathname); } catch { return false; } })();
if (isMain) {
  const src = readFileSync(resolve(__dirname, '../lib/adventure/city/cityView.ts'), 'utf8').replace(/\/\/.*$|\/\*[\s\S]*?\*\//gm, '');
  ok(!/SceneLoader|ImportMesh|spawnMeshyProp|\.glb|\.ktx2|\.png|\.jpg|new Texture\(/.test(src), 'the city shell loads no model and no image file');
  ok((src.match(/new DynamicTexture\(/g) ?? []).length === 2, 'the shell paints exactly two textures (the window tile and the sign atlas)');
  ok(/if \(near\.length && !facadeMat\.diffuseTexture\)/.test(src) && /if \(nearSigns\.length && !atlas\)/.test(src), 'both are made only once a city piece comes near (none for a walk in Venice)');
  console.log(`city shell: ${CITY_TEX_MB.toFixed(2)} MB of painted textures once a city piece is near; none in Venice's park`);
  ok(CITY_TEX_MB < 3.5, `the painted textures cost under 3.5 MB (${CITY_TEX_MB.toFixed(2)})`);
  // the draws by design: far + landmarks always, the near rings' four only where a city piece is near
  // (lane/city-c2: the two builders take C2's switches — `farGeometry(doors)` — and are still called once each)
  ok((src.match(/freeze\(farGeometry\((?:doors)?\)\.mesh\(/g) ?? []).length === 1 && (src.match(/freeze\(landmarkGeometry\((?:doors)?\)\.mesh\(/g) ?? []).length === 1, 'the far city is ONE mesh and the landmarks ONE');
  // lane/city-c2: the doors and the dark arches are drawn INTO the far mesh (no mesh, no draw, no texture of their own); the same five
  // meshes as C1 are made, and the far mesh really holds them (its own control: with C2's switches off it is smaller)
  ok((src.match(/\.mesh\(/g) ?? []).length === 5, `the view makes the same five meshes as C1 (got ${(src.match(/\.mesh\(/g) ?? []).length})`);
  const farOff = farGeometry(DOORS_OFF).idx.length / 3, farOn = farGeometry(SHIPPED_DOORS).idx.length / 3;
  console.log(`  the far mesh: ${farOff} triangles in C1, ${farOn} with the doors, the dark arches and the services' façades (+${farOn - farOff})`);
  // lane/city-c3: the services' façades are in it too (their own control: with city.services off it is smaller), inside the same cap
  const farC2 = farGeometry({ ...SHIPPED_DOORS, services: false }).idx.length / 3;
  ok(!SHIPPED_DOORS.services || farOn > farC2, `CONTROL: the shipped services' façades are in the far mesh (C2 ${farC2}, C3 ${farOn})`);
  ok(farOn > farOff, 'CONTROL: the shipped doors and arches are in the far mesh (it grows with them)');
  ok(farOn - farOff <= 4500, `the doors, the dark arches and the services' façades add at most 4500 triangles to the far mesh (got ${farOn - farOff})`);
  // lane/city-c4b: the house (Evolution Hall, the Nexus, the Broadcast House and its screens) with every switch on fits the same cap
  // whatever ships (its own control: with the house off the far mesh is smaller)
  const HOUSE_ON: DoorsOn = { ...SHIPPED_DOORS, cards: true, nexus: true, promos: true };
  const farHouse = farGeometry(HOUSE_ON).idx.length / 3, farNoHouse = farGeometry({ ...SHIPPED_DOORS, cards: false, nexus: false, promos: false }).idx.length / 3;
  console.log(`  the house with all three switches on: ${farHouse} triangles (+${farHouse - farNoHouse} over the city without it)`);
  ok(farHouse > farNoHouse, `CONTROL: the house's façades and screens are in the far mesh (${farNoHouse} -> ${farHouse})`);
  ok(farHouse - farOff <= 4500, `with the house on too, at most 4500 triangles over C1 (got ${farHouse - farOff})`);
  const farDrained = farGeometry({ ...SHIPPED_DOORS, drained: true }).idx.length / 3;   // world.lifeOn on, Chapter 2 not done: the gym's boards
  ok(farDrained - farOff <= 4500, `drained too, at most 4500 more triangles (got ${farDrained - farOff})`);
  // lane/city-finish: the far mesh leaves out the box faces hidden inside another box (city.farTrim, ships 1: the same picture, pixel
  // for pixel — scripts/probes/city-finish/farshots.mjs). That made room under the cap for the Nexus with the arts on, drawn drained:
  // city-flip's finding was 4532 (32 over). Its CONTROL: with the trim off the same city reads over the cap; C1 itself loses nothing,
  // so the cap's base is C1 exactly as it was drawn.
  {
    const NX: DoorsOn = { ...SHIPPED_DOORS, nexus: true, arts: true, drained: true };
    const c1 = farGeometry(DOORS_OFF, false).idx.length / 3;
    const before = farGeometry(NX, false).idx.length / 3 - c1, after = farGeometry(NX, true).idx.length / 3 - c1;
    console.log(`  the Nexus and the arts on, drained: +${before} over C1 with every face, +${after} with the hidden faces left out (cap 4500)`);
    ok(CITY_FAR_TRIM === 1, 'city.farTrim ships at 1');
    ok(farGeometry(DOORS_OFF, true).idx.length / 3 === c1, `the trim takes nothing from C1's far mesh (${c1} triangles both ways)`);
    ok(before > 4500, `CONTROL: with every face drawn the Nexus and the arts, drained, are over the cap (+${before}): the guard sees city-flip's finding`);
    ok(after <= 4500, `with the hidden faces left out, the Nexus and the arts, drained, fit the cap (+${after})`);
  }
  for (const s of v1Spots()) ok(nearPiecesAt(s.at[0], s.at[1], 'mobile') === 0, `at ${s.id} a phone has no city piece near (the city adds its far mesh and landmarks only)`);
  // measured 2026-12-08 (perf.sh round 1): those two meshes put Venice's frame 2 draws over its venice_hub row (61 -> 63 upright,
  // 66 -> 68 sideways); so a phone inside Venice's park draws neither (city.phoneParkQuiet), and every court is inside the park
  const a = v1Area();
  ok(CITY_PHONE_PARK_QUIET === 1, 'city.phoneParkQuiet ships at 1: a phone in Venice\'s park draws Venice\'s frame exactly');
  for (const s of v1Spots()) ok(s.at[0] > a.minX && s.at[0] < a.maxX && s.at[1] > a.minZ && s.at[1] < a.maxZ, `${s.id} is inside the park (the quiet rule covers it)`);
  ok(/if \(quiet\) view\.setFar\(!inPark\(p\.x, p\.z\)\);/.test(readFileSync(resolve(__dirname, '../lib/babylon/modes/CityMode.ts'), 'utf8')), 'the mode applies the quiet rule every frame');
  const worst = { mobile: 0, desktop: 0 } as Record<'mobile' | 'desktop', number>;
  for (const t of ['mobile', 'desktop'] as const) for (const s of CITY_STOPS) worst[t] = Math.max(worst[t], facadeQuadsAt(s.at[0], s.at[1], t));
  console.log(`  the busiest stop's facades: ${worst.mobile} quads on a phone, ${worst.desktop} on desktop`);
  ok(worst.mobile <= FACADE_QUADS_MAX.mobile, `a phone's near facades stay within ${FACADE_QUADS_MAX.mobile} quads (got ${worst.mobile})`);
  ok(worst.desktop <= FACADE_QUADS_MAX.desktop, `desktop's near facades stay within ${FACADE_QUADS_MAX.desktop} quads (got ${worst.desktop})`);
  ok(FACADE_QUADS_MAX.mobile <= Math.ceil(worst.mobile * 1.05) + 4, `the phone cap ${FACADE_QUADS_MAX.mobile} is the measurement + 5 %, not a raise (computed ${worst.mobile})`);
  const control = facadeQuadsAt(608, 0, 'mobile', false);
  ok(control > FACADE_QUADS_MAX.mobile, `CONTROL: every piece near (city.streamOn 0) draws ${control} facade quads, over the cap — the guard sees the regression it guards`);
  ok(CITY_STREAM_ON === 1, 'city.streamOn ships at 1');
  // lane/city-c3: the services' nineteen rings are drawn only on the near pieces (measured +17 active meshes sideways in the Commons
  // with every ring always on, inside the row but most of its headroom); C2's rings keep their C2 rule
  const mode = readFileSync(resolve(__dirname, '../lib/babylon/modes/CityMode.ts'), 'utf8');
  ok(/nearRings: new Set\(cityServiceDoors\(doors\)\.map\(\(d\) => d\.id\)\)/.test(mode), 'the mode names the services\' rings near-only');
  // lane/city-c4a: the arts' fourteen rings show only close by (eight on Soundcheck Row's one street, all on, measured +5 active
  // meshes sideways); their façades are in the far mesh (their own control)
  ok(/closeRings: \{ ids: new Set\(cityArtsDoors\(doors\)\.map\(\(d\) => d\.id\)\), r: ARTS_RING_SHOW_M \}/.test(mode), 'the mode names the arts\' rings close-only');
  ok(/for \(const q of closeOnly\) \{ const on = Math\.hypot\(q\.x - x, q\.z - z\) <= o\.closeRings!\.r;/.test(src) && /closeRings\?\.ids\.has\(w\.id\)\) \{ i\.setEnabled\(false\)/.test(src), 'the view shows a close-only ring only within its distance, and starts it hidden');
  const farC3 = farGeometry({ ...SHIPPED_DOORS, arts: false }).idx.length / 3, farC4 = farGeometry({ ...SHIPPED_DOORS, arts: true }).idx.length / 3;
  ok(farC4 > farC3, `CONTROL: the arts' façades are in the far mesh (C3 ${farC3}, with the arts ${farC4})`);
  ok(farC4 - farOff <= 4500, `with the arts on too, the far mesh grows at most 4500 triangles (got ${farC4 - farOff})`);
  // lane/city-c4b (merging city-c4a): the cap is shared, so every C4 switch on at once (the house and the arts) fits it too
  const farAll = farGeometry({ ...SHIPPED_DOORS, cards: true, nexus: true, promos: true, arts: true }).idx.length / 3;
  console.log(`  every C4 switch on (the house and the arts): ${farAll} triangles (+${farAll - farOff} over C1, cap 4500)`);
  ok(farAll - farOff <= 4500, `with the house and the arts all on, at most 4500 triangles over C1 (got ${farAll - farOff})`);
  // lane/city-c6: wheels and edges. The far mesh is at its shared cap, so the five places stand on their dark arches' own boxes (the far
  // mesh does not grow by one triangle; its control: with the arches off it holds the doors) and the rest — the places' extras and
  // every start grid — is ONE near-only mesh of its own (cityEdgesView: the near pieces' only, hidden in Venice's park on a phone)
  {
    // lane/city-flip: the sports and Highpine's edges ship 1 now, so the C4 base turns phase 5 and 6 off itself (the controls compare against it)
    const ALL4: DoorsOn = { ...SHIPPED_DOORS, cards: true, nexus: true, promos: true, arts: true, sports: false, edges: false, edgesHighpine: false };
    const farAll = farGeometry(ALL4).idx.length / 3;   // lane/city-flip: every C4 switch on, phase 5 and 6 off (the outer farAll holds what ships)
    const farC6 = farGeometry({ ...ALL4, edges: true, edgesHighpine: true }).idx.length / 3;
    console.log(`  every switch on with the edges too: ${farC6} triangles (+${farC6 - farOff} over C1, cap 4500; the edges add ${farC6 - farAll})`);
    ok(farC6 <= farAll, `the edges' doors add no triangle to the far mesh (${farAll} -> ${farC6})`);
    ok(farC6 - farOff <= 4500, `with the edges on too, at most 4500 triangles over C1 (got ${farC6 - farOff})`);
    ok(farGeometry({ ...ALL4, dark: false, edges: true, edgesHighpine: true }).idx.length > farGeometry({ ...ALL4, dark: false }).idx.length, 'CONTROL: the edges\' doors are in the far mesh (with the arches off it grows by them)');
    const farEvery = farGeometry({ ...ALL4, sports: true, edges: true, edgesHighpine: true }).idx.length / 3;   // merging lane/city-c5: every switch at once
    ok(farEvery <= farAll && farEvery - farOff <= 4500, `with the sports and the edges on together, still at most 4500 over C1 and no growth (got ${farEvery - farOff})`);
    const ds = cityEdgesDoors({ ...ALL4, edges: true, edgesHighpine: true });   // every edge, Highpine's too (the worst case)
    const worst = { mobile: 0, desktop: 0 } as Record<'mobile' | 'desktop', number>;
    for (const t of ['mobile', 'desktop'] as const) for (let x = -160; x < 1184; x += 8) for (let z = -448; z < 640; z += 8) worst[t] = Math.max(worst[t], edgesNearGeometry(edgesNearAt(ds, x, z, t)).idx.length / 3);
    console.log(`  the edges' near mesh at its busiest: ${worst.mobile} triangles on a phone, ${worst.desktop} on desktop (${edgesNearGeometry(ds).idx.length / 3} for all of them)`);
    ok(worst.mobile <= EDGES_NEAR_TRIS_MAX.mobile && worst.desktop <= EDGES_NEAR_TRIS_MAX.desktop, `the edges' near mesh stays within ${EDGES_NEAR_TRIS_MAX.mobile} / ${EDGES_NEAR_TRIS_MAX.desktop} triangles`);
    ok(worst.mobile > 0, 'CONTROL: near an edge a phone does build its near mesh');
    ok(edgesNearAt(ds, 608, 300, 'mobile').length === 0, 'CONTROL: far from every edge and grid a phone builds none of it (no draw)');
    const ev = readFileSync(resolve(__dirname, '../lib/adventure/city/cityEdgesView.ts'), 'utf8').replace(/\/\/.*$|\/\*[\s\S]*?\*\//gm, '');
    ok((ev.match(/\.mesh\(/g) ?? []).length === 1 && !/Texture|SceneLoader|ImportMesh|\.glb|\.ktx2|\.png|\.jpg/.test(ev), 'the edges view makes ONE mesh, with no texture and no file');
    ok(/if \(edges\) \{ if \(quiet\) edges\.setOn\(!inPark\(p\.x, p\.z\)\); edges\.stream\(p\.x, p\.z\); \}/.test(mode), 'the mode applies the quiet rule to the edges view every frame (Venice\'s frame exactly in its park)');
  }
  // lane/city-c4a: a room is its own small scene (interior/roomView): ONE mesh, no texture, no file, inside the interior row's first cut
  const room = readFileSync(resolve(__dirname, '../lib/adventure/city/interior/roomView.ts'), 'utf8').replace(/\/\/.*$|\/\*[\s\S]*?\*\//gm, '');
  ok((room.match(/new Mesh\(/g) ?? []).length === 1 && !/Texture|SceneLoader|ImportMesh|\.glb|\.ktx2|\.png|\.jpg/.test(room), 'a room is one mesh with no texture and no file');
  ok(/for \(const q of nearOnly\) q\.m\.setEnabled\(\(tiers\.get\(cellKey\(q\.k, q\.r\)\) \?\? 'far'\) !== 'far'\);/.test(src), 'the view shows a near-only ring only on a near piece');
  // lane/city-c5: the sports places. The far mesh is at its shared cap with every phase-4 switch on, so their doors stand on their
  // dark arches' own boxes (the far mesh does not grow by one triangle; its own control: with the arches off it holds the doors) and
  // everything else is ONE near-only mesh of their own (citySportsView: the near pieces' places only, hidden in Venice's park on a phone)
  {
    // lane/city-flip: the sports and Highpine's edges ship 1 now, so the C4 base turns phase 5 and 6 off itself (the controls compare against it)
    const ALL4: DoorsOn = { ...SHIPPED_DOORS, cards: true, nexus: true, promos: true, arts: true, sports: false, edges: false, edgesHighpine: false };
    const farC5 = farGeometry({ ...ALL4, sports: true }).idx.length / 3, farC4all = farGeometry(ALL4).idx.length / 3;
    console.log(`  every switch on with the sports too: ${farC5} triangles (+${farC5 - farOff} over C1, cap 4500; the sports add ${farC5 - farC4all})`);
    ok(farC5 <= farC4all, `the sports doors add no triangle to the far mesh (${farC4all} -> ${farC5})`);
    ok(farC5 - farOff <= 4500, `with the sports on too, at most 4500 triangles over C1 (got ${farC5 - farOff})`);
    ok(farGeometry({ ...ALL4, dark: false, sports: true }).idx.length > farGeometry({ ...ALL4, dark: false }).idx.length, 'CONTROL: the sports doors are in the far mesh (with the arches off it grows by them)');
    const ds = citySportsDoors({ ...ALL4, sports: true });
    const worstNear = { mobile: 0, desktop: 0 } as Record<'mobile' | 'desktop', number>;
    for (const t of ['mobile', 'desktop'] as const) for (let x = -160; x < 1184; x += 8) for (let z = -448; z < 640; z += 8) worstNear[t] = Math.max(worstNear[t], sportsNearGeometry(sportsNearAt(ds, x, z, t)).idx.length / 3);
    console.log(`  the sports' near mesh at its busiest: ${worstNear.mobile} triangles on a phone, ${worstNear.desktop} on desktop (${sportsNearGeometry(ds).idx.length / 3} for all of them)`);
    ok(worstNear.mobile <= SPORTS_NEAR_TRIS_MAX.mobile && worstNear.desktop <= SPORTS_NEAR_TRIS_MAX.desktop, `the sports' near mesh stays within ${SPORTS_NEAR_TRIS_MAX.mobile} / ${SPORTS_NEAR_TRIS_MAX.desktop} triangles`);
    ok(sportsNearAt(ds, 608, 300, 'mobile').length === 0, 'CONTROL: far from every sports place a phone builds none of it (no draw)');
    const sv = readFileSync(resolve(__dirname, '../lib/adventure/city/citySportsView.ts'), 'utf8').replace(/\/\/.*$|\/\*[\s\S]*?\*\//gm, '');
    ok((sv.match(/\.mesh\(/g) ?? []).length === 1 && !/Texture|SceneLoader|ImportMesh|\.glb|\.ktx2|\.png|\.jpg/.test(sv), 'the sports view makes ONE mesh, with no texture and no file');
    ok(/if \(sports\) \{ if \(quiet\) sports\.setOn\(!inPark\(p\.x, p\.z\)\); sports\.stream\(p\.x, p\.z\); \}/.test(mode), 'the mode applies the quiet rule to the sports view every frame (Venice\'s frame exactly in its park)');
  }
  // lane/city-c8: the life places (city.lifeNpcs). The far mesh is at its shared cap, so the three city places stand on their dark
  // arches' own boxes (no growth; with the arches off it holds them: the control) and Venice's two and the court fixtures are ONE
  // near-only mesh of their own (cityLifeView). The people are the shipped crowd, capped a stand on a phone, and only near.
  {
    const ALL5: DoorsOn = { ...SHIPPED_DOORS, cards: true, nexus: true, promos: true, arts: true, sports: true };
    const ON8: DoorsOn = { ...ALL5, life: true };
    const far5 = farGeometry(ALL5).idx.length / 3, far8 = farGeometry(ON8).idx.length / 3;
    console.log(`  every switch on with the life too: ${far8} triangles (+${far8 - farOff} over C1, cap 4500; the life adds ${far8 - far5})`);
    ok(far8 <= far5, `the life places add no triangle to the far mesh (${far5} -> ${far8})`);
    ok(far8 - farOff <= 4500, `with the life on too, at most 4500 triangles over C1 (got ${far8 - farOff})`);
    ok(farGeometry({ ...ON8, dark: false }).idx.length > farGeometry({ ...ALL5, dark: false }).idx.length, 'CONTROL: the life places are in the far mesh (with the arches off it grows by them)');
    const ds = cityLifeDoors(ON8), fs = lifeFixtures(ON8);
    const worstNear = { mobile: 0, desktop: 0 } as Record<'mobile' | 'desktop', number>;
    for (const t of ['mobile', 'desktop'] as const) for (let x = -160; x < 1184; x += 8) for (let z = -448; z < 640; z += 8) { const n = lifeNearAt(ds, fs, x, z, t); worstNear[t] = Math.max(worstNear[t], lifeNearGeometry(n.doors, n.fixtures).idx.length / 3); }
    console.log(`  the life near mesh at its busiest: ${worstNear.mobile} triangles on a phone, ${worstNear.desktop} on desktop`);
    ok(worstNear.mobile <= LIFE_NEAR_TRIS_MAX.mobile && worstNear.desktop <= LIFE_NEAR_TRIS_MAX.desktop, `the life near mesh stays within ${LIFE_NEAR_TRIS_MAX.mobile} / ${LIFE_NEAR_TRIS_MAX.desktop} triangles`);
    const none = lifeNearAt(ds, fs, 608, 300, 'mobile');
    ok(none.doors.length === 0 && none.fixtures.length === 0, 'CONTROL: far from every life place a phone builds none of it (no draw)');
    let phonePeople = 0, phoneCrowds = 0;
    for (let x = -160; x < 1184; x += 8) for (let z = -448; z < 640; z += 8) for (const p of DAY_PARTS) {
      const want = standsNear(x, z, p, true, true);
      phonePeople = Math.max(phonePeople, want.reduce((a, w) => a + w.n, 0));
      phoneCrowds = Math.max(phoneCrowds, crowdGroups(want, true).length);
    }
    // each crowd block clones its body's float animation texture (~0.18 MB): a phone's people are one block, so one clone
    ok(phoneCrowds <= 1, `a phone draws its people as at most ONE crowd anywhere (got ${phoneCrowds})`);
    console.log(`  a phone's people at the busiest spot and hour: ${phonePeople}`);
    ok(phonePeople <= PHONE_MAX_PEOPLE, `a phone draws at most ${PHONE_MAX_PEOPLE} people anywhere (got ${phonePeople})`);
    const lv = readFileSync(resolve(__dirname, '../lib/adventure/city/cityLifeView.ts'), 'utf8').replace(/\/\/.*$|\/\*[\s\S]*?\*\//gm, '');
    ok((lv.match(/\.mesh\(/g) ?? []).length === 1 && !/Texture|SceneLoader|ImportMesh|\.glb|\.ktx2|\.png|\.jpg/.test(lv), 'the life view makes ONE mesh, with no texture and no file (the people: the shipped crowd and NPC hooper)');
    ok(/if \(life\) \{ if \(quiet\) life\.setOn\(!inPark\(p\.x, p\.z\)\);/.test(mode), 'the mode applies the quiet rule to the life view every frame (Venice\'s frame exactly in its park)');
  }
  const row = JSON.parse(readFileSync(resolve(__dirname, '../lib/babylon/config/mobileBudget.json'), 'utf8')).modes?.city;
  if (row) ok(CITY_TEX_MB <= row.budget.textureMb, `the shell's textures fit inside the city row's texture budget (${row.budget.textureMb} MB)`);

  // lane/city-cull: THE FRAMES FACING VENICE (the block's header above)
  const hideM = Number(/export const VENICE_HIDE_M = (\d+);/.exec(mode)?.[1]), showM = Number(/export const VENICE_SHOW_M = (\d+);/.exec(mode)?.[1]);
  ok(hideM === 360 && showM === 320, `the shell's streaming distances are as tuned (hide ${hideM}, show ${showM}): the cull uses them, it does not move them`);
  ok(CITY_VENICE_CULL === 1, 'city.veniceCull ships at 1');
  ok(CITY_VENICE_BATCH === 1, 'city.veniceBatch ships at 1');
  ok(/const cull = streamOn && cityVeniceCullOn\(\) \? mountVeniceCull\(ctx\.scene, hub\.root, VENICE_HIDE_M, cityVeniceBatchOn\(\), cityVeniceFarOn\(\)\) : null;/.test(mode)
    && /cull\?\.frame\(cam\?\.x \?\? p\.x, cam\?\.z \?\? p\.z, !inPark\(p\.x, p\.z\)\);/.test(mode), 'the mode culls Venice piece by piece from the camera every frame, at the hide distance, never in the park');
  // the same picture: the city's haze (the golden hour's, thickened on Venice by look.zoneHaze) leaves ~2 % of a piece's colour at the
  // hide distance; its control: at the show distance it leaves more than twice that (what the cull still draws is seen)
  const rho = zoneHazeDensity('venice', ZONE_HAZE, HAZE_DENSITY.goldenHour), left = (m: number) => Math.exp(-((rho * m) ** 2));
  console.log(`  the haze leaves ${(100 * left(hideM)).toFixed(1)} % of a piece's colour at ${hideM} m, ${(100 * left(showM)).toFixed(1)} % at ${showM} m`);
  ok(left(hideM) <= 0.021, `a piece of Venice past ${hideM} m keeps at most 2.1 % of its colour through the haze (got ${(100 * left(hideM)).toFixed(2)} %): culled, it is not missed`);
  ok(left(showM) > 2 * left(hideM), 'CONTROL: the haze rule can tell a near piece from a far one');
  ok(veniceCulled(hideM + 1, hideM, false) && !veniceCulled(hideM - 1, hideM, false) && veniceCulled(hideM - 1, hideM, true)
    && !veniceCulled(hideM - VENICE_CULL_HYST_M - 1, hideM, true) && VENICE_CULL_HYST_M > 0 && VENICE_CULL_HYST_M <= 10, 'the cull hides past the distance and shows again a little inside it');
  ok(veniceCullable('venice_hoop_court.run_Mesh_0', true) && veniceCullable('__crowd_venice_run_phone_2', false) && !veniceCullable('vb_palm_12', true)
    && !veniceCullable('__felThin_vb_palm_palm_hero_lod2_primitive0_1', false) && !veniceCullable('city_far_ground', false) && !veniceCullable('venice_ring_com.courts', false),
  'the cull takes Venice\'s own pieces and its watchers, never the palms\' thin batches or the city\'s own (its rings are instances of Venice\'s ring, parented to the city)');
  // the one-mesh sets: only what a thin copy draws the same, one set per shape, material, winding, shadows, group and layer
  const bt: BatchTraits = { geometryId: 1, materialId: 2, subMeshes: 1, wholeRange: true, skinned: false, morphed: false, billboard: 0, thin: 0, perInstanceBuffers: 0,
    observed: false, outlined: false, flipped: false, receiveShadows: true, renderingGroupId: 0, layerMask: 0x0fffffff, alphaIndex: 0, visibility: 1, sideOverride: null, vertexAlpha: false };
  ok(veniceBatchable(bt) && !veniceBatchable({ ...bt, skinned: true }) && !veniceBatchable({ ...bt, billboard: 2 }) && !veniceBatchable({ ...bt, visibility: 0.4 })
    && !veniceBatchable({ ...bt, subMeshes: 2 }) && !veniceBatchable({ ...bt, observed: true }) && !veniceBatchable({ ...bt, thin: 4 }),
  'a set takes only a whole shape with one material, unskinned, no billboard, fully opaque to the mesh, nothing run per mesh, no thin copies of its own');
  ok(veniceBatchKey({ ...bt, flipped: true }) !== veniceBatchKey(bt) && veniceBatchKey({ ...bt, layerMask: 1 }) !== veniceBatchKey(bt) && veniceBatchKey({ ...bt, receiveShadows: false }) !== veniceBatchKey(bt),
    'a mirrored member, another layer or another shadow rule is another set');
  // THE MODEL, and its CONTROL: at Soundcheck's stop Venice is streamed in and all four courts were drawn; with the cull none are
  const sc = CITY_STOPS.find((s) => s.id === 'soundcheck')!;
  const scOff = veniceCourtsDrawn(sc.at[0], sc.at[1], false, hideM, showM), scOn = veniceCourtsDrawn(sc.at[0], sc.at[1], true, hideM, showM);
  ok(scOff === 4, `CONTROL: without the cull a camera at Soundcheck's stop draws all of Venice's courts (got ${scOff}): the model sees the finding`);
  ok(scOn <= 1, `with the cull at most one (got ${scOn}; the model's camera stands anywhere within ${CAM_REACH_M} m of you)`);
  // the seam street's east end (city-c5): ~100 m from the park, every court is inside the hide distance, cull or not — the one-mesh
  // sets and the record hold it, not the cull (the model says so: that is why the place is in the record)
  for (const h of HIGHPINE_EDGE_PLACES) {
    const d = cityEdgesDoors({ ...ALL_SWITCHES, edges: true, edgesHighpine: true }).find((q) => q.id === h.id);
    ok(!!d && Math.hypot(d.back[0] - h.x, d.back[1] - h.z) < 0.5, `city-c6's ${h.id}: its way back is where the record stood (${d?.back.join(', ')})`);
  }
  for (const h of HIGHPINE_EDGE_PLACES) ok(veniceCourtsDrawn(h.x, h.z, false, hideM, showM) === 4, `city-c6's ${h.id} (${h.x}, ${h.z}) is inside Venice's show distance and draws all four courts without the cull: the record holds it`);
  ok(veniceCourtsDrawn(147, -21, true, hideM, showM) === 4, 'the seam street\'s east end draws all four courts with the cull too: the record holds it');
  for (const id of ['spot=sr.studio', 'spot=nx.campus']) {
    const d = [...cityServiceDoors(ALL_SWITCHES), ...cityArtsDoors(ALL_SWITCHES)].find((q) => `spot=${q.id}` === id)!;
    ok(!!d && veniceCourtsDrawn(d.back[0], d.back[1], false, hideM, showM) === 4 && veniceCourtsDrawn(d.back[0], d.back[1], true, hideM, showM) <= 2,
      `${id}: all four of Venice's courts without the cull, at most two with it`);
  }
  // THE RECORD: every place the model and the finding name, both ways up, every switch on, inside the row; the CONTROL over it
  const recFile = resolve(__dirname, 'probes/city-cull/record.jsonl');
  const rec: CullRecordRow[] = readFileSync(recFile, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)).map((r: CullRecordRow) => ({ ...r, place: recordPlace(r.place) }));
  const need = cullRecordPlaces(hideM, showM);
  console.log(`  the record must hold (every switch on, both ways up): ${need.join(', ')}`);
  // lane/city-flip: a row that turns on a switch shipped 0 is printed, not held to the row (city-cull's arts and Nexus excepted: its
  // rows measured them on before they shipped); "every switch on" is the arts and the Nexus and every switch that ships 1
  const other = (r: CullRecordRow) => Object.entries(FLIP_SWITCHES).some(([k, v]) => v !== 1 && r.feel[k] === 1 && !['city.arts', 'city.artsRooms', 'city.nexus'].includes(k));
  const allOn = (r: CullRecordRow) => r.feel['city.veniceCull'] === 1 && r.feel['city.veniceBatch'] !== 0 && r.feel['city.arts'] === 1 && r.feel['city.nexus'] === 1
    && Object.entries(FLIP_SWITCHES).every(([k, v]) => v !== 1 || r.feel[k] === 1) && !other(r);
  for (const pl of need) for (const prof of ['portrait', 'landscape']) {
    const rows = rec.filter((r) => r.place === pl && r.profile === prof && allOn(r));
    const last = rows[rows.length - 1];
    ok(!!last, `the record has ${pl} ${prof} with every switch on (run scripts/probes/city-cull/sweep.sh)`);
    if (!last) continue;
    ok(last.headings >= 24 && last.errors === 0, `${pl} ${prof}: a full turn of the camera with no page error`);
    ok(!!row && last.drawsMax <= row.budget.drawCalls && last.meshesMax <= row.budget.activeMeshes,
      `${pl} ${prof}: the worst frame facing any way, ${last.drawsMax} draws / ${last.meshesMax} active meshes, is inside the city row (${row?.budget.drawCalls} / ${row?.budget.activeMeshes})`);
  }
  for (const r of rec.filter(other)) console.log(`  (${JSON.stringify(r.feel)}, not held here) ${r.place} ${r.profile}: ${r.drawsMax} / ${r.meshesMax}`);
  for (const r of rec.filter((x) => x.feel['city.veniceCull'] === 1 && x.feel['city.veniceBatch'] !== 0 && !other(x))) {
    ok(!!row && r.drawsMax <= row.budget.drawCalls && r.meshesMax <= row.budget.activeMeshes, `recorded ${r.place} ${r.profile} ${JSON.stringify(r.feel)}: ${r.drawsMax} / ${r.meshesMax} inside the row`);
  }
  // lane/city-flip: every place a switch shipped by city-flip adds (its door's way back), every room behind one, and the stop nearest
  // each, both ways up, every switch on, a full turn with no page error, inside the row (scripts/probes/city-cull/sweep.sh)
  const flipNeed = flipRecordPlaces();
  console.log(`  city-flip's places the record must hold (every switch on, both ways up): ${flipNeed.length}`);
  ok(flipNeed.length >= (CITY_ARTS as number) * 14 + (CITY_SPORTS as number) * 21 + (CITY_NEXUS as number) * 9, `CONTROL: the shipped switches' places are listed (${flipNeed.length})`);
  for (const pl of flipNeed) for (const prof of ['portrait', 'landscape']) {
    const last = rec.filter((r) => r.place === pl && r.profile === prof && allOn(r)).at(-1);
    ok(!!last && last.headings >= 24 && last.errors === 0 && !!row && last.drawsMax <= row.budget.drawCalls && last.meshesMax <= row.budget.activeMeshes,
      `city-flip: ${pl} ${prof} recorded with every switch on, a full turn, inside the row (${last ? `${last.drawsMax} / ${last.meshesMax}` : 'not recorded'})`);
  }
  const ctl = rec.filter((r) => r.place === 'at=soundcheck' && r.feel['city.veniceCull'] === 0);
  ok(ctl.length > 0 && ctl.some((r) => !!row && (r.drawsMax > row.budget.drawCalls || r.meshesMax > row.budget.activeMeshes)),
    `CONTROL: the record's Soundcheck run with the cull off reads over the row (${ctl.map((r) => `${r.profile} ${r.drawsMax} / ${r.meshesMax}`).join(', ') || 'none'}): the rig sees the finding`);
  const ctlB = rec.filter((r) => r.feel['city.veniceCull'] === 1 && r.feel['city.veniceBatch'] === 0);
  ok(ctlB.length > 0 && ctlB.some((r) => !!row && (r.drawsMax > row.budget.drawCalls || r.meshesMax > row.budget.activeMeshes)),
    `CONTROL: a record run with the cull on and the sets off reads over the row (${ctlB.map((r) => `${r.place} ${r.profile} ${r.drawsMax} / ${r.meshesMax}`).join(', ') || 'none'}): the sets are what holds the places nearer Venice`);
  // lane/city-c7 (phase 7): Stormside's six are NEAR ONLY (the far mesh is at its shared cap): with city.stormside on the far mesh gets
  // smaller (their arches and cleared blocks leave it), never bigger; the fountain's states change colours, never triangles; their own
  // view is one small mesh, one emissive light mesh, and ring instances, no texture and no file
  const ALL_C4: DoorsOn = { ...SHIPPED_DOORS, cards: true, nexus: true, promos: true, arts: true };
  const farStorm = farGeometry({ ...ALL_C4, stormside: true }).idx.length / 3;
  console.log(`  Stormside on (with every C4 switch): ${farStorm} far triangles (${farStorm - farAll} against ${farAll})`);
  ok(farStorm < farAll, `Stormside leaves the far mesh smaller (${farAll} -> ${farStorm})`);
  for (const f of ['dry', 'light'] as const) ok(farGeometry({ ...ALL_C4, stormside: true, fountain: f }).idx.length / 3 === farStorm, `the fountain ${f}: the same far triangles`);
  const rv = readFileSync(resolve(__dirname, '../lib/adventure/city/cityRestoreView.ts'), 'utf8').replace(/\/\/.*$|\/\*[\s\S]*?\*\//gm, '');
  ok((rv.match(/\.mesh\(/g) ?? []).length === 2 && !/Texture|SceneLoader|ImportMesh|\.glb|\.ktx2|\.png|\.jpg/.test(rv), 'the restore view makes two small meshes (Stormside near, the light fountain) and no texture or file');
  ok(/rv\.setOn\(!inPark\(p\.x, p\.z\)\)/.test(mode), 'the mode applies the phone\'s quiet rule to the restore view every frame');
  const stormLit = cityStormDoors({ ...ALL_C4, stormside: true });
  const stormTrisAll = stormNearGeometry(stormLit).idx.length / 3;
  let stormNearMax = 0;
  for (const st of CITY_STOPS) stormNearMax = Math.max(stormNearMax, stormNearGeometry(stormNearAt(stormLit, st.at[0], st.at[1], 'mobile')).idx.length / 3);
  console.log(`  Stormside's near mesh: ${stormTrisAll} triangles all six restored; ${stormNearMax} at the busiest stop on a phone`);
  ok(stormTrisAll <= 1600, `Stormside's near mesh stays within 1600 triangles (got ${stormTrisAll})`);
  ok(stormNearGeometry(stormNearAt(stormLit, 0, 0, 'mobile')).empty, 'CONTROL: none of it from the square on a phone');

  // lane/city-c9 (phase 9, life II): the racks and the Laundromat, Photo Booth and Mailbox are NEAR ONLY (the far mesh is at its cap):
  // none of them is a far arch; their one near mesh stays inside its measured cap at every stop and every place; the ridden vehicle
  // is one small mesh; no texture, no file; the routines' people keep city-c8's phone caps
  {
    const C9: DoorsOn = { ...ALL_C4, sports: true, edges: true, edgesHighpine: true, stormside: true, life: true };
    for (const a of cityDarkArches(C9)) ok(!ERRAND_IDS.includes(a.id), `${a.id}: no errand place is a far arch`);
    const racks = bikeRacks((x, z) => clearAt(x, z, C9), []);
    ok(racks.length === CITY_STOPS.length, `a rack beside every stop (${racks.length} of ${CITY_STOPS.length}; the plan leaves out Venice's, in its park)`);
    const pts: Array<[string, number, number]> = [...CITY_STOPS.map((q) => [q.id, q.at[0], q.at[1]] as [string, number, number]), ...ERRAND_PLACES.map((q) => [q.id, q.ring[0], q.ring[1]] as [string, number, number]), ...racks.map((q) => [q.id, q.ring[0], q.ring[1]] as [string, number, number])];
    for (const tier of ['mobile', 'desktop'] as const) {
      let worst = 0, at = '';
      for (const [id, x, z] of pts) { const n = rideNearAt(racks, ERRAND_PLACES, x, z, tier); const t = rideNearGeometry(n.racks, n.places).idx.length / 3; if (t > worst) { worst = t; at = id; } }
      console.log(`  life II near mesh (${tier}): ${worst} triangles at its busiest (${at})`);
      ok(worst <= RIDE_NEAR_TRIS_MAX[tier], `the racks' and places' near mesh on ${tier} stays within ${RIDE_NEAR_TRIS_MAX[tier]} triangles (got ${worst})`);
      ok(RIDE_NEAR_TRIS_MAX[tier] <= Math.ceil(worst * 1.05) + 4, `the ${tier} cap ${RIDE_NEAR_TRIS_MAX[tier]} is the measurement + 5 %, not a raise (computed ${worst})`);
    }
    ok(rideNearGeometry(racks, ERRAND_PLACES).idx.length / 3 > RIDE_NEAR_TRIS_MAX.mobile, 'CONTROL: every rack and place at once is over the phone cap — the near rule is what holds it');
    ok(vehicleGeometry('bike').idx.length / 3 <= 160 && vehicleGeometry('board').idx.length / 3 <= 60, `the ridden bike and board are small (${vehicleGeometry('bike').idx.length / 3} / ${vehicleGeometry('board').idx.length / 3} triangles)`);
    const rv2 = readFileSync(resolve(__dirname, '../lib/adventure/city/cityRideView.ts'), 'utf8').replace(/\/\/.*$|\/\*[\s\S]*?\*\//gm, '');
    ok((rv2.match(/\.mesh\(/g) ?? []).length === 2 && !/Texture|SceneLoader|ImportMesh|\.glb|\.ktx2|\.png|\.jpg/.test(rv2), 'the ride view makes two small meshes (the near mesh, the ridden vehicle) and no texture or file');
    ok(/two\.setOn\(!inPark\(p\.x, p\.z\)\)/.test(mode), 'the mode applies the phone\'s quiet rule to life II every frame');
    const plan = cityLifeTwoPlan({ doors: C9, routineDoors: routineDoorsOf(C9), rings: [], clear: () => true }, { clock: true, pick: 'clear', vehicles: false, spotsOn: false });
    let most = 0;
    for (const st of plan.extra?.stands ?? []) for (const part of DAY_PARTS) most = Math.max(most, standsNear(st.a[0], st.a[2], part, true, true, new Set(), plan.extra).reduce((a, w) => a + w.n, 0));
    ok((plan.extra?.stands.length ?? 0) > 0 && most <= PHONE_MAX_PEOPLE, `with the routines a phone still draws at most ${PHONE_MAX_PEOPLE} people (most ${most})`);
  }

  // lane/city-c10 (phase 10, Together; city.presence ships 0): every friend drawn is ONE small mesh (no texture, no file, no skinned
  // body); a phone draws at most a stand of friends, and each takes one of city-c8's six people — the six never grows
  {
    ok(CITY_PRESENCE === 0, 'city.presence ships 0 (the owner redeploys netd and runs the two-phone test first)');
    const pv = readFileSync(resolve(__dirname, '../lib/adventure/city/cityPresenceView.ts'), 'utf8').replace(/\/\/.*$|\/\*[\s\S]*?\*\//gm, '');
    ok((pv.match(/new Mesh\(/g) ?? []).length === 1 && !/Texture|SceneLoader|ImportMesh|spawnNpc|\.glb|\.ktx2|\.png|\.jpg/.test(pv), 'the figures are one mesh, with no texture, file or skinned body');
    const phoneTris = TRIS_PER_FIGURE * PHONE_FRIENDS_MAX, deskTris = TRIS_PER_FIGURE * DESKTOP_FRIENDS_MAX;
    console.log(`  the party's figures: ${phoneTris} triangles at most on a phone, ${deskTris} on a desktop`);
    ok(phoneTris <= 350 && deskTris <= 560, `the figures' mesh stays small (${phoneTris} / ${deskTris} triangles)`);
    let worst = 0, control = 0;
    for (const st of LIFE_STANDS) for (const part of DAY_PARTS) for (let f = 0; f <= PHONE_FRIENDS_MAX; f++) {
      const x = (st.a[0] + st.b[0]) / 2, z = (st.a[2] + st.b[2]) / 2;
      worst = Math.max(worst, f + standsNear(x, z, part, true, true, new Set(), undefined, PHONE_MAX_PEOPLE - f).reduce((a, w) => a + w.n, 0));
      control = Math.max(control, f + standsNear(x, z, part, true, true).reduce((a, w) => a + w.n, 0));
    }
    ok(worst <= PHONE_MAX_PEOPLE, `with the party's figures a phone draws at most ${PHONE_MAX_PEOPLE} people in all (most ${worst})`);
    ok(control > PHONE_MAX_PEOPLE, `CONTROL: without the friends' places taken from the crowd it would be ${control} — the reserve is what holds it`);
    ok(/cityPresenceOn\(\) \? mountCityTogether\(/.test(mode) && /reserve: \(\) => cityPeopleReserve\(\) \+ \(streetPeople\?\.\(\) \?\? 0\)/.test(mode), 'the mode mounts the figures only with city.presence on, and hands the life view the reserve (lane/homes-cities: plus the people of the building street)');
  }

  console.log(`\ncity-budget: ${passed} passed, ${failed} failed`);
  if (failed) process.exit(1);
}
