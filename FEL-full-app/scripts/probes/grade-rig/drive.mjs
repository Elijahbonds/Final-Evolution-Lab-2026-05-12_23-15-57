// grade-rig driver (lane/grade-rig, 2026-12-22). A PLAYED game of a real mode, start to end card, on the real /play page (./entry.tsx:
// GameShell, the mode's host and HUD, the touch deck, and GameShell's own end screen with the Performance Grade card), by a page bot
// (./bots.page.js: BOT=good, BOT=poor, or BOT=none: nobody touches anything), on a seeded clock. Records what GameShell posted, the grade
// the card shows (letter, score, every part), whether the card sits inside the phone screen upright (390×844) and sideways (844×390), JPGs
// of both, and the scene's counters at one fixed frame (SCENE_AT) for the grade-on / grade-off phone-row compare.
//
//   node drive.mjs <registry key> <good|poor|none> <outDir>
//   env: PORT (3939) HOST (localhost) SEED (7) FEEL (k:v,…: the knobs, as the feel panel keeps them) MAX_FR (frame cap, 30000)
//        QS (extra query, e.g. pens=classic: a choice the page itself reads) WALL_S (wall cap, 600) SCENE_AT (1800) STOP_AT (stop at this frame: the phone-row compare run) NODRAW (1) TAG
//
// THE CLOCK (hoops-gap's drive.mjs INIT, cut down): until __go the page runs on the wall (the load, the READY card); __go(seed) moves the
// page onto a VIRTUAL clock: every rendered frame is 1/60 s of game time, timers fire inside frames in due order, Math.random is two seeded
// streams (in a frame / outside one), Date reads the virtual clock. The bot runs inside the frame (window.__botTick, before the frame's
// callbacks), so what it does lands on the same frame on every run; frames are not held (rAF runs uncapped), so a run is as fast as the
// box allows. NODRAW=1: the WebGL draw entry points are no-ops (Babylon still counts its draw calls; the canvas is black in the JPGs).
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const APP = path.resolve(HERE, '../../..');
const require = createRequire(path.join(APP, 'package.json'));
const { chromium } = require('playwright-core');
const [KEY, BOT, OUT] = process.argv.slice(2);
if (!KEY || !BOT || !OUT) { console.error('usage: node drive.mjs <registry key> <good|poor|none> <outDir>'); process.exit(2); }
const PORT = process.env.PORT ?? '3939', HOST = process.env.HOST ?? 'localhost';
const SEED = Number(process.env.SEED ?? 7);
const MAX_FR = Number(process.env.MAX_FR ?? 30000), WALL_S = Number(process.env.WALL_S ?? 600), SCENE_AT = Number(process.env.SCENE_AT ?? 1800);
const SHOT_AT = (process.env.SHOT_AT ?? '').split(',').map(Number).filter((n) => n > 0);
const STOP_AT = process.env.STOP_AT ? Number(process.env.STOP_AT) : null;
const NODRAW = (process.env.NODRAW ?? '1') === '1';
// play-fixes (2026-12-23): WATCH=1 reads the phone row on every rendered frame of the whole game (../play-fixes/watch.page.js); DPR=3 is the
// phone's own pixel ratio, as _perf-sweep.mts has it (this rig ran at 1); KEEP=1 leaves the end card's pictures out (a row run needs none)
const WATCH = process.env.WATCH === '1', DPR = Number(process.env.DPR ?? 1), KEEP = process.env.KEEP === '1';
// scenery-seat (2026-12-24): SLAM=1 draws for real through the load and at the slam's close shot, and keeps its picture two ways (../scenery-seat/slam.page.js)
const SLAM = process.env.SLAM === '1';
const TAG = process.env.TAG ?? `${BOT}-s${SEED}`;
const SHOTS = path.join(OUT, 'shots');
fs.mkdirSync(SHOTS, { recursive: true });
const T0 = Date.now(); const say = (m) => console.log(`[${KEY} ${TAG} ${((Date.now() - T0) / 1000).toFixed(0)}s] ${m}`);
const exe = process.env.CHROMIUM_EXE ?? ['/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', '/opt/pw-browsers/chromium-1194/chrome-linux/chrome'].find((p) => fs.existsSync(p));

const INIT = `(() => {
  const NODRAW = ${NODRAW}, SCENE_AT = ${SCENE_AT}, WORST_TO = ${STOP_AT ?? 1e9};   // a compare run's worst frame stops at its STOP_AT frame
  if (NODRAW) {
    // the RenderWatchdog's 64×64 luma sample would read the undrawn canvas as black (rescue at ~5 s, 'error' at ~10 s): read grey
    const gid = CanvasRenderingContext2D.prototype.getImageData; CanvasRenderingContext2D.prototype.getImageData = function (x, y, w, h, ...rest) { const d = gid.call(this, x, y, w, h, ...rest); if (w === 64 && h === 64) d.data.fill(128); return d; };
    for (const C of [window.WebGL2RenderingContext, window.WebGLRenderingContext]) { if (!C) continue; for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'drawRangeElements', 'multiDrawElements', 'multiDrawArrays', 'clear', 'blitFramebuffer', 'generateMipmap']) if (typeof C.prototype[k] === 'function') { const real = C.prototype[k]; C.prototype[k] = ${SLAM} ? function (...a) { if (window.__draw !== false) return real.apply(this, a); } : function () {}; } }
  }
  const realNow = performance.now.bind(performance); window.__realNow = realNow;
  let virt = false, vt = 0, off = 0;
  const now = () => (virt ? vt : realNow() + off);
  performance.now = now;
  { const RealDate = Date; const D0 = 1767225600000;
    window.Date = class extends RealDate { constructor(...a) { if (a.length === 0) super(virt ? D0 + Math.floor(vt) : RealDate.now()); else super(...a); } static now() { return virt ? D0 + Math.floor(vt) : RealDate.now(); } }; }
  let inFrame = false;
  const stream = (s) => { let t = s >>> 0; return () => { t += 0x6D2B79F5; let r = Math.imul(t ^ (t >>> 15), 1 | t); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; }; };
  const seedRandom = (s) => { const F = stream(s), L = stream((s ^ 0x5bd1e995) >>> 0); Math.random = () => (inFrame ? F() : L()); };
  seedRandom(1);
  const st = window.setTimeout.bind(window), ct = window.clearTimeout.bind(window), si = window.setInterval.bind(window), ci = window.clearInterval.bind(window);
  let tid = 1; const timers = []; const pre = new Map();
  const runTimers = () => {
    for (let guard = 0; guard < 5000; guard++) {
      let best = -1;
      for (let i = 0; i < timers.length; i++) { const x = timers[i]; if (x.due <= vt && (best < 0 || x.due < timers[best].due || (x.due === timers[best].due && x.id < timers[best].id))) best = i; }
      if (best < 0) return;
      const x = timers[best];
      if (x.every) x.due += x.every; else timers.splice(best, 1);
      const was = inFrame; inFrame = true;
      try { if (typeof x.fn === 'function') x.fn(...x.a); } catch (e) { console.warn('[RIG-TIMER] ' + String(e && e.message || e).slice(0, 160)); } finally { inFrame = was; }
    }
  };
  window.setTimeout = (fn, ms, ...a) => { const id = tid++; if (virt) { timers.push({ id, due: vt + Math.max(0, Number(ms) || 0), fn, a, every: 0 }); return id; } const e = { fn, a, every: 0, ms }; pre.set(id, e); e.real = st(() => { pre.delete(id); if (typeof fn === 'function') fn(...a); }, ms); return id; };
  window.setInterval = (fn, ms, ...a) => { const id = tid++; const every = Math.max(1, Number(ms) || 0); if (virt) { timers.push({ id, due: vt + every, fn, a, every }); return id; } const e = { fn, a, every }; pre.set(id, e); e.real = si(() => { if (typeof fn === 'function') fn(...a); }, ms); return id; };
  window.clearTimeout = window.clearInterval = (id) => { const i = timers.findIndex((x) => x.id === id); if (i >= 0) timers.splice(i, 1); const e = pre.get(id); if (e) { if (e.every) ci(e.real); else ct(e.real); pre.delete(id); } };
  // grade-b (2026-12-22): THE AUDIO CLOCK ON THE VIRTUAL CLOCK. A mode that times play on AudioContext.currentTime (the dance
  // room's SongClock) ran on the wall while every frame ran on the virtual clock: after __go, each context's currentTime reads
  // the virtual clock (offset so it carries on from where the context was). A rig instrument only; nothing in the app changes.
  { const BAC = window.BaseAudioContext || window.AudioContext; const d = BAC && Object.getOwnPropertyDescriptor(BAC.prototype, 'currentTime');
    if (d && d.get) Object.defineProperty(BAC.prototype, 'currentTime', { configurable: true, get() { const real = d.get.call(this); if (!virt) return real; if (this.__vOff === undefined) this.__vOff = real - vt / 1000; return vt / 1000 + this.__vOff; } }); }
  window.__frameNo = 0; window.__sceneAt = null; window.__botErr = null;
  const snapScene = () => { try { const d = window.__FEL_DEV__; const sc = d && d.scene; if (!sc) return null; const en = sc.getEngine(); const act = sc.getActiveMeshes(); let skinned = 0; for (let i = 0; i < act.length; i++) if (act.data[i] && act.data[i].skeleton) skinned++; let particles = 0; for (const p of sc.particleSystems || []) particles += (typeof p.getActiveCount === 'function' ? p.getActiveCount() : 0); return { f: window.__frameNo, texGpuMb: typeof window.__texGpuMb === 'function' ? window.__texGpuMb(en) : null, drawCalls: en._drawCalls ? en._drawCalls.current : null, activeMeshes: act.length, skinnedActive: skinned, particles, meshes: sc.meshes.length, materials: sc.materials.length, textures: sc.textures.length, w: innerWidth, h: innerHeight }; } catch (e) { return { err: String(e) }; } };
  // the worst frame of the run so far (the budget rows are a run's worst frame per metric): draws (the counter's step across a
  // frame), active meshes, skinned bodies on screen (distinct skeletons among the active meshes), live particles
  window.__worst = { drawCalls: 0, activeMeshes: 0, skinnedBodies: 0, particles: 0, from: 0, to: 0 }; let prevDraws = -1;
  const worstTick = () => { try { const d = window.__FEL_DEV__; const sc = d && d.scene; if (!sc) return; const en = sc.getEngine(); const cur = en._drawCalls ? en._drawCalls.current : 0;
    const W = window.__worst; if (prevDraws >= 0 && cur >= prevDraws) W.drawCalls = Math.max(W.drawCalls, cur - prevDraws); prevDraws = cur;
    const act = sc.getActiveMeshes(); W.activeMeshes = Math.max(W.activeMeshes, act.length); const sk = new Set(); for (let i = 0; i < act.length; i++) { const m = act.data[i]; if (m && m.skeleton) sk.add(m.skeleton); } W.skinnedBodies = Math.max(W.skinnedBodies, sk.size);
    let parts = 0; for (const p of sc.particleSystems || []) parts += (typeof p.getActiveCount === 'function' ? p.getActiveCount() : 0); W.particles = Math.max(W.particles, parts);
    if (!W.from) W.from = window.__frameNo; W.to = window.__frameNo; } catch (e) { /* the scene is between mounts */ } };
  let lastTs = -1;
  const tick = (ts) => {
    if (ts === lastTs) return;
    lastTs = ts;
    if (!virt) return;
    vt += 1000 / 60; window.__frameNo++;
    runTimers();
    if (window.__frameNo <= WORST_TO) worstTick();
    if (window.__botTick) { const was = inFrame; inFrame = true; try { window.__botTick(window.__frameNo); } catch (e) { if (!window.__botErr) window.__botErr = String(e && e.stack || e).slice(0, 400); } finally { inFrame = was; } }
    // the frame SCENE_AT has rendered: its counters. Babylon's draw counter only accumulates here (nothing resets it per frame), so a
    // frame's draws are the difference across one frame: read at the next two ticks
    if (window.__frameNo === SCENE_AT + 1) window.__sceneAt = snapScene();
    if (window.__frameNo === SCENE_AT + 2 && window.__sceneAt) { const s2 = snapScene(); window.__sceneAt.drawCallsTotal = window.__sceneAt.drawCalls; window.__sceneAt.drawCalls = s2 && s2.drawCalls !== null && window.__sceneAt.drawCalls !== null ? s2.drawCalls - window.__sceneAt.drawCalls : null; }
  };
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb) => raf((ts) => { tick(ts); const was = inFrame; inFrame = true; try { cb(now()); } finally { inFrame = was; } });
  window.__snapScene = snapScene;
  window.__go = (seed) => {
    vt = Math.ceil(realNow() + off); virt = true;
    for (const [id, e] of pre) { if (e.every) { ci(e.real); timers.push({ id, due: vt + e.every, fn: e.fn, a: e.a, every: e.every }); } else { ct(e.real); timers.push({ id, due: vt, fn: e.fn, a: e.a, every: 0 }); } }
    pre.clear(); seedRandom(seed); window.__frameNo = 0; window.__worst = { drawCalls: 0, activeMeshes: 0, skinnedBodies: 0, particles: 0, from: 0, to: 0 }; prevDraws = -1;
    return vt;
  };
})()`;

const browser = await chromium.launch({ executablePath: exe, headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--disable-gpu-vsync', '--disable-frame-rate-limit', '--autoplay-policy=no-user-gesture-required', '--no-sandbox'] });
const [VW, VH] = (process.env.VIEW ?? '390x844').split('x').map(Number);   // the phone-row compare runs sideways from the load too
const ctx = await browser.newContext({ viewport: { width: VW, height: VH }, deviceScaleFactor: DPR, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1 GradeRig' });
const page = await ctx.newPage();
const pageErrs = []; page.on('pageerror', (e) => pageErrs.push(String(e).slice(0, 300)));
const logs = []; page.on('console', (m) => { const t = m.text(); if (logs.length < 4000 && /^\[[0-9A-Z][0-9A-Z-]*\]/.test(t)) logs.push(t.slice(0, 240)); });
await page.addInitScript(INIT);
const ev = (fn, arg) => page.evaluate(fn, arg);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// play-fixes: FEEL is id:value[,id:value] (entry.tsx); anything else was dropped without a word and the run read the defaults
if (process.env.FEEL && !process.env.FEEL.split(',').every((kv) => /^[\w.]+:-?[\d.]+$/.test(kv))) { console.error(`FEEL not read: ${process.env.FEEL} (want id:value,id:value)`); process.exit(2); }
const feelQ = process.env.FEEL ? `&feel=${encodeURIComponent(process.env.FEEL)}` : '';
const result = { key: KEY, bot: BOT, seed: SEED, feel: process.env.FEEL ?? null, nodraw: NODRAW, tag: TAG };
const outFile = path.join(OUT, `${KEY}-${TAG}.json`);
const write = () => { result.wallS = (Date.now() - T0) / 1000; result.pageErrors = pageErrs.slice(0, 10); fs.writeFileSync(outFile, JSON.stringify(result, null, 1)); };
const shot = async (name) => { const f = path.join(SHOTS, `${KEY}-${TAG}-${name}.jpg`); await page.screenshot({ path: f, type: 'jpeg', quality: 72, timeout: 60000 }).catch((e) => say('shot failed ' + e)); return f; };
const START_RE = /^(TAP TO START|FACE THE GLITCH|START|GRIND|PLAY|FIRST SERVE|.*START.*)$/i;
const startLabel = () => ev((src) => { const re = new RegExp(src, 'i'); for (const b of document.querySelectorAll('button')) { const t = (b.innerText || '').replace(/\s+/g, ' ').trim(); const r = b.getBoundingClientRect(); if (r.width > 20 && re.test(t) && !/RESTART/i.test(t)) return t; } return null; }, START_RE.source).catch(() => null);
const tapStart = async (label) => { const loc = page.locator('button', { hasText: label }).first(); await loc.tap({ timeout: 5000 }).catch(() => loc.click({ timeout: 5000, force: true }).catch(() => {})); };

try {
  await page.goto(`http://${HOST}:${PORT}/index.html?mode=${KEY}&playtest=1${feelQ}${process.env.QS ? `&${process.env.QS}` : ''}`, { waitUntil: 'load', timeout: 120000 });
  // the READY card (a mode's own pre-start card first: the tiebreak's FIRST SERVE starts the boot itself)
  let label = null, served = false;
  for (let i = 0; i < 240; i++) {
    label = await startLabel();
    if (label && /FIRST SERVE/i.test(label) && !served) { served = true; await tapStart(label); await sleep(1500); label = null; continue; }
    if (label) break;
    await sleep(1000);
  }
  result.loadWallS = (Date.now() - T0) / 1000;
  if (!label) throw new Error('no start button');
  // the load settles (no new mesh for 3 s) before the clock starts
  { let last = -1, stable = 0; for (let i = 0; i < 60 && stable < 6; i++) { const n = await ev(() => window.__FEL_DEV__?.scene?.meshes?.length ?? -1); if (n === last && n >= 0) stable++; else { stable = 0; last = n; } await sleep(500); } }
  result.gradeOn = await ev(() => window.__grade.on());
  if (WATCH) {
    const src = require('esbuild').transformSync(fs.readFileSync(path.join(APP, 'lib/babylon/core/skinnedBodies.ts'), 'utf8'), { loader: 'ts', format: 'cjs', target: 'es2020' }).code;
    const row = JSON.parse(fs.readFileSync(path.join(APP, 'lib/babylon/config/mobileBudget.json'), 'utf8')).modes[KEY]?.budget ?? null;
    await ev(`(${fs.readFileSync(path.join(HERE, '../play-fixes/watch.page.js'), 'utf8').replace(/^(\/\/.*\n)+/, '').trim().replace(/;$/, '')})(${JSON.stringify(row)}, (() => { const module = { exports: {} }, exports = module.exports; ${src}; return module.exports.skinnedBodyGroups; })())`);
    result.tier = await ev(() => { const s = window.__FEL_DEV__.scene, e = s.getEngine(); return { tier: s.metadata?.felTier, backing: `${e.getRenderWidth()}x${e.getRenderHeight()}`, hw: e.getHardwareScalingLevel(), dpr: devicePixelRatio, view: `${innerWidth}x${innerHeight}` }; });
    await ev(() => { window.__watch.on = true; });
  }
  if (SLAM) await ev(fs.readFileSync(path.join(HERE, '../scenery-seat/slam.page.js'), 'utf8'));
  await ev((s) => window.__go(s), SEED);
  // grade-c (2026-12-23): the music room is a page, not a scene: nothing on it asks for a frame until it plays, so the virtual clock never
  // moved. There the rig asks for its own frames (every other mode's scene already does; one tick a frame either way).
  if (KEY === 'music') await ev(() => { const pump = () => window.requestAnimationFrame(pump); pump(); });
  await ev(fs.readFileSync(path.join(HERE, 'bots.page.js'), 'utf8'));
  await ev((a) => { window.__bot = window.__mkBot(a[0], a[1], a[2]); window.__botTick = (f) => window.__bot.tick(f); }, [KEY, BOT, SEED]);
  say(`ready ("${label}") after ${result.loadWallS.toFixed(0)} s; grade on: ${result.gradeOn}`);
  await tapStart(label);
  // play until GameShell posts the run (the end screen), the frame cap or the wall cap
  let lastSay = 0;
  for (;;) {
    await sleep(1000);
    const s = await ev(() => ({ f: window.__frameNo, posted: window.__posted.length, end: !!document.querySelector('[data-perf-grade]'), bot: window.__bot && window.__bot.status ? window.__bot.status() : null, err: window.__botErr }));
    if (Date.now() - lastSay > 15000) { lastSay = Date.now(); say(`frame ${s.f} ${JSON.stringify(s.bot)}${s.err ? ' BOT ERR ' + s.err : ''}`); }
    if (SHOT_AT.length && s.f >= SHOT_AT[0]) { SHOT_AT.shift(); await shot(`play-${s.f}`); }   // grade-c: pictures of the play itself (SHOT_AT=600,900,…: the first poll past each frame)
    if (STOP_AT !== null && s.f > STOP_AT) { result.endedBy = `stop at ${STOP_AT}`; break; }
    if (s.posted > 0) { result.endedBy = 'the game ended'; break; }
    if (s.f >= MAX_FR) { result.endedBy = `frame cap ${MAX_FR}`; break; }
    if ((Date.now() - T0) / 1000 > WALL_S) { result.endedBy = `wall cap ${WALL_S}`; break; }
  }
  result.frames = await ev(() => window.__frameNo);
  result.sceneAt = await ev(() => window.__sceneAt);
  result.worst = await ev(() => window.__worst);
  if (WATCH) { result.watch = await ev(() => { window.__watch.on = false; return window.__watch; }); result.texGpuMb = await ev(() => window.__texGpuMb(window.__FEL_DEV__.scene.getEngine())).catch(() => null); say(`WATCH ${result.tier?.tier} ${result.tier?.backing} worst ${JSON.stringify(result.watch.worst)} over ${JSON.stringify(result.watch.over)} of ${result.watch.frames} frames, tex ${result.texGpuMb}`); }
  if (SLAM) { const pics = await ev(() => window.__slam); for (const [k, u] of Object.entries(pics.jpg)) fs.writeFileSync(path.join(SHOTS, `${KEY}-${TAG}-${k}.jpg`), Buffer.from(u.split(',')[1], 'base64')); delete pics.jpg; result.slam = pics; say(`SLAM ${JSON.stringify(pics)}`); }
  result.botErr = await ev(() => window.__botErr);
  result.botStatus = await ev(() => (window.__bot && window.__bot.status ? window.__bot.status() : null));
  await ev(() => { window.__botTick = null; });
  if (STOP_AT === null) {
    result.posted = await ev(() => window.__posted[0] ?? null);
    result.live = await ev(() => window.__grade.live());
    result.grade = result.posted ? await ev((a) => window.__grade.of(a[0], a[1]), [result.posted, result.live]) : null;
    if (result.grade) say(`end ${result.posted.score}-${result.posted.opponentScore} ${result.posted.won ? 'WIN' : 'LOSS'}: grade ${result.grade.letter} ${result.grade.score}; ${result.grade.components.map((p) => `${p.id}=${p.value === null ? '-' : p.value.toFixed(2)}`).join(' ')}; tip: ${result.grade.tips[0]}`);
    else say(`end: ${result.posted ? 'posted, no grade' : 'nothing posted'} ${JSON.stringify(result.posted?.stats ?? null).slice(0, 300)}`);
  }
  if (STOP_AT === null && !KEEP) {
    // the end card, as GameShell shows it: upright and sideways, where the end screen opens and scrolled to the card
    await sleep(2500);
    const inside = (sel) => ev((s) => { const el = document.querySelector(s); if (!el) return null; const r = el.getBoundingClientRect(); const W = window.innerWidth, H = window.innerHeight; let seen = 0, n = 0; for (let i = 1; i <= 5; i++) for (let j = 1; j <= 5; j++) { const x = r.left + (r.width * i) / 6, y = r.top + (r.height * j) / 6; n++; if (x < 0 || y < 0 || x > W || y > H) continue; const hit = document.elementFromPoint(x, y); if (hit && el.contains(hit)) seen++; } return { visible: seen / n, x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height), vw: W, vh: H, inX: r.left >= -0.5 && r.right <= W + 0.5, inY: r.top >= -0.5 && r.bottom <= H + 0.5, docOverflowX: document.documentElement.scrollWidth > W + 1 }; }, sel);
    result.cardRects = [];
    for (const [name, w, h] of [['portrait', 390, 844], ['landscape', 844, 390]]) {
      await page.setViewportSize({ width: w, height: h }); await sleep(1500);
      const atOpen = await inside('[data-perf-grade]');
      await shot(`end-${name}-top`);
      await ev(() => document.querySelector('[data-perf-grade]')?.scrollIntoView({ block: 'center' }));
      await sleep(800);
      const scrolledTo = await inside('[data-perf-grade]');
      const dom = await ev(() => ({ letter: document.querySelector('[data-perf-grade]')?.getAttribute('data-perf-grade') ?? null, tip: document.querySelector('[data-perf-tip]')?.textContent ?? null, parts: [...document.querySelectorAll('[data-perf-part]')].map((e) => [e.getAttribute('data-perf-part'), (e.textContent || '').trim()]), last: document.querySelector('[data-perf-last]')?.getAttribute('data-perf-last') ?? null, sideOrder: [...(document.querySelector('[data-perf-grade]')?.parentElement?.children ?? [])].map((c) => c.getAttribute('data-perf-grade') ? 'grade' : (c.className || c.tagName).toString().slice(0, 40)) }));
      result.cardRects.push({ view: name, atOpen, scrolledTo, dom });
      await shot(`end-${name}-card`);
    }
  }
} catch (e) { result.error = String(e && e.stack || e).slice(0, 600); say('ERROR ' + result.error); }
result.logTail = logs.slice(-60); result.setLog = logs.filter((l) => /FEL-(SET|SHADOW)/.test(l));
  result.setStats = await ev(() => { const s = window.__FEL_DEV__.scene, h = s.__felPlaySet || s.__felFieldSet || s.__felFootballSet || (s.metadata && s.metadata.felFieldSet); return h && h.stats ? h.stats() : null; }).catch(() => null);
write();
say(`wrote ${outFile}`);
await browser.close();
process.exit(0);
