// blind-ab — the blind before / after sheet, and its score (quality pass 8, plan #58; docs/QA-GATE-RUNBOOK.md).
//
//   node --import tsx scripts/qa/blind-ab.mts make --before <captureDir> --after <captureDir> --phase "<name>"
//        [--refs <dir>] [--only <text in the file name>] [--seed <integer>] [--out <dir>]
//   node --import tsx scripts/qa/blind-ab.mts score --key <key.json> --picks <picks.json>
//
// make: pairs the frames the two captures share (same file name), shuffles the pairs and the sides from the seed, copies
// the frames to neutral names (re-encoded, so no PNG text chunk carries a label) and writes
//     <out>/sheet/index.html + the frames   the folder you hand to the person who picks (it names nothing)
//     <out>/key.json                        which side is the after frame: KEEP IT AWAY from the picker until the picks are in
// The sheet shows only the key's SHA-256, so a key changed afterwards does not score.
// --refs: reference stills. Every PNG in that folder is shown beside every pair; a subfolder named like a mode
// (refs/onevone/*.png) is shown only beside that mode's pairs.
// score: reads the picks the sheet saved and the key; a phase passes only when the after frame was picked for every pair.
//
// Exit (score): 0 pass · 1 fail · 3 the picks do not belong to this key, or could not start.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { PNG } from 'pngjs';
import { numArg, outRoot, parseArgs, stop, str, cjs } from './_args.mts';
import * as blindAbNs from '../../lib/qa/blindAb.ts';
import type { AbKey, AbPair, AbPicks } from '../../lib/qa/blindAb.ts';
const { buildSheet, keyText, scorePicks, sheetHtml } = cjs(blindAbNs);
import * as shotPlanNs from '../../lib/qa/shotPlan.ts';
const { datedFolder } = cjs(shotPlanNs);

const args = parseArgs(process.argv.slice(2));
const sha = (s: string | Buffer) => createHash('sha256').update(s).digest('hex');
const pngs = (dir: string) => (existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.png') && !f.endsWith('.diff.png')).sort() : []);

if (args._[0] === 'make') {
  const before = resolve(str(args.before)), after = resolve(str(args.after));
  const phase = str(args.phase);
  if (!str(args.before) || !str(args.after) || !phase) stop('blind-ab make: --before <dir> --after <dir> --phase "<name>" are required.');
  const only = str(args.only);
  const shared = pngs(before).filter((f) => existsSync(join(after, f)) && (!only || f.includes(only)));
  if (!shared.length) stop(`blind-ab make: the two folders share no frame names (${before} / ${after}).`);
  const refDir = str(args.refs) ? resolve(str(args.refs)) : '';
  const common = refDir ? pngs(refDir).map((f) => join(refDir, f)) : [];
  const refsFor = (file: string) => {
    const mode = file.split('__')[0];
    const own = refDir && existsSync(join(refDir, mode)) && statSync(join(refDir, mode)).isDirectory() ? pngs(join(refDir, mode)).map((f) => join(refDir, mode, f)) : [];
    return [...own, ...common];
  };
  const pairs: AbPair[] = shared.map((f) => ({ id: f, phase, before: join(before, f), after: join(after, f), references: refsFor(f) }));
  // the seed: given, or drawn once here and RECORDED in the key (the sheet can be rebuilt from the key's seed and the pairs)
  const seed = Number.isInteger(numArg(args.seed, NaN)) ? numArg(args.seed, 0) : (Date.now() ^ (process.pid << 8)) >>> 0;
  // the sheet's id is on the sheet, so it must not give the seed away: a hash of the seed, the time and the frames
  const sheetId = `${datedFolder(new Date())}-${sha(`${seed}|${Date.now()}|${process.pid}|${shared.join(',')}`).slice(0, 8)}`;
  const sheet = buildSheet(pairs, seed, sheetId);
  const out = resolve(str(args.out) || join(outRoot(), 'blind-ab', sheetId));
  if (existsSync(join(out, 'key.json'))) stop(`blind-ab make: ${out} already holds a sheet (nothing is overwritten). Pass --out or another --seed.`);
  mkdirSync(join(out, 'sheet'), { recursive: true });
  for (const c of sheet.copies) {
    const src = PNG.sync.read(readFileSync(c.from));          // decode and re-encode: pixels only, no tEXt / iTXt / time chunks
    const clean = new PNG({ width: src.width, height: src.height });
    clean.data = src.data;
    writeFileSync(join(out, 'sheet', c.to), PNG.sync.write(clean));
  }
  const key = keyText(sheet.key);
  writeFileSync(join(out, 'key.json'), key);
  writeFileSync(join(out, 'sheet', 'index.html'), sheetHtml(sheet.slots, sheetId, sha(key)));
  console.log(`blind-ab: ${pairs.length} pairs, seed ${seed}\n  hand over:  ${join(out, 'sheet')}  (open index.html)\n  keep back:  ${join(out, 'key.json')}\n  then:       node --import tsx scripts/qa/blind-ab.mts score --key ${join(out, 'key.json')} --picks <picks-${sheetId}.json>`);
  process.exit(0);
}

if (args._[0] === 'score') {
  const keyFile = str(args.key), picksFile = str(args.picks);
  if (!keyFile || !picksFile || !existsSync(keyFile) || !existsSync(picksFile)) stop('blind-ab score: --key <key.json> --picks <picks.json> are required, and both must exist.');
  const raw = readFileSync(keyFile, 'utf8');
  let key: AbKey, picks: AbPicks;
  try { key = JSON.parse(raw) as AbKey; picks = JSON.parse(readFileSync(picksFile, 'utf8')) as AbPicks; } catch (e) { stop(`blind-ab score: ${(e as Error).message}`); }
  const score = scorePicks(key!, sha(raw), picks!);
  const report = join(resolve(keyFile, '..'), `score-${key!.sheetId}.json`);
  writeFileSync(report, JSON.stringify({ version: 1, at: new Date().toISOString(), picksFile: resolve(picksFile), ...score }, null, 2) + '\n');
  console.log(`blind-ab: ${score.verdict.toUpperCase()}: ${score.why}`);
  for (const p of score.phases) console.log(`  ${p.pass ? '✓' : '✗'} ${p.phase}: after picked ${p.pickedAfter} of ${p.pairs}`);
  for (const p of score.pairs.filter((x) => !x.pickedAfter)) console.log(`    pair ${p.n} (${p.pairId}): picked ${p.pick ?? 'nothing'}`);
  console.log(`  → ${report}`);
  process.exit(score.verdict === 'pass' ? 0 : score.verdict === 'fail' ? 1 : 3);
}

stop('blind-ab: say "make" or "score".\n  node --import tsx scripts/qa/blind-ab.mts make --before <dir> --after <dir> --phase "<name>"\n  node --import tsx scripts/qa/blind-ab.mts score --key <key.json> --picks <picks.json>');
