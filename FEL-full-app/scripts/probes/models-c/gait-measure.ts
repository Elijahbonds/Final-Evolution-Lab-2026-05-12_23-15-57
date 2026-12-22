// MODELS-C (lane/models-c, 2026-12-21; models pass phase 3): how far the Sanctuary bodies' feet slide, measured on the bodies themselves
// (lib/sanctuary/gaitMeasure.ts: the real body walked at a speed, its feet's tips followed through its nodes), the old walk cycle against the
// planted gait (art.creatureGait), every shape x stage x (plain | Swift legs) at the roster's walk and run speeds. No browser:
//   npx tsx scripts/probes/models-c/gait-measure.ts            (prints the table; OUT=<file> also writes it as JSON)
// Control: the old cycle's quad must read the audit's ~40-80 % slide (gait-slide.mts) and the planted gait under 10 %.
import fs from 'node:fs';
import { NullEngine, Scene } from '@babylonjs/core';
import { measureSlide } from '../../../lib/sanctuary/gaitMeasure';   // a .ts entry (not .mts): one copy of Babylon for the scene and the body

const SPEED = { quad: { walk: 1.3, run: 4.2 }, strider: { walk: 1.5, run: 4.8 }, round: { walk: 0.9, run: 3.0 } } as const;   // roster.ts SHAPE_SPEED
const EL = { quad: 'fire', strider: 'wind', round: 'earth' } as const;
const scene = new Scene(new NullEngine());
const rows: Record<string, unknown>[] = [];
for (const shape of ['quad', 'strider', 'round'] as const) for (const stage of [0, 1, 2]) for (const branch of [null, 'swift'] as const) {
  if (branch && stage < 1) continue;
  for (const g of ['walk', 'run'] as const) {
    const v = SPEED[shape][g];
    const spec = { shape, element: EL[shape], stage, branch } as const;
    const before = measureSlide(scene, { ...spec, gait: false }, v);
    const after = measureSlide(scene, { ...spec, gait: true }, v);
    rows.push({ shape, stage, branch: branch ?? '-', gait: g, speed: v, before: +(before.slide * 100).toFixed(1), after: +(after.slide * 100).toFixed(1), stepsPerSec: +after.stepsPerSec.toFixed(2) });
  }
}
for (const r of rows) console.log(`${String(r.shape).padEnd(7)} s${r.stage} ${String(r.branch).padEnd(5)} ${String(r.gait).padEnd(4)} ${r.speed} m/s | slide before ${String(r.before).padStart(5)} % | after ${String(r.after).padStart(4)} % | ${r.stepsPerSec} steps/s`);
const worst = Math.max(...rows.map((r) => r.after as number));
console.log(`worst planted slide ${worst} % (bar: under 10 %)`);
if (process.env.OUT) fs.writeFileSync(process.env.OUT, JSON.stringify(rows, null, 1));
