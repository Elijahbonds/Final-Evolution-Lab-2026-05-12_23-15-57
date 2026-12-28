/**
 * lib/mirror-loop/plainCues.ts — quality pass 6, item #46: PLAIN-LANGUAGE CUES AND THE NEXT FOCUS, pure.
 *
 * Up to 3 wins and 1 to 2 next-focus cues, in everyday words. It is a postural assessment (lib/mirror-loop/wording.ts): it says
 * what the camera saw and what to work on next, and names no condition and no cause inside the body.
 *
 * WINS, best first: a measure that got better since last time (the reveal's own wins: never a Low-trust change), then a check
 * that read Green today with a trust that is not Low. FOCUS: the screen's own priorities (lib/screen/checks.ts: Red before
 * Yellow, at most TOP_PRIORITIES), each with the cue the screen already shows for it (cueOf: the owner's drafts). A screen with
 * nothing flagged gets one focus line: keep it and check again.
 *
 * Pure: no DOM, no network, no storage.
 */
import { GRADED_CHECKS, cueOf, type BandWord, type CheckId } from '@/lib/screen/PROPOSED-thresholds';
import { CHECK_MEANING } from '@/lib/screen/copy';
import type { TrustRow } from '@/lib/screen/trust-rows';
import { ASSESSMENT_NAME } from './wording';
import type { RevealRow } from './rescreenReveal';

export const MAX_WINS = 3;
export const MAX_FOCUS = 2;
export const MIN_FOCUS = 1;

/** What a Green read is, said as a win. One line per graded check. */
export const WIN_WORDS: Readonly<Record<string, string>> = {
  'ohs.kneeCave': 'Your knees stayed over your toes in the squat.',
  'ohs.forwardLean': 'Your chest stayed tall in the squat.',
  'ohs.armsForward': 'Your arms stayed overhead in the squat.',
  'ohs.heelLift': 'Your heels stayed down in the squat.',
  'ohs.depth': 'You reached good depth in the squat.',
  'ohs.lateralShift': 'Your weight stayed even on both feet.',
  'ktw.shinAngle': 'Your ankles bent well with the heel down.',
  'ktw.lrGap': 'Both ankles bent about the same.',
  'sls.kneeCave': 'Your knee stayed in line on one leg.',
  'sls.hipDrop': 'Your hips stayed level on one leg.',
  'sls.trunkLean': 'Your body stayed upright on one leg.',
  'sls.lrGap': 'Both legs moved about the same.',
  'jump.landingKneeCave': 'Your knees stayed in line when you landed.',
  'jump.stiffLanding': 'You landed soft, with your knees bending.',
  'jump.height': 'You jumped higher than last time.',
};

export const CUES_COPY = {
  title: `Your ${ASSESSMENT_NAME}`,
  wins: 'What went well',
  focus: 'Next focus',
  better: 'Better than last time.',
  keep: 'Nothing stood out today. Keep training and check again in a few weeks.',
  noWins: 'No clear wins were read this time. A brighter room and your whole body in the shot help the camera see you.',
  what: `A ${ASSESSMENT_NAME} shows how you stand and move on camera. It is a guide for training.`,
} as const;

export interface PlainLine { id: string; line: string; next?: string }
export interface WinsAndFocus { title: string; wins: PlainLine[]; focus: PlainLine[]; noWinsLine: string | null }

const lowTrust = (trust: readonly TrustRow[] | null | undefined, id: string): boolean => (trust ?? []).some((t) => t.id === id && t.level === 'low');

export function winsAndFocus(
  today: { checks: readonly { id: string; band: BandWord | null }[]; priorities?: readonly string[]; trust?: readonly TrustRow[] | null },
  revealRows: readonly RevealRow[] = [],
): WinsAndFocus {
  const wins: PlainLine[] = [];
  const add = (id: string, line: string) => { if (wins.length < MAX_WINS && !wins.some((w) => w.id === id)) wins.push({ id, line }); };
  // a change is a win only when the reveal says so (better today, trust not Low)
  for (const r of revealRows) if (r.verdict === 'win' && r.trust !== 'low' && WIN_WORDS[r.id]) add(r.id, `${WIN_WORDS[r.id]} ${CUES_COPY.better}`);
  for (const c of GRADED_CHECKS) {
    const got = today.checks.find((x) => x.id === c.id);
    if (got?.band === 'green' && !lowTrust(today.trust, c.id) && WIN_WORDS[c.id]) add(c.id, WIN_WORDS[c.id]);
  }
  const flagged = (today.priorities ?? []).filter((id) => today.checks.some((c) => c.id === id && (c.band === 'yellow' || c.band === 'red')));
  const focus: PlainLine[] = flagged.slice(0, MAX_FOCUS).map((id) => ({ id, line: CHECK_MEANING[id as CheckId] ?? id, next: cueOf(id as CheckId) }));
  if (focus.length < MIN_FOCUS) focus.push({ id: 'keep', line: CUES_COPY.keep });
  return { title: CUES_COPY.title, wins, focus, noWinsLine: wins.length ? null : CUES_COPY.noWins };
}
