// lane/lock-swarm: what a step of the whole Adventure host costs, ms, with n enemies that never fall. Who allocates: alloc.ts.
//   npx tsx scripts/probes/lock-swarm/cost.ts [n=20] [sec=60] [combat.swarm=1 ...]     compare trees in turn, several rounds (cost.sh)
import { makeCrowd } from './crowd';
const { arg, step, n, knobs } = makeCrowd(process.argv.slice(2)), sec = Number(arg.get('sec') ?? 60), ms: number[] = [];
for (let i = 0; i < 2400; i++) step();
for (let r = 0; r < sec * 60; r++) { const t = performance.now(); step(); ms.push(performance.now() - t); }
const mean = ms.reduce((a, b) => a + b, 0) / ms.length; ms.sort((a, b) => a - b);
console.log(JSON.stringify({ knobs, n, mean: +mean.toFixed(4), p50: +ms[ms.length >> 1].toFixed(4), p95: +ms[Math.floor(ms.length * 0.95)].toFixed(4) }));
