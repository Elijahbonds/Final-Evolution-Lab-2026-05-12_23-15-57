// lane/travel, world seams: one unbroken flight from the city's beach to the Coast and back, on the real pages (world.tsx).
//   PORT=3985 [EVERY=15] node scripts/probes/seams/flight.mjs <site> <outDir> <phone|desk|small> [there|journey|turn|boat|step3|isle|strip]
//   strip: the plane from Skyfield to the Coast's strip, out, in again and home (FEEL='{"travel.coastStrip":1}').
//   there: fly out from Venice's beach and back. journey: run, skate, take off from a ramp, fly to the Coast, land, take the boat home.
// One drawn frame is 1/60 s for the game (a virtual clock), however long this computer takes to draw it, so pace and stops are the game's own.
// Writes track.json (every frame: page, place, pace, height, heading, cloud, black or not) and, with EVERY, a picture every so many frames.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const { chromium } = createRequire(path.join(HERE, '../../../package.json'))('playwright-core');
const [site, out, size = 'small', shot = 'there'] = process.argv.slice(2), seams = '1', PORT = process.env.PORT ?? '3985', EVERY = Number(process.env.EVERY ?? 0), MAX = Number(process.env.FRAMES ?? 2600);
fs.mkdirSync(out, { recursive: true });
const SZ = { small: [195, 422, 1, true], phone: [390, 844, 1.5, true], desk: [1280, 720, 1, false] }[size];
const srv = spawn(process.execPath, [path.join(HERE, '../hoops-gap/serve.mjs'), site, PORT], { stdio: 'ignore' });
process.on('exit', () => { try { srv.kill(); } catch { /* gone */ } });
await new Promise((r) => setTimeout(r, 600));
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_EXE ?? '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: SZ[0], height: SZ[1] }, deviceScaleFactor: SZ[2], isMobile: SZ[3], hasTouch: SZ[3] });
await ctx.addInitScript((shot) => {
  let vt = performance.now(), last = -1; const raf = window.requestAnimationFrame.bind(window);
  window.__allow = Infinity; performance.now = () => vt;
  // repeating checks of a second or more (the frame guard's) count the film's time too, or a slow computer has them fire every few pictures
  const every = window.setInterval.bind(window); window.setInterval = (cb, ms, ...a) => { if (!(ms >= 1000) || typeof cb !== 'function') return every(cb, ms, ...a); let at = vt; return every(() => { if (vt - at >= ms) { at = vt; cb(...a); } }, 50); };
  const pump = (cb) => raf((ts) => { if (window.__allow <= 0 && ts !== last) { pump(cb); return; } if (ts !== last) { last = ts; vt += 1000 / 60; window.__allow--; } cb(vt); });
  window.requestAnimationFrame = (cb) => { pump(cb); return 0; };
  window.__name = window.__name || function (f) { return f; };
  localStorage.setItem('fel.city.pos', JSON.stringify(shot === 'strip' ? { x: 758, z: -220.5, yaw: Math.PI / 2, t: Date.now() } : shot === 'turn' || shot === 'boat' || shot === 'step3' || shot === 'isle' ? { x: -100.5, z: -69, yaw: -Math.PI / 2, t: Date.now() } : shot === 'journey' ? { x: 296, z: -128, yaw: Math.PI / 2, t: Date.now() } : { x: -20, z: -20, yaw: -Math.PI / 2, t: Date.now() }));
}, shot);
const page = await ctx.newPage(); const errs = [];
page.on('pageerror', (e) => errs.push(e.message.slice(0, 300))); page.on('console', (m) => { if (m.type() === 'error' || /WORLD/.test(m.text())) errs.push(m.text().slice(0, 200)); });
await page.goto(`http://127.0.0.1:${PORT}/world.html?agent=1&perf=off&feel=${encodeURIComponent(JSON.stringify({ 'world.seams': Number(seams), 'travel.poses': 1, ...JSON.parse(process.env.FEEL ?? '{}') }))}`, { timeout: 120000 });
await page.addStyleTag({ content: 'body > div[style*="z-index: 99999"]{display:none!important}' });   // the dev frame counter
await page.waitForFunction(() => window.__stage?.()?.now?.phase === 'playing' && window.__seam('city'), null, { timeout: 180000, polling: 300 });
await page.evaluate(() => { window.__allow = 0; });
await page.evaluate((shot) => {
  const bus = window.__stage().bus, T = (window.__T = []); let f = 0, was = null, leg = 0, at0 = 0;
  const btn = (k, p) => bus.emit({ t: 'button', btn: k, pressed: p }); window.__btn = btn;
  const seen = new WeakSet();
  const press = (k, n = 6) => { btn(k, true); later.push([f + n, () => btn(k, false)]); }, later = [];
  /** The stick toward a point, as a thumb would: against where the camera looks. */
  // the game keeps the camera's bearing while the stick is held: let go for a frame now and then, as a thumb does
  const go = (s, me, x, z, push = 1) => { if (f % 12 === 0) { bus.emit({ t: 'stick', side: 'L', x: 0, y: 0 }); return; } if (f % 12 !== 2) return; const d = s.camera.getForwardRay().direction, c = Math.atan2(d.x, d.z), w = Math.atan2(x - me.pos.x, z - me.pos.z) - c; bus.emit({ t: 'stick', side: 'L', x: Math.sin(w) * push, y: -Math.cos(w) * push }); };
  const stop = () => bus.emit({ t: 'stick', side: 'L', x: 0, y: 0 });
  const card = (id) => { const b = document.querySelector(`[data-testid="${id}"]`); if (b) b.click(); return !!b; };
  const journey = (s, me, scene, id, st) => {
    for (let i = later.length - 1; i >= 0; i--) if (f >= later[i][0]) later.splice(i, 1)[0][1]();
    const near = (x, z, r) => Math.hypot(me.pos.x - x, me.pos.z - z) < r;
    if (leg === 0) { if (f === 10) bus.emit({ t: 'stick', side: 'L', x: 0, y: -1 }); if (f === 70) { for (const p of [true, false]) bus.emit({ t: 'dpad', dir: 'down', pressed: p }); } if (me.pos.x > 336.6) { leg = 1; at0 = f; press('A', 14); } }
    else if (leg === 1) { if (f === at0 + 22) btn('A', true); if (f > at0 + 30) go(s, me, -900, -128); if (me.pos.y > 44) { btn('A', false); btn('B', true); leg = 2; } }   // up over the roofs, round to the sea
    else if (leg === 2) {
      const e = Math.atan2(Math.sin(-Math.PI / 2 - me.facingYaw), Math.cos(-Math.PI / 2 - me.facingYaw));
      if (s.host.movement.inspect(s.host.playerId)?.flight.mode === 'cruise') bus.emit({ t: 'stick', side: 'L', x: Math.max(-1, Math.min(1, e * 2)), y: -1 }); else go(s, me, -900, me.pos.z);
      if (id === 'coast' && me.pos.x < 128) { leg = 3; btn('B', false); btn('L1', true); }
    }
    else if (leg === 3) { go(s, me, 86, 0); if (me.grounded) { btn('L1', false); leg = 4; } }
    else if (leg === 4) { go(s, me, 78, 24); if (near(78, 24, 4)) leg = 5; }
    else if (leg === 5) { go(s, me, 47, 24, 0.7); if (near(47, 24, 3)) { stop(); leg = 6; at0 = f; } }
    else if (leg === 6) { if (f > at0 + 30 && card('coast-to-venice')) { leg = 7; at0 = f; } }
    else if (leg === 7) { if (id === 'city' && window.__page === 'city' && f > at0 + 150) { leg = 8; at0 = f; } }
    else if (leg === 8) { go(s, me, -40, -69); if (f > at0 + 90 && !window.__done) window.__done = f; }
  };
  // the last drawn frame's draw calls; texture memory as PerfMonitor counts it (render targets left out, a compressed map at a byte a pixel)
  const count = (e) => { const c = e._drawCalls; if (!c) return 0; const n = c.current; c.fetchNewFrame(); return n || c.lastSecAverage || 0; };
  const weigh = (e) => { let b = 0; for (const t of e.getLoadedTexturesCache()) { if (t.source === 5 || t.source === 12 || t.source === 14 || t.source === 6) continue; b += t.width * t.height * (t._compression ? 1 : t.type === 1 ? 16 : t.type === 2 ? 8 : 4) * (t.isCube ? 6 : 1) * (t.generateMipMaps ? 4 / 3 : 1) * Math.max(1, t.depth || 1); } return Math.round(b / 1048576); };
  const tick = () => {
    requestAnimationFrame(tick);
    const st = window.__stage(), id = st.now?.id, s = id && (window.__seam(id) ?? window.__seam('city')); if (!s) return;
    const scene = s.scene, me = s.host.player, eng = scene.getEngine();
    if (!seen.has(eng) && window.__small) { seen.add(eng); eng.setHardwareScalingLevel(window.__small); }
    const sp = Math.hypot(me.vel.x, me.vel.y, me.vel.z), v = scene.getMeshByName('seam_cloud');
    T.push({ f, page: window.__page, id, x: +me.pos.x.toFixed(1), y: +me.pos.y.toFixed(1), z: +me.pos.z.toFixed(1), sp: +sp.toFixed(2), yaw: +me.facingYaw.toFixed(3), state: me.state, ground: me.grounded, draws: count(eng), cam: [...scene.activeCamera.position.asArray(), ...scene.activeCamera.getForwardRay().direction.asArray()].map((v) => +v.toFixed(2)), meshes: scene.getActiveMeshes().length, mb: f % 30 ? undefined : weigh(eng), veil: v?.isVisible ? +v.material.alpha.toFixed(2) : 0, next: st.next ? st.next.phase : null });
    if (shot === 'turn' || shot === 'boat') {   // stand by the boat's pier (boat: sail out and home first), then run toward the camera
      if (shot === 'boat' && leg === 0) { if (f === 5) window.__stage().ferry('coast'); if (f > 30 && id === 'coast') { if (!at0) at0 = f; if (f === at0 + 120) window.__stage().ferry('city'); if (f > at0 + 121) leg = -1; } f++; return; }
      if (leg === -1) { if (id === 'city') { leg = 1; at0 = f + 90; } f++; return; }
      if (f >= at0 + 30) go(s, me, -40, -69); if (f > at0 + 240) window.__done ??= f; f++; return;
    }
    if (shot === 'isle') {   // sail to the Coast, take off, west over the sea to the Sanctuary's island, down on its beach, in at the gate, then home by the page's way out
      if (leg === 0) { if (f === 5) window.__stage().ferry('coast'); if (id === 'coast' && window.__page === 'coast') { leg = 1; at0 = f + 80; } }
      else if (leg === 1) { if (f === at0) btn('A', true); if (f === at0 + 12) btn('A', false); if (f === at0 + 20) btn('A', true); if (f > at0 + 60) go(s, me, -900, me.pos.z); if (me.pos.y > 38) { btn('A', false); btn('B', true); leg = 2; } }
      else if (leg === 2) { go(s, me, -900, me.pos.z); if (id === 'sanctuary' && window.__page === 'sanctuary') { leg = 3; } }
      else if (leg === 3) { go(s, me, 0, -42); if (Math.hypot(me.pos.x, me.pos.z + 42) < 110) { btn('B', false); } if (Math.hypot(me.pos.x, me.pos.z + 42) < 60) btn('L1', true); if (me.grounded) { btn('L1', false); leg = 4; } }
      else if (leg === 4) { go(s, me, 0, -40); if (Math.hypot(me.pos.x, me.pos.z + 40) < 4) leg = 5; }
      else if (leg === 5) { go(s, me, 0, -16); if (Math.hypot(me.pos.x, me.pos.z + 16) < 3) { leg = 6; at0 = f; stop(); } }
      else if (leg === 6) { if (f === at0 + 120) window.__sail('coast'); if (id === 'coast' && window.__page === 'coast' && f > at0 + 240) window.__done ??= f; }
      f++; return;
    }
    if (shot === 'strip') {
      const p = window.__CITY__.plane(), use = () => { for (const q of [true, false]) bus.emit({ t: 'dpad', dir: 'down', pressed: q }); };
      Object.assign(T.at(-1), { mode: p.mode, px: +p.s.pos.x.toFixed(1), py: +p.s.pos.y.toFixed(1), pz: +p.s.pos.z.toFixed(1), hint: document.querySelector('[data-testid="travel-hint"]')?.textContent ?? null });
      /** Steer the plane for a point, holding a height. */
      const to = (x, z, y, r) => { const q = p.s, e = Math.atan2(x - q.pos.x, z - q.pos.z) - q.heading; bus.emit({ t: 'stick', side: 'L', x: Math.max(-1, Math.min(1, Math.atan2(Math.sin(e), Math.cos(e)) * 2.5)), y: -1 }); btn('A', q.pos.y < y - 1); btn('L1', q.pos.y > y + 1); return Math.hypot(x - q.pos.x, z - q.pos.z) < r; };
      const way = [[100, 105, 15], [150, 80, 14], [170, 40, 14], [170, 0, 14]];
      if (leg === 0) { if (f === 30) use(); if (f > 60) { btn('A', true); bus.emit({ t: 'stick', side: 'L', x: 0, y: -1 }); } if (p.s.pos.y > 14) { leg = 1; btn('A', false); } }
      else if (leg === 1) { to(960, -900, 44, 1); if (id === 'coast') { leg = 2; window.__w = 0; } }
      else if (leg === 2) { const w = way[window.__w]; if (to(...w, 14)) { window.__w++; if (window.__w === way.length) { leg = 3; btn('A', false); btn('L1', true); } } }
      else if (leg === 3) { const e = Math.atan2(170 - p.s.pos.x, -30) - p.s.heading; bus.emit({ t: 'stick', side: 'L', x: Math.max(-1, Math.min(1, Math.atan2(Math.sin(e), Math.cos(e)) * 2.5)), y: 1 }); if (p.mode === 'roll') btn('L1', false); if (p.mode === 'roll' && p.s.speed < 0.2) { leg = 4; at0 = f; stop(); use(); } }
      else if (leg === 4) { if (f === at0 + 90) use(); if (f === at0 + 150) { p.s.heading = Math.PI; } if (f > at0 + 150) { btn('A', true); bus.emit({ t: 'stick', side: 'L', x: 0, y: -1 }); } if (f > at0 + 160 && p.s.pos.y > 14) leg = 5; }
      else if (leg === 5) { if (to(90, -60, 34, 25)) leg = 6; }
      else if (leg === 6) { to(900, -60, 44, 1); if (id === 'city') { leg = 7; at0 = f; } }
      else { to(200, -60, 44, 1); if (f > at0 + 150) window.__done ??= f; }
      f++; return;
    }
    if (shot === 'step3') {   // sail to the Coast, run, take the board out, roll up the beach, then home through the map's list
      if (leg === 0) { if (f === 5) window.__stage().ferry('coast'); if (id === 'coast' && window.__page === 'coast') { leg = 1; at0 = f + 100; } }
      else if (leg === 1) { if (f === at0) for (const p of [true, false]) bus.emit({ t: 'dpad', dir: 'down', pressed: p }); if (f > at0 + 10) go(s, me, 90, 24); if (me.pos.x > 84) { leg = 2; at0 = f; stop(); } }
      else if (leg === 2) { if (f === at0 + 20) card('coast-map-open'); if (f === at0 + 140) { card('world-go-stop:market'); leg = 3; } }
      else if (leg === 3) { if (id === 'city' && window.__page === 'city') { leg = 4; at0 = f; } }
      else if (f === at0 + 100) card('city-map-open'); else if (f === at0 + 110) card('city-tab-world'); else if (f === at0 + 200) window.__done = f;
      f++; return;
    }
    if (shot === 'journey') { journey(s, me, scene, id, st); f++; return; }
    if (window.__wing && f === 300) for (const p of [true, false]) bus.emit({ t: 'dpad', dir: 'down', pressed: p });   // FEEL with travel.whistle 1: whistle, then get on
    if (window.__wing && f === 640) for (const p of [true, false]) bus.emit({ t: 'dpad', dir: 'down', pressed: p });
    if (window.__wing) { const w = scene.getTransformNodeByName('travel_wing_root')?.getChildren()[0]?.position; T.at(-1).wing = w ? +Math.hypot(w.x - me.pos.x, w.y - me.pos.y, w.z - me.pos.z).toFixed(1) : null; T.at(-1).way = window.__travelUi.getSnapshot().way; }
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
}, shot);
if (!EVERY) await page.evaluate(() => { window.__small = 6; });
if (process.env.FEEL?.includes('whistle')) await page.evaluate(() => { window.__wing = true; });
const step = async (n) => { await page.evaluate((k) => { window.__allow = k; }, n); await page.waitForFunction(() => window.__allow <= 0, null, { timeout: 120000, polling: 20 }); };
let n = 0; const every = EVERY || 60, FROM = Number(process.env.FROM ?? 0);
if (FROM) await step(FROM);
for (let f = 0; f < MAX; f += every) {
  await step(every);
  if (EVERY) await page.screenshot({ path: path.join(out, `${String(n++).padStart(3, '0')}.jpg`), type: 'jpeg', quality: 80 });
  const d = await page.evaluate(() => (window.__done ? window.__T.at(-1).f - window.__done : -1)); if (d > Number(process.env.TAIL ?? 120)) break;
}
const T = await page.evaluate(() => window.__T), went = await page.evaluate(() => window.__went);
fs.writeFileSync(path.join(out, 'track.json'), JSON.stringify({ every, errs, T }));
let last = null; for (const t of T) { if (!last || t.id !== last.id || t.page !== last.page || t.next !== last.next || t.state !== last.state || t.f % 120 === 0) console.log(JSON.stringify(t)); last = t; }
const loss = T.slice(1).reduce((m, t, i) => (T[i].sp - t.sp > m.d ? { d: T[i].sp - t.sp, f: t.f, id: t.id } : m), { d: 0 });
console.log('biggest loss of pace in a frame', loss.d.toFixed(2), 'at', loss.f, loss.id, '| went', went, '| errors', errs.length, errs.slice(0, 4));
await b.close(); process.exit(0);
