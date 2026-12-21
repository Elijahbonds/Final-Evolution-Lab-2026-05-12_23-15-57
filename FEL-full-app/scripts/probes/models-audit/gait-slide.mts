// MODELS-AUDIT (lane/models-audit, 2026-12-18): how far the Sanctuary bodies' feet slide, from the walk cycle's own numbers (no browser).
//   npx tsx scripts/probes/models-audit/gait-slide.mts
// lib/sanctuary/body.ts animateBody swings each leg about its hip as θ = A·sin(ω t), A = 0.7·min(1, v/2) rad, ω = 4 + 2.2·v rad/s, while the
// life sim moves the body at v m/s (life.ts DwellerState.speed). A foot at the leg's length L under the hip moves L·dθ/dt against the
// body; over the half-cycle it is on the ground its mean speed is L·A·ω·2/π. A planted foot needs that to equal v: the gap is slide.
// Control: a leg built to plant (L chosen so L·A·ω·2/π = v) reads 0 % (printed last).
// The walk/run speeds are roster.ts SHAPE_SPEED (copied: it is not exported); the leg lengths are body.ts's hipY per shape.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
// read from the file (body.ts imports Babylon): `export const STAGE_SCALE: readonly number[] = [0.62, 0.82, 1.02];`
const SRC = fs.readFileSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../lib/sanctuary/body.ts'), 'utf8');
const STAGE_SCALE: number[] = JSON.parse(/STAGE_SCALE: readonly number\[\] = (\[[^\]]+\])/.exec(SRC)![1]);

const SPEED = { quad: { walk: 1.3, run: 4.2 }, strider: { walk: 1.5, run: 4.8 }, round: { walk: 0.9, run: 3.0 } } as const;
const LEG = { quad: 0.32, strider: 0.55, round: 0.04 } as const;   // hipY / k (round: the foot hangs 0.04 k under its node)
const mean = (L: number, v: number) => { const A = 0.7 * Math.min(1, v / 2), w = 4 + 2.2 * v; return L * A * w * (2 / Math.PI); };
const rows: string[] = [];
for (const shape of ['quad', 'strider', 'round'] as const) for (const [st, k] of STAGE_SCALE.entries()) for (const legLen of shape === 'round' ? [1] : [1, 1.2]) {   // the round body's feet ignore the Swift leg length
  const L = LEG[shape] * k * legLen;
  const out = (['walk', 'run'] as const).map((g) => { const v = SPEED[shape][g]; const f = mean(L, v); return `${g} ${v} m/s: foot ${f.toFixed(2)} m/s, slide ${Math.round(Math.abs(v - f) / v * 100)} %`; });
  rows.push(`${shape.padEnd(7)} stage ${st} (k ${k})${legLen > 1 ? ' swift legs' : '           '} L ${L.toFixed(3)} m | ${out.join(' | ')}`);
}
console.log(rows.join('\n'));
const v = 1.3, A = 0.7 * Math.min(1, v / 2), w = 4 + 2.2 * v, Lp = v / (A * w * (2 / Math.PI));
console.log(`control: a planted leg (L ${Lp.toFixed(3)} m at ${v} m/s) slides ${Math.round(Math.abs(v - mean(Lp, v)) / v * 100)} %`);
