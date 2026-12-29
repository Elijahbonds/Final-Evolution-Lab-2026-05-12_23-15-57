/**
 * lib/agents/yardLog.ts — what moved in the yard while you were watching. Pure: no clock of its own, no storage,
 * no scene, no DOM. Every time is handed in.
 *
 * The yard has only ever shown a SNAPSHOT. `refresh()` works out which agents changed state every thirty seconds
 * and then throws that away, so there is no way to tell an agent that has been blocked for five minutes from one
 * that has been blocked all morning, and no way at all to see that something was working and quietly stopped while
 * you were looking at another rank.
 *
 * THE RULE THIS INHERITS. The yard's load-bearing rule is that being watched is not being seen; this log is the
 * same rule in a new place. It knows ONLY what it saw with its own eyes, in this tab, since the page was opened.
 * Close the tab and it knows nothing. So it is never presented as a history of the fleet — `logCoverage()` exists
 * to make the view say, in words, how far back it can actually speak for. A log that implied more than it watched
 * would be worse than no log, because it would be believed.
 *
 * It is BOUNDED (LOG_CAP) and in memory only. Nothing is written to disk, to storage or to a database, so there is
 * nothing here to keep, migrate or delete, and no question for the owner about retention.
 *
 * Owner, 2026-12-29: new features ship switched OFF. This one is behind AGENT_YARD_LOG_ENABLED.
 */

import type { AgentState } from './agentState';

/** One agent changing state, as `refresh()` reports it. */
export interface YardMove {
  readonly id: string;
  readonly name: string;
  readonly from: AgentState;
  readonly to: AgentState;
}

/** A move, with the moment the yard SAW it — not the moment it happened, which git does not record. */
export interface LogEntry extends YardMove {
  readonly atMs: number;
}

/**
 * How many moves are kept. A tab left open all day at one refresh every thirty seconds is ~2,900 refreshes, and a
 * busy fleet can move on many of them, so this is a ring rather than a list that grows until the tab slows down.
 * Sixty is roughly the last half hour of a lively yard, and more than fits the panel.
 */
export const LOG_CAP = 60;

/**
 * Add `moves` to the log, newest FIRST, keeping at most `cap`. Returns a new array; the one given is never touched.
 *
 * An empty set of moves returns the log unchanged — by identity, so a quiet tick cannot make React think the list
 * is new and repaint it. Most ticks are quiet, and a panel that flickers every thirty seconds for no reason is how
 * a useful thing becomes one you turn off.
 */
export function recordMoves(
  log: readonly LogEntry[],
  moves: readonly YardMove[],
  atMs: number,
  cap: number = LOG_CAP,
): readonly LogEntry[] {
  if (moves.length === 0) return log;
  const added = moves.map((m) => ({ ...m, atMs }));
  return [...added, ...log].slice(0, Math.max(0, cap));
}

/**
 * How far back this log can honestly speak for, given when watching began.
 *
 * `sinceMs` is when the page started watching, NOT when the oldest entry happened: a log with one entry from a
 * minute ago, on a page open for an hour, has been watching for an hour and seen one thing. Those are different
 * claims and the view must not make the smaller one sound like the larger.
 *
 * `full` says the ring has wrapped, so the oldest moves have been dropped and the log no longer reaches back to
 * `sinceMs` — the one case where it must stop saying "since you opened this".
 */
export function logCoverage(
  log: readonly LogEntry[],
  sinceMs: number,
  now: number,
  cap: number = LOG_CAP,
): { readonly watchedMs: number; readonly seen: number; readonly full: boolean; readonly oldestMs?: number } {
  const oldest = log.length > 0 ? log[log.length - 1].atMs : undefined;
  return {
    watchedMs: Math.max(0, now - sinceMs),
    seen: log.length,
    full: log.length >= cap,
    oldestMs: oldest,
  };
}

/** What each move means in words. Reads as a sentence about the agent, not as a state-machine transition. */
const WENT: Readonly<Record<AgentState, string>> = Object.freeze({
  working: 'started working',
  review: 'finished — waiting on a merge',
  blocked: 'hit a conflict',
  idle: 'went quiet',
  offline: 'stood down',
});

/** "Builder started working". The state it came FROM is not said: the line is about what just happened. */
export function moveWords(move: YardMove): string {
  return `${move.name} ${WENT[move.to] ?? `moved to ${move.to}`}`;
}

/** Only the moves since a moment — for "what changed since I last looked". Newest first, like the log itself. */
export function logSince(log: readonly LogEntry[], sinceMs: number): readonly LogEntry[] {
  return log.filter((e) => e.atMs >= sinceMs);
}
