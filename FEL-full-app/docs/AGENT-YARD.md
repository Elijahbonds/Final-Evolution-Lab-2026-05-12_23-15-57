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
nameplate**, the **mat it stands on**, and the posture:

| State | Colour | How the body stands |
|---|---|---|
| `working` | green | leaning in at the desk, hands moving |
| `review` | amber | upright, looking about for the merge that has not come |
| `blocked` | red | arms folded, head down, **still** |
| `idle` | slate | upright, breathing, nothing else |
| `offline` | dark | slumped, and **frozen** — not a frame of motion |

**The mat is what makes the overview readable.** From the raised view a lamp bulb is a speck and a plate is
unreadable, so for a while there was no way to tell who was working without flying down to each desk — in the view
the page opens on. Each station now stands on a patch of its own state's colour, which is what reads from a raised
camera. It costs nothing: the mat is part of the desk's bake, so 27 mats are still 27 meshes.

Its glow follows the state's own lamp level, so a station with nothing landed is **unlit** and sinks into the ground.
At a flat glow the eighteen quiet stations came out *lighter* than the yard and pulled the eye straight to the agents
with the least to say.

**The plates say when, and what is in the way.** The top line carries the name and, in its right corner, how long
since that agent last did anything here — `now`, `12m`, `3h`, `2d`, `5w`. Without it a station three weeks cold and
one from five minutes ago read exactly alike. A blocked station names the files it is stuck on
(`conflicts in 3 files: a.ts, b.ts, c.ts`), which `git merge-tree --name-only` has been printing all along: the first
version read only its exit code, so the yard could say an agent was stuck but never where — the one thing you need in
order to unstick it. Only the paths are read, never the `CONFLICT (…)` prose after them, and when Git will not say,
the plate falls back to the old wording rather than naming a file it did not measure.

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
| Texture | 91 MB — the hub's own 63 MB, the yard's 27 nameplates 28 MB |

A body is **one draw**: primitives built in code and baked by `bakeParts` into a single vertex-coloured mesh that
still poses from its nodes, the same way `lib/babylon/adventure/world/foeBodies.ts` builds the story's foes. **No GLB,
no texture file, no download, no CDN** — the Nexus zero-asset rule holds here. Every mesh is named under `__agent_`,
so the rig never takes one as a shadow caster, inks it, or puts it in the glow layer.

This is a desktop dev view and no phone ever loads it, so it is not held to the phone row.

An earlier version of this page said the nameplates were "91 of the 91 MB". **They are not**, and the number was
never measured — it was inferred. Grouping the scene's textures by who made them gives the hub's own 42 textures
63 MB (over a third of it one 2048² `court_street_tex`) and the yard's 27 plates 28 MB. So the plates are under a
third of the scene, and the biggest single texture is not the yard's to cut.

The plates stay at 1024 × 256. A plate is 2.2 m wide, so at a comfortable reading distance of about three metres it
covers roughly two-thirds of a 1920-wide canvas — about 1300 px. 1024 is already slightly under that and 512 would
be visibly soft at exactly the distance the view is designed to be read from. Halving a number that is not binding,
at the cost of the one thing the plates exist to do, would not be an improvement.

---

## Clicking a body, and the order of the readout (owner, 2026-12-29) — DEFAULT OFF

Two things the yard could not do: you could not ask one body what it was doing without flying the camera until its
plate was big enough, and the readout only ever listed the fleet in the order the bodies stand in.

**Both are behind `AGENT_YARD_INTERACT_ENABLED`, and it is off unless set.** Off is not "hidden": with the flag
unset no pointer observer is installed on the scene at all, no row is a button, and the readout is in roster order
with no control to change it. The probe measures that by loading the page twice, once with the flag and once
without, and comparing — the yard must add exactly one observer with it and none without. An earlier version of
that check asserted the scene had *zero* observers with the flag off and failed on the four the Venice hub installs
for itself; the honest measure of a flag is the difference it makes, never an absolute count.

**Click a body** — any part of it, the desk or the nameplate included — and the camera comes to stand in front of
it, across its desk, with its plate readable. The matching row in the readout lights up. A click on the ground or
the sky focuses nobody rather than the nearest body.

Which agent a click belongs to is answered by NODE, climbing the picked mesh's parents to the first one the yard
owns, never by matching a mesh name. Names here come from an agent's id through a lossy transform — `pm-2` and
`pm_2` both become `pm_2` — so a name match would be a guess that usually works. The climb is bounded, so a
malformed parent chain is a wrong answer rather than a hung tab.

**The readout can be re-ordered** four ways, with `as they stand` the default because a row's place then matches a
body's place in the yard:

| Order | What it answers |
|---|---|
| `as they stand` | where to look in the yard for this row |
| `who needs me` | blocked first, then waiting on a merge, then working, idle, and nothing-landed last |
| `last worked` | newest first; an agent that has landed nothing has no place on a timeline, so it goes last |
| `by name` | case-insensitive, so `builder` sorts with the Bs |

Every sort is **stable** — ties keep roster order — so the list cannot reshuffle under the eye on a refresh when
nothing meaningful has changed. An unknown sort key falls back to roster rather than throwing: the readout is a
view, and a bad key is not worth a blank panel.

`who needs me` is where the named conflicts earn their keep: the three blocked lane branches come to the top, each
already saying which files are in the way.

---


## What moved while you weren't looking (owner, 2026-12-29) — DEFAULT OFF

`AGENT_YARD_LOG_ENABLED=1`. Its own switch, separate from `AGENT_YARD_INTERACT_ENABLED`, so either can be taken
alone. Unset, the yard records nothing and shows no log — the panel keeps only the one-line *last change* it always
had.

The yard has only ever shown a **snapshot**. The refresh works out which agents changed state every thirty seconds
and then threw that away, so there was no way to tell an agent blocked for five minutes from one blocked all
morning, and no way at all to see that something was working and quietly stopped while you were reading another
rank. The log keeps those moves and shows them newest first, each with how long ago it was seen, and — when
click-to-focus is also on — each line walks the camera to that agent.

**It only knows what it watched.** This is the yard's own rule (*being watched is not being seen*) in a new place.
The log lives in the page and dies with it: nothing is written to disk, to storage or to a database, so there is
nothing here to keep, migrate or delete, and no retention question for the owner to answer. Because of that it
never presents itself as a history of the fleet. `logCoverage()` exists so the panel can say, in words, how far back
it can speak for:

| What it says | When |
| --- | --- |
| `watching 42m — nothing has moved in that time` | the log is empty. **Not** "nothing happened" — it has been watching 42 minutes and seen nothing, which is a smaller claim. |
| `3 changes in the 42m this page has been open` | it has seen some, and still reaches back to when watching began. |
| `the last 60 changes — older ones have scrolled off` | the ring has wrapped, so it has stopped claiming to reach back to the start. |

The watch is measured from **when the page opened**, never from the oldest entry: a log holding one move from a
minute ago, on a tab open an hour, has watched an hour and seen one thing. Those are different claims and the panel
must not let the smaller sound like the larger.

It is a ring of `LOG_CAP` (60) — a tab left open all day is ~2,900 refreshes, and a list that grows until the tab
slows down is a feature that gets switched off. A **quiet tick returns the very same array**, by identity, so React
cannot be made to repaint the panel every thirty seconds for nothing; most ticks are quiet.

`YardRefresh.moved` carries the agent's id as well as its name, which is what the log records and what makes a logged
line clickable. It was briefly **two** lists — `moved` plus a `movedAgents` that added the id — because `moved`'s
exact shape was pinned by a test that phase was not allowed to rewrite. The owner lifted that on 2026-12-29 and the
duplicate is gone: one list, one shape, nothing to keep in step.

| File | What it is |
| --- | --- |
| `lib/agents/yardLog.ts` | The log: pure, bounded, no clock of its own — every time is handed in. |
| `lib/agents/yardLog.test.ts` | 16 tests: ordering, the cap, the identity-on-quiet-tick promise, and the coverage wording. |
| `scripts/agent-yard-log-tests.ts` | 20 fences: the switch, that off means *not recorded* rather than hidden, and that it keeps nothing anywhere. |
| `scripts/probes/agent-yard/log.mts` | The real page. Stubs the survey API so one agent genuinely moves between two polls, then waits for the page's own thirty-second refresh and reads the line it produced. |



## Branches no body here is showing (owner, 2026-12-29) — DEFAULT OFF

`AGENT_YARD_UNCLAIMED_ENABLED=1`. Its own switch again. Off, the survey does not compute the list and does not send
it — the field is simply absent from the JSON, so this is not "sent and then hidden".

**Why.** `offline` is the one word in this yard that can be wrong. An agent reads offline when nothing has landed
under its namespace, but *"nothing landed"* and *"something landed where I am not looking"* draw the identical empty
desk. Eighteen of the thirty seats read offline. If even one of those agents were pushing work to a branch that
misses the convention by a character, the yard would be quietly lying about it and nobody could tell.

So the survey also lists recent branches that **no body in the yard is showing**, and names any that look aimed at a
seat and missed — a **near miss**, like `agents/pm-2/thing` when the convention is `agent/pm-2/thing`. Whole path
segments only, never a substring: `claude/builder-fix` is not the builder reporting in, and a near-miss list that
cries wolf is one that stops being read, taking the real near miss with it.

### The rule is about bodies, not about names

A branch is listed when **nothing is showing it**. Not "when its name matches no pattern" — that phrasing was the
first version's bug. It excluded every lane-shaped branch on the grounds that lane workers show those. They do not
all: lane workers are capped (`MAX_LANE_WORKERS`) and windowed (`LIVE_LANE_DAYS`), so a lane branch past the cap got
no body *and* was excluded here, leaving it invisible in both places — the exact failure this feature exists to
catch, one layer down. So `takeSurvey` passes the branches that **actually got a body**, from the very same
`liveLaneWorkers` list the bodies were built from, and anything else recent that no seat's prefix claims is listed.

### What it found on its first real run (2026-12-29)

| Finding | What it means |
| --- | --- |
| **0 near misses** | None of the 18 offline seats is landing work under a name the yard doesn't recognise. Their `offline` is honest. |
| **12 lane branches with no body** | 20 lane branches moved inside the window and `MAX_LANE_WORKERS` is 8, so twelve live lanes were being dropped silently. |

The second is a real defect in the yard, found by this feature rather than reasoned about. It is **reported, not
fixed here**: raising the cap adds up to twelve more desks to a 3D scene whose draw count and look the owner has an
eye on, and that trade is the owner's to make. The information is no longer lost either way — it is in this panel.

| File | What it is |
| --- | --- |
| `lib/agents/unclaimed.ts` | Pure: refs in, findings out. No git of its own, no clock. |
| `lib/agents/unclaimed.test.ts` | 20 tests: the rule, local/remote dedupe, the window, the cap, and that a near miss never matches a substring. |
| `scripts/agent-yard-unclaimed-tests.ts` | 21 fences: the switch, that off means *not computed*, and that the survey passes the lane workers it really gave bodies to. |
| `scripts/probes/agent-yard/unclaimed.mts` | The real page — and it runs `for-each-ref` **itself** as a control, so the feature's output is checked against git rather than believed. |



## How fresh any of this is (owner, 2026-12-29) — DEFAULT OFF

`AGENT_YARD_FRESHNESS_ENABLED=1`. Its own switch. Off, the clone time is not read, not sent, and the panel keeps the
wall-clock read line it always had.

**Two ways this yard could lie with a straight face**, and it had words for neither.

**1. The read stops.** The page polls every thirty seconds and a failed poll is deliberately quiet — one dropped
request is not worth a banner. But the panel showed the read time as a **wall clock**: `read 09:41:03`. A clock time
does not look stale; it looks like a fact. A route that started refusing an hour ago left a confident yard — every
desk lit, every plate crisp — under a timestamp the eye reads as current. Now it shows an **age**, counts the failed
reads, and says so: `read 51m ago — the last 102 reads failed`.

**2. The clone is behind — the dangerous one.** The survey reads local git and never fetches, on purpose. So the
yard can be a *perfectly fresh read of a three-day-old clone*. Every other signal is green: the read is seconds old,
no note, no error. The agents it shows simply stopped being where they are three days ago.

> On its first run this found that **this repository's own clone was 4.1 hours behind** (`FETCH_HEAD` 06:19, read
> 10:25). Every yard screenshot taken this session was a current read of facts four hours old.

So the overall level is the **worse of the two**. A two-second-old read of a stale clone is stale, and saying
"read 2s ago" about it would be true and misleading at once.

### What it will not do

It never fetches, and it never suggests anything fetch automatically. Measuring staleness must not cure it: a survey
that fetched to find out how stale it was would destroy what it was measuring and break the yard's standing rule
that nothing here gains new reach. The words are `fetch, then look again` — addressed to a person.

**Unknown is its own answer.** A clone that has never fetched has no `FETCH_HEAD`, so the time is undefined — and
that is reported as *"no way to tell when this clone was last fetched"*, at level `aging`, never `fresh`. Silence
reading as "fine" is the exact failure this file exists to remove; it must not reappear as a missing value.

The age advances on a ten-second timer of its own. If it only re-rendered on a successful poll, a dead route would
freeze `read 30s ago` on screen for ever — the same lie, reintroduced by the render path.

| Threshold | Value | Why |
| --- | --- | --- |
| `READ_AGING_MS` | 90s | three missed ticks: once is nothing, three times is a pattern |
| `READ_STALE_MS` | 5m | ten missed ticks — a photograph, not a window |
| `CLONE_AGING_MS` | 1h | an hour behind is an ordinary working session |
| `CLONE_STALE_MS` | 12h | half a day and the fleet has moved on without the yard |

| File | What it is |
| --- | --- |
| `lib/agents/freshness.ts` | Pure: times in, words out. No clock, no git, no fetch. |
| `lib/agents/freshness.test.ts` | 17 tests, including that unknown can never come out `fresh` and a clock stepping backwards never reports the future. |
| `scripts/agent-yard-freshness-tests.ts` | 21 fences, including that the survey still never fetches and the ticking clock only runs when the switch is on. |
| `scripts/probes/agent-yard/freshness.mts` | **Kills the survey route** and waits out three polls, so the lie has to fail to appear. Stats `FETCH_HEAD` itself as a control. |



## Reaching a body without a mouse (owner, 2026-12-29) — DEFAULT OFF

`AGENT_YARD_KEYS_ENABLED=1`. Its own switch. Off, no key listener is installed at all and there is no live region.

| Key | What it does |
| --- | --- |
| `j` / `k` | move a cursor down and up the readout, **in whatever order it is sorted** |
| `Enter` | walk the camera to the agent under the cursor |
| `Escape` | back to the whole yard, cursor cleared |

### Why not the arrow keys

Both cameras in this scene already own them. The Venice walk camera binds `keysUp = [87, 38]` — W *and* ArrowUp —
and WASD with it (`lib/adventure/venice/protoScene.ts:135`), and the yard's own `ArcRotateCamera` takes the arrows
through `attachControl`. An arrow would move the cursor **and** swing the camera on one press: the reader loses their
place and their view at once.

That was read out of the source rather than assumed from Babylon's defaults, and the probe then checks it both ways
on the running page — it presses `j` and requires the camera's `alpha`, `beta` and `radius` not to move at all, then
holds `ArrowLeft` and requires that they **do**. The arrows were avoided, not taken away.

### Browsing is not travelling

`j`/`k` move the cursor and say who is under it. They do **not** fly the camera; `Enter` does. Reading down thirty
agents should not mean thirty camera flights, and for anyone listening to this rather than looking at it a camera
move is noise. So the cursor and the camera's subject are two pieces of state with two different marks — a ring for
"where I am", a filled row for "what I am looking at".

The cursor walks the list **as drawn**, so it composes with the sort instead of fighting it: switch to `who needs me`
and `j` walks the blocked agents first.

### Heard, not only seen

Every move is announced in a live region: `5 of 30, Asset Pipeline, working, hub/textures, 12m`. It is
`aria-live="assertive"`, not polite — the reader asked for this by pressing a key, and a polite region queues behind
whatever else is speaking and answers several agents too late. The region is **always in the DOM** and only its text
changes; a live region inserted at the same moment as its text frequently goes unannounced. The row under the cursor
also carries `aria-current`, so it is not marked in colour alone.

### What it refuses to swallow

A held modifier is never ours, so `Cmd-K`, `Ctrl-J` and every browser shortcut keep working. Neither is a press while
someone is typing (`input`, `textarea`, `select`, `contenteditable`). Any key that is not ours returns before
anything is prevented. A cursor naming an agent that a refresh has just removed starts again from the end the reader
was heading towards, rather than throwing or doing nothing.

| File | What it is |
| --- | --- |
| `lib/babylon/agents/agentKeys.ts` | Pure: a key event in, an intention out. No Babylon, no DOM. |
| `lib/babylon/agents/agentKeys.test.ts` | 19 tests, including that no arrow and no WASD letter is ever claimed. |
| `scripts/agent-yard-keys-tests.ts` | 22 fences, one of which re-reads `protoScene.ts` to confirm the camera bindings this design is built around still exist. |
| `scripts/probes/agent-yard/keys.mts` | The real page: the conflict check in both directions, Enter's travel, Escape's return, and that the keys do nothing with the switch off. |



## The yard is a guest: leaving the hub scene as it was found (owner, 2026-12-29)

No switch on this one — it is a **guard and a fix**, not a feature, so there is nothing for a flag to turn off.

The yard mounts into the Venice hub's own scene. It does not own that scene and does not create it, and it is
**rebuilt from scratch on every roster change** — a lane branch appearing or going quiet is enough. So anything it
fails to clean up is not leaked once; it is leaked on a loop, in a tab left open all day.

### What the census found

A census of the live hub scene before and after standing the yard down:

| | mounted | stood down | |
| --- | --- | --- | --- |
| meshes | 313 | 229 | cleaned |
| transform nodes | 461 | 82 | cleaned |
| **materials** | **577** | **493** | **~460 `__agent_m_*` left behind** |
| **textures** | **69** | **69** | **all 28 `__agent_plate_*` left behind** |

Two real leaks, both in the yard's own code:

- **The part materials were scratch and nobody freed them.** `partMat` makes a `StandardMaterial` per part;
  `bakeParts` reads each part's colour into the one mesh's vertex colours and disposes the parts — but **a mesh's
  dispose does not take its material with it**. They are now disposed the instant the bake has read them, which is
  the last moment anything needs them. That also cut the *mounted* material count from 577 to 172, so it is a live
  memory win and not only a teardown one.
- **`material.dispose()` leaves its textures.** Each nameplate carries a 1024×256 `DynamicTexture`. The call is now
  `dispose(false, true)`.

The shared baking code was **not** touched. `bakedMaterial` names its materials `sanct_baked_*`, so the `__agent_m_*`
survivors were never from `lib/sanctuary/bodyBake.ts` — reading that before editing is what kept this fix out of a
module the garden body and the story's foes also use.

### The mistake inside the measurement

> The first version of this probe diffed *mounted* against *stood-down* and called "nothing increased" clean. **That
> cannot detect a leak at all** — a leaked object's count is the *same* in both censuses, not higher. It reported
> `0 left behind` in green while 28 textures and ~460 materials sat in the scene.

The check is now direct rather than differential: after a stand-down, **nothing carrying the yard's own `__agent_`
prefix may remain**, of any kind. Every object the yard makes is named with that prefix, which is the whole reason a
leak here is findable without a baseline census of a hub that has never had a yard in it — something the page cannot
give, since the yard mounts on load.

An earlier probe had confirmed the **mesh** count was unchanged across nine rebuilds. That measured one of the six
things a mount adds, and the leak was in two of the other five. Counting only what you already suspect is how this
repository has been surprised before.

### Not a leak, though it looks like one

`agent_yard_cam` is still in the scene after `yard.dispose()`. That is correct: the camera belongs to the **page**,
not to the yard, and is deliberately reused across rebuilds (`existing ?? new`). When the page unmounts it disposes
the proto handle and the engine, and the camera goes with the scene.

| File | What it is |
| --- | --- |
| `lib/babylon/agents/sceneCensus.ts` | Pure, no Babylon import: counts a scene by name **as a multiset**, because Babylon holds many objects of one name and a set diff would hide nine leaked copies behind the one legitimately left. |
| `lib/babylon/agents/sceneCensus.test.ts` | 16 tests, including the nine-of-ten-disposed case a set diff reads as no change. |
| `scripts/agent-yard-leak-tests.ts` | 20 fences holding both fixes in place, and recording why the differential check was wrong. |
| `scripts/probes/agent-yard/leak.mts` | The live measurement, over three full cycles. Imports the census rather than reimplementing it. |




## The office's big displays (owner, 2026-12-29)

Switch: **`AGENT_OFFICE_SCREENS_ENABLED`**, on only for the exact string `'1'`, documented in `.env.example` as `'0'`.
This is the office's convention (the same one `AGENT_OFFICE_DOOR_ENABLED` uses), not the yard's five `envOn` switches.
Off — which is the default — no panel is built and nothing is repainted.

Owner: *"Put the agent bodies at their desks, with their live screens shown on the office's big displays."* The bodies
were already at their desks; this is the wall. **No new route**: it hangs in the office page that already existed.

**What a "live screen" can honestly be here.** Nothing in this repository watches an agent's terminal, and the yard
gets no new reach — git is the only signal, as it has been since the first pass. So a panel shows what git knows that
agent is doing: its branch, what its newest commit said, and how long ago. That is the agent's work, which is what
was asked to be seen. It is not a video feed and the code does not pretend otherwise.

**Who gets a panel.** Only agents with something live — blocked, waiting on review, or working — most urgent first,
by the same `STATE_URGENCY` the readout sorts by. Not the whole roster: most of it is offline at any moment. An
office where nobody is working shows the words *no agent is working right now* rather than a dark wall that could be
mistaken for a broken one. Ties keep roster order, so the wall does not reshuffle between refreshes.

**Four panels, not six.** [TUNE] The first build was 3x2 of 9x5 m. A screenshot from the default camera settled it:
the yard is 100 m deep but only 32 m wide, so the camera sits ~100 m from the north wall while three columns can
never be wider than ~9.5 m each. They read as postage stamps lost among the name tags. 2x2 of 14x8 m, sill raised
from 3.4 m to 6 m so the lower row clears the back ranks, and the wall costs *less* texture memory than the six did.

### Which way a plane faces: five wrong answers, and the one line that was actually wrong

Worth writing down, because the probe passed through all of it. A panel that faces away is still "visible, lit and
correctly placed", and that is all the probe was asking.

| tried | what the screenshot showed |
| --- | --- |
| `sideOrientation: DOUBLESIDE`, no turn | visible, text **mirrored** — DOUBLESIDE builds real backside geometry with FLIPPED uvs |
| DOUBLESIDE + `rotation.y = PI` | still wrong: the turn only swapped one mirrored face for another |
| single-sided + `rotation.y = PI` | visible, text **upside down** |
| single-sided, no turn | **invisible** — which is what proved the plane's front looks north, away from everyone |
| `billboardMode = BILLBOARDMODE_Y` + `backFaceCulling = false` | still upside down |

The geometry was never what was wrong. **`tex.update(false)`** was: the argument is `invertY`, it defaults to `true`,
and passing `false` flipped every panel's canvas vertically. The name tags had called plain `tex.update()` since the
first pass and had been legible all along. The wall now uses their whole recipe — billboard about the vertical,
`backFaceCulling = false` on single-sided geometry (which draws the back with the *same* uvs, unlike DOUBLESIDE),
and `update()` with no argument.

The lesson is the one already in `CLAUDE.md`: measure against a known-good control. There was a working control in
the same file the whole time, and four of those five attempts were reasoning about an API instead of reading it.

### Guarding it

`lib/agents/officeScreens.test.ts` (23) measures the layout and what a panel says; `lib/babylon/agents/OfficeScreens.test.ts`
(12) builds the wall on a NullEngine and asserts what survives a stand-down **by name**; `scripts/agent-office-screens-tests.ts`
(30) fences the switch, the absence of a new route, and that the wall stays a guest. `scripts/probes/agent-yard/screens.mts`
(12) checks the real thing in a browser with the switch on and off — including, now, which way the panels face.

Everything the wall makes is named `__agent_screen_*`, which is what the existing leak census already looks for, and
`dispose()` takes the textures with it (`material.dispose(false, true)`) — the same trap that once left 28 nameplate
canvases in the hub scene.


## The git layer, measured on a real repository (owner, 2026-12-29)

No switch: this is a test, not a feature.

Everything the yard believes comes from `takeSurvey`, and it was **the one layer with no behavioural test** — verified
by hand on a scratch repo during the original build, and by live probes against this repository. Neither of those can
reach a conflicted branch, a missing integration lane, a git command that fails, or a clone that has never fetched.

`lib/agents/surveyRun.test.ts` builds a small repository in the OS temp directory whose answers are known in advance:
the integration lane; a rostered agent two commits past it; an agent whose branch genuinely conflicts, including on a
path with a space in it; a live lane branch; and a branch nobody claims. Then it reads the survey off it.

**It is a real rig, not a mock, on purpose.** A mocked `execFile` would only prove the test agrees with itself about
what git prints — which is the very assumption worth checking, and the one CLAUDE.md warns about: *never conclude from
an import what you could have measured from the running rig.* `scripts/agent-yard-survey-rig-tests.ts` holds it that
way, so it cannot quietly become a mock later and still look green.

What it pins that nothing else could:

| | |
| --- | --- |
| conflicts | `conflicted` is true and `conflictFiles` names `shared.txt` **and** `a file with spaces.txt` — the `merge-tree` parse that had only ever been checked by hand |
| nothing landed | an agent with no branch reads as having none, and invents no commit |
| a missing lane | an `against` ref that does not exist becomes **notes**, with all 19 seats still reported |
| not a repository | a directory that is not a repo at all still returns a survey that says why |
| never fetched | no `FETCH_HEAD` means `fetchedMs` stays undefined and a note says so — never a value that reads as fresh |
| both switches | `unclaimed` and `fetchedMs` are absent from the survey unless asked for |

`behind` is asserted as **1**, not 0: the lane gains a commit after the agent branches off it, which is exactly the
case `behind` exists to report — an agent whose work no longer sits on the current lane. (My first expectation said
0; the code was right and the expectation had not accounted for the later lane commit.)

The temp repository is **moved** into a `_trash` folder under the OS temp dir rather than deleted, per the owner's
standing rule, and the test skips with a reason where git is missing rather than failing.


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
| `lib/babylon/agents/agentBody.ts` | The body built and baked, one draw. Rebuilds its desk when the state moves |
| `lib/babylon/agents/agentBody.test.ts` | Reads the baked vertices: the station shows the state it is actually in |
| `lib/babylon/agents/AgentYard.ts` | The yard mounted: bodies, plates, ground, counts |
| `app/owner/agent-yard/*` | The page. 404 to everyone but the owner |
| `app/api/owner/agents/route.ts` | The survey, over HTTP. Behind the same gate |
| `lib/agents/yardAccess.ts` | Who may see the yard, and whether the new interactions exist. Fails closed |
| `lib/agents/yardSort.ts` | The readout's four orders. Pure, stable, roster by default |
| `lib/babylon/agents/agentFocus.ts` | Which body a pick belongs to, and where to stand to see it. Pure |
| `lib/babylon/agents/AgentYard.ts` → `refresh()` | A newer survey onto the bodies already standing, nothing rebuilt |
| `scripts/agents-survey.mts` | The terminal readout |
| `lib/testing/stubCanvas.ts` | The browser's canvas, stood in for under Node. Faithful enough to measure text |
| `scripts/agent-yard-tests.ts` | The headless suite `ci-suite` finds |
| `scripts/agent-yard-interact-tests.ts` | The fences round the new interactions, mostly the OFF case |
| `scripts/probes/agent-yard/interact.mts` | The interactions in a real browser, flag on AND off |
| `scripts/probes/agent-yard/shot.mts` | Screenshots, the cost, and the plate, mat and live-refresh guards |

---

## Two things worth knowing

**A baked colour cannot be re-tinted.** A station carries its state in *baked vertex colours* — the lamp bulb and
the mat. The first version of the mat changed state the way the body does, by re-tinting the mesh's emissive, which
left every mat showing the state the agent used to be in: the yard's clearest signal would have gone stale on exactly
the agents that had just moved, and it would have looked completely fine. `bakeParts` is shared with the garden body
and the story's foes and does not hand back which vertices belong to which part, and it is not this view's to change,
so the desk is **rebuilt** on a state change instead — only for a body that actually moved, and only its desk.
`lib/babylon/agents/agentBody.test.ts` reads the vertex buffers to prove the colour follows the state, and the probe
re-reads them on the real page after standing the whole yard down: no mat anywhere may still be lit.

**A stand-in is only worth what it faithfully reproduces.** Node has no `OffscreenCanvas`, which Babylon reaches for
to draw a nameplate, so the unit tests install one (`lib/testing/stubCanvas.ts`). Its first version returned
`undefined` from every method — including `measureText` — and the moment a plate started measuring its own text to
lay the rest out, five tests failed inside the stub rather than on anything real. The tempting fix was a `?? 0` in
the production code; the right one was a stub that measures. The fix for an unfaithful probe is a better probe, never
a weaker assertion or a line of real code bent to satisfy it. The stub stands in for the browser and never for the
code, and it rasterises nothing: whether a plate **reads** is still measured on real pixels by the probe.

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
