// lane/ai-defender — the AI defender on MY possessions, from hoops-gap/drive.mjs `poss` runs (POSS_SIDES=off). cam-impact/stops.mjs's own
// counts (a stop = his strip or his block, the same patterns), plus what this lane needs beside them:
//   · blocks per releases, and the releases left WIDE OPEN (contest 0.00) after a move beat him, of the releases after a beat;
//   · the player's points per possession: the FIRST shot of the possession only (the record's tail can hold the next one), from its
//     "+2" / "+3" banner when the first release says `made true`, or a dunk's banner when no release came first (free throws: not counted);
//   · charges and other turnovers, the rival's recovery paths, chase-down jumps, block jumps, habit reads.
//   node scripts/probes/ai-defender/defense-table.mjs <poss-run.json> [...]     --selftest: a synthetic run with known answers
import fs from 'node:fs';
// cam-impact/stops.mjs's count, copied verbatim (importing that file runs its own command line over this one's arguments)
const SRX = {
  aiSteal: /strip by the ai|ai reach resolve strip|STOLEN|STRIPPED/i,
  aiBlock: /blocked at the release|ai swat .*HIT|ai swat at the bump|swat at k|REJECTED AT THE RIM|MET AT THE RIM/i,
  release: /\[1V1-DEF\] my release (\w+) contest ([0-9.]+)/,
  beat: /BEAT HIM|SHOOK HIM|ANKLES/i,
};
function stops(poss) {
  const out = { poss: 0, empty: 0, stops: 0, steals: 0, blocks: 0, releases: 0, open: 0, light: 0, contested: 0, openAfterBeat: 0 };
  for (const p of poss) {
    if (p.side !== 'off') continue;
    if (!(p.log || []).length && !(p.banners || []).length) { out.empty++; continue; }
    out.poss++;
    const text = [...(p.log || []), ...(p.banners || [])];
    const st = text.some((m) => SRX.aiSteal.test(m)), bl = !st && text.some((m) => SRX.aiBlock.test(m));
    if (st) out.steals++; if (bl) out.blocks++; if (st || bl) out.stops++;
    const beat = text.some((m) => SRX.beat.test(m));
    for (const m of p.log || []) { const r = SRX.release.exec(m); if (!r) continue; out.releases++; const c = Number(r[2]); if (c <= 0.001) { out.open++; if (beat) out.openAfterBeat++; } else if (c < 0.25) out.light++; else out.contested++; }
  }
  return { ...out, stopsPer10: +(10 * out.stops / Math.max(1, out.poss)).toFixed(2) };
}
const RX = {
  release: /\[1V1-DEF\] my release (\w+) contest ([0-9.]+).* made (true|false)/,
  pts: /\+([23])\b/,
  beat: /BEAT HIM|SHOOK HIM|ANKLES/i,
  charge: /REF\] (charge|offensive foul)/,
  recover: /\[1V1-DEF\] recover (cutoff|trail)/,
  chase: /chase-down jump armed/,
  blockJump: /\[1V1-DEF\] ai block jump$/,
  habit: /\[1V1-DEF\] habit read/,
  blocked: /blocked at the release|ai swat .*HIT|ai swat at the bump|swat at k|REJECTED AT THE RIM|MET AT THE RIM/i,
};
export function table(poss) {
  const s = stops(poss);
  const o = { ...s, releasesAfterBeat: 0, points: 0, scored: 0, charges: 0, recoverCut: 0, recoverTrail: 0, chaseJumps: 0, blockJumps: 0, habitReads: 0, possWithRecover: 0 };
  for (const p of poss) {
    if (p.side !== 'off') continue;
    const log = p.log || [], ban = p.banners || [];
    if (!log.length && !ban.length) continue;
    const beat = [...log, ...ban].some((m) => RX.beat.test(m));
    let first = null;
    for (const m of log) { const r = RX.release.exec(m); if (!r) continue; if (beat) o.releasesAfterBeat++; if (!first) first = r; }
    // the possession's points: the first shot only
    let pts = 0;
    const stopped = log.some((m) => /strip by the ai|ai reach resolve strip/i.test(m)) || ban.some((m) => /STOLEN|STRIPPED/i.test(m));
    if (first) { if (first[3] === 'true') { const b = ban.find((x) => RX.pts.test(x)); pts = b ? Number(RX.pts.exec(b)[1]) : 2; } }
    else if (!stopped) { const b = ban.find((x) => RX.pts.test(x)); if (b) pts = Number(RX.pts.exec(b)[1]); }
    o.points += pts; if (pts > 0) o.scored++;
    if (log.some((m) => RX.charge.test(m))) o.charges++;
    let rec = false;
    for (const m of log) {
      const r = RX.recover.exec(m); if (r) { rec = true; if (r[1] === 'cutoff') o.recoverCut++; else o.recoverTrail++; }
      if (RX.chase.test(m)) o.chaseJumps++;
      if (RX.blockJump.test(m)) o.blockJumps++;
      if (RX.habit.test(m)) o.habitReads++;
    }
    if (rec) o.possWithRecover++;
  }
  o.ppp = +(o.points / Math.max(1, o.poss)).toFixed(2);
  o.blocksPerRel = `${o.blocks}/${o.releases}`;
  o.openAfterBeatOf = `${o.openAfterBeat}/${o.releasesAfterBeat}`;
  return o;
}
if (process.argv.includes('--selftest')) {
  const poss = [
    { side: 'off', log: ['[1V1-DEF] my release jumper contest 0.00 fatigue 0 made true dist 3'], banners: ['SPIN — BEAT HIM!', 'JUMPER +2'] },
    { side: 'off', log: ['[1V1-DEF] recover trail at 2.1 m', '[1V1-DEF] ai chase-down jump armed at 0.1 s', '[1V1-DEF] ai block jump', '[1V1-DEF] my release layup contest 0.62 x made false dist 1', '[1V1-DEF] blocked at the release'], banners: ['BLOCKED!'] },
    { side: 'off', log: ['[1V1-DEF] my release jumper contest 0.30 x made true dist 1'], banners: ['JUMPER +3', 'JUMPER +2'] },
    { side: 'off', log: ['[1V1-REF] charge 4.1 m/s into a set body → foe'], banners: ['CHARGE — THEIR BALL'] },
    { side: 'off', log: [], banners: [] },
  ];
  const t = table(poss);
  const ok = t.poss === 4 && t.stops === 1 && t.blocks === 1 && t.releases === 3 && t.points === 5 && t.ppp === 1.25 && t.charges === 1 && t.recoverTrail === 1 && t.chaseJumps === 1 && t.blockJumps === 1 && t.openAfterBeat === 1 && t.releasesAfterBeat === 1 && t.scored === 2;
  console.log(ok ? 'SELFTEST OK' : 'SELFTEST FAILED', JSON.stringify(t)); process.exit(ok ? 0 : 1);
}
const pool = [];
const keys = ['poss', 'stops', 'stopsPer10', 'steals', 'blocks', 'blocksPerRel', 'open', 'openAfterBeatOf', 'contested', 'ppp', 'charges', 'recoverCut', 'recoverTrail', 'chaseJumps', 'blockJumps', 'habitReads'];
const row = (name, t) => console.log(name.padEnd(36), keys.map((k) => `${k} ${t[k]}`).join(' · '));
for (const f of process.argv.slice(2)) { const r = JSON.parse(fs.readFileSync(f, 'utf8')); const p = r.poss || []; pool.push(...p); row(f.split('/').slice(-2).join('/'), table(p)); }
if (process.argv.length > 3) { const t = table(pool); row('POOLED', t); console.log('JSON ' + JSON.stringify(t)); }
