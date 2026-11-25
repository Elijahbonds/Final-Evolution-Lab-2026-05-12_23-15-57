// SANCTUARY phone rig (lane/sanctuary, 2026-11-25). Bundles ./garden-entry.ts with esbuild (production; never next dev / build), serves
// it with the hoops-gap static server on this lane's port (3967), and runs it as a PHONE (390×844, DPR 3, touch), the page's JS
// throttled 4× over CDP from navigation through the load (a 3–4-year-old phone against this box), real clock:
//   * time until you can move: navigation → the first frame drawn while 'playing' (the garden starts itself at 'ready');
//   * frame time p50 / p95 / worst over a 20 s scripted walk (throttle back to 1×, as the Coast and Venice rigs measure), the worst
//     draw calls and active meshes;
//   * THE CONTROL: tennis (MODES.tennis, a shipped mode on the same harness), the same number of runs, in the same browser,
//     interleaved with the garden's runs;
//   * SHOTS=1: one more garden run with ?perf=off (the perf guard drops sharpness on SwiftShader; a phone that keeps up does not) for
//     the pictures — arrival, a fruit picked, a pet, a feed, play, the plaza, the pond — and the bodies sheet (before: today's
//     placeholder; after: the garden's), desktop size.
// Run under the shared browser gate:  /home/user/wt/gate-run.sh 1700 npx tsx scripts/probes/sanctuary/garden-rig.mts   (OUT=<dir> RUNS=3)
// SwiftShader rasterises on the CPU and overstates a phone's load: the numbers are the rig's; the comparison with the control is the
// point; the owner's phone is the judge.
import { chromium, type Browser, type Page } from 'playwright-core';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromiumExe } from '../_chromium.mts';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const APP = path.resolve(HERE, '../../..');
const OUT = process.env.OUT ?? '/tmp/sanctuary-rig';
const PORT = Number(process.env.PORT ?? 3967);
const N = Number(process.env.RUNS ?? 3);
const SITE = path.join(OUT, 'site');
fs.mkdirSync(SITE, { recursive: true });
const esbuild = createRequire(path.join(APP, 'package.json'))('esbuild');
await esbuild.build({
  absWorkingDir: APP, entryPoints: [path.join(HERE, 'garden-entry.ts')], bundle: true, minify: true, format: 'iife', platform: 'browser', target: 'es2020',
  tsconfig: path.join(APP, 'tsconfig.json'), define: { 'process.env.NODE_ENV': '"production"' },
  banner: { js: 'window.process=window.process||{env:{NODE_ENV:"production"}};' },
  loader: { '.glb': 'dataurl', '.png': 'dataurl', '.jpg': 'dataurl', '.wasm': 'dataurl' }, logLevel: 'error', outfile: path.join(SITE, 'garden.js'),
});
fs.writeFileSync(path.join(SITE, 'garden.html'), `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0;height:100%;overflow:hidden;background:#000}canvas{width:100%;height:100%;display:block}#card{display:none;position:fixed;left:16px;right:16px;top:68px;padding:12px;border-radius:16px;background:rgba(0,0,0,.8);color:#fff;font:600 16px system-ui}#card .tag{background:rgba(255,255,255,.12);border-radius:999px;padding:0 8px;font-size:14px}#card .bar{height:8px;border-radius:99px;background:rgba(255,255,255,.15);margin-top:6px;overflow:hidden}#card .bar span{display:block;height:100%;background:#facc15}#card .row{display:flex;gap:8px;margin-top:8px}#card .btn{flex:1;padding:10px 0;border-radius:12px;text-align:center;font-weight:800;background:rgba(255,255,255,.12)}#card .pet{background:#ff4d6d}#card .play{background:#38bdf8;color:#000}</style></head><body><canvas id="c"></canvas><div id="card"></div><script src="garden.js"></script></body></html>`);
console.log('bundle', (fs.statSync(path.join(SITE, 'garden.js')).size / 1e6).toFixed(1), 'MB');

const server = spawn(process.execPath, [path.join(APP, 'scripts/probes/hoops-gap/serve.mjs'), SITE, String(PORT)], { stdio: 'ignore' });
const stop = () => { try { server.kill(); } catch { /* gone */ } };
process.on('exit', stop);
const base = `http://127.0.0.1:${PORT}/garden.html`;
for (let i = 0; i < 40; i++) { try { if ((await fetch(base)).ok) break; } catch { /* not yet */ } await new Promise((r) => setTimeout(r, 250)); }

// the harness's 20 s load watchdog is a phone-on-a-network guard; software GL on a shared box can take longer (the look audit's rule)
const INIT = `(() => { const st = window.setTimeout.bind(window); window.setTimeout = (fn, ms, ...a) => st(fn, ms === 20000 ? 300000 : ms, ...a); })()`;
// per-frame draw calls need the scene's instrumentation on (the Coast rig's way: window.__SI = d.instrument()); without it the counter is a running total
const STATS = `(async () => { const d = window.__FEL_DEV__; const s = d.scene; const e = s.getEngine(); window.__SI = window.__SI || d.instrument();
  const draws = await new Promise((r) => requestAnimationFrame(() => r(e._drawCalls.current)));
  return { draws, active: s.getActiveMeshes().length, meshes: s.meshes.length }; })()`;

async function walkTo(page: Page, x: number, z: number, maxSec: number, sample?: () => Promise<void>, near = 1.5): Promise<boolean> {
  const t0 = Date.now();
  await page.evaluate(`window.__drive({ x: ${x}, z: ${z} })`);
  try {
    while ((Date.now() - t0) / 1000 < maxSec) {
      const d = await page.evaluate(`(() => { const c = window.__sanct(); return Math.hypot(${x} - c.x, ${z} - c.z); })()`) as number;
      if (d < near) return true;
      await page.waitForTimeout(300);
      await sample?.();
    }
    return false;
  } finally { await page.evaluate('window.__drive(null)'); }
}

async function open(browser: Browser, query: string, o: { phone: boolean; cpu: number }): Promise<{ page: Page; close: () => Promise<void>; errors: string[]; moveSec: number | null }> {
  const ctx = await browser.newContext(o.phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  await page.addInitScript(INIT);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: o.cpu });
  await page.goto(`${base}?${query}`);
  let moveSec: number | null = null;
  try {
    await page.waitForFunction(() => { const w = window as unknown as { __ttfp?: number; __err?: string }; return !!w.__ttfp || !!w.__err; }, null, { timeout: 300000 });
    moveSec = await page.evaluate('window.__ttfp ? window.__ttfp / 1000 : null') as number | null;
    const err = await page.evaluate('window.__err ?? null');
    if (err) errors.push(String(err));
  } catch { errors.push('timeout waiting for the first playing frame'); }
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  return { page, close: () => ctx.close(), errors, moveSec };
}

const browser = await chromium.launch({ executablePath: chromiumExe(), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const result: Record<string, unknown> = {};
const shot = async (page: Page, label: string) => { const f = path.join(OUT, `sanctuary-${label}.jpg`); await page.screenshot({ path: f, type: 'jpeg', quality: 82 }); console.log('wrote', f); };
try {
  const runs: Array<[string, string]> = [];
  for (let i = 0; i < N; i++) { runs.push([`garden-${i + 1}`, 'seed=1']); runs.push([`tennis-${i + 1}`, 'mode=tennis']); }
  if (process.env.SKIP_MEASURE === '1') runs.length = 0;
  for (const [name, query] of runs) {
    const { page, close, errors, moveSec } = await open(browser, query, { phone: true, cpu: Number(process.env.THROTTLE ?? 4) });
    try {
      await page.evaluate('void (window.__SI = window.__SI || window.__FEL_DEV__.instrument())');
      await page.evaluate(`(() => { window.__gaps = []; let last = performance.now(); function tick() { const n = performance.now(); window.__gaps.push(n - last); last = n; requestAnimationFrame(tick); } requestAnimationFrame(tick); })()`);
      await page.waitForTimeout(3000);
      let worst = { draws: 0, active: 0, meshes: 0 };
      const sample = async () => { const s = await page.evaluate(STATS) as typeof worst; worst = { draws: Math.max(worst.draws, s.draws), active: Math.max(worst.active, s.active), meshes: Math.max(worst.meshes, s.meshes) }; };
      const garden = name.startsWith('garden');
      const legs: Record<string, boolean> = {};
      const t0 = Date.now();
      if (garden) {
        // waypoints round the basket and the trunks (the driver steers straight: it has no path-finding)
        legs.plaza = await walkTo(page, -6, -4, 20, sample);
        legs.north = await walkTo(page, -4, 6, 20, sample);
        legs.pond = await walkTo(page, 8, 10, 20, sample);
        legs.court = await walkTo(page, -14, 14, 20, sample);
      }
      while (Date.now() - t0 < 20000) { await page.waitForTimeout(400); await sample(); }
      const gaps = (await page.evaluate('window.__gaps.slice(5)') as number[]).sort((a, b) => a - b);
      const frameMs = { p50: Math.round(gaps[Math.floor(gaps.length * 0.5)] ?? 0), p95: Math.round(gaps[Math.floor(gaps.length * 0.95)] ?? 0), worst: Math.round(gaps[gaps.length - 1] ?? 0), frames: gaps.length };
      const end = garden ? await page.evaluate('window.__sanct()') : null;
      result[name] = { moveSec, frameMs, worst, legs, end, errors: errors.slice(0, 5) };
    } catch (e) { result[name] = { failed: String(e).slice(0, 300), errors }; }
    console.log(name, JSON.stringify(result[name]));
    await close();
  }

  if (process.env.SHOTS === '1') {
    const { page, close, errors } = await open(browser, 'seed=1&perf=off', { phone: true, cpu: 1 });
    const steps: Record<string, unknown> = {};
    try {
      await page.waitForTimeout(3500);
      await shot(page, 'arrival');
      const p = await page.evaluate('window.__sanct()') as { dwellers: { id: string; x: number; z: number }[] };
      steps.arrival = p.dwellers.map((d) => `${d.id}:${(d as unknown as { act: string }).act}`);
      // pick fruit under the nearest tree (FRUIT_TREES[3], south-west of the plaza), then come back toward your partner
      steps.tree = await walkTo(page, -3.3, -10.5, 15, undefined, 1.6);
      await page.waitForTimeout(2500);
      await shot(page, 'pick');
      const me = await page.evaluate('window.__sanct()') as { dwellers: { id: string; x: number; z: number }[]; basket: unknown };
      steps.basket = me.basket;
      // chase the partner (it wanders) until its card is up: re-aim at where it is now, every second, for up to 40 s
      steps.toPartner = false;
      for (let k = 0; k < 40 && !steps.toPartner; k++) {
        const now = await page.evaluate('window.__sanct()') as { near: string | null; dwellers: { id: string; x: number; z: number }[] };
        if (now.near === 'partner') { steps.toPartner = true; break; }
        const q = now.dwellers.find((d) => d.id === 'partner')!;
        await page.evaluate(`window.__drive({ x: ${q.x}, z: ${q.z} })`);
        await page.waitForTimeout(1000);
      }
      await page.evaluate('window.__drive(null)');
      await page.waitForTimeout(300);
      steps.near = await page.evaluate('window.__sanct().near');
      await page.evaluate('window.__ui.pet()');
      await page.waitForTimeout(450);
      steps.petSigns = await page.evaluate('window.__sanct().emotesShown');
      await shot(page, 'pet');
      await page.waitForTimeout(2600);
      const b = (await page.evaluate('window.__sanct().basket')) as Record<string, number>;
      const kind = (['red', 'blue', 'gold'] as const).find((k) => b[k] > 0) ?? 'red';
      steps.nearBeforeFeed = await page.evaluate('window.__sanct().near');
      await page.evaluate(`window.__ui.feed('${kind}')`);
      await page.waitForTimeout(900);
      steps.feedSigns = await page.evaluate('window.__sanct().emotesShown');
      steps.basketAfterFeed = await page.evaluate('window.__sanct().basket');
      await shot(page, 'feed');
      await page.waitForTimeout(3200);
      await page.evaluate('window.__ui.play()');
      await page.waitForTimeout(1300);
      steps.playDwellers = await page.evaluate('window.__sanct().dwellers.filter((d) => d.id === "partner")');
      await shot(page, 'play');
      await page.waitForTimeout(5000);
      steps.afterCare = await page.evaluate('window.__sanct()');
      steps.plaza = await walkTo(page, 0, -8.5, 15);
      await page.waitForTimeout(1200);
      await shot(page, 'plaza');
      steps.pond = await walkTo(page, 6, 8, 20);
      await page.waitForTimeout(1500);
      await shot(page, 'pond');
      steps.shelter = await walkTo(page, 0, -17.5, 25);
      await page.evaluate(`window.__bus.emit({ t: 'stick', side: 'R', x: 0.9, y: 0 })`);
      await page.waitForTimeout(1700);
      await page.evaluate(`window.__bus.emit({ t: 'stick', side: 'R', x: 0, y: 0 })`);
      await page.waitForTimeout(800);
      await shot(page, 'turn');
    } catch (e) { steps.failed = String(e).slice(0, 300); }
    steps.errors = errors.slice(0, 5);
    result.shots = steps;
    console.log('shots', JSON.stringify(steps).slice(0, 1500));
    await close();
    for (const br of ['', 'war', 'swift', 'sage']) {
      const o = await open(browser, `bodies=1${br ? `&branch=${br}` : ''}`, { phone: false, cpu: 1 });
      await o.page.waitForTimeout(1500);
      await shot(o.page, `bodies${br ? `-${br}` : ''}`);
      if (o.errors.length) console.log('bodies errors', o.errors);
      await o.close();
    }
  }
} finally {
  await browser.close();
  stop();
}
fs.writeFileSync(path.join(OUT, 'garden-rig.json'), JSON.stringify(result, null, 1));
fs.rmSync(SITE, { recursive: true, force: true });
