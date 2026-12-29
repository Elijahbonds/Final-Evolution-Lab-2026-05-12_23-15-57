/**
 * scripts/agent-yard-interact-tests.ts — the fences around the yard's NEW interactions (click-to-focus, and the
 * readout's order). Discovered by scripts/ci-suite.ts like every other `*-tests.ts`.
 *
 * Owner, 2026-12-29: "Build new features switched OFF by default." A default-off flag is only worth the guard that
 * holds it there, so what these check is mostly the OFF case: that the switch exists, that it is its own switch,
 * that nothing is installed without it, and that nothing in this feature reaches code it was told to leave alone.
 *
 * Behaviour lives in vitest (lib/agents/yardSort.test.ts, lib/babylon/agents/agentFocus.test.ts,
 * lib/babylon/agents/AgentYardFocus.test.ts) and in a real browser
 * (scripts/probes/agent-yard/interact.mts, which measures the flag on AND off).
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

/** Comments carry the words these checks match on, so they are stripped before anything is matched. */
const strip = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
const read = (f: string) => strip(readFileSync(join(ROOT, f), 'utf8'));
const raw = (f: string) => readFileSync(join(ROOT, f), 'utf8');

// ── the switch, and that it is OFF until someone sets it ───────────────────────────────────────────────────────
{
  const access = read('lib/agents/yardAccess.ts');
  ok('flag: there is a switch of its own for the interactions',
    /export function isYardInteractEnabled\(\)/.test(access));
  ok('flag: it is a SEPARATE switch from the one that decides the yard exists at all',
    /AGENT_YARD_INTERACT_ENABLED/.test(access) && /AGENT_YARD_ENABLED/.test(access)
    && !/AGENT_YARD_INTERACT_ENABLED[\s\S]{0,40}AGENT_YARD_ENABLED\s*\|\|/.test(access));
  ok('flag: it is ON only for an exact yes, so unset, "0" and "" are all off',
    /v === '1' \|\| v === 'true' \|\| v === 'on' \|\| v === 'yes'/.test(access));
  ok('flag: it is documented in .env.example, empty, so a real build starts with it off',
    /\nAGENT_YARD_INTERACT_ENABLED=""/.test(raw('.env.example')));
  ok('flag: it is read on the SERVER, never shipped to the browser as a NEXT_PUBLIC_ switch',
    !/NEXT_PUBLIC_AGENT_YARD/.test(raw('.env.example')) && /isYardInteractEnabled\(\)/.test(read('app/owner/agent-yard/page.tsx')));
}

// ── with the flag off the feature is ABSENT, not hidden ────────────────────────────────────────────────────────
{
  const stage = read('app/owner/agent-yard/stage.tsx');
  ok('off: the pointer handler is installed INSIDE the flag, not installed and then ignored',
    /if \(interact\) \{[\s\S]{0,400}onPointerObservable\.add/.test(stage));
  ok('off: and it is taken off again when the scene goes',
    /onPointerObservable\.remove\(picker\)/.test(stage));
  ok('off: the readout keeps roster order when the flag is off',
    /interact \? sortYardRows\(rows, sort\) : rows/.test(stage));
  ok('off: a row is only a button when the flag is on, so nothing is clickable without it',
    /interact \?[\s\S]{0,200}<button/.test(stage));
  ok('off: the sort control is only rendered when the flag is on',
    /\{interact && open \?/.test(stage));
}

// ── the ordering rules ─────────────────────────────────────────────────────────────────────────────────────────
{
  const sort = read('lib/agents/yardSort.ts');
  ok('order: roster is a mode, and it is the one the readout starts in',
    /'roster'/.test(sort) && /useState<YardSort>\('roster'\)/.test(read('app/owner/agent-yard/stage.tsx')));
  ok('order: every sort breaks ties by roster order, so a list cannot reshuffle under the eye',
    (sort.match(/roster\(a, b\)/g) ?? []).length >= 3);
  ok('order: an unknown mode falls through to roster rather than throwing',
    !/throw/.test(sort));
  ok('order: it never sorts the array it was handed',
    /rows\.map\(\(row, at\) =>/.test(sort) && !/rows\.sort\(/.test(sort));
}

// ── picking answers by node, never by a name that was derived lossily ──────────────────────────────────────────
{
  const focus = read('lib/babylon/agents/agentFocus.ts');
  ok('pick: it matches on the NODE, not on a mesh name (ids go through a lossy transform to make names)',
    !/\.name/.test(focus) && /owners\.get\(node\)/.test(focus));
  ok('pick: the climb is bounded, so a malformed parent chain cannot hang the tab',
    /MAX_CLIMB/.test(focus) && /step < MAX_CLIMB/.test(focus));
  ok('pick: nothing under the pointer is null — the yard never guesses the nearest body',
    /return null;/.test(focus));
  ok('focus: the camera limits are set BEFORE the position, or the old floor clamps the new one',
    /lowerRadiusLimit[\s\S]{0,260}setPosition/.test(read('app/owner/agent-yard/stage.tsx')));
}

// ── the areas this work was told to leave alone ────────────────────────────────────────────────────────────────
{
  // Owner, 2026-12-29: never touch the Venice dunk files, Karate Endless, the rim, the court or audio samples.
  // The yard reads the Venice hub prototype to stand in it, and that is the ONLY thing it may reach for.
  const FORBIDDEN = /(dunk|karate|\brim\b|court|audio|sample)/i;
  const mine = [
    'lib/agents/yardSort.ts',
    'lib/babylon/agents/agentFocus.ts',
    'lib/agents/yardAccess.ts',
    'lib/babylon/agents/AgentYard.ts',
    'app/owner/agent-yard/stage.tsx',
    'app/owner/agent-yard/page.tsx',
    'app/owner/agent-yard/loader.tsx',
  ];
  for (const f of mine) {
    const imports = read(f).split('\n').filter((l) => /^\s*import\b/.test(l) || /\bfrom '/.test(l));
    const bad = imports.filter((l) => FORBIDDEN.test(l) && !/venice\/protoScene/.test(l));
    ok(`untouched: ${f} imports nothing from the dunk, karate, rim, court or audio areas`,
      bad.length === 0, bad.join(' | '));
  }
}

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
