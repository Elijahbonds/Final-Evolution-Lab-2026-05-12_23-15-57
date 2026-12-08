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

/** One map's bytes (PNG / JPEG / WebP) → KTX2 bytes, at most `cap` on its long edge. */
export async function encodeMapKtx2(img: Uint8Array, cap: number, role: MapRole): Promise<Uint8Array> {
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
  return encodeToKTX2(img, { ...common, isUASTC: false, qualityLevel: 128, compressionLevel: 2, isPerceptual: role === 'color', isSetKTX2SRGBTransferFunc: role === 'color' });
}

/** A KTX2 file's pixel size, read from its header (identifier 12 bytes, vkFormat, typeSize, then pixelWidth and pixelHeight). */
export function ktx2Size(b: Uint8Array): { w: number; h: number } | null {
  const id = [0xab, 0x4b, 0x54, 0x58, 0x20, 0x32, 0x30, 0xbb, 0x0d, 0x0a, 0x1a, 0x0a];
  if (b.byteLength < 28 || id.some((v, i) => b[i] !== v)) return null;
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  return { w: dv.getUint32(20, true), h: dv.getUint32(24, true) };
}
