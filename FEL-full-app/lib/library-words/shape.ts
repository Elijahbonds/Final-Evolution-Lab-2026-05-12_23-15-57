/**
 * lib/library-words/shape.ts — the shape of a rewritten exercise's words, their sources and their approval.
 * (owner, 2026-12-26: "I rewrite per exercise with sources, you or a coach approve batches"; reviewer: "Just me for now".)
 *
 * GROUNDWORK. No words have been written: there is no data file yet, and nothing imports this folder. The pipeline is
 * docs/LIBRARY-WORDS-PIPELINE.md. This folder is NOT lib/library (the library lane's): it reads nothing from it and
 * changes nothing in it.
 *
 * THE ONE RULE THAT MATTERS: unapproved words never render publicly. `publicWords(row)` is the only way to take text
 * out of a row for a player's screen, and it gives null unless the row is approved, by a named reviewer, with sources
 * that were opened, and the text is still the text that was approved (a hash). Change one letter after approval and
 * the row is a draft again.
 *
 * Pure: no DOM, no database, no file system. The hash is a small non-cryptographic one, used only to notice a change.
 */

/** The words an exercise shows. The same fields the library entry has (lib/library/types.ts LibraryExercise). */
export interface ExerciseWords {
  setup: string;
  cues: string[];
  faults: { fault: string; fix: string }[];
  cautions: string[];
}

/** How strong a source is. See docs/LIBRARY-WORDS-PIPELINE.md "Source rules". */
export const SOURCE_TIERS = ['A', 'B', 'C'] as const;
export type SourceTier = (typeof SOURCE_TIERS)[number];

/** Which part of the words a source supports. */
export const SUPPORTS = ['setup', 'cues', 'faults', 'cautions'] as const;
export type Supports = (typeof SUPPORTS)[number];

export interface Citation {
  tier: SourceTier;
  /** The work's title, as published. */
  title: string;
  /** People or the body that published it. */
  authors: string;
  year: number;
  /** Journal, publisher or body. */
  publishedBy: string;
  /** Where to find it: a DOI, a stable link, or an edition and page. */
  locator: string;
  /** Which lines this source stands behind. */
  supports: Supports[];
  /** In the writer's own words: what the source says that the lines rely on. Never copied text. */
  note: string;
  /** The writer opened the source and read the part relied on. False blocks approval. */
  opened: boolean;
  /** The day it was opened, YYYY-MM-DD. */
  openedOn: string | null;
}

export const WORDS_STATUSES = ['draft', 'ready', 'approved', 'changes', 'rejected'] as const;
export type WordsStatus = (typeof WORDS_STATUSES)[number];

/** One exercise's rewrite. One row per exercise per batch. */
export interface WordsRow {
  /** The library entry's id (its slug). */
  exerciseId: string;
  /** The approval batch (docs/LIBRARY-DRAFT-BATCHES.md). */
  batch: string;
  words: ExerciseWords;
  citations: Citation[];
  status: WordsStatus;
  /** Who wrote the draft: 'agent' or a person's name. */
  writtenBy: string;
  /** Who approved it. Today only the owner may. null until approved. */
  reviewer: string | null;
  /** The day of approval, YYYY-MM-DD. null until approved. */
  approvedOn: string | null;
  /** wordsHash(words) at the moment of approval. null until approved. */
  approvedHash: string | null;
  /** The reviewer's note when the status is 'changes' or 'rejected'. */
  reviewNote?: string;
}

/** Who may approve. The owner's answer: "Just me for now". A coach is added here, on purpose, when one is named. */
export const REVIEWERS: readonly string[] = ['owner'];

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const text = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0;

/** A stable text form of the words, so the same words always hash the same. */
export function wordsText(w: ExerciseWords): string {
  return JSON.stringify([w.setup, w.cues, w.faults.map((f) => [f.fault, f.fix]), w.cautions]);
}

/** A change detector (FNV-1a, 32 bit, as 8 hex digits). Not a security feature. */
export function wordsHash(w: ExerciseWords): string {
  let h = 0x811c9dc5;
  const s = wordsText(w);
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(16).padStart(8, '0');
}

function wordsProblems(w: unknown): string[] {
  const out: string[] = [];
  const x = w as Partial<ExerciseWords> | null;
  if (!x || typeof x !== 'object') return ['words: missing'];
  if (!text(x.setup)) out.push('words.setup: empty');
  if (!Array.isArray(x.cues) || x.cues.length < 1 || x.cues.length > 3 || !x.cues.every(text)) out.push('words.cues: 1 to 3 lines, none empty');
  if (!Array.isArray(x.faults) || !x.faults.every((f) => f && text(f.fault) && text(f.fix))) out.push('words.faults: each needs a fault and a fix');
  if (!Array.isArray(x.cautions) || !x.cautions.every(text)) out.push('words.cautions: no empty line');
  return out;
}

function citationProblems(c: unknown, i: number): string[] {
  const out: string[] = [];
  const x = c as Partial<Citation> | null;
  const at = `citations[${i}]`;
  if (!x || typeof x !== 'object') return [`${at}: missing`];
  if (!(SOURCE_TIERS as readonly unknown[]).includes(x.tier)) out.push(`${at}.tier: A, B or C`);
  for (const k of ['title', 'authors', 'publishedBy', 'locator', 'note'] as const) if (!text(x[k])) out.push(`${at}.${k}: empty`);
  if (typeof x.year !== 'number' || !Number.isInteger(x.year) || x.year < 1950 || x.year > 2100) out.push(`${at}.year: a year`);
  if (!Array.isArray(x.supports) || x.supports.length === 0 || !x.supports.every((s) => (SUPPORTS as readonly unknown[]).includes(s))) out.push(`${at}.supports: at least one of ${SUPPORTS.join(', ')}`);
  if (typeof x.opened !== 'boolean') out.push(`${at}.opened: true or false`);
  if (x.opened === true && !(typeof x.openedOn === 'string' && DAY.test(x.openedOn))) out.push(`${at}.openedOn: the day it was opened`);
  return out;
}

/** Every problem with a row's shape. [] means the shape is sound (it says nothing about approval). */
export function rowProblems(row: unknown): string[] {
  const r = row as Partial<WordsRow> | null;
  if (!r || typeof r !== 'object') return ['row: missing'];
  const out: string[] = [];
  if (!text(r.exerciseId)) out.push('exerciseId: empty');
  if (!text(r.batch)) out.push('batch: empty');
  if (!text(r.writtenBy)) out.push('writtenBy: empty');
  if (!(WORDS_STATUSES as readonly unknown[]).includes(r.status)) out.push(`status: one of ${WORDS_STATUSES.join(', ')}`);
  out.push(...wordsProblems(r.words));
  if (!Array.isArray(r.citations)) out.push('citations: a list');
  else r.citations.forEach((c, i) => out.push(...citationProblems(c, i)));
  return out;
}

/**
 * Why a row may not be approved, or shown as approved. [] means it may. The rules:
 *   - the shape is sound;
 *   - at least one source, every source opened, and at least one of tier A or B;
 *   - the cues and the faults each have a source behind them (the two parts a player acts on);
 *   - cautions, when there are any, have a source behind them.
 */
export function approvalBlockers(row: WordsRow): string[] {
  const out = rowProblems(row);
  if (out.length) return out;
  const cs = row.citations;
  if (cs.length === 0) out.push('no source');
  if (cs.some((c) => c.opened !== true)) out.push('a source was not opened');
  if (cs.length > 0 && !cs.some((c) => c.tier === 'A' || c.tier === 'B')) out.push('no tier A or B source');
  const backed = (part: Supports) => cs.some((c) => c.opened === true && c.supports.includes(part));
  if (!backed('cues')) out.push('the cues have no source');
  if (row.words.faults.length > 0 && !backed('faults')) out.push('the faults have no source');
  if (row.words.cautions.length > 0 && !backed('cautions')) out.push('the cautions have no source');
  return out;
}

/** Is this row approved, and still exactly what was approved? */
export function isApproved(row: WordsRow | null | undefined): boolean {
  if (!row || row.status !== 'approved') return false;
  if (!row.reviewer || !REVIEWERS.includes(row.reviewer)) return false;
  if (typeof row.approvedOn !== 'string' || !DAY.test(row.approvedOn)) return false;
  if (approvalBlockers(row).length > 0) return false;
  return typeof row.approvedHash === 'string' && row.approvedHash === wordsHash(row.words);
}

/** THE ONLY DOOR to a player's screen: the words when approved, else null. Never a draft, never part of one. */
export function publicWords(row: WordsRow | null | undefined): ExerciseWords | null {
  if (!isApproved(row)) return null;
  const w = row!.words;
  return { setup: w.setup, cues: [...w.cues], faults: w.faults.map((f) => ({ fault: f.fault, fix: f.fix })), cautions: [...w.cautions] };
}

/** Approve a row. Only a named reviewer, only when nothing blocks it. Returns the new row, or the reasons it may not be. */
export function approve(row: WordsRow, reviewer: string, onDay: string): { ok: true; row: WordsRow } | { ok: false; why: string[] } {
  if (!REVIEWERS.includes(reviewer)) return { ok: false, why: ['not a named reviewer'] };
  if (!DAY.test(onDay)) return { ok: false, why: ['the day is not a date'] };
  if (row.status !== 'ready') return { ok: false, why: [`status is ${row.status}, not ready`] };
  const why = approvalBlockers(row);
  if (why.length) return { ok: false, why };
  return { ok: true, row: { ...row, status: 'approved', reviewer, approvedOn: onDay, approvedHash: wordsHash(row.words) } };
}
