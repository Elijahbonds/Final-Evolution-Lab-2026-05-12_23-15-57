// Pictures of /dev/one-face, old and new, at a phone and a computer width. Needs `next dev -p 4031` running:  node scripts/probes/one-face/shots.mjs <out dir>
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const out = process.argv[2]; fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
for (const [form, vp] of [['computer', { width: 760, height: 1200 }], ['phone', { width: 390, height: 1200 }]]) for (const side of ['old', 'new']) {
  const p = await b.newPage({ viewport: vp, deviceScaleFactor: 2 }); p.setDefaultTimeout(240000);
  await p.goto(`http://127.0.0.1:4031/dev/one-face?side=${side}`, { waitUntil: 'networkidle' }); await p.waitForSelector('[data-sheet-ready]'); await p.waitForTimeout(1500);
  const h = await p.evaluate(() => document.querySelector('[data-sheet-ready]').getBoundingClientRect().bottom + 16);
  await p.screenshot({ path: `${out}/${form}-${side}.png`, clip: { x: 0, y: 0, width: vp.width, height: Math.min(1200, h) } }); await p.close(); console.log(form, side, h);
}
await b.close();
