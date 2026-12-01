// SANCTUARY page rig (lane/sanctuary-calls, 2026-12-01; the owner's picks of that day). The REAL page (./page-entry.tsx: the
// SanctuaryStage React component on the real ModeHarness), bundled with esbuild (production; never next dev / build), its Tailwind
// compiled from the app's config, served with the hoops-gap static server on this lane's port (3997), played as a PHONE (390×844,
// DPR 2, touch) on a device whose partner is grown (?grown=1). Each step is checked and pictured:
//   1. walk up to your partner (the probe seam drives the player) → its care card;
//   2. open the partner card → the look picker (colours and accessories, opened by hearts) and the rebirth panel;
//   3. pick a colour and an accessory (4 hearts open them all) → the device save holds them (sanctuary.look), the colour marked;
//   4. rebirth: "Start over…" → the warning (it says the story too) → "Yes, start over" → the save's partner is a baby (stage 0),
//      its name and bond kept, the record counted (sanctuary.rebirth), nothing done before the confirm.
// Prints one JSON verdict and writes page-rig.json + the pictures into OUT. Run under the shared browser gate:
//   /home/user/wt/gate-run.sh 900 npx tsx scripts/probes/sanctuary/page-rig.mts      (OUT=<dir>, PORT=3997)
import { chromium, type Page } from 'playwright-core';
import { createRequire } from 'node:module';
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromiumExe } from '../_chromium.mts';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const APP = path.resolve(HERE, '../../..');
const OUT = process.env.OUT ?? '/tmp/sanctuary-page-rig';
const PORT = Number(process.env.PORT ?? 3997);
const SITE = path.join(OUT, 'site');
const PAGE_DIR = path.join(SITE, 'play/sanctuary');
fs.mkdirSync(PAGE_DIR, { recursive: true });
const esbuild = createRequire(path.join(APP, 'package.json'))('esbuild');
await esbuild.build({
  absWorkingDir: APP, entryPoints: [path.join(HERE, 'page-entry.tsx')], bundle: true, minify: true, format: 'iife', platform: 'browser', target: 'es2020',
  tsconfig: path.join(APP, 'tsconfig.json'), jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"' },
  banner: { js: 'window.process=window.process||{env:{NODE_ENV:"production"}};' },
  loader: { '.glb': 'dataurl', '.png': 'dataurl', '.jpg': 'dataurl', '.wasm': 'dataurl' }, logLevel: 'error', outfile: path.join(SITE, 'sanctuary.js'),
});
execFileSync(path.join(APP, 'node_modules/.bin/tailwindcss'), ['-c', path.join(APP, 'tailwind.config.ts'), '-i', path.join(APP, 'app/globals.css'), '-o', path.join(SITE, 'sanctuary.css')], { cwd: APP, stdio: 'ignore' });
fs.writeFileSync(path.join(PAGE_DIR, 'index.html'), `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/sanctuary.css"><style>html,body,#root{margin:0;height:100%;overflow:hidden;background:#000}</style></head><body><div id="root"></div><script src="/sanctuary.js"></script></body></html>`);
console.log('bundle', (fs.statSync(path.join(SITE, 'sanctuary.js')).size / 1e6).toFixed(1), 'MB');

const server = spawn(process.execPath, [path.join(APP, 'scripts/probes/hoops-gap/serve.mjs'), SITE, String(PORT)], { stdio: 'ignore' });
const stopServer = () => { try { server.kill(); } catch { /* gone */ } };
process.on('exit', stopServer);
const URL0 = `http://127.0.0.1:${PORT}/play/sanctuary/index.html`;
for (let i = 0; i < 40; i++) { try { if ((await fetch(URL0)).ok) break; } catch { /* not yet */ } await new Promise((r) => setTimeout(r, 250)); }

const verdict: { ok: boolean; failures: string[]; steps: Record<string, unknown> } = { ok: true, failures: [], steps: {} };
const fail = (why: string) => { verdict.ok = false; verdict.failures.push(why); console.log('FAIL', why); };
const INIT = `(() => { const st = window.setTimeout.bind(window); window.setTimeout = (fn, ms, ...a) => st(fn, ms === 20000 ? 300000 : ms, ...a); })()`;
const SAVE = `(() => { try { return JSON.parse(localStorage.getItem('fel.adventure.save.v1')); } catch { return null; } })()`;
const shot = async (page: Page, label: string) => { const f = path.join(OUT, `sanctuary-page-${label}.jpg`); await page.screenshot({ path: f, type: 'jpeg', quality: 82 }); console.log('wrote', f); };

const browser = await chromium.launch({ executablePath: chromiumExe(), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await page.addInitScript(INIT);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
  await page.goto(`${URL0}?agent=1&grown=1&perf=off`);
  await page.waitForFunction(() => { const w = window as unknown as { __SANCTUARY__?: { state: () => unknown } }; return !!w.__SANCTUARY__?.state(); }, null, { timeout: 300000 });
  await page.waitForTimeout(2500);
  const before = await page.evaluate(SAVE) as { partner: { name: string; bond: number; creature: { stage: number } } } | null;
  verdict.steps.loaded = { stage: before?.partner?.creature?.stage, name: before?.partner?.name, bond: before?.partner?.bond, errors: errors.slice(0, 3) };
  if (before?.partner?.creature?.stage !== 2) fail('the grown partner is not at its last stage on load');
  await shot(page, '1-arrival');

  // 1. walk up to the partner: follow it until its card shows
  let card = false;
  for (let k = 0; k < 120 && !card; k++) {
    await page.evaluate(`(() => { const s = window.__SANCTUARY__.state(); const p = s.dwellers.find((d) => d.id === 'partner'); window.__SANCTUARY__.drive(p ? { x: p.x, z: p.z } : null); })()`);
    await page.waitForTimeout(250);
    card = await page.locator('[data-testid="sanctuary-card-open"]').isVisible().catch(() => false);
  }
  await page.evaluate('window.__SANCTUARY__.drive(null)');
  verdict.steps.reached = card;
  if (!card) { fail('never reached the partner card'); throw new Error('stop'); }
  // the partner wanders: ask it to follow (it then stays by a player who stands still), and keep standing by it
  const stay = async () => page.evaluate(`(() => { const s = window.__SANCTUARY__.state(); const p = s.dwellers.find((d) => d.id === 'partner'); const d = Math.hypot(p.x - s.x, p.z - s.z); window.__SANCTUARY__.drive(d > 1.6 ? { x: p.x, z: p.z } : null); })()`);
  /** One press on the card, again until it lands: the card is redrawn as the partner moves. */
  const press = async (testId: string, o: { scroll?: boolean } = {}) => {
    for (let k = 0; k < 20; k++) {
      await stay();
      try {
        const l = page.locator(`[data-testid="${testId}"]`);
        await l.waitFor({ state: 'visible', timeout: 1500 });
        if (o.scroll) await l.scrollIntoViewIfNeeded({ timeout: 1500 });
        else await l.click({ timeout: 1500 });
        return true;
      } catch { await page.waitForTimeout(300); }
    }
    fail(`could not press ${testId}`);
    return false;
  };
  if ((await page.locator('[data-testid="sanctuary-follow"]').textContent().catch(() => ''))?.includes('Follow me')) await press('sanctuary-follow');
  await page.waitForTimeout(800);
  await press('sanctuary-card-open');
  await page.waitForTimeout(600);
  await stay();
  const look = await page.locator('[data-testid="sanctuary-look"]').isVisible().catch(() => false);
  const reb = await page.locator('[data-testid="sanctuary-rebirth"]').isVisible().catch(() => false);
  verdict.steps.partnerCard = { look, rebirth: reb };
  if (!look) fail('no look picker on the partner card');
  if (!reb) fail('no rebirth panel on the partner card');
  await shot(page, '2-partner-card');
  // phone layout: the card ends above the touch deck (its sticks and buttons)
  const clear = await page.evaluate(`(() => { const c = document.querySelector('[data-testid="sanctuary-card"]').getBoundingClientRect(); const deck = [...document.querySelectorAll('button, [role=button], div')].filter((e) => /^(JUMP|DASH)$/.test((e.textContent || '').trim())).map((e) => e.getBoundingClientRect().top); return { cardBottom: Math.round(c.bottom), deckTop: deck.length ? Math.round(Math.min(...deck)) : null }; })()`) as { cardBottom: number; deckTop: number | null };
  verdict.steps.cardClearsDeck = clear;
  if (clear.deckTop !== null && clear.cardBottom > clear.deckTop) fail(`the card runs under the touch deck (card bottom ${clear.cardBottom}, deck top ${clear.deckTop})`);

  // 2. pick a colour and an accessory (the partner has 4 hearts, which opens every option): moss and the scarf
  await press('sanctuary-tint-moss');
  await page.waitForTimeout(500);
  await press('sanctuary-acc-scarf');
  await page.waitForTimeout(800);
  const afterLook = await page.evaluate(SAVE) as { story: { flags: Record<string, unknown> } } | null;
  verdict.steps.look = afterLook?.story.flags['sanctuary.look'];
  if (afterLook?.story.flags['sanctuary.look'] !== 'moss|scarf') fail(`the look was not saved (${String(afterLook?.story.flags['sanctuary.look'])})`);
  const tintBtn = await page.locator('[data-testid="sanctuary-tint-moss"]').getAttribute('aria-checked');
  if (tintBtn !== 'true') fail('the picked colour is not marked');
  await press('sanctuary-look', { scroll: true });
  await shot(page, '3-look-picked');

  // 3. rebirth: the first press opens the warning only, the second does it
  await press('sanctuary-rebirth-start', { scroll: true });
  const startDisabled = await page.locator('[data-testid="sanctuary-rebirth-start"]').isDisabled();
  verdict.steps.rebirthOffered = !startDisabled;
  if (startDisabled) fail('rebirth not offered to a partner that qualifies');
  await press('sanctuary-rebirth-start');
  await page.waitForTimeout(400);
  const warn = await page.locator('[data-testid="sanctuary-rebirth-warning"]').textContent().catch(() => null);
  const mid = await page.evaluate(SAVE) as { partner: { creature: { stage: number } } } | null;
  verdict.steps.warning = warn;
  if (!warn || !/in the story/.test(warn)) fail('the warning does not say the story');
  if (mid?.partner.creature.stage !== 2) fail('the partner changed before the confirm');
  await press('sanctuary-rebirth-warning', { scroll: true });
  await shot(page, '4-rebirth-warning');
  await press('sanctuary-rebirth-confirm');
  await page.waitForTimeout(1500);
  const after = await page.evaluate(SAVE) as { partner: { name: string; bond: number; creature: { stage: number } }; story: { flags: Record<string, unknown> } } | null;
  verdict.steps.reborn = { stage: after?.partner.creature.stage, name: after?.partner.name, bond: after?.partner.bond, record: after?.story.flags['sanctuary.rebirth'] };
  if (after?.partner.creature.stage !== 0) fail('the partner is not a baby after the confirm');
  if (after?.partner.name !== before?.partner.name || after?.partner.bond !== before?.partner.bond) fail('the name or the bond was not kept');
  if (!String(after?.story.flags['sanctuary.rebirth'] ?? '').startsWith('1|1|0.35|2|')) fail('the rebirth was not recorded');
  await page.evaluate('window.__SANCTUARY__.drive(null)');
  await page.waitForTimeout(1200);
  await shot(page, '5-reborn');
  verdict.steps.errors = errors.slice(0, 5);
  if (errors.length) fail(`page errors: ${errors[0]}`);
  await ctx.close();
} catch (e) {
  if (String(e) !== 'Error: stop') fail(`rig error: ${String(e).slice(0, 300)}`);
} finally {
  await browser.close();
  stopServer();
}
fs.writeFileSync(path.join(OUT, 'page-rig.json'), JSON.stringify(verdict, null, 1));
console.log(JSON.stringify(verdict));
