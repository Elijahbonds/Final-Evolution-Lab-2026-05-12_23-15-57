// ART-PIPELINE: the vendored Babylon KTX2 decoder (public/loaders/ktx2, 9.23.0) decodes what scripts/art/lod-build.mts encodes
// (ktx2-encoder 0.6.0, Basis Universal 2.x): every KTX2 map in the given LOD files, transcoded in Node by the same decoder module
// the browser's workers load, to ASTC 4x4 (a phone), to BC7 (a desktop) and to RGBA (no compressed format), checking the size of
// mip 0 and that the RGBA pixels are not blank. One process, no browser.
//   npx tsx scripts/probes/art-pipeline/ktx2-decode.mts public/models/rivals/ace.lod2.glb [...]
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';

const DIR = path.resolve('public/loaders/ktx2');
const g = globalThis as unknown as Record<string, unknown>;
vm.runInThisContext(fs.readFileSync(path.join(DIR, 'babylon.ktx2Decoder.js'), 'utf8'));
const K = g.KTX2DECODER as any;
// the transcoders load their wasm from the folder the browser fetches them from (here: read from disk)
const files: Record<string, string> = {};
for (const f of fs.readdirSync(DIR)) files[f] = path.join(DIR, f);
const realFetch = g.fetch as typeof fetch;
g.fetch = (async (u: string) => { const f = files[path.basename(String(u))]; if (f) return new Response(fs.readFileSync(f)); return realFetch(u); }) as typeof fetch;
// the MSC (ETC1S) transcoder is an Emscripten script Babylon loads with importScripts in a worker (or a script tag); here it is
// evaluated up front, so the decoder finds MSC_TRANSCODER defined, as it does after importScripts
g.require = createRequire(import.meta.url);   // Emscripten's Node branch, given the wasm bytes, still asks for fs and path
vm.runInThisContext(fs.readFileSync(path.join(DIR, 'msc_basis_transcoder.js'), 'utf8'));
g.importScripts = (u: string) => vm.runInThisContext(fs.readFileSync(files[path.basename(u)], 'utf8'));
K.MSCTranscoder.UseFromWorkerThread = false;
K.WASMMemoryManager.LoadBinariesFromCurrentThread = true;
const base = 'http://local/loaders/ktx2/';
K.LiteTranscoder_UASTC_ASTC.WasmModuleURL = base + 'uastc_astc.wasm';
K.LiteTranscoder_UASTC_BC7.WasmModuleURL = base + 'uastc_bc7.wasm';
K.LiteTranscoder_UASTC_RGBA_UNORM.WasmModuleURL = base + 'uastc_rgba8_unorm_v2.wasm';
K.LiteTranscoder_UASTC_RGBA_SRGB.WasmModuleURL = base + 'uastc_rgba8_srgb_v2.wasm';
K.LiteTranscoder_UASTC_R8_UNORM.WasmModuleURL = base + 'uastc_r8_unorm.wasm';
K.LiteTranscoder_UASTC_RG8_UNORM.WasmModuleURL = base + 'uastc_rg8_unorm.wasm';
K.MSCTranscoder.JSModuleURL = base + 'msc_basis_transcoder.js';
K.MSCTranscoder.WasmModuleURL = base + 'msc_basis_transcoder.wasm';
K.ZSTDDecoder.WasmModuleURL = base + 'zstddec.wasm';
const dec = new K.KTX2Decoder();
const caps = {
  phone: { astc: true, etc2: true, etc1: true, s3tc: false, bptc: false, pvrtc: false },
  desktop: { astc: false, etc2: false, etc1: false, s3tc: true, bptc: true, pvrtc: false },
  none: { astc: false, etc2: false, etc1: false, s3tc: false, bptc: false, pvrtc: false },
};
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
let n = 0, bad = 0;
for (const f of process.argv.slice(2)) {
  const doc = await io.read(f);
  for (const t of doc.getRoot().listTextures()) {
    if (t.getMimeType() !== 'image/ktx2') continue;
    for (const [name, c] of Object.entries(caps)) {
      try {
        const r = await dec.decode(new Uint8Array(t.getImage()!), c, {});
        const m0 = r.mipmaps[0]; let lit = 0; if (!m0?.data) throw new Error(`no data: errors=${r.errors} transcoder=${r.transcoderName} fmt=${r.transcodedFormat}`);
        if (name === 'none') for (let i = 0; i < m0.data.length; i += 4) if (m0.data[i] + m0.data[i + 1] + m0.data[i + 2] > 0) lit++;
        const ok = m0.width > 0 && m0.data.length > 0 && (name !== 'none' || lit > 0);
        if (!ok) bad++; n++;
        console.log(`${ok ? 'ok ' : 'BAD'} ${path.basename(f)} ${t.getName() || '(unnamed)'} → ${name}: 0x${r.transcodedFormat.toString(16)} ${m0.width}x${m0.height} mips ${r.mipmaps.length} by ${r.transcoderName}${name === 'none' ? ` lit ${lit}` : ''}`);
      } catch (e) { bad++; n++; console.log(`BAD ${path.basename(f)} ${t.getName()} → ${name}: ${(e as Error).message} ${process.env.STACK ? (e as Error).stack : ""}`); }
    }
  }
}
console.log(`${n - bad} of ${n} decodes ok`);
process.exit(bad ? 1 : 0);
