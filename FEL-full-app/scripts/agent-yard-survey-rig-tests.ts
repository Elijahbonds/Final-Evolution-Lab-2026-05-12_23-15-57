/**
 * scripts/agent-yard-survey-rig-tests.ts — keeps the git layer's test honest. Found by ci-suite.
 *
 * lib/agents/surveyRun.test.ts runs `takeSurvey` against a REAL throwaway repository. That is the whole value of it:
 * a mocked `execFile` would only prove the test agrees with itself about what git prints, which is the very
 * assumption worth checking. These fences exist so that it cannot quietly become a mock later and still look green.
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
const raw = (f: string) => readFileSync(join(ROOT, f), 'utf8');
const strip = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');

const TEST = 'lib/agents/surveyRun.test.ts';
const src = strip(raw(TEST));

// ── it must stay a real rig ────────────────────────────────────────────────────────────────────────────────────
{
  ok('the git layer is tested at all', src.length > 0 && /takeSurvey/.test(src));
  ok('against a real repository it builds itself', /\['init'/.test(src) && /mkdtempSync/.test(src));
  ok('NOT against a mocked git — that would only prove the test agrees with itself',
    !/vi\.mock\(['"]node:child_process/.test(src) && !/vi\.mock\(['"]node:util/.test(src));
  ok('it commits real commits, so ahead/behind counts come from git’s own arithmetic',
    /'commit', '-q', '-m'/.test(src));
}

// ── the cases a live probe against this repository cannot reach ────────────────────────────────────────────────
{
  ok('covers a branch that genuinely conflicts with the lane', /conflicted\)\.toBe\(true\)/.test(src));
  ok('covers a conflicting path with a SPACE in it — the parse that was verified by hand before',
    /a file with spaces\.txt/.test(src));
  ok('covers an agent with nothing landed reading as nothing landed', /branch\)\.toBeUndefined\(\)/.test(src));
  ok('covers an integration lane that does not exist becoming notes, not an exception',
    /this-ref-does-not-exist/.test(src));
  ok('covers a directory that is not a repository at all', /not-a-repo/.test(src));
  ok('covers a clone that has never fetched having no answer about its freshness',
    /fetchedMs\)\.toBeUndefined\(\)/.test(src));
  ok('covers both switches being absent from the survey unless asked for',
    /unclaimed\)\.toBeUndefined\(\)/.test(src));
}

// ── it must not depend on the machine it runs on ───────────────────────────────────────────────────────────────
{
  // the survey's clock must be a FIXED constant. A blanket ban on Date.now() was the wrong assertion: the test
  // legitimately uses it to name a unique temp directory, which is nothing to do with what the survey is told.
  ok('the survey is handed a fixed clock, never the wall clock',
    /now: \(\) => NOW/.test(src) && /const NOW = Date\.UTC\(/.test(src));
  ok('and nothing passes Date.now() to the survey itself', !/now: \(\) => Date\.now\(\)/.test(src));
  ok('it skips with a reason where git is missing rather than failing', /describe\.skipIf\(!haveGit\)/.test(src));
  ok('it never reads the project’s own repository — a test that read FEL’s branches would drift with them',
    !/process\.cwd\(\)/.test(src) && /cwd: repo/.test(src));
  ok('its temp repository lives under the OS temp dir, not in the project', /tmpdir\(\)/.test(src));
  ok('and is MOVED aside, never removed', /renameSync/.test(src) && !/rmSync|\brm\(/.test(src));
}

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
