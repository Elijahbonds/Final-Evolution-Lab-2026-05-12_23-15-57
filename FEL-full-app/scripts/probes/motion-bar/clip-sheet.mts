// lane/motion-bar (2026-12-24): SEE A CLIP ON THE REAL BODY WITHOUT A BROWSER. Loads a player body in Babylon's NullEngine, builds the
// authored clips a mode's body has, plays one at a time and writes the skinned vertices per sampled frame; raster.py draws them as a strip.
// It is for iterating on a clip in seconds: the game's own layers (posture, foot planting, hand reach) are NOT applied, so a verdict on the
// game is the 1v1 rig's (../hoops-gap/drive.mjs), never this.
//   npx tsx scripts/probes/motion-bar/clip-sheet.mts <today|hero> <out.bin> "<clip>[@t0-t1][:n]" ...      (default: the whole clip, 12 frames)
//   "scan:<prefix,prefix>" as the only clip: no picture; every clip of the mode with those prefixes put through scripts/mocap/clip-checks.mts, worst first
//   env COMPARE='{"knob":1}' (every clip twice: as FEEL has it, then with these knobs too, one row each)  MODE=onevone  FEEL='{"knob":1}'  JOINTS=1 (also write every joint's place and turn per frame at 60 fps, <out>.joints.json)
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as BABYLON from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { pathToFileURL } from 'node:url';
const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const imp = async (rel: string) => { const m = await import(pathToFileURL(path.join(APP, rel)).href) as Record<string, unknown>; return (m.default && typeof m.default === 'object' ? { ...(m.default as object), ...m } : m) as Record<string, any>; };   // eslint-disable-line @typescript-eslint/no-explicit-any
const { FreeCamera, NullEngine, Quaternion, Scene, Vector3, SceneLoader, VertexBuffer } = ((BABYLON as unknown as { default?: typeof BABYLON }).default ?? BABYLON) as typeof BABYLON;
const [bodyArg, OUT, ...SPECS] = process.argv.slice(2);
const BODY: Record<string, { file: string; show: RegExp }> = {
  today: { file: 'public/models/fel-hero.glb', show: /^(Body|Hair_buzz|Kit_shoes_shoes_evo|Kit_shorts_shorts_court|Kit_tops_top_bonds|eyes)/ },
  hero: { file: 'public/models/players/hero-one/hero-one.glb', show: /./ },
};
const feelMod = await imp('lib/feel-panel/feel.ts');
if (process.env.FEEL) { feelMod.setFeelUser(true); feelMod.setFeelSession(null); for (const [k, v] of Object.entries(JSON.parse(process.env.FEEL))) if (feelMod.setFeelOverride(k, Number(v)) === null) throw new Error('no such knob: ' + k); }
const { registerAuthoredClips, buildAuthoredClip } = await imp('lib/babylon/anim/authored/index.ts');
const { CharacterAnimator } = await imp('lib/babylon/anim/CharacterAnimator.ts');
const { installOpponentMotion, variantFor, HERO_CAPTURE } = await imp('lib/babylon/anim/opponentMotion.ts');
const clean = await imp('lib/babylon/anim/cleanClips.ts');
for (const f of ['shoulder', 'arms', 'core', 'hoops', 'dunk', 'combat', 'freerun', 'board', 'football', 'tennis', 'volleyball', 'golf', 'baseball', 'soccer', 'party']) { const p = path.join(process.env.CLEAN_FROM ?? path.join(APP, `public${clean.CLEAN_DIR}`), `./${f}.json`); clean.setCleanPack(f, existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : null); }
for (const f of existsSync(path.join(process.env.CLEAN_FROM ?? path.join(APP, `public${clean.CLEAN_DIR}`), `./exercise`)) ? readdirSync(path.join(process.env.CLEAN_FROM ?? path.join(APP, `public${clean.CLEAN_DIR}`), `./exercise`)) : []) if (f !== 'index.json') clean.setCleanPack(`exercise/${f.slice(0, -5)}`, JSON.parse(readFileSync(path.join(process.env.CLEAN_FROM ?? path.join(APP, `public${clean.CLEAN_DIR}`), `./exercise/${f}`), 'utf8')));
const { gateContainerRig } = await imp('lib/babylon/anim/rigNormalize.ts');
await (await imp('lib/babylon/anim/ownMoves.ts')).readyOwnMoves(true);
const { MoveVersions } = await imp('lib/babylon/anim/moveVersions.ts');
const b = BODY[bodyArg]; if (!b) throw new Error('body: today | hero');
const engine = new NullEngine(); const scene = new Scene(engine); new FreeCamera('c', new Vector3(0, 1, -3), scene);
scene.metadata = { felModeId: process.env.MODE ?? 'onevone' };
const c = await SceneLoader.LoadAssetContainerAsync('', 'data:model/gltf-binary;base64,' + readFileSync(path.join(APP, b.file)).toString('base64'), scene, undefined, '.glb');
gateContainerRig(c, b.file); c.addAllToScene(); for (const g of c.animationGroups) g.stop();
const sk = c.skeletons[0];
console.log('skeletons', c.skeletons.length);
const nodes = sk.bones.map((x) => x.getTransformNode()!);
const bindQ = nodes.map((n) => (n.rotationQuaternion ?? Quaternion.FromEulerVector(n.rotation)).clone()), bindP = nodes.map((n) => n.position.clone());
const scan = SPECS[0]?.startsWith('scan:') ? SPECS[0].slice(5).split(',') : null;
const names = scan ? (await import('node:fs')).readFileSync(path.join(APP, 'lib/babylon/anim/authored/index.ts'), 'utf8').match(/^ {4}\['([a-z0-9_]+)'|(?<=\], )\['([a-z0-9_]+)'/gm)!.map((x) => x.replace(/[^a-z0-9_]/g, '')).filter((n) => scan.some((p) => n.startsWith(p))) : SPECS.map((s) => s.split(/[@:]/)[0]);
const build = async (): Promise<Map<string, BABYLON.AnimationGroup>> => { const an = new CharacterAnimator(scene, []); an.refine = await clean.cleanerFor(scene, sk, (m, make) => { (an.versions ??= new MoveVersions()).add(m, make); }); registerAuthoredClips(an, scene, sk, undefined, (n: string) => (scan ? scan.some((x) => n.startsWith(x)) : names.some((x) => x === n || x.split('~')[0] === n))); for (const n of names) if (!n.includes('~')) buildAuthoredClip(an, scene, sk, n); /* (a stage that builds on demand: the exercise library) */ const got = (an as unknown as { groups: Map<string, BABYLON.AnimationGroup> }).groups;
  // THE CLIP THAT PLAYS: a body in a game mode carries the older captures too, and a request for a clip plays its capture (opponentMotion.ts)
  installOpponentMotion(an, scene, sk, undefined, (n: string) => HERO_CAPTURE(n) && (!scan || scan.some((x) => n.startsWith(x))));
  if (!scan) for (const n of names) { const v = variantFor(n, an.clipNames); if (v !== n) { console.log(`${n} plays ${v}`); got.set(n, got.get(v)!); } }
  for (const n of names) if (n.includes('~')) { const v = [...(an.versions?.all() ?? [])].find(([k]) => k === n || k === `${variantFor(n.split('~')[0], an.clipNames)}~${n.split('~')[1]}`)?.[1] ?? got.get(variantFor(n.split('~')[0], an.clipNames)); if (v) got.set(n, v); }   // a second version of a move (moveVersions.ts), beside the move itself where a set has none
  return got; };
const sets: { tag: string; groups: Map<string, BABYLON.AnimationGroup> }[] = [{ tag: '', groups: await build() }];
if (process.env.COMPARE) { feelMod.setFeelUser(true); feelMod.setFeelSession(null); for (const [k, v] of Object.entries(JSON.parse(process.env.COMPARE))) if (feelMod.setFeelOverride(k, Number(v)) === null) throw new Error('no such knob: ' + k); sets[0].tag = 'now '; if (process.env.ONLYNEW) sets.pop(); sets.push({ tag: 'new ', groups: await build() }); }
if (scan) {
  const { clipChecks } = await imp('scripts/mocap/clip-checks.mts'); const rows: [string, Record<string, number>, string][] = [];
  const P0 = (g: BABYLON.AnimationGroup, t: number) => { nodes.forEach((n, i) => { n.rotationQuaternion = bindQ[i].clone(); n.position.copyFrom(bindP[i]); }); for (const ta of g.targetedAnimations) (ta.target as unknown as Record<string, unknown>)[ta.animation.targetProperty] = (ta.animation.evaluate(t * ta.animation.framePerSecond) as { clone(): unknown }).clone(); for (const r of c.rootNodes) { r.computeWorldMatrix(true); for (const d of r.getDescendants(false)) (d as BABYLON.TransformNode).computeWorldMatrix?.(true); } };
  for (const [n, g] of sets[0].groups) {
    if (!g.targetedAnimations.length) continue; const dur = (g.to - g.from) / g.targetedAnimations[0].animation.framePerSecond, p: number[][][] = [], q: number[][][] = [];
    for (let f = 0; f <= Math.round(dur * 60); f++) { P0(g, Math.min(dur, f / 60)); p.push(nodes.map((x) => { const v = x.getAbsolutePosition(); return [v.x, v.y, v.z]; })); q.push(nodes.map((x) => { const r = x.rotationQuaternion!; return [r.x, r.y, r.z, r.w]; })); }
    const notes = { pops: [] as string[], tightest: '', fastest: '' }; rows.push([`${n} (${dur.toFixed(2)} s)`, clipChecks({ fps: 60, names: nodes.map((x) => x.name), p, q }, false, '', notes), notes.pops.slice(0, 4).join(', ')]);
  }
  rows.sort((a, b) => b[1].pops - a[1].pops || b[1].underCm - a[1].underCm); console.log(`${rows.length} clips: with a hard pop ${rows.filter((r) => r[1].pops).length}, a foot over 2 cm under the floor ${rows.filter((r) => r[1].underCm > 2).length}, a knee the wrong way ${rows.filter((r) => r[1].backDeg > 5).length}`);
  for (const [n, k, w] of rows) if (k.pops || k.underCm > 2 || k.backDeg > 5) console.log(`${n.padEnd(40)} pops ${k.pops} (severe ${k.severe})  under ${k.underCm} cm  slide ${k.slideCm}  knee ${k.backDeg}  top ${k.topDegS}/s  ${w}`);
  writeFileSync(OUT, JSON.stringify(rows)); process.exit(0);
}
const meshes = c.meshes.filter((m) => m.getTotalVertices() > 0 && (b.show.test(m.name) || b.show.test(m.parent?.name ?? '')) && m.isEnabled());
if (!meshes.length) { console.error('no meshes shown; the body has: ' + c.meshes.map((m) => m.name + ':' + m.getTotalVertices() + ':' + m.isEnabled()).join(' ')); process.exit(1); }
const parts = meshes.map((m) => ({ m, idx: Uint32Array.from(m.getIndices()!), pos: Float32Array.from(m.getVerticesData(VertexBuffer.PositionKind)!), w: m.getVerticesData(VertexBuffer.MatricesWeightsKind), j: m.getVerticesData(VertexBuffer.MatricesIndicesKind) }));
const chunks: Buffer[] = []; const meta: { mesh: { name: string; verts: number; tris: number }[]; frames: { clip: string; t: number }[] } = { mesh: parts.map((p) => ({ name: p.m.name, verts: p.pos.length / 3, tris: p.idx.length / 3 })), frames: [] };
for (const p of parts) chunks.push(Buffer.from(p.idx.buffer));
const joints: Record<string, { fps: number; names: string[]; p: number[][][]; q: number[][][] }> = {};
const poseAt = (g: BABYLON.AnimationGroup, t: number) => {
  nodes.forEach((n, i) => { n.rotationQuaternion = bindQ[i].clone(); n.position.copyFrom(bindP[i]); });
  for (const ta of g.targetedAnimations) { const v = ta.animation.evaluate(t * ta.animation.framePerSecond); const k = ta.animation.targetProperty; (ta.target as unknown as Record<string, unknown>)[k] = (v as { clone(): unknown }).clone(); }
  for (const r of c.rootNodes) { r.computeWorldMatrix(true); for (const d of r.getDescendants(false)) (d as BABYLON.TransformNode).computeWorldMatrix?.(true); }
  for (const x of c.skeletons) x.prepare(true);
};
for (const { tag, groups } of sets) for (const s of SPECS) {
  const m = /^([^@:]+)(?:@([\d.]+)-([\d.]+))?(?::(\d+))?$/.exec(s)!; const g = groups.get(m[1]);
  if (!g) { console.error('no clip ' + m[1]); process.exitCode = 1; continue; }
  const dur = (g.to - g.from) / g.targetedAnimations[0].animation.framePerSecond; const t0 = m[2] ? +m[2] : 0, t1 = m[3] ? +m[3] : dur, n = m[4] ? +m[4] : 12;
  console.log(tag + m[1], 'dur', dur.toFixed(3), 'targets', g.targetedAnimations.length);
  for (let k = 0; k < n; k++) {
    const t = n < 2 ? t0 : t0 + (t1 - t0) * k / (n - 1); poseAt(g, t); meta.frames.push({ clip: tag + m[1], t });
    for (const p of parts) {
      const mats = p.m.skeleton!.getTransformMatrices(p.m); const out = new Float32Array(p.pos.length); const wm = p.m.getWorldMatrix().m;
      for (let i = 0; i < p.pos.length / 3; i++) {
        let x = 0, y = 0, z = 0; const a = p.pos[i * 3], bb = p.pos[i * 3 + 1], cc = p.pos[i * 3 + 2];
        for (let e = 0; e < 4; e++) { const w = p.w![i * 4 + e]; if (!w) continue; const o = p.j![i * 4 + e] * 16; x += w * (a * mats[o] + bb * mats[o + 4] + cc * mats[o + 8] + mats[o + 12]); y += w * (a * mats[o + 1] + bb * mats[o + 5] + cc * mats[o + 9] + mats[o + 13]); z += w * (a * mats[o + 2] + bb * mats[o + 6] + cc * mats[o + 10] + mats[o + 14]); }
        out[i * 3] = x * wm[0] + y * wm[4] + z * wm[8] + wm[12]; out[i * 3 + 1] = x * wm[1] + y * wm[5] + z * wm[9] + wm[13]; out[i * 3 + 2] = x * wm[2] + y * wm[6] + z * wm[10] + wm[14];
      }
      chunks.push(Buffer.from(out.buffer));
    }
  }
  if (process.env.JOINTS) {
    const N = Math.round(dur * 60) + 1; const P: number[][][] = [], Q: number[][][] = [];
    for (let f = 0; f < N; f++) { poseAt(g, Math.min(dur, f / 60)); P.push(nodes.map((n2) => { const v = n2.getAbsolutePosition(); return [v.x, v.y, v.z]; })); Q.push(nodes.map((n2) => { const q = n2.rotationQuaternion!; return [q.x, q.y, q.z, q.w]; })); }
    joints[tag + m[1]] = { fps: 60, names: nodes.map((n2) => n2.name), p: P, q: Q };
  }
}
writeFileSync(OUT, Buffer.concat(chunks)); writeFileSync(OUT + '.json', JSON.stringify(meta));
if (process.env.JOINTS) writeFileSync(OUT + '.joints.json', JSON.stringify(joints));
process.exit(process.exitCode ?? 0);
