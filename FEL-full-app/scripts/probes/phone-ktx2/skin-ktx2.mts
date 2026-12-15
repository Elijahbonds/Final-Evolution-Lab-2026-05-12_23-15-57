// PHONE-KTX2: the skin library's photographed map (public/models/skins/<key>.jpg, 2048²: what desktop wears; a phone wears the
// `-1024.jpg` twin, playerIdentity skinMapUrl) encoded to KTX2 with the art pipeline's encoder (scripts/art/ktx2Map.mts), so the
// close-up can show what a phone would draw with it. A probe input, not a shipped file.
//   npx tsx scripts/probes/phone-ktx2/skin-ktx2.mts <outDir> <key> <encode...>      e.g. light-male uastc-rdo:1 etc1s:255
//
// lane/phone-skin2048 (2026-12-15): `--ship` bakes the SHIPPED phone files instead: every skin of the library
// (public/models/skins/manifest.json) as `public/models/skins/<key>-2048.ktx2` in the encode `PHONE_SKIN_ENCODE` (UASTC + zstd, RDO 1:
// the encode phone-ktx2 measured at 49.6 dB on the phone face, 2328 KB), worn on phones behind `art.phoneSkin2048`
// (lib/babylon/core/phoneSkinMap.ts). Deterministic (sharp runs one thread). The detail normal is not re-encoded: it is not the face's
// colour, and stays the 1024 JPEG.
//   npx tsx scripts/probes/phone-ktx2/skin-ktx2.mts --ship [public/models/skins]
import fs from 'node:fs';
import path from 'node:path';
import { encodeMapKtx2, parseColorEncode } from '../../art/ktx2Map.mts';
import * as skinUrlNs from '../../../lib/babylon/core/phoneSkinUrl.ts';
// a .ts beside this .mts loads as CommonJS under tsx: its exports arrive on the namespace or its default (as lod-build.mts reads lodSpec.ts)
const skinUrl = ((skinUrlNs as { default?: typeof skinUrlNs }).default ?? skinUrlNs);
const { PHONE_SKIN_ENCODE, phoneSkinKtx2Url } = skinUrl;

const args = process.argv.slice(2);
if (args[0] === '--ship') {
  const dir = args[1] ?? 'public/models/skins';
  const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8')) as { skins: { key: string; albedo: string }[] };
  let total = 0;
  for (const s of manifest.skins) {
    const t0 = Date.now();
    const src = new Uint8Array(fs.readFileSync(path.join(dir, `${s.key}.jpg`)));
    const b = await encodeMapKtx2(src, 2048, 'color', parseColorEncode(PHONE_SKIN_ENCODE));
    const f = path.join(dir, path.basename(phoneSkinKtx2Url(s.albedo)!)); fs.writeFileSync(f, b); total += b.byteLength;
    console.log(`${f}: ${b.byteLength} B = ${Math.round(b.byteLength / 1024)} KB (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
  }
  console.log(`total ${total} B = ${(total / 1048576).toFixed(2)} MB for ${manifest.skins.length} skins (${PHONE_SKIN_ENCODE})`);
} else {
  const [out, key, ...encs] = args;
  fs.mkdirSync(out, { recursive: true });
  const src = new Uint8Array(fs.readFileSync(path.join('public/models/skins', `${key}.jpg`)));
  for (const e of encs) {
    const t0 = Date.now();
    const b = await encodeMapKtx2(src, 2048, 'color', parseColorEncode(e));
    const f = path.join(out, `${key}.${e.replace(/:/g, '_')}.ktx2`); fs.writeFileSync(f, b);
    console.log(`${f}: ${Math.round(b.byteLength / 1024)} KB (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
  }
}
