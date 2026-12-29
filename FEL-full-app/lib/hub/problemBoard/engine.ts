/**
 * PROBLEMS & IMPROVEMENTS BOARD: the rules.
 *
 * Pure functions over a BoardState. No database, no network, no git. Every rule Elijah, the PM and Research set is
 * enforced here, so the page, the API and the tests all go through the same door:
 *
 *  - A card is a Problem (evidence + what it blocks) or an Improvement (the one number it would move + evidence + cost).
 *  - Exactly one owner agent per card, set at posting.
 *  - At most 3 proposals per card.
 *  - A proposal with an open challenge cannot be accepted until the challenge is answered.
 *  - One decider: pm for work cards, cyber for security, login or database cards. One doer.
 *  - Anything that ships, deletes, spends, merges, adds a database table or changes a rule is "needs Elijah" and
 *    cannot be accepted until Elijah himself approves it on the card.
 *  - Problems are triaged the same day; improvements wait for the weekly batch; each agent posts at most
 *    2 improvements per rolling 7 days.
 *  - Accepted improvements: accepted -> building -> built (switch off) -> trial -> kept or dropped. Kept only if the
 *    named number moved the right way, with before and after recorded.
 *  - Rejected ideas are saved with the reason; a new card that repeats a rejected title or number is flagged.
 *  - Accepted-and-worked cards are marked for the Shared Brain playbook and as AI Gym examples (export hook only).
 *
 * Nothing here pushes, merges, deploys, deletes or spends. The board only records decisions.
 */

import { createHash } from 'node:crypto';
import type {
  Actor, BoardState, BuildRecord, Card, CardArea, Challenge, Decider, DuplicateFlag, Evidence, EvidenceKind,
  Metric, Proposal, RuleTouch,
} from './types';

export const MAX_PROPOSALS_PER_CARD = 3;
export const MAX_IMPROVEMENTS_PER_AGENT_PER_WEEK = 2;
export const ROLLING_WEEK_MS = 7 * 24 * 60 * 60 * 1000;

export const NEEDS_ELIJAH_TOUCHES: readonly RuleTouch[] = ['ships', 'deletes', 'spends', 'merges', 'rule_change', 'adds_db_table', 'live_site', 'mac_mini'];
const ALL_TOUCHES: readonly RuleTouch[] = [...NEEDS_ELIJAH_TOUCHES, 'security', 'none'];

export const PROBLEM_COLOR = '#e5484d';
export const IMPROVEMENT_COLOR = '#3b82f6';

export type BoardErrorCode =
  | 'invalid' | 'not_found' | 'forbidden' | 'cap_reached' | 'open_challenge' | 'needs_elijah'
  | 'bad_state' | 'number_not_moved' | 'switch_off';

export class BoardError extends Error {
  constructor(readonly code: BoardErrorCode, message: string) {
    super(message);
    this.name = 'BoardError';
  }
}

export function emptyBoard(): BoardState {
  return { cards: [], events: [], seq: 0 };
}

// ---------- helpers ----------

const ID_ALPHABET = '0123456789abcdef';

/** Short card id like #a4f9, unique on the board. Deterministic from the board sequence so tests are stable. */
export function shortId(state: BoardState, salt: string): string {
  for (let attempt = 0; attempt < 4096; attempt++) {
    let h = 0x811c9dc5;
    const s = `${state.seq}:${attempt}:${salt}`;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    let out = '';
    for (let i = 0; i < 4; i++) out += ID_ALPHABET[(h >>> (i * 4)) & 15];
    const id = `#${out}`;
    const taken = state.cards.some((c) => c.id === id || c.proposals.some((p) => p.id === id) || c.challenges.some((x) => x.id === id));
    if (!taken) return id;
  }
  throw new BoardError('invalid', 'could not allocate a short id');
}

function text(v: unknown, field: string, max = 2000): string {
  if (typeof v !== 'string' || v.trim().length === 0) throw new BoardError('invalid', `${field} is required`);
  const t = v.trim();
  if (t.length > max) throw new BoardError('invalid', `${field} is longer than ${max} characters`);
  return t;
}

function slug(v: unknown, field: string): string {
  const t = text(v, field, 40).toLowerCase();
  if (!/^[a-z][a-z0-9-]{1,39}$/.test(t)) throw new BoardError('invalid', `${field} must be an agent id`);
  return t;
}

const EVIDENCE_KINDS: readonly EvidenceKind[] = ['log', 'screenshot', 'failing_test', 'measurement', 'note'];

function evidenceList(v: unknown, field: string, required: boolean): Evidence[] {
  if (v === undefined || v === null) {
    if (required) throw new BoardError('invalid', `${field} is required`);
    return [];
  }
  if (!Array.isArray(v)) throw new BoardError('invalid', `${field} must be a list`);
  const out = v.map((e, i) => {
    const kind = (e as Evidence)?.kind;
    if (!EVIDENCE_KINDS.includes(kind)) throw new BoardError('invalid', `${field}[${i}] needs a kind`);
    return { kind, ref: text((e as Evidence).ref, `${field}[${i}].ref`, 500), ...(typeof (e as Evidence).note === 'string' ? { note: (e as Evidence).note!.slice(0, 500) } : {}) };
  });
  if (required && out.length === 0) throw new BoardError('invalid', `${field} is required`);
  return out;
}

export function deciderFor(area: CardArea): Decider {
  return area === 'work' ? 'pm' : 'cyber';
}

function isArea(v: unknown): v is CardArea {
  return v === 'work' || v === 'security' || v === 'login' || v === 'database';
}

export function normalizeTitle(t: string): string {
  return t.toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
}

export function normalizeMetric(t: string): string {
  return t.toLowerCase().replace(/[^a-z0-9]+/g, ' ').replace(/\s+/g, ' ').trim();
}

function iso(now: number): string {
  return new Date(now).toISOString();
}

/** End of the posting day in Pacific time, as an ISO string. Problems are triaged the same day. */
export function endOfPacificDay(now: number): string {
  const fmt = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const parts = Object.fromEntries(fmt.formatToParts(new Date(now)).map((p) => [p.type, p.value]));
  const h = Number(parts.hour) % 24, m = Number(parts.minute), s = Number(parts.second);
  const elapsed = ((h * 60 + m) * 60 + s) * 1000 + (now % 1000);
  return iso(now + (24 * 60 * 60 * 1000 - elapsed));
}

function log(state: BoardState, now: number, actorId: string, action: string, cardId?: string, detail?: string) {
  state.events.push({ at: iso(now), actorId, action, ...(cardId ? { cardId } : {}), ...(detail ? { detail } : {}) });
}

export function findCard(state: BoardState, cardId: string): Card {
  const c = state.cards.find((x) => x.id === cardId);
  if (!c) throw new BoardError('not_found', `no card ${cardId}`);
  return c;
}

function findProposal(card: Card, proposalId: string): Proposal {
  const p = card.proposals.find((x) => x.id === proposalId);
  if (!p) throw new BoardError('not_found', `no proposal ${proposalId} on ${card.id}`);
  return p;
}

function requireAgent(actor: Actor) {
  if (!actor || actor.kind !== 'agent') throw new BoardError('forbidden', 'only an agent can do this');
  slug(actor.id, 'actor');
}

/** Only the card's one decider decides. Elijah may always decide, since his word wins over any local change. */
function requireDecider(card: Card, actor: Actor) {
  if (actor?.kind === 'owner') return;
  if (actor?.kind === 'agent' && actor.id === card.decider) return;
  throw new BoardError('forbidden', `only ${card.decider} decides ${card.id}`);
}

export function openChallenges(card: Card, proposalId: string): Challenge[] {
  return card.challenges.filter((c) => c.proposalId === proposalId && c.status === 'open');
}

export function needsElijahFor(touches: readonly RuleTouch[]): RuleTouch[] {
  return touches.filter((t) => NEEDS_ELIJAH_TOUCHES.includes(t));
}

/** Always derived from the current touches. Never trusts the stored needsElijah field. Unknown touches fail closed. */
export function proposalNeedsElijah(p: Proposal): boolean {
  if (!Array.isArray(p.touches) || p.touches.length === 0) return true;
  return p.touches.some((t) => !ALL_TOUCHES.includes(t) || NEEDS_ELIJAH_TOUCHES.includes(t));
}

/** SHA-256 over a fixed-order encoding of everything a reviewer reads. Status and review records are not content. */
export function proposalContentHash(card: Card, p: Proposal): string {
  const ev = (items: readonly Evidence[]) => items.map((e) => [e.kind, e.ref, e.note ?? null]);
  const content = [
    'fel-hub-problem-board-v1',
    [card.id, card.kind, card.title, card.detail, card.authorId, card.ownerId, card.area, card.decider,
      ev(card.evidence), card.blocks ?? null,
      card.metric ? [card.metric.name, card.metric.unit ?? null, card.metric.betterWhen] : null, card.cost ?? null],
    [p.id, p.cardId, p.authorId, p.change, ev(p.evidence), p.cost, p.risk, [...p.touches], p.doerId, p.createdAt],
  ];
  return createHash('sha256').update(JSON.stringify(content), 'utf8').digest('hex');
}

export function hasValidElijahApproval(card: Card, p: Proposal): boolean {
  const a = p.elijahApproval;
  return !!a && p.cardId === card.id && a.proposalId === p.id && a.contentHash === proposalContentHash(card, p);
}

export function hasValidCyberCheck(card: Card): boolean {
  const c = card.build.cyberCheck;
  const p = card.proposals.find((x) => x.id === card.acceptedProposalId);
  if (!c || !p || card.build.cyberChecked !== true) return false;
  return c.byId === 'cyber' && p.cardId === card.id && c.proposalId === p.id &&
    c.lane === card.build.lane && card.doerId === p.doerId && c.contentHash === proposalContentHash(card, p);
}

/** Remove approvals and checks whose content no longer matches, so reverting an edit cannot revive them. */
export function invalidateStaleReviews(card: Card): void {
  for (const p of card.proposals) {
    if (p.elijahApproval && !hasValidElijahApproval(card, p)) delete p.elijahApproval;
  }
  if ((card.build.cyberCheck || card.build.cyberChecked) && !hasValidCyberCheck(card)) {
    delete card.build.cyberCheck;
    card.build.cyberChecked = false;
  }
}

function requiresOwnerApproval(card: Card, p: Proposal): boolean {
  if (proposalNeedsElijah(p)) return true;
  // An accepted proposal that was changed afterwards needs fresh owner approval, whatever its touches.
  if (p.id === card.acceptedProposalId) {
    return !card.acceptedContentHash || card.acceptedContentHash !== proposalContentHash(card, p) || card.doerId !== p.doerId;
  }
  return false;
}

function requireCurrentApproval(card: Card, p: Proposal): void {
  invalidateStaleReviews(card);
  if (p.cardId !== card.id) throw new BoardError('invalid', 'the proposal belongs to another card');
  const changed = p.id === card.acceptedProposalId &&
    (!card.acceptedContentHash || card.acceptedContentHash !== proposalContentHash(card, p) || card.doerId !== p.doerId);
  if ((proposalNeedsElijah(p) || changed) && !hasValidElijahApproval(card, p)) {
    const reasons = Array.isArray(p.touches) ? needsElijahFor(p.touches).join(', ') : '';
    throw new BoardError('needs_elijah', `proposal ${p.id} needs Elijah (${reasons || (changed ? 'changed after acceptance' : 'unknown touches')}); it cannot proceed until he approves this exact proposal`);
  }
  if (p.id === card.acceptedProposalId && card.doerId !== p.doerId) {
    throw new BoardError('bad_state', 'the card doer does not match the accepted proposal');
  }
}

function requireAcceptedApproval(card: Card): Proposal {
  if (!card.acceptedProposalId) throw new BoardError('bad_state', `${card.id} has no accepted proposal`);
  const p = findProposal(card, card.acceptedProposalId);
  if (p.status !== 'accepted') throw new BoardError('bad_state', `proposal ${p.id} is not accepted`);
  requireCurrentApproval(card, p);
  return p;
}

function requireCurrentCyberCheck(card: Card): void {
  if (!hasValidCyberCheck(card)) throw new BoardError('invalid', 'Cyber must check the current proposal and build first');
}

// ---------- posting cards ----------

export interface PostProblemInput {
  title: string;
  detail?: string;
  ownerId: string;
  area?: CardArea;
  evidence: Evidence[];
  blocks: string;
}

export interface PostImprovementInput {
  title: string;
  detail?: string;
  ownerId: string;
  area?: CardArea;
  evidence: Evidence[];
  metric: { name: string; unit?: string; betterWhen?: 'higher' | 'lower' };
  cost: string;
}

function baseCard(state: BoardState, actor: Actor, input: { title: string; detail?: string; ownerId: string; area?: CardArea }, now: number) {
  requireAgent(actor);
  const area = input.area ?? 'work';
  if (!isArea(area)) throw new BoardError('invalid', 'area must be work, security, login or database');
  const title = text(input.title, 'title', 160);
  const ownerId = slug(input.ownerId, 'owner');
  state.seq += 1;
  const id = shortId(state, title);
  return { id, title, ownerId, area, decider: deciderFor(area) };
}

/** Flags a new card when its title, or (improvements) its named number, repeats a rejected card. */
export function duplicateFlags(state: BoardState, kind: Card['kind'], title: string, metricName?: string): DuplicateFlag[] {
  const nt = normalizeTitle(title);
  const nm = metricName ? normalizeMetric(metricName) : null;
  const flags: DuplicateFlag[] = [];
  for (const c of state.cards) {
    if (c.status !== 'rejected' || !c.rejection) continue;
    if (normalizeTitle(c.title) === nt) {
      flags.push({ rejectedCardId: c.id, matchedOn: 'title', reason: c.rejection.reason });
    } else if (kind === 'improvement' && nm && c.kind === 'improvement' && c.metric && normalizeMetric(c.metric.name) === nm) {
      flags.push({ rejectedCardId: c.id, matchedOn: 'number', reason: c.rejection.reason });
    }
  }
  return flags;
}

export function postProblem(state: BoardState, actor: Actor, input: PostProblemInput, now = Date.now()): Card {
  const b = baseCard(state, actor, input, now);
  const evidence = evidenceList(input.evidence, 'evidence', true);
  const blocks = text(input.blocks, 'what it blocks', 500);
  const card: Card = {
    id: b.id, kind: 'problem', title: b.title, detail: typeof input.detail === 'string' ? input.detail.trim().slice(0, 4000) : '',
    authorId: actor.id, ownerId: b.ownerId, area: b.area, decider: b.decider, evidence, blocks,
    review: 'same_day', reviewDue: endOfPacificDay(now), status: 'open', proposals: [], challenges: [],
    build: { screenshots: [] }, trial: {}, duplicateOf: duplicateFlags(state, 'problem', b.title),
    exportMarks: { sharedBrainPlaybook: false, aiGymExample: false }, createdAt: iso(now), updatedAt: iso(now),
  };
  state.cards.push(card);
  log(state, now, actor.id, 'post_problem', card.id);
  return card;
}

/** How many improvements this agent posted in the rolling 7 days before now. */
export function improvementsPostedThisWeek(state: BoardState, agentId: string, now: number): number {
  return state.cards.filter((c) => c.kind === 'improvement' && c.authorId === agentId && now - Date.parse(c.createdAt) < ROLLING_WEEK_MS).length;
}

export function postImprovement(state: BoardState, actor: Actor, input: PostImprovementInput, now = Date.now()): Card {
  requireAgent(actor);
  const name = typeof input.metric?.name === 'string' ? input.metric.name.trim() : '';
  if (!name) throw new BoardError('invalid', 'an improvement must name the one number it would move');
  const evidence = evidenceList(input.evidence, 'evidence', true);
  const cost = text(input.cost, 'cost', 300);
  const posted = improvementsPostedThisWeek(state, actor.id, now);
  if (posted >= MAX_IMPROVEMENTS_PER_AGENT_PER_WEEK) {
    throw new BoardError('cap_reached', `${actor.id} already posted ${posted} improvements in the last 7 days (limit ${MAX_IMPROVEMENTS_PER_AGENT_PER_WEEK})`);
  }
  const b = baseCard(state, actor, input, now);
  const betterWhen = input.metric.betterWhen === 'lower' ? 'lower' : 'higher';
  const metric: Metric = { name, betterWhen, ...(input.metric.unit ? { unit: String(input.metric.unit).slice(0, 40) } : {}) };
  const card: Card = {
    id: b.id, kind: 'improvement', title: b.title, detail: typeof input.detail === 'string' ? input.detail.trim().slice(0, 4000) : '',
    authorId: actor.id, ownerId: b.ownerId, area: b.area, decider: b.decider, evidence, metric, cost,
    review: 'weekly_batch', reviewDue: iso(now + ROLLING_WEEK_MS), status: 'weekly_review', proposals: [], challenges: [],
    build: { screenshots: [] }, trial: {}, duplicateOf: duplicateFlags(state, 'improvement', b.title, name),
    exportMarks: { sharedBrainPlaybook: false, aiGymExample: false }, createdAt: iso(now), updatedAt: iso(now),
  };
  state.cards.push(card);
  log(state, now, actor.id, 'post_improvement', card.id);
  return card;
}

// ---------- proposals and challenges ----------

export interface AddProposalInput {
  change: string;
  evidence: Evidence[];
  cost: string;
  risk: string;
  touches: RuleTouch[];
  doerId: string;
}

function cardIsOpenForProposals(card: Card): boolean {
  return card.status === 'open' || card.status === 'weekly_review';
}

export function addProposal(state: BoardState, actor: Actor, cardId: string, input: AddProposalInput, now = Date.now()): Proposal {
  requireAgent(actor);
  const card = findCard(state, cardId);
  if (!cardIsOpenForProposals(card)) throw new BoardError('bad_state', `${card.id} is ${card.status}; proposals are closed`);
  if (card.proposals.length >= MAX_PROPOSALS_PER_CARD) {
    throw new BoardError('cap_reached', `${card.id} already has ${MAX_PROPOSALS_PER_CARD} proposals`);
  }
  if (!Array.isArray(input.touches) || input.touches.length === 0) throw new BoardError('invalid', 'say which standing rules it touches (or none)');
  for (const t of input.touches) if (!ALL_TOUCHES.includes(t)) throw new BoardError('invalid', `unknown rule touch ${String(t)}`);
  const reasons = needsElijahFor(input.touches);
  // An improvement is built by the agent that suggested it.
  const doerId = card.kind === 'improvement' ? card.authorId : slug(input.doerId, 'doer');
  state.seq += 1;
  const p: Proposal = {
    id: shortId(state, `${card.id}:${input.change}`), cardId: card.id, authorId: actor.id,
    change: text(input.change, 'change', 2000), evidence: evidenceList(input.evidence, 'evidence', true),
    cost: text(input.cost, 'cost', 300), risk: text(input.risk, 'risk', 500), touches: [...input.touches],
    doerId, needsElijah: reasons.length > 0, needsElijahReasons: reasons, status: 'open', createdAt: iso(now),
  };
  card.proposals.push(p);
  card.updatedAt = iso(now);
  log(state, now, actor.id, 'add_proposal', card.id, p.id);
  return p;
}

export type EditProposalInput = Partial<AddProposalInput>;

/** Edit one proposal. Any content change permanently removes its approval and any Cyber check of it. */
export function editProposal(state: BoardState, actor: Actor, cardId: string, proposalId: string, input: EditProposalInput, now = Date.now()): Proposal {
  const card = findCard(state, cardId);
  invalidateStaleReviews(card);
  const p = findProposal(card, proposalId);
  if (!actor || !(actor.kind === 'owner' || (actor.kind === 'agent' && actor.id === p.authorId))) {
    throw new BoardError('forbidden', 'only the proposal author or Elijah can edit a proposal');
  }
  const open = p.status === 'open' && cardIsOpenForProposals(card);
  const inProgress = p.status === 'accepted' && card.acceptedProposalId === p.id &&
    (card.status === 'accepted' || card.status === 'building' || card.status === 'built' || card.status === 'trial');
  if (!open && !inProgress) throw new BoardError('bad_state', "proposal " + p.id + " is closed to edits");
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new BoardError('invalid', 'an edit is required');
  const allowed = ['change', 'evidence', 'cost', 'risk', 'touches', 'doerId'];
  const keys = Object.keys(input);
  if (keys.length === 0) throw new BoardError('invalid', 'an edit needs at least one field');
  for (const k of keys) if (!allowed.includes(k)) throw new BoardError('invalid', "cannot edit " + k);

  const touches = input.touches !== undefined || 'touches' in input ? input.touches : p.touches;
  if (!Array.isArray(touches) || touches.length === 0) throw new BoardError('invalid', 'say which standing rules it touches (or none)');
  for (const t of touches) if (!ALL_TOUCHES.includes(t)) throw new BoardError('invalid', "unknown rule touch " + String(t));
  const reasons = needsElijahFor(touches);
  let doerId = p.doerId;
  if ('doerId' in input) {
    doerId = slug(input.doerId, 'doer');
    if (card.kind === 'improvement' && doerId !== card.authorId) {
      throw new BoardError('invalid', 'an improvement is built by the agent that suggested it');
    }
  }
  const next: Proposal = {
    ...p,
    change: 'change' in input ? text(input.change, 'change', 2000) : p.change,
    evidence: 'evidence' in input ? evidenceList(input.evidence, 'evidence', true) : p.evidence.map((e) => ({ ...e })),
    cost: 'cost' in input ? text(input.cost, 'cost', 300) : p.cost,
    risk: 'risk' in input ? text(input.risk, 'risk', 500) : p.risk,
    touches: [...touches],
    doerId,
    needsElijah: reasons.length > 0,
    needsElijahReasons: reasons,
  };
  if (proposalContentHash(card, next) === proposalContentHash(card, p)) return p;
  delete next.elijahApproval;
  card.proposals[card.proposals.indexOf(p)] = next;
  if (inProgress) {
    card.doerId = next.doerId;
    delete card.build.cyberCheck;
    card.build.cyberChecked = false;
    card.exportMarks = { sharedBrainPlaybook: false, aiGymExample: false };
  }
  card.updatedAt = iso(now);
  log(state, now, actor.id, 'edit_proposal', card.id, p.id);
  return next;
}

export function addChallenge(state: BoardState, actor: Actor, cardId: string, proposalId: string, input: { reason: string; evidence: Evidence[] }, now = Date.now()): Challenge {
  requireAgent(actor);
  const card = findCard(state, cardId);
  const p = findProposal(card, proposalId);
  if (p.status !== 'open') throw new BoardError('bad_state', `proposal ${p.id} is ${p.status}`);
  state.seq += 1;
  const ch: Challenge = {
    id: shortId(state, `${p.id}:challenge`), cardId: card.id, proposalId: p.id, authorId: actor.id,
    reason: text(input.reason, 'reason', 2000), evidence: evidenceList(input.evidence, 'evidence', true),
    status: 'open', createdAt: iso(now),
  };
  card.challenges.push(ch);
  card.updatedAt = iso(now);
  log(state, now, actor.id, 'add_challenge', card.id, ch.id);
  return ch;
}

export function answerChallenge(state: BoardState, actor: Actor, cardId: string, challengeId: string, answer: string, now = Date.now()): Challenge {
  if (!actor || (actor.kind !== 'agent' && actor.kind !== 'owner')) throw new BoardError('forbidden', 'unknown actor');
  const card = findCard(state, cardId);
  const ch = card.challenges.find((c) => c.id === challengeId);
  if (!ch) throw new BoardError('not_found', `no challenge ${challengeId}`);
  if (ch.status !== 'open') throw new BoardError('bad_state', 'challenge already answered');
  const p = findProposal(card, ch.proposalId);
  const allowed = actor.kind === 'owner' || actor.id === p.authorId || actor.id === card.ownerId || actor.id === card.decider;
  if (!allowed) throw new BoardError('forbidden', 'only the proposal author, the card owner, the decider or Elijah can answer');
  ch.status = 'answered';
  ch.answer = { byId: actor.id, text: text(answer, 'answer', 2000), at: iso(now) };
  card.updatedAt = iso(now);
  log(state, now, actor.id, 'answer_challenge', card.id, ch.id);
  return ch;
}

// ---------- decisions ----------

/** Elijah approves exactly one proposal, as identified by its id and the content hash he reviewed. */
export function recordElijahApproval(state: BoardState, actor: Actor, cardId: string, proposalId: string, contentHash: string, note?: string, now = Date.now()): Card {
  if (actor?.kind !== 'owner') throw new BoardError('forbidden', 'only Elijah can approve a needs-Elijah proposal');
  const card = findCard(state, cardId);
  invalidateStaleReviews(card);
  if (typeof proposalId !== 'string' || !proposalId) throw new BoardError('invalid', 'name the exact proposal to approve');
  const p = findProposal(card, proposalId);
  const open = p.status === 'open' && cardIsOpenForProposals(card);
  const inProgress = p.status === 'accepted' && card.acceptedProposalId === p.id &&
    (card.status === 'accepted' || card.status === 'building' || card.status === 'built' || card.status === 'trial');
  if (!open && !inProgress) throw new BoardError('bad_state', "proposal " + p.id + " cannot be approved now");
  if (p.cardId !== card.id) throw new BoardError('invalid', 'the proposal belongs to another card');
  const current = proposalContentHash(card, p);
  if (typeof contentHash !== 'string' || contentHash !== current) {
    throw new BoardError('invalid', 'the proposal content changed or no content hash was given; review it again');
  }
  if (!Array.isArray(p.touches) || p.touches.length === 0 || p.touches.some((t) => !ALL_TOUCHES.includes(t))) {
    throw new BoardError('invalid', 'the proposal has unknown rule touches');
  }
  p.elijahApproval = Object.freeze({
    byId: actor.id, at: iso(now), proposalId: p.id, contentHash: current,
    ...(note ? { note: String(note).slice(0, 500) } : {}),
  });
  card.updatedAt = iso(now);
  log(state, now, actor.id, 'elijah_approval', card.id, p.id + ' sha256:' + current);
  return card;
}

export function acceptProposal(state: BoardState, actor: Actor, cardId: string, proposalId: string, now = Date.now()): Card {
  const card = findCard(state, cardId);
  requireDecider(card, actor);
  if (!cardIsOpenForProposals(card)) throw new BoardError('bad_state', `${card.id} is ${card.status}`);
  const p = findProposal(card, proposalId);
  if (p.status !== 'open') throw new BoardError('bad_state', `proposal ${p.id} is ${p.status}`);
  const open = openChallenges(card, p.id);
  if (open.length > 0) throw new BoardError('open_challenge', `proposal ${p.id} has ${open.length} open challenge(s); answer them first`);
  requireCurrentApproval(card, p);
  card.acceptedContentHash = proposalContentHash(card, p);
  p.status = 'accepted';
  for (const other of card.proposals) if (other !== p && other.status === 'open') other.status = 'rejected';
  card.acceptedProposalId = p.id;
  card.doerId = p.doerId;
  card.status = 'accepted';
  card.updatedAt = iso(now);
  log(state, now, actor.id, 'accept_proposal', card.id, p.id);
  return card;
}

export function rejectCard(state: BoardState, actor: Actor, cardId: string, reason: string, now = Date.now()): Card {
  const card = findCard(state, cardId);
  requireDecider(card, actor);
  if (!cardIsOpenForProposals(card)) throw new BoardError('bad_state', `${card.id} is ${card.status}`);
  card.rejection = { byId: actor.id, reason: text(reason, 'reason', 1000), at: iso(now) };
  card.status = 'rejected';
  for (const p of card.proposals) if (p.status === 'open') p.status = 'rejected';
  card.updatedAt = iso(now);
  log(state, now, actor.id, 'reject_card', card.id);
  return card;
}

// ---------- problem result ----------

function markWorked(card: Card) {
  card.exportMarks = card.sample
    ? { sharedBrainPlaybook: false, aiGymExample: false }
    : { sharedBrainPlaybook: true, aiGymExample: true };
}

export function postResult(state: BoardState, actor: Actor, cardId: string, input: { worked: boolean; summary: string; evidence?: Evidence[] }, now = Date.now()): Card {
  const card = findCard(state, cardId);
  if (card.kind !== 'problem') throw new BoardError('bad_state', 'improvements report through the trial');
  if (card.status !== 'accepted') throw new BoardError('bad_state', `${card.id} is ${card.status}; a result needs an accepted proposal`);
  if (actor?.kind !== 'owner' && !(actor?.kind === 'agent' && actor.id === card.doerId)) {
    throw new BoardError('forbidden', `only the doer ${card.doerId} posts the result`);
  }
  requireAcceptedApproval(card);
  card.result = { byId: actor.id, worked: input.worked === true, summary: text(input.summary, 'summary', 2000), evidence: evidenceList(input.evidence, 'evidence', false), at: iso(now) };
  if (input.worked === true) {
    card.status = 'resolved';
    markWorked(card);
  }
  card.updatedAt = iso(now);
  log(state, now, actor.id, 'post_result', card.id, input.worked ? 'worked' : 'did_not_work');
  return card;
}

// ---------- improvement build and trial ----------

function requireImprovementDoer(card: Card, actor: Actor) {
  if (card.kind !== 'improvement') throw new BoardError('bad_state', `${card.id} is not an improvement`);
  if (actor?.kind !== 'owner' && !(actor?.kind === 'agent' && actor.id === card.doerId)) {
    throw new BoardError('forbidden', `only the doer ${card.doerId} moves the build`);
  }
}

function step(state: BoardState, card: Card, from: Card['status'], to: Card['status'], actor: Actor, now: number, action: string) {
  if (card.status !== from) throw new BoardError('bad_state', `${card.id} is ${card.status}; ${action} needs ${from}`);
  card.status = to;
  card.updatedAt = iso(now);
  log(state, now, actor.id, action, card.id);
}

export function startBuilding(state: BoardState, actor: Actor, cardId: string, lane: string, now = Date.now()): Card {
  const card = findCard(state, cardId);
  requireImprovementDoer(card, actor);
  requireAcceptedApproval(card);
  const checkedLane = text(lane, 'lane', 120);
  step(state, card, 'accepted', 'building', actor, now, 'start_building');
  card.build.lane = checkedLane;
  return card;
}

/** Only the Cyber agent records or withdraws a Cyber check. The owner and the doer cannot set it. */
export function recordCyberCheck(state: BoardState, actor: Actor, cardId: string, input: { proposalId: string; contentHash: string; checked: boolean }, now = Date.now()): Card {
  if (!actor || actor.kind !== 'agent' || actor.id !== 'cyber') {
    throw new BoardError('forbidden', 'only Cyber can set the Cyber check');
  }
  const card = findCard(state, cardId);
  invalidateStaleReviews(card);
  if (card.kind !== 'improvement') throw new BoardError('bad_state', card.id + ' is not an improvement');
  if (!['building', 'built', 'trial'].includes(card.status)) {
    throw new BoardError('bad_state', card.id + ' is ' + card.status + '; Cyber checks a build in progress');
  }
  if (!input || typeof input.checked !== 'boolean') throw new BoardError('invalid', 'say whether the Cyber check passed');
  if (!card.acceptedProposalId || input.proposalId !== card.acceptedProposalId) {
    throw new BoardError('invalid', 'Cyber checks the exact accepted proposal');
  }
  const p = findProposal(card, card.acceptedProposalId);
  const current = proposalContentHash(card, p);
  if (input.contentHash !== current) throw new BoardError('invalid', 'the proposal content changed; review it again');
  if (input.checked) {
    requireAcceptedApproval(card);
    if (!card.build.lane) throw new BoardError('bad_state', 'no build lane to check');
    card.build.cyberCheck = Object.freeze({ byId: 'cyber' as const, at: iso(now), proposalId: p.id, contentHash: current, lane: card.build.lane });
    card.build.cyberChecked = true;
  } else {
    delete card.build.cyberCheck;
    card.build.cyberChecked = false;
  }
  card.updatedAt = iso(now);
  log(state, now, actor.id, input.checked ? 'cyber_check_passed' : 'cyber_check_failed', card.id, p.id + ' sha256:' + current);
  return card;
}

export function markBuilt(state: BoardState, actor: Actor, cardId: string, input: { switchOff: boolean; testsPassed: boolean; screenshots: string[] }, now = Date.now()): Card {
  const card = findCard(state, cardId);
  requireImprovementDoer(card, actor);
  if ('cyberChecked' in input || 'cyberCheck' in input) {
    throw new BoardError('forbidden', 'only Cyber can set the Cyber check');
  }
  if (card.status !== 'building') throw new BoardError('bad_state', `${card.id} is ${card.status}; built needs building`);
  requireAcceptedApproval(card);
  if (input.switchOff !== true) throw new BoardError('invalid', 'an improvement is built with its switch off');
  if (input.testsPassed !== true) throw new BoardError('invalid', 'the usual tests must pass before built');
  requireCurrentCyberCheck(card);
  if (!Array.isArray(input.screenshots) || input.screenshots.length === 0) throw new BoardError('invalid', 'post at least one screenshot');
  card.build = { ...card.build, switchOff: true, testsPassed: true, screenshots: input.screenshots.map((s) => text(s, 'screenshot', 300)) };
  step(state, card, 'building', 'built', actor, now, 'mark_built');
  return card;
}

export function startTrial(state: BoardState, actor: Actor, cardId: string, before: number, now = Date.now()): Card {
  const card = findCard(state, cardId);
  requireImprovementDoer(card, actor);
  if (card.status !== 'built') throw new BoardError('bad_state', `${card.id} is ${card.status}; a trial needs built`);
  requireAcceptedApproval(card);
  requireCurrentCyberCheck(card);
  if (typeof before !== 'number' || !Number.isFinite(before)) throw new BoardError('invalid', 'record the before value of the named number');
  step(state, card, 'built', 'trial', actor, now, 'start_trial');
  card.trial = { before, startedAt: iso(now) };
  return card;
}

export function numberMoved(metric: Metric, before: number, after: number): boolean {
  return metric.betterWhen === 'lower' ? after < before : after > before;
}

export function finishTrial(state: BoardState, actor: Actor, cardId: string, verdict: 'kept' | 'dropped', after: number, now = Date.now()): Card {
  const card = findCard(state, cardId);
  requireImprovementDoer(card, actor);
  if (card.status !== 'trial') throw new BoardError('bad_state', `${card.id} is ${card.status}; a verdict needs trial`);
  if (typeof after !== 'number' || !Number.isFinite(after)) throw new BoardError('invalid', 'record the after value of the named number');
  const before = card.trial.before as number;
  const moved = numberMoved(card.metric as Metric, before, after);
  if (verdict === 'kept' && !moved) {
    throw new BoardError('number_not_moved', `${card.metric?.name} did not move the right way (${before} -> ${after}); the trial cannot be kept`);
  }
  if (verdict !== 'kept' && verdict !== 'dropped') throw new BoardError('invalid', 'verdict is kept or dropped');
  if (verdict === 'kept') {
    requireAcceptedApproval(card);
    requireCurrentCyberCheck(card);
  }
  card.trial = { ...card.trial, after, moved, endedAt: iso(now) };
  card.status = verdict;
  card.updatedAt = iso(now);
  if (verdict === 'kept') markWorked(card);
  log(state, now, actor.id, `trial_${verdict}`, card.id, `${before} -> ${after}`);
  return card;
}

// ---------- export hook (no training) ----------

export interface ExportHookItem {
  readonly cardId: string;
  readonly kind: Card['kind'];
  readonly title: string;
  readonly change: string;
  readonly result: string;
  readonly sharedBrainPlaybook: true;
  readonly aiGymExample: true;
}

/** Lists accepted-and-worked cards for the Shared Brain playbook and AI Gym. Reads only; trains nothing. */
export function exportHook(state: BoardState): ExportHookItem[] {
  return state.cards
    .filter((c) => {
      if (c.sample || !c.exportMarks.sharedBrainPlaybook || !c.exportMarks.aiGymExample) return false;
      const p = c.proposals.find((x) => x.id === c.acceptedProposalId);
      if (!p || p.status !== 'accepted' || p.cardId !== c.id) return false;
      if (requiresOwnerApproval(c, p) && !hasValidElijahApproval(c, p)) return false;
      return c.kind !== 'improvement' || hasValidCyberCheck(c);
    })
    .map((c) => {
      const p = c.proposals.find((x) => x.id === c.acceptedProposalId);
      const result = c.kind === 'problem'
        ? (c.result?.summary ?? '')
        : `${c.metric?.name}: ${c.trial.before} -> ${c.trial.after}`;
      return { cardId: c.id, kind: c.kind, title: c.title, change: p?.change ?? '', result, sharedBrainPlaybook: true as const, aiGymExample: true as const };
    });
}

// ---------- wallboard view ----------

export interface WallboardCard {
  readonly id: string;
  readonly kind: Card['kind'];
  readonly color: string;
  readonly title: string;
  readonly ownerId: string;
  readonly decider: Decider;
  readonly doerId: string | null;
  readonly status: Card['status'];
  readonly review: Card['review'];
  readonly reviewDue: string;
  readonly proposals: number;
  readonly openChallenges: number;
  readonly needsElijah: boolean;
  readonly duplicate: boolean;
  readonly metric: string | null;
  readonly trial: { before: number | null; after: number | null; moved: boolean | null };
}

export interface WallboardData {
  readonly generatedAt: string;
  readonly colors: { readonly problem: string; readonly improvement: string };
  readonly counts: { readonly problems: number; readonly improvements: number; readonly needsElijah: number; readonly openChallenges: number };
  readonly cards: readonly WallboardCard[];
}

/** Flat, colour-tagged rows for a later office wallboard. */
export function wallboardData(state: BoardState, now = Date.now()): WallboardData {
  const cards = state.cards.map((c): WallboardCard => ({
    id: c.id, kind: c.kind, color: c.kind === 'problem' ? PROBLEM_COLOR : IMPROVEMENT_COLOR, title: c.title,
    ownerId: c.ownerId, decider: c.decider, doerId: c.doerId ?? null, status: c.status, review: c.review, reviewDue: c.reviewDue,
    proposals: c.proposals.length, openChallenges: c.challenges.filter((x) => x.status === 'open').length,
    needsElijah: c.proposals.some((p) => requiresOwnerApproval(c, p) && (p.status === 'open' || p.status === 'accepted')),
    duplicate: c.duplicateOf.length > 0, metric: c.metric?.name ?? null,
    trial: { before: c.trial.before ?? null, after: c.trial.after ?? null, moved: c.trial.moved ?? null },
  }));
  return {
    generatedAt: iso(now),
    colors: { problem: PROBLEM_COLOR, improvement: IMPROVEMENT_COLOR },
    counts: {
      problems: cards.filter((c) => c.kind === 'problem').length,
      improvements: cards.filter((c) => c.kind === 'improvement').length,
      needsElijah: cards.filter((c) => c.needsElijah).length,
      openChallenges: cards.reduce((n, c) => n + c.openChallenges, 0),
    },
    cards,
  };
}

export type { BuildRecord };
