import { describe, expect, it } from 'vitest';
import type { Actor, BoardState, Evidence } from './types';
import {
  BoardError, MAX_PROPOSALS_PER_CARD, acceptProposal, addChallenge, addProposal, answerChallenge, emptyBoard,
  exportHook, finishTrial, markBuilt, postImprovement, postProblem, postResult, recordElijahApproval, rejectCard,
  startBuilding, startTrial, wallboardData, PROBLEM_COLOR, IMPROVEMENT_COLOR,
} from './engine';

const agent = (id: string): Actor => ({ id, kind: 'agent' });
const elijah: Actor = { id: 'elijah', kind: 'owner' };
const EV: Evidence[] = [{ kind: 'log', ref: 'local log' }];
const T0 = Date.parse('2026-12-28T20:00:00-08:00');

function code(fn: () => unknown): string {
  try { fn(); } catch (e) { return e instanceof BoardError ? e.code : 'other'; }
  return 'ok';
}

function problem(s: BoardState, area: 'work' | 'security' | 'login' | 'database' = 'work') {
  return postProblem(s, agent('research'), { title: 'Build fails on the hub page', ownerId: 'autopilot', area, evidence: EV, blocks: 'the morning ship' }, T0);
}
function improvement(s: BoardState, by = 'research', title = 'Cache the agent list') {
  return postImprovement(s, agent(by), { title, ownerId: 'autopilot', evidence: EV, metric: { name: 'Hub speed', unit: 'ms', betterWhen: 'lower' }, cost: '$0' }, T0);
}
const prop = (over: Partial<Parameters<typeof addProposal>[3]> = {}) => ({
  change: 'Fix it', evidence: EV, cost: '$0', risk: 'low', touches: ['none' as const], doerId: 'autopilot', ...over,
});

describe('cards', () => {
  it('short ids look like #a4f9 and are unique', () => {
    const s = emptyBoard();
    const ids = [problem(s).id, problem(s).id, improvement(s).id];
    for (const id of ids) expect(id).toMatch(/^#[0-9a-f]{4}$/);
    expect(new Set(ids).size).toBe(3);
  });

  it('every card has exactly one owner and one decider from the start', () => {
    const s = emptyBoard();
    const p = problem(s);
    expect(p.ownerId).toBe('autopilot');
    expect(p.decider).toBe('pm');
    expect(problem(s, 'security').decider).toBe('cyber');
    expect(problem(s, 'login').decider).toBe('cyber');
    expect(problem(s, 'database').decider).toBe('cyber');
    expect(code(() => postProblem(s, agent('research'), { title: 'x', ownerId: '', evidence: EV, blocks: 'y' }, T0))).toBe('invalid');
  });

  it('a problem needs evidence and what it blocks', () => {
    const s = emptyBoard();
    expect(code(() => postProblem(s, agent('research'), { title: 'x', ownerId: 'pm', evidence: [], blocks: 'y' }, T0))).toBe('invalid');
    expect(code(() => postProblem(s, agent('research'), { title: 'x', ownerId: 'pm', evidence: EV, blocks: '' }, T0))).toBe('invalid');
  });

  it('problems are triaged the same day; improvements go to the weekly batch', () => {
    const s = emptyBoard();
    const p = problem(s);
    expect(p.review).toBe('same_day');
    expect(Date.parse(p.reviewDue) - T0).toBe(4 * 60 * 60 * 1000); // 8 PM PT -> midnight PT
    const i = improvement(s);
    expect(i.review).toBe('weekly_batch');
    expect(i.status).toBe('weekly_review');
  });

  it('only agents post cards', () => {
    const s = emptyBoard();
    expect(code(() => postProblem(s, elijah, { title: 'x', ownerId: 'pm', evidence: EV, blocks: 'y' }, T0))).toBe('forbidden');
  });
});

describe('improvements: the number, the weekly cap', () => {
  it('rejects an improvement posted without a number', () => {
    const s = emptyBoard();
    expect(code(() => postImprovement(s, agent('research'), { title: 'Nice idea', ownerId: 'pm', evidence: EV, metric: { name: '  ' }, cost: '$0' }, T0))).toBe('invalid');
    expect(code(() => postImprovement(s, agent('research'), { title: 'Nice idea', ownerId: 'pm', evidence: EV, metric: undefined as never, cost: '$0' }, T0))).toBe('invalid');
  });

  it('needs evidence and cost', () => {
    const s = emptyBoard();
    expect(code(() => postImprovement(s, agent('research'), { title: 'a', ownerId: 'pm', evidence: [], metric: { name: 'sign-ups' }, cost: '$0' }, T0))).toBe('invalid');
    expect(code(() => postImprovement(s, agent('research'), { title: 'a', ownerId: 'pm', evidence: EV, metric: { name: 'sign-ups' }, cost: '' }, T0))).toBe('invalid');
  });

  it('each agent may post at most 2 improvements per rolling week', () => {
    const s = emptyBoard();
    improvement(s, 'research', 'one');
    improvement(s, 'research', 'two');
    expect(code(() => postImprovement(s, agent('research'), { title: 'three', ownerId: 'pm', evidence: EV, metric: { name: 'x' }, cost: '$0' }, T0 + 1000))).toBe('cap_reached');
    // another agent has its own count
    expect(improvement(s, 'lead-assistant', 'other').kind).toBe('improvement');
    // after 7 days the first two fall out of the window
    const later = T0 + 7 * 24 * 60 * 60 * 1000 + 1;
    expect(postImprovement(s, agent('research'), { title: 'four', ownerId: 'pm', evidence: EV, metric: { name: 'x' }, cost: '$0' }, later).kind).toBe('improvement');
  });
});

describe('proposals and challenges', () => {
  it('at most 3 proposals per card', () => {
    const s = emptyBoard();
    const c = problem(s);
    for (let i = 0; i < MAX_PROPOSALS_PER_CARD; i++) addProposal(s, agent('autopilot'), c.id, prop({ change: 'fix ' + i }), T0);
    expect(code(() => addProposal(s, agent('autopilot'), c.id, prop({ change: 'fourth' }), T0))).toBe('cap_reached');
    expect(c.proposals.length).toBe(3);
  });

  it('a proposal needs the change, evidence, cost, risk, rule touches and a doer', () => {
    const s = emptyBoard();
    const c = problem(s);
    expect(code(() => addProposal(s, agent('a1'), c.id, prop({ evidence: [] }), T0))).toBe('invalid');
    expect(code(() => addProposal(s, agent('a1'), c.id, prop({ touches: [] }), T0))).toBe('invalid');
    expect(code(() => addProposal(s, agent('a1'), c.id, prop({ doerId: '' }), T0))).toBe('invalid');
  });

  it('a proposal with an open challenge cannot be accepted until answered', () => {
    const s = emptyBoard();
    const c = problem(s);
    const p = addProposal(s, agent('autopilot'), c.id, prop(), T0);
    const ch = addChallenge(s, agent('cyber'), c.id, p.id, { reason: 'breaks consent', evidence: EV }, T0);
    expect(code(() => acceptProposal(s, agent('pm'), c.id, p.id, T0))).toBe('open_challenge');
    expect(code(() => addChallenge(s, agent('cyber'), c.id, p.id, { reason: 'no proof', evidence: [] }, T0))).toBe('invalid');
    answerChallenge(s, agent('autopilot'), c.id, ch.id, 'consent suite still runs', T0);
    expect(acceptProposal(s, agent('pm'), c.id, p.id, T0).status).toBe('accepted');
  });

  it('only the proposal author, card owner, decider or Elijah answers a challenge', () => {
    const s = emptyBoard();
    const c = problem(s);
    const p = addProposal(s, agent('autopilot'), c.id, prop(), T0);
    const ch = addChallenge(s, agent('cyber'), c.id, p.id, { reason: 'r', evidence: EV }, T0);
    expect(code(() => answerChallenge(s, agent('lead-assistant'), c.id, ch.id, 'fine', T0))).toBe('forbidden');
  });
});

describe('one decider, one doer', () => {
  it('only the decider accepts: PM for work, Cyber for security', () => {
    const s = emptyBoard();
    const w = problem(s, 'work');
    const wp = addProposal(s, agent('autopilot'), w.id, prop(), T0);
    expect(code(() => acceptProposal(s, agent('cyber'), w.id, wp.id, T0))).toBe('forbidden');
    expect(code(() => acceptProposal(s, agent('research'), w.id, wp.id, T0))).toBe('forbidden');
    expect(acceptProposal(s, agent('pm'), w.id, wp.id, T0).status).toBe('accepted');

    const sec = problem(s, 'database');
    const sp = addProposal(s, agent('autopilot'), sec.id, prop(), T0);
    expect(code(() => acceptProposal(s, agent('pm'), sec.id, sp.id, T0))).toBe('forbidden');
    expect(acceptProposal(s, agent('cyber'), sec.id, sp.id, T0).status).toBe('accepted');
  });

  it('accepting fixes one doer and closes the other proposals', () => {
    const s = emptyBoard();
    const c = problem(s);
    const a = addProposal(s, agent('autopilot'), c.id, prop({ doerId: 'autopilot' }), T0);
    const b = addProposal(s, agent('research'), c.id, prop({ doerId: 'research' }), T0);
    acceptProposal(s, agent('pm'), c.id, a.id, T0);
    expect(c.doerId).toBe('autopilot');
    expect(b.status).toBe('rejected');
    expect(code(() => acceptProposal(s, agent('pm'), c.id, b.id, T0))).toBe('bad_state');
  });

  it('only the doer posts the result; worked results are marked for export', () => {
    const s = emptyBoard();
    const c = problem(s);
    const a = addProposal(s, agent('autopilot'), c.id, prop(), T0);
    acceptProposal(s, agent('pm'), c.id, a.id, T0);
    expect(code(() => postResult(s, agent('research'), c.id, { worked: true, summary: 'done' }, T0))).toBe('forbidden');
    postResult(s, agent('autopilot'), c.id, { worked: true, summary: 'fixed' }, T0);
    expect(c.status).toBe('resolved');
    expect(c.exportMarks).toEqual({ sharedBrainPlaybook: true, aiGymExample: true });
    expect(exportHook(s).map((x) => x.cardId)).toEqual([c.id]);
  });
});

describe('needs Elijah', () => {
  for (const touch of ['ships', 'deletes', 'spends', 'merges', 'rule_change', 'adds_db_table'] as const) {
    it(`a proposal that ${touch} needs Elijah and cannot be accepted without his approval`, () => {
      const s = emptyBoard();
      const c = problem(s);
      const p = addProposal(s, agent('autopilot'), c.id, prop({ touches: [touch] }), T0);
      expect(p.needsElijah).toBe(true);
      expect(code(() => acceptProposal(s, agent('pm'), c.id, p.id, T0))).toBe('needs_elijah');
      expect(code(() => recordElijahApproval(s, agent('pm'), c.id, 'ok', T0))).toBe('forbidden');
      recordElijahApproval(s, elijah, c.id, 'approved', T0);
      expect(acceptProposal(s, agent('pm'), c.id, p.id, T0).status).toBe('accepted');
    });
  }

  it('a proposal that touches no gated rule does not need Elijah', () => {
    const s = emptyBoard();
    const c = problem(s);
    expect(addProposal(s, agent('autopilot'), c.id, prop({ touches: ['mac_mini'] }), T0).needsElijah).toBe(false);
  });
});

describe('improvement build and trial', () => {
  function accepted(s: BoardState) {
    const i = improvement(s, 'research');
    const p = addProposal(s, agent('lead-assistant'), i.id, prop({ doerId: 'lead-assistant' }), T0);
    acceptProposal(s, agent('pm'), i.id, p.id, T0);
    return i;
  }

  it('the agent that suggested the improvement is the doer', () => {
    const s = emptyBoard();
    const i = accepted(s);
    expect(i.doerId).toBe('research');
    expect(i.proposals[0].doerId).toBe('research');
  });

  it('goes accepted -> building -> built (switch off) -> trial -> kept, only in order and only by the doer', () => {
    const s = emptyBoard();
    const i = accepted(s);
    expect(code(() => startTrial(s, agent('research'), i.id, 10, T0))).toBe('bad_state');
    expect(code(() => startBuilding(s, agent('lead-assistant'), i.id, 'lane/x', T0))).toBe('forbidden');
    startBuilding(s, agent('research'), i.id, 'lane/x', T0);
    expect(i.status).toBe('building');
    const built = { switchOff: true, testsPassed: true, cyberChecked: true, screenshots: ['a.png'] };
    expect(code(() => markBuilt(s, agent('research'), i.id, { ...built, switchOff: false }, T0))).toBe('invalid');
    expect(code(() => markBuilt(s, agent('research'), i.id, { ...built, testsPassed: false }, T0))).toBe('invalid');
    expect(code(() => markBuilt(s, agent('research'), i.id, { ...built, cyberChecked: false }, T0))).toBe('invalid');
    expect(code(() => markBuilt(s, agent('research'), i.id, { ...built, screenshots: [] }, T0))).toBe('invalid');
    markBuilt(s, agent('research'), i.id, built, T0);
    expect(i.status).toBe('built');
    startTrial(s, agent('research'), i.id, 820, T0);
    expect(i.status).toBe('trial');
    finishTrial(s, agent('research'), i.id, 'kept', 610, T0);
    expect(i.status).toBe('kept');
    expect(i.trial).toMatchObject({ before: 820, after: 610, moved: true });
    expect(i.exportMarks.aiGymExample).toBe(true);
  });

  it('a trial is kept only if its named number moved the right way', () => {
    const s = emptyBoard();
    const i = accepted(s);
    startBuilding(s, agent('research'), i.id, 'lane/x', T0);
    markBuilt(s, agent('research'), i.id, { switchOff: true, testsPassed: true, cyberChecked: true, screenshots: ['a.png'] }, T0);
    startTrial(s, agent('research'), i.id, 800, T0);
    expect(code(() => finishTrial(s, agent('research'), i.id, 'kept', 800, T0))).toBe('number_not_moved');
    expect(code(() => finishTrial(s, agent('research'), i.id, 'kept', 900, T0))).toBe('number_not_moved'); // lower is better
    finishTrial(s, agent('research'), i.id, 'dropped', 900, T0);
    expect(i.status).toBe('dropped');
    expect(i.trial).toMatchObject({ before: 800, after: 900, moved: false });
    expect(i.exportMarks.sharedBrainPlaybook).toBe(false);
  });
});

describe('rejected ideas', () => {
  it('are saved with the reason, and a repeat by title or number is flagged', () => {
    const s = emptyBoard();
    const i = improvement(s, 'lead-assistant', 'Daily summary email');
    expect(code(() => rejectCard(s, agent('pm'), i.id, '', T0))).toBe('invalid');
    expect(code(() => rejectCard(s, agent('cyber'), i.id, 'cost', T0))).toBe('forbidden');
    rejectCard(s, agent('pm'), i.id, 'adds cost', T0);
    expect(i.rejection?.reason).toBe('adds cost');
    const again = postImprovement(s, agent('assistant-manager'), { title: 'daily  summary email!', ownerId: 'pm', evidence: EV, metric: { name: 'other' }, cost: '$1' }, T0 + 5);
    expect(again.duplicateOf).toEqual([{ rejectedCardId: i.id, matchedOn: 'title', reason: 'adds cost' }]);
    const sameNumber = postImprovement(s, agent('assistant-manager'), { title: 'Different title', ownerId: 'pm', evidence: EV, metric: { name: 'hub  speed' }, cost: '$1' }, T0 + 6);
    expect(sameNumber.duplicateOf[0]).toMatchObject({ rejectedCardId: i.id, matchedOn: 'number' });
  });
});

describe('wallboard data', () => {
  it('gives improvements their own colour, distinct from problems', () => {
    const s = emptyBoard();
    problem(s);
    improvement(s);
    const wb = wallboardData(s, T0);
    const pc = wb.cards.find((c) => c.kind === 'problem')!.color;
    const ic = wb.cards.find((c) => c.kind === 'improvement')!.color;
    expect(pc).toBe(PROBLEM_COLOR);
    expect(ic).toBe(IMPROVEMENT_COLOR);
    expect(pc).not.toBe(ic);
    expect(wb.counts).toMatchObject({ problems: 1, improvements: 1 });
  });
});
