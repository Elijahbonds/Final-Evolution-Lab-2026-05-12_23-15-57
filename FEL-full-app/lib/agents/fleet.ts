/**
 * THE FLEET: every agent that works on this game, as typed data (docs/AGENT-YARD.md).
 *
 * Owner, 2026-12-28: "get all of my agents working in the Hub, in the 3D FEL Hub where I can see all of my agents
 * working, giving them a physical body." This file is the roster the yard stands up. It is data only: no process is
 * started here, no agent is called, nothing reaches the network.
 *
 * EVERY ROW CITES ITS SOURCE. A row whose `source` is a document in this repo was read from that document; nothing in
 * this roster is invented. Every agent is watched at its own `agent/<id>/...` namespace (AGENT_NS below) and lights
 * up when work lands there; until it does, the yard stands it OFFLINE and frozen rather than guessing a state. The
 * 'none' feed is kept for an agent that is deliberately not watched at all, and agentState.ts still pins it.
 *
 * Why a roster and not a process list: the owner's agents run in four different places — a separate Hub repository, a
 * Mac Mini, Claude cloud sessions, and (when it is rebuilt) a self-hosted role stack. The only thing they share is
 * this repository's git history. So the roster names the posts, and git says who is at work (survey.ts).
 */

/** Where an agent runs. */
export type AgentPost =
  /** An agent of the Hub repository (`fel-agent-hub`), answering in a room. */
  | 'hub'
  /** The builder agent on the owner's Mac Mini: its own copy of the game, its own `hub/...` branch. */
  | 'builder'
  /** A review post: it reads work and says yes or no; it does not land code of its own. */
  | 'review'
  /** A Claude cloud session working a lane branch. */
  | 'lane'
  /** A role of the self-hosted role stack (one loop, a config file per role). */
  | 'role';

/** Which model tier the post routes to. 'mixed' = the post is a person's seat, not a single model. */
export type AgentTier = 'frontier' | 'local' | 'mixed';

/**
 * How this repository can see what the agent is doing.
 *   'branch'  its own branches are here, under `branchPrefix` — git says when it last worked and what it holds.
 *   'lane'    it works the lane registry's branches (docs/LANES.md §2); git says the same.
 *   'none'    it works somewhere this repository cannot see. The yard says OFFLINE, never a guess.
 */
export type AgentFeed = 'branch' | 'lane' | 'none';

/**
 * THE LANDING CONVENTION (owner, 2026-12-28). The owner chose "land branches here" over a status feed, so an agent
 * appears in the yard by pushing a branch to THIS repository under its own namespace:
 *
 *     agent/<id>/<whatever-it-is-working-on>
 *
 * That is the whole protocol. No endpoint, no token, no new reach: an agent that can already push can already be
 * seen, and one that cannot push stays frozen, which is the honest answer. The two agents that landed work here
 * before this convention existed keep the prefixes they already use — the Builder's `hub/...` (OWNER-DECISIONS,
 * 2026-12-25) and the Coordinator's `lane/finish-release` (LANES.md §1) — and answer to `agent/...` as well.
 */
export const AGENT_NS = 'agent/';

/** The namespace a given agent's own branches live under. */
export function agentBranchNs(id: string): string {
  return `${AGENT_NS}${id}/`;
}

export interface AgentDef {
  /** Stable id. Used as the body's mesh prefix and the station's key. */
  readonly id: string;
  /** The nameplate, as the owner says it. */
  readonly name: string;
  readonly post: AgentPost;
  readonly tier: AgentTier;
  /** One line: what this agent is for. */
  readonly owns: string;
  /** What this agent refuses to do. Kept because, as the role brief put it, what an agent refuses matters more. */
  readonly refuses: string;
  readonly feed: AgentFeed;
  /** Git ref prefixes whose branches belong to this agent (feed 'branch'). */
  readonly branchPrefix?: readonly string[];
  /** The document in this repository that this row was read from. */
  readonly source: string;
  /** The body's hue (deg, 0–360). Distinct per agent so the yard reads at a glance. */
  readonly hue: number;
}

/** The four Hub agents, pinned in `lib/nexus-studio/hubSkill.ts` (HUB_SKILL_AGENTS) and shared with the Hub repo. */
const HUB: readonly AgentDef[] = [
  { id: 'lead', name: 'Lead', post: 'hub', tier: 'frontier', hue: 212,
    owns: 'Takes the owner\u2019s ask, decides what gets built and in what order.',
    refuses: 'Writing the code itself, or answering for a room it was not asked in.',
    feed: 'branch', branchPrefix: ['agent/lead/'], source: 'lib/nexus-studio/hubSkill.ts HUB_SKILL_AGENTS; docs/NEXUS-HUB.md' },
  { id: 'gameplay', name: 'Gameplay', post: 'hub', tier: 'frontier', hue: 142,
    owns: 'Answers a venue or small-game ask with one Nexus request the Studio can review.',
    refuses: 'Publishing, deploying, or reaching a rule, score or timing number of a shipped mode.',
    feed: 'branch', branchPrefix: ['agent/gameplay/'], source: 'lib/nexus-studio/hubSkill.ts; docs/NEXUS-HUB.md \u201cWhat a request can do today\u201d' },
  { id: 'art-3d', name: 'Art 3D', post: 'hub', tier: 'frontier', hue: 28,
    owns: 'The look: mood, sky, backdrop, ground, weather, and what is placed from the catalog.',
    refuses: 'Asking for an asset the catalog does not have, or any download, CDN or outside file.',
    feed: 'branch', branchPrefix: ['agent/art-3d/'], source: 'lib/nexus-studio/hubSkill.ts; docs/NEXUS-HUB.md' },
  { id: 'qa', name: 'QA', post: 'hub', tier: 'frontier', hue: 348,
    owns: 'Reads a request back and says what it would break before it is applied.',
    refuses: 'Editing the work it is auditing.',
    feed: 'branch', branchPrefix: ['agent/qa/'], source: 'lib/nexus-studio/hubSkill.ts; docs/NEXUS-HUB.md' },
];

/** The posts the owner decided on 2026-12-25 and 2026-12-26 (docs/OWNER-DECISIONS.md). */
const POSTS: readonly AgentDef[] = [
  { id: 'builder', name: 'Builder', post: 'builder', tier: 'frontier', hue: 258,
    owns: 'The owner\u2019s typed ask becomes a real change: its own copy of the game, the full gate, one pull request.',
    refuses: 'Starting on anyone\u2019s word but the owner\u2019s own typed message; merging its own pull request; deploying.',
    feed: 'branch', branchPrefix: ['hub/', 'agent/builder/'],
    source: 'docs/OWNER-DECISIONS.md \u201cthe Hub builder\u201d (2026-12-25): pushes only its own `hub/...` branch' },
  { id: 'cyber', name: 'Cyber', post: 'review', tier: 'frontier', hue: 0,
    owns: 'Reviews anything that touches reach, keys, payments or player data before it is switched on.',
    refuses: 'Landing code of its own, or clearing a thing it has not measured.',
    feed: 'branch', branchPrefix: ['agent/cyber/'],
    source: 'docs/OWNER-DECISIONS.md (2026-12-26): the Hub skill and Builder \u201cgo to Cyber as one pull request\u201d' },
  { id: 'coordinator', name: 'Coordinator', post: 'review', tier: 'frontier', hue: 190,
    owns: 'Holds `lane/finish-release`: the merge point every lane reaches through a pull request.',
    refuses: 'Merging a lane for the owner, or moving `main` while any owner-only file is in the change.',
    feed: 'branch', branchPrefix: ['lane/finish-release', 'agent/coordinator/'],
    source: 'docs/LANES.md \u00a71 (merge flow); /CLAUDE.md standing exception (owner, 2026-10-20)' },
];

/**
 * The self-hosted role stack. The owner has these as role files, one loop, a ledger as the only shared state.
 *
 * The twelve names are the owner's own, confirmed 2026-12-28. The stack itself is not in this repository, so each
 * one is watched at `agent/<id>/...` and stands FROZEN until something lands there. That is not a placeholder for
 * activity: an agent with nothing here has nothing here, and the yard says so rather than inventing a state.
 */
const ROLES: readonly AgentDef[] = [
  { id: 'pm', name: 'PM', post: 'role', tier: 'frontier', hue: 220,
    owns: 'Reads the ledger and dispatches exactly one role at a time, or declares the mission done.',
    refuses: 'Dispatching itself; running two roles at once.', feed: 'branch', branchPrefix: ['agent/pm/'], source: 'the role stack; the twelve roles confirmed by the owner, 2026-12-28' },
  { id: 'adversarial-qa', name: 'Adversarial QA', post: 'role', tier: 'frontier', hue: 340,
    owns: 'Tries to break what another role called done, and records what it found.',
    refuses: 'Writing to the code it is auditing.', feed: 'branch', branchPrefix: ['agent/adversarial-qa/'], source: 'the role stack; the twelve roles confirmed by the owner, 2026-12-28' },
  { id: 'vision-guardian', name: 'Vision Guardian', post: 'role', tier: 'frontier', hue: 300,
    owns: 'Holds the game to what the owner decided, against drift.',
    refuses: 'Approving a change that quietly re-answers a decided question.', feed: 'branch', branchPrefix: ['agent/vision-guardian/'], source: 'the role stack; the twelve roles confirmed by the owner, 2026-12-28' },
  { id: 'cyber-security', name: 'Cyber Security', post: 'role', tier: 'frontier', hue: 10,
    owns: 'Keys, reach, player data and anything that leaves the device.',
    refuses: 'Clearing a finding it has not reproduced.', feed: 'branch', branchPrefix: ['agent/cyber-security/'], source: 'the role stack; the twelve roles confirmed by the owner, 2026-12-28' },
  { id: 'build', name: 'Build', post: 'role', tier: 'local', hue: 200,
    owns: 'Makes the change and gets the gate green.',
    refuses: 'Relaxing a test instead of fixing the code without saying so.', feed: 'branch', branchPrefix: ['agent/build/'], source: 'the role stack; the twelve roles confirmed by the owner, 2026-12-28' },
  { id: 'playtest', name: 'Playtest', post: 'role', tier: 'local', hue: 160,
    owns: 'Plays it and says how it felt, with a screenshot.',
    refuses: 'Calling a run a pass with no artifact to show for it.', feed: 'branch', branchPrefix: ['agent/playtest/'], source: 'the role stack; the twelve roles confirmed by the owner, 2026-12-28' },
  { id: 'benchmark', name: 'Benchmark', post: 'role', tier: 'local', hue: 50,
    owns: 'Measures frames, draws and memory against the phone row.',
    refuses: 'Reporting a number it read from code instead of a running rig.', feed: 'branch', branchPrefix: ['agent/benchmark/'], source: 'the role stack; the twelve roles confirmed by the owner, 2026-12-28' },
  { id: 'asset-pipeline', name: 'Asset Pipeline', post: 'role', tier: 'local', hue: 36,
    owns: 'Sizes, budgets and admits a new asset to the catalog.',
    refuses: 'Admitting anything that has not passed the phone budget.', feed: 'branch', branchPrefix: ['agent/asset-pipeline/'], source: 'the role stack; the twelve roles confirmed by the owner, 2026-12-28' },
  { id: 'content', name: 'Content', post: 'role', tier: 'local', hue: 96,
    owns: 'The words: screens, cues, captions.',
    refuses: 'Inventing a story name or a policy line the owner has not approved.', feed: 'branch', branchPrefix: ['agent/content/'], source: 'the role stack; the twelve roles confirmed by the owner, 2026-12-28' },
  { id: 'ops', name: 'Ops', post: 'role', tier: 'local', hue: 182,
    owns: 'The rig itself: runs the gate, keeps the evidence.',
    refuses: 'Touching the deploy or the database.', feed: 'branch', branchPrefix: ['agent/ops/'], source: 'the role stack; the twelve roles confirmed by the owner, 2026-12-28' },
  { id: 'nexus-engine', name: 'Nexus Engine', post: 'role', tier: 'local', hue: 268,
    owns: 'The scene layer: venues, props, actors, camera \u2014 specs as TypeScript, so tsc is the check.',
    refuses: 'An external asset, a CDN or a download; moving a spec out of TypeScript.', feed: 'branch', branchPrefix: ['agent/nexus-engine/'], source: 'the role stack; the twelve roles confirmed by the owner, 2026-12-28' },
  { id: 'cell-engine', name: 'Cell Engine', post: 'role', tier: 'local', hue: 318,
    owns: 'The build lanes, the acceptance checks and the cost engine.',
    refuses: 'A model call that skips cost accounting; logging a decrypted key; weakening an acceptance check.', feed: 'branch', branchPrefix: ['agent/cell-engine/'], source: 'the role stack; the twelve roles confirmed by the owner, 2026-12-28' },
];

/** The whole fleet, in the order the yard stands them. */
export const FLEET: readonly AgentDef[] = Object.freeze([...HUB, ...POSTS, ...ROLES]);

/** The cloud lane workers are not named here: there is one per live lane branch, and git names them (survey.ts). */
export const LANE_PREFIXES: readonly string[] = Object.freeze(['lane/', 'claude/']);

export function agentById(id: string): AgentDef | null {
  return FLEET.find((a) => a.id === id) ?? null;
}

/** The agents this repository can actually see working. The rest stand at their posts, offline. */
export function seenAgents(): readonly AgentDef[] {
  return FLEET.filter((a) => a.feed !== 'none');
}
