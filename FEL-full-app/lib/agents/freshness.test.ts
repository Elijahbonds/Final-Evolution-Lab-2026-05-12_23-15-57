import { describe, expect, it } from 'vitest';
import {
  CLONE_AGING_MS, CLONE_STALE_MS, READ_AGING_MS, READ_STALE_MS,
  gapWords, staleCloneWarning, yardFreshness,
} from './freshness';

const NOW = Date.UTC(2026, 11, 29, 10, 0, 0);
const ago = (ms: number) => NOW - ms;
const MIN = 60_000;
const HOUR = 60 * MIN;

describe('an age, never a clock time', () => {
  it('reads as a gap a person can judge at a glance', () => {
    expect(gapWords(0)).toBe('0s');
    expect(gapWords(45_000)).toBe('45s');
    expect(gapWords(4 * MIN)).toBe('4m');
    expect(gapWords(3 * HOUR)).toBe('3h');
    expect(gapWords(5 * 24 * HOUR)).toBe('5d');
  });

  it('a negative gap — a clock that stepped back — is not reported as the future', () => {
    expect(gapWords(-5_000)).toBe('0s');
    expect(yardFreshness(NOW + 10_000, NOW, NOW).readWords).toBe('read 0s ago');
  });
});

describe('the read going quiet', () => {
  it('a seconds-old read of a current clone is fresh', () => {
    const r = yardFreshness(ago(2_000), ago(MIN), NOW);
    expect(r.readLevel).toBe('fresh');
    expect(r.level).toBe('fresh');
    expect(r.readWords).toBe('read 2s ago');
  });

  it('three missed ticks is a pattern, not an accident', () => {
    expect(yardFreshness(ago(READ_AGING_MS - 1), ago(MIN), NOW).readLevel).toBe('fresh');
    expect(yardFreshness(ago(READ_AGING_MS), ago(MIN), NOW).readLevel).toBe('aging');
  });

  it('past the stale mark the yard is a photograph, not a window', () => {
    expect(yardFreshness(ago(READ_STALE_MS - 1), ago(MIN), NOW).readLevel).toBe('aging');
    expect(yardFreshness(ago(READ_STALE_MS), ago(MIN), NOW).readLevel).toBe('stale');
  });

  it('says how many reads failed, so a dead route cannot sit behind a confident timestamp', () => {
    expect(yardFreshness(ago(10 * MIN), ago(MIN), NOW, 20).readWords)
      .toBe('read 10m ago — the last 20 reads failed');
    expect(yardFreshness(ago(10 * MIN), ago(MIN), NOW, 1).readWords)
      .toBe('read 10m ago — the last 1 read failed');
  });

  it('with nothing failed it says nothing about failures', () => {
    expect(yardFreshness(ago(MIN), ago(MIN), NOW, 0).readWords).toBe('read 1m ago');
  });
});

describe('the clone being behind — the case every other signal calls green', () => {
  it('a FRESH read of a STALE clone is stale overall, not fresh', () => {
    const r = yardFreshness(ago(2_000), ago(CLONE_STALE_MS), NOW);
    expect(r.readLevel).toBe('fresh');          // the read really is current…
    expect(r.cloneLevel).toBe('stale');         // …of facts that are not
    expect(r.level).toBe('stale');              // and the panel must be trusted to the worse one
  });

  it('an hour behind is an ordinary working session; half a day is not', () => {
    expect(yardFreshness(NOW, ago(CLONE_AGING_MS - 1), NOW).cloneLevel).toBe('fresh');
    expect(yardFreshness(NOW, ago(CLONE_AGING_MS), NOW).cloneLevel).toBe('aging');
    expect(yardFreshness(NOW, ago(CLONE_STALE_MS), NOW).cloneLevel).toBe('stale');
  });

  it('names how far behind it is', () => {
    expect(yardFreshness(NOW, ago(3 * HOUR), NOW).cloneWords).toBe('the clone was last fetched 3h ago');
  });

  it('the overall level is the worse of the two, whichever that is', () => {
    expect(yardFreshness(ago(READ_STALE_MS), ago(MIN), NOW).level).toBe('stale');
    expect(yardFreshness(NOW, ago(CLONE_STALE_MS), NOW).level).toBe('stale');
    expect(yardFreshness(ago(READ_AGING_MS), ago(MIN), NOW).level).toBe('aging');
  });
});

describe('not knowing is its own answer', () => {
  it('when the fetch time cannot be told it SAYS so rather than staying quiet', () => {
    const r = yardFreshness(NOW, undefined, NOW);
    expect(r.cloneWords).toBe('no way to tell when this clone was last fetched');
    expect(r.cloneLevel).toBe('aging');
  });

  it('and silence is never allowed to read as "fine" — unknown cannot come out fresh', () => {
    expect(yardFreshness(NOW, undefined, NOW).level).not.toBe('fresh');
  });
});

describe('the warning for the case a reader would not work out alone', () => {
  it('says plainly that a current read can be of an old clone', () => {
    expect(staleCloneWarning(yardFreshness(NOW, ago(CLONE_STALE_MS), NOW)))
      .toBe('this is a current read of a clone that has not caught up — fetch, then look again');
  });

  it('when both are behind it says both', () => {
    expect(staleCloneWarning(yardFreshness(ago(READ_STALE_MS), ago(CLONE_STALE_MS), NOW)))
      .toBe('both the read and the clone are behind — fetch, then look again');
  });

  it('stays quiet when the clone is current, however old the read is', () => {
    expect(staleCloneWarning(yardFreshness(ago(READ_STALE_MS), NOW, NOW))).toBeNull();
  });

  it('never tells anyone, or anything, to fetch on its own — only that a person should', () => {
    const words = staleCloneWarning(yardFreshness(NOW, ago(CLONE_STALE_MS), NOW))!;
    expect(words).toContain('fetch, then look again');
    expect(words).not.toMatch(/automatic|will fetch|fetching now/i);
  });
});
