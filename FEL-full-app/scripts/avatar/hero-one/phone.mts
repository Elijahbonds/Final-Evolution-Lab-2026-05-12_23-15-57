// hero-one's phone file, last step: every map to KTX2 with the art pipeline's encoder (scripts/art/ktx2Map.mts), nothing else touched.
//   npx tsx scripts/avatar/hero-one/phone.mts <in.glb> <out.glb>
// Colour: ETC1S, sRGB. Normals and the occlusion-roughness maps: ETC1S, linear (UASTC normals alone would be larger than today's whole file).
import { NodeIO } from '@gltf-transform/core';
import { EXTTextureWebP, KHRMeshQuantization, KHRTextureBasisu } from '@gltf-transform/extensions';
import fs from 'node:fs';
import { encodeMapKtx2, ktx2Size } from '../../art/ktx2Map.mts';
const [src, out] = process.argv.slice(2);
/** The long edge of each map: the skin's and the clothes' colour keep 2048, what bends the light is half that. */
const CAP: Record<string, number> = { skin: 2048, worn: 2048, skin_n: 1024, worn_n: 1024, skin_orm: 512, worn_orm: 1024, eye: 512 };
const io = new NodeIO().registerExtensions([EXTTextureWebP, KHRMeshQuantization, KHRTextureBasisu]);
const doc = await io.read(src); let gpu = 0;
for (const t of doc.getRoot().listTextures()) {
  const name = t.getName(), role = /_(n|orm)$/.test(name) ? 'linear' as const : 'color' as const;
  const b = await encodeMapKtx2(t.getImage()!, CAP[name] ?? 1024, role, role === 'color' ? { quality: 160, level: 2 } : undefined); const s = ktx2Size(b)!; gpu += s.w * s.h * 4 / 3;
  t.setImage(b).setMimeType('image/ktx2'); console.log(name, `${s.w}x${s.h}`, Math.round(b.length / 1024), 'KB');
}
for (const e of doc.getRoot().listExtensionsUsed()) if (e.extensionName === 'EXT_texture_webp') e.dispose();
doc.createExtension(KHRTextureBasisu).setRequired(true);
await io.write(out, doc); console.log('wrote', out, Math.round(fs.statSync(out).size / 1024), 'KB; textures at 1 byte a pixel', (gpu / 1048576).toFixed(1), 'MB');
