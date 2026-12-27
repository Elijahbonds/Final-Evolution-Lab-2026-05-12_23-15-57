// lane/motion-bar: THE TAKE AS IT IS. A piece of one of the owner's captures put straight on the game's body: no smoothing, no bridged arms, no
// held feet, no change of time, the hips travelling as they did. It is what a cut clip is compared with (dunk-compare.py, docs/DUNK-COMPARE.md).
//   npx tsx scripts/mocap/raw-take.mts <out folder> "<name>=<take>:<from>-<to>" ... [--takes <folder>, or FEL_TAKES]
// Writes <out>/raw.json (per piece: 60 frames a second, every bone's local turn, the hips' place) and <out>/body.{json,bin} (the body, for drawing). Takes are read only.
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as BABYLON from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const imp = async (rel: string) => { const m = await import(pathToFileURL(path.join(APP, rel)).href) as Record<string, unknown>; return (m.default && typeof m.default === 'object' ? { ...(m.default as object), ...m } : m) as Record<string, any>; };   // eslint-disable-line
const { FreeCamera, NullEngine, Quaternion, Scene, SceneLoader, Vector3, VertexBuffer } = ((BABYLON as unknown as { default?: typeof BABYLON }).default ?? BABYLON) as typeof BABYLON;
const A = process.argv.slice(2), ti = A.indexOf('--takes'), TAKES = ti >= 0 ? A.splice(ti, 2)[1] : process.env.FEL_TAKES ?? '/home/user/fel-unity/assets/mocap_bvh', [OUT, ...PIECES] = A;
const B = await imp('lib/babylon/anim/bvh.ts'), { buildCaptureClip, CAPTURE_PARENT } = await imp('lib/babylon/anim/captureClip.ts'), { gateContainerRig } = await imp('lib/babylon/anim/rigNormalize.ts');
const BONES = Object.keys(CAPTURE_PARENT), LIMB: [string, string][] = ['Left', 'Right'].flatMap((s) => [[`${s}Arm`, `${s}ForeArm`], [`${s}ForeArm`, `${s}Hand`], [`${s}UpLeg`, `${s}Leg`], [`${s}Leg`, `${s}Foot`]] as [string, string][]);
const scene = new Scene(new NullEngine()); new FreeCamera('c', new Vector3(0, 1, -3), scene);
const FILE = 'public/models/fel-hero.glb', SHOW = /^(Body|Hair_buzz|Kit_shoes_shoes_evo|Kit_shorts_shorts_court|Kit_tops_top_bonds|eyes)/;
const c = await SceneLoader.LoadAssetContainerAsync('', 'data:model/gltf-binary;base64,' + readFileSync(path.join(APP, FILE)).toString('base64'), scene, undefined, '.glb');
gateContainerRig(c, FILE); c.addAllToScene(); for (const g of c.animationGroups) g.stop();
const sk = c.skeletons[0], node = new Map(sk.bones.map((b) => [b.name.replace(/^mixamorig:?/, ''), b.getTransformNode()!])), nodes = BONES.map((b) => node.get(b)!);
const settle = () => { for (const r of c.rootNodes) { r.computeWorldMatrix(true); for (const d of r.getDescendants(false)) (d as BABYLON.TransformNode).computeWorldMatrix?.(true); } for (const x of c.skeletons) x.prepare(true); };
const bind = nodes.map((n) => [(n.rotationQuaternion ?? Quaternion.FromEulerVector(n.rotation)).clone(), n.position.clone()] as const);
settle();
// the body, once: its skin at rest in the world and which bones carry it; dunk-compare.py moves it
const chunks: Buffer[] = [], mesh: object[] = [];
for (const m of c.meshes.filter((m) => m.getTotalVertices() > 0 && m.isEnabled() && (SHOW.test(m.name) || SHOW.test(m.parent?.name ?? '')))) {
  const p = m.getVerticesData(VertexBuffer.PositionKind)!, w = m.getVerticesData(VertexBuffer.MatricesWeightsKind)!, j = m.getVerticesData(VertexBuffer.MatricesIndicesKind)!, ix = Uint32Array.from(m.getIndices()!), mats = m.skeleton!.getTransformMatrices(m), wm = m.getWorldMatrix(), out = new Float32Array(p.length), J = new Float32Array(j.length);
  for (let i = 0; i < p.length / 3; i++) { let x = 0, y = 0, z = 0; for (let e = 0; e < 4; e++) { const k = w[i * 4 + e], o = j[i * 4 + e] * 16; J[i * 4 + e] = BONES.indexOf(m.skeleton!.bones[j[i * 4 + e]].name.replace(/^mixamorig:?/, '')); if (!k) continue; const a = p[i * 3], b = p[i * 3 + 1], d = p[i * 3 + 2]; x += k * (a * mats[o] + b * mats[o + 4] + d * mats[o + 8] + mats[o + 12]); y += k * (a * mats[o + 1] + b * mats[o + 5] + d * mats[o + 9] + mats[o + 13]); z += k * (a * mats[o + 2] + b * mats[o + 6] + d * mats[o + 10] + mats[o + 14]); } const v = Vector3.TransformCoordinates(new Vector3(x, y, z), wm); out[i * 3] = v.x; out[i * 3 + 1] = v.y; out[i * 3 + 2] = v.z; }
  chunks.push(Buffer.from(ix.buffer), Buffer.from(out.buffer), Buffer.from(Float32Array.from(w).buffer), Buffer.from(J.buffer)); mesh.push({ name: m.name, verts: p.length / 3, tris: ix.length / 3 });
}
const wq = (n: BABYLON.TransformNode) => { const q = n.absoluteRotationQuaternion; return [q.x, q.y, q.z, q.w]; };
writeFileSync(path.join(OUT, 'body.bin'), Buffer.concat(chunks)); writeFileSync(path.join(OUT, 'body.json'), JSON.stringify({ mesh, bones: BONES, parent: BONES.map((b) => BONES.indexOf(CAPTURE_PARENT[b] ?? '')), restP: nodes.map((n) => n.getAbsolutePosition().asArray()), restQ: nodes.map(wq), localP: bind.map(([, p]) => p.asArray()), localQ: bind.map(([q]) => q.asArray()) }));
const raw: Record<string, object> = {};
for (const piece of PIECES) {
  const [, name, take, a, b] = /^([^=]+)=([^:]+):([\d.]+)-([\d.]+)$/.exec(piece)!, bvh = B.parseBvh(readFileSync(path.join(TAKES, take + '.bvh'), 'utf8')), ix = BONES.map((n) => B.jointIndex(bvh, n)) as number[], fps = 1 / bvh.frameTime;
  const rest0: number[][] = []; bvh.joints.forEach((j: { parent: number; offset: number[] }, i: number) => { const p = j.parent < 0 ? [0, 0, 0] : rest0[j.parent]; rest0[i] = j.parent < 0 ? [0, 0, 0] : p.map((x, k) => x + j.offset[k]); });
  const at = (n: string) => rest0[B.jointIndex(bvh, n)], len = (p: string, q: string) => Math.hypot(...at(p).map((x, k) => x - at(q)[k])), scale = 0.844 / (len('LeftUpLeg', 'LeftLeg') + len('LeftLeg', 'LeftFoot'));
  const rest = Object.fromEntries(LIMB.map(([p, q]) => { const l = len(p, q); return [p, at(q).map((x, k) => (x - at(p)[k]) / l)]; }));
  const f0 = Math.max(0, Math.round(+a * fps)), f1 = Math.min(bvh.frames.length - 1, Math.round(+b * fps)), K = []; for (let f = f0; f <= f1; f++) K.push(B.forwardKinematics(bvh, f));
  const toes: number[] = bvh.frames.map((_: unknown, f: number) => f).filter((f: number) => f % 3 === 0).map((f: number) => { const k = B.forwardKinematics(bvh, f); return Math.min(k.pos[ix[17]][1], k.pos[ix[21]][1]) * scale; }).sort((x: number, y: number) => x - y), floor = toes[Math.floor(toes.length * 0.1)];
  const g = buildCaptureClip(scene, sk, 'raw_' + name, { fps, bones: BONES, set: 0, floor: '-'.repeat(K.length), rest, q: K.map((k) => ix.flatMap((i) => (k.rot[i] as number[]).map((x) => x * 1000))) }) as BABYLON.AnimationGroup;
  const sec = (K.length - 1) / fps, n = Math.round(sec * 60) + 1, q: number[][][] = [], hips: number[][] = [];
  for (let f = 0; f < n; f++) {
    const t = Math.min(sec, f / 60); nodes.forEach((x, i) => { x.rotationQuaternion = bind[i][0].clone(); });
    for (const ta of g.targetedAnimations) if (ta.animation.targetProperty === 'rotationQuaternion') (ta.target as BABYLON.TransformNode).rotationQuaternion = (ta.animation.evaluate(t * ta.animation.framePerSecond) as BABYLON.Quaternion).clone();
    q.push(nodes.map((x) => x.rotationQuaternion!.asArray().map((v) => +v.toFixed(5)))); const u = t * fps, i = Math.min(K.length - 2, Math.floor(u)), w = u - i; hips.push([0, 1, 2].map((k) => +((K[i].pos[ix[0]][k] * (1 - w) + K[i + 1].pos[ix[0]][k] * w) * scale - (k === 1 ? floor - 0.022 : 0)).toFixed(4)));
  }
  raw[name] = { take, from: +a, to: +b, takeFps: +fps.toFixed(2), q, hips }; g.dispose(); console.log(name, take, `${a}-${b} s`, n, 'frames; the take has', fps.toFixed(1), 'a second');
}
writeFileSync(path.join(OUT, 'raw.json'), JSON.stringify(raw)); process.exit(0);
