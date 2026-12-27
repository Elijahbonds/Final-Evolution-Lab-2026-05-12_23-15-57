// The tattoo set on a skin-coloured sheet, to look at: npx tsx scripts/probes/builder-bar/art-sheet.ts <out.jpg>
import sharp from 'sharp';
import { TATTOO_ART } from '../../../lib/creator/look/doc';
import { inkArt, sampleInk } from '../../../lib/babylon/creator/paint/tattooArt';
const C = 300, W = 6, H = Math.ceil(TATTOO_ART.length / W), buf = Buffer.alloc(C * W * C * H * 3), s = new Float32Array(3);
const t0 = performance.now(); let worst = 0;
TATTOO_ART.forEach((id, k) => {
  const a = performance.now(); const A = inkArt(id); worst = Math.max(worst, performance.now() - a);
  for (let y = 0; y < C; y++) for (let x = 0; x < C; x++) {
    const o = (((k / W) | 0) * C + y) * C * W * 3 + ((k % W) * C + x) * 3, z = A.tile ? 1.5 : 1.04;
    s.fill(0); sampleInk(A, ((x + 0.5) / C * 2 - 1) * z, -((y + 0.5) / C * 2 - 1) * z, s);
    const col = k % 2 ? 1 : 0, skin = [214, 168, 138], ca = [178, 44, 40], cb = [52, 104, 70];
    for (let c = 0; c < 3; c++) { let v = skin[c]; if (col) { v += (ca[c] * v / 235 - v) * s[1] * 0.85; v += (cb[c] * v / 235 - v) * s[2] * 0.85; } buf[o + c] = v * (1 - s[0] * 0.86) + 20 * s[0] * 0.86; }
  }
});
console.log('ms', (performance.now() - t0).toFixed(0), 'worst', worst.toFixed(0));
void sharp(buf, { raw: { width: C * W, height: C * H, channels: 3 } }).jpeg({ quality: 88 }).toFile(process.argv[2]);
