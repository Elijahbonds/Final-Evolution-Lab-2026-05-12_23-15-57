# The agent hub: ten phases (PLAN, 2026-12-30)

Owner, 2026-12-30: "Can we get the agent hub to be upgraded as well. The 3D environment that they live in needs to be
attached to FEL so they can exist in that environment as well. Let's plan a 10 phase pass to maximize the use and
capabilities of that hub. Make it look good too. Perfect world we have a swarm of agents that are able to build and make
changes based off what they are seeing, they should also be able to see the repo etc. but it also should be offline ai
models that are good."

This is a plan. Nothing in it is built. The audit behind it read code and docs in this repo; it opened no page and
started no server. Each fact is marked **code**, **docs** or **guess**.

## What exists today

**The working hub is a separate project.** (docs) The chat rooms and the agents themselves live in the repository
`fel-agent-hub`, which is not in this repo and was not inspected. Two more pieces live only on the owner's machines:
`~/Developer/cell` and `~/Developer/offline-stack` (a local model server). Neither has a git remote.

**What this repo holds is the hub's 3D face.** (code)

| Piece | Where | State |
|---|---|---|
| The agent yard, the 3D place | `/owner/agent-yard`, `lib/agents/`, `lib/babylon/agents/` | Owner-only. 19 roster agents and up to 8 lane workers stand beside a prototype Venice scene. Bodies carry a name tag and their last commit's age. |
| What drives it | local git, re-read every 30 s | Real, not mock. An agent appears by pushing a branch named `agent/<id>/…`. No chat, no live feed. |
| The door into the open world | `lib/agents/agentOfficeDoor.ts` | Built, switched off, and placed only on the yard's own stage, not in the player's world. Walking paths exist but only tests call them: agents stand still. |
| Mac Mini status | `/owner/agent-yard/mini-control` | View-only, off. The collector has never run on the Mini. (docs) |
| Problem board | `/owner/problem-board` | Off. Sample cards in memory; nothing can write to it. |
| How an agent can see the game | `lib/babylon/core/AgentBridge.ts`, the picture rigs under `scripts/probes/` | A bridge that describes a running mode and acts in it; many screenshot rigs. None is packaged as a tool an agent can call. |
| How an agent can edit | the Studio's command list (`lib/nexus-studio/commands.ts`): every edit has an inverse, 200 undo steps | Works for four venue modes. It cannot edit source code, basketball courts, monsters or story. |
| Local model code | `lib/qa/visionReview.ts`: a picture checker for a local model | The only one. Its header says it has never been run. Every other AI call goes to a cloud service. |

**In one sentence:** the yard is a display. Nobody can talk to an agent there, start work, or see its output; agents
do not move; and nothing in this repo starts or loops an agent.

## The hub repo itself, read 2026-12-30 (`fel-agent-hub` at `8d3d9d8`)

Read after the owner gave access. Code and docs only; no test was run and the live system was not checked.

- **It is an owner-only chat room.** One room. The owner's message wakes agents by @mention: 18 cloud agents through
  outside webhooks (up to 16 at once), and one Mac Mini model at a time. Every feature flag ships off.
- **Hub agents have no tools.** No repo, no GitHub, no browser, no file edits, no PRs. The Mini's model is run with its
  tools switched off on purpose: that is the hub's main safety property today.
- **There is no Builder in the code.** "Builder" is a label on one agent. The "Cyber" review is a process, not a gate in code.
- **A local model path is already written** (`worker/src/localmodel.ts`: a local server, with failover under a memory lock).
  What is missing is a per-agent model choice: two agents are hard-coded.
- **Fan-out code exists but looks unreachable.** An orchestrator (two streams, text only, no model merge) waits for
  messages the database rules never show it. Its tests call it directly, so they do not catch that.
- **Nothing an outside app can read.** No presence or status table; the hub's own office view is a 2.5D canvas in its
  page, not the game's yard. The two repos barely mention each other.
- **Not proven on the real thing:** the SQL was tested on a stand-in, the server functions never ran in their real
  runtime, the Mac installer steps never ran. Several migrations say "not applied" while docs describe a live page.
- **Private details in the repo** (not credentials): the project's id and the owner's account id in two checklists, and
  the owner's location and contact patterns in two worker files.

**What this changes in the plan.** Phases 5, 6 and 8 are new building, not wiring: eyes, hands and the loop do not
exist anywhere yet. Phase 7 is smaller than planned (the local path exists). Phase 4's status feed is a new, narrow
endpoint in the hub that returns only an agent's id, name, state and time: never message text, branches or task names.
Giving tools to agents that read room text is the biggest risk in the whole plan, so the builder runs as its own
identity in its own sandbox and the chat agents stay without tools.

## The five gaps

1. **No runner.** Nothing here starts agents, hands out work or loops. (code)
2. **No offline brain for building.** The one local path is an unrun picture checker. How well a small local model
   works on this codebase is unproven. (code; quality is a guess)
3. **Seeing is not joined to doing.** The bridge and the rigs exist, but there is no loop of look, judge, change, look again. (code)
4. **Hub and game are not connected.** Requests are pasted by hand; the board lives in memory; git status flows one way. (code)
5. **The 3D place is not the game world.** A prototype scene, still agents, a door that is off. (code)

## What the owner has already ruled (binding on this plan)

- 2026-12-24: the build "must be able to go on through his own hub with small local models once the paid subscriptions run out."
- 2026-12-25: the Builder runs on the Mac Mini, on its own `hub/...` branch, as a PR the owner merges. "Only the owner's
  own typed messages can start or steer a build." One at a time, about an hour. "An agent can never publish."
- 2026-12-25: AI intake is allowed "inside `/studio` and `lib/nexus-studio` only". Swarm code elsewhere needs a new decision.
- 2026-12-28: agents in the yard "get no new reach".
- Privacy: footage of the owner is "never sent anywhere"; the Studio AI sends "only the venue description".
- Standing rules: no agent pushes `main`, deploys, rewrites history, deletes others' work, touches a live database,
  posts outward or adds a dependency without the owner.
- Capacity on one Mac: three dev servers in all, one probe browser per lane, 24 GB of memory. A swarm reaches these fast.

A swarm that starts its own work would break the 2026-12-25 rule as written. See the decisions at the end.

## The ten phases

Each phase lands on its own branch behind a switch that ships off, with tests, pictures for phone and computer, and a
cost note. Phases 1 to 3 need nothing outside this repo. From phase 4 on, the plan needs the hub repo and the Mini.

| # | Phase | What it delivers | Needs |
|---|---|---|---|
| 1 | **The yard looks good** | The yard rebuilt on the game's own look: the nature and street sets, late sun, a proper work floor with desks and boards instead of a bare patch. Agents wear the finished bodies. One shared face (phase 1 of the people pass) in the roster list. | This repo only |
| 2 | **Agents that live** | Agents walk their paths (the route code exists, unused): to a desk when working, to the board in review, to the gate when blocked, a bench when idle. A speech line over each from its last commit subject. Still read-only. | This repo only |
| 3 | **The door into the world** | The office door placed in the real player world, so the owner walks from the game into the yard. Owner-only. Players see nothing. | The owner's go (the spec says so); a city or Venice lane's file |
| 4 | **One live feed** | A single status feed that the yard, the problem board and Mini status all read: what each agent is doing now, its last picture, its open PR. Replaces three separate one-way reads. The board gets real storage. | A database table (schema change: owner); the hub repo |
| 5 | **Eyes as a tool** | The game bridge and the picture rigs packaged as tools an agent calls: "open this mode", "take this picture", "compare with the last one", "read the frame rate". Works with no network. | This repo; one browser per agent (capacity) |
| 6 | **Hands as a tool** | Repo tools for an agent: read, search, run the type-check and tests, make a branch, open a PR. Scoped so it cannot reach `main`, deploy files, the database or anyone else's branch. Studio edits go through the existing undoable command list. | The hub repo's runner |
| 7 | **An offline brain, measured** | A local model provider beside the cloud ones, pointing only at the Mini. A fixed test set of 30 real tasks from this repo's history (small fix, test, picture judgement) scored for each candidate model. Nothing is called "good" until it has a score. | The Mini; models that fit 24 GB |
| 8 | **The loop** | One agent, one task, end to end: look (phase 5), judge, change (phase 6), look again, stop when the picture and the tests agree or after a set budget. Output is always a PR with before and after pictures. | Phases 5 to 7 |
| 9 | **The swarm: one brain, many hands** | One director on the strongest model available splits a task into independent pieces, runs many workers on that same model at once, checks each result against the tests and the pictures, and merges what passes into one PR. Workers share one written brief and one memory of what was tried, so each gets the director's full intelligence, not a weaker copy. A scheduler respects the Mini's limits (one heavy job at a time, each worker in its own worktree); model calls fan out far wider than builds do. A reviewer reads every PR before the owner does. The yard shows it happening. Where no strong model is reachable, the same director runs on the best local model the phase 7 test set picked. | Phases 5 to 8 |
| 10 | **Control room** | In the yard, the owner can click an agent to read its plan, see its pictures, stop it, or hand it a task. A daily one-page summary. A real-device check of the whole hub. | Phases 4 and 9 |

**Order.** Phases 1 and 2 can start now and are what makes it "look good". Phase 7 should start early in parallel,
because the whole offline goal rests on a number nobody has yet.

## Honest limits

- **Offline quality is unknown.** A model that fits in 24 GB is far weaker at large code changes than the cloud models
  doing this work today. The likely result is a split: local models for looking, judging pictures, small fixes and
  tests; larger builds stay slow or stay on a paid model while one exists. Phase 7 replaces this guess with a measurement.
- **One Mac is a small swarm.** Three dev servers and one heavy job at a time means two or three agents truly working
  at once, not dozens.
- **The yard cannot show live status from a cloud deploy** that has no git folder (guess): everyone would read offline.
  Phase 4's feed fixes that.
- **I could not see the hub repo.** Phases 4, 6, 8 and 9 are written against what this repo's docs say about it.

## Answered 2026-12-30

All six decisions below were answered the same day: yes to agents starting board tasks, yes to swarm code outside the
Studio, access to the hub repo given, go on the door ("make the doors make sense and look good"), yes to a database
table, and the test set chooses the model. The owner added a seventh point: the same high intelligence for every agent,
which is now phase 9. The record is in `docs/OWNER-DECISIONS.md`.

## The decisions as asked

1. **May agents start work without your typed message?** Your 2026-12-25 rule says no. A swarm that builds from what it
   sees needs a yes, at least for a limited kind of task. Recommended: yes only for tasks you have put on the board, each
   ending in a PR you merge; never self-chosen work.
2. **May swarm code live outside `/studio`?** The current rule keeps AI intake inside the Studio. Phases 5, 6 and 8 need
   tools in `scripts/` and `lib/agents/`. Recommended: yes for tools that only read and take pictures; edits stay behind PRs.
3. **Access to `fel-agent-hub`**, and whether `cell` and `offline-stack` should get a git remote so the work is not on one disk.
4. **The door in the player world** (phase 3): your go, and which place.
5. **A database table** for the feed and the board (phase 4).
6. **Which model to bet on first** for phase 7, or let the test set choose.
