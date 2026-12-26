// The storm bodies' phone file, last step: every map to KTX2 with the art pipeline's own encoder (scripts/art/ktx2Map.mts), nothing else touched.
//   npx tsx scripts/creatures/storm/phone.mts <in.glb> <out.glb>
import { NodeIO } from '@gltf-transform/core';
import { KHRTextureBasisu } from '@gltf-transform/extensions';
import fs from 'node:fs';
import { encodeMapKtx2, ktx2Size } from '../../art/ktx2Map.mts';
const [src, out] = process.argv.slice(2);
const io = new NodeIO().registerExtensions([KHRTextureBasisu]);
const doc = await io.read(src);
for (const t of doc.getRoot().listTextures()) {
  const k = t.getName().split('_').pop()!;
  const b = await encodeMapKtx2(t.getImage()!, k === 'glow' ? 512 : 1024, k === 'normal' ? 'normal' : k === 'orm' ? 'linear' : 'color', k === 'color' ? { quality: 220, level: 3 } : undefined);
  const s = ktx2Size(b)!; t.setImage(b).setMimeType('image/ktx2'); console.log(t.getName(), `${s.w}x${s.h}`, Math.round(b.length / 1024), 'KB');
}
doc.createExtension(KHRTextureBasisu).setRequired(true);
fs.writeFileSync(out, await io.writeBinary(doc)); console.log('wrote', out, Math.round(fs.statSync(out).size / 1024), 'KB');
