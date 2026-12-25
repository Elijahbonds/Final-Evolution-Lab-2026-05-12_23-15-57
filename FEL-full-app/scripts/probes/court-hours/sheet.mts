// court-hours: one before | after contact sheet per court, from shots.mts's pictures (drawn in a browser canvas: no image library).
//   BEFORE=<dir> AFTER=<dir> OUT=<dir> LOCATIONS=rooftop,orbit,blossom,canopy,venice npx tsx scripts/probes/court-hours/sheet.mts
// Rows: a phone held sideways at the start and at the end of a game, then the desktop the same; a row whose pictures are missing is left out.
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import { chromiumExe } from '../_chromium.mts';
const B = process.env.BEFORE!, A = process.env.AFTER!, OUT = process.env.OUT!, MODE = process.env.MODE ?? 'onevone';
const NAMES: Record<string, string> = { venice: 'Venice Beach Court (unchanged)', blossom: 'Blossom Park', orbit: 'Orbit', canopy: 'Canopy Court', rooftop: 'Night Rooftop' };
const b = await chromium.launch({ executablePath: chromiumExe() });
const p = await b.newPage();
for (const place of (process.env.LOCATIONS ?? 'rooftop,orbit,blossom,canopy,venice').split(',')) {
  const rows: { label: string; before: string; after: string }[] = [];
  for (const [prof, what] of [['landscape', 'phone, sideways'], ['desktop', 'desktop']] as const) for (const [stop, when] of [['start', 'start of a game'], ['dusk', 'end of a game']] as const) {
    const f = (dir: string, tag: string): string => `${dir}/${tag}-${MODE}-${place}-${prof}-${stop}.png`;
    if (fs.existsSync(f(B, 'before')) && fs.existsSync(f(A, 'after'))) rows.push({ label: `${what} · ${when}`, before: 'data:image/png;base64,' + fs.readFileSync(f(B, 'before')).toString('base64'), after: 'data:image/png;base64,' + fs.readFileSync(f(A, 'after')).toString('base64') });
  }
  if (!rows.length) { console.log(`${place}: no pictures`); continue; }
  const url = await p.evaluate(async ({ rows, title }) => {
    const W = 844, PAD = 14, HEAD = 64, LAB = 30;
    const imgs = await Promise.all(rows.flatMap((r) => [r.before, r.after]).map((u) => new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = u; })));
    const hs = rows.map((_, k) => Math.round(W * imgs[k * 2].height / imgs[k * 2].width));
    const c = document.createElement('canvas'); c.width = PAD * 3 + W * 2; c.height = HEAD + hs.reduce((a, h) => a + h + LAB + PAD, 0);
    const g = c.getContext('2d')!; g.fillStyle = '#14161c'; g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = '#fff'; g.font = '600 24px system-ui, sans-serif'; g.fillText(title, PAD, 30);
    g.font = '600 16px system-ui, sans-serif'; g.fillStyle = '#9fb0c8'; g.fillText('BEFORE (the golden hour on every court)', PAD, 54); g.fillText('AFTER (court.ownLight 1: the court\'s own hour)', PAD * 2 + W, 54);
    let y = HEAD;
    rows.forEach((r, k) => { g.fillStyle = '#d8dee8'; g.font = '500 15px system-ui, sans-serif'; g.fillText(r.label, PAD, y + 20); y += LAB; g.drawImage(imgs[k * 2], PAD, y, W, hs[k]); g.drawImage(imgs[k * 2 + 1], PAD * 2 + W, y, W, hs[k]); y += hs[k] + PAD; });
    return c.toDataURL('image/png');
  }, { rows, title: `${NAMES[place] ?? place} — 1v1` });
  fs.writeFileSync(`${OUT}/sheet-${place}.png`, Buffer.from(url.split(',')[1], 'base64'));
  console.log(`${place}: ${OUT}/sheet-${place}.png (${rows.length} rows)`);
}
await b.close();
process.exit(0);
