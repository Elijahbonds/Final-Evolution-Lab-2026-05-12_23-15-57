// console-1v1 / touch-deck — the 1v1 touch controls on a phone, measured (lane/console-1v1, 2026-12-03; the owner: "Make the touch
// controls feel like 2K too"). Audit only: it changes nothing. Builds on move-feel/phone-stick.mjs (same bundling, same Tailwind).
// The real TouchOverlay on the stage the basketball host gives a 390 × 844 phone upright and an 844 × 390 one sideways, Chromium with
// touch, REAL multi-touch (CDP Input.dispatchTouchEvent: each finger its own touch id, so the browser's pointer ids and pointer capture
// behave as on a phone). Per layout:
//   · every control's rect, in px and mm (assumption: 6.1 css px a mm — a 390 px phone ~64 mm wide), the gaps between live controls,
//     and each control's distance from its thumb's corner (the bottom corner on its side);
//   · two thumbs at once: the left thumb on the move stick pushing right and held, the right thumb holding SHOOT, then letting go —
//     is the stick still held, did the shot's press and release both arrive (no lost touch);
//   · a second finger landing on the DRIBBLE (right) stick while a first holds it, and lifting: does the stick follow the wrong finger,
//     does the lift zero a stick the first finger still holds (a stolen pointer);
//   · a thumb that lands 0 / 20 / 40 px off the DRIBBLE stick's centre: what the stick sends on contact (the headless touch-flick.mts
//     model's premise, read off the real component: the control);
//   · TURBO held while the same thumb reaches for SHOOT or the DRIBBLE stick: the distance between them (one thumb cannot hold both);
//   · navigator.vibrate calls per press (the buzz a press gets on Android; iOS Safari has no vibrate at all).
//   /home/user/wt/gate-run.sh 300 node scripts/probes/console-1v1/touch-deck.mjs <outDir>   → touch-deck.json, deck-*.jpg
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url)); const APP = path.resolve(HERE, '../../..');
const require = createRequire(path.join(APP, 'package.json'));
const out = path.resolve(process.argv[2] ?? '.'); fs.mkdirSync(out, { recursive: true });
const esbuild = require('esbuild');
await esbuild.build({ absWorkingDir: APP, entryPoints: [path.join(HERE, 'touch-deck-entry.tsx')], bundle: true, format: 'iife', platform: 'browser', target: 'es2020', jsx: 'automatic',
  tsconfig: path.join(APP, 'tsconfig.json'), define: { 'process.env.NODE_ENV': '"production"' }, loader: { '.glb': 'dataurl', '.png': 'dataurl', '.jpg': 'dataurl', '.wasm': 'dataurl' }, logLevel: 'error', outfile: path.join(out, 'td.js') });
fs.writeFileSync(path.join(out, 'in.css'), '@tailwind base;\n@tailwind components;\n@tailwind utilities;\n');
execFileSync(path.join(APP, 'node_modules/.bin/tailwindcss'), ['-c', path.join(APP, 'tailwind.config.ts'), '-i', path.join(out, 'in.css'), '-o', path.join(out, 'td.css'), '--content', path.join(APP, 'lib/babylon/ui/**/*.tsx')], { cwd: APP, stdio: 'pipe' });
const BG = process.env.BG ? 'data:image/jpeg;base64,' + fs.readFileSync(process.env.BG).toString('base64') : '';
fs.writeFileSync(path.join(out, 'td.html'), `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="td.css">
<style>html,body{margin:0;height:100%;background:#0b0c10;overflow:hidden}#stage{position:absolute;overflow:hidden;background:#1a2433 url(${BG}) center/cover}#deck{position:absolute;inset:0}</style>
<div id="stage"><div id="deck"></div></div><script src="td.js"></script>`);
const { chromium } = require('playwright-core');
const exe = ['/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', '/opt/pw-browsers/chromium-1194/chrome-linux/chrome'].find((p) => fs.existsSync(p));
const b = await chromium.launch({ executablePath: exe, headless: true, args: ['--no-sandbox'] });
const PX_PER_MM = 390 / 64;
const mm = (px) => +(px / PX_PER_MM).toFixed(1);
const res = [];
for (const [w, h] of [[390, 844], [844, 390]]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const p = await ctx.newPage(); const cdp = await ctx.newCDPSession(p);
  await p.goto(`file://${path.join(out, 'td.html')}?mode=onevone`); await p.waitForFunction(() => window.__ready); await p.waitForTimeout(400);
  const ctl = await p.evaluate(() => {
    const r = (el) => { const q = el.getBoundingClientRect(); return { x: +q.left.toFixed(1), y: +q.top.toFixed(1), w: +q.width.toFixed(1), h: +q.height.toFixed(1) }; };
    const out = [];
    const fz = document.querySelector('[data-float-stick]'); if (fz) out.push({ id: 'MOVE zone (floating)', live: true, ...r(fz) });
    const base = fz && fz.firstElementChild; if (base) out.push({ id: 'MOVE base (drawn at rest)', live: false, ...r(base) });
    for (const btn of document.querySelectorAll('[data-touch-deck] button')) out.push({ id: (btn.textContent || btn.getAttribute('aria-label') || '?').trim().slice(0, 14), live: true, ...r(btn) });
    for (const d of document.querySelectorAll('[data-touch-deck] div.h-24')) out.push({ id: (d.textContent || '').trim() === 'DRIBBLE' ? 'DRIBBLE stick' : ((d.textContent || '').trim() || 'stick'), live: !d.className.includes('dashed'), ...r(d) });
    for (const d of document.querySelectorAll('[data-touch-deck] div.border-dashed')) { const q = d.getBoundingClientRect(); if (q.width >= 60) out.push({ id: 'hollow socket', live: false, ...r(d) }); }
    return { controls: out, vw: innerWidth, vh: innerHeight };
  });
  const find = (id) => ctl.controls.find((c) => c.id.startsWith(id));
  const centre = (c) => ({ x: c.x + c.w / 2, y: c.y + c.h / 2 });
  for (const c of ctl.controls) {
    c.mm = { w: mm(c.w), h: mm(c.h) };
    const cc = centre(c); const left = cc.x < ctl.vw / 2;
    c.fromThumbCornerMm = mm(Math.hypot(cc.x - (left ? 0 : ctl.vw), cc.y - ctl.vh));
  }
  const live = ctl.controls.filter((c) => c.live && !c.id.startsWith('MOVE'));
  let minGap = Infinity, gapPair = null;
  for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) {
    const a = live[i], c = live[j]; const gx = Math.max(0, Math.max(a.x, c.x) - Math.min(a.x + a.w, c.x + c.w)); const gy = Math.max(0, Math.max(a.y, c.y) - Math.min(a.y + a.h, c.y + c.h));
    const g = Math.hypot(gx, gy); if (g < minGap) { minGap = g; gapPair = [a.id, c.id]; }
  }
  const circ = ctl.controls.filter((c) => c.live && ['SHOOT', 'BLOCK', 'CHARGE', 'TURBO'].includes(c.id));
  const edgeGaps = []; for (let i = 0; i < circ.length; i++) for (let j = i + 1; j < circ.length; j++) { const a = circ[i], c = circ[j]; const d = Math.hypot(a.x + a.w / 2 - c.x - c.w / 2, a.y + a.h / 2 - c.y - c.h / 2) - a.w / 2 - c.w / 2; edgeGaps.push([a.id, c.id, +d.toFixed(1), mm(d)]); }
  const row = { view: `${w}x${h}`, controls: ctl.controls, minGapPx: +minGap.toFixed(1), minGapMm: mm(minGap), minGapPair: gapPair, roundButtonEdgeGaps: edgeGaps };
  // ── real multi-touch
  const T = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([id, x, y]) => ({ id, x, y, radiusX: 6, radiusY: 6, force: 1 })) });
  // THE CONTROL (CDP's multi-touch semantics, read before any finding): on a bare div that logs every pointer event (with its id), finger
  // A lands, then finger B, then ONE finger is lifted with the candidate call, while the other stays down. A call is accepted only when it
  // releases exactly the finger it names (B's pointer id), so the tests below lift the finger they mean. (2026-12-03: the first version of
  // this probe lifted the wrong finger — touchEnd with a point lifts THAT point; the control now checks which.)
  const control = {};
  for (const how of ['endNamed', 'endWithRest']) {
    await p.evaluate(() => { const d = document.createElement('div'); d.id = 'ctl'; Object.assign(d.style, { position: 'fixed', left: '0', top: '0', width: '100px', height: '100px', zIndex: 99, touchAction: 'none' }); document.body.appendChild(d); window.__pl = []; for (const k of ['pointerdown', 'pointerup', 'pointercancel']) d.addEventListener(k, (e) => window.__pl.push([k, e.pointerId, Math.round(e.clientX)])); });
    await T('touchStart', [[51, 20, 20]]); await T('touchStart', [[51, 20, 20], [52, 70, 70]]);
    if (how === 'endNamed') await T('touchEnd', [[52, 70, 70]]); else await T('touchEnd', [[51, 20, 20]]);
    const mid = await p.evaluate(() => window.__pl.slice());
    await T('touchEnd', []);
    const downB = mid.filter(([k]) => k === 'pointerdown')[1]; const ups = mid.filter(([k]) => k === 'pointerup');
    control[how] = { events: mid, liftsB: !!downB && ups.length === 1 && ups[0][1] === downB[1] };
    await p.evaluate(() => document.getElementById('ctl').remove());
  }
  const okHow = control.endNamed.liftsB ? 'endNamed' : control.endWithRest.liftsB ? 'endWithRest' : null;
  /** Lift exactly `lift` (the fingers to raise); `rest` are the fingers that stay down. */
  const liftTo = (rest, lift) => (okHow === 'endWithRest' ? T('touchEnd', rest) : T('touchEnd', lift));
  const row0 = { control, liftMethod: okHow };
  const last = () => p.evaluate(() => window.__sent.slice(-1)[0]);
  const since = (n) => p.evaluate((k) => window.__sent.slice(k).map(([t, e]) => e), n);
  const count = () => p.evaluate(() => window.__sent.length);
  const lastStick = (side) => p.evaluate((s) => { const a = window.__sent.filter(([, e]) => e.t === 'stick' && e.side === s); const l = a[a.length - 1]; return l ? [+l[1].x.toFixed(2), +l[1].y.toFixed(2)] : null; }, side);
  Object.assign(row, row0);
  const move = find('MOVE zone'), shoot = find('SHOOT'), drib = find('DRIBBLE'), turbo = find('TURBO');
  const mc = centre(move), sc = centre(shoot), dc = centre(drib);
  // (a) two thumbs: stick held right, SHOOT held then let go
  await T('touchStart', [[1, mc.x, mc.y]]); await T('touchMove', [[1, mc.x + 72, mc.y]]);
  const stickHeld0 = await lastStick('L');
  const n0 = await count(); await T('touchStart', [[1, mc.x + 72, mc.y], [2, sc.x, sc.y]]); await p.waitForTimeout(400);
  const stickDuringShot = await lastStick('L');
  await liftTo([[1, mc.x + 72, mc.y]], [[2, sc.x, sc.y]]); await p.waitForTimeout(50);
  const evShot = (await since(n0)).filter((e) => e.t === 'button' && e.btn === 'X').map((e) => e.pressed);
  const stickAfterShot = await lastStick('L');
  await T('touchEnd', []); await p.waitForTimeout(50);
  row.twoThumbs = { stickBefore: stickHeld0, stickDuringShot, stickAfterShotLift: stickAfterShot, shootPressRelease: evShot, stickAfterBothLift: await lastStick('L') };
  // (b) the DRIBBLE stick: a landing 0 / 20 / 40 px right of its centre — what it sends on contact (no movement)
  row.dribbleLanding = {};
  for (const off of [0, 20, 40]) { await T('touchStart', [[3, dc.x + off, dc.y]]); row.dribbleLanding[`${off}px`] = await lastStick('R'); await T('touchEnd', []); await p.waitForTimeout(30); }
  row.dribbleRadiusPx = +(drib.w / 2).toFixed(1);
  // (c) the stolen pointer: finger 4 holds the DRIBBLE stick pushed up; finger 5 lands on it, then lifts while 4 still holds
  await T('touchStart', [[4, dc.x, dc.y]]); await T('touchMove', [[4, dc.x, dc.y - 40]]);
  const held4 = await lastStick('R');
  await T('touchStart', [[4, dc.x, dc.y - 40], [5, dc.x + 30, dc.y + 10]]); const after5Down = await lastStick('R');
  await T('touchMove', [[4, dc.x, dc.y - 44], [5, dc.x + 30, dc.y + 10]]); const after4Moves = await lastStick('R');
  await liftTo([[4, dc.x, dc.y - 44]], [[5, dc.x + 30, dc.y + 10]]); const after5Lifts = await lastStick('R');
  await T('touchMove', [[4, dc.x, dc.y - 46]]); const after4MovesAgain = await lastStick('R');
  await T('touchEnd', []); await p.waitForTimeout(30);
  row.secondFingerOnDribble = { firstFingerHeld: held4, secondLands: after5Down, firstMoves: after4Moves, secondLifts: after5Lifts, firstMovesAgain: after4MovesAgain };
  // (d) the same on the floating MOVE stick
  await T('touchStart', [[6, mc.x, mc.y]]); await T('touchMove', [[6, mc.x + 72, mc.y]]); const m6 = await lastStick('L');
  await T('touchStart', [[6, mc.x + 72, mc.y], [7, mc.x - 40, mc.y + 20]]); const m7down = await lastStick('L');
  await liftTo([[6, mc.x + 72, mc.y]], [[7, mc.x - 40, mc.y + 20]]); const m7up = await lastStick('L');
  await T('touchEnd', []); await p.waitForTimeout(30);
  row.secondFingerOnMove = { firstFingerHeld: m6, secondLands: m7down, secondLifts: m7up };
  // (e) TURBO and the right thumb's other controls
  if (turbo) { const tc = centre(turbo); row.turboTo = { shootMm: mm(Math.hypot(tc.x - sc.x, tc.y - sc.y)), dribbleMm: mm(Math.hypot(tc.x - dc.x, tc.y - dc.y)) }; }
  // (f) buzz per press: SHOOT tapped once, BLOCK tapped once
  const b0 = await p.evaluate(() => window.__buzz.length);
  await T('touchStart', [[8, sc.x, sc.y]]); await T('touchEnd', []); await p.waitForTimeout(60);
  const blk = find('BLOCK'); const bc = centre(blk); await T('touchStart', [[9, bc.x, bc.y]]); await T('touchEnd', []); await p.waitForTimeout(60);
  row.vibrateCallsFor2Taps = await p.evaluate((k) => window.__buzz.slice(k).map(([, pat]) => pat), b0);
  const shot = path.join(out, `deck-${w}x${h}.jpg`); await p.screenshot({ path: shot, type: 'jpeg', quality: 82 }); row.shot = shot;
  res.push(row); await ctx.close();
}
fs.writeFileSync(path.join(out, 'touch-deck.json'), JSON.stringify(res, null, 1));
await b.close();
console.log(JSON.stringify(res, null, 1));
