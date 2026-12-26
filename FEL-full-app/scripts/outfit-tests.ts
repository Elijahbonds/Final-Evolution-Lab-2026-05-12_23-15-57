#!/usr/bin/env -S npx tsx
/**
 * scripts/outfit-tests.ts — THE OUTFITS HOLD THEIR BUDGETS, AND EVERYTHING THE CLOSET OFFERS DRAWS (the outfit pass, 2026-12-26;
 * docs/OUTFITS.md). Discovered by scripts/ci-suite.ts.
 *   1. the registry is sound (lib/outfits/validate.ts: pieces, parts, swing shapes, the 22 bones, the art brief's ceilings);
 *   2. every outfit that can be worn has a MEASUREMENT (lib/outfits/measured.json, written by the rig: `JOB=sheet WRITE=1 [TIER=mobile]
 *      npx tsx scripts/probes/outfits/rig.mts`) on both bodies and both tiers, inside its own budget, and no code-built outfit costs a
 *      phone more draws than the kit it replaces (the 3v3 phone row has 4 draws to spare, lib/babylon/config/mobileBudget.json);
 *   3. the clipping probe's numbers (JOB=clip WRITE=1): no outfit shows more skin through its cloth than the control allows;
 *   4. every offered outfit has its Closet picture, for the male and the female body;
 *   5. every item the Closet offers draws something (lib/closet/closetShelf.ts), and the kit garments the outfits name are on both
 *      kit bodies; a finished outfit's files exist, carry the 22 bones, and its credit is under an allowed licence;
 *   6. the intake check's control: hero-one's own file is read the way a delivery would be (scripts/art/outfitCheck.ts).
 * Run: npx tsx scripts/outfit-tests.ts
 */
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { closetItemsForSlot, offeredEntries, wearableDraw } from '../lib/closet/closetShelf';
import { SLOTS, WEARABLES, allWearablesForSlot } from '../lib/closet/wearable-catalog';
import { PART_BONES } from '../lib/creator/look/doc';
import { OUTFITS, outfitThumb } from '../lib/outfits/registry';
import { overBudget, validateRegistry, type MeasuredOutfits } from '../lib/outfits/validate';
import { fitFor } from '../lib/outfits/wear';
import { KIT_PACKS } from '../lib/babylon/core/kit';
import { checkOutfitFile } from './art/outfitCheck';

const APP = path.join(__dirname, '..');
const PUBLIC = path.join(APP, 'public');
/** Skin drawn where an outfit's cloth should cover it, as a share of the body's skin pixels with the outfit off, summed over the
 *  probe's poses. The control (the starter kit, which the game has shipped) sets the scale; an outfit may show this much more. NEW. */
const CLIP_OVER_CONTROL = 0.001;
let pass = 0;
const ok = (name: string, fn: () => void | Promise<void>): Promise<void> => Promise.resolve().then(fn).then(() => { pass++; console.log(`  ok  ${name}`); });
const glbJson = (f: string): { nodes: { name?: string; mesh?: number }[]; skins?: { joints: number[] }[] } => { const b = fs.readFileSync(f); return JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()); };

async function main(): Promise<void> {
  const measured = JSON.parse(fs.readFileSync(path.join(APP, 'lib/outfits/measured.json'), 'utf8')) as { outfits: MeasuredOutfits; clip?: Record<string, Record<string, number>> };
  const wearable = OUTFITS.filter((o) => o.fits.male.kind !== 'finished');

  await ok('the registry passes its validator', () => { assert.deepStrictEqual(validateRegistry(OUTFITS), []); });
  await ok('every wearable outfit is measured on both bodies and both tiers, inside its budget', () => {
    for (const o of wearable) for (const body of ['male', 'female'] as const) {
      if (body === 'female' && !o.fits.female) continue;
      for (const tier of ['desktop', 'mobile'] as const) assert.ok(measured.outfits[o.id]?.[body]?.[tier], `${o.id} has no ${body} ${tier} measurement: run JOB=sheet WRITE=1${tier === 'mobile' ? ' TIER=mobile' : ''}`);
      assert.deepStrictEqual(overBudget(o, measured.outfits), [], o.id);
    }
  });
  await ok('on a phone no code-built outfit draws more than the kit it replaces', () => {
    const kit = measured.outfits.starter_kit!.male!.mobile!;
    for (const o of wearable) for (const body of ['male', 'female'] as const) {
      const m = measured.outfits[o.id]?.[body]?.mobile;
      if (!m) continue;
      assert.ok(m.draws <= kit.draws, `${o.id} (${body}): ${m.draws} draws on a phone, the kit is ${kit.draws}`);
    }
  });
  await ok('the clipping probe: no outfit shows more skin through its cloth than the control plus the allowance', () => {
    assert.ok(measured.clip, 'no clipping numbers: run JOB=clip WRITE=1');
    for (const body of ['male', 'female']) {
      const control = measured.clip![body]?.starter_kit;
      assert.ok(typeof control === 'number', `no ${body} control`);
      for (const o of wearable) { const v = measured.clip![body]?.[o.id]; if (body === 'female' && !o.fits.female) continue; assert.ok(typeof v === 'number', `${o.id} (${body}) is not in the clipping numbers`); assert.ok(v <= control + CLIP_OVER_CONTROL, `${o.id} (${body}): ${v} of the skin shows through, the control is ${control}`); }
    }
  });
  await ok('every offered outfit has its Closet picture for both bodies', () => {
    for (const o of OUTFITS.filter((x) => x.offered)) for (const body of ['male', 'female'] as const) {
      const f = path.join(PUBLIC, outfitThumb(o.id, body));
      assert.ok(fs.existsSync(f) && fs.statSync(f).size > 2000, `${outfitThumb(o.id, body)} is missing: run JOB=thumbs`);
      assert.ok(fs.statSync(f).size < 120_000, `${outfitThumb(o.id, body)} is over 120 KB`);
    }
  });
  await ok('every item the Closet offers draws something, on both kit bodies', () => {
    const bodies = ['fel-kit-male.glb', 'fel-kit-female.glb'].map((f) => new Set(glbJson(path.join(PUBLIC, 'models/candidates', f)).nodes.filter((n) => n.mesh !== undefined).map((n) => n.name ?? '')));
    for (const slot of SLOTS) {
      const everything = new Set(allWearablesForSlot(slot).map((w) => w.itemId));
      for (const e of offeredEntries(closetItemsForSlot(slot, everything))) {
        assert.ok(wearableDraw(e.item) !== null, e.item.itemId);
        // a store garment has its own mesh on the body, or its kit pack; an earned garment recolours the slot's garment
        if (e.draw === 'garment' && !e.earned) for (const b of bodies) assert.ok(b.has(`Kit_${slot}_${e.item.itemId}`) || e.item.itemId in KIT_PACKS, `${e.item.itemId} has no garment on a kit body`);
        if (e.draw === 'garment') for (const b of bodies) assert.ok([...b].some((n) => n.startsWith(`Kit_${slot}_`)), `no ${slot} garment on a kit body`);
      }
      for (const e of closetItemsForSlot(slot, everything)) if (e.draw === null) assert.ok(!offeredEntries([e]).length);
    }
    for (const w of WEARABLES) assert.ok(wearableDraw(w) !== null, `${w.itemId} is sold and draws nothing`);
    for (const o of wearable) for (const body of ['male', 'female'] as const) {
      const fit = fitFor(o, body);
      if (fit.kind === 'finished') continue;
      for (const [slot, id] of Object.entries(fit.equipped ?? {})) if (id && (slot === 'tops' || slot === 'shorts' || slot === 'shoes')) for (const b of bodies) assert.ok(b.has(`Kit_${slot}_${id}`) || id in KIT_PACKS, `${o.id}: ${id}`);
    }
  });
  await ok('a finished outfit: its files exist on the 22 bones, and its credit is CC0', () => {
    for (const o of OUTFITS) {
      const fit = o.fits.male;
      if (fit.kind !== 'finished') continue;
      for (const u of [fit.url, fit.mobileUrl]) {
        const j = glbJson(path.join(PUBLIC, u));
        assert.strictEqual(j.skins?.[0]?.joints.length, PART_BONES.length, `${u}: ${j.skins?.[0]?.joints.length} joints`);
        const names = j.skins![0].joints.map((i) => j.nodes[i].name);
        for (const b of PART_BONES) assert.ok(names.includes(b), `${u} has no ${b}`);
      }
      const credits = fs.readFileSync(path.join(PUBLIC, path.dirname(fit.url), 'CREDITS.md'), 'utf8');
      assert.ok(/CC0/.test(credits), `${o.id}: CREDITS.md does not say CC0`);
      assert.ok(!/\b(NC|ND|SA)\b|NonCommercial|ShareAlike|NoDerivatives/.test(credits), `${o.id}: a banned licence is named in CREDITS.md`);
    }
  });
  await ok('the intake check reads a real tailored file: hero-one passes on bones, names and triangles, and is told which of its hair maps are not a power of two', async () => {
    const doc = await new NodeIO().registerExtensions(ALL_EXTENSIONS).read(path.join(PUBLIC, 'models/players/hero-one/hero-one.glb'));
    const r = checkOutfitFile(doc, 'hero_one');
    assert.strictEqual(r.garments.Kit_tops_hero_one, 7844);
    assert.strictEqual(r.garments.Kit_shorts_hero_one, 5377);
    assert.strictEqual(r.garments.Kit_shoes_hero_one, 6320);
    // it is a whole character, so its body, face and hair are reported as not being garments; nothing else is wrong with it
    const other = r.errors.filter((e) => !/^mesh node "(Body|Body_face|Body_under|eyes|mouth|Hair_[a-z]+)" is not named/.test(e));
    // The finished file (HERO_ONE_BUILD 3, lanes hero-one and swap-in) replaced the first one on 2026-12-26: its jersey is 7,844 triangles, inside
    // the art brief's 8,000 (docs/ART-BRIEF-CONSOLE-GRADE.md §1.5; the first was 8,242). FINDING, for the lane that owns the file: three
    // hair maps are not a power of two. The check says so, which is the check working.
    assert.deepStrictEqual(other, ['map lash: 256x320 is not a power of two', 'map hair: 2040x2040 is not a power of two', 'map hair_n: 2040x2040 is not a power of two'], other.join('\n'));
    // and a wrong id is caught
    assert.ok(checkOutfitFile(doc, 'someone_else').errors.some((e) => /the id is not someone_else/.test(e)));
  });
  console.log(`\n${pass} passed`);
}
main().catch((e) => { console.error(e); process.exit(1); });
