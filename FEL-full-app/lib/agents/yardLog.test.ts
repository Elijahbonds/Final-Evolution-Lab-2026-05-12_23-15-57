import { describe, expect, it } from 'vitest';
import { LOG_CAP, logCoverage, logSince, moveWords, recordMoves, type LogEntry, type YardMove } from './yardLog';
import { STATE_COLOUR, type AgentState } from './agentState';

const T = Date.UTC(2026, 11, 29, 8, 0, 0);
const move = (id: string, from: AgentState, to: AgentState): YardMove => ({ id, name: id.toUpperCase(), from, to });

describe('the log keeps what it saw, newest first', () => {
  it('records a move with the moment it was seen', () => {
    const log = recordMoves([], [move('builder', 'idle', 'working')], T);
    expect(log).toEqual([{ id: 'builder', name: 'BUILDER', from: 'idle', to: 'working', atMs: T }]);
  });

  it('newest goes on top, so the panel reads downwards into the past', () => {
    let log = recordMoves([], [move('a', 'idle', 'working')], T);
    log = recordMoves(log, [move('b', 'working', 'blocked')], T + 30_000);
    expect(log.map((e) => e.id)).toEqual(['b', 'a']);
  });

  it('several moves on one tick all carry that tick’s time', () => {
    const log = recordMoves([], [move('a', 'idle', 'working'), move('b', 'idle', 'review')], T);
    expect(log.map((e) => e.atMs)).toEqual([T, T]);
    expect(log).toHaveLength(2);
  });

  it('never touches the log it was given', () => {
    const first = recordMoves([], [move('a', 'idle', 'working')], T);
    const snapshot = [...first];
    recordMoves(first, [move('b', 'idle', 'working')], T + 1);
    expect(first).toEqual(snapshot);
  });
});

describe('a quiet tick changes nothing at all', () => {
  it('returns the SAME array, so a panel cannot be made to flicker thirty seconds at a time', () => {
    const log = recordMoves([], [move('a', 'idle', 'working')], T);
    expect(recordMoves(log, [], T + 30_000)).toBe(log);       // identity, not just equality
  });

  it('an empty log stays empty through any number of quiet ticks', () => {
    let log: readonly LogEntry[] = [];
    for (let i = 0; i < 50; i += 1) log = recordMoves(log, [], T + i * 30_000);
    expect(log).toEqual([]);
  });
});

describe('the log is bounded, so a tab left open all day cannot grow without end', () => {
  it('keeps at most the cap, dropping the oldest', () => {
    let log: readonly LogEntry[] = [];
    for (let i = 0; i < LOG_CAP + 25; i += 1) log = recordMoves(log, [move(`n${i}`, 'idle', 'working')], T + i * 1000);
    expect(log).toHaveLength(LOG_CAP);
    expect(log[0].id).toBe(`n${LOG_CAP + 24}`);                // newest kept
    expect(log.some((e) => e.id === 'n0')).toBe(false);        // oldest dropped
  });

  it('a single tick with more moves than the cap is still capped', () => {
    const many = Array.from({ length: LOG_CAP * 2 }, (_, i) => move(`m${i}`, 'idle', 'working'));
    expect(recordMoves([], many, T)).toHaveLength(LOG_CAP);
  });

  it('a cap of zero keeps nothing rather than throwing or going negative', () => {
    expect(recordMoves([], [move('a', 'idle', 'working')], T, 0)).toEqual([]);
    expect(recordMoves([], [move('a', 'idle', 'working')], T, -5)).toEqual([]);
  });
});

describe('it says how far back it can honestly speak for', () => {
  it('watching time is measured from when the page opened, not from the oldest entry', () => {
    const log = recordMoves([], [move('a', 'idle', 'working')], T + 59 * 60_000);
    const c = logCoverage(log, T, T + 60 * 60_000);
    expect(c.watchedMs).toBe(60 * 60_000);                     // an hour watched…
    expect(c.seen).toBe(1);                                    // …and one thing seen in it
    expect(c.oldestMs).toBe(T + 59 * 60_000);
  });

  it('an empty log has watched the whole time and seen nothing — not "nothing happened, probably"', () => {
    const c = logCoverage([], T, T + 10 * 60_000);
    expect(c.seen).toBe(0);
    expect(c.watchedMs).toBe(10 * 60_000);
    expect(c.oldestMs).toBeUndefined();
    expect(c.full).toBe(false);
  });

  it('once the ring has wrapped it admits it no longer reaches back to the start', () => {
    let log: readonly LogEntry[] = [];
    for (let i = 0; i < LOG_CAP + 5; i += 1) log = recordMoves(log, [move(`n${i}`, 'idle', 'working')], T + i * 1000);
    expect(logCoverage(log, T, T + 10 * 60_000).full).toBe(true);
  });

  it('never reports a negative watch, even if the clock steps backwards', () => {
    expect(logCoverage([], T, T - 5_000).watchedMs).toBe(0);
  });
});

describe('what a move reads as', () => {
  it('says what just happened, in words about the agent', () => {
    expect(moveWords(move('builder', 'idle', 'working'))).toBe('BUILDER started working');
    expect(moveWords(move('qa', 'working', 'blocked'))).toBe('QA hit a conflict');
    expect(moveWords(move('pm', 'working', 'offline'))).toBe('PM stood down');
    expect(moveWords(move('lead', 'working', 'review'))).toBe('LEAD finished — waiting on a merge');
    expect(moveWords(move('ops', 'working', 'idle'))).toBe('OPS went quiet');
  });

  it('every state the yard can be in has words, so a line can never come out half-written', () => {
    for (const to of Object.keys(STATE_COLOUR) as AgentState[]) {
      const words = moveWords(move('x', 'idle', to));
      expect(words.startsWith('X ')).toBe(true);
      expect(words).not.toContain('undefined');
      expect(words.length).toBeGreaterThan(3);
    }
  });
});

describe('what changed since I last looked', () => {
  it('takes only the moves at or after the moment asked for', () => {
    let log: readonly LogEntry[] = [];
    log = recordMoves(log, [move('old', 'idle', 'working')], T);
    log = recordMoves(log, [move('new', 'idle', 'working')], T + 60_000);
    expect(logSince(log, T + 30_000).map((e) => e.id)).toEqual(['new']);
    expect(logSince(log, T).map((e) => e.id)).toEqual(['new', 'old']);
    expect(logSince(log, T + 120_000)).toEqual([]);
  });
});
