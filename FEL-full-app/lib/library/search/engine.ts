// lib/library/search/engine.ts — EXERCISE-LIBRARY (2026-10-25): library search people can actually use.
//
// Owner (2026-10-25): "Make sure people can search for what they need." No dependency, and fast over 5,000+ entries
// (scripts/library/bench-search.ts measures it). What it does:
//   · BM25 ranking over weighted fields — name ×4, aliases ×3, family/variation, equipment, muscles, pattern, goals,
//     category, sport, skill layer, and the cues/faults text at a low weight — from one inverted index;
//   · plural and suffix handling (text.ts stem), abbreviations folded on both sides (text.ts TOKEN_CANON: RDL, DB, KB…),
//     and a synonym map (synonyms.ts: hammy → hamstring, vert → vertical, bodyweight → no equipment…) at a lower weight;
//   · typo tolerance: a word the index does not know is matched to the nearest indexed words within 1–2 edits
//     (Damerau-Levenshtein), and the last word also matches as a prefix while someone is still typing;
//   · facets with counts (each facet counted with every OTHER filter applied, so a count says what clicking it gives);
//   · zero-result recovery: "did you mean" from the corrected words, any-term results when every term cannot match,
//     and, when the filters emptied the list, which ONE filter to relax and how many results that brings back;
//   · VARIANTS DO NOT CROWD THE LIST (batches 2–4, 5,000+ entries): every entry with a `variantOf` is grouped under its
//     base, the group shows once (the base, unless a variant clearly matches the words better) with "+N variants", and
//     paging counts groups; a family that already holds a top-10 place pays a diversity penalty for the next one;
//     and a query word that names a goal ("vert" → vertical) lifts the entries that carry that goal, so vertical-jump
//     work outranks an exercise that merely has the word in its name ("Vertical Swing").
//
// Pure: no Prisma, no DOM, no clock except the optional `now` used for tookMs. Server-side in the app (the library
// is ~2 MB of JSON); the test and the bench build it directly.

import { LONG_BAND_KIT, takesLongBand } from '../longBand';
import { CATEGORIES, EQUIPMENT, GOALS, LEVELS, MUSCLES, NO_EQUIPMENT, PATTERNS, SPORT_TAGS, levelRank } from '../vocab';
import { PATTERN_INFO } from '@/lib/coach/catalogue';
import { SKILL_LAYERS } from '@/lib/coach/taxonomy';
import type { LibraryExercise } from '../types';
import { SYNONYM_GROUPS } from './synonyms';
import { demoFor } from '../demo';
import { editDistance, terms, typoBudget, words, STOP, stem } from './text';

// ── filters and facets ──────────────────────────────────────────────────────────────────────────────────────────────

export const FACET_KEYS = ['pattern', 'equipment', 'muscle', 'level', 'sport', 'layer', 'category', 'goal'] as const;
export type FacetKey = (typeof FACET_KEYS)[number];

export interface SearchFilters {
  pattern?: string[];
  equipment?: string[];
  muscle?: string[];
  level?: string[];
  sport?: string[];
  layer?: string[];
  category?: string[];
  goal?: string[];
  /** Joints the entry must keep the load low on ("knee-friendly" → ['knee']). Every one listed must be on the entry. */
  lowLoad?: string[];
  /** When true, `equipment` means "only what I have": the entry's kit must be a subset of it (plus a wall, a mat, a towel). */
  equipmentOnly?: boolean;
  /** Leave these categories out (the Ask parser's "no jumping"). */
  notCategory?: string[];
  /** Leave out entries that need any of this equipment ("without a machine"). */
  notEquipment?: string[];
  /** Restrict to these ids (the Ask layer's easier/harder relation). */
  ids?: string[];
}

export interface SearchOptions {
  /** Include drafts (coaches who opted in). Default: approved only. */
  drafts?: boolean;
  /** Youth rules: adults-only entries are left out (lib/coach/taxonomy.ts youthRules decides who). */
  youth?: boolean;
  offset?: number;
  limit?: number;
  /** Soft boosts: goals that raise an entry's score without filtering (the Ask parser's goal words). */
  boostGoals?: string[];
  /** Soft boost for entries whose PRIMARY muscles include these (a muscle filter matches secondary ones too). */
  boostPrimary?: string[];
  /** Soft boost toward a level (the Ask parser's "easier", "beginner"). */
  preferLevel?: string;
  /** Group variants under their base (default true). false = one hit per entry (the review screen, the tests' controls). */
  group?: boolean;
  /**
   * PLAT-P08 (2026-11-02): moving demos first — after relevance (the brief's order: relevance, then "has a faithful
   * loop"). Inside the first DEMO_FIRST_WINDOW results, hits are banded by score relative to the top one (a band spans a
   * DEMO_FIRST_BAND score ratio); inside each band the entries whose demo is a faithful loop (lib/library/demo.ts demoFor)
   * come first, each side keeping its relevance order. So a clearly better match (the exact name typed) is never pushed
   * under a weaker one that moves; with no words typed every hit is one band. Off by default: Ask (lib/library/ask/**) and
   * its top-5 bench rank exactly as before; the library's own search screen turns it on (lib/library/search/page.ts).
   */
  demosFirst?: boolean;
  now?: () => number;
}

/** The results the moving-demos-first order applies to: a phone's first two screens of tiles. (new) */
export const DEMO_FIRST_WINDOW = 24;

const movesCache = new WeakMap<LibraryIndex, Uint8Array>();
/** Per doc: 1 when its demo is a faithful loop (computed once per index). */
function movesOf(index: LibraryIndex): Uint8Array {
  let m = movesCache.get(index);
  if (!m) { m = Uint8Array.from(index.docs, (e) => (demoFor(e)?.clip ? 1 : 0)); movesCache.set(index, m); }
  return m;
}

/** A relevance band spans this score ratio: hits within it count as equally good matches for the demos-first order. (new) */
export const DEMO_FIRST_BAND = 0.6;

/** Stable: within the window, by relevance band, then moving entries first, then the existing order. */
function demosFirstOrder(index: LibraryIndex, ranked: RankedGroup[], score: Float64Array, scored: boolean): void {
  const moves = movesOf(index);
  const n = Math.min(DEMO_FIRST_WINDOW, ranked.length);
  const top = scored ? Math.abs(score[ranked[0].rep]) : 0;
  const band = (g: RankedGroup) => {
    if (!scored || !(top > 0)) return 0;
    const s = Math.abs(score[g.rep]);
    return s >= top ? 0 : s <= 0 ? 99 : Math.floor(Math.log(top / s) / Math.log(1 / DEMO_FIRST_BAND));
  };
  // raw score bands (the brief's order: relevance, then the loop). Inside the window this also settles a family-variety
  // pick that scored a band lower (diversify) below the stronger matches; past the window diversify's order stands.
  const head = ranked.slice(0, n).map((g, i) => ({ g, i, b: band(g), m: moves[g.rep] ? 0 : 1 }));
  head.sort((x, y) => x.b - y.b || x.m - y.m || x.i - y.i);
  ranked.splice(0, n, ...head.map((x) => x.g));
}

export interface SearchHit {
  entry: LibraryExercise;
  score: number;
  /** The other matching members of this entry's group (its base and the base's variants), best first. */
  variants: LibraryExercise[];
}

export interface FacetValue { value: string; label: string; count: number }

export interface Relaxation { filter: FacetKey | 'lowLoad'; count: number }

export interface SearchResponse {
  query: string;
  /** Matching ENTRIES (what the facet counts add up to). */
  total: number;
  /** Matching GROUPS (a base and its variants count once): what paging walks through. Equal to total when ungrouped. */
  groups: number;
  hits: SearchHit[];
  facets: Record<FacetKey, FacetValue[]>;
  /** The query with each unknown word replaced by its nearest indexed word, when that differs. */
  didYouMean: string | null;
  /** Typo corrections applied, word → indexed word. */
  corrected: Record<string, string>;
  /** 'any-term': no entry matched enough of the words, so these match at least one. */
  fallback: 'none' | 'any-term';
  /** When the filters emptied the list: dropping which single filter brings results back, and how many. */
  relaxations: Relaxation[];
  tookMs: number;
}

const AMBIENT = new Set(['wall', 'mat', 'towel']);

const labelMaps = {
  pattern: new Map<string, string>(PATTERNS.map((p) => [p, PATTERN_INFO[p].label])),
  equipment: new Map<string, string>([[NO_EQUIPMENT, 'No equipment'], [LONG_BAND_KIT.id, LONG_BAND_KIT.label], ...EQUIPMENT.map((e) => [e.id, e.label] as [string, string])]),
  muscle: new Map(MUSCLES.map((m) => [m.id, m.label] as [string, string])),
  level: new Map(LEVELS.map((l) => [l.id, l.label] as [string, string])),
  sport: new Map(SPORT_TAGS.map((s) => [s.id, s.label] as [string, string])),
  layer: new Map<string, string>(SKILL_LAYERS.map((l) => [l.id, l.label])),
  category: new Map(CATEGORIES.map((c) => [c.id, c.label] as [string, string])),
  goal: new Map(GOALS.map((g) => [g.id, g.label] as [string, string])),
} satisfies Record<FacetKey, Map<string, string>>;

export const facetLabel = (key: FacetKey, value: string): string => labelMaps[key].get(value) ?? value;

function facetValues(e: LibraryExercise, key: FacetKey): string[] {
  switch (key) {
    case 'pattern': return [e.pattern];
    case 'equipment': { const own = e.equipment.length ? e.equipment : [NO_EQUIPMENT]; return takesLongBand(e) ? [...own, LONG_BAND_KIT.id] : own; }   // (a way of doing it, not kit it needs: longBand.ts)
    case 'muscle': return [...e.primaryMuscles, ...e.secondaryMuscles];
    case 'level': return [e.level];
    case 'sport': return e.sportTags;
    case 'layer': return e.skillLayer ? [e.skillLayer] : [];
    case 'category': return [e.category];
    case 'goal': return e.goals;
  }
}

// ── the index ───────────────────────────────────────────────────────────────────────────────────────────────────────

const WEIGHTS = { name: 4, alias: 3, family: 1.5, equipment: 1.5, muscle: 1.2, pattern: 1.2, goal: 1.2, category: 1, sport: 0.8, layer: 0.8, text: 0.3 } as const;

interface Posting { docs: number[]; tf: number[] }

export interface LibraryIndex {
  docs: LibraryExercise[];
  byId: Map<string, number>;
  postings: Map<string, Posting>;
  docLen: Float64Array;
  avgLen: number;
  /** Indexed terms, sorted, for prefix lookups. */
  vocab: string[];
  /** term → the word people would read (for "did you mean"). */
  surface: Map<string, string>;
  /** Names as their search terms in order, for the phrase boost. */
  names: string[];
  facetVals: Record<FacetKey, string[][]>;
  synonyms: Map<string, { terms: string[]; weight: number }[]>;
  /** Each doc's group: the doc index of its base (variantOf, when the base is in this index) or its own. */
  groupOf: Int32Array;
  builtMs: number;
}

/** Hits scoring under this share of the best hit are dropped (the cues-text long tail). */
export const SCORE_FLOOR = 0.15;
const BM25_K1 = 1.2;
const BM25_B = 0.6;

/** A hit's base: the variant's base when that base is in the index, else itself. */
function groupsOf(docs: readonly LibraryExercise[]): Int32Array {
  const at = new Map(docs.map((e, i) => [e.id, i]));
  return Int32Array.from(docs, (e, i) => (e.variantOf ? at.get(e.variantOf) ?? i : i));
}

/** Query words that name a goal: an entry carrying the goal is lifted by GOAL_LIFT (once per goal named), one without it damped. */
export const GOAL_WORDS: Readonly<Record<string, string>> = Object.fromEntries([
  ['vertical', 'vertical'], ['speed', 'speed'], ['agility', 'agility'], ['landing', 'landing'], ['balance', 'balance'], ['mobility', 'mobility'],
  ['conditioning', 'conditioning'], ['footwork', 'footwork'], ['handle', 'handles'], ['handling', 'handles'], ['finishing', 'finishing'],
  ['shooting', 'shooting'], ['defense', 'defense'], ['defensive', 'defense'], ['grip', 'grip'], ['posture', 'posture'], ['trunk', 'trunk'],
].map(([w, g]) => [stem(w), g]));
/** Query words that are a movement pattern ("lunges", "hinge", "squat"): entries of that pattern are lifted a little. */
export const PATTERN_WORDS: Readonly<Record<string, string>> = Object.fromEntries(['squat', 'hinge', 'lunge', 'push', 'pull', 'carry', 'rotation'].map((p) => [stem(p), p]));
export const PATTERN_LIFT = 1.4;
export const GOAL_LIFT = 1.4;
/** …and an entry that only has the word in its name or cues, not the goal, is damped. */
export const GOAL_MISS = 0.8;
/** A base keeps the group's place unless a variant scores this much better (then the variant is what was asked for). */
export const REP_SHARE = 0.85;
/** Each earlier top-10 group of the same family costs this share of the best score. */
export const DIVERSITY = 0.15;
const DIVERSE_TOP = 10;

/** Build the index once per library version (lib/library/server.ts caches it). */
export function buildIndex(entries: readonly LibraryExercise[], now: () => number = Date.now): LibraryIndex {
  const t0 = now();
  const docs = [...entries];
  const postings = new Map<string, Posting>();
  const docLen = new Float64Array(docs.length);
  const surface = new Map<string, { word: string; n: number }>();
  const layerLabel = new Map(SKILL_LAYERS.map((l) => [l.id, l.label]));

  docs.forEach((e, d) => {
    const tf = new Map<string, number>();
    const add = (text: string, w: number, keepSurface = false) => {
      for (const raw of words(text)) {
        if (STOP.has(raw)) continue;
        const t = stem(raw);
        tf.set(t, (tf.get(t) ?? 0) + w);
        docLen[d] += w;
        if (keepSurface) {
          const s = surface.get(t);
          if (!s) surface.set(t, { word: raw, n: 1 });
          else s.n++;
        }
      }
    };
    add(e.name, WEIGHTS.name, true);
    for (const a of e.aliases) add(a, WEIGHTS.alias, true);
    add(`${e.family.replace(/-/g, ' ')} ${e.variation.replace(/[-+]/g, ' ')}`, WEIGHTS.family);
    if (e.equipment.length === 0) add('bodyweight no equipment', WEIGHTS.equipment);
    for (const q of e.equipment) {
      const info = EQUIPMENT.find((x) => x.id === q);
      add(`${info?.label ?? q} ${(info?.aliases ?? []).join(' ')}`, WEIGHTS.equipment);
    }
    for (const m of e.primaryMuscles) add(`${MUSCLES.find((x) => x.id === m)?.label ?? m} ${m.replace(/-/g, ' ')}`, WEIGHTS.muscle);
    for (const m of e.secondaryMuscles) add(`${MUSCLES.find((x) => x.id === m)?.label ?? m}`, WEIGHTS.muscle / 2);
    add(PATTERN_INFO[e.pattern]?.label ?? e.pattern, WEIGHTS.pattern);
    for (const g of e.goals) add(GOALS.find((x) => x.id === g)?.label ?? g, WEIGHTS.goal);
    add(CATEGORIES.find((x) => x.id === e.category)?.label ?? e.category, WEIGHTS.category);
    for (const s of e.sportTags) if (s !== 'general') add(s, WEIGHTS.sport);
    if (e.skillLayer) add(layerLabel.get(e.skillLayer) ?? e.skillLayer, WEIGHTS.layer);
    add([e.setup, ...e.cues, ...e.faults.map((f) => `${f.fault} ${f.fix}`)].join(' '), WEIGHTS.text);
    for (const [t, w] of tf) {
      let p = postings.get(t);
      if (!p) { p = { docs: [], tf: [] }; postings.set(t, p); }
      p.docs.push(d);
      p.tf.push(w);
    }
  });

  const avgLen = docs.length ? docLen.reduce((a, b) => a + b, 0) / docs.length : 1;
  const synonyms = new Map<string, { terms: string[]; weight: number }[]>();
  for (const g of SYNONYM_GROUPS) {
    const phraseTerms = g.phrases.map((p) => terms(p)).filter((t) => t.length);
    for (const pt of phraseTerms) {
      if (pt.length !== 1) continue; // a query WORD expands; multi-word phrases are expansion targets
      const others = phraseTerms.filter((o) => o.join(' ') !== pt.join(' '));
      const list = synonyms.get(pt[0]) ?? [];
      for (const o of others) list.push({ terms: o, weight: g.weight });
      synonyms.set(pt[0], list);
    }
  }
  const facetVals = Object.fromEntries(FACET_KEYS.map((k) => [k, docs.map((e) => facetValues(e, k))])) as Record<FacetKey, string[][]>;
  return {
    docs, byId: new Map(docs.map((e, i) => [e.id, i])), postings, docLen, avgLen,
    vocab: [...postings.keys()].sort(), surface: new Map([...surface].map(([t, s]) => [t, s.word])),
    names: docs.map((e) => terms(e.name).join(' ')), facetVals, synonyms, groupOf: groupsOf(docs), builtMs: now() - t0,
  };
}

// ── the query ───────────────────────────────────────────────────────────────────────────────────────────────────────

/** `cap`: an idf ceiling, so a synonym that lands on a rare word never outranks the word that was typed. */
interface Alt { terms: string[]; weight: number; cap?: number }
interface Group { word: string; alts: Alt[]; corrected: string | null }

/** Nearest indexed terms to an unknown one: smallest edit distance, then most documents. */
function fuzzy(index: LibraryIndex, t: string): string[] {
  const budget = typoBudget(t.length);
  if (!budget) return [];
  let best = budget + 1;
  let found: { term: string; df: number }[] = [];
  for (const v of index.vocab) {
    if (Math.abs(v.length - t.length) > budget || v.length < 3) continue;
    const d = editDistance(t, v, budget);
    if (d > budget || d > best) continue;
    const df = index.postings.get(v)!.docs.length;
    if (d < best) { best = d; found = [{ term: v, df }]; }
    else found.push({ term: v, df });
  }
  return found.sort((a, b) => b.df - a.df).slice(0, 3).map((f) => f.term);
}

function prefixMatches(index: LibraryIndex, t: string, max = 5): string[] {
  if (t.length < 3) return [];
  let lo = 0, hi = index.vocab.length;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (index.vocab[mid] < t) lo = mid + 1; else hi = mid; }
  const out: { term: string; df: number }[] = [];
  for (let i = lo; i < index.vocab.length && index.vocab[i].startsWith(t); i++) {
    if (index.vocab[i] !== t) out.push({ term: index.vocab[i], df: index.postings.get(index.vocab[i])!.docs.length });
  }
  return out.sort((a, b) => b.df - a.df).slice(0, max).map((x) => x.term);
}

export function parseQuery(index: LibraryIndex, q: string): Group[] {
  const ws = words(q).filter((w) => !STOP.has(w));
  const own = new Set(ws.map(stem));
  // a synonym never stands in for ANOTHER word of the same query ("crossover dribble": crossover is not a dribble hit)
  const usable = (s: Alt) => s.terms.every((x) => index.postings.has(x)) && !s.terms.every((x) => own.has(x));
  return ws.map((w, i) => {
    const t = stem(w);
    const alts: Alt[] = [];
    let corrected: string | null = null;
    const last = i === ws.length - 1;
    // a prefix stands in only for a word the index does not hold whole ("kettl" while typing); a complete word is not
    // widened ("traps" is the muscle, not "trapbar"; "pull" is not "pullover")
    const prefixes = last && !index.postings.has(t) ? prefixMatches(index, t) : [];
    const cap = index.postings.has(t) ? idf(index, t) : undefined;
    if (index.postings.has(t)) alts.push({ terms: [t], weight: 1 });
    for (const s of index.synonyms.get(t) ?? []) if (usable(s)) alts.push({ ...s, cap });
    // an unknown word: a prefix while typing the last word, else the nearest words within the typo budget
    if (!index.postings.has(t) && !prefixes.length) {
      const near = fuzzy(index, t);
      if (near.length) {
        corrected = index.surface.get(near[0]) ?? near[0];
        for (const n of near) {
          alts.push({ terms: [n], weight: 0.75 });
          for (const s of index.synonyms.get(n) ?? []) if (usable(s)) alts.push({ terms: s.terms, weight: s.weight * 0.75 });
        }
      }
    }
    for (const p of prefixes) alts.push({ terms: [p], weight: 0.6 });
    return { word: w, alts, corrected };
  });
}

function idf(index: LibraryIndex, t: string): number {
  const n = index.postings.get(t)?.docs.length ?? 0;
  return Math.log(1 + (index.docs.length - n + 0.5) / (n + 0.5));
}

/** Per-document score for one group: the best of its alternatives (a synonym never double-counts). */
function scoreGroup(index: LibraryIndex, g: Group, out: Float64Array, hit: Uint8Array): void {
  const best = new Map<number, number>();
  for (const a of g.alts) {
    // a multi-term alternative ("romanian deadlift") scores only where every term is present
    const per = new Map<number, number>();
    let first = true;
    for (const t of a.terms) {
      const p = index.postings.get(t);
      if (!p) { per.clear(); break; }
      const w = a.cap === undefined ? idf(index, t) : Math.min(a.cap, idf(index, t));
      const next = new Map<number, number>();
      for (let i = 0; i < p.docs.length; i++) {
        const d = p.docs[i];
        if (!first && !per.has(d)) continue;
        const tf = p.tf[i];
        const s = w * (tf * (BM25_K1 + 1)) / (tf + BM25_K1 * (1 - BM25_B + BM25_B * index.docLen[d] / index.avgLen));
        next.set(d, (per.get(d) ?? 0) + s);
      }
      per.clear();
      for (const [d, s] of next) per.set(d, s);
      first = false;
    }
    for (const [d, s] of per) {
      const v = (s / a.terms.length) * a.weight;
      if (v > (best.get(d) ?? 0)) best.set(d, v);
    }
  }
  for (const [d, v] of best) { out[d] += v; hit[d]++; }
}

/** Who may see an entry at all: approved (drafts too for a coach who opted in), never rejected, youth rules applied.
 *  PLAT-P08: exported so the on-device copy of the library (/api/library/all) holds exactly what search would show. */
export function visibleTo(e: LibraryExercise, opts: Pick<SearchOptions, 'drafts' | 'youth'>): boolean {
  if (!opts.drafts && e.review.status !== 'approved') return false;
  if (e.review.status === 'rejected') return false;
  if (opts.youth && !e.youthOk) return false;
  return true;
}

function passes(index: LibraryIndex, d: number, f: SearchFilters, opts: SearchOptions, skip?: FacetKey | 'lowLoad'): boolean {
  const e = index.docs[d];
  if (!visibleTo(e, opts)) return false;
  if (f.ids && !f.ids.includes(e.id)) return false;
  if (f.notCategory?.includes(e.category)) return false;
  if (f.notEquipment?.length && e.equipment.some((x) => f.notEquipment!.includes(x))) return false;
  for (const k of FACET_KEYS) {
    if (k === skip) continue;
    const want = f[k];
    if (k === 'equipment' && f.equipmentOnly) {
      // "only what I have" — an empty list means bodyweight
      const have = new Set(want ?? []);
      if (!e.equipment.every((x) => have.has(x) || AMBIENT.has(x))) return false;
      continue;
    }
    if (!want || !want.length) continue;
    const vals = index.facetVals[k][d];
    if (!vals.some((v) => want.includes(v))) return false;
  }
  if (skip !== 'lowLoad' && f.lowLoad?.length && !f.lowLoad.every((j) => (e.lowLoad as string[]).includes(j))) return false;
  return true;
}

const emptyFacets = (): Record<FacetKey, FacetValue[]> => Object.fromEntries(FACET_KEYS.map((k) => [k, []])) as unknown as Record<FacetKey, FacetValue[]>;

/** The search. `q` may be empty (browse by filters). */
export function search(index: LibraryIndex, q: string, filters: SearchFilters = {}, opts: SearchOptions = {}): SearchResponse {
  const now = opts.now ?? Date.now;
  const t0 = now();
  const groups = parseQuery(index, q);
  const n = index.docs.length;
  const score = new Float64Array(n);
  const hitCount = new Uint8Array(n);
  let textMatch: Uint8Array | null = null;
  let fallback: SearchResponse['fallback'] = 'none';
  const corrected: Record<string, string> = {};
  for (const g of groups) if (g.corrected && g.corrected !== g.word) corrected[g.word] = g.corrected;

  const live = groups.filter((g) => g.alts.length);
  if (groups.length) {
    for (const g of live) scoreGroup(index, g, score, hitCount);
    // min-should-match over the words the index can read: all of them for one or two words, all but one beyond that
    const need = live.length <= 2 ? live.length : live.length - 1;
    textMatch = new Uint8Array(n);
    let any = 0;
    for (let d = 0; d < n; d++) if (need > 0 && hitCount[d] >= need) { textMatch[d] = 1; any++; }
    if (!any) {
      for (let d = 0; d < n; d++) if (hitCount[d] > 0) { textMatch[d] = 1; any++; }
      if (any) fallback = 'any-term';
    }
    // a word that names a goal lifts the entries that carry it ("vert" is vertical-jump work, not "Vertical Swing")
    const goalsNamed = [...new Set(groups.map((g) => GOAL_WORDS[stem(g.word)] ?? (g.corrected ? GOAL_WORDS[stem(g.corrected)] : undefined)).filter((x): x is string => !!x))];
    if (goalsNamed.length) {
      for (let d = 0; d < n; d++) {
        if (!textMatch[d]) continue;
        const has = index.docs[d].goals.filter((g) => goalsNamed.includes(g)).length;
        score[d] *= has ? GOAL_LIFT ** has : GOAL_MISS;
      }
    }
    const patternsNamed = new Set(groups.map((g) => PATTERN_WORDS[stem(g.word)]).filter((x): x is string => !!x));
    if (patternsNamed.size) for (let d = 0; d < n; d++) if (textMatch[d] && patternsNamed.has(index.docs[d].pattern)) score[d] *= PATTERN_LIFT;
    // phrase boosts on the name
    const phrase = terms(q).join(' ');
    if (phrase.length >= 3) {
      for (let d = 0; d < n; d++) {
        if (!textMatch[d]) continue;
        const name = index.names[d];
        if (name === phrase) score[d] *= 3;
        else if (name.startsWith(phrase)) score[d] *= 1.6;
        else if (name.includes(phrase)) score[d] *= 1.3;
      }
    }
    // a query's long tail (one weak word in the cues text) is noise, not a result: keep hits within reach of the best
    let top = 0;
    for (let d = 0; d < n; d++) if (textMatch[d] && score[d] > top) top = score[d];
    for (let d = 0; d < n; d++) if (textMatch[d] && score[d] < top * SCORE_FLOOR) textMatch[d] = 0;
  }

  const boost = new Set(opts.boostGoals ?? []);
  const prefer = opts.preferLevel ? levelRank(opts.preferLevel) : null;
  const matched: number[] = [];
  for (let d = 0; d < n; d++) {
    if (textMatch && !textMatch[d]) continue;
    if (!passes(index, d, filters, opts)) continue;
    const e = index.docs[d];
    if (boost.size) score[d] += e.goals.filter((g) => boost.has(g)).length * 0.8;
    // the first primary muscle is what the entry is FOR; the others it trains too
    if (opts.boostPrimary?.length) score[d] += e.primaryMuscles.reduce((s, m, i) => s + (opts.boostPrimary!.includes(m) ? (i === 0 ? 1.5 : 0.6) : 0), 0);
    if (prefer !== null) score[d] -= Math.abs(levelRank(e.level) - prefer) * 0.5;
    matched.push(d);
  }
  const textless = !groups.length;
  matched.sort((a, b) => (textless && !boost.size && prefer === null && !opts.boostPrimary?.length
    ? levelRank(index.docs[a].level) - levelRank(index.docs[b].level) || index.docs[a].name.localeCompare(index.docs[b].name)
    : score[b] - score[a] || index.docs[a].name.length - index.docs[b].name.length || index.docs[a].id.localeCompare(index.docs[b].id)));

  // facets: each counted with every other filter applied
  const facets = emptyFacets();
  for (const k of FACET_KEYS) {
    const counts = new Map<string, number>();
    for (let d = 0; d < n; d++) {
      if (textMatch && !textMatch[d]) continue;
      if (!passes(index, d, filters, opts, k)) continue;
      for (const v of new Set(index.facetVals[k][d])) counts.set(v, (counts.get(v) ?? 0) + 1);
    }
    facets[k] = [...counts].map(([value, count]) => ({ value, label: facetLabel(k, value), count })).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
  }

  // zero-result recovery: which single filter to relax
  const relaxations: Relaxation[] = [];
  if (!matched.length) {
    for (const k of [...FACET_KEYS, 'lowLoad' as const]) {
      const active = k === 'lowLoad' ? filters.lowLoad?.length : k === 'equipment' && filters.equipmentOnly ? 1 : filters[k]?.length;
      if (!active) continue;
      let c = 0;
      for (let d = 0; d < n; d++) if ((!textMatch || textMatch[d]) && passes(index, d, filters, opts, k)) c++;
      if (c) relaxations.push({ filter: k, count: c });
    }
    relaxations.sort((a, b) => b.count - a.count);
  }

  const didYouMean = Object.keys(corrected).length
    ? words(q).map((w) => corrected[w] ?? w).join(' ')
    : null;
  const offset = Math.max(0, opts.offset ?? 0);
  const limit = Math.min(100, Math.max(1, opts.limit ?? 24));
  const scored = !(textless && !boost.size && prefer === null && !opts.boostPrimary?.length);
  const ranked = opts.group === false ? matched.map((d) => ({ rep: d, members: [d] })) : groupHits(index, matched, score, scored);
  if (scored && ranked.length > 1) diversify(index, ranked, score);
  if (opts.demosFirst && ranked.length > 1) demosFirstOrder(index, ranked, score, scored);
  const round = (d: number) => Math.round(score[d] * 1000) / 1000;
  return {
    query: q, total: matched.length, groups: ranked.length,
    hits: ranked.slice(offset, offset + limit).map((g) => ({
      entry: index.docs[g.rep], score: round(g.rep),
      variants: g.members.filter((d) => d !== g.rep).map((d) => index.docs[d]),
    })),
    facets, didYouMean, corrected, fallback, relaxations, tookMs: now() - t0,
  };
}

interface RankedGroup { rep: number; members: number[] }

/**
 * Variants under their base: groups in the order of their best member; the base represents the group unless a variant
 * scores clearly better (REP_SHARE) — "paused goblet squat" shows the paused one, "goblet squat" shows the base.
 */
function groupHits(index: LibraryIndex, matched: readonly number[], score: Float64Array, scored: boolean): RankedGroup[] {
  const order: number[] = [];
  const members = new Map<number, number[]>();
  for (const d of matched) {
    const g = index.groupOf[d];
    let m = members.get(g);
    if (!m) { m = []; members.set(g, m); order.push(g); }
    m.push(d);
  }
  return order.map((g) => {
    const m = members.get(g)!;
    const best = m[0];
    const rep = m.includes(g) && (!scored || score[g] >= REP_SHARE * score[best]) ? g : best;
    return { rep, members: [rep, ...m.filter((d) => d !== rep)] };
  });
}

/**
 * The diversity penalty: walking the top 10, a group whose family already holds an earlier place competes with its
 * score lowered by DIVERSITY × the best score per earlier place, so one family cannot take the whole first screen. Past
 * the top 10 the order is the plain score order.
 */
function diversify(index: LibraryIndex, ranked: RankedGroup[], score: Float64Array): void {
  const top = Math.abs(score[ranked[0].rep]) || 1;
  const seen = new Map<string, number>();
  const window = Math.min(ranked.length, DIVERSE_TOP * 4);
  for (let i = 0; i < Math.min(DIVERSE_TOP, ranked.length); i++) {
    let pick = i;
    let bestAdj = -Infinity;
    for (let j = i; j < window; j++) {
      const fam = index.docs[ranked[j].rep].family;
      const adj = score[ranked[j].rep] - DIVERSITY * top * (seen.get(fam) ?? 0);
      if (adj > bestAdj) { bestAdj = adj; pick = j; }
    }
    if (pick !== i) { const [g] = ranked.splice(pick, 1); ranked.splice(i, 0, g); }
    const fam = index.docs[ranked[i].rep].family;
    seen.set(fam, (seen.get(fam) ?? 0) + 1);
  }
}
