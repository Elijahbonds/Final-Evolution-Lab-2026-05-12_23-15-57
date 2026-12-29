#!/usr/bin/env -S npx tsx
/**
 * Visual Upgrade V2 P1 — Venice Hub Phone Budget Probe (OFF vs ON vs 53 MB cap).
 *
 * Uses the exact texture MB formula from scripts/venice-hub-budget-tests.ts and
 * scripts/hoops-phone-budget-tests.ts (RGBA + mips = 4 * 1.33 bytes per texel).
 *
 * Run: npx tsx scripts/visual-v2-p1-budget-probe.ts
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { phoneTexMbOf } from './hoops-phone-budget-tests';
import { PLACE_TEX_MB, placeTexMb } from './venice-hub-budget-tests';
import { VENICE_ENV2_DIR } from '../lib/babylon/visual/venuePropSets';
import { PHONE_FAR_PROP_MAX } from '../lib/babylon/scene/phoneTextureCap';
import { V2_HERO_PALM_LOD1_URL } from '../lib/adventure/venice/visualV2Boardwalk';

const PUB = resolve(process.cwd(), 'public');
const MB = 1024 * 1024;
const rgbaMipMb = (w: number, h: number, faces = 1): number => (w * h * 4 * 1.33 * faces) / MB;

// 1. Baseline (all Visual V2 P1 switches OFF = 0)
const off = placeTexMb(1);

// 2. Visual V2 P1 switches ON (look.v2LightRig=1, look.v2SkyHaze=1, look.v2PhoneAutoTier=1, coast.v2BoardwalkLook=1)
const envGolden64Mb = rgbaMipMb(64, 64, 6);
const contactShadowsMb = rgbaMipMb(128, 128) * 2;
const asphaltDetail256Mb = rgbaMipMb(256, 256) * 2;
const oldPalmMb = phoneTexMbOf(`${VENICE_ENV2_DIR}palm_hero_lod1.glb`, PHONE_FAR_PROP_MAX);
const newPalmMb = phoneTexMbOf(V2_HERO_PALM_LOD1_URL, PHONE_FAR_PROP_MAX);
const palmDeltaMb = newPalmMb - oldPalmMb;
const skyFallback512Mb = rgbaMipMb(512, 256);

const p1AddedMb = envGolden64Mb + contactShadowsMb + asphaltDetail256Mb + palmDeltaMb;
const onTotalMb = off.total + p1AddedMb;
const onWithSkyFallbackMb = onTotalMb + skyFallback512Mb;

const requiredFiles = [
  'env/fel_v2_golden_ibl_64_phone.env',
  'textures/fx/contact_shadow_feet_128_phone.png',
  'textures/fx/contact_shadow_round_128_phone.png',
  'textures/venice/venice_asphalt_normalGL_256_phone.jpg',
  'textures/venice/venice_asphalt_orm_256_phone.jpg',
  'textures/sky/sky_golden_512x256_phone.jpg',
  V2_HERO_PALM_LOD1_URL.slice(1),
];
for (const rel of requiredFiles) {
  readFileSync(resolve(PUB, rel));
}

console.log('=== VISUAL V2 P1 — VENICE HUB PHONE BUDGET PROBE ===');
console.log(`Cap (PLACE_TEX_MB):                      ${PLACE_TEX_MB.toFixed(2)} MB`);
console.log(`Switches OFF (baseline):                 ${off.total.toFixed(2)} MB (GLBs ${off.glb.toFixed(2)}, procedural ${off.procedural.toFixed(2)})`);
console.log(`  + golden IBL 64px (.env):              +${envGolden64Mb.toFixed(3)} MB`);
console.log(`  + contact shadows (2x 128px):          +${contactShadowsMb.toFixed(3)} MB`);
console.log(`  + asphalt detail (2x 256_phone):       +${asphaltDetail256Mb.toFixed(3)} MB`);
console.log(`  + hero palm v2 LOD1 delta:             ${palmDeltaMb >= 0 ? '+' : ''}${palmDeltaMb.toFixed(3)} MB (old ${oldPalmMb.toFixed(3)} -> new ${newPalmMb.toFixed(3)})`);
console.log(`Switches ON (procedural sky dome):       ${onTotalMb.toFixed(2)} MB (${onTotalMb <= PLACE_TEX_MB ? 'PASS' : 'FAIL'} <= ${PLACE_TEX_MB} MB, headroom ${(PLACE_TEX_MB - onTotalMb).toFixed(2)} MB)`);
console.log(`Switches ON (+ 512x256 sky fallback):    ${onWithSkyFallbackMb.toFixed(2)} MB (${onWithSkyFallbackMb <= PLACE_TEX_MB ? 'PASS' : 'FAIL'} <= ${PLACE_TEX_MB} MB, headroom ${(PLACE_TEX_MB - onWithSkyFallbackMb).toFixed(2)} MB)`);

if (onTotalMb > PLACE_TEX_MB) {
  console.error(`FAIL: Venice hub ON (${onTotalMb.toFixed(2)} MB) exceeds ${PLACE_TEX_MB} MB cap!`);
  process.exit(1);
}
