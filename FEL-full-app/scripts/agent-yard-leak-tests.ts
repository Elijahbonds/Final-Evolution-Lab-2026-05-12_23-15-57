/**
 * scripts/agent-yard-leak-tests.ts — the fences that keep the agent yard a well-behaved guest. Found by ci-suite.
 *
 * The yard mounts into the Venice hub's scene. It does not own that scene, does not create it, and must hand it back
 * exactly as it found it — and it is rebuilt from scratch on every roster change, so anything it fails to clean up is
 * leaked on a loop rather than once.
 *
 * The measurement itself lives in scripts/probes/agent-yard/leak.mts, which needs a real GPU scene. These are the
 * source-level fences that stop the fix from being quietly undone, plus the lesson that found it.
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

// ── the two leaks that were found, each with the line that fixed it ────────────────────────────────────────────
{
  const body = read('lib/babylon/agents/agentBody.ts');
  ok('scratch materials are collected while the parts are built', /const scratch: StandardMaterial\[\] = \[\];/.test(body));
  ok('and disposed once the bake has read their colours — a mesh dispose does not take its material',
    /for \(const m of scratch\) m\.dispose\(\);/.test(body));
  ok('including when building throws part-way through, so a failed body leaks nothing either',
    (body.match(/for \(const m of scratch\) m\.dispose\(\);/g) ?? []).length >= 2);

  const yard = read('lib/babylon/agents/AgentYard.ts');
  ok('nameplate materials are disposed WITH their textures — Babylon leaves textures behind otherwise',
    /e\.material\?\.dispose\(false, true\)/.test(yard));
}

// ── the census that found them ─────────────────────────────────────────────────────────────────────────────────
{
  const src = read('lib/babylon/agents/sceneCensus.ts');
  ok('the census counts duplicates — Babylon holds many objects of one name',
    /out\[i\.name\] = \(out\[i\.name\] \?\? 0\) \+ 1/.test(src));
  ok('it covers materials and textures, not only meshes — the mesh count was already green while 28 textures leaked',
    /textures: tally\(scene\.textures\)/.test(src) && /materials: tally\(scene\.materials\)/.test(src));
  ok('it counts observers, which leak without appearing in any list of objects', /pointerObservers/.test(src));
  ok('it is pure: no Babylon import, so it can be tested with plain objects',
    !/@babylonjs/.test(src) && !/from 'babylonjs/.test(src));
  // the intent is "it never touches the scene", not "it never writes to anything": the census builds its own tallies
  // and its own diff list, so a blanket ban on .push() was the wrong assertion and failed on correct code
  ok('it disposes nothing — a census that changed what it counted would be worthless',
    !/\.dispose\(/.test(src));
  ok('and it never assigns to anything on the scene it was handed', !/scene\.\w+(\.\w+)*\s*=[^=]/.test(src));
}

// ── the probe must test for a LEAK, not for a diff that cannot see one ─────────────────────────────────────────
{
  const probe = raw('scripts/probes/agent-yard/leak.mts');
  ok('the probe looks for the yard’s own objects surviving a stand-down, directly',
    /const MINE = \/\^__agent_\//.test(probe) && /survivors\.length === 0/.test(probe));
  ok('it records WHY a mounted-versus-stood-down diff cannot find a leak, so nobody rebuilds that mistake',
    /cannot detect a leak at all/.test(probe));
  ok('it runs several cycles, because "clean once" is not the claim that matters', /for \(let i = 0; i < 3; i \+= 1\)/.test(probe));
  ok('it imports the census rather than reimplementing it, so guard and probe cannot drift',
    /from '\.\.\/\.\.\/\.\.\/lib\/babylon\/agents\/sceneCensus\.ts'/.test(probe));
}

// ── a guest does not redecorate ────────────────────────────────────────────────────────────────────────────────
{
  const yard = read('lib/babylon/agents/AgentYard.ts');
  ok('the yard disposes only what hangs from its own root', /root\.dispose\(\)/.test(yard));
  ok('every object the yard makes carries its own prefix, which is what makes a leak findable at all',
    /AGENT_MESH/.test(yard) && /export const AGENT_MESH = '__agent_'/.test(read('lib/babylon/agents/agentBody.ts')));
  ok('the shared baking code was not changed to fix this — the leak was the yard’s own scratch',
    /sanct_baked/.test(read('lib/sanctuary/bodyBake.ts')));
}

// ── the areas this work was told to leave alone ────────────────────────────────────────────────────────────────
{
  const FORBIDDEN = /(dunk|karate|\brim\b|court|audio|sample)/i;
  for (const f of ['lib/babylon/agents/sceneCensus.ts', 'lib/babylon/agents/agentBody.ts', 'lib/babylon/agents/AgentYard.ts']) {
    const bad = read(f).split('\n')
      .filter((l) => /^\s*import\b/.test(l) || /\bfrom '/.test(l))
      .filter((l) => FORBIDDEN.test(l) && !/venice\/protoScene/.test(l));
    ok(`untouched: ${f} imports nothing from the dunk, karate, rim, court or audio areas`, bad.length === 0, bad.join(' | '));
  }
}

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
