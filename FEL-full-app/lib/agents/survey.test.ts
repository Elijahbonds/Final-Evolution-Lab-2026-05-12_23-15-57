import { describe, expect, it } from 'vitest';
import {
  LIVE_LANE_DAYS, MAX_LANE_WORKERS, agentForRef, branchName, emptySurvey, factsOf, isLaneRef,
  laneWorkerName, liveLaneWorkers, mergeTreeNames, newestByAgent, parseAheadBehind, parseRefLine, parseRefs,
} from './survey';

const SEC = Math.floor(Date.parse('2026-12-28T12:00:00Z') / 1000);
const row = (ref: string, daysAgo: number, subject = 's') => ({ ref, unixSec: SEC - daysAgo * 86400, subject });

describe('parseRefLine', () => {
  it('reads a ref, a date and a subject', () => {
    expect(parseRefLine('origin/hub/x|1766000000|did a thing')).toEqual({ ref: 'origin/hub/x', unixSec: 1766000000, subject: 'did a thing' });
  });

  it('keeps a subject that itself contains a pipe', () => {
    expect(parseRefLine('origin/a|1766000000|fix: a | b')?.subject).toBe('fix: a | b');
  });

  it('returns null for a blank or malformed line instead of throwing', () => {
    for (const bad of ['', '   ', 'no-pipes', 'ref|notanumber|s', 'ref|1766000000']) expect(parseRefLine(bad), bad).toBeNull();
  });

  it('skips the bad lines and keeps the good ones', () => {
    expect(parseRefs('origin/a|100|one\ngarbage\n\norigin/b|200|two').map((r) => r.ref)).toEqual(['origin/a', 'origin/b']);
  });
});

describe('branchName', () => {
  it('strips the remote so the two spellings compare equal', () => {
    expect(branchName('origin/lane/x')).toBe('lane/x');
    expect(branchName('lane/x')).toBe('lane/x');
  });
});

describe('agentForRef', () => {
  it('gives the Builder its own hub/ branches', () => {
    expect(agentForRef('origin/hub/night-beach')?.id).toBe('builder');
  });

  it('gives the Coordinator the integration lane itself', () => {
    expect(agentForRef('origin/lane/finish-release')?.id).toBe('coordinator');
  });

  it('claims nothing for an ordinary lane branch', () => {
    expect(agentForRef('origin/lane/hoops-body')).toBeNull();
  });
});

describe('isLaneRef', () => {
  it('counts lane and cloud branches', () => {
    expect(isLaneRef('origin/lane/hoops-body')).toBe(true);
    expect(isLaneRef('origin/claude/some-session')).toBe(true);
  });

  it('never counts main or the integration lane as a worker', () => {
    expect(isLaneRef('origin/main')).toBe(false);
    expect(isLaneRef('origin/lane/finish-release')).toBe(false);
  });

  it('ignores a branch outside the lane naming', () => {
    expect(isLaneRef('origin/copilot/board-race')).toBe(false);
  });
});

describe('newestByAgent', () => {
  it('keeps only the agent\u2019s newest branch', () => {
    const got = newestByAgent([row('origin/hub/old', 9, 'old'), row('origin/hub/new', 1, 'new')]);
    expect(got.get('builder')?.subject).toBe('new');
  });
});

describe('liveLaneWorkers', () => {
  it('gives one body per live lane, newest first', () => {
    const got = liveLaneWorkers([row('origin/lane/b', 3), row('origin/lane/a', 1)], SEC);
    expect(got.map((w) => w.name)).toEqual(['a', 'b']);
  });

  it('drops a lane that has not moved inside the window', () => {
    expect(liveLaneWorkers([row('origin/lane/stale', LIVE_LANE_DAYS + 1)], SEC)).toEqual([]);
  });

  it('never stands a second body for a branch a rostered agent already owns', () => {
    // the Builder's hub/ branch and the Coordinator's lane are theirs; they must not also appear as nameless workers
    const got = liveLaneWorkers([row('origin/hub/x', 1), row('origin/lane/finish-release', 1)], SEC);
    expect(got).toEqual([]);
  });

  it('caps the yard so 949 branches cannot flood it', () => {
    const many = Array.from({ length: 40 }, (_, i) => row(`origin/lane/l${i}`, 1));
    expect(liveLaneWorkers(many, SEC)).toHaveLength(MAX_LANE_WORKERS);
  });

  it('does not stand the same lane twice', () => {
    const got = liveLaneWorkers([row('origin/lane/a', 1), row('lane/a', 2)], SEC);
    expect(got).toHaveLength(1);
  });
});

describe('laneWorkerName', () => {
  it('reads the lane out of the branch', () => {
    expect(laneWorkerName('origin/lane/hoops-body')).toBe('hoops-body');
    expect(laneWorkerName('origin/claude/a-session')).toBe('a-session');
  });
});

describe('parseAheadBehind', () => {
  it('reads the two counts git prints', () => {
    expect(parseAheadBehind('3\t49\n')).toEqual({ ahead: 3, behind: 49 });
  });

  it('returns null rather than a wrong number', () => {
    for (const bad of ['', '3', 'a\tb']) expect(parseAheadBehind(bad), bad).toBeNull();
  });
});

describe('factsOf', () => {
  it('is bare when the agent has no branch here', () => {
    expect(factsOf('x', undefined, null, false)).toEqual({ id: 'x' });
  });

  it('carries the branch, the time in ms, the subject and the counts', () => {
    const f = factsOf('x', row('origin/hub/a', 0, 'subj'), { ahead: 2, behind: 5 }, true);
    expect(f).toMatchObject({ id: 'x', branch: 'hub/a', lastSubject: 'subj', ahead: 2, behind: 5, conflicted: true });
    expect(f.lastCommitMs).toBe(SEC * 1000);
  });
});

describe('emptySurvey', () => {
  it('says plainly that no survey was taken, rather than reading as quiet', () => {
    const s = emptySurvey(1);
    expect(s.facts).toEqual([]);
    expect(s.notes.join(' ')).toContain('no survey taken');
  });
});

describe('reading the conflicting paths out of merge-tree', () => {
  const OUT = [
    '0a1b2c3d4e5f60718293a4b5c6d7e8f901234567',
    'FEL-full-app/lib/a.ts',
    'FEL-full-app/lib/b.ts',
    '',
    'Auto-merging FEL-full-app/lib/a.ts',
    'CONFLICT (content): Merge conflict in FEL-full-app/lib/a.ts',
    '',
  ].join('\n');

  it('takes the paths and stops at the blank line, so prose never reads as a filename', () => {
    expect(mergeTreeNames(OUT)).toEqual(['FEL-full-app/lib/a.ts', 'FEL-full-app/lib/b.ts']);
  });

  it('drops the tree id, which is not a path', () => {
    expect(mergeTreeNames(OUT)).not.toContain('0a1b2c3d4e5f60718293a4b5c6d7e8f901234567');
  });

  it('claims nothing when the output is not the shape we think it is', () => {
    expect(mergeTreeNames('')).toEqual([]);
    expect(mergeTreeNames('fatal: not a tree\n')).toEqual([]);
    expect(mergeTreeNames('CONFLICT (content): Merge conflict in a.ts\n')).toEqual([]);
  });

  it('survives Windows line endings and a conflict with no trailing prose', () => {
    expect(mergeTreeNames('abcdef1\r\nlib/a.ts\r\n')).toEqual(['lib/a.ts']);
    expect(mergeTreeNames('abcdef1\nlib/a.ts')).toEqual(['lib/a.ts']);
  });

  it('a path with a space in it stays one path', () => {
    expect(mergeTreeNames('abcdef1\nlib/my file.ts\n\n')).toEqual(['lib/my file.ts']);
  });

  it('factsOf only carries the files when it is actually blocked', () => {
    const row = { ref: 'refs/heads/agent/pm/x', unixSec: 1, subject: 's' };
    expect(factsOf('pm', row, { ahead: 1, behind: 1 }, true, ['a.ts']).conflictFiles).toEqual(['a.ts']);
    expect(factsOf('pm', row, { ahead: 1, behind: 1 }, false, ['a.ts']).conflictFiles).toBeUndefined();
    expect(factsOf('pm', row, { ahead: 1, behind: 1 }, true, []).conflictFiles).toBeUndefined();
  });
});
