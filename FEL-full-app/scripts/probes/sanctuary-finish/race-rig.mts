// SANCTUARY-FINISH race rig (lane/sanctuary-finish, 2026-12-17; docs/SANCTUARY-PLAN.md §3.5, sanctuary.exhibitionsOn): the REAL
// /play/sanctuary stage (site built by ./build.mjs: play/sanctuary/index.html, SanctuaryStage in React with the app's Tailwind) on a
// phone (390 × 844, touch), the knob at 1 for this page (?feel=), a grown partner (?grown=1). Each step is checked and pictured:
//   1. walk up to your partner → its card offers "Start a garden run";
//   2. start it → every creature runs to the start line, the banner counts 3, 2, 1, then shows who leads (upright and sideways);
//   3. the finish order → the race's own result (the same order the pure model gives), and the save's ONLY change is the ribbon
//      (sanctuary.ribbons +1 when your partner won, else nothing);
//   4. the partner card shows the ribbons.
// Served by the hoops-gap static server on SITE (PORT, this lane's 3927); run inside a gate hold (./run.sh race:<tag>).
import { chromium, type Page } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import { chromiumExe } from '../_chromium.mts';

const OUT = process.env.OUT ?? '/tmp/sanctuary-finish/race';
const PAGE = process.env.PAGE ?? 'http://127.0.0.1:3927/play/sanctuary/index.html';
const DPR = Number(process.env.DPR ?? 1);
fs.mkdirSync(OUT, { recursive: true });
const verdict: { ok: boolean; failures: string[]; steps: Record<string, unknown> } = { ok: true, failures: [], steps: {} };
const fail = (why: string) => { verdict.ok = false; verdict.failures.push(why); console.log('FAIL', why); };
const SAVE = `(() => { try { return JSON.parse(localStorage.getItem('fel.adventure.save.v1')); } catch { return null; } })()`;
const STATE = '(() => window.__SANCTUARY__ && window.__SANCTUARY__.state())()';
const shot = async (page: Page, label: string) => { const f = path.join(OUT, `sanctuary-race-${label}.jpg`); await page.screenshot({ path: f, type: 'jpeg', quality: 82 }); console.log('wrote', f); };
type Probe = { x: number; z: number; near: string | null; dwellers: Array<{ id: string; x: number; z: number; act: string }>; race: { phase: string; t: number; order: string[]; result: string[]; times: Record<string, number> } | null; races: number; ribbons: number };
const state = async (page: Page) => page.evaluate(STATE) as Promise<Probe | null>;
const waitFor = async (page: Page, what: string, test: (s: Probe) => boolean, ms: number) => {
  const until = Date.now() + ms;
  for (;;) {
    const s = await state(page);
    if (s && test(s)) return s;
    if (Date.now() > until) { fail(`timed out waiting for ${what}`); return s; }
    await page.waitForTimeout(400);
  }
};

const browser = await chromium.launch({ executablePath: chromiumExe(), args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: DPR, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
  await page.goto(`${PAGE}?agent=1&grown=1&perf=off&feel=${encodeURIComponent(JSON.stringify({ 'sanctuary.exhibitionsOn': 1 }))}`);
  await page.waitForFunction(() => { const w = window as unknown as { __SANCTUARY__?: { state: () => unknown } }; return !!w.__SANCTUARY__?.state(); }, null, { timeout: 300000 });
  await page.waitForTimeout(2500);

  // 1. walk up to the partner: follow it until its card offers the run
  let start = false;
  for (let k = 0; k < 160 && !start; k++) {
    await page.evaluate(`(() => { const s = window.__SANCTUARY__.state(); const p = s.dwellers.find((d) => d.id === 'partner'); const d = Math.hypot(p.x - s.x, p.z - s.z); window.__SANCTUARY__.drive(d > 1.4 ? { x: p.x, z: p.z } : null); })()`);
    await page.waitForTimeout(250);
    start = await page.locator('[data-testid="sanctuary-race-start"]').isVisible().catch(() => false);
  }
  await page.evaluate('window.__SANCTUARY__.drive(null)');
  verdict.steps.offered = start;
  if (!start) { fail('the partner card never offered the run'); throw new Error('stop'); }
  await shot(page, '1-card-start');
  const before = await page.evaluate(SAVE) as { story: { flags: Record<string, unknown> } } & Record<string, unknown>;
  let pressed = false;
  for (let k = 0; k < 20 && !pressed; k++) { try { await page.locator('[data-testid="sanctuary-race-start"]').click({ timeout: 1500 }); pressed = true; } catch { await page.waitForTimeout(300); } }
  if (!pressed) { fail('could not press the start'); throw new Error('stop'); }

  // 2. to the line, the count, the run
  const counting = await waitFor(page, 'the count', (s) => s.race?.phase === 'count' || s.race?.phase === 'run', 240000);
  verdict.steps.count = { phase: counting?.race?.phase, banner: await page.locator('[data-testid="sanctuary-race-banner"]').textContent().catch(() => null) };
  await shot(page, '2-count');
  const running = await waitFor(page, 'the run under way', (s) => s.race?.phase === 'run' && s.race.t > 6, 300000);
  verdict.steps.running = { t: running?.race?.t, order: running?.race?.order, banner: await page.locator('[data-testid="sanctuary-race-banner"]').textContent().catch(() => null), acts: running?.dwellers.map((d) => d.act) };
  if (!running?.dwellers.every((d) => d.act === 'race')) fail('not every creature is running');
  await shot(page, '3-running-upright');
  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForTimeout(1500);
  await shot(page, '3-running-sideways');
  await page.setViewportSize({ width: 390, height: 844 });

  // 3. the finish order and the save
  const done = await waitFor(page, 'the finish', (s) => s.race?.phase === 'done', 420000);
  await page.locator('[data-testid="sanctuary-race-result"]').waitFor({ state: 'visible', timeout: 20000 }).catch(() => fail('no finish order on screen'));
  const shown = await page.locator('[data-testid="sanctuary-race-result"] li').allTextContents().catch(() => []);
  const ribbonLine = await page.locator('[data-testid="sanctuary-race-ribbon"]').textContent().catch(() => null);
  await shot(page, '4-finish-order');
  const after = await page.evaluate(SAVE) as { story: { flags: Record<string, unknown> } } & Record<string, unknown>;
  const won = done?.race?.result[0] === 'partner';
  const changedFlags = Object.keys({ ...before.story.flags, ...after.story.flags }).filter((k) => JSON.stringify(before.story.flags[k]) !== JSON.stringify(after.story.flags[k]));
  const changedTop = Object.keys({ ...before, ...after }).filter((k) => k !== 'story' && JSON.stringify(before[k]) !== JSON.stringify(after[k]));
  verdict.steps.finish = { result: done?.race?.result, times: done?.race?.times, shown, ribbonLine, won, ribbons: [before.story.flags['sanctuary.ribbons'] ?? 0, after.story.flags['sanctuary.ribbons'] ?? 0], changedFlags, changedTop };
  if (shown.length !== (done?.race?.result.length ?? -1)) fail('the finish order on screen is not every runner');
  if (won ? JSON.stringify(changedFlags) !== '["sanctuary.ribbons"]' : changedFlags.length !== 0) fail(`the save changed more than the ribbon: ${changedFlags.join(', ')}`);
  if (changedTop.some((k) => !/^(savedAt|updatedAt|at)$/.test(k))) fail(`the save's other fields changed: ${changedTop.join(', ')}`);

  // 4. close it; the partner card shows the ribbons
  await page.locator('[data-testid="sanctuary-race-close"]').click({ timeout: 5000 }).catch(() => fail('could not close the finish order'));
  let card = false;
  for (let k = 0; k < 80 && !card; k++) {
    await page.evaluate(`(() => { const s = window.__SANCTUARY__.state(); const p = s.dwellers.find((d) => d.id === 'partner'); const d = Math.hypot(p.x - s.x, p.z - s.z); window.__SANCTUARY__.drive(d > 1.4 ? { x: p.x, z: p.z } : null); })()`);
    await page.waitForTimeout(250);
    if (await page.locator('[data-testid="sanctuary-card-open"]').isVisible().catch(() => false)) {
      try { await page.locator('[data-testid="sanctuary-card-open"]').click({ timeout: 1500 }); card = await page.locator('[data-testid="sanctuary-ribbons"]').isVisible({ timeout: 1500 }).catch(() => false); } catch { /* moved */ }
    }
  }
  await page.evaluate('window.__SANCTUARY__.drive(null)');
  verdict.steps.ribbonsOnCard = card ? await page.locator('[data-testid="sanctuary-ribbons"]').textContent() : null;
  if (!card) fail('the partner card does not show the ribbons');
  else { await page.locator('[data-testid="sanctuary-ribbons"]').scrollIntoViewIfNeeded().catch(() => {}); await shot(page, '5-ribbons'); }
  verdict.steps.errors = errors.slice(0, 5);
  if (errors.length) fail(`page errors: ${errors[0]}`);
} catch (e) {
  if (String(e) !== 'Error: stop') fail(`rig error: ${String(e).slice(0, 300)}`);
} finally {
  await browser.close();
  fs.writeFileSync(path.join(OUT, 'race-rig.json'), JSON.stringify(verdict, null, 2));
  console.log(JSON.stringify(verdict));
}
