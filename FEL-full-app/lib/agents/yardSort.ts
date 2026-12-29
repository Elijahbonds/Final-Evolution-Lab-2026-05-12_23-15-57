/**
 * lib/agents/yardSort.ts — how the yard's readout is ordered. Pure: no scene, no DOM, no clock of its own.
 *
 * The readout has always listed the fleet in ROSTER order — the order the bodies stand in, rank by rank. That is the
 * right default, because a row's place on the list matches a body's place in the yard and the eye can go from one to
 * the other. It is the wrong order for the question an owner actually arrives with, which is "who needs me": with
 * twenty-seven rows, a blocked agent sits wherever its rank happens to put it.
 *
 * So the order is a choice, and `roster` stays the default. Every sort here is STABLE — ties keep roster order — so
 * a list never reshuffles under the eye between refreshes when nothing meaningful has changed.
 *
 * Owner, 2026-12-29: new features ship switched OFF. The sort control is behind AGENT_YARD_INTERACT_ENABLED; with the
 * flag off the readout is in roster order and there is nothing to press. This module is pure either way.
 */

import type { AgentState } from './agentState';

/** The orders the readout can be put in. `roster` is how the bodies stand, and the default. */
export const YARD_SORTS = ['roster', 'state', 'recent', 'name'] as const;
export type YardSort = (typeof YARD_SORTS)[number];

export const YARD_SORT_LABEL: Readonly<Record<YardSort, string>> = Object.freeze({
  roster: 'as they stand',
  state: 'who needs me',
  recent: 'last worked',
  name: 'by name',
});

/**
 * WHO NEEDS ME, most first. Blocked is top because it cannot move without a person; review is next because it is
 * waiting on a merge that only someone else can do. Working and idle need nothing. Offline is last: an agent with
 * nothing landed is not a problem to solve, and putting it above a working one would be the yard shouting again.
 */
export const STATE_URGENCY: Readonly<Record<AgentState, number>> = Object.freeze({
  blocked: 0,
  review: 1,
  working: 2,
  idle: 3,
  offline: 4,
});

/** The least a row must have to be ordered. The readout's rows have more; this is all the sorting reads. */
export interface SortableRow {
  readonly name: string;
  readonly state: AgentState;
  /** Epoch ms of this agent's newest commit here, or undefined if it has landed nothing. */
  readonly lastMs?: number;
}

/** Is `mode` one of ours? Anything else — a stale value in storage, a hand-typed query — falls back to roster. */
export function isYardSort(mode: unknown): mode is YardSort {
  return typeof mode === 'string' && (YARD_SORTS as readonly string[]).includes(mode);
}

/**
 * Order `rows` by `mode`, STABLY, without touching the array given. An unknown mode orders by roster rather than
 * throwing: the readout is a view, and a bad sort key is not worth a blank panel.
 */
export function sortYardRows<T extends SortableRow>(rows: readonly T[], mode: YardSort): T[] {
  const out = rows.map((row, at) => ({ row, at }));
  const roster = (a: { at: number }, b: { at: number }) => a.at - b.at;

  if (mode === 'state') {
    out.sort((a, b) => (STATE_URGENCY[a.row.state] - STATE_URGENCY[b.row.state]) || roster(a, b));
  } else if (mode === 'recent') {
    // newest work first; an agent that has landed nothing has no place on a timeline, so it keeps roster order last
    out.sort((a, b) => {
      const x = a.row.lastMs;
      const y = b.row.lastMs;
      if (x === undefined && y === undefined) return roster(a, b);
      if (x === undefined) return 1;
      if (y === undefined) return -1;
      return (y - x) || roster(a, b);
    });
  } else if (mode === 'name') {
    // localeCompare so "Art 3D" and "art 3d" sort together rather than by code point
    out.sort((a, b) => a.row.name.localeCompare(b.row.name, 'en', { sensitivity: 'base' }) || roster(a, b));
  }

  return out.map((o) => o.row);
}
