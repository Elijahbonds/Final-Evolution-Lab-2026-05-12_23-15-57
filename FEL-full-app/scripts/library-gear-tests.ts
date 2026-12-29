#!/usr/bin/env -S npx tsx
/**
 * scripts/library-gear-tests.ts — THE WEIGHTS IN THE HANDS OF AN EXERCISE DEMO (lane/workout-moves, 2026-12-29; owner: yes to showing them).
 *
 * Every loop with every kind of gear it can draw, on both kit bodies, at 24 moments (scripts/probes/workout-moves/gear.ts): no bar, dumbbell or
 * kettlebell goes through the body, the bench or the floor, a bar is level, and both fists point along it. The body is read as capsules a little
 * fuller than the skin, so a weight that touches a thigh reads 2 to 3 cm.
 *
 * THE LIST ONLY SHRINKS: a line is a loop over a limit with how far; fix the loop, delete the line. A loop that cannot hold its weight goes into
 * lib/babylon/library/heldGear.ts GEARLESS (nothing is drawn), never here.   npx tsx scripts/library-gear-tests.ts   (about 40 s on four cores)
 */
import assert from 'node:assert';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.chdir(path.join(__dirname, '..'));
const LIMIT = { body: 3, floor: 1.5, prop: 2.5, tilt: 6, turn: 25 } as const;   // cm, cm, cm, degrees, degrees
type Check = keyof typeof LIMIT;
const KNOWN: Record<string, Partial<Record<Check, number>>> = {
  'ex_side_bend_bar@bar': { tilt: 14.4 },   // (the bar on the back tips with the trunk: that is the exercise)
  'ex_seat_twist_bar@bar': { turn: 28.8 },   // (the fists at the end of the twist)
  'ex_hinge@kettlebells': { body: 4.1 }, 'ex_kickstand_rdl@kettlebells': { body: 3.6 }, 'ex_squat_db@kettlebells': { body: 3.6 }, 'ex_squat_db_box@kettlebells': { body: 3.2 },
  'ex_curl_hammer@dumbbells': { body: 3.6 }, 'ex_bulgarian@dumbbells': { body: 3.5 }, 'ex_bb_snatch_pull@bar': { body: 3.5 }, 'ex_bradford_press@bar': { body: 3.5 }, 'ex_bradford_seated@bar': { body: 3.5 },
};
let pass = 0, failed = 0;
const ok = (name: string, fn: () => void) => { try { fn(); pass++; console.log(`  ✓ ${name}`); } catch (e) { failed++; console.log(`  ✗ ${name}\n${(e as Error).message}`); } };
void (async () => {
  const t0 = Date.now(), n = Math.max(1, Math.min(4, os.cpus().length)), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fel-gear-')), tsx = createRequire(__filename).resolve('tsx/cli');
  const run = (args: string[], out: string) => new Promise<Record<string, Partial<Record<Check, [number, string]>>>>((done, fail) => { const p = spawn(process.execPath, [tsx, 'scripts/probes/workout-moves/gear.ts', out, ...args], { stdio: ['ignore', 'ignore', 'inherit'] }); p.on('error', fail); p.on('exit', (c) => (c ? fail(new Error(`the probe left with ${c}`)) : done(JSON.parse(fs.readFileSync(out, 'utf8'))))); });
  const now = Object.assign({}, ...await Promise.all(Array.from({ length: n }, (_, i) => run([`${i + 1}/${n}`], path.join(dir, `${i}.json`))))) as Awaited<ReturnType<typeof run>>;
  const control = await run(['ex_renegade_row@kettlebells'], path.join(dir, 'control.json')).catch(() => ({}) as typeof now);
  fs.rmSync(dir, { recursive: true, force: true });
  const over = (r: Partial<Record<Check, [number, string]>>) => (Object.keys(LIMIT) as Check[]).filter((k) => (r[k]?.[0] ?? 0) > LIMIT[k]);
  console.log(`\nthe weights in the hands (${Object.keys(now).length} loops and weights x 2 bodies)`);
  ok('the reading, against a control: a kettlebell under hands that lie flat on the floor is in the floor', () => assert.ok(over(control['ex_renegade_row@kettlebells'] ?? {}).includes('floor'), JSON.stringify(control)));
  ok('there is something to read', () => assert.ok(Object.keys(now).length > 140));
  ok('no weight goes through the body, the bench or the floor, no bar tips, no fist is turned off its bar, but for the listed ones', () => {
    const bad = Object.entries(now).flatMap(([p, r]) => over(r).filter((k) => r[k]![0] > (KNOWN[p]?.[k] ?? 0) + 0.3).map((k) => `    ${p}: ${k} ${r[k]![0]} (limit ${LIMIT[k]}, listed ${KNOWN[p]?.[k] ?? 'no'}) at ${r[k]![1]}`));
    assert.ok(!bad.length, bad.join('\n'));
  });
  ok('every listed line is still true', () => { const stale = Object.entries(KNOWN).flatMap(([p, f]) => (Object.keys(f) as Check[]).filter((k) => !now[p] || !over(now[p]).includes(k)).map((k) => `    ${p}: ${k}`)); assert.ok(!stale.length, stale.join('\n')); });
  console.log(`\nlibrary-gear: ${pass} passed${failed ? `, ${failed} FAILED` : ''} in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  process.exit(failed ? 1 : 0);
})();
