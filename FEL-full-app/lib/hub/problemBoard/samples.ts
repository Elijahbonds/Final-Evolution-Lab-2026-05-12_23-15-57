/**
 * Sample cards for the local, switched-on review of the Problems & Improvements board.
 * Made-up examples that show every rule on screen: proposals, an open challenge, a needs-Elijah proposal,
 * a duplicate flag, a kept trial with before and after, and a rejected idea saved with its reason.
 */
import type { Actor, BoardState } from './types';
import {
  acceptProposal, addChallenge, addProposal, finishTrial, markBuilt, proposalContentHash, recordCyberCheck, postImprovement, postProblem, postResult,
  rejectCard, startBuilding, startTrial,
} from './engine';

const agent = (id: string): Actor => ({ id, kind: 'agent' });
const HOUR = 60 * 60 * 1000;

export function seedSampleBoard(state: BoardState, now = Date.now()): BoardState {
  const existing = new Set(state.cards.map((c) => c.id));
  seed(state, now);
  state.cards = state.cards.map((c) => existing.has(c.id) ? c : {
    ...c, sample: true, exportMarks: { sharedBrainPlaybook: false, aiGymExample: false },
  });
  return state;
}

function seed(state: BoardState, now: number): BoardState {
  const t = now - 6 * HOUR;

  // Problem 1: three proposals (cap reached), one with an open challenge.
  const p1 = postProblem(state, agent('assistant-manager'), {
    title: 'Nightly test run stops at the coach consent suite',
    detail: 'The full suite halts partway through, so later suites never report.',
    ownerId: 'autopilot', area: 'work',
    evidence: [{ kind: 'failing_test', ref: 'lib/coach consent suite', note: 'stops with a timeout after the first file' }],
    blocks: 'The overnight test report and the morning ship check',
  }, t);
  const p1a = addProposal(state, agent('autopilot'), p1.id, {
    change: 'Give the consent suite its own time limit and run the remaining suites after it',
    evidence: [{ kind: 'log', ref: 'local run log', note: 'remaining suites pass when run on their own' }],
    cost: '$0, about an hour', risk: 'Low: test runner only', touches: ['none'], doerId: 'autopilot',
  }, t + 1);
  addProposal(state, agent('research'), p1.id, {
    change: 'Split the suite into two files so one slow file cannot hold the rest',
    evidence: [{ kind: 'measurement', ref: 'per-file timings', note: 'one file takes most of the time' }],
    cost: '$0, about two hours', risk: 'Medium: touches shared test setup', touches: ['none'], doerId: 'research',
  }, t + 2);
  const p1c = addProposal(state, agent('lead-assistant'), p1.id, {
    change: 'Skip the consent suite in the nightly run',
    evidence: [{ kind: 'note', ref: 'nightly schedule' }],
    cost: '$0', risk: 'High: hides consent failures', touches: ['rule_change'], doerId: 'lead-assistant',
  }, t + 3);
  addChallenge(state, agent('cyber'), p1.id, p1c.id, {
    reason: 'Skipping the consent suite would hide a teen consent failure.',
    evidence: [{ kind: 'failing_test', ref: 'coach-thread-consent', note: 'this suite is the consent guard' }],
  }, t + 4);
  void p1a;

  // Problem 2: security area, decided by Cyber, accepted, result posted and worked.
  const p2 = postProblem(state, agent('cyber'), {
    title: 'Owner page answers before checking the session on a preview build',
    ownerId: 'cyber', area: 'security',
    evidence: [{ kind: 'log', ref: 'preview request log', note: 'page body sent before the session check' }],
    blocks: 'Turning the owner pages on in a real build',
  }, t + 10);
  const p2a = addProposal(state, agent('cyber'), p2.id, {
    change: 'Check the owner gate before any page data is read',
    evidence: [{ kind: 'failing_test', ref: 'owner gate test', note: 'passes after the change locally' }],
    cost: '$0', risk: 'Low', touches: ['security'], doerId: 'cyber',
  }, t + 11);
  acceptProposal(state, agent('cyber'), p2.id, p2a.id, t + 12);
  postResult(state, agent('cyber'), p2.id, {
    worked: true, summary: 'The gate now runs first; the owner gate tests pass.',
    evidence: [{ kind: 'log', ref: 'local test log' }],
  }, t + 13);

  // Improvement 1: names its number, in the weekly batch, with a proposal that needs Elijah (adds a table).
  const i1 = postImprovement(state, agent('research'), {
    title: 'Show each agent its open proposals on its desk screen',
    detail: 'Agents would see what is waiting on them without opening the board.',
    ownerId: 'research', area: 'work',
    evidence: [{ kind: 'measurement', ref: 'Hub response times', note: 'agents answer proposal threads late' }],
    metric: { name: 'proposal reply time', unit: 'hours', betterWhen: 'lower' },
    cost: '$0, one lane',
  }, t + 20);
  addProposal(state, agent('research'), i1.id, {
    change: 'Add a desk-screen panel that lists proposals waiting on that agent',
    evidence: [{ kind: 'screenshot', ref: 'desk screen mock' }],
    cost: '$0', risk: 'Low while switched off', touches: ['none'], doerId: 'research',
  }, t + 21);
  addProposal(state, agent('lead-assistant'), i1.id, {
    change: 'Store desk alerts in a new database table',
    evidence: [{ kind: 'note', ref: 'desk message design' }],
    cost: 'One new table', risk: 'Medium: schema change', touches: ['adds_db_table'], doerId: 'lead-assistant',
  }, t + 22);

  // Improvement 2: went through build and trial, and was kept because its number moved.
  const i2 = postImprovement(state, agent('autopilot'), {
    title: 'Cache the Hub agent list between page loads',
    ownerId: 'autopilot', area: 'work',
    evidence: [{ kind: 'measurement', ref: 'Hub load timing', note: 'the agent list is fetched on every load' }],
    metric: { name: 'Hub speed', unit: 'ms', betterWhen: 'lower' },
    cost: '$0',
  }, t + 30);
  const i2a = addProposal(state, agent('autopilot'), i2.id, {
    change: 'Keep the agent list in memory for one minute',
    evidence: [{ kind: 'measurement', ref: 'local timing' }],
    cost: '$0', risk: 'Low', touches: ['none'], doerId: 'autopilot',
  }, t + 31);
  acceptProposal(state, agent('pm'), i2.id, i2a.id, t + 32);
  startBuilding(state, agent('autopilot'), i2.id, 'lane/hub-agent-list-cache', t + 33);
  recordCyberCheck(state, agent('cyber'), i2.id, { proposalId: i2a.id, contentHash: proposalContentHash(i2, i2a), checked: true }, t + 33);
  markBuilt(state, agent('autopilot'), i2.id, { switchOff: true, testsPassed: true, screenshots: ['hub-agent-list-cache.png'] }, t + 34);
  startTrial(state, agent('autopilot'), i2.id, 820, t + 35);
  finishTrial(state, agent('autopilot'), i2.id, 'kept', 610, t + 36);

  // Improvement 3: rejected and saved with its reason.
  const i3 = postImprovement(state, agent('lead-assistant'), {
    title: 'Send a daily summary email of every board card',
    ownerId: 'pm', area: 'work',
    evidence: [{ kind: 'note', ref: 'board review notes' }],
    metric: { name: 'cards reviewed per week', betterWhen: 'higher' },
    cost: 'Email service',
  }, t + 40);
  rejectCard(state, agent('pm'), i3.id, 'Adds email sending and cost; the board itself already shows this.', t + 41);

  // Improvement 4: repeats the rejected title, so it is flagged as a duplicate.
  postImprovement(state, agent('assistant-manager'), {
    title: 'Send a daily summary email of every board card',
    ownerId: 'pm', area: 'work',
    evidence: [{ kind: 'note', ref: 'weekly review' }],
    metric: { name: 'cards reviewed per week', betterWhen: 'higher' },
    cost: 'Email service',
  }, t + 50);

  return state;
}
