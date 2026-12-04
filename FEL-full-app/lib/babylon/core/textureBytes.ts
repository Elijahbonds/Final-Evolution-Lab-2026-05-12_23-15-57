// textureBytes — what a GPU texture costs, by its format (lane/art-pipeline, art plan phase 2: KTX2 maps on the phone).
//
// Every counter of texture memory in this repo (PerfMonitor.textureMb, the phone rows' probe scripts/probes/_perf-sweep.mts) priced
// every texture at 4 bytes a pixel (RGBA8), ×1.33 for the mips. That was exact while every map was uploaded as RGBA8. A KTX2 (Basis)
// map is transcoded to a GPU block format (ASTC 4×4, BC7, ETC2, BC1/BC3) and uploaded compressed: 1 byte a pixel, or half that for
// the RGB-only formats. Babylon records that on the InternalTexture as its `format` (the GL enum of the compressed format,
// khronosTextureContainer2.ts `_uploadAsync`), so the cost is read from there. An uncompressed texture is priced exactly as before.
//
// `TEXTURE_BYTES_JS` is the same function as source text, for a probe to evaluate inside the page (as skinnedBodies.ts does).

/** Bytes a pixel for a compressed GL format (block size / block area); 4 for anything else (RGBA8, as every counter assumed). */
export function bytesPerPixel(format: number): number {
  // S3TC / DXT: DXT1 (RGB, RGBA) 8 B per 4×4, DXT3/5 16 B; and their sRGB forms
  if (format === 0x83f0 || format === 0x83f1 || format === 0x8c4c || format === 0x8c4d) return 0.5;
  if (format === 0x83f2 || format === 0x83f3 || format === 0x8c4e || format === 0x8c4f) return 1;
  // BPTC (BC7, BC6H): 16 B per 4×4
  if (format >= 0x8e8c && format <= 0x8e8f) return 1;
  // RGTC: BC4 8 B, BC5 16 B
  if (format === 0x8dbb || format === 0x8dbc) return 0.5;
  if (format === 0x8dbd || format === 0x8dbe) return 1;
  // ETC1, ETC2 / EAC: RGB and punch-through 8 B per 4×4, RGBA and RG 16 B
  if (format === 0x8d64) return 0.5;
  if (format === 0x9270 || format === 0x9271 || (format >= 0x9274 && format <= 0x9277)) return 0.5;
  if (format === 0x9272 || format === 0x9273 || format === 0x9278 || format === 0x9279) return 1;
  // ASTC: 16 B per block, blocks 4×4 … 12×12 (RGBA 0x93B0…, sRGB 0x93D0…)
  const astc = [[4, 4], [5, 4], [5, 5], [6, 5], [6, 6], [8, 5], [8, 6], [8, 8], [10, 5], [10, 6], [10, 8], [10, 10], [12, 10], [12, 12]];
  if (format >= 0x93b0 && format <= 0x93bd) { const [w, h] = astc[format - 0x93b0]; return 16 / (w * h); }
  if (format >= 0x93d0 && format <= 0x93dd) { const [w, h] = astc[format - 0x93d0]; return 16 / (w * h); }
  // PVRTC: 4 bpp (0x8C00, 0x8C02), 2 bpp (0x8C01, 0x8C03)
  if (format === 0x8c00 || format === 0x8c02) return 0.5;
  if (format === 0x8c01 || format === 0x8c03) return 0.25;
  return 4;
}

export interface TextureLike { width: number; height: number; format?: number; generateMipMaps?: boolean; isCube?: boolean; is3D?: boolean; depth?: number }

/** GPU bytes of one texture: its pixels at its format's rate, ~33 % for the mips, six faces for a cube, every slice of a 3D one. */
export function gpuTextureBytes(t: TextureLike): number {
  return t.width * t.height * bytesPerPixel(t.format ?? 5) * (t.generateMipMaps ? 1.33 : 1) * (t.isCube ? 6 : 1) * (t.is3D ? Math.max(1, t.depth ?? 1) : 1);
}

/** The two functions above as one page-side expression: `(TEXTURE_BYTES_JS)(internalTexture)` → bytes. */
export const TEXTURE_BYTES_JS = `((t) => { const bytesPerPixel = ${bytesPerPixel.toString()}; return t.width * t.height * bytesPerPixel(t.format == null ? 5 : t.format) * (t.generateMipMaps ? 1.33 : 1) * (t.isCube ? 6 : 1) * (t.is3D ? Math.max(1, t.depth || 1) : 1); })`;
