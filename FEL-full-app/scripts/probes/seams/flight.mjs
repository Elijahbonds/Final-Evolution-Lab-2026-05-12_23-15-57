// lane/travel, world seams: one unbroken flight from the city's beach to the Coast and back, on the real pages (world.tsx).
//   PORT=3985 [EVERY=15] node scripts/probes/seams/flight.mjs <site> <outDir> <phone|desk|small> [seams 0|1]
// One drawn frame is 1/60 s for the game (a virtual clock), however long this computer takes to draw it, so pace and stops are the game's own.
// Writes track.json (every frame: page, place, pace, height, heading, cloud, black or not) and, with EVERY, a picture every so many frames.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const { chromium } = createRequire(path.join(HERE, '../../../package.json'))('playwright-core');
const [site, out, size = 'small', seams = '1'] = process.argv.slice(2), PORT = process.env.PORT ?? '3985', EVERY = Number(process.env.EVERY ?? 0), MAX = Number(process.env.FRAMES ?? 2600);
fs.mkdirSync(out, { recursive: true });
const SZ = { small: [195, 422, 1, true], phone: [390, 844, 1.5, true], desk: [1280, 720, 1, false] }[size];
const srv = spawn(process.execPath, [path.join(HERE, '../hoops-gap/serve.mjs'), site, PORT], { stdio: 'ignore' });
process.on('exit', () => { try { srv.kill(); } catch { /* gone */ } });
await new Promise((r) => setTimeout(r, 600));
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_EXE ?? '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: SZ[0], height: SZ[1] }, deviceScaleFactor: SZ[2], isMobile: SZ[3], hasTouch: SZ[3] });
await ctx.addInitScript(() => {
  let vt = performance.now(), last = -1; const raf = window.requestAnimationFrame.bind(window);
  window.__allow = Infinity; performance.now = () => vt;
  const pump = (cb) => raf((ts) => { if (window.__allow <= 0 && ts !== last) { pump(cb); return; } if (ts !== last) { last = ts; vt += 1000 / 60; window.__allow--; } cb(vt); });
  window.requestAnimationFrame = (cb) => { pump(cb); return 0; };
  window.__name = window.__name || function (f) { return f; };
  localStorage.setItem('fel.city.pos', JSON.stringify({ x: -20, z: -20, yaw: -Math.PI / 2, t: Date.now() }));
});
const page = await ctx.newPage(); const errs = [];
page.on('pageerror', (e) => errs.push(e.message.slice(0, 300))); page.on('console', (m) => { if (m.type() === 'error' || /WORLD/.test(m.text())) errs.push(m.text().slice(0, 200)); });
await page.goto(`http://127.0.0.1:${PORT}/world.html?agent=1&perf=off&feel=${encodeURIComponent(JSON.stringify({ 'world.seams': Number(seams), 'travel.poses': 1 }))}`, { timeout: 120000 });
await page.addStyleTag({ content: 'body > div[style*="z-index: 99999"]{display:none!important}' });   // the dev frame counter
await page.waitForFunction(() => window.__stage?.()?.now?.phase === 'playing' && window.__seam('city'), null, { timeout: 180000, polling: 300 });
await page.evaluate(() => { window.__allow = 0; });
await page.evaluate(() => {
  const bus = window.__stage().bus, T = (window.__T = []); let f = 0, was = null, leg = 0, at0 = 0;
  const btn = (k, p) => bus.emit({ t: 'button', btn: k, pressed: p }); window.__btn = btn;
  const seen = new WeakSet();
  const tick = () => {
    requestAnimationFrame(tick);
    const st = window.__stage(), id = st.now?.id, s = id && window.__seam(id); if (!s) return;
    const scene = s.scene, me = s.host.player, eng = scene.getEngine();
    if (!seen.has(eng) && window.__small) { seen.add(eng); eng.setHardwareScalingLevel(window.__small); }
    const sp = Math.hypot(me.vel.x, me.vel.y, me.vel.z), v = scene.getMeshByName('seam_cloud');
    T.push({ f, page: window.__page, id, x: +me.pos.x.toFixed(1), y: +me.pos.y.toFixed(1), z: +me.pos.z.toFixed(1), sp: +sp.toFixed(2), yaw: +me.facingYaw.toFixed(3), state: me.state, veil: v?.isVisible ? +v.material.alpha.toFixed(2) : 0, next: st.next ? st.next.phase : null });
    // the hand: run, jump twice, climb, cruise out to sea; over the Coast turn round and fly home, down onto the sand
    if (f === 20) bus.emit({ t: 'stick', side: 'L', x: 0, y: -1 });
    if (f === 40) btn('A', true); if (f === 52) btn('A', false); if (f === 60) btn('A', true); if (f === 200) btn('A', false);
    if (f === 205) btn('B', true);
    if (leg === 0 && id === 'coast') { leg = 1; at0 = f; }
    if (leg === 1 && f > at0 + 330) { leg = 2; bus.emit({ t: 'stick', side: 'L', x: 1, y: -0.2 }); }
    if (leg === 2 && Math.sin(me.facingYaw) > 0.98) { leg = 3; bus.emit({ t: 'stick', side: 'L', x: 0, y: -1 }); }
    if (leg === 3 && id === 'city') { leg = 4; at0 = f; }
    if (leg === 4 && f > at0 + 60) { leg = 5; btn('B', false); btn('L1', true); }
    if (leg === 5 && me.grounded) { leg = 6; btn('L1', false); window.__done = f; }
    f++;
  };
  requestAnimationFrame(tick);
});
if (!EVERY) await page.evaluate(() => { window.__small = 6; });
const step = async (n) => { await page.evaluate((k) => { window.__allow = k; }, n); await page.waitForFunction(() => window.__allow <= 0, null, { timeout: 120000, polling: 20 }); };
let n = 0; const every = EVERY || 60, FROM = Number(process.env.FROM ?? 0);
if (FROM) await step(FROM);
for (let f = 0; f < MAX; f += every) {
  await step(every);
  if (EVERY) await page.screenshot({ path: path.join(out, `${String(n++).padStart(3, '0')}.jpg`), type: 'jpeg', quality: 80 });
  const d = await page.evaluate(() => (window.__done ? window.__T.at(-1).f - window.__done : -1)); if (d > 120) break;
}
const T = await page.evaluate(() => window.__T), went = await page.evaluate(() => window.__went);
fs.writeFileSync(path.join(out, 'track.json'), JSON.stringify({ every, errs, T }));
let last = null; for (const t of T) { if (!last || t.id !== last.id || t.page !== last.page || t.next !== last.next || t.state !== last.state || t.f % 120 === 0) console.log(JSON.stringify(t)); last = t; }
const loss = T.slice(1).reduce((m, t, i) => (T[i].sp - t.sp > m.d ? { d: T[i].sp - t.sp, f: t.f, id: t.id } : m), { d: 0 });
console.log('biggest loss of pace in a frame', loss.d.toFixed(2), 'at', loss.f, loss.id, '| went', went, '| errors', errs.length, errs.slice(0, 4));
await b.close(); process.exit(0);
