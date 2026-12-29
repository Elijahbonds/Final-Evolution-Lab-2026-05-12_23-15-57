// MOMENT TEXT: ONE RULE (owner, decision card 2026-12-28: "One rule: cyan call, green success, yellow points", always on a plate).
//
// Moment text is the mode's big passing line: AND ONE, +3, TOUCHDOWN!, WAVE 2, a dive prompt. Before this, each host picked the
// colour (cyan in 8 hosts, yellow in 5, green in 3, white in 2) and four drew it with no plate. Now the colour says what KIND of
// line it is, the same in every mode, and it always sits on the HUD's dark plate so it reads on every court:
//
//   call     cyan    the line tells you what happened or what to do (AND ONE!, YOUR BALL, WAVE 2, WRONG WAY, MISS)
//   success  green   the line says you got it right, and names no number (PERFECT!, GREEN!, TOUCHDOWN!, CORRECT, SAVED!, HIT!)
//   points   yellow  the line pays: it carries a "+N" (SWISH +3, RING! +250), or the host says the line IS the result (412 FT)
//
// A host hands HudBanner the text. One site can carry hundreds of different lines (the 1v1's banner has over 80), so the kind is
// read from the WORDS here, in this one file; a host whose line has one fixed meaning states it (`kind="points"`).
// Pure: no React, no DOM.
import type { HudTone } from './tokens';

export type HudMomentKind = 'call' | 'success' | 'points';
export const HUD_MOMENT_KINDS: readonly HudMomentKind[] = ['call', 'success', 'points'];

/** THE rule: the tone each kind is drawn in. cyan / green / yellow are the theme's --fel-cyan, --fel-emerald, --fel-gold. */
export const HUD_MOMENT_TONE: Record<HudMomentKind, HudTone> = { call: 'you', success: 'good', points: 'score' };

/** A paid amount: "+3", "+1,250", "+12.5". Not a time penalty ("+3s"), not a rate ("+15%"), not "800+". */
const PAID = /(?:^|[\s·—(])\+\d[\d,.]*(?![\d,.]*(?:%|s\b))/i;
/** The line is about the other side (THEY SCORE, THEIR TIP IN!, RIVAL …): never your success, never your points. */
const THEIRS = /^(?:THEY|THEIR|RIVAL)\b/i;
/**
 * The words that say "you got it right" wherever they appear. A word is here only if it means the player's success in the
 * modes that say it; GOAL counts only with its "!" (the skate park's "GOAL: …" names a task).
 *
 * Owner, decision card 2026-12-29 ("Green: they're successes"): SAVED!, SAVED IT!, STRIKE!, HIT! and CRUSHED! joined the list;
 * each counts only with its "!" (SAVED with none is your own kick saved in the shoot-out; "STRIKE — LOOKING" and "DIRECT HIT —"
 * are calls). Where one of them is the OTHER side's in a host, that host is named in MOMENT_THEIRS_IN and the line stays a call.
 */
export const MOMENT_SUCCESS_WORDS = ['PERFECT', 'GREEN!', 'GOAL!', 'TOUCHDOWN', 'CORRECT', 'CLEAR', 'CLEARED', 'CLEAN', 'NEW BEST', 'NEW RECORD', 'SAVED!', 'SAVED IT!', 'STRIKE!', 'HIT!', 'CRUSHED!'] as const;
const SUCCESS = new RegExp(`(?:^|[^A-Z])(?:${MOMENT_SUCCESS_WORDS.map((w) => w.replace(/[!]/g, '\\$&').replace(/ /g, '\\s+')).join('|')})(?![A-Z])`, 'i');

/**
 * THE OTHER SIDE'S LINES, BY HOST. A line here carries a success word and is NOT the player's in that host, so it stays a call
 * (cyan). Read from the modes (lib/babylon/modes/carnivalEvents.ts, 2026-12-29):
 *   carnival  SAVED!  Hot Shot: the keeper saved YOUR shot (`else if (saved)` in decide(), beside your goal's confetti);
 *             HIT!    the karate event: the rival's unanswered wind-up lands on YOU (your body plays the hit reaction).
 *   timing    PARRIED CLEAR — SAVED   the breakaway (lib/babylon/modes/precisionModes.ts): the keeper parried YOUR strike
 *             (resolveKick 'saved', the stands groan). It read as a success by its CLEAR since 2026-12-28: found 2026-12-29.
 * The host hands HudBanner its name (`host="carnival"`); a host that is not here has no such line. Exact lines, not words: the
 * carnival's own "PERFECT! +3" is untouched, and the shoot-out's "SAVED!" (YOUR save, as the keeper) stays green.
 */
export const MOMENT_THEIRS_IN: Readonly<Record<string, readonly string[]>> = { carnival: ['SAVED!', 'HIT!'], timing: ['PARRIED CLEAR — SAVED'] };

/** The kind of a moment line, read from its words. Not a string, or empty: a call. `host` is the host's name in
 *  MOMENT_THEIRS_IN, where the same words are the other side's. */
export function momentKind(text: unknown, host?: string): HudMomentKind {
  const t = typeof text === 'string' ? text.trim() : typeof text === 'number' ? String(text) : '';
  if (!t || THEIRS.test(t)) return 'call';
  if (host && MOMENT_THEIRS_IN[host]?.includes(t.toUpperCase())) return 'call';
  if (PAID.test(t)) return 'points';
  if (SUCCESS.test(t)) return 'success';
  return 'call';
}

/** The tone a moment line is drawn in: the stated kind's, or the kind its words say. For the few places that draw the mode's
 *  line with another piece than HudBanner (a chip in a row, a line in a score column) and still follow the rule. */
export const hudMomentTone = (text: unknown, kind?: HudMomentKind, host?: string): HudTone => HUD_MOMENT_TONE[kind ?? momentKind(text, host)];
