// lane/made-mp (2026-12-17): the made game's page on a phone — the profile of the budget sweep (390×844 portrait and 844×390
// landscape, DPR 3, touch), a local game with player 2 and bots playing it out. The page draws a 2D canvas: this reads how many WebGL
// contexts it opened (the mobileBudget rows count a WebGL scene's draws; none here means no row is spent), the board's backing size,
// and the frame time over 8 s with 4× CPU throttle. Read-only.
//   SITE=http://127.0.0.1:3939 OUT=<dir> npx tsx scripts/probes/made-mp/phone.mts
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(path.join(process.cwd(), 'package.json'));
const { chromium } = require('playwright-core');
const SITE = process.env.SITE!, OUT = process.env.OUT!;
const exe = process.env.CHROMIUM_EXE ?? '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome';
const br = await chromium.launch({ executablePath: exe, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
const INIT = `(() => { const g = HTMLCanvasElement.prototype.getContext; window.__ctx = []; HTMLCanvasElement.prototype.getContext = function (k, ...a) { window.__ctx.push(String(k)); return g.call(this, k, ...a); };
  window.__frames = []; const raf = window.requestAnimationFrame.bind(window); let last = 0; const tick = (t) => { if (last) window.__frames.push(t - last); last = t; raf(tick); }; raf(tick); })()`;
const R: Record<string, unknown> = {};
for (const [prof, w, h] of [['portrait', 390, 844], ['landscape', 844, 390]] as const) {
  const ctx = await br.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  const errs: string[] = [];
  page.on('pageerror', (e: Error) => errs.push(e.message.slice(0, 200)));
  await page.addInitScript(INIT);
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  page.on('console', (m: any) => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); });
  await page.goto(`${SITE}/made.html?p2=1`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForTimeout(1500);
  await page.evaluate(() => { (window as any).__frames.length = 0; });
  if (!(await page.evaluate(() => !!(window as any).__made))) { R[prof] = { failed: 'no page api', errors: errs }; await ctx.close(); continue; }
  for (let k = 0; k < 16; k++) { await page.evaluate(() => { const m = (window as any).__made; m.aim(-2.4 + Math.random() * 4.8, 1); m.press(); }); await page.waitForTimeout(500); }
  const r = await page.evaluate(() => {
    const f: number[] = (window as any).__frames.slice().sort((a: number, b: number) => a - b);
    const cv = [...document.querySelectorAll('canvas')].map((c) => [c.width, c.height]);
    return { contexts: (window as any).__ctx, canvases: cv, frames: f.length, medianMs: f[Math.floor(f.length / 2)], p95Ms: f[Math.floor(f.length * 0.95)], status: (window as any).__made.status(), seats: (window as any).__made.view()?.score?.seats?.length };
  });
  R[prof] = { ...r, errors: errs };
  await page.screenshot({ path: path.join(OUT, `phone-made-${prof}.jpg`), type: 'jpeg', quality: 80 });
  await ctx.close();
}
fs.writeFileSync(path.join(OUT, 'phone.json'), JSON.stringify(R, null, 1));
console.log(JSON.stringify(R, null, 1));
await br.close();
