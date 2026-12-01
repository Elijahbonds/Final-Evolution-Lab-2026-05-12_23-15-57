// VENICE ARRIVAL (lane/venice-arrival, 2026-12-01): does the camera find the player when the hub loads?
//
// The owner: arriving at Venice "loses the player on arrival" — still on the live site. This rig bundles the REAL hub
// (../venice-hub/hub-entry.ts: MODES.venice_hub through runMode → ModeHarness, no React) and, for each way of arriving, samples
// EVERY rendered frame from the first one: the phase, the player's position, the camera's position and target, and whether the
// player is on screen by FrameGuard's own test (the projected chest point inside the frame, in front of the lens). It also keeps
// FrameGuard's [FEL-FRAME] lines and the camera's venue box (the shell meshes CameraDirector.deriveBounds reads).
//
//   /home/user/wt/gate-run.sh 1500 npx tsx scripts/probes/venice-arrival/arrive.mts
//   CASES=cold,court.ones,...   REPS=5   OUT=<dir>   PORT=3997   THROTTLE=4   NET=slow4g|none   HIDE=1 (the tab hidden during the load)
//   FEEL='{"venue.x":1}' (feel-panel overrides for every case)
import { chromium, type BrowserContextOptions } from 'playwright-core';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromiumExe } from '../_chromium.mts';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const APP = path.resolve(HERE, '../../..');
const OUT = process.env.OUT ?? '/tmp/venice-arrival';
const PORT = Number(process.env.PORT ?? 3997);
const REPS = Math.max(1, Number(process.env.REPS ?? 1));
const THROTTLE = Number(process.env.THROTTLE ?? 4);
const NET = process.env.NET ?? 'none';
const HIDE = process.env.HIDE === '1';
const SAMPLE_SEC = Number(process.env.SAMPLE_SEC ?? 8);
const FEEL = process.env.FEEL ?? '';
const SITE = path.join(OUT, 'site');
fs.mkdirSync(SITE, { recursive: true });
const esbuild = createRequire(path.join(APP, 'package.json'))('esbuild');
await esbuild.build({
  absWorkingDir: APP, entryPoints: [path.join(HERE, '../venice-hub/hub-entry.ts')], bundle: true, minify: true, format: 'iife', platform: 'browser', target: 'es2020',
  tsconfig: path.join(APP, 'tsconfig.json'), define: { 'process.env.NODE_ENV': '"production"' },
  banner: { js: 'window.process=window.process||{env:{NODE_ENV:"production"}};' },
  loader: { '.glb': 'dataurl', '.png': 'dataurl', '.jpg': 'dataurl', '.wasm': 'dataurl' }, logLevel: 'error', outfile: path.join(SITE, 'hub.js'),
});
fs.writeFileSync(path.join(SITE, 'hub.html'), `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0;height:100%;overflow:hidden;background:#000}canvas{width:100%;height:100%;display:block}#card{display:none;position:fixed;left:16px;right:16px;top:16px;padding:12px;border-radius:16px;background:rgba(0,0,0,.75);color:#fff;font:600 16px system-ui}#card .btn{margin-top:8px;padding:12px;border-radius:12px;background:#facc15;color:#000;text-align:center;font-weight:800}</style></head><body><canvas id="c"></canvas><div id="card"></div><script src="hub.js"></script></body></html>`);

const server = spawn(process.execPath, [path.join(APP, 'scripts/probes/hoops-gap/serve.mjs'), SITE, String(PORT)], { stdio: 'ignore' });
const stopServer = () => { try { server.kill(); } catch { /* gone */ } };
process.on('exit', stopServer);
const base = `http://127.0.0.1:${PORT}/hub.html`;
for (let i = 0; i < 40; i++) { try { if ((await fetch(base)).ok) break; } catch { /* not yet */ } await new Promise((r) => setTimeout(r, 250)); }

/** The in-page sampler: one row per rendered frame from the first one the harness draws. */
const SAMPLER = `(() => {
  const W = window; if (W.__arr) return; W.__arr = { rows: [], frameLines: [], t0: performance.now() };
  const shell = /^(venue_ground|venue_box|wall_|park_floor|piste|water|shore|mc_ring|mc_pit)/i;
  const hook = () => {
    const d = W.__FEL_DEV__; if (!d || !d.scene) { requestAnimationFrame(hook); return; }
    const s = d.scene;
    s.onAfterRenderObservable.add(() => {
      const cam = s.activeCamera; const h = d.hero(); const e = s.getEngine();
      const w = e.getRenderWidth(), ht = e.getRenderHeight();
      const row = { t: Math.round(performance.now() - W.__arr.t0), ph: W.__phase || '?' };
      if (cam) { row.cam = [cam.position.x, cam.position.y, cam.position.z].map((v) => +v.toFixed(2)); const tg = cam.getTarget ? cam.getTarget() : null; if (tg) row.tgt = [tg.x, tg.y, tg.z].map((v) => +v.toFixed(2)); }
      if (h) {
        const p = h.position; row.hero = [p.x, p.y, p.z].map((v) => +v.toFixed(2));
        const m = s.getTransformMatrix().m; const x = p.x, y = p.y + 1.2, z = p.z;
        const cx = x * m[0] + y * m[4] + z * m[8] + m[12], cy = x * m[1] + y * m[5] + z * m[9] + m[13], cz = x * m[2] + y * m[6] + z * m[10] + m[14], cw = x * m[3] + y * m[7] + z * m[11] + m[15];
        const px = (cx / cw * 0.5 + 0.5) * w, py = (1 - (cy / cw * 0.5 + 0.5)) * ht, pz = cz / cw;
        row.on = cw > 0 && px > -w * 0.05 && px < w * 1.05 && py > -ht * 0.05 && py < ht * 1.1 ? 1 : 0;
        row.px = [Math.round(px), Math.round(py)];
        if (cam) { row.dist = +Math.hypot(cam.position.x - p.x, cam.position.y - p.y - 1.2, cam.position.z - p.z).toFixed(2); row.flat = +Math.hypot(cam.position.x - p.x, cam.position.z - p.z).toFixed(2); }
      }
      row.view = [w, ht];
      if (!W.__arr.box && W.__phase === 'playing') {
        let a = Infinity, b = -Infinity, c = Infinity, dd = -Infinity, n = 0, names = [];
        for (const mm of s.meshes) { if (!mm.name || !shell.test(mm.name)) continue; const bb = mm.getBoundingInfo().boundingBox; a = Math.min(a, bb.minimumWorld.x); b = Math.max(b, bb.maximumWorld.x); c = Math.min(c, bb.minimumWorld.z); dd = Math.max(dd, bb.maximumWorld.z); n++; if (names.length < 12) names.push(mm.name); }
        W.__arr.box = { n, minX: +a.toFixed(1), maxX: +b.toFixed(1), minZ: +c.toFixed(1), maxZ: +dd.toFixed(1), names };
      }
      W.__arr.rows.push(row);
    });
  };
  hook();
  const oe = console.error.bind(console);
  console.error = (...a) => { const t = String(a[0] ?? ''); if (/FEL-FRAME/.test(t)) W.__arr.frameLines.push(Math.round(performance.now() - W.__arr.t0) + ' ' + t.slice(0, 400)); oe(...a); };
})()`;

type Row = { t: number; ph: string; cam?: number[]; tgt?: number[]; hero?: number[]; on?: number; px?: number[]; dist?: number; flat?: number; view?: number[] };
/** ACT=jump: JUMPS standing jumps (the jump button pressed and let go, nothing else held), 1.6 s apart, from 1 s after the first played frame. */
const ACT = process.env.ACT ?? 'none';
const JUMPS = Number(process.env.JUMPS ?? 3);
const ALL: Record<string, string> = {
  cold: '', 'court.ones': 'spot=court.ones', 'court.run': 'spot=court.run', 'court.flight': 'spot=court.flight', 'court.arc': 'spot=court.arc',
  'pier.end': 'spot=pier.end', 'story.gate': 'spot=story.gate',
};
const VIEWS: Record<string, BrowserContextOptions> = {
  upright: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
  sideways: { viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
  desktop: { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 },
};
const cases = (process.env.CASES ?? Object.keys(ALL).join(',')).split(',').filter(Boolean);
const views = (process.env.VIEWS ?? 'upright').split(',').filter(Boolean);
const browser = await chromium.launch({ executablePath: chromiumExe(), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const result: Record<string, unknown> = {};
const tag = process.env.TAG ?? 'run';
try {
  for (let rep = 1; rep <= REPS; rep++) for (const view of views) for (const c of cases) {
    const name = `${view}:${c}#${rep}`;
    const ctx = await browser.newContext(VIEWS[view]);
    const watchdog = setTimeout(() => { console.log(`${name}: watchdog`); void ctx.close().catch(() => {}); }, 300000);
    try {
      const page = await ctx.newPage();
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
      const cdp = await ctx.newCDPSession(page);
      if (THROTTLE > 1 && view !== 'desktop') await cdp.send('Emulation.setCPUThrottlingRate', { rate: THROTTLE });
      if (NET === 'slow4g') { await cdp.send('Network.enable'); await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 1.6 * 1024 * 1024 / 8, uploadThroughput: 750 * 1024 / 8 }); }
      // HIDE: the tab is hidden from the start of the load and shown again HIDE_MS later (a phone switched away while it loads)
      if (HIDE) await page.addInitScript(`(() => { let hidden = true; Object.defineProperty(document, 'visibilityState', { get: () => hidden ? 'hidden' : 'visible', configurable: true }); Object.defineProperty(document, 'hidden', { get: () => hidden, configurable: true });
        window.__show = () => { hidden = false; document.dispatchEvent(new Event('visibilitychange')); }; })()`);
      // ACT=hide: the tab is hidden for 3 s once the hub is playing (a phone switched to another app), then shown again
      if (ACT === 'hide') await page.addInitScript(`(() => { let hidden = false; Object.defineProperty(document, 'visibilityState', { get: () => hidden ? 'hidden' : 'visible', configurable: true }); Object.defineProperty(document, 'hidden', { get: () => hidden, configurable: true });
        window.__setHidden = (b) => { hidden = b; document.dispatchEvent(new Event('visibilitychange')); }; })()`);
      await page.addInitScript(SAMPLER);
      const q = [ALL[c], FEEL ? `feel=${encodeURIComponent(FEEL)}` : ''].filter(Boolean).join('&');
      const t0 = Date.now();
      await page.goto(`${base}${q ? `?${q}` : ''}`, { waitUntil: 'commit', timeout: 180000 });
      if (HIDE) { await page.waitForTimeout(Number(process.env.HIDE_MS ?? 20000)); await page.evaluate('window.__show()'); }
      await page.waitForFunction(() => { const w = window as unknown as { __ttfp?: number; __err?: string; __phase?: string }; return !!w.__ttfp || !!w.__err || w.__phase === 'paused'; }, null, { timeout: 240000 });
      const loadSec = (Date.now() - t0) / 1000;
      const shots: string[] = [];
      if (ACT === 'jump') {
        await page.waitForTimeout(1000);
        for (let j = 0; j < JUMPS; j++) {
          await page.evaluate(() => { const b = (window as unknown as { __bus: { emit(e: unknown): void } }).__bus; b.emit({ t: 'button', btn: 'A', pressed: true }); setTimeout(() => b.emit({ t: 'button', btn: 'A', pressed: false }), 120); });
          await page.waitForTimeout(400);
          if (rep === 1 && j === 0) { const f = path.join(OUT, `${tag}-${view}-${c}-jump.jpg`); await page.screenshot({ path: f, type: 'jpeg', quality: 70, timeout: 120000 }).catch(() => {}); shots.push(f); }
          await page.waitForTimeout(1200);
        }
      }
      if (ACT === 'hide') {
        await page.waitForTimeout(1000);
        await page.evaluate('window.__setHidden(true)');
        await page.waitForTimeout(3000);
        await page.evaluate('window.__setHidden(false)');
        await page.waitForTimeout(3000);
        const phaseAfter = await page.evaluate(() => (window as unknown as { __phase?: string }).__phase);
        // a tap's worth of stick (what a touch player can still do with no touch deck on screen is nothing; a stick is what the deck sends)
        await page.evaluate(() => (window as unknown as { __bus: { emit(e: unknown): void } }).__bus.emit({ t: 'stick', side: 'L', x: 0, y: 1 }));
        await page.waitForTimeout(2000);
        const phaseAfterStick = await page.evaluate(() => (window as unknown as { __phase?: string }).__phase);
        // the page's pause screen (app/play/venice/stage.tsx, PausedLayer): its tap emits a START press
        await page.evaluate(() => (window as unknown as { __bus: { emit(e: unknown): void } }).__bus.emit({ t: 'button', btn: 'START', pressed: true }));
        await page.waitForTimeout(1500);
        const phaseAfterTap = await page.evaluate(() => (window as unknown as { __phase?: string }).__phase);
        console.log(`${name} hide: phase after showing again ${phaseAfter}; after a stick push ${phaseAfterStick}; after the pause screen's tap ${phaseAfterTap}`);
        if (rep === 1) { const f = path.join(OUT, `${tag}-${view}-${c}-after-hide.jpg`); await page.screenshot({ path: f, type: 'jpeg', quality: 70, timeout: 120000 }).catch(() => {}); shots.push(f); }
      }
      for (const at of ACT === 'jump' || ACT === 'hide' ? [] : [0.5, 2, 5]) {
        await page.waitForFunction((s) => { const a = (window as unknown as { __arr: { rows: Row[] } }).__arr; const r = a.rows; const i = r.findIndex((x) => x.ph === 'playing'); return i >= 0 && r[r.length - 1].t - r[i].t >= s * 1000; }, at, { timeout: 120000 }).catch(() => {});
        if (rep === 1) { const f = path.join(OUT, `${tag}-${view}-${c}-${at}s.jpg`); await page.screenshot({ path: f, type: 'jpeg', quality: 70, timeout: 120000 }).catch(() => {}); shots.push(f); }
      }
      await page.waitForFunction((s) => { const r = (window as unknown as { __arr: { rows: Row[] } }).__arr.rows; const i = r.findIndex((x) => x.ph === 'playing'); return i >= 0 && r[r.length - 1].t - r[i].t >= s * 1000; }, SAMPLE_SEC, { timeout: 180000 }).catch(() => {});
      const a = await page.evaluate(() => (window as unknown as { __arr: { rows: Row[]; frameLines: string[]; box: unknown } }).__arr);
      const ph = await page.evaluate(() => (window as unknown as { __phase?: string }).__phase);
      const play = a.rows.filter((r) => r.ph === 'playing');
      const off = play.filter((r) => r.on === 0);
      const first = play[0], last = play[play.length - 1];
      const row = {
        loadSec, phaseNow: ph, frames: a.rows.length, playFrames: play.length, offFrames: off.length,
        firstOffAtMs: off[0] ? off[0].t - (first?.t ?? 0) : null, longestOffRunMs: longestRun(play),
        first: first && { hero: first.hero, cam: first.cam, tgt: first.tgt, px: first.px, dist: first.dist, view: first.view },
        last: last && { hero: last.hero, cam: last.cam, tgt: last.tgt, px: last.px, dist: last.dist, view: last.view },
        preplayLast: a.rows.filter((r) => r.ph !== 'playing').slice(-1)[0] ?? null,
        maxDist: Math.max(0, ...play.map((r) => r.dist ?? 0)), minDist: Math.min(99, ...play.map((r) => r.dist ?? 99)), minFlat: Math.min(99, ...play.map((r) => r.flat ?? 99)),
        under1m: play.filter((r) => (r.dist ?? 99) < 1).length, maxHeroY: Math.max(0, ...play.map((r) => r.hero?.[1] ?? 0)), box: a.box, frameGuard: a.frameLines, errors: errors.slice(0, 4), shots,
      };
      result[name] = row;
      fs.writeFileSync(path.join(OUT, `${tag}-${view}-${c}-${rep}-rows.json`), JSON.stringify(a.rows));
      console.log(name, JSON.stringify({ loadSec: row.loadSec, phase: row.phaseNow, play: row.playFrames, off: row.offFrames, longestOffMs: row.longestOffRunMs, maxDist: row.maxDist, minDist: row.minDist, minFlat: row.minFlat, under1m: row.under1m, maxHeroY: row.maxHeroY, fg: row.frameGuard.length, first: row.first, last: row.last }));
    } catch (e) { result[name] = { error: String((e as Error).message ?? e).slice(0, 300) }; console.log(`${name} FAILED ${(result[name] as { error: string }).error}`); }
    clearTimeout(watchdog);
    await ctx.close().catch(() => {});
    fs.writeFileSync(path.join(OUT, `${tag}.json`), JSON.stringify(result, null, 1));
  }
} finally {
  await browser.close();
  stopServer();
  fs.rmSync(SITE, { recursive: true, force: true });
}
function longestRun(rows: Row[]): number {
  let best = 0, start: number | null = null;
  for (const r of rows) { if (r.on === 0) { if (start === null) start = r.t; best = Math.max(best, r.t - start); } else start = null; }
  return best;
}
