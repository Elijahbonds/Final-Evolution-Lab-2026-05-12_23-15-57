import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { statSync } from 'node:fs';
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
for (const f of process.argv.slice(2)) {
  try {
  const d = await io.read(f); const r = d.getRoot();
  let tris = 0; for (const m of r.listMeshes()) for (const p of m.listPrimitives()) { const i = p.getIndices(); const pos = p.getAttribute('POSITION'); tris += (i ? i.getCount() : pos.getCount()) / 3; }
  const tex = r.listTextures().map((t) => { const s = t.getSize(); return s ? s.join('x') : '?'; });
  const sk = r.listSkins().map((s) => s.listJoints().length);
  const anims = r.listAnimations().map((a) => a.getName());
  console.log(JSON.stringify({ f, kb: Math.round(statSync(f).size / 1024), tris: Math.round(tris), tex, joints: sk, anims: anims.slice(0, 12), nAnims: anims.length }));
  } catch (e) { console.log(f, String(e).slice(0, 100)); }
}
