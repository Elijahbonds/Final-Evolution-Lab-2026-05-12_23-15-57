// NEX-07 / finish-p10: THE RULES INTERPRETER of a Studio-made mode — Target Attack, first slice (docs/NEXUS-ROADMAP.md §2.6).
//
// It runs a `StudioModeDef` (modeDef.ts) as a round: the reticle's aim, the power meter's wave, the shot's flight time and its
// wobble, the targets (still, pop-up, sliding on a path), hits, misses, combos, the win line, and the rule graphs
// (modeRules.ts: add points, spawn a target, end the round, show a result line). It is the whole game logic of the mode with no
// drawing: a render layer (the generic StudioMode on aimSwingCore's PLACE furniture, not built yet) only shows what it says.
//
// FENCED, by construction (modeInterpreter.wiring.test.ts reads this file's import graph; modeFence.test.ts runs every fixture
// mode to its end with every network door stubbed and counts the knocks):
//   - it imports the mode format and the rules vocabulary and nothing else: no wallet, no session, no arena, no ladder, no PRQ,
//     no reward, no XP, no economy, no harness, no Babylon, no fetch;
//   - its result says `practice: true` and `rewards: 'none'`, and there is no field that could carry a payout: a Studio-made mode
//     is practice only (owner 2026-10-20, NEXUS). Nothing it does is posted anywhere — the caller gets a plain object.
//
// DETERMINISTIC: its only randomness is its own seeded stream (mulberry32), never Math.random; its only clock is the dt the
// caller hands to tick(). The same seed and the same inputs on the same ticks give the same result, bit for bit
// (modeInterpreter.test.ts runs a seeded scripted round twice and compares every number and the event log's digest).
//
// SAFETY VALVES: rule graphs are acyclic (modeRules.ts); a rule walk is depth-capped; rule actions are capped per second; rule
// events queue and are drained with a cap per tick (an "on score → add points" chain cannot spin); spawns and live targets are
// capped; a round that somehow never ends stops at MAX_RUN_SEC with reason 'stalled'.

import { PLACE_CORE, type ModeTarget, type StudioModeDef } from './modeDef';
import { RULE_LIMITS, RULE_SPECS, ruleGroupOf, type RuleKind, type RuleNode, type TargetKind } from './modeRules';

export const MODE_RUN_LIMITS = {
  /** rule actions in any one second of the round (scripts.ts's valve is 8: the same) */
  actionsPerSecond: 8,
  /** rule events drained in one tick */
  eventsPerTick: 64,
  /** targets a round's rules may spawn, and targets standing at once */
  spawns: 32,
  live: 24,
  /** result lines kept */
  lines: 32,
  /** the hard stop: no Target Attack round is longer than its 180 s clock, so this only ever catches a broken one */
  maxRunSec: 600,
  /** the longest tick honoured (a stalled tab's 2 s frame is not 2 s of play) */
  maxDt: 0.25,
} as const;

export type RunPhase = 'aim' | 'power' | 'flight' | 'done';
export type EndReason = 'shots' | 'time' | 'cleared' | 'rule' | 'empty' | 'stalled';

export interface LiveTarget {
  id: string;
  kind: TargetKind;
  at: [number, number];
  size: number;
  points: number;
  pop?: ModeTarget['pop'];
  path?: ModeTarget['path'];
  /** the clock when it appeared (a spawned target's pop and path run from here) */
  born: number;
  down: boolean;
}

export interface ResultLine { text: string; tone: string; at: number }

export interface RunSnapshot {
  clock: number;
  phase: RunPhase;
  score: number;
  hits: number;
  misses: number;
  combo: number;
  bestCombo: number;
  shotsTaken: number;
  /** -1 on a clock round */
  shotsLeft: number;
  /** -1 on a shots round */
  timeLeft: number;
  aim: [number, number];
  /** the meter's value now (0 while not swinging) */
  meter: number;
  targets: ReadonlyArray<Readonly<LiveTarget>>;
  lines: ReadonlyArray<ResultLine>;
}

/** The end of a round. Practice only: there is no field here that pays, posts or ranks anything. */
export interface RunResult {
  practice: true;
  rewards: 'none';
  modeId: string;
  seed: number;
  score: number;
  hits: number;
  misses: number;
  bestCombo: number;
  shots: number;
  elapsed: number;
  won: boolean;
  reason: EndReason;
  lines: ResultLine[];
  /** FNV-1a over the round's event log: two runs with the same digest took the same path, event by event */
  digest: string;
  log: string[];
}

export interface TargetAttackRun {
  snapshot(): RunSnapshot;
  /** Move the reticle (board metres; clamped inside the board). */
  aim(x: number, y: number): void;
  /** The one button: in 'aim' it starts the power meter; in 'power' it releases the shot at the meter's value. */
  press(): void;
  /** Advance the round by dt seconds of play. */
  tick(dt: number): void;
  readonly done: boolean;
  result(): RunResult | null;
}

// ── pure helpers (the bot and a render layer use the same ones) ──────────────────────────────────────────────────────

/** A seeded stream in [0, 1): mulberry32. */
export function seededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The power meter's wave after `t` seconds (aimSwingCore PowerMeter: 0 → 1 → 0). */
export function meterValue(t: number): number {
  return (Math.sin(t * PLACE_CORE.meterRate - Math.PI / 2) + 1) / 2;
}

/** The first time the wave reaches `p` on its way up. */
export function timeToPower(p: number): number {
  const c = Math.min(1, Math.max(0, p));
  return (Math.asin(2 * c - 1) + Math.PI / 2) / PLACE_CORE.meterRate;
}

/** Ball speed off the boot (PenaltyKick.kickSpeed) and so the flight's time to the board. */
export function shotSpeed(power: number): number { return PLACE_CORE.speedBase + Math.min(1, Math.max(0, power)) * PLACE_CORE.speedPerPower; }
export function flightSec(power: number, distance: number): number { return distance / shotSpeed(power); }

/**
 * Where a shot arrives on the board (the penalty's PLACE strike reduced to its arrival point): the aim, pushed sideways by the
 * strike's wobble ((1 − power) × 0.5, spread × 1.2 either way by one draw of the run's stream), and lifted past the over-the-bar
 * zone (up to 14° at full power, over the distance). `rand` is that one draw.
 */
export function arrivalPoint(aim: readonly [number, number], power: number, distance: number, rand: number): [number, number] {
  const p = Math.min(1, Math.max(0, power));
  const wobble = (1 - p) * PLACE_CORE.wobblePerMissingPower * ((rand - 0.5) * 2) * PLACE_CORE.wobbleSpread;
  const lift = p > PLACE_CORE.overFrom ? distance * Math.tan((((p - PLACE_CORE.overFrom) / (1 - PLACE_CORE.overFrom)) * PLACE_CORE.overLiftDeg * Math.PI) / 180) : 0;
  return [aim[0] + wobble, aim[1] + lift];
}

/** Is a target up at clock `t`? Still and path targets always; a pop target inside its window. */
export function targetUp(tg: Pick<LiveTarget, 'kind' | 'pop' | 'born'>, t: number): boolean {
  if (tg.kind !== 'pop' || !tg.pop) return true;
  const local = t - tg.born - tg.pop.offset;
  if (local < 0) return false;
  return local % tg.pop.cycle < tg.pop.up;
}

/** Where a target is at clock `t` (a path target slides there and back, one way in `seconds`). */
export function targetPos(tg: Pick<LiveTarget, 'kind' | 'at' | 'path' | 'born'>, t: number): [number, number] {
  if (tg.kind !== 'path' || !tg.path) return [tg.at[0], tg.at[1]];
  const span = tg.path.seconds;
  const ph = ((t - tg.born) % (2 * span) + 2 * span) % (2 * span) / span;
  const k = ph <= 1 ? ph : 2 - ph;
  return [tg.at[0] + (tg.path.to[0] - tg.at[0]) * k, tg.at[1] + (tg.path.to[1] - tg.at[1]) * k];
}

function fnv1a(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
}

// ── the run ──────────────────────────────────────────────────────────────────────────────────────────────────────────

type RuleEvent =
  | { type: 'roundStart' } | { type: 'hit'; kind: TargetKind } | { type: 'miss' } | { type: 'combo'; count: number }
  | { type: 'score'; prev: number; now: number } | { type: 'shotsLeft'; left: number } | { type: 'timer'; nodeId: string };

export function createTargetAttackRun(def: StudioModeDef, opts: { seed: number }): TargetAttackRun {
  const rng = seededRng(opts.seed);
  const P = def.params;
  const board = P.board;
  const shotsRound = P.round.kind === 'shots';
  const roundShots = P.round.kind === 'shots' ? P.round.shots : 0;
  const roundSeconds = P.round.kind === 'clock' ? P.round.seconds : 0;

  let clock = 0;
  let phase: RunPhase = 'aim';
  let score = 0, hits = 0, misses = 0, combo = 0, bestCombo = 0, shotsTaken = 0, spawns = 0;
  let aimAt: [number, number] = [0, Math.min(1.2, board.height)];
  let meterStart = 0;
  let flight: { arrives: number; point: [number, number]; power: number } | null = null;
  let endReason: EndReason | null = null;
  let forced: 'win' | 'lose' | null = null;
  const lines: ResultLine[] = [];
  const log: string[] = [];
  const targets: LiveTarget[] = def.targets.map((t) => ({ id: t.id, kind: t.kind, at: [t.at[0], t.at[1]], size: t.size, points: t.points, ...(t.pop ? { pop: { ...t.pop } } : {}), ...(t.path ? { path: { to: [t.path.to[0], t.path.to[1]], seconds: t.path.seconds } } : {}), born: 0, down: false }));

  // the rule graphs, flattened: node by id (graph-qualified), out edges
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

  const note = (s: string) => { log.push(`${clock}|${s}`); };
  const num = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
  const liveCount = () => targets.filter((t) => !t.down).length;
  const value = (key: unknown): number => {
    switch (key) {
      case 'score': return score;
      case 'hits': return hits;
      case 'misses': return misses;
      case 'combo': return combo;
      case 'shotsLeft': return shotsRound ? roundShots - shotsTaken : -1;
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
  const addScore = (pts: number, why: string) => {
    if (!pts) return;
    const prev = score;
    score += pts;
    note(`points ${pts} ${why} → ${score}`);
    queue.push({ type: 'score', prev, now: score });
  };
  const end = (reason: EndReason) => {
    if (endReason) return;
    endReason = reason;
    phase = 'done';
    flight = null;
    note(`end ${reason}`);
  };

  const act = (nd: RuleNode, key: string) => {
    while (budget.length && clock - budget[0] >= 1) budget.shift();
    if (budget.length >= MODE_RUN_LIMITS.actionsPerSecond) { note(`valve ${key}`); return; }
    budget.push(clock);
    const p = nd.params;
    switch (nd.kind) {
      case 'addPoints': addScore(Math.round(num(p.points)), `rule ${key}`); break;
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
        if (p.result === 'win' || p.result === 'lose') forced = p.result;
        end('rule');
        break;
      case 'showResult':
        if (lines.length < MODE_RUN_LIMITS.lines) { lines.push({ text: String(p.text), tone: String(p.tone), at: clock }); note(`line ${String(p.text)}`); }
        break;
      default: break;
    }
  };

  /** Walk from an event node: conditions gate, actions act. Depth-capped; each node once per walk. */
  const walk = (start: string) => {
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
          const pass = nd.kind === 'compare' ? compare(value(nd.params.value), nd.params.op, num(nd.params.to)) : nd.kind === 'chance' ? rng() < num(nd.params.p) : false;
          if (pass) step(next, depth + 1);
          continue;
        }
        if (grp === 'action') act(nd, next);
      }
    };
    step(start, 0);
  };

  const drain = () => {
    let n = 0;
    while (queue.length && n < MODE_RUN_LIMITS.eventsPerTick && !endReason) {
      const e = queue.shift()!;
      n++;
      switch (e.type) {
        case 'roundStart': for (const k of eventNodes('onRoundStart')) walk(k); break;
        case 'hit': for (const k of eventNodes('onHit')) { const want = nodes.get(k)!.params.kind; if (want === 'any' || want === e.kind) walk(k); } break;
        case 'miss': for (const k of eventNodes('onMiss')) walk(k); break;
        case 'combo': for (const k of eventNodes('onCombo')) if (num(nodes.get(k)!.params.count) === e.count) walk(k); break;
        case 'score':
          for (const k of eventNodes('onScore')) {
            const at = num(nodes.get(k)!.params.points);
            if (!scoreFired.has(k) && e.prev < at && e.now >= at) { scoreFired.add(k); walk(k); }
          }
          break;
        case 'shotsLeft':
          for (const k of eventNodes('onShotsLeft')) {
            if (!shotsFired.has(k) && num(nodes.get(k)!.params.count) === e.left) { shotsFired.add(k); walk(k); }
          }
          break;
        case 'timer': walk(e.nodeId); break;
      }
    }
    if (queue.length) { note(`queue capped ${queue.length}`); queue.length = 0; }
  };

  const resolve = (f: { point: [number, number]; power: number }) => {
    let best: LiveTarget | null = null; let bestD = Infinity;
    for (const tg of targets) {
      if (tg.down || !targetUp(tg, clock)) continue;
      const [x, y] = targetPos(tg, clock);
      const d = Math.hypot(f.point[0] - x, f.point[1] - y);
      if (d <= tg.size + PLACE_CORE.ballR && d < bestD) { best = tg; bestD = d; }
    }
    if (best) {
      best.down = true;
      hits++; combo++; bestCombo = Math.max(bestCombo, combo);
      note(`hit ${best.id} ${best.kind} d=${bestD}`);
      addScore(best.points, `target ${best.id}`);
      queue.push({ type: 'hit', kind: best.kind });
      queue.push({ type: 'combo', count: combo });
      if (P.combo.bonus > 0 && combo % P.combo.every === 0) addScore(P.combo.bonus, `combo ${combo}`);
    } else {
      misses++; combo = 0;
      note(`miss ${f.point[0]} ${f.point[1]}`);
      queue.push({ type: 'miss' });
    }
    if (shotsRound) queue.push({ type: 'shotsLeft', left: roundShots - shotsTaken });
    drain();
  };

  const checkEnd = () => {
    if (endReason) return;
    if (!shotsRound && clock >= roundSeconds) { end('time'); return; }
    // every target down and none can come: cleared (or, if there never was one, empty). A rule that can still spawn keeps the
    // round open: the shots or the clock end it then
    if (!flight && liveCount() === 0 && !(canSpawn && spawns < MODE_RUN_LIMITS.spawns)) { end(hits ? 'cleared' : 'empty'); return; }
    if (shotsRound && !flight && shotsTaken >= roundShots) { end('shots'); return; }
    if (clock >= MODE_RUN_LIMITS.maxRunSec) end('stalled');
  };

  // the round starts: its rules may spawn the first targets
  note(`start ${def.id} seed ${opts.seed}`);
  queue.push({ type: 'roundStart' });
  drain();
  checkEnd();

  const snapshot = (): RunSnapshot => ({
    clock, phase, score, hits, misses, combo, bestCombo, shotsTaken,
    shotsLeft: shotsRound ? roundShots - shotsTaken : -1,
    timeLeft: shotsRound ? -1 : Math.max(0, roundSeconds - clock),
    aim: [aimAt[0], aimAt[1]],
    meter: phase === 'power' ? meterValue(clock - meterStart) : 0,
    targets: targets.map((t) => ({ ...t })),
    lines: lines.slice(),
  });

  return {
    snapshot,
    aim(x, y) {
      if (endReason) return;
      const cx = Number.isFinite(x) ? x : 0, cy = Number.isFinite(y) ? y : 1.2;
      aimAt = [Math.min(board.halfW, Math.max(-board.halfW, cx)), Math.min(board.height, Math.max(0, cy))];
    },
    press() {
      if (endReason) return;
      if (phase === 'aim') { phase = 'power'; meterStart = clock; note('meter'); return; }
      if (phase !== 'power') return;
      const power = meterValue(clock - meterStart);
      const point = arrivalPoint(aimAt, power, P.distance, rng());
      shotsTaken++;
      flight = { arrives: clock + flightSec(power, P.distance), point, power };
      phase = 'flight';
      note(`shot ${shotsTaken} aim ${aimAt[0]} ${aimAt[1]} power ${power} → ${point[0]} ${point[1]}`);
    },
    tick(dt) {
      if (endReason) return;
      const step = Number.isFinite(dt) ? Math.min(MODE_RUN_LIMITS.maxDt, Math.max(0, dt)) : 0;
      clock += step;
      if (flight && clock >= flight.arrives) { const f = flight; flight = null; phase = 'aim'; resolve(f); }
      // timers (play time only)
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
    result() {
      if (!endReason) return null;
      const won = forced ? forced === 'win' : P.winLine > 0 ? score >= P.winLine : endReason === 'cleared';
      return {
        practice: true, rewards: 'none', modeId: def.id, seed: opts.seed,
        score, hits, misses, bestCombo, shots: shotsTaken, elapsed: clock, won, reason: endReason,
        lines: lines.slice(), digest: fnv1a(log.join('\n')), log: log.slice(),
      };
    },
  };
}

/** The label of a rule kind (for a render layer's console line). */
export const ruleLabel = (k: RuleKind): string => RULE_SPECS[k].label;
