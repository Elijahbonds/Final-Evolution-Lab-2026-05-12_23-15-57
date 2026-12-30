// Takes the test scene's pictures, today's models and the nature set from the same spots, and writes what each costs.
//   node scripts/probes/rich-nature/build.mjs <site> && OUT=<dir> SITE=<site> npx tsx scripts/probes/rich-nature/shots.mts
//   PAGE=nature|street  VIEWS=promenade,park  SIDES=old,new  FORMS=computer,phone  SWAY=1 (also: does the wind move it; today's models are the control)
// No frame times: this rig draws in software, so a time here says nothing about a phone. Counts and sizes only.
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromiumExe } from '../_chromium.mts';
const E = process.env, APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..'), OUT = E.OUT!, PORT = Number(E.PORT ?? 4017); fs.mkdirSync(OUT, { recursive: true });
const PAGE = E.PAGE ?? 'nature', VIEWS = (E.VIEWS ?? (PAGE === 'street' ? 'walk,seat,stop,square,far' : 'promenade,park,beach,ground,square,wide')).split(','), SIDES = (E.SIDES ?? 'old,new').split(','), FORMS = (E.FORMS ?? 'computer,phone').split(',');
const FORM: Record<string, { tier: string; w: number; h: number }> = { computer: { tier: 'desktop', w: 1280, h: 720 }, phone: { tier: 'mobile', w: 844, h: 390 } };
const server = spawn(process.execPath, [path.join(APP, 'scripts/probes/hoops-gap/serve.mjs'), E.SITE!, String(PORT)], { stdio: 'ignore' }); process.on('exit', () => server.kill()); await new Promise((r) => setTimeout(r, 1200));
const b = await chromium.launch({ executablePath: chromiumExe(), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 1280, height: 720 } });
await p.addInitScript('window.__name = (f) => f'); p.on('pageerror', (e) => console.log('PAGEERROR', String(e).slice(0, 600))); p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log(m.text().slice(0, 500)); });
await p.goto(`http://127.0.0.1:${PORT}/${PAGE}.html`); p.setDefaultTimeout(600000);
const log: Record<string, unknown> = {};
for (const form of FORMS) for (const side of SIDES) {
  const f = FORM[form], t = Date.now(), r = await p.evaluate(`window.shot(${JSON.stringify({ on: side === 'new', tier: f.tier, views: VIEWS, w: f.w, h: f.h })})`) as Record<string, { url?: string }>;
  for (const v of VIEWS) { const one = r[v]; fs.writeFileSync(path.join(OUT, `${form}-${v}-${side}.jpg`), Buffer.from(one.url!.split(',')[1], 'base64')); delete one.url; }
  log[`${form}-${side}`] = r; console.log(form, side, Date.now() - t, 'ms');
}
if (E.SWAY === '1' && PAGE === 'nature') for (const side of SIDES) { log[`sway-${side}`] = await p.evaluate(`window.sway(${JSON.stringify({ on: side === 'new', tier: 'desktop' })})`); console.log('share of the picture the wind moved in a second,', side, log[`sway-${side}`]); }
fs.writeFileSync(path.join(OUT, 'cost.json'), JSON.stringify(log, null, 1)); await b.close(); process.exit(0);
