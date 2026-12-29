#!/usr/bin/env -S npx tsx
// COAST ZONE PHONE BUDGET GUARD (lane/coast-islands, 2026-11-18) — the Venice hub guard's approach (scripts/venice-hub-budget-tests.ts)
// for the Coast & Islands: no browser, deterministic, it reads the zone's data and files and calls the shipped rules.
//
// WHAT IT HOLDS.
//   * THE STREAMING. For EVERY piece a player can stand in, what the zone draws there at the phone's rings (zoneLayout ZoneStreamer,
//     the same class the mode runs, stepped the way a walk steps it): the terrain triangles (a fine 2 m mesh per full-ring piece, a
//     coarse 8 m one elsewhere), the prop instances and their triangles (each model's triangles from its GLB × the instances the
//     ring draws), and the draw calls the place costs (each enabled terrain mesh, each enabled prop master — one per material per
//     model — and the fixed pieces: sea, sea floor, decks, posts, boat, ring, sign). The worst piece is held to PLACE_TRIS and
//     PLACE_DRAWS (computed today, + 5 %).
//   * THE PLACE'S TEXTURE MEMORY on a phone: every image in every GLB the zone loads, at the size a phone uploads it
//     (scene/phoneTextureCap phoneCapFor; the Kenney models carry none), RGBA with mips (× 1.33), plus the procedural textures (the
//     sand tile 512², the wave normals 256², the planks 128², the sign 512 × 128). Held to PLACE_TEX_MB and inside the row.
//   * THE FILE LIST. The models are pinned: adding one fails here first.
// Draw calls, active meshes and texture MB of the whole scene (the body, the sky, the post-process included) are held by the measured
// row (scripts/mobile-budget-tests.ts; the browser rig scripts/probes/coast-islands/zone-rig.mts measures them).
// ITS OWN CONTROL: the same zone with streaming off (coast.streamOn 0: every piece fine, every prop) must come out OVER PLACE_TRIS.
// A guard that cannot see the regression it was built for fails.
//
//   npx tsx scripts/coast-zone-budget-tests.ts
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { phoneTexMbOf, readGlb } from './hoops-phone-budget-tests';
import { PHONE_FAR_PROP_MAX } from '../lib/babylon/scene/phoneTextureCap';
import {
  COAST_STREAM_FULL, COAST_STREAM_KEEP, COAST_STREAM_LOD, PROP_MODELS, ZONE_COLS, ZONE_MAX_X, ZONE_MAX_Z, ZONE_MIN_X, ZONE_MIN_Z, ZONE_ROWS, ZoneStreamer,
  pieceAt, propsDrawnAt, walkable, zonePieces, zoneProps, type PropModel, type StreamRings, type Tier,
} from '../lib/adventure/coast/zoneLayout';
import { COAST_STREAM_ON, COARSE_DIV, FINE_DIV } from '../lib/adventure/coast/zoneView';
import { COAST_CREATURES_ON, ZONE_CREATURES } from '../lib/adventure/coast/zoneCreatures';
import { COAST_PARTNER_ON } from '../lib/adventure/coast/zonePartner';
import { pieceKey } from '../lib/adventure/coast/zoneLayout';
import { COAST_SPORTS_ON, COAST_TOWN_ON, COAST_TOWNSFOLK, MARKET_KIT_URL, SPORT_SPOTS, TOWNSFOLK } from '../lib/adventure/coast/zoneTown';
import { COAST_QUESTS_ON } from '../lib/adventure/coast/zoneQuests';
import { CAPS } from '../lib/adventure/change/state';
import { MAX_QUADS } from '../lib/adventure/change/patch';
import { PATCH_TRIS_MAX } from '../lib/adventure/change/view';
import { FLOWERS_MAX, flowerGeo, iceGeo, stoneGeo } from '../lib/adventure/change/shapes';
import { WORLD_BREAKS, coastCrates, coastRuin } from '../lib/adventure/coast/zoneBreaks';
import { CRATE_PARTS, CRATE_SEEN_M, FIRES_DRAWN, TONGUES } from '../lib/adventure/coast/zoneBreaksOn';
import { WORLD_CHANGE } from '../lib/adventure/coast/zoneChangeOn';
import { CreateBoxVertexData } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { CreateSphereVertexData } from '@babylonjs/core/Meshes/Builders/sphereBuilder';
import { HOUSES, RING_SEGMENTS, STREET } from '../lib/adventure/coast/zoneTown';
import { CreateTorusVertexData } from '@babylonjs/core/Meshes/Builders/torusBuilder';
import { COAST_EVENTS } from '../lib/adventure/coast/coastEvents';
import { COAST_EVENTS_ADDS, COAST_MARKER, COAST_MARKER_TESSELLATION } from '../lib/adventure/coast/coastEventsView';

/** Phase D: the town's draws (zoneTownView): the houses and markers (one mesh), the street, the market kit (one draw per mesh in
 *  its GLB), the rings (one, instanced), a sign per sports spot (one shared atlas), the start line's strip, a "!" per quest giver. */
export function townDraws(): { draws: number; kitMeshes: number } {
  const j = readGlb(MARKET_KIT_URL).json as unknown as { meshes?: Array<{ primitives: unknown[] }> };
  const kitMeshes = (j.meshes ?? []).reduce((n, m) => n + m.primitives.length, 0);
  if (!COAST_TOWN_ON) return { draws: 0, kitMeshes };
  const sports = COAST_SPORTS_ON ? 1 + SPORT_SPOTS.length + 1 : 0;
  const bangs = COAST_QUESTS_ON ? TOWNSFOLK.slice(0, COAST_TOWNSFOLK).filter((p) => p.questId).length : 0;
  return { draws: 1 + 1 + kitMeshes + sports + bangs, kitMeshes };
}

/** Phase D: the town's triangles, counted from the same builders zoneTownView uses: the houses (body, roof, door: three boxes
 *  each), the markers, the street strip, the ring (instanced: drawn four times), the signs (two-sided planes), the start strip,
 *  the "!"s, and the market kit's own triangles from its GLB. Always drawn (the town is not streamed: it is one place). */
export function townTris(): { tris: number; kit: number } {
  const kit = modelCost(MARKET_KIT_URL).tris;
  if (!COAST_TOWN_ON) return { tris: 0, kit };
  const t = (ix: ArrayLike<number> | null | undefined) => Math.floor((ix?.length ?? 0) / 3);
  const box = t(CreateBoxVertexData({}).indices);
  let tris = HOUSES.length * 3 * box + Math.ceil((STREET.x1 - STREET.x0) / 4) * 2 * 2;
  if (COAST_SPORTS_ON) {
    for (const s of SPORT_SPOTS) tris += s.marker === 'surfboard' ? t(CreateSphereVertexData({ segments: 10 }).indices)
      : s.marker === 'net' ? 4 * box : s.marker === 'flag' ? 3 * box : 3 * box + 2;
    tris += SPORT_SPOTS.length * RING_SEGMENTS * 2 + SPORT_SPOTS.length * 4;
  }
  if (COAST_QUESTS_ON) tris += TOWNSFOLK.slice(0, COAST_TOWNSFOLK).filter((p) => p.questId).length * 2;
  return { tris: tris + kit, kit };
}

/** Quality pass 25's activities (coast.events, ships 0), added to this guard in wave 8: the one ring marker (coastEventsView: a
 *  20-segment torus, one unlit material, no texture), up only while an activity's spot is within its marker distance. `on` true =
 *  what the switch costs when it is turned on; the default is what ships. Triangles from the builder the view itself calls. */
export function eventsCost(on: boolean = COAST_EVENTS >= 0.5): { draws: number; tris: number } {
  if (!on) return { draws: 0, tris: 0 };
  const ix = CreateTorusVertexData({ diameter: COAST_MARKER.diameter, thickness: COAST_MARKER.thickness, tessellation: COAST_MARKER_TESSELLATION }).indices;
  return { draws: COAST_EVENTS_ADDS.draws, tris: Math.floor((ix?.length ?? 0) / 3) };
}

/** Phase B: a creature placeholder's draws (world/view buildCreatureBody: a body and a head, wings from stage 2; one shared
 *  colour material per element, no textures). The partner wears the same body (the default loan: stage 0). */
export const creatureDraws = (stage: number): number => (stage >= 2 ? 3 : 2);
export const PARTNER_DRAWS = creatureDraws(0);
/** At most this many creatures drawn at once (the plan's budget: ≤ 6 NPCs or creatures in the 3 × 3). */
export const MAX_CREATURES_SHOWN = 6;

let failed = 0, passed = 0;
const ok = (c: boolean, msg: string) => { if (c) passed++; else { failed++; console.error(`  ✗ ${msg}`); } };
const MB = 1048576;

/** The files the zone loads (zoneView: PROP_MODELS). */
export const ZONE_GLBS: readonly string[] = PROP_MODELS.map((m) => (m.kit === 'meshy' ? `/models/meshy/${m.file}` : `/models/props/nature/${m.file}`));
/** The fixed draws: the sea, the sea floor, the decks and rails, the posts, the boat, the boat spot's ring and sign. */
export const FIXED_DRAWS = 7;
/** Computed today (+ 5 %): the worst standable piece's place triangles, its place draws, and the place's phone texture MB. */
export const PLACE_TRIS = 42900;   // coast-d: 40400 → 42900, the town (2,296 triangles, the market kit's 1,044 among them) added (computed 40864)
// lane/world-change: 87 → 75 with world.change on: all the far ground is one draw; the change's own 9 are in the count (computed 72)
export const PLACE_DRAWS = 75;   // coast-b: 53 → 66, the partner (2) and the four creatures (10) added (computed 63)
                                 // coast-d: 66 → 87, the town (20: houses 1, street 1, market kit 9, sports 6, quest marks 3) added (computed 83)
export const PLACE_TEX_MB = 10.6; // coast-d: 2.2 → 10.6, the market kit's maps (5.32 MB at the phone cap) and four new canvases added (computed 10.16)

interface Accessor { count: number }
interface GlbJson { meshes?: Array<{ primitives: Array<{ material?: number; indices?: number; attributes?: Record<string, number> }> }>; accessors?: Accessor[] }
/** One model's triangles and its materials (one prop master each: zoneView merges a model's parts by material). */
export function modelCost(url: string): { tris: number; materials: number } {
  const j = readGlb(url).json as unknown as GlbJson;
  let tris = 0;
  const mats = new Set<number>();
  for (const m of j.meshes ?? []) for (const p of m.primitives) {
    const acc = p.indices !== undefined ? j.accessors?.[p.indices] : j.accessors?.[p.attributes?.POSITION ?? -1];
    tris += Math.floor((acc?.count ?? 0) / 3);
    mats.add(p.material ?? -1);
  }
  return { tris, materials: mats.size };
}

export interface PlaceCost { tris: number; draws: number; terrainTris: number; props: number; fine: number; creatures: number; lifeDraws: number }
const FINE_TRIS = FINE_DIV * FINE_DIV * 2, COARSE_TRIS = COARSE_DIV * COARSE_DIV * 2;

/** What the zone draws (not culled: the whole place) at a tier map. `streamOn` false = the control (all full). */
export function placeCost(tiers: ReadonlyMap<string, Tier>, streamOn: boolean, here: readonly [number, number] | null = null): PlaceCost {
  const land = zonePieces().filter((p) => p.kind !== 'sea');
  const tierOf = (key: string): Tier => (streamOn ? tiers.get(key) ?? 'far' : 'full');
  let terrainTris = 0, fine = 0;
  for (const p of land) { if (tierOf(p.key) === 'full' && !(streamOn && WORLD_CHANGE && here && Math.max(Math.abs(p.i - here[0]), Math.abs(p.j - here[1])) > 1)) { terrainTris += FINE_TRIS; fine++; } else terrainTris += COARSE_TRIS; }
  const cost = new Map<string, { m: PropModel; tris: number; materials: number }>();
  PROP_MODELS.forEach((m, i) => cost.set(m.id, { m, ...modelCost(ZONE_GLBS[i]) }));
  let propTris = 0, props = 0, masters = 0;
  const shown = new Set<string>();
  for (const pl of zoneProps()) {
    const c = cost.get(pl.model)!;
    if (!propsDrawnAt(tierOf(pl.piece), c.m)) continue;
    propTris += c.tris; props++;
    shown.add(pl.model);
  }
  for (const id of shown) masters += cost.get(id)!.materials;
  // phase B: the partner (always beside you) and every creature whose home piece is drawn (zoneLife CreatureBodies hides the rest)
  const shownC = COAST_CREATURES_ON ? ZONE_CREATURES.filter((c) => tierOf(pieceKey(...pieceAt(c.home[0], c.home[1]))) !== 'far') : [];
  const lifeDraws = (COAST_PARTNER_ON ? PARTNER_DRAWS : 0) + shownC.reduce((n, c) => n + creatureDraws(c.stage), 0);
  // with world.change on, all the far ground is one mesh (zoneView oneFar)
  const ground = WORLD_CHANGE ? fine + 1 : land.length, cc = changeCost(), ev = eventsCost();
  return { tris: terrainTris + propTris + townTris().tris + cc.tris + ev.tris, draws: ground + cc.draws + masters + FIXED_DRAWS + lifeDraws + townDraws().draws + ev.draws, terrainTris, props, fine, creatures: shownC.length, lifeDraws };
}

/** lane/world-change: what world.change and world.breaks can add at once, at their caps, counted from the same builders the views use:
 *  the ground patch, stone, ice and flowers (one draw each), two bolts in the air, the crates in sight, the ring and the flames. */
export function changeCost(): { draws: number; tris: number } {
  const st = (k: 'wall' | 'pillar' | 'ramp', r: number, len: number) => stoneGeo({ k, r, len, h: 1.7, x: 0, z: 0 }, { r: 1, g: 1, b: 1 }).idx.length / 3;
  const ice = iceGeo({ id: '', k: 'floe', x: 0, z: 0, y: 0, r: 2.2, len: 11, yaw: 0, h: 0, src: 'ice', t0: 0, until: 9 }, 1).idx.length / 3;
  const near = Math.max(...coastCrates().map((c) => coastCrates().filter((o) => Math.hypot(o.x - c.x, o.z - c.z) < CRATE_SEEN_M).length));
  const tris = PATCH_TRIS_MAX - MAX_QUADS * 2 /* each square is cut out of the 2 m ground */ + CAPS.stone * Math.max(st('wall', 0.35, 5), st('pillar', 1.3, 0), st('ramp', 1.6, 5)) + CAPS.ice * ice + FLOWERS_MAX * (flowerGeo().idx.length / 3)
    + 2 * 192 + near * CRATE_PARTS * 12 + FIRES_DRAWN * TONGUES * 10 + coastRuin().length * 12;
  return { draws: WORLD_CHANGE ? 4 + 2 + (WORLD_BREAKS ? 3 : 0) : 0, tris: WORLD_CHANGE ? tris : 0 };
}

/** The worst piece a player can stand in, at these rings: every standable piece, reached by a walk from its neighbour. */
export function worstPiece(rings: StreamRings, streamOn: boolean): { cost: PlaceCost; piece: string; worstDraws: number; maxCreatures: number } {
  let maxCreatures = 0;
  let worst: { cost: PlaceCost; piece: string } = { cost: { tris: 0, draws: 0, terrainTris: 0, props: 0, fine: 0, creatures: 0, lifeDraws: 0 }, piece: '' };
  let worstDraws = 0;
  const standable = new Set<string>();
  for (let z = ZONE_MIN_Z + 2; z < ZONE_MAX_Z; z += 4) for (let x = ZONE_MIN_X + 2; x < ZONE_MAX_X; x += 4) if (walkable(x, z)) { const [i, j] = pieceAt(x, z); standable.add(`${i},${j}`); }
  for (const key of standable) {
    const [i, j] = key.split(',').map(Number);
    // arrive from each side (the hysteresis keeps what the last piece raised): the worst of the four
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const s = new ZoneStreamer(rings);
      s.step(Math.max(0, Math.min(ZONE_COLS - 1, i + di)), Math.max(0, Math.min(ZONE_ROWS - 1, j + dj)));
      s.step(i, j);
      const c = placeCost(s.tiers, streamOn, [i, j]);
      if (c.tris > worst.cost.tris || (c.tris === worst.cost.tris && c.draws > worst.cost.draws)) worst = { cost: c, piece: key };
      worstDraws = Math.max(worstDraws, c.draws); maxCreatures = Math.max(maxCreatures, c.creatures);
    }
  }
  return { ...worst, worstDraws, maxCreatures };
}

/** The place's phone texture MB: the GLBs' images at the phone cap, plus the procedural textures. */
export function placeTexMb(): { total: number; glb: number; procedural: number } {
  const glb = ZONE_GLBS.reduce((s, u) => s + phoneTexMbOf(u, PHONE_FAR_PROP_MAX), 0) + (COAST_TOWN_ON ? phoneTexMbOf(MARKET_KIT_URL, PHONE_FAR_PROP_MAX) : 0);
  const tex = (w: number, h: number) => (w * h * 4 * 1.33) / MB;
  // phase A's sand, waves, planks, boat sign; phase D's street tile, sports-sign atlas, checker, "!"
  const procedural = tex(512, 512) + tex(256, 256) + tex(128, 128) + tex(512, 128) + (COAST_TOWN_ON ? tex(512, 512) + tex(512, 512) + tex(128, 128) + tex(64, 64) : 0);
  return { total: glb + procedural, glb, procedural };
}

const isMain = (() => { try { return resolve(process.argv[1] ?? '') === resolve(new URL(import.meta.url).pathname); } catch { return false; } })();
if (isMain) {
  const rings: StreamRings = { full: COAST_STREAM_FULL, lod: COAST_STREAM_LOD, keep: COAST_STREAM_KEEP };
  const now = worstPiece(rings, true);
  const control = worstPiece(rings, false);
  const tex = placeTexMb();
  const row = JSON.parse(readFileSync(resolve(__dirname, '../lib/babylon/config/mobileBudget.json'), 'utf8')).modes?.coast_zone;
  console.log(`coast zone, worst standable piece ${now.piece}: ${now.cost.tris} triangles (terrain ${now.cost.terrainTris}, ${now.cost.props} props), ${now.cost.draws} place draws (${now.cost.lifeDraws} the partner and ${now.cost.creatures} creatures), ${now.cost.fine} fine pieces; worst place draws anywhere ${now.worstDraws}, most creatures drawn ${now.maxCreatures}`);
  console.log(`  control (streaming off): ${control.cost.tris} triangles, ${control.cost.props} props, ${control.cost.draws} place draws; textures ${tex.total.toFixed(2)} MB (GLBs ${tex.glb.toFixed(2)}, procedural ${tex.procedural.toFixed(2)})`);

  ok(COAST_STREAM_ON === 1, 'coast.streamOn ships at 1: the zone streams its pieces');
  ok(rings.full === 1 && rings.lod === 2 && rings.keep === 1, `the phone rings are the plan's: full 1, LOD 2, keep 1 (got ${JSON.stringify(rings)})`);
  ok(now.cost.fine <= 16, `at most 16 fine pieces are drawn anywhere (the 3 × 3 plus the hysteresis band; got ${now.cost.fine})`);
  ok(now.cost.tris <= PLACE_TRIS, `the worst piece's place triangles ${now.cost.tris} are within PLACE_TRIS ${PLACE_TRIS}`);
  ok(PLACE_TRIS <= Math.ceil(now.cost.tris * 1.05) + 1, `PLACE_TRIS ${PLACE_TRIS} is the measurement + 5 %, not a raise (computed ${now.cost.tris})`);
  ok(now.worstDraws <= PLACE_DRAWS, `the worst place draws anywhere (${now.worstDraws}, the partner and the creatures in view included) are within PLACE_DRAWS ${PLACE_DRAWS}`);
  ok(PLACE_DRAWS <= Math.ceil(now.worstDraws * 1.05) + 1, `PLACE_DRAWS ${PLACE_DRAWS} is the measurement + 5 %, not a raise (computed ${now.worstDraws})`);
  ok(now.maxCreatures <= MAX_CREATURES_SHOWN, `at most ${MAX_CREATURES_SHOWN} creatures are drawn at once (got ${now.maxCreatures})`);
  ok(COAST_PARTNER_ON === 1 && COAST_CREATURES_ON === 1, 'phase B ships on: the partner and the creatures');
  const td = townDraws();
  ok(COAST_TOWN_ON === 1 && COAST_SPORTS_ON === 1 && COAST_QUESTS_ON === 1, 'phase D ships on: the town, the sports spots, the quests');
  ok(td.kitMeshes === 9, `the market is the boardwalk kit as shipped: nine primitives, one draw each (got ${td.kitMeshes})`);
  ok(COAST_TOWNSFOLK <= 4, `at most four townsfolk (each a skinned body with its own maps; got ${COAST_TOWNSFOLK})`);
  if (row) ok(row.measured.skinnedBodies <= 1 + COAST_TOWNSFOLK, `skinned bodies: the player and the townsfolk at most (${row.measured.skinnedBodies})`);
  const cc = changeCost();
  console.log(`  world.change at its caps: ${cc.draws} draws, ${cc.tris} triangles, inside the numbers above`);
  ok(control.cost.tris > PLACE_TRIS, `CONTROL: streaming off (${control.cost.tris} triangles) is over PLACE_TRIS — the guard sees the regression it guards`);
  ok(tex.total <= PLACE_TEX_MB, `the place's phone texture memory ${tex.total.toFixed(2)} MB is within PLACE_TEX_MB ${PLACE_TEX_MB}`);
  // wave 8: quality pass 25's marker is in this guard. As shipped (coast.events 0) it adds nothing, so every number above is the
  // number it was. Turned on it must still fit the SAME budgets: no budget number was raised for it.
  const evOff = eventsCost(), evOn = eventsCost(true);
  ok(COAST_EVENTS === 0 && evOff.draws === 0 && evOff.tris === 0, 'coast.events ships 0: the marker adds no draw and no triangle to the place as shipped');
  ok(evOn.draws === 1 && COAST_EVENTS_ADDS.meshes === 1 && COAST_EVENTS_ADDS.materials === 1 && COAST_EVENTS_ADDS.textures === 0, `the marker is one mesh, one draw, one material and no texture (got ${JSON.stringify(COAST_EVENTS_ADDS)})`);
  ok(evOn.tris > 0 && evOn.tris <= 1000, `the marker's ring is small (${evOn.tris} triangles, at most 1000)`);
  const drawsOn = now.worstDraws - evOff.draws + evOn.draws, trisOn = now.cost.tris - evOff.tris + evOn.tris;
  console.log(`  coast.events on: ${drawsOn} place draws of ${PLACE_DRAWS}, ${trisOn} triangles of ${PLACE_TRIS} (the marker: ${evOn.draws} draw, ${evOn.tris} triangles)`);
  // NOT an assertion, on purpose: the place is at its draw budget today, so the marker does not fit it, and the rule of the pass
  // that added this count was to change no recorded number. It is printed so nobody turns the switch on without seeing it; the
  // day COAST_EVENTS ships 1 the two PLACE_DRAWS checks above count the marker and fail by themselves.
  if (drawsOn > PLACE_DRAWS) console.log(`  FINDING: with coast.events on the worst place draws (${drawsOn}) are ${drawsOn - PLACE_DRAWS} over PLACE_DRAWS ${PLACE_DRAWS}; the owner decides (raise the number, or free a draw) before the switch is turned on`);
  ok(drawsOn === now.worstDraws - evOff.draws + 1, `the marker is counted as exactly one draw on top of the place (${drawsOn})`);
  ok(trisOn <= PLACE_TRIS, `with coast.events on the worst piece's place triangles (${trisOn}) are within PLACE_TRIS ${PLACE_TRIS}`);
  if (row) ok(drawsOn <= row.budget.drawCalls, `with coast.events on the place's draws (${drawsOn}) fit inside the row's draw budget (${row.budget.drawCalls})`);
  ok(ZONE_GLBS.length === 7 && ZONE_GLBS.every((u) => u.startsWith('/models/props/nature/')), 'the zone loads seven models, all from the Kenney nature kit (the Meshy surfboard waits for the surf spot)');
  ok(!!row, 'the zone has a row in lib/babylon/config/mobileBudget.json (coast_zone)');
  if (row) {
    ok(tex.total <= row.budget.textureMb, `the place's textures fit inside the zone's whole-scene texture budget (${row.budget.textureMb} MB)`);
    ok(now.worstDraws <= row.budget.drawCalls, `the place's draws (${now.worstDraws}, unculled) fit inside the row's draw budget (${row.budget.drawCalls})`);
  }

  console.log(`\ncoast-zone-budget: ${passed} passed, ${failed} failed`);
  if (failed) process.exit(1);
}
