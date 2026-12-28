/**
 * lib/mirror-loop/wording.ts — quality pass 6, item #46: THE WORDS THE MIRROR AND COACHING SCREENS MAY USE.
 *
 * The plan's rule: say "postural assessment", never "diagnosis" or "medical". The same line the share cards already hold
 * (lib/share/screen.ts: performance and movement only), applied to FEL's own copy.
 *
 * TWO READS:
 *   bannedIn(text)       every banned word in a line of copy, whatever surrounds it. New copy written in this pass must be clean.
 *   claimsIn(text)       the banned words that are a CLAIM. A line that says what the screen is NOT ("This is not a medical exam",
 *                        "This isn't a diagnosis") or that sends the athlete to a professional ("see a medical professional") is the
 *                        owner's own safety copy and is not a claim; nor is the coach screen's heads-up that a cue "reads as
 *                        medical language". The sweep over the existing screens uses this read.
 *
 * WHO READS IT TODAY: only tests (the copy of crews, hype, solo tournaments, city events and city people is held to
 * BANNED_WORDING). The sweep over the existing Mirror and coaching screens named above has not been landed.
 *
 * Pure. No network, no storage.
 */

/** What FEL calls a camera screen of how someone stands and moves. */
export const ASSESSMENT_NAME = 'postural assessment';

/** Banned in Mirror and coaching copy: the words of practising medicine. */
export const BANNED_WORDING: readonly RegExp[] = [
  /\bdiagnos(?:is|es|e|ed|ing|tic|tics)\b/gi,
  /\bmedical(?:ly)?\b/gi,
  /\bmedicine\b/gi,
  /\btreatments?\b/gi,
  /\btherap(?:y|ies|ist|ists|eutic)\b/gi,
  /\bcur(?:e|es|ed|ing)\b/gi,
  /\brehab(?:s|ilitate|ilitates|ilitation)?\b/gi,
  /\bclinical(?:ly)?\b/gi,
];

export interface WordingHit { word: string; at: number }

/** Every banned word in `text`, in order. */
export function bannedIn(text: string): WordingHit[] {
  const hits: WordingHit[] = [];
  for (const re of BANNED_WORDING) for (const m of text.matchAll(new RegExp(re.source, re.flags))) hits.push({ word: m[0], at: m.index ?? 0 });
  return hits.sort((a, b) => a.at - b.at);
}

/** A line that says what the screen is not: the banned word follows a "not" in the same sentence. */
const NEGATION = /\b(?:not|isn['’]?t|isn&apos;t|never|no|cannot|can['’]?t|don['’]?t|doesn['’]?t|does not|without|nor|instead of)\b[^.!?]*$/i;
/** A line that sends the athlete to someone qualified: "see a medical professional", "get medical help". */
const REFERRAL = /^medical(?:ly)?\s+(?:professional|professionals|pro|pros|help|care|advice|attention|provider|emergency|clearance|doctor)\b/i;
const REFERRAL_BEFORE = /\b(?:see|ask|talk to|check with|cleared by|clearance from|from)\s+(?:a|an|your|the)?\s*(?:doctor|physician|clinician|physio|physiotherapist|physical therapist|therapist|medical professional)\b[^.!?]*$/i;

/** A line that warns a coach their own wording reads as one of these words (the cue screen's heads-up): a guard, not a claim. */
const FLAGS_WORDING = /\breads? as\b[^.!?]*$/i;

/** The banned words in `text` that are a claim: not a "this is not ..." line, not a referral to a professional. */
export function claimsIn(text: string): WordingHit[] {
  return bannedIn(text).filter((h) => {
    const before = text.slice(0, h.at);
    const from = text.slice(h.at);
    if (NEGATION.test(before)) return false;
    if (FLAGS_WORDING.test(before)) return false;
    if (REFERRAL.test(from)) return false;
    if (REFERRAL_BEFORE.test(before + h.word)) return false;
    return true;
  });
}

/** True when copy written in this pass may ship: no banned word at all. */
export const cleanWording = (text: string): boolean => bannedIn(text).length === 0;
