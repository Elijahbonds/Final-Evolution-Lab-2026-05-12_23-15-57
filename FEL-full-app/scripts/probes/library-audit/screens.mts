// LIBRARY-AUDIT (2026-12-26, audit only): the exercise library's screens and states, as pictures, at 390×844 and 1440×900.
//   npx tsx scripts/probes/library-audit/screens.mts <outDir> [--sizes=phone,desk] [--only=home,search,…] [--demo="Exercise|Exercise"]     (env REBUILD=1)
// ./entry.tsx (the real LibraryBrowser, sheet and stage over the real data; an athlete's library unless a scene says coach) is
// bundled with esbuild, the app's Tailwind compiled with its own CLI with app/theme.css and the app's fonts, and served with
// public/ into headless Chromium (SwiftShader GL). One browser. No Next, no database, nothing written to the repo.
// Per scene and size: <outDir>/shots/<size>-<scene>.png and the in-page reading (visual-pass AUDIT) in <outDir>/screens.json.
import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, type Page } from 'playwright-core';
import { chromiumExe } from '../_chromium.mts';
import { AUDIT, SIZES, type SizeId } from '../visual-pass/lib.mts';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const APP = path.resolve(HERE, '../../..');
const OUT = path.resolve(process.argv[2] ?? '/tmp/library-audit');
const arg = (k: string) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1];
const SZ = (arg('sizes') ?? 'phone,desk').split(',') as SizeId[];
const ONLY = (arg('only') ?? '').split(',').filter(Boolean);
const SITE = path.join(OUT, 'site'), SHOTS = path.join(OUT, 'shots');
fs.mkdirSync(SITE, { recursive: true }); fs.mkdirSync(SHOTS, { recursive: true });

if (!fs.existsSync(path.join(SITE, 'rig.js')) || process.env.REBUILD === '1') {
  await build({
    entryPoints: [path.join(HERE, 'entry.tsx')], bundle: true, outdir: SITE, entryNames: 'rig', format: 'esm', splitting: true, platform: 'browser',
    jsx: 'automatic', define: { 'process.env.NODE_ENV': '"development"' }, tsconfig: path.join(APP, 'tsconfig.json'), logLevel: 'error', absWorkingDir: APP,
    banner: { js: 'var process = globalThis.process || { env: { NODE_ENV: "development" } };' },
    loader: { '.png': 'empty', '.jpg': 'empty', '.svg': 'empty', '.woff2': 'empty', '.glb': 'empty', '.wasm': 'empty' },
  });
  const tw = path.join(SITE, 'tw.css');
  execFileSync(path.join(APP, 'node_modules/.bin/tailwindcss'), ['-c', path.join(APP, 'tailwind.config.ts'), '-i', path.join(APP, 'app/globals.css'), '-o', tw], { cwd: APP, stdio: 'ignore' });
  const face = (fam: string, file: string, weight: string) => `@font-face{font-family:'${fam}';src:url('/__fonts/${file}') format('woff2');font-weight:${weight};font-display:block}`;
  const fonts = [...['500', '600', '700', '800'].map((w) => face('FEL Barlow', `barlow-condensed-latin-${w}.woff2`, w)), face('FEL Plex', 'ibm-plex-sans-latin-variable.woff2', '400 700'),
    face('FEL Mono', 'jetbrains-mono-latin-variable.woff2', '100 800'), ...['400', '500', '600', '700'].map((w) => face('FEL Chakra', `chakra-petch-latin-${w}.woff2`, w)),
    `:root{--font-display:'FEL Barlow';--font-sans:'FEL Plex';--font-mono:'FEL Mono';--font-chakra:'FEL Chakra'}`].join('\n');
  fs.writeFileSync(path.join(SITE, 'rig.css'), `${fonts}\n${fs.readFileSync(tw, 'utf8')}\n${fs.readFileSync(path.join(APP, 'app/theme.css'), 'utf8')}`);
  fs.mkdirSync(path.join(SITE, '__fonts'), { recursive: true });
  for (const f of fs.readdirSync(path.join(APP, 'app/fonts'))) fs.copyFileSync(path.join(APP, 'app/fonts', f), path.join(SITE, '__fonts', f));
  fs.writeFileSync(path.join(SITE, 'index.html'), '<!doctype html><html lang="en" class="dark"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/rig.css"></head><body class="font-sans min-h-screen bg-[#050505]" style="margin:0;color:#fff"><div id="root"></div><script type="module" src="/rig.js"></script></body></html>');
}

const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.json': 'application/json', '.wasm': 'application/wasm', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.ktx2': 'image/ktx2' };
const server = createServer((req, res) => {
  const p = decodeURIComponent((req.url ?? '/').split('?')[0]);
  const f = [path.join(SITE, p === '/' ? 'index.html' : p), path.join(APP, 'public', p)].find((x) => fs.existsSync(x) && fs.statSync(x).isFile());
  if (!f) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': TYPES[path.extname(f)] ?? 'application/octet-stream', 'cache-control': 'max-age=3600' });
  res.end(fs.readFileSync(f));
});
await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
const url = `http://127.0.0.1:${(server.address() as { port: number }).port}`;

const SEARCH = 'input[aria-label="Search the exercise library"]';
const stageReady = async (page: Page) => { try { await page.waitForFunction(() => document.querySelector('[data-testid="exercise-stage"]')?.getAttribute('data-state') === 'ready', undefined, { timeout: 240_000 }); await page.waitForTimeout(1800); return true; } catch { return false; } };
const open = async (page: Page, q: string) => { await page.fill(SEARCH, q); await page.waitForTimeout(900); await page.locator('[data-testid="library-card"]').first().click(); await page.waitForSelector('[data-testid="library-sheet"]'); };
interface Scene { id: string; query?: string; run: (page: Page) => Promise<void> }
const SCENES: Scene[] = [
  { id: 'home', run: async (p) => { await p.waitForSelector('[data-testid="library-card"]'); } },
  { id: 'home-coach', query: '?viewer=coach', run: async (p) => { await p.waitForSelector('[data-testid="library-card"]'); } },
  { id: 'loading', query: '?slow=1', run: async (p) => { await p.waitForTimeout(2500); } },
  { id: 'search-squat', run: async (p) => { await p.fill(SEARCH, 'squat'); await p.waitForTimeout(900); } },
  { id: 'search-typo', run: async (p) => { await p.fill(SEARCH, 'deadlfit'); await p.waitForTimeout(900); } },
  { id: 'search-lay', run: async (p) => { await p.fill(SEARCH, 'abs'); await p.waitForTimeout(900); } },
  { id: 'search-none', run: async (p) => { await p.fill(SEARCH, 'zzqqxv'); await p.waitForTimeout(900); } },
  { id: 'filters-open', run: async (p) => { await p.waitForSelector('[data-testid="library-card"]'); await p.getByRole('button', { name: /^Filters/ }).click(); await p.waitForTimeout(500); } },
  { id: 'chip-on', run: async (p) => { await p.waitForSelector('[data-testid="library-quick-chips"] button'); await p.locator('[data-testid="library-quick-chips"] button').nth(3).click(); await p.waitForTimeout(700); } },
  { id: 'ask', run: async (p) => { await p.getByRole('tab', { name: 'Ask' }).click(); await p.waitForTimeout(400); } },
  { id: 'ask-answer', run: async (p) => { await p.getByRole('tab', { name: 'Ask' }).click(); await p.fill('input[aria-label="Ask the exercise library"]', 'knee-friendly vertical jump work with no equipment'); await p.keyboard.press('Enter'); await p.waitForSelector('[data-testid="ask-answer"]'); await p.waitForTimeout(500); } },
  { id: 'ask-pain', run: async (p) => { await p.getByRole('tab', { name: 'Ask' }).click(); await p.fill('input[aria-label="Ask the exercise library"]', 'my knee hurts when I squat'); await p.keyboard.press('Enter'); await p.waitForSelector('[data-testid="ask-answer"]'); await p.waitForTimeout(500); } },
  { id: 'sheet-demo', run: async (p) => { await open(p, 'goblet squat'); await stageReady(p); } },
  { id: 'sheet-loading', run: async (p) => { await open(p, 'goblet squat'); await p.waitForTimeout(250); } },
  { id: 'sheet-muscles-front', run: async (p) => { await open(p, 'goblet squat'); await p.locator('[data-testid="demo-tab-muscles"]').click(); await stageReady(p); await p.locator('[data-testid="side-front"]').click(); await p.waitForTimeout(1500); } },
  { id: 'sheet-muscles-back', run: async (p) => { await open(p, 'romanian deadlift'); await p.locator('[data-testid="demo-tab-muscles"]').click(); await stageReady(p); await p.locator('[data-testid="side-back"]').click(); await p.waitForTimeout(1500); } },
  { id: 'sheet-howto', run: async (p) => { await open(p, 'goblet squat'); await stageReady(p); await p.locator('[data-sheet-more]').click(); await p.waitForTimeout(300); await p.locator('[data-testid="library-sheet"]').evaluate((el) => { el.scrollTop = el.scrollHeight; }); await p.waitForTimeout(400); } },
  { id: 'sheet-bench', run: async (p) => { await open(p, 'bench press'); await stageReady(p); } },
  { id: 'sheet-nodemo', run: async (p) => { await p.fill(SEARCH, 'stability ball'); await p.waitForTimeout(900); await p.locator('[data-testid="library-card"][data-moves="0"]').first().click(); await p.waitForSelector('[data-testid="library-sheet"]'); await p.waitForTimeout(800); } },
];

// --demo="Name|Name": open each exercise's card and shoot its demo three times, 0.8 s apart (lane/workout-moves)
// --band="Name|Name": the long-band ways: the partner's button pressed (lane/workout-moves)
for (const name of (arg('band') ?? '').split('|').filter(Boolean)) {
  const id = `band-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`; ONLY.push(id);
  SCENES.push({ id, run: async (p) => { await open(p, name); await stageReady(p); await p.locator('[data-testid="band-partner"], [data-testid="band-anchor"]').last().click(); await p.waitForTimeout(2500); } });
}
for (const [i, name] of (arg('demo') ?? '').split('|').filter(Boolean).entries()) {
  const id = `demo-${i}-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`; ONLY.push(id);
  SCENES.push({ id, run: async (p) => { await open(p, name); await stageReady(p); for (let k = 0; k < 2; k++) { await p.locator('[data-testid="exercise-stage"]').screenshot({ path: path.join(SHOTS, `${id}-${k}.png`) }); await p.waitForTimeout(800); } } });
}

const browser = await chromium.launch({ executablePath: chromiumExe(), headless: true, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] });
const file = path.join(OUT, 'screens.json');
const results: Record<string, unknown> = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
for (const size of SZ) for (const s of SCENES) {
  if (ONLY.length && !ONLY.includes(s.id)) continue;
  const ctx = await browser.newContext({ ...SIZES[size] });
  const page = await ctx.newPage();
  await page.addInitScript('window.__name = window.__name || function (f) { return f; }');
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  page.on('console', (m) => { if (/SKINNING STALL|T-?POSE|no clip/i.test(m.text()) && errors.length < 6) errors.push(`console: ${m.text().slice(0, 160)}`); });
  const t0 = Date.now();
  try {
    await page.goto(`${url}/${s.query ?? ''}`);
    await page.waitForSelector('[data-testid="library-browser"]', { timeout: 60_000 });
    await s.run(page);
  } catch (e) { errors.push(String(e).slice(0, 300)); }
  await page.screenshot({ path: path.join(SHOTS, `${size}-${s.id}.png`) });
  const read = await page.evaluate(`(() => ({ audit: ${AUDIT}, tiles: document.querySelectorAll('[data-testid="library-card"]').length, moving: document.querySelectorAll('[data-testid="library-card"][data-moves="1"]').length,
    from: document.querySelector('[data-testid="library-results"]')?.getAttribute('data-results-from') ?? null, chips: Array.from(document.querySelectorAll('[data-testid="library-quick-chips"] button')).map((b) => b.textContent),
    stage: document.querySelector('[data-testid="exercise-stage"]')?.getAttribute('data-state') ?? null, sheetWords: (document.querySelector('[data-testid="library-sheet"]')?.textContent ?? '').trim().split(/\\s+/).filter(Boolean).length,
    more: Array.from(document.querySelectorAll('[data-testid="library-results"] > button')).map((b) => b.textContent), rig: window.__rig }))()`).catch((e) => ({ failed: String(e).slice(0, 200) }));
  results[`${size}-${s.id}`] = { ...(read as object), errors, ms: Date.now() - t0 };
  console.log(`${size}-${s.id}`, JSON.stringify({ errors, ms: Date.now() - t0 }).slice(0, 300));
  await ctx.close();
  fs.writeFileSync(file, JSON.stringify(results, null, 1));
}
await browser.close(); server.close();
