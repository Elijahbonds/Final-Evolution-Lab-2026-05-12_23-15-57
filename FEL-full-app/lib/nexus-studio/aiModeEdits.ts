// NEX-07 / finish-p10: THE AI BUILDER'S MODE VOCABULARY (docs/NEXUS-ROADMAP.md §2.7). "Describe a mode" → CELL answers in a
// small, CLOSED edit vocabulary over the mode format (modeDef.ts) and the rules vocabulary (modeRules.ts) — never code, never
// files — and the Studio turns the answer into ONE command on the same undo stack a hand edit uses (Apply = one undo step).
// The same shape as the venue builder (aiEdits.ts), beside it, not inside it: the venue builder is untouched.
//
// THE VOCABULARY (nothing else is read):
//   {"op":"mode","set":{name?, round?:{shots}|{seconds}, combo?:{every,bonus}, winLine?, distance?, board?:{halfW,height}}}
//   {"op":"target","kind":"still"|"pop"|"path","at":[x,y],"size"?,"points"?,"pop"?:{up,cycle,offset},"path"?:{to:[x,y],seconds}}
//   {"op":"row","kind":…,"from":[x,y],"to":[x,y],"count":1..8,"size"?,"points"?}            (a line of targets)
//   {"op":"rule","name"?,"nodes":[{id,kind,params}],"edges":[{from,to}]}                     (the rules vocabulary)
//   {"op":"clear","what":"targets"|"rules"|"all"}
//
// THE ANSWER IS UNTRUSTED, twice over: the server sanitises it before it answers (app/api/cell/mode) and the browser sanitises it
// again before it compiles a command. Every field is read from an allow-list; unknown ops and kinds are dropped and counted; every
// number is clamped; a rule loop is refused; text is a label. And the compiled mode goes through sanitizeModeDef once more, so what
// lands in the project is exactly what the import path would have let in.
//
// PRIVACY: a request carries the creator's description and the mode's data (modeBrief: its round, combo, win line, board, targets
// and rule lines) and nothing else — never the account, age, birth year, a character, a look code, the venue or health data.
// The Privacy Policy does not yet name mode requests (§1–§3): that text is the owner's, and the route stays behind its own flag
// (STUDIO_MODES_ENABLED, off) until then.
//
// Pure: no fetch, no DOM, no Babylon.

import type { Command } from './commands';
import {
  MODE_LIMITS, newModeDef, onBoard, sanitizeModeDef, sanitizeParams, sanitizeTarget,
  type ModeTarget, type StudioModeDef, type TargetAttackParams,
} from './modeDef';
import { RULE_KINDS, RULE_LIMITS, RULE_SPECS, TARGET_KINDS, describeRule, ruleGroupOf, ruleText, sanitizeRuleGraph, type RuleGraph, type RuleParamSpec } from './modeRules';

export const AI_MODE_LIMITS = {
  edits: 40,
  /** targets one answer may add (after rows are expanded): the mode's own cap */
  targets: MODE_LIMITS.targets,
  row: 8,
  rules: 4,
  description: 600,
} as const;

export type AiModeEdit =
  | { op: 'mode'; set: Partial<TargetAttackParams> & { name?: string } }
  | { op: 'target'; target: Omit<ModeTarget, 'id'> }
  | { op: 'rule'; rule: RuleGraph }
  | { op: 'clear'; what: 'targets' | 'rules' | 'all' };

type Json = Record<string, unknown>;
const isObj = (x: unknown): x is Json => typeof x === 'object' && x !== null && !Array.isArray(x);
const own = (o: Json, k: string): unknown => (Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined);
/** The widest board a mode may have: an answer's targets are clamped to it here and to the mode's own board at compile. */
const WIDEST = { halfW: MODE_LIMITS.boardHalfW[1], height: MODE_LIMITS.boardHeight[1] };
const PARAM_KEYS = ['round', 'combo', 'winLine', 'distance', 'board'] as const;

function modeSet(raw: unknown): AiModeEdit | null {
  if (!isObj(raw)) return null;
  const clean = sanitizeParams(raw);
  const set: Partial<TargetAttackParams> & { name?: string } = {};
  for (const k of PARAM_KEYS) if (own(raw, k) !== undefined) (set as Record<string, unknown>)[k] = clean[k];
  const name = own(raw, 'name');
  if (typeof name === 'string') { const n = ruleText(name, MODE_LIMITS.name, ''); if (n) set.name = n; }
  return Object.keys(set).length ? { op: 'mode', set } : null;
}

function targetOf(raw: Json): Omit<ModeTarget, 'id'> | null {
  const t = sanitizeTarget(raw, WIDEST, 'x');
  if (!t) return null;
  const { id: _id, ...rest } = t;
  void _id;
  return rest;
}

export interface SanitisedModeEdits { edits: AiModeEdit[]; dropped: number }

/** An answer (the parsed JSON, or its text) → mode edits. Accepts `{ edits: [...] }` or a bare array. */
export function sanitizeAiModeEdits(answer: unknown): SanitisedModeEdits {
  let raw = answer;
  if (typeof raw === 'string') raw = parseModeAnswer(raw);
  const list = Array.isArray(raw) ? raw : isObj(raw) && Array.isArray(own(raw, 'edits')) ? (own(raw, 'edits') as unknown[]) : [];
  const edits: AiModeEdit[] = [];
  let dropped = 0, targets = 0, rules = 0;
  for (const e of list) {
    if (edits.length >= AI_MODE_LIMITS.edits || !isObj(e)) { dropped++; continue; }
    const op = own(e, 'op');
    if (op === 'mode') { const m = modeSet(own(e, 'set')); if (m) edits.push(m); else dropped++; continue; }
    if (op === 'clear') {
      const w = own(e, 'what') ?? 'targets';
      if (w === 'targets' || w === 'rules' || w === 'all') edits.push({ op: 'clear', what: w }); else dropped++;
      continue;
    }
    if (op === 'rule') {
      // the model writes a rule flat ({ op, name, nodes, edges }); the route's sanitised answer nests it ({ op, rule }) — the
      // panel sanitises that wire again, so both shapes are read (sanitising twice gives the same edits)
      const r = isObj(own(e, 'rule')) ? (own(e, 'rule') as Json) : e;
      const g = rules < AI_MODE_LIMITS.rules ? sanitizeRuleGraph({ ...r, nodes: Array.isArray(own(r, 'nodes')) ? (own(r, 'nodes') as unknown[]).slice(0, RULE_LIMITS.nodes) : [] }, 'CELL rule') : null;
      if (g) { edits.push({ op: 'rule', rule: g }); rules++; } else dropped++;
      continue;
    }
    if (op === 'target') {
      const t = targets < AI_MODE_LIMITS.targets ? targetOf(isObj(own(e, 'target')) ? (own(e, 'target') as Json) : e) : null;   // flat (the model) or nested (the route's answer)
      if (t) { edits.push({ op: 'target', target: t }); targets++; } else dropped++;
      continue;
    }
    if (op === 'row') {
      const from = own(e, 'from'), to = own(e, 'to');
      if (!Array.isArray(from) || !Array.isArray(to)) { dropped++; continue; }
      const a = onBoard(from, WIDEST), b = onBoard(to, WIDEST);
      const count = Math.round(Math.min(AI_MODE_LIMITS.row, Math.max(1, typeof own(e, 'count') === 'number' && Number.isFinite(own(e, 'count')) ? (own(e, 'count') as number) : 1)));
      let made = 0;
      for (let i = 0; i < count && targets < AI_MODE_LIMITS.targets; i++) {
        const k = count === 1 ? 0 : i / (count - 1);
        const t = targetOf({ kind: own(e, 'kind'), size: own(e, 'size'), points: own(e, 'points'), pop: own(e, 'pop'), path: own(e, 'path'), at: [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k] });
        if (!t) break;
        edits.push({ op: 'target', target: t }); targets++; made++;
      }
      if (!made) dropped++;
      continue;
    }
    dropped++;   // an op the vocabulary does not have
  }
  return { edits, dropped };
}

/** The model's text → JSON: the whole text, else the first fenced or braced block. Never anything but JSON.parse. */
export function parseModeAnswer(text: string): unknown {
  if (typeof text !== 'string' || text.length > 200_000) return null;
  const tries = [text, /```(?:json)?\s*([\s\S]*?)```/i.exec(text)?.[1], text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)];
  for (const t of tries) {
    if (!t) continue;
    try { return JSON.parse(t); } catch { /* next */ }
  }
  return null;
}

// ── compile: edits → one command ────────────────────────────────────────────────────────────────────────────────────

export interface CompiledMode { cmd: Command; def: StudioModeDef; created: boolean }

/** The edits applied to a mode (pure): the result through the mode sanitiser again. `base` null = a new mode. */
export function applyModeEdits(base: StudioModeDef | null, edits: readonly AiModeEdit[], venueId?: string): StudioModeDef {
  const start = base ?? newModeDef('Target Attack', venueId);
  let params: TargetAttackParams = { ...start.params };
  let name = start.name;
  let targets: Array<Omit<ModeTarget, 'id'> & { id?: string }> = start.targets.slice();
  let rules: RuleGraph[] = start.rules.slice();
  for (const e of edits) {
    if (e.op === 'mode') { const { name: nm, ...rest } = e.set; params = { ...params, ...rest }; if (nm) name = nm; continue; }
    if (e.op === 'clear') { if (e.what !== 'rules') targets = []; if (e.what !== 'targets') rules = []; continue; }
    if (e.op === 'target') { if (targets.length < MODE_LIMITS.targets) targets.push({ ...e.target }); continue; }
    if (e.op === 'rule') { if (rules.length < RULE_LIMITS.graphs) rules.push(e.rule); continue; }
  }
  // ids: kept for the targets that had them; new ones take the next free t<n>
  const taken = new Set(targets.map((t) => t.id).filter((x): x is string => !!x));
  let next = 0;
  const withIds = targets.map((t) => {
    if (t.id) return t;
    while (taken.has(`t${next}`)) next++;
    taken.add(`t${next}`);
    return { ...t, id: `t${next++}` };
  });
  return sanitizeModeDef({ ...start, name, params, targets: withIds, rules })!;
}

/** The edits as one command on the project's mode (one undo step), or null when they change nothing. */
export function compileAiModeEdits(
  project: { modes?: readonly StudioModeDef[]; activeVenueId?: string },
  edits: readonly AiModeEdit[], description: string,
): CompiledMode | null {
  if (!edits.length) return null;
  const current = project.modes?.[0] ?? null;   // assumption: (flagged) this slice edits one mode a project: the first
  const def = applyModeEdits(current, edits, project.activeVenueId);
  if (current && JSON.stringify(current) === JSON.stringify(def)) return null;
  const words = description.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 48);
  const label = `AI mode: ${words || 'draft'}${description.trim().length > 48 ? '…' : ''}`;
  const cmd: Command = current
    ? { label, ops: [{ op: 'patchMode', id: current.id, patch: { name: def.name, params: def.params, targets: def.targets, rules: def.rules } }] }
    : { label, ops: [{ op: 'addMode', mode: def }] };
  return { cmd, def, created: !current };
}

/** One line per edit, for the review list the creator reads before Apply. */
export function describeModeEdit(e: AiModeEdit): string {
  if (e.op === 'clear') return e.what === 'all' ? 'Clear every target and rule' : `Clear every ${e.what === 'targets' ? 'target' : 'rule'}`;
  if (e.op === 'rule') return `Rule “${e.rule.name}”: ${describeRule(e.rule)}`;
  if (e.op === 'target') {
    const t = e.target;
    const extra = t.kind === 'pop' && t.pop ? `, up ${t.pop.up} s of every ${t.pop.cycle} s` : t.kind === 'path' && t.path ? `, sliding to (${t.path.to[0]}, ${t.path.to[1]}) in ${t.path.seconds} s` : '';
    return `Target (${t.kind}) at (${t.at[0]}, ${t.at[1]}), radius ${t.size} m, ${t.points} pts${extra}`;
  }
  const s = e.set;
  const parts: string[] = [];
  if (s.name) parts.push(`name “${s.name}”`);
  if (s.round) parts.push(s.round.kind === 'shots' ? `${s.round.shots} shots` : `${s.round.seconds} s on the clock`);
  if (s.combo) parts.push(s.combo.bonus > 0 ? `combo every ${s.combo.every} → +${s.combo.bonus}` : 'no combo');
  if (s.winLine !== undefined) parts.push(s.winLine > 0 ? `win at ${s.winLine}` : 'no win line');
  if (s.distance !== undefined) parts.push(`${s.distance} m out`);
  if (s.board) parts.push(`board ${s.board.halfW * 2} × ${s.board.height} m`);
  return `Mode: ${parts.join(' · ')}`;
}

// ── the prompt (what the server sends) ──────────────────────────────────────────────────────────────────────────────

/** What the model is told about the mode: its own data and nothing else (no id, no venue, no account). */
export function modeBrief(def: StudioModeDef): Record<string, unknown> {
  return {
    name: def.name, archetype: def.archetype, round: def.params.round, combo: def.params.combo, winLine: def.params.winLine,
    distance: def.params.distance, board: def.params.board,
    targets: def.targets.map((t) => [t.kind, t.at[0], t.at[1], t.size, t.points, ...(t.pop ? [t.pop] : []), ...(t.path ? [t.path] : [])]),
    rules: def.rules.map((g) => describeRule(g)),
  };
}

/** The rules vocabulary in one line for the model: each kind and its parameters. */
function ruleKinds(): string {
  return RULE_KINDS.map((k) => {
    const ps = (RULE_SPECS[k].params as readonly RuleParamSpec[]).map((p) => (p.type === 'enum' ? `${p.key}:${p.options.join('|')}` : p.type === 'number' ? `${p.key}:${p.min}..${p.max}` : `${p.key}:text≤${p.max}`));
    return `${k}(${ruleGroupOf(k)}${ps.length ? '; ' + ps.join(', ') : ''})`;
  }).join(' ');
}

/** The system words: the closed vocabulary, the frame, the ranges. */
export function aiModeSystem(): string {
  const L = MODE_LIMITS;
  return [
    'You are CELL inside Nexus Studio. You draft a TARGET ATTACK game mode by answering with JSON ONLY: {"edits":[...]} — no prose, no code.',
    'The player stands on a spot and kicks a ball at targets on a board in front of them: aim a reticle, then time a power meter.',
    'Edits (nothing else is read):',
    ` {"op":"mode","set":{"name"?,"round"?:{"shots":${L.shots[0]}..${L.shots[1]}}|{"seconds":${L.seconds[0]}..${L.seconds[1]}},"combo"?:{"every":${L.comboEvery[0]}..${L.comboEvery[1]},"bonus":${L.comboBonus[0]}..${L.comboBonus[1]}},"winLine"?:${L.winLine[0]}..${L.winLine[1]} (0 = clear every target to win),"distance"?:${L.distance[0]}..${L.distance[1]} (metres to the board),"board"?:{"halfW":${L.boardHalfW[0]}..${L.boardHalfW[1]},"height":${L.boardHeight[0]}..${L.boardHeight[1]}}}}`,
    ` {"op":"target","kind":${TARGET_KINDS.map((k) => `"${k}"`).join('|')},"at":[x,y],"size":${L.size[0]}..${L.size[1]} (radius, metres),"points":${L.points[0]}..${L.points[1]},`,
    `   "pop"?:{"up":${L.popUp[0]}..${L.popUp[1]},"cycle":${L.popCycle[0]}..${L.popCycle[1]},"offset":${L.popOffset[0]}..${L.popOffset[1]}} (a pop target is up "up" seconds of every "cycle"),`,
    `   "path"?:{"to":[x,y],"seconds":${L.pathSeconds[0]}..${L.pathSeconds[1]}} (a path target slides from "at" to "to" and back)}`,
    ' {"op":"row","kind":…,"from":[x,y],"to":[x,y],"count":1..8,"size"?,"points"?} — a line of targets',
    ' {"op":"rule","name":"...","nodes":[{"id":"a","kind":<kind>,"params":{...}}],"edges":[{"from":"a","to":"b"}]}',
    ' {"op":"clear","what":"targets"|"rules"|"all"}',
    'Board frame (metres): x is across, 0 in the middle, −halfW to +halfW; y is up from the ground, 0.2 to height. The default board is',
    ' 7.32 m wide (halfW 3.66) and 2.44 m high, 11 m away. Targets of radius 0.3 or less are hard; 0.6 or more are easy.',
    `At most ${L.targets} targets. Rules (at most ${AI_MODE_LIMITS.rules}) are event → condition|action graphs; edges run event → condition|action and`,
    ' condition → condition|action; at least one event and one action; no loops. Rules may add points, spawn a target, end the round or show a result line.',
    `Rule kinds: ${ruleKinds()}.`,
    'A good draft has a round (shots or seconds), 3–10 targets of mixed kinds and points, a combo, a reachable win line, and one or two rules.',
  ].join('\n');
}

export function aiModeUser(description: string, def: StudioModeDef): string {
  return `Mode now: ${JSON.stringify(modeBrief(def))}\nCreator describes: ${description.replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, AI_MODE_LIMITS.description)}`;
}

/** The body the panel sends: the description and the mode's data (null for a new mode) — nothing else. Pure. */
export function aiModeRequestBody(description: string, mode: StudioModeDef | null): string {
  return JSON.stringify({ description, mode });
}
