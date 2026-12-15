// sbs — before | after side-by-sides (left = before) and frame strips, for the players-cc0 evidence (read-only on the inputs)
//   node scripts/probes/players-cc0/sbs.mjs pair <before.jpg> <after.jpg> <out.jpg> [label]
//   [CX=<x> CY=<y>] node scripts/probes/players-cc0/sbs.mjs strip <out.jpg> <cropW> <cropH> <frame.jpg>...      (crops round CX,CY, left to right)
import sharp from 'sharp';
const [cmd, ...a] = process.argv.slice(2);
const label = (text, w) => Buffer.from(`<svg width="${w}" height="34"><rect width="100%" height="100%" fill="#000" opacity="0.65"/><text x="10" y="24" font-family="sans-serif" font-size="20" fill="#fff">${text}</text></svg>`);
if (cmd === 'pair') {
  const [b, f, out, name = ''] = a;
  const mb = await sharp(b).metadata(), mf = await sharp(f).metadata();
  const h = Math.min(mb.height, mf.height), w1 = Math.round(mb.width * h / mb.height), w2 = Math.round(mf.width * h / mf.height);
  const L = await sharp(b).resize(w1, h).toBuffer(), R = await sharp(f).resize(w2, h).toBuffer();
  await sharp({ create: { width: w1 + w2 + 6, height: h, channels: 3, background: '#fff' } })
    .composite([{ input: L, left: 0, top: 0 }, { input: R, left: w1 + 6, top: 0 }, { input: label(`BEFORE ${name}`, w1), left: 0, top: 0 }, { input: label(`AFTER (CC0 face rig) ${name}`, w2), left: w1 + 6, top: 0 }])
    .jpeg({ quality: 86 }).toFile(out);
} else if (cmd === 'strip') {
  const [out, cw, ch, ...frames] = a; const W = +cw, H = +ch;
  const tiles = [];
  for (const f of frames) { const m = await sharp(f).metadata(); const cx = Number(process.env.CX ?? m.width / 2), cy = Number(process.env.CY ?? m.height / 2); tiles.push(await sharp(f).extract({ left: Math.max(0, Math.round(cx - W / 2)), top: Math.max(0, Math.round(cy - H / 2)), width: Math.min(W, m.width), height: Math.min(H, m.height) }).toBuffer()); }
  await sharp({ create: { width: W * tiles.length + 4 * (tiles.length - 1), height: H, channels: 3, background: '#fff' } })
    .composite(tiles.map((t, i) => ({ input: t, left: i * (W + 4), top: 0 }))).jpeg({ quality: 86 }).toFile(out);
}
console.log('wrote', cmd === 'pair' ? a[2] : a[0]);
