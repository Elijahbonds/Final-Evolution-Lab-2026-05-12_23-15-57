// lane/travel: what a phone's city frame costs from the air. At each stop: a full turn of the camera on the street, then flying at 12, 40 and 100 m,
// the worst draws and active meshes of each, against the `city` row of mobileBudget.json. The page of film.mjs (entry.tsx), virtual clock.
//   PLANE=1: only the plane: parked beside you on the street, and flown over the stop.
//   WING=1: with your partner carrying you.
//   PORT=3996 node scripts/probes/travel/cost.mjs <site> <out.json> <portrait|landscape> [stop,stop]
// Read-only: nothing here ships.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const { chromium } = createRequire(path.join(HERE, '../../../package.json'))('playwright-core');
const [site, out, profile = 'portrait', only = ''] = process.argv.slice(2);
const PORT = process.env.PORT ?? '3996', FEEL = { 'travel.flow': 1, 'travel.plane': 1, 'travel.whistle': process.env.WING ? 1 : 0, ...JSON.parse(process.env.FEEL ?? '{}') };
const srv = spawn(process.execPath, [path.join(HERE, '../hoops-gap/serve.mjs'), site, PORT], { stdio: 'ignore' });
process.on('exit', () => { try { srv.kill(); } catch { /* gone */ } });
await new Promise((r) => setTimeout(r, 600));
const INIT = `(() => { let vt = performance.now(), last = -1; const raf = window.requestAnimationFrame.bind(window); performance.now = () => vt;
  window.requestAnimationFrame = (cb) => raf((ts) => { if (ts !== last) { last = ts; vt += 1000 / 60; } cb(vt); }); window.__name = window.__name || function (f) { return f; }; })()`;
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_EXE ?? '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const ctx = await b.newContext({ viewport: profile === 'portrait' ? { width: 390, height: 844 } : { width: 844, height: 390 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
await ctx.addInitScript({ content: INIT });
const page = await ctx.newPage();
await page.goto(`http://127.0.0.1:${PORT}/travel.html?mode=city&perf=off&at=market&feel=${encodeURIComponent(JSON.stringify(FEEL))}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
for (let i = 0; i < 240 && (await page.evaluate(() => window.__phase)) !== 'playing'; i++) {
  await page.evaluate(() => { if (window.__phase === 'ready' || window.__phase === 'paused') for (const p of [true, false]) window.__bus.emit({ t: 'button', btn: 'START', pressed: p }); });
  await page.waitForTimeout(400);
}
await page.evaluate(() => {
  const dev = window.__FEL_DEV__, scene = dev.scene, e = scene.getEngine(), si = dev.instrument();
  e.setHardwareScalingLevel(e.getHardwareScalingLevel() * 12);   // counts only
  const R = (window.__R = { f: 0, d: 0, m: 0, y: 0 });
  e.onEndFrameObservable.add(() => { R.f++; R.d = Math.max(R.d, si.drawCallsCounter.current); R.m = Math.max(R.m, scene.getActiveMeshes().length); R.y = window.__CITY__.state().y; });
});
const stops = only ? only.split(',') : await page.evaluate(() => window.__CITY__.stops());
const frames = async (n) => { const a = await page.evaluate(() => window.__R.f); await page.waitForFunction((k) => window.__R.f >= k, a + n, { polling: 20, timeout: 120000 }); };
const btn = (k, p) => page.evaluate(([q, v]) => window.__bus.emit({ t: 'button', btn: q, pressed: v }), [k, p]);
const turn = async () => {
  await page.evaluate(() => window.__bus.emit({ t: 'stick', side: 'R', x: 1, y: 0 }));
  await frames(20); await page.evaluate(() => { window.__R.d = 0; window.__R.m = 0; });
  await frames(200);
  const r = await page.evaluate(() => ({ d: window.__R.d, m: window.__R.m, y: Math.round(window.__R.y) }));
  await page.evaluate(() => window.__bus.emit({ t: 'stick', side: 'R', x: 0, y: 0 }));
  return r;
};
const rows = [];
if (process.env.PLANE) for (const s of stops) {
  await page.evaluate((id) => window.__CITY__.travel(id), s); await frames(40);
  // parked 6 m ahead of you, then flown round and round over the stop with the camera turning
  await page.evaluate(() => { const p = window.__CITY__.plane(), q = window.__CITY__.state(); p.s.pos.set(q.x, q.y, q.z + 5); });
  await frames(20); const parked = await turn();
  await page.evaluate(() => { const p = window.__CITY__.plane(), q = window.__CITY__.state(); window.__AT = [q.x, q.z]; p.getIn(); }); await frames(60);
  const row = { stop: s, parked };
  for (const h of [15, 40]) {
    await page.evaluate((y) => { const p = window.__CITY__.plane(); p.mode = 'air'; p.creep = 1; p.s.pos.set(window.__AT[0], y, window.__AT[1]); p.s.speed = 20; window.__bus.emit({ t: 'stick', side: 'L', x: 1, y: 0 }); }, h);
    row[`flown${h}`] = await turn();
  }
  await page.evaluate(() => { window.__bus.emit({ t: 'stick', side: 'L', x: 0, y: 0 }); const p = window.__CITY__.plane(); p.s.pos.y = 0; p.mode = 'roll'; p.s.speed = 0; p.getOut(); }); await frames(40);
  rows.push(row); console.log(profile, s, ['parked', 'flown15', 'flown40'].map((k) => `${k} ${row[k].d}/${row[k].m} (y ${row[k].y})`).join('  '));
} else for (const s of stops) {
  await btn('L1', true); for (let i = 0; i < 60 && (await page.evaluate(() => window.__CITY__.state().y)) > 0.05; i++) await frames(20); await btn('L1', false);
  await page.evaluate((id) => window.__CITY__.travel(id), s); await frames(60);
  const row = { stop: s, street: await turn() };
  await btn('A', true); await frames(10); await btn('A', false); await frames(4); await btn('A', true);
  if (process.env.WING) for (let i = 0; i < 2; i++) { await page.evaluate(() => { for (const p of [true, false]) window.__bus.emit({ t: 'dpad', dir: 'down', pressed: p }); }); await frames(60); }
  for (const h of [12, 40, 100]) {
    for (let i = 0; i < 80 && (await page.evaluate(() => window.__CITY__.state().y)) < h; i++) await frames(10);
    await btn('A', false); row[`at${h}`] = await turn(); await btn('A', true);
  }
  await btn('A', false);
  if (process.env.WING) { await btn('L1', true); for (let i = 0; i < 80 && (await page.evaluate(() => window.__CITY__.state().y)) > 0.05; i++) await frames(10); await btn('L1', false); row.ridden = await turn(); console.log('  on its back on the street', `${row.ridden.d}/${row.ridden.m}`, await page.evaluate(() => window.__travelUi.getSnapshot().way)); }
  rows.push(row); console.log(s, ['street', 'at12', 'at40', 'at100'].map((k) => `${k} ${row[k].d}/${row[k].m} (y ${row[k].y})`).join('  '));
}
const cap = JSON.parse(fs.readFileSync(path.join(HERE, '../../../lib/babylon/config/mobileBudget.json'), 'utf8')).modes.city.budget;
if (process.env.PLANE) { fs.writeFileSync(out, JSON.stringify({ profile, cap, rows }, null, 1)); await b.close(); process.exit(0); }
const worst = (k) => `${Math.max(...rows.map((r) => r[k].d))}/${Math.max(...rows.map((r) => r[k].m))}`;
console.log(profile, 'worst: street', worst('street'), 'at 12 m', worst('at12'), 'at 40 m', worst('at40'), 'at 100 m', worst('at100'), `row ${cap.drawCalls}/${cap.activeMeshes}`);
fs.writeFileSync(out, JSON.stringify({ profile, cap, rows }, null, 1));
await b.close(); process.exit(0);
