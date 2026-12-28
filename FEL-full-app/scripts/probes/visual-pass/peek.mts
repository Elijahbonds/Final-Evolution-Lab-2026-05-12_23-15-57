// VISUAL-PASS-3: open one scene of a built rig site, run a snippet in the page, take a picture. For looking closer at one screen.
//   npx tsx scripts/probes/visual-pass/peek.mts <siteDir> <scene> <size> <outJpg> [--wait=8] [--port=3660] [--eval='js'] [--init='js'] [--click='text'] [--full=1]
import { chromium } from 'playwright-core';
import { chromiumExe } from '../_chromium.mts';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SIZES, type SizeId } from './lib.mts';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const APP = path.resolve(HERE, '../../..');
const [site, scene, size, out] = process.argv.slice(2);
const arg = (k: string) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const PORT = Number(arg('port') ?? 3660);
// the game surface's stylesheet is re-read on every run (see hud-geom.mts)
{ const html = path.join(site, 'index.html'); const h = fs.readFileSync(html, 'utf8').replace(/<style data-vp-game-surface>[\s\S]*?<\/style>/, ''); fs.writeFileSync(html, h.replace('</head>', () => `<style data-vp-game-surface>${fs.readFileSync(path.join(APP, 'app/game-surface.css'), 'utf8')}</style></head>`)); }
const server = spawn(process.execPath, [path.join(APP, 'scripts/probes/hoops-gap/serve.mjs'), site, String(PORT)], { stdio: 'ignore' });
process.on('exit', () => { try { server.kill(); } catch { /* gone */ } });
const base = `http://127.0.0.1:${PORT}/index.html`;
for (let i = 0; i < 40; i++) { try { if ((await fetch(base)).ok) break; } catch { /* not yet */ } await new Promise((r) => setTimeout(r, 250)); }
const browser = await chromium.launch({ executablePath: chromiumExe(), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext(SIZES[size as SizeId]);
const page = await ctx.newPage();
page.on('pageerror', (e) => console.log('pageerror', String(e).slice(0, 300)));
if (arg('init')) await page.addInitScript(arg('init')!);
await page.goto(`${base}#${scene}`, { waitUntil: 'load', timeout: 90000 });
await page.waitForFunction(() => !!document.body.dataset.a11yReady || !!document.body.dataset.a11yError, null, { timeout: 90000 });
console.log('error:', await page.evaluate(() => document.body.dataset.a11yError ?? null));
await page.waitForTimeout(Number(arg('wait') ?? 8) * 1000);
for (const c of (arg('click') ?? '').split('|').filter(Boolean)) { const b = c.startsWith('@') ? page.locator(c.slice(1)).first() : page.getByText(new RegExp(c, 'i')).first(); await (SIZES[size as SizeId].hasTouch ? b.tap({ timeout: 20000, force: true }) : b.click({ timeout: 20000, force: true })).catch((e) => console.log('click failed', c, String(e).slice(0, 100))); await page.waitForTimeout(Number(arg('after') ?? 2) * 1000); }
if (arg('eval')) console.log(JSON.stringify(await page.evaluate(arg('eval')!), null, 1));
await page.screenshot({ path: out, type: 'jpeg', quality: 88, timeout: 240000, fullPage: arg('full') === '1' });
await browser.close();
server.kill();
