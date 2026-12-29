import { describe, expect, it } from 'vitest';
import { STATE_URGENCY, YARD_SORTS, YARD_SORT_LABEL, isYardSort, sortYardRows, type SortableRow } from './yardSort';
import { STATE_COLOUR, type AgentState } from './agentState';

/** A readout, in roster order, with one of everything and two pairs that can only be told apart by a tiebreak. */
const NOW = Date.UTC(2026, 11, 29, 6, 0, 0);
const mins = (n: number) => NOW - n * 60_000;

const ROWS: readonly (SortableRow & { id: string })[] = [
  { id: 'a', name: 'Coordinator', state: 'idle', lastMs: mins(200) },
  { id: 'b', name: 'builder', state: 'working', lastMs: mins(5) },
  { id: 'c', name: 'Cyber', state: 'offline' },
  { id: 'd', name: 'Art 3D', state: 'blocked', lastMs: mins(90) },
  { id: 'e', name: 'QA', state: 'review', lastMs: mins(30) },
  { id: 'f', name: 'Lead', state: 'offline' },
  { id: 'g', name: 'pm', state: 'working', lastMs: mins(5) },
];
const ids = (rows: readonly { id: string }[]) => rows.map((r) => r.id).join('');

describe('the readout keeps roster order unless asked otherwise', () => {
  it('roster is the order it was given, untouched', () => {
    expect(ids(sortYardRows(ROWS, 'roster'))).toBe('abcdefg');
  });

  it('it never mutates or re-uses the caller’s array', () => {
    const before = [...ROWS];
    const out = sortYardRows(ROWS, 'state');
    expect(ROWS).toEqual(before);
    expect(out).not.toBe(ROWS);
  });

  it('an empty readout sorts to an empty readout in every mode', () => {
    for (const mode of YARD_SORTS) expect(sortYardRows([], mode)).toEqual([]);
  });
});

describe('who needs me, most first', () => {
  it('blocked, then review, then working, then idle, then offline', () => {
    expect(ids(sortYardRows(ROWS, 'state'))).toBe('debgacf');
  });

  it('an agent with nothing landed never outranks one that is working', () => {
    const out = sortYardRows(ROWS, 'state');
    const working = out.findIndex((r) => r.state === 'working');
    const offline = out.findIndex((r) => r.state === 'offline');
    expect(working).toBeLessThan(offline);
  });

  it('two agents in the same state keep the order they stand in', () => {
    const out = sortYardRows(ROWS, 'state').filter((r) => r.state === 'working');
    expect(ids(out)).toBe('bg');                        // b stands before g, and stays before it
  });

  it('the urgency table covers every state the yard can be in, with no ties', () => {
    const states = Object.keys(STATE_COLOUR) as AgentState[];
    for (const s of states) expect(typeof STATE_URGENCY[s]).toBe('number');
    const ranks = states.map((s) => STATE_URGENCY[s]);
    expect(new Set(ranks).size).toBe(states.length);
  });
});

describe('last worked', () => {
  it('newest first', () => {
    const out = sortYardRows(ROWS, 'recent').filter((r) => r.lastMs !== undefined);
    expect(ids(out)).toBe('bgeda');            // 5m, 5m, 30m, 90m, 200m
  });

  it('an agent that has landed nothing goes last, in roster order, not first', () => {
    const out = sortYardRows(ROWS, 'recent');
    expect(ids(out.slice(-2))).toBe('cf');
    expect(out[0].id).toBe('b');
  });

  it('two commits at the same moment keep roster order', () => {
    expect(ids(sortYardRows(ROWS, 'recent').slice(0, 2))).toBe('bg');
  });

  it('every row having no work is still roster order, not a reshuffle', () => {
    const none = ROWS.map(({ id, name, state }) => ({ id, name, state }));
    expect(ids(sortYardRows(none, 'recent'))).toBe('abcdefg');
  });
});

describe('by name', () => {
  it('ignores case, so builder sorts with the B names and not after the Zs', () => {
    // Art 3D, builder, Coordinator, Cyber, Lead, pm, QA — "builder" among the Bs, "pm" before "QA"
    expect(ids(sortYardRows(ROWS, 'name'))).toBe('dbacfge');
  });
});

describe('a bad sort mode is a view problem, not a crash', () => {
  it('isYardSort admits exactly the four and nothing else', () => {
    for (const m of YARD_SORTS) expect(isYardSort(m)).toBe(true);
    for (const m of ['', 'STATE', 'urgent', null, undefined, 7, {}]) expect(isYardSort(m)).toBe(false);
  });

  it('an unknown mode falls back to roster rather than throwing or blanking the list', () => {
    expect(ids(sortYardRows(ROWS, 'nonsense' as never))).toBe('abcdefg');
  });

  it('every mode has a label, so a control can never render a blank button', () => {
    for (const m of YARD_SORTS) expect(YARD_SORT_LABEL[m].length).toBeGreaterThan(0);
  });
});
