// ONE COMMAND: a piece of one of our captures → a move in the game (lane/motion-bar, 2026-12-24). The how-to: docs/CAPTURE-A-MOVE.md.
//
//   npx tsx scripts/mocap/capture-move.mts <take> <from s> <to s> <game clip> [--contact <capture s>:<clip s>] [--still | --moving] [--loop]
//                                          [--floor B|L|R|-] [--offset <deg>] [--set 1|2] [--out <dir>] [--body today|hero|both] [--check]
//
// It writes the cut into capture-clips.json, regenerates the tables, builds the clip on the real bodies beside the one the game plays
// today, checks it against the numbers below, and draws both as a strip. The new clip has the SAME name and the SAME length as the one
// it replaces, so nothing about the game's timing can change. It plays only with the knob anim.captureMovesOn at 2 (on trial) or, once
// the owner has passed it (--set 1), at 1. --check: check and draw what is already in capture-clips.json, change nothing.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { clipChecks, LIMITS, type ClipNotes, type JointTrack } from './clip-checks.mts';
const HERE = path.dirname(fileURLToPath(import.meta.url)), APP = path.resolve(HERE, '../..'), CFG = path.join(HERE, 'capture-clips.json');
const argv = process.argv.slice(2), flag = (n: string) => argv.includes('--' + n), opt = (n: string) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : undefined; };
const [take, fromS, toS, clip] = argv; const from = Number(fromS), to = Number(toS);
const die = (m: string): never => { console.error('STOP: ' + m); process.exit(2); };
if (!clip || clip.startsWith('--') || !(to > from)) die('usage: capture-move.mts <take> <from s> <to s> <game clip> [--contact c:g] [--still|--moving] [--loop] [--floor B] [--set 1|2]');
const OUT = path.resolve(opt('out') ?? path.join(process.env.TMPDIR ?? '/tmp', 'capture-move')); mkdirSync(OUT, { recursive: true });
const bodies = (opt('body') ?? 'both') === 'both' ? ['hero', 'today'] : [opt('body')!];
const run = (cmd: string, args: string[], env: Record<string, string> = {}) => { const r = spawnSync(cmd, args, { cwd: APP, encoding: 'utf8', env: { ...process.env, ...env }, maxBuffer: 1 << 28 }); if (r.status !== 0) die(`${cmd} ${args[1] ?? ''} failed:\n${(r.stdout + r.stderr).split('\n').slice(-12).join('\n')}`); return r.stdout; };
const sheet = (body: string, bin: string, compare: boolean) => run('npx', ['tsx', 'scripts/probes/motion-bar/clip-sheet.mts', body, bin, `${clip}:${opt('frames') ?? 12}`], { JOINTS: '1', MODE: clip.startsWith('ex_') ? 'library' : process.env.MODE ?? 'onevone', FEEL: '{"anim.captureMovesOn":0}', ...(compare ? { COMPARE: '{"anim.captureMovesOn":2}' } : {}) });

const cfg = JSON.parse(readFileSync(CFG, 'utf8')) as { note: string; clips: Record<string, Record<string, unknown>> };
if (!flag('check')) {
  const nowBin = path.join(OUT, 'now.bin'); const m = new RegExp(`^${clip} dur ([\\d.]+)`, 'm').exec(sheet(bodies[0], nowBin, false)); if (!m) die(`the game has no clip named ${clip}`);
  const dur = Number(m![1]), c = opt('contact')?.split(':').map(Number);
  if (c && !(c[0] > from && c[0] < to && c[1] > 0 && c[1] < dur)) die(`--contact must be inside the cut and inside the clip's ${dur} s`);
  const planted = flag('still');
  cfg.clips[clip] = {
    take: take.replace(/\.bvh$/, ''), knots: [[from, 0], ...(c ? [c] : []), [to, dur]], yaw: planted ? 'hold' : 'follow', ...(planted ? {} : { followSec: 0.2 }),
    ...(opt('offset') ? { offsetDeg: Number(opt('offset')) } : {}), ...(opt('floor') ? { floor: [[0, dur, opt('floor')]] } : planted ? { floor: [[0, dur, 'B']] } : {}),
    ...(flag('moving') ? { moving: true } : {}), ...(flag('loop') ? { loop: true } : {}), ...(opt('set') === '1' ? { set: 1 } : {}),
  };
  const row = (v: unknown) => JSON.stringify(v).replace(/,"/g, ', "').replace(/":/g, '": ').replace(/^\{/, '{ ').replace(/\}$/, ' }');
  writeFileSync(CFG, `{\n  "note": ${JSON.stringify(cfg.note)},\n  "clips": {\n${Object.entries(cfg.clips).map(([k, v]) => `    ${JSON.stringify(k)}: ${row(v)}`).join(',\n')}\n  }\n}\n`);
  process.stdout.write(run('npx', ['tsx', 'scripts/mocap/gen-capture-clips.mts']).split('\n').filter((l) => l.startsWith(clip + ' ')).join('\n') + '\n');
}
if (!cfg.clips[clip]) die(`${clip} is not in capture-clips.json`);
const floor = new RegExp(`  .?${clip}.?: \\{[^\\n]*floor: '([^']*)'`).exec(readFileSync(path.join(APP, 'lib/babylon/anim/authored/capturedMoves.ts'), 'utf8'))?.[1] ?? '';
let bad = 0;
for (const body of bodies) {
  const bin = path.join(OUT, `${clip}.${body}.bin`), jpg = path.join(OUT, `${clip}.${body}.jpg`); sheet(body, bin, true);
  const J = JSON.parse(readFileSync(bin + '.joints.json', 'utf8')) as Record<string, JointTrack>, a = clipChecks(J['now ' + clip], !!cfg.clips[clip].moving), notes: ClipNotes = { pops: [], tightest: '', fastest: '' }, b = clipChecks(J['new ' + clip], !!cfg.clips[clip].moving, floor, notes);
  console.log(`\n${body} body            today    new      limit`);
  for (const k of Object.keys(LIMITS) as (keyof typeof LIMITS)[]) { const L = LIMITS[k], ok = L.max === null || b[k] <= L.max; if (!ok) bad++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${L.what.padEnd(46)} ${String(a[k]).padStart(6)} ${String(b[k]).padStart(6)}   ${L.max === null ? 'look at it' : L.max}`); }
  console.log(`     pops: ${notes.pops.join(', ') || 'none'} | tightest: ${notes.tightest} | fastest: ${notes.fastest}`);
  for (const y of [35, -70]) run('python3', ['scripts/probes/motion-bar/raster.py', bin, jpg.replace('.jpg', `.${y}.jpg`), `yaw=${y}`, `cols=${opt('frames') ?? 12}`, 'cell=170']);
  console.log(`strips (top row today, bottom row new): ${jpg.replace('.jpg', '.35.jpg')} and ${jpg.replace('.jpg', '.-70.jpg')}`);
}
if (!existsSync(OUT)) die('no output');
console.log(bad ? `\n${bad} check(s) FAILED: move the cut, add --contact or --floor, or try another take. Do not raise a limit.` : '\nAll checks passed. Look at the strips, then play it with the knob anim.captureMovesOn at 2.');
process.exit(bad ? 1 : 0);
