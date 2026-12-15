#!/usr/bin/env -S npx tsx
// SANCTUARY PHONE BUDGET GUARD (lane/finish-p6, 2026-12-15; phase 6 of docs/PLAN-FINISH-10PHASE.md: "the garden has its own phone row
// and sits inside it", with its own guard) — the Coast's and the city's approach (scripts/coast-zone-budget-tests.ts,
// scripts/city-budget-tests.ts) for the garden's creatures: no browser, deterministic. It builds the creatures the way the mode does
// (lib/sanctuary/body.ts buildGardenBody, in a NullEngine scene) and counts what they draw.
//
// WHAT IT HOLDS.
//   * THE FULLEST GARDEN A SAVE MAKES: your partner at its last stage with a line's marks and an accessory, the two residents, and
//     every Coast creature you can meet visiting (lib/sanctuary/roster.ts gardenRoster). Its creatures' draws with the trim as shipped
//     (sanctuary.bodyTrimOn) are held to CREATURE_DRAWS_MAX (computed today, + 5 %): one more part on a body, or a part that stops
//     merging, fails here first.
//   * THE ROW. `sanctuary` in lib/babylon/config/mobileBudget.json exists, is inside the phone ceiling, and its measured worst frame is
//     below what the garden drew before the trim (ROW_DRAWS_BEFORE, measured on the same profile): the trim is what the row stands on.
//   * THE WIRING. The mode reads sanctuary.bodyTrimOn and passes it to every body it builds (the residents, the visitors, the partner,
//     and the partner redrawn after an evolution), and with it marks the signs, hearts and ball as shadow movers (no whole-garden
//     re-bake when one shows).
// Draw calls, active meshes and texture MB of the whole frame (the garden, the art, the player, the sky) are held by the measured row
// (scripts/mobile-budget-tests.ts; scripts/probes/finish-p6/run.sh measures them).
// ITS OWN CONTROL: the same garden with the trim off must come out OVER CREATURE_DRAWS_MAX. A guard that cannot see the regression it
// was built for fails.
//
//   npx tsx scripts/sanctuary-budget-tests.ts
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { MeshBuilder, NullEngine, Scene } from '@babylonjs/core';
import { buildGardenBody } from '../lib/sanctuary/body';
import { gardenRoster } from '../lib/sanctuary/roster';
import { createCreaturePartner } from '../lib/babylon/adventure/partner/defs';
import { emptyAdventureSave } from '../lib/babylon/adventure/contracts';
import { ZONE_CREATURES } from '../lib/adventure/coast/zoneCreatures';
import { SANCTUARY_BODY_TRIM_ON } from '../lib/sanctuary/knobs';
import { EmoteKit } from '../lib/sanctuary/emotes';
import { movesByConstruction } from '../lib/babylon/scene/ShadowCache';

let failed = 0, passed = 0;
const ok = (c: boolean, msg: string) => { if (c) passed++; else { failed++; console.error(`  ✗ ${msg}`); } };

/** Computed 2026-12-15 (+ 5 %): the fullest garden's creature draws with the trim on. */
export const CREATURE_DRAWS_MAX = 61;   // 58 measured (10 9 5 5 9 9 9 + the eye batch 2) + 5 %; 110 with the trim off
/** The garden's worst frame before the trim (lane/finish-p6's before sweep: scripts/probes/finish-p6/run.sh, the row's profile). */
export const ROW_DRAWS_BEFORE = 354;   // the before sweep (worst frame, the rows' method), 3 runs a side on the site built before this lane: 291 upright, 354 sideways

/** The fullest garden a save makes, and what its creatures draw (main pass meshes; the eye batch counts its two). */
export function fullestGardenDraws(trim: boolean): { creatures: number; draws: number; perBody: number[] } {
  const scene = new Scene(new NullEngine());
  const partner = createCreaturePartner({ id: 'partner', speciesId: 'strideraptor' })!;   // the strider has the most parts
  partner.creature!.stage = 2;
  const save = emptyAdventureSave(0);
  for (const c of ZONE_CREATURES) save.story.flags[`coast.log.${c.id}`] = 2;
  const roster = gardenRoster(partner, save, { residents: true });
  const perBody: number[] = [];
  for (const d of roster) {
    if (d.shape === 'person') continue;
    const isPartner = d.kind === 'partner';
    const b = buildGardenBody(scene, {
      id: d.id.replace(/\W/g, '_'), shape: d.shape, element: d.element, stage: isPartner ? 2 : d.stage, branch: isPartner ? 'war' : null,
      accessory: isPartner ? 'cap' : null, trim, ownMaterial: isPartner,
    });
    perBody.push(b.meshes.length);
  }
  const batch = scene.meshes.filter((m) => /^sanct_(eyes|shines)_batch$/.test(m.name) && m.isVisible).length;
  const draws = perBody.reduce((s, n) => s + n, 0) + batch;
  scene.dispose();
  return { creatures: perBody.length, draws, perBody };
}

const isMain = (() => { try { return resolve(process.argv[1] ?? '') === resolve(new URL(import.meta.url).pathname); } catch { return false; } })();
if (isMain) {
  const on = fullestGardenDraws(SANCTUARY_BODY_TRIM_ON >= 0.5);
  const off = fullestGardenDraws(false);
  console.log(`sanctuary: the fullest garden (${on.creatures} creatures): ${on.draws} creature draws as shipped (per body ${on.perBody.join(' ')} + the eye batch), ${off.draws} with the trim off (per body ${off.perBody.join(' ')})`);
  ok(on.creatures === 1 + 2 + ZONE_CREATURES.length, `the fullest garden has the partner, two residents and every Coast creature (${on.creatures})`);
  ok(SANCTUARY_BODY_TRIM_ON === 1, 'the trim ships on (sanctuary.bodyTrimOn 1): the row was measured with it');
  ok(on.draws <= CREATURE_DRAWS_MAX, `the creatures draw at most ${CREATURE_DRAWS_MAX} (${on.draws})`);
  ok(off.draws > CREATURE_DRAWS_MAX, `CONTROL: with the trim off the same garden is over the cap (${off.draws} > ${CREATURE_DRAWS_MAX}): the guard sees the regression it holds`);

  const table = JSON.parse(readFileSync(resolve(__dirname, '../lib/babylon/config/mobileBudget.json'), 'utf8')) as { ceiling: Record<string, number>; modes: Record<string, { measured: Record<string, number>; budget: Record<string, number> }> };
  const row = table.modes.sanctuary;
  ok(!!row, 'mobileBudget.json has a `sanctuary` row');
  if (row) {
    for (const m of Object.keys(table.ceiling)) ok(row.budget[m] <= table.ceiling[m], `sanctuary.${m}: budget ${row.budget[m]} inside the phone ceiling ${table.ceiling[m]}`);
    ok(row.measured.drawCalls < ROW_DRAWS_BEFORE, `the row's worst frame (${row.measured.drawCalls} draws) is below the garden before the trim (${ROW_DRAWS_BEFORE})`);
    console.log(`sanctuary row: measured ${JSON.stringify(row.measured)} budget ${JSON.stringify(row.budget)} (before the trim: ${ROW_DRAWS_BEFORE} draws)`);
  }

  const src = readFileSync(resolve(__dirname, '../lib/babylon/modes/SanctuaryMode.ts'), 'utf8').replace(/\/\/.*$/gm, '');
  ok(/feel\('sanctuary\.bodyTrimOn', SANCTUARY_BODY_TRIM_ON\)/.test(src), 'the mode reads sanctuary.bodyTrimOn');
  const builds = [...src.matchAll(/buildGardenBody\(([^;]*?)\);/gs)].map((m) => m[1]);
  ok(builds.length >= 2 && builds.every((b) => /\btrim\b/.test(b)), `every body the mode builds passes the trim (${builds.length} builds)`);

  // the shown-and-hidden things (the signs, the hearts, the ball) are shadow MOVERS with the trim: hidden at the bake, each one's first
  // showing re-baked the whole garden into the phone map (290 draws on that frame sideways); the trim's measured row stands on this too
  {
    // the kit's own method on the kit's own fields (a NullEngine has no canvas for the signs' glyphs, so the kit is not built here)
    const scene = new Scene(new NullEngine());
    const signs = Array.from({ length: 7 }, (_, i) => MeshBuilder.CreatePlane(`sanct_sign${i}`, { size: 0.5 }, scene));
    const hearts = Array.from({ length: 12 }, (_, i) => MeshBuilder.CreatePlane(`sanct_heart${i}`, { size: 0.28 }, scene));
    const all = [...signs, ...hearts];
    ok(!all.some((m) => movesByConstruction(m as never)), `CONTROL: the ${all.length} signs and hearts are not movers until marked`);
    EmoteKit.prototype.shadowMovers.call({ signs, pool: hearts.map((m) => ({ m })) } as unknown as EmoteKit);
    ok(all.every((m) => movesByConstruction(m as never)), 'EmoteKit.shadowMovers marks every sign and heart a shadow mover');
    scene.dispose();
  }
  ok(/if \(trim\) \{ emotes\.shadowMovers\(\); const ball = scene\.getMeshByName\('sanct_ball'\); if \(ball\) markShadowMover\(ball\); \}/.test(src),
    'the mode marks the signs, hearts and ball as shadow movers with the trim');

  if (failed) { console.error(`sanctuary-budget-tests: ${failed} FAILED of ${failed + passed}`); process.exit(1); }
  console.log(`sanctuary-budget-tests: ${passed} checks green`);
}
