import { describe, expect, it } from 'vitest';
import { FLEET, agentBranchNs, agentById, seenAgents, type AgentDef } from './fleet';
import { WORKING_WINDOW_MS, agentLineOf, agentStateOf, tally, STATE_COLOUR, STATE_LAMP, type AgentFacts } from './agentState';

const NOW = Date.parse('2026-12-28T12:00:00Z');
const seen: AgentDef = { id: 'x', name: 'X', post: 'builder', tier: 'frontier', owns: '', refuses: '', feed: 'branch', branchPrefix: ['hub/'], source: 'test', hue: 0 };
const unseen: AgentDef = { ...seen, id: 'y', name: 'Y', feed: 'none', branchPrefix: undefined };
const facts = (o: Partial<AgentFacts> = {}): AgentFacts => ({ id: 'x', branch: 'hub/a', lastCommitMs: NOW - 1000, lastSubject: 'did a thing', ahead: 1, behind: 0, ...o });

describe('agentStateOf', () => {
  it('reads a recent commit as working', () => {
    expect(agentStateOf(seen, facts(), NOW)).toBe('working');
  });

  it('is offline for an agent with no feed, whatever git says', () => {
    // THE RULE THIS FILE EXISTS FOR: a busy-looking fact set cannot make an unseeable agent look busy.
    expect(agentStateOf(unseen, facts(), NOW)).toBe('offline');
    expect(agentStateOf(unseen, facts({ lastCommitMs: NOW }), NOW)).toBe('offline');
  });

  it('is offline when the agent has a feed but no branch here', () => {
    expect(agentStateOf(seen, null, NOW)).toBe('offline');
    expect(agentStateOf(seen, { id: 'x' }, NOW)).toBe('offline');
  });

  it('reads a real conflict as blocked, ahead of everything else', () => {
    expect(agentStateOf(seen, facts({ conflicted: true, lastCommitMs: NOW }), NOW)).toBe('blocked');
  });

  it('reads quiet work that is ahead of the lane as waiting on a merge', () => {
    expect(agentStateOf(seen, facts({ lastCommitMs: NOW - WORKING_WINDOW_MS - 1, ahead: 3 }), NOW)).toBe('review');
  });

  it('reads quiet work with nothing ahead as idle', () => {
    expect(agentStateOf(seen, facts({ lastCommitMs: NOW - WORKING_WINDOW_MS - 1, ahead: 0 }), NOW)).toBe('idle');
  });

  it('reads a commit stamped in the future as working, not as idle', () => {
    // another machine's clock runs fast; the yard must not read that as "stopped an hour ago"
    expect(agentStateOf(seen, facts({ lastCommitMs: NOW + 60_000 }), NOW)).toBe('working');
  });

  it('falls back to ahead/behind when the branch carries no date', () => {
    expect(agentStateOf(seen, { id: 'x', branch: 'hub/a', ahead: 2 }, NOW)).toBe('review');
    expect(agentStateOf(seen, { id: 'x', branch: 'hub/a', ahead: 0 }, NOW)).toBe('idle');
  });

  it('is exactly at the window boundary, not off by one', () => {
    expect(agentStateOf(seen, facts({ lastCommitMs: NOW - WORKING_WINDOW_MS + 1 }), NOW)).toBe('working');
    expect(agentStateOf(seen, facts({ lastCommitMs: NOW - WORKING_WINDOW_MS }), NOW)).toBe('review');
  });
});

describe('agentLineOf', () => {
  it('says where an unseeable agent stands, and that it cannot be seen', () => {
    const line = agentLineOf(unseen, null, 'offline');
    expect(line).toContain('at its post');
    expect(line).toContain('not visible from this repository');
  });

  it('shows the commit subject for an agent at work', () => {
    expect(agentLineOf(seen, facts(), 'working')).toBe('did a thing');
  });

  it('names the reason on a blocked or waiting agent', () => {
    expect(agentLineOf(seen, facts(), 'blocked')).toContain('cannot reach the lane');
    expect(agentLineOf(seen, facts(), 'review')).toContain('waiting on a merge');
  });

  it('falls back to the branch when a commit has no subject', () => {
    expect(agentLineOf(seen, facts({ lastSubject: '  ' }), 'working')).toBe('hub/a');
  });
});

describe('the fleet roster', () => {
  it('has a unique id and a unique name for every agent', () => {
    expect(new Set(FLEET.map((a) => a.id)).size).toBe(FLEET.length);
    expect(new Set(FLEET.map((a) => a.name)).size).toBe(FLEET.length);
  });

  it('cites a source for every row, so no agent is invented', () => {
    for (const a of FLEET) expect(a.source.trim().length, a.id).toBeGreaterThan(8);
  });

  it('says what every agent refuses, not only what it does', () => {
    for (const a of FLEET) expect(a.refuses.trim().length, a.id).toBeGreaterThan(8);
  });

  it('gives every agent a branch prefix exactly when it has a branch feed', () => {
    for (const a of FLEET) {
      if (a.feed === 'branch') expect(a.branchPrefix?.length, a.id).toBeGreaterThan(0);
      else expect(a.branchPrefix, a.id).toBeUndefined();
    }
  });

  it('keeps the four Hub agents the Hub repo is pinned to', () => {
    for (const id of ['lead', 'gameplay', 'art-3d', 'qa']) expect(agentById(id)?.post, id).toBe('hub');
  });

  // Owner, 2026-12-28: every agent lands its work here, under `agent/<id>/...`, so every agent is watched.
  it('watches every agent, each under its own namespace', () => {
    expect(seenAgents().length).toBe(FLEET.length);
    for (const a of FLEET) {
      expect(a.branchPrefix, a.id).toBeTruthy();
      expect(a.branchPrefix, a.id).toContain(agentBranchNs(a.id));
    }
  });

  // THE RULE THE YARD RESTS ON, restated for the watched world: being watched is not being seen. Every agent now has
  // a namespace, so the thing that must not drift is that an EMPTY namespace still reads offline and frozen. If this
  // ever goes green on a 'working', the yard has started inventing activity for an agent that has landed nothing.
  it('a watched agent with nothing landed is still offline, never busy', () => {
    for (const a of FLEET) {
      expect(agentStateOf(a, null, NOW), a.id).toBe('offline');
      expect(agentStateOf(a, { id: a.id }, NOW), a.id).toBe('offline');
    }
  });

  it('a deliberately unwatched agent is offline whatever git seems to say', () => {
    const unwatched = { ...FLEET[0], feed: 'none' as const };
    const busy = { id: unwatched.id, branch: 'agent/x/now', lastCommitMs: NOW, ahead: 3, conflicted: false };
    expect(agentStateOf(unwatched, busy, NOW)).toBe('offline');
  });

  it('gives every state a colour and a lamp level', () => {
    for (const s of ['working', 'review', 'blocked', 'idle', 'offline'] as const) {
      expect(STATE_COLOUR[s]).toMatch(/^#[0-9a-f]{6}$/);
      expect(STATE_LAMP[s]).toBeGreaterThanOrEqual(0);
    }
    expect(STATE_LAMP.offline).toBe(0);
  });
});

describe('tally', () => {
  it('counts every state, including the ones at zero', () => {
    expect(tally(['working', 'working', 'blocked'])).toEqual({ working: 2, review: 0, blocked: 1, idle: 0, offline: 0 });
  });
});
