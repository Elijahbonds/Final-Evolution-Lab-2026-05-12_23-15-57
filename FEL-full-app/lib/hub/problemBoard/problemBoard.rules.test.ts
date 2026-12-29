import { describe, expect, it } from 'vitest';
import type { Actor, BoardState, Card, Evidence, RuleTouch } from './types';
import {
  editProposal, hasValidCyberCheck, hasValidElijahApproval, proposalContentHash, recordCyberCheck,
  BoardError, MAX_PROPOSALS_PER_CARD, acceptProposal, addChallenge, addProposal, answerChallenge, emptyBoard,
  exportHook, finishTrial, markBuilt, postImprovement, postProblem, postResult, recordElijahApproval, rejectCard,
  startBuilding, startTrial, wallboardData, PROBLEM_COLOR, IMPROVEMENT_COLOR,
} from './engine';

const agent = (id: string): Actor => ({ id, kind: 'agent' });
const elijah: Actor = { id: 'elijah', kind: 'owner' };
const EV: Evidence[] = [{ kind: 'log', ref: 'local log' }];
const T0 = Date.parse('2026-12-28T20:00:00-08:00');

function approve(s: BoardState, c: Card, index = 0) {
  const p = c.proposals[index];
  return recordElijahApproval(s, elijah, c.id, p.id, proposalContentHash(c, p), 'approved', T0);
}
function cyberPass(s: BoardState, c: Card, checked = true) {
  const p = c.proposals.find((x) => x.id === c.acceptedProposalId)!;
  return recordCyberCheck(s, agent('cyber'), c.id, { proposalId: p.id, contentHash: proposalContentHash(c, p), checked }, T0);
}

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
      expect(code(() => recordElijahApproval(s, agent('pm'), c.id, p.id, proposalContentHash(c, p), 'ok', T0))).toBe('forbidden');
      recordElijahApproval(s, elijah, c.id, p.id, proposalContentHash(c, p), 'approved', T0);
      expect(acceptProposal(s, agent('pm'), c.id, p.id, T0).status).toBe('accepted');
    });
  }

  it('a proposal that touches no gated rule does not need Elijah', () => {
    const s = emptyBoard();
    const c = problem(s);
    expect(addProposal(s, agent('autopilot'), c.id, prop({ touches: ['none'] }), T0).needsElijah).toBe(false);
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
    const built = { switchOff: true, testsPassed: true, screenshots: ['a.png'] };
    expect(code(() => markBuilt(s, agent('research'), i.id, built, T0))).toBe('invalid');
    cyberPass(s, i);
    expect(code(() => markBuilt(s, agent('research'), i.id, { ...built, switchOff: false }, T0))).toBe('invalid');
    expect(code(() => markBuilt(s, agent('research'), i.id, { ...built, testsPassed: false }, T0))).toBe('invalid');
    for (const claim of [false, true]) {
      expect(code(() => markBuilt(s, agent('research'), i.id, { ...built, cyberChecked: claim } as never, T0))).toBe('forbidden');
    }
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
    cyberPass(s, i);
    markBuilt(s, agent('research'), i.id, { switchOff: true, testsPassed: true, screenshots: ['a.png'] }, T0);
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

describe('Cyber review: approval bound to one proposal', () => {
  it('approval of one proposal does not approve another existing or later proposal', () => {
    const s = emptyBoard();
    const c = problem(s);
    const a = addProposal(s, agent('autopilot'), c.id, prop({ touches: ['ships'] }), T0);
    const other = addProposal(s, agent('autopilot'), c.id, prop({ touches: ['ships'] }), T0);
    approve(s, c, 0);
    const later = addProposal(s, agent('autopilot'), c.id, prop({ touches: ['ships'] }), T0);
    expect(c.proposals[0].elijahApproval).toMatchObject({ proposalId: a.id, contentHash: proposalContentHash(c, a) });
    for (const p of [other, later]) expect(code(() => acceptProposal(s, agent('pm'), c.id, p.id, T0))).toBe('needs_elijah');

    // Copying an approval record onto another identical proposal does not transfer it.
    other.elijahApproval = a.elijahApproval;
    expect(code(() => acceptProposal(s, agent('pm'), c.id, other.id, T0))).toBe('needs_elijah');
    expect(acceptProposal(s, agent('pm'), c.id, a.id, T0).acceptedProposalId).toBe(a.id);
  });

  it('requires the exact proposal and the content hash that was reviewed', () => {
    const s = emptyBoard();
    const c = problem(s);
    const p = addProposal(s, agent('autopilot'), c.id, prop({ touches: ['merges'] }), T0);
    const otherCard = problem(s);
    expect(code(() => recordElijahApproval(s, elijah, c.id, '', proposalContentHash(c, p), undefined, T0))).toBe('invalid');
    expect(code(() => recordElijahApproval(s, elijah, otherCard.id, p.id, proposalContentHash(c, p)))).toBe('not_found');
    const old = proposalContentHash(c, p);
    editProposal(s, agent('autopilot'), c.id, p.id, { change: 'A different fix' }, T0);
    expect(code(() => recordElijahApproval(s, elijah, c.id, p.id, old, undefined, T0))).toBe('invalid');
    expect(c.proposals[0].elijahApproval).toBeUndefined();
  });

  const edits: Parameters<typeof editProposal>[4][] = [
    { change: 'Changed' },
    { evidence: [{ kind: 'note', ref: 'different evidence' }] },
    { cost: '$10' },
    { risk: 'high' },
    { touches: ['deletes'] },
    { doerId: 'research' },
  ];
  for (const change of edits) {
    it('an edit voids approval: ' + Object.keys(change)[0], () => {
      const s = emptyBoard();
      const c = problem(s);
      const p = addProposal(s, agent('autopilot'), c.id, prop({ touches: ['ships'] }), T0);
      approve(s, c);
      const edited = editProposal(s, agent('autopilot'), c.id, p.id, change, T0);
      expect(edited.elijahApproval).toBeUndefined();
      expect(code(() => acceptProposal(s, agent('pm'), c.id, p.id, T0))).toBe('needs_elijah');
      approve(s, c);
      expect(acceptProposal(s, agent('pm'), c.id, p.id, T0).status).toBe('accepted');
    });
  }

  it('editing back to the original content does not restore approval', () => {
    const s = emptyBoard();
    const c = problem(s);
    const p = addProposal(s, agent('autopilot'), c.id, prop({ touches: ['ships'] }), T0);
    approve(s, c);
    editProposal(s, agent('autopilot'), c.id, p.id, { change: 'Changed' }, T0);
    editProposal(s, agent('autopilot'), c.id, p.id, { change: 'Fix it' }, T0);
    expect(code(() => acceptProposal(s, agent('pm'), c.id, p.id, T0))).toBe('needs_elijah');
  });

  it('detects a direct change to stored content and does not revive it after a revert', () => {
    const s = emptyBoard();
    const c = problem(s);
    const p = addProposal(s, agent('autopilot'), c.id, prop({ touches: ['ships'] }), T0);
    approve(s, c);
    (p as { change: string }).change = 'Changed directly';
    expect(hasValidElijahApproval(c, p)).toBe(false);
    expect(code(() => acceptProposal(s, agent('pm'), c.id, p.id, T0))).toBe('needs_elijah');
    (p as { change: string }).change = 'Fix it';
    expect(code(() => acceptProposal(s, agent('pm'), c.id, p.id, T0))).toBe('needs_elijah');
  });

  it('only the author or Elijah edits, and an invalid edit changes nothing', () => {
    const s = emptyBoard();
    const c = problem(s);
    const p = addProposal(s, agent('autopilot'), c.id, prop({ touches: ['ships'] }), T0);
    approve(s, c);
    const before = proposalContentHash(c, p);
    expect(code(() => editProposal(s, agent('research'), c.id, p.id, { change: 'Other' }, T0))).toBe('forbidden');
    expect(code(() => editProposal(s, elijah, c.id, p.id, { change: 'Other', touches: [] }, T0))).toBe('invalid');
    expect(code(() => editProposal(s, elijah, c.id, p.id, { needsElijah: false } as never, T0))).toBe('invalid');
    expect(proposalContentHash(c, c.proposals[0])).toBe(before);
    expect(hasValidElijahApproval(c, c.proposals[0])).toBe(true);
  });

  for (const touch of ['ships', 'deletes', 'spends', 'merges', 'rule_change', 'adds_db_table', 'live_site', 'mac_mini'] as RuleTouch[]) {
    it('derives approval from ' + touch + ' even when the stored flag says false', () => {
      const s = emptyBoard();
      const c = problem(s);
      const input = { ...prop({ touches: [touch] }), needsElijah: false, needsElijahReasons: [] };
      const p = addProposal(s, agent('autopilot'), c.id, input, T0);
      expect(p.needsElijah).toBe(true);
      (p as { needsElijah: boolean }).needsElijah = false;
      expect(wallboardData(s, T0).cards[0].needsElijah).toBe(true);
      expect(code(() => acceptProposal(s, agent('pm'), c.id, p.id, T0))).toBe('needs_elijah');
      approve(s, c);
      expect(code(() => acceptProposal(s, agent('pm'), c.id, p.id, T0))).toBe('ok');
    });
  }

  it('fails closed when stored touches are unknown', () => {
    const s = emptyBoard();
    const c = problem(s);
    const p = addProposal(s, agent('autopilot'), c.id, prop(), T0);
    (p.touches as RuleTouch[]).push('unknown' as RuleTouch);
    expect(code(() => acceptProposal(s, agent('pm'), c.id, p.id, T0))).toBe('needs_elijah');
  });

  it('changing an accepted proposal blocks its result and export until approved again', () => {
    const s = emptyBoard();
    const c = problem(s);
    const p = addProposal(s, agent('autopilot'), c.id, prop(), T0);
    acceptProposal(s, agent('pm'), c.id, p.id, T0);
    editProposal(s, agent('autopilot'), c.id, p.id, { touches: ['deletes'] }, T0);
    expect(code(() => postResult(s, agent('autopilot'), c.id, { worked: true, summary: 'done' }, T0))).toBe('needs_elijah');
    approve(s, c);
    postResult(s, agent('autopilot'), c.id, { worked: true, summary: 'done' }, T0);
    expect(exportHook(s)).toHaveLength(1);
    (c.proposals[0] as { change: string }).change = 'Later change';
    expect(exportHook(s)).toEqual([]);
  });
});

describe('Cyber review: Cyber check', () => {
  function building(s: BoardState) {
    const c = improvement(s, 'research');
    const p = addProposal(s, agent('research'), c.id, prop(), T0);
    acceptProposal(s, agent('pm'), c.id, p.id, T0);
    startBuilding(s, agent('research'), c.id, 'lane/check', T0);
    return { c, p };
  }
  const built = { switchOff: true, testsPassed: true, screenshots: ['a.png'] };

  it('only the Cyber agent can set or withdraw the check', () => {
    const s = emptyBoard();
    const { c, p } = building(s);
    const input = { proposalId: p.id, contentHash: proposalContentHash(c, p), checked: true };
    const others: Actor[] = [agent('research'), agent('pm'), elijah, { id: 'cyber', kind: 'owner' }, agent('Cyber'), { id: 'cyber-2', kind: 'agent' }];
    for (const actor of others) {
      expect(code(() => recordCyberCheck(s, actor, c.id, input, T0))).toBe('forbidden');
      expect(code(() => markBuilt(s, actor, c.id, { ...built, cyberChecked: true } as never, T0))).toBe('forbidden');
    }
    expect(code(() => markBuilt(s, agent('research'), c.id, built, T0))).toBe('invalid');
    c.build.cyberChecked = true;
    expect(hasValidCyberCheck(c)).toBe(false);
    expect(code(() => markBuilt(s, agent('research'), c.id, built, T0))).toBe('invalid');

    expect(code(() => recordCyberCheck(s, agent('cyber'), c.id, { ...input, contentHash: 'stale' }, T0))).toBe('invalid');
    expect(code(() => recordCyberCheck(s, agent('cyber'), c.id, { ...input, proposalId: '#0000' }, T0))).toBe('invalid');
    cyberPass(s, c);
    expect(code(() => recordCyberCheck(s, elijah, c.id, { ...input, checked: false }, T0))).toBe('forbidden');
    expect(hasValidCyberCheck(c)).toBe(true);
    markBuilt(s, agent('research'), c.id, built, T0);
    cyberPass(s, c, false);
    expect(code(() => startTrial(s, agent('research'), c.id, 10, T0))).toBe('invalid');
    cyberPass(s, c);
    startTrial(s, agent('research'), c.id, 10, T0);
  });

  it('an edit voids the Cyber check and blocks the rest of the build', () => {
    const s = emptyBoard();
    const { c, p } = building(s);
    cyberPass(s, c);
    editProposal(s, agent('research'), c.id, p.id, { change: 'Changed improvement' }, T0);
    expect(hasValidCyberCheck(c)).toBe(false);
    expect(c.build.cyberChecked).toBe(false);
    expect(code(() => markBuilt(s, agent('research'), c.id, built, T0))).toBe('needs_elijah');
    approve(s, c);
    expect(code(() => markBuilt(s, agent('research'), c.id, built, T0))).toBe('invalid');
    cyberPass(s, c);
    markBuilt(s, agent('research'), c.id, built, T0);
    c.build.lane = 'lane/different';
    expect(code(() => startTrial(s, agent('research'), c.id, 10, T0))).toBe('invalid');
  });
});

describe('Cyber review: sample data', () => {
  it('labels every sample card and excludes samples from export', async () => {
    const { seedSampleBoard } = await import('./samples');
    const s = seedSampleBoard(emptyBoard(), T0);
    expect(s.cards.length).toBeGreaterThan(0);
    for (const c of s.cards) {
      expect(c.sample).toBe(true);
      expect(c.exportMarks).toEqual({ sharedBrainPlaybook: false, aiGymExample: false });
      c.exportMarks = { sharedBrainPlaybook: true, aiGymExample: true };
    }
    expect(exportHook(s)).toEqual([]);
  });
});
