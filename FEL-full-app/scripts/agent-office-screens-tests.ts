/**
 * scripts/agent-office-screens-tests.ts — the office's big displays. Found by ci-suite.
 *
 * Owner, 2026-12-29: "Put the agent bodies at their desks, with their live screens shown on the office's big
 * displays." Behind AGENT_OFFICE_SCREENS_ENABLED, default '0'.
 *
 * The behaviour is measured by lib/agents/officeScreens.test.ts (the layout and what a panel says) and
 * lib/babylon/agents/OfficeScreens.test.ts (a real scene, and what survives a stand-down). These are the fences the
 * feature must not drift past: the switch really defaults off, the wall adds no route, it stays a guest in the hub's
 * scene, and it never claims to see more than git can tell it.
 */

import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(__dirname, '..');
let pass = 0;
let fail = 0;
const ok = (what: string, got: boolean, saw?: string) => {
  if (got) { pass += 1; console.log(`  ok   ${what}`); }
  else { fail += 1; console.log(`  FAIL ${what}${saw ? `  — ${saw}` : ''}`); }
};
const raw = (f: string) => (existsSync(join(ROOT, f)) ? readFileSync(join(ROOT, f), 'utf8') : '');
const code = (f: string) => raw(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');

const pure = code('lib/agents/officeScreens.ts');
const view = code('lib/babylon/agents/OfficeScreens.ts');
const stage = code('app/owner/agent-yard/stage.tsx');
const page = code('app/owner/agent-yard/page.tsx');
const access = code('lib/agents/yardAccess.ts');
const env = raw('.env.example');

// ── the files are really there ──────────────────────────────────────────────────────────────────────────────────
// Several fences below are NEGATIVE ("does not mention a socket"), and a negative regex passes on an empty string.
// So a mistyped path would make them green while measuring nothing. Prove the files were read before trusting any of
// it — this is the known-good control for every assertion in this file.
{
  const sources: [string, string][] = [
    ['lib/agents/officeScreens.ts', pure], ['lib/babylon/agents/OfficeScreens.ts', view],
    ['app/owner/agent-yard/stage.tsx', stage], ['app/owner/agent-yard/page.tsx', page],
    ['lib/agents/yardAccess.ts', access], ['.env.example', env],
  ];
  for (const [name, text] of sources) ok(`read: ${name} is there and not empty`, text.trim().length > 40);
}

// ── the switch, and that it is really off ──────────────────────────────────────────────────────────────────────
{
  ok('switch: the office’s displays have their own gate', /isOfficeScreensEnabled/.test(access));
  ok('switch: ON only for the exact string "1" — no truthy-string accidents',
    /AGENT_OFFICE_SCREENS_ENABLED === '1'/.test(access));
  ok('switch: documented in .env.example, defaulting to \'0\' as the owner asked',
    /AGENT_OFFICE_SCREENS_ENABLED='0'/.test(env));
  ok('switch: read on the SERVER, so it never has to be a NEXT_PUBLIC_ flag',
    /isOfficeScreensEnabled\(\)/.test(page) && !/NEXT_PUBLIC_AGENT_OFFICE/.test(page + stage));
  ok('switch: off, the wall is never built', /if \(screens\) \{/.test(stage));
  ok('switch: off, nothing is repainted either', /if \(!screens\) return;/.test(stage));
}

// ── no new route ────────────────────────────────────────────────────────────────────────────────────────────────
{
  const routes = ['app/owner/agent-screens', 'app/owner/office-screens', 'app/api/owner/screens'];
  ok('no new route: the wall lives on the page the office already had',
    routes.every((r) => !existsSync(join(ROOT, r))), routes.join(', '));
  ok('no new route: nothing new under app/api for it', !existsSync(join(ROOT, 'app/api/owner/office-screens')));
}

// ── a guest in someone else's scene ─────────────────────────────────────────────────────────────────────────────
{
  ok('guest: everything it makes is named __agent_screen*, which the leak census already looks for',
    (view.match(/__agent_screen/g) ?? []).length >= 4);
  ok('guest: dispose takes the TEXTURES too — material.dispose() alone leaves a canvas per panel',
    /material\?\.dispose\(false, true\)/.test(view));
  ok('guest: it disposes its own root', /root\.dispose\(\)/.test(view));
  ok('guest: a repaint makes no new objects — it paints the canvas it already has',
    !/new DynamicTexture/.test(view.split('repaint(rows)')[1] ?? ''));
  ok('guest: an unchanged panel is not redrawn', /if \(key === p\.last\) return;/.test(view));
}

// ── it only knows what git knows ────────────────────────────────────────────────────────────────────────────────
{
  ok('honesty: the wall reads rows, never a terminal, a socket or a file',
    !/WebSocket|EventSource|child_process|readFile|fetch\(/.test(view + pure));
  ok('honesty: only agents with something live get a panel',
    /LIVE_STATES/.test(pure) && /'blocked', 'review', 'working'/.test(pure));
  ok('honesty: an office where nobody works shows no panels, and SAYS so rather than going dark silently',
    /WALL_IDLE_WORDS/.test(pure) && /WALL_IDLE_WORDS/.test(view));
  ok('honesty: the most urgent fill the wall, by the same urgency the readout sorts by',
    /STATE_URGENCY/.test(pure));
  ok('honesty: never more panels than the wall has', /\.slice\(0, cap\)/.test(pure));
}

// ── where the numbers live ──────────────────────────────────────────────────────────────────────────────────────
{
  ok('layout: the view holds no coordinates of its own — it is handed the yard’s',
    /centreX/.test(view) && !/\b17[0-9]\b|\b20[0-4]\b/.test(view));
  ok('layout: the stage passes the yard’s OWN bounds, so moving the yard moves the wall',
    /YARD\.minX \+ YARD\.maxX/.test(stage) && /YARD\.minZ/.test(stage));
  ok('layout: the pure module decides where panels hang', /screenSlots\(/.test(view));
}

// ── the readout and the wall cannot disagree ────────────────────────────────────────────────────────────────────
{
  ok('live: the wall repaints from the same rows the readout shows', /wall\.current\?\.repaint\(rows\)/.test(stage));
  ok('live: a panel shows the BRANCH as well as the line, which carries the commit subject',
    /branch/.test(pure) && /branch:/.test(stage));
  ok('both test files exist and are new ones',
    existsSync(join(ROOT, 'lib/agents/officeScreens.test.ts'))
    && existsSync(join(ROOT, 'lib/babylon/agents/OfficeScreens.test.ts')));
}

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
