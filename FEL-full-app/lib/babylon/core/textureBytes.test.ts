// A compressed (KTX2) map priced at its GPU format's rate; every other texture at 4 bytes a pixel, exactly as every counter did before.
import { describe, expect, it } from 'vitest';
import { bytesPerPixel, gpuTextureBytes, TEXTURE_BYTES_JS } from './textureBytes';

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
});
