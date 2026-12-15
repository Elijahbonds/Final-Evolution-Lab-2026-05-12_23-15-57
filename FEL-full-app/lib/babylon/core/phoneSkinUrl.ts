// phoneSkinUrl — the skin library's 2048² map for phones, as KTX2 (lane/phone-skin2048, 2026-12-15; the finding of lane/phone-ktx2,
// docs/FEEL-PANEL.md "phone-ktx2": on a phone the player's face is drawn from the skin library's `<key>-1024.jpg`, put on at runtime by
// playerIdentity, not from the kit file). The pure half: which file, which encode, and when a phone may wear it. No Babylon import, so
// the bake (scripts/probes/phone-ktx2/skin-ktx2.mts --ship) and the static budget guards can read it in Node.
import { bytesPerPixel } from './textureBytes';

/** The encode the shipped phone files were baked with (scripts/art/ktx2Map.mts `parseColorEncode`): UASTC + zstd, RDO quality 1.
 *  lane/phone-ktx2 measured it at 49.6 dB on the phone face against desktop (today's 1024 JPEG 48.4), 2328 KB on disk. */
export const PHONE_SKIN_ENCODE = 'uastc-rdo:1';

/** The phone KTX2 file of a skin library map: `/models/skins/<key>.jpg` (desktop's 2048² map) → `/models/skins/<key>-2048.ktx2`.
 *  null for every other url: the phone's own `-1024.jpg` twin, the detail normal (`detail-normal*.jpg`, not a face colour; it keeps
 *  its 1024 JPEG), anything outside the skin library's folder. Pure. */
export function phoneSkinKtx2Url(albedoUrl: string): string | null {
  const m = /^\/models\/skins\/([a-z]+-(?:male|female))\.jpg$/.exec(albedoUrl);
  return m ? `/models/skins/${m[1]}-2048.ktx2` : null;
}

/** The GPU caps Babylon's KTX2 decoder reads (EngineCapabilities: an extension object, or null/undefined when absent). */
export interface CompressedCaps { astc?: unknown; bptc?: unknown; etc2?: unknown; etc1?: unknown; s3tc?: unknown; pvrtc?: unknown }

/** True when this GPU takes a UASTC map COMPRESSED. Babylon's decoder (public/loaders/ktx2/babylon.ktx2Decoder.js, the UASTC branch of
 *  its decision tree) tries ASTC 4×4, BC7, ETC2, ETC1, S3TC, PVRTC in that order, and only with none of them uploads raw RGBA:
 *  2048² at 4 B/px is 22 MB, four times today's 1024 JPEG. Such a GPU keeps the JPEG. Pure. */
export function compressedSkinOk(caps: CompressedCaps | null | undefined): boolean {
  return !!caps && !!(caps.astc || caps.bptc || caps.etc2 || caps.etc1 || caps.s3tc || caps.pvrtc);
}

/** True when an uploaded texture's GL format is a compressed block format (under 4 bytes a pixel, textureBytes.bytesPerPixel). The
 *  runtime's last check: a KTX2 map that came up uncompressed after all is dropped for the JPEG. Pure. */
export function isCompressedFormat(format: number | null | undefined): boolean {
  return typeof format === 'number' && bytesPerPixel(format) < 4;
}
