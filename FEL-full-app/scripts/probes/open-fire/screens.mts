// OPEN-FIRE screens (lane/open-fire): the real story page: the move list, why a press did nothing, and the trainer, on a phone upright and
// sideways and on a desk. Touch where the size is a phone.   npx tsx scripts/probes/open-fire/screens.mts <out> [--sizes=phone,side,desk]
import { chromium } from 'playwright-core';
import { createRequire } from 'node:module';
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromiumExe } from '../_chromium.mts';

const HERE = path.dirname(fileURLToPath(import.meta.url)), APP = path.resolve(HERE, '../../..'), OUT = path.resolve(process.argv[2]), PORT = 4003;
const sizes = (process.argv.find((a) => a.startsWith('--sizes='))?.split('=')[1] ?? 'phone,side,desk').split(',');
const SITE = path.join(OUT, 'site'), PAGE = path.join(SITE, 'play/adventure');
fs.mkdirSync(PAGE, { recursive: true });
await createRequire(path.join(APP, 'package.json'))('esbuild').build({
  absWorkingDir: APP, entryPoints: [path.join(HERE, 'screens-entry.tsx')], bundle: true, minify: true, format: 'iife', platform: 'browser', target: 'es2020', tsconfig: path.join(APP, 'tsconfig.json'), jsx: 'automatic',
  define: { 'process.env.NODE_ENV': '"production"' }, banner: { js: 'window.process=window.process||{env:{NODE_ENV:"production"}};' }, loader: { '.glb': 'dataurl', '.png': 'dataurl', '.jpg': 'dataurl', '.wasm': 'dataurl' }, logLevel: 'error', outfile: path.join(SITE, 's.js'),
});
execFileSync(path.join(APP, 'node_modules/.bin/tailwindcss'), ['-c', path.join(APP, 'tailwind.config.ts'), '-i', path.join(APP, 'app/globals.css'), '-o', path.join(SITE, 's.css')], { cwd: APP, stdio: 'ignore' });
fs.writeFileSync(path.join(PAGE, 'index.html'), '<!doctype html><html class="dark"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/s.css"></head><body style="margin:0;background:#000"><div id="root"></div><script src="/s.js"></script></body></html>');
const server = spawn(process.execPath, [path.join(APP, 'scripts/probes/hoops-gap/serve.mjs'), SITE, String(PORT)], { stdio: 'ignore' });
process.on('exit', () => { server.kill(); });
const U = `http://127.0.0.1:${PORT}/play/adventure/index.html`;
for (let i = 0; i < 40; i++) { try { if ((await fetch(U)).ok) break; } catch { /* not yet */ } await new Promise((r) => setTimeout(r, 200)); }
const VIEW: Record<string, object> = {
  phone: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }, side: { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }, desk: { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 },
};
const browser = await chromium.launch({ executablePath: chromiumExe(), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
await Promise.all(sizes.map(async (size) => {
  const page = await (await browser.newContext(VIEW[size])).newPage(), errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  await page.addInitScript('window.__name = (f) => f');
  const shot = async (n: string) => { await page.waitForTimeout(250); await page.screenshot({ path: path.join(OUT, `${size}-${n}.jpg`), type: 'jpeg', quality: 72 }); };
  const feel = encodeURIComponent(JSON.stringify({ 'story.trainer': 1, 'combat.stickStrikesV1': 1 }));
  await page.goto(`${U}?after=ch02&feel=${feel}`, { waitUntil: 'load' });
  await page.waitForSelector('[data-testid="adventure-start"]:not([disabled])', { timeout: 75000 })
    .catch(async (e) => { await shot('failed'); console.log(size, 'NO START', errors, (await page.evaluate('document.body.innerText') as string).slice(0, 300)); throw e; });
  const toggle = page.getByTestId('adventure-controls-toggle');
  if (await toggle.count()) { await toggle.click(); await shot('moves'); const box = page.getByTestId('adventure-moves'); await box.evaluate((e) => { e.scrollTop = e.scrollHeight * 0.45; }); await shot('moves2'); await toggle.click().catch(() => {}); }
  await page.getByTestId('adventure-start').click();
  await page.waitForFunction('window.__FEL_DEV__?.scene?.metadata?.adventure?.session', null, { timeout: 60000 });
  await page.waitForTimeout(3000);
  const note = () => page.getByTestId('adventure-note').textContent({ timeout: 3000 }).catch(() => null);
  const game = (js: string) => page.evaluate(`(() => { const a = window.__FEL_DEV__.scene.metadata.adventure, s = a.session, h = s.host, p = h.player; ${js} })()`);
  const press = async (dir: string) => { await page.keyboard.press(dir, { delay: 120 }); await page.waitForTimeout(500); };
  await press('2'); console.log(size, 'FUSE:', await note()); await shot('note');
  await game(`p.pos.x = 10.2; p.pos.y = 0; p.pos.z = -13.2; p.vel.x = p.vel.z = 0; p.facingYaw = Math.PI * 1.2; h.movement.reset(p.id);`);
  await page.waitForTimeout(1500); console.log(size, 'BESIDE:', await note()); await shot('trainer');
  // the note never lies on a button
  console.log(size, 'NOTE OVER BUTTONS:', await page.evaluate(() => { const n = document.querySelector('[data-testid="adventure-note"]')!.getBoundingClientRect(); return [...document.querySelectorAll('button, [role="button"], [aria-label]')].filter((b) => { const r = b.getBoundingClientRect(); return r.width > 0 && r.width < 200 && r.left < n.right && r.right > n.left && r.top < n.bottom && r.bottom > n.top; }).map((b) => (b.getAttribute('aria-label') ?? b.textContent ?? '').slice(0, 20)); }));
  await press('1'); console.log(size, 'LESSON:', await note()); await shot('learned');
  console.log(size, 'known', await game('return h.loadout.known.join(" ") + " | " + h.loadout.equipped.join(" ")'), errors.length ? errors : '');
}));
await browser.close(); server.kill(); process.exit(0);
