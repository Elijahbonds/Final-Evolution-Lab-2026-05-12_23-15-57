// cam-impact / stops — the AI defender on MY possessions, from hoops-gap/drive.mjs `poss` runs (POSS_SIDES=off): per possession, did he
// STOP it (his strip or his block: the same patterns as console-1v1/poss-ends.mjs), and for every shot I got up, how contested was it at
// the release (the mode's own "[1V1-DEF] my release <style> contest X" line). Prints per run and pooled: possessions, stops per 10, and
// releases by contest (0.00 = uncontested; < 0.25 light; ≥ 0.25 contested), plus how many of the uncontested came after a move that beat
// him ("BEAT HIM" / "SHOOK HIM" / "ANKLES" banners in that possession).
//   node scripts/probes/cam-impact/stops.mjs <poss-run.json> [...]      --selftest: a synthetic run with known answers
import fs from 'node:fs';
const RX = {
  aiSteal: /strip by the ai|ai reach resolve strip|STOLEN|STRIPPED/i,
  aiBlock: /blocked at the release|ai swat .*HIT|ai swat at the bump|swat at k|REJECTED AT THE RIM|MET AT THE RIM/i,
  release: /\[1V1-DEF\] my release (\w+) contest ([0-9.]+)/,
  beat: /BEAT HIM|SHOOK HIM|ANKLES/i,
};
export function stops(poss) {
  const out = { poss: 0, empty: 0, stops: 0, steals: 0, blocks: 0, releases: 0, open: 0, light: 0, contested: 0, openAfterBeat: 0 };
  for (const p of poss) {
    if (p.side !== 'off') continue;
    if (!(p.log || []).length && !(p.banners || []).length) { out.empty = (out.empty || 0) + 1; continue; }   // the game was over (first to 11): nothing played
    out.poss++;
    const text = [...(p.log || []), ...(p.banners || [])];
    const st = text.some((m) => RX.aiSteal.test(m)), bl = !st && text.some((m) => RX.aiBlock.test(m));
    if (st) out.steals++; if (bl) out.blocks++; if (st || bl) out.stops++;
    const beat = text.some((m) => RX.beat.test(m));
    for (const m of p.log || []) { const r = RX.release.exec(m); if (!r) continue; out.releases++; const c = Number(r[2]); if (c <= 0.001) { out.open++; if (beat) out.openAfterBeat++; } else if (c < 0.25) out.light++; else out.contested++; }
  }
  return { ...out, stopsPer10: +(10 * out.stops / Math.max(1, out.poss)).toFixed(2) };
}
if (process.argv.includes('--selftest')) {
  const poss = [
    { side: 'off', log: ['[1V1-DEF] my release jumper contest 0.00 fatigue'], banners: ['SPIN — BEAT HIM!'] },
    { side: 'off', log: ['[1V1-DEF] ai reach resolve strip x'], banners: ['STRIPPED!'] },
    { side: 'off', log: ['[1V1-DEF] my release jumper contest 0.63 x', '[1V1-DEF] ai swat at k 0.4'], banners: [] },
    { side: 'def', log: ['[1V1-DEF] my release jumper contest 0.00'], banners: [] },
    { side: 'off', log: [], banners: [] },
  ];
  const s = stops(poss);
  const ok = s.poss === 3 && s.stops === 2 && s.steals === 1 && s.blocks === 1 && s.releases === 2 && s.open === 1 && s.openAfterBeat === 1 && s.contested === 1 && s.stopsPer10 === 6.67 && s.empty === 1;
  console.log(ok ? 'SELFTEST OK' : 'SELFTEST FAILED', JSON.stringify(s)); process.exit(ok ? 0 : 1);
}
const pool = [];
for (const f of process.argv.slice(2)) { const r = JSON.parse(fs.readFileSync(f, 'utf8')); const p = r.poss || []; pool.push(...p); console.log(f.split('/').pop(), JSON.stringify({ feel: r.feel, ...stops(p) })); }
if (process.argv.length > 3) console.log('POOLED', JSON.stringify(stops(pool)));
