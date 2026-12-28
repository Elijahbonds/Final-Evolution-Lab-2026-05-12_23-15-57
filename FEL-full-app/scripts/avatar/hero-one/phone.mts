// hero-one's phone file, last step: every map to KTX2 with the art pipeline's encoder (scripts/art/ktx2Map.mts), nothing else touched.
//   npx tsx scripts/avatar/hero-one/phone.mts <in.glb> <out.glb>
// Colour: ETC1S, sRGB. The clothes' normals: UASTC with RDO (ETC1S showed 4-pixel blocks on the jersey, 2026-12-24). The skin's
// normals and the occlusion-roughness maps: ETC1S, linear, at its best quality.
import { NodeIO } from '@gltf-transform/core';
import { EXTTextureWebP, KHRMaterialsSpecular, KHRMeshQuantization, KHRTextureBasisu } from '@gltf-transform/extensions';
import fs from 'node:fs';
import { encodeToKTX2 } from 'ktx2-encoder';
import sharp from 'sharp';
import { encodeMapKtx2, ktx2Size } from '../../art/ktx2Map.mts';
const [src, out] = process.argv.slice(2);
/** The long edge of each map: the skin's and the clothes' colour keep 2048, what bends the light is half that. */
const CAP: Record<string, number> = { skin: 2048, worn: 2048, skin_n: 1024, worn_n: 1024, skin_orm: 512, worn_orm: 1024, eye: 512, shoe: 1024, shoe_n: 512, shoe_orm: 512 };
const RDO = Number(process.env.RDO ?? 5);
async function linear(img: Uint8Array, cap: number, uastc: boolean): Promise<Uint8Array> {
  const imageDecoder = async (buf: Uint8Array) => { const { data, info } = await sharp(buf).resize(cap, cap, { fit: 'inside', kernel: 'lanczos3', withoutEnlargement: true }).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); return { data: new Uint8Array(data), width: info.width, height: info.height }; };
  const common = { isKTX2File: true, generateMipmap: true, imageDecoder, enableDebug: false, isPerceptual: false, isSetKTX2SRGBTransferFunc: false };
  return encodeToKTX2(img, uastc ? { ...common, isUASTC: true, needSupercompression: true, enableRDO: true, rdoQualityLevel: RDO } : { ...common, isUASTC: false, qualityLevel: 255, compressionLevel: 4 });
}
const io = new NodeIO().registerExtensions([EXTTextureWebP, KHRMaterialsSpecular, KHRMeshQuantization, KHRTextureBasisu]);
const doc = await io.read(src); let gpu = 0;
for (const t of doc.getRoot().listTextures()) {
  const name = t.getName(), role = /_(n|orm)$/.test(name) ? 'linear' as const : 'color' as const;
  const b = role === 'linear' ? await linear(t.getImage()!, CAP[name] ?? 1024, name === 'worn_n' || name === 'shoe_n') : await encodeMapKtx2(t.getImage()!, CAP[name] ?? 1024, role, name === 'worn' || name === 'shoe' ? { quality: 255, level: 4 } : { quality: 150, level: 2 }); const s = ktx2Size(b)!; gpu += s.w * s.h * 4 / 3;
  t.setImage(b).setMimeType('image/ktx2'); console.log(name, `${s.w}x${s.h}`, Math.round(b.length / 1024), 'KB');
}
/** Bone weights in one byte each (they came in two): an eighth of the vertices' bytes. The largest takes the rounding, so each point still adds up to 1. */
for (const a of new Set(doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives()).map((p) => p.getAttribute('WEIGHTS_0')).filter((x) => x !== null))) {
  const n = a.getCount(), o = new Uint8Array(n * 4), e = [0, 0, 0, 0];
  for (let i = 0; i < n; i++) { a.getElement(i, e); const sum = e.reduce((x, y) => x + y, 0) || 1, b = e.map((x) => Math.round((x / sum) * 255)); b[b.indexOf(Math.max(...b))] += 255 - b.reduce((x, y) => x + y, 0); o.set(b, i * 4); }
  a.setArray(o).setNormalized(true);
}
for (const e of doc.getRoot().listExtensionsUsed()) if (e.extensionName === 'EXT_texture_webp') e.dispose();
doc.createExtension(KHRTextureBasisu).setRequired(true);
/** The face's movements (blink, brows, mouth, the 26 shapes) are sparse and in normalised shorts, and gltf-transform writes such a one's values as fractions into
 *  whole numbers: every one came out 0, so no phone body blinked or took a face shape (lane/swap-in, 2026-12-25). They go out as plain shorts, then say what they are again. */
const sparse = doc.getRoot().listAccessors().filter((a) => a.getSparse() && a.getNormalized()); for (const a of sparse) a.setNormalized(false);
const glb = await io.writeBinary(doc), dv = new DataView(glb.buffer, glb.byteOffset), len = dv.getUint32(12, true), json = JSON.parse(new TextDecoder().decode(glb.subarray(20, 20 + len)));
let again = 0; for (const a of json.accessors) if (a.sparse && a.componentType === 5122) { a.normalized = true; again++; }
if (again !== sparse.length) throw new Error(`${again} movements written, ${sparse.length} came in`);
const text = new TextEncoder().encode(JSON.stringify(json)), pad = (4 - (text.length % 4)) % 4, file = new Uint8Array(20 + text.length + pad + glb.length - 20 - len).fill(0x20);
file.set(glb.subarray(0, 20)); file.set(text, 20); file.set(glb.subarray(20 + len), 20 + text.length + pad); { const d = new DataView(file.buffer); d.setUint32(8, file.length, true); d.setUint32(12, text.length + pad, true); }
fs.writeFileSync(out, file); console.log('wrote', out, Math.round(fs.statSync(out).size / 1024), 'KB; textures at 1 byte a pixel', (gpu / 1048576).toFixed(1), 'MB');
