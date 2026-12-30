/**
 * PROBLEMS & IMPROVEMENTS BOARD: the data shape.
 *
 * Plain JSON-serialisable records, so the same objects can be drawn later on the office wallboard without a
 * translation layer. Every card carries its short id (#a4f9), its kind, its one owner and a display colour.
 */

export type CardKind = 'problem' | 'improvement';

/** Who is acting. 'owner' is Elijah. Agents are named by their Hub slug. */
export type ActorKind = 'agent' | 'owner';
export interface Actor {
  readonly id: string;
  readonly kind: ActorKind;
}

/** What area a card is about. Decides who the one decider is. */
export type CardArea = 'work' | 'security' | 'login' | 'database';
export type Decider = 'pm' | 'cyber';

/** Evidence is a log excerpt, a screenshot path or a failing test name, with a short note. */
export type EvidenceKind = 'log' | 'screenshot' | 'failing_test' | 'measurement' | 'note';
export interface Evidence {
  readonly kind: EvidenceKind;
  readonly ref: string;
  readonly note?: string;
}

/** Standing-rule touches. The first six always mark a proposal "needs Elijah". */
export type RuleTouch =
  | 'ships'
  | 'deletes'
  | 'spends'
  | 'merges'
  | 'rule_change'
  | 'adds_db_table'
  | 'live_site'
  | 'mac_mini'
  | 'security'
  | 'none';

export type ProposalStatus = 'open' | 'accepted' | 'rejected' | 'withdrawn';

/** Elijah's approval of one exact proposal and the exact content he reviewed. */
export interface ElijahApproval {
  readonly byId: string;
  readonly at: string;
  readonly proposalId: string;
  /** SHA-256 of the proposal content and its card context. */
  readonly contentHash: string;
  readonly note?: string;
}

export interface CyberCheck {
  readonly byId: 'cyber';
  readonly at: string;
  readonly proposalId: string;
  readonly contentHash: string;
  readonly lane: string;
}

export interface Proposal {
  readonly id: string;
  readonly cardId: string;
  readonly authorId: string;
  /** The fix (problem) or the change (improvement). */
  readonly change: string;
  readonly evidence: readonly Evidence[];
  readonly cost: string;
  readonly risk: string;
  readonly touches: readonly RuleTouch[];
  /** The one agent that would carry it out. */
  readonly doerId: string;
  /** Snapshots only. Every decision derives these again from touches. */
  readonly needsElijah: boolean;
  readonly needsElijahReasons: readonly RuleTouch[];
  elijahApproval?: ElijahApproval;
  status: ProposalStatus;
  readonly createdAt: string;
}

export type ChallengeStatus = 'open' | 'answered';
export interface Challenge {
  readonly id: string;
  readonly cardId: string;
  readonly proposalId: string;
  readonly authorId: string;
  readonly reason: string;
  readonly evidence: readonly Evidence[];
  status: ChallengeStatus;
  answer?: { readonly byId: string; readonly text: string; readonly at: string };
  readonly createdAt: string;
}

export type ProblemStatus = 'open' | 'accepted' | 'resolved' | 'rejected';
export type ImprovementStatus =
  | 'weekly_review'
  | 'accepted'
  | 'building'
  | 'built'
  | 'trial'
  | 'kept'
  | 'dropped'
  | 'rejected';
export type CardStatus = ProblemStatus | ImprovementStatus;

/** The one number an improvement would move, and which way is better. */
export interface Metric {
  readonly name: string;
  readonly unit?: string;
  readonly betterWhen: 'higher' | 'lower';
}

export interface TrialRecord {
  before?: number;
  after?: number;
  moved?: boolean;
  startedAt?: string;
  endedAt?: string;
}

export interface BuildRecord {
  lane?: string;
  switchOff?: boolean;
  testsPassed?: boolean;
  cyberChecked?: boolean;
  cyberCheck?: CyberCheck;
  screenshots: string[];
}

export interface ResultRecord {
  readonly byId: string;
  readonly worked: boolean;
  readonly summary: string;
  readonly evidence: readonly Evidence[];
  readonly at: string;
}

export interface DuplicateFlag {
  readonly rejectedCardId: string;
  readonly matchedOn: 'title' | 'number';
  readonly reason: string;
}

export interface Card {
  readonly id: string;
  readonly kind: CardKind;
  readonly title: string;
  readonly detail: string;
  readonly authorId: string;
  /** Exactly one owner agent, set when the card is posted. */
  readonly ownerId: string;
  readonly area: CardArea;
  /** Exactly one decider: pm for work, cyber for security, login or database. */
  readonly decider: Decider;
  readonly evidence: readonly Evidence[];
  /** Problems: what it blocks. */
  readonly blocks?: string;
  /** Improvements: the one number it would move, with evidence and cost. */
  readonly metric?: Metric;
  readonly cost?: string;
  /** Problems: same day. Improvements: the weekly review batch. */
  readonly review: 'same_day' | 'weekly_batch';
  readonly reviewDue: string;
  status: CardStatus;
  readonly proposals: Proposal[];
  readonly challenges: Challenge[];
  acceptedProposalId?: string;
  /** The one doer, fixed when a proposal is accepted. */
  doerId?: string;
  /** The content of the proposal when the decider accepted it. */
  acceptedContentHash?: string;
  rejection?: { readonly byId: string; readonly reason: string; readonly at: string };
  result?: ResultRecord;
  build: BuildRecord;
  trial: TrialRecord;
  /** Set when the title, or for improvements the named number, matches a rejected card. */
  duplicateOf: DuplicateFlag[];
  /** Accepted and worked: marked for the Shared Brain playbook and as an AI Gym example. Export hook only. */
  exportMarks: { sharedBrainPlaybook: boolean; aiGymExample: boolean };
  /** Made-up review data. Never exported to Shared Brain or AI Gym. */
  readonly sample?: boolean;
  readonly createdAt: string;
  updatedAt: string;
}

export interface BoardEvent {
  readonly at: string;
  readonly actorId: string;
  readonly action: string;
  readonly cardId?: string;
  readonly detail?: string;
}

export interface BoardState {
  cards: Card[];
  events: BoardEvent[];
  seq: number;
}
