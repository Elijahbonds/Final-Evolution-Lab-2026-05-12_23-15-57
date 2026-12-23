/**
 * lib/performance-grade/bots.ts — THE SEEDED BOT MATCHES (lane/perf-grade calibration).
 *
 * One bot match per graded mode, played at the level of the mode's own events (possessions, shots, swings, gates, rounds…) on a seeded
 * random stream, and tallied into exactly the stats the mode's ctx.end reports (plus its live `perf…` tally where it has one). Two bots:
 *
 *   good     plays the mode the way a solid player does (takes good shots, defends, lands most tricks);
 *   passive  plays it the way a player who barely engages does (stands, rarely shoots or swings, gets hit).
 *
 * The calibration rule (specs.test.ts): every seed's good match grades B or better and every passive one D or worse. These are models of
 * a match, not the engine: the played rig runs (scripts/probes/perf-grade/) are the engine's word for the modes that ship at 1.
 * Pure: no DOM, no Babylon.
 */
import type { RunFacts, StatBag } from './types';

export type BotProfile = 'good' | 'passive';
export interface BotMatch { stats: StatBag; run: RunFacts }

/** mulberry32 on a scrambled seed: a small, well-spread seeded stream. The scramble (a murmur3 finaliser) matters: raw neighbouring
 *  seeds like 13 start with a run of five draws under 0.1, which is a streak no real match should be built on. */
export function seeded(seed: number): () => number {
  let t = seed >>> 0;
  t = Math.imul(t ^ (t >>> 16), 0x85EBCA6B); t = Math.imul(t ^ (t >>> 13), 0xC2B2AE35); t = (t ^ (t >>> 16)) >>> 0;
  return () => { t += 0x6D2B79F5; let r = Math.imul(t ^ (t >>> 15), 1 | t); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; };
}

type Rng = () => number;
const bern = (r: Rng, p: number): boolean => r() < p;
const binom = (r: Rng, n: number, p: number): number => { let k = 0; for (let i = 0; i < n; i++) if (r() < p) k++; return k; };
const between = (r: Rng, a: number, b: number): number => a + (b - a) * r();
const int = (r: Rng, a: number, b: number): number => Math.floor(between(r, a, b + 1));
/** A steady player: this try succeeds while the running rate stays inside [lo, hi] (a good player's off night is not a good match, and a
 *  coin flip per try gives the good bot 3-of-10 nights that no recipe should call good). */
const quota = (r: Rng, made: number, tries: number, lo: number, hi: number): boolean => made < Math.round(tries * between(r, lo, hi));

/** A hoops game to `target`, possession by possession. `team` adds teammates (3v3: assists, passes, their shots). */
function hoopsGame(r: Rng, good: boolean, target: number, team: boolean): BotMatch {
  let my = 0, foe = 0, fgm = 0, fga = 0, threes = 0, steals = 0, blocks = 0, ankles = 0, timed = 0, greens = 0;
  let assists = 0, passes = 0, mateFga = 0, overdrives = 0, poss = 0, foePoss = 0, sec = 0;
  let mine = bern(r, 0.5);
  while (my < target && foe < target && poss < 200) {
    poss++; sec += between(r, 8, 16);
    if (mine) {
      if (team && bern(r, good ? 0.55 : 0.25)) {   // the ball goes to a mate
        passes += good ? int(r, 1, 2) : 1;
        mateFga++;
        if (bern(r, good ? 0.55 : 0.42)) { my += 2; if (good && bern(r, 0.6)) assists++; }
      } else if (bern(r, good ? 0.97 : 0.35)) {    // I shoot (a passive bot mostly holds it until the shot clock)
        fga++;
        if (bern(r, good ? 0.4 : 0.1)) ankles++;
        timed++; const green = good ? quota(r, greens, timed, 0.65, 0.9) : bern(r, 0.12); if (green) greens++;
        const three = bern(r, good ? 0.22 : 0.4);
        if (good ? quota(r, fgm, fga, 0.5, 0.68) : bern(r, (green ? 0.6 : 0.3) * (three ? 0.85 : 1))) { fgm++; if (three) threes++; my += three ? 3 : 2; }
      } else if (team) { mateFga++; if (bern(r, 0.4)) my += 2; }
    } else {
      foePoss++;
      if (good ? quota(r, steals + blocks, foePoss, 0.15, 0.3) : bern(r, 0.02)) { if (bern(r, 0.6)) steals++; else blocks++; }
      else if (bern(r, good ? 0.3 : 0.8)) foe += bern(r, 0.2) ? 3 : 2;
    }
    if (team && good && quota(r, overdrives, poss, 0.03, 0.07)) overdrives++;
    mine = !mine;
  }
  const won = my >= target;
  const stats: StatBag = team
    ? { foeScore: foe, assists, fgm, fga, threes, steals, blocks, overdrives, perfPasses: passes, perfMateFga: mateFga }
    : { foeScore: foe, fgm, fga, threes, steals, blocks, ankles, perfTimed: timed, perfGreens: greens };
  return { stats, run: { score: my, opponentScore: foe, won, duration: Math.round(sec) } };
}

type Sim = (r: Rng, good: boolean) => BotMatch;
const SIMS: Record<string, Sim> = {
  hoops1v1: (r, g) => hoopsGame(r, g, 11, false),
  hoops3v3: (r, g) => hoopsGame(r, g, 21, true),
  threePoint(r, g) {
    let pts = 0, streak = 0, best = 0;
    for (let rack = 0; rack < 5; rack++) for (let b = 0; b < 5; b++) {
      if (bern(r, g ? 0.76 : 0.15)) { pts += b === 4 ? 2 : 1; streak++; best = Math.max(best, streak); } else streak = 0;
    }
    const rival = int(r, 13, 17);
    return { stats: { points: pts, bestStreak: best, place: pts > rival ? 1 : 4, round: 1, rivalScore: rival }, run: { score: pts, opponentScore: rival, won: pts > rival, duration: 70 } };
  },
  dunkContest(r, g) {
    let makes = 0, misses = 0, chain = 0, best = 0, total = 0;
    for (let i = 0; i < 6; i++) { if (g ? quota(r, makes, i + 1, 0.75, 1) : bern(r, 0.25)) { makes++; chain++; best = Math.max(best, chain); total += int(r, g ? 7 : 3, g ? 10 : 5); } else { misses++; chain = 0; total += 1; } }
    const rival = int(r, 34, 44);
    return { stats: { rivalTotal: rival, rounds: 3, makes, misses, bestChain: best, night: 0, dunkOffs: 0 }, run: { score: total, opponentScore: rival, won: total > rival, duration: 180 } };
  },
  dunkduel(r, g) {
    const each = 3; let p1 = 0, p2 = 0;
    for (let i = 0; i < each; i++) { p1 += g ? int(r, 8, 10) : int(r, 1, 3); p2 += int(r, 5, 8); }
    return { stats: { p1, p2, p1Total: p1, p2Total: p2, dunksEach: each, dunkOffRounds: 0 }, run: { score: Math.max(p1, p2), opponentScore: p2, won: p1 > p2, duration: 150 } };
  },
  tennis: (r, g) => net(r, g, true),
  volleyball: (r, g) => net(r, g, false, 25),
  tiebreak: (r, g) => net(r, g, false, 7, 2),
  // grade-rig (2026-12-22): the round the mode plays is 5 holes, and the rig's good round (power and accuracy within 0.02) was 5 under:
  // a good model round is a birdie on about half the holes and the odd bogey (it was a bogey on a quarter and a birdie on 0.15)
  golf(r, g) {
    let over = 0, ups = 0;
    for (let h = 0; h < 5; h++) { if (g) over += bern(r, 0.5) ? -1 : bern(r, 0.15) ? 1 : 0; else { over += int(r, 2, 4); if (bern(r, 0.6)) ups++; } }
    return { stats: { holes: 5, overPar: over, pickUps: ups }, run: { score: Math.max(0, 900 - over * 60), won: over <= 0, duration: 400 } };
  },
  derby(r, g) {
    let pitches = 0, hr = 0, outs = 0, longest = 0;
    while (outs < 10 && pitches < 40) { pitches++; if (bern(r, g ? 0.55 : 0.06)) { hr++; longest = Math.max(longest, int(r, g ? 380 : 300, g ? 470 : 340)); } else if (bern(r, g ? 0.5 : 0.95)) outs++; }
    const rival = int(r, 6, 9);
    return { stats: { pitches, homers: hr, outs, longestFt: longest, rivalHomers: rival, beatRival: hr > rival ? 1 : 0 }, run: { score: hr * 100, opponentScore: rival, won: hr > rival, duration: 200 } };
  },
  baseball(r, g) {
    let hits = 0, outs = 0, k = 0, hr = 0, runs = 0, pitches = 0;
    while (outs < 9) { pitches += int(r, 2, 5); if (g ? quota(r, hits, hits + outs + 1, 0.38, 0.55) : bern(r, 0.06)) { hits++; if (bern(r, g ? 0.2 : 0.05)) hr++; if (bern(r, 0.5)) runs++; } else { outs++; if (bern(r, g ? 0.2 : 0.8)) k++; } }
    return { stats: { runs, hits, homers: hr, strikeouts: k, outs, pitches, innings: 3 }, run: { score: runs, won: runs >= 3, duration: 420 } };
  },
  soccer(r, g) {
    const kicks = 5; const goals = g ? int(r, 4, 5) : binom(r, kicks, 0.15); const them = g ? int(r, 0, 2) : binom(r, kicks, 0.85);
    const style = g ? int(r, 2, 4) : 0;
    return { stats: { goals, stylePts: style * 10, themGoals: them, sdRounds: 0, decidedBy: 3, shots: kicks, wallRuns: 0, banks: style, rainbows: 0, curlers: 0, overdrives: 0, parries: 0 }, run: { score: goals * 20, opponentScore: them, won: goals > them, duration: 150 } };
  },
  football(r, g) {
    // grade-b (2026-12-22): the shape FootballRushMode really posts — five drives on a 43-yard field, `yards` the last play's gain,
    // `yardsTotal` the session's
    let total = 0, evades = 0, trucks = 0, best = 0; const drives = 5;
    for (let d = 0; d < drives; d++) { const y = g ? int(r, 28, 43) : int(r, 0, 6); total += y; best = Math.max(best, y); evades += g ? int(r, 2, 4) : 0; trucks += g && bern(r, 0.5) ? 1 : 0; }
    return { stats: { yards: int(r, 0, 9), yardsTotal: total, evades, trucks, coinsCollected: 0, drives, medal: g ? 3 : 0, bestDriveYd: best, newBest: 0, prevBest: 0 }, run: { score: total * 10, won: g, duration: 200 } };
  },
  sprint(r, g) {
    const t = g ? between(r, 11.2, 12.2) : between(r, 16.5, 19); const st = g ? int(r, 0, 1) : int(r, 3, 6);
    return { stats: { timeS: Number(t.toFixed(2)), stumbles: st, topSpeed: g ? 10 : 6, reactionS: g ? between(r, 0.14, 0.2) : between(r, 0.5, 0.8), beatPacer: g ? 1 : 0 }, run: { score: Math.max(0, Math.round((20 - t) * 120) - st * 40), won: g, duration: 30 } };
  },
  freerun(r, g) {
    // grade-b: `tricks` is the banked POINTS, `tricksLanded` the count (FreeRunMode's real shape)
    const landed = g ? int(r, 7, 12) : int(r, 0, 1);
    return { stats: { timeSec: 60, tricks: landed * (g ? int(r, 300, 600) : 60), tricksLanded: landed, timeBonus: 0, routeBonus: 0, bestCombo: g ? int(r, 4, 7) : 1, tier: 'pro', bails: g ? int(r, 0, 1) : int(r, 4, 6), highLine: g ? 1 : 0, place: g ? 1 : 4, field: 4, driveBys: 0, parries: 0, grade: g ? 4 : 1 }, run: { score: g ? 3000 : 200, won: g, duration: 80 } };
  },
  bigAir(r, g) {
    return { stats: { points: g ? 80 : 5, bestGrade: g ? int(r, 2, 3) : 0, attempts: 3, judgeBest: g ? Number(between(r, 7, 9.5).toFixed(1)) : Number(between(r, 0.5, 2).toFixed(1)) }, run: { score: g ? 80 : 5, won: g, duration: 90 } };
  },
  skateboarding(r, g) {
    return { stats: { runSec: 90, coinsCollected: g ? int(r, 12, 20) : int(r, 0, 2), bestCombo: g ? int(r, 5, 8) : 1, tricksLanded: g ? int(r, 13, 20) : int(r, 0, 2), goalsHit: g ? int(r, 4, 5) : 0, goals: 5 }, run: { score: g ? 20000 : 300, won: g, duration: 90 } };
  },
  snowboarding(r, g) {
    const gates = 20; const hit = g ? int(r, 18, 20) : int(r, 3, 7);
    return { stats: { gatesHit: hit, gates, target: 15, timeBonus: 0, elapsed: g ? int(r, 50, 58) : int(r, 85, 100), par: 60, missed: gates - hit, tricksLanded: g ? int(r, 5, 8) : 0, bestCombo: g ? 3 : 1 }, run: { score: hit * 100, won: hit >= 15, duration: 70 } };
  },
  surfing(r, g) {
    return { stats: { bestFlow: g ? 80 : 5, barrels: g ? int(r, 1, 3) : 0, tricksLanded: g ? int(r, 9, 14) : int(r, 0, 1), bestCombo: g ? int(r, 4, 6) : 1, pumps: g ? int(r, 18, 30) : int(r, 0, 3), heat: 0, waves: 3, bestWave: 0 }, run: { score: g ? 5000 : 100, won: g, duration: 120 } };
  },
  velocityKart(r, g) {
    return { stats: { seconds: 120, gates: 30, place: g ? int(r, 1, 2) : int(r, 7, 8), field: 8, laps: 3, medal: g ? int(r, 2, 3) : 0, bestDrift: g ? int(r, 70, 95) : int(r, 0, 10), offRoad: g ? Number(between(r, 0, 2).toFixed(1)) : Number(between(r, 25, 40).toFixed(1)), clockPts: 0, placePts: 0, lapsRaced: 3, mirror: 0 }, run: { score: g ? 900 : 50, won: g, duration: 130 } };
  },
  aeroAces(r, g) {
    return { stats: { seconds: 150, place: g ? int(r, 1, 2) : int(r, 6, 8), field: 8, laps: 3, bananas: g ? 8 : 0, hits: g ? int(r, 0, 1) : int(r, 4, 7), stunts: g ? int(r, 5, 8) : 0, fired: g ? 10 : 0, balloons: g ? 4 : 0, bestChain: g ? 4 : 0, medalRank: g ? int(r, 2, 3) : 0 }, run: { score: g ? 800 : 30, won: g, duration: 160 } };
  },
  karateVersus: (r, g) => fight(r, g, 'karateVersus'),
  mixedcombat: (r, g) => fight(r, g, 'mixedcombat'),
  showdown: (r, g) => fight(r, g, 'showdown'),
  duel: (r, g) => fight(r, g, 'duel'),
  karateEndless(r, g) {
    const wave = g ? int(r, 8, 12) : int(r, 1, 2); const kos = g ? wave * int(r, 3, 4) : int(r, 0, 1);
    const landed = g ? int(r, 80, 120) : int(r, 2, 6), taken = g ? int(r, 20, 35) : int(r, 25, 40);
    return { stats: { wave, kos, bestFlow: g ? int(r, 20, 30) : 1, perfLanded: landed, perfTaken: taken }, run: { score: kos * 100 + wave * 50, won: false, duration: g ? 400 : 60 } };
  },
  carnival(r, g) {
    const events = 4; const won = g ? int(r, 3, 4) : int(r, 0, 1); const mine = g ? int(r, 300, 400) : int(r, 20, 60); const rival = int(r, 200, 260);
    return { stats: { rivalPoints: rival, events, players: 1, eventsWon: won, rivalEventsWon: events - won, champion: won > 2 ? 0 : 1, practice: 0 }, run: { score: mine, opponentScore: rival, won: mine > rival, duration: 300 } };
  },
  whoSceneIt(r, g) {
    const total = 10; const correct = binom(r, total, g ? 0.93 : 0.2);
    return { stats: { correct, total, bestStreak: g ? Math.max(5, correct - 3) : Math.min(1, correct), players: 1, p2score: 0, p2correct: 0, winner: -1, categories: g ? int(r, 3, 4) : 0, p2categories: 0, cpu: 0 }, run: { score: correct * 100, won: correct >= 6, duration: 200 } };
  },
  brainBrawl(r, g) {
    // grade-b (2026-12-22): the shape BrainBrawlMode really posts for a night against the CPU (`players: 1, cpu: 1`), played on the
    // solo rules: the tier climbs with the claims (soloTier), a right answer pays 100 × tier × (0.5 + 0.5 × the time left), a miss is a
    // strike, and the night ends at five claims or three strikes. The CPU (right half the time) takes a category it out-scores you on.
    let claims = 0, theirs = 0, strikes = 0, rounds = 0, score = 0, cpuScore = 0;
    while (claims < 5 && strikes < 3 && rounds < 15) {
      rounds++;
      const tier = claims <= 1 ? 1 : claims <= 3 ? 2 : 3;
      const cpuHeld = theirs > 0 && bern(r, theirs / (5 - claims));
      const pts = (g ? quota(r, rounds - 1 - strikes, rounds, 0.85, 0.95) : quota(r, rounds - 1 - strikes, rounds, 0.25, 0.45)) ? Math.round(100 * tier * (0.5 + 0.5 * (g ? between(r, 0.8, 0.92) : between(r, 0.45, 0.7)))) : 0;
      const cpuPts = bern(r, 0.5) ? Math.round(100 * tier * (0.5 + 0.5 * between(r, 0.3, 0.85))) : 0;
      score += pts; cpuScore += cpuPts;
      if (pts === 0) strikes++;
      if (pts > cpuPts) { claims++; if (cpuHeld) theirs--; } else if (cpuPts > pts && !cpuHeld) theirs++;
    }
    return { stats: { players: 1, p2score: cpuScore, claims, p2claims: theirs, rounds, best: Math.max(score, 400), cpu: 1, strikes }, run: { score, won: claims >= 4, duration: 30 * rounds } };
  },
  dance: (r, g) => rhythm(r, g, { perfect: 'perfect', good: ['great', 'good'], miss: 'miss' }),
  music: (r, g) => rhythm(r, g, { perfect: 'perfects', good: ['goods'], miss: 'misses' }),
};

// grade-rig (2026-12-22): the shape NetSportMode really posts — `streak` is the run standing at the end, the best run comes from the
// live tally (perfBestStreak) — first to `to` (tennis: 6 games; volleyball: 25 points; the tiebreak: 7 points, win by 2).
function net(r: Rng, good: boolean, cage: boolean, to = 6, by = 1): BotMatch {
  let mine = 0, theirs = 0, streak = 0, best = 0;
  while (!((mine >= to || theirs >= to) && Math.abs(mine - theirs) >= by)) { if (good ? quota(r, mine, mine + theirs + 1, 0.62, 0.9) : bern(r, 0.1)) { mine++; streak++; best = Math.max(best, streak); } else { theirs++; streak = 0; } }
  const skills = good ? int(r, 3, 6) : 0;
  return { stats: { streak, perfBestStreak: best, style: 0, theirs, ...(cage ? { wallRuns: Math.floor(skills / 2), smashes: Math.ceil(skills / 2), meteors: 0, liveSaves: 0, glassBounces: 0 } : {}) }, run: { score: mine, opponentScore: theirs, won: mine > theirs, duration: 240 } };
}

function fight(r: Rng, good: boolean, mode: string): BotMatch {
  let my = 0, foe = 0, rounds = 0, landed = 0, taken = 0, blocked = 0, parried = 0, specials = 0, dodges = 0, ringOuts = 0;
  while (my < 2 && foe < 2) {
    rounds++;
    const l = good ? int(r, 14, 22) : int(r, 0, 3), t = good ? int(r, 4, 9) : int(r, 14, 20);
    landed += l; taken += t; blocked += good ? int(r, 3, 6) : 0; parried += good ? int(r, 1, 3) : 0; specials += good ? int(r, 1, 2) : 0; dodges += good ? int(r, 1, 3) : 0;
    if (bern(r, good ? 0.85 : 0.05)) { my++; if (good && bern(r, 0.3)) ringOuts++; } else foe++;
  }
  const won = my > foe;
  const perf = { perfLanded: landed, perfTaken: taken, perfBlocked: blocked, perfParried: parried, perfSpecials: specials };
  const stats: StatBag = mode === 'showdown' ? { foeRounds: foe, drawnRounds: 0, ...perf }
    : mode === 'duel' ? { foeWins: foe, wins: my, drawnRounds: 0, ringOuts, guardImpacts: blocked, weapon: 'staff', ...perf }
    : mode === 'mixedcombat' ? { rounds, foeWins: foe, ringOutWins: ringOuts, ...perf }
    : { rounds, foeWins: foe, hpBonus: good ? 40 : 0, perfectDodges: dodges, routes: specials, ...perf };
  const score = mode === 'showdown' ? Math.max(0, my * 100 - foe * 40) : my * 100;
  return { stats, run: { score, won, duration: rounds * 60 } };
}

function rhythm(r: Rng, good: boolean, k: { perfect: string; good: string[]; miss: string }): BotMatch {
  const notes = 120; const miss = good ? int(r, 2, 8) : int(r, 60, 90); const perfect = good ? int(r, 70, 90) : int(r, 2, 8);
  const rest = notes - miss - perfect; const acc = good ? between(r, 92, 98) : between(r, 20, 40);
  const stats: StatBag = { accuracy: Math.round(acc), maxCombo: good ? int(r, 60, 100) : int(r, 3, 8), [k.perfect]: perfect, [k.miss]: miss };
  k.good.forEach((key, i) => { stats[key] = i === 0 ? Math.ceil(rest / k.good.length) : Math.floor(rest / k.good.length); });
  return { stats, run: { score: Math.round(acc * 100), won: good, duration: 150 } };
}

/** One seeded bot match of `mode` (a session key with a recipe), or null when the mode has no bot. */
export function botMatch(mode: string, profile: BotProfile, seed: number): BotMatch | null {
  const sim = SIMS[mode];
  return sim ? sim(seeded(seed), profile === 'good') : null;
}

export const BOT_MODES: readonly string[] = Object.keys(SIMS);
