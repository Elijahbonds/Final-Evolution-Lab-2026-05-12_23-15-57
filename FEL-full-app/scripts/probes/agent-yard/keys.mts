/**
 * scripts/probes/agent-yard/keys.mts — reaching a body with the keyboard, on the real page.
 *
 * The measurement that matters is the one about CONFLICT. Both cameras in this scene bind the arrows and WASD, so
 * this presses the movement key and requires the camera's own angles not to move by so much as a radian — and then
 * presses an arrow and requires that they DO, proving the camera keys were left alone rather than disabled to make
 * room.
 *
 *   AGENT_YARD_KEYS_ENABLED=1 AGENT_YARD_INTERACT_ENABLED=1 NEXT_DIST_DIR=.next-keys npx next dev -p 3215
 *                                                           NEXT_DIST_DIR=.next-yard-off npx next dev -p 3211
 *   npx tsx scripts/probes/agent-yard/keys.mts
 */

import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, type Page } from 'playwright-core';
import { chromiumExe } from '../_chromium.mts';

const ON = process.env.YARD_KEYS_URL ?? 'http://127.0.0.1:3215/owner/agent-yard';
const OFF = process.env.YARD_OFF_URL ?? 'http://127.0.0.1:3211/owner/agent-yard';
const out = join(process.cwd(), '.agent-yard-shots', 'keys');
mkdirSync(out, { recursive: true });

const fail: string[] = [];
const ok = (what: string, pass: boolean, saw?: unknown) => {
  console.log(`${pass ? '  ok  ' : '  FAIL'} ${what}${pass || saw === undefined ? '' : `  — saw ${JSON.stringify(saw).slice(0, 240)}`}`);
  if (!pass) fail.push(what);
};

const CAM = `(() => {
  const c = window.__agentYard.scene.activeCamera;
  return { name: c.name, alpha: c.alpha ?? null, beta: c.beta ?? null, radius: c.radius ?? null,
           pos: [c.position.x, c.position.y, c.position.z].map((n) => Math.round(n * 100) / 100) };
})()`;
const SAID = `(() => (document.querySelector('[role="status"]') || {}).textContent ?? null)()`;
const CURSOR = `(() => {
  const li = document.querySelector('li[aria-current="true"]');
  return li ? li.textContent.trim() : null;
})()`;

const browser = await chromium.launch({
  executablePath: chromiumExe(),
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
});

async function open(url: string): Promise<Page> {
  const page = await browser.newPage({ viewport: { width: 1400, height: 950 }, deviceScaleFactor: 1 });
  page.on('console', (m) => { if (m.type() === 'error') fail.push(`console: ${m.text().slice(0, 160)}`); });
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 180_000 });
  await page.waitForFunction(() => !!(window as unknown as { __agentYard?: unknown }).__agentYard, { timeout: 180_000 });
  await page.waitForTimeout(2500);
  return page;
}

// ── flag ON ────────────────────────────────────────────────────────────────────────────────────────────────────
{
  const page = await open(ON);
  await page.getByRole('button', { name: /show all/i }).click();
  await page.waitForTimeout(400);

  ok('flag on: the keys are advertised on the panel',
    (await page.getByText('j / k to move').count()) === 1);
  ok('flag on: a live region exists before anything is announced', (await page.evaluate(SAID)) !== null);

  const camBefore = await page.evaluate(CAM) as { alpha: number; beta: number; radius: number; pos: number[] };

  // ── j moves the cursor and says who it is on ──────────────────────────────────────────────────────────────
  await page.keyboard.press('j');
  await page.waitForTimeout(250);
  const said1 = await page.evaluate(SAID) as string | null;
  const cur1 = await page.evaluate(CURSOR) as string | null;
  ok('flag on: j puts a cursor on the first agent', cur1 !== null, cur1);
  ok('flag on: and announces it with its place in the list', !!said1 && /^1 of \d+, .+/.test(said1), said1);

  // ── THE CONFLICT CHECK: the cursor moved, the camera did not ──────────────────────────────────────────────
  const camAfterJ = await page.evaluate(CAM) as { alpha: number; beta: number; radius: number; pos: number[] };
  ok('flag on: moving the cursor does NOT move the camera — j is not an arrow key in disguise',
    camAfterJ.alpha === camBefore.alpha && camAfterJ.beta === camBefore.beta && camAfterJ.radius === camBefore.radius,
    { before: camBefore, after: camAfterJ });

  await page.keyboard.press('j');
  await page.waitForTimeout(250);
  const said2 = await page.evaluate(SAID) as string | null;
  ok('flag on: j again moves on to the second', !!said2 && /^2 of \d+, /.test(said2), said2);
  await page.keyboard.press('k');
  await page.waitForTimeout(250);
  ok('flag on: k goes back', /^1 of \d+, /.test((await page.evaluate(SAID)) as string ?? ''), await page.evaluate(SAID));

  // ── Enter is the one that travels ─────────────────────────────────────────────────────────────────────────
  await page.keyboard.press('Enter');
  await page.waitForTimeout(600);
  const camFocus = await page.evaluate(CAM) as { radius: number; pos: number[] };
  ok('flag on: enter walks the camera to the agent under the cursor',
    JSON.stringify(camFocus.pos) !== JSON.stringify(camBefore.pos), { before: camBefore.pos, after: camFocus.pos });
  ok('flag on: and it lands at the focus distance, not the yard’s 8 m',
    Math.abs(camFocus.radius - 4.6) < 0.4, camFocus.radius);
  ok('flag on: enter says what it is looking at', /^looking at /.test((await page.evaluate(SAID)) as string ?? ''), await page.evaluate(SAID));
  await page.screenshot({ path: join(out, 'keyboard-focus.png') });

  // ── Escape goes back to the whole yard ────────────────────────────────────────────────────────────────────
  await page.keyboard.press('Escape');
  await page.waitForTimeout(600);
  const camBack = await page.evaluate(CAM) as { radius: number };
  ok('flag on: escape returns to the whole yard', camBack.radius > 6, camBack.radius);
  ok('flag on: and says so', (await page.evaluate(SAID)) === 'back to the whole yard', await page.evaluate(SAID));
  ok('flag on: the cursor mark is cleared with it', (await page.evaluate(CURSOR)) === null);

  // ── the camera keys were LEFT ALONE, not disabled to make room ────────────────────────────────────────────
  await page.locator('canvas').click({ position: { x: 700, y: 700 } });   // ground, focuses nobody
  await page.waitForTimeout(300);
  const preArrow = await page.evaluate(CAM) as { alpha: number };
  await page.keyboard.down('ArrowLeft');
  await page.waitForTimeout(700);
  await page.keyboard.up('ArrowLeft');
  await page.waitForTimeout(200);
  const postArrow = await page.evaluate(CAM) as { alpha: number };
  ok('flag on: the arrow keys still drive the camera — they were avoided, not taken away',
    postArrow.alpha !== preArrow.alpha, { before: preArrow.alpha, after: postArrow.alpha });

  // ── the keyboard follows the readout's order ──────────────────────────────────────────────────────────────
  await page.getByRole('button', { name: /who needs me/i }).click();
  await page.waitForTimeout(400);
  await page.keyboard.press('Escape');
  await page.keyboard.press('j');
  await page.waitForTimeout(250);
  const sortedFirst = await page.evaluate(SAID) as string | null;
  const topRow = await page.evaluate(`(() => {
    const li = document.querySelectorAll('ul li');
    return li.length ? li[0].textContent.trim() : null;
  })()`) as string | null;
  ok('flag on: j follows the order the readout is sorted in, not the roster',
    !!sortedFirst && !!topRow && topRow.includes(sortedFirst.replace(/^1 of \d+, /, '').split(',')[0]),
    { said: sortedFirst, topRow });

  await page.close();
}

// ── flag OFF ───────────────────────────────────────────────────────────────────────────────────────────────────
{
  const page = await open(OFF);
  await page.getByRole('button', { name: /show all/i }).click();
  await page.waitForTimeout(300);
  ok('flag off: the keys are not advertised', (await page.getByText('j / k to move').count()) === 0);
  ok('flag off: there is no live region at all', (await page.evaluate(SAID)) === null);
  const before = await page.evaluate(CAM) as { pos: number[] };
  await page.keyboard.press('j');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(500);
  ok('flag off: j and enter do nothing — no cursor, no camera move',
    (await page.evaluate(CURSOR)) === null
    && JSON.stringify((await page.evaluate(CAM) as { pos: number[] }).pos) === JSON.stringify(before.pos));
  await page.close();
}

await browser.close();
console.log(`\n${fail.length === 0 ? 'keys probe: all checks passed' : `keys probe FAILED:\n - ${fail.join('\n - ')}`}`);
if (fail.length) process.exit(1);
