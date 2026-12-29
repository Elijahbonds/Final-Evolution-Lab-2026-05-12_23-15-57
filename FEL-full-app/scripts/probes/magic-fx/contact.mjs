// MAGIC-FX contact sheets: puts film.mts's pictures together, today above new, one column a beat.
//   node scripts/probes/magic-fx/contact.mjs <film dir> <out.jpg> <view> <act,act,...> [cell width] [crop: 0..1 of the picture's middle kept] [beats kept, e.g. travel,hit]
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const sharp = createRequire(import.meta.url)('sharp');
const [dir, out, view, acts, cw = '480', crop = '1', beats = ''] = process.argv.slice(2), W = Number(cw), K = Number(crop), all = fs.readdirSync(dir), rows = [];
for (const act of acts.split(',')) for (const side of ['today', 'new']) { const f = all.filter((n) => new RegExp(`^${view}-${side}-${act}-\\d+-`).test(n) && (!beats || beats.split(',').includes(n.replace(/\.jpg$/, '').split('-').pop()))).sort(); if (f.length) rows.push({ act, side, f }); }
if (!rows.length) { console.error('no pictures for', view, acts); process.exit(1); }
const m = await sharp(path.join(dir, rows[0].f[0])).metadata(), w = Math.round(m.width * K), h = Math.round(m.height * K), H = Math.round(W * h / w), parts = [];
await Promise.all(rows.flatMap((r, y) => r.f.map(async (n, x) => {
  const beat = n.replace(/\.jpg$/, '').split('-').pop(), label = `${r.act}  ${r.side.toUpperCase()}  ${beat}`, svg = `<svg width="${W}" height="${H}"><rect width="${label.length * 7 + 14}" height="20" fill="${r.side === 'new' ? '#14532d' : '#1f2937'}"/><text x="7" y="14" font-family="sans-serif" font-size="13" fill="#fff">${label}</text></svg>`;
  const input = await sharp(path.join(dir, n)).extract({ left: Math.round((m.width - w) / 2), top: Math.round((m.height - h) / 2), width: w, height: h }).resize(W, H).composite([{ input: Buffer.from(svg) }]).toBuffer(); parts.push({ input, left: x * W, top: y * H });
})));
const make = (quality) => sharp({ create: { width: W * Math.max(...rows.map((r) => r.f.length)), height: H * rows.length, channels: 3, background: '#111' } }).composite(parts).jpeg({ quality, mozjpeg: true }).toBuffer();
let q = 84, b = await make(q); while (b.length > 395000 && q > 40) b = await make(q -= 8); fs.writeFileSync(out, b); console.log(out, Math.round(b.length / 1024), 'KB', 'quality', q);
