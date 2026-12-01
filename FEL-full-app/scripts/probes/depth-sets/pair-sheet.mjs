// DEPTH-SETS: a before/after sheet — each row one place, the BEFORE picture left and the AFTER right, scaled to one height,
// labelled. Optional crop (x,y,w,h in the source pixels) to look closer.
//   node scripts/probes/depth-sets/pair-sheet.mjs <out.jpg> <rowHeight> [--crop=x,y,w,h] "<label>=<before.jpg>|<after.jpg>" ...
import sharp from 'sharp';
const args = process.argv.slice(2);
const out = args.shift(), H = Number(args.shift());
const cropArg = args.find((a) => a.startsWith('--crop='));
const crop = cropArg ? cropArg.slice(7).split(',').map(Number) : null;
const rows = args.filter((a) => !a.startsWith('--')).map((a) => { const i = a.indexOf('='); const [b, f] = a.slice(i + 1).split('|'); return { label: a.slice(0, i), b, f }; });
if (!out || !H || !rows.length) { console.error('usage: pair-sheet.mjs <out.jpg> <rowHeight> [--crop=x,y,w,h] "<label>=<before>|<after>" ...'); process.exit(2); }
const tile = async (f) => {
  let s = sharp(f);
  if (crop) s = s.extract({ left: crop[0], top: crop[1], width: crop[2], height: crop[3] });
  const buf = await s.resize({ height: H }).jpeg().toBuffer();
  const m = await sharp(buf).metadata();
  return { buf, w: m.width };
};
const LBL = 26, GAP = 8;
const built = [];
for (const r of rows) built.push({ ...r, tb: await tile(r.b), tf: await tile(r.f) });
const W = Math.max(...built.map((r) => r.tb.w + r.tf.w + GAP));
const total = built.length * (H + LBL + GAP);
const comps = [];
built.forEach((r, i) => {
  const y = i * (H + LBL + GAP);
  const esc = (t) => t.replace(/[<>&]/g, '');
  const svg = Buffer.from(`<svg width="${W}" height="${LBL}"><text x="6" y="19" font-family="sans-serif" font-size="17" fill="#eee">${esc(r.label)} — before</text><text x="${r.tb.w + GAP + 6}" y="19" font-family="sans-serif" font-size="17" fill="#eee">after</text></svg>`);
  comps.push({ input: svg, left: 0, top: y }, { input: r.tb.buf, left: 0, top: y + LBL }, { input: r.tf.buf, left: r.tb.w + GAP, top: y + LBL });
});
await sharp({ create: { width: W, height: total, channels: 3, background: '#141414' } }).composite(comps).jpeg({ quality: 84 }).toFile(out);
console.log(out);
