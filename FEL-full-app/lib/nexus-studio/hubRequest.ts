// NEXUS ⇄ HUB (docs/NEXUS-HUB.md): A "NEXUS REQUEST" — what a FEL Hub agent answers with when the owner asks for an addition.
//
// The owner asks an agent in the Hub; the agent replies in prose with ONE fenced json block:
//   { "nexusRequest": 1, "kind": "venue" | "mode", "title": "...", "target": "...", "note"?: "...", "edits": [ ... ] }
// The owner pastes that reply into the Studio ("Paste from Hub"), reads the review — what will be applied, and everything that
// was dropped, clamped or refused, each with its reason — and applies it as ONE undo step. The same review runs headless
// (scripts/nexus-hub-request.mts), so a request can be checked before he ever opens the Studio.
//
// NOTHING NEW IS TRUSTED AND NOTHING NEW IS INVENTED HERE. `edits` is the Studio's own closed vocabulary: a venue request goes
// through aiEdits.ts (sanitizeAiEdits → compileAiEdits), a made-game request through aiModeEdits.ts (sanitizeAiModeEdits →
// compileAiModeEdits → sanitizeModeDef), exactly as CELL's answers do. This file adds the envelope, the reasons, and the word
// screen (shareScreen.ts) on every text a request brings. A request is DATA read field by field: never evaluated, never HTML.
//
// A REQUEST CANNOT PUBLISH. It compiles to one Command on the project the owner has open — a draft he previews. Publishing is
// the Studio's own step (publishGate.ts: refused without a phone measurement) and nothing here reaches it; an envelope key or an
// op that asks for it is listed as refused.
//
// Pure: no fetch, no DOM, no Babylon, no storage. It calls no model and no network.

import type { Command, Op } from './commands';
import { applyOps } from './commands';
import { AI_LIMITS, AI_OBJECT_KEYS, AI_VENUE_KEYS, compileAiEdits, reviewAiEdits, sanitizeAiEdits, type AiEdit, type AiProjectCtx } from './aiEdits';
import { AI_MODE_LIMITS, compileAiModeEdits, describeModeEdit, sanitizeAiModeEdits, type AiModeEdit } from './aiModeEdits';
import { aiCatalogItem } from './catalog';
import { LIMITS, activeVenue, newProject, newVenue, sanitizeProject, type StudioObject, type StudioProject, type StudioVenue } from './doc';
import { ARCHETYPES, describeMode, modeProblems, type StudioModeDef } from './modeDef';
import { playWithBot, playedToEnd } from './modeBot';
import { madeTextProblem } from './madeText';
import { RULE_LIMITS } from './modeRules';
import { screenShareText } from './shareScreen';
import { DEFAULT_TARGET, PLAYTEST_TARGETS } from './targets';

// ── the envelope ─────────────────────────────────────────────────────────────────────────────────────────────────────

export const HUB_REQUEST_VERSION = 1 as const;
export const HUB_KINDS = ['venue', 'mode'] as const;
export type HubKind = (typeof HUB_KINDS)[number];
/** The venues a request may dress: the Studio's play-test targets (targets.ts). */
export const HUB_VENUE_TARGETS: readonly string[] = Object.keys(PLAYTEST_TARGETS);
/** The games a request may draft: the made-game archetypes (modeDef.ts). */
export const HUB_MODE_TARGETS: readonly string[] = ARCHETYPES;

export const HUB_LIMITS = {
  /** the pasted text (a Hub reply is at most 4,000 characters; a hand-written file may be longer) */
  text: 20_000,
  /** a Hub reply's own cap (fel-agent-hub wakeprompt.ts MAX_REPLY_CHARS): said in the skill, so an agent splits a large ask */
  reply: 4_000,
  title: LIMITS.name,
  note: 280,
  /** raw edits read from one request (the vocabularies keep at most 40; the rest are listed as dropped) */
  rawEdits: 120,
  /** issues listed (a hostile paste cannot grow the review without bound) */
  issues: 200,
} as const;

/** The seeds the review's test bot plays a made game on (the drafts suite's own two: scripts/nexus-mode-drafts-tests.ts). */
export const HUB_BOT_SEEDS = [7, 8] as const;

export interface HubRequest {
  nexusRequest: typeof HUB_REQUEST_VERSION;
  kind: HubKind;
  title: string;
  /** venue: a play-test target's key; mode: a made-game archetype */
  target: string;
  note?: string;
  /** untrusted, as written: read only through the vocabularies' sanitisers */
  edits: unknown[];
}

/** One thing the review did NOT apply as written, and why. */
export interface HubIssue {
  what: 'dropped' | 'clamped' | 'refused' | 'ignored' | 'warning';
  /** where in the request: "edit 3 (place)", "title", "envelope" */
  where: string;
  why: string;
}

export type HubParse = { ok: true; request: HubRequest; issues: HubIssue[] } | { ok: false; error: string };

type Json = Record<string, unknown>;
const isObj = (x: unknown): x is Json => typeof x === 'object' && x !== null && !Array.isArray(x);
const own = (o: Json, k: string): unknown => (Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined);
const has = <T extends string>(list: readonly T[], x: unknown): x is T => typeof x === 'string' && (list as readonly string[]).includes(x);
/** A value in an issue line: short, one line, never markup. */
const show = (x: unknown): string => {
  let s: string;
  try { s = typeof x === 'string' ? x : JSON.stringify(x) ?? String(x); } catch { s = '?'; }
  s = s.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/[<>]/g, '');
  return s.length > 40 ? `${s.slice(0, 40)}…` : s;
};
const PUBLISH_WORD = /publish|deploy|approv|go[ _-]?live|release/i;
export const NO_PUBLISH = 'a request cannot publish, approve or deploy: it only makes a draft you preview in the Studio';

/**
 * A text a request brings, as a label: control characters out, trimmed, capped. Returns the reason it may not be used —
 * markup (no HTML, ever) or a word the game's screen refuses (shareScreen.ts) — instead of rewriting it.
 */
export function hubText(x: unknown, max: number): { text: string } | { problem: string } | null {
  if (typeof x !== 'string') return null;
  const s = x.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
  if (!s) return null;
  if (/[<>]/.test(s)) return { problem: 'markup is not allowed in a name or a line (no HTML)' };
  const screened = screenShareText(s);
  if (!screened.ok) return { problem: `a word that is not allowed (“${show(screened.found)}”)` };
  return { text: s };
}

/** The JSON candidates in a pasted text: the whole text, each fenced block, then the outermost braces. Only ever JSON.parse. */
function candidates(text: string): { whole: unknown; fenced: unknown[]; braced: unknown } {
  const tryParse = (t: string | undefined): unknown => {
    if (!t) return undefined;
    try { return JSON.parse(t); } catch { return undefined; }
  };
  const fenced: unknown[] = [];
  const re = /```[A-Za-z0-9_-]*[ \t]*\r?\n?([\s\S]*?)```/g;
  for (let m = re.exec(text), n = 0; m && n < 16; m = re.exec(text), n++) {
    const v = tryParse(m[1].trim());
    if (v !== undefined) fenced.push(v);
  }
  const a = text.indexOf('{'), b = text.lastIndexOf('}');
  return { whole: tryParse(text.trim()), fenced, braced: a >= 0 && b > a ? tryParse(text.slice(a, b + 1)) : undefined };
}

const looksLikeRequest = (x: unknown): x is Json => isObj(x) && own(x, 'nexusRequest') !== undefined;

/**
 * A pasted text → a request, or why not. Accepts the raw JSON, or a chat reply with exactly ONE fenced block that holds a
 * request (agents answer in prose). Never throws; never reads past HUB_LIMITS.text.
 */
export function parseHubRequest(text: unknown): HubParse {
  try {
    if (typeof text !== 'string') return { ok: false, error: 'nothing to read: paste the agent’s reply or the request’s JSON' };
    if (!text.trim()) return { ok: false, error: 'nothing to read: paste the agent’s reply or the request’s JSON' };
    if (text.length > HUB_LIMITS.text) return { ok: false, error: `too long: ${text.length.toLocaleString('en-US')} characters (a request is at most ${HUB_LIMITS.text.toLocaleString('en-US')})` };
    const c = candidates(text);
    let raw: unknown;
    if (looksLikeRequest(c.whole)) raw = c.whole;
    else {
      const blocks = c.fenced.filter(looksLikeRequest);
      if (blocks.length > 1) return { ok: false, error: `${blocks.length} requests in one reply: paste one at a time (one fenced json block each)` };
      raw = blocks[0] ?? (looksLikeRequest(c.braced) ? c.braced : undefined);
    }
    if (raw === undefined) {
      const any = c.whole !== undefined || c.fenced.length > 0 || c.braced !== undefined;
      return { ok: false, error: any ? 'not a Nexus request: the JSON has no "nexusRequest" field' : 'no JSON found: a Nexus request is one fenced json block (or the JSON alone)' };
    }
    return readEnvelope(raw as Json);
  } catch {
    return { ok: false, error: 'could not read that as a Nexus request' };
  }
}

const ENVELOPE_KEYS = ['nexusRequest', 'kind', 'title', 'target', 'note', 'edits'];

function readEnvelope(x: Json): HubParse {
  const issues: HubIssue[] = [];
  const v = own(x, 'nexusRequest');
  if (v !== HUB_REQUEST_VERSION) {
    return { ok: false, error: typeof v === 'number' && v > HUB_REQUEST_VERSION ? `a newer request (version ${show(v)}); this Studio reads version ${HUB_REQUEST_VERSION}` : `unknown request version (${show(v)}); this Studio reads version ${HUB_REQUEST_VERSION}` };
  }
  const kind = own(x, 'kind');
  if (!has(HUB_KINDS, kind)) return { ok: false, error: `unknown kind (${show(kind)}): a request is "venue" or "mode". Courts, monsters and story chapters have no Nexus format yet` };
  const targets = kind === 'venue' ? HUB_VENUE_TARGETS : HUB_MODE_TARGETS;
  let target = own(x, 'target');
  if (target === undefined && kind === 'mode') {
    target = HUB_MODE_TARGETS[0];
    issues.push({ what: 'warning', where: 'target', why: `no target given: read as "${HUB_MODE_TARGETS[0]}", the one game archetype there is` });
  }
  if (!has(targets, target)) return { ok: false, error: `unknown target (${show(target)}): a ${kind} request names one of ${targets.join(', ')}` };
  const edits = own(x, 'edits');
  if (!Array.isArray(edits)) return { ok: false, error: 'the request has no "edits" list' };
  const fallback = kind === 'venue' ? 'Hub venue request' : 'Hub game request';
  const t = hubText(own(x, 'title'), HUB_LIMITS.title);
  let title = fallback;
  if (t && 'text' in t) title = t.text;
  else issues.push({ what: t ? 'refused' : 'warning', where: 'title', why: t ? `${t.problem}: called “${fallback}” instead` : `no title: called “${fallback}”` });
  const n = hubText(own(x, 'note'), HUB_LIMITS.note);
  if (n && 'problem' in n) issues.push({ what: 'refused', where: 'note', why: `${n.problem}: the note is left out` });
  for (const k of Object.keys(x).slice(0, 40)) {
    if (ENVELOPE_KEYS.includes(k)) continue;
    issues.push(PUBLISH_WORD.test(k)
      ? { what: 'refused', where: `envelope "${show(k)}"`, why: NO_PUBLISH }
      : { what: 'ignored', where: `envelope "${show(k)}"`, why: 'not part of a request: only nexusRequest, kind, title, target, note and edits are read' });
  }
  return { ok: true, issues, request: { nexusRequest: HUB_REQUEST_VERSION, kind, title, target, ...(n && 'text' in n ? { note: n.text } : {}), edits } };
}

// ── the review ───────────────────────────────────────────────────────────────────────────────────────────────────────

export interface HubBotLine { seed: number; played: boolean; line: string }

export interface HubReview {
  /** something valid remains: `cmd` is there to apply */
  ok: boolean;
  kind: HubKind;
  title: string;
  target: string;
  note?: string;
  /** one line per thing Apply will do */
  applied: string[];
  /** everything dropped, clamped, refused or ignored — and warnings — each with its reason. Never silent. */
  issues: HubIssue[];
  /** where it lands, in words: "the venue “Center Court remix”", "a new venue over Volleyball", "a new made game" */
  lands: string;
  /** ONE command (one undo step) on the project it was reviewed against; null when nothing valid remains */
  cmd: Command | null;
  /** kind "mode": the game as it would stand, what publish would refuse, and the test bot's rounds */
  mode?: { def: StudioModeDef; summary: string; problems: string[]; bot: HubBotLine[] };
}

export interface HubReviewOptions {
  /** the Studio's made-games switch (STUDIO_MODES_ENABLED). Default true (the headless review); the Studio passes its own. */
  modes?: boolean;
}

interface Collector { issues: HubIssue[]; add(what: HubIssue['what'], where: string, why: string): void }
function collector(seed: readonly HubIssue[] = []): Collector {
  const issues = seed.slice(0, HUB_LIMITS.issues);
  return { issues, add(what, where, why) { if (issues.length < HUB_LIMITS.issues) issues.push({ what, where, why }); } };
}

/** A number as asked against the number as kept: says so when they differ (or when what was asked was not a number). */
function numNote(c: Collector, where: string, label: string, asked: unknown, kept: unknown): void {
  if (asked === undefined || typeof kept !== 'number') return;
  if (typeof asked !== 'number' || !Number.isFinite(asked)) { c.add('clamped', where, `${label} was not a number (${show(asked)}): set to ${fmt(kept)}`); return; }
  if (Math.abs(asked - kept) > 1e-6) c.add('clamped', where, `${label} ${fmt(asked)} is out of range: set to ${fmt(kept)}`);
}
const fmt = (n: number): string => (Number.isInteger(n) ? String(n) : String(Math.round(n * 1000) / 1000));
const pair = (x: unknown): [unknown, unknown] => (Array.isArray(x) ? [x[0], x[x.length === 3 ? 2 : 1]] : [undefined, undefined]);

/**
 * The review of a request against a project: what Apply will do, and every difference between what was asked and what will
 * happen. `project` absent = a fresh draft project (hubDraftProject), which is what the headless CLI writes with --out.
 */
export function reviewHubRequest(req: HubRequest, project?: StudioProject, opts: HubReviewOptions = {}, parseIssues: readonly HubIssue[] = []): HubReview {
  const c = collector(parseIssues);
  const base: Omit<HubReview, 'ok' | 'applied' | 'issues' | 'lands' | 'cmd'> = { kind: req.kind, title: req.title, target: req.target, ...(req.note ? { note: req.note } : {}) };
  const done = (r: { applied: string[]; lands: string; cmd: Command | null; mode?: HubReview['mode'] }): HubReview => ({ ...base, ...r, ok: !!r.cmd, issues: c.issues });
  try {
    const doc = project ?? hubDraftProject(req);
    const raw = req.edits.slice(0, HUB_LIMITS.rawEdits);
    if (req.edits.length > raw.length) c.add('dropped', 'edits', `${req.edits.length - raw.length} edit(s) past the first ${HUB_LIMITS.rawEdits} were not read: split the ask into several requests`);
    return done(req.kind === 'venue' ? reviewVenue(req, doc, raw, c) : reviewMode(req, doc, raw, c, opts.modes !== false));
  } catch {
    // a review never throws: a request the Studio cannot review applies nothing
    c.add('refused', 'request', 'the Studio could not review this request; nothing is applied');
    return done({ applied: [], lands: 'nothing', cmd: null });
  }
}

// ── kind "venue" ─────────────────────────────────────────────────────────────────────────────────────────────────────

const VENUE_OPS = ['venue', 'place', 'row', 'clear', 'script', 'cast', 'stamp'];

function unknownOp(c: Collector, where: string, op: unknown, known: readonly string[]): void {
  if (typeof op === 'string' && PUBLISH_WORD.test(op)) c.add('refused', where, NO_PUBLISH);
  else c.add('dropped', where, `unknown op (${show(op)}): the ${known.length === VENUE_OPS.length ? 'venue' : 'game'} vocabulary has ${known.join(', ')}`);
}

/** Why one raw venue edit gave nothing, in words. */
function venueDropReason(e: Json, op: string): string {
  if (op === 'venue') return 'no setting the Studio can read (check the names and the allowed values)';
  if (op === 'place' || op === 'row') {
    const item = own(e, 'item');
    if (typeof item !== 'string' || !aiCatalogItem(item)) return `no catalog item (${show(item)}): only the listed catalog ids can be placed`;
    return op === 'place' ? 'no position: "at" is [x, z] in metres' : 'no line: "from" and "to" are [x, z] in metres';
  }
  if (op === 'clear') return `unknown type (${show(own(e, 'type'))})`;
  if (op === 'script') return 'not a script: it needs at least one event, one action and an allowed edge between kinds the script vocabulary has';
  if (op === 'cast') return 'not a cast: it needs slot "player" or "crowd" and a character’s name';
  return 'not a stamp: it needs a stamp’s name or id and "at": [x, z]';
}

/** What one raw venue edit lost on the way through the sanitiser (the edit itself survived). */
function venueClampNotes(c: Collector, where: string, e: Json, op: string, got: AiEdit[]): void {
  const first = got[0];
  if (op === 'venue' && first.op === 'venue') {
    const set = isObj(own(e, 'set')) ? (own(e, 'set') as Json) : {};
    const kept = first.set as Record<string, unknown>;
    for (const k of Object.keys(set).slice(0, 40)) {
      if (!(AI_VENUE_KEYS as readonly string[]).includes(k)) { c.add(PUBLISH_WORD.test(k) ? 'refused' : 'ignored', where, PUBLISH_WORD.test(k) ? NO_PUBLISH : `"${show(k)}" is not a setting a request can change`); continue; }
      if (kept[k] === undefined) { c.add('dropped', where, `${k}: value not understood (${show(set[k])})`); continue; }
      if (k === 'sky' && isObj(set.sky) && isObj(kept.sky)) { numNote(c, where, 'sky ambient', set.sky.ambient, kept.sky.ambient); numNote(c, where, 'sky fogDensity', set.sky.fogDensity, kept.sky.fogDensity); }
      if (k === 'ground' && isObj(set.ground) && isObj(kept.ground)) for (const g of ['color', 'line', 'kind']) if (set.ground[g] !== undefined && kept.ground[g] === undefined) c.add('dropped', where, `ground ${g}: value not understood (${show(set.ground[g])})`);
    }
    return;
  }
  if ((op === 'place' || op === 'row') && first.op === 'place') {
    if (op === 'place') {
      const [x, z] = pair(own(e, 'at'));
      numNote(c, where, 'x', x, first.at[0]); numNote(c, where, 'z', z, first.at[2]);
    } else {
      const last = got[got.length - 1];
      const [fx, fz] = pair(own(e, 'from')), [tx, tz] = pair(own(e, 'to'));
      numNote(c, where, 'from x', fx, first.at[0]); numNote(c, where, 'from z', fz, first.at[2]);
      if (last.op === 'place' && got.length > 1) { numNote(c, where, 'to x', tx, last.at[0]); numNote(c, where, 'to z', tz, last.at[2]); }
      numNote(c, where, 'count', own(e, 'count'), got.length);
    }
    if (own(e, 'scale') !== undefined) numNote(c, where, 'scale', own(e, 'scale'), first.scale);
    const set = isObj(own(e, 'set')) ? (own(e, 'set') as Json) : {};
    // what the placed object really carries: the import path's sanitiser has the last word (a stand's rows, a fixture's height)
    const probe = compileAiEdits(SCRATCH_VENUE, [first], 'probe');
    const obj = probe?.cmd.ops.find((o): o is Extract<Op, { op: 'addObject' }> => o.op === 'addObject')?.object as (StudioObject & Record<string, unknown>) | undefined;
    for (const k of Object.keys(set).slice(0, 40)) {
      if (!(AI_OBJECT_KEYS as readonly string[]).includes(k)) { c.add('ignored', where, `"${show(k)}" is not a field a request can set on a placed item`); continue; }
      if ((first.set as Record<string, unknown>)[k] === undefined) { c.add('dropped', where, `${k}: value not understood (${show(set[k])})${k === 'color' || k === 'tint' ? ' — colours are "#rrggbb"' : ''}`); continue; }
      if (!obj) continue;
      if (obj[k] === undefined) c.add('ignored', where, `${k} does not apply to ${first.item}`);
      else if (typeof obj[k] === 'number') numNote(c, where, k, set[k], obj[k]);
      else if (typeof set[k] === 'string' && typeof obj[k] === 'string' && (obj[k] as string).toLowerCase() !== (set[k] as string).toLowerCase()) c.add('dropped', where, `${k}: value not understood (${show(set[k])})`);
    }
    return;
  }
  if (op === 'script' && first.op === 'script') {
    const nodes = Array.isArray(own(e, 'nodes')) ? (own(e, 'nodes') as unknown[]).length : 0;
    const edges = Array.isArray(own(e, 'edges')) ? (own(e, 'edges') as unknown[]).length : 0;
    if (nodes > first.graph.nodes.length) c.add('dropped', where, `${nodes - first.graph.nodes.length} node(s) the script vocabulary does not have (or past its limit) were left out`);
    if (edges > first.graph.edges.length) c.add('dropped', where, `${edges - first.graph.edges.length} edge(s) that are not allowed (or would loop) were left out`);
    return;
  }
  if (op === 'stamp' && first.op === 'stamp') {
    const [x, z] = pair(own(e, 'at'));
    numNote(c, where, 'x', x, first.at[0]); numNote(c, where, 'z', z, first.at[2]);
  }
}

const SCRATCH_VENUE: StudioVenue = { ...newVenue('scratch', { spec: PLAYTEST_TARGETS[DEFAULT_TARGET].spec, target: DEFAULT_TARGET }), id: 'venue_hub_scratch' };

/** The texts one sanitised venue edit brings, screened: the edit as it may be applied (a bad name falls back), or null (dropped). */
function screenVenueEdit(c: Collector, where: string, e: AiEdit): AiEdit | null {
  if (e.op === 'venue' && e.set.name !== undefined) {
    const t = hubText(e.set.name, LIMITS.name);
    if (t && 'text' in t) return e;
    const { name: _name, ...rest } = e.set;
    void _name;
    c.add('refused', where, `venue name: ${t ? t.problem : 'empty'} — the venue keeps its name`);
    return Object.keys(rest).length ? { op: 'venue', set: rest } : null;
  }
  if (e.op === 'place' && e.name !== undefined) {
    const t = hubText(e.name, LIMITS.name);
    if (t && 'text' in t) return e;
    const { name: _name, ...rest } = e;
    void _name;
    c.add('refused', where, `object name: ${t ? t.problem : 'empty'} — it takes the catalog’s name`);
    return rest;
  }
  if (e.op === 'script') {
    const texts = [e.name, ...e.graph.nodes.flatMap((n) => Object.values(n.params).filter((p): p is string => typeof p === 'string'))];
    for (const s of texts) {
      const t = hubText(s, 200);
      if (t && 'problem' in t) { c.add('refused', where, `script text: ${t.problem} — the script is left out`); return null; }
    }
  }
  return e;
}

function reviewVenue(req: HubRequest, doc: StudioProject, raw: unknown[], c: Collector): { applied: string[]; lands: string; cmd: Command | null } {
  const target = PLAYTEST_TARGETS[req.target];
  // where it lands: the open venue if it is this target's; else the project's first venue of that target; else a new venue
  const open = activeVenue(doc);
  let venue = open && open.base.target === req.target ? open : doc.venues.find((v) => v.base.target === req.target) ?? null;
  const pre: Op[] = [];
  let lands: string;
  if (venue) {
    lands = `the venue “${venue.name}” (${target.label})`;
    if (venue.id !== doc.activeVenueId) pre.push({ op: 'setActiveVenue', id: venue.id });
  } else if (doc.venues.length >= LIMITS.venues) {
    c.add('refused', 'target', `the project has no ${target.label} venue and is full (${LIMITS.venues} venues): delete one, or open a ${target.label} venue first`);
    return { applied: [], lands: 'nothing', cmd: null };
  } else {
    venue = newVenue(req.title, { spec: target.spec, target: target.key });
    while (doc.venues.some((v) => v.id === venue!.id)) venue = { ...venue, id: `${venue.id}x`.slice(0, 64) };
    lands = `a new venue over ${target.label}, “${venue.name}”`;
    pre.push({ op: 'addVenue', venue }, { op: 'setActiveVenue', id: venue.id });
  }

  // each raw edit on its own (so each drop has a reason), then the limits in order, then the vocabulary's sanitiser once more
  // over what is left — its answer is the one that is compiled
  const kept: unknown[] = [];
  const whereOf: string[] = [];   // per sanitised edit: the raw edit it came from
  const count = { edits: 0, placed: 0, scripts: 0, casts: 0, stamps: 0 };
  raw.forEach((e, i) => {
    const op = isObj(e) ? own(e, 'op') : undefined;
    const where = `edit ${i + 1}${typeof op === 'string' && VENUE_OPS.includes(op) ? ` (${op})` : ''}`;
    if (!isObj(e)) { c.add('dropped', where, 'not an edit: each edit is an object with an "op"'); return; }
    if (typeof op !== 'string' || !VENUE_OPS.includes(op)) { unknownOp(c, where, op, VENUE_OPS); return; }
    const got = sanitizeAiEdits([e]).edits;
    if (!got.length) { c.add('dropped', where, venueDropReason(e, op)); return; }
    const over =
      count.edits + got.length > AI_LIMITS.edits ? `more than ${AI_LIMITS.edits} edits in one request`
        : (op === 'place' || op === 'row') && count.placed + got.length > AI_LIMITS.placed ? `more than ${AI_LIMITS.placed} objects placed by one request`
          : op === 'script' && count.scripts >= AI_LIMITS.scripts ? `more than ${AI_LIMITS.scripts} scripts in one request`
            : op === 'cast' && count.casts >= AI_LIMITS.casts ? `more than ${AI_LIMITS.casts} casts in one request`
              : op === 'stamp' && count.stamps >= AI_LIMITS.stamps ? `more than ${AI_LIMITS.stamps} stamps in one request` : null;
    if (over) { c.add('dropped', where, `${over}: split the ask into several requests`); return; }
    venueClampNotes(c, where, e, op, got);
    count.edits += got.length;
    if (op === 'place' || op === 'row') count.placed += got.length;
    if (op === 'script') count.scripts++;
    if (op === 'cast') count.casts++;
    if (op === 'stamp') count.stamps++;
    kept.push(e);
    for (let k = 0; k < got.length; k++) whereOf.push(where);
  });
  const clean = sanitizeAiEdits({ edits: kept });
  if (clean.dropped) c.add('dropped', 'edits', `${clean.dropped} more part(s) were left out by the vocabulary’s limits`);
  const edits: AiEdit[] = [];
  const editWhere: string[] = [];
  clean.edits.forEach((e, i) => {
    const where = whereOf[i] ?? 'edits';
    const s = screenVenueEdit(c, where, e);
    if (s) { edits.push(s); editWhere.push(where); }
  });

  const ctx: AiProjectCtx = { characters: doc.characters, scripts: doc.scripts, stamps: doc.stamps ?? [] };
  const lines = reviewAiEdits(edits, ctx);
  const applied: string[] = [];
  lines.forEach((l, i) => { if (l.skipped) c.add('dropped', editWhere[i], l.skipped); else applied.push(l.line); });
  const compiled = compileAiEdits(venue, edits, req.title, ctx);
  if (!compiled && !pre.some((o) => o.op === 'addVenue')) {
    if (edits.length) c.add('warning', 'request', 'nothing would change: the venue already stands this way');
    return { applied: [], lands, cmd: null };
  }
  if (!compiled && !edits.length) return { applied: [], lands, cmd: null };   // a new venue with nothing in it is not an addition
  if (compiled) {
    // what the compiler could not fit (the venue's own caps): said, with the numbers
    const places = edits.filter((e) => e.op === 'place').length;
    const stampPieces = compiled.placed - Math.min(compiled.placed, places);
    const stampsAsked = lines.filter((l, i) => edits[i].op === 'stamp' && !l.skipped).length;
    if (compiled.placed - stampPieces < places) c.add('dropped', 'venue', `the venue is full (${LIMITS.objects} objects): ${places - (compiled.placed - stampPieces)} object(s) were not placed`);
    if (compiled.stamps < stampsAsked) c.add('dropped', 'venue', `${stampsAsked - compiled.stamps} stamp(s) did not fit (a stamp is placed whole or not at all)`);
    const scriptsAsked = edits.filter((e) => e.op === 'script').length;
    if (compiled.scripts < scriptsAsked) c.add('dropped', 'project', `the project is full (${LIMITS.scripts} scripts): ${scriptsAsked - compiled.scripts} script(s) were not added`);
  }
  const words = req.title.slice(0, 48);
  const cmd: Command = { label: `Hub: ${words}${req.title.length > 48 ? '…' : ''}`, ops: [...pre, ...(compiled?.cmd.ops ?? [])] };
  // the command stack records nothing for a command that changes nothing (commands.ts execute): say so here instead of offering it
  if (JSON.stringify(applyOps(doc, cmd.ops).doc) === JSON.stringify(doc)) {
    c.add('warning', 'request', 'nothing would change: the venue already stands this way');
    return { applied: [], lands, cmd: null };
  }
  return { applied, lands, cmd };
}

// ── kind "mode" ──────────────────────────────────────────────────────────────────────────────────────────────────────

const MODE_OPS = ['mode', 'target', 'row', 'rule', 'clear'];
const MODE_SET_KEYS = ['name', 'round', 'combo', 'winLine', 'distance', 'board'];

function modeDropReason(e: Json, op: string): string {
  if (op === 'mode') return 'no setting the Studio can read: "set" takes name, round, combo, winLine, distance, board';
  if (op === 'target') return `not a target: unknown kind (${show(own(e, 'kind') ?? (isObj(own(e, 'target')) ? (own(e, 'target') as Json).kind : undefined))}) — still, pop or path`;
  if (op === 'row') return 'not a line of targets: it needs a known kind and "from" and "to" as [x, y]';
  if (op === 'rule') return 'not a rule: it needs at least one event and one action, joined by allowed edges, with no loop';
  return `unknown "what" (${show(own(e, 'what'))}): targets, rules or all`;
}

function modeClampNotes(c: Collector, where: string, e: Json, op: string, got: AiModeEdit[]): void {
  const first = got[0];
  if (op === 'mode' && first.op === 'mode') {
    const set = isObj(own(e, 'set')) ? (own(e, 'set') as Json) : {};
    for (const k of Object.keys(set).slice(0, 40)) {
      if (MODE_SET_KEYS.includes(k)) continue;
      c.add(PUBLISH_WORD.test(k) ? 'refused' : 'ignored', where, PUBLISH_WORD.test(k) ? NO_PUBLISH : `"${show(k)}" is not a setting a request can change`);
    }
    const s = first.set;
    const round = isObj(set.round) ? set.round : null;
    if (set.round !== undefined && s.round) {
      const kept = s.round.kind === 'shots' ? s.round.shots : s.round.seconds;
      const key = s.round.kind === 'shots' ? 'shots' : 'seconds';
      if (round && round[key] !== undefined) numNote(c, where, key, round[key], kept);
      else c.add('clamped', where, `round not understood (${show(set.round)}): set to ${kept} ${key}`);
    }
    const combo = isObj(set.combo) ? set.combo : null;
    if (set.combo !== undefined && s.combo) { numNote(c, where, 'combo every', combo ? combo.every : null, s.combo.every); numNote(c, where, 'combo bonus', combo ? combo.bonus : null, s.combo.bonus); }
    numNote(c, where, 'winLine', set.winLine, s.winLine);
    numNote(c, where, 'distance', set.distance, s.distance);
    const board = isObj(set.board) ? set.board : null;
    if (set.board !== undefined && s.board) { numNote(c, where, 'board halfW', board ? board.halfW : null, s.board.halfW); numNote(c, where, 'board height', board ? board.height : null, s.board.height); }
    if (set.name !== undefined && s.name === undefined) c.add('dropped', where, `name: not a usable name (${show(set.name)})`);
    else if (typeof set.name === 'string' && s.name !== undefined && s.name !== set.name.trim()) c.add('clamped', where, `name: markup and control characters removed, capped — reads “${show(s.name)}”`);
    return;
  }
  if (op === 'target' && first.op === 'target') {
    const src = isObj(own(e, 'target')) ? (own(e, 'target') as Json) : e;
    const t = first.target;
    const at = Array.isArray(src.at) ? src.at : [];
    numNote(c, where, 'x', at[0], t.at[0]); numNote(c, where, 'y', at[1], t.at[1]);
    numNote(c, where, 'size', src.size, t.size); numNote(c, where, 'points', src.points, t.points);
    if (isObj(src.pop) && t.pop) { numNote(c, where, 'pop up', src.pop.up, t.pop.up); numNote(c, where, 'pop cycle', src.pop.cycle, t.pop.cycle); numNote(c, where, 'pop offset', src.pop.offset, t.pop.offset); }
    if (isObj(src.path) && t.path) { const to = Array.isArray(src.path.to) ? src.path.to : []; numNote(c, where, 'path to x', to[0], t.path.to[0]); numNote(c, where, 'path to y', to[1], t.path.to[1]); numNote(c, where, 'path seconds', src.path.seconds, t.path.seconds); }
    return;
  }
  if (op === 'row' && first.op === 'target') {
    numNote(c, where, 'count', own(e, 'count'), got.length);
    numNote(c, where, 'size', own(e, 'size'), first.target.size); numNote(c, where, 'points', own(e, 'points'), first.target.points);
    return;
  }
  if (op === 'rule' && first.op === 'rule') {
    const src = isObj(own(e, 'rule')) ? (own(e, 'rule') as Json) : e;
    const nodes = Array.isArray(src.nodes) ? src.nodes.length : 0, edges = Array.isArray(src.edges) ? src.edges.length : 0;
    if (nodes > first.rule.nodes.length) c.add('dropped', where, `${nodes - first.rule.nodes.length} node(s) the rules vocabulary does not have (or past its limit of ${RULE_LIMITS.nodes}) were left out`);
    if (edges > first.rule.edges.length) c.add('dropped', where, `${edges - first.rule.edges.length} edge(s) that are not allowed (or would loop) were left out`);
  }
}

function screenModeEdit(c: Collector, where: string, e: AiModeEdit): AiModeEdit | null {
  if (e.op === 'mode' && e.set.name !== undefined) {
    const t = hubText(e.set.name, LIMITS.name);
    if (t && 'text' in t) return e;
    const { name: _name, ...rest } = e.set;
    void _name;
    c.add('refused', where, `game name: ${t ? t.problem : 'empty'} — the game keeps its name`);
    return Object.keys(rest).length ? { op: 'mode', set: rest } : null;
  }
  if (e.op === 'rule') {
    const texts = [e.rule.name, ...e.rule.nodes.flatMap((n) => Object.values(n.params).filter((p): p is string => typeof p === 'string'))];
    for (const s of texts) {
      const t = hubText(s, 200);
      if (t && 'problem' in t) { c.add('refused', where, `rule text: ${t.problem} — the rule is left out`); return null; }
    }
  }
  return e;
}

/** The bot's round in words (the "Describe a mode" panel's own line, without importing a component). */
function botLine(def: StudioModeDef, seed: number): HubBotLine {
  const r = playWithBot(def, seed).result;
  const why = { shots: 'out of shots', time: 'the clock ran out', cleared: 'every target down', rule: 'a rule ended it', empty: 'nothing to shoot at', stalled: 'it never ended' }[r.reason];
  return { seed, played: playedToEnd(r), line: `seed ${seed}: ${r.won ? 'won' : 'lost'} with ${r.score} points · ${r.hits}/${r.shots} hits · ${why} (${r.elapsed.toFixed(1)} s)` };
}

function reviewMode(req: HubRequest, doc: StudioProject, raw: unknown[], c: Collector, modesOn: boolean): { applied: string[]; lands: string; cmd: Command | null; mode?: HubReview['mode'] } {
  const kept: unknown[] = [];
  const whereOf: string[] = [];
  const count = { edits: 0, targets: 0, rules: 0 };
  raw.forEach((e, i) => {
    const op = isObj(e) ? own(e, 'op') : undefined;
    const where = `edit ${i + 1}${typeof op === 'string' && MODE_OPS.includes(op) ? ` (${op})` : ''}`;
    if (!isObj(e)) { c.add('dropped', where, 'not an edit: each edit is an object with an "op"'); return; }
    if (typeof op !== 'string' || !MODE_OPS.includes(op)) { unknownOp(c, where, op, MODE_OPS); return; }
    const got = sanitizeAiModeEdits([e]).edits;
    if (!got.length) { c.add('dropped', where, modeDropReason(e, op)); return; }
    const over =
      count.edits + got.length > AI_MODE_LIMITS.edits ? `more than ${AI_MODE_LIMITS.edits} edits in one request`
        : (op === 'target' || op === 'row') && count.targets + got.length > AI_MODE_LIMITS.targets ? `more than ${AI_MODE_LIMITS.targets} targets in one game`
          : op === 'rule' && count.rules >= AI_MODE_LIMITS.rules ? `more than ${AI_MODE_LIMITS.rules} rules in one request` : null;
    if (over) { c.add('dropped', where, `${over}: split the ask into several requests`); return; }
    modeClampNotes(c, where, e, op, got);
    count.edits += got.length;
    if (op === 'target' || op === 'row') count.targets += got.length;
    if (op === 'rule') count.rules++;
    kept.push(e);
    for (let k = 0; k < got.length; k++) whereOf.push(where);
  });
  const clean = sanitizeAiModeEdits({ edits: kept });
  if (clean.dropped) c.add('dropped', 'edits', `${clean.dropped} more part(s) were left out by the vocabulary’s limits`);
  const edits: AiModeEdit[] = [];
  clean.edits.forEach((e, i) => { const s = screenModeEdit(c, whereOf[i] ?? 'edits', e); if (s) edits.push(s); });

  const current = doc.modes?.[0] ?? null;
  const lands = current ? `the made game “${current.name}”` : 'a new made game (Target Attack)';
  if (!edits.length) return { applied: [], lands, cmd: null };
  const compiled = compileAiModeEdits(doc, edits, req.title);
  if (!compiled) { c.add('warning', 'request', 'nothing would change: the game already stands this way'); return { applied: [], lands, cmd: null }; }
  const def = compiled.def;
  // the compiled game through the screen once more (the texts a player will read), and against what was asked
  const bad = madeTextProblem(def);
  if (bad) { c.add('refused', 'game', `a word that is not allowed (“${show(bad)}”) is in the game’s texts; nothing is applied`); return { applied: [], lands, cmd: null }; }
  const asked = (current?.targets.length ?? 0) + edits.filter((e) => e.op === 'target').length;
  if (!edits.some((e) => e.op === 'clear') && def.targets.length < asked) c.add('dropped', 'game', `a game holds ${AI_MODE_LIMITS.targets} targets: ${asked - def.targets.length} were not added`);
  // a target asked for off THIS game's board is pulled onto it at compile (the sanitiser above only knew the widest board)
  const board = def.params.board;
  const added = edits.filter((e): e is Extract<AiModeEdit, { op: 'target' }> => e.op === 'target');
  const tail = def.targets.slice(-Math.min(added.length, def.targets.length));
  const moved = edits.some((e) => e.op === 'clear') || tail.length !== added.length ? 0
    : tail.filter((t, i) => Math.abs(t.at[0] - added[i].target.at[0]) > 1e-6 || Math.abs(t.at[1] - added[i].target.at[1]) > 1e-6).length;
  if (moved) c.add('clamped', 'game', `${moved} target(s) were off the board (${fmt(board.halfW * 2)} × ${fmt(board.height)} m) and were pulled onto it`);

  const problems = modeProblems(def);
  for (const p of problems) c.add('warning', 'game', `publish would refuse this: ${p}`);
  const bot = HUB_BOT_SEEDS.map((s) => botLine(def, s));
  for (const b of bot) if (!b.played) c.add('warning', 'game', `the test bot could not play it to an end (${b.line})`);
  if (!modesOn) {
    c.add('refused', 'request', 'made games are switched off in this Studio (STUDIO_MODES_ENABLED): the request is valid, but it cannot be applied here');
    return { applied: [], lands, cmd: null, mode: { def, summary: describeMode(def), problems, bot } };
  }
  const words = req.title.slice(0, 48);
  const applied = [...edits.map(describeModeEdit), `The game then: “${def.name}” — ${describeMode(def)}`];
  return { applied, lands, cmd: { label: `Hub game: ${words}${req.title.length > 48 ? '…' : ''}`, ops: compiled.cmd.ops }, mode: { def, summary: describeMode(def), problems, bot } };
}

// ── the wiring the Studio and the CLI share ──────────────────────────────────────────────────────────────────────────

export type HubPaste = { ok: false; error: string } | { ok: true; request: HubRequest; review: HubReview };

/** Pasted text → the review against the open project. One call for the panel: parse, then review. Never throws. */
export function hubPaste(text: unknown, project?: StudioProject, opts: HubReviewOptions = {}): HubPaste {
  const p = parseHubRequest(text);
  if (!p.ok) return p;
  return { ok: true, request: p.request, review: reviewHubRequest(p.request, project, opts, p.issues) };
}

/** A fresh project for a request reviewed on its own: one venue over the request's target (a made game stands on Tiebreak's court). */
export function hubDraftProject(req: Pick<HubRequest, 'kind' | 'title' | 'target'>, now = new Date()): StudioProject {
  const t = PLAYTEST_TARGETS[req.kind === 'venue' && Object.prototype.hasOwnProperty.call(PLAYTEST_TARGETS, req.target) ? req.target : DEFAULT_TARGET];
  return newProject(`Hub draft: ${req.title}`.slice(0, LIMITS.name), newVenue(req.kind === 'venue' ? req.title : `${t.label} court`, { spec: t.spec, target: t.key }), now);
}

/**
 * The draft a request makes on its own: a fresh project with the request applied, through the import path's sanitiser — exactly
 * what the Studio's "Import a project" reads. Null when nothing valid remains. NEVER a published venue or an approved game: it is
 * a project file, and those lists (published/index.ts, madeGames.ts) are the owner's, filled by review.
 */
export function hubDraft(req: HubRequest, parseIssues: readonly HubIssue[] = [], now = new Date()): { review: HubReview; project: StudioProject | null } {
  const base = hubDraftProject(req, now);
  const review = reviewHubRequest(req, base, {}, parseIssues);
  if (!review.cmd) return { review, project: null };
  try {
    const r = sanitizeProject(JSON.parse(JSON.stringify(applyOps(base, review.cmd.ops).doc)), now);
    return { review, project: r.ok && r.dropped === 0 ? r.project : null };
  } catch {
    return { review, project: null };
  }
}

const WHAT: Record<HubIssue['what'], string> = { dropped: 'DROPPED', clamped: 'CLAMPED', refused: 'REFUSED', ignored: 'IGNORED', warning: 'WARNING' };
export const hubIssueLabel = (w: HubIssue['what']): string => WHAT[w];

/** The review as readable text (the CLI prints it; a test pins its shape). */
export function hubReviewText(r: HubReview): string {
  const out: string[] = [];
  out.push(`NEXUS REQUEST · ${r.kind} · ${r.target} · “${r.title}”`);
  if (r.note) out.push(`Note from the agent: ${r.note}`);
  out.push(`Lands in: ${r.lands}`);
  out.push('');
  out.push(r.applied.length ? `WILL APPLY (${r.applied.length}), as one undo step:` : 'WILL APPLY: nothing.');
  r.applied.forEach((l, i) => out.push(`  ${String(i + 1).padStart(2)}. ${l}`));
  if (r.mode) {
    out.push('');
    out.push(`TEST BOT (headless, practice only): ${r.mode.bot.every((b) => b.played) ? 'played to an end' : 'DID NOT play to an end'}`);
    for (const b of r.mode.bot) out.push(`  ${b.line}`);
  }
  out.push('');
  out.push(r.issues.length ? `NOT APPLIED AS WRITTEN (${r.issues.length}):` : 'NOT APPLIED AS WRITTEN: nothing — every part of the request is in.');
  for (const i of r.issues) out.push(`  ${WHAT[i.what].padEnd(8)} ${i.where}: ${i.why}`);
  out.push('');
  out.push(r.ok ? 'RESULT: a draft. Nothing is published; preview it in the Studio and undo takes it back.' : 'RESULT: nothing valid remains. Nothing to apply.');
  return out.join('\n');
}
