#!/usr/bin/env -S npx tsx
// VENICE HUB PHONE BUDGET GUARD (lane/venice-v1, 2026-11-17) — the hoops-p08 approach (scripts/hoops-phone-budget-tests.ts) for the
// Venice hub's PLACE: no browser, deterministic, it reads files and calls the shipped rules.
//
// WHAT IT HOLDS.
//   * THE COURTS. The four courts are ONE court mesh drawn as instances (lib/adventure/venice/courtsView.ts VENICE_SHARED_COURT).
//     The painted court itself was never duplicated (visual/CourtSurface caches it per scene); what each separate court mesh added
//     was its own material and asphalt detail map (applyFloorDetailToMesh, 512²): +3 textures, about 4 MB, measured on the phone
//     rig (scripts/probes/venice-hub/hub-rig.mts: 73 MB shared, 77 MB unshared). The plan's earlier "22 MB" estimate was wrong.
//   * THE PLACE'S TEXTURE MEMORY on a phone: every image in every GLB the courts view loads, at the size a phone uploads it
//     (scene/phoneTextureCap phoneCapFor), RGBA with mips (× 1.33) — the hoop, the Venice dressing's palms and boardwalk kit — plus
//     its procedural textures (the painted court once at the phone's 1024², an asphalt detail map per court MESH at 512², three
//     tiled grounds at 512², a sign per court at 512 × 128). Improvement pass (2026-11-17): with the park furniture on
//     (venue.veniceLookV2) the four signs become ONE name-board atlas (512 × 128 a court, BOARD_ROW: the same bytes) plus the
//     chain-link weave (128²); the gulls (venue.veniceLife) add one 64² sprite. The watchers are desktop-only (no phone texture).
//     Held to PLACE_TEX_MB (computed today, + 5 %) and inside the hub's mobileBudget.json row.
//   * THE FILE LIST. The view's GLBs are pinned: adding a model, a LOD or the crowd strip fails here first.
//   * THE PLANTERS (lane/hub-budget, 2026-12-02). With the hub's middle distance on (venue.hubMidgroundV1 1, owner 2026-12-02 "Turn it
//     on"; lib/adventure/venice/midground.ts) a phone also loads the planter islands' kit models and their 64² footprint. Their one
//     image is the planter's colour map, an EXTERNAL file next to its GLB (city-suburban/Textures/colormap.png, 512²), which
//     phoneTexMbOf (GLB-embedded images only) reads as 0: owner-calls-3 found the guard counted the courts' files and not these
//     (about 1 MB measured). Counted here from the files, with the same phone cap; the tents are desktop and high only.
// Draw calls and active meshes are held by the measured row (scripts/mobile-budget-tests.ts; the browser rig
// scripts/probes/venice-hub/hub-rig.mts measures them).
// ITS OWN CONTROL: the same place with the courts unshared (a mesh, material and detail map per court, perf.veniceSharedCourt 0) must come out OVER
// PLACE_TEX_MB. A guard that cannot see the regression it was built for fails.
//
//   npx tsx scripts/venice-hub-budget-tests.ts
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { phoneTexMbOf, readGlb, imageSize } from './hoops-phone-budget-tests';
import { VENICE_ENV2_DIR, VENICE_PALM_LODS } from '../lib/babylon/visual/venuePropSets';
import { MESHY_DIR } from '../lib/babylon/visual/meshyProps';
import { PHONE_MODEL_TEXTURE_MAX, PHONE_FAR_PROP_MAX, phoneCapFor } from '../lib/babylon/scene/phoneTextureCap';
import { VENICE_SHARED_COURT } from '../lib/adventure/venice/courtsView';
import { v1Spots } from '../lib/adventure/venice/hubWorld';
import { BOARD_ROW, VENICE_LOOK_V2 } from '../lib/adventure/venice/courtsDressing';
import { VENICE_LIFE, GULLS, VENICE_PHONE_WATCHERS, PHONE_WATCHERS } from '../lib/adventure/venice/hubLife';
import { COURT_LIFE } from '../lib/adventure/venice/courtLife';
import { CROWD_BODY_URLS } from '../lib/babylon/visual/crowd/crowdBake';
import { VENICE_COAST_DOOR } from '../lib/adventure/venice/coastDoor';
import { layoutClips } from '../lib/babylon/visual/crowd/crowdVat';
import { HUB_MIDGROUND_V1, ISLAND, TENT, midgroundSet } from '../lib/adventure/venice/midground';
import { kitDir } from '../lib/babylon/visual/VenueProps';

/** V2: the phone watchers' textures — the crowd's ONE base-colour image (crowdBake keeps the first body's, at its own 1024², not
 *  phone-capped) and each body's baked animation (RGBA float: (22 bones + 1) × 4 px wide, one row per baked frame, 16 bytes a px). */
export function crowdTexMb(): number {
  const { rows } = layoutClips();
  const vat = CROWD_BODY_URLS.length * ((22 + 1) * 4 * rows * 16) / MB;
  return (1024 * 1024 * 4 * 1.33) / MB + vat;
}

let failed = 0, passed = 0;
const ok = (c: boolean, msg: string) => { if (c) passed++; else { failed++; console.error(`  ✗ ${msg}`); } };
const MB = 1048576;

/** The GLBs the courts view loads (courtsView: the hoop per court, mountVeniceDunkDressing with crowdCards false). */
export const PLACE_GLBS: readonly string[] = [
  `${MESHY_DIR}hoop.glb`,
  ...VENICE_PALM_LODS.files.map((f) => `${VENICE_ENV2_DIR}${f}`),
  `${VENICE_ENV2_DIR}venice_boardwalk_kit.glb`,
];
/** The place's texture MB on a phone, computed today with the paint shared (+ 5 %). V2 (2026-11-18): 43 -> 53 for the phone
 *  watchers (owner: "phones get a few REAL 3D people"): the crowd's one base-colour texture and five baked-animation textures. */
export const PLACE_TEX_MB = 53;

/** The GLBs a PHONE loads for the hub's middle distance (midground.ts): each island model once (thin-instanced), the tents only where
 *  midgroundSet gives the phone any (none today). */
export function midgroundPhoneGlbs(): string[] {
  const parts: ReadonlyArray<{ kit: string; model: string }> = [...ISLAND, ...(midgroundSet('mobile').tents ? [TENT] : [])];
  return [...new Set(parts.map((p) => `${kitDir(p.kit)}${p.model}.glb`))];
}
/** A GLB's textures on a phone, its EXTERNAL images too (an image with a `uri` beside the file: phoneTexMbOf reads embedded ones only).
 *  An external image uploads under the cap its URL gets (phoneCapFor: a plain image URL, uncapped). */
export function glbPhoneTexMbAll(url: string): number {
  const { json } = readGlb(url);
  const dir = url.slice(0, url.lastIndexOf('/') + 1);
  const ext = (json.images ?? []).reduce((s, img) => {
    const uri = (img as { uri?: string }).uri;
    if (img.bufferView !== undefined || !uri || uri.startsWith('data:')) return s;
    const file = `${dir}${uri}`;
    const { w, h } = imageSize(readFileSync(resolve(__dirname, '../public', file.replace(/^\//, ''))));
    const cap = phoneCapFor(file, w, h, PHONE_FAR_PROP_MAX);
    return s + (Math.min(w, cap) * Math.min(h, cap) * 4 * 1.33) / MB;
  }, 0);
  return phoneTexMbOf(url, PHONE_FAR_PROP_MAX) + ext;
}
/** Pure: the middle distance's phone textures (0 with venue.hubMidgroundV1 off): the island models' images + the 64² footprint. */
export function midgroundTexMb(on = HUB_MIDGROUND_V1 >= 0.5): { glb: number; procedural: number } {
  if (!on) return { glb: 0, procedural: 0 };
  return { glb: midgroundPhoneGlbs().reduce((s, u) => s + glbPhoneTexMbAll(u), 0), procedural: (64 * 64 * 4 * 1.33) / MB };
}

/** Pure: the place's texture MB on a phone when the courts are drawn by `courtMeshes` meshes (1 shared, 4 unshared). `mid`: the hub's
 *  middle distance (venue.hubMidgroundV1, default as shipped). */
export function placeTexMb(courtMeshes: number, o: { look2?: boolean; life?: boolean; watchers?: boolean; mid?: boolean } = {}): { total: number; glb: number; procedural: number } {
  const look2 = o.look2 ?? VENICE_LOOK_V2 >= 0.5, life = o.life ?? VENICE_LIFE >= 0.5, watchers = life && (o.watchers ?? VENICE_PHONE_WATCHERS >= 0.5);
  const mid = midgroundTexMb(o.mid ?? HUB_MIDGROUND_V1 >= 0.5);
  const glb = PLACE_GLBS.reduce((s, u) => s + phoneTexMbOf(u, PHONE_FAR_PROP_MAX), 0) + mid.glb;
  const tex = (w: number, h: number) => (w * h * 4 * 1.33) / MB;
  const courts = v1Spots().length;
  const names = look2 ? tex(BOARD_ROW.w, BOARD_ROW.h * courts) + tex(128, 128) : courts * tex(512, 128);
  const procedural = tex(PHONE_MODEL_TEXTURE_MAX, PHONE_MODEL_TEXTURE_MAX) + courtMeshes * tex(512, 512) + 3 * tex(512, 512) + names + (life ? tex(64, 64) : 0) + (watchers ? crowdTexMb() : 0) + mid.procedural;
  return { total: glb + procedural, glb, procedural };
}

const isMain = (() => { try { return resolve(process.argv[1] ?? '') === resolve(new URL(import.meta.url).pathname); } catch { return false; } })();
if (isMain) {
  const courts = v1Spots().length;
  const meshes = VENICE_SHARED_COURT >= 0.5 ? 1 : courts;
  const now = placeTexMb(meshes);
  const control = placeTexMb(courts);
  const row = JSON.parse(readFileSync(resolve(__dirname, '../lib/babylon/config/mobileBudget.json'), 'utf8')).modes?.venice_hub;
  console.log(`venice hub place on a phone: ${now.total.toFixed(1)} MB (GLBs ${now.glb.toFixed(1)}, procedural ${now.procedural.toFixed(1)}), ${meshes} court mesh for ${courts} courts; unshared: ${control.total.toFixed(1)} MB`);

  ok(courts === 4, `V1 opens four courts (got ${courts})`);
  const v1 = placeTexMb(meshes, { look2: false, life: false });
  console.log(`  V1's look and an empty park: ${v1.total.toFixed(1)} MB; the improvement pass adds ${(now.total - v1.total).toFixed(2)} MB`);

  ok(GULLS.phone <= 3, `a phone flies at most three gulls (got ${GULLS.phone})`);
  const noWatchers = placeTexMb(meshes, { watchers: false });
  ok(noWatchers.total - v1.total < 0.5, `the furniture and the gulls add under 0.5 MB of phone textures (${(noWatchers.total - v1.total).toFixed(2)} MB): the name boards cost what V1's signs did`);
  console.log(`  the phone watchers add ${(now.total - noWatchers.total).toFixed(1)} MB (crowd texture + baked animation)`);
  ok(PHONE_WATCHERS.run + PHONE_WATCHERS.ones >= 4 && PHONE_WATCHERS.run + PHONE_WATCHERS.ones <= 6, 'a phone stands 4–6 real watchers (owner 2026-11-18)');
  ok(now.total - noWatchers.total < 10, `the phone watchers cost under 10 MB of textures (${(now.total - noWatchers.total).toFixed(1)} MB)`);
  ok(COURT_LIFE.phone.courts.length === 0 && !COURT_LIFE.phone.rebounders && COURT_LIFE.phone.joggers === 0, 'a phone gets no court-life bodies (one shooter measured 57-77 draws against the row\'s 56)');
  if (row) ok(1 + COURT_LIFE.phone.courts.length <= row.budget.skinnedBodies, `the player and the phone's shooter fit the row's skinned bodies (${row.budget.skinnedBodies})`);
  ok(VENICE_SHARED_COURT === 1, 'perf.veniceSharedCourt ships at 1: one court mesh for the four');
  ok(meshes === 1, `one court mesh, drawn as instances (got ${meshes})`);
  ok(now.total <= PLACE_TEX_MB, `the place's phone texture memory ${now.total.toFixed(1)} MB is within PLACE_TEX_MB ${PLACE_TEX_MB}`);
  ok(PLACE_TEX_MB <= Math.ceil(now.total * 1.05) + 1, `PLACE_TEX_MB ${PLACE_TEX_MB} is the measurement + 5 %, not a raise (computed ${now.total.toFixed(1)})`);
  ok(control.total > PLACE_TEX_MB, `CONTROL: a mesh and detail map per court (${control.total.toFixed(1)} MB) is over PLACE_TEX_MB — the guard sees the regression it guards`);
  ok(PLACE_GLBS.length === 5 && !PLACE_GLBS.some((u) => /crowd_cards/.test(u)), 'the view loads five GLBs: the hoop, three palm LODs, the boardwalk kit (no crowd strip)');
  // lane/hub-budget: the planters (venue.hubMidgroundV1) are counted, their external colour map included
  const mid = midgroundTexMb(true), midNow = midgroundTexMb();
  const midFiles = midgroundPhoneGlbs();
  console.log(`  the hub's planters add ${(placeTexMb(meshes, { mid: true }).total - placeTexMb(meshes, { mid: false }).total).toFixed(2)} MB on a phone (${midFiles.length} kit files, ${mid.glb.toFixed(2)} MB of their images + the footprint)`);
  ok(HUB_MIDGROUND_V1 === 1 && midNow.glb === mid.glb, 'venue.hubMidgroundV1 ships on (owner 2026-12-02) and the place counts its planters');
  ok(midFiles.length === 3 && !midFiles.some((u) => /market_tent/.test(u)), `a phone loads three planter-island kit files and no tent (got ${midFiles.join(', ')})`);
  ok(midFiles.reduce((s, u) => s + phoneTexMbOf(u, PHONE_FAR_PROP_MAX), 0) === 0 && mid.glb > 1,
    `CONTROL: the planter's colour map is an external file the embedded-image count reads as 0; counted here (${mid.glb.toFixed(2)} MB)`);
  ok(mid.glb + mid.procedural < 2, `the planters cost a phone under 2 MB of textures (${(mid.glb + mid.procedural).toFixed(2)} MB)`);
  // lane/coast-door: the boat to the coast (venue.coastDoor) is one merged, vertex-coloured mesh and an instance of the courts' ring:
  // no texture and no model of its own, so the place's texture memory above is unchanged by it. Read from its source, so a sign
  // canvas or a boat model added later fails here first.
  const doorSrc = readFileSync(resolve(__dirname, '../lib/adventure/venice/coastDoorView.ts'), 'utf8').replace(/\/\/.*$|\/\*[\s\S]*?\*\//gm, '');
  ok(VENICE_COAST_DOOR === 1, 'venue.coastDoor ships on: the boat to the coast');
  ok(!/Texture|SceneLoader|ImportMesh|spawnMeshyProp|\.glb/.test(doorSrc), 'the boat landing loads no texture and no model (one merged, vertex-coloured mesh)');
  ok((doorSrc.match(/MergeMeshes\(/g) ?? []).length === 1 && (doorSrc.match(/new StandardMaterial\(/g) ?? []).length === 1, 'the boat landing is ONE mesh with ONE material (one draw); its ring an instance of the courts\' ring');
  ok(!!row, 'the hub has a row in lib/babylon/config/mobileBudget.json (venice_hub)');
  if (row) ok(now.total <= row.budget.textureMb, `the place's textures fit inside the hub's whole-scene texture budget (${row.budget.textureMb} MB)`);

  console.log(`\nvenice-hub-budget: ${passed} passed, ${failed} failed`);
  if (failed) process.exit(1);
}
