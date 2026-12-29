#!/usr/bin/env -S npx tsx
/**
 * scripts/kit-hide-tests.ts — THE BAKED HIDE BITS ARE ONLY NEW DATA (lane/perf-carry, 2026-12-17; docs/KIT-FIT-PLAN.md §9.5).
 *
 * scripts/avatar/kit-fit/hide-bake.ts writes each body file's per-garment hide bits into its Body node's glTF extras (`felHide`), and
 * the game applies them before a spawn's first frame (lib/babylon/core/bodyHideBake.ts, knob kit.bakedHide). The owner's bar for
 * re-baking a body file: the same art, the same look, only the new extra data. This holds, from lib/babylon/config/kitHide.json:
 *   1. every file the bake covers (the kit bodies on every tier, the forge rivals) has a record, and the file is the one recorded
 *      (a changed file is re-baked: `npx tsx scripts/avatar/kit-fit/hide-bake.ts <file>`);
 *   2. its BIN chunk (every vertex, index, skin, morph and image byte) is the one recorded before the bake: byte for byte;
 *   3. its JSON with `felHide` taken out is, text for text, the JSON the file had before the bake (one key added to one node);
 *   4. the bits are for this body: `felHide.verts` is the Body's own vertex count, every record a print and a bit set of that size,
 *      the shorts keyed by the top they sit under, every slot covered;
 *   5. CONTROL: a byte changed in a file's BIN, or a key added elsewhere in its JSON, fails checks 2 and 3 (so they can fail).
 *
 * Run: npx tsx scripts/kit-hide-tests.ts
 */
import assert from 'node:assert';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { kitHideFiles, preBakeJson } from './avatar/kit-fit/hideFiles';
import { FEL_HIDE_POSE, FEL_HIDE_VERSION, KIT_BAKED_HIDE, type FelHideData } from '../lib/babylon/core/bodyHideBake';   // (no Babylon at runtime: types and constants)

const APP = path.join(__dirname, '..');
let pass = 0;
const ok = (n: string, fn: () => void) => { fn(); pass++; console.log(`  ✓ ${n}`); };
const sha = (b: Uint8Array | string) => crypto.createHash('sha256').update(b).digest('hex');

interface Rec { binSha: string; preJsonSha: string; postSha: string; items: number; jsonBytesAdded: number }
function chunks(b: Buffer): { jsonText: string; bin: Buffer } {
  assert.strictEqual(b.readUInt32LE(0), 0x46546c67, 'not a GLB');
  const jl = b.readUInt32LE(12);
  return { jsonText: b.subarray(20, 20 + jl).toString('utf8').replace(/ +$/, ''), bin: b.subarray(20 + jl) };
}
/** Checks 2 and 3 for one file's bytes against its record: the problems found (none = additive only). */
function additiveOnly(bytes: Buffer, r: Rec): string[] {
  const out: string[] = [];
  const { jsonText, bin } = chunks(bytes);
  if (sha(bin) !== r.binSha) out.push('BIN chunk changed');
  if (sha(preBakeJson(jsonText).text) !== r.preJsonSha) out.push('JSON changed beyond felHide');
  return out;
}

function main(): void {
  const record = JSON.parse(fs.readFileSync(path.join(APP, 'lib/babylon/config/kitHide.json'), 'utf8')) as { pose: string; files: Record<string, Rec> };
  const files = kitHideFiles();
  ok(`the bake covers ${files.length} body files (6 kit files, the rivals), each with a record; nothing else is recorded`, () => {
    assert.ok(files.length >= 30, `${files.length} files`);
    const urls = files.map((f) => '/' + f.replace(/^public\//, ''));
    assert.deepStrictEqual(urls.filter((u) => !record.files[u]), [], 'files without a record (bake them)');
    assert.deepStrictEqual(Object.keys(record.files).filter((u) => !urls.includes(u)), [], 'records without a file');
    assert.strictEqual(record.pose, FEL_HIDE_POSE);
  });
  const stale: string[] = [], changed: string[] = [], badBits: string[] = [];
  let items = 0, added = 0;
  for (const f of files) {
    const url = '/' + f.replace(/^public\//, '');
    const r = record.files[url]; if (!r) continue;
    const bytes = fs.readFileSync(path.join(APP, f));
    if (sha(bytes) !== r.postSha) stale.push(url);
    for (const p of additiveOnly(bytes, r)) changed.push(`${url}: ${p}`);
    const json = JSON.parse(chunks(bytes).jsonText);
    const node = json.nodes.find((n: { name?: string; mesh?: number }) => n.name === 'Body' && n.mesh != null);
    const data = node?.extras?.felHide as FelHideData | undefined;
    if (!data) { badBits.push(`${url}: no felHide`); continue; }
    const verts = json.accessors[json.meshes[node.mesh].primitives[0].attributes.POSITION].count as number;
    if (data.v !== FEL_HIDE_VERSION || data.pose !== FEL_HIDE_POSE || data.verts !== verts || !data.body.startsWith(`${verts}.`)) badBits.push(`${url}: header ${data.v} ${data.pose} ${data.verts}/${verts}`);
    const slots = new Set<string>();
    for (const [k, rec] of Object.entries(data.items)) {
      const m = /^(tops|shoes):[A-Za-z0-9_-]+$|^(shorts):[A-Za-z0-9_-]+@[A-Za-z0-9_-]+$/.exec(k);
      if (!m) { badBits.push(`${url}: key ${k}`); continue; }
      slots.add(m[1] ?? m[2]);
      if (Buffer.from(rec.h, 'base64').length !== Math.ceil(verts / 8) || !/^[\d.]+:[0-9a-f]+$/.test(rec.g)) badBits.push(`${url}: ${k} bits or print`);
    }
    if (slots.size !== 3) badBits.push(`${url}: slots ${[...slots]}`);
    if (Object.keys(data.items).length !== r.items) badBits.push(`${url}: ${Object.keys(data.items).length} items, recorded ${r.items}`);
    items += r.items; added += r.jsonBytesAdded;
  }
  ok('every baked file is the one recorded (no file changed since its bake)', () => assert.deepStrictEqual(stale, [], 're-bake: npx tsx scripts/avatar/kit-fit/hide-bake.ts <file>'));
  ok('every BIN chunk is byte for byte the pre-bake one, and every JSON is the pre-bake text plus felHide', () => assert.deepStrictEqual(changed, []));
  ok(`the bits fit their body (${items} item records, ${(added / 1024).toFixed(0)} KB of JSON over all files)`, () => assert.deepStrictEqual(badBits, []));
  ok('CONTROL: a changed BIN byte or a JSON key outside felHide is caught', () => {
    const f = files.find((x) => x.includes('/rivals/'))!; const url = '/' + f.replace(/^public\//, '');
    const bytes = fs.readFileSync(path.join(APP, f));
    assert.deepStrictEqual(additiveOnly(bytes, record.files[url]), []);
    const binHit = Buffer.from(bytes); binHit[binHit.length - 9] ^= 0xff;
    assert.deepStrictEqual(additiveOnly(binHit, record.files[url]), ['BIN chunk changed']);
    const { jsonText, bin } = chunks(bytes);
    const j = JSON.parse(jsonText); j.asset = { ...j.asset, extras: { sneaky: 1 } };
    let js = Buffer.from(JSON.stringify(j)); if (js.length % 4) js = Buffer.concat([js, Buffer.alloc(4 - (js.length % 4), 0x20)]);
    const jh = Buffer.alloc(8); jh.writeUInt32LE(js.length, 0); jh.writeUInt32LE(0x4e4f534a, 4);
    const head = Buffer.from(bytes.subarray(0, 12)); head.writeUInt32LE(12 + 8 + js.length + bin.length, 8);
    assert.deepStrictEqual(additiveOnly(Buffer.concat([head, jh, js, bin]), record.files[url]), ['JSON changed beyond felHide']);
  });
  ok('kit.bakedHide is a 0 / 1 switch', () => assert.ok(KIT_BAKED_HIDE === 0 || KIT_BAKED_HIDE === 1));
  console.log(`\n${pass} passed`);
}

main();
