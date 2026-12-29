/**
 * lib/agents/surveyRun.test.ts — the git layer, against a REAL throwaway repository.
 *
 * Everything the yard believes comes from `takeSurvey`, and until now it was the one layer with no behavioural test:
 * verified by hand on a scratch repo and by live probes against this repository, neither of which can cover a
 * conflicted branch, a missing integration lane, a git command that fails, or a clone that has never fetched.
 *
 * So this builds a small repository with branches whose answers are known in advance and checks what the survey makes
 * of it. CLAUDE.md's rule is the reason it is built rather than mocked: never conclude from an import what you could
 * have measured from the running rig. A mocked `execFile` would only prove that this file agrees with itself about
 * git's output — which is precisely the assumption that was worth testing.
 *
 * CLEANUP: the repository is MOVED into a `_trash` folder rather than deleted, per the owner's standing rule about
 * not removing things. It lives under the OS temp directory, not in the project.
 */

import { execFile } from 'node:child_process';
import { mkdtempSync, mkdirSync, renameSync, existsSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DEFAULT_AGAINST, takeSurvey } from './surveyRun';

const run = promisify(execFile);
const NOW = Date.UTC(2026, 11, 29, 12, 0, 0);

let repo = '';
let haveGit = true;

/** A commit on a branch, made from the branch it should start on. */
async function commitOn(branch: string, from: string, file: string, body: string, subject: string): Promise<void> {
  await run('git', ['checkout', '-q', '-B', branch, from], { cwd: repo });
  writeFileSync(join(repo, file), body);
  await run('git', ['add', file], { cwd: repo });
  await run('git', ['commit', '-q', '-m', subject], { cwd: repo });
}

beforeAll(async () => {
  try { await run('git', ['--version']); } catch { haveGit = false; return; }
  repo = mkdtempSync(join(tmpdir(), 'fel-survey-'));
  const git = (args: string[]) => run('git', args, { cwd: repo });
  await git(['init', '-q', '-b', 'main']);
  await git(['config', 'user.email', 'test@example.invalid']);
  await git(['config', 'user.name', 'Survey Test']);
  await git(['config', 'commit.gpgsign', 'false']);

  writeFileSync(join(repo, 'README.md'), 'start\n');
  await git(['add', 'README.md']);
  await git(['commit', '-q', '-m', 'first']);

  // the integration lane every count is measured against, one commit ahead of main
  await commitOn('lane/finish-release', 'main', 'shared.txt', 'lane version\n', 'the lane moves');

  // a rostered agent at its own namespace, two commits ahead of the lane and clean against it
  await commitOn('agent/qa/flaky-suite', 'lane/finish-release', 'qa-one.txt', 'one\n', 'qa looks at the suite');
  writeFileSync(join(repo, 'qa-two.txt'), 'two\n');
  await git(['add', 'qa-two.txt']);
  await git(['commit', '-q', '-m', 'qa keeps going']);

  // a rostered agent whose branch CONFLICTS with the lane, on a file with a space in its name
  await commitOn('agent/lead/rewrite', 'main', 'shared.txt', 'lead version\n', 'lead rewrites the shared file');
  writeFileSync(join(repo, 'a file with spaces.txt'), 'lead\n');
  await git(['add', 'a file with spaces.txt']);
  await git(['commit', '-q', '-m', 'and touches a spaced path']);
  await run('git', ['checkout', '-q', 'lane/finish-release'], { cwd: repo });
  writeFileSync(join(repo, 'a file with spaces.txt'), 'lane\n');
  await git(['add', 'a file with spaces.txt']);
  await git(['commit', '-q', '-m', 'the lane touches it too']);

  // a lane worker, and a branch no seat and no lane worker accounts for
  await commitOn('lane/hoops-body', 'lane/finish-release', 'hoops.txt', 'hoops\n', 'hoops body');
  await commitOn('feature/nobody-claims-this', 'main', 'orphan.txt', 'orphan\n', 'an unclaimed branch');
  await run('git', ['checkout', '-q', 'main'], { cwd: repo });
}, 60_000);

afterAll(() => {
  // moved, not deleted — the owner's standing rule. Under the OS temp dir, never in the project.
  if (!repo || !existsSync(repo)) return;
  const bin = join(tmpdir(), 'fel-survey-_trash');
  mkdirSync(bin, { recursive: true });
  try { renameSync(repo, join(bin, `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`)); } catch { /* leave it */ }
});

const survey = (extra: Parameters<typeof takeSurvey>[0] = {}) =>
  takeSurvey({ cwd: repo, against: 'lane/finish-release', now: () => NOW, ...extra });

describe.skipIf(!haveGit)('the survey, read off a real repository', () => {
  it('finds a rostered agent at its own namespace and says what it holds', async () => {
    const s = await survey();
    const qa = s.facts.find((f) => f.id === 'qa');
    expect(qa?.branch).toBe('agent/qa/flaky-suite');
    expect(qa?.lastSubject).toBe('qa keeps going');
    expect(qa?.ahead).toBe(2);                       // two commits of its own past where it branched
    // and ONE behind: the lane gained a commit after qa branched off it (the lead-conflict setup below), which is
    // exactly the case `behind` exists to report — an agent whose work no longer sits on the current lane
    expect(qa?.behind).toBe(1);
  });

  it('an agent with nothing landed reads as nothing landed — no branch, no invention', async () => {
    const s = await survey();
    const ops = s.facts.find((f) => f.id === 'ops');
    expect(ops?.branch).toBeUndefined();
    expect(ops?.lastCommitMs).toBeUndefined();
  });

  it('stands one body per live lane branch', async () => {
    const s = await survey();
    expect(s.laneWorkers.map((w) => w.name)).toContain('hoops-body');
  });

  it('reports the survey against the lane it was told to measure against', async () => {
    expect((await survey()).against).toBe('lane/finish-release');
    expect(DEFAULT_AGAINST).toBe('origin/lane/finish-release');
  });
});

describe.skipIf(!haveGit)('a branch that cannot merge the lane', () => {
  it('reads as conflicted and NAMES the files in the way', async () => {
    const s = await survey();
    const lead = s.facts.find((f) => f.id === 'lead');
    expect(lead?.conflicted).toBe(true);
    expect(lead?.conflictFiles).toContain('shared.txt');
  });

  it('a conflicting path with a space in it survives the parse intact', async () => {
    const s = await survey();
    const lead = s.facts.find((f) => f.id === 'lead');
    expect(lead?.conflictFiles).toContain('a file with spaces.txt');
  });

  it('a branch that merges cleanly is not reported as blocked', async () => {
    const s = await survey();
    expect(s.facts.find((f) => f.id === 'qa')?.conflicted).toBeFalsy();
  });
});

describe.skipIf(!haveGit)('branches no body is showing', () => {
  it('is absent unless asked for, so the switch really does keep it off the wire', async () => {
    expect((await survey()).unclaimed).toBeUndefined();
  });

  it('when asked, names the branch nobody claims', async () => {
    const s = await survey({ unclaimed: true });
    expect(s.unclaimed?.map((u) => u.branch)).toContain('feature/nobody-claims-this');
  });

  it('and does not name the integration lane or main — those are the repository’s furniture', async () => {
    const s = await survey({ unclaimed: true });
    const names = s.unclaimed?.map((u) => u.branch) ?? [];
    expect(names).not.toContain('main');
    expect(names).not.toContain('lane/finish-release');
  });

  it('nor a branch a rostered seat already shows', async () => {
    const s = await survey({ unclaimed: true });
    expect(s.unclaimed?.map((u) => u.branch)).not.toContain('agent/qa/flaky-suite');
  });
});

describe.skipIf(!haveGit)('how fresh the clone is', () => {
  it('is absent unless asked for', async () => {
    expect((await survey()).fetchedMs).toBeUndefined();
  });

  it('a repository that has never fetched has no answer, and says so by staying undefined', async () => {
    // there is no FETCH_HEAD in a repo that was never fetched into; freshness.ts turns that into words
    const s = await survey({ freshness: true });
    expect(s.fetchedMs).toBeUndefined();
    expect(s.notes.some((n) => n.startsWith('fetch time unknown'))).toBe(true);
  });
});

describe.skipIf(!haveGit)('it never throws, whatever git says', () => {
  it('an integration lane that does not exist becomes notes, not an exception', async () => {
    const s = await survey({ against: 'lane/this-ref-does-not-exist' });
    expect(s.facts).toHaveLength(19);               // every seat still reported
    expect(s.notes.length).toBeGreaterThan(0);      // and it says what it could not do
  });

  it('a directory that is not a repository at all still returns a survey that says why', async () => {
    const empty = mkdtempSync(join(tmpdir(), 'fel-not-a-repo-'));
    const s = await takeSurvey({ cwd: empty, against: 'lane/finish-release', now: () => NOW });
    expect(s.facts).toHaveLength(19);
    expect(s.notes.some((n) => /for-each-ref|no refs/.test(n))).toBe(true);
    const bin = join(tmpdir(), 'fel-survey-_trash');
    mkdirSync(bin, { recursive: true });
    try { renameSync(empty, join(bin, `empty-${Date.now()}`)); } catch { /* leave it */ }
  });

  it('the time it reports is the time it was handed, not a clock of its own', async () => {
    expect((await survey()).takenMs).toBe(NOW);
  });
});
