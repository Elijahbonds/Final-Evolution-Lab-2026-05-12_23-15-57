// QUALITY-P6: a before / after sheet from pictures ./shots.mts took. Every picture is scaled to one width, cut at --max-h, set
// in a row under its label, and the sheet is kept under 4000 px on both sides.
//   npx tsx scripts/probes/quality-p6/sheet.mts <out.jpg> [--w=560] [--max-h=3600] "label=<png>" "label=<png>" ...
import sharp from 'sharp';

const out = process.argv[2]!;
const arg = (k: string) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const W = Number(arg('w') ?? 560); const MAXH = Number(arg('max-h') ?? 3600); const GAP = 24; const HEAD = 44;
const items = process.argv.slice(3).filter((a) => !a.startsWith('--')).map((a) => { const i = a.indexOf('='); return { label: a.slice(0, i), file: a.slice(i + 1) }; });
const tiles: { label: string; buf: Buffer; h: number }[] = [];
for (const it of items) {
  const scaled = await sharp(it.file).resize({ width: W }).toBuffer();
  const meta = await sharp(scaled).metadata();
  const h = Math.min(meta.height!, MAXH);
  tiles.push({ label: it.label, buf: await sharp(scaled).extract({ left: 0, top: 0, width: W, height: h }).toBuffer(), h });
}
const width = GAP + tiles.length * (W + GAP);
const height = HEAD + Math.max(...tiles.map((t) => t.h)) + GAP;
if (width > 4000 || height > 4000) throw new Error(`sheet would be ${width} x ${height}: over 4000 px`);
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const labels = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${HEAD}">${tiles.map((t, i) => `<text x="${GAP + i * (W + GAP)}" y="29" font-family="sans-serif" font-size="20" font-weight="700" fill="#f2f5f9">${esc(t.label)}</text>`).join('')}</svg>`;
await sharp({ create: { width, height, channels: 3, background: '#1b1f27' } })
  .composite([{ input: Buffer.from(labels), left: 0, top: 0 }, ...tiles.map((t, i) => ({ input: t.buf, left: GAP + i * (W + GAP), top: HEAD }))])
  .jpeg({ quality: 88 }).toFile(out);
console.log(out, `${width} x ${height}`);
