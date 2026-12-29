// QUALITY-P5 (2026-12-29): before / after pictures of the app's pages at three sizes, with feel switches set from the command.
// The rig is the a11y rig's (scripts/a11y/rig.mts buildRig) over ./entry.tsx: a new account's empty state, no server.
//   npx tsx scripts/probes/quality-p5/shots.mts <outDir> --tag=before --only=profile,train [--sizes=phone,side,desk]
//       [--feel=ui.profileFirst:1] [--full] [--port=3671] [--click='[data-x]']
// Writes <outDir>/<tag>/<size>-<scene>.jpg and <outDir>/<tag>.json (the in-page reading: page height, sideways overflow, small text).
// REBUILD=1 rebuilds the bundle (needed after a source change).
import { chromium } from 'playwright-core';
import { chromiumExe } from '../_chromium.mts';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildRig } from '../../a11y/rig.mts';
import { AUDIT, SIZES, type SizeId } from '../visual-pass/lib.mts';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const APP = path.resolve(HERE, '../../..');
const OUT = path.resolve(process.argv[2] ?? '/tmp/quality-p5');
const arg = (k: string) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const PORT = Number(arg('port') ?? 3671);
const ONLY = (arg('only') ?? 'profile').split(',').filter(Boolean);
const SZ = (arg('sizes') ?? 'phone,side,desk').split(',') as SizeId[];
const TAG = arg('tag') ?? 'shots';
const FEEL = arg('feel') ?? '';
const CLICK = arg('click') ?? '';
const FULL = process.argv.includes('--full');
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

const browser = await chromium.launch({ executablePath: chromiumExe(), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const results: Record<string, unknown>[] = [];
for (const size of SZ) {
  const ctx = await browser.newContext(SIZES[size]);
  for (const scene of ONLY) {
    const page = await ctx.newPage();
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
    try {
      await page.goto(`${base}#${scene}${FEEL ? `?feel=${FEEL}` : ''}`, { waitUntil: 'load', timeout: 60000 });
      await page.waitForFunction(() => !!document.body.dataset.a11yReady || !!document.body.dataset.a11yError, null, { timeout: 45000 });
      const err = await page.evaluate(() => document.body.dataset.a11yError ?? null);
      await page.waitForTimeout(700);
      if (CLICK) { await page.locator(CLICK).first().click({ timeout: 8000 }).catch((e) => console.log('  click failed', String(e).slice(0, 80))); await page.waitForTimeout(500); }
      await page.screenshot({ path: path.join(SHOTS, `${size}-${scene}.jpg`), type: 'jpeg', quality: 84, timeout: 150000, fullPage: FULL });
      const audit = err ? null : await page.evaluate(AUDIT) as { overflowX: number; smallCount: number; docH: number; vh: number };
      results.push({ size, scene, error: err ? String(err).slice(0, 240) : null, errors: errors.slice(0, 3), audit });
      console.log(TAG, size, scene, err ? `ERROR ${String(err).slice(0, 160)}` : `ok docH=${audit!.docH} (${(audit!.docH / audit!.vh).toFixed(2)} screens) overflowX=${audit!.overflowX} small=${audit!.smallCount}`);
    } catch (e) { results.push({ size, scene, error: String(e).slice(0, 200) }); console.log(TAG, size, scene, 'FAILED', String(e).slice(0, 120)); }
    await page.close();
  }
  await ctx.close();
}
fs.writeFileSync(path.join(OUT, `${TAG}.json`), JSON.stringify(results, null, 1));
await browser.close();
stop();
