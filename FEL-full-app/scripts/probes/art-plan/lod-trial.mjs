// lod-trial — can the repo's own tools make a body's phone LODs automatically? (lane/art-plan, 2026-12-04;
// docs/PLAN-ART-10PHASE.md "The LOD pipeline").
//
// Takes one shipped .glb and writes a LOD chain to an OUTPUT folder you name (never public/): for each step, the triangles kept
// by @gltf-transform/functions' simplify (meshoptimizer's simplifier, error-bounded), every map resized by textureCompress (sharp)
// to the step's cap, then weld + prune + dedup. It reports per step: triangles, vertices, skins and joints kept, morph targets
// kept, the map sizes, the file size, and the GPU texture memory the step would cost uncompressed (w × h × 4 × 1.33 for the mips:
// the same rule as lib/babylon/config/textureBudget.json's basis), so a LOD can be checked against a mobileBudget.json row.
//
//   node scripts/probes/art-plan/lod-trial.mjs <in.glb> <outDir> [steps]          steps default "1:2048,0.5:1024,0.25:512,0.1:256"
//   node scripts/probes/art-plan/lod-trial.mjs --selftest                           the control: a known grid, a known answer
//
// DEPENDENCY NOTE (flagged, an owner decision): `meshoptimizer` is in node_modules only as a dependency of `@types/three`; the app
// does not declare it. This probe imports it if it is there and says so if not. Making the LOD step part of the build would mean
// declaring it in package.json — a new dependency, which is the owner's call (CLAUDE.md). Nothing here changes package files.
import fs from 'node:fs';
import path from 'node:path';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { weld, prune, dedup, simplify, textureCompress } from '@gltf-transform/functions';
import sharp from 'sharp';

let MeshoptSimplifier = null;
try { ({ MeshoptSimplifier } = await import('meshoptimizer')); await MeshoptSimplifier.ready; } catch { MeshoptSimplifier = null; }

// ERR: the simplifier's error bound as a share of the mesh radius (0.01 = 1 %); LOCK=0 lets it move open borders (garment hems, hair
// card edges): cheaper far LODs, at the risk of a gap where a garment meets the body.
const ERR = Number(process.env.ERR ?? 0.01), LOCK = process.env.LOCK !== '0';
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
try { const draco = (await import('draco3dgltf')).default; io.registerDependencies({ 'draco3d.decoder': await draco.createDecoderModule() }); } catch { /* no Draco */ }

function measure(doc) {
  const r = doc.getRoot(); let tris = 0, verts = 0, morphs = 0;
  for (const m of r.listMeshes()) for (const p of m.listPrimitives()) { const i = p.getIndices(); const pos = p.getAttribute('POSITION'); tris += (i ? i.getCount() : pos.getCount()) / 3; verts += pos.getCount(); morphs = Math.max(morphs, p.listTargets().length); }
  const tex = r.listTextures().map((t) => t.getSize()).filter(Boolean);
  const gpuMb = tex.reduce((a, [w, h]) => a + (w * h * 4 * 1.33) / 1048576, 0);
  return { tris: Math.round(tris), verts, joints: r.listSkins().map((s) => s.listJoints().length)[0] ?? 0, skins: r.listSkins().length, morphs, maxTex: Math.max(0, ...tex.map(([w]) => w)), gpuTexMb: +gpuMb.toFixed(1) };
}

async function lodStep(doc, ratio, texCap) {
  const ops = [weld()];
  if (ratio < 1) ops.push(simplify({ simplifier: MeshoptSimplifier, ratio, error: ERR, lockBorder: LOCK }));
  ops.push(textureCompress({ encoder: sharp, resize: [texCap, texCap] }), prune(), dedup());
  await doc.transform(...ops);
  return doc;
}

if (process.argv[2] === '--selftest') {
  if (!MeshoptSimplifier) { console.log('SELFTEST SKIP: meshoptimizer not importable (see the dependency note)'); process.exit(0); }
  // a 33×33 flat grid (2,048 triangles): flat, so the simplifier may take it down to a handful without error
  const doc = new Document(); const buf = doc.createBuffer(); const N = 33; const P = []; const I = [];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) P.push(x / (N - 1), 0, y / (N - 1));
  for (let y = 0; y < N - 1; y++) for (let x = 0; x < N - 1; x++) { const a = y * N + x; I.push(a, a + N, a + 1, a + 1, a + N, a + N + 1); }
  const prim = doc.createPrimitive().setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(new Float32Array(P)).setBuffer(buf)).setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(I)).setBuffer(buf));
  doc.createScene().addChild(doc.createNode('g').setMesh(doc.createMesh('grid').addPrimitive(prim)));
  const before = measure(doc).tris;
  await doc.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio: 0.25, error: 0.01 }));
  const after = measure(doc).tris;
  const ok = before === 2048 && after <= 512 && after > 0;
  console.log(`grid ${before} → ${after} triangles at ratio 0.25`);
  console.log(ok ? 'SELFTEST PASS (2 checks)' : 'SELFTEST FAIL'); process.exit(ok ? 0 : 1);
}

const [src, outDir, stepsArg = '1:2048,0.5:1024,0.25:512,0.1:256'] = process.argv.slice(2);
if (!src || !outDir) { console.error('usage: lod-trial.mjs <in.glb> <outDir> [ratio:texCap,...]'); process.exit(2); }
if (path.resolve(outDir).includes(`${path.sep}public${path.sep}`)) { console.error('refusing to write under public/'); process.exit(2); }
if (!MeshoptSimplifier) console.log('NOTE: meshoptimizer not importable: textures only, no triangle reduction');
fs.mkdirSync(outDir, { recursive: true });
const base = path.basename(src, '.glb') + (process.env.ERR || process.env.LOCK ? `.e${ERR}${LOCK ? '' : '-free'}` : '');
console.log(`error bound ${ERR}, borders ${LOCK ? 'locked' : 'free'}`);
const rows = [{ step: 'source', ...measure(await io.read(src)), kb: Math.round(fs.statSync(src).size / 1024) }];
for (const [i, s] of stepsArg.split(',').entries()) {
  const [ratio, cap] = s.split(':').map(Number);
  const doc = await io.read(src);
  const t0 = Date.now();
  await lodStep(doc, MeshoptSimplifier ? ratio : 1, cap);
  const f = path.join(outDir, `${base}.lod${i}.glb`);
  await io.write(f, doc);
  rows.push({ step: `lod${i} (${ratio} · ${cap}²)`, ...measure(doc), kb: Math.round(fs.statSync(f).size / 1024), ms: Date.now() - t0 });
}
console.log('| step | triangles | vertices | skins × joints | morphs | largest map | GPU tex MB | file KB |\n|---|---|---|---|---|---|---|---|');
for (const r of rows) console.log(`| ${r.step} | ${r.tris} | ${r.verts} | ${r.skins} × ${r.joints} | ${r.morphs} | ${r.maxTex} | ${r.gpuTexMb} | ${r.kb} |`);
