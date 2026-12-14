// A compressed (KTX2) map priced at its GPU format's rate; every other texture at 4 bytes a pixel, exactly as every counter did before.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { bytesPerPixel, gpuTextureBytes, TEXTURE_BYTES_JS, ktx2Header, ktx2PhoneBytes, ktx2PhoneBytesPerPixel } from './textureBytes';
import { KIT_BODY_PHONE_KTX2_URL } from './heroBody';

describe('textureBytes', () => {
  it('prices the formats Babylon\'s KTX2 decoder uploads (ASTC 4x4, BC7, ETC2, BC1/BC3) and keeps 4 B/px for the rest', () => {
    expect(bytesPerPixel(0x93b0)).toBe(1);        // ASTC 4x4 RGBA
    expect(bytesPerPixel(0x93d0)).toBe(1);        // ASTC 4x4 sRGB
    expect(bytesPerPixel(0x93b7)).toBe(0.25);     // ASTC 8x8
    expect(bytesPerPixel(0x8e8c)).toBe(1);        // BC7
    expect(bytesPerPixel(0x9274)).toBe(0.5);      // ETC2 RGB8
    expect(bytesPerPixel(0x9278)).toBe(1);        // ETC2 RGBA8 EAC
    expect(bytesPerPixel(0x83f0)).toBe(0.5);      // BC1
    expect(bytesPerPixel(0x83f3)).toBe(1);        // BC3
    for (const f of [0, 4, 5, 6, 7, 0x8058]) expect(bytesPerPixel(f)).toBe(4);   // Babylon's RGBA / RGB / R / RG and RGBA8
  });
  it('an uncompressed texture costs what PerfMonitor always counted; a compressed one a quarter of it at 1 B/px', () => {
    const rgba = { width: 1024, height: 1024, format: 5, generateMipMaps: true };
    expect(gpuTextureBytes(rgba)).toBe(1024 * 1024 * 4 * 1.33);
    expect(gpuTextureBytes({ ...rgba, format: 0x93b0 })).toBe(1024 * 1024 * 1.33);
    expect(gpuTextureBytes({ width: 64, height: 64, isCube: true })).toBe(64 * 64 * 4 * 6);
  });
  it('the page-side copy the probes evaluate gives the same numbers', () => {
    const f = new Function(`return ${TEXTURE_BYTES_JS}`)() as (t: object) => number;
    for (const t of [{ width: 512, height: 512, format: 0x93b0, generateMipMaps: true }, { width: 256, height: 128, format: 5 }, { width: 32, height: 32, format: 0x9274, isCube: true }])
      expect(f(t)).toBe(gpuTextureBytes(t));
  });

  // lane/phone-ktx2 (owner card v32, p-ktx2count: "count KTX2 at its real size"): the static guards price a KTX2 FILE at the format a
  // phone uploads it as — Babylon's decoder's choice on a phone, read from the vendored decoder so an upgrade that changes it fails here
  it('a phone uploads ETC1S as ETC2 (asked first) and UASTC as ASTC 4x4 (asked first): the vendored decoder\'s decision tree', () => {
    const dec = readFileSync(join(process.cwd(), 'public/loaders/ktx2/babylon.ktx2Decoder.js'), 'utf8');
    expect(dec).toMatch(/ETC1S:\{option:"forceRGBA",yes:\{[^}]*\},no:\{cap:"etc2",yes:\{alpha:!0,yes:\{transcodeFormat:a\.ETC2_RGBA,engineFormat:37496\},no:\{transcodeFormat:a\.ETC1_RGB,engineFormat:37492\}/);
    expect(dec).toMatch(/UASTC:\{option:"forceRGBA",[\s\S]{0,400}?\{cap:"astc",yes:\{transcodeFormat:a\.ASTC_4X4_RGBA,engineFormat:37808\}/);
    expect(bytesPerPixel(37496)).toBe(1); expect(bytesPerPixel(37492)).toBe(0.5); expect(bytesPerPixel(37808)).toBe(1);   // ETC2 RGBA8, ETC2 RGB8, ASTC 4x4
  });
  it('reads a KTX2 file\'s header and prices it at the phone\'s rate: the kit body\'s KTX2 phone file, map by map', () => {
    const b = readFileSync(join(process.cwd(), 'public', KIT_BODY_PHONE_KTX2_URL.male!)); const jl = b.readUInt32LE(12);
    const j = JSON.parse(b.toString('utf8', 20, 20 + jl)) as { images: { bufferView: number; name?: string }[]; bufferViews: { byteOffset?: number; byteLength: number }[] };
    const bin = b.subarray(20 + jl + 8);
    const heads = j.images.map((im) => { const v = j.bufferViews[im.bufferView]; const d = bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength); return { name: im.name ?? '', h: ktx2Header(d)!, bytes: ktx2PhoneBytes(d)! }; });
    expect(heads.every((x) => x.h && x.h.levels > 1)).toBe(true);
    const skin = heads.find((x) => /skin/i.test(x.name))!;
    expect(skin.h.width).toBe(2048);
    // the skin is opaque: ETC1S without an alpha slice → ETC2 RGB, 0.5 B/px (UASTC → ASTC 4x4, 1 B/px)
    expect(ktx2PhoneBytesPerPixel(skin.h)).toBe(skin.h.colorModel === 166 ? 1 : 0.5);
    expect(skin.bytes).toBe(2048 * 2048 * ktx2PhoneBytesPerPixel(skin.h) * 1.33);
    const hair = heads.find((x) => /afro/.test(x.name))!;   // hair cards carry alpha → ETC2 RGBA, 1 B/px
    expect(hair.h.hasAlpha).toBe(true); expect(ktx2PhoneBytesPerPixel(hair.h)).toBe(1);
    expect(ktx2Header(new Uint8Array(100))).toBeNull(); expect(ktx2PhoneBytes(new Uint8Array(8))).toBeNull();
    expect(ktx2PhoneBytesPerPixel({ ...skin.h, vkFormat: 37 })).toBe(4);   // a raw (non-Basis) KTX2: the old 4 B/px
  });
});
