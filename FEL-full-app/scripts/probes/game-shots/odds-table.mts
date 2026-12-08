// lane/game-shots: the make odds a human-like hand gets, by shot and by how closely he guards you (headless, no draw, no roll).
//   npx tsx scripts/probes/game-shots/odds-table.mts [--feel '{"hoops.shotOddsOn":0}'] [--sigma 45]
// A hand = a gaussian release error of SIGMA ms around the green's centre (absolute: a person's thumb does not scale with the green). The
// rig's bot hand is RELATIVE (its error × the green it sees), which no narrowing of the green can ever reach — why this table exists.
// Each cell: the contest the one model gives that man (hoops/contest contestFrom: his distance, his hand up and square to you, no jump,
// no closeout; `sideK` from where he stands under the current knobs, on a jump shot only, as the modes read it), the green's half-width the release is judged against (the hero's
// SharedShot.releaseHalfSec with the shot's own price and the odds), and the chance a σ hand lands inside it (a finish under the free
// contest goes in whatever).
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const { setFeelOverride, setFeelUser, setFeelSession } = await import(APP + '/lib/feel-panel/feel.ts');
setFeelUser(true); setFeelSession(null);
const arg = (k: string): string | null => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
const feelJ = arg('--feel'); if (feelJ) for (const [k, v] of Object.entries(JSON.parse(feelJ) as Record<string, number>)) setFeelOverride(k, v);
const SH = await import(APP + '/lib/babylon/core/SharedShot.ts');
const RB = await import(APP + '/lib/babylon/hoops/rulebook.ts');
const { contestFrom } = await import(APP + '/lib/babylon/hoops/contest.ts');
const SS = await import(APP + '/lib/babylon/hoops/shotSelect.ts');
const sigma = Number(arg('--sigma') ?? 45) / 1000;
type Row = [string, string, number, number];   // label, style, rim distance, pctMod (the pick's price)
const rows: Row[] = [
  ['SET JUMPER 5 m', 'jumper', 5, 0.95], ['PULL-UP at a sprint 5 m', 'jumper', 5, 0.95 * (1 - 0.06) * (1 - 0.05 * 0.3)], ['STEP-BACK 6 m', 'jumper', 6, 0.92], ['THREE 7 m', 'jumper', 7, 0.95],
  ['FADEAWAY 4.5 m', 'fadeaway', 4.5, 0.84], ['BASELINE FADE 4.5 m', 'fadeaway', 4.5, 0.78],
  ['RUNNER 4.2 m', 'floater', 4.2, 0.92], ['FLOATER 3 m', 'floater', 3, 1.0], ['LAYUP 1.5 m', 'layup', 1.5, 1.18], ['FINGER ROLL 1.6 m', 'fingerRoll', 1.6, 1.22],
];
const MEN: Array<[string, number, boolean]> = [['nobody', Infinity, false], ['2.4 m', 2.4, false], ['1.8 m', 1.8, false], ['1.4 m, hand up', 1.4, true], ['1.1 m, hand up', 1.1, true]];
const SIDES: Array<[string, number]> = [['in front', 1], ['beside', 0], ['behind', -1]];
console.log(`hand σ ${(sigma * 1000).toFixed(0)} ms; knobs: shotOddsOn ${SS.shotOddsOn() ? 1 : 0}, a man behind counts ${SS.contestSideK(-1).toFixed(2)}`);
for (const [sideName, fc] of SIDES) {
  console.log(`\n── the man ${sideName} ── make % (contest, green ± ms) for: ${MEN.map((m) => m[0]).join(' / ')}`);
  for (const [label, style, d, pct] of rows) {
    const shot = { style, pctMod: pct } as { style: 'jumper'; pctMod: number };
    const cells = MEN.map(([, dist, hand]) => {
      const c = Number.isFinite(dist) ? contestFrom({ dist, facingCos: 1, handUp: hand, jumpAge: Infinity, closeMps: 0, sideK: RB.isJumpShot(style as 'jumper') ? SS.contestSideK(fc) : undefined }).contest : 0;
      const half = SH.releaseHalfSec({ style: style as 'jumper', meterHalfSec: 0, releaseContest: c, distM: d, shotGreen: SS.shotTypeGreen(shot), odds: '1v1' });
      const free = SH.isFinishStyle(style as 'jumper') && c < RB.freeFinishContest();
      const p = free ? 1 : RB.insideChance(half, sigma);
      return `${(p * 100).toFixed(0).padStart(3)}% (${c.toFixed(2)}, ±${(half * 1000).toFixed(0)})`;
    });
    console.log(label.padEnd(24), cells.join('  '));
  }
}
