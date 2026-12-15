import { NodeIO } from '@gltf-transform/core';
const io = new NodeIO();
for (const f of process.argv.slice(2)) {
  const d = await io.read(f); let t = 0, prims = 0, mats = new Set();
  for (const m of d.getRoot().listMeshes()) for (const p of m.listPrimitives()) { prims++; const i = p.getIndices(); t += (i ? i.getCount() : p.getAttribute('POSITION')!.getCount()) / 3; mats.add(p.getMaterial()?.getName()); }
  console.log(f.split('/').slice(-2).join('/'), 'tris', t, 'prims', prims, [...mats].join(','));
}
