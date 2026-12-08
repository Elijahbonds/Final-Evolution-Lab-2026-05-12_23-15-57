// lane/anim-polish: FRAME-FOR-FRAME STATE PARITY between two rig runs of one seed (hoops-gap drive.mjs, POP_LIST=1 STAGE=0).
//   node scripts/probes/anim-polish/parity.mjs <a.json> <b.json> [--bones-may-differ]
// Compared, frame by frame over the whole run: every body's root (x y z and facing) and the ball (x y z) — page.js's per-frame root
// digest; the random numbers drawn (in a frame / outside one); the game's log sequence (every line with its frame: phases, moves, the
// shot's start and release, the contact, the score; the announcer's words left out, see determinism.mjs); the hero's tree state and the
// clip the mode holds over it, on change; every body's playing clips and their weights, on change; the possessions; the frame count.
// The drawn bones (page.js's bone digest) are reported: identical expected for knobs 0 vs the base; with --bones-may-differ (knobs 1 vs
// 0) a difference there is allowed — the polish layer only moves drawn bones. Exit 0 = parity, 1 = not.
import fs from 'node:fs';
const args = process.argv.slice(2); const bonesMay = args.includes('--bones-may-differ');
const [fa, fb] = args.filter((x) => !x.startsWith('--'));
const A = JSON.parse(fs.readFileSync(fa, 'utf8')), B = JSON.parse(fs.readFileSync(fb, 'utf8'));
const isMic = (m) => /^\[(MIC|VOICE)\]/.test(m);   // the announcer's words and the crowd voices' variants: picked on wall-timed decodes (determinism.mjs)
const seqOf = (R) => { const by = new Map(); for (const l of (R.log || []).filter((x) => !isMic(x.m))) { if (!by.has(l.f)) by.set(l.f, []); by.get(l.f).push(l.m); } return [...by.entries()].sort((a, b) => a[0] - b[0]).flatMap(([f, ms]) => ms.sort().map((m) => `${f} ${m}`)); };
const TA = A.trace || { n: 0 }, TB = B.trace || { n: 0 };
const fails = []; const notes = [];
// THE RIG'S TWO START STATES (measured 2026-12-08 on release 3239fff7): the base build against itself starts in one of two poses at the
// go (the hero's ball 0.81969 or 0.81684 m up on frame 1, the same build, seed and config), and the two play different games. A pair that
// starts apart is not a parity test of anything but the rig: it is reported as NOT COMPARABLE, and another run of either is needed.
const s0 = (T) => (T.v ? T.v.slice(0, 6).join(' ') : '');
if (TA.n && TB.n && s0(TA) !== s0(TB)) { console.log(`${fa.split('/').pop()} vs ${fb.split('/').pop()}: NOT COMPARABLE — the runs started in different states (frame 1: ${s0(TA)} | ${s0(TB)}); rerun one`); process.exit(2); }
if (A.frames !== B.frames) fails.push(`frames ${A.frames} vs ${B.frames}`);
if (TA.n !== TB.n) fails.push(`trace length ${TA.n} vs ${TB.n}`);
const n = Math.min(TA.n, TB.n);
let rootDiff = -1, randDiff = -1, randOut = -1, boneDiff = -1, boneFrames = 0;
for (let i = 0; i < n; i++) {
  if (rootDiff < 0 && TA.root[i] !== TB.root[i]) rootDiff = i + 1;
  if (randDiff < 0 && TA.rf[i] !== TB.rf[i]) randDiff = i + 1;   // the game's own draws (inside a frame): every frame
  if (randOut < 0 && TA.rl[i] !== TB.rl[i]) randOut = i + 1;
  if (TA.bone[i] !== TB.bone[i]) { boneFrames++; if (boneDiff < 0) boneDiff = i + 1; }
}
if (rootDiff >= 0) { fails.push(`roots / ball first differ at frame ${rootDiff}`); const v = (T, i) => (T.v ? T.v.slice(i * 6, i * 6 + 6).join(' ') : ''); notes.push(`  [me x z | foe x z | ball y | me yaw] A ${v(TA, rootDiff - 1)}  B ${v(TB, rootDiff - 1)}`); }
if (randDiff >= 0) fails.push(`the game's random draws (inside a frame) first differ at frame ${randDiff}`);
// draws made OUTSIDE a frame come from async callbacks (an audio decode, a load) that settle on wall time (determinism.mjs): their count
// may land a frame apart; the same draws must have been made by the end
if (randOut >= 0) { if (TA.rl[n - 1] !== TB.rl[n - 1]) fails.push(`draws outside a frame: ${TA.rl[n - 1]} vs ${TB.rl[n - 1]} by the end`); else notes.push(`  (draws outside a frame landed on other frames from frame ${randOut} — async, wall-timed — the same ${TA.rl[n - 1]} by the end)`); }
const sa = seqOf(A), sb = seqOf(B); let ls = -1; for (let i = 0; i < Math.max(sa.length, sb.length); i++) if (sa[i] !== sb[i]) { ls = i; break; }
if (ls >= 0) fails.push(`game log differs at line ${ls}: A "${(sa[ls] || '(none)').slice(0, 140)}" B "${(sb[ls] || '(none)').slice(0, 140)}"`);
const j = (x) => JSON.stringify(x || []);
if (j(A.states) !== j(B.states)) { const i = (A.states || []).findIndex((x, k) => j(x) !== j((B.states || [])[k])); fails.push(`hero tree states differ at change ${i}: A ${j((A.states || [])[i])} B ${j((B.states || [])[i])}`); }
if (j(A.clips) !== j(B.clips)) { const i = (A.clips || []).findIndex((x, k) => j(x) !== j((B.clips || [])[k])); fails.push(`playing clips / weights differ at change ${i}: A ${j((A.clips || [])[i])} B ${j((B.clips || [])[i])}`); }
const possOf = (R) => (R.poss || []).map((p) => `${p.side}:${p.f0}-${p.f1}:${p.end || p.how || ''}`).join(' ');
if (possOf(A) !== possOf(B)) fails.push(`possessions differ: A ${possOf(A)} B ${possOf(B)}`);
if (boneDiff >= 0 && !bonesMay) fails.push(`drawn bones first differ at frame ${boneDiff} (${boneFrames} frames)`);
const lab = `${fa.split('/').pop()} vs ${fb.split('/').pop()}`;
console.log(`${lab}: ${n} frames, ${sa.length} log lines, ${(A.states || []).length} state changes, ${(A.clips || []).length} clip changes, possessions ${possOf(A) || '-'}; drawn bones differ on ${boneFrames} frames${boneDiff >= 0 ? ` (first ${boneDiff})` : ''}`);
if (A.cutByWall || B.cutByWall) fails.push('a run was cut by its wall cap');
for (const f of fails) console.log('  FAIL ' + f);
for (const x of notes) console.log(x);
console.log(fails.length ? 'NO PARITY' : `PARITY: roots, ball, the game's random draws, game log, tree states, clips and possessions identical on every frame${bonesMay ? ' (bones allowed to differ)' : ', bones too'}`);
process.exit(fails.length ? 1 : 0);
