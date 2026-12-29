/**
 * scripts/probes/agent-yard/freshness.mts — proves the yard stops lying when its data stops arriving.
 *
 * The check that matters: load the page, then KILL the survey route and let the page's own polling fail. A yard that
 * tells the truth gets visibly older and says how many reads failed. The old one sat under "read 09:41:03" for ever.
 *
 * It also stats FETCH_HEAD itself as a control, so the reported clone age is checked against the filesystem rather
 * than believed.
 *
 *   AGENT_YARD_FRESHNESS_ENABLED=1 NEXT_DIST_DIR=.next-fresh npx next dev -p 3214
 *                                  NEXT_DIST_DIR=.next-yard-off npx next dev -p 3211
 *   npx tsx scripts/probes/agent-yard/freshness.mts
 */

import { execFile } from 'node:child_process';
import { mkdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { chromium, type Route } from 'playwright-core';
import { chromiumExe } from '../_chromium.mts';

const run = promisify(execFile);
const ON = process.env.YARD_FRESH_URL ?? 'http://127.0.0.1:3214';
const OFF = process.env.YARD_OFF_URL ?? 'http://127.0.0.1:3211';
const out = join(process.cwd(), '.agent-yard-shots', 'freshness');
mkdirSync(out, { recursive: true });

const fail: string[] = [];
const ok = (what: string, pass: boolean, saw?: unknown) => {
  console.log(`${pass ? '  ok  ' : '  FAIL'} ${what}${pass || saw === undefined ? '' : `  — saw ${JSON.stringify(saw).slice(0, 240)}`}`);
  if (!pass) fail.push(what);
};

// ── the control: stat FETCH_HEAD ourselves ─────────────────────────────────────────────────────────────────────
const gitDir = (await run('git', ['rev-parse', '--git-dir'], { cwd: process.cwd() })).stdout.trim();
const realFetchMs = statSync(join(gitDir, 'FETCH_HEAD')).mtimeMs;
console.log(`[control] FETCH_HEAD mtime ${new Date(realFetchMs).toISOString()}`);

const browser = await chromium.launch({
  executablePath: chromiumExe(),
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
});

const line = `(() => {
  const ps = [...document.querySelectorAll('p')].map((p) => p.textContent.trim());
  return { read: ps.find((t) => t.startsWith('git, against')) ?? null, clone: ps.find((t) => t.includes('clone')) ?? null };
})()`;

// ── flag ON ────────────────────────────────────────────────────────────────────────────────────────────────────
{
  const page = await browser.newPage({ viewport: { width: 1400, height: 950 }, deviceScaleFactor: 1 });
  /**
   * Console errors are failures — except the ones this probe causes on purpose. Once the survey route is aborted the
   * browser logs a failed resource for every poll, which is the feature working, not a defect. Only that one shape is
   * forgiven, and only after `killing` is set: a real error in the same window is still a failure.
   */
  let killing = false;
  const NETWORK_NOISE = /Failed to load resource|ERR_FAILED|ERR_ABORTED/;
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    const text = m.text();
    if (killing && NETWORK_NOISE.test(text)) return;
    fail.push(`console: ${text.slice(0, 160)}`);
  });

  const api = await (await page.request.get(`${ON}/api/owner/agents`)).json() as { fetchedMs?: number };
  ok('flag on: the survey reports when the clone last fetched', typeof api.fetchedMs === 'number', api.fetchedMs);
  ok('flag on: and it is the real FETCH_HEAD mtime, not a guess — checked against our own stat',
    Math.abs((api.fetchedMs ?? 0) - realFetchMs) < 1500, { reported: api.fetchedMs, real: realFetchMs });

  await page.goto(`${ON}/owner/agent-yard`, { waitUntil: 'domcontentloaded', timeout: 180_000 });
  await page.waitForFunction(() => !!(window as unknown as { __agentYard?: unknown }).__agentYard, { timeout: 180_000 });
  await page.waitForTimeout(2500);

  const first = await page.evaluate(line) as { read: string | null; clone: string | null };
  ok('flag on: the read line is an AGE, not a wall clock', !!first.read && /read \d+[smhd] ago/.test(first.read), first.read);
  ok('flag on: no clock time is shown where an age belongs', !!first.read && !/\d\d:\d\d:\d\d/.test(first.read), first.read);
  ok('flag on: the clone line says how far behind the clone is', !!first.clone && /clone was last fetched \d+[smhd] ago/.test(first.clone), first.clone);
  await page.screenshot({ path: join(out, 'fresh.png') });

  // ── now kill the route and let the page's own polling fail ──────────────────────────────────────────────────
  killing = true;                                   // from here, a failed survey request is the point
  await page.route('**/api/owner/agents', (route: Route) => route.abort());
  console.log('       survey route killed; waiting out three polls (~95s)…');
  await page.waitForTimeout(95_000);

  const after = await page.evaluate(line) as { read: string | null; clone: string | null };
  ok('route dead: the yard says the reads are failing, instead of sitting there looking current',
    !!after.read && /the last \d+ reads? failed/.test(after.read), after.read);
  ok('route dead: and the age it shows has grown',
    !!after.read && !!first.read && after.read !== first.read, { before: first.read, after: after.read });
  const mins = Number(/read (\d+)m ago/.exec(after.read ?? '')?.[1] ?? 0);
  const secs = Number(/read (\d+)s ago/.exec(after.read ?? '')?.[1] ?? 0);
  ok('route dead: the age is at least the time we waited, not frozen at the last good read',
    mins >= 1 || secs >= 90, after.read);
  await page.screenshot({ path: join(out, 'route-dead.png') });
  await page.close();
}

// ── flag OFF ───────────────────────────────────────────────────────────────────────────────────────────────────
{
  const page = await browser.newPage({ viewport: { width: 1400, height: 950 }, deviceScaleFactor: 1 });
  const api = await (await page.request.get(`${OFF}/api/owner/agents`)).json() as Record<string, unknown>;
  ok('flag off: the clone time is not read and not sent', api.fetchedMs === undefined, Object.keys(api));

  await page.goto(`${OFF}/owner/agent-yard`, { waitUntil: 'domcontentloaded', timeout: 180_000 });
  await page.waitForFunction(() => !!(window as unknown as { __agentYard?: unknown }).__agentYard, { timeout: 180_000 });
  await page.waitForTimeout(2000);
  const off = await page.evaluate(line) as { read: string | null; clone: string | null };
  ok('flag off: the old wall-clock line is still what shows', !!off.read && /\d\d?:\d\d/.test(off.read), off.read);
  ok('flag off: and no clone line at all', off.clone === null, off.clone);
  await page.close();
}

await browser.close();
console.log(`\n${fail.length === 0 ? 'freshness probe: all checks passed' : `freshness probe FAILED:\n - ${fail.join('\n - ')}`}`);
if (fail.length) process.exit(1);
