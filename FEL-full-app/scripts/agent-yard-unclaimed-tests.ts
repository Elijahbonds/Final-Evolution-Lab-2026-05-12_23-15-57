/**
 * scripts/agent-yard-unclaimed-tests.ts — the fences round "branches no body here is showing". Found by ci-suite.
 *
 * Behaviour is in lib/agents/unclaimed.test.ts; the real page is scripts/probes/agent-yard/unclaimed.mts.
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
  ok('flag: it has a switch of its own', /export function isYardUnclaimedEnabled\(\)/.test(access));
  ok('flag: separate from the log and the interactions switches',
    /AGENT_YARD_UNCLAIMED_ENABLED/.test(access) && /AGENT_YARD_LOG_ENABLED/.test(access) && /AGENT_YARD_INTERACT_ENABLED/.test(access));
  ok('flag: documented in .env.example, empty', /\nAGENT_YARD_UNCLAIMED_ENABLED=""/.test(raw('.env.example')));
  ok('flag: read on the server, never a NEXT_PUBLIC_ switch', !/NEXT_PUBLIC_AGENT_YARD/.test(raw('.env.example')));
}

// ── off means not computed and not sent, not merely not drawn ──────────────────────────────────────────────────
{
  const route = read('app/api/owner/agents/route.ts');
  const run = read('lib/agents/surveyRun.ts');
  // Checks the PROPERTY, not the whole argument list. The first version pinned the exact single-argument call and
  // went red the moment a second option (freshness) was added beside it — a guard that fails on an unrelated,
  // correct change is noise, and the thing worth asserting is that the route gates this on the switch.
  ok('off: the route asks for it only when the switch is on',
    /takeSurvey\(\{[^}]*unclaimed: isYardUnclaimedEnabled\(\)/.test(route));
  ok('off: the survey computes it only when asked — the branch names never leave the process otherwise',
    /o\.unclaimed\s*\n?\s*\?\s*unclaimedBranches\(/.test(run) || /const unclaimed = o\.unclaimed/.test(run));
  ok('off: the panel renders off the survey field itself, so there is nothing sent-but-hidden',
    /\{survey\?\.unclaimed \?/.test(read('app/owner/agent-yard/stage.tsx')));
  ok('off: it stays OPTIONAL on FleetSurvey, so an absent field is the normal case',
    /readonly unclaimed\?: readonly UnclaimedBranch\[\];/.test(read('lib/agents/survey.ts')));
}

// ── the rule is about bodies, not about name patterns ──────────────────────────────────────────────────────────
{
  const src = read('lib/agents/unclaimed.ts');
  ok('rule: a branch is excluded because something SHOWS it, not because of how it is named',
    /shown\.has\(b\)/.test(src) && !/isLaneRef/.test(src));
  ok('rule: the caller passes what actually got a body', /shown\?: ReadonlySet<string>/.test(src));
  ok('rule: and the survey passes the very lane workers it gave bodies to',
    /shown: new Set\(liveWorkers\.map/.test(read('lib/agents/surveyRun.ts')));
  ok('rule: one list feeds both the bodies and that set, so none can fall between them',
    /const liveWorkers = liveLaneWorkers\(/.test(read('lib/agents/surveyRun.ts')));
}

// ── it does not guess ──────────────────────────────────────────────────────────────────────────────────────────
{
  const src = read('lib/agents/unclaimed.ts');
  ok('no guessing: a near miss matches a WHOLE path segment, never a substring',
    /segments\.includes\(a\.id\)/.test(src) && !/\.includes\(a\.id\) \|\| b\.includes/.test(src));
  ok('no guessing: no fuzzy or edit-distance matching anywhere', !/levenshtein|distance|fuzzy|soundex/i.test(src));
  ok('pure: no clock of its own', !/Date\.now\(\)/.test(src) && !/new Date\(/.test(src));
  ok('pure: it never mutates the rows it was given', !/rows\.sort\(|rows\.push\(|rows\.splice\(/.test(src));
  ok('bounded: newest first and capped', /MAX_UNCLAIMED/.test(src) && /\.slice\(0, Math\.max\(0, max\)\)/.test(src));
  ok('read-only: it runs no git of its own — it reads refs the survey already had',
    !/execFile|spawn|exec\(/.test(src));
}

// ── the areas this work was told to leave alone ────────────────────────────────────────────────────────────────
{
  const FORBIDDEN = /(dunk|karate|\brim\b|court|audio|sample)/i;
  for (const f of ['lib/agents/unclaimed.ts', 'lib/agents/surveyRun.ts', 'app/api/owner/agents/route.ts']) {
    const bad = read(f).split('\n')
      .filter((l) => /^\s*import\b/.test(l) || /\bfrom '/.test(l))
      .filter((l) => FORBIDDEN.test(l) && !/venice\/protoScene/.test(l));
    ok(`untouched: ${f} imports nothing from the dunk, karate, rim, court or audio areas`, bad.length === 0, bad.join(' | '));
  }
}

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
