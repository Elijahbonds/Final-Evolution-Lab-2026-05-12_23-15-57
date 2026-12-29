/**
 * READING THE FLEET OUT OF GIT (docs/AGENT-YARD.md).
 *
 * Pure: these functions take the text `git` printed and return facts. The commands themselves are run by
 * `scripts/agents-survey.mts`, which only ever reads. Nothing here opens a socket, and no agent has to post anything
 * for the yard to know it is working — which is the point. The Hub's standing rule is that agents get no new reach,
 * so the yard reads a signal that is already true instead of asking for a new one.
 *
 * What git can say, and what it cannot: it can say when a branch last moved, what the commit said, and whether the
 * branch can still reach the integration lane. It cannot say that an agent is thinking right now, and it cannot see
 * an agent whose work never lands here at all. Both of those come back as 'offline' (agentState.ts), not as a guess.
 */

import { FLEET, LANE_PREFIXES, type AgentDef } from './fleet';
import type { UnclaimedBranch } from './unclaimed';
import type { AgentFacts } from './agentState';

/** One line of `git for-each-ref --format='%(refname:short)|%(committerdate:unix)|%(contents:subject)'`. */
export interface RefRow {
  readonly ref: string;
  readonly unixSec: number;
  readonly subject: string;
}

/** A branch counts as a live lane only if it moved inside this window (days). Otherwise the yard is a graveyard. [TUNE] */
export const LIVE_LANE_DAYS = 14;
/** At most this many lane workers get a body, newest first, so the yard stays readable and inside the draw budget. [TUNE] */
export const MAX_LANE_WORKERS = 8;

/** Parses one `for-each-ref` line. Returns null for a blank or malformed line rather than throwing. */
export function parseRefLine(line: string): RefRow | null {
  const raw = line.trim();
  if (!raw) return null;
  const first = raw.indexOf('|');
  if (first < 0) return null;
  const second = raw.indexOf('|', first + 1);
  if (second < 0) return null;
  const ref = raw.slice(0, first).trim();
  const unixSec = Number(raw.slice(first + 1, second).trim());
  if (!ref || !Number.isFinite(unixSec)) return null;
  return { ref, unixSec, subject: raw.slice(second + 1).trim() };
}

export function parseRefs(text: string): RefRow[] {
  return text.split('\n').map(parseRefLine).filter((r): r is RefRow => r !== null);
}

/** Strips the remote from a ref so `origin/hub/x` and `hub/x` compare the same. */
export function branchName(ref: string): string {
  return ref.startsWith('origin/') ? ref.slice('origin/'.length) : ref;
}

/** Which rostered agent owns this ref, by its branch prefix. Null when no rostered agent claims it. */
export function agentForRef(ref: string, fleet: readonly AgentDef[] = FLEET): AgentDef | null {
  const b = branchName(ref);
  for (const a of fleet) {
    for (const p of a.branchPrefix ?? []) {
      if (b.startsWith(p)) return a;
    }
  }
  return null;
}

/** True when this ref is a lane branch: work by a cloud session that has no named seat in the roster. */
export function isLaneRef(ref: string): boolean {
  const b = branchName(ref);
  if (b === 'lane/finish-release' || b === 'main') return false;
  return LANE_PREFIXES.some((p) => b.startsWith(p));
}

/** The newest row per agent id, by committer date. */
export function newestByAgent(rows: readonly RefRow[], fleet: readonly AgentDef[] = FLEET): Map<string, RefRow> {
  const out = new Map<string, RefRow>();
  for (const r of rows) {
    const a = agentForRef(r.ref, fleet);
    if (!a) continue;
    const have = out.get(a.id);
    if (!have || r.unixSec > have.unixSec) out.set(a.id, r);
  }
  return out;
}

/** A lane worker: one body per live lane branch, named for the lane it is working. */
export interface LaneWorker {
  readonly id: string;
  readonly name: string;
  readonly row: RefRow;
}

/** Turns a lane branch name into a readable worker name: `lane/hoops-body` -> `hoops-body`. */
export function laneWorkerName(ref: string): string {
  const b = branchName(ref);
  for (const p of LANE_PREFIXES) if (b.startsWith(p)) return b.slice(p.length);
  return b;
}

/**
 * The live lane workers: lane branches that moved inside the window, newest first, capped. One body each.
 * `nowSec` is passed in so a test pins the window.
 */
export function liveLaneWorkers(
  rows: readonly RefRow[],
  nowSec: number,
  o: { days?: number; max?: number; fleet?: readonly AgentDef[] } = {},
): LaneWorker[] {
  const days = o.days ?? LIVE_LANE_DAYS;
  const max = o.max ?? MAX_LANE_WORKERS;
  const cutoff = nowSec - days * 86400;
  const seen = new Set<string>();
  const out: LaneWorker[] = [];
  const sorted = [...rows].sort((a, b) => b.unixSec - a.unixSec);
  for (const r of sorted) {
    if (out.length >= max) break;
    if (!isLaneRef(r.ref)) continue;
    // a branch a rostered agent already owns is that agent's, not a second body
    if (agentForRef(r.ref, o.fleet ?? FLEET)) continue;
    if (r.unixSec < cutoff) continue;
    const name = laneWorkerName(r.ref);
    const id = `lane:${name}`;
    if (seen.has(id)) continue;
    seen.add(id);
    out.push({ id, name, row: r });
  }
  return out;
}

/** One line of `git rev-list --left-right --count <branch>...<lane>`: "3\t49". */
export function parseAheadBehind(text: string): { ahead: number; behind: number } | null {
  const m = text.trim().split(/\s+/);
  if (m.length < 2) return null;
  const ahead = Number(m[0]), behind = Number(m[1]);
  if (!Number.isFinite(ahead) || !Number.isFinite(behind)) return null;
  return { ahead, behind };
}

/** Builds the facts for one agent from its newest row and its counts. */
/**
 * The conflicting paths out of `git merge-tree --write-tree --name-only`.
 *
 * Its output is the written tree's object id on the first line, then one conflicting path per line, then a blank
 * line and whatever Git wants to tell you ("Auto-merging …", "CONFLICT (content): …"). Only the paths are taken: the
 * informational tail is prose, and reading it as a filename is how a yard ends up pointing at a file that does not
 * exist. If the first line is not an object id the output is not what we think it is, so nothing is dropped and
 * nothing is claimed.
 */
export function mergeTreeNames(stdout: string): string[] {
  const lines = stdout.split('\n').map((l) => l.replace(/\r$/, ''));
  if (lines.length === 0) return [];
  if (!/^[0-9a-f]{7,64}$/.test(lines[0].trim())) return [];
  const out: string[] = [];
  for (const line of lines.slice(1)) {
    if (line.trim().length === 0) break;            // the blank line ends the paths and starts the prose
    out.push(line);
  }
  return out;
}

export function factsOf(
  id: string,
  row: RefRow | undefined,
  counts: { ahead: number; behind: number } | null,
  conflicted: boolean,
  conflictFiles: readonly string[] = [],
): AgentFacts {
  if (!row) return { id };
  return {
    id,
    branch: branchName(row.ref),
    lastCommitMs: row.unixSec * 1000,
    lastSubject: row.subject,
    ahead: counts?.ahead ?? 0,
    behind: counts?.behind ?? 0,
    conflicted,
    conflictFiles: conflicted && conflictFiles.length > 0 ? conflictFiles : undefined,
  };
}

/** The shape `scripts/agents-survey.mts` writes and the yard reads. */
export interface FleetSurvey {
  /** When the survey was taken (epoch ms). */
  readonly takenMs: number;
  /** The integration lane the counts are against. */
  readonly against: string;
  readonly facts: readonly AgentFacts[];
  /** Lane workers found live, each with its own facts. */
  readonly laneWorkers: readonly { readonly id: string; readonly name: string; readonly facts: AgentFacts }[];
  /** Anything the survey could not do, said plainly rather than left blank. */
  readonly notes: readonly string[];
  /**
   * Recent branches that NO BODY in the yard is showing — see lib/agents/unclaimed.ts for why that matters.
   *
   * Optional because it is genuinely absent unless AGENT_YARD_UNCLAIMED_ENABLED is set: with the switch off it is
   * never computed and never leaves the server, rather than being sent and then not drawn. (It was also optional at
   * first to avoid rewriting test literals; the owner lifted that on 2026-12-29, and it stays optional on its own
   * merit — "absent" is the honest normal case, not a workaround.)
   */
  readonly unclaimed?: readonly UnclaimedBranch[];
  /**
   * When this clone last fetched (epoch ms), from FETCH_HEAD's mtime. Absent unless AGENT_YARD_FRESHNESS_ENABLED is
   * set, and absent when it cannot be told — which lib/agents/freshness.ts reports as "no way to tell" rather than
   * letting an absent value read as fresh. Optional on its own merit: there are two real reasons for it to be
   * missing, and neither of them is "fresh".
   */
  readonly fetchedMs?: number;
}

/** An empty survey: what the yard shows when no survey has been taken. Every agent offline, and it says why. */
export function emptySurvey(takenMs: number, against = 'lane/finish-release'): FleetSurvey {
  return { takenMs, against, facts: [], laneWorkers: [], notes: ['no survey taken: run `npx tsx scripts/agents-survey.mts`'] };
}
