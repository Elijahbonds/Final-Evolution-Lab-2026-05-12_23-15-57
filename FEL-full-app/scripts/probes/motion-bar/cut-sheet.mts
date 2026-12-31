// lane/motion-3v3-3: SEE A KEPT PLAY ON THE PLAYER'S BODY WITHOUT A BROWSER. Takes stretches written by play-again.mts (CUT=...), one row each, the ball where it was drawn;
// raster.py draws the sheet. For looking in seconds; the film for the owner is film-again.mjs's.
//   npx tsx scripts/probes/motion-bar/cut-sheet.mts <out.bin> <first> <last> <step> <cut.json> [more cuts]      (frames counted in the play)
import { readFileSync, writeFileSync } from 'node:fs';
import * as BABYLON from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
const { FreeCamera, Matrix, NullEngine, Quaternion, Scene, SceneLoader, Vector3, VertexBuffer, CreateSphereVertexData } = ((BABYLON as unknown as { default?: typeof BABYLON }).default ?? BABYLON) as typeof BABYLON;
const [OUT, A, Z, STEP, ...FILES] = process.argv.slice(2), scene = new Scene(new NullEngine()); new FreeCamera('c', new Vector3(0, 1, -3), scene);
const c = await SceneLoader.LoadAssetContainerAsync('', 'data:model/gltf-binary;base64,' + readFileSync(new URL('../../../public/models/fel-hero.glb', import.meta.url)).toString('base64'), scene, undefined, '.glb'); c.addAllToScene(); for (const g of c.animationGroups) g.stop();
const sk = c.skeletons[0], bare = (s: string) => s.replace(/^mixamorig:?/, '').replace(/(_c\d+)+$/, ''), by = new Map(sk.bones.map((b) => [bare(b.getTransformNode()!.name), b.getTransformNode()!] as const)), hips = by.get('Hips')!;
const meshes = c.meshes.filter((m) => m.getTotalVertices() > 0 && /^(Body|Hair_buzz|Kit_shoes_shoes_evo|Kit_shorts_shorts_court|Kit_tops_top_bonds|eyes)/.test(m.name + (m.parent?.name ?? '')) && m.isEnabled());
const parts = meshes.map((m) => ({ m, idx: Uint32Array.from(m.getIndices()!), pos: Float32Array.from(m.getVerticesData(VertexBuffer.PositionKind)!), w: m.getVerticesData(VertexBuffer.MatricesWeightsKind)!, j: m.getVerticesData(VertexBuffer.MatricesIndicesKind)! }));
const ball = CreateSphereVertexData({ diameter: 0.24, segments: 8 }), bi = Uint32Array.from(ball.indices!), bp = Float32Array.from(ball.positions!), chunks: Buffer[] = [...parts.map((p) => Buffer.from(p.idx.buffer)), Buffer.from(bi.buffer)];
const meta = { mesh: [...parts.map((p) => ({ name: p.m.name, verts: p.pos.length / 3, tris: p.idx.length / 3 })), { name: 'shoe_ball', verts: bp.length / 3, tris: bi.length / 3 }], frames: [] as { clip: string; t: number }[] };
for (const f of FILES) {
  const d = JSON.parse(readFileSync(f, 'utf8')) as { from: number; still: { names: string[]; chain: { p: number[]; q: number[]; s: number[] }[] }; frames: { root: number[]; hips: number[]; q: number[]; ball: number[] }[] };
  for (let k = +A; k <= +Z; k += +STEP) {
    const r = d.frames[k - d.from]; if (!r) continue;
    d.still.names.forEach((n, i) => { const t = by.get(n); if (t) t.rotationQuaternion = Quaternion.FromArray(r.q, i * 4); }); hips.position.fromArray(r.hips);
    for (const x of c.rootNodes) { x.computeWorldMatrix(true); for (const y of x.getDescendants(false)) (y as BABYLON.TransformNode).computeWorldMatrix?.(true); } for (const x of c.skeletons) x.prepare(true);
    // the nodes over the hips as they stood in the game, so the ball comes along into this body's frame
    let up = Matrix.Compose(Vector3.FromArray(d.still.chain[0].s), Quaternion.FromArray(r.root, 3), Vector3.FromArray(r.root)); for (const n of d.still.chain.slice(1)) up = Matrix.Compose(Vector3.FromArray(n.s), Quaternion.FromArray(n.q), Vector3.FromArray(n.p)).multiply(up);
    const at = Vector3.TransformCoordinates(Vector3.TransformCoordinates(Vector3.FromArray(r.ball), up.invert()), (hips.parent as BABYLON.TransformNode).getWorldMatrix()); meta.frames.push({ clip: f.replace(/.*\//, '').slice(0, 22), t: k });
    for (const p of parts) {
      const mats = p.m.skeleton!.getTransformMatrices(p.m), wm = p.m.getWorldMatrix(), out = new Float32Array(p.pos.length), v = new Vector3();
      for (let i = 0; i < p.pos.length / 3; i++) {
        let x = 0, y = 0, z = 0; const [a, b, e] = [p.pos[i * 3], p.pos[i * 3 + 1], p.pos[i * 3 + 2]];
        for (let n = 0; n < 4; n++) { const w = p.w[i * 4 + n]; if (!w) continue; const o = p.j[i * 4 + n] * 16; x += w * (a * mats[o] + b * mats[o + 4] + e * mats[o + 8] + mats[o + 12]); y += w * (a * mats[o + 1] + b * mats[o + 5] + e * mats[o + 9] + mats[o + 13]); z += w * (a * mats[o + 2] + b * mats[o + 6] + e * mats[o + 10] + mats[o + 14]); }
        Vector3.TransformCoordinatesFromFloatsToRef(x, y, z, wm, v); out.set([v.x, v.y, v.z], i * 3);
      } chunks.push(Buffer.from(out.buffer));
    }
    chunks.push(Buffer.from(bp.map((x, i) => x + [at.x, at.y, at.z][i % 3]).buffer));
  }
}
writeFileSync(OUT, Buffer.concat(chunks)); writeFileSync(OUT + '.json', JSON.stringify(meta)); process.exit(0);
