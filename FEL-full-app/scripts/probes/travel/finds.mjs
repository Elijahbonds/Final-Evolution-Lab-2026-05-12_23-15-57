// lane/travel, travel.finds: Floodlight Hill's line of sky rings flown on the real page (a phone's size), then the city's map; pictures and what the page said.
//   PORT=3991 node scripts/probes/travel/finds.mjs <site> <outDir>     (site: node scripts/probes/seams/build.mjs <site>, and its tw.css). Read-only: nothing here ships.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const HERE = path.dirname(fileURLToPath(import.meta.url)), [site, out] = process.argv.slice(2), PORT = process.env.PORT ?? '3991';
const { chromium } = createRequire(path.join(HERE, '../../../package.json'))('playwright-core');
fs.mkdirSync(out, { recursive: true });
const srv = spawn(process.execPath, [path.join(HERE, '../hoops-gap/serve.mjs'), site, PORT], { stdio: 'ignore' });
process.on('exit', () => { try { srv.kill(); } catch { /* gone */ } });
await new Promise((r) => setTimeout(r, 600));
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_EXE ?? '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1.5, isMobile: true, hasTouch: true });
await ctx.addInitScript(() => {
  window.__name = window.__name || function (f) { return f; };
  let vt = performance.now(), last = -1; const raf = window.requestAnimationFrame.bind(window); performance.now = () => vt;
  window.requestAnimationFrame = (cb) => raf((ts) => { if (ts !== last) { last = ts; vt += 1000 / 60; } cb(vt); });
  localStorage.setItem('fel.city.pos', JSON.stringify({ x: 607, z: -112, yaw: Math.PI, t: Date.now() }));
});
const page = await ctx.newPage(), errs = []; page.on('pageerror', (e) => errs.push(e.message.slice(0, 300)));
await page.goto(`http://127.0.0.1:${PORT}/world.html?agent=1&perf=off&feel=${encodeURIComponent(JSON.stringify({ 'world.seams': 1, 'travel.finds': 1, ...JSON.parse(process.env.FEEL ?? '{}') }))}`, { timeout: 120000 });
await page.addStyleTag({ content: 'body > div[style*="z-index: 99999"]{display:none!important}' });   // the dev frame counter
await page.waitForFunction(() => window.__stage?.()?.now?.phase === 'playing' && window.__seam('city'), null, { timeout: 180000, polling: 300 });
await page.evaluate(() => {
  const s = window.__seam('city').scene, bus = window.__stage().bus, line = [[606, 18, -150], [600, 24, -210], [560, 28, -270], [490, 32, -310], [420, 24, -300]];
  s.getEngine().setHardwareScalingLevel(1.5);
  const btn = (k, p) => bus.emit({ t: 'button', btn: k, pressed: p }), T = (window.__T = { i: 0, f: 0, said: [], at: null });
  s.onAfterRenderObservable.add(() => {
    const f = T.f++, p = window.__CITY__.state(), q = line[T.i], n = document.querySelector('[data-testid="travel-find-note"]')?.textContent;
    if (n && n !== T.said.at(-1)) T.said.push(n);
    T.at = [p.x, p.y, p.z].map((v) => +v.toFixed(1));
    if (f === 5) btn('A', true); if (f === 15) btn('A', false); if (f === 20) btn('A', true);
    if (f < 60 || !q) { if (!q) { btn('A', false); btn('L1', false); bus.emit({ t: 'stick', side: 'L', x: 0, y: 0 }); } return; }
    if (Math.hypot(p.x - q[0], p.z - q[2]) < 2.5) { T.i++; return; }
    btn('A', p.y < q[1] - 2); btn('L1', p.y > q[1] + 1);
    // the camera's bearing is kept while the stick is held: let go for a frame now and then, as a thumb does
    if (f % 12 === 0) bus.emit({ t: 'stick', side: 'L', x: 0, y: 0 });
    if (f % 12 === 2) { const d = s.activeCamera.getForwardRay().direction, w = Math.atan2(q[0] - p.x, q[2] - p.z) - Math.atan2(d.x, d.z); bus.emit({ t: 'stick', side: 'L', x: Math.sin(w), y: -Math.cos(w) }); }
  });
});
let n = 0;
for (let k = 0; k < 70; k++) {
  await page.waitForTimeout(1500);
  await page.screenshot({ path: path.join(out, `${String(n++).padStart(2, '0')}.jpg`), type: 'jpeg', quality: 80 });
  if (await page.evaluate(() => window.__T.i >= 5)) break;
}
await page.waitForTimeout(400);
await page.evaluate(() => document.querySelector('[data-testid="city-map-open"]')?.click()); await page.waitForTimeout(700);
const counts = await page.evaluate(() => { const e = document.querySelector('[data-testid="travel-find-counts"]'); e?.scrollIntoView({ block: 'center' }); return e?.textContent; });
await page.screenshot({ path: path.join(out, 'map.jpg'), type: 'jpeg', quality: 80 });
console.log(JSON.stringify(await page.evaluate(() => window.__T))); console.log('map:', counts); console.log('kept:', await page.evaluate(() => localStorage.getItem('fel.travel.finds.v1')), 'errors', errs);
await b.close(); process.exit(0);
