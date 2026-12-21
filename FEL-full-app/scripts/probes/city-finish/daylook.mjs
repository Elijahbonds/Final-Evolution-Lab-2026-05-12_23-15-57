// lane/city-finish (2026-12-17): the city clock's looks on a phone — portrait (or landscape) JPGs of one place at several hours, in one
// weather, for the owner's eye (the night must read as night, and the court, the paths, the doors and the people must still show at
// normal brightness). One page load per place and weather (`?weather=` is read once a load); the hour is changed in the page's URL
// (`?hour=`: cityTime reads it once a second) and the light eases in over 6 game seconds before each shot. The phone's own backing
// (DPR 3, mobile tier), the virtual clock and SEED 7. Each JPG's luma (Rec. 709, sRGB values 0..255: mean, p10, p50, p90, and the
// lower half's mean: the ground) goes to <outDir>/<name>-<weather>-<profile>.json. Page: ../hoops-gap/build.mjs <site> fin with
// ENTRY=../city-finish/entry.mjs. Read-only.
//   PORT=3909 /home/user/wt/gate-run.sh 900 node scripts/probes/city-finish/daylook.mjs <site> fin "<query>" <portrait|landscape> <outDir> <name> <weather> <h,h,...> [yaw]
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(path.join(HERE, '../../../package.json'));
const { chromium } = require('playwright-core');
const sharp = require('sharp');
const [site, tag, query, profile = 'portrait', outDir, name, weather = 'clear', hours = '6,13,20,23', yawArg = ''] = process.argv.slice(2);
const PORT = process.env.PORT ?? '3909';
fs.mkdirSync(outDir, { recursive: true });
const srv = spawn(process.execPath, [path.join(HERE, '../hoops-gap/serve.mjs'), site, PORT], { stdio: 'ignore' });
const stop = () => { try { srv.kill(); } catch { /* gone */ } };
process.on('exit', stop);
await new Promise((r) => setTimeout(r, 800));
const INIT = `(() => {
  const realNow = performance.now.bind(performance); window.__realNow = realNow;
  let vt = realNow(); const raf = window.requestAnimationFrame.bind(window); let lastTs = -1;
  performance.now = () => vt;
  window.requestAnimationFrame = (cb) => raf((ts) => { if (ts !== lastTs) { lastTs = ts; vt += 1000 / 60; } cb(vt); });
  const si = window.setInterval.bind(window);
  window.setInterval = (fn, ms, ...a) => { let last = performance.now(); const want = Math.max(1, Number(ms) || 0); return si(() => { const n = performance.now(); if (n - last >= want) { last = n; fn(...a); } }, Math.min(want, 50)); };
  let t = 7 >>> 0;
  Math.random = () => { t += 0x6D2B79F5; let r = Math.imul(t ^ (t >>> 15), 1 | t); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; };
  Date.now = () => 1.7e12;
  window.__name = window.__name || function (f) { return f; };
  const st = window.setTimeout.bind(window);
  window.setTimeout = (fn, ms, ...a) => st(fn, ms === 20000 ? 300000 : ms, ...a);
})()`;
const VIEW = { portrait: { width: 390, height: 844 }, landscape: { width: 844, height: 390 } };
const exe = process.env.CHROMIUM_EXE ?? '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome';
const b = await chromium.launch({ executablePath: exe, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const ctx = await b.newContext({ viewport: VIEW[profile], deviceScaleFactor: 3, isMobile: true, hasTouch: true });
await ctx.addInitScript({ content: INIT });
const page = await ctx.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(e.message.slice(0, 160)));
await page.goto(`http://127.0.0.1:${PORT}/${tag}.html?mode=city&perf=off&${query}&weather=${weather}&hour=${hours.split(',')[0]}`, { waitUntil: 'domcontentloaded', timeout: 240000 });
for (let i = 0; i < 300; i++) {
  const ph = await page.evaluate(() => window.__phase ?? '');
  if (ph === 'playing' || ph === 'error') break;
  if (ph === 'ready' || ph === 'paused') await page.evaluate(() => { const b = window.__bus; b?.emit({ t: 'button', btn: 'START', pressed: true }); b?.emit({ t: 'button', btn: 'START', pressed: false }); });
  await page.waitForTimeout(1000);
}
if (await page.evaluate(() => window.__phase ?? '') !== 'playing') { console.error('never played', errs.slice(0, 3)); await b.close(); stop(); process.exit(3); }
const gameNow = () => page.evaluate(() => performance.now() / 1000);
const wait = async (s) => { const t0 = await gameNow(); while (await gameNow() < t0 + s) await page.waitForTimeout(250); };
// a cut backing while the light eases in (a full-backing frame takes about a second here), the phone's own for the shot
const cut = (on) => page.evaluate((c) => { const e = window.__FEL_DEV__.scene.getEngine(); if (window.__HW0 === undefined) window.__HW0 = e.getHardwareScalingLevel(); e.setHardwareScalingLevel(window.__HW0 * (c ? 4 : 1)); }, on);
await cut(true);
await page.evaluate(`(() => {
  const dev = window.__FEL_DEV__; const scene = dev.scene; const engine = scene.getEngine();
  const pad = { index: 0, id: 'fake-pad', connected: true, mapping: 'standard', axes: [0, 0, 0, 0], timestamp: 0, buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
  navigator.getGamepads = () => [pad];
  const ev = new Event('gamepadconnected'); Object.defineProperty(ev, 'gamepad', { value: pad }); window.dispatchEvent(ev);
  window.__SH = { pad, stick: 0, last: null };
  const si = dev.instrument();
  engine.onEndFrameObservable.add(() => { pad.axes[2] = window.__SH.stick; pad.timestamp = performance.now();
    const f = scene.activeCamera.getDirection(new (scene.activeCamera.position.constructor)(0, 0, 1));
    window.__SH.last = { yaw: Math.atan2(f.x, f.z) * 180 / Math.PI, draws: si.drawCallsCounter.current, meshes: scene.getActiveMeshes().length }; });
})()`);
await wait(3);
if (yawArg !== '') {
  const want = Number(yawArg);
  await page.evaluate(() => { window.__SH.stick = 0.35; });
  for (let k = 0; k < 600; k++) { const y = await page.evaluate(() => window.__SH.last?.yaw ?? 0); if (Math.abs(((want - y + 540) % 360) - 180) <= 4) break; await page.waitForTimeout(60); }
  await page.evaluate(() => { window.__SH.stick = 0; });
  await wait(1.5);
}
const rows = [];
for (const h of hours.split(',').map(Number)) {
  await page.evaluate((hh) => { const u = new URL(window.location.href); u.searchParams.set('hour', String(hh)); window.history.replaceState(window.history.state, '', u.toString()); }, h);
  await wait(6);
  await cut(false);
  await wait(0.2);
  const file = path.join(outDir, `${name}-${weather}-h${String(h).replace('.', '_')}-${profile}.jpg`);
  await page.screenshot({ path: file, type: 'jpeg', quality: 82 });
  await cut(true);
  const { data, info } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const L = new Float32Array(info.width * info.height);
  for (let i = 0, j = 0; i < data.length; i += 3, j++) L[j] = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
  const s = [...L].sort((a, b) => a - b), q = (p) => Math.round(s[Math.floor(p * (s.length - 1))]);
  let low = 0; const half = Math.floor(info.height / 2) * info.width; for (let j = half; j < L.length; j++) low += L[j];
  const r = { hour: h, file: path.basename(file), mean: Math.round(L.reduce((a, b) => a + b, 0) / L.length), p10: q(0.1), p50: q(0.5), p90: q(0.9), lowerMean: Math.round(low / (L.length - half)), ...(await page.evaluate(() => window.__SH.last)) };
  rows.push(r); console.log(JSON.stringify(r));
}
fs.writeFileSync(path.join(outDir, `${name}-${weather}-${profile}.json`), JSON.stringify({ query, weather, rows, errs }, null, 1));
await b.close();
stop();
