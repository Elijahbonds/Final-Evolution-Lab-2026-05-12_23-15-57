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
import { CITY_PHONE_PARK_QUIET, CITY_STREAM_ON } from '../lib/adventure/city/cityUi';
import { v1Area, v1Spots } from '../lib/adventure/venice/hubWorld';

let failed = 0, passed = 0;
const ok = (c: boolean, msg: string) => { if (c) passed++; else { failed++; console.error(`  ✗ ${msg}`); } };
const MB = 1048576;

/** The facade quads the near rings draw for a player at (x, z) on a tier (cityView.facadeGeometry's rule: a window building's 4 walls). */
export function facadeQuadsAt(x: number, z: number, tier: string, streamOn = true): number {
  const tiers = cityTiersAround(x, z, ringsFor(tier));
  let n = 0;
  for (const p of cityPieces()) {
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
/** The facade quads' cap, phone and desktop: the busiest stop's figure + 5 % (computed 2026-12-08). */
export const FACADE_QUADS_MAX = { mobile: 404, desktop: 551 } as const;

const isMain = (() => { try { return resolve(process.argv[1] ?? '') === resolve(new URL(import.meta.url).pathname); } catch { return false; } })();
if (isMain) {
  const src = readFileSync(resolve(__dirname, '../lib/adventure/city/cityView.ts'), 'utf8').replace(/\/\/.*$|\/\*[\s\S]*?\*\//gm, '');
  ok(!/SceneLoader|ImportMesh|spawnMeshyProp|\.glb|\.ktx2|\.png|\.jpg|new Texture\(/.test(src), 'the city shell loads no model and no image file');
  ok((src.match(/new DynamicTexture\(/g) ?? []).length === 2, 'the shell paints exactly two textures (the window tile and the sign atlas)');
  ok(/if \(near\.length && !facadeMat\.diffuseTexture\)/.test(src) && /if \(nearSigns\.length && !atlas\)/.test(src), 'both are made only once a city piece comes near (none for a walk in Venice)');
  console.log(`city shell: ${CITY_TEX_MB.toFixed(2)} MB of painted textures once a city piece is near; none in Venice's park`);
  ok(CITY_TEX_MB < 3.5, `the painted textures cost under 3.5 MB (${CITY_TEX_MB.toFixed(2)})`);
  // the draws by design: far + landmarks always, the near rings' four only where a city piece is near
  ok((src.match(/freeze\(farGeometry\(\)\.mesh\(/g) ?? []).length === 1 && (src.match(/freeze\(landmarkGeometry\(\)\.mesh\(/g) ?? []).length === 1, 'the far city is ONE mesh and the landmarks ONE');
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
  const row = JSON.parse(readFileSync(resolve(__dirname, '../lib/babylon/config/mobileBudget.json'), 'utf8')).modes?.city;
  if (row) ok(CITY_TEX_MB <= row.budget.textureMb, `the shell's textures fit inside the city row's texture budget (${row.budget.textureMb} MB)`);

  console.log(`\ncity-budget: ${passed} passed, ${failed} failed`);
  if (failed) process.exit(1);
}
