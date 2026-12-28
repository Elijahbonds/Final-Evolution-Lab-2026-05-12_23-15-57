// A phone body with fewer triangles: the flattest stone gives its edges up first (meshoptimizer, already in the app's tools).
//   npx tsx scripts/creatures/storm/lighter.mts <in.glb> <out.glb> <share of the triangles to keep> <furthest a surface may move, share of the body's size>
import { NodeIO } from '@gltf-transform/core';
import { simplify, prune } from '@gltf-transform/functions';
import { KHRTextureBasisu } from '@gltf-transform/extensions';
import { MeshoptSimplifier } from 'meshoptimizer';
const [src, out, keep, error] = process.argv.slice(2); await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions([KHRTextureBasisu]), doc = await io.read(src), prim = doc.getRoot().listMeshes()[0].listPrimitives()[0], count = () => [prim.getIndices()!.getCount() / 3, prim.getAttribute('POSITION')!.getCount()];
const was = count(); await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: Number(keep), error: Number(error) }), prune({ keepAttributes: true, keepLeaves: true, keepSolidTextures: true }));
await io.write(out, doc); console.log(JSON.stringify({ triangles: [was[0], count()[0]], points: [was[1], count()[1]] }));
