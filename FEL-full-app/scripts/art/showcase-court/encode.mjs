// lane/rich-look (docs/RICH-LOOK.md): the showcase court's files as they ship: colour and light maps ETC1S KTX2, the court's own normal map
// UASTC, the sky WebP, the scenery Draco. Two sets: desk (computers) and phone.
//   node scripts/art/showcase-court/encode.mjs <tex dir> <set dir> <out: public/art/showcase> [only,these]
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(new URL('../../../package.json', import.meta.url).pathname);
const sharp = require('sharp');
const { encodeToKTX2 } = await import('ktx2-encoder');
const [tex, set, out, only] = process.argv.slice(2);
const pick = only ? new Set(only.split(',')) : null;
// name: [source, role, desk size, phone size (0 = not on a phone), wide = width/height]
const C = 'color', L = 'linear', N = 'normal';
const MAPS = {
  court_d: ['court_diff', C, 2048, 1536], court_n: ['court_nor', N, 1024, 512], court_r: ['court_arm', L, 1024, 512], detail: ['detail', N, 512, 256],
  concrete_d: ['concrete_diff', C, 1024, 512], concrete_n: ['concrete_nor', L, 1024, 512], concrete_r: ['concrete_arm', L, 1024, 0],
  sand_d: ['sand_diff', C, 1024, 512], sand_n: ['sand_nor', L, 1024, 512], path_d: ['path_diff', C, 1024, 256], path_n: ['path_nor', L, 1024, 0],
  plaster_d: ['plaster_diff', C, 1024, 256], plaster_n: ['plaster_nor', L, 1024, 0], brick_d: ['brick_diff', C, 1024, 256], brick_n: ['brick_nor', L, 1024, 0],
  planks_d: ['planks_diff', C, 1024, 256], planks_n: ['planks_nor', L, 1024, 0], shutter_d: ['shutter_diff', C, 512, 256], shutter_n: ['shutter_nor', L, 512, 0],
  wood_d: ['wood_diff', C, 1024, 256], wood_n: ['wood_nor', L, 1024, 0], bark_d: ['bark_diff', C, 512, 256], bark_n: ['bark_nor', L, 512, 0],
  fence: ['fence', C, 1024, 512], leaves: ['leaves', C, 2048, 1024], drift: ['drift', C, 1024, 512], foam: ['foam', C, 1024, 512], sea_n: ['sea_nor', L, 512, 256], signs: ['signs', C, 2048, 1024],
  props_d: ['props_diff_%', C, 2048, 1024], props_n: ['props_nor_%', L, 2048, 0], props_r: ['props_arm_%', L, 1024, 0],
  lm_ground: ['lm_ground_%', C, 2048, 1024], lm_set: ['lm_set_%', C, 2048, 1024],
};
// the light maps hold the share of the full light (1 = open sun); this deepens the shade and leaves the open sun where it is
const DEEPER = 1.35, LMAX = 1.6;
const DEEP = Uint8Array.from({ length: 256 }, (_, i) => Math.min(255, Math.round(255 * ((LMAX * (i / 255) ** 2.2) ** DEEPER / LMAX) ** (1 / 2.2))));
const m4 = (v) => Math.max(4, Math.round(v / 4) * 4);
for (const [tag, col] of [['desk', 2], ['phone', 3]]) {
  const dir = path.join(out, tag); fs.mkdirSync(dir, { recursive: true }); let sum = 0;
  for (const [name, row] of Object.entries(MAPS)) {
    const w = row[col], role = row[1], src = path.join(tex, `${row[0].replace('%', tag)}.png`), file = path.join(dir, `${name}.ktx2`);
    if (!w) continue;
    if ((!pick || pick.has(name)) && fs.existsSync(src)) {
      const meta = await sharp(src).metadata(), h = m4(w * meta.height / meta.width);
      const imageDecoder = async () => { const { data, info } = await sharp(src).resize(m4(w), h, { kernel: 'lanczos3', fit: 'fill' }).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); if (name.startsWith('lm_')) for (let i = 0; i < data.length; i++) if (i % 4 < 3) data[i] = DEEP[data[i]]; return { data: new Uint8Array(data), width: info.width, height: info.height }; };
      const common = { isKTX2File: true, generateMipmap: true, imageDecoder, enableDebug: false }, srgb = role === C;
      const bytes = role === N && name !== 'x' ? await encodeToKTX2(new Uint8Array(1), { ...common, isUASTC: true, isNormalMap: name !== 'detail', isPerceptual: false, isSetKTX2SRGBTransferFunc: false, needSupercompression: true })
        : await encodeToKTX2(new Uint8Array(1), { ...common, isUASTC: false, qualityLevel: name.startsWith('lm_') || name === 'court_d' || name === 'signs' ? 230 : 128, compressionLevel: 2, isPerceptual: srgb, isSetKTX2SRGBTransferFunc: srgb });
      fs.writeFileSync(file, bytes);
    }
    if (fs.existsSync(file)) { const b = fs.statSync(file).size; sum += b; console.log(tag, name, (b / 1024).toFixed(0), 'KB'); }
  }
  const sky = path.join(tex, 'sky.png'), skyOut = path.join(dir, 'sky.webp');
  if ((!pick || pick.has('sky')) && fs.existsSync(sky)) await sharp(sky).resize(tag === 'desk' ? 3072 : 1536, null).webp({ quality: 95, smartSubsample: true }).toFile(skyOut);
  if (fs.existsSync(skyOut)) { sum += fs.statSync(skyOut).size; console.log(tag, 'sky', (fs.statSync(skyOut).size / 1024).toFixed(0), 'KB'); }
  const glb = path.join(set, `court_${tag}.glb`), glbOut = path.join(dir, 'court.glb');
  if ((!pick || pick.has('glb')) && fs.existsSync(glb)) {
    const { NodeIO } = require('@gltf-transform/core'), { KHRONOS_EXTENSIONS } = require('@gltf-transform/extensions'), { draco, dedup } = require('@gltf-transform/functions'), d3 = require('draco3dgltf');
    const io = new NodeIO().registerExtensions(KHRONOS_EXTENSIONS).registerDependencies({ 'draco3d.encoder': await d3.createEncoderModule(), 'draco3d.decoder': await d3.createDecoderModule() });
    const doc = await io.read(glb); await doc.transform(draco({ method: 'edgebreaker', quantizePosition: 16, quantizeNormal: 8, quantizeTexcoord: 16, quantizeColor: 8, quantizationVolume: 'mesh' })); await io.write(glbOut, doc);
  }
  if (fs.existsSync(glbOut)) { sum += fs.statSync(glbOut).size; console.log(tag, 'court.glb', (fs.statSync(glbOut).size / 1024).toFixed(0), 'KB'); }
  console.log(tag, 'TOTAL', (sum / 1e6).toFixed(2), 'MB');
}
