// QUALITY-P6 (2026-12-29): before / after of the app's pages for the quality plan's "nothing visible changed" items (Q2) and its
// switched items (Q15, Q16). The rig is the a11y rig's (scripts/a11y/rig.mts buildRig) over ./entry.tsx: every page of
// ../visual-pass/screens-entry.tsx as a new account sees it, no server.
//   npx tsx scripts/probes/quality-p6/shots.mts <outDir> --tag=before [--only=landing,play] [--sizes=phone,desk]
//       [--feel=ui.kitButtons:1] [--port=3681]
// Per scene and size it writes, under <outDir>/<tag>/:
//   <size>-<scene>.png    the whole page, motion frozen
//   <size>-<scene>.json   every element's painted colours, face, size and box (the computed styles), in document order
// and <outDir>/<tag>.json: each picture's sha256 and the page's reading. ./compare.mts sets two tags side by side.
// REBUILD=1 rebuilds the bundle (needed after a source change).
import { chromium } from 'playwright-core';
import { chromiumExe } from '../_chromium.mts';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildRig } from '../../a11y/rig.mts';
import { SIZES, type SizeId } from '../visual-pass/lib.mts';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const APP = path.resolve(HERE, '../../..');
const OUT = path.resolve(process.argv[2] ?? '/tmp/quality-p6');
const arg = (k: string) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const PORT = Number(arg('port') ?? 3681);
const ALL = [...fs.readFileSync(path.join(HERE, '../visual-pass/screens-entry.tsx'), 'utf8').matchAll(/^ {2}'?([\w-]+)'?: \{ path: /gm)].map((m) => m[1]!);
const ONLY = arg('only') ? arg('only')!.split(',').filter(Boolean) : ALL;
const SZ = (arg('sizes') ?? 'phone,desk').split(',') as SizeId[];
const TAG = arg('tag') ?? 'shots';
const FEEL = arg('feel') ?? '';
const SITE = path.join(OUT, 'site');
const SHOTS = path.join(OUT, TAG);
fs.mkdirSync(SHOTS, { recursive: true });

if (!fs.existsSync(path.join(SITE, 'pages.js')) || process.env.REBUILD === '1') {
  await buildRig(SITE, { entry: path.join(HERE, 'entry.tsx'), fontBase: '/__fonts' });
  fs.mkdirSync(path.join(SITE, '__fonts'), { recursive: true });
  for (const f of fs.readdirSync(path.join(APP, 'app/fonts'))) fs.copyFileSync(path.join(APP, 'app/fonts', f), path.join(SITE, '__fonts', f));
  const html = path.join(SITE, 'index.html'); const h = fs.readFileSync(html, 'utf8');
  if (!h.includes('data-vp-game-surface')) fs.writeFileSync(html, h.replace('</head>', () => `<style data-vp-game-surface>${fs.readFileSync(path.join(APP, 'app/game-surface.css'), 'utf8')}</style></head>`));
  console.log('built', (fs.statSync(path.join(SITE, 'pages.js')).size / 1e6).toFixed(1), 'MB');
}
const server = spawn(process.execPath, [path.join(APP, 'scripts/probes/hoops-gap/serve.mjs'), SITE, String(PORT)], { stdio: 'ignore' });
const stop = () => { try { server.kill(); } catch { /* gone */ } };
process.on('exit', stop);
const base = `http://127.0.0.1:${PORT}/index.html`;
for (let i = 0; i < 40; i++) { try { if ((await fetch(base)).ok) break; } catch { /* not yet */ } await new Promise((r) => setTimeout(r, 250)); }

/** Every element's painted look, in document order. Class names are left out on purpose: a rename must not show here. */
const STYLES = `(() => {
  const P = ['color', 'backgroundColor', 'backgroundImage', 'borderTopColor', 'borderRightColor', 'borderBottomColor', 'borderLeftColor', 'borderTopWidth', 'borderTopLeftRadius',
    'outlineColor', 'boxShadow', 'fill', 'stroke', 'opacity', 'fontFamily', 'fontSize', 'fontWeight', 'letterSpacing', 'lineHeight', 'textTransform', 'paddingTop', 'paddingLeft', 'display'];
  const out = [];
  for (const el of document.body.querySelectorAll('*')) {
    if (el.tagName === 'SCRIPT' || el.tagName === 'STYLE') continue;
    const s = getComputedStyle(el); const r = el.getBoundingClientRect();
    out.push(el.tagName + '|' + P.map((p) => s[p]).join('|') + '|' + [r.x, r.y, r.width, r.height].map((n) => Math.round(n * 10) / 10).join(','));
  }
  return out;
})()`;

const browser = await chromium.launch({ executablePath: chromiumExe(), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const results: Record<string, unknown>[] = [];
for (const size of SZ) {
  const ctx = await browser.newContext({ ...SIZES[size], reducedMotion: 'reduce' });
  for (const scene of ONLY) {
    const page = await ctx.newPage();
    try {
      await page.goto(`${base}#${scene}${FEEL ? `?feel=${FEEL}` : ''}`, { waitUntil: 'load', timeout: 60000 });
      await page.waitForFunction(() => !!document.body.dataset.a11yReady || !!document.body.dataset.a11yError, null, { timeout: 45000 });
      const err = await page.evaluate(() => document.body.dataset.a11yError ?? null);
      await page.addStyleTag({ content: '*, *::before, *::after { animation: none !important; transition: none !important; caret-color: transparent !important; }' });
      await page.waitForTimeout(900);
      const png = await page.screenshot({ type: 'png', timeout: 150000, fullPage: true });
      fs.writeFileSync(path.join(SHOTS, `${size}-${scene}.png`), png);
      const styles = await page.evaluate(STYLES) as string[];
      fs.writeFileSync(path.join(SHOTS, `${size}-${scene}.json`), JSON.stringify(styles));
      const buttons = await page.evaluate(() => document.querySelectorAll('button').length);
      results.push({ size, scene, error: err ? String(err).slice(0, 240) : null, sha: createHash('sha256').update(png).digest('hex'), elements: styles.length, buttons });
      console.log(TAG, size, scene, err ? `ERROR ${String(err).slice(0, 160)}` : `ok elements=${styles.length} buttons=${buttons}`);
    } catch (e) { results.push({ size, scene, error: String(e).slice(0, 200) }); console.log(TAG, size, scene, 'FAILED', String(e).slice(0, 120)); }
    await page.close();
  }
  await ctx.close();
}
fs.writeFileSync(path.join(OUT, `${TAG}.json`), JSON.stringify(results, null, 1));
await browser.close();
stop();
