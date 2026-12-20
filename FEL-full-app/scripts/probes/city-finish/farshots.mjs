// lane/city-finish (2026-12-17): the far mesh with and without its hidden faces (city.farTrim), in the SAME frozen frame — city-cull's
// shots.mjs rig (the phone rig's page at the phone's own backing, DPR 3, mobile tier, the virtual clock and SEED 7). At each heading the
// clock is frozen and four PNGs are taken: after (the live far mesh, trimmed), before (the untrimmed far mesh put on the same mesh),
// after again (trimmed put back: the control, must be the same picture as after) and no far mesh (the probe's own control: the far city
// must be in the picture; and C1's far mesh, without the doors, put on the same mesh: the swap must show). The pixel differences go to <outDir>/<name>-<profile>.json, and <name>-<profile>-y<yaw>.jpg is
// before | after | difference ×16. Page: ../hoops-gap/build.mjs <site> fin with ENTRY=../city-finish/entry.mjs. Read-only.
//   PORT=3909 /home/user/wt/gate-run.sh 900 node scripts/probes/city-finish/farshots.mjs <site> fin "<query>" <portrait|landscape> <outDir> <name> <yaw,...>
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(path.join(HERE, '../../../package.json'));
const { chromium } = require('playwright-core');
const { PNG } = require('pngjs');
const sharp = require('sharp');
const [site, tag, query, profile = 'landscape', outDir, name, yaws = '-90'] = process.argv.slice(2);
const PORT = process.env.PORT ?? '3909';
fs.mkdirSync(outDir, { recursive: true });
const srv = spawn(process.execPath, [path.join(HERE, '../hoops-gap/serve.mjs'), site, PORT], { stdio: 'ignore' });
const stop = () => { try { srv.kill(); } catch { /* gone */ } };
process.on('exit', stop);
await new Promise((r) => setTimeout(r, 800));
const INIT = `(() => {
  const realNow = performance.now.bind(performance); window.__realNow = realNow;
  let vt = realNow(); const raf = window.requestAnimationFrame.bind(window); let lastTs = -1;
  window.__frozen = false; window.__rafs = 0;
  performance.now = () => vt;
  window.requestAnimationFrame = (cb) => raf((ts) => { if (ts !== lastTs) { lastTs = ts; window.__rafs++; if (!window.__frozen) vt += 1000 / 60; } cb(vt); });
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
await page.goto(`http://127.0.0.1:${PORT}/${tag}.html?mode=city&perf=off&${query}`, { waitUntil: 'domcontentloaded', timeout: 240000 });
for (let i = 0; i < 400; i++) {
  const ph = await page.evaluate(() => window.__phase ?? '');
  if (ph === 'playing' || ph === 'error') break;
  // 'paused': the page now and then pauses itself while it loads (a focus or visibility blip in the headless page): START resumes it
  if (ph === 'ready' || ph === 'paused') await page.evaluate(() => { const b = window.__bus; b?.emit({ t: 'button', btn: 'START', pressed: true }); b?.emit({ t: 'button', btn: 'START', pressed: false }); });
  await page.waitForTimeout(1000);
}
if (await page.evaluate(() => window.__phase) !== 'playing') { console.error('never played', errs.slice(0, 3)); await b.close(); stop(); process.exit(3); }
await page.evaluate(`(() => {
  const dev = window.__FEL_DEV__; const scene = dev.scene; const engine = scene.getEngine();
  const pad = { index: 0, id: 'fake-pad', connected: true, mapping: 'standard', axes: [0, 0, 0, 0], timestamp: 0, buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
  navigator.getGamepads = () => [pad];
  const ev = new Event('gamepadconnected'); Object.defineProperty(ev, 'gamepad', { value: pad }); window.dispatchEvent(ev);
  const si = dev.instrument();
  const vRoot = scene.transformNodes.find((n) => n.name === 'venice_courts');
  window.__SH = { pad, stick: 0, last: null };
  engine.onEndFrameObservable.add(() => {
    pad.axes[2] = window.__SH.stick; pad.timestamp = performance.now();
    const f = scene.activeCamera.getDirection(new (scene.activeCamera.position.constructor)(0, 0, 1));
    window.__SH.last = { yaw: Math.atan2(f.x, f.z) * 180 / Math.PI, draws: si.drawCallsCounter.current, meshes: scene.getActiveMeshes().length };
  });
})()`);
const frames = (n) => page.evaluate((k) => new Promise((res) => { const s = window.__rafs; const t = () => (window.__rafs - s >= k ? res() : requestAnimationFrame(t)); requestAnimationFrame(t); }), n);
await page.evaluate(() => { const e = window.__FEL_DEV__.scene.getEngine(); window.__HW0 = e.getHardwareScalingLevel(); e.setHardwareScalingLevel(window.__HW0 * 4); });
const g0 = await page.evaluate(() => performance.now());
while (await page.evaluate(() => performance.now()) < g0 + 4000) await page.waitForTimeout(500);
await page.evaluate(() => { window.__FEL_DEV__.scene.getEngine().setHardwareScalingLevel(window.__HW0); });
const live = await page.evaluate(() => window.__FARX.tris());
const diff = (a, b) => { const A = PNG.sync.read(fs.readFileSync(a)), B = PNG.sync.read(fs.readFileSync(b)); let n = 0, big = 0, max = 0;
  for (let i = 0; i < A.data.length; i += 4) { const d = Math.max(Math.abs(A.data[i] - B.data[i]), Math.abs(A.data[i + 1] - B.data[i + 1]), Math.abs(A.data[i + 2] - B.data[i + 2])); if (d) n++; if (d > 8) big++; if (d > max) max = d; }
  return { changed: n, over8: big, max, of: A.width * A.height }; };
const rows = [];
for (const want of yaws.split(',').map(Number)) {
  await page.evaluate(() => { window.__frozen = false; const e = window.__FEL_DEV__.scene.getEngine(); window.__HW = e.getHardwareScalingLevel(); e.setHardwareScalingLevel(window.__HW * 4); });
  const yawNow = () => page.evaluate(() => window.__SH.last?.yaw ?? 0);
  await page.evaluate(() => { window.__SH.stick = 0.4; });
  let k = 0, dy = 999;
  for (; k < 1500; k++) { dy = ((want - (await yawNow()) + 540) % 360) - 180; if (Math.abs(dy) <= 4) break; await frames(1); }
  await page.evaluate(() => { window.__frozen = true; window.__FEL_DEV__.scene.getEngine().setHardwareScalingLevel(window.__HW); });
  await frames(12);
  const base = path.join(outDir, `${name}-${profile}-y${want}`);
  const shot = async (sfx) => { await frames(3); const f = `${base}-${sfx}.png`; await page.screenshot({ path: f }); return { f, ...(await page.evaluate(() => window.__SH.last)) }; };
  const after = await shot('after');
  const untrimmed = await page.evaluate(() => window.__FARX.apply(false));
  const before = await shot('before');
  const trimmed = await page.evaluate(() => window.__FARX.apply(true));
  const after2 = await shot('after2');
  await page.evaluate(() => window.__FARX.apply(true, true));
  const c1 = await shot('c1');
  await page.evaluate(() => window.__FARX.apply(true));
  await page.evaluate(() => window.__FARX.setFar(false));
  const nofar = await shot('nofar');
  await page.evaluate(() => window.__FARX.setFar(true));
  const r = { want, live, untrimmed, trimmed, draws: after.draws, meshes: after.meshes, beforeVsAfter: diff(before.f, after.f), control_afterVsAfter2: diff(after.f, after2.f), control_noFar: diff(after.f, nofar.f), control_c1Geometry: diff(after.f, c1.f) };
  rows.push(r); console.log(JSON.stringify(r));
  // before | after | difference x16, one JPG
  const A = PNG.sync.read(fs.readFileSync(before.f)), B = PNG.sync.read(fs.readFileSync(after.f)), D = new PNG({ width: A.width, height: A.height });
  for (let i = 0; i < A.data.length; i += 4) { for (let c = 0; c < 3; c++) D.data[i + c] = Math.min(255, Math.abs(A.data[i + c] - B.data[i + c]) * 16); D.data[i + 3] = 255; }
  const W = A.width, H = A.height, gap = 12;
  await sharp({ create: { width: W * 3 + gap * 2, height: H, channels: 3, background: '#ffffff' } })
    .composite([{ input: before.f, left: 0, top: 0 }, { input: after.f, left: W + gap, top: 0 }, { input: PNG.sync.write(D), left: (W + gap) * 2, top: 0 }])
    .jpeg({ quality: 80 }).toFile(`${base}.jpg`);
  for (const f of ['after', 'before', 'after2', 'nofar', 'c1']) fs.rmSync(`${base}-${f}.png`, { force: true });
  await page.evaluate(() => { window.__SH.stick = 0; window.__frozen = false; });
  await frames(4);
}
fs.writeFileSync(path.join(outDir, `${name}-${profile}.json`), JSON.stringify({ query, rows, errs }, null, 1));
await b.close();
stop();
