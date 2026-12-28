//   npx tsx scripts/probes/lock-swarm/fights.ts [knobId=value ...] [seeds=12] [json=out.json]
import { writeFileSync } from 'node:fs';
import { setFeelOverride, setFeelSession, setFeelUser } from '../../../lib/feel-panel/feel';
import { FIGHTS, Rig, SKILLS, fight, layout, mean, type FightStats } from './rig';
setFeelUser(true); setFeelSession(null);
let seeds = 12, json = '', partner = true, only = '', pool = 1, from = 1; const knobs: string[] = [];
for (const a of process.argv.slice(2)) {
  const [k, v] = a.split('=');
  if (k === 'seeds') seeds = +v; else if (k === 'json') json = v; else if (k === 'partner') partner = v !== '0'; else if (k === 'only') only = v; else if (k === 'pool') pool = +v; else if (k === 'from') from = +v;
  else if (k.startsWith('S.')) { const T = (require('../../../lib/babylon/adventure/combat/swarmTuning') as { SWARM: Record<string, unknown> }).SWARM; if (!(k.slice(2) in T)) throw new Error(`no SWARM.${k.slice(2)}`); T[k.slice(2)] = v.includes('/') ? v.split('/').map(Number) : +v; knobs.push(a); }   // a try-out of a crowd number: S.coolSec=0.1 S.turns=2/4/5
  else { if (setFeelOverride(k, +v) === null) throw new Error(`no knob ${k}`); knobs.push(a); }
}
console.debug = () => {}; console.info = () => {};
const out: Record<string, FightStats[]> = {};
const f = (n: number, d = 2) => n.toFixed(d).padStart(6), p = (n: number) => `${(100 * n).toFixed(0)}%`.padStart(5);
console.log(`knobs: ${knobs.join(' ') || 'none (as shipped)'} · ${seeds} fights a row · partner ${partner} · health x${pool} (hp lost is in whole normal bars)`);
console.log('foes bot     won   sec  bars lost  kills  lost/min  kills/min  dealt/min  LOST PER 100 DEALT | hits unseen surprise | at once max avg | inside idle still-s arc line | lock both target turn-max jerk | relock-s | 2+ hits');
for (const [n, kinds] of Object.entries(FIGHTS)) for (const sk of SKILLS) {
  if (only && !only.split(',').includes(n)) continue;
  const rows: FightStats[] = [];
  for (let s = from; s < from + seeds; s++) { const rig = new Rig({ foes: layout(kinds, s), seed: s, partner }); rows.push(fight(rig, sk, s, { pool })); if (rig.host.errors.length) throw rig.host.errors[0]; rig.dispose(); }
  out[`${n}.${sk.id}`] = rows;
  const m = (k: keyof FightStats) => mean(rows.map((r) => Number(r[k])));
  const hits = rows.reduce((a, r) => a + r.hitsTaken, 0) || 1;
  const sec = m('sec'), lost = m('hpLost01'), kos = m('kos');
  console.log(`${n.padStart(3)}  ${sk.id.padEnd(6)} ${p(m('won'))} ${f(sec, 1)} ${f(lost, 2)} ${f(kos, 1)} ${f((lost * 60) / sec, 2)} ${f((kos * 60) / sec, 1)} ${f((m('dealt') * 60) / sec, 0)} ${f((lost * 100) / Math.max(1, m('dealt')), 2)} | ${f(m('hitsTaken'), 1)} ${p(rows.reduce((a, r) => a + r.unseenHits, 0) / hits)} ${p(rows.reduce((a, r) => a + r.surpriseHits, 0) / hits)} | ${f(Math.max(...rows.map((r) => r.maxAtOnce)), 0)} ${f(m('atOnceAvg'))} | ${p(m('overlapShare'))} ${p(m('idleShare'))} ${f(m('idleRun'), 1)} ${p(m('arcCover'))} ${p(m('lineShare'))} | ${p(mean(rows.map((r) => r.lockSec / r.sec)))} ${p(m('bothInFrame'))} ${p(m('targetInFrame'))} ${f(Math.max(...rows.map((r) => r.yawRateMax)))} ${f(m('yawJerk'), 3)} | ${f(m('afterKoUnlocked'))} | ${f(m('crowdHits'), 1)}`);
}
if (json) writeFileSync(json, JSON.stringify(out));
