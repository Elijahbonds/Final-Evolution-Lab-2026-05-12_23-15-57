/**
 * lib/agents/freshness.ts — how much of what the yard is showing you is still true. Pure: times in, words out.
 *
 * TWO WAYS THIS YARD CAN LIE WITH A STRAIGHT FACE, and until now it had no words for either.
 *
 * 1. THE READ STOPPED. The page polls every thirty seconds and a failed poll is deliberately quiet (`a missed tick
 *    is not news`). That is right — one dropped request is not worth a banner — but the panel showed the read time
 *    as a WALL CLOCK ("read 09:41:03"). A clock time does not look stale. It looks like a fact. So a route that
 *    started refusing an hour ago left a confident yard, every desk lit, every plate crisp, sitting under a
 *    timestamp the eye reads as current. An AGE cannot do that: "read 51m ago" is unmistakable.
 *
 * 2. THE CLONE IS BEHIND. This is the subtle one, and the more dangerous. The survey reads local git and never
 *    fetches, on purpose (lib/agents/surveyRun.ts) — so the yard can be a PERFECTLY FRESH READ of a three-day-old
 *    clone. Every other signal is green: the read is seconds old, no note, no error. The agents it shows simply
 *    stopped being where they are three days ago. Nothing in the yard said so, and nothing in the yard could,
 *    because freshness of the read and freshness of the facts are different questions and only the first was asked.
 *
 * So the overall level is the WORSE of the two. A two-second-old read of a stale clone is stale, and saying "read
 * 2s ago" about it would be true and misleading at once — the kind of true-and-misleading this repository has paid
 * for before.
 *
 * Nothing here fetches, and nothing here suggests fetching automatically: when the clone is behind, that is for the
 * operator to put right, which is the yard's standing rule that agents get no new reach.
 */

/** How much to trust what you are looking at. */
export type Freshness = 'fresh' | 'aging' | 'stale';

/** Three missed ticks at thirty seconds: once is nothing, three times is a pattern. */
export const READ_AGING_MS = 90_000;
/** Ten missed ticks. By here the yard is a photograph, not a window. */
export const READ_STALE_MS = 300_000;

/** A clone an hour behind is an ordinary working session. */
export const CLONE_AGING_MS = 60 * 60_000;
/** Half a day behind and the fleet has moved on without the yard. */
export const CLONE_STALE_MS = 12 * 60 * 60_000;

const worst = (a: Freshness, b: Freshness): Freshness => {
  const rank: Record<Freshness, number> = { fresh: 0, aging: 1, stale: 2 };
  return rank[a] >= rank[b] ? a : b;
};

/** Plain relative words for a gap. Deliberately coarse: this is a warning, not a stopwatch. */
export function gapWords(ms: number): string {
  if (ms < 60_000) return `${Math.max(0, Math.round(ms / 1000))}s`;
  if (ms < 60 * 60_000) return `${Math.round(ms / 60_000)}m`;
  if (ms < 48 * 60 * 60_000) return `${Math.round(ms / (60 * 60_000))}h`;
  return `${Math.round(ms / (24 * 60 * 60_000))}d`;
}

export interface FreshnessReport {
  /** The worse of the read and the clone — what the whole panel should be trusted to. */
  readonly level: Freshness;
  /** How old the survey is, and how many reads failed on the way. */
  readonly readWords: string;
  readonly readLevel: Freshness;
  /** How far behind the clone is, or that nobody knows. Never implies fresh when it cannot tell. */
  readonly cloneWords: string;
  readonly cloneLevel: Freshness;
}

/**
 * @param takenMs   when the shown survey was read
 * @param fetchedMs when the clone was last fetched; undefined when that cannot be told
 * @param now       the clock
 * @param failedReads consecutive polls that failed since the last good one
 */
export function yardFreshness(
  takenMs: number,
  fetchedMs: number | undefined,
  now: number,
  failedReads = 0,
): FreshnessReport {
  const readAge = Math.max(0, now - takenMs);
  const readLevel: Freshness = readAge >= READ_STALE_MS ? 'stale' : readAge >= READ_AGING_MS ? 'aging' : 'fresh';
  const failTail = failedReads > 0
    ? ` \u2014 the last ${failedReads} ${failedReads === 1 ? 'read' : 'reads'} failed`
    : '';
  const readWords = `read ${gapWords(readAge)} ago${failTail}`;

  // Unknown is its own answer. Saying nothing here would read as "fine", which is the failure this file is about.
  if (fetchedMs === undefined) {
    return {
      level: worst(readLevel, 'aging'),
      readWords,
      readLevel,
      cloneWords: 'no way to tell when this clone was last fetched',
      cloneLevel: 'aging',
    };
  }

  const cloneAge = Math.max(0, now - fetchedMs);
  const cloneLevel: Freshness = cloneAge >= CLONE_STALE_MS ? 'stale' : cloneAge >= CLONE_AGING_MS ? 'aging' : 'fresh';
  return {
    level: worst(readLevel, cloneLevel),
    readWords,
    readLevel,
    cloneWords: `the clone was last fetched ${gapWords(cloneAge)} ago`,
    cloneLevel,
  };
}

/**
 * The one line to say when the clone is the problem. Named separately because it is the case a reader will not
 * work out for themselves: everything on screen is current, and all of it is about the past.
 */
export function staleCloneWarning(r: FreshnessReport): string | null {
  if (r.cloneLevel === 'fresh') return null;
  if (r.readLevel === 'fresh') {
    return 'this is a current read of a clone that has not caught up \u2014 fetch, then look again';
  }
  return 'both the read and the clone are behind \u2014 fetch, then look again';
}
