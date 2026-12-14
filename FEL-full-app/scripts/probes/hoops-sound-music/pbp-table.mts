// lane/hoops-sound (2026-12-08): THE BOOTH'S LINE COUNT AND REPETITION TABLE. Counts the lines per event and side, then plays
// many simulated games in a row on one device (1v1 and 3v3, the device memory carried from game to game as CourtShow does) and
// reports how often a line came back, and how soon.
//   npx tsx scripts/probes/hoops-sound-music/pbp-table.mts [games=40] > table.md
import * as linesNs from '../../../lib/babylon/audio/pbp/pbpLines';
import * as pbpNs from '../../../lib/babylon/audio/pbp/PlayByPlay';
import type { PbpCall } from '../../../lib/babylon/audio/pbp/PlayByPlay';

const unwrap = <T,>(ns: T): T => ((ns as unknown as { default?: T }).default ?? ns);
const { PBP_EVENTS, PBP_LINES, allPbpLines } = unwrap(linesNs);
const { PBP_NO_REPEAT_POSS, PlayByPlay, playOf } = unwrap(pbpNs);

const GAMES = Number(process.argv[2] ?? 40);
const lines = allPbpLines();
const out: string[] = [];
out.push(`# The booth: ${lines.length} lines over ${PBP_EVENTS.length} events (no repeat inside ${PBP_NO_REPEAT_POSS} possessions)`, '');
out.push('| event | context | us | them | p1 | p2 | any | total |', '|---|---|---|---|---|---|---|---|');
for (const e of PBP_EVENTS) {
  const n = (s: string) => (PBP_LINES[`${e.id}.${s}`] ?? []).length;
  const tot = ['us', 'them', 'p1', 'p2', 'any'].reduce((a, s) => a + n(s), 0);
  out.push(`| ${e.id} | ${e.context ? 'yes' : 'play'} | ${n('us')} | ${n('them')} | ${n('p1')} | ${n('p2')} | ${n('any')} | ${tot} |`);
}

let seed = 20261208;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
let recent: string[] = [];
const lastSeen = new Map<string, { game: number; poss: number; abs: number }>();
let calls = 0, silent = 0, repeatsInGame = 0, minGap = Infinity, fromLastGame = 0, absPoss = 0;
const byEvent = new Map<string, { calls: number; unique: Set<string>; silent: number }>();
const plays = ['game.make', 'game.three', 'game.layup', 'game.dunk', 'game.steal', 'game.block', 'game.miss', 'game.stolen', 'game.rival.make', 'game.ankles', 'game.assist', 'game.blocked'];
for (let g = 0; g < GAMES; g++) {
  const mode = g % 2 ? 'threes' : 'ones', target = mode === 'ones' ? 11 : 21;
  const sbs = g % 7 === 3, cup = g % 9 === 5 ? (['first', 'evolved', 'final'] as const)[g % 3] : null;
  const p = new PlayByPlay({ mode, sbs, cup, noRepeatPoss: PBP_NO_REPEAT_POSS, rnd, recent });
  const seen = (c: PbpCall | null, asked: string) => {
    const ev = byEvent.get(asked) ?? { calls: 0, unique: new Set<string>(), silent: 0 }; byEvent.set(asked, ev);
    if (!c) { ev.silent++; silent++; return; }
    calls++; ev.calls++; ev.unique.add(c.lineId);
    const prev = lastSeen.get(c.lineId), abs = absPoss + p.possessions;
    if (prev) {
      const gap = abs - prev.abs; minGap = Math.min(minGap, gap);
      if (prev.game === g) repeatsInGame++;
      if (prev.game === g - 1) fromLastGame++;
    }
    lastSeen.set(c.lineId, { game: g, poss: p.possessions, abs });
  };
  seen(p.tip(), 'tip');
  let us = 0, them = 0, t = 0;
  p.score(0, 0, 0, target);
  while (us < target && them < target) {
    t += 3 + rnd() * 4;
    const m = plays[Math.floor(rnd() * plays.length)];
    const c = p.hear(m, [], t); if (playOf(m) && !sbs) seen(c, m);
    if (m === 'game.rival.make' || (m === 'game.miss' && rnd() < 0.5)) them += rnd() < 0.3 ? 2 : 1;
    else if (['game.make', 'game.three', 'game.layup', 'game.dunk', 'game.ankles', 'game.assist'].includes(m)) us += m === 'game.three' ? 2 : 1;
    const top = Math.max(us, them);
    if (top === target - 1 && rnd() < 0.5) seen(p.hear('game.point', [us >= them ? 'side:us' : 'side:them'], t), 'game.point');
    if (rnd() < 0.08 && !sbs) seen(p.hear(['momentum.warming', 'momentum.hot', 'momentum.fire', 'momentum.cold'][Math.floor(rnd() * 4)], [], t), 'momentum');
    if (rnd() < 0.04 && !sbs) seen(p.power({ kind: (['evo.ready', 'evo.on', 'evo.counter', 'evo.knocked', 'evo.end'] as const)[Math.floor(rnd() * 5)], side: rnd() < 0.5 ? 'us' : 'them' }, t), 'evo');
    const c2 = p.score(us, them, t + 0.4, target); if (c2) seen(c2, `score:${c2.event}`);
  }
  seen(p.final(us > them ? 'win' : 'loss'), 'final');
  absPoss += p.possessions + 1;
  recent = [...recent, ...p.history].slice(-80);
}
out.push('', `## ${GAMES} games in a row on one device (1v1 and 3v3 alternating, some Side by Side and bracket games)`, '');
out.push(`- booth calls: ${calls}; distinct lines heard: ${new Set([...lastSeen.keys()]).size} of ${lines.length}`);
out.push(`- a line again inside the same game: ${repeatsInGame} times; the shortest gap between two hearings of one line: ${minGap === Infinity ? 'never repeated' : `${minGap} possessions`} (the window is ${PBP_NO_REPEAT_POSS})`);
out.push(`- a line heard in the game before: ${fromLastGame} of ${calls} calls (${((100 * fromLastGame) / Math.max(1, calls)).toFixed(1)} %)`);
out.push(`- calls the booth skipped because every line for the moment was resting: ${silent}`);
out.push('', '| asked | calls | distinct lines | skipped (all resting) |', '|---|---|---|---|');
for (const [k, v] of [...byEvent.entries()].sort((a, b) => b[1].calls - a[1].calls)) out.push(`| ${k} | ${v.calls} | ${v.unique.size} | ${v.silent} |`);
console.log(out.join('\n'));
