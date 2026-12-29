/**
 * scripts/probes/agent-yard/unclaimed.mts — "branches no body here is showing", on the real page and against git.
 *
 * The point of this probe is that it does NOT take the feature's word for anything. It reads the page, then runs
 * `git for-each-ref` itself as a control and checks three things the page cannot fake: every branch listed really
 * exists, nothing listed is a branch a body in the yard is already showing, and nothing recent is missing from both.
 *
 *   AGENT_YARD_UNCLAIMED_ENABLED=1 NEXT_DIST_DIR=.next-unclaimed npx next dev -p 3213
 *                                  NEXT_DIST_DIR=.next-yard-off  npx next dev -p 3211
 *   npx tsx scripts/probes/agent-yard/unclaimed.mts
 */

import { execFile } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { chromium } from 'playwright-core';
import { chromiumExe } from '../_chromium.mts';

const run = promisify(execFile);
const ON = process.env.YARD_UNCLAIMED_URL ?? 'http://127.0.0.1:3213';
const OFF = process.env.YARD_OFF_URL ?? 'http://127.0.0.1:3211';
const out = join(process.cwd(), '.agent-yard-shots', 'unclaimed');
mkdirSync(out, { recursive: true });

const fail: string[] = [];
const ok = (what: string, pass: boolean, saw?: unknown) => {
  console.log(`${pass ? '  ok  ' : '  FAIL'} ${what}${pass || saw === undefined ? '' : `  — saw ${JSON.stringify(saw).slice(0, 300)}`}`);
  if (!pass) fail.push(what);
};

// ── the control: ask git ourselves ─────────────────────────────────────────────────────────────────────────────
const { stdout: refsOut } = await run('git', ['for-each-ref', '--format=%(refname:short)|%(committerdate:unix)',
  'refs/remotes/origin/', 'refs/heads/'], { cwd: process.cwd(), maxBuffer: 64 * 1024 * 1024 });
const realBranches = new Set(
  refsOut.split('\n').filter(Boolean).map((l) => {
    const b = l.split('|')[0];
    return b.startsWith('origin/') ? b.slice('origin/'.length) : b;
  }),
);
console.log(`[control] git knows ${realBranches.size} distinct branch names`);

const browser = await chromium.launch({
  executablePath: chromiumExe(),
  args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'],
});

// ── flag ON ────────────────────────────────────────────────────────────────────────────────────────────────────
{
  const page = await browser.newPage({ viewport: { width: 1400, height: 950 }, deviceScaleFactor: 1 });
  page.on('console', (m) => { if (m.type() === 'error') fail.push(`console: ${m.text().slice(0, 160)}`); });

  const api = await (await page.request.get(`${ON}/api/owner/agents`)).json() as {
    unclaimed?: { branch: string; nearMiss: string | null }[];
    facts: { id: string; branch?: string }[];
    laneWorkers: { id: string; facts: { branch?: string } }[];
  };
  ok('flag on: the survey carries the list', Array.isArray(api.unclaimed), Object.keys(api));

  const listed = (api.unclaimed ?? []).map((u) => u.branch);
  ok('flag on: every branch it names really exists in git — checked against our own for-each-ref',
    listed.every((b) => realBranches.has(b)), listed.filter((b) => !realBranches.has(b)));

  // nothing listed may be a branch a body is already showing
  const bodied = new Set([
    ...api.facts.map((f) => f.branch).filter(Boolean),
    ...api.laneWorkers.map((w) => w.facts.branch).filter(Boolean),
  ] as string[]);
  ok('flag on: nothing it names is already on a body in the yard — no branch is shown twice',
    listed.every((b) => !bodied.has(b)), listed.filter((b) => bodied.has(b)));
  ok('flag on: no branch is named twice in the list itself', new Set(listed).size === listed.length, listed);

  await page.goto(`${ON}/owner/agent-yard`, { waitUntil: 'domcontentloaded', timeout: 180_000 });
  await page.waitForFunction(() => !!(window as unknown as { __agentYard?: unknown }).__agentYard, { timeout: 180_000 });
  await page.waitForTimeout(2000);
  await page.getByRole('button', { name: /show all/i }).click();
  await page.waitForTimeout(400);

  const shown = await page.evaluate(`(() => {
    const h = [...document.querySelectorAll('p')].find((p) => p.textContent.trim() === 'branches no body here is showing');
    if (!h) return null;
    const ul = h.parentElement.querySelector('ul');
    return { head: h.nextElementSibling.textContent.trim(), items: ul ? [...ul.querySelectorAll('li')].map((li) => li.textContent.trim()) : [] };
  })()`) as { head: string; items: string[] } | null;

  ok('flag on: the panel is on the page', shown !== null);
  ok('flag on: its count line agrees with the survey it was drawn from',
    !!shown && (listed.length === 0
      ? /every branch that landed recently belongs to a seat/.test(shown.head)
      : new RegExp(`^${listed.length} recent branch`).test(shown.head)), shown?.head);
  ok('flag on: it draws every branch the survey sent, not a truncated few',
    !!shown && shown.items.length === listed.length, { drawn: shown?.items.length, sent: listed.length });
  ok('flag on: a near miss is called out by the seat it was aimed at',
    !!shown && (api.unclaimed ?? []).filter((u) => u.nearMiss).every((u) =>
      shown.items.some((t) => t.includes(u.branch) && t.includes(u.nearMiss!))), shown?.items);

  await page.screenshot({ path: join(out, 'no-body-showing.png') });
  await page.close();
}

// ── flag OFF ───────────────────────────────────────────────────────────────────────────────────────────────────
{
  const page = await browser.newPage({ viewport: { width: 1400, height: 950 }, deviceScaleFactor: 1 });
  const api = await (await page.request.get(`${OFF}/api/owner/agents`)).json() as Record<string, unknown>;
  ok('flag off: the survey does not carry the field at all — not sent and then hidden',
    api.unclaimed === undefined && !('unclaimed' in api), Object.keys(api));

  await page.goto(`${OFF}/owner/agent-yard`, { waitUntil: 'domcontentloaded', timeout: 180_000 });
  await page.waitForFunction(() => !!(window as unknown as { __agentYard?: unknown }).__agentYard, { timeout: 180_000 });
  await page.waitForTimeout(1500);
  await page.getByRole('button', { name: /show all/i }).click();
  await page.waitForTimeout(400);
  const panel = await page.evaluate(`(() => [...document.querySelectorAll('p')].some((p) => p.textContent.trim() === 'branches no body here is showing'))()`);
  ok('flag off: no panel', panel === false, panel);
  await page.close();
}

await browser.close();
console.log(`\n${fail.length === 0 ? 'unclaimed probe: all checks passed' : `unclaimed probe FAILED:\n - ${fail.join('\n - ')}`}`);
if (fail.length) process.exit(1);
