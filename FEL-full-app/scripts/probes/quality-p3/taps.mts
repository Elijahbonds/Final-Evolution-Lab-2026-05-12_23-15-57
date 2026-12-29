// taps — QUALITY-PLAN phase 3, the owner's "Yes, all four to 44 px" (2026-12-26). For each small control: the box that is DRAWN, and
// the box that takes a TAP (found by asking the page what is under points 22 px either side of the control's centre). The drawn
// size is meant not to change; the tap box is meant to be at least 44 px.
//
//   npx tsx scripts/probes/quality-p3/taps.mts <outDir> --site=<tag>      (a site states.mts has already built)
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { chromiumExe } from '../_chromium.mts';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const APP = path.resolve(HERE, '../../..');
const OUT = path.resolve(process.argv[2] ?? 'tmp/quality-p3');
const arg = (k: string) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1];
const SITE = path.join(OUT, `site-${arg('site') ?? 'after'}`);
const PORT = 4791;

const server = spawn(process.execPath, [path.join(APP, 'scripts/probes/hoops-gap/serve.mjs'), SITE, String(PORT)], { stdio: 'ignore' });
process.on('exit', () => { try { server.kill(); } catch { /* gone */ } });
const base = `http://127.0.0.1:${PORT}/index.html`;
for (let i = 0; i < 40; i++) { try { if ((await fetch(base)).ok) break; } catch { /* not yet */ } await new Promise((r) => setTimeout(r, 250)); }

/** Where to look, and what to measure there. */
const CASES: { scene: string; wait: string; pick: string; name: string }[] = [
  { scene: 'threepoint?feel=ui.oneStartCard:0', wait: 'text=/tap to start/i', pick: '[aria-label^="Shot input"], [aria-label^="Practice rack"], [aria-label*="oney rack"]', name: '3-Point shot picker' },
  { scene: 'onevone?feel=ui.oneStartCard:0', wait: 'text=/tap to start/i', pick: 'button[data-fel-body-play]', name: 'Play with your body' },
];

const browser = await chromium.launch({ executablePath: chromiumExe(), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
for (const c of CASES) {
  const page = await ctx.newPage();
  try {
    await page.goto(`${base}#${c.scene}`, { waitUntil: 'load', timeout: 90000 });
    await page.locator(c.wait).first().waitFor({ state: 'visible', timeout: 240000 });
    await page.waitForTimeout(1200);
    // a string, not a function: the bundler's helpers do not exist inside the page
    const rows = await page.evaluate(`(() => [...document.querySelectorAll(${JSON.stringify(c.pick)})].slice(0, 8).map((el) => {
      el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(); const under = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const hit = (x, y) => { const h = document.elementFromPoint(x, y); return !!h && (h === el || el.contains(h)); };
      const reach = (dx, dy) => { let n = 0; while (n < 60 && hit(cx + dx * (n + 1), cy + dy * (n + 1))) n++; return n; };
      return { label: (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 28), at: [Math.round(r.left), Math.round(r.top)], under: under ? (under.tagName + '.' + String(under.className).slice(0, 40)) : null, drawn: [Math.round(r.width), Math.round(r.height)], tap: [reach(-1, 0) + reach(1, 0) + 1, reach(0, -1) + reach(0, 1) + 1] };
    }))()`);
    console.log(c.name, JSON.stringify(rows));
  } catch (e) { console.log(c.name, 'FAILED', String(e).slice(0, 160)); }
  await page.close();
}
await browser.close().catch(() => {});
process.exit(0);
