// lane/city-cull (2026-12-16): what a city frame draws as the camera turns round — the phone rig's page (city-c4a's esbuild entry,
// scripts/probes/hoops-gap/build.mjs with ENTRY=../city-c4a/entry.mjs), the mobile tier at DPR 3 and the backing cut RASTER×, the
// virtual clock and SEED of _perf-sweep. The player stands still where the query puts them; the pad's right stick turns the camera
// a full circle (or more); every frame records the camera's heading, the draws, the active meshes and how many of them are
// Venice's (under the hub's root, `venice_courts`). The frames with the most draws / meshes list their active meshes.
// Read-only: nothing here ships.
//   PORT=3909 /home/user/wt/gate-run.sh 600 node scripts/probes/city-cull/look.mjs <site> <tag> "<query>" <portrait|landscape> <out.json> [gameSeconds] [stick]
// THE CHECK (the city lanes' browser guard for the frames facing Venice): CHECK=1 exits 1 when any frame of the turn reads over the
// `city` row of lib/babylon/config/mobileBudget.json (draws or active meshes). RECORD=<file.jsonl> appends the run's worst frame as one
// line (scripts/probes/city-cull/record.jsonl is the record scripts/city-budget-tests.ts reads; sweep.sh writes it).
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(path.join(HERE, '../../../package.json'));
const { chromium } = require('playwright-core');
const [site, tag, query, profile = 'landscape', out, secs = '14', stick = '0.55'] = process.argv.slice(2);
const PORT = process.env.PORT ?? '3909';
const RASTER = Number(process.env.RASTER ?? 4);
const SHOT = process.env.SHOT ?? '';   // a JPG of the worst-draws frame (taken after the sweep, the camera turned back to it)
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
// a place with no stop or door on this branch (wx=<x>&wz=<z>; city-c6's Highpine spots: at=highpine&wx=..): arrive (at Venice's stop
// when the query names no stop) and walk there
const qp = new URLSearchParams(query), WX = qp.get('wx'), WZ = qp.get('wz');
await page.goto(`http://127.0.0.1:${PORT}/${tag}.html?mode=city&perf=off&${WX !== null && !qp.has('at') && !qp.has('spot') ? 'at=venice&' : ''}${query}`, { waitUntil: 'domcontentloaded', timeout: 240000 });
for (let i = 0; i < 300; i++) {
  const ph = await page.evaluate(() => window.__phase ?? '');
  if (ph === 'playing' || ph === 'error') break;
  // 'paused': the page now and then pauses itself while it loads (a focus or visibility blip in the headless page): START resumes it
  if (ph === 'ready' || ph === 'paused') await page.evaluate(() => { const b = window.__bus; b?.emit({ t: 'button', btn: 'START', pressed: true }); b?.emit({ t: 'button', btn: 'START', pressed: false }); });
  await page.waitForTimeout(1000);
}
const phase = await page.evaluate(() => window.__phase ?? '');
if (phase !== 'playing') { console.error('never played', phase, errs.slice(0, 3)); await b.close(); stop(); process.exit(3); }
await page.evaluate(`(() => { const e = window.__FEL_DEV__.scene.getEngine(); e.setHardwareScalingLevel(e.getHardwareScalingLevel() * ${RASTER}); })()`);
if (WX !== null) {
  const wx = Number(WX), wz = Number(WZ);
  await page.evaluate(([x, z]) => window.__CITY__.walkToPoint(x, z), [wx, wz]);
  let st = null;
  for (let k = 0; k < 240; k++) {
    st = await page.evaluate(() => window.__CITY__.state());
    if (Math.hypot(st.x - wx, st.z - wz) < 2) break;
    await page.waitForTimeout(500);
  }
  console.log('walked to', st.x.toFixed(1), st.z.toFixed(1));
  if (Math.hypot(st.x - wx, st.z - wz) >= 2) { console.error('look: did not reach', wx, wz); await b.close(); stop(); process.exit(2); }
}
// let the deferred scenery land (Venice's dressing, the life) before turning: 3 game seconds standing still
const SETUP = `(() => {
  const dev = window.__FEL_DEV__; const scene = dev.scene; const engine = scene.getEngine();
  const pad = { index: 0, id: 'fake-pad', connected: true, mapping: 'standard', axes: [0, 0, 0, 0], timestamp: 0,
    buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
  window.__PAD = pad; navigator.getGamepads = () => [pad];
  const ev = new Event('gamepadconnected'); Object.defineProperty(ev, 'gamepad', { value: pad }); window.dispatchEvent(ev);
  const si = dev.instrument();
  const vRoot = scene.transformNodes.find((n) => n.name === 'venice_courts');
  const isV = (m) => { for (let p = m.parent; p; p = p.parent) if (p === vRoot) return true; return false; };
  const R = window.__LOOK = { frames: [], worst: null, t0: performance.now(), stick: 0 };
  const list = () => { const a = scene.getActiveMeshes(); const cam = scene.activeCamera.position; const o = [];
    for (let i = 0; i < a.length; i++) { const m = a.data[i]; const c = m.getBoundingInfo().boundingSphere.centerWorld;
      o.push({ n: m.name, v: m.getTotalVertices(), venice: isV(m), inst: !!m.sourceMesh || (m.hasThinInstances ? m.thinInstanceCount : 0), d: Math.round(Math.hypot(c.x - cam.x, c.z - cam.z)), x: Math.round(c.x), z: Math.round(c.z), r: Math.round(m.getBoundingInfo().boundingSphere.radiusWorld) }); }
    return o.sort((p, q) => q.v - p.v); };
  window.__LIST = list;
  engine.onEndFrameObservable.add(() => {
    pad.axes[2] = R.stick; pad.timestamp = performance.now();
    const a = scene.getActiveMeshes(); let vm = 0, verts = 0;
    for (let i = 0; i < a.length; i++) { const m = a.data[i]; verts += m.getTotalVertices(); if (isV(m)) vm++; }
    const f = scene.activeCamera.getDirection(new (scene.activeCamera.position.constructor)(0, 0, 1));
    const yaw = Math.round(Math.atan2(f.x, f.z) * 180 / Math.PI);
    const st = window.__CITY__ ? window.__CITY__.state() : null;
    const fr = { g: Math.round((performance.now() - R.t0) / 16.667), yaw, draws: si.drawCallsCounter.current, meshes: a.length, vm, vk: Math.round(verts / 1000), venice: st ? st.venice : null };
    R.frames.push(fr);
    if (!R.worst || fr.draws > R.worst.draws || (fr.draws === R.worst.draws && fr.meshes > R.worst.meshes)) R.worst = { ...fr, list: list() };
    if (!R.worstM || fr.meshes > R.worstM.meshes || (fr.meshes === R.worstM.meshes && fr.draws > R.worstM.draws)) R.worstM = { ...fr, list: list() };
  });
  return { venice: !!vRoot, state: window.__CITY__ ? window.__CITY__.state() : null };
})()`;
const setup = await page.evaluate(SETUP);
const gameNow = () => page.evaluate(() => (performance.now() - window.__LOOK.t0) / 1000);
while (await gameNow() < 3) await page.waitForTimeout(300);
await page.evaluate(() => { window.__LOOK.frames.length = 0; window.__LOOK.worst = null; window.__LOOK.worstM = null; });
await page.evaluate((s) => { window.__LOOK.stick = s; }, Number(stick));
const tStart = await gameNow();
while (await gameNow() < tStart + Number(secs)) await page.waitForTimeout(400);
await page.evaluate(() => { window.__LOOK.stick = 0; });
const R = await page.evaluate(() => { const L = window.__LOOK; return { frames: L.frames, worst: L.worst, worstM: L.worstM, state: window.__CITY__?.state?.() ?? null }; });
if (SHOT && R.worst) {
  // turn back to the worst frame's heading, then shoot it at the full backing
  for (let k = 0; k < 400; k++) {
    const yaw = await page.evaluate(() => window.__LOOK.frames.at(-1)?.yaw ?? 0);
    let dy = ((R.worst.yaw - yaw + 540) % 360) - 180;
    if (Math.abs(dy) <= 3) break;
    await page.evaluate((s) => { window.__LOOK.stick = s; }, dy > 0 ? 0.25 : -0.25);
    await page.waitForTimeout(150);
  }
  await page.evaluate(() => { window.__LOOK.stick = 0; const e = window.__FEL_DEV__.scene.getEngine(); e.setHardwareScalingLevel(e.getHardwareScalingLevel() / 4 * 1.5); });
  await page.waitForTimeout(3000);
  const last = await page.evaluate(() => window.__LOOK.frames.at(-1));
  await page.screenshot({ path: SHOT, type: 'jpeg', quality: 80 });
  R.shot = { file: SHOT, ...last };
}
const f = R.frames;
const sum = { query, profile, setup, frames: f.length, drawsMax: Math.max(...f.map((x) => x.draws)), meshesMax: Math.max(...f.map((x) => x.meshes)),
  drawsP50: [...f.map((x) => x.draws)].sort((p, q) => p - q)[Math.floor(f.length / 2)], meshesP50: [...f.map((x) => x.meshes)].sort((p, q) => p - q)[Math.floor(f.length / 2)],
  yawsSeen: [...new Set(f.map((x) => Math.round(x.yaw / 15) * 15))].sort((p, q) => p - q).length, errors: errs.length };
console.log(JSON.stringify(sum));
console.log('worst draws', JSON.stringify({ ...R.worst, list: undefined }), 'worst meshes', JSON.stringify({ ...R.worstM, list: undefined }));
if (out) fs.writeFileSync(out, JSON.stringify({ sum, ...R, errs }, null, 1));
await b.close();
stop();
const row = JSON.parse(fs.readFileSync(path.join(HERE, '../../../lib/babylon/config/mobileBudget.json'), 'utf8')).modes.city.budget;
const over = sum.drawsMax > row.drawCalls || sum.meshesMax > row.activeMeshes;
if (process.env.RECORD) {
  const q = new URLSearchParams(query), feelQ = q.get('feel'); q.delete('feel');
  fs.appendFileSync(process.env.RECORD, JSON.stringify({ place: q.toString(), feel: feelQ ? JSON.parse(feelQ) : {}, profile, drawsMax: sum.drawsMax, meshesMax: sum.meshesMax,
    worstYaw: R.worst?.yaw ?? null, veniceMeshesAtWorst: R.worstM?.vm ?? null, headings: sum.yawsSeen, frames: sum.frames, errors: sum.errors, budget: { drawCalls: row.drawCalls, activeMeshes: row.activeMeshes }, over, date: new Date().toISOString().slice(0, 10) }) + '\n');
}
if (sum.errors || sum.yawsSeen < 24) { console.error(`look: ${sum.errors} page errors, ${sum.yawsSeen} of 24 headings seen: not a full turn`); process.exit(2); }
if (process.env.CHECK === '1' && over) { console.error(`look: OVER the city row (${sum.drawsMax} / ${sum.meshesMax} against ${row.drawCalls} / ${row.activeMeshes})`); process.exit(1); }
