/**
 * scripts/probes/agent-yard/log.mts — the yard's CHANGE LOG, driven through the real page.
 *
 * The log only fills when an agent actually moves between two polls, which in life means waiting for git to change.
 * So this STUBS /api/owner/agents: the first read says Builder is working, the next says it has landed nothing. The
 * page's own polling does the rest, through the real code path — no test hook, no reaching into React.
 *
 * It also loads the page without the flag, to show the feature is ABSENT rather than hidden.
 *
 * Run the two servers first:
 *   AGENT_YARD_LOG_ENABLED=1 NEXT_DIST_DIR=.next-yard-log npx next dev -p 3212
 *                            NEXT_DIST_DIR=.next-yard-off npx next dev -p 3211
 *   npx tsx scripts/probes/agent-yard/log.mts
 */

import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, type Page, type Route } from 'playwright-core';
import { chromiumExe } from '../_chromium.mts';

const ON = process.env.YARD_LOG_URL ?? 'http://127.0.0.1:3212/owner/agent-yard';
const OFF = process.env.YARD_OFF_URL ?? 'http://127.0.0.1:3211/owner/agent-yard';
const out = join(process.cwd(), '.agent-yard-shots', 'log');
mkdirSync(out, { recursive: true });

const fail: string[] = [];
const ok = (what: string, pass: boolean, saw?: unknown) => {
  console.log(`${pass ? '  ok  ' : '  FAIL'} ${what}${pass || saw === undefined ? '' : `  — saw ${JSON.stringify(saw)}`}`);
  if (!pass) fail.push(what);
};

const NOW = Date.now();
/** Two surveys that differ in ONE agent, with the same roster, so the yard refreshes in place rather than rebuilding. */
const surveyWith = (builderWorking: boolean) => ({
  takenMs: Date.now(),
  against: 'lane/finish-release',
  notes: [],
  laneWorkers: [],
  facts: builderWorking
    ? [{ id: 'builder', branch: 'hub/probe', lastCommitMs: Date.now() - 30_000, lastSubject: 'a probe commit', ahead: 1, behind: 0 }]
    : [{ id: 'builder' }],
});

const browser = await chromium.launch({
  executablePath: chromiumExe(),
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
});

async function open(url: string, stub?: () => unknown): Promise<Page> {
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: 1 });
  page.on('console', (m) => { if (m.type() === 'error') fail.push(`console: ${m.text().slice(0, 160)}`); });
  if (stub) {
    await page.route('**/api/owner/agents', async (route: Route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(stub()) });
    });
  }
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 180_000 });
  await page.waitForFunction(() => !!(window as unknown as { __agentYard?: unknown }).__agentYard, { timeout: 180_000 });
  await page.waitForTimeout(2000);
  return page;
}

// ── flag ON ────────────────────────────────────────────────────────────────────────────────────────────────────
{
  let working = true;                                    // flipped after the first read, so the next poll moves it
  const page = await open(ON, () => surveyWith(working));
  await page.getByRole('button', { name: /show all/i }).click();
  await page.waitForTimeout(400);

  const header = await page.evaluate(`(() => {
    const h = [...document.querySelectorAll('p')].find((p) => p.textContent.trim() === 'what moved while you watched');
    return h ? h.nextElementSibling.textContent.trim() : null;
  })()`) as string | null;
  ok('flag on: the log panel is there', header !== null, header);
  ok('flag on: with nothing seen yet it says how long it has been WATCHING, not that nothing happened',
    !!header && /watching/.test(header) && /nothing has moved/.test(header), header);

  const before = await page.evaluate(`(() => window.__agentYard.yard.members.find((m) => m.def.id === 'builder').state)()`);
  ok('flag on: the stub put Builder to work', before === 'working', before);

  // let the page's own 30s poll run, with the next read saying Builder has landed nothing
  working = false;
  console.log('       waiting for the page\u2019s own refresh (30s)\u2026');
  await page.waitForTimeout(38_000);

  const after = await page.evaluate(`(() => window.__agentYard.yard.members.find((m) => m.def.id === 'builder').state)()`);
  ok('flag on: the poll moved Builder on its own', after === 'offline', { before, after });

  const lines = await page.evaluate(`(() => {
    const h = [...document.querySelectorAll('p')].find((p) => p.textContent.trim() === 'what moved while you watched');
    if (!h) return null;
    const ul = h.parentElement.querySelector('ul');
    return { head: h.nextElementSibling.textContent.trim(), items: [...ul.querySelectorAll('li')].map((li) => li.textContent.trim()) };
  })()`) as { head: string; items: string[] } | null;

  ok('flag on: the move was recorded', !!lines && lines.items.length > 0, lines);
  ok('flag on: and it reads as a sentence about the agent', !!lines && lines.items.some((t) => /Builder stood down/.test(t)), lines?.items);
  ok('flag on: the header now counts what it saw, in the time it has been open',
    !!lines && /change/.test(lines.head) && !/nothing has moved/.test(lines.head), lines?.head);
  await page.screenshot({ path: join(out, 'what-moved.png') });
  await page.close();
}

// ── flag OFF ───────────────────────────────────────────────────────────────────────────────────────────────────
{
  const page = await open(OFF);
  await page.getByRole('button', { name: /show all/i }).click();
  await page.waitForTimeout(400);
  const panel = await page.evaluate(`(() => [...document.querySelectorAll('p')].some((p) => p.textContent.trim() === 'what moved while you watched'))()`);
  ok('flag off: there is no log panel at all', panel === false, panel);
  await page.close();
}

await browser.close();
console.log(`\n${fail.length === 0 ? 'log probe: all checks passed' : `log probe FAILED:\n - ${fail.join('\n - ')}`}`);
if (fail.length) process.exit(1);
