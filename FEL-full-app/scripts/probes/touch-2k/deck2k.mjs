// touch-2k / deck2k — the hoops touch deck on a phone, measured BEFORE and AFTER lane/touch-2k (owner card v14, 2026-12-03: "Make the
// touch controls feel like 2K too"). The audit's rig (scripts/probes/console-1v1/touch-deck.mjs: the real TouchOverlay on the stage a
// 390 × 844 phone gives the host upright and an 844 × 390 one sideways, Chromium with touch, REAL multi-touch through CDP, each finger its
// own touch id), extended to the new controls. Same thumb maths: 6.1 css px a mm (assumption: a 390 px phone ~64 mm wide).
//   APP=<a FEL-full-app tree> node scripts/probes/touch-2k/deck2k.mjs <outDir>     (APP defaults to this tree; BG=<jpg> a court behind)
// BEFORE = a tree without lib/babylon/ui/touch2k.ts (its own console-1v1/touch-deck-entry.tsx is bundled); AFTER = this lane's entry.
// Per layout: every control's rect (px, mm), the closest gap between two live controls and between two round buttons' edges, each
// control's distance from its thumb's corner; two thumbs at once (the move stick pushed past full tilt and held while the right thumb flicks
// the dribble control and taps SHOOT: nothing lost, sprint held throughout); where sprint starts on the move stick; what the dribble
// control sends on a thumb's landing 0 / 20 / 40 px off centre; a second finger on the dribble control; every press's time from its
// pointer event to its bus event; the vibrate calls per tap. AFTER only: the 1v1 context slots and their toggles, a slot changing under a
// held thumb (it must let go), the 3v3 pass swipe, the left-handed mirror and the stick size. JPGs of each layout at rest and in use.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const APP = path.resolve(process.env.APP ?? path.resolve(HERE, '../../..'));
const AFTER = fs.existsSync(path.join(APP, 'lib/babylon/ui/touch2k.ts'));
const require = createRequire(path.join(APP, 'package.json'));
const out = path.resolve(process.argv[2] ?? '.'); fs.mkdirSync(out, { recursive: true });
const esbuild = require('esbuild');
const entry = AFTER ? path.join(HERE, 'deck-entry.tsx') : path.join(APP, 'scripts/probes/console-1v1/touch-deck-entry.tsx');
await esbuild.build({ absWorkingDir: APP, entryPoints: [entry], bundle: true, format: 'iife', platform: 'browser', target: 'es2020', jsx: 'automatic', nodePaths: [path.join(APP, 'node_modules')],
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
const r1 = (v) => +v.toFixed(1);
const tag = AFTER ? 'after' : 'before';
const res = { tree: APP, after: AFTER, layouts: [] };

async function open(w, h, qs) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const p = await ctx.newPage(); const cdp = await ctx.newCDPSession(p);
  await p.goto(`file://${path.join(out, 'td.html')}?${qs}`); await p.waitForFunction(() => window.__ready); await p.waitForTimeout(400);
  // every pointer event's time (capture phase, before any control's handler): the press → bus-event clock
  await p.evaluate(() => { window.__pt = []; for (const k of ['pointerdown', 'pointermove', 'pointerup']) window.addEventListener(k, (e) => window.__pt.push([performance.now(), k, e.pointerId, Math.round(e.clientX), Math.round(e.clientY)]), true); });
  const T = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([id, x, y]) => ({ id, x, y, radiusX: 6, radiusY: 6, force: 1 })) });
  return { ctx, p, T };
}
const controlsOf = (p) => p.evaluate(() => {
  const r = (el) => { const q = el.getBoundingClientRect(); return { x: +q.left.toFixed(1), y: +q.top.toFixed(1), w: +q.width.toFixed(1), h: +q.height.toFixed(1) }; };
  const out = [];
  const fz = document.querySelector('[data-float-stick]'); if (fz) out.push({ id: 'MOVE zone (floating)', kind: 'zone', live: true, ...r(fz) });
  const dz = document.querySelector('[data-dribble-zone]'); if (dz) out.push({ id: 'DRIBBLE zone (floating)', kind: 'zone', live: true, ...r(dz) });
  for (const btn of document.querySelectorAll('[data-touch-deck] button')) out.push({ id: (btn.textContent || btn.getAttribute('aria-label') || '?').trim().slice(0, 14), kind: 'button', live: true, ...r(btn) });
  for (const d of document.querySelectorAll('[data-touch-deck] div.h-24')) out.push({ id: (d.textContent || '').trim() === 'DRIBBLE' ? 'DRIBBLE stick' : ((d.textContent || '').trim() || 'stick'), kind: 'stick', live: !d.className.includes('dashed'), ...r(d) });
  return { controls: out, vw: innerWidth, vh: innerHeight };
});
const centre = (c) => ({ x: c.x + c.w / 2, y: c.y + c.h / 2 });
function geometry(ctl) {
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
  const round = ctl.controls.filter((c) => c.kind === 'button' && Math.abs(c.w - c.h) < 1);
  let minEdge = Infinity, edgePair = null; const edgeGaps = [];
  for (let i = 0; i < round.length; i++) for (let j = i + 1; j < round.length; j++) {
    const a = round[i], c = round[j]; const d = Math.hypot(a.x + a.w / 2 - c.x - c.w / 2, a.y + a.h / 2 - c.y - c.h / 2) - a.w / 2 - c.w / 2;
    edgeGaps.push([a.id, c.id, r1(d), mm(d)]); if (d < minEdge) { minEdge = d; edgePair = [a.id, c.id]; }
  }
  return { minGapPx: r1(minGap), minGapMm: mm(minGap), minGapPair: gapPair, minRoundEdgePx: r1(minEdge), minRoundEdgeMm: mm(minEdge), minRoundEdgePair: edgePair, roundButtonEdgeGaps: edgeGaps };
}

for (const [w, h] of [[390, 844], [844, 390]]) {
  const { ctx, p, T } = await open(w, h, 'mode=onevone&deck=ball');
  const ctl = await controlsOf(p);
  const row = { view: `${w}x${h}`, controls: ctl.controls, ...geometry(ctl) };
  const find = (pre) => ctl.controls.find((c) => c.id.startsWith(pre));
  const sentFrom = (n) => p.evaluate((k) => window.__sent.slice(k).map(([t, e]) => [+t.toFixed(1), e]), n);
  const count = () => p.evaluate(() => window.__sent.length);
  const lastOf = (pred) => p.evaluate((src) => { const f = new Function('e', `return (${src})(e)`); const a = window.__sent.filter(([, e]) => f(e)); const l = a[a.length - 1]; return l ? l[1] : null; }, pred.toString());
  const lastStick = async (side) => { const e = await lastOf(new Function('e', `return e.t === 'stick' && e.side === '${side}'`)); return e ? [+e.x.toFixed(2), +e.y.toFixed(2)] : null; };
  const lastR2 = async () => { const e = await lastOf((e) => e.t === 'trigger' && e.side === 'R'); return e ? e.value : 0; };
  const move = find('MOVE zone'), shoot = find('SHOOT'), drib = find('DRIBBLE'), turbo = find('TURBO');
  const mc = centre(move), sc = centre(shoot), dc = centre(drib);
  // the multi-touch control (the audit's): which touchEnd form lifts exactly the finger it names
  await p.evaluate(() => { const d = document.createElement('div'); d.id = 'ctl'; Object.assign(d.style, { position: 'fixed', left: '0', top: '0', width: '100px', height: '100px', zIndex: 99, touchAction: 'none' }); document.body.appendChild(d); window.__pl = []; for (const k of ['pointerdown', 'pointerup']) d.addEventListener(k, (e) => window.__pl.push([k, e.pointerId])); });
  await T('touchStart', [[51, 20, 20]]); await T('touchStart', [[51, 20, 20], [52, 70, 70]]); await T('touchEnd', [[52, 70, 70]]);
  const pl = await p.evaluate(() => window.__pl.slice()); await T('touchEnd', []); await p.evaluate(() => document.getElementById('ctl').remove());
  const downB = pl.filter(([k]) => k === 'pointerdown')[1]; const ups = pl.filter(([k]) => k === 'pointerup');
  const endNamed = !!downB && ups.length === 1 && ups[0][1] === downB[1];
  const liftTo = (rest, lift) => (endNamed ? T('touchEnd', lift) : T('touchEnd', rest));
  row.liftMethod = endNamed ? 'endNamed' : 'endWithRest';

  // (a) where sprint starts on the move stick, and the speed inside it: the thumb lands and slides right 2 px a step to 110 px
  const sweep = []; let sprintAt = null;
  await T('touchStart', [[1, mc.x, mc.y]]);
  for (let dx = 2; dx <= 110; dx += 2) {
    await T('touchMove', [[1, mc.x + dx, mc.y]]);
    const l = await lastStick('L'); const r2 = await lastR2();
    if ([20, 36, 54, 72, 80, 88, 96, 110].includes(dx)) sweep.push({ px: dx, mm: mm(dx), stick: l ? +Math.hypot(l[0], l[1]).toFixed(2) : 0, sprint: r2 >= 0.5 });
    if (sprintAt === null && r2 >= 0.5) sprintAt = dx;
  }
  // (b) TWO THUMBS: the left held past it; the right flicks the dribble control up and lets go, then taps SHOOT; the left lets go last
  const n0 = await count();
  const L = [1, mc.x + 110, mc.y];
  await T('touchStart', [L, [2, dc.x, dc.y]]);
  for (let i = 1; i <= 5; i++) await T('touchMove', [L, [2, dc.x, dc.y - 9 * i]]);
  await liftTo([L], [[2, dc.x, dc.y - 45]]); await p.waitForTimeout(30);
  const r2DuringFlick = await lastR2(); const lDuringFlick = await lastStick('L');
  await T('touchStart', [L, [3, sc.x, sc.y]]); await p.waitForTimeout(120);
  await liftTo([L], [[3, sc.x, sc.y]]); await p.waitForTimeout(30);
  const r2AfterShot = await lastR2(); const lAfterShot = await lastStick('L');
  await T('touchEnd', []); await p.waitForTimeout(40);
  const ev = await sentFrom(n0);
  row.sprintOnMoveStick = { sprintStartsAtPx: sprintAt, sprintStartsAtMm: sprintAt === null ? null : mm(sprintAt), sweep };
  row.twoThumbs = {
    moveHeld: L.slice(1).map(Math.round), sprintHeldDuringFlick: r2DuringFlick >= 0.5, moveDuringFlick: lDuringFlick, sprintHeldAfterShot: r2AfterShot >= 0.5, moveAfterShot: lAfterShot,
    dribbleSamples: ev.filter(([, e]) => e.t === 'stick' && e.side === 'R').length, dribblePeak: Math.max(0, ...ev.filter(([, e]) => e.t === 'stick' && e.side === 'R').map(([, e]) => +Math.hypot(e.x, e.y).toFixed(2))),
    shootPressRelease: ev.filter(([, e]) => e.t === 'button' && e.btn === 'X').map(([, e]) => e.pressed),
    afterBothLift: { move: await lastStick('L'), sprint: (await lastR2()) >= 0.5 },
  };
  // (c) the dribble control: what a thumb LANDING 0 / 20 / 40 px off its centre sends, with no movement
  row.dribbleLanding = {};
  for (const off of [0, 20, 40]) { await T('touchStart', [[4, dc.x + off, dc.y]]); row.dribbleLanding[`${off}px`] = await lastStick('R'); await T('touchEnd', []); await p.waitForTimeout(30); }
  // (d) the stolen pointer: finger 5 holds the dribble control pushed up; finger 6 lands on it, then lifts while 5 still holds
  await T('touchStart', [[5, dc.x, dc.y]]); await T('touchMove', [[5, dc.x, dc.y - 30]]); const held5 = await lastStick('R');
  await T('touchStart', [[5, dc.x, dc.y - 30], [6, dc.x + 30, dc.y + 10]]); const after6Down = await lastStick('R');
  await liftTo([[5, dc.x, dc.y - 30]], [[6, dc.x + 30, dc.y + 10]]); const after6Lifts = await lastStick('R');
  await T('touchMove', [[5, dc.x, dc.y - 34]]); const after5Moves = await lastStick('R');
  await T('touchEnd', []); await p.waitForTimeout(30);
  row.secondFingerOnDribble = { firstFingerHeld: held5, secondLands: after6Down, secondLifts: after6Lifts, firstMovesAgain: after5Moves, lostTouch: !(after6Lifts && Math.abs(after6Lifts[1] - held5[1]) < 0.05) };
  // (e) press → bus event (ms, page clock): SHOOT, the first move of the stick, the sprint
  const lat = await p.evaluate(() => {
    const out = {}; const pt = window.__pt, s = window.__sent;
    const firstAfter = (t, pred) => { const e = s.find(([ts, ev]) => ts >= t - 0.01 && pred(ev)); return e ? +(e[0] - t).toFixed(1) : null; };
    const downs = pt.filter(([, k]) => k === 'pointerdown');
    for (const [t, , , x, y] of downs) { const el = document.elementFromPoint(x, y); const lab = el ? (el.textContent || '').trim() : ''; if (lab === 'SHOOT' && out.shootPressMs === undefined) out.shootPressMs = firstAfter(t, (e) => e.t === 'button' && e.btn === 'X' && e.pressed); }
    const mv = pt.find(([, k]) => k === 'pointermove'); if (mv) out.moveFirstMs = firstAfter(mv[0], (e) => e.t === 'stick' && e.side === 'L');
    return out;
  });
  row.pressToEventMs = lat;
  // (f) buzz per tap: SHOOT once, then BLOCK (or the slot that is live there) once
  const b0 = await p.evaluate(() => window.__buzz.length);
  await T('touchStart', [[8, sc.x, sc.y]]); await T('touchEnd', []); await p.waitForTimeout(60);
  row.vibrateCallsForShootTap = await p.evaluate((k) => window.__buzz.slice(k).map(([, pat]) => pat), b0);
  if (turbo) { const tc = centre(turbo); row.turboTo = { shootMm: mm(Math.hypot(tc.x - sc.x, tc.y - sc.y)), dribbleMm: mm(Math.hypot(tc.x - dc.x, tc.y - dc.y)) }; }
  // the pictures: at rest, and in use (the left thumb past full tilt, the right on the dribble control)
  await p.screenshot({ path: path.join(out, `${tag}-1v1-${w}x${h}.jpg`), type: 'jpeg', quality: 84 });
  await T('touchStart', [[9, mc.x, mc.y]]); for (let dx = 20; dx <= 100; dx += 20) await T('touchMove', [[9, mc.x + dx, mc.y - dx * 0.2]]);
  await T('touchStart', [[9, mc.x + 100, mc.y - 20], [10, dc.x - 10, dc.y + 6]]); await T('touchMove', [[9, mc.x + 100, mc.y - 20], [10, dc.x - 10, dc.y - 14]]);
  await p.waitForTimeout(60); await p.screenshot({ path: path.join(out, `${tag}-1v1-${w}x${h}-inuse.jpg`), type: 'jpeg', quality: 84 });
  await T('touchEnd', []); await p.waitForTimeout(40);

  if (AFTER) {
    // (g) the 1v1 context slots: the four labels in each context; the POST UP toggle; a slot that changes under a held thumb lets go
    const slots = () => p.evaluate(() => Object.fromEntries(['A', 'B', 'X', 'Y'].map((k) => { const el = document.querySelector(`[data-verb="${k}"]`); return [k, el ? (el.textContent || '').trim() : '(hollow)']; })));
    row.contexts = {};
    for (const d of ['ball', 'ball-glass', 'def', 'ball-board', 'def-board']) { await p.evaluate((x) => window.__setDeck(x), d); await p.waitForTimeout(60); row.contexts[d] = await slots(); }
    await p.evaluate(() => window.__setDeck('ball')); await p.waitForTimeout(60);
    const centreOf = (k) => p.evaluate((s) => { const q = document.querySelector(`[data-verb="${s}"]`).getBoundingClientRect(); return { x: q.left + q.width / 2, y: q.top + q.height / 2 }; }, k);
    const a = await centreOf('A'); let n = await count();
    await T('touchStart', [[11, a.x, a.y]]); await T('touchEnd', []); await p.waitForTimeout(40);
    const on = (await sentFrom(n)).map(([, e]) => e); const lit = await p.evaluate(() => document.querySelector('[data-verb="A"]').dataset.latched);
    n = await count(); await T('touchStart', [[12, a.x, a.y]]); await T('touchEnd', []); await p.waitForTimeout(40);
    const off = (await sentFrom(n)).map(([, e]) => e);
    row.postUpToggle = { firstTapSends: on, litAfterFirst: lit === '1', secondTapSends: off };
    // the toggle on, then the possession turns: POST UP becomes SIT DOWN — the old press must be let go
    await T('touchStart', [[13, a.x, a.y]]); await T('touchEnd', []); await p.waitForTimeout(30);
    n = await count(); await p.evaluate(() => window.__setDeck('def')); await p.waitForTimeout(60);
    row.toggleOnWhenContextTurns = (await sentFrom(n)).map(([, e]) => e);
    // CHARGE held on defence, then the shot goes up (B becomes BOX OUT) with the thumb still down: CHARGE must be let go
    const bb = await centreOf('B'); await T('touchStart', [[14, bb.x, bb.y]]); await p.waitForTimeout(40);
    n = await count(); await p.evaluate(() => window.__setDeck('def-board')); await p.waitForTimeout(60);
    row.holdWhenSlotChanges = (await sentFrom(n)).map(([, e]) => e);
    await T('touchEnd', []); await p.waitForTimeout(30);
    if (w < h) { await p.evaluate(() => window.__setDeck('def')); await p.waitForTimeout(80); await p.screenshot({ path: path.join(out, `${tag}-1v1-${w}x${h}-defence.jpg`), type: 'jpeg', quality: 84 }); }
  }
  res.layouts.push(row); await ctx.close();
}

// 3v3: the PASS button (portrait), and its pictures
for (const [w, h] of [[390, 844], [844, 390]]) {
  const { ctx, p, T } = await open(w, h, 'mode=threevthree');
  const ctl = await controlsOf(p); const row = { view: `3v3 ${w}x${h}`, controls: ctl.controls, ...geometry(ctl) };
  const pass = ctl.controls.find((c) => c.id.startsWith('PASS')); const pc = centre(pass);
  const count = () => p.evaluate(() => window.__sent.length);
  const passEvents = (n) => p.evaluate((k) => window.__sent.slice(k).filter(([, e]) => e.t === 'button' && e.btn === 'A').map(([t, e]) => ({ t: +t.toFixed(1), pressed: e.pressed, pass: e.pass ?? null })), n);
  const downAt = () => p.evaluate(() => { const d = window.__pt.filter(([, k]) => k === 'pointerdown'); return d[d.length - 1][0]; });
  const trial = async (name, steps) => {
    const n = await count(); await T('touchStart', [[20, pc.x, pc.y]]); const t0 = await downAt();
    for (const s of steps) { if (s.wait) await p.waitForTimeout(s.wait); if (s.dy !== undefined) await T('touchMove', [[20, pc.x, pc.y + s.dy]]); }
    await T('touchEnd', []); await p.waitForTimeout(140);
    const ev = await passEvents(n); const press = ev.find((e) => e.pressed);
    return { name, events: ev.map((e) => `${e.pressed ? 'down' : 'up'}${e.pass ? ':' + e.pass : ''}`), passAsked: press ? press.pass : null, pressMsAfterTouch: press ? +(press.t - t0).toFixed(1) : null };
  };
  if (w < h) {
    row.pass = [
      await trial('tap (lift at ~60 ms)', [{ wait: 60 }]),
      await trial('swipe up 30 px', [{ dy: -12 }, { dy: -30 }]),
      await trial('swipe down 30 px', [{ dy: 12 }, { dy: 30 }]),
      await trial('press held still 250 ms', [{ wait: 250 }]),
      await trial('sideways drag 30 px', [{ dy: 0 }, { wait: 30 }]),
    ];
  }
  await p.screenshot({ path: path.join(out, `${tag}-3v3-${w}x${h}.jpg`), type: 'jpeg', quality: 84 });
  res.layouts.push(row); await ctx.close();
}

if (AFTER) {
  // the player's settings: left-handed and a 1.2 stick, upright and sideways
  for (const [w, h] of [[390, 844], [844, 390]]) {
    const { ctx, p } = await open(w, h, 'mode=onevone&deck=ball&mirror=1&size=1.2');
    const ctl = await controlsOf(p); const g = geometry(ctl);
    const mz = ctl.controls.find((c) => c.id.startsWith('MOVE')); const dz = ctl.controls.find((c) => c.id.startsWith('DRIBBLE'));
    const base = await p.evaluate(() => { const b = document.querySelector('[data-float-stick] > div:not([data-sprint-halo])'); return b ? b.getBoundingClientRect().width : null; });
    res.layouts.push({ view: `mirror+size1.2 ${w}x${h}`, moveOnRight: centre(mz).x > ctl.vw / 2, dribbleOnLeft: centre(dz).x < ctl.vw / 2, moveBasePx: base, ...g, controls: ctl.controls });
    await p.screenshot({ path: path.join(out, `${tag}-1v1-${w}x${h}-lefthanded.jpg`), type: 'jpeg', quality: 84 });
    await ctx.close();
  }
}
fs.writeFileSync(path.join(out, `deck2k-${tag}.json`), JSON.stringify(res, null, 1));
await b.close();
const brief = res.layouts.map((l) => ({ view: l.view, minGapMm: l.minGapMm, minRoundEdgeMm: l.minRoundEdgeMm, minRoundEdgePair: l.minRoundEdgePair, sprintStartsAtMm: l.sprintOnMoveStick?.sprintStartsAtMm, twoThumbs: l.twoThumbs, dribbleLanding: l.dribbleLanding, secondFinger: l.secondFingerOnDribble, pressToEventMs: l.pressToEventMs, vibrate: l.vibrateCallsForShootTap, turboTo: l.turboTo, contexts: l.contexts, postUpToggle: l.postUpToggle, toggleOnWhenContextTurns: l.toggleOnWhenContextTurns, holdWhenSlotChanges: l.holdWhenSlotChanges, pass: l.pass, moveOnRight: l.moveOnRight, dribbleOnLeft: l.dribbleOnLeft, moveBasePx: l.moveBasePx }));
console.log(JSON.stringify(brief, null, 1));
