/**
 * scripts/agent-yard-log-tests.ts — the fences round the yard's CHANGE LOG. Found by scripts/ci-suite.ts.
 *
 * Owner, 2026-12-29: new features ship switched OFF. So most of what is checked here is the OFF case, plus the two
 * promises the log makes about itself: that it keeps nothing anywhere, and that it never claims to have seen more
 * than it watched.
 *
 * Behaviour is in lib/agents/yardLog.test.ts; the real page, flag on and off, is scripts/probes/agent-yard/log.mts.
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

// ── its own switch, off until set ──────────────────────────────────────────────────────────────────────────────
{
  const access = read('lib/agents/yardAccess.ts');
  ok('flag: the log has a switch of its own', /export function isYardLogEnabled\(\)/.test(access));
  ok('flag: it is separate from the interactions switch, so either can be taken alone',
    /AGENT_YARD_LOG_ENABLED/.test(access) && /AGENT_YARD_INTERACT_ENABLED/.test(access));
  ok('flag: documented in .env.example, empty, so a real build starts with it off',
    /\nAGENT_YARD_LOG_ENABLED=""/.test(raw('.env.example')));
  ok('flag: read on the server, never shipped as a NEXT_PUBLIC_ switch',
    !/NEXT_PUBLIC_AGENT_YARD/.test(raw('.env.example')) && /isYardLogEnabled\(\)/.test(read('app/owner/agent-yard/page.tsx')));
}

// ── off means nothing is recorded, not merely nothing shown ────────────────────────────────────────────────────
{
  const stage = read('app/owner/agent-yard/stage.tsx');
  ok('off: moves are only recorded when the flag is on — not recorded and then hidden',
    /if \(log\) setChanges\(/.test(stage));
  ok('off: the panel is only rendered when the flag is on', /\{log && open \?/.test(stage));
}

// ── it keeps nothing, anywhere ─────────────────────────────────────────────────────────────────────────────────
{
  const logSrc = read('lib/agents/yardLog.ts');
  const stage = read('app/owner/agent-yard/stage.tsx');
  const PERSIST = /(localStorage|sessionStorage|indexedDB|document\.cookie|fetch\(|prisma|writeFile|navigator\.sendBeacon)/;
  ok('keeps nothing: the log module touches no storage, no network and no database', !PERSIST.test(logSrc));
  ok('keeps nothing: nothing in the stage writes the log anywhere',
    !/(localStorage|sessionStorage|indexedDB|document\.cookie|sendBeacon)/.test(stage));
  ok('keeps nothing: so there is no retention, migration or deletion question for the owner to answer',
    !/retention|expiry|purge|delete/i.test(logSrc));
}

// ── it is bounded, pure, and honest about what it saw ──────────────────────────────────────────────────────────
{
  const logSrc = read('lib/agents/yardLog.ts');
  ok('bounded: there is a cap, and recording applies it', /LOG_CAP/.test(logSrc) && /\.slice\(0, Math\.max\(0, cap\)\)/.test(logSrc));
  ok('pure: it never reads a clock of its own — every time is handed in',
    !/Date\.now\(\)/.test(logSrc) && !/new Date\(/.test(logSrc));
  ok('pure: recording never mutates the log it was given', !/\.push\(|\.unshift\(|\.splice\(/.test(logSrc));
  ok('quiet ticks are free: an empty set of moves returns the very same array',
    /if \(moves\.length === 0\) return log;/.test(logSrc));
  ok('honest: it can say how far back it speaks for, measured from when watching BEGAN',
    /export function logCoverage\(/.test(logSrc) && /now - sinceMs/.test(logSrc));
  ok('honest: it admits when the ring has wrapped and the oldest moves are gone',
    /full: log\.length >= cap/.test(logSrc));
  ok('honest: the panel says how long it has been watching, so an empty list cannot read as "nothing happened"',
    /nothing has moved in that time/.test(raw('app/owner/agent-yard/stage.tsx')));
  ok('honest: and stops claiming to reach back to the start once it has wrapped',
    /older ones have scrolled off/.test(raw('app/owner/agent-yard/stage.tsx')));
}

// ── the areas this work was told to leave alone ────────────────────────────────────────────────────────────────
{
  const FORBIDDEN = /(dunk|karate|\brim\b|court|audio|sample)/i;
  for (const f of ['lib/agents/yardLog.ts', 'lib/agents/yardAccess.ts', 'app/owner/agent-yard/stage.tsx']) {
    const bad = read(f).split('\n')
      .filter((l) => /^\s*import\b/.test(l) || /\bfrom '/.test(l))
      .filter((l) => FORBIDDEN.test(l) && !/venice\/protoScene/.test(l));
    ok(`untouched: ${f} imports nothing from the dunk, karate, rim, court or audio areas`, bad.length === 0, bad.join(' | '));
  }
}

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
