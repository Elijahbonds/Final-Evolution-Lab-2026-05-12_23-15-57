// PHONE-KTX2 (lane/phone-ktx2, owner card v32): how much of the kit body's face and skin detail each phone file keeps — offline, no GPU.
//
// The reference is the kit file's own map (`fel-kit-<sex>.glb`: the skin 2048², the eyes 1024², what desktop draws). Each candidate is
// decoded to the pixels a phone samples:
//   * today's phone file (`.mobile.glb`): the halved RGBA map, magnified back to the reference's size bilinearly (what the GPU's
//     linear filter does when the halved map covers more screen pixels than it has texels: the close-up);
//   * a KTX2 phone file: mip 0 transcoded by the vendored Babylon decoder (public/loaders/ktx2, the browser's own module, run in Node as
//     scripts/probes/art-pipeline/ktx2-decode.mts runs it) to RGBA. ETC1S → RGBA is the ETC1 block decode a phone's ETC2 upload shows;
//     UASTC → RGBA is the block a phone's ASTC 4x4 upload shows (UASTC transcodes to ASTC without loss).
// Scored on the FACE: the skin map's texels that the head's triangles cover (faceMask), and
// the whole eyes map. PSNR against the reference (dB, RGB; higher = closer) and the detail kept (mean gradient magnitude ÷ the
// reference's; 1 = as much fine detail as the source). Writes side-by-side crops (nearest-neighbour zoom) beside the JSON.
//   npx tsx scripts/probes/phone-ktx2/map-quality.mts <outDir> <label>=<file.glb> [...]     (the first must be today's .mobile.glb)
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import sharp from 'sharp';

const [out, ...specs] = process.argv.slice(2);
if (!out || !specs.length) { console.error('usage: map-quality.mts <outDir> <label>=<file.glb> ...'); process.exit(2); }
fs.mkdirSync(out, { recursive: true });

// ── the vendored decoder in Node (as ktx2-decode.mts) ──────────────────────────────────────────────────────────────────────────
const DIR = path.resolve('public/loaders/ktx2');
const g = globalThis as unknown as Record<string, unknown>;
vm.runInThisContext(fs.readFileSync(path.join(DIR, 'babylon.ktx2Decoder.js'), 'utf8'));
const K = g.KTX2DECODER as any;
const files: Record<string, string> = {}; for (const f of fs.readdirSync(DIR)) files[f] = path.join(DIR, f);
const realFetch = g.fetch as typeof fetch;
g.fetch = (async (u: string) => { const f = files[path.basename(String(u))]; if (f) return new Response(fs.readFileSync(f)); return realFetch(u); }) as typeof fetch;
g.require = createRequire(import.meta.url);
vm.runInThisContext(fs.readFileSync(path.join(DIR, 'msc_basis_transcoder.js'), 'utf8'));
g.importScripts = (u: string) => vm.runInThisContext(fs.readFileSync(files[path.basename(u)], 'utf8'));
K.MSCTranscoder.UseFromWorkerThread = false; K.WASMMemoryManager.LoadBinariesFromCurrentThread = true;
const base = 'http://local/loaders/ktx2/';
K.LiteTranscoder_UASTC_ASTC.WasmModuleURL = base + 'uastc_astc.wasm'; K.LiteTranscoder_UASTC_BC7.WasmModuleURL = base + 'uastc_bc7.wasm';
K.LiteTranscoder_UASTC_RGBA_UNORM.WasmModuleURL = base + 'uastc_rgba8_unorm_v2.wasm'; K.LiteTranscoder_UASTC_RGBA_SRGB.WasmModuleURL = base + 'uastc_rgba8_srgb_v2.wasm';
K.LiteTranscoder_UASTC_R8_UNORM.WasmModuleURL = base + 'uastc_r8_unorm.wasm'; K.LiteTranscoder_UASTC_RG8_UNORM.WasmModuleURL = base + 'uastc_rg8_unorm.wasm';
K.MSCTranscoder.JSModuleURL = base + 'msc_basis_transcoder.js'; K.MSCTranscoder.WasmModuleURL = base + 'msc_basis_transcoder.wasm';
K.ZSTDDecoder.WasmModuleURL = base + 'zstddec.wasm';
const dec = new K.KTX2Decoder();
const NONE = { astc: false, etc2: false, etc1: false, s3tc: false, bptc: false, pvrtc: false };

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
type Img = { data: Buffer; w: number; h: number };
/** A material's base-colour map, decoded to RGBA (KTX2 through the decoder; PNG / JPEG / WebP through sharp). */
async function mapOf(file: string, mat: RegExp): Promise<Img & { kb: number; kind: string }> {
  const doc = await io.read(file);
  const m = doc.getRoot().listMaterials().find((x) => mat.test(x.getName()))!;
  const t = m.getBaseColorTexture()!; const bytes = t.getImage()!;
  if (t.getMimeType() === 'image/ktx2') {
    const r = await dec.decode(new Uint8Array(bytes), NONE, {});
    const m0 = r.mipmaps[0];
    const cm = bytes[(new DataView(bytes.buffer, bytes.byteOffset).getUint32(48, true)) + 12];
    return { data: Buffer.from(m0.data.buffer, m0.data.byteOffset, m0.width * m0.height * 4), w: m0.width, h: m0.height, kb: Math.round(bytes.byteLength / 1024), kind: cm === 166 ? 'UASTC' : 'ETC1S' };
  }
  const { data, info } = await sharp(bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, w: info.width, h: info.height, kb: Math.round(bytes.byteLength / 1024), kind: `${t.getMimeType().replace('image/', '')} RGBA` };
}
/** The head's texels on the skin map: a mask of the texels the head's triangles cover in UV space (the skin mesh's triangles whose three
 *  vertices are in the top 0.26 of the body's height units: the head and neck; MakeHuman lays the head out in several UV islands, so a
 *  box would take in the body too). */
async function faceMask(file: string, w: number, h: number): Promise<Uint8Array> {
  const doc = await io.read(file);
  const mask = new Uint8Array(w * h);
  for (const mesh of doc.getRoot().listMeshes()) for (const p of mesh.listPrimitives()) {
    if (!/^skin/i.test(p.getMaterial()?.getName() ?? '')) continue;
    const pos = p.getAttribute('POSITION')!, uv = p.getAttribute('TEXCOORD_0')!, idx = p.getIndices()!;
    let top = -Infinity; for (let i = 0; i < pos.getCount(); i++) top = Math.max(top, pos.getElement(i, [])[1]);
    const head = (i: number) => pos.getElement(i, [])[1] >= top - 0.26;
    for (let t = 0; t + 2 < idx.getCount(); t += 3) {
      const a = idx.getScalar(t), b = idx.getScalar(t + 1), c = idx.getScalar(t + 2);
      if (!head(a) || !head(b) || !head(c)) continue;
      const P = [a, b, c].map((i) => { const [u, v] = uv.getElement(i, []); return [u * w, v * h]; });
      const x0 = Math.max(0, Math.floor(Math.min(P[0][0], P[1][0], P[2][0]))), x1 = Math.min(w - 1, Math.ceil(Math.max(P[0][0], P[1][0], P[2][0])));
      const y0 = Math.max(0, Math.floor(Math.min(P[0][1], P[1][1], P[2][1]))), y1 = Math.min(h - 1, Math.ceil(Math.max(P[0][1], P[1][1], P[2][1])));
      const area = (P[1][0] - P[0][0]) * (P[2][1] - P[0][1]) - (P[2][0] - P[0][0]) * (P[1][1] - P[0][1]); if (Math.abs(area) < 1e-9) continue;
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const px = x + 0.5, py = y + 0.5;
        const w0 = ((P[1][0] - px) * (P[2][1] - py) - (P[2][0] - px) * (P[1][1] - py)) / area;
        const w1 = ((P[2][0] - px) * (P[0][1] - py) - (P[0][0] - px) * (P[2][1] - py)) / area;
        if (w0 >= 0 && w1 >= 0 && 1 - w0 - w1 >= 0) mask[y * w + x] = 1;
      }
    }
  }
  return mask;
}
/** The square window (side `side`) holding the most masked texels (a coarse scan): where the face sheet zooms. */
function bestWindow(mask: Uint8Array, w: number, h: number, side: number): { left: number; top: number; width: number; height: number } {
  let best = { left: 0, top: 0, n: -1 };
  for (let top = 0; top + side <= h; top += side / 8) for (let left = 0; left + side <= w; left += side / 8) {
    let n = 0; for (let y = top; y < top + side; y += 4) for (let x = left; x < left + side; x += 4) n += mask[y * w + x];
    if (n > best.n) best = { left, top, n };
  }
  return { left: best.left, top: best.top, width: side, height: side };
}
function crop(im: Img, b: { left: number; top: number; width: number; height: number }): Img {
  const d = Buffer.alloc(b.width * b.height * 4);
  for (let y = 0; y < b.height; y++) im.data.copy(d, y * b.width * 4, ((b.top + y) * im.w + b.left) * 4, ((b.top + y) * im.w + b.left + b.width) * 4);
  return { data: d, w: b.width, h: b.height };
}
function psnr(a: Img, r: Img, m: Uint8Array): number { let se = 0, n = 0; for (let i = 0; i < a.w * a.h; i++) { if (!m[i]) continue; for (let c = 0; c < 3; c++) { const d = a.data[i * 4 + c] - r.data[i * 4 + c]; se += d * d; n++; } } return +(10 * Math.log10(255 * 255 / (se / n))).toFixed(2); }
function grad(a: Img, m: Uint8Array): number { let s = 0, n = 0; const L = (i: number) => 0.299 * a.data[i * 4] + 0.587 * a.data[i * 4 + 1] + 0.114 * a.data[i * 4 + 2]; for (let y = 0; y + 1 < a.h; y++) for (let x = 0; x + 1 < a.w; x++) { const i = y * a.w + x; if (!m[i] || !m[i + 1] || !m[i + a.w]) continue; s += Math.abs(L(i + 1) - L(i)) + Math.abs(L(i + a.w) - L(i)); n++; } return s / Math.max(1, n); }
async function upTo(im: Img, w: number, h: number): Promise<Img> {
  if (im.w === w && im.h === h) return im;
  const { data } = await sharp(im.data, { raw: { width: im.w, height: im.h, channels: 4 } }).resize(w, h, { kernel: 'linear' as never }).raw().toBuffer({ resolveWithObject: true });
  return { data, w, h };
}

const sex = /female/.test(specs[0]) ? 'female' : 'male';
const REF = `public/models/candidates/fel-kit-${sex}.glb`;
const report: Record<string, unknown> = { reference: REF, candidates: {} };
for (const [what, mat] of [['face', /^skin/i], ['eyes', /^eyes?$/i]] as const) {
  const ref = await mapOf(REF, mat);
  const mask = what === 'face' ? await faceMask(REF, ref.w, ref.h) : new Uint8Array(ref.w * ref.h).fill(1);
  const refG = grad(ref, mask);
  const zoomBox = what === 'face' ? bestWindow(mask, ref.w, ref.h, 256) : { left: Math.round(ref.w * 0.25), top: Math.round(ref.h * 0.25), width: Math.round(ref.w / 2), height: Math.round(ref.h / 2) };
  let masked = 0; for (const v of mask) masked += v;
  const tiles: { label: string; buf: Buffer }[] = [];
  const tile = async (label: string, im: Img) => { const c = crop(im, zoomBox); tiles.push({ label, buf: await sharp(c.data, { raw: { width: c.w, height: c.h, channels: 4 } }).removeAlpha().resize(Math.round(c.w * (512 / c.w)), Math.round(c.h * (512 / c.w)), { kernel: 'nearest' }).png().toBuffer() }); };
  await tile('reference (desktop)', ref);
  for (const sp of specs) {
    const [label, file] = sp.split('=');
    const m = await mapOf(file, mat);
    const up = await upTo(m, ref.w, ref.h);
    const row = { map: `${m.w}² ${m.kind}`, kb: m.kb, psnrDb: psnr(up, ref, mask), detailKept: +(grad(up, mask) / refG).toFixed(3), texels: masked };
    ((report.candidates as Record<string, Record<string, unknown>>)[label] ??= {})[what] = row;
    console.log(`${what.padEnd(5)} ${label.padEnd(14)} ${row.map.padEnd(16)} ${String(row.kb).padStart(5)} KB · PSNR ${row.psnrDb} dB · detail kept ${row.detailKept}`);
    await tile(`${label}: ${row.map}, ${row.psnrDb} dB`, up);
  }
  (report as Record<string, unknown>)[`${what}Zoom`] = zoomBox;
  // the sheet: one row of tiles, each labelled
  const W = 512, H = Math.round(zoomBox.height * (512 / zoomBox.width)), gap = 8, lab = 34;
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const comps = tiles.flatMap((t, i) => [{ input: t.buf, left: i * (W + gap), top: lab },
    { input: Buffer.from(`<svg width="${W}" height="${lab}"><rect width="100%" height="100%" fill="#0b1117"/><text x="8" y="23" font-family="Helvetica, Arial, sans-serif" font-size="16" font-weight="600" fill="#e8eef3">${esc(t.label)}</text></svg>`), left: i * (W + gap), top: 0 }]);
  const f = path.join(out, `map-${sex}-${what}.jpg`);
  await sharp({ create: { width: tiles.length * (W + gap) - gap, height: H + lab, channels: 3, background: '#0b1117' } }).composite(comps).jpeg({ quality: 90 }).toFile(f);
  console.log('wrote', f);
}
fs.writeFileSync(path.join(out, `map-quality-${sex}.json`), JSON.stringify(report, null, 1));
process.exit(0);
