import { describe, expect, it } from 'vitest';
import { MAX_UNCLAIMED, UNCLAIMED_DAYS, nearMissOf, unclaimedBranches, unclaimedWords } from './unclaimed';
import { FLEET } from './fleet';
import type { RefRow } from './survey';

const NOW = 1_800_000_000;
const row = (ref: string, agoDays = 0, subject = 'a commit'): RefRow =>
  ({ ref, unixSec: NOW - agoDays * 86400, subject });

describe('what counts as unclaimed', () => {
  it('a branch under nobody’s prefix, landed recently, is unclaimed', () => {
    const found = unclaimedBranches([row('origin/claude/some-session-work')], NOW);
    expect(found.map((u) => u.branch)).toEqual(['claude/some-session-work']);
  });

  it('the repository’s own furniture is nobody’s work', () => {
    const found = unclaimedBranches(
      [row('origin/main'), row('origin/HEAD'), row('origin/lane/finish-release')],
      NOW,
    );
    expect(found).toEqual([]);
  });

  it('a branch a seat already claims is that seat’s, and is not listed twice', () => {
    const claimed = FLEET.find((a) => (a.branchPrefix ?? []).length > 0)!;
    const prefix = claimed.branchPrefix![0];
    expect(unclaimedBranches([row(`origin/${prefix}something`)], NOW)).toEqual([]);
  });

  it('a lane branch that WAS given a body is not listed again', () => {
    expect(unclaimedBranches([row('origin/lane/hoops-body')], NOW, { shown: new Set(['lane/hoops-body']) })).toEqual([]);
  });

  it('but a lane branch that got NO body IS listed — past the cap or the window it is invisible otherwise', () => {
    // lane workers are capped (MAX_LANE_WORKERS) and windowed (LIVE_LANE_DAYS). Excluding every lane-shaped branch
    // here, as the first version did, left those with no body in either place: the very bug this file exists for.
    const found = unclaimedBranches([row('origin/lane/has-a-body'), row('origin/lane/past-the-cap')], NOW, {
      shown: new Set(['lane/has-a-body']),
    });
    expect(found.map((u) => u.branch)).toEqual(['lane/past-the-cap']);
  });

  it('a session branch nobody was given a body for is listed, whatever it is named', () => {
    expect(unclaimedBranches([row('origin/feature/odd-one')], NOW).map((u) => u.branch)).toEqual(['feature/odd-one']);
  });

  it('anything older than the window is archaeology, not news', () => {
    expect(unclaimedBranches([row('origin/claude/ancient', UNCLAIMED_DAYS + 1)], NOW)).toEqual([]);
    expect(unclaimedBranches([row('origin/claude/recent', UNCLAIMED_DAYS - 1)], NOW)).toHaveLength(1);
  });
});

describe('one branch is one branch, however many copies of it exist', () => {
  it('origin/foo and foo are not two findings', () => {
    const found = unclaimedBranches([row('origin/claude/x'), row('claude/x')], NOW);
    expect(found).toHaveLength(1);
    expect(found[0].branch).toBe('claude/x');
  });

  it('and the later copy is the one reported', () => {
    const found = unclaimedBranches(
      [row('origin/claude/x', 3, 'the pushed one'), row('claude/x', 0, 'the local one')],
      NOW,
    );
    expect(found[0].subject).toBe('the local one');
    const other = unclaimedBranches(
      [row('claude/x', 3, 'the local one'), row('origin/claude/x', 0, 'the pushed one')],
      NOW,
    );
    expect(other[0].subject).toBe('the pushed one');
  });
});

describe('a near miss is a branch aimed at a seat that missed', () => {
  it('names the seat when its id is a whole segment', () => {
    const id = FLEET[0].id;
    expect(nearMissOf(`agents/${id}/thing`)).toBe(id);
  });

  it('never matches a substring — "builder-fix" is not the builder reporting in', () => {
    const id = FLEET.find((a) => a.id.length > 3)!.id;
    expect(nearMissOf(`claude/${id}-fix`)).toBeNull();
    expect(nearMissOf(`claude/my-${id}`)).toBeNull();
  });

  it('an ordinary session branch is not a near miss', () => {
    expect(nearMissOf('claude/agent-yard-focus-sort-179852516331670')).toBeNull();
  });

  it('the finding carries the near miss so the panel can name it', () => {
    const id = FLEET[0].id;
    const found = unclaimedBranches([row(`origin/agents/${id}/thing`)], NOW);
    expect(found[0].nearMiss).toBe(id);
  });
});

describe('order and bounds', () => {
  it('newest first', () => {
    const found = unclaimedBranches(
      [row('origin/claude/old', 5), row('origin/claude/new', 1), row('origin/claude/mid', 3)],
      NOW,
    );
    expect(found.map((u) => u.branch)).toEqual(['claude/new', 'claude/mid', 'claude/old']);
  });

  it('a tie breaks by name, so the list cannot reshuffle between reads', () => {
    const found = unclaimedBranches([row('origin/claude/b'), row('origin/claude/a')], NOW);
    expect(found.map((u) => u.branch)).toEqual(['claude/a', 'claude/b']);
  });

  it('is capped — the readout is a panel, not a branch list', () => {
    const many = Array.from({ length: MAX_UNCLAIMED + 9 }, (_, i) => row(`origin/claude/n${i}`, i * 0.01));
    expect(unclaimedBranches(many, NOW)).toHaveLength(MAX_UNCLAIMED);
    expect(unclaimedBranches(many, NOW, { max: 0 })).toEqual([]);
  });

  it('never mutates the rows it was given', () => {
    const rows = [row('origin/claude/b'), row('origin/claude/a')];
    const snapshot = rows.map((r) => r.ref);
    unclaimedBranches(rows, NOW);
    expect(rows.map((r) => r.ref)).toEqual(snapshot);
  });
});

describe('what the panel says', () => {
  it('says so plainly when every branch is accounted for', () => {
    expect(unclaimedWords([])).toBe('every branch that landed recently belongs to a seat in the yard');
  });

  it('counts them, and singular reads as singular', () => {
    expect(unclaimedWords(unclaimedBranches([row('origin/claude/x')], NOW)))
      .toBe('1 recent branch no seat here accounts for');
    expect(unclaimedWords(unclaimedBranches([row('origin/claude/x'), row('origin/claude/y')], NOW)))
      .toBe('2 recent branches no seat here accounts for');
  });

  it('calls out the near misses, because that is the part the owner can act on', () => {
    const id = FLEET[0].id;
    const found = unclaimedBranches([row(`origin/agents/${id}/thing`), row('origin/claude/x')], NOW);
    expect(unclaimedWords(found)).toContain('1 look aimed at a seat and missed the convention');
  });
});
