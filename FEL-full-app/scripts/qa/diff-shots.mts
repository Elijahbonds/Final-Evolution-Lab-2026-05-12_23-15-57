// diff-shots — a capture against the last approved frames (quality pass 8, plan #56; docs/QA-GATE-RUNBOOK.md).
//
//   node --import tsx scripts/qa/diff-shots.mts --current <captureDir> [--approved <dir>] [--out <dir>]
//        [--blur 2] [--threshold 12] [--max-share 0.02]
//   node --import tsx scripts/qa/diff-shots.mts approve --current <captureDir> --by "<your name>" [--approved <dir>]
//
// The first form blurs each pair of frames, diffs them (lib/qa/shotDiff.ts) and writes report.json, report.md and a
// red-on-grey picture of every frame that changed. The second makes a capture the approved set: a PERSON runs it after
// looking at the frames. The set it replaces is kept beside it (approved-before-<time>); nothing is deleted.
//
// --approved defaults to <shots root>/approved, where <shots root> is the folder that holds the capture's dated folder.
//
// Exit: 0 pass · 1 fail (a frame changed past the threshold, or went missing) · 2 review (frames with no approved twin, or
// no approved set yet: a person looks) · 3 could not start.
import { cpSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { PNG } from 'pngjs';
import { numArg, parseArgs, stop, str, cjs } from './_args.mts';
import * as shotDiffNs from '../../lib/qa/shotDiff.ts';
import type { DiffOptions } from '../../lib/qa/shotDiff.ts';
const { DEFAULT_DIFF, diffFrames, diffPicture } = cjs(shotDiffNs);
import * as shotPlanNs from '../../lib/qa/shotPlan.ts';
import type { FrameOutcome, ShotManifest } from '../../lib/qa/shotPlan.ts';
const { isShotManifest, pairShots, setVerdict } = cjs(shotPlanNs);

const args = parseArgs(process.argv.slice(2));
const current = str(args.current) ? resolve(str(args.current)) : '';
if (!current) stop('diff-shots: --current <captureDir> is required (the dated folder capture-shots wrote).');
const approved = resolve(str(args.approved) || join(dirname(current), 'approved'));

function manifestOf(dir: string): ShotManifest {
  const f = join(dir, 'manifest.json');
  if (!existsSync(f)) stop(`diff-shots: no manifest.json in ${dir}`);
  const m: unknown = JSON.parse(readFileSync(f, 'utf8'));
  if (!isShotManifest(m)) stop(`diff-shots: ${f} is not a capture manifest`);
  return m;
}

if (args._[0] === 'approve') {
  const by = str(args.by);
  if (!by) stop('diff-shots approve: --by "<your name>" is required: approving is a person saying "these frames are right".');
  const m = manifestOf(current);
  const ok = m.shots.filter((s) => s.status === 'ok').length;
  if (!ok) stop('diff-shots approve: this capture holds no frames.');
  if (existsSync(approved)) renameSync(approved, `${approved}-before-${new Date().toISOString().replace(/[:.]/g, '-')}`);
  cpSync(current, approved, { recursive: true });
  writeFileSync(join(approved, 'approved.json'), JSON.stringify({ by, at: new Date().toISOString(), from: current, frames: ok, label: m.label }, null, 2) + '\n');
  console.log(`diff-shots: ${ok} frames from ${current} are now the approved set (${approved}), approved by ${by}.`);
  process.exit(0);
}

if (!existsSync(join(approved, 'manifest.json'))) {
  console.error(`diff-shots: no approved set at ${approved}.\n  Look at the frames in ${current}, then:\n  node --import tsx scripts/qa/diff-shots.mts approve --current ${current} --by "<your name>"`);
  process.exit(2);
}

const opts: DiffOptions = {
  blurRadius: numArg(args.blur, DEFAULT_DIFF.blurRadius),
  pixelThreshold: numArg(args.threshold, DEFAULT_DIFF.pixelThreshold),
  maxChangedShare: numArg(args['max-share'], DEFAULT_DIFF.maxChangedShare),
};
const out = resolve(str(args.out) || join(current, 'diff'));
mkdirSync(out, { recursive: true });

const read = (dir: string, file: string) => { const p = PNG.sync.read(readFileSync(join(dir, file))); return { width: p.width, height: p.height, data: new Uint8Array(p.data.buffer, p.data.byteOffset, p.data.length) }; };
const outcomes: FrameOutcome[] = [];
for (const pair of pairShots(manifestOf(approved), manifestOf(current))) {
  if (pair.state !== 'compare') { outcomes.push({ file: pair.file, state: pair.state, pass: null, note: pair.note }); continue; }
  try {
    const a = read(approved, pair.file), c = read(current, pair.file);
    const d = diffFrames(a, c, opts);
    outcomes.push({ file: pair.file, state: 'compare', pass: d.pass, changedShare: d.changedShare, note: d.sameSize ? undefined : `size ${a.width}x${a.height} → ${c.width}x${c.height}` });
    if (!d.pass && d.mask) {
      const png = new PNG({ width: c.width, height: c.height });
      png.data = Buffer.from(diffPicture(c, d.mask));
      writeFileSync(join(out, pair.file.replace(/\.png$/, '.diff.png')), PNG.sync.write(png));
    }
  } catch (e) { outcomes.push({ file: pair.file, state: 'compare', pass: false, note: `could not read: ${(e as Error).message}` }); }
}

const v = setVerdict(outcomes);
writeFileSync(join(out, 'report.json'), JSON.stringify({ version: 1, at: new Date().toISOString(), current, approved, options: opts, verdict: v, frames: outcomes }, null, 2) + '\n');
const pct = (x?: number) => (x === undefined ? '' : `${(x * 100).toFixed(2)} % changed`);
writeFileSync(join(out, 'report.md'), [
  `# Screenshot regression: ${v.verdict.toUpperCase()}`, '',
  `New: ${current}`, `Approved: ${approved}`,
  `Blur ${opts.blurRadius} px, a pixel changed past ${opts.pixelThreshold}/255, a frame fails past ${(opts.maxChangedShare * 100).toFixed(1)} % changed.`, '',
  `${v.compared} compared · ${v.changed.length} changed · ${v.missing.length} missing · ${v.unapproved.length} with no approved twin`, '',
  ...outcomes.filter((o) => o.pass !== true).map((o) => `- ${o.state === 'compare' ? 'CHANGED' : o.state.toUpperCase()} ${o.file} ${pct(o.changedShare)} ${o.note ?? ''}`.trimEnd()),
].join('\n') + '\n');
console.log(`diff-shots: ${v.verdict.toUpperCase()}: ${v.compared} compared, ${v.changed.length} changed, ${v.missing.length} missing, ${v.unapproved.length} unapproved → ${join(out, 'report.md')}`);
process.exit(v.verdict === 'pass' ? 0 : v.verdict === 'fail' ? 1 : 2);
