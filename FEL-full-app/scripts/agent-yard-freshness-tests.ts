/**
 * scripts/agent-yard-freshness-tests.ts — the fences round "how fresh is any of this". Found by ci-suite.
 *
 * Behaviour is in lib/agents/freshness.test.ts; the real page is scripts/probes/agent-yard/freshness.mts.
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(__dirname, '..');
let pass = 0;
let fail = 0;
const ok = (what: string, got: boolean, saw?: string) => {
  if (got) { pass += 1; console.log(`  ok   ${what}`); }
  else { fail += 1; console.log(`  FAIL ${what}${saw ? `  — ${saw}` : ''}`); }
};
const strip = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
const read = (f: string) => strip(readFileSync(join(ROOT, f), 'utf8'));
const raw = (f: string) => readFileSync(join(ROOT, f), 'utf8');

// ── the switch ─────────────────────────────────────────────────────────────────────────────────────────────────
{
  const access = read('lib/agents/yardAccess.ts');
  ok('flag: it has a switch of its own', /export function isYardFreshnessEnabled\(\)/.test(access));
  ok('flag: documented in .env.example, empty', /\nAGENT_YARD_FRESHNESS_ENABLED=""/.test(raw('.env.example')));
  ok('flag: four independent yard switches, none of them on by default',
    ['INTERACT', 'LOG', 'UNCLAIMED', 'FRESHNESS'].every((n) => new RegExp(`AGENT_YARD_${n}_ENABLED=""`).test(raw('.env.example'))));
  ok('off: the clone time is read only when asked for', /if \(!o\.freshness\) return undefined;/.test(read('lib/agents/surveyRun.ts')));
  ok('off: with the switch off the page keeps the old wall-clock line rather than a half-built one',
    /fresh \? fresh\.readWords : `read \$\{taken\.toLocaleTimeString\(\)\}`/.test(read('app/owner/agent-yard/stage.tsx')));
}

// ── it measures without disturbing what it measures ────────────────────────────────────────────────────────────
{
  const run = read('lib/agents/surveyRun.ts');
  ok('read-only: the fetch time comes from FETCH_HEAD’s mtime', /FETCH_HEAD/.test(run) && /\bstat\(/.test(run));
  ok('read-only: the survey still never fetches — measuring staleness must not cure it',
    !/\bgit\(\['fetch'/.test(run) && !/'fetch'/.test(run));
  ok('read-only: an unreadable FETCH_HEAD becomes a note, never a thrown survey',
    /notes\.push\(`fetch time unknown/.test(run));
}

// ── silence must never read as "fine" ──────────────────────────────────────────────────────────────────────────
{
  const src = read('lib/agents/freshness.ts');
  ok('unknown is answered in words, not by staying quiet', /no way to tell when this clone was last fetched/.test(src));
  ok('unknown can never come out fresh', /level: worst\(readLevel, 'aging'\)/.test(src));
  ok('the overall level is the WORSE of the read and the clone', /const worst = /.test(src) && /worst\(readLevel, cloneLevel\)/.test(src));
  ok('a current read of a stale clone has its own sentence, because nobody works that out alone',
    /current read of a clone that has not caught up/.test(src));
  ok('pure: no clock of its own, no git, no fetch',
    !/Date\.now\(\)/.test(src) && !/execFile|spawn/.test(src) && !/fetch\(/.test(src));
}

// ── the render path must not reintroduce the lie ───────────────────────────────────────────────────────────────
{
  const stage = read('app/owner/agent-yard/stage.tsx');
  ok('an age is shown, not a wall-clock time', /fresh\.readWords/.test(stage));
  ok('failed reads are counted, not swallowed', /setFailedReads\(\(n\) => n \+ 1\)/.test(stage));
  ok('and the count resets on a good read', /setFailedReads\(0\)/.test(stage));
  ok('the age advances on its own — a dead poll must not freeze it on screen',
    /setInterval\(\(\) => setClockTick/.test(stage));
  ok('that ticking clock only runs when the switch is on', /if \(!freshness\) return;/.test(stage));
}

// ── the areas this work was told to leave alone ────────────────────────────────────────────────────────────────
{
  const FORBIDDEN = /(dunk|karate|\brim\b|court|audio|sample)/i;
  for (const f of ['lib/agents/freshness.ts', 'lib/agents/surveyRun.ts', 'app/owner/agent-yard/stage.tsx']) {
    const bad = read(f).split('\n')
      .filter((l) => /^\s*import\b/.test(l) || /\bfrom '/.test(l))
      .filter((l) => FORBIDDEN.test(l) && !/venice\/protoScene/.test(l));
    ok(`untouched: ${f} imports nothing from the dunk, karate, rim, court or audio areas`, bad.length === 0, bad.join(' | '));
  }
}

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
