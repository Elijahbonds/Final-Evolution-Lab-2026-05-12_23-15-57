# The agent yard

**Owner, 2026-12-28:** *"Let's get all of my agents working in the Hub, in the 3D FEL Hub where I can see all of my
agents working, giving them a physical body."*

The Venice hub with the whole fleet standing in it. Every agent has a body at a desk with a lamp, and what each one is
doing is read out of git — its posture, its lamp and its nameplate. It is the owner's view and nobody else's.

```
npx tsx scripts/agents-survey.mts        # the readout, in the terminal
npx next dev -p 3210                     # then open /owner/agent-yard
```

## Who can see it

| Where | Who gets in |
|---|---|
| A local `next dev` server | You. It is your own machine on your own port, so no session is asked for. |
| A real build, `AGENT_YARD_ENABLED` unset | **Nobody**, admins included. This is the default, so deploying the code shows the yard to no one until you turn it on. |
| A real build, flag on | Admins only — `requireAdmin()`, the same role gate `/coach/admin` and `/api/admin` use. |

Every refusal is a **404, never a 403**. The yard shows branch names, commit subjects and lane state; a 403 would
confirm to anyone asking that there is something here to find.

The page is never linked and asks not to be indexed. No player route, page or shared module may import
`lib/agents/**` or `lib/babylon/agents/**`, and a test walks the tree each run to prove it. `lib/agents/yardAccess.ts`
holds the gate; `lib/agents/yardAccess.test.ts` measures what it answers for every combination of flag and role, and
`scripts/agent-yard-tests.ts` checks the gate is the only door in.

---

## Getting there

Five views, from the buttons top-left:

| | |
|---|---|
| **yard** | A raised oblique over the ranks: every body in one frame. The default. |
| **close** | Down among the front rank, near enough to read a posture off a body rather than off its plate. |
| **walk in** | Puts you in the town at the gate, on the hub's own walk camera, facing the ranks. WASD from there and you walk the path in. |
| **courts**, **map** | The prototype's own views, untouched. |

The yard **re-reads git every 30 seconds** and moves the bodies that have changed — no reload, and your camera stays
where you put it. It holds still while the tab is hidden. If a lane appears or goes quiet the ranks themselves
change, so the yard is rebuilt (the scene and your camera are not). An agent that goes quiet drops back to `offline`
and freezes while you watch, exactly as it would on a reload.

## What you are looking at

Twenty-seven bodies, in ranks, facing the path you walk in on from the town.

| Rank | Who | Badge |
|---|---|---|
| front | **Builder**, **Cyber**, **Coordinator** — the posts the owner decided on 2026-12-25/26 | bar, shield, shield |
| 2 | **Lead**, **Gameplay**, **Art 3D**, **QA** — the four Hub agents | ring |
| 3–4 | The twelve roles of the self-hosted stack | spindle |
| back | A body per live lane branch git found, newest first, up to eight | wedge |

Each body's own colour is its own; it never means anything. **The state is the lamp, the badge and the stripe down the
nameplate**, and the posture:

| State | Colour | How the body stands |
|---|---|---|
| `working` | green | leaning in at the desk, hands moving |
| `review` | amber | upright, looking about for the merge that has not come |
| `blocked` | red | arms folded, head down, **still** |
| `idle` | slate | upright, breathing, nothing else |
| `offline` | dark | slumped, and **frozen** — not a frame of motion |

---

## Where "working" comes from

**Git, and only git.** No agent posts anything, and nothing is asked of any of them. The Hub's standing rule is that
agents get no new reach (`docs/NEXUS-HUB.md`), and a heartbeat endpoint would be exactly that — a new thing every
agent must be allowed to write to. Git already carries the truth: when a branch last moved, what the commit said, and
whether it can still reach `lane/finish-release`.

`scripts/agents-survey.mts` runs three commands and no others — `for-each-ref`, `rev-list --count` and `merge-tree`.
All three read local git objects. There is no fetch, no push, no checkout, no ref written and no file touched. The
survey is only as fresh as the clone, and it says when it was taken; **fetching is your own step**, on purpose.

The rules that turn those facts into a state are pure and in `lib/agents/agentState.ts`:

- a commit inside the last 90 minutes → `working`
- a real conflict against the lane, measured with `merge-tree` → `blocked`
- quiet, but with commits ahead of the lane → `review`
- quiet, nothing ahead → `idle`

## How an agent appears here

**Owner, 2026-12-28:** agents land their work in this repository. There is no endpoint and no token — an agent
appears in the yard by pushing a branch under its own namespace:

```
agent/<id>/<whatever-it-is-working-on>
```

`<id>` is the agent's id in `lib/agents/fleet.ts` — `agent/pm/ledger-v2`, `agent/art-3d/sky-pass`,
`agent/cyber-security/key-audit`. That is the whole protocol.

It was chosen over a status feed on purpose. An agent that can already push can already be seen, so nothing gains
reach; an agent that cannot push stays frozen, which is the honest answer rather than a worked-around one. And the
signal is the work itself: a branch with commits on it cannot claim progress that is not there.

Two agents landed work here before the convention and keep the prefixes they already use — the **Builder**'s
`hub/...` (OWNER-DECISIONS, 2026-12-25) and the **Coordinator**'s `lane/finish-release` (LANES.md §1). Both answer
to `agent/...` as well.

## The one rule the whole thing rests on

**Being watched is not being seen.** Every agent has a namespace now, so the rule that matters is the other half:
an agent with nothing landed reads `offline`, and its body is **frozen** — posed once, then never touched again, no
per-frame work at all.

Its plate says exactly what would make it move: *"at its post — nothing on `agent/pm/…` yet"*.

That is not a gap to paper over. A yard where every body types is a yard that lies, and the lie would be convincing
because it is three-dimensional. `agentState.ts` checks it before anything else, so no amount of git noise can make
an empty agent look busy; `agentState.test.ts` holds every agent in the roster to reading `offline` on empty facts,
and `scripts/agent-yard-tests.ts` hands an unwatched agent a set of busy-looking facts and checks it still reads
offline.

---

## The cost

Measured on the dev page, desktop, 1680 × 960:

| | |
|---|---|
| Draws, whole scene | 96 |
| Draws, the yard's share | 84 — 27 bodies, 27 desks, 27 plates, 3 grounds (floor, apron, path) |
| Texture | 91 MB (the nameplates; the hub's own is 46 MB) |

A body is **one draw**: primitives built in code and baked by `bakeParts` into a single vertex-coloured mesh that
still poses from its nodes, the same way `lib/babylon/adventure/world/foeBodies.ts` builds the story's foes. **No GLB,
no texture file, no download, no CDN** — the Nexus zero-asset rule holds here. Every mesh is named under `__agent_`,
so the rig never takes one as a shadow caster, inks it, or puts it in the glow layer.

This is a desktop dev view and no phone ever loads it, so it is not held to the phone row. If it ever were, the
nameplates are what to cut: they are 91 of the 91 MB.

---

## Where the yard is, and why there

East of the hub grid, past the town, joined to it by a path at `z = -30`.

It is **outside** the five-column grid on purpose. Every cell of that grid belongs to a district with planned content,
and `protoScene.ts` stands a placeholder block in each. Two earlier drafts of this rectangle squatted on that content:
the first stood ranks of desks inside the town's nine-metre blocks, and the second inside the stage, screen and arcade
blocks of column `i=3`. The yard is new ground the game has no plans for, so it goes where the game has nothing.
`yardLayout.test.ts` holds it clear of `v1Area()` and past the grid's east edge.

The ground runs unbroken from the town to the ranks: the hub's own tiles, then an **apron** of the same sandy ground
filling the gap east of the grid, then the yard's floor, with the **path** as the marked route across both. The apron
is not decoration — without it the yard was a slab floating in the sky with one narrow path to it, and walking in you
saw a band of background between the town and the bodies.

The gate you walk in from aims at the **heart of the ranks**, not along the path. The path runs at the yard's
southern end and the ranks recede north of it, so a camera aimed down the path put every body about 46 degrees off to
one side: you arrived facing empty ground with the yard in the corner of your eye.

Nothing of the shipped hub moved to make room for it, and no file of the Venice hub lane was edited. The stage builds
`buildVeniceProto` unchanged and mounts the yard into its scene, and the **walk in** view uses the prototype's own
walk camera rather than one of the yard's.

---

## Where the code is

| File | What |
|---|---|
| `lib/agents/fleet.ts` | The roster. Every row cites the document it was read from |
| `lib/agents/agentState.ts` | Facts → state, and the unseeable-is-offline rule. Pure |
| `lib/agents/survey.ts` | Parsing and attribution of git's own output. Pure |
| `lib/agents/surveyRun.ts` | The half that runs git. Server-only, read-only |
| `lib/agents/yardLayout.ts` | Where each body stands, and the yard's ground. Pure |
| `lib/babylon/agents/agentShape.ts` | The body and the desk as primitives. Pure |
| `lib/babylon/agents/agentPose.ts` | How a body stands, by state. Pure |
| `lib/babylon/agents/agentBody.ts` | The body built and baked, one draw |
| `lib/babylon/agents/AgentYard.ts` | The yard mounted: bodies, plates, ground, counts |
| `app/owner/agent-yard/*` | The page. 404 to everyone but the owner |
| `app/api/owner/agents/route.ts` | The survey, over HTTP. Behind the same gate |
| `lib/agents/yardAccess.ts` | Who may see the yard. Fails closed on the flag and on the role |
| `lib/babylon/agents/AgentYard.ts` → `refresh()` | A newer survey onto the bodies already standing, nothing rebuilt |
| `scripts/agents-survey.mts` | The terminal readout |
| `scripts/agent-yard-tests.ts` | The headless suite `ci-suite` finds |
| `scripts/probes/agent-yard/shot.mts` | Screenshots, the cost, and the plate guard |

---

## Two things worth knowing

**The nameplate fault that cost the most time.** A `StandardMaterial`'s `emissiveColor` is **added** to its
`emissiveTexture`, not multiplied by it. With a white one, every plate rendered as a blank white rectangle — no text,
no stripe — while the texture itself was perfect: the canvas pixels, the upload size and `isReady` all checked out.
Two plausible theories (an opacity map, and a non-power-of-two size) were wrong and cost a round each. What settled it
was tinting the material red and seeing the plate's own text appear *white on red*, which is addition, not
multiplication. `scripts/probes/agent-yard/shot.mts` now guards both the cause and the symptom.

**A body is never as vivid as a state.** Four agents' hues sit in the red band (`qa`, `cyber`, `cyber-security`,
`adversarial-qa`), and at the saturation first tried, Cyber's body read as the same red the yard uses for `blocked` —
a healthy agent looked stopped. Bodies are muted uniforms now and the states own the vivid colours;
`agentPose.test.ts` holds every body to being plainly less vivid than any state colour.
