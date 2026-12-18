// lane/made-mp (WORLD-LOCATIONS-SPEC §4e): A MADE GAME FOR SEVERAL SEATS — the host's interpreter for a multiplayer Target Attack.
//
// The same game as modeInterpreter.ts (it imports that file's pure helpers: the meter's wave, the flight, the wobble, where a target
// is and when it is up), on ONE board shared by up to six seats. Each seat has its own reticle, its own meter, its own shots and its
// own ball in the air; the targets, the clock, the rules and the seeded stream are the board's. The first ball to arrive takes a
// target. Scores are per seat, and per team when the def has teams.
//
// AUTHORITY IS ALWAYS THE HOST (§4e "authority: always the host"). This object IS the host: it decides every point, hit and end. A
// client never runs one; it sends its seat's input and draws what the host sends (lib/net/madeGame.ts, madeSync.ts).
//
// ONE SEAT IS THE SOLO GAME, EXACTLY. With one seat the event log, the random draws and so the digest are the single run's, bit for
// bit (modeMatch.test.ts plays every fixture both ways and compares digests). With more seats each log line names its seat.
//
// THE RULES, WITH SEATS (assumption:, flagged — the spec does not say): a rule fired by a seat's event (a hit, a miss, a combo, a
// score line, shots left) reads that seat's numbers and adds its points to that seat; a rule fired by the round itself (round start,
// a timer) reads the board's totals (score and hits summed, the most shots left) and adds its points to every seat in the game. A
// forced "end: win" makes the seat whose event fired the winner (the round's own: the leaders); "end: lose" takes that seat out of
// the win.
//
// Practice only, as the solo run: the result says `practice: true`, `rewards: 'none'`, and nothing is posted. Fenced like the
// interpreter (modeInterpreter.wiring.test.ts): it imports the format, the rules vocabulary and the interpreter, nothing else.

import { PLACE_CORE, modeSeats, type StudioModeDef } from './modeDef';
import { RULE_LIMITS, ruleGroupOf, type RuleKind, type RuleNode, type TargetKind } from './modeRules';
import { MODE_RUN_LIMITS, arrivalPoint, flightSec, meterValue, seededRng, targetPos, targetUp, type EndReason, type LiveTarget, type ResultLine } from './modeInterpreter';

export type SeatPhase = 'aim' | 'power' | 'flight' | 'out';

export interface SeatFlight { from: [number, number]; point: [number, number]; launched: number; arrives: number; power: number }

export interface SeatSnapshot {
  seat: number;
  /** team index, or null (no teams) */
  team: number | null;
  /** in the game (a seat that never joined, or left, is 'out') */
  in: boolean;
  phase: SeatPhase;
  aim: [number, number];
  meter: number;
  score: number;
  hits: number;
  misses: number;
  combo: number;
  bestCombo: number;
  shotsTaken: number;
  /** -1 on a clock round */
  shotsLeft: number;
  flight: SeatFlight | null;
}

export interface MatchSnapshot {
  clock: number;
  done: boolean;
  /** -1 on a shots round */
  timeLeft: number;
  seats: SeatSnapshot[];
  /** each team's total (empty: no teams) */
  teamScores: number[];
  targets: ReadonlyArray<Readonly<LiveTarget>>;
  lines: ReadonlyArray<ResultLine>;
}

export interface SeatStanding { seat: number; team: number | null; score: number; hits: number; misses: number; bestCombo: number; shots: number; played: boolean }

/** The end of a match. Practice only: there is no field here that pays, posts or ranks anything. */
export interface MatchResult {
  practice: true;
  rewards: 'none';
  modeId: string;
  seed: number;
  seats: number;
  standings: SeatStanding[];
  teamScores: number[];
  /** the winning seats (a tie names every seat in it; none when nobody reached the line) */
  winners: number[];
  /** the winning team, or null */
  winnerTeam: number | null;
  elapsed: number;
  reason: EndReason;
  lines: ResultLine[];
  digest: string;
  log: string[];
}

export interface MadeMatch {
  snapshot(): MatchSnapshot;
  aim(seat: number, x: number, y: number): void;
  press(seat: number): void;
  /** A free seat taken (before the start, or mid-round when the def allows late join). False when it cannot be. */
  join(seat: number): boolean;
  /** A seat leaves: it keeps its points and takes no more shots. */
  leave(seat: number): void;
  tick(dt: number): void;
  readonly done: boolean;
  readonly started: boolean;
  result(): MatchResult | null;
}

export interface MatchOpts {
  seed: number;
  /** the seats the board holds (capped to the def's players.max; at least 1) */
  seats?: number;
  /** how many seats are in from the start (seats 0 … active−1); default every seat */
  active?: number;
}

function fnv1a(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
}

type RuleEvent =
  | { type: 'roundStart' } | { type: 'hit'; kind: TargetKind; seat: number } | { type: 'miss'; seat: number } | { type: 'combo'; count: number; seat: number }
  | { type: 'score'; prev: number; now: number; seat: number } | { type: 'shotsLeft'; left: number; seat: number } | { type: 'timer'; nodeId: string };

interface Seat {
  in: boolean;
  phase: Exclude<SeatPhase, 'out'>;
  aim: [number, number];
  meterStart: number;
  flight: SeatFlight | null;
  score: number; hits: number; misses: number; combo: number; bestCombo: number; shotsTaken: number;
  played: boolean;
}

export function createMadeMatch(def: StudioModeDef, opts: MatchOpts): MadeMatch {
  const rng = seededRng(opts.seed);
  const P = def.params;
  const board = P.board;
  const seatsDef = modeSeats(def);
  const nSeats = Math.max(1, Math.min(seatsDef.max, Math.round(opts.seats ?? seatsDef.max)));
  const active = Math.max(0, Math.min(nSeats, Math.round(opts.active ?? nSeats)));
  const multi = nSeats > 1;
  const shotsRound = P.round.kind === 'shots';
  const roundShots = P.round.kind === 'shots' ? P.round.shots : 0;
  const roundSeconds = P.round.kind === 'clock' ? P.round.seconds : 0;
  const teamOf = (s: number): number | null => seatsDef.teamOf[s] ?? null;
  const nTeams = seatsDef.teams.length;

  let clock = 0;
  let spawns = 0;
  let endReason: EndReason | null = null;
  let forced: { result: 'win' | 'lose'; seat: number | null } | null = null;
  const lines: ResultLine[] = [];
  const log: string[] = [];
  const seats: Seat[] = Array.from({ length: nSeats }, (_, i) => ({
    in: i < active, phase: 'aim', aim: [0, Math.min(1.2, board.height)], meterStart: 0, flight: null,
    score: 0, hits: 0, misses: 0, combo: 0, bestCombo: 0, shotsTaken: 0, played: i < active,
  }));
  const targets: LiveTarget[] = def.targets.map((t) => ({ id: t.id, kind: t.kind, at: [t.at[0], t.at[1]], size: t.size, points: t.points, ...(t.pop ? { pop: { ...t.pop } } : {}), ...(t.path ? { path: { to: [t.path.to[0], t.path.to[1]], seconds: t.path.seconds } } : {}), born: 0, down: false }));

  const nodes = new Map<string, RuleNode>();
  const out = new Map<string, string[]>();
  def.rules.forEach((g, gi) => {
    for (const nd of g.nodes) nodes.set(`${gi}:${nd.id}`, nd);
    for (const e of g.edges) { const k = `${gi}:${e.from}`; const l = out.get(k) ?? []; l.push(`${gi}:${e.to}`); out.set(k, l); }
  });
  const eventNodes = (kind: RuleKind): string[] => [...nodes.entries()].filter(([, nd]) => nd.kind === kind).map(([k]) => k);
  const canSpawn = [...nodes.values()].some((nd) => nd.kind === 'spawnTarget');
  const scoreFired = new Set<string>();
  const shotsFired = new Set<string>();
  const timerAcc = new Map<string, number>();
  const timerDone = new Set<string>();
  const budget: number[] = [];
  const queue: RuleEvent[] = [];

  const tag = (seat: number | null) => (multi && seat !== null ? `s${seat} ` : '');
  const note = (s: string, seat: number | null = null) => { log.push(`${clock}|${tag(seat)}${s}`); };
  const num = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
  const liveCount = () => targets.filter((t) => !t.down).length;
  const inSeats = () => seats.map((s, i) => ({ s, i })).filter((x) => x.s.in);
  const shotsLeftOf = (s: Seat) => (shotsRound ? roundShots - s.shotsTaken : -1);
  const value = (key: unknown, seat: number | null): number => {
    const one = seat !== null ? seats[seat] : null;
    const all = seats.filter((s) => s.played);
    switch (key) {
      case 'score': return one ? one.score : all.reduce((a, s) => a + s.score, 0);
      case 'hits': return one ? one.hits : all.reduce((a, s) => a + s.hits, 0);
      case 'misses': return one ? one.misses : all.reduce((a, s) => a + s.misses, 0);
      case 'combo': return one ? one.combo : all.reduce((a, s) => Math.max(a, s.combo), 0);
      case 'shotsLeft': return !shotsRound ? -1 : one ? shotsLeftOf(one) : all.reduce((a, s) => Math.max(a, shotsLeftOf(s)), 0);
      case 'timeLeft': return shotsRound ? -1 : Math.max(0, roundSeconds - clock);
      case 'elapsed': return clock;
      case 'targetsLeft': return liveCount();
      default: return 0;
    }
  };
  const compare = (a: number, op: unknown, b: number): boolean => {
    switch (op) {
      case '>': return a > b;
      case '>=': return a >= b;
      case '==': return Math.abs(a - b) < 1e-9;
      case '<=': return a <= b;
      case '<': return a < b;
      default: return false;
    }
  };
  const addScore = (seat: number, pts: number, why: string) => {
    if (!pts) return;
    const s = seats[seat];
    const prev = s.score;
    s.score += pts;
    note(`points ${pts} ${why} → ${s.score}`, seat);
    queue.push({ type: 'score', prev, now: s.score, seat });
  };
  const end = (reason: EndReason) => {
    if (endReason) return;
    endReason = reason;
    for (const s of seats) s.flight = null;
    note(`end ${reason}`);
  };

  const act = (nd: RuleNode, key: string, seat: number | null) => {
    while (budget.length && clock - budget[0] >= 1) budget.shift();
    if (budget.length >= MODE_RUN_LIMITS.actionsPerSecond) { note(`valve ${key}`); return; }
    budget.push(clock);
    const p = nd.params;
    switch (nd.kind) {
      case 'addPoints': {
        const pts = Math.round(num(p.points));
        if (seat !== null) addScore(seat, pts, `rule ${key}`);
        else for (const { i } of inSeats()) addScore(i, pts, `rule ${key}`);
        break;
      }
      case 'spawnTarget': {
        if (spawns >= MODE_RUN_LIMITS.spawns || liveCount() >= MODE_RUN_LIMITS.live) { note(`spawn refused ${key}`); break; }
        spawns++;
        const kind = (p.kind === 'pop' || p.kind === 'path' ? p.kind : 'still') as TargetKind;
        const x = Math.min(board.halfW, Math.max(-board.halfW, num(p.x))), y = Math.min(board.height, Math.max(0.2, num(p.y, 1.2)));
        const sec = num(p.seconds, 3);
        const tg: LiveTarget = {
          id: `spawn${spawns}`, kind, at: [x, y], size: num(p.size, 0.5), points: Math.round(num(p.points, 10)), born: clock, down: false,
          ...(kind === 'pop' ? { pop: { up: sec, cycle: sec * 2, offset: 0 } } : {}),
          ...(kind === 'path' ? { path: { to: [Math.min(board.halfW, Math.max(-board.halfW, num(p.toX))), y], seconds: sec } } : {}),
        };
        targets.push(tg);
        note(`spawn ${tg.id} ${kind} ${x} ${y}`);
        break;
      }
      case 'endRound':
        if (p.result === 'win' || p.result === 'lose') forced = { result: p.result, seat };
        end('rule');
        break;
      case 'showResult':
        if (lines.length < MODE_RUN_LIMITS.lines) { lines.push({ text: String(p.text), tone: String(p.tone), at: clock }); note(`line ${String(p.text)}`); }
        break;
      default: break;
    }
  };

  const walk = (start: string, seat: number | null) => {
    const seen = new Set<string>();
    const step = (id: string, depth: number): void => {
      if (depth > RULE_LIMITS.depth || endReason) return;
      for (const next of out.get(id) ?? []) {
        if (seen.has(next)) continue;
        seen.add(next);
        const nd = nodes.get(next);
        if (!nd) continue;
        const grp = ruleGroupOf(nd.kind);
        if (grp === 'condition') {
          const pass = nd.kind === 'compare' ? compare(value(nd.params.value, seat), nd.params.op, num(nd.params.to)) : nd.kind === 'chance' ? rng() < num(nd.params.p) : false;
          if (pass) step(next, depth + 1);
          continue;
        }
        if (grp === 'action') act(nd, next, seat);
      }
    };
    step(start, 0);
  };

  const once = (k: string, seat: number) => (multi ? `${k}|${seat}` : k);
  const drain = () => {
    let n = 0;
    while (queue.length && n < MODE_RUN_LIMITS.eventsPerTick && !endReason) {
      const e = queue.shift()!;
      n++;
      switch (e.type) {
        case 'roundStart': for (const k of eventNodes('onRoundStart')) walk(k, null); break;
        case 'hit': for (const k of eventNodes('onHit')) { const want = nodes.get(k)!.params.kind; if (want === 'any' || want === e.kind) walk(k, e.seat); } break;
        case 'miss': for (const k of eventNodes('onMiss')) walk(k, e.seat); break;
        case 'combo': for (const k of eventNodes('onCombo')) if (num(nodes.get(k)!.params.count) === e.count) walk(k, e.seat); break;
        case 'score':
          for (const k of eventNodes('onScore')) {
            const at = num(nodes.get(k)!.params.points);
            if (!scoreFired.has(once(k, e.seat)) && e.prev < at && e.now >= at) { scoreFired.add(once(k, e.seat)); walk(k, e.seat); }
          }
          break;
        case 'shotsLeft':
          for (const k of eventNodes('onShotsLeft')) {
            if (!shotsFired.has(once(k, e.seat)) && num(nodes.get(k)!.params.count) === e.left) { shotsFired.add(once(k, e.seat)); walk(k, e.seat); }
          }
          break;
        case 'timer': walk(e.nodeId, null); break;
      }
    }
    if (queue.length) { note(`queue capped ${queue.length}`); queue.length = 0; }
  };

  const resolve = (seat: number, f: SeatFlight) => {
    const s = seats[seat];
    let best: LiveTarget | null = null; let bestD = Infinity;
    for (const tg of targets) {
      if (tg.down || !targetUp(tg, clock)) continue;
      const [x, y] = targetPos(tg, clock);
      const d = Math.hypot(f.point[0] - x, f.point[1] - y);
      if (d <= tg.size + PLACE_CORE.ballR && d < bestD) { best = tg; bestD = d; }
    }
    if (best) {
      best.down = true;
      s.hits++; s.combo++; s.bestCombo = Math.max(s.bestCombo, s.combo);
      note(`hit ${best.id} ${best.kind} d=${bestD}`, seat);
      addScore(seat, best.points, `target ${best.id}`);
      queue.push({ type: 'hit', kind: best.kind, seat });
      queue.push({ type: 'combo', count: s.combo, seat });
      if (P.combo.bonus > 0 && s.combo % P.combo.every === 0) addScore(seat, P.combo.bonus, `combo ${s.combo}`);
    } else {
      s.misses++; s.combo = 0;
      note(`miss ${f.point[0]} ${f.point[1]}`, seat);
      queue.push({ type: 'miss', seat });
    }
    if (shotsRound) queue.push({ type: 'shotsLeft', left: roundShots - s.shotsTaken, seat });
    drain();
  };

  const anyFlight = () => seats.some((s) => s.flight !== null);
  const checkEnd = () => {
    if (endReason) return;
    if (!shotsRound && clock >= roundSeconds) { end('time'); return; }
    const hits = seats.reduce((a, s) => a + s.hits, 0);
    if (!anyFlight() && liveCount() === 0 && !(canSpawn && spawns < MODE_RUN_LIMITS.spawns)) { end(hits ? 'cleared' : 'empty'); return; }
    // a shots round ends when every seat in the game has taken its shots (a seat that left is done); a board nobody has sat at yet
    // (a host's match before its seats join) waits
    if (shotsRound && !anyFlight() && seats.some((s) => s.played) && seats.every((s) => !s.in || s.shotsTaken >= roundShots)) { end('shots'); return; }
    if (clock >= MODE_RUN_LIMITS.maxRunSec) end('stalled');
  };

  note(`start ${def.id} seed ${opts.seed}${multi ? ` seats ${nSeats} in ${active}` : ''}`);
  queue.push({ type: 'roundStart' });
  drain();
  checkEnd();

  const seatSnap = (s: Seat, i: number): SeatSnapshot => ({
    seat: i, team: teamOf(i), in: s.in,
    phase: s.in || s.flight ? s.phase : 'out',
    aim: [s.aim[0], s.aim[1]],
    meter: s.phase === 'power' ? meterValue(clock - s.meterStart) : 0,
    score: s.score, hits: s.hits, misses: s.misses, combo: s.combo, bestCombo: s.bestCombo, shotsTaken: s.shotsTaken,
    shotsLeft: shotsLeftOf(s),
    flight: s.flight ? { from: [s.flight.from[0], s.flight.from[1]], point: [s.flight.point[0], s.flight.point[1]], launched: s.flight.launched, arrives: s.flight.arrives, power: s.flight.power } : null,
  });
  const teamScores = (): number[] => {
    const t = Array.from({ length: nTeams }, () => 0);
    seats.forEach((s, i) => { const k = teamOf(i); if (k !== null) t[k] += s.score; });
    return t;
  };
  const ok = (seat: number) => Number.isInteger(seat) && seat >= 0 && seat < nSeats;

  return {
    snapshot: (): MatchSnapshot => ({
      clock, done: endReason !== null,
      timeLeft: shotsRound ? -1 : Math.max(0, roundSeconds - clock),
      seats: seats.map(seatSnap),
      teamScores: teamScores(),
      targets: targets.map((t) => ({ ...t })),
      lines: lines.slice(),
    }),
    aim(seat, x, y) {
      if (endReason || !ok(seat) || !seats[seat].in) return;
      const cx = Number.isFinite(x) ? x : 0, cy = Number.isFinite(y) ? y : 1.2;
      seats[seat].aim = [Math.min(board.halfW, Math.max(-board.halfW, cx)), Math.min(board.height, Math.max(0, cy))];
    },
    press(seat) {
      if (endReason || !ok(seat)) return;
      const s = seats[seat];
      if (!s.in) return;
      if (shotsRound && s.shotsTaken >= roundShots) return;
      if (s.phase === 'aim') { s.phase = 'power'; s.meterStart = clock; note('meter', seat); return; }
      if (s.phase !== 'power') return;
      const power = meterValue(clock - s.meterStart);
      const point = arrivalPoint(s.aim, power, P.distance, rng());
      s.shotsTaken++;
      s.flight = { from: [s.aim[0], s.aim[1]], point, launched: clock, arrives: clock + flightSec(power, P.distance), power };
      s.phase = 'flight';
      note(`shot ${s.shotsTaken} aim ${s.aim[0]} ${s.aim[1]} power ${power} → ${point[0]} ${point[1]}`, seat);
    },
    join(seat) {
      if (endReason || !ok(seat) || seats[seat].in) return false;
      if (clock > 0 && !seatsDef.lateJoin) return false;
      seats[seat].in = true; seats[seat].played = true;
      note('join', seat);
      return true;
    },
    leave(seat) {
      if (endReason || !ok(seat) || !seats[seat].in) return;
      seats[seat].in = false;
      if (seats[seat].phase === 'power') seats[seat].phase = 'aim';
      note('leave', seat);
      checkEnd();
    },
    tick(dt) {
      if (endReason) return;
      const step = Number.isFinite(dt) ? Math.min(MODE_RUN_LIMITS.maxDt, Math.max(0, dt)) : 0;
      clock += step;
      // flights that land this tick, in seat order (the first to arrive takes a target; a tie goes to the lower seat)
      for (let i = 0; i < nSeats; i++) {
        const s = seats[i];
        if (s.flight && clock >= s.flight.arrives) { const f = s.flight; s.flight = null; s.phase = 'aim'; resolve(i, f); }
      }
      for (const k of eventNodes('onTimer')) {
        if (timerDone.has(k)) continue;
        const nd = nodes.get(k)!;
        const every = num(nd.params.seconds, 10);
        const acc = (timerAcc.get(k) ?? 0) + step;
        if (acc >= every) {
          timerAcc.set(k, nd.params.repeat === 'once' ? acc : acc - every);
          if (nd.params.repeat === 'once') timerDone.add(k);
          queue.push({ type: 'timer', nodeId: k });
        } else timerAcc.set(k, acc);
      }
      drain();
      checkEnd();
    },
    get done() { return endReason !== null; },
    get started() { return clock > 0; },
    result(): MatchResult | null {
      if (!endReason) return null;
      const ts = teamScores();
      const played = seats.map((s, i) => ({ s, i })).filter((x) => x.s.played);
      const lineOk = (v: number) => (P.winLine > 0 ? v >= P.winLine : endReason === 'cleared');
      let winners: number[] = [];
      let winnerTeam: number | null = null;
      if (forced) {
        if (forced.result === 'win') winners = forced.seat !== null ? [forced.seat] : leaders(played, nTeams ? ts : null, teamOf);
        else winners = forced.seat !== null ? leaders(played.filter((x) => x.i !== forced!.seat), nTeams ? ts : null, teamOf) : [];
      } else if (nTeams) {
        const top = Math.max(...ts);
        const best = ts.map((v, k) => ({ v, k })).filter((x) => x.v === top);
        if (lineOk(top)) { winners = played.filter((x) => best.some((b) => b.k === teamOf(x.i))).map((x) => x.i); if (best.length === 1) winnerTeam = best[0].k; }
      } else {
        const lead = leaders(played, null, teamOf);
        if (lead.length && lineOk(seats[lead[0]].score)) winners = lead;
      }
      if (forced && nTeams && winners.length) { const k = new Set(winners.map(teamOf)); if (k.size === 1) winnerTeam = [...k][0]; }
      return {
        practice: true, rewards: 'none', modeId: def.id, seed: opts.seed, seats: nSeats,
        standings: seats.map((s, i) => ({ seat: i, team: teamOf(i), score: s.score, hits: s.hits, misses: s.misses, bestCombo: s.bestCombo, shots: s.shotsTaken, played: s.played })),
        teamScores: ts, winners, winnerTeam, elapsed: clock, reason: endReason,
        lines: lines.slice(), digest: fnv1a(log.join('\n')), log: log.slice(),
      };
    },
  };
}

/** The top seats (by team total when `ts` is given), ties included. */
function leaders(list: Array<{ s: { score: number }; i: number }>, ts: number[] | null, teamOf: (s: number) => number | null): number[] {
  if (!list.length) return [];
  if (ts) {
    const top = Math.max(...list.map((x) => ts[teamOf(x.i) ?? 0] ?? 0));
    return list.filter((x) => (ts[teamOf(x.i) ?? 0] ?? 0) === top).map((x) => x.i);
  }
  const top = Math.max(...list.map((x) => x.s.score));
  return list.filter((x) => x.s.score === top).map((x) => x.i);
}

/** One seat's "won" in the solo sense, for a one-seat match (the parity test reads it against the single run's `won`). */
export function seatWon(r: MatchResult, seat: number): boolean { return r.winners.includes(seat); }
