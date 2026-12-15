#!/usr/bin/env -S npx tsx
/**
 * scripts/face-rig-tests.ts — THE CC0 FACE RIG IS WHAT THE BRIEF ASKS FOR, FITS EVERY BODY IT IS PUT ON, AND IS CC0 (lane/players-cc0,
 * 2026-12-07; lib/babylon/core/faceRig.ts, scripts/art/face-cc0-build.mts).
 *
 * The rig is indexed by the MakeHuman body's vertex order, so it is load-bearing in ways a picture does not show: a body file re-exported in
 * another order would put a blink on a cheek. This holds:
 *   1. the pack decodes and every section lies inside the binary; every row a shape names exists;
 *   2. the shapes carry the brief's names (docs/ART-BRIEF-CONSOLE-GRADE.md §1.2: all 34 of the performance set), each a legal face-morph
 *      name, none of them the Creator's seven (the kit's own `jawOpen` slider is never shadowed: the CC0 jaw is `jawDrop`);
 *   3. the parts are inside the brief's §1.3 budgets and wear its material names;
 *   4. the body vertex count is every shipped MakeHuman body's (the kit bodies, their phone files and the 24 rivals; the build checks the
 *      order by UV, this checks the count from the files as they are today);
 *   5. every source is CC0 and the folder's CREDITS.md names each by its sha256;
 *   6. the run-time maths (toHalf, activeShapes, fitAxisScale) against known answers;
 *   7. a LOD skin (perf.autoLod's files) finds its rows by UV: every vertex of the kit's LOD1/LOD2 and two rivals' LOD2.
 *
 * Run: npx tsx scripts/face-rig-tests.ts
 */
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { decodeFaceRig, toHalf, activeShapes, fitAxisScale, lodVertexMap, FACE_MAX_ACTIVE, PHONE_SHAPES } from '../lib/babylon/core/faceRig';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { isFaceMorphName, KNOWN_FACE_MORPHS } from '../lib/creator/look/faceMorphList';

const APP = path.join(__dirname, '..');
const DIR = path.join(APP, 'public/models/players/face-cc0');
let pass = 0;
const ok = (n: string, fn: () => void) => { fn(); pass++; console.log(`  ✓ ${n}`); };

const PERFORMANCE = ['eyeBlinkLeft', 'eyeBlinkRight', 'eyeSquintLeft', 'eyeSquintRight', 'eyeWideLeft', 'eyeWideRight', 'eyeLookUpLeft',
  'eyeLookUpRight', 'eyeLookDownLeft', 'eyeLookDownRight', 'eyeLookInLeft', 'eyeLookInRight', 'eyeLookOutLeft', 'eyeLookOutRight', 'browDownLeft',
  'browDownRight', 'browInnerUp', 'browOuterUpLeft', 'browOuterUpRight', 'jawForward', 'mouthClose', 'mouthFunnel', 'mouthPucker',
  'mouthSmileLeft', 'mouthSmileRight', 'mouthFrownLeft', 'mouthFrownRight', 'mouthStretchLeft', 'mouthStretchRight', 'mouthPressLeft',
  'mouthPressRight', 'cheekPuff', 'noseSneerLeft', 'noseSneerRight'];

/** The vertex count of a GLB's `Body` mesh, from its JSON chunk only. */
function bodyVerts(file: string): number {
  const b = fs.readFileSync(file);
  const len = b.readUInt32LE(12); const j = JSON.parse(b.subarray(20, 20 + len).toString('utf8'));
  const node = (j.nodes as { name?: string; mesh?: number }[]).find((n) => n.name === 'Body' && n.mesh !== undefined);
  assert.ok(node, `${file}: no Body`);
  return j.accessors[j.meshes[node!.mesh!].primitives[0].attributes.POSITION].count;
}

async function main(): Promise<void> {
  const man = JSON.parse(fs.readFileSync(path.join(DIR, 'face-rig.json'), 'utf8'));
  const raw = fs.readFileSync(path.join(DIR, 'face-rig.bin'));
  const bin = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer;
  const pack = decodeFaceRig(man, bin);

  ok('every section lies inside the binary, 4-byte aligned', () => {
    for (const [name, [off, len]] of Object.entries(man.sections as Record<string, [number, number, string]>)) {
      assert.ok(off % 4 === 0 && off + len <= raw.byteLength, `${name}: ${off}+${len} of ${raw.byteLength}`);
    }
  });
  ok(`${pack.shapes.length} shapes; each names rows that exist, the skin's first`, () => {
    assert.strictEqual(pack.shapes.length, 51);
    for (const s of pack.shapes) {
      assert.strictEqual(s.pos.length, s.rows.length * 3, s.name);
      assert.strictEqual(s.nrm.length, s.nb * 3, s.name);
      for (let e = 0; e < s.rows.length; e++) { assert.ok(s.rows[e] < pack.rows, `${s.name} row ${s.rows[e]}`); if (e < s.nb) assert.ok(s.rows[e] < pack.bodyRows, `${s.name}: a skin entry past the skin`); }
      assert.ok(s.rows.length > 0, `${s.name} moves nothing`);
    }
  });
  ok('the brief\'s 34 performance shapes are all there, every name legal, none the Creator\'s seven', () => {
    const names = new Set(pack.names);
    assert.deepStrictEqual(PERFORMANCE.filter((n) => !names.has(n)), []);
    for (const n of pack.names) assert.ok(isFaceMorphName(n), n);
    assert.deepStrictEqual(pack.names.filter((n) => (KNOWN_FACE_MORPHS as readonly string[]).includes(n)), []);
    assert.ok(names.has('jawDrop'));
    for (const n of PHONE_SHAPES) assert.ok(names.has(n), `phone shape ${n}`);
  });
  ok('the parts are inside the brief\'s §1.3 budgets and wear its material names', () => {
    const want: Record<string, [string, number]> = {
      eyeballs: ['eyes', 1000], cornea: ['eyes.cornea', 400], occlusion: ['eyes.occlusion', 400], mouth: ['teeth', 3000], lashes: ['hair.brows', 2000],
    };
    assert.deepStrictEqual(pack.parts.map((p) => p.name).sort(), Object.keys(want).sort());
    for (const p of pack.parts) {
      const [mat, cap] = want[p.name];
      assert.strictEqual(p.material, mat, p.name); assert.ok(p.tris <= cap, `${p.name} ${p.tris} > ${cap}`);
      assert.strictEqual(p.pos.length, p.verts * 3); assert.strictEqual(p.idx.length, p.tris * 3);
      for (const i of p.idx) assert.ok(i < p.verts, `${p.name} index ${i}`);
      assert.ok(p.rowOffset >= pack.bodyRows && p.rowOffset + p.verts <= pack.rows, `${p.name} rows`);
      if (p.place === 'idw') {
        assert.ok(p.idwI && p.idwW, p.name);
        for (let v = 0; v < p.verts; v++) {
          let s = 0; for (let k = 0; k < pack.idwK; k++) { assert.ok(p.idwI![v * pack.idwK + k] < pack.bodyVerts); s += p.idwW![v * pack.idwK + k]; }
          assert.ok(Math.abs(s - 1) < 1e-4, `${p.name} weights ${s}`);
        }
      } else assert.ok(p.eye && p.eye.length === p.verts, p.name);
    }
    const eyes = pack.parts.find((p) => p.name === 'eyeballs')!;
    assert.ok([...eyes.eye!].includes(0) && [...eyes.eye!].includes(1), 'both eyes');
  });
  ok('the eye looks turn the eyes 14–30° (the brief: about 25–30° across)', () => {
    for (const n of ['eyeLookInLeft', 'eyeLookOutLeft', 'eyeLookInRight', 'eyeLookOutRight']) assert.ok(pack.eyeLookDeg[n] > 24 && pack.eyeLookDeg[n] < 32, `${n} ${pack.eyeLookDeg[n]}`);
    for (const n of ['eyeLookUpLeft', 'eyeLookUpRight', 'eyeLookDownLeft', 'eyeLookDownRight']) assert.ok(pack.eyeLookDeg[n] > 10 && pack.eyeLookDeg[n] < 32, `${n} ${pack.eyeLookDeg[n]}`);
  });
  const bodies = ['candidates/fel-kit-male.glb', 'candidates/fel-kit-female.glb', 'candidates/fel-kit-male.mobile.glb', 'candidates/fel-kit-female.mobile.glb',
    ...fs.readdirSync(path.join(APP, 'public/models/rivals')).filter((f) => /^[a-z0-9_-]+\.glb$/.test(f) && !f.includes('.lod')).map((f) => `rivals/${f}`)];
  ok(`the ${bodies.length} MakeHuman body files (kit, phone files, rivals) are all ${pack.bodyVerts} skin vertices`, () => {
    assert.ok(bodies.length >= 28);
    const bad = bodies.filter((b) => bodyVerts(path.join(APP, 'public/models', b)) !== pack.bodyVerts);
    assert.deepStrictEqual(bad, []);
    assert.strictEqual(pack.bodyRow.length, pack.bodyVerts); assert.strictEqual(pack.basePos.length, pack.bodyVerts * 3);
    const rowsSeen = new Set<number>(); for (const r of pack.bodyRow) if (r >= 0) { assert.ok(r < pack.bodyRows); rowsSeen.add(r); }
    assert.strictEqual(rowsSeen.size, pack.bodyRows);
  });
  ok('every source is CC0, and CREDITS.md names each by its sha256', () => {
    const credits = fs.readFileSync(path.join(DIR, 'CREDITS.md'), 'utf8');
    for (const s of man.sources as { file: string; sha256: string; licence: string }[]) {
      assert.ok(/^CC0/.test(s.licence), `${s.file}: ${s.licence}`);
      assert.ok(credits.includes(s.sha256.slice(0, 16)), `CREDITS.md lacks ${s.file}`);
    }
    for (const f of fs.readdirSync(DIR)) assert.ok(['face-rig.json', 'face-rig.bin', 'teeth.webp', 'lashes.webp', 'CREDITS.md'].includes(f), `stray ${f}`);
  });
  ok('the run-time maths: halves, the strongest shapes, the axis fit', () => {
    assert.strictEqual(toHalf(1), 0x3c00); assert.strictEqual(toHalf(-2), 0xc000); assert.strictEqual(toHalf(0), 0); assert.strictEqual(toHalf(0.5), 0x3800);
    assert.strictEqual(toHalf(65504), 0x7bff); assert.strictEqual(toHalf(1e9), 0x7c00);
    const a = activeShapes([0, 0.2, 0.9, 0.0005, 0.5], [0, 1, 2, 3, -1], 2);
    assert.deepStrictEqual(a, [[2, 0.9], [1, 0.2]]);
    assert.ok(activeShapes(new Array(40).fill(0.5), Array.from({ length: 40 }, (_, i) => i)).length === FACE_MAX_ACTIVE);
    const base = [0, 0, 0, 1, 2, 3, -1, 4, 2, 3, -2, 1], mesh = base.map((x, i) => [0.1, 0.2, 0.3][i % 3] * x + [1, -1, 0.5][i % 3]);
    const f = fitAxisScale(base, mesh, [0, 1, 2, 3]);
    f.s.forEach((x, k) => assert.ok(Math.abs(x - [0.1, 0.2, 0.3][k]) < 1e-9)); f.o.forEach((x, k) => assert.ok(Math.abs(x - [1, -1, 0.5][k]) < 1e-9));
  });
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
  const lods = ['candidates/fel-kit-male.lod1.glb', 'candidates/fel-kit-female.lod1.glb', 'candidates/fel-kit-male.lod2.glb', 'rivals/ace.lod2.glb', 'rivals/blaze.lod2.glb'];
  const lodHits: string[] = [];
  for (const f of lods) {
    const doc = await io.read(path.join(APP, 'public/models', f));
    const prim = doc.getRoot().listNodes().find((n) => n.getName() === 'Body')?.getMesh()?.listPrimitives()[0];
    assert.ok(prim, `${f}: no Body`);
    const a = prim!.getAttribute('TEXCOORD_0')!; const arr = a.getArray()! as ArrayLike<number>;
    const d = a.getNormalized() ? (arr instanceof Uint16Array ? 65535 : arr instanceof Uint8Array ? 255 : 1) : 1;
    const m = lodVertexMap(Float32Array.from(arr, (x) => x / d), pack.uv!);
    lodHits.push(`${f} ${m.filter((x) => x >= 0).length}/${m.length}`);
  }
  ok(`a LOD skin finds every vertex's row by UV (${lodHits.join(', ')})`, () => {
    for (const h of lodHits) { const [, a, b] = /(\d+)\/(\d+)$/.exec(h)!; assert.strictEqual(a, b, h); }
  });
  console.log(`face-rig-tests: ${pass} passed`);
}
main().catch((e) => { console.error(e); process.exit(1); });
