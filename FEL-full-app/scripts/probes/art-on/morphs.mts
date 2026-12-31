// art-on: how far a face slider at its end moves the face on the body, in millimetres (the farthest point, and the farthest of the points that move at all, by direction).
//   FILE=/models/candidates/fel-kit-male.face.glb npx tsx scripts/probes/art-on/morphs.mts
import { readFileSync } from 'node:fs';
import * as B from '@babylonjs/core';
import '@babylonjs/loaders/glTF/index.js';
const { NullEngine, Scene, SceneLoader, FreeCamera, Vector3, VertexBuffer } = ((B as any).default ?? B) as typeof B;
const url = process.env.FILE ?? '/models/candidates/fel-kit-male.face.glb', scene = new Scene(new NullEngine()); new FreeCamera('c', new Vector3(0, 1, -3), scene);
const c = await SceneLoader.LoadAssetContainerAsync('', 'data:model/gltf-binary;base64,' + readFileSync(`public${url}`).toString('base64'), scene, undefined, '.glb'); c.addAllToScene();
for (const m of c.meshes) { const t = m.morphTargetManager; if (!t) continue; const p = m.getVerticesData(VertexBuffer.PositionKind)!, b = m.getBoundingInfo().boundingBox, h = b.maximum.subtract(b.minimum);
  console.log(m.name, m.getTotalVertices(), 'box', h.asArray().map((v) => v.toFixed(2)).join(' '), 'targets', t.numTargets); const all = p.reduce((a, v, i) => (i % 3 === 1 ? Math.max(a, v) : a), -9);
  for (let i = 0; i < t.numTargets; i++) { const g = t.getTarget(i), q = g.getPositions(); if (!q) continue; let far = 0, n = 0; const mx = [0, 0, 0], sum = [0, 0, 0]; for (let v = 0; v < p.length; v += 3) { const d = [0, 1, 2].map((k) => (q[v + k] - p[v + k]) * 1000), l = Math.hypot(...d); if (l > 0.2) { n++; d.forEach((x, k) => { sum[k] += Math.abs(x); if (Math.abs(x) > Math.abs(mx[k])) mx[k] = x; }); } far = Math.max(far, l); }
    console.log('  ', g.name.padEnd(14), 'farthest', far.toFixed(1), 'mm; most sideways/up/forward', mx.map((v) => v.toFixed(1)).join(' '), ' points', n); } }
process.exit(0);
