# The agent yard

**Owner, 2026-12-28:** *"Let's get all of my agents working in the Hub, in the 3D FEL Hub where I can see all of my
agents working, giving them a physical body."*

The Venice hub with the whole fleet standing in it. Every agent has a body at a desk with a lamp, and what each one is
doing is read out of git — its posture, its lamp and its nameplate. It is an owner-only view: the page 404s outside
`next dev`, nothing links to it, and no player route can reach it.

```
npx tsx scripts/agents-survey.mts        # the readout, in the terminal
npx next dev -p 3210                     # then open /dev/agent-yard
```

---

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

## The one rule the whole thing rests on

**An agent this repository cannot see is `offline`, never busy.**

This repository can see the **Builder** (its `hub/...` branches land here) and the **Coordinator** (it holds
`lane/finish-release`), plus the lane workers. It cannot see the four Hub agents — the Hub is a separate repository —
and it cannot see the role stack, which is not here at all. Eighteen of the twenty-seven therefore stand at their
posts, offline, and their plates say *"not visible from this repository"*.

That is not a gap to paper over. A yard where every body types is a yard that lies, and the lie would be convincing
because it is three-dimensional. So the body of an unseeable agent is slumped and **completely frozen**: posed once
and then never touched again, no per-frame work at all. `agentPose.test.ts` holds it to that, and
`scripts/agent-yard-tests.ts` hands every unseeable agent a set of busy-looking facts and checks it still reads
offline.

**To make the Hub's four and the role stack real on this board**, one of two things has to happen: their work has to
land as branches in this repository, or they need a feed of their own, which is a new decision about agent reach and
therefore the owner's.

---

## The cost

Measured on the dev page, desktop, 1680 × 960:

| | |
|---|---|
| Draws, whole scene | 96 |
| Draws, the yard's share | 83 — 27 bodies, 27 desks, 27 plates, 2 grounds |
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

Nothing of the shipped hub moved to make room for it, and no file of the Venice hub lane was edited. The stage builds
`buildVeniceProto` unchanged and mounts the yard into its scene.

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
| `app/dev/agent-yard/*` | The page. 404 outside `next dev` |
| `app/api/dev/agents/route.ts` | The survey, over HTTP. 404 outside `next dev` |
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
