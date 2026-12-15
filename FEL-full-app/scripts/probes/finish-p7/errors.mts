// FINISH-P7 (lane/finish-p7, 2026-12-15; phase 7 of docs/PLAN-FINISH-10PHASE.md, LAUNCH-CHECKLIST A3 and A4): every enabled mode
// loaded and played on a phone profile and on a desktop profile, listening for trouble. The page is the static esbuild zone page
// (scripts/probes/trim-3v3/build-site.mjs: the real mode through runMode -> ModeHarness, no React / Next; ?mode=<id>), the one
// the phone rows are measured on, so A3 and B1 read the same build. What counts as trouble (as scripts/probes/_all-modes-errors.mts):
// an uncaught page error, a console error, a 4xx/5xx response, a mode that never reaches `playing`, or the harness's own error phase.
//
//   PAGE=http://127.0.0.1:3967/zone.html PROFILE=phone|phone-side|desktop MODES=a,b OUT=<dir> TAG=<tag> npx tsx scripts/probes/finish-p7/errors.mts
//
// The page's clock is virtual (each display frame is 1/60 s of game time, as scripts/probes/_perf-sweep.mts), so every mode plays the
// same GAME_S game seconds on a software-GL box (with no frame for 3 real s it catches up with the real clock: a load cap still ends); RASTER=<k> cuts the backing k x after load (the same draws, the same code paths).
// Input: START on ready (the page does it too), then the left stick, A, R1 and B through the page's InputBus (window.__bus), so code
// that only runs once something moves is reached. A phone profile is 390 x 844 (phone-side 844 x 390), DPR 3, isMobile, hasTouch
// (the harness picks the mobile tier the way a phone does); desktop is 1280 x 800, DPR 1, no touch.
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import { chromiumExe } from '../_chromium.mts';
import { enabledModes } from '../_mode-list-source.mts';

const PAGE = process.env.PAGE ?? 'http://127.0.0.1:3967/zone.html';
const PROFILE = process.env.PROFILE ?? 'phone';
const MODES = (process.env.MODES ? process.env.MODES.split(',') : enabledModes()).filter(Boolean);
const OUT = process.env.OUT ?? '/tmp/finish-p7-errors';
const TAG = process.env.TAG ?? PROFILE;
const GAME_S = Number(process.env.GAME_S ?? 8);
const RASTER = Number(process.env.RASTER ?? 4);
const LOAD_CAP_S = Number(process.env.LOAD_CAP_S ?? 150);
const PLAY_CAP_S = Number(process.env.PLAY_CAP_S ?? 120);
const SHOT = process.env.SHOT !== '0';
/** MERGE_OFF=1: the body merge shows every body's own parts (scene.__felBodyMerge.setMode('off')) as soon as the scene exists, so
 *  SkinningGuard judges the phone tier's bodies as it does the desktop's (the merge hides the parts it judges). Default off. */
const MERGE_OFF = process.env.MERGE_OFF === '1';
/** DIAG=1: after the play, per skeleton, how far its sampled bones' linked NODES moved (local and world) and how far the BONES moved over
 *  30 drawn frames, so a SKINNING STALL reads as the skeleton not following (node local moves, bone does not) or as the guard comparing
 *  a node's world matrix against a bone's skeleton-space one (only the node's world moves). Default off. */
const DIAG = process.env.DIAG === '1';
const DIAG_JS = `new Promise((res) => {
  const s = window.__FEL_DEV__ && window.__FEL_DEV__.scene; if (!s) return res([]);
  const NAMES = ['Spine', 'LeftArm', 'RightArm', 'LeftUpLeg', 'RightUpLeg', 'Head'];
  const find = (sk, n) => sk.bones.find((b) => b.name === n || b.name.endsWith(':' + n) || b.name.endsWith('_' + n));
  const sks = s.skeletons.map((sk) => ({ sk, bones: NAMES.map((n) => find(sk, n)).filter(Boolean) })).filter((x) => x.bones.length).slice(0, 40);
  const snap = () => sks.map(({ bones }) => bones.map((b) => { const n = b.getTransformNode(); return { bone: b.getFinalMatrix().clone(), loc: n ? n.getWorldMatrix().clone() : null, local: n && n._localMatrix ? n._localMatrix.clone() : null }; }));
  const d = (a, b) => { if (!a || !b) return -1; let m = 0; for (let i = 0; i < 16; i++) m = Math.max(m, Math.abs(a.m[i] - b.m[i])); return m; };
  const a = snap(); let k = 0;
  const o = s.onAfterRenderObservable.add(() => { if (++k < 30) return; s.onAfterRenderObservable.remove(o); const b = snap();
    res(sks.map(({ sk, bones }, i) => { const ms = s.meshes.filter((m) => m.skeleton === sk); const act = s.getActiveMeshes(); return {
      sk: sk.name.slice(0, 40), id: sk.uniqueId, meshes: ms.length, drawn: ms.some((m) => act.indexOf(m) !== -1), gpu: ms.map((m) => m.computeBonesUsingShaders ? 1 : 0).join(''),
      linked: sk._numBonesWithLinkedTransformNode, initSkin: !!sk.needInitialSkinMatrix,
      bone: Math.max(...bones.map((_, j) => d(a[i][j].bone, b[i][j].bone))).toFixed(4),
      nodeLocal: Math.max(...bones.map((_, j) => d(a[i][j].local, b[i][j].local))).toFixed(4),
      nodeWorld: Math.max(...bones.map((_, j) => d(a[i][j].loc, b[i][j].loc))).toFixed(4) }; })); });
})`;
/** How much of each console error to keep (default 200). */
const ERR_LEN = Number(process.env.ERR_LEN ?? 200);
fs.mkdirSync(OUT, { recursive: true });

const PROFILES: Record<string, { viewport: { width: number; height: number }; deviceScaleFactor: number; isMobile: boolean; hasTouch: boolean }> = {
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
  'phone-side': { viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
  desktop: { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, isMobile: false, hasTouch: false },
};
const prof = PROFILES[PROFILE];
if (!prof) throw new Error(`PROFILE must be one of ${Object.keys(PROFILES).join(', ')}`);

const CLOCK = `(() => {
  const realNow = performance.now.bind(performance);
  window.__realNow = realNow;
  let vt = realNow(); const raf = window.requestAnimationFrame.bind(window);
  // when no frame has stepped the clock for 3 real seconds (a load waiting on a timer, the shader pre-warm's 8 s cap), it catches up
  // with the real clock, so a cap still runs out as it does on a phone (_perf-sweep.mts IDLE_REAL_MS)
  let lastReal = realNow();
  performance.now = () => { const r = realNow(); if (r - lastReal > 3000) { vt += r - lastReal; lastReal = r; } return vt; };
  let lastTs = -1;
  window.requestAnimationFrame = (cb) => raf((ts) => { if (ts !== lastTs) { lastTs = ts; vt += 1000 / 60; lastReal = realNow(); } cb(vt); });
  const si = window.setInterval.bind(window);
  window.setInterval = (fn, ms, ...a) => { let last = performance.now(); const want = Math.max(1, Number(ms) || 0); return si(() => { const n = performance.now(); if (n - last >= want) { last = n; fn(...a); } }, Math.min(want, 50)); };
})()`;

interface Row { mode: string; profile: string; phase: string; played: boolean; loadS: number; gameS: number; pageErrors: string[]; consoleErrors: string[]; bad: string[]; harnessErr: string; crashed: boolean; note: string; api404: string[]; guard?: string[]; mergeOff?: boolean; diag?: unknown[]; tail?: string[] }

const b = await chromium.launch({
  executablePath: chromiumExe(),
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'],
});
const jsonl = `${OUT}/errors-${TAG}.jsonl`;
const rows: Row[] = [];
const uniq = (a: string[]) => [...new Set(a)];

for (const mode of MODES) {
  const ctx = await b.newContext(prof);
  await ctx.addInitScript({ content: CLOCK });
  const p = await ctx.newPage();
  const pageErrors: string[] = [], consoleErrors: string[] = [], bad: string[] = [], tail: string[] = [], guard: string[] = [];
  p.on('pageerror', (e) => pageErrors.push(String(e.message ?? e).split('\n')[0].slice(0, 200)));
  p.on('console', (m) => {
    if (m.type() === 'error' && !/^Failed to load resource: the server responded with a status of 4\d\d/.test(m.text())) consoleErrors.push(m.text().split('\n')[0].slice(0, ERR_LEN));
    if (/SkinningGuard|SKINNING STALL/.test(m.text())) guard.push(`${m.type()} ${m.text().slice(0, ERR_LEN)}`);
    tail.push(`${((Date.now() - t0) / 1000).toFixed(0)}s ${m.type()} ${m.text().split('\n')[0].slice(0, 160)}`); if (tail.length > 25) tail.shift();   // the last lines, kept for a mode that never plays
  });
  // the static server has no API: a refused /api/ call is the rig's (every one of those routes exists in app/api/**; SHIP-READINESS
  // §4 read them the same way), kept apart from a real 4xx/5xx; the browser's own "Failed to load resource" console line for it too
  const api: string[] = [];
  p.on('response', (r) => {
    if (r.status() < 400 || /favicon/.test(r.url())) return;
    const path = r.url().replace(/^https?:\/\/[^/]+/, '').slice(0, 100);
    (path.startsWith('/api/') ? api : bad).push(`${r.status()} ${path}`);
  });
  const t0 = Date.now();
  let crashed = false;
  p.on('crash', () => { crashed = true; });
  const ev = <T,>(fn: string): Promise<T> => Promise.race([
    p.evaluate(fn) as Promise<T>,
    new Promise<never>((_, rej) => setTimeout(() => rej(new Error('evaluate timed out')), 60000)),
  ]);
  let diag: unknown[] = [];
  let phase = '', played = false, loadS = 0, gameS = 0, harnessErr = '', note = '';
  try {
    await p.goto(`${PAGE}?mode=${mode}&perf=off`, { waitUntil: 'domcontentloaded', timeout: 120000 });
    // START as _perf-sweep.mts presses it: on READY, and every 4 s on any other phase but loading (an intro, a pause: the page's own
    // START on ready is a press with no release, so a second press can land as a pause)
    for (let i = 0; ; i++) {
      if (MERGE_OFF) await ev(`(() => { const s = window.__FEL_DEV__ && window.__FEL_DEV__.scene; const m = s && s.__felBodyMerge; if (m) m.setMode('off'); })()`).catch(() => {});
      phase = await ev<string>(`String(window.__phase ?? '')`);
      if (phase === 'playing' || phase === 'error' || crashed) break;
      if ((Date.now() - t0) / 1000 > LOAD_CAP_S) { note = `no play after ${LOAD_CAP_S} s (phase ${phase || 'none'})`; break; }
      if ((phase === 'ready' && i % 2 === 1) || (phase && phase !== 'loading' && phase !== 'ready' && i % 4 === 3)) await ev(`(() => { const b = window.__bus; if (b) { b.emit({ t: 'button', btn: 'START', pressed: true }); b.emit({ t: 'button', btn: 'START', pressed: false }); } })()`);
      await p.waitForTimeout(1000);
    }
    loadS = (Date.now() - t0) / 1000;
    if (phase === 'playing') {
      played = true;
      if (RASTER !== 1) await ev(`(() => { const e = window.__FEL_DEV__ && window.__FEL_DEV__.scene && window.__FEL_DEV__.scene.getEngine(); if (e) e.setHardwareScalingLevel(e.getHardwareScalingLevel() * ${RASTER}); })()`).catch(() => {});
      const g0 = await ev<number>('performance.now()');
      const emit = (o: object) => ev(`(() => { const b = window.__bus; if (b) b.emit(${JSON.stringify(o)}); })()`).catch(() => {});
      const tPlay = Date.now();
      // a script of input over the game seconds: walk, press A, sprint, press B, turn; repeated
      const steps: Array<[number, object]> = [
        [0.5, { t: 'stick', side: 'L', x: 0, y: -1 }], [1.5, { t: 'button', btn: 'A', pressed: true }], [1.7, { t: 'button', btn: 'A', pressed: false }],
        [2.5, { t: 'button', btn: 'R1', pressed: true }], [3.5, { t: 'stick', side: 'L', x: 1, y: 0 }], [4.0, { t: 'button', btn: 'R1', pressed: false }],
        [4.5, { t: 'button', btn: 'B', pressed: true }], [4.7, { t: 'button', btn: 'B', pressed: false }], [5.5, { t: 'stick', side: 'L', x: -1, y: 0.5 }],
        [6.5, { t: 'button', btn: 'A', pressed: true }], [6.8, { t: 'button', btn: 'A', pressed: false }], [7.5, { t: 'stick', side: 'L', x: 0, y: 0 }],
      ];
      let si = 0;
      for (;;) {
        gameS = ((await ev<number>('performance.now()')) - g0) / 1000;
        while (si < steps.length && steps[si][0] * (GAME_S / 8) <= gameS) await emit(steps[si++][1]);
        if (gameS >= GAME_S || crashed) break;
        if ((Date.now() - tPlay) / 1000 > PLAY_CAP_S) break;   // a slow box: the game seconds reached are in the row (gameS)
        await p.waitForTimeout(400);
      }
      phase = await ev<string>(`String(window.__phase ?? '')`);
      if (DIAG) diag = await ev<unknown[]>(DIAG_JS).catch((e) => [String(e).slice(0, 120)]);
    }
    harnessErr = await ev<string>(`String(window.__err ?? '')`).catch(() => '');
    if (SHOT && !crashed) await p.screenshot({ path: `${OUT}/${TAG}-${mode}.jpg`, type: 'jpeg', quality: 60 }).catch(() => {});
  } catch (e) {
    note = (note ? note + '; ' : '') + String((e as Error).message ?? e).split('\n')[0].slice(0, 140);
  }
  const r: Row = { mode, profile: PROFILE, phase, played, loadS: Math.round(loadS), gameS: Math.round(gameS * 10) / 10, pageErrors: uniq(pageErrors).slice(0, 6), consoleErrors: uniq(consoleErrors).slice(0, 6), bad: uniq(bad).slice(0, 6), harnessErr: harnessErr.slice(0, 200), crashed, note, api404: uniq(api).slice(0, 8), ...(guard.length ? { guard: guard.slice(0, 12) } : {}), ...(MERGE_OFF ? { mergeOff: true } : {}), ...(DIAG ? { diag } : {}), ...(played ? {} : { tail }) };
  rows.push(r);
  fs.appendFileSync(jsonl, JSON.stringify(r) + '\n');
  const clean = played && !r.pageErrors.length && !r.consoleErrors.length && !r.bad.length && !harnessErr && !crashed && !note;
  console.log(`${clean ? '·' : '✗'} ${mode.padEnd(18)} ${PROFILE.padEnd(10)} ${played ? 'played' : 'NO PLAY'} load ${r.loadS}s game ${r.gameS}s  pageerr ${r.pageErrors.length} conerr ${r.consoleErrors.length} 4xx ${r.bad.length} (api, rig only: ${r.api404.length}) ${harnessErr ? 'HARNESS ' + harnessErr.slice(0, 60) : ''} ${crashed ? 'CRASHED' : ''} ${note}`);
  for (const e of r.pageErrors) console.log(`     pageerror  ${e}`);
  for (const e of r.consoleErrors) console.log(`     console    ${e}`);
  for (const e of r.bad) console.log(`     response   ${e}`);
  if (!played) for (const e of r.tail ?? []) console.log(`     tail       ${e}`);
  await Promise.race([ctx.close(), new Promise((res) => setTimeout(res, 20000))]);
}
await b.close();
const clean = rows.filter((r) => r.played && !r.pageErrors.length && !r.consoleErrors.length && !r.bad.length && !r.harnessErr && !r.crashed && !r.note).length;
console.log(`\n${clean}/${rows.length} modes clean on ${PROFILE}. wrote ${jsonl}`);
