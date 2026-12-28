/**
 * WHAT AN AGENT IS DOING, decided from git facts alone (docs/AGENT-YARD.md).
 *
 * Pure. No I/O, no clock of its own, no Babylon. `now` is passed in, so a test pins time instead of waiting for it.
 *
 * The one rule this file exists to enforce: AN AGENT WITH NO FEED IS OFFLINE, NEVER BUSY. This repository can see the
 * Builder (its `hub/...` branches land here) and the lane workers (their lane branches land here). It cannot see the
 * Hub repository's four agents or the role stack. For those, git has nothing to say, and the honest answer is
 * "offline", not a cheerful body at a desk. A yard that animates an agent nobody can see is a lie with a frame rate.
 *
 * This mirrors the role stack's own hardest rule — a claim of success with no artifact behind it is downgraded, not
 * believed — applied to presence instead of to a verdict.
 */

import type { AgentDef } from './fleet';

export type AgentState =
  /** Committed inside the working window: at the desk, hands moving. */
  | 'working'
  /** Has work ahead of the lane, but has been quiet a while: waiting on the owner to merge. */
  | 'review'
  /** Its branch cannot reach the lane without a resolve, or it recorded a blocker. */
  | 'blocked'
  /** A branch exists, nothing ahead, nothing recent. Standing by. */
  | 'idle'
  /** No feed, or no branch at all. This repository cannot see it. */
  | 'offline';

/** What git knows about one agent. Every field is something `git` prints; nothing here needs the network. */
export interface AgentFacts {
  readonly id: string;
  /** Its newest branch, if it has one here. */
  readonly branch?: string;
  /** Epoch ms of the newest commit on that branch. */
  readonly lastCommitMs?: number;
  /** The newest commit's subject: what it is doing, in its own words. */
  readonly lastSubject?: string;
  /** Commits ahead of the integration lane. */
  readonly ahead?: number;
  /** Commits behind the integration lane. */
  readonly behind?: number;
  /** The branch cannot merge the lane cleanly (a real conflict, measured by `git merge-tree`). */
  readonly conflicted?: boolean;
  /**
   * WHICH files conflict, when it is blocked. `git merge-tree --name-only` already prints these and the first
   * version read only its exit code, so the yard could say an agent was stuck but never where — the one thing you
   * actually need in order to unstick it. Empty when nothing conflicts or the names could not be read.
   */
  readonly conflictFiles?: readonly string[];
}

/** How long after its last commit an agent still reads as at the desk (ms). [TUNE] */
export const WORKING_WINDOW_MS = 90 * 60 * 1000;
/** After this long with nothing, an agent with work ahead reads as waiting on a merge rather than at the desk (ms). [TUNE] */
export const REVIEW_AFTER_MS = WORKING_WINDOW_MS;

/**
 * The state of one agent. `def` says whether it can be seen at all; `facts` says what git saw.
 *
 * Order matters: the no-feed check comes first, so no amount of git noise can make an unseeable agent look busy.
 */
export function agentStateOf(def: AgentDef, facts: AgentFacts | null, now: number): AgentState {
  if (def.feed === 'none') return 'offline';
  if (!facts || !facts.branch) return 'offline';
  if (facts.conflicted) return 'blocked';
  const last = facts.lastCommitMs;
  const ahead = facts.ahead ?? 0;
  if (typeof last === 'number' && Number.isFinite(last)) {
    const age = now - last;
    // a commit timestamped in the future (a skewed clock on another machine) is read as "just now", not as idle
    if (age < WORKING_WINDOW_MS) return 'working';
    if (ahead > 0 && age >= REVIEW_AFTER_MS) return 'review';
    return 'idle';
  }
  return ahead > 0 ? 'review' : 'idle';
}

/** One line for the nameplate: what this agent is doing, or why there is nothing to show. */
/**
 * How long ago, in as few characters as a nameplate can spare: "now", "12m", "3h", "2d", "5w".
 *
 * The plates said WHAT an agent last did but never WHEN, so a station three weeks cold and one from five minutes ago
 * read exactly alike until you worked out the states between them. Empty when there is nothing to say, so a plate
 * with no commit behind it stays quiet rather than printing a dash.
 */
export function agoWords(lastMs: number | undefined, now: number): string {
  if (typeof lastMs !== 'number' || !Number.isFinite(lastMs)) return '';
  const ms = now - lastMs;
  if (ms < 0) return 'now';                       // a future-stamped commit is "just now", never a negative age
  const min = Math.floor(ms / 60_000);
  if (min < 1) return 'now';
  if (min < 60) return `${min}m`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h`;
  const day = Math.floor(hr / 24);
  if (day < 7) return `${day}d`;
  return `${Math.floor(day / 7)}w`;
}

/**
 * What is in the way, named. "conflicts in agentBody.ts", "conflicts in 3 files: a.ts, b.ts, c.ts", or the old wording
 * when `merge-tree` would not say. A path is shown by its basename — a plate has room for the file, not the tree.
 */
export function conflictWords(files: readonly string[] | undefined): string {
  const names = (files ?? []).filter((f) => f.trim().length > 0);
  if (names.length === 0) return 'cannot reach the lane without a resolve';
  const base = (f: string) => f.split('/').pop() ?? f;
  if (names.length === 1) return `conflicts in ${base(names[0])}`;
  return `conflicts in ${names.length} files: ${names.slice(0, 3).map(base).join(', ')}${names.length > 3 ? '\u2026' : ''}`;
}

export function agentLineOf(def: AgentDef, facts: AgentFacts | null, state: AgentState): string {
  if (state === 'offline') {
    if (def.feed === 'none') return `at its post \u2014 ${postWord(def)} (not visible from this repository)`;
    // Name the namespace the yard is watching, so the plate says what would make this body move.
    const ns = def.branchPrefix?.[def.branchPrefix.length - 1];
    return ns ? `at its post \u2014 nothing on ${ns}\u2026 yet` : 'no branch here yet';
  }
  const subject = facts?.lastSubject?.trim();
  const branch = facts?.branch ?? '';
  const what = subject && subject.length > 0 ? subject : branch;
  if (state === 'blocked') return `${what} \u2014 ${conflictWords(facts?.conflictFiles)}`;
  if (state === 'review') return `${what} \u2014 waiting on a merge`;
  return what;
}

function postWord(def: AgentDef): string {
  switch (def.post) {
    case 'hub': return 'the Hub repository';
    case 'builder': return 'the Mac Mini';
    case 'review': return 'review';
    case 'lane': return 'a lane';
    default: return 'the role stack';
  }
}

/** The colour each state reads as. Hex, so the 3D and any readout agree. */
export const STATE_COLOUR: Readonly<Record<AgentState, string>> = Object.freeze({
  working: '#22c55e',
  review: '#f59e0b',
  blocked: '#ef4444',
  idle: '#64748b',
  offline: '#3f3f46',
});

/** How bright the station's lamp burns for a state (0–1). Offline is dark, on purpose. */
export const STATE_LAMP: Readonly<Record<AgentState, number>> = Object.freeze({
  working: 1,
  review: 0.6,
  blocked: 0.85,
  idle: 0.22,
  offline: 0,
});

/** A count per state, for the yard's own readout. */
export function tally(states: readonly AgentState[]): Record<AgentState, number> {
  const out: Record<AgentState, number> = { working: 0, review: 0, blocked: 0, idle: 0, offline: 0 };
  for (const s of states) out[s] += 1;
  return out;
}
