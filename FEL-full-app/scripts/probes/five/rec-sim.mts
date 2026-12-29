// FIVE-ON-FIVE, rec-run slice (2026-12-29): the headless game with the 5-on-5 pass read and rec-run realism, measured.
//
//   npx tsx scripts/probes/five/rec-sim.mts [--seeds 40] [--tier pro] [--json out.json]
//   --only pass,rec     just these rows (and no rec run)     --sim KEY=N,KEY=N   any SIM number, on every row
//
// Prints one row a configuration, each over the same seeds (seed 1 … N, four 5-minute quarters):
//   base        the foundations game as shipped (both new switches 0): THE CONTROL, the same game five-sim.mts prints
//   pass        + SIM.FIVE_PASS_ON
//   rec         + SIM.REC_RUN_ON
//   pass+rec    both (what lib/babylon/hoops/fullcourt/recSession.ts plays)
//   all+off     both + SIM.FIVE_OFFENSE_ON, the half-court offence for five (lib/babylon/hoops/fullcourt/halfCourt5.ts)
//   off only    SIM.FIVE_OFFENSE_ON alone
// then a rec run of 13 people over 12 games on one court (winners stay), with one game's box score.
import fs from 'node:fs';
const { simFiveOnFive } = await import('../../../lib/babylon/hoops/fullcourt/fiveSim.ts');
const { BoxScore } = await import('../../../lib/babylon/hoops/fullcourt/boxScore.ts');
const { simRecRun } = await import('../../../lib/babylon/hoops/fullcourt/recSession.ts');
const { recPersona } = await import('../../../lib/babylon/hoops/fullcourt/recRun.ts');

const arg = (k: string, d: string) => { const i = process.argv.indexOf(k); return i >= 0 ? process.argv[i + 1] : d; };
const N = Number(arg('--seeds', '40')), tier = arg('--tier', 'pro');
const extra = Object.fromEntries(arg('--sim', '').split(',').filter(Boolean).map((kv) => { const [k, v] = kv.split('='); return [k, Number(v)]; }));
const CONFIGS: [string, Record<string, number>][] = [
  ['base', {}], ['pass', { FIVE_PASS_ON: 1 }], ['rec', { REC_RUN_ON: 1 }], ['pass+rec', { FIVE_PASS_ON: 1, REC_RUN_ON: 1 }],
  ['all+off', { FIVE_PASS_ON: 1, REC_RUN_ON: 1, FIVE_OFFENSE_ON: 1 }], ['off only', { FIVE_OFFENSE_ON: 1 }],
];
const pct = (a: number, b: number) => (b ? (100 * a / b).toFixed(1) + '%' : '-');
const pad = (s: string | number, n: number) => String(s).padStart(n);
const rows: Record<string, unknown>[] = [];
const HEAD = ['config', 'games', 'poss', 'pts/gm', 'pts/poss', 'sec/poss', 'TO%', 'steal%', 'pick%', '24s', 'OOB%', 'back', 'FG%', '2P%', '3P%', '3PA%', 'rim%', 'mid%', 'FT/gm', 'PF/gm', 'OREB%', 'AST%', 'pass/poss', 'fb%', 'helps/gm', 'redir/gm', 'holds/gm', 'PG FGA%', 'margin', 'unfin', 'locks', 'quiet'];
console.log(HEAD.map((h, i) => pad(h, i ? 9 : 9)).join(''));
const only = arg('--only', '');
for (const [name, sim] of CONFIGS.filter(([n]) => !only || only.split(',').includes(n))) {
  let poss = 0, pts = 0, clock = 0, to = 0, steal = 0, pick = 0, sc = 0, oob = 0, back = 0, fga = 0, fgm = 0, tpa = 0, tpm = 0, rim = 0, mid = 0, fta = 0, pf = 0, oreb = 0, dreb = 0, ast = 0, fb = 0, helps = 0, redir = 0, holds = 0, passes = 0, pgFga = 0, margin = 0, unfin = 0, locks = 0, quiet = 0, stray = 0, ledgerBad = 0;
  for (let seed = 1; seed <= N; seed++) {
    const box = new BoxScore();
    const r = simFiveOnFive({ seed, tier, sim: { ...sim, ...extra }, onEvent: box.on });
    if (!r.finished) unfin++;
    poss += r.possessions; pts += r.score[0] + r.score[1]; clock += r.clockSec; locks += r.softLocks; quiet = Math.max(quiet, r.longestQuietSec);
    to += Object.values(r.turnovers).reduce((a: number, b) => a + (b as number), 0); steal += r.turnovers.steal; pick += r.turnovers.intercepted; sc += r.turnovers.shot_clock; oob += r.turnovers.out_of_bounds; back += r.turnovers.backcourt + r.turnovers.eight_seconds;
    fga += r.shotsTotal; fgm += r.makes; tpa += r.threesAtt; tpm += r.shots.corner3.made + r.shots.arc3.made; rim += r.shots.rim.att; mid += r.shots.mid.att;
    fta += r.freeThrows.att; pf += r.foulsTotal; oreb += r.offRebounds; dreb += r.defRebounds; fb += r.fastBreaks; margin += Math.abs(r.score[0] - r.score[1]);
    for (const t of [0, 1]) { pgFga += box.lines[t][0].fga; ast += box.teams[t].total.ast; helps += box.teams[t].total.helps; const T = box.teams[t]; if (T.ended.scored + T.ended.turnover + T.ended.empty !== T.possessions) ledgerBad++; if (box.points(t) !== r.score[t]) ledgerBad++; }
    redir += box.passRedirects; holds += box.passHolds; passes += r.passes - r.inbounds; stray += box.strayPoints;
  }
  const row = { config: name, games: N, poss, 'pts/gm': (pts / N).toFixed(1), 'pts/poss': (pts / poss).toFixed(3), 'sec/poss': (clock / poss).toFixed(1), 'TO%': pct(to, poss), 'steal%': pct(steal, poss), 'pick%': pct(pick, poss), '24s': sc, 'OOB%': pct(oob, poss), back,
    'FG%': pct(fgm, fga), '2P%': pct(fgm - tpm, fga - tpa), '3P%': pct(tpm, tpa), '3PA%': pct(tpa, fga), 'rim%': pct(rim, fga), 'mid%': pct(mid, fga), 'FT/gm': (fta / N).toFixed(1), 'PF/gm': (pf / N).toFixed(1), 'OREB%': pct(oreb, oreb + dreb), 'AST%': pct(ast, fgm), 'pass/poss': (passes / poss).toFixed(2), 'fb%': pct(fb, poss),
    'helps/gm': (helps / N).toFixed(1), 'redir/gm': (redir / N).toFixed(1), 'holds/gm': (holds / N).toFixed(1), 'PG FGA%': pct(pgFga, fga), margin: (margin / N).toFixed(1), unfin, locks, quiet: quiet.toFixed(1) + 's', strayPoints: stray, ledgerBad };
  rows.push(row);
  console.log(HEAD.map((h) => pad(String((row as Record<string, unknown>)[h]), 9)).join('') + (stray || ledgerBad ? `   !! stray points ${stray}, ledger mismatches ${ledgerBad}` : ''));
}

if (only) process.exit(0);
// ── a rec run: 13 people, 12 games, winners stay ──
const run = simRecRun({ seed: 7, players: 13, games: 12, tier });
console.log('\nA rec run: 13 people, one court, winners stay (seed 7)');
run.games.forEach((g: { court: (number | null)[][]; result: { score: number[]; winner: number | null; finished: boolean } }, i: number) =>
  console.log(`  game ${pad(i + 1, 2)}  [${g.court[0].join(' ')}] ${pad(g.result.score[0], 3)} - ${String(g.result.score[1]).padEnd(3)} [${g.court[1].join(' ')}]${g.result.finished ? '' : '  UNFINISHED'}`));
console.log('  player  habit     games  wins   pts  waited  longest wait');
run.players.forEach((p: { games: number; wins: number; pts: number; waited: number; longestWait: number }, i: number) =>
  console.log(`  ${pad(i, 6)}  ${recPersona(i).id.padEnd(8)}  ${pad(p.games, 5)}  ${pad(p.wins, 4)}  ${pad(p.pts, 4)}  ${pad(p.waited, 6)}  ${pad(p.longestWait, 12)}`));
const g0 = run.games[0];
console.log('\nGame 1, box score (seat: PG SG SF PF C)');
console.log('  team seat player   PTS    FG    3P    FT  OREB  DREB   AST   STL    TO    PF  help');
for (const t of [0, 1]) g0.box.lines[t].forEach((l: Record<string, number>, s: number) =>
  console.log(`  ${pad(t, 4)} ${pad(s, 4)} ${pad(String(g0.court[t][s]), 6)}  ${pad(l.pts, 4)} ${pad(l.fgm + '/' + l.fga, 5)} ${pad(l.tpm + '/' + l.tpa, 5)} ${pad(l.ftm + '/' + l.fta, 5)} ${pad(l.oreb, 5)} ${pad(l.dreb, 5)} ${pad(l.ast, 5)} ${pad(l.stl, 5)} ${pad(l.tov, 5)} ${pad(l.pf, 5)} ${pad(l.helps, 5)}`));
const json = arg('--json', '');
if (json) fs.writeFileSync(json, JSON.stringify({ tier, seeds: N, rows }, null, 1));
