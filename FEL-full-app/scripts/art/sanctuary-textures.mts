// sanctuary-textures — the Sanctuary's CC0 maps, as shipped (lane/env-sanctuary, 2026-12-05; docs/PLAN-ART-10PHASE.md "The
// Sanctuary"; the sources and their licences: public/textures/sanctuary/CREDITS.md).
//
// In: a folder of the Poly Haven originals, exactly as downloaded (1K JPG: `<asset>_diff_1k.jpg`, `<asset>_nor_gl_1k.jpg`, and the
// sky's tonemapped JPG). Out: public/textures/sanctuary/<name>.ktx2, encoded with the Basis Universal encoder the art pipeline uses
// (ktx2-encoder, WASM; scripts/art/lod-build.mts): colour maps ETC1S in sRGB, normal maps UASTC (zstd), all with mips. The sky is the
// equirect's upper half (horizon to zenith), 2048 × 512, UASTC (its gradients band under ETC1S).
//
//   npx tsx scripts/art/sanctuary-textures.mts <srcDir>            write the maps
//   npx tsx scripts/art/sanctuary-textures.mts --check             every map the garden reads exists, is KTX2, and is the size here
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(HERE, '../../public/textures/sanctuary');

/** Shipped name → [source file, role, size (w × h)]. */
export const SANCTUARY_MAPS: Record<string, { src: string; role: 'color' | 'normal'; w: number; h: number }> = {
  lawn_diff: { src: 'leafy_grass_diff_1k.jpg', role: 'color', w: 1024, h: 1024 },
  lawn_nor: { src: 'leafy_grass_nor_gl_1k.jpg', role: 'normal', w: 1024, h: 1024 },
  path_diff: { src: 'grass_path_2_diff_1k.jpg', role: 'color', w: 1024, h: 1024 },
  path_nor: { src: 'grass_path_2_nor_gl_1k.jpg', role: 'normal', w: 1024, h: 1024 },
  plaza_diff: { src: 'cobblestone_floor_04_diff_1k.jpg', role: 'color', w: 1024, h: 1024 },
  plaza_nor: { src: 'cobblestone_floor_04_nor_gl_1k.jpg', role: 'normal', w: 1024, h: 1024 },
  rock_diff: { src: 'mossy_rock_diff_1k.jpg', role: 'color', w: 1024, h: 1024 },
  rock_nor: { src: 'mossy_rock_nor_gl_1k.jpg', role: 'normal', w: 1024, h: 1024 },
  wood_diff: { src: 'brown_planks_05_diff_1k.jpg', role: 'color', w: 1024, h: 1024 },
  wood_nor: { src: 'brown_planks_05_nor_gl_1k.jpg', role: 'normal', w: 1024, h: 1024 },
  bark_diff: { src: 'bark_willow_diff_1k.jpg', role: 'color', w: 1024, h: 1024 },
  bark_nor: { src: 'bark_willow_nor_gl_1k.jpg', role: 'normal', w: 1024, h: 1024 },
  sky: { src: 'kloofendal_48d_partly_cloudy_puresky.jpg', role: 'color', w: 2048, h: 512 },
};

/** Pure: a KTX2 file's identifier and its pixel size (the header's first fields). */
export function ktx2Size(b: Uint8Array): { ok: boolean; w: number; h: number } {
  const id = [0xab, 0x4b, 0x54, 0x58, 0x20, 0x32, 0x30, 0xbb, 0x0d, 0x0a, 0x1a, 0x0a];
  const ok = b.length > 48 && id.every((v, i) => b[i] === v);
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  return { ok, w: ok ? dv.getUint32(20, true) : 0, h: ok ? dv.getUint32(24, true) : 0 };
}

if (process.argv[2] === '--check') {
  let bad = 0;
  for (const [name, m] of Object.entries(SANCTUARY_MAPS)) {
    const f = path.join(OUT, `${name}.ktx2`);
    const s = fs.existsSync(f) ? ktx2Size(new Uint8Array(fs.readFileSync(f))) : { ok: false, w: 0, h: 0 };
    const good = s.ok && s.w === m.w && s.h === m.h;
    if (!good) bad++;
    console.log(`${good ? 'ok ' : 'BAD'} ${name}.ktx2 ${s.w}×${s.h}${fs.existsSync(f) ? ` ${(fs.statSync(f).size / 1024).toFixed(0)} KB` : ' missing'}`);
  }
  process.exit(bad ? 1 : 0);
}

const src = process.argv[2];
if (!src) { console.error('usage: sanctuary-textures.mts <srcDir> | --check'); process.exit(2); }
// ktx2-encoder is declared in package.json (lane/art-pipeline); KTX2_ENCODER points at a copy when this machine's node_modules lacks it
const { encodeToKTX2 } = (await import(process.env.KTX2_ENCODER ?? 'ktx2-encoder')) as typeof import('ktx2-encoder');
const realLog = console.log;
console.log = (...a: unknown[]) => { const t = String(a[0] ?? ''); if (/^(Slice: |Mode: |Total slices|basis_compressor|Encoding slice|Using |Processing |Read source|Wrote output|Compression|Effort|ETC1S|UASTC|Total|.*\bbasisu\b)/.test(t)) return; realLog(...a); };
sharp.concurrency(1);
fs.mkdirSync(OUT, { recursive: true });
for (const [name, m] of Object.entries(SANCTUARY_MAPS)) {
  const buf = fs.readFileSync(path.join(src, m.src));
  const sky = name === 'sky';
  const imageDecoder = async (b: Uint8Array) => {
    let s = sharp(b);
    if (sky) { const meta = await sharp(b).metadata(); s = s.extract({ left: 0, top: 0, width: meta.width!, height: Math.floor(meta.height! / 2) }); }
    const { data, info } = await s.resize(m.w, m.h, { fit: 'fill', kernel: 'lanczos3' }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    return { data: new Uint8Array(data), width: info.width, height: info.height };
  };
  const common = { isKTX2File: true, generateMipmap: true, imageDecoder, enableDebug: false };
  const out = m.role === 'normal'
    ? await encodeToKTX2(new Uint8Array(buf), { ...common, isUASTC: true, isNormalMap: true, isPerceptual: false, isSetKTX2SRGBTransferFunc: false, needSupercompression: true })
    : sky
      ? await encodeToKTX2(new Uint8Array(buf), { ...common, isUASTC: true, isPerceptual: true, isSetKTX2SRGBTransferFunc: true, needSupercompression: true })
      : await encodeToKTX2(new Uint8Array(buf), { ...common, isUASTC: false, qualityLevel: 160, compressionLevel: 2, isPerceptual: true, isSetKTX2SRGBTransferFunc: true });
  fs.writeFileSync(path.join(OUT, `${name}.ktx2`), out);
  realLog(`wrote ${name}.ktx2 ${(out.length / 1024).toFixed(0)} KB`);
}
