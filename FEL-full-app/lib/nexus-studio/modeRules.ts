// NEX-07 / finish-p10: THE RULES VOCABULARY of a Studio-made mode (docs/NEXUS-ROADMAP.md §2.6, docs/NEXUS-STUDIO.md §14.7).
//
// A SECOND vocabulary, not a looser script. A presentation script (scripts.ts) may never score; a RULE graph may: add points,
// spawn a target, end the round, show a result line. So these kinds exist ONLY here and are run ONLY by the generic Studio
// mode's interpreter (modeInterpreter.ts). Shipped modes keep the presentation-only host (scriptHost.ts) and
// interpreter.wiring.test.ts as they are; modeInterpreter.wiring.test.ts holds that neither side imports the other.
//
// The same shape as a script so the node editor can draw it later: nodes of a closed set of kinds with typed parameters, and
// edges event → condition | action, condition → condition | action, always acyclic. There is no code node, no expression and
// no string that is ever evaluated: a result line is shown as text.
//
// Pure and self-contained (no import at all): the fence test reads its whole import graph.

export const RULE_LIMITS = { graphs: 8, nodes: 24, edges: 48, text: 40, depth: 12 } as const;

export type RuleParamValue = string | number;
export type RuleParamSpec =
  | { key: string; label: string; type: 'enum'; options: readonly string[]; dflt: string }
  | { key: string; label: string; type: 'number'; min: number; max: number; step: number; dflt: number }
  | { key: string; label: string; type: 'text'; max: number; dflt: string };

export type RuleGroup = 'event' | 'condition' | 'action';

export const TARGET_KINDS = ['still', 'pop', 'path'] as const;
export type TargetKind = (typeof TARGET_KINDS)[number];

/** The numbers a compare node may read (all of them the run's own; nothing from the account, the wallet or the game). */
export const RULE_VALUES = ['score', 'hits', 'misses', 'combo', 'shotsLeft', 'timeLeft', 'elapsed', 'targetsLeft'] as const;
export type RuleValue = (typeof RULE_VALUES)[number];

export const RESULT_TONES = ['good', 'danger', 'info'] as const;

export const RULE_SPECS = {
  // events: what happened in the run
  onRoundStart: { group: 'event', label: 'Round starts', params: [] },
  onHit: { group: 'event', label: 'Target hit', params: [{ key: 'kind', label: 'Target', type: 'enum', options: ['any', ...TARGET_KINDS], dflt: 'any' }] },
  onMiss: { group: 'event', label: 'Shot missed', params: [] },
  onCombo: { group: 'event', label: 'Combo reaches', params: [{ key: 'count', label: 'Hits in a row', type: 'number', min: 2, max: 20, step: 1, dflt: 3 }] },
  onTimer: { group: 'event', label: 'Timer', params: [{ key: 'seconds', label: 'Seconds', type: 'number', min: 1, max: 180, step: 1, dflt: 10 }, { key: 'repeat', label: 'Repeat', type: 'enum', options: ['every', 'once'], dflt: 'once' }] },
  onScore: { group: 'event', label: 'Score reaches', params: [{ key: 'points', label: 'Points', type: 'number', min: 1, max: 10000, step: 1, dflt: 50 }] },
  onShotsLeft: { group: 'event', label: 'Shots left', params: [{ key: 'count', label: 'Shots left', type: 'number', min: 0, max: 30, step: 1, dflt: 1 }] },
  // conditions
  compare: { group: 'condition', label: 'Compare', params: [{ key: 'value', label: 'Value', type: 'enum', options: RULE_VALUES, dflt: 'score' }, { key: 'op', label: 'Is', type: 'enum', options: ['>', '>=', '==', '<=', '<'], dflt: '>=' }, { key: 'to', label: 'Than', type: 'number', min: -999, max: 10000, step: 1, dflt: 1 }] },
  chance: { group: 'condition', label: 'Chance', params: [{ key: 'p', label: 'Chance', type: 'number', min: 0, max: 1, step: 0.05, dflt: 0.5 }] },
  // actions: the rules a mode is made of (practice only: nothing here reaches a wallet, a session or a reward)
  addPoints: { group: 'action', label: 'Add points', params: [{ key: 'points', label: 'Points', type: 'number', min: -100, max: 100, step: 1, dflt: 5 }] },
  spawnTarget: {
    group: 'action', label: 'Spawn a target', params: [
      { key: 'kind', label: 'Kind', type: 'enum', options: TARGET_KINDS, dflt: 'still' },
      { key: 'x', label: 'Across (m)', type: 'number', min: -8, max: 8, step: 0.1, dflt: 0 },
      { key: 'y', label: 'Up (m)', type: 'number', min: 0.2, max: 5, step: 0.1, dflt: 1.2 },
      { key: 'size', label: 'Radius (m)', type: 'number', min: 0.2, max: 1.5, step: 0.05, dflt: 0.5 },
      { key: 'points', label: 'Points', type: 'number', min: 1, max: 100, step: 1, dflt: 10 },
      { key: 'toX', label: 'Path end across (m)', type: 'number', min: -8, max: 8, step: 0.1, dflt: 0 },
      { key: 'seconds', label: 'Pop or path seconds', type: 'number', min: 1, max: 20, step: 0.5, dflt: 3 },
    ],
  },
  endRound: { group: 'action', label: 'End the round', params: [{ key: 'result', label: 'Result', type: 'enum', options: ['auto', 'win', 'lose'], dflt: 'auto' }] },
  showResult: { group: 'action', label: 'Show a result line', params: [{ key: 'text', label: 'Text', type: 'text', max: RULE_LIMITS.text, dflt: 'NICE!' }, { key: 'tone', label: 'Tone', type: 'enum', options: RESULT_TONES, dflt: 'good' }] },
} as const satisfies Record<string, { group: RuleGroup; label: string; params: readonly RuleParamSpec[] }>;

export type RuleKind = keyof typeof RULE_SPECS;
export const RULE_KINDS = Object.keys(RULE_SPECS) as RuleKind[];
export const ruleGroupOf = (k: RuleKind): RuleGroup => RULE_SPECS[k].group;

export interface RuleNode { id: string; kind: RuleKind; params: Record<string, RuleParamValue> }
export interface RuleEdge { from: string; to: string }
export interface RuleGraph { name: string; nodes: RuleNode[]; edges: RuleEdge[] }

export function ruleEdgeAllowed(from: RuleKind, to: RuleKind): boolean {
  return ruleGroupOf(from) !== 'action' && ruleGroupOf(to) !== 'event';
}

// ── sanitise: untrusted JSON → a rule graph ──────────────────────────────────────────────────────────────────────────

type Json = Record<string, unknown>;
const isObj = (x: unknown): x is Json => typeof x === 'object' && x !== null && !Array.isArray(x);
const own = (o: Json, k: string): unknown => (Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined);
const ID = /^[A-Za-z0-9_:-]{1,64}$/;

export function clampRuleNum(x: unknown, lo: number, hi: number, dflt: number): number {
  const n = typeof x === 'number' ? x : Number.NaN;
  if (!Number.isFinite(n)) return dflt;
  return Math.min(hi, Math.max(lo, n));
}

/** Text a creator or a model wrote, as a label: control characters and markup brackets out, trimmed, capped. */
export function ruleText(x: unknown, max: number, dflt: string): string {
  if (typeof x !== 'string') return dflt;
  // a tag is dropped whole (not left as its letters), then any stray bracket; the result is shown as text anyway
  const s = x.replace(/<[^<>]*>/g, '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, max);
  return s || dflt;
}

export function sanitizeRuleParams(kind: RuleKind, raw: unknown): Record<string, RuleParamValue> {
  const src = isObj(raw) ? raw : {};
  const out: Record<string, RuleParamValue> = {};
  for (const p of RULE_SPECS[kind].params as readonly RuleParamSpec[]) {
    const v = own(src, p.key);
    if (p.type === 'enum') out[p.key] = typeof v === 'string' && p.options.includes(v) ? v : p.dflt;
    else if (p.type === 'number') out[p.key] = clampRuleNum(v, p.min, p.max, p.dflt);
    else out[p.key] = ruleText(v, p.max, p.dflt);
  }
  return out;
}

/** True if from → to would close a loop. */
export function ruleWouldCycle(edges: readonly RuleEdge[], from: string, to: string): boolean {
  if (from === to) return true;
  const next = new Map<string, string[]>();
  for (const e of edges) { const l = next.get(e.from) ?? []; l.push(e.to); next.set(e.from, l); }
  const stack = [to]; const seen = new Set<string>();
  while (stack.length) {
    const n = stack.pop()!;
    if (n === from) return true;
    if (seen.has(n)) continue;
    seen.add(n);
    for (const m of next.get(n) ?? []) stack.push(m);
  }
  return false;
}

/**
 * Untrusted → a rule graph: known kinds only, params per spec, ids made unique (a node's id is a label inside its graph; the
 * graph's own order mints any missing one, so the same input sanitises to the same output), edges that are allowed, unique,
 * between nodes that exist and never closing a loop (a loop is REFUSED, edge by edge: the graph always finishes).
 * Null when nothing would ever happen (no event, no action or no edge).
 */
export function sanitizeRuleGraph(raw: unknown, name = 'Rule'): RuleGraph | null {
  const src = isObj(raw) ? raw : {};
  const nodes: RuleNode[] = [];
  const ids = new Set<string>();
  const remap = new Map<string, string>();
  const rawNodes = Array.isArray(own(src, 'nodes')) ? (own(src, 'nodes') as unknown[]) : [];
  for (let i = 0; i < rawNodes.length && nodes.length < RULE_LIMITS.nodes; i++) {
    const n = rawNodes[i];
    if (!isObj(n)) continue;
    const kind = own(n, 'kind');
    if (typeof kind !== 'string' || !(RULE_KINDS as string[]).includes(kind)) continue;
    const rawId = own(n, 'id');
    let id = typeof rawId === 'string' && ID.test(rawId) && !ids.has(rawId) ? rawId : `n${i}`;
    let k = 0;
    while (ids.has(id)) id = `n${i}_${++k}`;
    ids.add(id);
    if (typeof rawId === 'string' && !remap.has(rawId)) remap.set(rawId, id);
    nodes.push({ id, kind: kind as RuleKind, params: sanitizeRuleParams(kind as RuleKind, own(n, 'params')) });
  }
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const edges: RuleEdge[] = [];
  for (const e of Array.isArray(own(src, 'edges')) ? (own(src, 'edges') as unknown[]) : []) {
    if (edges.length >= RULE_LIMITS.edges) break;
    if (!isObj(e)) continue;
    const from = remap.get(String(own(e, 'from'))), to = remap.get(String(own(e, 'to')));
    const a = from ? byId.get(from) : undefined, b = to ? byId.get(to) : undefined;
    if (!a || !b || !ruleEdgeAllowed(a.kind, b.kind)) continue;
    if (edges.some((x) => x.from === a.id && x.to === b.id) || ruleWouldCycle(edges, a.id, b.id)) continue;
    edges.push({ from: a.id, to: b.id });
  }
  if (!nodes.some((n) => ruleGroupOf(n.kind) === 'event') || !nodes.some((n) => ruleGroupOf(n.kind) === 'action') || !edges.length) return null;
  return { name: ruleText(own(src, 'name'), 60, name), nodes, edges };
}

/** One line per graph, for a review list and the model's brief: "when Target hit (pop) → Add points 5". */
export function describeRule(g: RuleGraph): string {
  const say = (n: RuleNode): string => {
    const ps = Object.entries(n.params).map(([, v]) => String(v)).filter(Boolean);
    return `${RULE_SPECS[n.kind].label}${ps.length ? ` (${ps.join(', ')})` : ''}`;
  };
  const events = g.nodes.filter((n) => ruleGroupOf(n.kind) === 'event').map(say);
  const ifs = g.nodes.filter((n) => ruleGroupOf(n.kind) === 'condition').map(say);
  const acts = g.nodes.filter((n) => ruleGroupOf(n.kind) === 'action').map(say);
  return `when ${events.join(' / ')}${ifs.length ? `, if ${ifs.join(' and ')}` : ''} → ${acts.join(', ')}`;
}
