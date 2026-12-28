// THE AGENT YARD (docs/AGENT-YARD.md): the headless suite ci-suite finds. It checks the things a unit test cannot —
// the chain from git's own output to a standing yard, and the fences that keep this view the owner's alone.
//
// Covers: the survey's text shaping end to end; the yard's roster composition from a survey; that an agent the
// repository cannot see is OFFLINE and FROZEN whatever the facts say; that the yard sits clear of the shipped hub;
// that the page and the API route 404 outside `next dev`; that no player route reaches the yard; and that the yard's
// own modules import no publish path, no network and no deploy.
//
//   npx tsx scripts/agent-yard-tests.ts
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { agentBranchNs, FLEET, agentById, seenAgents } from '../lib/agents/fleet';
import { agentLineOf, agentStateOf, tally, type AgentFacts } from '../lib/agents/agentState';
import { isFrozen, poseAt } from '../lib/babylon/agents/agentPose';
import { AGENT_H, agentShape, shapeTopY } from '../lib/babylon/agents/agentShape';
import { layOutStations, inYard, overlaps, YARD } from '../lib/agents/yardLayout';
import { v1Area } from '../lib/adventure/venice/hubWorld';
import { yardRoster, laneWorkerDef } from '../lib/babylon/agents/AgentYard';
import { parseRefs, newestByAgent, liveLaneWorkers, factsOf, type FleetSurvey } from '../lib/agents/survey';

let pass = 0, fail = 0;
const ok = (n: string, c: boolean, x = '') => { if (c) { pass++; console.log(`  ok   ${n}`); } else { fail++; console.log(`  FAIL ${n} ${x}`); } };
const ROOT = resolve(__dirname, '..');
const NOW = Date.parse('2026-12-28T12:00:00Z');

console.log('[agent-yard] OFFLINE — local git reads only, no model called, no agent contacted.');

// ── the chain: git's own text → facts → states ─────────────────────────────────────────────────────────────────────
{
  // exactly what `git for-each-ref --format=...` prints, including a subject with a pipe in it
  const text = [
    `origin/hub/night-beach|${Math.floor(NOW / 1000) - 600}|builder: a night beach look`,
    `origin/lane/finish-release|${Math.floor(NOW / 1000) - 60}|Merge pull request #934`,
    `origin/lane/hoops-body|${Math.floor(NOW / 1000) - 3600}|hoops: the shot on the body's clock | phase 7`,
    'garbage with no pipes',
    `origin/lane/ancient|${Math.floor(NOW / 1000) - 60 * 86400}|something old`,
  ].join('\n');
  const rows = parseRefs(text);
  ok('chain: the malformed line is skipped, the good ones kept', rows.length === 4);

  const newest = newestByAgent(rows);
  ok('chain: the Builder gets its hub/ branch', newest.get('builder')?.ref === 'origin/hub/night-beach');
  ok('chain: the Coordinator gets the integration lane', newest.get('coordinator')?.ref === 'origin/lane/finish-release');

  const workers = liveLaneWorkers(rows, Math.floor(NOW / 1000));
  ok('chain: one lane worker, the live one, and not the stale or the owned branches',
    workers.length === 1 && workers[0].name === 'hoops-body', workers.map((w) => w.name).join());

  const builder = factsOf('builder', newest.get('builder'), { ahead: 2, behind: 0 }, false);
  ok('chain: a commit ten minutes old reads as working', agentStateOf(agentById('builder')!, builder, NOW) === 'working');
  ok('chain: its line is the commit subject', agentLineOf(agentById('builder')!, builder, 'working') === 'builder: a night beach look');

  const conflicted = factsOf('builder', newest.get('builder'), { ahead: 2, behind: 9 }, true);
  ok('chain: a real conflict reads as blocked and says so',
    agentStateOf(agentById('builder')!, conflicted, NOW) === 'blocked'
    && agentLineOf(agentById('builder')!, conflicted, 'blocked').includes('cannot reach the lane'));
}

// ── the rule the whole thing rests on: an agent nobody can see is offline, and still ────────────────────────────────
{
  const busy: AgentFacts = { id: 'lead', branch: 'hub/x', lastCommitMs: NOW, lastSubject: 'hard at work', ahead: 9, behind: 0 };
  for (const def of FLEET.filter((a) => a.feed === 'none')) {
    const state = agentStateOf(def, { ...busy, id: def.id }, NOW);
    if (state !== 'offline') { ok(`unseen: ${def.id} is offline whatever git says`, false, state); break; }
  }
  ok('unseen: every agent with no feed is offline even handed busy facts',
    FLEET.filter((a) => a.feed === 'none').every((d) => agentStateOf(d, { ...busy, id: d.id }, NOW) === 'offline'));
  ok('unseen: an offline body never moves a single joint',
    isFrozen('offline') && JSON.stringify(poseAt('offline', 0)) === JSON.stringify(poseAt('offline', 9_999, 2.5)));
  ok('unseen: a blocked body is stopped too, not typing',
    isFrozen('blocked') && JSON.stringify(poseAt('blocked', 0)) === JSON.stringify(poseAt('blocked', 400)));
  // Owner, 2026-12-28: every agent lands its work here under `agent/<id>/...`, so every agent is watched. Being
  // watched is not being seen — the checks above still hold an empty namespace to offline and frozen.
  ok('watched: every agent has its own landing namespace',
    FLEET.every((a) => (a.branchPrefix ?? []).includes(agentBranchNs(a.id))),
    FLEET.filter((a) => !(a.branchPrefix ?? []).includes(agentBranchNs(a.id))).map((a) => a.id).join() || undefined);
  ok('watched: the two that landed work here before the convention kept their prefixes',
    (agentById('builder')!.branchPrefix ?? []).includes('hub/')
    && (agentById('coordinator')!.branchPrefix ?? []).includes('lane/finish-release'));
  ok('watched: the yard watches the whole fleet, and no namespace is claimed twice', (() => {
    const all = FLEET.flatMap((a) => a.branchPrefix ?? []);
    return seenAgents().length === FLEET.length && new Set(all).size === all.length;
  })());
}

// ── the yard the survey stands ─────────────────────────────────────────────────────────────────────────────────────
{
  const survey: FleetSurvey = {
    takenMs: NOW,
    against: 'lane/finish-release',
    facts: [{ id: 'builder', branch: 'hub/a', lastCommitMs: NOW - 1000, lastSubject: 'work', ahead: 1, behind: 0 }],
    laneWorkers: [
      { id: 'lane:a', name: 'a', facts: { id: 'lane:a', branch: 'lane/a', lastCommitMs: NOW - 1000, lastSubject: 'lane work', ahead: 1, behind: 0 } },
      { id: 'lane:b', name: 'b', facts: { id: 'lane:b', branch: 'lane/b', lastCommitMs: NOW - 1000, lastSubject: 'more', ahead: 1, behind: 9, conflicted: true } },
    ],
    notes: [],
  };
  const roster = yardRoster(survey);
  ok('yard: the roster is the fleet plus the lane workers git found', roster.length === FLEET.length + 2);
  ok('yard: a lane worker carries the facts git gave it', roster.at(-1)?.facts?.lastSubject === 'more');

  const states = roster.map(({ def, facts }) => agentStateOf(def, facts, NOW));
  const t = tally(states);
  ok('yard: the counts add up to one body per agent', t.working + t.review + t.blocked + t.idle + t.offline === roster.length);
  ok('yard: the conflicted lane worker is the blocked one', t.blocked === 1 && t.working === 2, JSON.stringify(t));

  const stations = layOutStations(roster.map(({ def }) => ({ id: def.id, name: def.name, post: def.post })));
  ok('yard: every agent in the roster gets a station', stations.length === roster.length);
  ok('yard: every station is inside the yard', stations.every((s) => inYard(s.at[0], s.at[1])));
  ok('yard: no two bodies share a place', new Set(stations.map((s) => `${s.at[0]},${s.at[1]}`)).size === stations.length);
  ok('yard: the yard never overlaps the shipped V1 walkable area', !overlaps(YARD, v1Area()));
  ok('yard: a lane worker\u2019s hue is its own, never a roster agent\u2019s',
    !FLEET.some((a) => a.hue === laneWorkerDef('lane:x', 'x', 0).hue));
}

// ── the bodies are built from primitives and nothing else ──────────────────────────────────────────────────────────
{
  for (const def of FLEET) {
    const shape = agentShape(def.hue, 'ring', '#22c55e');
    if (Math.abs(shapeTopY(shape) - AGENT_H) > 0.01) { ok(`body: ${def.id} stands ${AGENT_H} m`, false, String(shapeTopY(shape))); break; }
  }
  ok('body: every agent stands the same height, measured from its own shape',
    FLEET.every((d) => Math.abs(shapeTopY(agentShape(d.hue, 'ring', '#fff')) - AGENT_H) <= 0.01));
  const src = readFileSync(join(ROOT, 'lib/babylon/agents/agentShape.ts'), 'utf8');
  ok('body: the shape module names no asset file, URL or loader', !/\.glb|\.gltf|https?:|SceneLoader|ImportMesh|AssetContainer/.test(src));
}

// ── the fences that keep this the owner's own view ─────────────────────────────────────────────────────────────────
{
  /** Code only: a comment that *says* "403" or "NODE_ENV" must not trip a check about what the code does. */
  const code = (f: string) => readFileSync(join(ROOT, f), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');

  // Owner, 2026-12-28: the yard is reachable in a real build now, so the fence is the OWNER GATE, not a dev check.
  // It must fail closed twice over — flag off, or not an admin — and refuse with a 404 rather than a 403.
  const page = readFileSync(join(ROOT, 'app/owner/agent-yard/page.tsx'), 'utf8');
  ok('fence: the page is behind the owner gate', /requireYardOwner\(\)/.test(page) && /notFound\(\)/.test(page));
  ok('fence: the page asks not to be indexed', /index: false/.test(page) && /follow: false/.test(page));

  const api = readFileSync(join(ROOT, 'app/api/owner/agents/route.ts'), 'utf8');
  ok('fence: the API route is behind the owner gate', /requireYardOwner\(\)/.test(api) && /status: 404/.test(api));
  ok('fence: the API refuses with 404, never a 403 that would confirm the yard exists',
    !/403/.test(code('app/api/owner/agents/route.ts')));

  const gate = readFileSync(join(ROOT, 'lib/agents/yardAccess.ts'), 'utf8');
  ok('fence: the gate needs BOTH the flag and an admin outside `next dev`',
    /isAgentYardEnabled\(\)/.test(gate) && /requireAdmin\(\)/.test(gate));
  ok('fence: the flag is off unless deliberately turned on', /\?\? ''/.test(gate) && !/\?\? 'on'|\?\? '1'|\?\? 'true'/.test(gate));
  ok('fence: AGENT_YARD_ENABLED is documented in .env.example',
    /^AGENT_YARD_ENABLED=/m.test(readFileSync(join(ROOT, '.env.example'), 'utf8')));
  // The gate must be the ONLY way in: a second door is how an owner-only page quietly becomes a public one.
  for (const f of ['app/owner/agent-yard/page.tsx', 'app/api/owner/agents/route.ts']) {
    const src = code(f).replace(/^import .*$/gm, '');   // the import is not a second door
    ok(`fence: ${f} gates on requireYardOwner and nothing else`,
      (src.match(/requireYardOwner\(\)/g) ?? []).length === 1 && !/NODE_ENV/.test(src), src.trim().slice(0, 90));
  }

  // nothing a player can reach may import the yard
  const reach: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const p = join(dir, name);
      if (statSync(p).isDirectory()) { if (name !== 'node_modules' && name !== '.next') walk(p); continue; }
      if (!/\.(ts|tsx)$/.test(name) || /\.test\.tsx?$/.test(name)) continue;
      const rel = p.slice(ROOT.length + 1);
      if (rel.startsWith('app/owner/') || rel.startsWith('app/api/owner/') || rel.startsWith('lib/agents/') || rel.startsWith('lib/babylon/agents/') || rel.startsWith('scripts/')) continue;
      if (/from '@\/lib\/(agents|babylon\/agents)\//.test(readFileSync(p, 'utf8'))) reach.push(rel);
    }
  };
  for (const d of ['app', 'components', 'lib', 'server']) walk(join(ROOT, d));
  ok('fence: no player route, page or shared module imports the yard', reach.length === 0, reach.join(', '));

  for (const f of ['lib/agents/fleet.ts', 'lib/agents/agentState.ts', 'lib/agents/survey.ts', 'lib/agents/yardLayout.ts', 'lib/babylon/agents/AgentYard.ts', 'lib/babylon/agents/agentBody.ts', 'lib/babylon/agents/agentPose.ts']) {
    const src = readFileSync(join(ROOT, f), 'utf8').replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
    ok(`fence: ${f} reaches no network, no publish path and no deploy`,
      !/\bfetch\(|node:(http|https|net)\b|from '@\/lib\/db'|publishGate|firebase|prisma/i.test(src));
  }

  // the one module that may run a command runs git, and only to read
  const runner = readFileSync(join(ROOT, 'lib/agents/surveyRun.ts'), 'utf8').replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
  const cmds = [...runner.matchAll(/'(for-each-ref|rev-list|merge-tree|fetch|push|checkout|reset|commit|branch|tag|clean)'/g)].map((m) => m[1]);
  ok('fence: the survey runs only read-only git commands',
    cmds.length > 0 && cmds.every((c) => ['for-each-ref', 'rev-list', 'merge-tree'].includes(c)), cmds.join());
  ok('fence: the survey never fetches, pushes or writes a ref', !/'(fetch|push|checkout|reset|commit|branch|tag|clean)'/.test(runner));
}

// ── each body owns its material, or one agent's lamp would recolour the yard ───────────────────────────────────────
{
  const src = readFileSync(join(ROOT, 'lib/babylon/agents/agentBody.ts'), 'utf8');
  // the call carries template literals, so match the line rather than try to balance its braces
  const call = src.split('\n').find((l) => l.includes('bakeParts(scene, inner, parts')) ?? '';
  ok('body: bakeParts is given an `own` name, so the body does not share the scene\u2019s one material',
    call.includes('own:'), call.trim());
  ok('body: the state setter recolours only this body\u2019s own materials',
    /built\.bake\.material\.emissiveColor/.test(src) && /desk\.bake\.material\.emissiveColor/.test(src));
}

// ── the survey script runs, against this very repository ───────────────────────────────────────────────────────────
{
  let out = '';
  let ran = true;
  try {
    out = execFileSync(process.execPath, [require.resolve('tsx/cli'), join(ROOT, 'scripts/agents-survey.mts'), '--json'], {
      cwd: ROOT, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024, timeout: 300_000,
    });
  } catch (e) { ran = false; out = String((e as Error).message); }
  ok('script: agents-survey runs on this repository and prints JSON', ran, out.slice(0, 200));
  if (ran) {
    const s = JSON.parse(out) as FleetSurvey;
    ok('script: it reports one fact row per rostered agent', s.facts.length === FLEET.length, String(s.facts.length));
    ok('script: it says what it measured against', typeof s.against === 'string' && s.against.length > 0);
    ok('script: every unseeable agent came back with no branch',
      FLEET.filter((a) => a.feed === 'none').every((a) => !s.facts.find((f) => f.id === a.id)?.branch));
  }
}

// ── the station's colour, and what a blocked station is allowed to claim ───────────────────────────────────────────
{
  // comments carry the words these checks match on, so they are stripped before anything is matched
  const strip = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  const read = (f: string) => strip(readFileSync(join(ROOT, f), 'utf8'));
  const shape = read('lib/babylon/agents/agentShape.ts');
  const body = read('lib/babylon/agents/agentBody.ts');

  // the mat is what makes the yard readable from the overview, and it must not cost a draw
  ok('station: the mat is part of the desk\u2019s own bake, so 27 of them are still 27 meshes',
    /col: 'mat'/.test(shape) && !/new Mesh|CreateGround/.test(shape));
  ok('station: the mat\u2019s glow follows the state\u2019s own lamp level, so an unlit state stays unlit',
    /mat: \{ hex: stateHex, glow: [\d.]+ \* lamp \}/.test(shape));
  ok('station: a state change REBUILDS the desk \u2014 baked vertex colours cannot be re-tinted, and a stale mat ' +
    'is the yard lying about who is working',
    /desk\.bake\.dispose\(\);\s*\n\s*desk = buildShape\(/.test(body));

  // the age, and the conflicting files: both are measured, never guessed
  const state = read('lib/agents/agentState.ts');
  const yard = read('lib/babylon/agents/AgentYard.ts');
  ok('plate: it says how long ago, so a station three weeks cold does not read like one from five minutes ago',
    /agoWords\(facts\?\.lastCommitMs, now\)/.test(yard) && /agoWords\(facts\?\.lastCommitMs, at\)/.test(yard));
  ok('plate: a blocked station names the files in the way, from merge-tree\u2019s own output',
    /conflictWords\(facts\?\.conflictFiles\)/.test(state));
  const survey = read('lib/agents/survey.ts');
  ok('survey: the conflicting paths are read from the tree listing only, never from the prose after the blank line',
    /if \(line\.trim\(\)\.length === 0\) break;/.test(survey) && /\[0-9a-f\]\{7,64\}/.test(survey));
  ok('survey: a run that is not blocked carries no file list, so the yard cannot claim a conflict it did not measure',
    /conflicted && conflictFiles\.length > 0 \? conflictFiles : undefined/.test(survey));
}

// ── the canvas stand-in is for tests, and must never reach anything that ships ─────────────────────────────────────
{
  const hits = execFileSync('git', ['grep', '-l', 'testing/stubCanvas', '--', 'app', 'lib', 'components', 'scripts'], {
    cwd: ROOT, encoding: 'utf8',
  }).trim().split('\n').filter(Boolean);
  // this file names the module in order to ask about it, and the module names itself; neither is a consumer
  const shipped = hits.filter((f) => !/\.test\.tsx?$/.test(f)
    && !f.endsWith('lib/testing/stubCanvas.ts') && !f.endsWith('scripts/agent-yard-tests.ts'));
  ok('stub: the canvas stand-in is imported by tests ONLY \u2014 it stands in for the browser, never for shipped code',
    shipped.length === 0, shipped.join(', '));
  ok('stub: and it is imported by at least one test, so it is not dead weight',
    hits.some((f) => /\.test\.tsx?$/.test(f)), hits.join(', '));
}

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
