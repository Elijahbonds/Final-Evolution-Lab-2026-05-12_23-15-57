// capture-shots — the screenshot regression capture (quality pass 8, plan #56; docs/QA-GATE-RUNBOOK.md).
//
// Plan #56: "Playwright captures of fixed and rotating camera angles at 1280x800 and 390x844 after every phase, compared
// with the last approved frames." This takes the frames; scripts/qa/diff-shots.mts compares them.
//
// For every non-dunk mode and each viewport (desktop 1280x800; phone 390x844, touch + mobile so the harness picks the
// mobile tier) it opens the mode's page on a server YOU ALREADY STARTED, starts play through the agent bridge, waits a fixed
// number of frames, then shoots the mode's own camera (angle 0, the fixed shot) and the camera turned round the point it
// looks at (the rotating shots). Frames and a manifest.json go to a dated folder outside the repo.
//
//   node --import tsx scripts/qa/capture-shots.mts --base http://127.0.0.1:3000 [--label "after pass 7"]
//     --route '/dev/mode/{mode}?agent=1&perf=off'   the page per mode ({mode} = the registry key). The default needs `next dev`
//                                                   (/dev/mode is 404 in a production build) and the agent bridge (?agent=1).
//     --modes a,b            only these (default: every enabled non-dunk mode); --scope registered adds the dev-only ones
//     --angles 0,90,180,270  0 is the fixed shot
//     --settle 120           frames of play before the first shot          --seed 7   Math.random's seed in the page
//     --out <dir>            default ~/Claude/outbox/qa-gate/shots          --tag x    folder suffix (2026-12-22-x)
//     --fixed-only           do not fail when a page gives no scene to turn the camera in
//
// IT NEVER STARTS A SERVER and it reads no env file: `--base` is required. Do not point the local dev server at production
// data for this (the lane rule: a throwaway database, docs/LANES.md).
// NOT RUN in the session that wrote it (no browser, no server there): the first run on the Mac Mini is its test. What is
// unit-tested is everything it decides (lib/qa/shotPlan.ts: the plan, the names, the orbit, the manifest).
//
// Exit: 0 every planned frame taken · 1 a frame failed or could not rotate · 3 could not start.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { APP_DIR, numArg, outRoot, parseArgs, stop, str, cjs } from './_args.mts';
import * as qaModesNs from '../../lib/qa/qaModes.ts';
const { nonDunkModes, parseRegistry } = cjs(qaModesNs);
import * as shotPlanNs from '../../lib/qa/shotPlan.ts';
import type { ShotEntry, ShotManifest } from '../../lib/qa/shotPlan.ts';
const { DEFAULT_ANGLES, VIEWPORTS, datedFolder, orbit, planShots, shotFile, shotUrl } = cjs(shotPlanNs);
import * as blindAbNs from '../../lib/qa/blindAb.ts';
const { mulberry32 } = cjs(blindAbNs);

const args = parseArgs(process.argv.slice(2));
const base = str(args.base);
if (!base) stop('capture-shots: --base <url> is required (the server you started; this script never starts one).\n  node --import tsx scripts/qa/capture-shots.mts --base http://127.0.0.1:3000');
const route = str(args.route, '/dev/mode/{mode}?agent=1&perf=off');
const seed = numArg(args.seed, 7);
const settle = numArg(args.settle, 120);
const angles = str(args.angles) ? str(args.angles).split(',').map(Number).filter(Number.isFinite) : [...DEFAULT_ANGLES];
const fixedOnly = args['fixed-only'] === true;

const keys = parseRegistry(readFileSync(join(APP_DIR, 'lib/babylon/modes/registry.ts'), 'utf8'));
const scope = str(args.scope, 'enabled') === 'registered' ? 'registered' : 'enabled';
const all = nonDunkModes(keys, scope);
const asked = str(args.modes) ? str(args.modes).split(',').filter(Boolean) : all;
const unknown = asked.filter((m) => !nonDunkModes(keys, 'registered').includes(m));
if (unknown.length) stop(`capture-shots: not a non-dunk registry mode: ${unknown.join(', ')}`);

let chromium: typeof import('playwright-core').chromium | undefined;
try { ({ chromium } = await import('playwright-core')); }
catch { stop('capture-shots: playwright-core is not installed in node_modules (it is a declared dependency: install the app\'s dependencies the usual way, then run again).'); }
let exe = '';
try { exe = (await import('../probes/_chromium.mts')).chromiumExe(); }
catch (e) { stop(`capture-shots: no Chromium found (${(e as Error).message}). Set CHROMIUM_EXE to a Chrome or Chromium binary.`); }

const dir = join(str(args.out) || join(outRoot(), 'shots'), datedFolder(new Date(), str(args.tag)));
if (existsSync(join(dir, 'manifest.json'))) stop(`capture-shots: ${dir} already holds a capture. Pass --tag <name> for a second one today (nothing is overwritten).`);

// In the page: a seeded Math.random (the same venues, casts and questions run to run), and the camera's turn.
// `__name` is the helper tsx's compiler may wrap a function in; the page needs a stand-in for a function's source to run there.
const INIT = `(() => { const __name = (f) => f; const mk = ${mulberry32.toString()}; Math.random = mk(${seed}); })();`;
const TURN = `(deg) => {
  const __name = (f) => f;
  const orbit = ${orbit.toString()};
  const b = window.__NEXUS_AGENT__; const scene = b && b.host && b.host.scene;
  if (!scene || !scene.activeCamera) return false;
  const st = (window.__qaTurn ||= { obs: null, base: null, target: null, last: null });
  const put = (cam, p, t) => { if (cam.setPosition) cam.setPosition(cam.position.clone().copyFromFloats(p.x, p.y, p.z)); else cam.position.copyFromFloats(p.x, p.y, p.z); if (cam.setTarget) cam.setTarget(t); };
  if (st.obs) { scene.onBeforeRenderObservable.remove(st.obs); st.obs = null; if (st.base && st.target) put(scene.activeCamera, st.base, st.target); st.base = st.target = st.last = null; }
  if (!deg) return true;
  const cam0 = scene.activeCamera;
  if (!cam0.getTarget && !cam0.getForwardRay) return false;
  // added LAST, so it runs after the mode's own camera code each frame; the mode's pose is the base, the turn is applied on top
  st.obs = scene.onBeforeRenderObservable.add(() => {
    const cam = scene.activeCamera; if (!cam) return;
    const p = cam.position;
    const moved = !st.last || Math.abs(p.x - st.last.x) + Math.abs(p.y - st.last.y) + Math.abs(p.z - st.last.z) > 1e-5;
    if (moved || !st.base) {
      st.base = { x: p.x, y: p.y, z: p.z };
      st.target = cam.getTarget ? cam.getTarget().clone() : cam.getForwardRay(8).origin.add(cam.getForwardRay(8).direction.scale(8));
    }
    const q = orbit(st.base, st.target, deg);
    put(cam, q, st.target);
    st.last = { x: cam.position.x, y: cam.position.y, z: cam.position.z };
  });
  return true;
}`;
const FRAMES = `(n) => new Promise((res) => { let k = 0; const f = () => (++k >= n ? res(k) : requestAnimationFrame(f)); requestAnimationFrame(f); })`;

const browser = await chromium!.launch({ executablePath: exe, args: ['--use-gl=angle', '--enable-webgl', '--ignore-gpu-blocklist'] })
  .catch((e: Error) => stop(`capture-shots: the browser did not start (${exe}).\n  ${String(e.message).split('\n')[0]}\n  Run this on a machine that can open Chromium (not inside a sandboxed agent session), or set CHROMIUM_EXE.`));
mkdirSync(dir, { recursive: true });
const shots: ShotEntry[] = [];
const plan = planShots(asked, VIEWPORTS, angles);
console.log(`capture-shots: ${asked.length} modes x ${VIEWPORTS.length} sizes x ${angles.length} angles = ${plan.length} frames → ${dir}`);

for (const mode of asked) {
  for (const v of VIEWPORTS) {
    const mine = plan.filter((s) => s.mode === mode && s.viewport === v.id);
    const ctx = await browser.newContext({ viewport: { width: v.width, height: v.height }, deviceScaleFactor: v.deviceScaleFactor, isMobile: v.phone, hasTouch: v.phone });
    await ctx.addInitScript(INIT);
    const page = await ctx.newPage();
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    let failed = '';
    let canTurn = false;
    try {
      await page.goto(shotUrl(base, route, mode), { waitUntil: 'domcontentloaded', timeout: 60_000 });
      await page.waitForSelector('canvas', { timeout: 60_000 });
      const hasBridge = await page.waitForFunction('!!(window.__NEXUS_AGENT__ && window.__NEXUS_AGENT__.host)', undefined, { timeout: 90_000 }).then(() => true).catch(() => false);
      if (hasBridge) {
        await page.evaluate('window.__NEXUS_AGENT__.start(60000)').catch(() => {});
        await page.waitForFunction('window.__NEXUS_AGENT__.state().lifecycle === "playing"', undefined, { timeout: 90_000 }).catch(() => { failed = 'never reached play'; });
        canTurn = !failed && await page.evaluate(`(${TURN})(0)`) === true;
      } else if (!fixedOnly) failed = 'no agent bridge on the page (the route needs ?agent=1 on a dev or loopback build)';
      if (!failed) await page.evaluate(`(${FRAMES})(${settle})`);
    } catch (e) { failed = String((e as Error).message ?? e).split('\n')[0]; }

    for (const s of mine) {
      if (failed) { shots.push({ ...s, status: 'failed', note: failed }); continue; }
      if (s.angle !== 0 && !canTurn) { shots.push({ ...s, status: 'no-rotate', note: 'the page gave no scene to turn the camera in' }); continue; }
      try {
        if (canTurn) {
          const ok = await page.evaluate(`(${TURN})(${s.angle})`);
          if (s.angle !== 0 && ok !== true) { shots.push({ ...s, status: 'no-rotate', note: 'this camera cannot be turned' }); continue; }
          await page.evaluate(`(${FRAMES})(4)`);
        }
        const file = join(dir, shotFile(s.mode, s.viewport, s.angle));
        const png = await page.screenshot({ path: file, type: 'png' });
        shots.push({ ...s, status: 'ok', sha256: createHash('sha256').update(png).digest('hex'), width: v.width * v.deviceScaleFactor, height: v.height * v.deviceScaleFactor, note: errors.length ? `${errors.length} page errors: ${errors[0].slice(0, 120)}` : undefined });
      } catch (e) { shots.push({ ...s, status: 'failed', note: String((e as Error).message ?? e).split('\n')[0] }); }
    }
    if (canTurn) await page.evaluate(`(${TURN})(0)`).catch(() => {});
    await ctx.close();
    const done = shots.filter((x) => x.mode === mode && x.viewport === v.id);
    console.log(`  ${mode.padEnd(26)} ${v.id.padEnd(8)} ${done.map((x) => `${x.angle}:${x.status}`).join('  ')}`);
  }
}
await browser.close();

const manifest: ShotManifest = { version: 1, createdAt: new Date().toISOString(), baseUrl: base, route, seed, label: str(args.label), shots };
writeFileSync(join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
const bad = shots.filter((s) => s.status === 'failed' || (s.status === 'no-rotate' && !fixedOnly));
console.log(`capture-shots: ${shots.filter((s) => s.status === 'ok').length} of ${shots.length} frames taken → ${dir}`);
if (bad.length) { for (const b of bad.slice(0, 20)) console.error(`  ✗ ${b.file}: ${b.status} ${b.note ?? ''}`); process.exit(1); }
