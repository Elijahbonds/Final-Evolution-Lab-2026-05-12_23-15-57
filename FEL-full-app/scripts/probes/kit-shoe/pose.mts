// lane/closet-clothes: the kit's shoe as the game poses it, every corner of it over a mode's clips, with the floor check on (ui.cleanRigging).
//   FILE=/abs/fel-kit-male.mobile.glb MODE=onevone CLIPS='idle|run' OUT=/tmp/x npx tsx scripts/probes/kit-shoe/pose.mts   ->  OUT.json (clips, frames, parts, triangles) + OUT.f32 (corners, metres)
// MEND=1: with art.kitShoe on. PART=Kit_shoes_shoes_flight for the other pair.
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import * as animNs from '../../../lib/babylon/anim/CharacterAnimator.ts';
import * as authNs from '../../../lib/babylon/anim/authored/index.ts';
import * as scopeNs from '../../../lib/babylon/anim/clipScope.ts';
import * as normNs from '../../../lib/babylon/anim/rigNormalize.ts';
import * as cleanNs from '../../../lib/babylon/core/cleanRigging.ts';
import * as shoeNs from '../../../lib/babylon/core/kitShoe.ts';
import * as feelNs from '../../../lib/feel-panel/feel.ts';
const un = <T,>(m: T): T => (m as unknown as { default?: T }).default ?? m;
const need = createRequire(import.meta.url), all = need('@babylonjs/core');   // the copy the libraries below take: a Mesh is a Mesh to both
need('@babylonjs/loaders/glTF/index.js');
const { NullEngine, Scene, SceneLoader, FreeCamera, Vector3, VertexBuffer } = all, { CharacterAnimator } = un(animNs), { registerAuthoredClips } = un(authNs), { scopeForMode } = un(scopeNs), { gateContainerRig } = un(normNs), C = un(cleanNs) as any, K = un(shoeNs), F = un(feelNs);
const say = console.log; console.info = console.warn = console.error = () => undefined; console.log = () => undefined;
const file = process.env.FILE!, url = '/models/candidates/' + file.split('/').pop(), mode = process.env.MODE ?? 'onevone', want = new RegExp(process.env.CLIPS ?? '.'), N = Number(process.env.FRAMES ?? 9), part = new RegExp(process.env.PART ?? 'Kit_shoes_shoes_evo');
const scene: any = new Scene(new NullEngine()); new FreeCamera('c', new Vector3(0, 1, -3), scene); (scene.metadata ??= {}).felModeId = mode;
const c: any = await SceneLoader.LoadAssetContainerAsync('', 'data:model/gltf-binary;base64,' + readFileSync(file).toString('base64'), scene, undefined, '.glb');
gateContainerRig(c, url); c.addAllToScene(); for (const g of c.animationGroups) g.stop();
const sk = c.skeletons[0], root = c.rootNodes[0], nodes = sk.bones.map((b: any) => b.getTransformNode()), bind = nodes.map((n: any) => ({ n, p: n.position.clone(), q: n.rotationQuaternion.clone() }));
registerAuthoredClips(new CharacterAnimator(scene, c.animationGroups), scene, sk, { ...(scopeForMode(mode) ?? {}), lazy: false });
const parts = c.meshes.filter((m: any) => m.skeleton && m.getTotalVertices() > 0 && part.test(m.name)).map((m: any) => ({ m, p: m.getVerticesData(VertexBuffer.PositionKind), j: m.getVerticesData(VertexBuffer.MatricesIndicesKind), w: m.getVerticesData(VertexBuffer.MatricesWeightsKind) }));
if (process.env.MEND) { F.setFeelUser(true); F.setFeelSession(null); F.setFeelOverride('art.kitShoe', 1); const id = scene.metadata.felModeId, ok = K.mendKitShoe(parts[0].m, parts[1]?.m); say(`${id}: mended ${ok}`); if (ok) for (const q of parts) { q.p = q.m.getVerticesData(VertexBuffer.PositionKind); q.j = q.m.getVerticesData(VertexBuffer.MatricesIndicesKind); q.w = q.m.getVerticesData(VertexBuffer.MatricesWeightsKind); } }
const h = C.mountCleanRigging(scene, root, c.meshes.filter((m: any) => /^(Body|Kit_shoes)/.test(m.name)), sk, 0), out: number[] = [], rows: any[] = [], toe = (n: string): any => sk.bones.find((b: any) => b.name === n || b.name.endsWith(n)).getTransformNode();
const skin = (): void => { for (const n of nodes) n.computeWorldMatrix(true); for (const q of parts) { q.m.skeleton.prepare(true); const M = q.m.skeleton.getTransformMatrices(q.m), W = q.m.computeWorldMatrix(true).m; for (let i = 0; i < q.p.length / 3; i++) { let X = 0, Y = 0, Z = 0; const a = q.p[i * 3], b = q.p[i * 3 + 1], d = q.p[i * 3 + 2];
  for (let k = 0; k < 4; k++) { const w = q.w[i * 4 + k]; if (!w) continue; const o = q.j[i * 4 + k] * 16; X += w * (a * M[o] + b * M[o + 4] + d * M[o + 8] + M[o + 12]); Y += w * (a * M[o + 1] + b * M[o + 5] + d * M[o + 9] + M[o + 13]); Z += w * (a * M[o + 2] + b * M[o + 6] + d * M[o + 10] + M[o + 14]); }
  out.push(X * W[0] + Y * W[4] + Z * W[8] + W[12], X * W[1] + Y * W[5] + Z * W[9] + W[13], X * W[2] + Y * W[6] + Z * W[10] + W[14]); } } };
const turn = (s: string): number => { const n = toe(s), q = bind.find((b: any) => b.n === n).q; return (2 * Math.acos(Math.min(1, Math.abs(n.rotationQuaternion.x * q.x + n.rotationQuaternion.y * q.y + n.rotationQuaternion.z * q.z + n.rotationQuaternion.w * q.w))) * 180) / Math.PI; };
const joint = (): number[] => ['LeftFoot', 'LeftToeBase', 'LeftLeg', 'RightFoot', 'RightToeBase', 'RightLeg'].flatMap((s) => { const p = toe(s).getAbsolutePosition(); return [p.x, p.y, p.z]; });
skin(); rows.push({ clip: 'rest', at: 0, toe: [0, 0], joints: joint() });
for (const g of scene.animationGroups) { if (!g.targetedAnimations.length || !want.test(g.name)) continue;
  for (let i = 0; i < N; i++) { const at = g.from + ((g.to - g.from) * i) / (N - 1); for (const { n, p, q } of bind) { n.position.copyFrom(p); n.rotationQuaternion.copyFrom(q); } for (const ta of g.targetedAnimations) { const v = ta.animation.evaluate(at), k = ta.animation.targetProperty; if (k === 'rotationQuaternion' || k === 'position') ta.target[k].copyFrom(v); }
    for (const n of nodes) n.computeWorldMatrix(true); h?.step(); skin(); rows.push({ clip: g.name, at: i / (N - 1), toe: [turn('LeftToeBase'), turn('RightToeBase')], joints: joint() }); } }
writeFileSync(`${process.env.OUT}.f32`, Buffer.from(new Float32Array(out).buffer)); writeFileSync(`${process.env.OUT}.json`, JSON.stringify({ rows, parts: parts.map((q: any) => ({ name: q.m.name, mat: q.m.material?.name, n: q.p.length / 3, F: Array.from(q.m.getIndices()), w: Array.from(q.w), j: Array.from(q.j) })), bones: sk.bones.map((b: any) => b.name) }));
say(`${rows.length} poses, ${new Set(rows.map((r) => r.clip)).size} clips, ${parts.map((q: any) => q.m.name).join()}`); process.exit(0);
