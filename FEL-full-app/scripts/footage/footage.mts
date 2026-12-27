// scripts/footage/footage.mts — FOOTAGE TO MOTION, the owner's tool (2026-12-26). One video of one adult, filmed to the
// capture guide, becomes one clip file in the rig's own key format, switched off. docs/PROPOSAL-FOOTAGE-TO-MOTION.md is
// the how-to.
//
//   npx tsx scripts/footage/footage.mts <video> --move "Jump shot" [--loop] [--mirror] [--from 1.2 --to 3.4]
//        [--pick 0.42,0.60] [--crop w:h:x:y] [--draft]
//        --who "the owner" --agreed --adult --own --date 2026-12-26 [--by "Recorded by the owner"]
//
// It refuses, with the reasons, when the video misses the capture guide, when the clip leaves what was filmed, when the
// clip fails the library's clip-quality reading on either kit body, and when the consent note is not whole.
// --draft reads everything and prints it but can never write a file.
// --pick is the click: where the athlete's hips are on the first picture, as shares of the width and the height.
// --take / --save-take read and write the tracked take as JSON, and only OUTSIDE the repository.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import * as pick_ from '../../lib/footage/pick';
import * as guide_ from '../../lib/footage/guide';
import * as cleanup_ from '../../lib/footage/cleanup';
import * as toClip_ from '../../lib/footage/toClip';
import * as gate_ from '../../lib/footage/gate';
import * as export_ from '../../lib/footage/exportClip';
import * as read_ from './read';
import type { IntakeTake } from '../../lib/footage/types';

const d = <T,>(m: T): T => ((m as { default?: T }).default ?? m);
const { pickAthlete } = d(pick_), { checkGuide } = d(guide_), { cleanTake } = d(cleanup_), { toClip } = d(toClip_), { gate } = d(gate_), { buildCapturedClip, consentErrors } = d(export_), { readOnRigs } = d(read_);

const ROOT = resolve(import.meta.dirname, '../..'), REPO = resolve(ROOT, '..');
const argv = process.argv.slice(2);
const flag = (n: string) => argv.includes(`--${n}`);
const opt = (n: string) => { const i = argv.indexOf(`--${n}`); return i >= 0 ? argv[i + 1] : undefined; };
const num = (n: string) => (opt(n) == null ? undefined : Number(opt(n)));
const VALUED = ['move', 'from', 'to', 'pick', 'crop', 'who', 'date', 'by', 'take', 'save-take'];
const video = argv.find((a, i) => !a.startsWith('--') && !(i > 0 && VALUED.includes(argv[i - 1].slice(2))));
const say = (s = '') => process.stdout.write(s + '\n');
const stop = (lines: string[]): never => { say(); say('NOT EXPORTED.'); for (const l of lines) say(`  - ${l}`); process.exit(1); };
const outside = (p: string) => { const r = relative(REPO, resolve(p)); return r.startsWith('..'); };

const move = opt('move');
if (!move || (!video && !opt('take'))) { say('Usage: npx tsx scripts/footage/footage.mts <video> --move "<name>" [--loop] [--mirror] [--from s --to s] [--pick x,y] [--crop w:h:x:y] [--draft] --who "<who>" --agreed --adult --own --date YYYY-MM-DD'); process.exit(2); }
const consent = { who: opt('who'), agreed: flag('agreed'), adult: flag('adult'), ownFootage: flag('own'), date: opt('date') };
const draft = flag('draft');
// the consent note is asked for BEFORE anything is tracked: a video that may not be used is not opened
if (!draft) { const e = consentErrors(consent); if (e.length) stop(e); }

let take: IntakeTake;
if (opt('take')) {
  if (!outside(opt('take')!)) stop(['A tracked take is never read from inside the repository.']);
  take = JSON.parse(readFileSync(opt('take')!, 'utf8')); take.move = move;
} else {
  if (!existsSync(video!)) stop([`No such file: ${video}`]);
  const { intake } = await import('./intake.mts');
  take = await intake(video!, { move, from: num('from'), to: num('to'), crop: opt('crop'), log: (s) => say(`  ${s}`) });
}
if (opt('save-take')) { if (!outside(opt('save-take')!)) stop(['A tracked take is never written inside the repository.']); writeFileSync(opt('save-take')!, JSON.stringify(take)); }

const seed = opt('pick')?.split(',').map(Number);
const picked = pickAthlete(take, seed && seed.length === 2 && seed.every(Number.isFinite) ? { x: seed[0], y: seed[1] } : undefined);
say(picked.why ? `Athlete: ${picked.why}` : `Athlete: followed through ${picked.tracked} of ${take.frames.length} pictures${picked.picturesWithOthers ? `; other people are in ${picked.picturesWithOthers} of them and were left out` : ''}.`);
if (picked.candidates.length > 1) {
  say('More than one person moves like the athlete. On the first picture each is seen in, their hips are at:');
  for (const c of picked.candidates) say(`  --pick ${c.at[0].toFixed(2)},${c.at[1].toFixed(2)}   (${Math.round(c.sizePx)} px, seen in ${c.frames} pictures)`);
}
const guide = checkGuide(take, picked);
const f = guide.facts;
say(`Take: ${f.seconds.toFixed(1)} s, ${f.uniqueFps.toFixed(0)} pictures a second, athlete ${Math.round(f.standingPx)} px tall, tracked in ${Math.round(f.trackedShare * 100)}% of the pictures.`);
if (!picked.frames.length) stop(['No athlete was found in the video.', ...guide.reasons]);

const cleaned = cleanTake(picked.frames, take, take.frames.map((x) => x.repeat));
const r = cleaned.report;
say(`Cleanup: ${r.repeatsDropped} repeats dropped, ${r.pointsBridged} points bridged, ${r.outliersRejected} wild points rejected, ${r.swapsRepaired} left/right swaps and ${r.leanFlipsRepaired} facing flips repaired, in the air for ${r.flightS.toFixed(2)} s.`);
let clip;
// a take from --take was already cut to its window when it was tracked
try { clip = toClip(cleaned, { kind: flag('loop') ? 'loop' : 'one-shot', mirror: flag('mirror'), ...(opt('take') ? { from: num('from'), to: num('to') } : {}) }); }
catch (e) { stop([(e as Error).message, ...guide.reasons.map((x) => `Capture guide: ${x}`)]); throw e; }
say(`Clip: ${clip.kind}, ${clip.duration.toFixed(2)} s from ${clip.window[0]} to ${clip.window[1]} s of the take, ${clip.keys.length} keys${clip.mirrored ? ', mirrored' : ''}.`);

const read = await readOnRigs(clip, cleaned);
if (!read.fidelity) stop(['The clip does not build on the kit bodies.']);
const fid = read.fidelity!;
say(`Fidelity: ${(fid.mean * 100).toFixed(1)}% of body size on average, ${(fid.p95 * 100).toFixed(1)}% at the worst twentieth (furthest: ${fid.worst.joint}).`);
for (const x of read.readings) say(`Clip quality, ${x.body} body: ${x.reading.fails.length ? x.reading.fails.join(', ') : 'clean'}${x.reading.fails.includes('pop') ? ` (the jump is at ${x.reading.popAt.replace('@', ', ')} thirtieths of a second in)` : ''}.`);
const g = gate({ kind: clip.kind, guide, fidelity: fid, readings: read.readings, sizeChange: r.sizeChange });
if (draft) { say(); say(g.ok ? 'DRAFT: this take would pass. Run again without --draft and with the consent note to export.' : 'DRAFT: this take would be refused:'); for (const l of g.reasons) say(`  - ${l}`); process.exit(0); }

const out = buildCapturedClip({ move, clip, gate: g, fidelity: fid, facts: f, bodiesRead: read.readings.map((x) => x.body), consent, by: opt('by') });
if (!out.ok) stop(out.reasons);
else {
  const path = resolve(ROOT, out.path);
  if (existsSync(path)) stop([`${out.path} is already there. Give the move another name, or remove the old file yourself.`]);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(out.file) + '\n');
  say(); say(`EXPORTED, switched off: ${out.path}`);
  say('Nothing in the game uses it until you pick it and it is wired into a mode or an exercise.');
}
