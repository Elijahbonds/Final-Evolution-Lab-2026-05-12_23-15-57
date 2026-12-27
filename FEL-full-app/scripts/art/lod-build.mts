// lod-build — a body's LOD chain from its full-detail .glb (lane/art-pipeline, art plan phase 2; docs/PLAN-ART-10PHASE.md "The LOD
// pipeline", ART-BRIEF-CONSOLE-GRADE §6). Owner 2026-12-04: "KTX2 texture compression: Yes, add it." / "meshoptimizer: Yes, make it
// official." / "Full detail on desktop/TV, auto-scaled for phones."
//
// In: a finished body, LOD0, as shipped (`<id>.glb`). LOD0 is never rewritten: desktop and TV load it as it is.
// Out, beside it (the brief's naming): `<id>.lod1.glb`, `<id>.lod2.glb`, `<id>.lod3.glb`, each by its row of lib/babylon/core/lodSpec.ts:
//   1. parts dropped by name (teeth, tongue, tear line, cornea, lashes at LOD2; the eyes and brows too at LOD3);
//   2. weld, then meshoptimizer's simplifier (@gltf-transform/functions `simplify`, error-bounded; open borders locked at LOD1, free
//      at LOD2/3), which keeps every vertex attribute: the joints and weights, the UVs, the morph-target deltas;
//   3. every map resized to the level's cap (sharp, lanczos3; `skin*` materials have their own cap) and encoded to KTX2 with the
//      Basis Universal encoder (ktx2-encoder, WASM: no system binary): colour maps ETC1S in sRGB, normal maps UASTC (zstd), every
//      other map ETC1S linear, all with mips; the file then requires KHR_texture_basisu;
//   4. prune (empty leaves kept: the 22 joints are nodes) and dedup;
//   5. the contract checked against the source (scripts/art/lodCheck.ts): joints by name and order, morph names, material names,
//      the triangle ceiling, KTX2 maps under the cap. A level that fails is not written.
// Deterministic: the same input and the same installed versions give the same bytes (the self-test builds twice and compares).
//
//   npx tsx scripts/art/lod-build.mts <in.glb> [<outDir>]     one body; the LODs go beside it unless <outDir> is given
//   npx tsx scripts/art/lod-build.mts --shipped              the shipped player bodies (the kit bodies and the 24 rivals), beside
//                                                            each, and lib/babylon/config/bodyLods.json (what the game reads)
//   npx tsx scripts/art/lod-build.mts --selftest             the control: a known body built in memory, a known answer
//   npx tsx scripts/art/lod-build.mts --phone-ktx2           owner-picks-1208 (owner card v29, e-ktx2): the kit bodies' phone files at
//                                                            FULL size, KTX2 — `<kit>.mobile-ktx2.glb` beside each (heroBody
//                                                            KIT_BODY_PHONE_KTX2_URL): only step 3 (every map KTX2 with this file's
//                                                            settings, at its own size: skin 2048², the rest 1024²); no part, triangle,
//                                                            node, skin, morph or material is touched (GATE 0: heroBody.test)
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { Document, Logger, NodeIO, type Texture } from '@gltf-transform/core';
import { ALL_EXTENSIONS, KHRTextureBasisu } from '@gltf-transform/extensions';
import { weld, prune, dedup, simplify } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
// owner-picks-1208: the map encoder (and the Basis log filter, sharp's one thread) moved to ktx2Map.mts unchanged, shared with
// import-mpfb.mts --textures-only --ktx2 (the kit bodies' full-size KTX2 phone files)
import { encodeMapKtx2 as encodeMap, mapRoleOf, faceMapOf, parseColorEncode, type ColorEncode } from './ktx2Map.mts';
import * as specNs from '../../lib/babylon/core/lodSpec.ts';
import * as checkNs from './lodCheck.ts';
import type { LodSpec } from '../../lib/babylon/core/lodSpec.ts';
import type { DocMeasure } from './lodCheck.ts';
// a .ts beside this .mts loads as CommonJS under tsx: its exports arrive on the namespace (or its default), as _perf-sweep.mts reads
// skinnedBodies.ts
const cjs = <T,>(ns: T): T => ((ns as { default?: T }).default ?? ns);
const { LOD_SPECS } = cjs(specNs);
const { measureDoc, checkLod, droppedNames, dropsPart } = cjs(checkNs);

const HERE = path.dirname(fileURLToPath(import.meta.url));
const APP = path.resolve(HERE, '../..');
const PUBLIC = path.join(APP, 'public');
const MANIFEST = path.join(APP, 'lib/babylon/config/bodyLods.json');

await MeshoptSimplifier.ready;
const realLog = console.log;   // (ktx2Map.mts installed the Basis encoder's log filter; the self-test's last line passes through it)
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).setLogger(new Logger(Logger.Verbosity.WARN));
/** What a map is for, from the material slots that use it: colour (sRGB), normal, or another linear map. */
function roleOf(doc: Document, tex: Texture): { role: 'color' | 'normal' | 'linear'; cap: (s: LodSpec) => number } {
  const { role, skin } = mapRoleOf(doc, tex);
  return { role, cap: (s) => (skin ? s.skinCap : s.otherCap) };
}

/** One level, in place on `doc` (a fresh read of the source). */
export async function buildLevel(doc: Document, spec: LodSpec): Promise<Document> {
  // 1. parts dropped by name
  doc.setLogger(new Logger(Logger.Verbosity.WARN));
  for (const n of doc.getRoot().listNodes()) { const m = n.getMesh(); if (m && dropsPart([n.getName(), m.getName()], spec.drop)) n.dispose(); }
  // 2. triangles
  await doc.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio: spec.ratio, error: spec.error, lockBorder: spec.lockBorder }));
  // 3. maps (one at a time, in document order: the output does not depend on which encode finishes first)
  let any = false;
  for (const tex of doc.getRoot().listTextures()) {
    const img = tex.getImage(); if (!img || tex.getMimeType() === 'image/ktx2') continue;
    const { role, cap } = roleOf(doc, tex);
    tex.setImage(await encodeMap(img, cap(spec), role)).setMimeType('image/ktx2');
    if (tex.getURI()) tex.setURI(tex.getURI().replace(/\.(png|jpe?g|webp)$/i, '.ktx2'));
    any = true;
  }
  if (any) doc.createExtension(KHRTextureBasisu).setRequired(true);
  // 4. tidy: the webp extension goes when no webp map is left; joints are nodes, so empty leaves stay
  await doc.transform(prune({ keepLeaves: true, keepAttributes: true, keepExtras: true }), dedup());
  for (const e of doc.getRoot().listExtensionsUsed()) if (e.extensionName === 'EXT_texture_webp' && !doc.getRoot().listTextures().some((t) => t.getMimeType() === 'image/webp')) e.dispose();
  return doc;
}

export interface LevelResult { spec: LodSpec; bytes: Uint8Array; measure: DocMeasure; problems: string[] }
/** Every level of one source (bytes in memory; nothing written). */
export async function buildChain(srcBytes: Uint8Array): Promise<{ src: DocMeasure; levels: LevelResult[] }> {
  const src = measureDoc(await io.readBinary(srcBytes));
  const levels: LevelResult[] = [];
  for (const spec of LOD_SPECS) {
    const doc = await io.readBinary(srcBytes);
    const dropped = droppedNames(doc, spec);
    await buildLevel(doc, spec);
    doc.setLogger(new Logger(Logger.Verbosity.WARN));
    const bytes = await io.writeBinary(doc);
    const measure = measureDoc(await io.readBinary(bytes));
    levels.push({ spec, bytes, measure, problems: checkLod(src, measure, spec, dropped) });
  }
  return { src, levels };
}

const sha = (b: Uint8Array) => crypto.createHash('sha256').update(b).digest('hex');
const kb = (n: number) => Math.round(n / 1024);
/** lane/phone-ktx2 (owner card v32): the face and skin colour maps' encode in the kit bodies' KTX2 phone files (`--phone-ktx2`).
 *  'none' = as every other colour map (ETC1S quality 128: owner-picks-1208's build). */
export const PHONE_KTX2_FACE = 'none';

async function buildFile(inFile: string, outDir: string): Promise<{ ok: boolean; record: Record<string, unknown> }> {
  const srcBytes = new Uint8Array(fs.readFileSync(inFile));
  const t0 = Date.now();
  const { src, levels } = await buildChain(srcBytes);
  const base = path.basename(inFile, '.glb');
  const rec: Record<string, unknown> = { sha256: sha(srcBytes), triangles: src.triangles, textureMbRaw: src.textureMbRaw, kb: kb(srcBytes.byteLength), levels: {} };
  let ok = true;
  for (const l of levels) {
    if (l.problems.length) { ok = false; for (const p of l.problems) console.log(`  FAIL ${base} ${p}`); continue; }
    const out = path.join(outDir, `${base}.lod${l.spec.level}.glb`);
    fs.writeFileSync(out, l.bytes);
    const url = '/' + path.relative(PUBLIC, out).split(path.sep).join('/');
    (rec.levels as Record<string, unknown>)[String(l.spec.level)] = { url, triangles: l.measure.triangles, maxMap: Math.max(0, ...l.measure.textures.map((t) => Math.max(t.w, t.h))),
      textureMbRaw: l.measure.textureMbRaw, textureMbGpu: l.measure.textureMbGpu, kb: kb(l.bytes.byteLength) };
  }
  const row = levels.map((l) => `lod${l.spec.level} ${l.measure.triangles} tri ${l.measure.textureMbRaw}/${l.measure.textureMbGpu} MB ${kb(l.bytes.byteLength)} KB`).join(' · ');
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${base}: src ${src.triangles} tri ${src.textureMbRaw} MB ${kb(srcBytes.byteLength)} KB · ${row} (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
  return { ok, record: rec };
}

/** The shipped player bodies: the kit bodies every player wears (heroBody.ts KIT_BODY_URL, the female rig as shipped: v0) and the
 *  24 forge rivals (athleteRoster.ts). The scan and the coach body are the owner's own and are not touched here. */
function shippedBodies(): string[] {
  const rivals = fs.readdirSync(path.join(PUBLIC, 'models/rivals')).filter((f) => /^[a-z]+\.glb$/.test(f)).sort().map((f) => `/models/rivals/${f}`);
  return ['/models/candidates/fel-kit-male.glb', '/models/candidates/fel-kit-female.glb', ...rivals, ...finishedBodies()];
}
/** lane/cast-one: the finished characters (scripts/avatar/hero-one): the two of the cast and any that make.mts --install put there (its made.json beside it). `--finished` builds only theirs. */
function finishedBodies(): string[] {
  const made = (set: string): string[] => { const dir = path.join(PUBLIC, 'models', set); return fs.existsSync(dir) ? fs.readdirSync(dir).filter((n) => fs.existsSync(path.join(dir, n, 'made.json'))).sort().map((n) => `/models/${set}/${n}/${n}.glb`) : []; };
  return ['/models/players/hero-one/hero-one.glb', '/models/players/cast-one/cast-one.glb', ...made('players'), ...made('rivals-one')].filter((u) => fs.existsSync(path.join(PUBLIC, u)));
}

async function selftest(): Promise<void> {
  let pass = 0, fail = 0;
  const ok = (name: string, cond: boolean, detail = '') => { if (cond) pass++; else fail++; console.log(`  ${cond ? '✓' : '✗'} ${name}${detail ? ` (${detail})` : ''}`); };
  // The control body: a 33×33 bumped grid (2,048 triangles) named Body, material `skin`, skinned to 22 joints named as the FEL rig,
  // two morph targets named by the mesh's targetNames, a 512² colour map; an `eyes` part with its own material; a `Hair_x` part
  // with a 512² alpha map and a 64² normal map.
  const FEL22 = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightShoulder',
    'RightArm', 'RightForeArm', 'RightHand', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'LeftToeBase', 'RightUpLeg', 'RightLeg', 'RightFoot', 'RightToeBase'];
  const png = async (side: number, alpha: boolean, seed: number) => {
    const raw = Buffer.alloc(side * side * 4);
    for (let i = 0; i < side * side; i++) { const x = i % side, y = (i / side) | 0; raw[i * 4] = (x * 7 + seed) & 255; raw[i * 4 + 1] = (y * 5) & 255; raw[i * 4 + 2] = ((x ^ y) * 3) & 255; raw[i * 4 + 3] = alpha ? ((x + y) % 64 < 32 ? 255 : 0) : 255; }
    return new Uint8Array(await sharp(raw, { raw: { width: side, height: side, channels: 4 } }).png().toBuffer());
  };
  const make = async () => {
    const doc = new Document(); const buf = doc.createBuffer(); const scene = doc.createScene();
    const joints = FEL22.map((n) => doc.createNode(n)); joints.slice(1).forEach((j) => joints[0].addChild(j)); scene.addChild(joints[0]);
    const ibm = new Float32Array(22 * 16); for (let k = 0; k < 22; k++) { ibm[k * 16] = ibm[k * 16 + 5] = ibm[k * 16 + 10] = ibm[k * 16 + 15] = 1; }
    const skin = doc.createSkin('Human.rig').setInverseBindMatrices(doc.createAccessor().setType('MAT4').setArray(ibm).setBuffer(buf)); joints.forEach((j) => skin.addJoint(j));
    const grid = (N: number, z: number) => {
      const P: number[] = [], UV: number[] = [], J: number[] = [], W: number[] = [], I: number[] = [];
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = x / (N - 1), v = y / (N - 1); P.push(u, v, z + 0.02 * Math.sin(u * 9) * Math.cos(v * 7)); UV.push(u, v); J.push(0, 5, 0, 0); W.push(1 - v, v, 0, 0); }
      for (let y = 0; y < N - 1; y++) for (let x = 0; x < N - 1; x++) { const a = y * N + x; I.push(a, a + N, a + 1, a + 1, a + N, a + N + 1); }
      const acc = (type: 'VEC2' | 'VEC3' | 'VEC4' | 'SCALAR', arr: Float32Array | Uint16Array | Uint32Array) => doc.createAccessor().setType(type).setArray(arr).setBuffer(buf);
      return doc.createPrimitive().setAttribute('POSITION', acc('VEC3', new Float32Array(P))).setAttribute('TEXCOORD_0', acc('VEC2', new Float32Array(UV)))
        .setAttribute('JOINTS_0', acc('VEC4', new Uint16Array(J))).setAttribute('WEIGHTS_0', acc('VEC4', new Float32Array(W))).setIndices(acc('SCALAR', new Uint32Array(I)));
    };
    const tex = async (name: string, side: number, alpha: boolean, seed: number) => doc.createTexture(name).setImage(await png(side, alpha, seed)).setMimeType('image/png');
    const body = grid(33, 0);
    for (const [k] of ['faceLong', 'jawOpen'].entries()) {
      const n = body.getAttribute('POSITION')!.getCount(); const d = new Float32Array(n * 3); for (let i = 0; i < n; i++) d[i * 3 + 2] = 0.01 * (k + 1) * ((i % 33) / 32);
      body.addTarget(doc.createPrimitiveTarget(['faceLong', 'jawOpen'][k]).setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(d).setBuffer(buf)));
    }
    body.setMaterial(doc.createMaterial('skin').setBaseColorTexture(await tex('skin_diffuse', 512, false, 1)));
    const eyes = grid(5, 0.1).setMaterial(doc.createMaterial('eyes'));
    const hair = grid(17, 0.2).setMaterial(doc.createMaterial('hair.afro').setAlphaMode('MASK').setBaseColorTexture(await tex('afro_diffuse', 512, true, 2)).setNormalTexture(await tex('afro_normal', 64, false, 3)));
    const put = (name: string, prim: ReturnType<typeof grid>, targetNames?: string[]) => {
      const mesh = doc.createMesh(name).addPrimitive(prim); if (targetNames) mesh.setExtras({ targetNames });
      scene.addChild(doc.createNode(name === 'base' ? 'Body' : name).setMesh(mesh).setSkin(skin));
    };
    put('base', body, ['faceLong', 'jawOpen']); put('eyes', eyes); put('Hair_afro', hair);
    return io.writeBinary(doc);
  };
  const srcBytes = await make();
  const { src, levels } = await buildChain(srcBytes);
  ok('the control body reads back as built', src.triangles === 2048 + 32 + 512 && src.skins[0]?.length === 22 && src.morphs.base?.join() === 'faceLong,jawOpen', `${src.triangles} tri, ${src.skins[0]?.length} joints`);
  for (const l of levels) {
    const m = l.measure; const L = `lod${l.spec.level}`;
    ok(`${L}: holds the contract (joints, morphs, materials, triangles, KTX2 under the cap)`, l.problems.length === 0, l.problems.join('; '));
    ok(`${L}: fewer triangles than the source (${m.triangles} of ${src.triangles})`, m.triangles > 0 && m.triangles < src.triangles);
    ok(`${L}: the 22 joints by name and order`, m.skins.length === 1 && m.skins[0].join() === FEL22.join());
    ok(`${L}: both morph names on the body`, m.morphs.base?.join() === 'faceLong,jawOpen');
    const skinMap = m.textures.find((t) => t.name === 'skin_diffuse'); const hairMap = m.textures.find((t) => t.name === 'afro_diffuse'); const nrm = m.textures.find((t) => t.name === 'afro_normal');
    ok(`${L}: the skin map at ${l.spec.skinCap}² (from 512²), KTX2 ETC1S`, skinMap?.w === Math.min(512, l.spec.skinCap) && skinMap?.mime === 'image/ktx2' && skinMap?.colorModel === 163, `${skinMap?.w} ${skinMap?.mime} model ${skinMap?.colorModel}`);
    ok(`${L}: the hair map at ${Math.min(512, l.spec.otherCap)}², the normal map UASTC at 64²`, hairMap?.w === Math.min(512, l.spec.otherCap) && nrm?.w === 64 && nrm?.colorModel === 166, `${hairMap?.w} ${nrm?.w} model ${nrm?.colorModel}`);
    ok(`${L}: KHR_texture_basisu required, no webp left`, m.extensionsRequired.includes('KHR_texture_basisu') && !m.textures.some((t) => t.mime !== 'image/ktx2'));
    ok(`${L}: the eyes ${l.spec.level === 3 ? 'dropped' : 'kept'}`, m.materials.includes('eyes') === (l.spec.level !== 3));
  }
  // determinism: the same input twice, the same bytes
  const again = await buildChain(srcBytes);
  ok('deterministic: a second build gives the same bytes at every level', again.levels.every((l, k) => sha(l.bytes) === sha(levels[k].bytes)));
  // the negative control: the checker must catch a level that lost a joint, a morph name and a material, and an uncompressed map
  const bad = await io.readBinary(levels[0].bytes);
  bad.getRoot().listSkins()[0].removeJoint(bad.getRoot().listSkins()[0].listJoints()[21]);
  bad.getRoot().listMeshes().find((m) => m.getName() === 'base')!.listPrimitives()[0].listTargets()[1].setName('renamed');
  bad.getRoot().listMaterials().find((m) => m.getName() === 'eyes')!.setName('eyes_renamed');
  const tx = bad.getRoot().listTextures()[0]; tx.setImage(await png(2048, false, 9)).setMimeType('image/png');
  const caught = checkLod(src, measureDoc(bad), LOD_SPECS[0], { materials: [], meshes: [] });
  ok('the checker catches a lost joint, a renamed morph, a renamed material and an uncompressed oversize map',
    caught.some((p) => /joints differ/.test(p)) && caught.some((p) => /lost morph "jawOpen"/.test(p)) && caught.some((p) => /material "eyes" missing/.test(p))
    && caught.some((p) => /not KTX2/.test(p)) && caught.some((p) => /over the level/.test(p)), caught.join('; '));
  realLog(fail ? `SELFTEST FAIL (${fail} of ${pass + fail})` : `SELFTEST PASS (${pass} checks)`);
  process.exit(fail ? 1 : 0);
}

/** owner-picks-1208: every map of a body to KTX2 at its own size (never resized: the cap is the map's own edge), nothing else changed.
 *  lane/phone-ktx2: `face` gives the face and skin colour maps (ktx2Map faceMapOf: the `skin*` and `eyes` materials') their own encode;
 *  without it every map is encoded as before. */
export async function ktx2Only(srcBytes: Uint8Array, face?: ColorEncode): Promise<{ bytes: Uint8Array; maps: { name: string; edge: number; role: string; kb: number; face: boolean }[] }> {
  const doc = await io.readBinary(srcBytes);
  const maps: { name: string; edge: number; role: string; kb: number; face: boolean }[] = [];
  for (const tex of doc.getRoot().listTextures()) {
    const img = tex.getImage(); if (!img || tex.getMimeType() === 'image/ktx2') continue;
    const { role } = roleOf(doc, tex);
    const meta = await sharp(img).metadata(); const edge = Math.max(meta.width ?? 0, meta.height ?? 0);
    const isFace = !!face && faceMapOf(doc, tex);
    const out = await encodeMap(img, edge, role, isFace ? face : undefined);
    tex.setImage(out).setMimeType('image/ktx2');
    if (tex.getURI()) tex.setURI(tex.getURI().replace(/\.(png|jpe?g|webp)$/i, '.ktx2'));
    maps.push({ name: tex.getName(), edge, role, kb: kb(out.byteLength), face: isFace });
  }
  if (maps.length) doc.createExtension(KHRTextureBasisu).setRequired(true);
  for (const e of doc.getRoot().listExtensionsUsed()) if (e.extensionName === 'EXT_texture_webp' && !doc.getRoot().listTextures().some((t) => t.getMimeType() === 'image/webp')) e.dispose();
  return { bytes: await io.writeBinary(doc), maps };
}

const arg = process.argv[2];
if (arg === '--selftest') await selftest();
else if (arg === '--phone-ktx2') {
  // lane/phone-ktx2 (owner card v32): `--face=<encode>` (ktx2Map parseColorEncode: uastc | uastc-rdo:<q> | etc1s:<quality>[:<level>]) for
  // the face and skin colour maps, PHONE_KTX2_FACE by default; `--face=none` encodes them as every other colour map (owner-picks-1208's
  // build); `--out=<dir>` writes the files there instead of beside the kit files (to compare candidates before one ships).
  const opt = (k: string) => process.argv.slice(3).find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
  const faceArg = opt('face') ?? PHONE_KTX2_FACE;
  const face = faceArg === 'none' ? undefined : parseColorEncode(faceArg);
  const outDir = opt('out');
  if (outDir) fs.mkdirSync(outDir, { recursive: true });
  for (const url of ['/models/candidates/fel-kit-male.glb', '/models/candidates/fel-kit-female.glb']) {
    const f = path.join(PUBLIC, url); const t0 = Date.now();
    const { bytes, maps } = await ktx2Only(new Uint8Array(fs.readFileSync(f)), face);
    const out = outDir ? path.join(outDir, path.basename(f).replace(/\.glb$/, '.mobile-ktx2.glb')) : f.replace(/\.glb$/, '.mobile-ktx2.glb');
    fs.writeFileSync(out, bytes);
    for (const m of maps) console.log(`  ${m.name.padEnd(36)} ${m.edge}² ${m.role.padEnd(6)} ${m.face ? `face ${faceArg}` : ''} ${m.kb} KB`);
    console.log(`ok   ${outDir ? out : path.relative(PUBLIC, out)}: ${maps.length} maps KTX2 at full size (face and skin: ${faceArg}), ${kb(bytes.byteLength)} KB (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
  }
  process.exit(0);
}
else if (arg === '--shipped') {
  const bodies = shippedBodies(); const records: Record<string, unknown> = {}; let bad = 0;
  for (const url of bodies) { const f = path.join(PUBLIC, url); const { ok, record } = await buildFile(f, path.dirname(f)); if (ok) records[url] = record; else bad++; }
  const manifest = { note: 'Written by scripts/art/lod-build.mts --shipped; read by lib/babylon/core/autoLod.ts and checked by scripts/art-lod-tests.ts. Do not edit by hand.',
    levels: LOD_SPECS, bodies: records };
  fs.writeFileSync(MANIFEST, JSON.stringify(manifest, null, 2) + '\n');
  console.log(`${Object.keys(records).length} bodies, ${bad} failed; wrote ${path.relative(APP, MANIFEST)}`);
  process.exit(bad ? 1 : 0);
} else if (arg === '--finished') {
  // lane/cast-one: the finished characters' far copies; every other body's record is kept as it is
  const manifest = JSON.parse(fs.readFileSync(MANIFEST, 'utf8')) as { levels: unknown; bodies: Record<string, unknown> }; let bad = 0;
  manifest.levels = LOD_SPECS;   // only `body_under` was added to the levels, a part no other body has, so the records that are kept still hold
  for (const url of finishedBodies()) { const f = path.join(PUBLIC, url); const { ok, record } = await buildFile(f, path.dirname(f)); if (ok) manifest.bodies[url] = record; else bad++; }
  fs.writeFileSync(MANIFEST, JSON.stringify(manifest, null, 2) + '\n'); process.exit(bad ? 1 : 0);
} else if (arg && !arg.startsWith('--')) {
  const outDir = process.argv[3] ? path.resolve(process.argv[3]) : path.dirname(path.resolve(arg));
  fs.mkdirSync(outDir, { recursive: true });
  const { ok } = await buildFile(path.resolve(arg), outDir);
  process.exit(ok ? 0 : 1);
} else {
  console.error('usage: lod-build.mts <in.glb> [<outDir>] | --shipped | --finished | --selftest'); process.exit(2);
}
