// sbs — before | after sheets from pres-shots.mjs output (left = before), one JPG per still and profile, each side captioned.
//   node scripts/probes/variety-presentation/sbs.mjs <rawDir> <outDir> [before=before] [after=after] [mode=threevthree]
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const require = createRequire(path.join(path.dirname(fileURLToPath(import.meta.url)), '../../../package.json'));
const sharp = require('sharp');

const [raw, out, A = 'before', B = 'after', MODE = 'threevthree'] = process.argv.slice(2);
if (!raw || !out) { console.error('usage: sbs.mjs <rawDir> <outDir> [before] [after] [mode]'); process.exit(2); }
fs.mkdirSync(out, { recursive: true });
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const label = (w, text) => Buffer.from(`<svg width="${w}" height="40"><rect width="100%" height="100%" fill="#0b1117"/><text x="10" y="27" font-family="Helvetica, Arial, sans-serif" font-size="18" font-weight="600" fill="#e8eef3">${esc(text)}</text></svg>`);
const made = [];
for (const prof of ['desktop', 'phone']) {
  for (const shot of ['lineup', 'lineup-close', 'sweat-start', 'sweat-late', 'intro', 'celebrate', 'court']) {
    const fa = path.join(raw, `${MODE}-${prof}-${A}-${shot}.jpg`), fb = path.join(raw, `${MODE}-${prof}-${B}-${shot}.jpg`);
    if (!fs.existsSync(fa) || !fs.existsSync(fb)) continue;
    const ma = await sharp(fa).metadata();
    const w = prof === 'phone' ? 520 : 960; const h = Math.round((ma.height / ma.width) * w);
    const ia = await sharp(fa).resize(w, h).toBuffer(), ib = await sharp(fb).resize(w, h).toBuffer();
    const f = path.join(out, `${prof}-${shot}.jpg`);
    await sharp({ create: { width: w * 2 + 8, height: h + 40, channels: 3, background: '#0b1117' } })
      .composite([
        { input: label(w, `BEFORE (${A}) — ${prof} ${shot}`), left: 0, top: 0 }, { input: label(w, `AFTER (${B}) — ${prof} ${shot}`), left: w + 8, top: 0 },
        { input: ia, left: 0, top: 40 }, { input: ib, left: w + 8, top: 40 },
      ]).jpeg({ quality: 80 }).toFile(f);
    made.push(path.basename(f));
  }
}
console.log('sheets:', made.join(', '));
