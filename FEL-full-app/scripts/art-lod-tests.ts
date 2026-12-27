#!/usr/bin/env -S npx tsx
/**
 * scripts/art-lod-tests.ts — EVERY SHIPPED BODY HAS ITS LOD SET, AND EACH LEVEL KEEPS WHAT THE GAME NEEDS (lane/art-pipeline, art plan
 * phase 2; docs/PLAN-ART-10PHASE.md "The design" 5).
 *
 * The phone loads a body's LOD1 or LOD2 instead of the body (perf.autoLod, lib/babylon/core/autoLod.ts), and a far opponent wears its
 * LOD3's triangles on the body's own skeleton and materials (autoLodDistance.ts). So a LOD file is load-bearing in ways a picture does
 * not show: a joint out of order skins the body to the wrong bones, a lost morph name drops a Creator slider, a renamed material loses
 * the player's colours, and a stale LOD (its source changed since it was built) shows yesterday's body on a phone. This holds:
 *   1. every shipped player body (the kit bodies, the 24 rivals) has a record in lib/babylon/config/bodyLods.json, and the record's
 *      source hash is the file's today (rebuild: `npx tsx scripts/art/lod-build.mts --shipped`);
 *   2. each level's file exists, matches its record, and holds the contract against its source (scripts/art/lodCheck.ts: joints by
 *      name and order, morph names, material names, the triangle ceiling, KTX2 maps under the cap, KHR_texture_basisu required);
 *   3. the self-hosted KTX2 transcoder (public/loaders/ktx2/) is every file Babylon's decoder fetches, at the checksums its README records;
 *   4. the rule's pure parts (lodUrl, lodSourceOf, lodFileFor, isFar).
 * The builder's own control (a known body built in memory) is `npx tsx scripts/art/lod-build.mts --selftest`.
 *
 * Run: npx tsx scripts/art-lod-tests.ts
 */
import assert from 'node:assert';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { LOD_SPECS, lodUrl, lodSourceOf } from '../lib/babylon/core/lodSpec';
import { measureDoc, checkLod, droppedNames } from './art/lodCheck';

const APP = path.join(__dirname, '..');
const PUBLIC = path.join(APP, 'public');
let pass = 0;
const ok = (n: string, fn: () => void) => { fn(); pass++; console.log(`  ✓ ${n}`); };
const sha = (b: Uint8Array) => crypto.createHash('sha256').update(b).digest('hex');

interface LevelRec { url: string; triangles: number; maxMap: number }
interface BodyRec { sha256: string; triangles: number; levels: Record<string, LevelRec> }

async function main(): Promise<void> {
  const manifest = JSON.parse(fs.readFileSync(path.join(APP, 'lib/babylon/config/bodyLods.json'), 'utf8')) as { bodies: Record<string, BodyRec>; levels: unknown };
  const rivals = fs.readdirSync(path.join(PUBLIC, 'models/rivals')).filter((f) => /^[a-z]+\.glb$/.test(f)).map((f) => `/models/rivals/${f}`);
  const made = (set: string): string[] => { const dir = path.join(PUBLIC, 'models', set); return fs.existsSync(dir) ? fs.readdirSync(dir).filter((n) => fs.existsSync(path.join(dir, n, 'made.json'))).map((n) => `/models/${set}/${n}/${n}.glb`) : []; };
  const finished = ['/models/players/hero-one/hero-one.glb', '/models/players/cast-one/cast-one.glb', ...made('players'), ...made('rivals-one')];   // lane/cast-one: the finished characters carry the same set
  const shipped = ['/models/candidates/fel-kit-male.glb', '/models/candidates/fel-kit-female.glb', ...rivals, ...finished];

  ok(`the 2 kit bodies, the ${rivals.length} rivals and the ${finished.length} finished characters each have a LOD record`, () => {
    assert.ok(rivals.length >= 24, `${rivals.length} rivals`);
    const missing = shipped.filter((u) => !manifest.bodies[u]);
    assert.deepStrictEqual(missing, [], `no LOD set: ${missing.join(', ')} (npx tsx scripts/art/lod-build.mts --shipped)`);
  });
  ok('the manifest records the levels the build uses (lodSpec.ts)', () => assert.deepStrictEqual(manifest.levels, JSON.parse(JSON.stringify(LOD_SPECS))));

  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
  const stale: string[] = [], problems: string[] = [];
  let files = 0;
  for (const url of shipped) {
    const rec = manifest.bodies[url]; if (!rec) continue;
    const srcBytes = new Uint8Array(fs.readFileSync(path.join(PUBLIC, url)));
    if (sha(srcBytes) !== rec.sha256) { stale.push(url); continue; }
    const srcDoc = await io.readBinary(srcBytes); const src = measureDoc(srcDoc);
    for (const spec of LOD_SPECS) {
      const lr = rec.levels[String(spec.level)];
      if (!lr) { problems.push(`${url}: no level ${spec.level} in its record`); continue; }
      if (lr.url !== lodUrl(url, spec.level)) problems.push(`${url}: level ${spec.level} is ${lr.url}, not ${lodUrl(url, spec.level)}`);
      const f = path.join(PUBLIC, lr.url);
      if (!fs.existsSync(f)) { problems.push(`${lr.url}: missing`); continue; }
      const m = measureDoc(await io.read(f)); files++;
      if (m.triangles !== lr.triangles) problems.push(`${lr.url}: ${m.triangles} triangles, its record says ${lr.triangles}`);
      for (const p of checkLod(src, m, spec, droppedNames(srcDoc, spec))) problems.push(`${url} ${p}`);
    }
  }
  ok('every record\'s source hash is its body file today (no stale LOD set)', () => assert.deepStrictEqual(stale, [], `rebuild: npx tsx scripts/art/lod-build.mts --shipped (${stale.join(', ')})`));
  ok(`every level of every body holds the contract (${files} LOD files: joints, morphs, materials, triangles, KTX2 under the cap)`, () => assert.deepStrictEqual(problems, []));

  // the LOD files are only ever beside a body that has a record (no orphan the phone could be sent to)
  ok('no LOD file without a record', () => {
    const orphans: string[] = [];
    for (const dir of ['models/candidates', 'models/rivals', ...new Set(finished.map((u) => path.dirname(u).slice(1)))]) for (const f of fs.readdirSync(path.join(PUBLIC, dir))) {
      if (!/\.lod[1-3]\.glb$/.test(f)) continue;
      const url = `/${dir}/${f}`; if (!manifest.bodies[lodSourceOf(url)]) orphans.push(url);
    }
    assert.deepStrictEqual(orphans, []);
  });

  // 3. the transcoder: every file the decoder can fetch, at the README's checksums
  ok('public/loaders/ktx2 holds Babylon\'s KTX2 decoder and every transcoder, at the checksums its README records', () => {
    const dir = path.join(PUBLIC, 'loaders/ktx2'); const readme = fs.readFileSync(path.join(dir, 'README.md'), 'utf8');
    const need = ['babylon.ktx2Decoder.js', 'msc_basis_transcoder.js', 'msc_basis_transcoder.wasm', 'uastc_astc.wasm', 'uastc_bc7.wasm', 'uastc_r8_unorm.wasm',
      'uastc_rg8_unorm.wasm', 'uastc_rgba8_srgb_v2.wasm', 'uastc_rgba8_unorm_v2.wasm', 'zstddec.wasm'];
    for (const f of need) {
      const b = fs.readFileSync(path.join(dir, f));
      assert.ok(readme.includes(`${sha(b)}  ${f}`), `${f}: its sha256 ${sha(b)} is not the README's`);
    }
    assert.ok(/9\.23\.0/.test(readme) && /Apache/.test(readme), 'the README names the pinned version and the licence');
    const core = JSON.parse(fs.readFileSync(path.join(APP, 'node_modules/@babylonjs/core/package.json'), 'utf8')) as { version: string };
    assert.ok(readme.includes(`@babylonjs/core ${core.version}`), `the decoder files must match the installed @babylonjs/core ${core.version} (README says otherwise)`);
  });

  // 4. the rule's pure parts
  const { lodFileFor, isFar, FAR_ENTER, FAR_EXIT } = await import('../lib/babylon/core/autoLod');
  ok('lodUrl / lodSourceOf: <id>.glb ↔ <id>.lodN.glb', () => {
    assert.strictEqual(lodUrl('/models/rivals/ace.glb', 2), '/models/rivals/ace.lod2.glb');
    assert.strictEqual(lodUrl('/models/rivals/ace.glb', 0), '/models/rivals/ace.glb');
    assert.strictEqual(lodSourceOf('/models/candidates/fel-kit-male.lod1.glb'), '/models/candidates/fel-kit-male.glb');
    assert.strictEqual(lodSourceOf('/models/candidates/fel-kit-male.mobile.glb'), '/models/candidates/fel-kit-male.mobile.glb');
  });
  ok('the phone with the knob on: the player LOD1, others LOD2; desktop, TV, the knob off and a body with no set: as before', () => {
    const has = (u: string) => u === '/b.glb';
    assert.strictEqual(lodFileFor('/b.glb', '/b.mobile.glb', 'player', 'mobile', 1, has), '/b.lod1.glb');
    assert.strictEqual(lodFileFor('/b.glb', '/b.glb', 'opponent', 'mobile', 1, has), '/b.lod2.glb');
    for (const tier of ['desktop', 'high', 'tv', undefined]) assert.strictEqual(lodFileFor('/b.glb', '/b.glb', 'player', tier, 1, has), '/b.glb');
    assert.strictEqual(lodFileFor('/b.glb', '/b.mobile.glb', 'player', 'mobile', 0, has), '/b.mobile.glb');
    assert.strictEqual(lodFileFor('/c.glb', '/c.glb', 'opponent', 'mobile', 1, has), '/c.glb');
  });
  ok('far by size on screen, with hysteresis', () => {
    assert.ok(FAR_EXIT > FAR_ENTER);
    assert.strictEqual(isFar(FAR_ENTER - 0.001, false), true);
    assert.strictEqual(isFar(FAR_ENTER + 0.001, false), false);
    assert.strictEqual(isFar(FAR_ENTER + 0.001, true), true);    // inside the band: stays far
    assert.strictEqual(isFar(FAR_EXIT + 0.001, true), false);
  });
  console.log(`\n${pass} passed`);
}

main().catch((e) => { console.error(e); process.exit(1); });
