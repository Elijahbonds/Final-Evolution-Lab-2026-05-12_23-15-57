// NEX-07 / finish-p10: THE DATA-DRIVEN MODE FORMAT, first slice (docs/NEXUS-ROADMAP.md §2.6, docs/NEXUS-STUDIO.md §14.7).
//
// A `StudioModeDef` is a whole mode as DATA in the Studio project: an archetype, its parameters, the targets, and rule graphs
// in the rules vocabulary (modeRules.ts). Typed, versioned, sanitised on every import like the rest of the document.
//
// ONE ARCHETYPE FIRST: Target Attack. assumption: (flagged; NEX-07's recommendation, owner Q9 has not confirmed it) the first
// archetype is Target Attack — aim and power at targets on the PLACE precision core that golf and the penalty use, for a
// number of shots or a clock. The owner can change it.
//
// PRACTICE ONLY (owner 2026-10-20, NEXUS: "user-made modes = practice only, no rewards"). A Studio mode has no XP, no currency,
// no score submission and no reward — not as a setting that is off, but as nothing in the format or its interpreter that could
// carry one (modeInterpreter.wiring.test.ts reads the import graph; modeFence.test.ts runs every fixture mode to its end with the
// network stubbed and counts zero requests).
//
// THE TUNED NUMBERS ARE COPIED, NOT INVENTED (roadmap §2.6: "defaults copied from golf and penalty's tuned numbers"): the power
// meter's wave, the strike's wobble, the speed off the boot, the over-the-bar zone, the ball and the goal mouth are the
// penalty's (lib/babylon/core/PenaltyKick.ts, lib/babylon/modes/aimSwingCore.ts, precisionModes.ts). They are copied because
// those files import Babylon and this one must stay pure; modeDef.test.ts reads their source and fails if they drift.
// The ranges each parameter is clamped to are this lane's (assumption:, flagged), not tuned numbers.
//
// Pure and self-contained apart from the rules vocabulary: no Babylon, no DOM, no fetch.

import { RULE_LIMITS, TARGET_KINDS, clampRuleNum, ruleText, sanitizeRuleGraph, type RuleGraph, type TargetKind } from './modeRules';

export const MODE_DEF_KIND = 'nexus-studio-mode' as const;
export const MODE_DEF_VERSION = 1 as const;
export const ARCHETYPES = ['targetAttack'] as const;
export type Archetype = (typeof ARCHETYPES)[number];

/** Copied tuned numbers (see the header). modeDef.test.ts holds each to its source. */
export const PLACE_CORE = {
  /** aimSwingCore POWER_METER_RATE: the meter wave's angular speed (rad/s), 0 → 1 → 0 in ~1.85 s */
  meterRate: 3.4,
  /** precisionModes (classic pens): wobble = (1 − power) × 0.5, and PenaltyKick.launchKick spreads it × 1.2 either way */
  wobblePerMissingPower: 0.5,
  wobbleSpread: 1.2,
  /** PenaltyKick.kickSpeed: 17 + power × 13 m/s */
  speedBase: 17, speedPerPower: 13,
  /** PenaltyKick.OVER_BAR_FROM: past it the strike lifts, up to 14° at full power */
  overFrom: 0.88, overLiftDeg: 14,
  /** PenaltyKick.BALL_R */
  ballR: 0.11,
  /** PenaltyKick.GOAL: the board the targets hang on defaults to the goal mouth, 11 m out */
  boardHalfW: 3.66, boardHeight: 2.44, distance: 11,
} as const;

export interface ModeTarget {
  id: string;
  kind: TargetKind;
  /** on the board: x across (0 = centre), y up from the ground (metres) */
  at: [number, number];
  /** radius (metres) */
  size: number;
  points: number;
  /** pop: up for `up` s of every `cycle` s, starting `offset` s in */
  pop?: { up: number; cycle: number; offset: number };
  /** path: slides from `at` to `to` and back, one way in `seconds` */
  path?: { to: [number, number]; seconds: number };
}

export type ModeRound = { kind: 'shots'; shots: number } | { kind: 'clock'; seconds: number };

export interface TargetAttackParams {
  round: ModeRound;
  /** every `every` hits in a row adds `bonus` points (bonus 0 = no combo) */
  combo: { every: number; bonus: number };
  /** points to win; 0 = no line (then clearing every target wins) */
  winLine: number;
  /** metres from the spot to the board */
  distance: number;
  board: { halfW: number; height: number };
}

export interface StudioModeDef {
  kind: typeof MODE_DEF_KIND;
  version: typeof MODE_DEF_VERSION;
  id: string;
  name: string;
  archetype: Archetype;
  /** the project venue it plays in (absent = the active venue) */
  venueId?: string;
  params: TargetAttackParams;
  targets: ModeTarget[];
  rules: RuleGraph[];
  // ── lane/made-mp (WORLD-LOCATIONS-SPEC §4e, "the made-game format declares its players"). ALL OPTIONAL AND ADDITIVE: a def
  // without them is a one-player mode exactly as before, and the sanitiser writes none of them back unless the input had it, so
  // every existing def and saved project round-trips byte for byte (modeDef.players.test.ts). `modeSeats` reads the effective values.
  /** How many can play: 1–6 (netd's room of six). Absent = one. */
  players?: ModePlayers;
  /** None (absent), or 2–3 teams, each with a size and a colour; the sizes add up to at most `players.max` (and then are the seats). */
  teams?: ModeTeam[];
  /** Where each seat stands, relative to the spot: [x across, z back] metres. One per seat; a seat without one stands on the spot. */
  spawns?: Array<[number, number]>;
  /** What the host sends: a closed list (SYNC_KEYS). Nothing else crosses the wire. Absent = all four. */
  sync?: SyncKey[];
  /** Always the host: the host's interpreter decides every point, hit and end. Not a choice; written back only when given. */
  authority?: 'host';
  /** May someone take a free seat mid-round? Absent = no. */
  lateJoin?: boolean;
  /** How many may watch (receive-only seats). Absent = none. Players and watchers together fit netd's room of six. */
  spectators?: number;
}

/** lane/made-mp (§4e): what the host may send, a closed list. `players` the seats' reticles, meters and shots; `objects` the
 *  targets and the balls in flight; `score` the points, hits and combos (and the result); `timer` the clock and shots left. */
export const SYNC_KEYS = ['players', 'objects', 'score', 'timer'] as const;
export type SyncKey = (typeof SYNC_KEYS)[number];
export interface ModePlayers { min: number; max: number }
export interface ModeTeam { size: number; color: string }

/** lane/made-mp (§4e) clamps. assumption: (flagged) the spec's first cut — 1–6 seats (netd's MAX_PLAYERS), 2–3 teams, a spawn
 *  inside the board's width and 3 m either side of the spot, watchers so that players + watchers ≤ 6 (netd counts both in a room). */
export const PLAYER_LIMITS = {
  players: [1, 6] as const,
  /** the party room's same-room cap: the pads it serves today (threepoint / dunk: maxPlayers 4) */
  sameRoom: 4,
  teams: [2, 3] as const,
  spawnZ: [-3, 3] as const,
  /** netd's room of six (server/netd/src/room.ts MAX_PLAYERS): players and watchers together */
  room: 6,
} as const;
/** Team colours when a def gives none (or a bad one): the seat colours a made game draws in. */
export const TEAM_COLORS = ['#22d3ee', '#f97316', '#a3e635'] as const;

/** The ranges (assumption: this lane's, flagged — not tuned numbers). */
export const MODE_LIMITS = {
  name: 60,
  targets: 16,
  shots: [1, 30] as const,
  seconds: [10, 180] as const,
  comboEvery: [2, 10] as const,
  comboBonus: [0, 100] as const,
  winLine: [0, 10000] as const,
  distance: [6, 30] as const,
  boardHalfW: [1, 8] as const,
  boardHeight: [1, 5] as const,
  size: [0.2, 1.5] as const,
  points: [1, 100] as const,
  popUp: [0.5, 10] as const,
  popCycle: [1, 20] as const,
  popOffset: [0, 20] as const,
  pathSeconds: [1, 20] as const,
  /** modes a project may hold */
  modes: 8,
} as const;

/** assumption: (flagged) a fresh mode: ten shots, a combo every 3 for 10, a win line of 50, on the penalty's goal mouth. */
export function defaultParams(): TargetAttackParams {
  return {
    round: { kind: 'shots', shots: 10 },
    combo: { every: 3, bonus: 10 },
    winLine: 50,
    distance: PLACE_CORE.distance,
    board: { halfW: PLACE_CORE.boardHalfW, height: PLACE_CORE.boardHeight },
  };
}

let modeIdCounter = 0;
/** A mode id (unique within a session, very likely across them). Never used by the interpreter. */
export function newModeId(): string {
  modeIdCounter = (modeIdCounter + 1) % 1_679_616;
  const rand = typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function'
    ? Array.from(crypto.getRandomValues(new Uint32Array(2)), (n) => n.toString(36)).join('')
    : `${Date.now().toString(36)}${modeIdCounter}`;
  return `mode_${rand.slice(0, 8)}${modeIdCounter.toString(36)}`;
}

export function newModeDef(name = 'Target Attack', venueId?: string, id = newModeId()): StudioModeDef {
  return { kind: MODE_DEF_KIND, version: MODE_DEF_VERSION, id, name, archetype: 'targetAttack', ...(venueId ? { venueId } : {}), params: defaultParams(), targets: [], rules: [] };
}

// ── sanitise: untrusted JSON → a mode ────────────────────────────────────────────────────────────────────────────────

type Json = Record<string, unknown>;
const isObj = (x: unknown): x is Json => typeof x === 'object' && x !== null && !Array.isArray(x);
const own = (o: Json, k: string): unknown => (Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined);
const ID = /^[A-Za-z0-9_:-]{1,64}$/;
const n = (x: unknown, r: readonly [number, number], d: number) => clampRuleNum(x, r[0], r[1], d);
/** Two decimals: a model's 1.2345678 is a millimetre-level lie, and the format stays readable. */
const r2 = (x: number) => Math.round(x * 100) / 100;

export function sanitizeParams(raw: unknown): TargetAttackParams {
  const d = defaultParams();
  const p = isObj(raw) ? raw : {};
  const rr = own(p, 'round');
  let round: ModeRound = d.round;
  if (isObj(rr)) {
    if (own(rr, 'kind') === 'clock' || (own(rr, 'kind') === undefined && own(rr, 'seconds') !== undefined)) round = { kind: 'clock', seconds: Math.round(n(own(rr, 'seconds'), MODE_LIMITS.seconds, 60)) };
    else round = { kind: 'shots', shots: Math.round(n(own(rr, 'shots'), MODE_LIMITS.shots, 10)) };
  }
  const c = isObj(own(p, 'combo')) ? (own(p, 'combo') as Json) : {};
  const b = isObj(own(p, 'board')) ? (own(p, 'board') as Json) : {};
  return {
    round,
    combo: { every: Math.round(n(own(c, 'every'), MODE_LIMITS.comboEvery, d.combo.every)), bonus: Math.round(n(own(c, 'bonus'), MODE_LIMITS.comboBonus, d.combo.bonus)) },
    winLine: Math.round(n(own(p, 'winLine'), MODE_LIMITS.winLine, d.winLine)),
    distance: r2(n(own(p, 'distance'), MODE_LIMITS.distance, d.distance)),
    board: { halfW: r2(n(own(b, 'halfW'), MODE_LIMITS.boardHalfW, d.board.halfW)), height: r2(n(own(b, 'height'), MODE_LIMITS.boardHeight, d.board.height)) },
  };
}

/** A point on the board, clamped inside it (a target never hangs off the board or under the ground). */
export function onBoard(x: unknown, board: TargetAttackParams['board'], dflt: [number, number] = [0, 1.2]): [number, number] {
  const a = Array.isArray(x) ? x : [];
  return [r2(clampRuleNum(a[0], -board.halfW, board.halfW, dflt[0])), r2(clampRuleNum(a[1], 0.2, board.height, Math.min(dflt[1], board.height)))];
}

export function sanitizeTarget(raw: unknown, board: TargetAttackParams['board'], id: string): ModeTarget | null {
  if (!isObj(raw)) return null;
  const kind = own(raw, 'kind') === undefined ? 'still' : own(raw, 'kind');
  if (typeof kind !== 'string' || !(TARGET_KINDS as readonly string[]).includes(kind)) return null;   // an unknown kind is dropped
  const t: ModeTarget = {
    id,
    kind: kind as TargetKind,
    at: onBoard(own(raw, 'at'), board),
    size: r2(n(own(raw, 'size'), MODE_LIMITS.size, 0.5)),
    points: Math.round(n(own(raw, 'points'), MODE_LIMITS.points, 10)),
  };
  if (t.kind === 'pop') {
    const p = isObj(own(raw, 'pop')) ? (own(raw, 'pop') as Json) : {};
    const cycle = r2(n(own(p, 'cycle'), MODE_LIMITS.popCycle, 4));
    t.pop = { up: Math.min(cycle, r2(n(own(p, 'up'), MODE_LIMITS.popUp, 2))), cycle, offset: r2(n(own(p, 'offset'), MODE_LIMITS.popOffset, 0)) };
  }
  if (t.kind === 'path') {
    const p = isObj(own(raw, 'path')) ? (own(raw, 'path') as Json) : {};
    t.path = { to: onBoard(own(p, 'to'), board, [-t.at[0], t.at[1]]), seconds: r2(n(own(p, 'seconds'), MODE_LIMITS.pathSeconds, 4)) };
  }
  return t;
}

/**
 * Untrusted → a mode, or null when it is not one (not an object, an archetype this Studio does not have, a newer version).
 * Unknown kinds are dropped, every number clamped, text capped, ids made unique, rule loops refused (modeRules.ts).
 */
export function sanitizeModeDef(raw: unknown): StudioModeDef | null {
  if (!isObj(raw)) return null;
  if (own(raw, 'kind') !== undefined && own(raw, 'kind') !== MODE_DEF_KIND) return null;
  const v = own(raw, 'version');
  if (v !== undefined && v !== MODE_DEF_VERSION) return null;
  const arch = own(raw, 'archetype') ?? 'targetAttack';
  if (!(ARCHETYPES as readonly unknown[]).includes(arch)) return null;
  const params = sanitizeParams(own(raw, 'params'));
  const targets: ModeTarget[] = [];
  const ids = new Set<string>();
  const rawTargets = Array.isArray(own(raw, 'targets')) ? (own(raw, 'targets') as unknown[]) : [];
  for (let i = 0; i < rawTargets.length && targets.length < MODE_LIMITS.targets; i++) {
    const rt = rawTargets[i];
    const rawId = isObj(rt) ? own(rt, 'id') : undefined;
    let id = typeof rawId === 'string' && ID.test(rawId) && !ids.has(rawId) ? rawId : `t${i}`;
    let k = 0;
    while (ids.has(id)) id = `t${i}_${++k}`;
    const t = sanitizeTarget(rt, params.board, id);
    if (!t) continue;
    ids.add(id);
    targets.push(t);
  }
  const rules: RuleGraph[] = [];
  for (const g of Array.isArray(own(raw, 'rules')) ? (own(raw, 'rules') as unknown[]) : []) {
    if (rules.length >= RULE_LIMITS.graphs) break;
    const clean = sanitizeRuleGraph(g, `Rule ${rules.length + 1}`);
    if (clean) rules.push(clean);
  }
  const id = own(raw, 'id');
  const venueId = own(raw, 'venueId');
  return {
    kind: MODE_DEF_KIND, version: MODE_DEF_VERSION,
    id: typeof id === 'string' && ID.test(id) ? id : newModeId(),
    name: ruleText(own(raw, 'name'), MODE_LIMITS.name, 'Target Attack'),
    archetype: 'targetAttack',
    ...(typeof venueId === 'string' && ID.test(venueId) ? { venueId } : {}),
    params, targets, rules,
    ...sanitizePlayerFields(raw, params.board),
  };
}

// ── lane/made-mp (§4e): the player fields, sanitised. Each is written back ONLY when the input carried it (a def without them stays
// exactly as it was). Every number clamped, every list capped, the sync list closed. ─────────────────────────────────────────────

const HEX = /^#[0-9a-fA-F]{6}$/;

export function sanitizePlayerFields(raw: Json, board: TargetAttackParams['board']): Pick<StudioModeDef, 'players' | 'teams' | 'spawns' | 'sync' | 'authority' | 'lateJoin' | 'spectators'> {
  const out: Pick<StudioModeDef, 'players' | 'teams' | 'spawns' | 'sync' | 'authority' | 'lateJoin' | 'spectators'> = {};
  const has = (k: string) => own(raw, k) !== undefined;
  let max: number = PLAYER_LIMITS.players[0];
  if (has('players')) {
    const p = isObj(own(raw, 'players')) ? (own(raw, 'players') as Json) : {};
    max = Math.round(n(own(p, 'max'), PLAYER_LIMITS.players, 1));
    const min = Math.min(max, Math.round(n(own(p, 'min'), PLAYER_LIMITS.players, 1)));
    out.players = { min, max };
  }
  if (has('teams')) {
    const list = Array.isArray(own(raw, 'teams')) ? (own(raw, 'teams') as unknown[]).slice(0, PLAYER_LIMITS.teams[1]) : [];
    if (list.length >= PLAYER_LIMITS.teams[0] && max >= list.length) {
      // each team at least one seat; the sizes together at most players.max (the largest trimmed first)
      const teams: ModeTeam[] = list.map((t, i) => {
        const o = isObj(t) ? t : {};
        const color = typeof own(o, 'color') === 'string' && HEX.test(own(o, 'color') as string) ? (own(o, 'color') as string).toLowerCase() : TEAM_COLORS[i];
        return { size: Math.round(n(own(o, 'size'), [1, PLAYER_LIMITS.players[1]], 1)), color };
      });
      while (teams.reduce((s, t) => s + t.size, 0) > max) { const big = teams.reduce((a, t) => (t.size > a.size ? t : a)); big.size--; }
      out.teams = teams;
      // with teams, the seats are the teams' sizes
      const seats = teams.reduce((s, t) => s + t.size, 0);
      if (out.players) out.players = { min: Math.min(out.players.min, seats), max: seats };
    }
  }
  const seatCap = out.players?.max ?? 1;
  if (has('spawns')) {
    const list = Array.isArray(own(raw, 'spawns')) ? (own(raw, 'spawns') as unknown[]).slice(0, seatCap) : [];
    out.spawns = list.map((sp) => {
      const a = Array.isArray(sp) ? sp : [];
      return [r2(clampRuleNum(a[0], -board.halfW, board.halfW, 0)), r2(clampRuleNum(a[1], PLAYER_LIMITS.spawnZ[0], PLAYER_LIMITS.spawnZ[1], 0))] as [number, number];
    });
  }
  if (has('sync')) {
    const list = Array.isArray(own(raw, 'sync')) ? (own(raw, 'sync') as unknown[]) : [];
    out.sync = SYNC_KEYS.filter((k) => list.includes(k));   // closed, unique, in the canonical order
  }
  if (has('authority')) out.authority = 'host';             // fixed, not a choice
  if (has('lateJoin')) out.lateJoin = own(raw, 'lateJoin') === true;
  if (has('spectators')) out.spectators = Math.round(n(own(raw, 'spectators'), [0, PLAYER_LIMITS.room - seatCap], 0));
  return out;
}

/** The effective seats of a def (the player fields with their defaults): what the match, the bots, the gate and the wire read. */
export interface ModeSeats {
  min: number; max: number;
  /** each team's size and colour (empty: every seat for itself) */
  teams: ModeTeam[];
  /** seat → team index (null: no teams). Seats alternate between teams that still have room (3v3's alternating rule). */
  teamOf: Array<number | null>;
  spawns: Array<[number, number]>;
  sync: SyncKey[];
  authority: 'host';
  lateJoin: boolean;
  spectators: number;
  multiplayer: boolean;
}

export function modeSeats(def: Pick<StudioModeDef, 'players' | 'teams' | 'spawns' | 'sync' | 'lateJoin' | 'spectators'>): ModeSeats {
  const max = def.players?.max ?? 1;
  const min = Math.min(max, def.players?.min ?? 1);
  const teams = (def.teams ?? []).map((t) => ({ ...t }));
  const teamOf: Array<number | null> = [];
  const left = teams.map((t) => t.size);
  let next = 0;
  for (let s = 0; s < max; s++) {
    if (!teams.length) { teamOf.push(null); continue; }
    let k = 0;
    while (k < teams.length && left[(next + k) % teams.length] <= 0) k++;
    const t = k < teams.length ? (next + k) % teams.length : null;
    teamOf.push(t);
    if (t !== null) { left[t]--; next = t + 1; }
  }
  const spawns: Array<[number, number]> = [];
  for (let s = 0; s < max; s++) spawns.push(def.spawns?.[s] ? [def.spawns[s][0], def.spawns[s][1]] : [0, 0]);
  return {
    min, max, teams, teamOf, spawns,
    sync: def.sync ? [...def.sync] : [...SYNC_KEYS],
    authority: 'host',
    lateJoin: def.lateJoin === true,
    spectators: def.spectators ?? 0,
    multiplayer: max > 1,
  };
}

/**
 * Is there anything to do? (roadmap §2.6: "a mode with nothing to do (no targets, no win line) is refused at publish with a
 * reason"). The reasons are plain words for the creator. Empty = playable.
 */
export function modeProblems(def: StudioModeDef): string[] {
  const out: string[] = [];
  const spawns = def.rules.some((g) => g.nodes.some((x) => x.kind === 'spawnTarget'));
  if (!def.targets.length && !spawns) out.push('There are no targets, and no rule spawns one: there is nothing to shoot at.');
  if (def.params.winLine <= 0 && !def.targets.length) out.push('There is no win line and no target to clear: nothing says when you have won.');
  // can the line be reached at all? Only decidable without rules that spawn or add points: then the most a round can score is
  // its best targets (one hit each: a hit target goes down) plus every combo those hits can make
  const ruleAdds = def.rules.some((g) => g.nodes.some((x) => x.kind === 'addPoints' && Number(x.params.points) > 0));
  if (def.params.winLine > 0 && def.targets.length && !spawns && !ruleAdds) {
    const hits = def.params.round.kind === 'shots' ? Math.min(def.params.round.shots, def.targets.length) : def.targets.length;
    const top = [...def.targets].sort((a, b) => b.points - a.points).slice(0, hits).reduce((s, t) => s + t.points, 0);
    const combos = Math.floor(hits / def.params.combo.every) * def.params.combo.bonus;
    if (top + combos < def.params.winLine) out.push(`The win line (${def.params.winLine}) is more than the targets and combos can ever score (${top + combos}).`);
  }
  return out;
}

/** One line for a review list or a card: "10 shots · 6 targets (2 pop, 1 path) · combo 3 → +10 · win at 50 · 2 rules". */
export function describeMode(def: StudioModeDef): string {
  const r = def.params.round.kind === 'shots' ? `${def.params.round.shots} shots` : `${def.params.round.seconds} s on the clock`;
  const pops = def.targets.filter((t) => t.kind === 'pop').length, paths = def.targets.filter((t) => t.kind === 'path').length;
  const kinds = [pops ? `${pops} pop` : '', paths ? `${paths} path` : ''].filter(Boolean).join(', ');
  const combo = def.params.combo.bonus > 0 ? `combo ${def.params.combo.every} → +${def.params.combo.bonus}` : 'no combo';
  const win = def.params.winLine > 0 ? `win at ${def.params.winLine}` : 'clear them all to win';
  return `${r} · ${def.targets.length} target${def.targets.length === 1 ? '' : 's'}${kinds ? ` (${kinds})` : ''} · ${combo} · ${win} · ${def.rules.length} rule${def.rules.length === 1 ? '' : 's'}`;
}
