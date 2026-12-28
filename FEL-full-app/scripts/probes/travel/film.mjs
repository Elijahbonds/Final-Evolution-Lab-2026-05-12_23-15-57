// lane/travel: one unbroken run in the real city, the same button presses with the knob off ("today") and on ("new"), frame by frame.
//   node scripts/probes/hoops-gap/build.mjs <site> travel --dev      (ENTRY=../travel/entry.tsx; <site>/tw.css = npx tailwindcss -i app/globals.css)
//   PORT=3990 node scripts/probes/travel/film.mjs <site> <outDir> <today|new> <phone|side|desk>
// The page's clock is virtual (one drawn frame = 1/60 s) and stands still while a picture is taken. Writes <outDir>/<side>-<size>/NNN.jpg and
// track.json: place, pace, height, state and ride at every drawn frame. Read-only: nothing here ships.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const { chromium } = createRequire(path.join(HERE, '../../../package.json'))('playwright-core');
const [site, outDir, side = 'new', size = 'phone'] = process.argv.slice(2);
const PORT = process.env.PORT ?? '3990', EVERY = Number(process.env.EVERY ?? 6), SECS = Number(process.env.SECS ?? 13);
const FEEL = { ...(side === 'new' ? { 'travel.flow': 1 } : {}), ...JSON.parse(process.env.FEEL ?? '{}') };
/** The Market's kicker: the street runs on 260 m past it. You arrive 30 m before it, facing it (the city's own saved position). */
const RUN = { id: 'travel.kicker.market', x: 591, z: 192, yaw: Math.PI / 2, back: 30 };
const SIZE = { phone: { width: 390, height: 844, dpr: 1.5, touch: true }, side: { width: 844, height: 390, dpr: 1.5, touch: true }, desk: { width: 1280, height: 720, dpr: 1, touch: false } }[size];
const OUT = path.join(outDir, `${side}-${size}`);
fs.mkdirSync(OUT, { recursive: true });
const html = path.join(site, 'travel.html'), h = fs.readFileSync(html, 'utf8');
if (!h.includes('tw.css')) fs.writeFileSync(html, h.replace('</head>', '<link rel="stylesheet" href="/tw.css"></head>'));
const srv = spawn(process.execPath, [path.join(HERE, '../hoops-gap/serve.mjs'), site, PORT], { stdio: 'ignore' });
process.on('exit', () => { try { srv.kill(); } catch { /* gone */ } });
await new Promise((r) => setTimeout(r, 600));
const INIT = `(() => {
  let vt = performance.now(), lastTs = -1; const raf = window.requestAnimationFrame.bind(window);
  window.__allow = Infinity;
  performance.now = () => vt;
  const pump = (cb) => raf((ts) => { if (window.__allow <= 0 && ts !== lastTs) { pump(cb); return; } if (ts !== lastTs) { lastTs = ts; vt += 1000 / 60; window.__allow--; } cb(vt); });
  window.requestAnimationFrame = (cb) => { pump(cb); return 0; };
  let t = 7 >>> 0;
  Math.random = () => { t += 0x6D2B79F5; let r = Math.imul(t ^ (t >>> 15), 1 | t); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; };
  window.__name = window.__name || function (f) { return f; };
})()`;
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_EXE ?? '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: SIZE.width, height: SIZE.height }, deviceScaleFactor: SIZE.dpr, isMobile: SIZE.touch, hasTouch: SIZE.touch });
await ctx.addInitScript({ content: INIT });
await ctx.addInitScript((p) => { localStorage.setItem('fel.city.pos', JSON.stringify({ ...p, t: Date.now() })); }, { x: RUN.x - Math.sin(RUN.yaw) * RUN.back, z: RUN.z - Math.cos(RUN.yaw) * RUN.back, yaw: RUN.yaw });
const page = await ctx.newPage();
const errs = []; page.on('pageerror', (e) => errs.push(e.message.slice(0, 200)));
await page.goto(`http://127.0.0.1:${PORT}/travel.html?mode=city&perf=off${SIZE.touch ? '&touch=1' : ''}&feel=${encodeURIComponent(JSON.stringify(FEEL))}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
for (let i = 0; i < 240; i++) {
  const ph = await page.evaluate(() => window.__phase ?? '');
  if (ph === 'playing' || ph === 'error') break;
  if (ph === 'ready' || ph === 'paused') await page.evaluate(() => { for (const p of [true, false]) window.__bus.emit({ t: 'button', btn: 'START', pressed: p }); });
  await page.waitForTimeout(500);
}
const step = async (n) => { await page.evaluate((k) => { window.__allow = k; }, n); await page.waitForFunction(() => window.__allow <= 0, null, { timeout: 120000, polling: 15 }); };
await page.evaluate(() => { window.__allow = 0; });
const plan = await page.evaluate((id) => {
  const p = window.__ramps().find((r) => r.id === id), me = window.__CITY__.state();
  document.head.appendChild(document.createElement('style')).textContent = 'body > div[style*="z-index: 99999"]{display:none!important}';   // the dev frame counter
  return { me: { x: me.x, z: me.z }, k: p && { x: p.at[0], z: p.at[2], dx: Math.round(Math.sin(p.yaw)), dz: Math.round(Math.cos(p.yaw)), id: p.id } };
}, RUN.id);
const k = plan.k;
if (!k || k.x !== RUN.x || k.z !== RUN.z) { console.error('the kicker moved: edit RUN', JSON.stringify(plan)); process.exit(2); }
await step(60);   // the deferred scenery
// turn the camera to the run, then the same presses either side
await page.evaluate(([k]) => {
  const bus = window.__bus, C = window.__CITY__, scene = window.__FEL_DEV__.scene;
  const btn = (b, p) => bus.emit({ t: 'button', btn: b, pressed: p });
  const si = window.__FEL_DEV__.instrument(); const T = (window.__TRACK = []); let f = 0, jumps = 0, at0 = 0, was = null, dash = false, down = false, landed = -1;
  bus.emit({ t: 'stick', side: 'L', x: 0, y: -1 });   // a real stick, held forward all the way
  window.__pilot = scene.onBeforeRenderObservable.add(() => {
    const s = C.state(), t = f++ / 60, along = (s.x - k.x) * k.dx + (s.z - k.z) * k.dz, ride = window.__rideUi.getSnapshot().ride, way = window.__travelUi.getSnapshot().way;
    const sp = was ? Math.hypot(s.x - was.x, s.z - was.z) * 60 : 0, vy = was ? (s.y - was.y) * 60 : 0; was = s;
    T.push({ f, x: s.x, y: s.y, z: s.z, sp, vy, ride, way, along, draws: si.drawCallsCounter.current, meshes: scene.getActiveMeshes().length });
    if (f === 40) { bus.emit({ t: 'dpad', dir: 'down', pressed: true }); bus.emit({ t: 'dpad', dir: 'down', pressed: false }); if (!window.__travelUi.getSnapshot().on) window.__rideUi.request('board'); }   // today: the page's chip
    if (jumps === 0 && along > 2.2) { jumps = 1; at0 = t; btn('A', true); }
    if (jumps === 1 && t - at0 > 0.3) { jumps = 2; btn('A', false); }
    if (jumps === 2 && t - at0 > 0.42) { jumps = 3; btn('A', true); }
    if (jumps === 3 && t - at0 > 1.5) { jumps = 4; btn('A', false); }
    if (!dash && t - at0 > 1.7 && jumps === 4) { dash = true; btn('B', true); }
    if (dash && !down && t - at0 > 3.6) { down = true; btn('L1', true); }
    if (down && landed < 0 && s.y < 0.05) { landed = t; btn('L1', false); btn('B', false); }
  });
}, [k]);
let n = 0;
const base = await page.evaluate(() => window.__FEL_DEV__.scene.getEngine().getHardwareScalingLevel());
const scale = (r) => page.evaluate((v) => window.__FEL_DEV__.scene.getEngine().setHardwareScalingLevel(v), base * r);
for (let f = 0; f < SECS * 60; f += EVERY) {
  // the frames between two pictures are drawn small (the software renderer's time is all pixels), the picture's own at full size
  await scale(6); await step(EVERY - 2); await scale(1); await step(2);
  await page.screenshot({ path: path.join(OUT, `${String(n++).padStart(3, '0')}.jpg`), type: 'jpeg', quality: 82 });
}
const track = await page.evaluate(() => window.__TRACK);
fs.writeFileSync(path.join(OUT, 'track.json'), JSON.stringify({ plan, every: EVERY, errs, track }));
const moved = track.filter((p, i) => i === 0 || p.sp > 0);   // a drawn frame the sim's fixed clock skipped is not a stop
const worst = moved.slice(1).reduce((m, p, i) => Math.max(m, moved[i].sp - p.sp), 0);
console.log(`${side} ${size}: ${n} pictures, top ${Math.max(...track.map((p) => p.sp)).toFixed(1)} m/s, highest ${Math.max(...track.map((p) => p.y)).toFixed(1)} m, biggest loss in one frame ${worst.toFixed(1)} m/s, draws ${Math.max(...track.map((p) => p.draws))}, meshes ${Math.max(...track.map((p) => p.meshes))}, errors ${errs.length}`);
await b.close(); process.exit(0);
