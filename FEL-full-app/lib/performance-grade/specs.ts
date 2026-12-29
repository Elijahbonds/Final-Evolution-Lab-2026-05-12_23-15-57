/**
 * lib/performance-grade/specs.ts — WHAT EACH MODE IS GRADED ON (lane/perf-grade).
 *
 * One recipe per mode, keyed by the session key the mode's GameShell posts under (lib/game-data.ts MODE_INFO). Each part is scored 0..1
 * from the mode's OWN end stats (SessionResult.stats, the same numbers the proof line and the end card read) plus, for the few parts
 * the stats never carried, a tally the mode keeps for the grade only (live.ts: 1v1 release timing, 3v3 passes and teammate shots,
 * the fights' hits landed and taken). Nothing new is sent to the server.
 *
 *   team    (3v3)                    a TEAMMATE part (assists, passes, not taking every shot) + shooting, defence, shot choice, overdrives
 *   duel    (1v1, dunk duel)         efficiency, shot choice, defence, timing (consistency), the mode's own moves
 *   combat  (the fights)             rounds, hits landed against hits taken, guard and parries, the mode's specials
 *   race    (kart, aero, sprint)     lines and clean driving, finishing place, the mode's skill (drift, stunts, start)
 *   board   (skate, snow, surf, …)   lines (goals, gates), clean runs, tricks
 *   solo / party / creative          the mode's own make rate, streaks and result
 *
 * TUNED (new, flagged in the lane report): every ramp's two ends below are this lane's first calibration (bots.ts holds a good bot at B
 * or better and a passive one at D or worse in every mode). The owner's eye is the judge.
 *
 * Words (docs/CUE-STYLE.md, scripts/lang-guard-tests.ts, lib/arena-teen-copy.ts): labels are names (8 words at most); tips are "next
 * time" prompts (14 words at most), action first, never a verdict; the same words for every age. copy.test.ts screens them.
 */
import { clamp01, ramp } from './grade';
import type { ComponentScore, ModeGradeSpec, RunFacts, StatBag } from './types';

const num = (s: StatBag, k: string): number | null => { const v = s[k]; return typeof v === 'number' && Number.isFinite(v) ? v : null; };
const n0 = (s: StatBag, k: string): number => num(s, k) ?? 0;
const has = (s: StatBag, ...ks: string[]): boolean => ks.every((k) => num(s, k) !== null);
const part = (id: string, label: string, weight: number, value: number | null, saw: string, tip: string): ComponentScore =>
  ({ id, label, weight, value: value === null ? null : clamp01(value), saw, tip });
const mean = (xs: Array<number | null>): number | null => { const v = xs.filter((x): x is number => x !== null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;
/** A run was played: it lasted a few seconds or something was scored. */
const played = (run: RunFacts): boolean => run.duration >= 10 || run.score > 0 || (run.opponentScore ?? 0) > 0;
/** Share of the points: mine / (mine + theirs); 0.5 when nobody scored. */
const share = (mine: number, theirs: number): number => (mine + theirs > 0 ? mine / (mine + theirs) : 0.5);

// ── the tips (one per part; a prompt: action first, "next time", 14 words at most) ──────────────────────────────────────────────
export const TIPS = {
  shooting: 'Next time, wait for space before you shoot.',
  takeShot: 'Next time, attack the rim when the ball is yours.',
  scoreboard: 'Next time, make every trip down the court count.',
  shotChoice: 'Next time, drive for a closer look when your rival plays tight.',
  defence: 'Next time, stay between your rival and the rim, hands up.',
  timing: 'Next time, let go of the shot at the top of your jump.',
  moves: 'Next time, use a move to shake your rival before you shoot.',
  teammate: 'Next time, pass to the open teammate when the defence collapses.',
  teamDefence: 'Next time, help a teammate who gets beaten, then get back to yours.',
  overdrive: 'Next time, string assists and stops together to fill the overdrive.',
  rack: 'Next time, find one smooth rhythm and repeat it on every ball.',
  streak: 'Next time, slow down after a miss and reset your rhythm.',
  versus: 'Next time, push your best shots when the rival is ahead.',
  dunkMake: 'Next time, pick a dunk you can land, then add style.',
  dunkChain: 'Next time, follow a landed dunk with another clean one.',
  rally: 'Next time, aim for the middle of the court to keep rallies going.',
  points: 'Next time, move your rival side to side before going for the winner.',
  courtSkills: 'Next time, try a smash or a wall run when the ball sits up.',
  golfScore: 'Next time, take one extra look at the wind before each swing.',
  golfClean: 'Next time, lay up short of trouble instead of forcing the hero shot.',
  power: 'Next time, wait for a pitch in your zone and swing through it.',
  contact: 'Next time, track the ball out of the hand and meet it early.',
  eye: 'Next time, let the pitches outside the zone go by.',
  runs: 'Next time, put the ball in play with runners on base.',
  finishing: 'Next time, pick your corner before the run-up and commit.',
  keeping: 'Next time, read the hips of the kicker before you dive.',
  style: 'Next time, try a curler or a bank shot once you lead.',
  feint: 'Next time, flick the stick one way then the other before you kick.',   // grade-b: the classic shootout's own style
  yards: 'Next time, find the open lane before you hit top speed.',
  evasion: 'Next time, cut away from the closest tackler a step earlier.',
  trucks: 'Next time, lower your shoulder only when the lane is closed.',
  pace: 'Next time, keep a steady rhythm all the way through the line.',
  stumbles: 'Next time, match your taps to the beat instead of mashing.',
  start: 'Next time, wait for the gun, then push off the line.',
  lines: 'Next time, look ahead to the next gate and set your line early.',
  clean: 'Next time, land each trick before you start the next one.',
  tricks: 'Next time, add one more trick when you have big air.',
  combo: 'Next time, link tricks with a manual or a grind to keep the chain.',
  place: 'Next time, take the inside line through the tight corners.',
  drift: 'Next time, start the drift early and hold it through the bend.',
  offRoad: 'Next time, brake a little before the corner to stay on the track.',
  stunts: 'Next time, throw a stunt on the long straights.',
  flying: 'Next time, fly a little wider round the hazards to stay clean.',
  survival: 'Next time, keep moving so the crowd never surrounds you.',
  kos: 'Next time, finish one fighter before you turn to the next.',
  flow: 'Next time, keep the chain going with quick, light strikes.',
  rounds: 'Next time, open each round with a safe strike, then build.',
  hits: 'Next time, strike when your rival finishes a swing.',
  guard: 'Next time, block early, then answer with your fastest strike.',
  specials: 'Next time, save your special for an opening after a block.',
  ringOut: 'Next time, work your rival toward the edge before the big strike.',
  events: 'Next time, pick the events that suit your best skill first.',
  quiz: 'Next time, read every answer once before you choose.',
  quizStreak: 'Next time, take a breath after a miss, then go again.',
  claims: 'Next time, go for the categories you know best first.',
  beat: 'Next time, listen for the beat before the first move.',
  danceCombo: 'Next time, keep the moves small so you never lose the beat.',
  danceClean: 'Next time, watch the next move coming and get ready early.',
  // grade-c (2026-12-23): the music room and the plaza read their own words (they said the dance's "moves" and the slope's "gate")
  setBeat: 'Next time, listen to the kick drum before you tap the first lane.',
  setCombo: 'Next time, play one lane until it feels easy, then add another.',
  setClean: 'Next time, watch the lanes ahead and tap only on the notes.',
  plazaCoins: 'Next time, roll through the coins on your way to the next trick.',
  plazaGoals: 'Next time, pick one goal from the list and ride straight to it.',
} as const;

// ── the hoops parts (1v1 and 3v3 read the same box score) ──────────────────────────────────────────────────────────────────────
/** My own points from the box: 2 a make, 1 more for a three (the box has no free throws; a team's score includes the mates'). */
const boxPoints = (s: StatBag): number => 2 * n0(s, 'fgm') + n0(s, 'threes');
/** A rate read from few tries leans toward the middle of its ramp: (made + mid·STEADY_TRIES) / (tries + STEADY_TRIES). One make from one
 *  shot is not a 100 % shooter; twelve from twenty is a 60 % one. STEADY_TRIES (TUNED, new) is how many tries count as much as the guess. */
export const STEADY_TRIES = 4;
const steady = (made: number, tries: number, lo: number, hi: number): number => (made + ((lo + hi) / 2) * STEADY_TRIES) / (tries + STEADY_TRIES);
/** Shooting and shot choice also need shots: a player who takes two all game has not shown either, however both went. `fullAt` (TUNED,
 *  new: 5 in 1v1, 3 in 3v3 where passing is the job) is how many shots count in full; fewer scale the part down. */
function shooting(s: StatBag, w: number, fullAt: number): ComponentScore {
  const fgm = n0(s, 'fgm'), fga = n0(s, 'fga');
  return part('shooting', 'Shooting', w, fga > 0 ? ramp(steady(fgm, fga, 0.25, 0.55), 0.25, 0.55) * ramp(fga, 0, fullAt) : 0, `${fgm} of ${plural(fga, 'shot')}`, fga < fullAt ? TIPS.takeShot : TIPS.shooting);
}
function shotChoice(s: StatBag, w: number, fullAt: number): ComponentScore {
  const fga = n0(s, 'fga'), ppa = fga > 0 ? boxPoints(s) / fga : 0;
  return part('shotChoice', 'Shot choice', w, fga > 0 ? ramp(steady(boxPoints(s), fga, 0.6, 1.15), 0.6, 1.15) * ramp(fga, 0, fullAt) : 0, `${ppa.toFixed(1)} points a shot`, fga < fullAt ? TIPS.takeShot : TIPS.shotChoice);
}
function timing(s: StatBag, w: number): ComponentScore {
  if (!has(s, 'perfTimed')) return part('timing', 'Release timing', w, null, '', TIPS.timing);
  const timed = n0(s, 'perfTimed'), greens = n0(s, 'perfGreens');
  // consistency needs a run of releases: one on-time release from one is not a steady hand (the same rule as the shooting parts)
  return part('timing', 'Release timing', w, timed > 0 ? ramp(steady(greens, timed, 0.2, 0.7), 0.2, 0.7) * ramp(timed, 0, 4) : 0, `${greens} of ${plural(timed, 'release')} on time`, TIPS.timing);
}

/** The scoreboard: my share of the points (a 50-50 game reads 0.4; two to one and better reads full). A grade is about how you played,
 *  so it weighs less than the play itself, but a clear win is part of playing well. */
function scoreboard(mine: number, theirs: number, w: number): ComponentScore {
  return part('scoreboard', 'Scoreboard', w, ramp(share(mine, theirs), 0.4, 0.65), `${mine} to ${theirs}`, TIPS.scoreboard);
}

const hoops1v1: ModeGradeSpec = {
  family: 'duel',
  enough: (s, run) => has(s, 'fga') && played(run),
  components(s, run) {
    const foe = num(s, 'foeScore') ?? run.opponentScore ?? 0;
    // the game's own target where the mode tallies it (a rule card can change it), else the stock 11
    const target = Math.max(num(s, 'perfTarget') ?? 11, run.score, foe);
    const stops = n0(s, 'steals') + n0(s, 'blocks');
    const held = ramp(1 - foe / target, 0, 0.6);
    return [
      shooting(s, 30, 5),
      shotChoice(s, 20, 5),
      part('defence', 'Defence', 25, 0.6 * held + 0.4 * ramp(stops, 0, 4), `${plural(stops, 'stop')}, rival scored ${foe}`, TIPS.defence),
      timing(s, 15),
      part('moves', 'Moves', 10, ramp(n0(s, 'ankles'), 0, 2), plural(n0(s, 'ankles'), 'ankle breaker'), TIPS.moves),
      scoreboard(run.score, foe, 25),
    ];
  },
};

const hoops3v3: ModeGradeSpec = {
  family: 'team',
  enough: (s, run) => has(s, 'fga') && played(run),
  components(s, run) {
    const foe = run.opponentScore ?? 0;
    const target = Math.max(num(s, 'perfTarget') ?? 21, run.score, foe);
    const assists = n0(s, 'assists'), fga = n0(s, 'fga');
    const passes = num(s, 'perfPasses'), mateFga = num(s, 'perfMateFga');
    // unselfish play: my share of the team's shots (a third is an even share; taking 85 % of them is taking every shot)
    const myShare = mateFga !== null && fga + mateFga >= 4 ? fga / (fga + mateFga) : null;
    const teammate = passes === null
      ? ramp(assists, 0, 4)
      // holding the ball is not sharing it: the share only counts as far as the passes back it up
      : 0.4 * ramp(assists, 0, 4) + 0.3 * ramp(passes, 0, 8) + 0.3 * Math.min(ramp(passes, 0, 6), myShare === null ? ramp(assists, 0, 4) : ramp(myShare, 0.85, 0.45));
    const stops = n0(s, 'steals') + n0(s, 'blocks');
    return [
      part('teammate', 'Teammate', 30, teammate, passes === null ? plural(assists, 'assist') : `${plural(assists, 'assist')}, ${plural(passes, 'pass', 'passes')}`, TIPS.teammate),
      shooting(s, 25, 3),
      part('defence', 'Help defence', 20, 0.5 * ramp(stops, 0, 4) + 0.5 * ramp(1 - foe / target, 0, 0.5), `${plural(stops, 'stop')}, they scored ${foe}`, TIPS.teamDefence),
      shotChoice(s, 15, 3),
      part('overdrive', 'Overdrive', 10, ramp(n0(s, 'overdrives'), 0, 2), plural(n0(s, 'overdrives'), 'overdrive'), TIPS.overdrive),
      scoreboard(run.score, foe, 20),
    ];
  },
};

// ── solo shooting and dunks ───────────────────────────────────────────────────────────────────────────────────────────────────
const threePoint: ModeGradeSpec = {
  family: 'solo',
  enough: (s, run) => has(s, 'points') && played(run),
  components(s, run) {
    const pts = num(s, 'points') ?? run.score, rival = n0(s, 'rivalScore'), best = n0(s, 'bestStreak');
    return [
      part('rack', 'Shooting', 45, ramp(pts / 30, 0.25, 0.6), `${pts} points from 5 racks`, TIPS.rack),
      part('streak', 'Consistency', 25, ramp(best, 2, 7), `best run of ${best}`, TIPS.streak),
      part('versus', 'Head to head', 30, rival > 0 ? ramp(pts - rival, -8, 3) : null, `${pts} to the top rival's ${rival}`, TIPS.versus),
    ];
  },
};

const dunkContest: ModeGradeSpec = {
  family: 'solo',
  enough: (s, run) => has(s, 'makes', 'misses') && played(run),
  components(s, run) {
    const m = n0(s, 'makes'), x = n0(s, 'misses'), tot = m + x, rival = num(s, 'rivalTotal');
    return [
      part('dunkMake', 'Finishing', 40, tot > 0 ? ramp(m / tot, 0.35, 0.85) : 0, `${m} of ${plural(tot, 'dunk')} landed`, TIPS.dunkMake),
      part('dunkChain', 'Consistency', 25, ramp(n0(s, 'bestChain'), 1, 4), `best chain of ${n0(s, 'bestChain')}`, TIPS.dunkChain),
      part('versus', 'Head to head', 35, rival !== null && rival > 0 ? ramp(run.score / rival, 0.6, 1.15) : null, `${run.score} to ${rival ?? 0}`, TIPS.versus),
    ];
  },
};

const dunkduel: ModeGradeSpec = {
  family: 'duel',
  enough: (s, run) => has(s, 'p1', 'p2') && played(run),
  components(s) {
    const p1 = n0(s, 'p1'), p2 = n0(s, 'p2'), each = Math.max(1, n0(s, 'dunksEach'));
    return [
      part('versus', 'Head to head', 60, ramp(share(p1, p2), 0.35, 0.58), `${p1} to ${p2}`, TIPS.versus),
      part('dunkMake', 'Average dunk', 40, ramp(p1 / each, 3, 8), `${(p1 / each).toFixed(1)} a dunk`, TIPS.dunkMake),
    ];
  },
};

// ── net and court sports ─────────────────────────────────────────────────────────────────────────────────────────────────────
// grade-rig (2026-12-22): the net sports post `streak` as the run of points standing at the END (NetSportMode's heroStreak, 0 after a
// lost last point), not the best one; the mode now hands the grade its best run as the live tally's perfBestStreak. Without it (an
// older build, a test) the part reads the end streak and says so.
const netStreak = (s: StatBag, weight = 20): ComponentScore => {
  const best = num(s, 'perfBestStreak');
  const v = best ?? n0(s, 'streak');
  return part('streak', 'Consistency', weight, ramp(v, 1, 3), best !== null ? `best streak of ${v}` : `${plural(v, 'point')} in a row at the end`, TIPS.rally);
};
const netSport = (withCage: boolean): ModeGradeSpec => ({
  family: 'duel',
  enough: (s, run) => (has(s, 'theirs') || run.opponentScore !== undefined) && played(run),
  components(s, run) {
    const mine = run.score, theirs = num(s, 'theirs') ?? run.opponentScore ?? 0;
    const cage = withCage && has(s, 'wallRuns') ? n0(s, 'wallRuns') + n0(s, 'smashes') + n0(s, 'liveSaves') + n0(s, 'meteors') : null;
    // grade-rig (2026-12-22): tennis can also end on the rackets (the third broken racket ends the match on the spot) and that end
    // posts `rackets`, not `theirs`: the score is then only the player's games, so the part reads the result itself
    const racketEnd = !has(s, 'theirs') && has(s, 'rackets');
    return [
      racketEnd
        ? part('points', 'Points won', 55, run.won ? 1 : 0, run.won ? 'broke their last racket' : 'your last racket broke', TIPS.points)
        : part('points', 'Points won', 55, ramp(share(mine, theirs), 0.3, 0.6), `${mine} to ${theirs}`, TIPS.points),
      netStreak(s),
      part('courtSkills', 'Court skills', 25, cage === null ? null : ramp(cage, 0, 4), cage === null ? '' : plural(cage, 'skill shot'), TIPS.courtSkills),
    ];
  },
});

// grade-rig (2026-12-22): /play/tiebreak is the tennis court's tiebreak variant (NetSportMode, TennisTiebreakMode) and posts what the
// net sports post (the points as the score, `theirs`, `streak`), never myPts / aiPts / bestRally, so the played game had no grade at
// all. It reads that shape now: points 60 as before, the best run of points 40 in place of the rally length the mode does not keep.
// The old shape (the unrouted TiebreakMode) still reads as it did.
const tiebreak: ModeGradeSpec = {
  family: 'duel',
  enough: (s, run) => (has(s, 'myPts', 'aiPts') || has(s, 'theirs') || run.opponentScore !== undefined) && played(run),
  components(s, run) {
    if (has(s, 'myPts', 'aiPts')) {
      const me = n0(s, 'myPts'), ai = n0(s, 'aiPts'), rally = n0(s, 'bestRally');
      return [
        part('points', 'Points won', 60, ramp(share(me, ai), 0.3, 0.55), `${me} to ${ai}`, TIPS.points),
        part('rally', 'Rally length', 40, ramp(rally, 2, 8), `longest rally ${rally}`, TIPS.rally),
      ];
    }
    const me = run.score, ai = num(s, 'theirs') ?? run.opponentScore ?? 0;
    return [
      part('points', 'Points won', 60, ramp(share(me, ai), 0.3, 0.55), `${me} to ${ai}`, TIPS.points),
      netStreak(s, 40),
    ];
  },
};

// ── precision ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────
const golf: ModeGradeSpec = {
  family: 'solo',
  enough: (s, run) => has(s, 'holes', 'overPar') && played(run),
  components(s) {
    const holes = Math.max(1, n0(s, 'holes')), over = n0(s, 'overPar'), ups = n0(s, 'pickUps');
    // grade-rig (2026-12-22), TUNED ramp(over a hole, 2 -> 0) to (1.5 -> -0.4): on the rig a poor round (power off by 0.15-0.35,
    // accuracy off 0.12-0.25) still holed out 3 over on 5 holes and read B+ (82), one step under a 5-under round. Now a bogey every
    // other hole reads about B- and a birdie every other hole is full marks.
    return [
      part('golfScore', 'Scoring', 60, ramp(over / holes, 1.5, -0.4), `${over > 0 ? `${over} over` : over < 0 ? `${-over} under` : 'level'} par, ${plural(holes, 'hole')}`, TIPS.golfScore),   // grade-rig: read "-5 over 5 holes"
      part('golfClean', 'Clean holes', 40,   // grade-rig: was 'Course management', cut to "Course mana…" on the card
        ramp(ups / holes, 0.5, 0), plural(ups, 'pick-up'), TIPS.golfClean),
    ];
  },
};

const derby: ModeGradeSpec = {
  family: 'solo',
  enough: (s, run) => has(s, 'homers', 'pitches') && played(run),
  components(s) {
    const hr = n0(s, 'homers'), outs = n0(s, 'outs'), longest = n0(s, 'longestFt'), rival = num(s, 'rivalHomers');
    return [
      part('power', 'Power', 45, hr + outs > 0 ? ramp(hr / (hr + outs), 0.12, 0.45) : 0, `${plural(hr, 'home run')} before ${plural(outs, 'out')}`, TIPS.power),
      part('longest', 'Longest hit', 20, ramp(longest, 300, 430), `${longest} ft`, TIPS.contact),
      part('versus', 'Head to head', 35, rival === null ? null : ramp(hr - rival, -4, 1), `${hr} to ${rival ?? 0}`, TIPS.versus),
    ];
  },
};

const baseball: ModeGradeSpec = {
  family: 'solo',
  enough: (s, run) => has(s, 'hits', 'outs') && played(run),
  components(s) {
    const hits = n0(s, 'hits'), outs = n0(s, 'outs'), k = n0(s, 'strikeouts'), hr = n0(s, 'homers'), runs = n0(s, 'runs');
    return [
      part('contact', 'Contact', 45, hits + outs > 0 ? ramp(hits / (hits + outs), 0.15, 0.4) : 0, `${hits} hits, ${plural(outs, 'out')}`, TIPS.contact),
      part('power', 'Power', 10, ramp(hr, 0, 2), plural(hr, 'home run'), TIPS.power),
      part('eye', 'Plate discipline', 20, outs > 0 ? ramp(k / outs, 0.8, 0.2) : 1, plural(k, 'strikeout'), TIPS.eye),
      part('runs', 'Runs', 25, ramp(runs, 0, 3), plural(runs, 'run'), TIPS.runs),
    ];
  },
};

const soccer: ModeGradeSpec = {
  family: 'duel',
  enough: (s, run) => has(s, 'goals', 'themGoals') && played(run),
  components(s) {
    const goals = n0(s, 'goals'), them = n0(s, 'themGoals'), kicks = Math.max(5, (num(s, 'shots') ?? 5) - n0(s, 'overdrives'));   // grade-c (2026-12-23, a mis-read fixed): a loose ball hit again (an overdrive) is the SAME kick; counted as another, a parry you put in read as a miss
    // grade-b (2026-12-22, a mis-read fixed): a CLASSIC shootout (breakaway 0) can never earn a bank, rainbow, curler or wall run —
    // those are the breakaway's — so its style is its own: the feints that went in (precisionModes endStats `feints`, additive).
    const classic = has(s, 'breakaway') && n0(s, 'breakaway') === 0;
    const style = classic ? n0(s, 'feints') : has(s, 'banks') ? n0(s, 'banks') + n0(s, 'rainbows') + n0(s, 'curlers') + n0(s, 'wallRuns') : null;
    return [
      part('finishing', 'Finishing', 40, ramp(goals / kicks, 0.3, 0.75), `${goals} goals from ${plural(kicks, 'kick')}`, TIPS.finishing),
      part('keeping', 'Keeping', 30, ramp(1 - them / kicks, 0, 0.55), `they scored ${them}`, TIPS.keeping),
      part('style', 'Style', 30, style === null ? null : ramp(style, 0, 3), style === null ? '' : classic ? plural(style, 'feint') : plural(style, 'style shot'), classic ? TIPS.feint : TIPS.style),
    ];
  },
};

// ── field and track ───────────────────────────────────────────────────────────────────────────────────────────────────────────
const football: ModeGradeSpec = {
  family: 'solo',
  enough: (s, run) => has(s, 'yards') && played(run),
  components(s) {
    // grade-b (2026-12-22, a mis-read fixed): the mode posts `yards` as the LAST play's gain (reset on every tackle and drive: 9 on a
    // run whose best drive was 43), so the part reads the session's `yardsTotal` (FootballRushMode endStats, additive). And the field
    // is FIELD_LENGTH 40 m = 43 yards, so a touchdown every drive is 43 a drive: the ramp was (10 → 60) a drive, which a perfect run
    // could never fill (0.66); it is (5 → 40) now.
    const drives = Math.max(1, num(s, 'drives') ?? 1), yards = num(s, 'yardsTotal') ?? n0(s, 'yards'), ev = num(s, 'evades') ?? n0(s, 'evaded'), tr = n0(s, 'trucks');
    // grade-c (2026-12-23, a mis-read fixed): Evasion was full at 3 men beaten a drive, but a drive that scores on its first run meets ONE:
    // the front is three men and the two blockers see to the rest (20 clean drives on the rig: 20 touchdowns, 20 men beaten, no tackle,
    // and it read 0.33). Only being tackled over and over puts three in front of you. Full at 1 a drive now.
    return [
      part('yards', 'Yards', 40, ramp(yards / drives, 5, 40), `${yards} yards`, TIPS.yards),
      part('evasion', 'Evasion', 30, ramp(ev / drives, 0, 1), plural(ev, 'evade'), TIPS.evasion),
      part('trucks', 'Power runs', 15, ramp(tr, 0, 3), plural(tr, 'truck'), TIPS.trucks),
      part('medal', 'Medal', 15, has(s, 'medal') ? ramp(n0(s, 'medal'), 0, 3) : null, '', TIPS.yards),
    ];
  },
};

const sprint: ModeGradeSpec = {
  family: 'race',
  enough: (s, run) => has(s, 'timeS') && played(run),
  components(s, run) {
    const t = n0(s, 'timeS'), st = n0(s, 'stumbles'), react = num(s, 'reactionS');
    const finished = t > 0 && run.score > 0;
    return [
      part('pace', 'Time', 45, finished ? ramp(t, 17, 11.5) : 0, finished ? `${t.toFixed(2)} s` : 'did not finish', TIPS.pace),
      part('stumbles', 'Rhythm', 30, ramp(st, 3, 0), plural(st, 'stumble'), TIPS.stumbles),
      part('start', 'Start', 25, react === null ? null : ramp(react, 0.45, 0.15), react === null ? '' : `${react.toFixed(2)} s reaction`, TIPS.start),
    ];
  },
};

// ── board and free running ───────────────────────────────────────────────────────────────────────────────────────────────────
const freerun: ModeGradeSpec = {
  family: 'board',
  enough: (s, run) => has(s, 'tricks') && played(run),
  components(s) {
    const field = Math.max(1, n0(s, 'field')), place = num(s, 'place'), high = n0(s, 'highLine'), bails = n0(s, 'bails');
    const lines = place === null ? ramp(high, 0, 1) : 0.5 * ramp(high, 0, 1) + 0.5 * (field > 1 ? ramp(field - place, 0, field - 1) : 1);
    return [
      part('lines', 'Lines', 30, lines, `${high ? 'high line' : 'low line'}${place !== null ? `, place ${place} of ${field}` : ''}`, TIPS.lines),
      part('clean', 'Clean run', 30, ramp(bails, 4, 0), plural(bails, 'bail'), TIPS.clean),
      // grade-b (2026-12-22, a mis-read fixed): `tricks` is the banked trick POINTS (S.combo.banked: 9218 on one run), never a count,
      // so any run that banked anything read full. The count is `tricksLanded` (FreeRunMode bankCounted, additive); without it the
      // part reads the best chain alone.
      tricksPart(num(s, 'tricksLanded'), n0(s, 'bestCombo')),
    ];
  },
};

/** Free run's Tricks part: 60 % the tricks its banked chains landed (full at 8), 40 % the best chain (x1 → x5). */
function tricksPart(landed: number | null, best: number): ComponentScore {
  const chain = ramp(best, 1, 5);
  return part('tricks', 'Tricks', 40, landed === null ? chain : 0.6 * ramp(landed, 0, 8) + 0.4 * chain,
    `${landed === null ? '' : `${plural(landed, 'trick')}, `}best chain ${best}`, TIPS.tricks);
}

const bigAir: ModeGradeSpec = {
  family: 'board',
  enough: (s, run) => has(s, 'attempts') && played(run),
  components(s) {
    const best = n0(s, 'bestGrade'), judge = n0(s, 'judgeBest');
    return [
      part('clean', 'Landing', 50, ramp(best, 0, 3), ['a crash', 'a sketchy landing', 'a clean landing', 'a stuck landing'][Math.max(0, Math.min(3, Math.round(best)))] ?? '', TIPS.clean),
      part('tricks', 'Tricks', 50, ramp(judge, 2, 8), `best jump scored ${judge}`, TIPS.tricks),
    ];
  },
};

const skateboarding: ModeGradeSpec = {
  family: 'board',
  enough: (s, run) => has(s, 'tricksLanded') && played(run),
  components(s) {
    const goals = Math.max(1, n0(s, 'goals')), hit = n0(s, 'goalsHit');
    return [
      part('lines', 'Lines and goals', 30, has(s, 'goals') ? ramp(hit / goals, 0, 0.8) : null, `${hit} of ${plural(goals, 'goal')}`, TIPS.plazaGoals),
      part('tricks', 'Tricks', 40, ramp(n0(s, 'tricksLanded'), 2, 14), plural(n0(s, 'tricksLanded'), 'trick') + ' landed', TIPS.tricks),
      part('combo', 'Combos', 20, ramp(n0(s, 'bestCombo'), 1, 6), `best chain x${n0(s, 'bestCombo')}`, TIPS.combo),
      part('coins', 'Coins', 10, ramp(n0(s, 'coinsCollected'), 0, 15), plural(n0(s, 'coinsCollected'), 'coin'), TIPS.plazaCoins),
    ];
  },
};

const snowboarding: ModeGradeSpec = {
  family: 'board',
  enough: (s, run) => has(s, 'gatesHit', 'gates') && played(run),
  components(s) {
    const gates = Math.max(1, n0(s, 'gates')), hit = n0(s, 'gatesHit'), missed = n0(s, 'missed'), par = Math.max(1, n0(s, 'par'));
    return [
      part('lines', 'Lines', 40, ramp(hit / gates, 0.4, 0.95), `${hit} of ${plural(gates, 'gate')}`, TIPS.lines),
      part('clean', 'Clean run', 20, ramp(missed / gates, 0.5, 0), plural(missed, 'gate') + ' missed', TIPS.clean),
      part('tricks', 'Tricks', 25, ramp(n0(s, 'tricksLanded'), 0, 6), plural(n0(s, 'tricksLanded'), 'trick'), TIPS.tricks),
      part('pace', 'Pace', 15, n0(s, 'stalled') ? 0 : ramp(n0(s, 'elapsed') / par, 1.5, 0.9), `${n0(s, 'elapsed')} s, par ${par}`, TIPS.pace),
    ];
  },
};

const surfing: ModeGradeSpec = {
  family: 'board',
  enough: (s, run) => has(s, 'tricksLanded') && played(run),
  components(s) {
    return [
      part('tricks', 'Tricks', 40, ramp(n0(s, 'tricksLanded'), 0, 10), plural(n0(s, 'tricksLanded'), 'trick'), TIPS.tricks),
      part('lines', 'Barrels', 25, ramp(n0(s, 'barrels'), 0, 2), plural(n0(s, 'barrels'), 'barrel'), TIPS.lines),
      part('combo', 'Combos', 20, ramp(n0(s, 'bestCombo'), 1, 5), `best chain x${n0(s, 'bestCombo')}`, TIPS.combo),
      part('pace', 'Speed', 15, ramp(n0(s, 'pumps'), 0, 20), plural(n0(s, 'pumps'), 'pump'), TIPS.pace),
    ];
  },
};

// ── racing ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
const placeValue = (s: StatBag): number | null => {
  const place = num(s, 'place'), field = Math.max(1, n0(s, 'field'));
  return place === null ? null : field > 1 ? ramp(field - place, 0, field - 1) : 1;
};
const velocityKart: ModeGradeSpec = {
  family: 'race',
  enough: (s, run) => has(s, 'place', 'seconds') && played(run),
  components(s) {
    // grade-b (2026-12-22, a mis-read fixed): a kart that never left the grid was 0 s off the track, so it read full marks on the line.
    // A race that passed no gate drove no line: 0.
    const off = n0(s, 'offRoad'), parked = has(s, 'gates') && n0(s, 'gates') === 0;
    return [
      part('offRoad', 'Racing line', 35, parked ? 0 : ramp(off, 20, 0), parked ? 'never left the grid' : `${off} s off the track`, TIPS.offRoad),
      part('place', 'Finish', 35, placeValue(s), `place ${n0(s, 'place')} of ${Math.max(1, n0(s, 'field'))}`, TIPS.place),
      part('drift', 'Drifting', 15, ramp(n0(s, 'bestDrift'), 0, 80), `best drift ${n0(s, 'bestDrift')}`, TIPS.drift),
      part('medal', 'Medal', 15, has(s, 'medal') ? ramp(n0(s, 'medal'), 0, 3) : null, '', TIPS.place),
    ];
  },
};

const aeroAces: ModeGradeSpec = {
  family: 'race',
  enough: (s, run) => has(s, 'place', 'seconds') && played(run),
  components(s) {
    const hits = n0(s, 'hits');
    return [
      part('place', 'Finish', 35, placeValue(s), `place ${n0(s, 'place')} of ${Math.max(1, n0(s, 'field'))}`, TIPS.place),
      part('flying', 'Clean flying', 25, ramp(hits, 4, 0), plural(hits, 'hit') + ' taken', TIPS.flying),
      part('stunts', 'Stunts', 20, ramp(n0(s, 'stunts'), 0, 6), plural(n0(s, 'stunts'), 'stunt'), TIPS.stunts),
      part('medal', 'Medal', 20, has(s, 'medalRank') ? ramp(n0(s, 'medalRank'), 0, 3) : null, '', TIPS.place),
    ];
  },
};

// ── combat ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
/** Hits landed against hits taken: the fights' tally for the grade (live.ts perfLanded / perfTaken), null when the mode has none. */
function hitsPart(s: StatBag, w: number): ComponentScore {
  if (!has(s, 'perfLanded', 'perfTaken')) return part('hits', 'Hits landed', w, null, '', TIPS.hits);
  const l = n0(s, 'perfLanded'), t = n0(s, 'perfTaken');
  return part('hits', 'Hits landed', w, l + t > 0 ? ramp(l / (l + t), 0.3, 0.65) : 0, `${l} landed, ${t} taken`, TIPS.hits);
}
function guardPart(s: StatBag, w: number, extra: number): ComponentScore {
  const blocked = num(s, 'perfBlocked'), parried = num(s, 'perfParried');
  const v = blocked === null && parried === null ? (extra > 0 ? ramp(extra, 0, 4) : null) : ramp((blocked ?? 0) + 2 * (parried ?? 0) + extra, 0, 8);
  return part('guard', 'Guard and parries', w, v, blocked === null && parried === null ? plural(extra, 'dodge') : `${blocked ?? 0} blocked, ${parried ?? 0} parried`, TIPS.guard);
}
/** lane/fight-perf (TUNED, new, flagged): the specials, finishers and ultimates that CONNECTED (perfSpecials, combat/fightTally.ts), ramped
 *  0 → 3; null when the mode reported none (an older build, a bot without the key), so the other parts carry the grade as before. */
const supersPart = (s: StatBag, w: number): ComponentScore =>
  part('specials', 'Specials', w, has(s, 'perfSpecials') ? ramp(n0(s, 'perfSpecials'), 0, 3) : null, plural(n0(s, 'perfSpecials'), 'special'), TIPS.specials);
const roundsPart = (myWins: number, foeWins: number, w: number): ComponentScore =>
  part('rounds', 'Rounds', w, myWins + foeWins > 0 ? ramp(myWins / (myWins + foeWins), 0.2, 0.67) : 0, `${myWins} to ${foeWins} in rounds`, TIPS.rounds);

const karateVersus: ModeGradeSpec = {
  family: 'combat',
  enough: (s, run) => has(s, 'rounds', 'foeWins') && played(run),
  components(s, run) {
    const foe = n0(s, 'foeWins'), mine = Math.max(0, n0(s, 'rounds') - foe);
    return [
      roundsPart(run.won ? Math.max(mine, foe + 1) : Math.min(mine, Math.max(0, foe - 1)), foe, 35),
      hitsPart(s, 30),
      guardPart(s, 20, n0(s, 'perfectDodges')),
      part('specials', 'Specials', 15, has(s, 'perfSpecials') ? ramp(n0(s, 'perfSpecials'), 0, 3) : (has(s, 'routes') ? ramp(n0(s, 'routes'), 0, 3) : null), plural(num(s, 'perfSpecials') ?? n0(s, 'routes'), 'special'), TIPS.specials),
    ];
  },
};
const mixedcombat: ModeGradeSpec = {
  family: 'combat',
  enough: (s, run) => has(s, 'rounds', 'foeWins') && played(run),
  components(s, run) {
    const foe = n0(s, 'foeWins'), mine = Math.max(0, n0(s, 'rounds') - foe);
    return [
      roundsPart(run.won ? Math.max(mine, foe + 1) : Math.min(mine, Math.max(0, foe - 1)), foe, 35),
      hitsPart(s, 30),
      guardPart(s, 20, 0),
      part('ringOut', 'Ring control', 15, ramp(n0(s, 'ringOutWins'), 0, 2), plural(n0(s, 'ringOutWins'), 'ring-out'), TIPS.ringOut),
      supersPart(s, 10),   // lane/fight-perf
    ];
  },
};
const showdown: ModeGradeSpec = {
  family: 'combat',
  enough: (s, run) => has(s, 'foeRounds') && played(run),
  components(s, run) {
    const foe = n0(s, 'foeRounds'), mine = Math.max(0, Math.round((run.score + 40 * foe) / 100));
    return [roundsPart(mine, foe, 45), hitsPart(s, 35), guardPart(s, 20, 0), supersPart(s, 15)];   // lane/fight-perf: + the specials
  },
};
const duel: ModeGradeSpec = {
  family: 'combat',
  enough: (s, run) => has(s, 'foeWins', 'wins') && played(run),
  components(s) {
    return [
      roundsPart(n0(s, 'wins'), n0(s, 'foeWins'), 35),
      hitsPart(s, 30),
      guardPart(s, 20, n0(s, 'guardImpacts')),
      part('ringOut', 'Ring control', 15, ramp(n0(s, 'ringOuts'), 0, 2), plural(n0(s, 'ringOuts'), 'ring-out'), TIPS.ringOut),
      supersPart(s, 10),   // lane/fight-perf
    ];
  },
};
const karateEndless: ModeGradeSpec = {
  family: 'combat',
  enough: (s, run) => has(s, 'wave', 'kos') && played(run),
  components(s) {
    const wave = Math.max(1, n0(s, 'wave')), kos = n0(s, 'kos');
    return [
      part('survival', 'Survival', 40, ramp(wave, 1, 8), `wave ${wave}`, TIPS.survival),
      part('kos', 'Knockouts', 30, ramp(kos / wave, 0.5, 3), plural(kos, 'knockout'), TIPS.kos),
      part('flow', 'Flow', 30, has(s, 'perfLanded', 'perfTaken') ? hitsPart(s, 1).value : ramp(n0(s, 'bestFlow'), 0, 20), `best flow ${n0(s, 'bestFlow')}`, TIPS.flow),
      // lane/fight-perf (TUNED, new, flagged): the guard (blocks, and the perfect reads as the extra) and the specials; each null when
      // the run reported none, so a run without the live tally grades exactly as before
      has(s, 'perfBlocked') ? guardPart(s, 15, n0(s, 'perfReads')) : part('guard', 'Guard and parries', 15, null, '', TIPS.guard),
      supersPart(s, 15),
    ];
  },
};

// ── party and creative ────────────────────────────────────────────────────────────────────────────────────────────────────────
const carnival: ModeGradeSpec = {
  family: 'party',
  enough: (s, run) => has(s, 'events', 'eventsWon') && !n0(s, 'practice') && played(run),
  components(s, run) {
    const ev = Math.max(1, n0(s, 'events')), won = n0(s, 'eventsWon'), rival = n0(s, 'rivalPoints');
    return [
      part('events', 'Events won', 50, ramp(won / ev, 0.2, 0.7), `${won} of ${plural(ev, 'event')}`, TIPS.events),
      part('points', 'Points', 50, ramp(share(run.score, rival), 0.35, 0.6), `${run.score} to ${rival}`, TIPS.versus),
    ];
  },
};
const whoSceneIt: ModeGradeSpec = {
  family: 'party',
  enough: (s, run) => has(s, 'correct', 'total') && n0(s, 'total') > 0 && played(run),
  components(s) {
    const c = n0(s, 'correct'), t = Math.max(1, n0(s, 'total'));
    return [
      part('quiz', 'Right answers', 55, ramp(c / t, 0.3, 0.85), `${c} of ${t} right`, TIPS.quiz),
      part('quizStreak', 'Streak', 25, ramp(n0(s, 'bestStreak'), 1, 5), `best streak ${n0(s, 'bestStreak')}`, TIPS.quizStreak),
      part('claims', 'Categories', 20, ramp(n0(s, 'categories'), 0, 3), plural(n0(s, 'categories'), 'category', 'categories'), TIPS.claims),
    ];
  },
};
/** grade-b: a perfect solo Brain Brawl night's points — five claims answered at once, at tiers 1, 1, 2, 2, 3 (100 × tier each). */
export const BB_SOLO_PERFECT = 900;
const brainBrawl: ModeGradeSpec = {
  family: 'party',
  enough: (s, run) => has(s, 'rounds') && !n0(s, 'review') && played(run),
  // grade-b (2026-12-22, mis-reads fixed; weights unchanged):
  //  * the solo score was read against 2000, a night no one can reach: a solo (or CPU) night is at most five claims, and the questions
  //    pay 100 × the tier at most (BrainBrawlCore challengeScore), the tier climbing with the claims (soloTier 1, 1, 2, 2, 3), so a
  //    perfect night is 900 (BB_SOLO_PERFECT) — the rig's 90 %-right night, 847, read 0.42;
  //  * a night against the CPU posts `players: 1, cpu: 1`: it is played on the solo rules (five claims, three strikes), and the CPU
  //    can take a category from the player. It reads as solo, and the claims say whose they are ("5 to 0");
  //  * `best` is the device's best solo SCORE (S.best), never a run of right answers: a duel read it as a streak (any best of 5 points or
  //    more was full). A duel posts no answer tally, so its Steady answers part is left out (null: the grade weighs the other two).
  //  * the label "Categories claimed" was cut on the phone's card (grade-rig): "Categories".
  components(s, run) {
    const claims = n0(s, 'claims'), theirs = n0(s, 'p2claims'), strikes = n0(s, 'strikes'), solo = n0(s, 'players') <= 1, cpu = solo && n0(s, 'cpu') > 0;
    return [
      part('claims', 'Categories', 50, solo ? ramp(claims, 0, 4) : ramp(share(claims, theirs), 0.3, 0.6), solo && !cpu ? plural(claims, 'claim') : `${claims} to ${theirs}`, TIPS.claims),
      part('quiz', 'Score', 30, solo ? ramp(run.score, 0, BB_SOLO_PERFECT) : ramp(share(run.score, n0(s, 'p2score')), 0.35, 0.6), `${run.score} points`, TIPS.quiz),
      part('quizStreak', 'Steady answers', 20, solo ? ramp(strikes, 3, 0) : null, solo ? plural(strikes, 'strike') : '', TIPS.quizStreak),
    ];
  },
};
/** grade-c (2026-12-23, a mis-read fixed): a set in the music room runs as long as the player likes, so a streak read as a share of ALL
 *  its notes marked the same player down for playing longer (three sets at 94-96 % read A 92, B 78 and B- 72 by where the misses fell).
 *  The streak is read against this many notes at most (TUNED, new: 60 in a row is full); a shorter set reads as it did. */
export const MUSIC_STREAK_NOTES = 100;
function rhythm(accKey: string, perfectKey: string, goodKeys: string[], missKey: string, tips: { beat: string; combo: string; clean: string } = { beat: TIPS.beat, combo: TIPS.danceCombo, clean: TIPS.danceClean }, streakNotes = Infinity): ModeGradeSpec {
  return {
    family: 'creative',
    enough: (s, run) => has(s, accKey) && !n0(s, 'freeDance') && played(run),
    components(s) {
      let acc = n0(s, accKey); if (acc <= 1) acc *= 100;
      const notes = n0(s, perfectKey) + goodKeys.reduce((a, k) => a + n0(s, k), 0) + n0(s, missKey);
      const miss = n0(s, missKey), combo = n0(s, 'maxCombo');
      return [
        part('beat', 'Timing', 40, ramp(acc, 50, 92), `${Math.round(acc)}% accuracy`, tips.beat),
        part('danceCombo', 'Consistency', 30, notes > 0 ? ramp(combo / Math.min(notes, streakNotes), 0.1, 0.6) : 0, `best combo ${combo}`, tips.combo),
        part('danceClean', 'Clean run', 30, notes > 0 ? ramp(miss / notes, 0.4, 0.05) : 0, plural(miss, 'miss', 'misses'), tips.clean),
      ];
    },
  };
}

/**
 * Every graded mode, keyed by its session key (MODE_INFO). A mode missing here has no grade: the parked or non-game rows
 * (training, storyMode, mirror, marketplace, kitchens, irl, acting) and the places (Venice, the city, the Sanctuary). See
 * NOT_GRADED for why.
 */
export const MODE_SPECS: Readonly<Record<string, ModeGradeSpec>> = {
  hoops1v1, hoops3v3, threePoint, dunkContest, dunkduel,
  tennis: netSport(true), volleyball: netSport(false), tiebreak,
  golf, derby, baseball, soccer,
  football, sprint,
  freerun, bigAir, skateboarding, snowboarding, surfing,
  velocityKart, aeroAces,
  karateVersus, mixedcombat, showdown, duel, karateEndless,
  carnival, whoSceneIt, brainBrawl,
  dance: rhythm('accuracy', 'perfect', ['great', 'good'], 'miss'),
  music: rhythm('accuracy', 'perfects', ['goods'], 'misses', { beat: TIPS.setBeat, combo: TIPS.setCombo, clean: TIPS.setClean }, MUSIC_STREAK_NOTES),
};

/** The rows with no grade, and why (the lane report's list). */
export const NOT_GRADED: Readonly<Record<string, string>> = {
  storyMode: 'the story has its own chapter results; Open Run fights end inside the story, not on a mode end card',
  training: 'parked (unlisted)',
  mirror: 'a movement screen with its own coached results (docs/CUE-STYLE.md), not a game',
  irl: 'real-world sensor play with no rival or score events to read',
  acting: 'judged scenes with no event counts in its end stats',
  marketplace: 'a page, not a mode',
  kitchens: 'a page, not a mode',
  arenaHoops: 'the Physics Arena shows its own card per game (app/play/arena/stage.tsx), not the mode end card; its card carries no box score yet',
  arenaThrees: 'as arenaHoops (the Physics Arena 3v3)',
  arenaThreePoint: 'as arenaHoops (the Physics Arena three-point contest)',
  arenaSoccer: 'as arenaHoops (the Physics Arena soccer)',
  madeGames: 'player-made games have authored rules and no shared stats to read; their grade is a later call',
};
