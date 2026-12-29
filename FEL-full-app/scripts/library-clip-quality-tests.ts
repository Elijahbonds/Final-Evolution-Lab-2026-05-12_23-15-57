#!/usr/bin/env -S npx tsx
/**
 * scripts/library-clip-quality-tests.ts — NO NEW BROKEN EXERCISE LOOP (LIBRARY slice 3, 2026-12-26).
 *
 * Every exercise loop (lib/babylon/anim/authored/exercise.ts EXERCISE_BUILDERS), built by its real builder on both kit bodies
 * in a NullEngine and read on every frame by lib/babylon/anim/authored/clipQuality.ts: a loop that does not close, a one-frame
 * pop, a hand in the trunk or the head, one leg in the other, a foot the planter would drag, an elbow off its pad.
 *
 * THE LIST ONLY SHRINKS. The loops that failed when this guard landed are in scripts/library-clip-quality-allowlist.ts, each
 * with what fails and why. This suite fails when
 *   - a loop that is not on the list fails a check (a new broken loop, or a good one broken),
 *   - a listed loop fails a check its line does not name (it got worse),
 *   - a listed loop no longer fails a check its line names (it was fixed: delete that check, or the whole line),
 *   - the list is longer than KNOWN_FAILING_CEILING (lower the ceiling as lines go; never raise it).
 * A failing loop is a finding about the owner's content: fix the clip (authored data, with the owner's go-ahead for that class)
 * and delete its line. Do not add a line to make a new clip pass.
 *
 * WHAT IT IS NOT. It reads the authored keys alone; the stage adds the planter, the clip polish and the props. A loop it
 * passes can still look wrong (a hand HELD too deep on the head reads as a pose here: ex_quad_t_rot), and it cannot see a
 * missing ball or bar. The pictures are scripts/probes/visual-pass/stage-strips.mts.
 *
 * TIME. All 942 loops on both bodies, every frame: about 3 minutes cold on a busy machine (CI is always cold; ci-suite allows
 * 10). Nothing is sampled. A reading is REUSED on a later run on the same machine only when the loop's own keys on that body
 * are identical (a digest of every key) and the measure, the planter's contact numbers and the body file are unchanged; the
 * store is in the OS temp folder, never in the repo. `--no-cache` reads everything again.
 *
 * Run: npx tsx scripts/library-clip-quality-tests.ts               (the guard)
 *      npx tsx scripts/library-clip-quality-tests.ts --list        (every current failure as an allowlist line)
 *      npx tsx scripts/library-clip-quality-tests.ts --no-cache
 */
import assert from 'node:assert';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Vector3 } from '@babylonjs/core';
import { DEFAULT_CONTACT } from '../lib/babylon/anim/FootPlanting';
import { DOES_NOT_BUILD, FAIL_KINDS, GATE, readLoop, type FailKind, type QFrame, type Reading } from '../lib/babylon/anim/authored/clipQuality';
import { DEMO_PROPS } from '../lib/library/demo';
import { BODIES, BODY_LIST, CLIP_NAMES, loadRig, type Body } from './probes/library-audit/rig';
import { KNOWN_FAILING, KNOWN_FAILING_CEILING } from './library-clip-quality-allowlist';

process.chdir(path.join(__dirname, '..'));
const args = process.argv.slice(2);
const LIST = args.includes('--list'), NO_CACHE = args.includes('--no-cache');
/** (lane/workout-moves) `--warm=<body>`: read that body into the store and stop. The guard starts one for each body side by side, then reads the store. */
const WARM = args.find((a) => a.startsWith('--warm='))?.slice(7) as Body | undefined;

let pass = 0, failed = 0;
function ok(name: string, fn: () => void) {
  try { fn(); pass++; console.log(`  ✓ ${name}`); }
  catch (e) { failed++; console.log(`  ✗ ${name}\n${(e as Error).message}`); }
}

type Stored = { digest: string; r: Reading };
const sha = (s: string | Buffer) => createHash('sha256').update(s).digest('hex').slice(0, 16);
const measureId = (body: Body) => sha([fs.readFileSync('lib/babylon/anim/authored/clipQuality.ts', 'utf8'), fs.readFileSync('scripts/probes/library-audit/rig.ts', 'utf8'), JSON.stringify(DEFAULT_CONTACT), sha(fs.readFileSync(BODIES[body]))].join('|'));

async function main() {
  const t0 = Date.now();
  const readings = new Map<string, Record<Body, Reading>>();
  let reused = 0, read = 0;
  const rigs = {} as Record<Body, Awaited<ReturnType<typeof loadRig>>>;
  if (!WARM && !NO_CACHE) await Promise.all(BODY_LIST.map((b) => new Promise<void>((done) => { spawn(process.execPath, [createRequire(__filename).resolve('tsx/cli'), __filename, `--warm=${b}`], { stdio: 'ignore' }).on('exit', () => done()).on('error', () => done()); })));   // (one that fails only costs time: what it did not store is read below)
  for (const body of WARM ? [WARM] : BODY_LIST) {
    const rig = rigs[body] = await loadRig(body);
    const file = path.join(os.tmpdir(), `fel-clip-quality-${body}-${measureId(body)}.json`);
    let store: Record<string, Stored> = {};
    if (!NO_CACHE) try { store = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { /* cold */ }
    const next: Record<string, Stored> = {};
    for (const clip of CLIP_NAMES) {
      const g = rig.build(clip);
      let r: Reading;
      if (!g) r = DOES_NOT_BUILD;
      else {
        const digest = rig.digest(g), had = store[clip];
        if (had && had.digest === digest) { r = had.r; reused++; }
        else { r = readLoop(rig.frames(g), rig.stand, DEMO_PROPS[clip] === 'preacher'); read++; }
        next[clip] = { digest, r };
        g.dispose();
      }
      (readings.get(clip) ?? readings.set(clip, {} as Record<Body, Reading>).get(clip)!)[body] = r;
    }
    try { fs.writeFileSync(file, JSON.stringify(next)); } catch { /* a read-only temp folder only costs time */ }
  }
  if (WARM) return;
  const failsOf = (clip: string): FailKind[] => FAIL_KINDS.filter((k) => BODY_LIST.some((b) => readings.get(clip)![b].fails.includes(k)));
  const worst = (clip: string): Reading => BODY_LIST.map((b) => readings.get(clip)![b]).sort((a, b) => b.score - a.score)[0];
  const says = (clip: string): string => {
    const w = worst(clip), f = failsOf(clip), out: string[] = [];
    if (f.includes('does-not-build')) out.push('does not build');
    if (f.includes('seam')) out.push(`seam ${w.seam.toFixed(3)} m at ${w.seamJoint}`);
    if (f.includes('pop')) out.push(`pop ${w.pop.toFixed(1)} m/s (x${w.ratio.toFixed(1)}) at ${w.popAt}`);
    if (f.includes('trunk')) out.push(`arm in the trunk ${(w.trunk * 100).toFixed(0)}% of the loop (nearest ${w.trunkDeep.toFixed(3)} m)`);
    if (f.includes('head')) out.push(`wrist in the head ${(w.head * 100).toFixed(0)}% (nearest ${w.headDeep.toFixed(3)} m)`);
    if (f.includes('legs')) out.push(`leg in leg ${(w.legs * 100).toFixed(0)}% (nearest ${w.legsDeep.toFixed(3)} m)`);
    if (f.includes('planter')) out.push(`planter would hold an ankle ${w.planter.toFixed(2)} m off`);
    if (f.includes('wander')) out.push(`elbow wanders ${(w.wander ?? 0).toFixed(3)} m on the pad`);
    return out.join('; ');
  };
  const failing = CLIP_NAMES.filter((c) => failsOf(c).length);

  if (LIST) {
    for (const c of [...failing].sort((a, b) => worst(b).score - worst(a).score)) console.log(`  ${c}: { fails: [${failsOf(c).map((k) => `'${k}'`).join(', ')}], why: '${(KNOWN_FAILING[c]?.why ?? says(c)).replace(/'/g, "\\'")}' },`);
    console.log(`// ${failing.length} loops`);
    return;
  }

  console.log('\nthe measure, against controls');
  // (the squat's own frames on the male body, and the same frames with one fault put in: each check must see its own fault)
  const squatG = rigs.male.build('ex_squat')!;
  const squat = rigs.male.frames(squatG); squatG.dispose();
  const stand = rigs.male.stand;
  const copy = (fs_: QFrame[]): QFrame[] => fs_.map((f) => Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v.clone()])));
  const mid = Math.floor(squat.length / 2);
  ok('the bodyweight squat passes every check, on both bodies', () => {
    assert.deepStrictEqual(readLoop(squat, stand).fails, []);
    for (const b of BODY_LIST) assert.deepStrictEqual(readings.get('ex_squat')![b].fails, [], b);
  });
  ok('a loop that does not close is seen (the last frame 5 cm off the first)', () => {
    const f = copy(squat); f[f.length - 1].LeftHand.x += 0.05;
    assert.ok(readLoop(f, stand).fails.includes('seam'));
  });
  ok('a one-frame jump is seen; the same distance travelled smoothly is not', () => {
    const f = copy(squat); f[mid].RightHand.y += 0.25;   // there and back in two frames: 7.5 m/s among slow neighbours
    assert.ok(readLoop(f, stand).fails.includes('pop'));
    const s = copy(squat); const n = s.length - 1;
    s.forEach((fr, i) => { fr.RightHand.y += 0.25 * Math.sin((Math.PI * i) / n) ** 2; });
    assert.ok(!readLoop(s, stand).fails.includes('pop'));
  });
  ok('a wrist held in the trunk is seen', () => {
    const f = copy(squat); for (const fr of f) fr.LeftHand.copyFrom(Vector3.Lerp(fr.Hips, fr.Neck, 0.5));
    assert.ok(readLoop(f, stand).fails.includes('trunk'));
  });
  const skull = (fr: QFrame) => fr.Head.add(fr.Head.subtract(fr.Neck).normalize().scale(0.08));
  ok('a hand HELD at the head is a pose; a hand that passes through the head, or is buried in it, is a fault', () => {
    const held = copy(squat); for (const fr of held) fr.LeftHand.copyFrom(skull(fr).add(new Vector3(0, 0, -0.055)));
    const hr = readLoop(held, stand);
    assert.ok(hr.headNear > 0.9 && !hr.fails.includes('head'), `held: near ${hr.headNear}, counted ${hr.head}`);
    const through = copy(squat); const n = through.length - 1;
    through.forEach((fr, i) => { fr.LeftHand.copyFrom(skull(fr).add(new Vector3(0.3 * Math.sin((2 * Math.PI * i * 6) / n), 0, 0))); });   // side to side through the skull, six times a lap
    assert.ok(readLoop(through, stand).fails.includes('head'), 'through');
    const buried = copy(squat); for (const fr of buried) fr.LeftHand.copyFrom(skull(fr).add(new Vector3(0, 0, -0.02)));
    assert.ok(readLoop(buried, stand).fails.includes('head'), 'buried');
  });
  ok('legs HELD crossed or stacked are a pose; a leg that passes through the other, or is buried in it, is a fault', () => {
    const off = (fr: QFrame, d: Vector3) => { for (const j of ['LeftLeg', 'LeftFoot']) fr[j].copyFrom(fr[j.replace('Left', 'Right')].add(d)); };
    const held = copy(squat); for (const fr of held) off(fr, new Vector3(0, 0, 0.04));
    const hr = readLoop(held, stand);
    assert.ok(hr.legsNear > 0.9 && !hr.fails.includes('legs'), `held: near ${hr.legsNear}, counted ${hr.legs}`);
    const through = copy(squat); const n = through.length - 1;
    through.forEach((fr, i) => off(fr, new Vector3(0.3 * Math.sin((2 * Math.PI * i * 6) / n), 0, 0)));
    assert.ok(readLoop(through, stand).fails.includes('legs'), 'through');
    const buried = copy(squat); for (const fr of buried) off(fr, new Vector3(0, 0, 0.01));
    assert.ok(readLoop(buried, stand).fails.includes('legs'), 'buried');
  });
  ok('an elbow that leaves its pad is seen, on a pad loop only', () => {
    const f = copy(squat); f[mid].LeftForeArm.x += 0.06; f[mid + 1].LeftForeArm.x += 0.06; f[mid - 1].LeftForeArm.x += 0.06;
    assert.ok(readLoop(f, stand, true).fails.includes('wander'));
    assert.ok(!readLoop(f, stand, false).fails.includes('wander'));
  });
  ok('the five loops fixed on 2026-12-26 pass on both bodies (on the data before their fixes each failed: see the allowlist header)', () => {
    for (const c of ['ex_preacher_curl', 'ex_preacher_curl_one', 'ex_machine_triceps', 'ex_pos_kneerock', 'ex_jab_crossover']) assert.deepStrictEqual(failsOf(c), [], `${c}: ${says(c)}`);
  });
  ok('the two loops whose pictures showed a limb THROUGH a limb still fail (side leg raise: legs; standing back toss: head)', () => {
    assert.ok(failsOf('ex_leg_raise_side').includes('legs') || !KNOWN_FAILING.ex_leg_raise_side, says('ex_leg_raise_side'));
    assert.ok(failsOf('ex_backtoss_standing').includes('head') || !KNOWN_FAILING.ex_backtoss_standing, says('ex_backtoss_standing'));
  });

  console.log(`\nevery exercise loop (${CLIP_NAMES.length} loops x ${BODY_LIST.length} bodies; ${read} read, ${reused} reused from this machine's store)`);
  ok('the gates are the ones the audit measured with', () => {
    assert.deepStrictEqual(GATE, { seam: 0.02, pop: 1.5, popRatio: 2.5, trunk: 0.05, head: 0.05, legs: 0.05, planter: 0.10, wander: 0.03 });
  });
  const fresh = failing.filter((c) => !KNOWN_FAILING[c]);
  ok(`no loop outside the list fails (${CLIP_NAMES.length - failing.length} of ${CLIP_NAMES.length} are clean on both bodies)`, () => {
    assert.ok(fresh.length === 0, `\n${fresh.map((c) => `    ${c}: [${failsOf(c).join(', ')}] ${says(c)}`).join('\n')}\n  A loop that passed now fails, or a new loop is broken. Fix the clip; do not add it to the list.`);
  });
  const worse = failing.filter((c) => KNOWN_FAILING[c] && failsOf(c).some((k) => !KNOWN_FAILING[c].fails.includes(k)));
  ok('no listed loop fails a check its line does not name', () => {
    assert.ok(worse.length === 0, `\n${worse.map((c) => `    ${c}: listed [${KNOWN_FAILING[c].fails.join(', ')}], now [${failsOf(c).join(', ')}] ${says(c)}`).join('\n')}`);
  });
  const stale = Object.keys(KNOWN_FAILING).filter((c) => !readings.has(c) || KNOWN_FAILING[c].fails.some((k) => !failsOf(c).includes(k)));
  ok('every listed line still describes a failure (a fixed loop comes off the list)', () => {
    assert.ok(stale.length === 0, `\n${stale.map((c) => `    ${c}: listed [${KNOWN_FAILING[c].fails.join(', ')}], now [${readings.has(c) ? failsOf(c).join(', ') : 'no such loop'}]`).join('\n')}\n  Delete the line (or the check that no longer fails) from scripts/library-clip-quality-allowlist.ts and lower KNOWN_FAILING_CEILING.`);
  });
  ok(`the list only shrinks: ${Object.keys(KNOWN_FAILING).length} lines, ceiling ${KNOWN_FAILING_CEILING}`, () => {
    assert.ok(Object.keys(KNOWN_FAILING).length <= KNOWN_FAILING_CEILING, 'the list grew past its ceiling');
    assert.strictEqual(KNOWN_FAILING_CEILING, Object.keys(KNOWN_FAILING).length, 'lower KNOWN_FAILING_CEILING to the list\'s length (it never goes up)');
    for (const [c, v] of Object.entries(KNOWN_FAILING)) { assert.ok(v.fails.length > 0 && v.why.trim().length > 10, `${c}: a line needs what fails and why`); }
  });

  const by = (k: FailKind) => failing.filter((c) => failsOf(c).includes(k)).length;
  console.log(`\n  findings (the owner's content; listed, not failures): ${failing.length} loops  (${FAIL_KINDS.filter((k) => by(k)).map((k) => `${k} ${by(k)}`).join(', ')})`);
  console.log(`\nlibrary-clip-quality: ${pass} passed${failed ? `, ${failed} FAILED` : ''} in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  if (failed) process.exit(1);
}
void main().catch((e) => { console.error(e); process.exit(1); });
