// webgpu-proof — one mode, played twice on THIS machine: WebGL (the control) and the WebGPU route (quality pass 27, audit
// Phase 16; docs/QA-GATE-RUNBOOK.md "WebGPU proof").
//
// For each mode on the route's allow list (lib/babylon/core/webgpuRoute/modeAllow.ts) it opens the mode's page on a server
// YOU ALREADY STARTED, once with `?engine=webgl` and once with `?engine=route`, both with `?gpuproof=1` (the page's own
// recorder, lib/babylon/core/webgpuRoute/proofHook.ts) and the same pinned tier and seed. Each leg: start play, wait, record
// for --seconds, take one screenshot of the mode's own camera. It writes
//   <out>/<date>/webgl/   the control's frames + manifest.json        <out>/<date>/webgpu/   the WebGPU frames + manifest.json
//   <out>/<date>/proof.json, proof.md                                  the two records and the verdict (lib/qa/webgpuProof.ts)
// and prints the diff-shots command that compares the two sets of frames with the tool that already exists.
//
//   node --import tsx scripts/qa/webgpu-proof.mts --base http://127.0.0.1:3000 --machine "Mac Mini M2, Chrome 131"
//     --route '/dev/mode/{mode}?agent=1&perf=off'   the page per mode. The default needs `next dev` and the agent bridge.
//     --modes a,b         only these (default: the allow list). A mode off the allow list reads NOT-RUN: that is the route working.
//     --tier desktop      pinned on both legs (mobile | desktop | high). WebGPU names the GPU differently, so an unpinned
//                         tier can differ between the legs and the comparison would mean nothing.
//     --seconds 30        how long each leg is recorded        --settle 120   frames of play before recording starts
//     --seed 7            Math.random's seed in the page       --phone        also run the 390x844 touch viewport
//     --headless          run without a window (default: WITH a window; a headless Chromium usually has no real GPU)
//     --chrome-args "…"   replace the browser flags (default: --enable-unsafe-webgpu --ignore-gpu-blocklist)
//     --out <dir>         default ~/Claude/outbox/qa-gate/webgpu-proof     --tag x   folder suffix
//
// IT NEVER STARTS A SERVER and reads no env file. Use a throwaway database (docs/LANES.md): the lane env is production.
// NOT RUN in the session that wrote it (no browser, no GPU there): the first run on a real machine is its test. What is
// unit-tested is everything it decides (lib/qa/webgpuProof.ts) and the page's recorder (webgpuRoute/engineNote.test.ts).
// The default browser flags are an `assumption:`; a software adapter is refused by the route's own deny list and reads NOT-RUN.
//
// Exit: 0 every mode passed · 1 a bar broke · 2 a person must look, or a leg did not run WebGPU or was too short · 3 could not start.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { numArg, outRoot, parseArgs, stop, str, cjs } from './_args.mts';
import * as shotPlanNs from '../../lib/qa/shotPlan.ts';
import type { ShotEntry, ShotManifest } from '../../lib/qa/shotPlan.ts';
const { VIEWPORTS, datedFolder, shotFile } = cjs(shotPlanNs);
import * as proofNs from '../../lib/qa/webgpuProof.ts';
import type { ProofLeg, ProofRecord, ProofVerdict } from '../../lib/qa/webgpuProof.ts';
const { isProofRecord, judgeProofPair, proofExitCode, proofLegUrl, proofMarkdown } = cjs(proofNs);
import * as allowNs from '../../lib/babylon/core/webgpuRoute/modeAllow.ts';
const { WEBGPU_ROUTE_MODES } = cjs(allowNs);
import * as blindAbNs from '../../lib/qa/blindAb.ts';
const { mulberry32 } = cjs(blindAbNs);

const args = parseArgs(process.argv.slice(2));
const base = str(args.base);
if (!base) stop('webgpu-proof: --base <url> is required (the server you started; this script never starts one).\n  node --import tsx scripts/qa/webgpu-proof.mts --base http://127.0.0.1:3000 --machine "<this machine>"');
const route = str(args.route, '/dev/mode/{mode}?agent=1&perf=off');
const tier = str(args.tier, 'desktop');
if (!['mobile', 'desktop', 'high'].includes(tier)) stop(`webgpu-proof: --tier must be mobile, desktop or high (got "${tier}")`);
const seconds = numArg(args.seconds, 30);
const settle = numArg(args.settle, 120);
const seed = numArg(args.seed, 7);
const modes = str(args.modes) ? str(args.modes).split(',').filter(Boolean) : WEBGPU_ROUTE_MODES.map((m) => m.mode);
if (!modes.length) stop('webgpu-proof: no mode to prove (the allow list is empty and --modes was not given).');
const viewports = VIEWPORTS.filter((v) => !v.phone || args.phone === true);
const chromeArgs = (str(args['chrome-args']) || '--enable-unsafe-webgpu --ignore-gpu-blocklist').split(/\s+/).filter(Boolean);

let chromium: typeof import('playwright-core').chromium | undefined;
try { ({ chromium } = await import('playwright-core')); }
catch { stop('webgpu-proof: playwright-core is not installed in node_modules (it is a declared dependency: install the app\'s dependencies the usual way, then run again).'); }
let exe = '';
try { exe = (await import('../probes/_chromium.mts')).chromiumExe(); }
catch (e) { stop(`webgpu-proof: no Chromium found (${(e as Error).message}). Set CHROMIUM_EXE to a Chrome or Chromium binary.`); }

const dir = join(str(args.out) || join(outRoot(), 'webgpu-proof'), datedFolder(new Date(), str(args.tag)));
if (existsSync(join(dir, 'proof.json'))) stop(`webgpu-proof: ${dir} already holds a proof. Pass --tag <name> for a second one today (nothing is overwritten).`);

const INIT = `(() => { const __name = (f) => f; const mk = ${mulberry32.toString()}; Math.random = mk(${seed}); })();`;
const FRAMES = `(n) => new Promise((res) => { let k = 0; const f = () => (++k >= n ? res(k) : requestAnimationFrame(f)); requestAnimationFrame(f); })`;

const browser = await chromium!.launch({ executablePath: exe, headless: args.headless === true, args: chromeArgs })
  .catch((e: Error) => stop(`webgpu-proof: the browser did not start (${exe}).\n  ${String(e.message).split('\n')[0]}\n  Run this on a machine with a screen and a GPU (not inside a sandboxed agent session), or set CHROMIUM_EXE.`));
const LEGS: readonly ProofLeg[] = ['webgl', 'webgpu'];
for (const leg of LEGS) mkdirSync(join(dir, leg), { recursive: true });
const shots: Record<ProofLeg, ShotEntry[]> = { webgl: [], webgpu: [] };
const records: Array<{ mode: string; viewport: string; leg: ProofLeg; url: string; record: ProofRecord | null; note: string }> = [];
const verdicts: Array<ProofVerdict & { viewport: string }> = [];
console.log(`webgpu-proof: ${modes.length} modes x ${viewports.length} sizes x 2 engines, ${seconds} s a leg, tier ${tier} → ${dir}`);

for (const mode of modes) {
  for (const v of viewports) {
    const pair: Partial<Record<ProofLeg, ProofRecord>> = {};
    for (const leg of LEGS) {
      const url = proofLegUrl(base, route, mode, leg, tier);
      const spec = { mode, viewport: v.id, angle: 0, file: shotFile(mode, v.id, 0) };
      const ctx = await browser.newContext({ viewport: { width: v.width, height: v.height }, deviceScaleFactor: v.deviceScaleFactor, isMobile: v.phone, hasTouch: v.phone });
      await ctx.addInitScript(INIT);
      const page = await ctx.newPage();
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      let failed = '';
      let record: ProofRecord | null = null;
      try {
        await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60_000 });
        await page.waitForSelector('canvas', { timeout: 60_000 });
        await page.waitForFunction('!!(window.__NEXUS_AGENT__ && window.__NEXUS_AGENT__.host)', undefined, { timeout: 90_000 }).catch(() => { failed = 'no agent bridge on the page (the route needs ?agent=1 on a dev or loopback build)'; });
        if (!failed) {
          await page.evaluate('window.__NEXUS_AGENT__.start(60000)').catch(() => {});
          await page.waitForFunction('window.__NEXUS_AGENT__.state().lifecycle === "playing"', undefined, { timeout: 90_000 }).catch(() => { failed = 'never reached play'; });
        }
        if (!failed) await page.waitForFunction('!!window.__FEL_GPU_PROOF__', undefined, { timeout: 15_000 }).catch(() => { failed = 'the page published no recorder (?gpuproof=1 needs a dev build or an agent run)'; });
        if (!failed) {
          await page.evaluate(`(${FRAMES})(${settle})`);
          await page.evaluate('window.__FEL_GPU_PROOF__.start()');
          await page.waitForTimeout(seconds * 1000);
          const got: unknown = await page.evaluate('window.__FEL_GPU_PROOF__.stop()');
          if (isProofRecord(got)) record = got; else failed = 'the recorder returned no record';
        }
      } catch (e) { failed = String((e as Error).message ?? e).split('\n')[0]; }

      if (record) {
        try {
          const png = await page.screenshot({ path: join(dir, leg, spec.file), type: 'png' });
          shots[leg].push({ ...spec, status: 'ok', sha256: createHash('sha256').update(png).digest('hex'), width: v.width * v.deviceScaleFactor, height: v.height * v.deviceScaleFactor, note: errors.length ? `${errors.length} page errors: ${errors[0].slice(0, 120)}` : undefined });
        } catch (e) { shots[leg].push({ ...spec, status: 'failed', note: String((e as Error).message ?? e).split('\n')[0] }); }
        pair[leg] = record;
      } else shots[leg].push({ ...spec, status: 'failed', note: failed });
      records.push({ mode, viewport: v.id, leg, url, record, note: failed || (errors.length ? `${errors.length} page errors: ${errors[0].slice(0, 160)}` : '') });
      await ctx.close();
      console.log(`  ${mode.padEnd(22)} ${v.id.padEnd(8)} ${leg.padEnd(7)} ${record ? `${record.engine?.backend ?? '?'} · ${record.intervalsMs.length} frames${record.route ? ` · ${record.route.detail}` : ''}` : `FAILED: ${failed}`}`);
    }
    if (pair.webgl && pair.webgpu) verdicts.push({ ...judgeProofPair(pair.webgl, pair.webgpu), viewport: v.id });
    else verdicts.push({ mode, viewport: v.id, verdict: 'not-run', why: 'a leg did not finish (see proof.json)', checks: [], webgl: { frames: 0, fps: 0, p50: NaN, p95: NaN, worstMs: NaN, lateAt60: 0, lateAt30: 0 }, webgpu: { frames: 0, fps: 0, p50: NaN, p95: NaN, worstMs: NaN, lateAt60: 0, lateAt30: 0 } });
  }
}
await browser.close();

const at = new Date().toISOString();
for (const leg of LEGS) {
  const manifest: ShotManifest = { version: 1, createdAt: at, baseUrl: base, route: `${route} (${leg === 'webgpu' ? 'engine=route' : 'engine=webgl'}, tier ${tier})`, seed, label: `webgpu-proof ${leg}${str(args.label) ? `: ${str(args.label)}` : ''}`, shots: shots[leg] };
  writeFileSync(join(dir, leg, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
}
const machine = str(args.machine);
writeFileSync(join(dir, 'proof.json'), JSON.stringify({ version: 1, at, machine, base, route, tier, seconds, settle, seed, chromeArgs, headless: args.headless === true, verdicts, records }, null, 2) + '\n');
writeFileSync(join(dir, 'proof.md'), proofMarkdown(verdicts.map((x) => ({ ...x, mode: `${x.mode} (${x.viewport})` })), { at, machine, tier, seconds }));

for (const x of verdicts) console.log(`${x.verdict.toUpperCase().padEnd(8)} ${x.mode} (${x.viewport}): ${x.why}`);
console.log(`→ ${join(dir, 'proof.md')}`);
console.log(`Now compare the pictures (the WebGL frames are the approved set):\n  node --import tsx scripts/qa/diff-shots.mts --current ${join(dir, 'webgpu')} --approved ${join(dir, 'webgl')}`);
if (!machine) console.log('note: no --machine given. A proof names the machine (model, GPU, browser version).');
process.exit(proofExitCode(verdicts));
