// sbs — before | after sheets from edge-shots.mjs output (left = before), one JPG per crop, with each side's edge numbers.
//   node scripts/probes/sharp-edges/sbs.mjs <edges.json> <outDir> <beforeVariant> <afterVariant> [prefix]
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const require = createRequire(path.join(path.dirname(fileURLToPath(import.meta.url)), '../../../package.json'));
const sharp = require('sharp');

const [jf, out, A, B, prefix = ''] = process.argv.slice(2);
if (!jf || !out || !A || !B) { console.error('usage: sbs.mjs <edges.json> <outDir> <before> <after> [prefix]'); process.exit(2); }
fs.mkdirSync(out, { recursive: true });
const rep = JSON.parse(fs.readFileSync(jf, 'utf8'));
const dir = path.dirname(jf);
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const label = (w, text) => Buffer.from(`<svg width="${w}" height="40"><rect width="100%" height="100%" fill="#0b1117"/><text x="10" y="27" font-family="Helvetica, Arial, sans-serif" font-size="18" font-weight="600" fill="#e8eef3">${esc(text)}</text></svg>`);
for (const [prof, p] of Object.entries(rep.profiles)) {
  const a = p.variants?.[A], b = p.variants?.[B];
  if (!a || !b) continue;
  for (const k of Object.keys(a.crops)) {
    const ca = a.crops[k], cb = b.crops[k];
    if (!cb) continue;
    const ia = await sharp(path.join(dir, ca.file)).toBuffer({ resolveWithObject: true });
    const ib = await sharp(path.join(dir, cb.file)).toBuffer({ resolveWithObject: true });
    const w = ia.info.width, h = ia.info.height, gap = 8;
    const f = path.join(out, `${prefix}${rep.mode}-${prof}-${k}.jpg`);
    await sharp({ create: { width: w * 2 + gap, height: h + 40, channels: 3, background: '#0b1117' } }).composite([
      { input: ia.data, left: 0, top: 40 }, { input: ib.data, left: w + gap, top: 40 },
      { input: label(w, `before (${A}): hard ${ca.hardPer10k}, share ${ca.hardSharePct}%`), left: 0, top: 0 },
      { input: label(w, `after (${B}): hard ${cb.hardPer10k}, share ${cb.hardSharePct}%`), left: w + gap, top: 0 },
    ]).jpeg({ quality: 88 }).toFile(f);
    console.log(f);
  }
  // the whole frames, half size
  const fa = await sharp(path.join(dir, a.full)).toBuffer({ resolveWithObject: true });
  const fb = await sharp(path.join(dir, b.full)).toBuffer({ resolveWithObject: true });
  const W = Math.round(fa.info.width / 2), H = Math.round(fa.info.height / 2);
  const ra = await sharp(fa.data).resize({ width: W }).toBuffer(), rb = await sharp(fb.data).resize({ width: W }).toBuffer();
  const f = path.join(out, `${prefix}${rep.mode}-${prof}-frame.jpg`);
  await sharp({ create: { width: W * 2 + 8, height: H + 40, channels: 3, background: '#0b1117' } }).composite([
    { input: ra, left: 0, top: 40 }, { input: rb, left: W + 8, top: 40 },
    { input: label(W, `before (${A}) ${a.timing.renderMsMedian} ms`), left: 0, top: 0 }, { input: label(W, `after (${B}) ${b.timing.renderMsMedian} ms`), left: W + 8, top: 0 },
  ]).jpeg({ quality: 85 }).toFile(f);
  console.log(f);
}
