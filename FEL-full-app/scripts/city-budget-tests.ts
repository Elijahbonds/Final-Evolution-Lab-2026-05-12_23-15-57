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
import { citySportsDoors } from '../lib/adventure/city/citySports';   // lane/city-c5
import { sportsNearAt, sportsNearGeometry } from '../lib/adventure/city/citySportsView';   // lane/city-c5
// lane/city-c8: the life places (phase 8, Life I: people), their near mesh and the people's caps
import { cityLifeDoors, lifeFixtures } from '../lib/adventure/city/cityLifePlaces';
import { lifeNearAt, lifeNearGeometry, standsNear } from '../lib/adventure/city/cityLifeView';
import { DAY_PARTS, PHONE_MAX_PEOPLE } from '../lib/adventure/city/cityLifePeople';
import { v1Area, v1Spots } from '../lib/adventure/venice/hubWorld';
// lane/city-c6 (phase 6, wheels and edges): the doors on the arches' boxes, the rest near-only
import { CITY_EDGES, CITY_EDGES_HIGHPINE } from '../lib/adventure/city/cityUi';
import { cityEdgesDoors } from '../lib/adventure/city/cityEdges';
import { edgesNearAt, edgesNearGeometry } from '../lib/adventure/city/cityEdgesView';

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
    const ALL4: DoorsOn = { ...SHIPPED_DOORS, cards: true, nexus: true, promos: true, arts: true };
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
    const ALL4: DoorsOn = { ...SHIPPED_DOORS, cards: true, nexus: true, promos: true, arts: true };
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
    let phonePeople = 0;
    for (let x = -160; x < 1184; x += 8) for (let z = -448; z < 640; z += 8) for (const p of DAY_PARTS) phonePeople = Math.max(phonePeople, standsNear(x, z, p, true, true).reduce((a, w) => a + w.n, 0));
    console.log(`  a phone's people at the busiest spot and hour: ${phonePeople}`);
    ok(phonePeople <= PHONE_MAX_PEOPLE, `a phone draws at most ${PHONE_MAX_PEOPLE} people anywhere (got ${phonePeople})`);
    const lv = readFileSync(resolve(__dirname, '../lib/adventure/city/cityLifeView.ts'), 'utf8').replace(/\/\/.*$|\/\*[\s\S]*?\*\//gm, '');
    ok((lv.match(/\.mesh\(/g) ?? []).length === 1 && !/Texture|SceneLoader|ImportMesh|\.glb|\.ktx2|\.png|\.jpg/.test(lv), 'the life view makes ONE mesh, with no texture and no file (the people: the shipped crowd and NPC hooper)');
    ok(/if \(life\) \{ if \(quiet\) life\.setOn\(!inPark\(p\.x, p\.z\)\);/.test(mode), 'the mode applies the quiet rule to the life view every frame (Venice\'s frame exactly in its park)');
  }
  const row = JSON.parse(readFileSync(resolve(__dirname, '../lib/babylon/config/mobileBudget.json'), 'utf8')).modes?.city;
  if (row) ok(CITY_TEX_MB <= row.budget.textureMb, `the shell's textures fit inside the city row's texture budget (${row.budget.textureMb} MB)`);

  console.log(`\ncity-budget: ${passed} passed, ${failed} failed`);
  if (failed) process.exit(1);
}
