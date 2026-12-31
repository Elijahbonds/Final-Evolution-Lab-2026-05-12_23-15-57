// VISUAL-PASS (2026-12-25, audit only): the 2D screens with no server and no database, at three sizes.
// The a11y rig's builder (scripts/a11y/rig.mts buildRig: the REAL page modules, Next / session / database stubbed, every API
// answering empty) over ./screens-entry.tsx's wider list, served with public/ by scripts/probes/hoops-gap/serve.mjs.
// What it shows is a NEW ACCOUNT'S EMPTY STATE of each screen; a screen that needs Babylon or real rows is listed as an error.
//   npx tsx scripts/probes/visual-pass/screens-static.mts <outDir> [--only=a,b] [--sizes=phone,side,desk] [--port=3615]
//   … --babylon                                               bundle the engine too (the start-card scenes card-<mode> need it)
//   … --full                                                  the whole page instead of the first viewport
//   … --entry=games --waits=25,60,95 --tap='tap to start'     ./games-entry.tsx (Babylon bundled): the game shells; pictures at those seconds
// Writes <outDir>/static/<size>-<scene>.jpg (the first viewport) and <outDir>/screens-static.json (the in-page reading).
import { chromium } from 'playwright-core';
import { chromiumExe } from '../_chromium.mts';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildRig } from '../../a11y/rig.mts';
import { AUDIT, SIZES, type SizeId } from './lib.mts';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const APP = path.resolve(HERE, '../../..');
const OUT = path.resolve(process.argv[2] ?? '/tmp/visual-pass');
const arg = (k: string) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1];
const PORT = Number(arg('port') ?? 3615);
const ONLY = (arg('only') ?? '').split(',').filter(Boolean);
const SZ = ((arg('sizes') ?? 'phone,side,desk').split(',')) as SizeId[];
const ENTRY = arg('entry') ?? 'screens';   // screens | games (Babylon bundled)
const WAITS = (arg('waits') ?? '').split(',').filter(Boolean).map(Number);   // extra pictures at these seconds after ready (a game loading)
const FULL = process.argv.includes('--full');   // the whole page, not the first viewport (a section under the fold: what did a change hide?)
const TAP = arg('tap') ?? '';   // a button's name (regex) to press after the first wait
const FEEL = process.argv.find((a) => a.startsWith('--feel='))?.slice(7) ?? '', TAG = arg('tag') ?? '';   // feel-panel values for the pages (games-entry.tsx reads the same), a mark on the file names
const SITE = path.join(OUT, `site-${ENTRY}`);
const SHOTS = path.join(OUT, ENTRY === 'screens' ? 'static' : ENTRY);
fs.mkdirSync(SHOTS, { recursive: true });

if (!fs.existsSync(path.join(SITE, 'pages.js')) || process.env.REBUILD === '1') {
  await buildRig(SITE, { entry: path.join(HERE, `${ENTRY}-entry.tsx`), fontBase: '/__fonts', ...(ENTRY === 'games' || process.argv.includes('--babylon') ? { external: ['@mediapipe/tasks-vision'] } : {}) });
  fs.mkdirSync(path.join(SITE, '__fonts'), { recursive: true });
  for (const f of fs.readdirSync(path.join(APP, 'app/fonts'))) fs.copyFileSync(path.join(APP, 'app/fonts', f), path.join(SITE, '__fonts', f));
  // VISUAL-PASS-2: the a11y rig's page has Tailwind and theme.css only; the app's layout also loads app/game-surface.css (the
  // phone game surface: where the shell's corner buttons, the HUD frame and the touch deck go). Without it pass 1's sideways
  // game shots were not the game's layout. Every stylesheet app/layout.tsx imports is on the page now.
  { const html = path.join(SITE, 'index.html'); const h = fs.readFileSync(html, 'utf8'); if (!h.includes('data-vp-game-surface')) fs.writeFileSync(html, h.replace('</head>', () => `<style data-vp-game-surface>${['app/phase7-glass.css', 'app/styles/visual-v2-glass.css'].map((f) => fs.readFileSync(path.join(APP, f), 'utf8')).join('\n')}
${fs.readFileSync(path.join(APP, 'app/game-surface.css'), 'utf8')}</style></head>`)); }
  console.log('built', (fs.statSync(path.join(SITE, 'pages.js')).size / 1e6).toFixed(1), 'MB');
}
const server = spawn(process.execPath, [path.join(APP, 'scripts/probes/hoops-gap/serve.mjs'), SITE, String(PORT)], { stdio: 'ignore' });
const stop = () => { try { server.kill(); } catch { /* gone */ } };
process.on('exit', stop);
const base = `http://127.0.0.1:${PORT}/index.html`;
for (let i = 0; i < 40; i++) { try { if ((await fetch(base)).ok) break; } catch { /* not yet */ } await new Promise((r) => setTimeout(r, 250)); }

const browser = await chromium.launch({ executablePath: chromiumExe(), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const results: Record<string, unknown>[] = [];
let scenes: string[] = ONLY;
for (const size of SZ) {
  const ctx = await browser.newContext(SIZES[size]);
  if (!scenes.length) {
    const p = await ctx.newPage(); await p.goto(`${base}#__list`);
    await p.waitForFunction(() => !!(window as unknown as { __SCENES?: unknown }).__SCENES || !!document.body.dataset.a11yError, null, { timeout: 60000 });
    scenes = await p.evaluate(() => (window as unknown as { __SCENES: string[] }).__SCENES ?? []); await p.close();
  }
  for (const scene of scenes) {
    const page = await ctx.newPage();
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
    try {
      await page.goto(`${base}#${scene}${FEEL ? `?feel=${FEEL}` : ''}`, { waitUntil: 'load', timeout: 60000 });
      await page.waitForFunction(() => !!document.body.dataset.a11yReady || !!document.body.dataset.a11yError, null, { timeout: 45000 });
      const err = await page.evaluate(() => document.body.dataset.a11yError ?? null);
      await page.waitForTimeout(700);
      const file = path.join(SHOTS, `${TAG ? TAG + '-' : ''}${size}-${scene}.jpg`);
      await page.screenshot({ path: file, type: 'jpeg', quality: 82, timeout: 150000, fullPage: FULL });
      let prev = 0;
      for (const [wi, w] of WAITS.entries()) {
        // a game's pre-game card is pictured at the first wait, then tapped away so the later waits show play and its HUD
        if (wi === 1 && TAP) { const b = page.getByText(new RegExp(TAP, 'i')).first(); await (SIZES[size].hasTouch ? b.tap({ timeout: 25000, force: true }) : b.click({ timeout: 25000, force: true })).catch((e) => console.log('  tap failed', String(e).slice(0, 80))); }
        await page.waitForTimeout((w - prev) * 1000); prev = w; await page.screenshot({ path: path.join(SHOTS, `${size}-${scene}-${w}s.jpg`), type: 'jpeg', quality: 84, timeout: 150000 }); }
      const audit = err ? null : await page.evaluate(AUDIT);
      results.push({ size, scene, error: err ? String(err).slice(0, 240) : null, errors: errors.slice(0, 3), audit });
      console.log(size, scene, err ? `ERROR ${String(err).slice(0, 100)}` : `ok overflowX=${(audit as { overflowX: number }).overflowX} small=${(audit as { smallCount: number }).smallCount} lowC=${(audit as { lowContrastCount: number }).lowContrastCount}`);
    } catch (e) { results.push({ size, scene, error: String(e).slice(0, 200) }); console.log(size, scene, 'FAILED', String(e).slice(0, 120)); }
    await page.close();
    fs.writeFileSync(path.join(OUT, `screens-${ENTRY}.json`), JSON.stringify(results, null, 1));
  }
  await ctx.close();
}
await browser.close();
stop();
