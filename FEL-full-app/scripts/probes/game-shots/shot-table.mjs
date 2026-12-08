// lane/game-shots — the shot mix and the make odds on MY possessions, from hoops-gap/drive.mjs `poss` runs (POSS_SIDES=off).
//   node scripts/probes/game-shots/shot-table.mjs <poss-run.json> [...]      --selftest: a synthetic run with known answers
// Per possession, every release of mine ("[1V1-DEF] my release <style> contest X … made B … label L") and every drive dunk
// ("[1V1-CONTACT] drive contest <kind>" + the dunk's banner). Prints, per run and pooled:
//   · the shot mix by the shot's NAME (the HUD label: RUNNER, FADEAWAY, STEP-BACK, PULL-UP, FINGER ROLL, BASELINE LAYUP, EURO STEP …),
//   · make % by contest bucket (open < 0.05 · light < 0.3 · contested < 0.6 · tight ≥ 0.6),
//   · points per possession: ai-defender/defense-table.mjs's rule (the FIRST shot; a dunk's banner when no release came first; free
//     throws not counted), and its stops (his strip or his block).
import fs from 'node:fs';
const RX = {
  release: /\[1V1-DEF\] my release (\w+) contest ([0-9.]+).* made (true|false)(?:.* label (\S*))?/,
  dunk: /\[1V1-CONTACT\] drive contest (\w+)/,
  dunkPick: /\[1V1-SHOT\] pick dunk (.+?) \(/,
  pts: /\+([23])\b/,
  strip: /strip by the ai|ai reach resolve strip/i,
  stripB: /STOLEN|STRIPPED/i,
  blocked: /blocked at the release|ai swat .*HIT|ai swat at the bump|swat at k|REJECTED AT THE RIM|MET AT THE RIM/i,
};
export const bucketOf = (c) => (c < 0.05 ? 'open' : c < 0.3 ? 'light' : c < 0.6 ? 'contested' : 'tight');
const BUCKETS = ['open', 'light', 'contested', 'tight'];
export function table(poss) {
  const o = { poss: 0, points: 0, stops: 0, releases: 0, dunks: 0, mix: {}, byBucket: Object.fromEntries(BUCKETS.map((b) => [b, { n: 0, made: 0 }])), byShot: {} };
  for (const p of poss) {
    if (p.side !== 'off') continue;
    const log = p.log || [], ban = p.banners || [];
    if (!log.length && !ban.length) continue;
    o.poss++;
    const stripped = log.some((m) => RX.strip.test(m)) || ban.some((m) => RX.stripB.test(m));
    const blocked = !stripped && [...log, ...ban].some((m) => RX.blocked.test(m));
    if (stripped || blocked) o.stops++;
    let first = null;
    for (const m of log) {
      const r = RX.release.exec(m);
      if (r) {
        o.releases++;
        const name = (r[4] || r[1]).replace(/_/g, ' ').replace(/ — (LEFT|RIGHT)$/, '') || r[1];
        const c = Number(r[2]), made = r[3] === 'true';
        o.mix[name] = (o.mix[name] || 0) + 1;
        const b = o.byBucket[bucketOf(c)]; b.n++; if (made) b.made++;
        const s = (o.byShot[name] ??= { n: 0, made: 0, contest: 0 }); s.n++; if (made) s.made++; s.contest += c;
        if (!first) first = { made };
        continue;
      }
      const d = RX.dunk.exec(m);
      if (d) { o.dunks++; const pick = log.map((x) => RX.dunkPick.exec(x)).find(Boolean); const name = 'DUNK' + (pick ? ' ' + pick[1] : ''); o.mix[name] = (o.mix[name] || 0) + 1; }
    }
    let pts = 0;
    if (first) { if (first.made) { const b = ban.find((x) => RX.pts.test(x)); pts = b ? Number(RX.pts.exec(b)[1]) : 2; } }
    else if (!stripped) { const b = ban.find((x) => RX.pts.test(x)); if (b) pts = Number(RX.pts.exec(b)[1]); }
    o.points += pts;
  }
  o.ppp = +(o.points / Math.max(1, o.poss)).toFixed(2);
  o.stopsPer10 = +(10 * o.stops / Math.max(1, o.poss)).toFixed(2);
  return o;
}
export function fmt(name, t) {
  const mix = Object.entries(t.mix).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(', ');
  const bk = BUCKETS.map((b) => { const x = t.byBucket[b]; return `${b} ${x.made}/${x.n}${x.n ? ` (${Math.round((100 * x.made) / x.n)}%)` : ''}`; }).join(' · ');
  return `${name}\n  poss ${t.poss} · points ${t.points} · PPP ${t.ppp} · stops/10 ${t.stopsPer10} · releases ${t.releases} · dunks ${t.dunks}\n  mix: ${mix}\n  make by contest: ${bk}`;
}
if (process.argv.includes('--selftest')) {
  const poss = [
    { side: 'off', log: ['[1V1-DEF] my release floater contest 0.40 fatigue 0 made true dist 3 oldContest 0.4 label RUNNER front 0.9'], banners: ['RUNNER +2'] },
    { side: 'off', log: ['[1V1-DEF] my release jumper contest 0.00 x made false dist 2 oldContest 0 label PULL-UP front 0.1'], banners: [] },
    { side: 'off', log: ['[1V1-SHOT] pick dunk TOMAHAWK (run-up 4.0 m, was POWER SLAM)', '[1V1-CONTACT] drive contest dunk contested false'], banners: ['TOMAHAWK +2'] },
    { side: 'off', log: ['[1V1-DEF] my release layup contest 0.70 x made false dist 1 oldContest 0.7 label LAYUP_—_LEFT front 1', '[1V1-DEF] blocked at the release'], banners: ['BLOCKED!'] },
    { side: 'off', log: ['[1V1-DEF] my release jumper contest 0.10 x made true dist 1'], banners: ['JUMPER +3'] },
    { side: 'def', log: ['[1V1-DEF] my release jumper contest 0.00 made true'], banners: [] },
  ];
  const t = table(poss);
  const ok = t.poss === 5 && t.points === 7 && t.ppp === 1.4 && t.stops === 1 && t.releases === 4 && t.dunks === 1 && t.mix.RUNNER === 1 && t.mix['PULL-UP'] === 1 && t.mix.LAYUP === 1 && t.mix['DUNK TOMAHAWK'] === 1 && t.mix.jumper === 1
    && t.byBucket.open.n === 1 && t.byBucket.light.made === 1 && t.byBucket.contested.made === 1 && t.byBucket.tight.n === 1 && t.byBucket.tight.made === 0;
  console.log(ok ? 'SELFTEST OK' : 'SELFTEST FAILED', JSON.stringify(t)); process.exit(ok ? 0 : 1);
}
const pool = [];
for (const f of process.argv.slice(2).filter((a) => !a.startsWith('--'))) { const r = JSON.parse(fs.readFileSync(f, 'utf8')); const p = r.poss || []; pool.push(...p); console.log(fmt(f.split('/').slice(-1)[0], table(p))); }
if (process.argv.length > 3) { const t = table(pool); console.log(fmt('POOLED', t)); console.log('JSON ' + JSON.stringify(t)); }
