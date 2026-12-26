// OUTFITS rig (2026-12-26). Bundles ./entry.ts with esbuild (no next dev or build), serves it with the hoops-gap static server (which
// also serves public/), and runs a job script against window.__OF. A job is a module exporting `run(ctx)`; see ./jobs/ (plain .ts, so they may import the app's modules by name).
//   JOB=<name> OUT=<dir> [TIER=desktop|mobile] [FEEL=<json>] [W=..] [H=..] [PORT=3961] npx tsx scripts/probes/outfits/rig.mts
// Pictures are JPG/PNG under OUT; numbers in OUT/<job>.json. The bundle folder is deleted on exit. Stop it by its own PID only.
import { chromium, type Page } from 'playwright-core';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromiumExe } from '../_chromium.mts';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const APP = path.resolve(HERE, '../../..');
const OUT = process.env.OUT ?? '/tmp/outfits';
const JOB = process.env.JOB ?? 'sheet';
const PORT = Number(process.env.PORT ?? 3961);
const SITE = path.join(OUT, `site-${process.pid}`);
fs.mkdirSync(SITE, { recursive: true });

const esbuild = createRequire(path.join(APP, 'package.json'))('esbuild');
await esbuild.build({
  absWorkingDir: APP, entryPoints: [path.join(HERE, 'entry.ts')], bundle: true, minify: true, format: 'iife', platform: 'browser', target: 'es2020',
  tsconfig: path.join(APP, 'tsconfig.json'), define: { 'process.env.NODE_ENV': '"production"' },
  banner: { js: 'window.process=window.process||{env:{NODE_ENV:"production"}};' },
  loader: { '.glb': 'dataurl', '.png': 'dataurl', '.jpg': 'dataurl', '.wasm': 'dataurl' }, logLevel: 'error', outfile: path.join(SITE, 'of.js'),
});
fs.writeFileSync(path.join(SITE, 'of.html'), '<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;height:100%;overflow:hidden;background:#0b0d12}canvas{width:100%;height:100%;display:block}</style></head><body><canvas id="c"></canvas><script src="of.js"></script></body></html>');
const server = spawn(process.execPath, [path.join(APP, 'scripts/probes/hoops-gap/serve.mjs'), SITE, String(PORT)], { stdio: 'ignore' });
const cleanup = (): void => { try { server.kill(); } catch { /* gone */ } try { fs.rmSync(SITE, { recursive: true, force: true }); } catch { /* gone */ } };
process.on('exit', cleanup);
process.on('SIGTERM', () => { cleanup(); process.exit(143); });
const base = `http://127.0.0.1:${PORT}/of.html`;
for (let i = 0; i < 40; i++) { try { if ((await fetch(base)).ok) break; } catch { /* not yet */ } await new Promise((r) => setTimeout(r, 250)); }

const browser = await chromium.launch({ executablePath: chromiumExe(), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
export interface Ctx {
  out: string;
  /** a fresh page on the bundle: tier, feel-panel values, viewport */
  open(o?: { tier?: 'desktop' | 'mobile'; feel?: Record<string, number>; w?: number; h?: number; bg?: string }): Promise<Page>;
  /** call window.__OF.<fn>(...args) */
  of<T = unknown>(page: Page, fn: string, ...args: unknown[]): Promise<T>;
  /** the canvas as a PNG buffer */
  shot(page: Page): Promise<Buffer>;
}
const ctx: Ctx = {
  out: OUT,
  async open(o = {}) {
    const c = await browser.newContext({ viewport: { width: o.w ?? Number(process.env.W ?? 640), height: o.h ?? Number(process.env.H ?? 800) }, deviceScaleFactor: 1 });
    const page = await c.newPage();
    page.on('pageerror', (e) => console.log('pageerror', String(e).slice(0, 300)));
    const feel = { ...(process.env.FEEL ? JSON.parse(process.env.FEEL) : {}), ...(o.feel ?? {}) };
    await page.goto(`${base}?tier=${o.tier ?? process.env.TIER ?? 'desktop'}&feel=${encodeURIComponent(JSON.stringify(feel))}`);
    if (o.bg) await page.addStyleTag({ content: `html,body{background:${o.bg} !important}` });
    await page.waitForFunction('window.__OF && window.__OF.ready', undefined, { timeout: 120_000 });
    return page;
  },
  of: (page, fn, ...args) => page.evaluate(([f, a]) => (window as unknown as { __OF: Record<string, (...x: unknown[]) => unknown> }).__OF[f as string](...(a as unknown[])), [fn, args] as const) as Promise<never>,
  shot: (page) => page.locator('#c').screenshot({ type: 'png', omitBackground: false }),
};
try {
  const job = await import(pathToFileURL(path.join(HERE, 'jobs', `${JOB}.ts`)).href) as { run(c: Ctx): Promise<unknown> };
  const res = await job.run(ctx);
  if (res !== undefined) fs.writeFileSync(path.join(OUT, `${JOB}${process.env.TAG ? `-${process.env.TAG}` : ''}.json`), JSON.stringify(res, null, 1));
} finally { await browser.close(); cleanup(); }
process.exit(0);
