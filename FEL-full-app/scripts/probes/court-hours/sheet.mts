// court-hours: one before | after contact sheet per court, from shots.mts's pictures (drawn in a browser canvas: no image library).
//   BEFORE=<dir> AFTER=<dir> OUT=<dir> LOCATIONS=rooftop,orbit,blossom,canopy,venice npx tsx scripts/probes/court-hours/sheet.mts
// Rows: 1v1 on a phone held sideways at the start and at the end of a game, the same held upright (both stops side by side in each
// half), the desktop, then 3v3 on a phone held sideways; a row whose pictures are missing is left out.
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import { chromiumExe } from '../_chromium.mts';
const B = process.env.BEFORE!, A = process.env.AFTER!, OUT = process.env.OUT!, MODE = process.env.MODE ?? 'onevone';
const NAMES: Record<string, string> = { venice: 'Venice Beach Court (unchanged)', blossom: 'Blossom Park', orbit: 'Orbit', canopy: 'Canopy Court', rooftop: 'Night Rooftop' };
const b = await chromium.launch({ executablePath: chromiumExe() });
const p = await b.newPage();
for (const place of (process.env.LOCATIONS ?? 'rooftop,orbit,blossom,canopy,venice').split(',')) {
  const rows: { label: string; before: string[]; after: string[] }[] = [];
  const uri = (f: string): string => 'data:image/png;base64,' + fs.readFileSync(f).toString('base64');
  for (const [mode, prof, what] of [['onevone', 'landscape', '1v1 · phone, sideways'], ['onevone', 'portrait', '1v1 · phone, upright'], ['onevone', 'desktop', '1v1 · desktop'], ['threevthree', 'landscape', '3v3 · phone, sideways']] as const) {
    const f = (dir: string, tag: string, stop: string): string => `${dir}/${tag}-${mode}-${place}-${prof}-${stop}.png`;
    const have = (stop: string): boolean => fs.existsSync(f(B, 'before', stop)) && fs.existsSync(f(A, 'after', stop));
    if (prof === 'portrait') { if (have('start') && have('dusk')) rows.push({ label: `${what} · start of a game, end of a game`, before: [uri(f(B, 'before', 'start')), uri(f(B, 'before', 'dusk'))], after: [uri(f(A, 'after', 'start')), uri(f(A, 'after', 'dusk'))] }); continue; }
    for (const [stop, when] of [['start', 'start of a game'], ['dusk', 'end of a game']] as const) if (have(stop)) rows.push({ label: `${what} · ${when}`, before: [uri(f(B, 'before', stop))], after: [uri(f(A, 'after', stop))] });
  }
  if (!rows.length) { console.log(`${place}: no pictures`); continue; }
  const url = await p.evaluate(async ({ rows, title }) => {
    const W = 844, PAD = 14, HEAD = 64, LAB = 30;
    // (no named helper in here: tsx wraps one in __name(), which the page does not have)
    const R = await Promise.all(rows.map(async (r) => ({ label: r.label, b: await Promise.all(r.before.map((u) => new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = u; }))), a: await Promise.all(r.after.map((u) => new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = u; }))) })));
    // a half holds one picture at its full width, or two upright ones side by side
    const hs = R.map((r) => { const n = r.b.length, w = (W - (n - 1) * PAD) / n; return Math.round(w * r.b[0].height / r.b[0].width); });
    const c = document.createElement('canvas'); c.width = PAD * 3 + W * 2; c.height = HEAD + hs.reduce((a, h) => a + h + LAB + PAD, 0);
    const g = c.getContext('2d')!; g.fillStyle = '#14161c'; g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = '#fff'; g.font = '600 24px system-ui, sans-serif'; g.fillText(title, PAD, 30);
    g.font = '600 16px system-ui, sans-serif'; g.fillStyle = '#9fb0c8'; g.fillText('BEFORE (court.ownLight 0: the golden hour on every court)', PAD, 54); g.fillText('AFTER (court.ownLight 1: the court\'s own hour)', PAD * 2 + W, 54);
    let y = HEAD;
    R.forEach((r, k) => { g.fillStyle = '#d8dee8'; g.font = '500 15px system-ui, sans-serif'; g.fillText(r.label, PAD, y + 20); y += LAB;
      [r.b, r.a].forEach((half, side) => { const n = half.length, w = (W - (n - 1) * PAD) / n; half.forEach((im, i) => g.drawImage(im, PAD + side * (W + PAD) + i * (w + PAD), y, w, hs[k])); });
      y += hs[k] + PAD; });
    return c.toDataURL('image/png');
  }, { rows, title: NAMES[place] ?? place });
  fs.writeFileSync(`${OUT}/sheet-${place}.png`, Buffer.from(url.split(',')[1], 'base64'));
  console.log(`${place}: ${OUT}/sheet-${place}.png (${rows.length} rows)`);
}
await b.close();
process.exit(0);
