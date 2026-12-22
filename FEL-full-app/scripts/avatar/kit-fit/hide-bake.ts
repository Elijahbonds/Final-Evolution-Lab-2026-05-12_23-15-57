// hide-bake — the body mask baked into the body files (lane/perf-carry, 2026-12-17; docs/KIT-FIT-PLAN.md §9.5).
//
// For each body file: the REAL spawn's kit and mask code, headless (NullEngine), with the garment sets the game applies to that file
// (kitGarmentSet, at the shipped knobs). Every garment the file carries is worn in turn (a short once under each top: the waistband
// fit moves it), the body plays its spawn loop (idle_stand) one frame, and maskBodyNow fits it exactly as a spawn's first frame
// does. Then each slot's mask is computed again ALONE on the very surfaces the fitting measured, and their union must equal the
// fitting's own mask bit for bit, or nothing is written. Each item's bits go into the Body node's glTF extras (`felHide`, with a
// print of the garment and of the body the bits are for: bodyHideBake.ts checks both before it trusts them).
//
// ONLY THE JSON CHUNK CHANGES. The BIN chunk is copied byte for byte; the JSON is the file's own text with one key added to one
// node. The record (lib/babylon/config/kitHide.json) keeps, per file, the sha256 of the BIN chunk, of the JSON as it was, and of
// the file as written, and scripts/kit-hide-tests.ts proves from it that removing `felHide` gives back the original JSON text.
// The bake is idempotent: an already-baked file is measured from its own pre-bake JSON (felHide removed) and re-written.
//
//   npx tsx scripts/avatar/kit-fit/hide-bake.ts [--check] [public/models/…glb …]   (default: KIT_HIDE_FILES)
//   --check: measure and compare against what each file carries; write nothing (exit 1 on a difference).
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { ArcRotateCamera, NullEngine, Scene, SceneLoader, Vector3 } from '@babylonjs/core';
import type { AbstractMesh, Mesh, TransformNode } from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { applyKit, kitOf, type KitSlot } from '../../../lib/babylon/core/kit';
import { computeBodyMask, isBodyMesh, maskBodySteps, maskSlotOf, skinnedWorld, type MaskSurface } from '../../../lib/babylon/core/bodyMask';
import { applyGarmentSet, garmentSetKnobs, garmentSetsFor, parseGarmentSet } from '../../../lib/babylon/core/kitGarmentSet';
import { bodyPrint, FEL_HIDE_POSE, FEL_HIDE_VERSION, garmentPrint, hideKey, packBits, type FelHideData } from '../../../lib/babylon/core/bodyHideBake';
import { CharacterAnimator } from '../../../lib/babylon/anim/CharacterAnimator';
import { registerAuthoredClips } from '../../../lib/babylon/anim/authored';
import { neverBindPose, sanitizeImportedGroups } from '../../../lib/babylon/anim/importSanitizer';
import { gateContainerRig } from '../../../lib/babylon/anim/rigNormalize';
import { bodyNode, kitHideFiles, preBakeJson, withFelHideText } from './hideFiles';
export { kitHideFiles, preBakeJson };

const ROOT = resolve(__dirname, '../../..');
const sha = (b: Uint8Array | string) => createHash('sha256').update(b).digest('hex');

interface Split { head: Buffer; jsonText: string; binChunk: Buffer }
function split(b: Buffer): Split {
  if (b.readUInt32LE(0) !== 0x46546c67) throw new Error('not a GLB');
  const jl = b.readUInt32LE(12);
  const jsonText = b.subarray(20, 20 + jl).toString('utf8').replace(/ +$/, '');
  return { head: b.subarray(0, 12), jsonText, binChunk: b.subarray(20 + jl) };
}
const withFelHide = (preText: string, data: FelHideData): string => withFelHideText(preText, data);
function assemble(head: Buffer, jsonText: string, binChunk: Buffer): Buffer {
  let js = Buffer.from(jsonText, 'utf8');
  if (js.length % 4) js = Buffer.concat([js, Buffer.alloc(4 - (js.length % 4), 0x20)]);
  const jh = Buffer.alloc(8); jh.writeUInt32LE(js.length, 0); jh.writeUInt32LE(0x4e4f534a, 4);
  const h = Buffer.from(head); h.writeUInt32LE(12 + 8 + js.length + binChunk.length, 8);
  return Buffer.concat([h, jh, js, binChunk]);
}

/** Measure one file: every item's bits through the real fitting. */
export async function measureFile(file: string, fileBytes: Buffer, log: (s: string) => void = () => undefined): Promise<FelHideData> {
  const engine = new NullEngine(); const scene = new Scene(engine);
  scene.activeCamera = new ArcRotateCamera('c', -Math.PI / 2, 1.2, 3.2, new Vector3(0, 1, 0), scene);
  scene.metadata = { felTier: /\.mobile/.test(file) ? 'mobile' : 'desktop', felModeId: 'onevone' };
  (engine as unknown as { getDeltaTime: () => number }).getDeltaTime = () => 1000 / 60; scene.useConstantAnimationDeltaTime = true;
  const url = '/' + file.replace(/^public\//, '');
  const c = await SceneLoader.LoadAssetContainerAsync('', `data:model/gltf-binary;base64,${fileBytes.toString('base64')}`, scene, undefined, '.glb');
  gateContainerRig(c, url);
  for (const u of garmentSetsFor(url, garmentSetKnobs())) applyGarmentSet(c, parseGarmentSet(new Uint8Array(readFileSync(resolve(ROOT, 'public' + u))).buffer));
  const items: Record<KitSlot, string[]> = { tops: [], shorts: [], shoes: [] };
  for (const m of c.meshes) { const k = kitOf(m.name); if (k && !items[k.slot].includes(k.itemId)) items[k.slot].push(k.itemId); }
  for (const s of Object.keys(items) as KitSlot[]) if (!items[s].length) throw new Error(`${file}: no ${s}`);
  const combos: Record<KitSlot, string>[] = [];
  let k = 0;
  for (const t of items.tops) for (const s of items.shorts) combos.push({ tops: t, shorts: s, shoes: items.shoes[k++ % items.shoes.length] });
  while (k < items.shoes.length) combos.push({ tops: items.tops[0], shorts: items.shorts[0], shoes: items.shoes[k++] });
  const out: FelHideData = { v: FEL_HIDE_VERSION, pose: FEL_HIDE_POSE, verts: 0, body: '', items: {} };
  let n = 0;
  for (const w of combos) {
    const inst = c.instantiateModelsToScene((x) => `${x}_c${n++}`, false, { doNotInstantiate: true });
    for (const g of inst.animationGroups) g.stop();
    sanitizeImportedGroups(inst.animationGroups);
    const root = inst.rootNodes[0] as TransformNode, sk = inst.skeletons[0];
    const meshes = root.getChildMeshes();
    const animator = new CharacterAnimator(scene, inst.animationGroups);
    registerAuthoredClips(animator, scene, sk, null);
    neverBindPose(animator, 'idle_stand');
    applyKit(meshes, w, 'onevone');
    const body = meshes.find((m) => isBodyMesh(m.name)) as Mesh;
    if (!body) throw new Error(`${file}: no body`);
    // the prints, as applyKit's baked step reads them (before any fitting)
    const prints: Partial<Record<KitSlot, string>> = {};
    for (const s of Object.keys(w) as KitSlot[]) {
      const parts = meshes.filter((m) => m.isVisible && kitOf(m.name)?.slot === s);
      if (new Set(parts.map((m) => kitOf(m.name)!.itemId)).size !== 1) throw new Error(`${file}: ${s} shows ${parts.map((m) => m.name)}`);
      prints[s] = garmentPrint(parts) ?? undefined;
    }
    animator.play('idle_stand', { loop: true });   // CharacterLibrary.spawn's baseLoop
    scene.render();                                 // the spawn's first frame; its fitting runs after it
    // the fitting, stepped: after its second step the garments hold exactly the shapes its mask measures (waistband fit and
    // edge flare done, nothing tightened or layered yet), so each slot ALONE is measured on those very surfaces
    const it = maskBodySteps(body, meshes);
    it.next(); it.next();
    // in the fitting's own order (bodyMask.withSiblings: the list applyKit was given, then the body's other siblings, such as a
    // sole split off at applyKit): computeBodyMask breaks an exact tie by surface order, and a split sole shares its cut with the shoe
    const all = [...meshes]; for (const m of (body.parent as TransformNode).getChildMeshes(true)) if (!all.includes(m)) all.push(m);
    const bySlot = new Map<string, MaskSurface[]>();
    for (const m of all) {
      const slot = maskSlotOf(m.name); if (!slot || !m.isVisible || m.isDisposed() || !(m as Mesh).skeleton) continue;
      const s = skinnedWorld(m as Mesh, slot === 'shoes' ? undefined : (m as { __felFlare0?: Float32Array }).__felFlare0); const ind = (m as Mesh).getIndices(); if (!s || !ind) continue;
      (bySlot.get(slot) ?? bySlot.set(slot, []).get(slot)!).push({ P: s.P, N: s.N, ind });
    }
    const bs = skinnedWorld(body)!;
    for (;;) { if (it.next().done) break; }
    const md = body.metadata as { felBodyIndices0: number[]; felBodyMask: { hidden: Uint8Array } };
    const mi = body.getVerticesData('matricesIndices')!, mw = body.getVerticesData('matricesWeights')!, bones = body.skeleton!.bones;
    const bbw = (v: number, re: RegExp) => { let x = 0; for (let q = 0; q < 4; q++) if (mw[v * 4 + q] > 0 && re.test(bones[mi[v * 4 + q]]?.name ?? '')) x += mw[v * 4 + q]; return x; };
    const nv = bs.P.length / 3, union = new Uint8Array(nv);
    for (const s of Object.keys(w) as KitSlot[]) {
      const res = computeBodyMask({ bodyP: bs.P, bodyN: bs.N, bodyInd: md.felBodyIndices0, bodyBoneWeight: bbw, slots: [{ slot: s, surfaces: bySlot.get(s) ?? [] }] });
      for (let v = 0; v < nv; v++) if (res.hidden[v]) union[v] = 1;
      const key = hideKey(s, w[s], w.tops);
      const rec = { g: prints[s]!, h: packBits(res.hidden) };
      const prev = out.items[key];
      if (prev && (prev.g !== rec.g || prev.h !== rec.h)) throw new Error(`${file}: ${key} measured two ways (${prev.g} / ${rec.g})`);
      out.items[key] = rec;
    }
    const diff: number[] = []; for (let v = 0; v < nv; v++) if (union[v] !== md.felBodyMask.hidden[v]) diff.push(v);
    if (diff.length) {
      const together = computeBodyMask({ bodyP: bs.P, bodyN: bs.N, bodyInd: md.felBodyIndices0, bodyBoneWeight: bbw, slots: [...bySlot].map(([slot, surfaces]) => ({ slot, surfaces })) }).hidden;
      let tg = 0; for (let v = 0; v < nv; v++) if (together[v] !== md.felBodyMask.hidden[v]) tg++;
      process.stderr.write(`DIAG ${diff.length} differ (union 1/fit 0: ${diff.filter((v) => union[v]).length}); all-slots-together vs fit: ${tg} differ; slots ${[...bySlot.keys()]}; first ${diff.slice(0, 8)}\n`);
    }
    for (let v = 0; v < nv; v++) if (union[v] !== md.felBodyMask.hidden[v]) throw new Error(`${file}: the slots alone are not the fitting's mask at vertex ${v} (${JSON.stringify(w)})`);
    const bp = bodyPrint(body);
    if (!bp) throw new Error(`${file}: no body print`);
    if (out.body && out.body !== bp) throw new Error(`${file}: two body prints`);
    out.body = bp; out.verts = nv;
    log(`  ${JSON.stringify(w)}: hidden ${md.felBodyMask.hidden.reduce((a: number, x: number) => a + x, 0)} of ${nv}`);
    root.dispose();
  }
  c.dispose(); scene.dispose(); engine.dispose();
  return out;
}

export interface KitHideRecord { binSha: string; preJsonSha: string; postSha: string; items: number; jsonBytesAdded: number }

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const check = args.includes('--check');
  const files = args.filter((a) => !a.startsWith('--'));
  const list = files.length ? files : kitHideFiles();
  const quiet = console.warn; const info = console.info; console.warn = () => undefined; console.info = () => undefined;
  const recPath = resolve(ROOT, 'lib/babylon/config/kitHide.json');
  const record = JSON.parse(readFileSync(recPath, 'utf8')) as { note: string; pose: string; files: Record<string, KitHideRecord> };
  const lodPath = resolve(ROOT, 'lib/babylon/config/bodyLods.json');
  const lodText = readFileSync(lodPath, 'utf8');
  let lodNext = lodText;
  let bad = 0;
  for (const file of list) {
    const t0 = Date.now();
    const bytes = readFileSync(resolve(ROOT, file));
    const { head, jsonText, binChunk } = split(bytes);
    const pre = preBakeJson(jsonText);
    // the measurement runs on the file AS IT WAS (its pre-bake JSON, the same BIN): a re-bake measures what the first one did
    const preBytes = assemble(head, pre.text, binChunk);
    const data = await measureFile(file, preBytes);
    const nextText = withFelHide(pre.text, data);
    const nextBytes = assemble(head, nextText, binChunk);
    const url = '/' + file.replace(/^public\//, '');
    const line = `${file}: ${Object.keys(data.items).length} items, ${data.verts} body vertices, +${nextText.length - pre.text.length} B JSON, ${((Date.now() - t0) / 1000).toFixed(1)} s`;
    if (check) {
      const same = Buffer.compare(nextBytes, bytes) === 0;
      if (!same) bad++;
      process.stdout.write(`${same ? 'same' : 'DIFFERS'} ${line}\n`);
      continue;
    }
    const hadHide = !!(JSON.parse(jsonText).nodes[bodyNode(JSON.parse(jsonText))].extras?.felHide);
    if (!hadHide && pre.text !== jsonText) throw new Error(`${file}: its JSON text does not round-trip (a rewrite would reformat it)`);
    writeFileSync(resolve(ROOT, file), nextBytes);
    const old = sha(preBytes), now = sha(nextBytes);   // the pre-bake bytes are the original file (its JSON round-trips), so a re-bake finds its LOD record too
    record.files[url] = { binSha: sha(binChunk), preJsonSha: sha(pre.text), postSha: now, items: Object.keys(data.items).length, jsonBytesAdded: nextText.length - pre.text.length };
    // the LOD record names its source by the file's sha256; the source's geometry is byte for byte the same, so its LOD set is current
    if (old !== now && lodNext.includes(`"sha256": "${old}"`)) lodNext = lodNext.split(`"sha256": "${old}"`).join(`"sha256": "${now}"`);
    // written after every file, so a run stopped part way leaves every baked file recorded
    writeFileSync(recPath, JSON.stringify(record, null, 2) + '\n');
    if (lodNext !== lodText) writeFileSync(lodPath, lodNext);
    process.stdout.write(`baked ${line}\n`);
  }
  console.warn = quiet; console.info = info;
  if (check) { process.exit(bad ? 1 : 0); }
}

if (require.main === module) main().then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });
