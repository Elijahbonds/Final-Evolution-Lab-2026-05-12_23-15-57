/**
 * scripts/agent-yard-keys-tests.ts — the fences round reaching a body without a mouse. Found by ci-suite.
 *
 * Behaviour is in lib/babylon/agents/agentKeys.test.ts; the real page is scripts/probes/agent-yard/keys.mts.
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
  ok('flag: it has a switch of its own', /export function isYardKeysEnabled\(\)/.test(access));
  ok('flag: documented in .env.example, empty', /\nAGENT_YARD_KEYS_ENABLED=""/.test(raw('.env.example')));
  ok('flag: five independent yard switches, none on by default',
    ['INTERACT', 'LOG', 'UNCLAIMED', 'FRESHNESS', 'KEYS'].every((n) => new RegExp(`AGENT_YARD_${n}_ENABLED=""`).test(raw('.env.example'))));
}

// ── off means no listener, not a listener that declines ────────────────────────────────────────────────────────
{
  const stage = read('app/owner/agent-yard/stage.tsx');
  ok('off: the key listener is only installed when the switch is on', /if \(!keys\) return;\s*\n\s*const onKey/.test(stage));
  ok('off: and it is removed again on unmount', /removeEventListener\('keydown', onKey\)/.test(stage));
  ok('off: no live region when the switch is off', /\{keys \? \(/.test(stage));
}

// ── it does not fight the cameras ──────────────────────────────────────────────────────────────────────────────
{
  const src = read('lib/babylon/agents/agentKeys.ts');
  const proto = raw('lib/adventure/venice/protoScene.ts');
  ok('the walk camera really does bind the arrows and WASD — the reason we use neither',
    /keysUp = \[87, 38\]/.test(proto) && /keysLeft = \[65, 37\]/.test(proto));
  ok('no arrow key is claimed', !/Arrow(Up|Down|Left|Right)/.test(src.replace(/^.*WHY NOT.*$/gm, '')));
  ok('no WASD letter is claimed',
    !/\['w'|"w"|'a', 'd'/.test(src) && /NEXT = new Set\(\['j', 'J'\]\)/.test(src) && /PREV = new Set\(\['k', 'K'\]\)/.test(src));
  ok('a press that is not ours returns before anything is prevented',
    /if \(!act\) return;/.test(read('app/owner/agent-yard/stage.tsx')));
}

// ── it does not swallow other people's shortcuts ───────────────────────────────────────────────────────────────
{
  const src = read('lib/babylon/agents/agentKeys.ts');
  ok('a held modifier is never ours', /if \(e\.ctrlKey \|\| e\.metaKey \|\| e\.altKey\) return null;/.test(src));
  ok('someone typing keeps their letters', /TYPING\.test\(tag\)/.test(src) && /isContentEditable/.test(src));
}

// ── browsing is not travelling ─────────────────────────────────────────────────────────────────────────────────
{
  const stage = read('app/owner/agent-yard/stage.tsx');
  ok('the cursor is its own state, apart from what the camera is looking at',
    /const \[cursor, setCursor\]/.test(stage) && /const \[focused, setFocused\]/.test(stage));
  ok('moving the cursor does NOT move the camera — only Enter does',
    /if \(act === 'focus'\)[\s\S]{0,200}focusRow\(/.test(stage));
  ok('the cursor is marked apart from the camera’s subject', /cursor === r\.id \? ' ring-1/.test(stage));
}

// ── it can be heard, not only seen ─────────────────────────────────────────────────────────────────────────────
{
  const stage = raw('app/owner/agent-yard/stage.tsx');
  ok('every move is announced in a live region', /aria-live="assertive"/.test(stage) && /role="status"/.test(stage));
  ok('the region is always present, only its text changes — one added with its text often goes unread',
    /className="sr-only" role="status"/.test(stage));
  ok('the row under the cursor is marked for assistive tech, not only in colour', /aria-current=/.test(stage));
  ok('the keys are discoverable rather than secret', /j \/ k to move/.test(stage));
  ok('what is read names the position in the list', /index: i, of: ids\.length/.test(stage));
}

// ── the areas this work was told to leave alone ────────────────────────────────────────────────────────────────
{
  const FORBIDDEN = /(dunk|karate|\brim\b|court|audio|sample)/i;
  for (const f of ['lib/babylon/agents/agentKeys.ts', 'app/owner/agent-yard/stage.tsx']) {
    const bad = read(f).split('\n')
      .filter((l) => /^\s*import\b/.test(l) || /\bfrom '/.test(l))
      .filter((l) => FORBIDDEN.test(l) && !/venice\/protoScene/.test(l));
    ok(`untouched: ${f} imports nothing from the dunk, karate, rim, court or audio areas`, bad.length === 0, bad.join(' | '));
  }
}

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
