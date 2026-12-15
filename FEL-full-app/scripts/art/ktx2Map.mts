// ktx2Map — one glTF map to KTX2 (Basis Universal), the art pipeline's settings in one place (lane/art-pipeline's encodeMap, moved here
// unchanged by owner-picks-1208 so the kit bodies' phone files are encoded exactly as the LOD files are).
//
//   colour maps (base colour, emissive): ETC1S, sRGB, quality 128, compression 2, with mips
//   normal maps: UASTC + zstd, linear, with mips
//   every other map (metallic-roughness, occlusion): ETC1S, linear, with mips
// A map larger than `cap` on its long edge is resized first (sharp, lanczos3); never upscaled. Deterministic: sharp runs one thread.
//
// Used by scripts/art/lod-build.mts (the LOD chain) and scripts/avatar/import-mpfb.mts `--textures-only --ktx2` (owner card v29,
// e-ktx2: the kit bodies' phone files at full size, KTX2).
//
// lane/phone-ktx2 (owner card v32, p-ktx2count): a colour map can be given its own encode (`ColorEncode`): UASTC (+ zstd, optionally RDO)
// or ETC1S at another quality. Only the kit bodies' phone files ask for it, and only for the face and skin maps (`faceMapOf`); with no
// `enc` every map is encoded exactly as above (the LOD chain never passes one).
import type { Document, Texture } from '@gltf-transform/core';
import sharp from 'sharp';
import { encodeToKTX2 } from 'ktx2-encoder';

// The Basis encoder (Emscripten) prints every slice it writes through the console.log it finds when its module starts. It is
// handed this filter instead, so a build's output is its own report, not ~40 lines a map.
const realLog = console.log;
console.log = (...a: unknown[]) => { const t = String(a[0] ?? ''); if (/^(Slice: |Mode: |Total slices|basis_compressor|Encoding slice|Using |Processing |Read source|Wrote output|Compression|Effort|ETC1S|UASTC|Total|.*\bbasisu\b)/.test(t)) return; realLog(...a); };
// one thread for sharp, so a resize gives the same bytes on every machine and run
sharp.concurrency(1);

export type MapRole = 'color' | 'normal' | 'linear';

/** What a map is for, from the material slots that use it (colour wins, then normal), and whether a `skin*` material uses it. */
export function mapRoleOf(doc: Document, tex: Texture): { role: MapRole; skin: boolean } {
  let role: MapRole = 'linear'; let skin = false;
  for (const m of doc.getRoot().listMaterials()) {
    const uses = { color: m.getBaseColorTexture() === tex || m.getEmissiveTexture() === tex, normal: m.getNormalTexture() === tex,
      other: m.getMetallicRoughnessTexture() === tex || m.getOcclusionTexture() === tex };
    if (!uses.color && !uses.normal && !uses.other) continue;
    if (/^skin/i.test(m.getName())) skin = true;
    if (uses.color) role = 'color'; else if (uses.normal && role !== 'color') role = 'normal';
  }
  return { role, skin };
}

/** lane/phone-ktx2: whether a `skin*` or `eyes` material uses the map as its colour (the face: the skin map carries it; the eyes). */
export function faceMapOf(doc: Document, tex: Texture): boolean {
  return doc.getRoot().listMaterials().some((m) => /^(skin|eyes?$)/i.test(m.getName()) && (m.getBaseColorTexture() === tex || m.getEmissiveTexture() === tex));
}

/** lane/phone-ktx2: a colour map's own encode. `uastc`: UASTC + zstd (with RDO at `rdo`, 0..10, when given: a smaller download, a
 *  little detail given back); else ETC1S at `quality` (1..255; the pipeline's 128) and `level` (0..6; the pipeline's 2). */
export interface ColorEncode { uastc?: boolean; rdo?: number; quality?: number; level?: number }

/** A ColorEncode from its command-line spelling: `uastc`, `uastc-rdo:<q>`, `etc1s:<quality>[:<level>]`. */
export function parseColorEncode(s: string): ColorEncode {
  if (s === 'uastc') return { uastc: true };
  let m = /^uastc-rdo:(\d+(?:\.\d+)?)$/.exec(s); if (m) return { uastc: true, rdo: Number(m[1]) };
  m = /^etc1s:(\d+)(?::(\d))?$/.exec(s); if (m) return { quality: Number(m[1]), level: m[2] === undefined ? 2 : Number(m[2]) };
  throw new Error(`bad encode "${s}" (uastc | uastc-rdo:<q> | etc1s:<quality>[:<level>])`);
}

/** One map's bytes (PNG / JPEG / WebP) → KTX2 bytes, at most `cap` on its long edge. `enc` (lane/phone-ktx2): a colour map's own encode. */
export async function encodeMapKtx2(img: Uint8Array, cap: number, role: MapRole, enc?: ColorEncode): Promise<Uint8Array> {
  const imageDecoder = async (buf: Uint8Array) => {
    const meta = await sharp(buf).metadata();
    const side = Math.min(cap, Math.max(meta.width ?? cap, meta.height ?? cap));
    let s = sharp(buf);
    if ((meta.width ?? 0) > side || (meta.height ?? 0) > side) s = s.resize(side, side, { fit: 'inside', kernel: 'lanczos3' });
    const { data, info } = await s.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    return { data: new Uint8Array(data), width: info.width, height: info.height };
  };
  const common = { isKTX2File: true, generateMipmap: true, imageDecoder, enableDebug: false };
  if (role === 'normal') return encodeToKTX2(img, { ...common, isUASTC: true, isNormalMap: true, isPerceptual: false, isSetKTX2SRGBTransferFunc: false, needSupercompression: true });
  if (enc && role === 'color') {
    if (enc.uastc) return encodeToKTX2(img, { ...common, isUASTC: true, needSupercompression: true, isPerceptual: true, isSetKTX2SRGBTransferFunc: true, ...(enc.rdo !== undefined ? { enableRDO: true, rdoQualityLevel: enc.rdo } : {}) });
    return encodeToKTX2(img, { ...common, isUASTC: false, qualityLevel: enc.quality ?? 128, compressionLevel: enc.level ?? 2, isPerceptual: true, isSetKTX2SRGBTransferFunc: true });
  }
  return encodeToKTX2(img, { ...common, isUASTC: false, qualityLevel: 128, compressionLevel: 2, isPerceptual: role === 'color', isSetKTX2SRGBTransferFunc: role === 'color' });
}

/** A KTX2 file's pixel size, read from its header (identifier 12 bytes, vkFormat, typeSize, then pixelWidth and pixelHeight). */
export function ktx2Size(b: Uint8Array): { w: number; h: number } | null {
  const id = [0xab, 0x4b, 0x54, 0x58, 0x20, 0x32, 0x30, 0xbb, 0x0d, 0x0a, 0x1a, 0x0a];
  if (b.byteLength < 28 || id.some((v, i) => b[i] !== v)) return null;
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  return { w: dv.getUint32(20, true), h: dv.getUint32(24, true) };
}
