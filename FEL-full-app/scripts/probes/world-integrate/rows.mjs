// THE PHONE ROWS with the owner's fifteen picks on for this page only (lane/world-integrate): the most draws and meshes at each city stop, at your home,
// along the street and round the Coast, eight ways round, against lib/babylon/config/mobileBudget.json; and what the homes cost a frame, by putting them
// away and back in the one running page (two pages differ by more than what is looked for).
//   node scripts/probes/world-integrate/rows.mjs <site> <out.json> [phone|side|desk]     PORT=4110 PICKS=1|0 PART=city|coast|flip
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const HERE = path.dirname(fileURLToPath(import.meta.url)), { chromium } = createRequire(path.join(HERE, '../../../package.json'))('playwright-core');
const [site, out, size = 'phone'] = process.argv.slice(2), PORT = process.env.PORT ?? '4110', PART = process.env.PART ?? 'city', ON = process.env.PICKS !== '0';
const IDS = ['world.seams', 'homes.on', 'homes.build', 'homes.city', 'homes.doors', 'homes.doorsFolk', 'homes.cornerDoor', 'homes.upstairs', 'homes.unlocks', 'homes.coast', 'homes.night', 'travel.whistle', 'travel.poses', 'travel.coastStrip', 'world.restore'];
const srv = spawn(process.execPath, [path.join(HERE, '../hoops-gap/serve.mjs'), site, PORT], { stdio: 'ignore' }); process.on('exit', () => { try { srv.kill(); } catch { /* gone */ } });
await new Promise((r) => setTimeout(r, 700));
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_EXE ?? '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const VIEW = { phone: { width: 390, height: 844 }, side: { width: 844, height: 390 }, desk: { width: 1280, height: 720 } }[size], touch = size !== 'desk';
const page = await (await b.newContext({ viewport: VIEW, isMobile: touch, hasTouch: touch })).newPage(), errs = []; page.on('pageerror', (e) => errs.push(e.message.slice(0, 200)));
await page.addInitScript(() => { const real = performance.now.bind(performance); let vt = real(), last = -1; window.__real = real; performance.now = () => vt; window.__n = 0; const raf = window.requestAnimationFrame.bind(window); window.__name = window.__name || ((f) => f);
  window.requestAnimationFrame = (cb) => raf((ts) => { if (ts !== last) { last = ts; vt += 1000 / 60; window.__n++; window.__t0 = real(); } cb(vt); });
  localStorage.setItem('fel.city.pos', JSON.stringify({ x: 351, z: 300, yaw: Math.PI, t: Date.now() })); });
const t0 = Date.now(), feel = { 'world.one': 0, ...(ON ? Object.fromEntries(IDS.map((k) => [k, 1])) : PART === 'coast' ? { 'world.seams': 1 } : {}), ...JSON.parse(process.env.FEEL ?? '{}') };
await page.goto(`http://127.0.0.1:${PORT}/world.html?agent=1&perf=off&feel=${encodeURIComponent(JSON.stringify(feel))}`, { timeout: 120000 });
await page.waitForFunction(() => window.__stage?.()?.now?.phase === 'playing' && window.__CITY__, null, { timeout: 180000, polling: 200 });
const openMs = Date.now() - t0;
await page.evaluate(() => { const s = window.__SC = window.__FEL_DEV__?.scene ?? window.__seam?.('city')?.scene ?? window.__HOME__?.scene(); s.getEngine().setHardwareScalingLevel(6); });
const frames = async (n) => { const f = await page.evaluate(() => window.__n); await page.waitForFunction((x) => window.__n >= x, f + n, { timeout: 90000, polling: 30 }); };
/** The most draws, and the most meshes, over eight ways round from the play camera's height. */
const round = () => page.evaluate(async () => { const s = window.__SC, e = s.getEngine(); let D = 0, M = 0, way = 0; const V = s.activeCamera.position.constructor;
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; let d = 0, m = 0, k = 0;
    const cam = s.onBeforeCameraRenderObservable.add(() => { const c = s.activeCamera, p = window.__pl(); c.position.set(p.x - Math.sin(a) * 5, p.y + 2.6, p.z - Math.cos(a) * 5); c.setTarget(new V(p.x, p.y + 1.4, p.z)); c.getViewMatrix(true); s.updateTransformMatrix(true); });
    await new Promise((r) => { const o = e.onEndFrameObservable.add(() => { const c = e._drawCalls, n = c ? c.current : 0; c?.fetchNewFrame(); if (k++ > 1) { d = Math.max(d, n); m = Math.max(m, s.getActiveMeshes().length); } if (k > 4) { e.onEndFrameObservable.remove(o); r(); } }); });
    s.onBeforeCameraRenderObservable.remove(cam); if (d > D) { D = d; way = i; } M = Math.max(M, m); }
  return [D, M, way]; });
const weigh = () => page.evaluate(() => { let n = 0; for (const t of window.__SC.getEngine().getLoadedTexturesCache()) { if ([5, 6, 12, 14].includes(t.source)) continue; n += t.width * t.height * (t._compression ? 1 : t.type === 1 ? 16 : t.type === 2 ? 8 : 4) * (t.isCube ? 6 : 1) * (t.generateMipMaps ? 4 / 3 : 1); } return Math.round(n / 1048576); });
await page.evaluate(() => { window.__pl = () => { const id = window.__stage().now.id, q = window.__seam?.(id) ?? window.__seam?.('city'); if (q) return q.host.player.pos; const c = window.__CITY__.state(); return { x: c.x, y: c.y, z: c.z }; }; });
const rows = []; await frames(60);
if (PART === 'city') {
  for (const id of await page.evaluate(() => window.__CITY__.stops())) { await page.evaluate((k) => window.__CITY__.travel(k), id); await frames(70); rows.push([id, ...(await round()), await weigh()]); }
  if (ON) for (const [n, x, z] of [['home gate', 349, 287], ['home yard', 339, 284], ['in your home', 330, 287], ['street, west', 364, 320], ['in the store', 363, 331], ['street, middle', 400, 321], ['street, east', 450, 321]]) { await page.evaluate(([a, c]) => window.__HOME__.warp(a, c, 0), [x, z]); await frames(90); rows.push([n, ...(await round()), await weigh()]); }
} else if (PART === 'coast') {
  await page.evaluate(() => window.__sail('coast')); await page.waitForFunction(() => window.__page === 'coast', null, { timeout: 120000 }); await frames(260);
  for (const [n, x, z] of [['dock', 55, 24], ['beach', 92, 30], ['town', 104, 24], ['market', 124, 16], ['strip', 170, -30], ['your home there', 113, -62], ['dunes', 91, 106]]) { await page.evaluate(([a, c]) => { const h = window.__seam('city').host; h.player.warp = { x: a, y: h.world.groundY(a, c) ?? 3, z: c }; }, [x, z]); await frames(110); rows.push([n, ...(await round()), await weigh()]); }
} else {   // flip: your home and the street put away and back, in turn, in the one page
  for (const [n, x, z] of [['home gate', 349, 287], ['street, west', 364, 320]]) { await page.evaluate(([a, c]) => window.__HOME__.warp(a, c, 0), [x, z]); await frames(120);
    const r = await page.evaluate(async () => { const s = window.__SC, e = s.getEngine(), own = s.rootNodes.concat(s.transformNodes).filter((q) => /^((venue_props_)?(home|street)|city_hollow)/i.test(q.name) && q.setEnabled), T = { on: [], off: [] }; const top = own.filter((q) => !own.includes(q.parent) && q.isEnabled(false));
      for (let k = 0; k < 24; k++) { const w = k % 2 ? 'off' : 'on'; for (const q of top) q.setEnabled(w === 'on'); let i = 0, was = 0; await new Promise((r) => { const o = e.onEndFrameObservable.add(() => { const t = window.__real(); if (i > 3) T[w].push([t - was, t - window.__t0]); was = t; if (++i > 16) { e.onEndFrameObservable.remove(o); r(); } }); }); }
      for (const q of top) q.setEnabled(true); const mid = (a, j) => { const v = a.map((p) => p[j]).sort((p, q) => p - q); return +v[v.length >> 1].toFixed(2); };
      return { roots: top.map((q) => q.name), frame: [mid(T.on, 0), mid(T.off, 0)], own: [mid(T.on, 1), mid(T.off, 1)] }; });
    rows.push([n, JSON.stringify(r)]); }
}
const row = JSON.parse(fs.readFileSync(path.join(HERE, '../../../lib/babylon/config/mobileBudget.json'), 'utf8')).modes[PART === 'coast' ? 'coast_zone' : 'city'].budget;
fs.writeFileSync(out, JSON.stringify({ size, PART, ON, openMs, rows, errs }, null, 1));
console.log(`${size} ${PART} picks ${ON ? 'on' : 'off'}: open ${openMs} ms; row ${row.drawCalls}/${row.activeMeshes}/${row.textureMb} MB`);
for (const r of rows) console.log(`  ${r[1] > row.drawCalls || r[2] > row.activeMeshes ? 'OVER ' : '     '}${r.join('  ')}`);
if (errs.length) console.log('errors', [...new Set(errs)].slice(0, 4));
await b.close(); process.exit(0);
