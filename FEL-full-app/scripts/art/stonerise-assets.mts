// STONERISE ASSETS (lane/env-world1, 2026-12-05): World 1's sky and ground maps, from CC0 Poly Haven sources, as KTX2.
//
// In (downloaded by hand from polyhaven.com, CC0; the URLs are in public/art/stonerise/CREDITS.md):
//   <src>/sky.jpg                                       the tonemapped JPG of "Kloofendal 48d Partly Cloudy (Pure Sky)", 8192x4096
//   <src>/<set>_{diff,nor_gl,arm}_2k.jpg                aerial_grass_rock, grassy_cobblestone, cliff_side, castle_wall_slates
// Out (public/art/stonerise/):
//   sky_2k.ktx2, sky_1k.ktx2         the dome: the photograph above the horizon; below it, the haze of the horizon thinning into a
//                                    pale cloud-sea blue toward the nadir (World 1 floats: there is no ground to show)
//   <name>_albedo.ktx2               2048² colour (desktop and TV)
//   <name>_albedo_512.ktx2           512² colour (the phone: no normal or ORM there)
//   <name>_normal.ktx2, <name>_orm.ktx2   1024², linear (desktop and TV)
// Colour maps are ETC1S (Basis), normals UASTC with zstd, as scripts/art/lod-build.mts encodes; the sky is UASTC (a smooth gradient
// bands in ETC1S). Every map is flagged LINEAR in the container and sampled as gamma by the material (Babylon's own albedo rule), so the
// colour is decoded exactly once.
//   KTX2_ENCODER=<dir of ktx2-encoder 0.6.0> npx tsx scripts/art/stonerise-assets.mts <src>
// (ktx2-encoder is the repo's declared dev dependency, the one lod-build.mts uses; point KTX2_ENCODER at a copy when node_modules lacks it.)
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import sharp from 'sharp';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(HERE, '../../public/art/stonerise');
const SRC = process.argv[2];
if (!SRC) { console.error('usage: stonerise-assets.mts <src dir>'); process.exit(2); }
const encMod = process.env.KTX2_ENCODER ? pathToFileURL(path.join(process.env.KTX2_ENCODER, 'dist/node/index.js')).href : 'ktx2-encoder';
const { encodeToKTX2 } = (await import(encMod)) as { encodeToKTX2: (b: Uint8Array, o: Record<string, unknown>) => Promise<Uint8Array> };
fs.mkdirSync(OUT, { recursive: true });

const raw = async (buf: Uint8Array) => {
  const { data, info } = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data: new Uint8Array(data), width: info.width, height: info.height };
};
async function ktx2(png: Buffer, kind: 'color' | 'normal' | 'linear' | 'sky'): Promise<Uint8Array> {
  const common = { isKTX2File: true, generateMipmap: true, imageDecoder: raw, enableDebug: false, isSetKTX2SRGBTransferFunc: false };
  if (kind === 'normal') return encodeToKTX2(png, { ...common, isUASTC: true, isNormalMap: true, isPerceptual: false, needSupercompression: true });
  if (kind === 'sky') return encodeToKTX2(png, { ...common, isUASTC: true, isPerceptual: true, needSupercompression: true });
  return encodeToKTX2(png, { ...common, isUASTC: false, qualityLevel: 160, compressionLevel: 2, isPerceptual: kind === 'color' });
}
async function write(name: string, png: Buffer, kind: 'color' | 'normal' | 'linear' | 'sky') {
  const out = await ktx2(png, kind);
  fs.writeFileSync(path.join(OUT, name), out);
  console.log(`${name.padEnd(28)} ${(out.length / 1024).toFixed(0).padStart(6)} KB`);
}

// ── the sky ───────────────────────────────────────────────────────────────────────────────────────────────────────────────
/** Smoothstep. */
const ss = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
async function sky(w: number) {
  const h = w / 2;
  const { data } = await sharp(path.join(SRC, 'sky.jpg')).resize(w, h, { kernel: 'lanczos3' }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  // the horizon's colour: the mean of the band just above it (2 % of the height)
  const hy = Math.floor(h / 2);
  let hr = 0, hg = 0, hb = 0, n = 0;
  for (let y = hy - Math.round(h * 0.02); y < hy; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 3; hr += data[i]; hg += data[i + 1]; hb += data[i + 2]; n++; }
  hr /= n; hg /= n; hb /= n;
  const deep = [150, 172, 204];   // the cloud sea's pale blue toward the nadir (a hopeful morning below, never a black pit)
  for (let y = hy - Math.round(h * 0.01); y < h; y++) {
    // 0 at 1 % above the horizon … 1 at 3 % below: the photo hands over to the haze; then the haze thins toward the deep blue
    const k = ss(hy - h * 0.01, hy + h * 0.03, y), d = ss(hy + h * 0.02, h * 0.85, y);
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 3;
      // a smooth gradient: the cloud sea itself is a drifting layer in the scene (world/art/stonerise.ts), not painted here
      for (let c = 0; c < 3; c++) {
        const hz = [hr, hg, hb][c] * (1 - d) + deep[c] * d;
        data[i + c] = Math.round(data[i + c] * (1 - k) + hz * k);
      }
    }
  }
  const png = await sharp(data, { raw: { width: w, height: h, channels: 3 } }).png().toBuffer();
  await write(`sky_${w >= 2048 ? '2k' : '1k'}.ktx2`, png, 'sky');
  if (process.env.PREVIEW) await sharp(png).resize(1024, 512).jpeg({ quality: 85 }).toFile(path.join(process.env.PREVIEW, `sky_${w}.jpg`));
}

// ── the ground sets ───────────────────────────────────────────────────────────────────────────────────────────────────────
const SETS: Record<string, string> = { grass: 'aerial_grass_rock', paving: 'grassy_cobblestone', cliff: 'cliff_side', wall: 'castle_wall_slates' };
async function set(name: string, src: string) {
  const f = (m: string) => path.join(SRC, `${src}_${m}_2k.jpg`);
  await write(`${name}_albedo.ktx2`, await sharp(f('diff')).resize(2048, 2048).png().toBuffer(), 'color');
  await write(`${name}_albedo_512.ktx2`, await sharp(f('diff')).resize(512, 512, { kernel: 'lanczos3' }).png().toBuffer(), 'color');
  await write(`${name}_normal.ktx2`, await sharp(f('nor_gl')).resize(1024, 1024, { kernel: 'lanczos3' }).png().toBuffer(), 'normal');
  await write(`${name}_orm.ktx2`, await sharp(f('arm')).resize(1024, 1024, { kernel: 'lanczos3' }).png().toBuffer(), 'linear');
}

const only = (process.env.ONLY ?? 'sky,grass,paving,cliff,wall').split(',');
if (only.includes('sky')) { await sky(2048); await sky(1024); }
for (const [name, src] of Object.entries(SETS)) if (only.includes(name)) await set(name, src);
