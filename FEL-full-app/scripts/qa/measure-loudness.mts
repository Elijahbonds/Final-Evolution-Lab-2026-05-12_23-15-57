// measure-loudness — record the game's own mix in a real browser and read it against the plan's target (quality pass 30,
// wave 8; plan item #36; docs/QA-GATE-RUNBOOK.md "Loudness").
//
// For each named mode it opens the mode's page on a server YOU ALREADY STARTED with `?loudness=1` (the page's own recorder,
// lib/audio/loudnessTap.ts: a second wire off the master's limiter, published only on a dev build or an agent run), records
// for --seconds, and reads the capture with the meter (lib/audio/loudnessMeter.ts: integrated LUFS per ITU-R BS.1770, true
// peak, 4x oversampled) against −16 LUFS and −1 dBTP. It writes
//   <out>/<date>/loudness.json   every record and verdict        <out>/<date>/loudness.md   the report a person reads
// No audio file is written: the samples stay in the page and are dropped once measured.
//
//   node --import tsx scripts/qa/measure-loudness.mts --base http://127.0.0.1:3000 --modes onevone --machine "Mac Mini M2, Chrome 131"
//     --modes a,b         the modes to measure (required: a capture is of a NAMED mode)
//     --seconds 120       how long each mode is recorded (at most 900; at most 300 with --stems)
//     --stems             also record the voice, effects and music buses and the crowd, to read the mix order
//     --manual            a person plays. The script opens a window, waits for the first press, then records. Without it the
//                         page's agent bridge starts the mode and NOBODY PLAYS: that capture is the bed, the music and whatever
//                         the mode does on its own. It is not the plan's "full session"; only a --manual run is.
//     --route '/dev/mode/{mode}?agent=1&perf=off'   the page per mode. The default needs `next dev` and the agent bridge.
//                         With --manual the default is '/dev/mode/{mode}?perf=off'.
//     --settle 120        frames of play before recording starts (not used with --manual)
//     --headless          run without a window (not with --manual)
//     --chrome-args "…"   replace the browser flags (default: --autoplay-policy=no-user-gesture-required)
//     --out <dir>         default ~/Claude/outbox/qa-gate/loudness     --tag x   folder suffix
//
// IT NEVER STARTS A SERVER and reads no env file. Use a throwaway database (docs/LANES.md): the lane env is production.
// NOT RUN in the session that wrote it (no browser and no sound there): the first run on a real machine is its test. What is
// unit-tested is the recorder against a fake audio context (lib/audio/loudnessTap.test.ts) and everything this script decides
// (lib/qa/loudnessProof.ts). assumption: the default browser flag lets the page's audio start without a press in a scripted
// run; if it does not, the record says the context was not running and the verdict is NOT-RUN, never a pass.
//
// Exit: 0 every mode passed · 1 a bar broke · 2 a mode could not be judged (silent, too short, the audio never ran) · 3 could not start.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { numArg, outRoot, parseArgs, stop, str, cjs } from './_args.mts';
import * as shotPlanNs from '../../lib/qa/shotPlan.ts';
const { datedFolder } = cjs(shotPlanNs);
import * as loudNs from '../../lib/qa/loudnessProof.ts';
import type { LoudnessVerdict } from '../../lib/qa/loudnessProof.ts';
const { isLoudnessRecord, judgeLoudness, loudnessExitCode, loudnessMarkdown, loudnessUrl } = cjs(loudNs);

const args = parseArgs(process.argv.slice(2));
const base = str(args.base);
if (!base) stop('measure-loudness: --base <url> is required (the server you started; this script never starts one).\n  node --import tsx scripts/qa/measure-loudness.mts --base http://127.0.0.1:3000 --modes onevone --machine "<this machine>"');
const modes = str(args.modes).split(',').filter(Boolean);
if (!modes.length) stop('measure-loudness: --modes <a,b> is required (a capture is of a named mode, for example --modes onevone).');
const manual = args.manual === true;
if (manual && args.headless === true) stop('measure-loudness: --manual needs a window (drop --headless).');
const route = str(args.route, manual ? '/dev/mode/{mode}?perf=off' : '/dev/mode/{mode}?agent=1&perf=off');
const stems = args.stems === true;
const seconds = Math.max(1, Math.min(stems ? 300 : 900, numArg(args.seconds, 120)));
const settle = numArg(args.settle, 120);
const chromeArgs = (str(args['chrome-args']) || '--autoplay-policy=no-user-gesture-required').split(/\s+/).filter(Boolean);

let chromium: typeof import('playwright-core').chromium | undefined;
try { ({ chromium } = await import('playwright-core')); }
catch { stop('measure-loudness: playwright-core is not installed in node_modules (it is a declared dependency: install the app\'s dependencies the usual way, then run again).'); }
let exe = '';
try { exe = (await import('../probes/_chromium.mts')).chromiumExe(); }
catch (e) { stop(`measure-loudness: no Chromium found (${(e as Error).message}). Set CHROMIUM_EXE to a Chrome or Chromium binary.`); }

const dir = join(str(args.out) || join(outRoot(), 'loudness'), datedFolder(new Date(), str(args.tag)));
if (existsSync(join(dir, 'loudness.json'))) stop(`measure-loudness: ${dir} already holds a capture. Pass --tag <name> for a second one today (nothing is overwritten).`);

const FRAMES = `(n) => new Promise((res) => { let k = 0; const f = () => (++k >= n ? res(k) : requestAnimationFrame(f)); requestAnimationFrame(f); })`;
const HOOK = '!!window.__FEL_LOUDNESS__';

const browser = await chromium!.launch({ executablePath: exe, headless: args.headless === true, args: chromeArgs })
  .catch((e: Error) => stop(`measure-loudness: the browser did not start (${exe}).\n  ${String(e.message).split('\n')[0]}\n  Run this on a machine with a screen and sound (not inside a sandboxed agent session), or set CHROMIUM_EXE.`));
mkdirSync(dir, { recursive: true });
const verdicts: LoudnessVerdict[] = [];
const records: Array<{ mode: string; url: string; record: unknown; note: string }> = [];
console.log(`measure-loudness: ${modes.length} modes, ${seconds} s each${stems ? ', with stems' : ''}${manual ? ', a person plays' : ', nobody plays (the agent bridge starts the mode)'} → ${dir}`);

for (const mode of modes) {
  const url = loudnessUrl(base, route, mode);
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  let failed = '';
  let record: unknown = null;
  try {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60_000 });
    await page.waitForSelector('canvas', { timeout: 60_000 });
    if (manual) {
      console.log(`  ${mode}: press START in the window and play. Recording begins at your first press and runs ${seconds} s.`);
      await page.waitForFunction(HOOK, undefined, { timeout: 300_000 }).catch(() => { failed = 'no press in five minutes, or the page published no recorder (?loudness=1 needs a dev build or an agent run)'; });
    } else {
      await page.waitForFunction('!!(window.__NEXUS_AGENT__ && window.__NEXUS_AGENT__.host)', undefined, { timeout: 90_000 }).catch(() => { failed = 'no agent bridge on the page (the route needs ?agent=1 on a dev or loopback build)'; });
      if (!failed) {
        await page.evaluate('window.__NEXUS_AGENT__.start(60000)').catch(() => {});
        await page.waitForFunction('window.__NEXUS_AGENT__.state().lifecycle === "playing"', undefined, { timeout: 90_000 }).catch(() => { failed = 'never reached play'; });
      }
      if (!failed) {
        // The recorder is published at the page's first input (SoundKit.unlock). If the bridge's start was not one, press once:
        // a real click on the canvas is a first input, and unlocks the audio the way a player's does.
        const up = await page.waitForFunction(HOOK, undefined, { timeout: 5_000 }).then(() => true, () => false);
        if (!up) {
          const box = await page.locator('canvas').first().boundingBox();
          if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
          await page.waitForFunction(HOOK, undefined, { timeout: 15_000 }).catch(() => { failed = 'the page published no recorder (?loudness=1 needs a dev build or an agent run, and one input)'; });
        }
      }
      if (!failed) await page.evaluate(`(${FRAMES})(${settle})`);
    }
    if (!failed) {
      const started = await page.evaluate(`window.__FEL_LOUDNESS__.start(${seconds}, { stems: ${stems} })`);
      if (started !== true) failed = 'the recorder did not start (no audio graph, or this browser has no ScriptProcessor)';
    }
    if (!failed) {
      await page.waitForFunction('window.__FEL_LOUDNESS__.done()', undefined, { timeout: (seconds + 30) * 1000, polling: 500 }).catch(() => {});
      record = await page.evaluate('window.__FEL_LOUDNESS__.stop()');
      if (!isLoudnessRecord(record)) { failed = 'the recorder returned no record'; record = null; }
    }
  } catch (e) { failed = String((e as Error).message ?? e).split('\n')[0]; }
  await ctx.close();
  const v = record ? judgeLoudness(mode, record as never) : { ...judgeLoudness(mode, null), why: failed || 'no record' };
  verdicts.push(v);
  records.push({ mode, url, record, note: failed || (errors.length ? `${errors.length} page errors: ${errors[0].slice(0, 160)}` : '') });
  console.log(`  ${v.verdict.toUpperCase().padEnd(8)} ${mode.padEnd(22)} ${v.why}`);
}
await browser.close();

const at = new Date().toISOString();
const machine = str(args.machine);
const played = manual ? 'a person played' : 'NOBODY PLAYED (the mode ran on its own: not a full session)';
writeFileSync(join(dir, 'loudness.json'), JSON.stringify({ version: 1, at, machine, base, route, seconds, stems, manual, chromeArgs, headless: args.headless === true, verdicts, records }, null, 2) + '\n');
writeFileSync(join(dir, 'loudness.md'), loudnessMarkdown(verdicts, { at, machine, seconds, played }));
console.log(`→ ${join(dir, 'loudness.md')}`);
if (!machine) console.log('note: no --machine given. A capture names the machine and what it played through.');
if (!manual) console.log('note: nobody played. The plan asks for a full session: run again with --manual and play.');
process.exit(loudnessExitCode(verdicts));
