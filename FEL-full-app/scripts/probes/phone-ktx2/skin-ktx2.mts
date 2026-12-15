// PHONE-KTX2: the skin library's photographed map (public/models/skins/<key>.jpg, 2048²: what desktop wears; a phone wears the
// `-1024.jpg` twin, playerIdentity skinMapUrl) encoded to KTX2 with the art pipeline's encoder (scripts/art/ktx2Map.mts), so the
// close-up can show what a phone would draw with it. A probe input, not a shipped file.
//   npx tsx scripts/probes/phone-ktx2/skin-ktx2.mts <outDir> <key> <encode...>      e.g. light-male uastc-rdo:1 etc1s:255
import fs from 'node:fs';
import path from 'node:path';
import { encodeMapKtx2, parseColorEncode } from '../../art/ktx2Map.mts';
const [out, key, ...encs] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const src = new Uint8Array(fs.readFileSync(path.join('public/models/skins', `${key}.jpg`)));
for (const e of encs) {
  const t0 = Date.now();
  const b = await encodeMapKtx2(src, 2048, 'color', parseColorEncode(e));
  const f = path.join(out, `${key}.${e.replace(/:/g, '_')}.ktx2`); fs.writeFileSync(f, b);
  console.log(`${f}: ${Math.round(b.byteLength / 1024)} KB (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
}
