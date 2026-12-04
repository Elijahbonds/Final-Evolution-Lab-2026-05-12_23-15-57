// ktx2Decoder — Babylon's KTX2 (Basis Universal) decoder from this site, never a CDN (lane/art-pipeline; owner 2026-12-04: "KTX2
// texture compression: Yes, add it." — the encoder tooling and a self-hosted transcoder, no third-party CDN at runtime).
//
// Babylon fetches its KTX2 decoder module and the transcoders it needs from cdn.babylonjs.com the first time a .ktx2 map (or a glTF
// map under KHR_texture_basisu: the body LOD files, scripts/art/lod-build.mts) is decoded. These point every one of them at
// public/loaders/ktx2/, the same files at a pinned version (babylonjs-ktx2decoder 9.23.0 and @babylonjs/ktx2decoder 9.23.0, which
// match the installed @babylonjs/core 9.23.0; licences and checksums in public/loaders/ktx2/README.md). Set at module load, before any
// decode starts: Babylon reads URLConfig once, when it builds its decoder workers. CharacterLibrary calls useSelfHostedKtx2() at its
// own module load, before any body loads (as meshyProps sets the Draco decoder's files).
import { KhronosTextureContainer2 } from '@babylonjs/core';

/** The folder the files are served from, and the pinned Babylon version they belong to (README.md there says where they came from). */
export const KTX2_DECODER_BASE = '/loaders/ktx2/';
export const KTX2_DECODER_VERSION = '9.23.0';

/** Every URL Babylon's KTX2 decoder may fetch, by its URLConfig key. */
export const KTX2_URLS = {
  jsDecoderModule: `${KTX2_DECODER_BASE}babylon.ktx2Decoder.js`,
  wasmUASTCToASTC: `${KTX2_DECODER_BASE}uastc_astc.wasm`,
  wasmUASTCToBC7: `${KTX2_DECODER_BASE}uastc_bc7.wasm`,
  wasmUASTCToRGBA_UNORM: `${KTX2_DECODER_BASE}uastc_rgba8_unorm_v2.wasm`,
  wasmUASTCToRGBA_SRGB: `${KTX2_DECODER_BASE}uastc_rgba8_srgb_v2.wasm`,
  wasmUASTCToR8_UNORM: `${KTX2_DECODER_BASE}uastc_r8_unorm.wasm`,
  wasmUASTCToRG8_UNORM: `${KTX2_DECODER_BASE}uastc_rg8_unorm.wasm`,
  jsMSCTranscoder: `${KTX2_DECODER_BASE}msc_basis_transcoder.js`,
  wasmMSCTranscoder: `${KTX2_DECODER_BASE}msc_basis_transcoder.wasm`,
  wasmZSTDDecoder: `${KTX2_DECODER_BASE}zstddec.wasm`,
} as const;

/** Point Babylon's KTX2 decoder at this site's files. Idempotent; call before the first KTX2 map is decoded. */
export function useSelfHostedKtx2(): void {
  KhronosTextureContainer2.URLConfig = { ...KTX2_URLS };
}
