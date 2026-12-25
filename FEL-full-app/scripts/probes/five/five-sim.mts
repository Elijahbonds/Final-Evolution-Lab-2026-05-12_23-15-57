// FIVE-ON-FIVE, slice 1 (2026-12-25): the HEADLESS 5v5 game — ten AI, the full-court rules, one whole game a seed.
// The sim itself is lib/babylon/hoops/fullcourt/fiveSim.ts (so a vitest can run it too); this prints the table, in the style of
// scripts/probes/ai-teams/teams-sim.mts.
//   npx tsx scripts/probes/five/five-sim.mts [--seeds 7,11,13,17,23] [--tier pro] [--length clock|target] [--json out.json]
//   --quarter <sec> (default 180)   --target <pts> (default 21)
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const { simFiveOnFive } = await import(APP + '/lib/babylon/hoops/fullcourt/fiveSim.ts');
const { DEFAULT_LENGTH, DEFAULT_TARGET } = await import(APP + '/lib/babylon/hoops/fullcourt/rules.ts');

const arg = (k: string, d: string) => { const i = process.argv.indexOf(k); return i >= 0 ? process.argv[i + 1] : d; };
const SEEDS = arg('--seeds', '7,11,13,17,23').split(',').map(Number);
const tier = arg('--tier', 'pro');
const length = arg('--length', 'clock') === 'target'
  ? { ...DEFAULT_TARGET, target: Number(arg('--target', String(DEFAULT_TARGET.target))) }
  : { ...DEFAULT_LENGTH, periodSec: Number(arg('--quarter', String(DEFAULT_LENGTH.periodSec))) };

const rows = [] as ReturnType<typeof simFiveOnFive>[];
const t0 = Date.now();
for (const seed of SEEDS) rows.push(simFiveOnFive({ seed, tier, config: { length } }));
const ms = Date.now() - t0;

const f = (n: number, d = 2) => n.toFixed(d);
const pct = (a: number, b: number) => (b ? `${Math.round(100 * a / b)}%` : '-');
const head = ['seed', 'done', 'score', 'clock', 'poss', 'pts/poss', 'pace/min', 'OOB', '8s', 'back', '24s', '5s', 'steal', 'pick', 'fb%', 'rim', 'paint', 'mid', 'c3', 'arc3', 'FG%', 'OREB%', 'locks', 'quiet'];
const line = (r: typeof rows[number]) => {
  const z = r.shots, sh = r.shotsTotal || 1, T = r.turnovers;
  return [r.seed, r.finished ? 'yes' : 'NO', `${r.score[0]}-${r.score[1]}`, `${f(r.clockSec / 60, 1)}m`, r.possessions, f(r.pointsPerPossession), f(r.pace, 1),
    T.out_of_bounds, T.eight_seconds, T.backcourt, T.shot_clock, T.five_seconds_inbound, T.steal, T.intercepted, pct(r.fastBreaks, r.possessions),
    pct(z.rim.att, sh), pct(z.paint.att, sh), pct(z.mid.att, sh), pct(z.corner3.att, sh), pct(z.arc3.att, sh), pct(r.makes, r.shotsTotal),
    pct(r.offRebounds, r.offRebounds + r.defRebounds), r.softLocks, `${f(r.longestQuietSec, 1)}s`];
};
const table = [head, ...rows.map(line)];
const w = head.map((_, i) => Math.max(...table.map((r) => String(r[i]).length)));
for (const r of table) console.log(r.map((c, i) => String(c).padStart(w[i])).join('  '));
const sum = (k: (r: typeof rows[number]) => number) => rows.reduce((s, r) => s + k(r), 0);
const poss = sum((r) => r.possessions), shots = sum((r) => r.shotsTotal);
console.log(`\nall ${rows.length} seeds (${tier}, ${length.kind === 'clock' ? `${length.periods} x ${length.periodSec} s` : `to ${length.target}`}): ` +
  `${f(sum((r) => r.score[0] + r.score[1]) / poss)} points a possession, ${f(poss / (sum((r) => r.clockSec) / 60), 1)} possessions a minute, ` +
  `turnovers ${pct(sum((r) => Object.values(r.turnovers).reduce((a, b) => a + b, 0)), poss)} of possessions, fast breaks ${pct(sum((r) => r.fastBreaks), poss)}, ` +
  `threes ${pct(sum((r) => r.threesAtt), shots)} of shots, the ball over the line in ${f(sum((r) => r.meanCrossSec) / rows.length, 1)} s on average; ` +
  `${rows.filter((r) => !r.finished).length} unfinished, ${sum((r) => r.softLocks)} soft locks; ${ms} ms to simulate (${f(ms / (sum((r) => r.simSec) * 60) / 10 * 1000, 1)} microseconds a body a frame, brains and rules).`);
const out = arg('--json', '');
if (out) fs.writeFileSync(out, JSON.stringify(rows, null, 1));
