// console-1v1 / poss-ends — how each 1v1 possession ended, from hoops-play/flow-ext.mjs (or camera-ext.mjs) runs: the possession code
// per frame (page.js possCode: 1 mine, 2 theirs) split into possessions (a flip held under 12 frames is noise) and at every score change (make-it-take-it: a make keeps the ball, but it is a new possession), each with its length and
// what ended it, read from the mode's own log lines inside it: a make, a miss, a STEAL by the AI or by me, a BLOCK by the AI or by me, a
// foul, a shot-clock call. Prints per run and pooled: my possessions and the AI's STOPS on them (its steals + blocks) per 10; the rival's
// possessions, their median length and his points per possession.
//   node scripts/probes/console-1v1/poss-ends.mjs <run.json> [...]
import fs from 'node:fs';
const med = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor((s.length - 1) / 2)] : null; };
const RX = {
  aiSteal: /strip by the ai|ai reach resolve strip|STOLEN/i,
  myStealOk: /strip by me|PICKED|PARRY-VAULT|DRIVE-BY STEAL/i,
  aiBlock: /blocked at the release|ai swat .*HIT|swat at k|REJECTED AT THE RIM|MET AT THE RIM/i,
  myBlock: /my block read on his \w+: HIT|my block read .*HIT/i,
  foul: /\[1V1-REF\] (?!shot_clock)/,
  clock: /shot_clock/,
};
const pool = { mine: 0, stops: 0, aiSteal: 0, aiBlock: 0, theirs: 0, theirLen: [], theirPts: 0, myStops: 0 };
for (const f of process.argv.slice(2)) {
  const r = JSON.parse(fs.readFileSync(f, 'utf8')); const R = r.flowRows || []; const L = r.log || [];
  const segs = []; let cur = null;
  for (const row of R) { const pc = row[7]; if (!pc) continue; if (!cur || cur.pc !== pc || row[5] !== cur.ls || row[6] !== cur.lo) { if (cur && cur.pc === pc) { cur.f1 = row[0]; segs.push(cur); cur = { pc, f0: row[0], s0: row[5], o0: row[6], ls: row[5], lo: row[6] }; cur.last = row; continue; } if (cur && row[0] - cur.f0 < 12 && segs.length && segs[segs.length - 1].pc === pc) { cur = segs.pop(); continue; } if (cur) { cur.f1 = row[0]; segs.push(cur); } cur = { pc, f0: row[0], s0: row[5], o0: row[6], ls: row[5], lo: row[6] }; } cur.last = row; cur.ls = row[5]; cur.lo = row[6]; }
  if (cur) { cur.f1 = cur.last[0]; segs.push(cur); }
  const out = { mine: 0, theirs: 0, aiSteal: 0, aiBlock: 0, mySteal: 0, myBlock: 0, fouls: 0, theirLen: [], theirPts: 0 };
  for (const s of segs) {
    const lines = L.filter((l) => l.f >= s.f0 && l.f <= s.f1 + 10).map((l) => l.m);
    const has = (k) => lines.some((m) => RX[k].test(m));
    const sec = (s.f1 - s.f0) / 60; const end = R.find((x) => x[0] >= s.f1) || s.last;
    if (s.pc === 1) { out.mine++; if (has('aiSteal')) out.aiSteal++; else if (has('aiBlock')) out.aiBlock++; }
    else { out.theirs++; out.theirLen.push(+sec.toFixed(2)); out.theirPts += Math.max(0, (end[6] ?? 0) - s.o0); if (has('myStealOk')) out.mySteal++; else if (has('myBlock')) out.myBlock++; }
    if (has('foul')) out.fouls++;
  }
  console.log(f.split('/').pop(), JSON.stringify({ ...out, theirLenMed: med(out.theirLen), aiStopsPer10: +(10 * (out.aiSteal + out.aiBlock) / Math.max(1, out.mine)).toFixed(1), rivalPtsPerPoss: +(out.theirPts / Math.max(1, out.theirs)).toFixed(2) }));
  pool.mine += out.mine; pool.aiSteal += out.aiSteal; pool.aiBlock += out.aiBlock; pool.theirs += out.theirs; pool.theirLen.push(...out.theirLen); pool.theirPts += out.theirPts; pool.myStops += out.mySteal + out.myBlock;
}
console.log('POOLED', JSON.stringify({ myPoss: pool.mine, aiSteals: pool.aiSteal, aiBlocks: pool.aiBlock, aiStopsPer10: +(10 * (pool.aiSteal + pool.aiBlock) / Math.max(1, pool.mine)).toFixed(1), rivalPoss: pool.theirs, rivalPossMedSec: med(pool.theirLen), rivalPtsPerPoss: +(pool.theirPts / Math.max(1, pool.theirs)).toFixed(2), myStopsOnRival: pool.myStops }));
