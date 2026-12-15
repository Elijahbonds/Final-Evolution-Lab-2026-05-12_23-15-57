// lane/env-venice: side-by-side evidence (left = before, right = after) from shots.mjs's same-frame renders.
//   node scripts/probes/env-venice/sbs.mjs <shotsDir> <runTag> <outDir>
// For each <runTag>-<view>-<profile>-off.jpg with its -on.jpg it writes <outDir>/<view>-<profile>.jpg: the frame with every Art · Venice
// knob at 0 (today's hub) on the left, the same frozen frame with the art on at the right, labelled.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(new URL('../../../package.json', import.meta.url).pathname);
const sharp = require('sharp');
const [dir, run, out] = process.argv.slice(2);
if (!dir || !run || !out) { console.error('usage: sbs.mjs <shotsDir> <runTag> <outDir>'); process.exit(2); }
fs.mkdirSync(out, { recursive: true });
const label = (w, text) => Buffer.from(`<svg width="${w}" height="44"><rect width="${w}" height="44" fill="rgba(0,0,0,0.6)"/><text x="14" y="30" font-family="sans-serif" font-size="24" font-weight="700" fill="#fff">${text}</text></svg>`);
for (const f of fs.readdirSync(dir).filter((x) => x.startsWith(`${run}-`) && x.endsWith('-off.jpg'))) {
  const on = f.replace(/-off\.jpg$/, '-on.jpg');
  if (!fs.existsSync(path.join(dir, on))) continue;
  const key = f.slice(run.length + 1).replace(/-off\.jpg$/, '');
  const a = sharp(path.join(dir, f)), m = await a.metadata();
  const H = Math.min(m.height, 900), W = Math.round((m.width * H) / m.height);
  const L = await sharp(path.join(dir, f)).resize(W, H).composite([{ input: label(W, `BEFORE · ${key}`), top: 0, left: 0 }]).toBuffer();
  const R = await sharp(path.join(dir, on)).resize(W, H).composite([{ input: label(W, `AFTER · ${key}`), top: 0, left: 0 }]).toBuffer();
  await sharp({ create: { width: W * 2 + 8, height: H, channels: 3, background: '#000' } }).composite([{ input: L, left: 0, top: 0 }, { input: R, left: W + 8, top: 0 }]).jpeg({ quality: 84 }).toFile(path.join(out, `${key}.jpg`));
  console.log(`${key}.jpg`);
}
