// What the PUBLIC is shown of an unfinished page (owner 2026-12-26: "Hide the unfinished sections").
//
// /team, /work-with-us, /press and /media-kit drew the owner's open blanks in plain sight: yellow [OWNER: …] markers in the approved copy,
// a red "EXAMPLE — draft rate pending…" bar across the top, red EXAMPLE / Unconfirmed badges, example prices and "pending confirmation"
// lines. That was the 2026-10-16 call ("PLACEHOLDER copy … LEAVE AS IS"); this one replaces it. A section that still holds a blank is
// not drawn for the public; the signed-in admin sees every page exactly as before, markers and all, so the owner can find what is left.
//
// Nothing is deleted or rewritten: lib/creator/creatorCatalog.ts keeps every word and every flag, and the rule here only READS them, so
// a section comes back by itself the moment its blank is filled. No words are invented for a hidden section (each page still has
// finished content of its own). Pure: the pages and the tests call the same functions.
//
// SENTENCES (owner 2026-12-26, later the same day: "Hide only the sentence with the blank"). A copy paragraph was hidden whole when any
// blank was open in it, so /media-kit also lost finished sentences ("We don't run ads… never player data"). A paragraph is now read a
// sentence at a time: the public is shown the finished sentences, in order, word for word; a sentence that holds a blank, an EXAMPLE, a
// "pending confirmation" or a placeholder marker is not drawn; a paragraph with no finished sentence is not drawn at all, as before.
// The structured sections (bio, highlights, past partners, packages) are still shown or hidden whole.
//
// HELD SENTENCES (owner, decision card 2026-12-26: "Hide until you rewrite"): two finished sentences that read oddly alone are also
// not drawn for the public, by name (OWNER_HELD_SENTENCES below).
import { ownerBlanks, type CopyPart, type CreatorProfile, type MediaKit } from './creatorCatalog';

/**
 * Who sees the owner's markers: the same rule as the admin pages (lib/admin/requireAdmin.ts: role === 'admin' and nothing else).
 * A signed-out visitor, a player and a coach are the public.
 */
export function seesOwnerMarks(viewer: { role?: string | null } | null | undefined): boolean {
  return viewer?.role === 'admin';
}

/** Is this approved copy finished (no blank left in it)? */
export function copyFinished(parts: readonly CopyPart[]): boolean {
  return ownerBlanks(parts).length === 0;
}

// ── sentences ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
/** One blank stands in the text as this character while it is split (a private-use code point: no copy holds one, and a blank's
 *  own words, full stops and all, are never read for a sentence end). */
const BLANK = '\uE000';
/** A full stop after one of these is not the end of a sentence ("e.g. a venue", "Dr. Bonds"). Lower case, without the last stop. */
const ABBREVIATIONS = new Set(['e.g', 'i.e', 'etc', 'vs', 'cf', 'mr', 'mrs', 'ms', 'dr', 'prof', 'st', 'jr', 'sr', 'no', 'inc', 'ltd', 'co', 'approx', 'est', 'fig', 'u.s', 'u.k', 'a.m', 'p.m']);
const CLOSERS = '"\'\u201D\u2019)]';
const OPENERS = '"\'\u201C\u2018([';

/** Where sentences end in `text` (the index just past each one's last character, trailing spaces included). Errs toward NOT splitting:
 *  two sentences read as one are hidden together if either holds a blank, which never shows the public a marker. */
function sentenceEnds(text: string): number[] {
  const ends: number[] = [];
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c !== '.' && c !== '!' && c !== '?') continue;
    let j = i + 1;
    while (j < text.length && (text[j] === '.' || text[j] === '!' || text[j] === '?')) j++;          // "?!", "..."
    while (j < text.length && CLOSERS.includes(text[j])) j++;                                         // the stop inside a quote or a bracket
    if (j < text.length && !/\s/.test(text[j])) { i = j - 1; continue; }                              // 2.5, fel.app, "policy." + a blank: not an end
    let k = j; while (k < text.length && /\s/.test(text[k])) k++;
    if (k < text.length) {
      const next = text[k];
      const starts = next === BLANK || OPENERS.includes(next) || /[0-9]/.test(next) || (next.toLowerCase() !== next.toUpperCase() && next === next.toUpperCase());
      if (!starts) { i = j - 1; continue; }                                                           // a lower-case word follows: the sentence goes on
      if (c === '.' && j === i + 1) {
        const word = /([A-Za-z][A-Za-z.]*)$/.exec(text.slice(0, i))?.[1] ?? '';
        if (ABBREVIATIONS.has(word.toLowerCase()) || /^[A-Za-z]$/.test(word)) { i = j - 1; continue; }   // "e.g. Nike", "J. Smith"
      }
    }
    ends.push(k); i = k - 1;
  }
  if (!ends.length || ends[ends.length - 1] < text.length) ends.push(text.length);
  return ends;
}

/** The copy as sentences, each with its own parts (text and blanks, in order). Nothing is dropped: joined back they are the copy. */
export function copySentences(parts: readonly CopyPart[]): CopyPart[][] {
  const blanks: { owner: string }[] = [];
  const text = parts.map((p) => (typeof p === 'string' ? p.split(BLANK).join('') : (blanks.push(p), BLANK))).join('');
  const out: CopyPart[][] = [];
  let from = 0, b = 0;
  for (const end of sentenceEnds(text)) {
    const sentence: CopyPart[] = [];
    for (const piece of text.slice(from, end).split(new RegExp(`(${BLANK})`))) { if (piece === BLANK) sentence.push(blanks[b++]); else if (piece) sentence.push(piece); }
    if (sentence.length) out.push(sentence);
    from = end;
  }
  return out;
}

/**
 * OWNER-HELD SENTENCES (owner, decision card 2026-12-26: "Hide until you rewrite"). Finished sentences that read oddly once the
 * sentences around them are hidden, so the owner holds them back from the public until they are rewritten. An explicit list, matched
 * word for word: no rule guesses at what "reads oddly". The admin still sees them, and the catalog keeps every word.
 * TO RELEASE ONE: rewrite it in lib/creator/creatorCatalog.ts (it no longer matches) or delete its line here.
 */
export const OWNER_HELD_SENTENCES: readonly string[] = [
  // /press, the About paragraph: with its neighbours hidden it stood alone under the heading, pointing at books that are above it.
  'The books behind it are below.',
  // /team: it repeated the line just above it on the page.
  'The people building Final Evolution Lab.',
];

/** The words of a sentence (a blank reads as nothing). */
const sentenceText = (sentence: readonly CopyPart[]): string => sentence.map((p) => (typeof p === 'string' ? p : '')).join('');

/** May the public read this sentence? Not while it holds a blank, an EXAMPLE, a pending line or a marker; not if it has no words. */
export function sentenceFinished(sentence: readonly CopyPart[]): boolean {
  if (ownerBlanks(sentence).length > 0) return false;
  const t = sentenceText(sentence).trim();
  if (!/[\p{L}\p{N}]/u.test(t)) return false;                                  // "." left over between two blanks
  if (OWNER_HELD_SENTENCES.includes(t)) return false;                          // held by the owner until rewritten
  return !(/\bEXAMPLE\b/i.test(t) || /\[\s*(OWNER|PLACEHOLDER)\b/i.test(t) || linePending(t));
}

/** What the public reads of a copy paragraph: its finished sentences, in order, word for word, one space between them. Empty when
 *  there is none (the paragraph is then not drawn). */
export function publicCopyText(parts: readonly CopyPart[]): string {
  return copySentences(parts).filter(sentenceFinished).map((s) => sentenceText(s).trim()).join(' ');
}

/** Is every sentence of this copy the public's to read (so it is drawn as it is written, part for part)? */
export function copyWhollyPublic(parts: readonly CopyPart[]): boolean {
  return copySentences(parts).every(sentenceFinished);
}

/** A line the catalog holds until the owner writes the real one ("… pending confirmation.", an empty line). */
export function linePending(text: string | null | undefined): boolean {
  const t = (text ?? '').trim();
  return t === '' || /\bpending confirmation\b/i.test(t) || /\bplaceholder\b/i.test(t);
}

export interface MediaKitShown {
  /** The profile's bio line (the name, the photo and Inquire are always drawn). */
  bio: boolean;
  highlights: boolean;
  partners: boolean;
  /** The packages to draw; none = the section is not drawn. */
  packages: MediaKit['packages'];
}

/** The media kit's sections for this viewer. The owner's view is everything, as the page drew it before. (The audience numbers are
 *  the page's own older rule and stay with it: hidden from everyone while they are a fixture, TRY-AGE-PLACEHOLDER-1.) */
export function mediaKitShown(kit: MediaKit, profile: CreatorProfile | undefined, owner: boolean): MediaKitShown {
  if (owner) return { bio: true, highlights: true, partners: true, packages: kit.packages };
  return {
    bio: !linePending(profile?.bio),
    highlights: !kit.highlightsArePlaceholder && kit.highlights.some((h) => !linePending(h)),
    partners: kit.partnersConfirmed && kit.pastPartners.length > 0,
    packages: kit.packages.filter((p) => !p.priceIsExample),
  };
}
