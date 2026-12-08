// inspect a body GLB: nodes, meshes, materials, morph names, counts (read-only)
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(process.argv[2]);
const r = doc.getRoot();
for (const n of r.listNodes()) {
  const m = n.getMesh();
  const t = n.getTranslation().map((x) => +x.toFixed(3)), s = n.getScale().map((x) => +x.toFixed(3)), q = n.getRotation().map((x) => +x.toFixed(3));
  if (!m) { if (process.argv[3]) console.log('node', n.getName(), t, q, s); continue; }
  for (const p of m.listPrimitives()) {
    const P = p.getAttribute('POSITION'); const idx = p.getIndices();
    const tn = m.getExtras()?.targetNames ?? [];
    console.log(`mesh node=${n.getName()} mesh=${m.getName()} mat=${p.getMaterial()?.getName()} verts=${P.getCount()} tris=${(idx?.getCount() ?? 0) / 3} targets=${p.listTargets().length} [${tn.join(',')}] attrs=${p.listSemantics().join(',')} skin=${!!n.getSkin()} T=${t} S=${s}`);
  }
}
for (const mat of r.listMaterials()) console.log('mat', mat.getName(), mat.getAlphaMode(), [mat.getBaseColorTexture(), mat.getNormalTexture(), mat.getMetallicRoughnessTexture(), mat.getOcclusionTexture()].map((t) => t ? `${t.getName()}:${t.getSize()?.join('x')}` : '-').join(' '));
console.log('skins', r.listSkins().map((s) => s.listJoints().length), 'extras', JSON.stringify(r.listNodes().map(n=>n.getExtras()).filter(e=>Object.keys(e).length)).slice(0,300));
