#!/usr/bin/env -S npx tsx
/**
 * scripts/library-clip-form-tests.ts — A DEMO A COACH COULD TEACH FROM (lane/workout-moves, 2026-12-28).
 *
 * Every exercise loop, built by its real builder on both kit bodies and read on every frame with the body's own skin
 * (lib/babylon/anim/authored/clipForm.ts): planted feet and hands that slide, a body in the floor or over it, a joint past what a person
 * has, an elbow or knee that turns over, a jerk, a jump at the seam, a body in the bench. library-clip-quality-tests.ts reads fifteen joints
 * for pops and limbs through limbs; this one reads what holds the body up.
 *
 * THE LISTS ONLY SHRINK. scripts/library-clip-form-allowlist.ts has each loop that is over a limit, with how far (measured when it was
 * written). This suite fails when a loop is over a limit its line does not name, or further over than its line says, or no longer over it
 * (take it off: `--write` rewrites the list, and refuses to raise or add anything). exerciseKeep.ts, the loops that cannot take the whole
 * contact pass yet, has a ceiling too.
 *
 * TIME. The loops are shared between up to four processes: about 30 s on four cores. Nothing is sampled.
 *   npx tsx scripts/library-clip-form-tests.ts [--write]
 */
import assert from 'node:assert';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Logger } from '@babylonjs/core';
import { FORM_BONES, readForm, type FormBone, type FormBox, type FormLoop, type FormReading } from '../lib/babylon/anim/authored/clipForm';
import { KEEP } from '../lib/babylon/anim/authored/exerciseKeep';
import { DEMO_PROPS, PROP_SHAPES } from '../lib/library/demo';
import { BODY_LIST, CLIP_NAMES } from './probes/library-audit/rig';
import { loadFormRig } from './probes/library-audit/form-rig';
import { FORM_CEILING, FORM_KNOWN, KEEP_CEILING, type FormFault } from './library-clip-form-allowlist';

process.chdir(path.join(__dirname, '..'));
Logger.LogLevels = Logger.ErrorLogLevel;
/** The one fixed set of limits (scripts/probes/workout-moves/faults.py has the same): m, s, degrees, m/s. */
export const LIMIT: Record<FormFault, number> = { footSlide: 0.04, handSlide: 0.03, sink: 0.04, floatSec: 0.25, prop: 0.05, over: 10, flip: 30, jerk: 20, kick: 0.3 };
const FAULTS = Object.keys(LIMIT) as FormFault[];
type Worst = Record<FormFault, number> & { range?: [number, number, number]; elbows?: [number, number] };
/** a lone spike is a jerk; a quick turn among quick turns is a quick turn */
const worst = (rs: FormReading[]): Worst => Object.fromEntries(FAULTS.map((k) => [k, Math.max(...rs.map((r) => (k === 'jerk' && r.jerkX <= 2.5 ? 0 : r[k])))])) as unknown as Worst;
const over = (w: Worst) => FAULTS.filter((k) => w[k] > LIMIT[k]);

/** the box the hips, a hand and a foot travel in, m (its diagonal; the longer side's) */
function rangeOf(o: FormLoop): [number, number, number] {
  const span = (b: FormBone) => { const k = FORM_BONES.indexOf(b), lo = [9, 9, 9], hi = [-9, -9, -9]; for (let f = 0; f < o.n; f++) for (let a = 0; a < 3; a++) { const v = o.p[(f * FORM_BONES.length + k) * 3 + a]; lo[a] = Math.min(lo[a], v); hi[a] = Math.max(hi[a], v); } return Math.hypot(...hi.map((v, a) => v - lo[a])); };
  return [span('Hips'), Math.max(span('LeftHand'), span('RightHand')), Math.max(span('LeftFoot'), span('RightFoot'))];
}
/** the straightest each elbow gets in the loop, degrees: 180 is a straight arm */
function elbowsOf(o: FormLoop): [number, number] {
  const at = (f: number, b: FormBone) => { const k = (f * FORM_BONES.length + FORM_BONES.indexOf(b)) * 3; return [o.p[k], o.p[k + 1], o.p[k + 2]]; };
  return (['Left', 'Right'] as const).map((s) => { let most = 0; for (let f = 0; f < o.n; f++) { const e = at(f, `${s}ForeArm`), a = at(f, `${s}Arm`).map((v, i) => v - e[i]), b = at(f, `${s}Hand`).map((v, i) => v - e[i]); most = Math.max(most, (Math.acos(Math.max(-1, Math.min(1, a.reduce((q, v, i) => q + v * b[i], 0) / Math.hypot(...a) / Math.hypot(...b)))) * 180) / Math.PI); } return most; }) as [number, number];
}
/** Loops that travel less than half as far as before on purpose (scripts/library-clip-range.json has how far each went on 2026-12-28). */
const CALMER: Record<string, string> = {
  ex_shoulder_tap: 'the hand went 15 cm over the shoulder it taps', ex_bear_tap: 'the same', ex_hand_release: 'the hands lift off the floor, they no longer fly out',
  ex_calf_smr: 'the hands stay planted, the body rolls over them', ex_chinup: 'the hands stay on the bar', ex_sternum_chin: 'the same', ex_pushup_eccentric: 'the feet stay on their spot', ex_bridge_feetup: 'the palms stay on the floor', ex_bridge: 'the same',
  ex_bb_clean: 'the feet stay on their spot (they stepped 4 cm wider through the floor)', ex_bb_hang_clean: 'the same', ex_bb_hang_clean_low: 'the same', ex_bb_snatch: 'the same', ex_bb_hang_snatch: 'the same', ex_bb_hang_snatch_low: 'the same',
  ex_handstand_pushup: 'the hands stay on the floor (they hung 17 cm over it at the top)', ex_hamstring_smr: 'the hands stay planted, the body rolls over them', ex_quad_smr: 'the same', ex_upper_back_smr: 'the feet stay planted, the body rolls over them', ex_bridge_sl: 'the palms stay on the floor',
};

async function read(names: readonly string[]): Promise<Record<string, Worst>> {
  const all: Record<string, FormReading[]> = {}, ranges: Record<string, [number, number, number]> = {}, elbows: Record<string, [number, number]> = {};
  for (const b of BODY_LIST) {
    const r = await loadFormRig(b);
    for (const c of names) { const g = r.rig.build(c); if (!g) continue; const o = r.loop(g); if (b === 'male') { ranges[c] = rangeOf(o); elbows[c] = elbowsOf(o); } (all[c] ??= []).push(readForm(r.body, o, DEMO_PROPS[c] ? (PROP_SHAPES[DEMO_PROPS[c]] as readonly FormBox[]) : [])); g.dispose(); }
  }
  return Object.fromEntries(Object.entries(all).map(([c, r]) => [c, { ...worst(r), range: ranges[c], elbows: elbows[c] }]));
}

let pass = 0, failed = 0;
function ok(name: string, fn: () => void) { try { fn(); pass++; console.log(`  ✓ ${name}`); } catch (e) { failed++; console.log(`  ✗ ${name}\n${(e as Error).message}`); } }

async function main() {
  const part = process.argv.find((a) => a.startsWith('--part='))?.slice(7);
  if (part) { const [, i, of, out] = /^(\d+)-(\d+):(.+)$/.exec(part)!; fs.writeFileSync(out, JSON.stringify(await read(CLIP_NAMES.filter((_, k) => k % +of === +i)))); return; }
  const t0 = Date.now(), n = Math.max(1, Math.min(4, os.cpus().length)), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fel-clip-form-'));
  const tsx = createRequire(__filename).resolve('tsx/cli'), now: Record<string, Worst> = {};
  await Promise.all(Array.from({ length: n }, (_, i) => new Promise<void>((done, fail) => {
    const out = path.join(dir, `${i}.json`), p = spawn(process.execPath, [tsx, __filename, `--part=${i}-${n}:${out}`], { stdio: ['ignore', 'ignore', 'inherit'] });
    p.on('error', fail); p.on('exit', (code) => { if (code) return fail(new Error(`part ${i} left with ${code}`)); Object.assign(now, JSON.parse(fs.readFileSync(out, 'utf8'))); done(); });
  })));
  fs.rmSync(dir, { recursive: true, force: true });

  if (process.argv.includes('--write')) {
    const first = Object.keys(FORM_KNOWN).length === 0, rows: string[] = [], refused: string[] = [];
    for (const c of CLIP_NAMES) {
      const f = over(now[c]); for (const k of f) if (!first && !(now[c][k] <= (FORM_KNOWN[c]?.[k] ?? 0) + LIMIT[k] * 0.1)) refused.push(`${c} ${k} ${now[c][k].toFixed(3)} (listed ${FORM_KNOWN[c]?.[k] ?? 'no'})`);
      if (f.length) rows.push(`  ${c}: { ${f.map((k) => `${k}: ${+Math.min(first ? 999 : FORM_KNOWN[c]?.[k] ?? 999, Math.ceil(now[c][k] * 1000) / 1000).toFixed(3)}`).join(', ')} },`);
    }
    if (refused.length) { console.log(`not written: these got worse, and the list only shrinks\n  ${refused.join('\n  ')}`); process.exit(1); }
    const src = fs.readFileSync('scripts/library-clip-form-allowlist.ts', 'utf8'), at = src.indexOf('export const KEEP_CEILING');
    fs.writeFileSync('scripts/library-clip-form-allowlist.ts', `${src.slice(0, at)}export const KEEP_CEILING = ${Math.min(KEEP_CEILING || 999, Object.keys(KEEP).length)};\nexport const FORM_CEILING = ${rows.length};\nexport const FORM_KNOWN: Record<string, Partial<Record<FormFault, number>>> = {\n${rows.join('\n')}\n};\n`);
    console.log(`${rows.length} loops listed`); return;
  }

  console.log('\nthe reading, against a control');
  const kept = KEEP.ex_pushup; KEEP.ex_pushup = ['old']; const bare = (await read(['ex_pushup'])).ex_pushup; if (kept) KEEP.ex_pushup = kept; else delete KEEP.ex_pushup;
  ok('without the contact pass the push-up\'s hands slide and go through the floor, and the reading says so', () => { assert.ok(bare.handSlide > LIMIT.handSlide && bare.sink > LIMIT.sink, JSON.stringify(bare)); });
  ok('with it the push-up, the squats, the hinge, the lunge, the jump, the bridge and the calf raise hold their feet and hands', () => {
    for (const c of ['ex_pushup', 'ex_incline_pushup', 'ex_decline_pushup', 'ex_plank', 'ex_squat', 'ex_squat_bar', 'ex_hinge', 'ex_lunge', 'ex_bridge', 'ex_calf_raise']) assert.deepStrictEqual(over(now[c]), [], `${c} ${JSON.stringify(now[c])}`);
  });

  // (a push-up with bent knees and dropped hips was inside every limit above, and only a picture showed it: the ankle, the knee, the hip and the
  // shoulder are one line, on both bodies, all the way down and up)
  const bent: string[] = [];
  for (const b of BODY_LIST) {
    const r = await loadFormRig(b), ix = (n: FormBone) => FORM_BONES.indexOf(n);
    for (const c of ['ex_pushup', 'ex_incline_pushup', 'ex_decline_pushup', 'ex_plank', 'ex_plank_high', 'ex_plyo_pushup']) {
      const g = r.rig.build(c)!, o = r.loop(g), at = (f: number, n: FormBone) => [0, 1, 2].map((k) => o.p[(f * FORM_BONES.length + ix(n)) * 3 + k]);
      const turn = (x: number[], y: number[], z: number[]) => { const u = y.map((v, k) => v - x[k]), w = z.map((v, k) => v - y[k]); return (Math.acos(Math.min(1, u.reduce((q, v, k) => q + v * w[k], 0) / Math.hypot(...u) / Math.hypot(...w))) * 180) / Math.PI; };
      let most = 0, where = ''; for (let f = 0; f < o.n; f++) for (const s of ['Left', 'Right'] as const) for (const [n, t] of [['knee', turn(at(f, `${s}UpLeg`), at(f, `${s}Leg`), at(f, `${s}Foot`))], ['hip', turn(at(f, `${s}Arm`), at(f, `${s}UpLeg`), at(f, `${s}Leg`))]] as [string, number][]) if (t > most) { most = t; where = `${s} ${n}@${f}`; }
      if (most > 20) bent.push(`${b} ${c} ${where} ${most.toFixed(0)} degrees`); g.dispose();
    }
  }
  ok('the push-ups and the planks are one straight body: no knee or hip bent more than 20 degrees', () => assert.deepStrictEqual(bent, []));

  // (a back pad tipped the wrong way went through the chest of seven incline loops and no limit saw it: a pad is thinner than the prop limit. The hips
  // and the head of a body that lies on a tilted pad are on one side of it, its upper one or its lower one, never one on each)
  const through: string[] = [], pads = CLIP_NAMES.filter((c) => DEMO_PROPS[c] && DEMO_PROPS[c] !== 'preacher' /* the arms' pad: the body sits behind it */ && PROP_SHAPES[DEMO_PROPS[c]].some((b) => Math.abs(b.rx ?? 0) > 0.2 && b.h < 0.12));
  {
    const r = await loadFormRig('male');
    for (const c of pads) {
      const g = r.rig.build(c)!, o = r.loop(g), b = PROP_SHAPES[DEMO_PROPS[c]].find((x) => Math.abs(x.rx ?? 0) > 0.2 && x.h < 0.12)!, a = b.rx!;
      const side = (f: number, n: FormBone) => { const k = (f * FORM_BONES.length + FORM_BONES.indexOf(n)) * 3; return (o.p[k + 1] - b.y) * Math.cos(a) + (o.p[k + 2] - b.z) * Math.sin(a); };
      for (let f = 0; f < o.n; f += 5) if (side(f, 'Hips') * side(f, 'Head') < 0 && Math.min(Math.abs(side(f, 'Hips')), Math.abs(side(f, 'Head'))) > 0.03) { through.push(`${c}@${f} hips ${side(f, 'Hips').toFixed(2)} head ${side(f, 'Head').toFixed(2)}`); break; }
      g.dispose();
    }
  }
  ok(`no body lies through its tilted pad (${pads.length} loops)`, () => assert.deepStrictEqual(through, []));

  console.log(`\nevery exercise loop (${CLIP_NAMES.length} loops x ${BODY_LIST.length} bodies)`);
  const worse = CLIP_NAMES.flatMap((c) => (now[c] ? over(now[c]).filter((k) => now[c][k] > (FORM_KNOWN[c]?.[k] ?? 0) + LIMIT[k] * 0.1).map((k) => `${c}: ${k} ${now[c][k].toFixed(3)} (limit ${LIMIT[k]}, listed ${FORM_KNOWN[c]?.[k] ?? 'no'})`) : [`${c}: does not build`]));
  ok('no loop is over a limit its line does not name, or further over than it says', () => { assert.ok(!worse.length, `    ${worse.join('\n    ')}\n  Fix the clip; do not add it to the list.`); });
  // (a repair froze the pulldown and the bar twist and halved the pogo's hop, and every limit above was content)
  const was = JSON.parse(fs.readFileSync('scripts/library-clip-range.json', 'utf8')) as Record<string, [number, number, number, [number, number]?]>, part_ = ['hips', 'hands', 'feet'];
  const frozen = CLIP_NAMES.flatMap((c) => (was[c] && now[c]?.range && !CALMER[c] ? (was[c].slice(0, 3) as number[]).flatMap((w, k) => (w > 0.12 && now[c].range![k] < 0.5 * w ? [`${c}: the ${part_[k]} travel ${now[c].range![k].toFixed(2)} m, they went ${w.toFixed(2)}`] : [])) : []));
  ok('no repair took the movement out of a loop', () => { assert.ok(!frozen.length, `    ${frozen.join('\n    ')}`); });
  // (the lateral and front raises and four new lifts hung on elbows bent 55 degrees, because the hands' keys stopped short of the arm's length)
  const folded = CLIP_NAMES.flatMap((c) => (now[c]?.elbows && was[c]?.[3] ? was[c][3]!.flatMap((w, k) => (w && now[c].elbows![k] < 145 ? [`${c}: the ${['left', 'right'][k]} arm gets no straighter than ${now[c].elbows![k].toFixed(0)} degrees, it was ${w}`] : [])) : []));
  ok('an arm that was long still gets long: a hang, a lockout, the end of a raise', () => { assert.ok(!folded.length, `    ${folded.join('\n    ')}`); });
  const stale = Object.entries(FORM_KNOWN).flatMap(([c, f]) => (Object.keys(f) as FormFault[]).filter((k) => !now[c] || now[c][k] <= LIMIT[k]).map((k) => `${c}: ${k}`));
  ok('every listed fault is still there (a repaired one comes off: --write)', () => { assert.ok(!stale.length, `    ${stale.join('\n    ')}`); });
  ok(`the lists only shrink: ${Object.keys(FORM_KNOWN).length} loops over a limit, ${Object.keys(KEEP).length} without the whole contact pass`, () => {
    assert.strictEqual(Object.keys(FORM_KNOWN).length, FORM_CEILING, 'lower FORM_CEILING with the list; never raise it'); assert.ok(Object.keys(KEEP).length <= KEEP_CEILING, 'exerciseKeep.ts grew');
    for (const c of Object.keys(KEEP)) assert.ok(CLIP_NAMES.includes(c), `${c} is not a loop`);
  });
  console.log(`\nlibrary-clip-form: ${pass} passed${failed ? `, ${failed} FAILED` : ''} in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  if (failed) process.exit(1);
}
void main().then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });
