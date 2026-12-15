// FINISH-P6 care rig (lane/finish-p6, 2026-12-15; phase 6 of docs/PLAN-FINISH-10PHASE.md: "every care action (pet, feed, play, train)
// answers within 3 frames on the rig: the partner turns to you, reacts with a clip, and a care sound plays on that frame").
// The static garden page (build-site.mjs; garden.html?mode=sanctuary&seed=1&basket=1) as a phone (390 × 844, DPR 3, touch), on the
// sweep's VIRTUAL clock (one 1/60 s game step per display frame, Math.random and Date.now seeded), so a "frame" is a game frame
// whatever this box's speed. The player walks to the partner; each care action is pressed inside a frame callback (between two game
// frames, as a tap lands); the mode's own trace (SanctuaryMode sanctuaryProbe().care: per frame after the press, the act, how far its
// face points from you, the head's look, the pop, whether the cue had played) is read with careAnswer.readAnswer — the same reader the
// headless test (lib/sanctuary/careAnswer.test.ts) uses.
//   JOB=care (default)  the answer frames per action → <OUT>/care-<TAG>.json
//   JOB=look            phone-size pictures of the partner close up (arrival, after a pet at +3 frames, the grown partner) → JPGs
//   PAGE=http://127.0.0.1:3973/garden.html QUERY='?perf=off&seed=1&basket=1&feel=...' OUT=<dir> TAG=<tag> npx tsx scripts/probes/finish-p6/care.mts
import { chromium, type Page } from 'playwright-core';
import fs from 'node:fs';
import { chromiumExe } from '../_chromium.mts';
import * as caNs from '../../../lib/sanctuary/careAnswer.ts';

const { readAnswer, ANSWER_FRAMES } = ((caNs as unknown as { default?: typeof caNs }).default ?? caNs);
const PAGE = process.env.PAGE ?? 'http://127.0.0.1:3973/garden.html';
const OUT = process.env.OUT ?? '/tmp/finish-p6-care';
const TAG = process.env.TAG ?? 'after';
const JOB = process.env.JOB ?? 'care';
const RASTER = Number(process.env.RASTER ?? 4);
const SEED = Number(process.env.SEED ?? 7);
const PROFILE = process.env.PROFILE ?? 'portrait';
const QUERY = (process.env.QUERY ?? '?perf=off&seed=1&basket=1').replace(/^\?/, '');
fs.mkdirSync(OUT, { recursive: true });
const VIEW: Record<string, { width: number; height: number }> = { portrait: { width: 390, height: 844 }, landscape: { width: 844, height: 390 } };

const INIT = `(() => {
  const realNow = performance.now.bind(performance);
  let vt = realNow(); const raf = window.requestAnimationFrame.bind(window);
  performance.now = () => vt;
  let lastTs = -1;
  window.requestAnimationFrame = (cb) => raf((ts) => { if (ts !== lastTs) { lastTs = ts; if (!window.__freeze) vt += 1000 / 60; } cb(vt); });
  let t = ${SEED} >>> 0;
  Math.random = () => { t += 0x6D2B79F5; let r = Math.imul(t ^ (t >>> 15), 1 | t); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; };
  const D = 1.7e12; Date.now = () => D + (vt - ${0});
  window.__name = window.__name || function (f) { return f; };
  const st = window.setTimeout.bind(window);
  window.setTimeout = (fn, ms, ...a) => st(fn, ms === 20000 ? 300000 : ms, ...a);
  // real WebGL draws per display frame (as trim-3v3/draws.mts counts them): __glMax is the worst frame since the rig last reset it
  window.__gl = 0; window.__glMax = 0;
  for (const C of [window.WebGL2RenderingContext, window.WebGLRenderingContext]) { if (!C) continue; const P = C.prototype;
    for (const f of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) { const o = P[f]; if (!o) continue;
      P[f] = function (...a) { window.__gl++; return o.apply(this, a); }; } }
  const tick = () => { if (window.__gl > window.__glMax) window.__glMax = window.__gl; window.__gl = 0; raf(tick); };
  raf(tick);
})()`;

type Probe = { x: number; z: number; near: string | null; frame: number; dwellers: Array<{ id: string; x: number; z: number; act: string }>;
  care: null | { action: string; outcome: string; wantAct: string | null; pressFrame: number; atPress: { err: number; head: number; act: string; sounded: boolean }; frames: Array<{ f: number; act: string; err: number; head: number; pop: number; sounded: boolean }> };
  cues: Array<{ cue: string; played: boolean; why?: string }>; look: unknown; basket: Record<string, number> };
const probe = (p: Page) => p.evaluate('window.__sanct()') as Promise<Probe>;
const gameWait = (p: Page, frames: number) => p.evaluate(`new Promise((res) => { let n = 0; const f = () => { if (++n >= ${frames}) res(1); else requestAnimationFrame(f); }; requestAnimationFrame(f); })`);

async function toPartner(p: Page, maxS = 30): Promise<boolean> {
  for (let k = 0; k < maxS * 2; k++) {
    const s = await probe(p);
    const q = s.dwellers.find((d) => d.id === 'partner')!;
    if (s.near === 'partner' && Math.hypot(q.x - s.x, q.z - s.z) < 2.2) { await p.evaluate('window.__drive(null)'); await gameWait(p, 8); return true; }
    await p.evaluate(`window.__drive({ x: ${q.x}, z: ${q.z} })`);
    await gameWait(p, 20);
  }
  await p.evaluate('window.__drive(null)');
  return false;
}

/** Press inside a frame callback (between two game frames), then let 24 frames run and read the mode's trace. */
async function press(p: Page, call: string) {
  await p.evaluate('window.__glMax = 0');
  await p.evaluate(`new Promise((res) => requestAnimationFrame(() => { ${call}; res(1); }))`);
  await gameWait(p, 26);
  const glMax = await p.evaluate('window.__glMax') as number;   // the worst frame's real draws over the answer (hearts included)
  const s = await probe(p);
  const tr = s.care;
  if (!tr) return { call, ok: false, note: 'no trace (not near the partner?)', near: s.near };
  const reading = readAnswer(tr.atPress, tr.frames.map((f) => ({ act: f.act, err: f.err, pop: f.pop, head: f.head, sounded: f.sounded })), tr.wantAct);
  const cue = s.cues.at(-1);
  const pass = reading.turn !== null && reading.turn <= ANSWER_FRAMES && reading.clip !== null && reading.clip <= ANSWER_FRAMES && reading.sound !== null && reading.sound <= ANSWER_FRAMES;
  return { call, ok: true, glMax, action: tr.action, outcome: tr.outcome, wantAct: tr.wantAct, errAtPressDeg: Math.round(tr.atPress.err * 180 / Math.PI), reading, cue, pass,
    frames: tr.frames.slice(0, 8).map((f) => `${f.f}:${f.act}:${Math.round(f.err * 180 / Math.PI)}°:${f.pop.toFixed(3)}:${f.sounded ? 'S' : '-'}`) };
}

const b = await chromium.launch({ executablePath: chromiumExe(), args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const ctx = await b.newContext({ viewport: VIEW[PROFILE], deviceScaleFactor: 3, isMobile: true, hasTouch: true });
await ctx.addInitScript({ content: INIT });
const p = await ctx.newPage();
const errs: string[] = [];
p.on('pageerror', (e) => errs.push(e.message.slice(0, 160)));
const out: Record<string, unknown> = { tag: TAG, query: QUERY, profile: PROFILE };
try {
  await p.goto(`${PAGE}?mode=sanctuary&${QUERY}`, { waitUntil: 'domcontentloaded', timeout: 240000 });
  for (let i = 0; i < 300; i++) { const st = await p.evaluate(() => String((window as any).__phase ?? '')); if (st === 'playing' || st === 'error') break; await p.waitForTimeout(1000); }
  if (RASTER !== 1) await p.evaluate(`(() => { const e = window.__FEL_DEV__.scene.getEngine(); e.setHardwareScalingLevel(e.getHardwareScalingLevel() * ${RASTER}); })()`);
  // the audio context needs a gesture on a phone: a tap on the canvas, as a player's first touch is
  await p.touchscreen.tap(195, 600).catch(() => {});
  await p.evaluate("(() => { try { const k = window.__FEL_DEV__ && window.__FEL_DEV__.sound; } catch {} })()");
  await gameWait(p, 120);
  if (JOB === 'look') {
    const full = async (name: string) => {
      await p.evaluate(`(() => { window.__freeze = true; const e = window.__FEL_DEV__.scene.getEngine(); e.setHardwareScalingLevel(e.getHardwareScalingLevel() / ${RASTER}); })()`);
      await p.evaluate('new Promise((res) => { let n = 0; const f = () => { if (++n >= 4) res(1); else requestAnimationFrame(f); }; requestAnimationFrame(f); })');
      const file = `${OUT}/${TAG}-${name}.jpg`;
      await p.screenshot({ path: file, type: 'jpeg', quality: 88 });
      await p.evaluate(`(() => { const e = window.__FEL_DEV__.scene.getEngine(); e.setHardwareScalingLevel(e.getHardwareScalingLevel() * ${RASTER}); window.__freeze = false; })()`);
      console.log('wrote', file);
    };
    await full('arrival');
    out.near = await toPartner(p);
    await full('partner');
    await p.evaluate(`new Promise((res) => requestAnimationFrame(() => { window.__ui.pet(); res(1); }))`);
    await gameWait(p, 3);
    await full('pet-3f');
    await gameWait(p, 40);
    await full('pet-40f');
  } else {
    out.near = await toPartner(p);
    const results = [];
    results.push(await press(p, 'window.__ui.pet()'));
    await gameWait(p, 150);
    await toPartner(p, 15);
    results.push(await press(p, "window.__ui.feed('red')"));
    await gameWait(p, 200);
    await toPartner(p, 15);
    results.push(await press(p, 'window.__ui.play()'));
    await gameWait(p, 480);
    await toPartner(p, 20);
    results.push(await press(p, 'window.__ui.train()'));
    await gameWait(p, 160);
    await toPartner(p, 15);
    // a press it cannot take: pet twice in a row (the second inside the cooldown)
    results.push(await press(p, 'window.__ui.pet()'));
    results.push(await press(p, 'window.__ui.pet()'));
    out.results = results;
    out.cues = (await probe(p)).cues;
    for (const r of results) console.log(JSON.stringify(r));
  }
} catch (e) { out.failed = String((e as Error).message).slice(0, 300); }
out.errors = errs.slice(0, 5);
fs.writeFileSync(`${OUT}/${JOB}-${TAG}-${PROFILE}.json`, JSON.stringify(out, null, 1));
console.log(JOB, TAG, JSON.stringify(out).slice(0, 600));
await b.close();
