// lane/env-venice (2026-12-05): the Venice hub's pictures, before / after, on the esbuild static page (scripts/probes/hoops-gap/build.mjs
// with ENTRY=../physics-arena/entry.mjs: the real hub through runMode, no Next). Read-only: writes JPGs and a JSONL, nothing else.
//
//   node scripts/probes/hoops-gap/build.mjs <site> ev        (ENTRY=../physics-arena/entry.mjs; under the cpu slots)
//   PORT=3949 /home/user/wt/gate-run.sh 900 node scripts/probes/env-venice/shots.mjs <site> <outDir> <runTag> [views] [profiles]
//     views     gate,run,pier,story,court   (default all; see VIEWS)
//     profiles  desktop,phone,sideways      (desktop 1280×720 DPR 1; phone 390×844 DPR 3 touch; sideways 844×390 DPR 3 touch)
//   env: FEEL=<json> (feel-panel overrides for the whole run), AT_MS (default 6000: how long after the scenery settles the shot is
//        taken, on the page's own clock), WALK_MS (a stick held up before the shot, 0 = none)
//
// Per view and profile it writes <outDir>/<runTag>-<view>-<profile>-live.jpg (the frame as the game drew it). When the page carries
// this lane's hook (window.__FEL_ART_VENICE__) it then FREEZES the loop and renders the SAME frame three times — the art on, off, on
// again — as -on.jpg / -off.jpg / -on2.jpg, and records, per render, the draws and active meshes and the pixel difference of on2
// against on (0 = the switch puts back exactly what it took away). Off is today's hub: every Art · Venice knob at 0.
// The seed is fixed (Math.random), so two builds shoot the same moment of the same walk.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(path.join(HERE, '../../../package.json'));
const { chromium } = require('playwright-core');
const [site, out, run = 'r1', viewArg = '', profArg = 'desktop,phone'] = process.argv.slice(2);
if (!site || !out) { console.error('usage: shots.mjs <site> <outDir> <runTag> [views] [profiles]'); process.exit(2); }
fs.mkdirSync(out, { recursive: true });
const PORT = process.env.PORT ?? '3949', TAG = process.env.TAG ?? 'ev';
const AT_MS = Number(process.env.AT_MS ?? 6000), WALK_MS = Number(process.env.WALK_MS ?? 0);
const FEEL = process.env.FEEL ?? '';

/** The player's usual views: where the hub puts you (the query) and what you look at from there. */
const VIEWS = {
  gate: '',                        // the cold start at the court gate, looking over the four courts
  run: 'spot=court.run',           // back from a game beside Court 2, looking across the run
  court: 'spot=court.arc',         // beside Court 4, the shootaround in front of the camera
  pier: 'spot=pier.end',           // back from the coast at the boat: the jetty, the sea and the sun
  story: 'spot=story.gate',        // back from the story at the gate on the east sand, looking at it
};
const PROFILES = {
  desktop: { viewport: { width: 1024, height: 576 }, deviceScaleFactor: 1 },   // the desktop tier (forced by ?tier=desktop): 1280×720 took 10 min a view on SwiftShader
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
  sideways: { viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
};
const views = (viewArg || Object.keys(VIEWS).join(',')).split(',').filter(Boolean);

const srv = spawn(process.execPath, [path.join(HERE, '../hoops-gap/serve.mjs'), site, PORT], { stdio: 'ignore' });
const stop = () => { try { srv.kill(); } catch { /* gone */ } };
process.on('exit', stop); process.on('SIGTERM', () => { stop(); process.exit(143); });
await new Promise((r) => setTimeout(r, 800));

const exe = ['/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', '/opt/pw-browsers/chromium/chrome-linux64/chrome'].find((p) => fs.existsSync(p));
const browser = await chromium.launch({ executablePath: exe, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'] });
const SEED = `{ let t = 7 >>> 0; Math.random = () => { t += 0x6D2B79F5; let r = Math.imul(t ^ (t >>> 15), 1 | t); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; }; }`;

for (const view of views) for (const prof of profArg.split(',')) {
  const T0 = Date.now(); const say = (m) => console.log(`[${view} ${prof} ${((Date.now() - T0) / 1000).toFixed(0)}s] ${m}`);
  const phone = prof !== 'desktop';
  const ctx = await browser.newContext(PROFILES[prof]);
  await ctx.addInitScript({ content: SEED });
  const page = await ctx.newPage();
  const errs = [], lines = [];
  page.on('pageerror', (e) => errs.push(String(e.message).slice(0, 200)));
  page.on('console', (m) => { const t = m.text(); if (/\[VENICE|\[FEL-(TIER|ART)/.test(t) && lines.length < 40) lines.push(t.slice(0, 200)); });
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const rec = { run, view, prof, errs, lines };
  try {
    const q = [`mode=venice_hub`, `tier=${phone ? 'mobile' : 'desktop'}`, 'perf=off', VIEWS[view], FEEL ? `feel=${encodeURIComponent(FEEL)}` : ''].filter(Boolean).join('&');
    await page.goto(`http://127.0.0.1:${PORT}/${TAG}.html?${q}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
    await page.waitForFunction(() => window.__phase === 'playing' || window.__err, null, { timeout: 300000, polling: 250 });
    const err = await ev(() => window.__err || null);
    if (err) throw new Error(err);
    rec.loadS = (Date.now() - T0) / 1000;
    // the deferred scenery and the life land after the first frames: wait for the mesh count to settle
    for (let i = 0, last = -1, st = 0; i < 200 && st < 10; i++) { const n = await ev(() => window.__FEL_DEV__.scene.meshes.length); st = n === last ? st + 1 : 0; last = n; await new Promise((r) => setTimeout(r, 500)); }
    if (WALK_MS > 0) {
      await ev(() => window.__bus?.emit({ t: 'stick', side: 'L', x: 0, y: -1 }));
      await new Promise((r) => setTimeout(r, WALK_MS));
      await ev(() => window.__bus?.emit({ t: 'stick', side: 'L', x: 0, y: 0 }));
    }
    await new Promise((r) => setTimeout(r, AT_MS));
    const shoot = async (name) => { const f = path.join(out, `${run}-${view}-${prof}-${name}.jpg`); await page.screenshot({ path: f, type: 'jpeg', quality: 86, timeout: 240000 }); return path.basename(f); };
    rec.live = await shoot('live');
    // freeze, then render by hand: every still below is the same frame
    // the clocks stopped too: a hand-rendered frame re-uses the engine's last delta (the sea, the gulls and the walkers would move a
    // step a render) and the scene's animations run on wall time
    await ev(() => { const s = window.__FEL_DEV__.scene, e = s.getEngine(); e.stopRenderLoop(); e._deltaTime = 0; s.animationsEnabled = false; s.render(); });
    const frame = () => ev(() => {
      const s = window.__FEL_DEV__.scene, e = s.getEngine(), gl = e._gl;
      let ready = false; for (let i = 0; i < 40 && !ready; i++) { s.render(); ready = s.isReady(true); }
      s.render();
      const w = e.getRenderWidth(), h = e.getRenderHeight(), px = new Uint8Array(w * h * 4);
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
      let sum = 0; for (let i = 0; i < px.length; i += 97) sum = (sum * 31 + px[i]) >>> 0;
      window.__lastPx = px;
      return { ready, draws: e._drawCalls?.current ?? null, active: s.getActiveMeshes().length, meshes: s.meshes.length, textures: s.textures.length, hash: sum };
    });
    const hook = await ev(() => !!window.__FEL_ART_VENICE__);
    rec.hook = hook;
    if (hook) {
      rec.state = await ev(() => window.__FEL_ART_VENICE__.state());
      await frame();   // a warm-up render: anything still compiling settles before the first kept frame
      rec.on = await frame(); await ev(() => { window.__pxOn = window.__lastPx; }); rec.onJpg = await shoot('on');
      await ev(() => window.__FEL_ART_VENICE__.setAll(false));
      rec.off = await frame(); rec.offJpg = await shoot('off');
      await ev(() => window.__FEL_ART_VENICE__.setAll(true));
      rec.on2 = await frame(); rec.on2Jpg = await shoot('on2');
      rec.on2VsOn = await ev(() => { const a = window.__pxOn, b = window.__lastPx; if (!a || !b || a.length !== b.length) return null; let n = 0, mx = 0; for (let i = 0; i < a.length; i++) { const d = Math.abs(a[i] - b[i]); if (d) { n++; if (d > mx) mx = d; } } return { differing: n, maxDiff: mx }; });
    } else {
      rec.frozen = await frame(); rec.frozenJpg = await shoot('frozen');
    }
    say(`load ${rec.loadS.toFixed(0)} s ${hook ? `on ${JSON.stringify(rec.on)} off ${JSON.stringify(rec.off)} on2 vs on ${JSON.stringify(rec.on2VsOn)}` : JSON.stringify(rec.frozen)} ${errs.length ? 'ERR ' + errs.slice(0, 2).join(' | ') : ''}`);
  } catch (e) {
    rec.failed = String(e.message).slice(0, 200);
    say(`FAILED ${rec.failed} ${errs.slice(0, 2).join(' | ')}`);
  }
  fs.appendFileSync(path.join(out, `${run}.jsonl`), JSON.stringify(rec) + '\n');
  await ctx.close();
}
await browser.close();
stop();
