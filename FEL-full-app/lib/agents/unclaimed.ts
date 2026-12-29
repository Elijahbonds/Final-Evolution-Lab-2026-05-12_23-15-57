/**
 * lib/agents/unclaimed.ts — branches nobody in the roster claims. Pure: given the refs the survey already read and
 * a time, it answers a question about names. No git, no clock of its own, no scene.
 *
 * WHY THIS EXISTS. `offline` is the one word in the yard that can be wrong. An agent reads offline when nothing has
 * landed under its namespace — but "nothing landed" and "something landed somewhere I am not looking" produce the
 * identical empty desk, and until now there was no way to tell them apart. Eighteen of the thirty seats read offline
 * today. If even one of those agents is pushing work to a branch that misses the convention by a character, the yard
 * is quietly lying about it, and the owner would have no way to find out.
 *
 * So this lists what IS landing that no seat accounts for. It is the yard's honesty rule turned on the yard itself:
 * being watched is not being seen, and a watcher that cannot say where it is not looking is not much of a watcher.
 *
 * A NEAR MISS is the valuable case: a branch carrying a rostered agent's id as a whole path segment, that no prefix
 * claimed — `agents/pm-2/thing` when the convention is `agent/pm-2/thing`. Whole segments only, never a substring:
 * `claude/builder-fix` is not the builder agent reporting in, and guessing that it is would replace a quiet wrong
 * answer with a loud one.
 */

import { FLEET, type AgentDef } from './fleet';
import { agentForRef, branchName, type RefRow } from './survey';

/** A branch that landed, that no rostered seat and no lane worker accounts for. */
export interface UnclaimedBranch {
  readonly branch: string;
  readonly unixSec: number;
  readonly subject: string;
  /** The roster id this branch looks like it was aimed at, when it carries one as a whole segment. */
  readonly nearMiss: string | null;
}

/** How far back to look. Old branches are not news; they are archaeology. */
export const UNCLAIMED_DAYS = 14;
/** At most this many, newest first — the readout is a panel, not a branch list. */
export const MAX_UNCLAIMED = 12;

/**
 * Refs that are the repository's own furniture rather than anybody's work. `lane/finish-release` is the integration
 * lane every count is measured against, and `HEAD` is a pointer, not a branch.
 */
const FURNITURE: readonly string[] = ['main', 'HEAD', 'lane/finish-release'];

/**
 * The roster id this branch looks aimed at, or null.
 *
 * Whole path segments only. A substring match would claim `claude/builder-fix` for the builder and `hub/qa-notes`
 * for QA, and a near-miss list that cries wolf is one the owner stops reading — at which point the real near miss,
 * the one this exists to catch, goes by unread with it.
 */
export function nearMissOf(branch: string, fleet: readonly AgentDef[] = FLEET): string | null {
  const segments = branch.split('/').filter(Boolean);
  for (const a of fleet) {
    if (segments.includes(a.id)) return a.id;
  }
  return null;
}

/**
 * Branches NO BODY IN THE YARD IS SHOWING, newest first. That is the whole rule, and it is deliberately phrased
 * about bodies rather than about name patterns.
 *
 * The first version of this excluded every lane-shaped branch on the grounds that lane workers show those. They do
 * not all: lane workers are capped (MAX_LANE_WORKERS) and windowed (LIVE_LANE_DAYS), so a lane branch past the cap
 * or outside the window gets no body — and excluding it here left it invisible in both places, which is the exact
 * bug this file exists to catch, one layer down. So the caller passes `shown`: the branches that actually did get a
 * body. Anything else recent that no seat's prefix claims is listed, whatever it is named.
 *
 * With `shown` left out, nothing is assumed to have a body — which is the right answer for a bare call, not a
 * special case to code around.
 *
 * Local and remote copies of one branch are ONE branch. `foo` and `origin/foo` are the same work, and listing both
 * would make a tidy repository look like a mess.
 */
export function unclaimedBranches(
  rows: readonly RefRow[],
  nowSec: number,
  o: { days?: number; max?: number; fleet?: readonly AgentDef[]; shown?: ReadonlySet<string> } = {},
): UnclaimedBranch[] {
  const fleet = o.fleet ?? FLEET;
  const cutoff = nowSec - (o.days ?? UNCLAIMED_DAYS) * 86400;
  const max = o.max ?? MAX_UNCLAIMED;
  const shown = o.shown ?? new Set<string>();

  const best = new Map<string, UnclaimedBranch>();
  for (const r of rows) {
    const b = branchName(r.ref);
    if (FURNITURE.includes(b)) continue;
    if (agentForRef(r.ref, fleet)) continue;            // a rostered seat is already showing this
    if (shown.has(b)) continue;                         // a lane worker was given a body for this
    if (r.unixSec < cutoff) continue;

    // origin/foo and foo are one branch: keep whichever copy committed later
    const have = best.get(b);
    if (have && have.unixSec >= r.unixSec) continue;
    best.set(b, { branch: b, unixSec: r.unixSec, subject: r.subject, nearMiss: nearMissOf(b, fleet) });
  }

  return [...best.values()]
    .sort((x, y) => (y.unixSec - x.unixSec) || x.branch.localeCompare(y.branch, 'en'))
    .slice(0, Math.max(0, max));
}

/**
 * What the panel says about them. Says the count plainly, and names a near miss when there is one, because that is
 * the case the owner can actually act on.
 */
export function unclaimedWords(found: readonly UnclaimedBranch[]): string {
  if (found.length === 0) return 'every branch that landed recently belongs to a seat in the yard';
  const misses = found.filter((u) => u.nearMiss !== null).length;
  const head = `${found.length} recent ${found.length === 1 ? 'branch' : 'branches'} no seat here accounts for`;
  return misses === 0 ? head : `${head} \u2014 ${misses} look aimed at a seat and missed the convention`;
}
