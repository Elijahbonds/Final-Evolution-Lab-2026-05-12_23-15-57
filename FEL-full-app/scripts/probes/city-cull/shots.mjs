// lane/city-cull (2026-12-16): the same frame with Venice's far pieces culled and drawn — the phone rig's page (city-c4a's esbuild entry)
// at the phone's own backing (mobile tier, DPR 3, no raster cut), the virtual clock and SEED of _perf-sweep. The camera is turned (the
// pad's right stick) to each heading asked, then the clock is FROZEN (nothing moves) and four PNGs are taken: the cull on, the cull on
// again (the control: must be the same picture), every piece the cull hid put back on its layer (the before), and every piece of Venice
// hidden, the near ones too (the probe's own control: when Venice is in view at all, that picture must differ). The draws and active
// meshes of each are recorded. Read-only: nothing here ships. The "before" also takes the one-mesh sets (city.veniceBatch) off: their
// twins go to a layer no camera draws and their members are back on their own. WALK=x,z walks the player there first (the seam street).
//   PORT=3909 /home/user/wt/gate-run.sh 900 node scripts/probes/city-cull/shots.mjs <site> <tag> "<query>" <portrait|landscape> <outDir> <name> <yaw,yaw,...>
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(path.join(HERE, '../../../package.json'));
const { chromium } = require('playwright-core');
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
  // the pieces the cull hid: Venice's (under its root, or its watchers), on the hidden layer, not a palm or a thin batch
  const isV = (m) => { if (/^__crowd_venice/.test(m.name)) return true; for (let p = m.parent; p; p = p.parent) if (p === vRoot) return true; return false; };
  window.__UNCULL = () => { const L = window.__UNCULLED = []; for (const m of scene.meshes) if (m.layerMask === 0x20000000 && isV(m) && !/palm|^__felThin_/i.test(m.name)) { m.layerMask = 0x0FFFFFFF; L.push(m); }
    const T = window.__TWINS = []; for (const m of scene.meshes) if (/^venice_cullbatch_/.test(m.name)) { T.push([m, m.layerMask]); m.layerMask = 0x10000000; } return L.length; };
  window.__RECULL = () => { for (const m of window.__UNCULLED ?? []) m.layerMask = 0x20000000; window.__UNCULLED = []; for (const [m, k] of window.__TWINS ?? []) m.layerMask = k; window.__TWINS = []; };
})()`);
const frames = (n) => page.evaluate((k) => new Promise((res) => { const s = window.__rafs; const t = () => (window.__rafs - s >= k ? res() : requestAnimationFrame(t)); requestAnimationFrame(t); }), n);
// the deferred scenery lands (3 game seconds)
await page.waitForFunction(() => performance.now() > 0, null, { timeout: 5000 });
// (at a cut backing: at the phone's full backing a frame takes about a second here)
await page.evaluate(() => { const e = window.__FEL_DEV__.scene.getEngine(); window.__HW0 = e.getHardwareScalingLevel(); e.setHardwareScalingLevel(window.__HW0 * 4); });
const g0 = await page.evaluate(() => performance.now());
while (await page.evaluate(() => performance.now()) < g0 + 4000) await page.waitForTimeout(500);
if (process.env.WALK) {
  const [wx, wz] = process.env.WALK.split(',').map(Number);
  await page.evaluate(([x, z]) => window.__CITY__.walkToPoint(x, z), [wx, wz]);
  for (let k = 0; k < 120; k++) {
    const st = await page.evaluate(() => window.__CITY__.state());
    if (Math.hypot(st.x - wx, st.z - wz) < 2) break;
    await page.waitForTimeout(500);
  }
  console.log('walked to', JSON.stringify(await page.evaluate(() => window.__CITY__.state())));
}
await page.evaluate(() => { window.__FEL_DEV__.scene.getEngine().setHardwareScalingLevel(window.__HW0); });
const rows = [];
for (const want of yaws.split(',').map(Number)) {
  await page.evaluate(() => { window.__frozen = false; const e = window.__FEL_DEV__.scene.getEngine(); window.__HW = e.getHardwareScalingLevel(); e.setHardwareScalingLevel(window.__HW * 4); });   // turn at a cut backing
  // which way the stick turns the camera (measured, not assumed: a push of +0.3 for 12 frames)
  const yawNow = () => page.evaluate(() => window.__SH.last?.yaw ?? 0);
  const y0 = await yawNow();
  await page.evaluate(() => { window.__SH.stick = 0.3; }); await frames(12); await page.evaluate(() => { window.__SH.stick = 0; }); await frames(6);
  const turned = ((await yawNow()) - y0 + 540) % 360 - 180;
  const dir = turned >= 0 ? 1 : -1;
  // turn toward the heading and let go within 3 degrees; the camera eases on past, so settle and correct (up to six rounds, slower each)
  let k = 0, round = 0;
  for (; round < 6; round++) {
    const mag = [0.35, 0.15, 0.08, 0.05, 0.04, 0.03][round];
    for (; k < 900; k++) {
      const dy = ((want - (await yawNow()) + 540) % 360) - 180;
      if (Math.abs(dy) <= 3) break;
      await page.evaluate((v) => { window.__SH.stick = v; }, dir * Math.sign(dy) * (Math.abs(dy) > 25 ? mag : Math.min(mag, 0.1)));
      await frames(1);
    }
    await page.evaluate(() => { window.__SH.stick = 0; }); await frames(30);
    if (Math.abs(((want - (await yawNow()) + 540) % 360) - 180) <= 6) break;
  }
  console.log(`turn: +0.3 turned ${turned.toFixed(1)} deg, ${k} steps, ${round + 1} rounds to ${want}`);
  await page.evaluate(() => { window.__SH.stick = 0; window.__FEL_DEV__.scene.getEngine().setHardwareScalingLevel(window.__HW); });   // the phone's own backing
  await frames(20);   // the camera settles, the cull has looked (every 10 frames)
  await page.evaluate(() => { window.__frozen = true; });
  await frames(3);
  const on = await page.evaluate(() => ({ ...window.__SH.last, cull: window.__CITY__?.state?.().cull ?? null }));
  const base = path.join(outDir, `${name}-${profile}-y${want}`);
  await page.screenshot({ path: `${base}-on.png` });
  await frames(2);
  await page.screenshot({ path: `${base}-on2.png` });
  const back = await page.evaluate(() => window.__UNCULL());
  await frames(3);
  const off = await page.evaluate(() => window.__SH.last);
  await page.screenshot({ path: `${base}-off.png` });
  // the probe's own control: every piece of Venice hidden (the near ones too) must change the picture when Venice is in view at all
  const all = await page.evaluate(() => { const L = window.__ALLV = []; const sc = window.__FEL_DEV__.scene; const vRoot = sc.transformNodes.find((n) => n.name === 'venice_courts');
    for (const m of sc.meshes) { let v = /^__crowd_venice|^__felThin_vb_/.test(m.name); for (let p = m.parent; p && !v; p = p.parent) if (p === vRoot) v = true; if (v && m.layerMask !== 0x10000000) { L.push([m, m.layerMask]); m.layerMask = 0x10000000; } } return L.length; });
  await frames(3);
  await page.screenshot({ path: `${base}-novenice.png` });
  await page.evaluate(() => { for (const [m, k] of window.__ALLV) m.layerMask = k; });
  rows.push({ want, on, off, back, noVenicePieces: all });
  console.log(JSON.stringify({ name, profile, want, on, off, uncull: back, noVenicePieces: all }));
  // the pieces back on the hidden layer (the cull still counts them as hidden), and the clock running again
  await page.evaluate(() => { window.__RECULL(); window.__frozen = false; });
  await frames(4);
}
fs.writeFileSync(path.join(outDir, `${name}-${profile}.json`), JSON.stringify({ query, rows, errs }, null, 1));
await b.close();
stop();
