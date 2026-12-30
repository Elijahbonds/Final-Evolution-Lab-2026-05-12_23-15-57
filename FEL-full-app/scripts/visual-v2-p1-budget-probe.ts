#!/usr/bin/env -S npx tsx
/**
 * Visual Upgrade V2 P1 — Venice Hub Phone Budget Probe (OFF vs ON vs 53 MB cap, headroom target 0.5 MB).
 *
 * Uses the texture MB formula from scripts/venice-hub-budget-tests.ts (RGBA + mips = 4 * 1.33 bytes per texel).
 * Counts what the hub code loads with the switches on:
 *   - golden environment cube, phone 64 px (look.v2LightRig)
 *   - two 128 px contact shadow sprites (look.v2LightRig), counted even though they are not attached in the hub yet
 *   - asphalt normal detail, 256 px phone map (coast.v2BoardwalkLook); the hub does not load the ORM map
 *   - procedural sky dome gradient, 256 x 128 (look.v2SkyHaze)
 *   - hero palm v2: not loaded in the hub (V2_HUB_LOADS_HERO_PALM false), so no palm delta
 *
 * Run: npx tsx scripts/visual-v2-p1-budget-probe.ts
 */
import { resolve } from 'node:path';
import { existsSync } from 'node:fs';
import { PLACE_TEX_MB, placeTexMb } from './venice-hub-budget-tests';
import { V2_HUB_LOADS_HERO_PALM } from '../lib/adventure/venice/visualV2Boardwalk';

const PUB = resolve(process.cwd(), 'public');
const MB = 1024 * 1024;
const rgbaMipMb = (w: number, h: number, faces = 1): number => (w * h * 4 * 1.33 * faces) / MB;
const HEADROOM_TARGET_MB = 0.5;

const off = placeTexMb(1);
const envGolden64Mb = rgbaMipMb(64, 64, 6);
const contactShadowsMb = rgbaMipMb(128, 128) * 2;
const asphaltNormal256Mb = rgbaMipMb(256, 256);
const skyDomeMb = rgbaMipMb(256, 128);
const palmDeltaMb = 0; // hub keeps its shipped palms

const onTotalMb = off.total + envGolden64Mb + contactShadowsMb + asphaltNormal256Mb + skyDomeMb + palmDeltaMb;
const headroomMb = PLACE_TEX_MB - onTotalMb;

for (const rel of [
  'env/fel_v2_golden_ibl_64_phone.env',
  'textures/fx/contact_shadow_feet_128_phone.png',
  'textures/fx/contact_shadow_round_128_phone.png',
  'textures/venice/venice_asphalt_normalGL_256_phone.jpg',
]) {
  if (!existsSync(resolve(PUB, rel))) throw new Error(`missing ${rel}`);
}

console.log('=== VISUAL V2 P1 — VENICE HUB PHONE BUDGET PROBE ===');
console.log(`Cap (PLACE_TEX_MB):                      ${PLACE_TEX_MB.toFixed(2)} MB`);
console.log(`Switches OFF (baseline):                 ${off.total.toFixed(2)} MB (GLBs ${off.glb.toFixed(2)}, procedural ${off.procedural.toFixed(2)})`);
console.log(`  + golden environment 64px (.env):      +${envGolden64Mb.toFixed(3)} MB`);
console.log(`  + contact shadows (2x 128px, reserved): +${contactShadowsMb.toFixed(3)} MB`);
console.log(`  + asphalt normal detail (256 phone):   +${asphaltNormal256Mb.toFixed(3)} MB (ORM map not loaded in the hub)`);
console.log(`  + procedural sky dome (256x128):       +${skyDomeMb.toFixed(3)} MB`);
console.log(`  + hero palm v2 in hub:                 ${V2_HUB_LOADS_HERO_PALM ? 'loaded' : 'not loaded'} (+${palmDeltaMb.toFixed(3)} MB)`);
console.log(`Switches ON:                             ${onTotalMb.toFixed(2)} MB, headroom ${headroomMb.toFixed(2)} MB (${onTotalMb <= PLACE_TEX_MB - HEADROOM_TARGET_MB ? 'PASS' : 'FAIL'}: needs >= ${HEADROOM_TARGET_MB} MB under ${PLACE_TEX_MB} MB)`);

if (V2_HUB_LOADS_HERO_PALM) {
  console.error('FAIL: the hub is set to load the hero palm v2 file');
  process.exit(1);
}
if (onTotalMb > PLACE_TEX_MB - HEADROOM_TARGET_MB) {
  console.error(`FAIL: Venice hub ON (${onTotalMb.toFixed(2)} MB) leaves less than ${HEADROOM_TARGET_MB} MB under the ${PLACE_TEX_MB} MB cap`);
  process.exit(1);
}
