// lane/env-venice (2026-12-05): the CC0 ground sets to KTX2 for public/textures/venice/ (the art pipeline's encoder settings,
// scripts/art/lod-build.mts encodeMap: colour ETC1S in sRGB, normal UASTC + zstd, the packed roughness/AO map ETC1S linear; mipmaps).
//   node scripts/probes/env-venice/ktx2.mjs <srcDir> <outDir> <id>[,<id>...] [cap]
// Reads <srcDir>/<id>_{diff,nor_gl,arm}_1k.jpg, writes <outDir>/<id>_{diff,nor_gl,arm}.ktx2 at most <cap>² (default 1024).
// The encoder is the declared devDependency `ktx2-encoder` (0.6.0); KTX2_ENCODER=<path to its dist/node/index.js> points at a copy
// when the shared node_modules lacks it (it did on 2026-12-05: never npm install in a lane).
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const require = createRequire(new URL('../../../package.json', import.meta.url).pathname);
const sharp = require('sharp');
const { encodeToKTX2 } = await import(process.env.KTX2_ENCODER ? pathToFileURL(process.env.KTX2_ENCODER).href : 'ktx2-encoder');
const [src, out, ids, capArg] = process.argv.slice(2);
if (!src || !out || !ids) { console.error('usage: ktx2.mjs <srcDir> <outDir> <id,...> [cap]'); process.exit(2); }
const cap = Number(capArg ?? 1024);
fs.mkdirSync(out, { recursive: true });

async function encode(buf, role) {
  const imageDecoder = async (b) => {
    const meta = await sharp(b).metadata();
    let s = sharp(b);
    if ((meta.width ?? 0) > cap || (meta.height ?? 0) > cap) s = s.resize(cap, cap, { fit: 'inside', kernel: 'lanczos3' });
    const { data, info } = await s.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    return { data: new Uint8Array(data), width: info.width, height: info.height };
  };
  const common = { isKTX2File: true, generateMipmap: true, imageDecoder, enableDebug: false };
  if (role === 'normal') return encodeToKTX2(buf, { ...common, isUASTC: true, isNormalMap: true, isPerceptual: false, isSetKTX2SRGBTransferFunc: false, needSupercompression: true });
  return encodeToKTX2(buf, { ...common, isUASTC: false, qualityLevel: 128, compressionLevel: 2, isPerceptual: role === 'color', isSetKTX2SRGBTransferFunc: role === 'color' });
}

for (const id of ids.split(',')) {
  for (const [map, role] of [['diff', 'color'], ['nor_gl', 'normal'], ['arm', 'linear']]) {
    const f = path.join(src, `${id}_${map}_1k.jpg`);
    if (!fs.existsSync(f)) { console.log(`skip ${f}`); continue; }
    const bytes = await encode(new Uint8Array(fs.readFileSync(f)), role);
    const o = path.join(out, `${id}_${map}.ktx2`);
    fs.writeFileSync(o, bytes);
    console.log(`${path.basename(o)} ${(bytes.length / 1024).toFixed(0)} KB (${role})`);
  }
}
