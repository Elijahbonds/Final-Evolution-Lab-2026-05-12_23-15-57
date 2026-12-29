/**
 * TAKING THE SURVEY (docs/AGENT-YARD.md). Server-only: this is the half that runs `git`.
 *
 * Shared by `scripts/agents-survey.mts` and the owner-only route `app/api/owner/agents/route.ts`, so there is one
 * implementation of what the yard believes and no second copy to drift.
 *
 * READ-ONLY AND OFFLINE. `for-each-ref`, `rev-list --count` and `merge-tree` read local git objects and nothing else:
 * no fetch, no push, no checkout, no ref written, no working-tree file touched. The survey is as fresh as the clone;
 * fetching is the operator's own step, on purpose. Nothing is asked of any agent, which is how the yard keeps the
 * Hub's rule that agents get no new reach (docs/NEXUS-HUB.md).
 */

import { execFile } from 'node:child_process';
import { stat } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { FLEET } from './fleet';
import { unclaimedBranches } from './unclaimed';
import { factsOf, mergeTreeNames, liveLaneWorkers, newestByAgent, parseAheadBehind, parseRefs, branchName, type FleetSurvey, type RefRow } from './survey';

const run = promisify(execFile);

export interface SurveyOpts {
  /** The repository root. Defaults to the package root. */
  readonly cwd?: string;
  /** The integration lane the counts are against. */
  readonly against?: string;
  /** Injected in tests. */
  readonly now?: () => number;
  /** Work out the branches no body is showing. Off unless the owner's switch asks for it. */
  readonly unclaimed?: boolean;
  /** Report when the clone was last fetched, so the yard can say how stale its facts are. Off by default. */
  readonly freshness?: boolean;
}

export const DEFAULT_AGAINST = 'origin/lane/finish-release';

/** Takes the fleet's pulse. Never throws: a command that fails becomes a note, so one bad ref cannot sink the survey. */
export async function takeSurvey(o: SurveyOpts = {}): Promise<FleetSurvey> {
  const cwd = o.cwd ?? path.resolve(__dirname, '..', '..');
  const against = o.against ?? process.env.AGENTS_AGAINST ?? DEFAULT_AGAINST;
  const nowMs = (o.now ?? Date.now)();
  const notes: string[] = [];

  const git = async (args: string[]): Promise<string> => {
    const { stdout } = await run('git', args, { cwd, maxBuffer: 64 * 1024 * 1024 });
    return stdout;
  };
  const soft = async (args: string[], what: string): Promise<string | null> => {
    try { return await git(args); } catch (e) { notes.push(`${what}: ${(e as Error).message.split('\n')[0]}`); return null; }
  };

  const refsText = await soft(
    ['for-each-ref', '--format=%(refname:short)|%(committerdate:unix)|%(contents:subject)', 'refs/remotes/origin/', 'refs/heads/'],
    'for-each-ref',
  );
  if (!refsText) notes.push('no refs could be read: the survey is empty, not quiet');
  const rows: RefRow[] = refsText ? parseRefs(refsText) : [];

  const counts = async (branch: string) => {
    const text = await soft(['rev-list', '--left-right', '--count', `${branch}...${against}`], `rev-list ${branch}`);
    return text ? parseAheadBehind(text) : null;
  };

  /** True when `branch` cannot merge the lane cleanly. `merge-tree --write-tree` touches no ref and no file. */
  // frozen: it is handed back by reference on every clean branch, and one caller mutating it would
  // quietly give a conflict to every agent that does not have one
  const CLEAN = Object.freeze({ conflicted: false, files: Object.freeze([]) as readonly string[] });
  const conflicts = async (branch: string): Promise<{ conflicted: boolean; files: readonly string[] }> => {
    try {
      await git(['merge-tree', '--write-tree', '--name-only', branch, against]);
      return CLEAN;                                  // exit 0: merges clean
    } catch (e) {
      // exit 1: conflicts — an answer, not a failure. Its stdout names the paths, which is the whole point of
      // asking: an agent that is stuck is only actionable once you know what it is stuck on.
      if ((e as { code?: number }).code === 1) {
        return { conflicted: true, files: mergeTreeNames((e as { stdout?: string }).stdout ?? '') };
      }
      notes.push(`merge-tree ${branch}: ${(e as Error).message.split('\n')[0]}`);
      return CLEAN;                                  // unknown: never report a blocker we did not measure
    }
  };

  const factsWith = async (id: string, row: RefRow | undefined) => {
    if (!row) return factsOf(id, undefined, null, false);
    const c = await counts(row.ref);
    const needsCheck = (c?.ahead ?? 0) > 0 && (c?.behind ?? 0) > 0;
    const k = needsCheck ? await conflicts(row.ref) : CLEAN;
    return factsOf(id, row, c, k.conflicted, k.files);
  };

  const newest = newestByAgent(rows);
  const facts = [];
  for (const def of FLEET) facts.push(await factsWith(def.id, newest.get(def.id)));

  const laneWorkers = [];
  // hoisted: the same list must feed both the bodies and the `shown` set below, or a worker could be given a
  // body and still be reported as having none
  const liveWorkers = liveLaneWorkers(rows, Math.floor(nowMs / 1000));
  for (const w of liveWorkers) {
    laneWorkers.push({ id: w.id, name: w.name, facts: await factsWith(w.id, w.row) });
  }

  /**
   * Branches no body is showing. Computed only when asked for: with the switch off this is never worked out and
   * never sent, so "off" means the survey does not carry it rather than the page not drawing it.
   *
   * `shown` is what actually got a body — the lane workers above — so a lane branch past the cap or outside the
   * window is reported rather than falling between the two lists.
   */
  /**
   * WHEN THE CLONE WAS LAST FETCHED. git writes FETCH_HEAD on every fetch, so its mtime is when this clone last
   * heard from the remote. Reading a file's mtime is the whole measurement: no fetch, no network, no ref written —
   * the survey's read-only promise is intact, and asking git to fetch in order to find out how stale it is would
   * both break that promise and destroy the thing being measured.
   *
   * Undefined when it cannot be told (a clone that has never fetched has no FETCH_HEAD). Undefined is reported as
   * undefined; freshness.ts turns that into words rather than letting silence read as "fine".
   */
  const fetchedMs = await (async () => {
    if (!o.freshness) return undefined;
    try {
      const dir = (await git(['rev-parse', '--git-dir'])).trim();
      const head = path.isAbsolute(dir) ? path.join(dir, 'FETCH_HEAD') : path.join(cwd, dir, 'FETCH_HEAD');
      return (await stat(head)).mtimeMs;
    } catch (e) {
      notes.push(`fetch time unknown: ${(e as Error).message.split('\n')[0]}`);
      return undefined;
    }
  })();

  const unclaimed = o.unclaimed
    ? unclaimedBranches(rows, Math.floor(nowMs / 1000), {
        shown: new Set(liveWorkers.map((w) => branchName(w.row.ref))),
      })
    : undefined;

  return { takenMs: nowMs, against: branchName(against), facts, laneWorkers, notes, unclaimed, fetchedMs };
}
