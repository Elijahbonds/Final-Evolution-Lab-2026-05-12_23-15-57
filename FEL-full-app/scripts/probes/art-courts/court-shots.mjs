// art-courts — the court pictures, the rim's visibility and the crowd strip for art plan phase 5 (lane/art-courts, 2026-12-04;
// docs/PLAN-ART-10PHASE.md "Phase 5 — Courts in-engine"). Read-only: no feel value, no knob, nothing written but JPGs and a JSON.
//
// It drives the hoops-gap rig (scripts/probes/hoops-gap/build.mjs's DEV bundle of the real mode through runMode, served by
// hoops-gap/serve.mjs), on the art-plan profiles (art-shots.mjs: desktop 1280×720 DPR 1; phone 390×844 DPR 3, touch + mobile).
//
//   node scripts/probes/hoops-gap/build.mjs <site> art --dev
//   PORT=3767 /home/user/wt/gate-run.sh 1700 node scripts/probes/art-courts/court-shots.mjs <site> <outDir> <mode> [desktop,phone]
//   env: QS=<extra query> (e.g. 'feel={"art.glassBackboard":0}'), PLAY_MS (default 12000), STRIP=1 (the crowd strip), TAG=<file tag>
//
// Per profile it writes:
//   <mode>-<profile>-<tag>-court.jpg     the game's own camera, PLAY_MS into play, the loop stopped
//   <mode>-<profile>-<tag>-hoop.jpg      the same frame from a camera parked 5.5 m in front of the rim, 0.6 m under it
//   and, when the page has the lane's hook (window.__FEL_ART_COURTS__), the SAME frozen frame with every art-courts effect
//   switched off at runtime: <...>-off-court.jpg / -off-hoop.jpg (the same-frame A/B: nothing else moved between the renders).
//   <mode>-<profile>-<tag>-strip-<i>.jpg (STRIP=1) the crowd reacting to a staged dunk, six stills 0.25 s apart.
//   <mode>-<tag>-shots.json: counts, the rim metric per render, what the hook reported.
//
// THE RIM METRIC (the owner's rule: the rim must not read worse). The rim's centre is the procedural `rim` mesh the scan is fitted
// to (dressHoop). 32 points round the ring (r 0.23 m) are projected; for each, the most orange pixel within ±3 px vertically (max
// R − B: the rim's paint) is the rim sample, and the median of the pixels 5–9 px straight up is what is behind it. Reported: the mean
// colour distance (0–441, RGB) and the mean luma difference between the two, over the points on screen — the larger, the more the
// rim stands out. Measured on the same frozen frame on and off, so a change is the effect's alone.
// Control: --selftest checks the projection-free maths (the orange pick and the medians) on a synthetic buffer.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));

/** Pure: the rim metric over an RGBA buffer (`w`×`h`, rows top-down) at the projected points [{x, y}] (pixels, top-down). */
export function rimContrast(px, w, h, pts) {
  const at = (x, y) => { const o = (y * w + x) * 4; return [px[o], px[o + 1], px[o + 2]]; };
  const luma = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  let n = 0, dist = 0, dl = 0, orange = 0;
  for (const p of pts) {
    const x = Math.round(p.x), y = Math.round(p.y);
    if (x < 1 || x >= w - 1 || y < 12 || y >= h - 4) continue;
    let best = null, bo = -Infinity;
    for (let dy = -3; dy <= 3; dy++) { const c = at(x, y + dy); const o = c[0] - c[2]; if (o > bo) { bo = o; best = c; } }
    const up = []; for (let dy = 5; dy <= 9; dy++) up.push(at(x, y - dy));
    const med = [0, 1, 2].map((k) => up.map((c) => c[k]).sort((a, b) => a - b)[2]);
    dist += Math.hypot(best[0] - med[0], best[1] - med[1], best[2] - med[2]);
    dl += Math.abs(luma(best) - luma(med));
    orange += bo;
    n++;
  }
  return n ? { points: n, colourDist: +(dist / n).toFixed(1), lumaDiff: +(dl / n).toFixed(1), rimOrange: +(orange / n).toFixed(1) } : { points: 0, colourDist: null, lumaDiff: null, rimOrange: null };
}

if (process.argv[2] === '--selftest') {
  const w = 40, h = 40, px = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) { px[i * 4] = 100; px[i * 4 + 1] = 100; px[i * 4 + 2] = 100; px[i * 4 + 3] = 255; }
  for (let x = 0; x < w; x++) { const o = (20 * w + x) * 4; px[o] = 230; px[o + 1] = 90; px[o + 2] = 20; }   // an orange row at y 20
  const r = rimContrast(px, w, h, [{ x: 10, y: 21 }, { x: 20, y: 19 }]);
  const flat = rimContrast(px, w, h, [{ x: 10, y: 33 }]);
  const ok = r.points === 2 && Math.abs(r.colourDist - Math.hypot(130, 10, 80)) < 0.2 && flat.colourDist === 0;
  console.log(ok ? 'SELFTEST PASS (3 checks)' : `SELFTEST FAIL ${JSON.stringify({ r, flat })}`);
  process.exit(ok ? 0 : 1);
}

const [site, out, MODE = 'onevone', profArg = 'desktop,phone'] = process.argv.slice(2);
if (!site || !out) { console.error('usage: court-shots.mjs <siteDir> <outDir> [mode] [desktop,phone]'); process.exit(2); }
fs.mkdirSync(out, { recursive: true });
const PORT = process.env.PORT ?? '3767';
const TAG = process.env.TAG ?? 'on';
const { chromium } = await import('playwright-core');
const exe = process.env.CHROMIUM_EXE ?? (() => { const r = '/opt/pw-browsers'; const d = fs.readdirSync(r).filter((x) => /^chromium-\d+$/.test(x)).sort().pop(); return `${r}/${d}/chrome-linux64/chrome`; })();

const srv = spawn(process.execPath, [path.join(HERE, '../hoops-gap/serve.mjs'), site, PORT], { stdio: 'ignore' });
const stop = () => { try { srv.kill(); } catch { /* gone */ } };
process.on('exit', stop); process.on('SIGTERM', () => { stop(); process.exit(143); });
await new Promise((r) => setTimeout(r, 800));

const PROFILES = {
  desktop: { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 },
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
};
const browser = await chromium.launch({ executablePath: exe, headless: true, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--autoplay-policy=no-user-gesture-required'] });
const report = { mode: MODE, tag: TAG, qs: process.env.QS ?? '', at: new Date().toISOString(), profiles: {} };
for (const prof of profArg.split(',')) {
  const T0 = Date.now(); const say = (m) => console.log(`[${MODE} ${prof} ${((Date.now() - T0) / 1000).toFixed(0)}s] ${m}`);
  const ctx = await browser.newContext(PROFILES[prof]);
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
  const lines = []; page.on('console', (m) => { const t = m.text(); if (/^\[FEL-(TIER|ART|PROBE|MIRROR)/.test(t) && lines.length < 60) lines.push(t.slice(0, 220)); });
  await page.goto(`http://127.0.0.1:${PORT}/art.html?mode=${MODE}&tier=pro&perf=off${process.env.QS ? '&' + encodeURI(process.env.QS) : ''}`, { waitUntil: 'domcontentloaded', timeout: 240000 });
  const ev = (fn, arg) => page.evaluate(fn, arg);
  let ok = false;
  for (let i = 0; i < 700; i++) { const ph = await ev(() => [window.__phase, window.__err, !!window.__FEL_DEV__?.scene]).catch(() => null); if (ph?.[1]) { say('error ' + ph[1]); break; } if (ph && (ph[0] === 'ready' || ph[0] === 'playing') && ph[2]) { ok = true; break; } await new Promise((r) => setTimeout(r, 500)); }
  if (!ok) { say('never ready'); report.profiles[prof] = { error: 'never ready', errs, lines }; await ctx.close(); continue; }
  for (let i = 0, last = -1, st = 0; i < 120 && st < 8; i++) { const n = await ev(() => window.__FEL_DEV__.scene.meshes.length); st = n === last ? st + 1 : 0; last = n; await new Promise((r) => setTimeout(r, 500)); }
  say('ready; START');
  for (let i = 0; i < 10; i++) { const ph = await ev(() => window.__phase); if (ph === 'playing') break; await ev(() => { window.__bus?.emit({ t: 'button', btn: 'START', pressed: true }); window.__bus?.emit({ t: 'button', btn: 'START', pressed: false }); }); await new Promise((r) => setTimeout(r, 1500)); }
  await new Promise((r) => setTimeout(r, Number(process.env.PLAY_MS ?? 12000)));
  const shots = {};
  const shoot = async (name) => { const f = path.join(out, `${MODE}-${prof}-${name}.jpg`); await page.screenshot({ path: f, type: 'jpeg', quality: 88, timeout: 240000 }); shots[name] = path.basename(f); say('shot ' + name); };
  // the strip first, while the game still runs: a staged dunk reaction (the hook's react), six stills 0.25 s of wall time apart
  if (process.env.STRIP === '1') {
    const fired = await ev(() => window.__FEL_ART_COURTS__?.react?.('dunk') ?? null).catch((e) => String(e));
    say('strip react ' + JSON.stringify(fired));
    for (let i = 0; i < 6; i++) { await shoot(`${TAG}-strip-${i}`); await new Promise((r) => setTimeout(r, 250)); }
  }
  // freeze: the loop stops, each still is rendered by hand
  await ev(() => { const s = window.__FEL_DEV__.scene; s.getEngine().stopRenderLoop(); s.render(); s.render(); });
  // the rim metric on the frame as it is now, read straight after a render
  const measure = () => ev(() => {
    const s = window.__FEL_DEV__.scene, e = s.getEngine(), gl = e._gl; const cam = s.activeCamera;
    // a switch flipped since the last render compiles new shaders: render until every material is ready (a mesh whose effect is not
    // ready is skipped for that frame), then once more
    let ready = false; for (let i = 0; i < 30 && !ready; i++) { s.render(); ready = s.isReady(true); }
    s.render();
    const w = e.getRenderWidth(), h = e.getRenderHeight();
    const px = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
    // flip to top-down rows
    const row = w * 4, flip = new Uint8Array(px.length); for (let y = 0; y < h; y++) flip.set(px.subarray((h - 1 - y) * row, (h - y) * row), y * row);
    const hoopOf = (m) => { for (let n = m.parent; n; n = n.parent) if (/^prop_hoop_/.test(n.name)) return n; return null; };
    const rims = s.meshes.filter((m) => m.name === 'rim' && hoopOf(m));
    const V = cam.position.constructor; const vp = cam.viewport.toGlobal(w, h);
    const pts = [];
    for (const r of rims) {
      const c = r.getAbsolutePosition();
      for (let i = 0; i < 32; i++) { const a = (i / 32) * Math.PI * 2; const p = new V(c.x + Math.cos(a) * 0.23, c.y, c.z + Math.sin(a) * 0.23);
        const q = V.Project(p, r.getWorldMatrix().constructor.Identity(), s.getTransformMatrix(), vp);
        if (q.z > 0 && q.z < 1) pts.push({ x: q.x, y: q.y }); }
    }
    return { w, h, px: Array.from(flip), pts, ready, draws: e._drawCalls?.current ?? null, active: s.getActiveMeshes().length };
  });
  const rimOf = (m) => ({ ...rimContrast(m.px, m.w, m.h, m.pts), ready: m.ready, draws: m.draws, activeMeshes: m.active });
  const hook = await ev(() => !!window.__FEL_ART_COURTS__);
  const state = hook ? await ev(() => window.__FEL_ART_COURTS__.state()) : null;
  say('hook ' + JSON.stringify(state));
  const m1 = await measure(); report.profiles[prof] = { rimOn: rimOf(m1) };
  await shoot(`${TAG}-court`);
  let rimOff = null;
  if (hook) {
    await ev(() => window.__FEL_ART_COURTS__.setAll(false));
    rimOff = rimOf(await measure());
    await shoot(`${TAG}-off-court`);
    await ev(() => window.__FEL_ART_COURTS__.setAll(true));
    const back = rimOf(await measure());
    report.profiles[prof].rimOnAgain = back;
    // GLASS_ALPHAS=0.3,0.45: the same frame with the pane denser (desktop), then back to the shipped value
    if (process.env.GLASS_ALPHAS) {
      report.profiles[prof].rimGlassAlpha = {};
      for (const a of process.env.GLASS_ALPHAS.split(',').map(Number)) {
        await ev((x) => window.__FEL_ART_COURTS__.glassAlpha?.(x), a);
        report.profiles[prof].rimGlassAlpha[a] = rimOf(await measure());
      }
      await ev(() => window.__FEL_ART_COURTS__.glassAlpha?.(0.16));
    }
    // each part off alone (the rest on): which part moves the rim
    report.profiles[prof].rimEachOff = {};
    for (const part of state?.parts ?? []) {
      await ev((p) => window.__FEL_ART_COURTS__.set(p, false), part);
      report.profiles[prof].rimEachOff[part] = rimOf(await measure());
      await ev((p) => window.__FEL_ART_COURTS__.set(p, true), part);
    }
  }
  // the hoop close-up: park the camera 5.5 m in front of the first rim, 0.6 m under it, looking at it
  const parked = await ev(() => {
    const s = window.__FEL_DEV__.scene; const cam = s.activeCamera; const V = cam.position.constructor;
    const hoopOf = (m) => { for (let n = m.parent; n; n = n.parent) if (/^prop_hoop_/.test(n.name)) return n; return null; };
    // the rim nearest the play camera's look (a court with two hoops: the one in play)
    const cands = s.meshes.filter((m) => m.name === 'rim' && hoopOf(m)?.isEnabled());
    if (!cands.length) return null;
    const camT = cam.getTarget ? cam.getTarget() : cam.position;
    cands.sort((a, b) => V.Distance(a.getAbsolutePosition(), camT) - V.Distance(b.getAbsolutePosition(), camT));
    const rim = cands[0];
    const c = rim.getAbsolutePosition(); const hoop = hoopOf(rim); hoop.computeWorldMatrix(true);
    const fw = V.TransformNormal(new V(0, 0, 1), hoop.getWorldMatrix()).normalize();
    const pos = new V(c.x + fw.x * 5.5, c.y - 0.6, c.z + fw.z * 5.5);
    if (window.__ART_OBS) s.onBeforeRenderObservable.remove(window.__ART_OBS);
    window.__ART_OBS = s.onBeforeRenderObservable.add(() => { if (cam.getClassName() === 'ArcRotateCamera') { cam.setTarget(c); cam.setPosition(pos); } else { cam.position.copyFrom(pos); cam.setTarget?.(c); } });
    for (let i = 0; i < 3; i++) s.render();
    return { rim: [c.x, c.y, c.z].map((x) => +x.toFixed(2)), front: [fw.x, fw.z].map((x) => +x.toFixed(2)) };
  });
  say('hoop ' + JSON.stringify(parked));
  if (parked) {
    report.profiles[prof].hoopRimOn = rimOf(await measure());
    await shoot(`${TAG}-hoop`);
    if (hook) {
      await ev(() => window.__FEL_ART_COURTS__.setAll(false));
      report.profiles[prof].hoopRimOff = rimOf(await measure());
      await shoot(`${TAG}-off-hoop`);
      await ev(() => window.__FEL_ART_COURTS__.setAll(true));
    }
  }
  Object.assign(report.profiles[prof], { rimOff, hook: state, parked, lines, shots, errs: errs.slice(0, 5), wallS: Math.round((Date.now() - T0) / 1000) });
  say('rim ' + JSON.stringify({ on: report.profiles[prof].rimOn, off: rimOff, hoopOn: report.profiles[prof].hoopRimOn, hoopOff: report.profiles[prof].hoopRimOff }));
  await ctx.close();
}
await browser.close(); stop();
fs.writeFileSync(path.join(out, `${MODE}-${TAG}-shots.json`), JSON.stringify(report, null, 1));
console.log('wrote', path.join(out, `${MODE}-${TAG}-shots.json`));
