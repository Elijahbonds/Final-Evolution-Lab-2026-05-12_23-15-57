// The exercise library's 3D demo and muscle view, measured (LIBRARY-ANATOMY, 2026-10-25). No Next server:
// scripts/probes/_library-anatomy-entry.tsx (the real stage, switcher and browser, the real data) is bundled with esbuild,
// the app's Tailwind compiled with its own CLI, and both served with public/ by a static file server into headless
// Chromium (SwiftShader GL). Jobs (argv[2]):
//   clips [names…]  a contact sheet per clip: four phases of the loop, the stage as a phone shows it
//   muscles [ids…]  the muscle view, front and back, for library entries
//   layer [ids…]    lane/muscle-view: the moving muscle layer, the rep from both sides (layerJob's own notes)
//   ui              the card quick links and the sheet's four tabs at 390 and 1280 px (no sideways scroll, no error)
//   perf            the phone profile (390×844, DPR 3, 4× CPU throttle): frame time and FPS, JS heap, draw calls, with
//                   the Muscles tab open and with the Demo tab playing, after the body has loaded
//   chunks          the lazy chunk sizes (esbuild, minified, code-split the way next/dynamic splits them)
//   ttfc            LIBRARY-ANATOMY-2: time to first useful content on the phone (390 px, 4× CPU throttle): from the tap on a
//                   card's Demo / Muscles link to the cue card or muscle list in the stage's box, and to the 3D ready
//   speed           DEMO-SPEED: the drill surfaces' demo, mount to first moving frame, cold / warm / remount (speedJob)
//   OUT=<dir> npx tsx scripts/probes/_library-anatomy.mts <job> [args]
import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { chromium, type Page } from 'playwright-core';
import { chromiumExe } from './_chromium.mts';

const ROOT = resolve(import.meta.dirname, '../..');
const OUT = process.env.OUT ?? join(ROOT, '.library-anatomy-rig');
const job = process.argv[2] ?? 'clips';
const args = process.argv.slice(3);
mkdirSync(OUT, { recursive: true });
const PROD = process.env.PROD === '1';
const SITE = join(OUT, PROD ? 'site-prod' : 'site');
mkdirSync(SITE, { recursive: true });

async function bundle(): Promise<void> {
  await build({
    entryPoints: [join(ROOT, 'scripts/probes/_library-anatomy-entry.tsx')], bundle: true, outdir: SITE, entryNames: 'rig', format: 'esm', splitting: true, platform: 'browser',
    // PROD=1 (T-POSE, 2026-10-27): a release build's bundle — NODE_ENV production, minified — as the phone loads it
    jsx: 'automatic', define: { 'process.env.NODE_ENV': PROD ? '"production"' : '"development"' }, tsconfig: join(ROOT, 'tsconfig.json'), logLevel: 'error', minify: PROD,
    banner: { js: `var process = globalThis.process || { env: { NODE_ENV: "${PROD ? 'production' : 'development'}" } };` },
    loader: { '.png': 'empty', '.jpg': 'empty', '.svg': 'empty', '.woff2': 'empty', '.glb': 'empty', '.wasm': 'empty' },
  });
  const css = join(SITE, 'rig.css');
  if (!existsSync(css) || process.env.CSS === '1') execFileSync(join(ROOT, 'node_modules/.bin/tailwindcss'), ['-c', join(ROOT, 'tailwind.config.ts'), '-i', join(ROOT, 'app/globals.css'), '-o', css], { cwd: ROOT, stdio: 'ignore' });
  writeFileSync(join(SITE, 'index.html'), `<!doctype html><html class="dark"><head><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/rig.css"></head><body style="margin:0;background:#050505;color:#fff"><div id="root"></div><script type="module" src="/rig.js"></script></body></html>`);
}

const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.json': 'application/json', '.wasm': 'application/wasm', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ktx2': 'image/ktx2', '.env': 'application/octet-stream' };
/** DEMO-SPEED: bytes this server sent, per kind (a cache hit never reaches it; a worker's request does) — the speed job's wire count */
let served: Record<string, number> = {};
function serve(): Promise<{ url: string; close(): void }> {
  const server = createServer((req, res) => {
    const p = decodeURIComponent((req.url ?? '/').split('?')[0]);
    const tries = [join(SITE, p === '/' ? 'index.html' : p), join(ROOT, 'public', p)];
    const f = tries.find((x) => existsSync(x) && statSync(x).isFile());
    if (!f) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'content-type': TYPES[extname(f)] ?? 'application/octet-stream', 'cache-control': 'max-age=3600' });
    const body = readFileSync(f);
    const k = /\.glb$/.test(p) ? p.replace(/^.*\/models\//, 'models/') : /\.js$/.test(p) ? 'js' : 'other';
    served[k] = (served[k] ?? 0) + body.length;
    res.end(body);
  });
  return new Promise((ok) => server.listen(0, '127.0.0.1', () => { const a = server.address() as { port: number }; ok({ url: `http://127.0.0.1:${a.port}`, close: () => server.close() }); }));
}

/** tsx names arrow functions with esbuild's __name helper, which the page does not have */
const NAME_SHIM = 'window.__name = window.__name || function (f) { return f; }';
const GL_ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'];

async function stageReady(page: Page, timeout = 240_000): Promise<void> {
  await page.waitForFunction(() => document.querySelector('[data-testid="exercise-stage"]')?.getAttribute('data-state') === 'ready', undefined, { timeout });
  await page.waitForTimeout(400);
}

/** Pause the playing clip at `sec` and draw one frame. */
async function at(page: Page, clip: string, sec: number): Promise<void> {
  await page.evaluate(([c, s]) => {
    const st = (window as unknown as { __FEL_LIBRARY_STAGE__: { scene: { animationGroups: { name: string; isStarted: boolean; from: number; to: number; goToFrame(f: number): void; pause(): void }[]; render(): void } } }).__FEL_LIBRARY_STAGE__;
    const g = st.scene.animationGroups.find((x) => x.name === c && x.isStarted) ?? st.scene.animationGroups.find((x) => x.name === c);
    if (g) { g.goToFrame(Math.min(g.to, g.from + (s as number) * 30)); g.pause(); }
  }, [clip, sec] as const);
  await page.waitForTimeout(250);
}

async function clipsJob(): Promise<void> {
  const { url, close } = await serve();
  const browser = await chromium.launch({ executablePath: chromiumExe(), headless: true, args: GL_ARGS });
  const names = args.length ? args : (await import('../../lib/babylon/anim/authored/exercise.ts')).EXERCISE_CLIPS as string[];
  const report: Record<string, unknown> = {};
  const shotsDir = join(OUT, 'clips'); mkdirSync(shotsDir, { recursive: true });
  for (const clip of names) {
    const page = await browser.newPage({ viewport: { width: 420, height: 315 }, deviceScaleFactor: 1 }); await page.addInitScript(NAME_SHIM);
    const errors: string[] = []; page.on('pageerror', (e) => errors.push(String(e))); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); });
    await page.goto(`${url}/#stage:${clip}`);
    try { await stageReady(page); } catch (e) { errors.push(String(e)); }
    const dur = await page.evaluate((c) => { const st = (window as unknown as { __FEL_LIBRARY_STAGE__?: { scene: { animationGroups: { name: string; from: number; to: number }[] } } }).__FEL_LIBRARY_STAGE__; const g = st?.scene.animationGroups.find((x) => x.name === c); return g ? (g.to - g.from) / 30 : null; }, clip);
    const frames: string[] = [];
    if (dur) for (const f of [0, 0.25, 0.5, 0.75]) { await at(page, clip, dur * f); const p = join(shotsDir, `${clip}-${Math.round(f * 100)}.png`); await page.screenshot({ path: p }); frames.push(p); }
    report[clip] = { dur, errors: errors.filter((e) => !/favicon|404/.test(e)) };
    await page.close();
  }
  // contact sheets: 6 clips a page, four phases each
  const sheet = await browser.newPage({ viewport: { width: 4 * 300 + 160, height: 6 * 225 }, deviceScaleFactor: 1 }); await sheet.addInitScript(NAME_SHIM);
  for (let i = 0; i < names.length; i += 6) {
    const rows = names.slice(i, i + 6).map((c) => `<div style="display:flex;align-items:center"><div style="width:160px;color:#fff;font:14px sans-serif">${c}</div>${[0, 25, 50, 75].map((f) => `<img src="file://${join(shotsDir, `${c}-${f}.png`)}" style="width:300px;height:225px">`).join('')}</div>`).join('');
    writeFileSync(join(OUT, 'sheet.html'), `<body style="margin:0;background:#111">${rows}</body>`);
    await sheet.goto(`file://${join(OUT, 'sheet.html')}`); await sheet.waitForTimeout(300);
    await sheet.screenshot({ path: join(OUT, `clips-sheet-${String(i / 6 + 1).padStart(2, '0')}.png`), fullPage: true });
  }
  await browser.close(); close();
  console.log(JSON.stringify(report, null, 1));
}

/** LIBRARY-ANATOMY-2: the clips job on ONE loaded stage — the clip is swapped in place (the stage's own prop change, as the
 *  sheet's Easier / Harder swap does), so a sheet of 60 loops pays for one spawn, not 60. Same shots, same sheets. */
async function sheetJob(): Promise<void> {
  const { url, close } = await serve();
  const browser = await chromium.launch({ executablePath: chromiumExe(), headless: true, args: GL_ARGS });
  const names = args.length ? args : (await import('../../lib/babylon/anim/authored/exercise.ts')).EXERCISE_CLIPS as string[];
  const report: Record<string, unknown> = {};
  const FRACS = (process.env.FRACS ?? '0,0.25,0.5,0.75').split(',').map(Number);   // the phases shot (a flow's moves sit between its holds)
  const shotsDir = join(OUT, 'clips'); mkdirSync(shotsDir, { recursive: true });
  // DEMO-LOOPS: W/H size the stage (390 × 292: the phone's), BODY picks the body (male | female | scan)
  const page = await browser.newPage({ viewport: { width: Number(process.env.W ?? 420), height: Number(process.env.H ?? 315) }, deviceScaleFactor: 1 }); await page.addInitScript(NAME_SHIM);
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(String(e))); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); });
  // DEMO-SPEED: QS adds to the query (tier=mobile: the phone tier, whose scan is the phone file; tier=desktop: the full scan)
  const qs = [process.env.BODY ? `body=${process.env.BODY}` : '', process.env.QS ?? ''].filter(Boolean).join('&');
  await page.goto(`${url}/${qs ? `?${qs}` : ''}#stage:idle_stand`);
  await stageReady(page);
  for (const clip of names) {
    const before = errors.length;
    await page.evaluate((c) => (window as unknown as { __rigSetClip(c: string): void }).__rigSetClip(c), clip);
    await page.waitForTimeout(Number(process.env.SETTLE ?? 1800));   // the camera eases to the clip's framing
    const dur = await page.evaluate((c) => { const st = (window as unknown as { __FEL_LIBRARY_STAGE__?: { scene: { animationGroups: { name: string; from: number; to: number }[] } } }).__FEL_LIBRARY_STAGE__; const g = st?.scene.animationGroups.find((x) => x.name === c); return g ? (g.to - g.from) / 30 : null; }, clip);
    if (dur) for (const f of FRACS) { await at(page, clip, dur * f); await page.screenshot({ path: join(shotsDir, `${clip}-${Math.round(f * 100)}.png`) }); }
    report[clip] = { dur, errors: errors.slice(before).filter((e) => !/favicon|404/.test(e)) };
    await page.evaluate((c) => { const st = (window as unknown as { __FEL_LIBRARY_STAGE__: { scene: { animationGroups: { name: string; play(loop: boolean): void }[] } } }).__FEL_LIBRARY_STAGE__; st.scene.animationGroups.find((x) => x.name === c)?.play(true); }, clip);
  }
  await page.close();
  const sheet = await browser.newPage({ viewport: { width: FRACS.length * 300 + 160, height: 6 * 225 }, deviceScaleFactor: 1 }); await sheet.addInitScript(NAME_SHIM);
  const prefix = process.env.SHEET ?? 'clips-sheet';
  for (let i = 0; i < names.length; i += 6) {
    const rows = names.slice(i, i + 6).map((c) => `<div style="display:flex;align-items:center"><div style="width:160px;color:#fff;font:14px sans-serif;word-break:break-all">${c}</div>${FRACS.map((x) => Math.round(x * 100)).map((f) => `<img src="file://${join(shotsDir, `${c}-${f}.png`)}" style="width:300px;height:225px">`).join('')}</div>`).join('');
    writeFileSync(join(OUT, 'sheet.html'), `<body style="margin:0;background:#111">${rows}</body>`);
    await sheet.goto(`file://${join(OUT, 'sheet.html')}`); await sheet.waitForTimeout(300);
    await sheet.screenshot({ path: join(OUT, `${prefix}-${String(i / 6 + 1).padStart(2, '0')}.png`), fullPage: true });
  }
  await browser.close(); close();
  console.log(JSON.stringify(report));
}

async function musclesJob(): Promise<void> {
  const { url, close } = await serve();
  const browser = await chromium.launch({ executablePath: chromiumExe(), headless: true, args: GL_ARGS });
  const ids = args.length ? args : ['goblet-squat', 'romanian-deadlift', 'push-up', 'pull-up'];
  const out: Record<string, unknown> = {};
  for (const id of ids) for (const side of ['front', 'back']) {
    const page = await browser.newPage({ viewport: { width: 390, height: 520 }, deviceScaleFactor: 2 }); await page.addInitScript(NAME_SHIM);
    const errors: string[] = []; page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(`${url}/#muscles:${id}:${side}`);
    try { await stageReady(page); await page.waitForTimeout(1500); } catch (e) { errors.push(String(e)); }
    await page.screenshot({ path: join(OUT, `muscles-${id}-${side}.png`) });
    out[`${id}:${side}`] = errors;
    await page.close();
  }
  await browser.close(); close();
  console.log(JSON.stringify(out, null, 1));
}

/** lane/muscle-view (2026-12-24): the muscle layer on the moving stage. Per entry: the rep at FRACS of its loop from the front and the back; with FADE=1
 *  the person, the skin fading, and the muscles, at one moment. BODY (male | female), WEAR=<file> (the finished player), QS=tier=mobile for the phone's
 *  files; W/H/DPR the stage's size. Prints who the layer was made for, and what the browser complained of. */
async function layerJob(): Promise<void> {
  const { url, close } = await serve();
  const browser = await chromium.launch({ executablePath: chromiumExe(), headless: true, args: GL_ARGS });
  const ids = args.length ? args : ['bodyweight-squat', 'romanian-deadlift', 'pushups']; const FRACS = (process.env.FRACS ?? '0,0.2,0.45,0.62,0.72').split(',').map(Number); const tag = process.env.TAG ?? 'layer';
  const page = await browser.newPage({ viewport: { width: Number(process.env.W ?? 390), height: Number(process.env.H ?? 520) }, deviceScaleFactor: Number(process.env.DPR ?? 1.5) }); await page.addInitScript(NAME_SHIM);
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(String(e).slice(0, 400))); page.on('console', (m) => { if (m.type() === 'error' || /muscle|shader|FEL-LIBRARY|FEL-CHAR/i.test(m.text())) errors.push(m.text().slice(0, 900)); });
  type St = { muscles(): { who: string; fade(to: number, now?: boolean): void } | null; loop(): { name: string; from: number; to: number; goToFrame(f: number): void; pause(): void } | null; cam: { alpha: number; beta: number }; scene: { render(): void } };
  const qs = ['layer=1', process.env.BODY ? `body=${process.env.BODY}` : '', process.env.WEAR ? `wear=${process.env.WEAR}` : '', process.env.QS ?? ''].filter(Boolean).join('&'), out: Record<string, unknown> = {};
  for (const id of ids) {
    const t0 = Date.now(); await page.goto('about:blank'); await page.goto(`${url}/?${qs}#muscles:${id}:front`);
    try {
      await stageReady(page); await page.waitForFunction(() => !!(window as unknown as { __FEL_LIBRARY_STAGE__: St }).__FEL_LIBRARY_STAGE__.muscles(), undefined, { timeout: 60_000 });
      const who = await page.evaluate(() => (window as unknown as { __FEL_LIBRARY_STAGE__: St }).__FEL_LIBRARY_STAGE__.muscles()!.who); out[id] = { who, readyMs: Date.now() - t0 };
      const hold = (f: number) => page.evaluate((x) => { const st = (window as unknown as { __FEL_LIBRARY_STAGE__: St }).__FEL_LIBRARY_STAGE__, g = st.loop(); if (g) { g.goToFrame(g.from + (g.to - g.from) * x); g.pause(); } }, f);
      const fade = (x: number) => page.evaluate((v) => (window as unknown as { __FEL_LIBRARY_STAGE__: St }).__FEL_LIBRARY_STAGE__.muscles()!.fade(v, true), x);
      for (const side of (process.env.SIDES ?? 'front,back').split(',')) {
        await page.evaluate((s) => (window as unknown as { __rigTurn(t: unknown): void }).__rigTurn({ side: s }), side); await page.waitForTimeout(1600);
        for (const f of FRACS) { await hold(f); await fade(1); await page.waitForTimeout(260); await page.screenshot({ path: join(OUT, `${tag}-${id}-${side}-${Math.round(f * 100)}.png`) }); }
        if (process.env.FADE === '1') { await hold(FRACS[Math.min(3, FRACS.length - 1)]); for (const a of [0, 0.4, 0.62, 1]) { await fade(a); await page.waitForTimeout(500); await page.screenshot({ path: join(OUT, `${tag}-${id}-${side}-fade${Math.round(a * 100)}.png`) }); } }
      }
    } catch (e) { errors.push(String(e).slice(0, 400)); }
  }
  await browser.close(); close(); console.log(JSON.stringify({ out, errors: [...new Set(errors)].filter((e) => !/favicon|404/.test(e)).slice(0, 12) }, null, 1));
}

async function uiJob(): Promise<void> {
  const { url, close } = await serve();
  const browser = await chromium.launch({ executablePath: chromiumExe(), headless: true, args: GL_ARGS });
  const SCENES: { name: string; q: string; tab: 'demo' | 'muscles' | 'cues' | 'card' }[] = [
    { name: 'card', q: 'goblet squat', tab: 'card' },
    { name: 'sheet-demo', q: 'goblet squat', tab: 'demo' },
    { name: 'sheet-muscles', q: 'romanian deadlift', tab: 'muscles' },
    { name: 'sheet-cues', q: 'pogo', tab: 'cues' },
    { name: 'sheet-demo-cuecard', q: 'zottman preacher curl', tab: 'demo' },
  ];
  const results: Record<string, unknown> = {};
  let ok = true;
  for (const width of [390, 1280]) for (const s of SCENES.filter((x) => !process.env.UI || process.env.UI.split(',').includes(x.name))) {
    const page = await browser.newPage({ viewport: { width, height: width === 390 ? 844 : 900 }, deviceScaleFactor: width === 390 ? 2 : 1, isMobile: width === 390, hasTouch: width === 390 }); await page.addInitScript(NAME_SHIM);
    const errors: string[] = []; page.on('pageerror', (e) => errors.push(String(e))); page.on('console', (m) => { if (m.type() === 'error' && !/404|401|favicon/.test(m.text())) errors.push(m.text().slice(0, 600)); });
    const layer: string[] = []; page.on('request', (r) => { if (/\/models\/muscle\//.test(r.url())) layer.push(r.url().replace(/^.*\//, '')); });      // lane/muscle-view: at 0 this stays empty
    await page.goto(`${url}/${process.env.QS ? `?${process.env.QS}` : ''}#ui`);
    try {
      await page.waitForSelector('[data-testid="library-browser"]', { timeout: 60_000 });
      await page.fill('input[aria-label="Search the exercise library"]', s.q); await page.waitForTimeout(700);
      if (s.tab !== 'card') {
        // (2026-12-26: the tile is one button now and the Demo / Muscles choice is a tab INSIDE the sheet; `card-link-<tab>` is gone)
        await page.locator(`[data-testid="library-card"]`).first().click();      // (the card is one button now: the tab is picked on the sheet)
        await page.waitForSelector('[data-testid="library-sheet"]'); const tab = page.locator(`[data-testid="demo-tab-${s.tab}"]`); if (await tab.count()) await tab.click();
        if (s.tab === 'demo' || s.tab === 'muscles') { try { await stageReady(page, 240_000); } catch { /* the cue card has no stage */ } await page.waitForTimeout(Number(process.env.SETTLE ?? 1200)); }
      }
      const label = page.locator('[data-testid="muscle-label"]'); if (s.tab === 'muscles' && await label.count()) await label.click();      // the working muscle's label, opened
    } catch (e) { errors.push(String(e)); }
    const r = await page.evaluate(`(() => ({ scrollWidth: document.documentElement.scrollWidth, sheetScrollWidth: document.querySelector('[data-testid="library-sheet"]')?.scrollWidth ?? null, sheetWidth: document.querySelector('[data-testid="library-sheet"]')?.clientWidth ?? null,
      tabs: Array.from(document.querySelectorAll('[role="tab"][data-testid^="demo-tab"]')).map((b) => b.textContent), legend: Array.from(document.querySelectorAll('[data-testid="muscle-legend"] li')).map((l) => l.textContent),
      links: Array.from(document.querySelectorAll('[data-testid="card-demo-links"]')).slice(0, 1).map((d) => d.textContent), stage: document.querySelector('[data-testid="exercise-stage"]')?.getAttribute('data-state') ?? null, cueCard: !!document.querySelector('[data-testid="demo-cue-card"]') }))()`) as { scrollWidth: number; sheetScrollWidth: number | null; sheetWidth: number | null };
    const shot = join(OUT, `ui-${s.name}-${width}.png`);
    await page.screenshot({ path: shot, fullPage: false });
    if (s.tab !== 'card') { const sheet = page.locator('[data-testid="library-sheet"]'); if (await sheet.count()) await sheet.screenshot({ path: join(OUT, `ui-${s.name}-${width}-sheet.png`) }); }
    results[`${s.name}@${width}`] = { ...r, layer, note: await page.locator('[data-testid="muscle-note"]').count(), errors };
    if (r.scrollWidth > width || (r.sheetScrollWidth ?? 0) > (r.sheetWidth ?? Infinity) + 1 || errors.length) ok = false;
    await page.close();
  }
  await browser.close(); close();
  console.log(JSON.stringify({ ok, results }, null, 1));
  if (!ok) process.exitCode = 1;
}

async function perfJob(): Promise<void> {
  const { url, close } = await serve();
  const browser = await chromium.launch({ executablePath: chromiumExe(), headless: true, args: [...GL_ARGS, '--enable-precise-memory-info', '--js-flags=--expose-gc'] });
  const out: Record<string, unknown> = {};
  for (const [name, hash] of (process.env.CASES ? process.env.CASES.split(',').map((c) => c.split('=') as [string, string]) : [['idle', 'stage:'], ['muscles', 'muscles:romanian-deadlift:back'], ['demo-squat', 'stage:ex_squat'], ['demo-pushup', 'stage:ex_pushup'], ['demo-layup', 'stage:bball_layup_gather']]) as [string, string][]) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
    const page = await ctx.newPage(); await page.addInitScript(NAME_SHIM);
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await cdp.send('Performance.enable');
    const t0 = Date.now();
    served = {};   // lane/muscle-view: QS=layer=1 measures the muscle layer the same way, once it is on and the skin has faded
    await page.goto(`${url}/?w=358&h=268${process.env.QS ? `&${process.env.QS}` : ''}#${hash}`);
    await stageReady(page, 600_000);
    const loadMs = Date.now() - t0; let layerMs: number | null = null;
    if (/layer=1/.test(process.env.QS ?? '')) { await page.waitForFunction(() => !!(window as unknown as { __FEL_LIBRARY_STAGE__: { muscles(): unknown } }).__FEL_LIBRARY_STAGE__.muscles(), undefined, { timeout: 120_000 }); layerMs = Date.now() - t0; await page.waitForTimeout(6000); }
    // RASTER: SwiftShader rasterises on this box's CPU (a phone's GPU does not): draw a 390×292 stage at DPR 1.5, the
    // stage's own cap, so the frame time is the JS + submission a phone pays, not this box's software fill
    const sample = await page.evaluate(async () => {
      const st = (window as unknown as { __FEL_LIBRARY_STAGE__: { engine: { getFps(): number; _drawCalls?: { current: number }; getRenderWidth(): number; getRenderHeight(): number }; scene: { getActiveMeshes(): { length: number }; getEngine(): unknown; meshes: unknown[]; textures: { getSize?(): { width: number; height: number } }[] } } }).__FEL_LIBRARY_STAGE__;
      const frames: number[] = [];
      const js: number[] = [];
      let t0 = 0;
      const sc = st.scene as unknown as { onBeforeRenderObservable: { add(f: () => void): unknown }; onAfterRenderObservable: { add(f: () => void): unknown } };
      sc.onBeforeRenderObservable.add(() => { t0 = performance.now(); });
      sc.onAfterRenderObservable.add(() => { js.push(performance.now() - t0); });
      let last = performance.now();
      await new Promise<void>((done) => { let n = 0; const tick = () => { const now = performance.now(); frames.push(now - last); last = now; if (++n < 90) requestAnimationFrame(tick); else done(); }; requestAnimationFrame(tick); });
      frames.shift();
      const sorted = [...frames].sort((a, b) => a - b);
      const mem = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
      const tex = st.scene.textures.reduce((a, t) => { const s = t.getSize?.(); return a + (s ? s.width * s.height * 4 : 0); }, 0);
      const drawCalls = (st.engine as unknown as { _drawCalls?: { current: number } })._drawCalls?.current ?? null;
      const jsSorted = js.slice(5).sort((a, b) => a - b);
      const T = (window as unknown as { __FEL_STAGE_T__?: Record<string, number> }).__FEL_STAGE_T__ ?? {};
      return { reskins: (window as unknown as { __FEL_ANATOMY_RESKIN__?: number }).__FEL_ANATOMY_RESKIN__ ?? null, importedAtMs: T.imported, spawnMs: T.spawned - T.imported, jsP50: jsSorted[Math.floor(jsSorted.length / 2)], jsP95: jsSorted[Math.floor(jsSorted.length * 0.95)], anatomyMs: (window as unknown as { __FEL_ANATOMY_MS__?: number }).__FEL_ANATOMY_MS__ ?? null,
        p50: sorted[Math.floor(sorted.length / 2)], p95: sorted[Math.floor(sorted.length * 0.95)], fps: 1000 / (frames.reduce((a, b) => a + b, 0) / frames.length), heapMB: mem ? mem.usedJSHeapSize / 1048576 : null, textureMB: tex / 1048576, activeMeshes: st.scene.getActiveMeshes().length, meshes: st.scene.meshes.length, drawCalls, backing: `${st.engine.getRenderWidth()}x${st.engine.getRenderHeight()}` };
    });
    const m = await cdp.send('Performance.getMetrics') as { metrics: { name: string; value: number }[] };
    const metric = (n: string) => m.metrics.find((x) => x.name === n)?.value ?? null;
    out[name] = { loadMs, layerMs, servedKB: Object.fromEntries(Object.entries(served).map(([k, v]) => [k, Math.round(v / 1024)])), ...sample, jsHeapUsedMB: (metric('JSHeapUsedSize') ?? 0) / 1048576, nodes: metric('Nodes') };
    await page.screenshot({ path: join(OUT, `perf-${name}.png`) });
    await ctx.close();
  }
  await browser.close(); close();
  console.log(JSON.stringify(out, null, 1));
}

async function ttfcJob(): Promise<void> {
  const { url, close } = await serve();
  const browser = await chromium.launch({ executablePath: chromiumExe(), headless: true, args: GL_ARGS });
  const out: Record<string, unknown> = {};
  const CASES: [string, string, 'demo' | 'muscles'][] = [['demo-goblet', 'goblet squat', 'demo'], ['muscles-rdl', 'romanian deadlift', 'muscles'], ['demo-wall-sit', 'wall sit thighs level', 'demo']];
  for (const [name, q, tab] of CASES) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
    const page = await ctx.newPage(); await page.addInitScript(NAME_SHIM);
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await page.goto(`${url}/#ui`);
    await page.waitForSelector('[data-testid="library-browser"]', { timeout: 120_000 });
    await page.fill('input[aria-label="Search the exercise library"]', q); await page.waitForTimeout(1500);
    // the times are read in the page, from the tap: every DOM change is checked for the preview and the ready stage
    await page.evaluate(() => {
      const w = window as unknown as { __ttfc: Record<string, number> };
      w.__ttfc = {};
      const check = () => {
        const now = performance.now();
        const p = document.querySelector('[data-testid="stage-preview"]');
        if (p && p.getAttribute('data-shown') === 'true' && w.__ttfc.preview == null) w.__ttfc.preview = now;
        if (document.querySelector('[data-testid="demo-cue-card"]') && w.__ttfc.cueCard == null) w.__ttfc.cueCard = now;
        if (document.querySelector('[data-testid="exercise-stage"]')?.getAttribute('data-state') === 'ready' && w.__ttfc.ready == null) w.__ttfc.ready = now;
      };
      new MutationObserver(check).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-state', 'data-shown'] });
      document.addEventListener('pointerdown', () => { w.__ttfc.tap = performance.now(); }, { capture: true, once: true });
    });
    await page.locator('[data-testid="library-card"]').first().click();
    await page.locator(`[data-testid="demo-tab-${tab}"]`).click({ timeout: 15_000 }).catch(() => undefined);
    await page.waitForFunction(() => (window as unknown as { __ttfc: Record<string, number> }).__ttfc.preview != null || (window as unknown as { __ttfc: Record<string, number> }).__ttfc.cueCard != null, undefined, { timeout: 60_000 });
    await page.screenshot({ path: join(OUT, `ttfc-${name}-preview.png`) });
    await stageReady(page, 600_000).catch(() => undefined);
    await page.waitForTimeout(600);
    await page.screenshot({ path: join(OUT, `ttfc-${name}-ready.png`) });
    const t = await page.evaluate(() => (window as unknown as { __ttfc: Record<string, number> }).__ttfc);
    const first = Math.min(t.preview ?? Infinity, t.cueCard ?? Infinity);
    out[name] = { firstUsefulMs: Math.round(first - t.tap), stageReadyMs: t.ready != null ? Math.round(t.ready - t.tap) : null };
    await ctx.close();
  }
  await browser.close(); close();
  console.log(JSON.stringify(out, null, 1));
}

/** T-POSE (owner playtest 2026-10-27): the library stage on each body a player can wear (?body=, the dev identity override:
 *  the guest's male kit, the female kit, the owner's scan), playing each clip at 390 px — is the body in its bind pose? */
async function tposeJob(): Promise<void> {
  const { url, close } = await serve();
  const browser = await chromium.launch({ executablePath: chromiumExe(), headless: true, args: GL_ARGS });
  const clips = (process.env.CLIPS ?? 'idle_stand,ex_squat,ex_pushup,ex_wall_sit').split(',');
  const bodies = (process.env.BODIES ?? 'male,female,scan').split(',');
  const out: Record<string, unknown> = {};
  for (const body of bodies) for (const clip of clips) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); await page.addInitScript(NAME_SHIM);
    const errors: string[] = []; page.on('pageerror', (e) => errors.push(String(e))); page.on('console', (m) => { if (m.type() === 'error' || /T-?pose|bind pose|FEL-ANIM/i.test(m.text())) errors.push(m.text().slice(0, 240)); });
    await page.goto(`${url}/?w=358&h=268&body=${body}#${/^(muscles|avatar)\./.test(clip) ? clip.replace(/\./g, ':') : `stage:${clip}`}`);   // muscles.<entry>.<side>: the anatomy view
    try { await stageReady(page, 300_000); } catch (e) { errors.push(String(e).slice(0, 200)); }
    const state = await page.evaluate(() => document.querySelector('[data-testid="exercise-stage"]')?.getAttribute('data-state') ?? null);
    await page.waitForTimeout(1500);
    const sample = () => page.evaluate(() => {
      const st = (window as unknown as { __FEL_LIBRARY_STAGE__?: { hero: { skeleton: { bones: { name: string; getTransformNode(): { getAbsolutePosition(): { x: number; y: number; z: number }; computeWorldMatrix(f: boolean): void } | null }[] } }; scene: { animationGroups: { name: string; isPlaying: boolean }[] } } }).__FEL_LIBRARY_STAGE__;
      if (!st) return null;
      const p = (n: string) => { const b = st.hero.skeleton.bones.find((x) => x.name.replace(/_c\d+$/, '').endsWith(n)); const t = b?.getTransformNode(); t?.computeWorldMatrix(true); return t?.getAbsolutePosition() ?? null; };
      const a = p('LeftArm'), e = p('LeftForeArm'), h = p('LeftHand'), hips = p('Hips');
      const arm = a && e ? (Math.acos(Math.max(-1, Math.min(1, (a.y - e.y) / Math.hypot(e.x - a.x, e.y - a.y, e.z - a.z)))) * 180) / Math.PI : null;
      return { armFromDownDeg: arm, hand: h ? [h.x, h.y, h.z] : null, hipsY: hips?.y ?? null, playing: st.scene.animationGroups.filter((g) => g.isPlaying).map((g) => g.name) };
    });
    const s1 = await sample(); await page.waitForTimeout(700); const s2 = await sample();
    const moved = s1?.hand && s2?.hand ? Math.hypot(s1.hand[0] - s2.hand[0], s1.hand[1] - s2.hand[1], s1.hand[2] - s2.hand[2]) : null;
    await page.screenshot({ path: join(OUT, `tpose-${body}-${clip}.png`) });
    out[`${body}:${clip}`] = { state, armFromDownDeg: s1?.armFromDownDeg != null ? Math.round(s1.armFromDownDeg) : null, handMovedCm: moved != null ? Math.round(moved * 100) : null, hipsY: s1?.hipsY, playing: s1?.playing, errors: errors.slice(0, 6) };
    await page.close();
  }
  await browser.close(); close();
  console.log(JSON.stringify(out, null, 1));
}

/** DEMO-SPEED (2026-10-27): the drill surfaces' demo (AvatarDemo, #avatar:<clip>) from mount to its first moving frame, on
 *  the phone profile (PROFILES: rig = 390×844, DPR 3, 4× CPU; none = the same page unthrottled), per body (BODIES: scan =
 *  the owner's scan, male = the guest's kit). Three visits a context: cold (an empty HTTP cache), warm (a new page load,
 *  the HTTP cache warm) and remount (the demo unmounted and mounted again in the same page: a route change and back).
 *  Reads the stage's User Timing marks (fel-stage:*, fel-char:*), the resource timings and the bytes on the wire (CDP). */
async function speedJob(): Promise<void> {
  const { url, close } = await serve();
  const clip = process.env.CLIP ?? 'ex_squat';
  const out: Record<string, unknown> = {};
  // REPS=n repeats each profile × body in a fresh browser profile (the box is shared: one run is noisy)
  const reps = Number(process.env.REPS ?? 1);
  for (let rep = 0; rep < reps; rep++) for (const prof of (process.env.PROFILES ?? 'rig,none').split(',')) for (const body of (process.env.BODIES ?? 'scan,male').split(',')) {
    // a PERSISTENT profile (a disk cache, as a phone's browser has): an incognito context's in-memory cache is small, and
    // measured here it kept neither the GLB nor the big chunks, so its "warm" visit re-downloaded everything
    const profileDir = join(OUT, `profile-${prof}-${body}`);
    rmSync(profileDir, { recursive: true, force: true });
    const ctx = await chromium.launchPersistentContext(profileDir, { executablePath: chromiumExe(), headless: true, args: GL_ARGS, viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
    const page = ctx.pages()[0] ?? await ctx.newPage(); await page.addInitScript(NAME_SHIM);
    const errors: string[] = []; page.on('pageerror', (e) => errors.push(String(e).slice(0, 200))); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); });
    const cdp = await ctx.newCDPSession(page);
    if (prof === 'rig') await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await cdp.send('Network.enable');
    const reqs = new Map<string, string>();
    let wire: Record<string, number> = {};
    cdp.on('Network.requestWillBeSent', (e: { requestId: string; request: { url: string } }) => { reqs.set(e.requestId, e.request.url); });
    cdp.on('Network.loadingFinished', (e: { requestId: string; encodedDataLength: number }) => { const u = reqs.get(e.requestId) ?? '?'; const k = /\.glb$/.test(u) ? u.replace(/^.*\/models\//, 'models/') : /\.js$/.test(u) ? 'js' : /\/api\//.test(u) ? 'api' : 'other'; wire[k] = (wire[k] ?? 0) + e.encodedDataLength; });
    const runs: Record<string, unknown> = {};
    for (const visit of ['cold', 'warm', 'remount'] as const) {
      wire = {}; served = {};
      const t0 = Date.now();
      // CPUPROF=1: a sampled CPU profile of the warm visit (same-origin navigation, so the renderer and its profiler stay)
      const prof1 = process.env.CPUPROF === '1' && visit === 'warm';
      if (prof1) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 200 }); await cdp.send('Profiler.start'); }
      if (visit === 'remount') await page.evaluate(() => (window as unknown as { __rigRemount(): void }).__rigRemount());
      else if (prof1) await page.goto(`${url}/?body=${body}&v=${visit}#avatar:${clip}`);
      else { await page.goto('about:blank'); await page.goto(`${url}/?body=${body}&v=${visit}#avatar:${clip}`); }
      await page.waitForFunction((v) => {
        const mounts = performance.getEntriesByName('rig:mount');
        const ready = performance.getEntriesByName('fel-stage:ready');
        const st = document.querySelector('[data-avatar-state]')?.getAttribute('data-avatar-state');
        return (v !== 'remount' || mounts.length > 1) && (st === 'failed' || (ready.length > 0 && ready[ready.length - 1].startTime > mounts[mounts.length - 1].startTime));
      }, visit, { timeout: 600_000, polling: 100 });
      const wallMs = Date.now() - t0;
      let cpuTop: [string, number][] | undefined;
      let cpuIncl: [string, number][] | undefined;
      if (prof1) {
        const { profile } = await cdp.send('Profiler.stop') as { profile: { nodes: { id: number; callFrame: { functionName: string; url: string; lineNumber: number }; hitCount?: number }[]; startTime: number; endTime: number; samples: number[] } };
        const per = (profile.endTime - profile.startTime) / 1000 / Math.max(1, profile.samples.length);
        const self = new Map<string, number>();
        for (const n of profile.nodes) { if (!n.hitCount) continue; const k = `${n.callFrame.functionName || '(anon)'} ${n.callFrame.url.replace(/^.*\//, '')}:${n.callFrame.lineNumber}`; self.set(k, (self.get(k) ?? 0) + n.hitCount * per); }
        cpuTop = [...self.entries()].sort((a, b) => b[1] - a[1]).slice(0, 45).map(([k, v]) => [k, Math.round(v)]);
        // inclusive: each sample counts once for every distinct function on its stack (where the spawn's time goes)
        const parent = new Map<number, number>();
        for (const n of profile.nodes as unknown as { id: number; children?: number[] }[]) for (const c of n.children ?? []) parent.set(c, n.id);
        const byId = new Map(profile.nodes.map((n) => [n.id, n]));
        const incl = new Map<string, number>();
        for (const sid of profile.samples) {
          const seen = new Set<string>();
          for (let id: number | undefined = sid; id != null; id = parent.get(id)) {
            const n = byId.get(id)!; const fn = n.callFrame.functionName; if (!fn) continue;
            const k = `${fn} ${n.callFrame.url.replace(/^.*\//, '')}:${n.callFrame.lineNumber}`;
            if (!seen.has(k)) { seen.add(k); incl.set(k, (incl.get(k) ?? 0) + per); }
          }
        }
        cpuIncl = [...incl.entries()].sort((a, b) => b[1] - a[1]).slice(0, 80).map(([k, v]) => [k, Math.round(v)]);
      }
      await page.waitForTimeout(500);
      const r = await page.evaluate(() => {
        const mounts = performance.getEntriesByName('rig:mount');
        const m0 = mounts[mounts.length - 1].startTime;
        const marks: Record<string, number> = {};
        for (const e of performance.getEntriesByType('mark')) if (e.startTime >= m0 && /^fel-/.test(e.name)) { const k = e.name.replace(/^fel-(stage|char):/, '').replace(/^fel-warm:/, 'warm-'); if (marks[k] == null) marks[k] = Math.round(e.startTime - m0); }
        const res = (performance.getEntriesByType('resource') as PerformanceResourceTiming[]).filter((e) => e.startTime >= m0 - 5);
        const glb = res.filter((e) => /\.glb$/.test(e.name)).map((e) => ({ file: e.name.replace(/^.*\/models\//, ''), start: Math.round(e.startTime - m0), end: Math.round(e.responseEnd - m0), transferKB: Math.round(e.transferSize / 1024), bodyKB: Math.round(e.encodedBodySize / 1024) }));
        const js = res.filter((e) => /\.js$/.test(e.name));
        const jsEnd = js.length ? Math.round(Math.max(...js.map((e) => e.responseEnd)) - m0) : null;
        return { marks, glb, jsChunks: js.length, jsLastByteMs: jsEnd, state: document.querySelector('[data-avatar-state]')?.getAttribute('data-avatar-state'), sinceNavMs: Math.round(m0) };
      });
      const kb = Object.fromEntries(Object.entries(wire).map(([k, v]) => [k, Math.round(v / 1024)]));
      const sk = Object.fromEntries(Object.entries(served).map(([k, v]) => [k, Math.round(v / 1024)]));
      runs[visit] = { ...r, wallMs, wireKB: kb, wireTotalKB: Object.values(kb).reduce((x, y) => x + y, 0), servedKB: sk, servedTotalKB: Object.values(sk).reduce((x, y) => x + y, 0), ...(cpuTop ? { cpuTop, cpuIncl } : {}) };
      if (process.env.SHOTS === '1') await page.screenshot({ path: join(OUT, `speed-${prof}-${body}-${visit}.jpg`), type: 'jpeg', quality: 70 });
    }
    out[`${prof}:${body}${reps > 1 ? `#${rep}` : ''}`] = { ...runs, errors: errors.filter((e) => !/favicon|404/.test(e)).slice(0, 6) };
    console.error(`[speed] ${prof}:${body}#${rep} done`);
    await ctx.close();
    rmSync(profileDir, { recursive: true, force: true });
  }
  close();
  console.log(JSON.stringify(out, null, 1));
}

async function chunksJob(): Promise<void> {
  // the same split next/dynamic makes: the library page's own code, then the stage (Babylon, the body pipeline) only when
  // a 3D tab opens. Minified, so the numbers are a release build's, not the rig's dev bundle.
  const dir = join(OUT, 'chunks');
  await build({
    entryPoints: { switcher: join(ROOT, 'components/library/library-demo.tsx') }, bundle: true, outdir: dir, format: 'esm', splitting: true, platform: 'browser', minify: true,
    jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"' }, tsconfig: join(ROOT, 'tsconfig.json'), logLevel: 'error', metafile: true,
    external: ['react', 'react-dom', 'next/*', 'lucide-react'],
    loader: { '.png': 'empty', '.jpg': 'empty', '.svg': 'empty', '.woff2': 'empty', '.glb': 'empty', '.wasm': 'empty' },
  }).then((r) => writeFileSync(join(dir, 'meta.json'), JSON.stringify(r.metafile)));
  const rows = readdirSync(dir).filter((f) => f.endsWith('.js')).map((f) => { const b = readFileSync(join(dir, f)); return { file: f, kB: +(b.length / 1024).toFixed(1), gzipKB: +(gzipSync(b).length / 1024).toFixed(1) }; }).sort((a, b) => b.kB - a.kB);
  console.log(JSON.stringify(rows, null, 1));
}

async function measureJob(): Promise<void> {
  // the live rig's joints at a few phases of each clip (world metres): the same numbers the node rig tests read, from the
  // body the stage actually spawned
  const { url, close } = await serve();
  const browser = await chromium.launch({ executablePath: chromiumExe(), headless: true, args: GL_ARGS });
  for (const clip of args) {
    const page = await browser.newPage({ viewport: { width: 420, height: 315 } }); await page.addInitScript(NAME_SHIM);
    await page.goto(`${url}/#stage:${clip}`);
    await stageReady(page);
    for (const f of (process.env.F ?? '0,0.25,0.5').split(',').map(Number)) {
      const r = await page.evaluate(([c, frac]) => {
        const st = (window as unknown as { __FEL_LIBRARY_STAGE__: { scene: { animationGroups: { name: string; from: number; to: number; goToFrame(f: number): void; pause(): void; targetedAnimations: unknown[] }[]; render(): void }; hero: { skeleton: { bones: { name: string; getTransformNode(): { getAbsolutePosition(): { x: number; y: number; z: number }; computeWorldMatrix(f: boolean): void } | null }[] }; root: { position: { x: number; y: number; z: number }; rotation: { y: number } } } } }).__FEL_LIBRARY_STAGE__;
        const g = st.scene.animationGroups.find((x) => x.name === c)!;
        g.goToFrame(g.from + (g.to - g.from) * (frac as number)); g.pause(); st.scene.render();
        const P = (n: string) => { const b = st.hero.skeleton.bones.find((x) => x.name.replace(/^mixamorig:?/, '').replace(/_[a-z]{1,2}\d+$/, '') === n)?.getTransformNode(); if (!b) return null; b.computeWorldMatrix(true); const p = b.getAbsolutePosition(); return [+p.x.toFixed(2), +p.y.toFixed(2), +p.z.toFixed(2)]; };
        return { groups: st.scene.animationGroups.filter((x) => x.name === c).length, rootYaw: st.hero.root.rotation.y, hips: P('Hips'), head: P('Head'), lArm: P('LeftArm'), lHand: P('LeftHand'), rHand: P('RightHand'), lFoot: P('LeftFoot') };
      }, [clip, f] as const);
      console.log(clip, f, JSON.stringify(r));
    }
    await page.close();
  }
  await browser.close(); close();
}

await bundle();
if (job === 'measure') await measureJob();
if (job === 'clips') await clipsJob();
else if (job === 'sheet') await sheetJob();
else if (job === 'muscles') await musclesJob();
else if (job === 'layer') await layerJob();
else if (job === 'ui') await uiJob();
else if (job === 'perf') await perfJob();
else if (job === 'chunks') await chunksJob();
else if (job === 'ttfc') await ttfcJob();
else if (job === 'tpose') await tposeJob();
else if (job === 'speed') await speedJob();
