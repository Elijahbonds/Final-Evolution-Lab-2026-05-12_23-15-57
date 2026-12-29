// THE TEST DRIVE on the real pages (lane/world-integrate, world.one): one automated, unbroken run on the city's and the Coast's own page components
// (scripts/probes/seams/world.tsx): the street, in at your own door and out, over to the Coast, ice and stone, a fight in the ring, back to the city. It
// never reloads: the page, the engine and the player must be the same ones at the end. Every drawn frame it writes down how long the frame took on this
// computer, draws, meshes, textures and the page's memory; errors are kept the whole way.
//   node scripts/probes/seams/build.mjs <site> --prod && npx tailwindcss -i app/globals.css -o <site>/tw.css
//   node scripts/probes/world-integrate/drive.mjs <site> <newOutDir> [phone|desk]        PORT=4061 PICS=1 ONE=1
//   ROUTE=new: a new player's evening with the owner's fifteen picks on for this page only and world.one off: home, one thing built, the street, a shop,
//   the map, take off, whistle, over the sea in the air, a grey hollow lit, home by boat. FILM=6: a picture every six frames (ffmpeg makes the film).
// One frame is a sixtieth for the game, however long this computer takes. Its times compare places with each other: they are not a phone's.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const HERE = path.dirname(fileURLToPath(import.meta.url)), { chromium } = createRequire(path.join(HERE, '../../../package.json'))('playwright-core');
const [site, out, size = 'phone'] = process.argv.slice(2), PORT = process.env.PORT ?? '4061', PICS = process.env.PICS !== '0', MAX = Number(process.env.FRAMES ?? 9000);
fs.mkdirSync(out, { recursive: true });
const srv = spawn(process.execPath, [path.join(HERE, '../hoops-gap/serve.mjs'), site, PORT], { stdio: 'ignore' }); process.on('exit', () => { try { srv.kill(); } catch { /* gone */ } });
await new Promise((r) => setTimeout(r, 700));
const exe = process.env.CHROMIUM_EXE ?? (fs.existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : '/usr/bin/google-chrome');
const b = await chromium.launch({ executablePath: exe, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--enable-precise-memory-info', '--js-flags=--expose-gc'] });
const phone = size === 'phone', ctx = await b.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 960, height: 540 }, isMobile: phone, hasTouch: phone });
await ctx.addInitScript(() => {
  const real = performance.now.bind(performance); let vt = real(), last = -1; const raf = window.requestAnimationFrame.bind(window);
  window.__real = real; window.__allow = Infinity; 
  // inside a frame time passes for real (so "stop after 4 ms" loops do stop), and never runs past the next frame
  let began = real(), said = vt; performance.now = () => (said = Math.max(said, vt + Math.min(16, real() - began)));
  // what a long frame was doing: shader programs made and waited for, pictures sent to the graphics card (count and ms)
  const G = (window.__gl = { prog: 0, progMs: 0, tex: 0, texMs: 0, names: [] }), P = WebGL2RenderingContext.prototype;
  const watch = (k, n, ms, src) => { const f0 = P[k]; P[k] = function (...a) { const t = real(); try { return f0.apply(this, a); } finally { G[ms] += real() - t; if (n) G[n]++; if (src) { const m = /#define SHADER_NAME (\S+)/.exec(a[1] ?? ''); if (m) G.names.push(m[1]); } } }; };
  watch('linkProgram', 'prog', 'progMs'); watch('compileShader', null, 'progMs'); watch('getProgramParameter', null, 'progMs'); watch('getShaderParameter', null, 'progMs'); watch('shaderSource', null, 'progMs', true); for (const k of ['texImage2D', 'texSubImage2D', 'compressedTexImage2D', 'texStorage2D', 'generateMipmap']) watch(k, k === 'texImage2D' || k === 'compressedTexImage2D' ? 'tex' : null, 'texMs');
  window.__boot = Math.random();
  const every = window.setInterval.bind(window); window.setInterval = (cb, ms, ...a) => { if (!(ms >= 1000) || typeof cb !== 'function') return every(cb, ms, ...a); let at = vt; return every(() => { if (vt - at >= ms) { at = vt; cb(...a); } }, 50); };
  const pump = (cb) => raf((ts) => { if (window.__allow <= 0 && ts !== last) { pump(cb); return; } if (ts !== last) { last = ts; vt += 1000 / 60; began = window.__began = real(); window.__allow--; } cb(vt); });
  window.requestAnimationFrame = (cb) => { pump(cb); return 0; }; window.__name = window.__name || ((f) => f);
  localStorage.setItem('fel.city.pos', JSON.stringify({ x: 351, z: 300, yaw: Math.PI, t: Date.now() }));
});
const page = await ctx.newPage(), errs = []; let loads = 0;
page.on('pageerror', (e) => errs.push(e.message.slice(0, 300))); page.on('load', () => { loads++; }); page.on('console', (m) => { if (m.type() === 'error' || /WORLD\]/.test(m.text())) errs.push(m.text().slice(0, 240)); });
const NEW = process.env.ROUTE === 'new', FILM = Number(process.env.FILM ?? 0), PICKS = ['world.seams', 'homes.on', 'homes.build', 'homes.city', 'homes.doors', 'homes.doorsFolk', 'homes.cornerDoor', 'homes.upstairs', 'homes.unlocks', 'homes.coast', 'homes.night', 'travel.whistle', 'travel.poses', 'travel.coastStrip', 'world.restore'];
const feel = { 'world.one': NEW ? 0 : Number(process.env.ONE ?? 1), ...(NEW ? Object.fromEntries(PICKS.map((k) => [k, 1])) : {}), ...JSON.parse(process.env.FEEL ?? '{}') };
await page.goto(`http://127.0.0.1:${PORT}/world.html?agent=1&perf=off&feel=${encodeURIComponent(JSON.stringify(feel))}`, { timeout: 120000 });
await page.addStyleTag({ content: 'body > div[style*="z-index: 99999"]{display:none!important}' });
await page.waitForFunction(() => window.__stage?.()?.now?.phase === 'playing' && window.__seam('city'), null, { timeout: 180000, polling: 300 });
await page.evaluate(([until, NEW, FILM]) => {
  window.__allow = 0; window.__until = until;
  const bus = window.__stage().bus, T = (window.__T = []), notes = (window.__notes = []); let f = 0, leg = 0, at0 = 0, sub = 0;
  const first = window.__seam('city'), engine0 = first.scene.getEngine(), host0 = first.host, body0 = first.host.player; if (!FILM) engine0.setHardwareScalingLevel(Math.max(engine0.getHardwareScalingLevel(), 3));
  const btn = (k, p) => bus.emit({ t: 'button', btn: k, pressed: p }), later = [], press = (k, n = 5) => { btn(k, true); later.push([f + n, () => btn(k, false)]); };
  const stop = () => bus.emit({ t: 'stick', side: 'L', x: 0, y: 0 }), card = (id) => { const e = document.querySelector(`[data-testid="${id}"]`); e?.click(); return !!e; };
  const next = (name) => { leg++; at0 = f; sub = 0; notes.push([f, name]); };
  const dpad = () => { for (const q of [true, false]) bus.emit({ t: 'dpad', dir: 'down', pressed: q }); }, note = (m) => notes.push([f, m]), things = () => { const d = window.__HOME__.doc(); return d.items.length + d.parts.length; }; let mem = {};
  const colour = () => { for (const k of Object.keys(localStorage)) { const m = /"coast\.colour":(\d+)/.exec(localStorage.getItem(k) ?? ''); if (m) return Number(m[1]); } return 0; };
  /** One thing out of the yard's shelf, moved until it fits, put down. True when the tool is shut. */
  const build = (t) => { const ui = window.__HOME__.ui(), ids = () => [...document.querySelectorAll('[data-testid^="home-"]')].map((q) => q.dataset.testid);
    if (t === 5) { mem = { n: things() }; if (!card('home-build')) note('no build button'); } if (t === 60) card('home-tab-yard'); if (t === 80) { const id = ids().find((q) => /bush|plant|flower/.test(q)); note(`picks ${id}`); if (id) card(id); }
    if (t > 110 && !mem.put) { if (ui.held && t < 160) bus.emit({ t: 'stick', side: 'L', x: 0.9, y: 0 }); else if (ui.held && !ui.ok) bus.emit({ t: 'stick', side: 'L', x: Math.floor(t / 60) % 2 ? 0.8 : -0.6, y: -0.5 }); else if (ui.held) { stop(); mem.put = t; card('home-place'); } }
    if (mem.put && t === mem.put + 40) { note(`put at ${JSON.stringify(window.__HOME__.doc().items.at(-1))}`); note(`things ${mem.n} -> ${things()}, kept ${ui.kept}`); if (things() !== mem.n + 1) note('STUCK: nothing was built'); card('home-done'); } return !!mem.put && t > mem.put + 80; };
  /** Off the ground, whistle, west over the sea, down by the grey hollow in the dunes. */
  const fly = (t, me, id, go) => { if (t === 0) mem = {}; if (t === 10) btn('A', true); if (t === 22) btn('A', false); if (t === 30) btn('A', true); if (t === 150) btn('A', false); if (t === 160) dpad(); if (t === 420) dpad(); if (t === 560) btn('B', true);
    if (id === 'city') { if (t > 40) go(-900, me.pos.z); return false; }
    mem.over ??= t; const d = Math.hypot(me.pos.x - 91, me.pos.z - 104); if (d > 25 && !mem.low) { go(91, 104); if (d < 70) btn('B', false); } else { mem.low ??= t; if (t === mem.low) dpad(); btn('L1', !me.grounded); go(91, 104); }
    if (me.grounded && mem.low) { btn('L1', false); btn('B', false); stop(); return true; } return false; };
  const cast = (k) => { const e = [...document.querySelectorAll('[data-testid^="coast-magic-"]')][k]; e?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 7 })); return !!e; };
  const LEGS = NEW ? [
    { n: 'the street', path: [[351, 292], [349.5, 287]] }, { n: 'up your path', path: [[338.9, 287]], r: 0.4 }, { n: 'one thing built', run: build }, { n: 'in at your door', path: [[336.7, 287], [335, 287], [333, 287]], r: 0.4 }, { n: 'at home', wait: 60 },
    { n: 'out again', path: [[334, 287], [335, 287], [336.7, 287], [338.9, 287], [349.5, 287]], r: 0.4 }, { n: 'down the street', path: [[352, 300], [352, 321], [362, 322]] }, { n: 'into the shop', path: [[362, 325.5], [362, 329]], r: 0.6 }, { n: 'in the shop', wait: 90 }, { n: 'out of the shop', path: [[362, 325.5], [362, 322]], r: 0.6 },
    { n: 'the map, to the beach', run: (t) => { if (t === 5) window.__CITY__.travel('venice'); return t > 60; } }, { n: 'off, whistle, over the sea', run: fly, max: 4200 },
    { n: 'to the grey hollow', path: [[91, 108]], r: 2 }, { n: 'light in it', run: (t, me, id, go) => { if (t < 30) { go(91, 118); return false; } if (t === 30) stop(); if (t === 40 && !cast(3)) note('STUCK: no spell buttons'); if (t === 360) { note(`colour ${colour()}`); if (!(colour() & 1)) note('STUCK: the hollow is still grey'); } return t > 365; } },
    { n: 'home over the sea', sail: 'city' }, { n: 'the city again', wait: 90 },
  ] : [
    { n: 'city: the street', path: [[351, 292], [349.5, 287]] }, { n: 'home: in at your door', path: [[338.9, 287], [336.7, 287], [335, 287], [333, 287]], r: 0.4 }, { n: 'home: inside', wait: 60 }, { n: 'home: out', path: [[334, 287], [335, 287], [336.7, 287], [338.9, 287], [349, 287]], r: 0.4 },
    { n: 'over to the Coast', sail: 'coast' }, { n: 'Coast: ashore', path: [[92, 26], [96, 46]] }, { n: 'Coast: a wall of stone', cast: 1 }, { n: 'Coast: flowers', cast: 3 }, { n: 'Coast: the stone goes back', wait: 1150 }, { n: 'Coast: past the town', path: [[111, 44], [111, 25], [150, 22]], r: 1.5 },
    { n: 'Coast: the ring', path: [[150, -25]], r: 1 }, { n: 'the fight', fight: true }, { n: 'home over the sea', sail: 'city' }, { n: 'city again', path: [], wait: 90 },
  ];
  const cur = () => LEGS[leg];
  const weigh = (e) => { let n = 0; for (const t of e.getLoadedTexturesCache()) { if ([5, 6, 12, 14].includes(t.source)) continue; n += t.width * t.height * (t._compression ? 1 : t.type === 1 ? 16 : t.type === 2 ? 8 : 4) * (t.isCube ? 6 : 1) * (t.generateMipMaps ? 4 / 3 : 1); } return n / 1048576; };
  const count = (e) => { const c = e._drawCalls; if (!c) return 0; const n = c.current; c.fetchNewFrame(); return n || c.lastSecAverage || 0; };
  let lastReal = window.__real(), mb = 0;
  let js = 0; first.scene.getEngine().onEndFrameObservable.add(() => { js = window.__real() - window.__began; }); const G = window.__gl, seen = new Set(first.scene.meshes), had = (sc) => { const out = []; for (const m of sc.getActiveMeshes().data.slice(0, sc.getActiveMeshes().length)) if (!seen.has(m)) { seen.add(m); out.push(m.name); } return out; };
  const tick = () => {
    requestAnimationFrame(tick);
    const st = window.__stage(), id = st.now?.id, s = id && (window.__seam(id) ?? window.__seam('city')); const now = window.__real();
    if (!s) { T.push({ f, id: id ?? null, gap: true }); f++; lastReal = now; return; }
    const scene = s.scene, me = s.host.player, eng = scene.getEngine(), L = cur();
    if (f % 30 === 0) mb = weigh(eng);
    if (window.__allow > -5) T.push({ f, leg, id, page: window.__page, ms: +(now - lastReal).toFixed(1), x: +me.pos.x.toFixed(1), y: +me.pos.y.toFixed(1), z: +me.pos.z.toFixed(1), state: me.state, hp: Math.round(me.stats.hp.cur), draws: count(eng), meshes: scene.getActiveMeshes().length, mb: +mb.toFixed(0), heap: Math.round((performance.memory?.usedJSHeapSize ?? 0) / 1048576), foes: [...s.host.world.actors.keys()].filter((k) => k.startsWith('spar.')).length, js: +js.toFixed(0), prog: G.prog, progMs: +G.progMs.toFixed(0), tex: G.tex, texMs: +G.texMs.toFixed(0), fresh: had(scene), shaders: G.names.splice(0), same: eng === engine0 && s.host === host0 && me === body0 });
    G.prog = G.progMs = G.tex = G.texMs = 0; lastReal = now;
    for (let i = later.length - 1; i >= 0; i--) if (f >= later[i][0]) later.splice(i, 1)[0][1]();
    if (window.__until !== undefined && leg > window.__until) { window.__done ??= f; f++; return; }
    if (!L) { window.__done ??= f; f++; return; }
    const go = (x, z) => { if (f % 10 === 0) { stop(); return; } if (f % 10 !== 2) return; const d = scene.activeCamera.getForwardRay().direction, c = Math.atan2(d.x, d.z), w = Math.atan2(x - me.pos.x, z - me.pos.z) - c, far = Math.hypot(x - me.pos.x, z - me.pos.z), k = far < 1.2 ? 0.4 : far < 3 ? 0.55 : 1; bus.emit({ t: 'stick', side: 'L', x: Math.sin(w) * k, y: -Math.cos(w) * k }); };
    if (f - at0 > (L.max ?? 1500)) { notes.push([f, `STUCK in ${L.n} at ${me.pos.x.toFixed(1)}, ${me.pos.z.toFixed(1)}`]); stop(); next('(gave up)'); f++; return; }
    if (L.run) { if (L.run(f - at0, me, id, go)) { stop(); next(L.n); } }
    else if (L.path?.length) { const p = L.path[sub]; go(p[0], p[1]); if (Math.hypot(me.pos.x - p[0], me.pos.z - p[1]) < (L.r ?? 0.9)) { sub++; if (sub >= L.path.length) { stop(); next(L.n); } } }
    else if (L.sail) { if (f === at0 + 20) { stop(); if (!window.__sail(L.sail)) notes.push([f, `no boat to ${L.sail}`]); } if (id === L.sail && window.__page === L.sail && me.grounded && f > at0 + 150) next(L.n); }
    else if (L.cast !== undefined) { const all = [...document.querySelectorAll('[data-testid^="coast-magic-"]')]; if (f === at0 + 25) { const e = all[L.cast]; if (e) { e.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 7 })); } notes.push([f, `spell buttons on the page: ${all.length}`]); } if (f === at0 + 100) { const m = scene.metadata.felCoastChange; notes.push([f, `changes: ${m ? m.field.list.map((q) => q.k).join(',') : 'none mounted'}`]); next(L.n); } }
    else if (L.fight) {
      const foes = [...s.host.world.actors.values()].filter((a) => a.id.startsWith('spar.') && a.stats.hp.cur > 0).sort((p, q) => Math.hypot(p.pos.x - me.pos.x, p.pos.z - me.pos.z) - Math.hypot(q.pos.x - me.pos.x, q.pos.z - me.pos.z));
      if (foes.length) { L.seen = true; const t = foes[0], d = Math.hypot(t.pos.x - me.pos.x, t.pos.z - me.pos.z); if (d > 1.5) go(t.pos.x, t.pos.z); else if (f % 10 === 0) stop(); if (d < 2.6 && f % 16 === 0) press('X', 4); }
      else if (!L.seen) go(150, -25); else if (![...s.host.world.actors.keys()].some((k) => k.startsWith('spar.'))) { stop(); next(`${L.n} (hp ${Math.round(me.stats.hp.cur)})`); }
    } else if (f > at0 + (L.wait ?? 60)) next(L.n);
    f++;
  };
  requestAnimationFrame(tick);
}, [process.env.UNTIL ? Number(process.env.UNTIL) : undefined, NEW, FILM]);
const boot = await page.evaluate(() => window.__boot), t0 = Date.now(); let pics = new Set();
const STEP = FILM || 30; let shot = 0;
for (let f = 0; f < MAX; f += STEP) {
  await page.evaluate((n) => { window.__allow = n; }, STEP); await page.waitForFunction(() => window.__allow <= 0, null, { timeout: 120000, polling: 15 });
  const q = await page.evaluate(() => ({ leg: window.__T.at(-1).leg, done: !!window.__done, n: window.__notes.length, at: window.__T.at(-1) }));
  if (f % 300 === 0) console.log(`${f} leg ${q.leg} ${q.at.id} ${q.at.x}, ${q.at.y}, ${q.at.z} ${q.at.state} ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  if (FILM) await page.screenshot({ path: path.join(out, `film-${String(shot++).padStart(5, '0')}.jpg`), type: 'jpeg', quality: 80 });
  else if (PICS && !pics.has(q.leg) && q.leg !== undefined) { pics.add(q.leg); await page.evaluate(() => { window.__allow = 20; }); await page.waitForFunction(() => window.__allow <= 0, null, { timeout: 120000, polling: 15 }); await page.screenshot({ path: path.join(out, `${size}-${String(q.leg).padStart(2, '0')}.jpg`), type: 'jpeg', quality: 78 }); }
  if (q.done) break;
}
const { T, notes, boot2 } = await page.evaluate(() => ({ T: window.__T, notes: window.__notes, boot2: window.__boot }));
const by = {}; for (const t of T) { if (t.gap) continue; (by[t.leg] ??= []).push(t); }
const q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor((s.length - 1) * p)]; };
const rows = Object.entries(by).map(([l, a]) => ({ leg: Number(l), place: a[0].id, sec: +(a.length / 60).toFixed(1), fpsHere: +(1000 / q(a.map((t) => t.ms), 0.5)).toFixed(0), slowMs: q(a.map((t) => t.ms), 0.95), worstMs: Math.max(...a.map((t) => t.ms)), draws: Math.max(...a.map((t) => t.draws)), meshes: Math.max(...a.map((t) => t.meshes)), texMb: Math.max(...a.map((t) => t.mb)), heapMb: Math.max(...a.map((t) => t.heap)) }));
const ok = { loads, samePage: boot === boot2, sameEngineHostBody: T.every((t) => t.gap || t.same), framesWithNoPlace: T.filter((t) => t.gap).length, stuck: notes.filter((n) => /STUCK|no boat/.test(n[1])).length, errors: errs.length };
fs.writeFileSync(path.join(out, `${size}.json`), JSON.stringify({ size, feel, ok, rows, notes, errs, T }));
console.table(rows); console.log('long frames (over 200 ms):'); for (const t of T) if (t.ms > 200 && t.f > 20) console.log(` ${t.f} leg ${t.leg} ${t.id} ${t.ms} ms (the game's own code ${t.js}): programs ${t.prog} (${t.progMs} ms), pictures ${t.tex} (${t.texMs} ms), first seen ${t.fresh.length}: ${[...new Set(t.fresh)].slice(0, 8).join(' ')} | ${[...new Set(t.shaders)].join(' ')}`); console.log(notes.map((n) => `${n[0]} ${n[1]}`).join('\n')); console.log(JSON.stringify(ok), `${((Date.now() - t0) / 1000).toFixed(0)} s here`, errs.slice(0, 6));
await b.close(); process.exit(0);
