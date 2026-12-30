// Lays shots.mjs's pictures out old beside new, one sheet per form:  node scripts/probes/one-face/sheet.mjs <shots dir> <out dir>
import sharp from 'sharp';
import fs from 'node:fs';
const [IN, OUT] = process.argv.slice(2); fs.mkdirSync(OUT, { recursive: true });
const label = (t, w) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="40"><rect width="100%" height="100%" fill="#14161a"/><text x="12" y="27" font-family="sans-serif" font-size="18" fill="#f2efe8">${t}</text></svg>`);
for (const [i, form] of ['computer', 'phone'].entries()) {
  const W = form === 'phone' ? 390 : 760, imgs = await Promise.all(['old', 'new'].map((s) => sharp(`${IN}/${form}-${s}.png`).resize(W).toBuffer({ resolveWithObject: true }))), H = Math.max(...imgs.map((m) => m.info.height));
  const out = `${OUT}/${i + 1}-${form}-old-beside-new.jpg`;
  await sharp({ create: { width: W * 2 + 8, height: H + 40, channels: 3, background: '#14161a' } }).composite([
    { input: label(`People, ui.oneFace: ${form} width. Left: today (0). Right: the shared face (1).`.slice(0, form === 'phone' ? 200 : 200), W * 2 + 8), left: 0, top: 0 },
    { input: imgs[0].data, left: 0, top: 40 }, { input: imgs[1].data, left: W + 8, top: 40 },
  ]).jpeg({ quality: 88 }).toFile(out); console.log(out);
}
