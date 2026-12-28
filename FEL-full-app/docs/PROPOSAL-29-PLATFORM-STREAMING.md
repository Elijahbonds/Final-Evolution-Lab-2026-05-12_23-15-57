# Proposal 29: world streaming and memory on phones; the native or streaming decision

Pass 29 of `docs/PASS-LEDGER.md` (audit Phase 16: "a native or streaming decision if browser limits are hit"). Written
2026-12-23. **A proposal only: no code, budget row, config or build was touched, and nothing was measured for it.**
Every number below is copied from a file in the repo and cites it. Where the repo has no number it says "not measured".

## Summary

There is no evidence yet that the browser's limits have been hit, because the measurements that would show it have not
been taken. Every phone budget in the repo comes from an emulated phone on a software graphics chip, not a real one
(`lib/babylon/config/mobileBudget.json`, its `profile` line), and every real-phone proof of quality pass 8 is still
owed (`docs/QA-GATE-RUNBOOK.md`). What the records do show: the city sits exactly on its own phone row with no room to
spare (76 of 76 draw calls, 56 of 56 active meshes, 88 of 88 MB of textures), but that row is far under the phone
ceiling (600 / 400 / 256 MB), and the city is still mostly untextured placeholder shapes. The world already streams in
64 m pieces. The recommendation is to **stay on the web and optimise**, to **write down now the bars that would mean
"the browser is not enough"**, to **measure against them on two real phones with the pass 8 tools**, and to decide on
native or cloud rendering only if a bar fails after the next streaming steps are built. The owner has already placed
app stores after the web launch (2026-10-20); this proposal does not re-ask that.

## The decisions (pick one each; the first option is the recommendation)

**P1. The platform for now.**
- a. **Web only, optimised; decide again when the measurements in §7 are in (Recommended).**
- b. Start a native wrapper now, beside the web work.
- c. Start a cloud-rendering trial now.

**P2. The bars that mean "browser limits are hit" (§5).**
- a. **Accept the six bars as written, as new numbers the owner can change (Recommended).**
- b. Accept them with a stricter crash bar (any graphics-context loss in the 20-minute walk fails).
- c. No fixed bars; judge by feel on the owner's phone.

**P3. The target phones for the decision.**
- a. **Two: one iPhone and one Android, each 3 to 4 years old (Recommended).** This is the PerfGovernor's stated target ("an iPhone 12, a 2021 mid-range Android", `lib/babylon/core/PerfGovernor.ts`).
- b. The owner's everyday phone only.
- c. Add a low-end Android as a third.

**P4. What gets built next for streaming and memory (§4).**
- a. **Measure first, then build in this order: count context losses, district atlases with seam streets, texture and mesh detail levels, a memory step on the quality ladder, resume after a context loss (Recommended).**
- b. Build all five before measuring.
- c. Only the counting and the measuring; no new streaming work until a bar fails.

**P5. Compressed textures (KTX2) on phones, already waiting on the owner (2026-12-04, item 1).**
- a. **Yes, self-hosted decoder (Recommended there and here).** It is the largest single memory lever on record. It adds a dependency, so it stays the owner's call.
- b. Not yet.

**P6. If a bar fails after the P4 work, which way first?**
- a. **Cut the world to fit the phone (smaller full-detail ring, fewer people, simpler districts on phones) and keep full detail for desktop and TV (Recommended).** This is the owner's rule for art already: "full detail, auto-scaled" (2026-12-04).
- b. A native wrapper.
- c. Cloud rendering for phones.

**P7. The app-store version, when its time comes (after the web launch).**
- a. **A thin wrapper around the same web game, for the store listing, haptics and notifications; not expected to fix speed or memory (Recommended).**
- b. A true native rebuild of the engine side (a very large project; see §6).
- c. No store version.

**P8. The counting of crashes on real players' phones.**
- a. **Count graphics-context losses and unexpected reloads per session in the anonymous stats that already exist, with no user id (Recommended).** Disclosure-only if the privacy text needs a word about it.
- b. Do not count; rely on the owner's phone.

---

## 1. What is decided already (not re-asked)

| Decided | Source |
|---|---|
| Platforms: installable phone web (PWA), app stores **after** the web launch, TV and big screen, desktop web | `docs/OWNER-DECISIONS.md` 2026-10-20 (GOAL GAP) |
| Frame rate: 60 when the phone can hold it, else an even 30 | 2026-10-20 (QUALITY) |
| Load: playable in 8 s, full in 20 s on a mid-range phone | 2026-10-20 (DOCS AUDIT) |
| Input lag at most 100 ms on phones | 2026-10-20 (QUALITY) |
| Loading: play sooner, stream the rest | 2026-10-20 (QUALITY) |
| A phone-profile budget gate; over budget fails unless the owner raises the row | 2026-10-20 (QUALITY, PROJECT) |
| Streaming in 64 m pieces on phones | 2026-11-17 (defaults taken, item 5) |
| Art: full detail, with lighter versions generated for phones | 2026-12-04 |
| Graceful offline play through the PWA | 2026-10-20 (QUALITY, PLATFORM) |
| Anonymous perf stats per mode | 2026-10-20; `docs/PHONE-PERF-CHECK.md` |
| Solve formats "without an additional cost; use what's free" (said of course formats) | 2026-10-20 (EDUCATORS) |
| A proven WebGPU route is its own pass (27) | `docs/PASS-LEDGER.md` |

## 2. The measured state, from the repo's own records

### Where the numbers come from

`lib/babylon/config/mobileBudget.json` is the one table. Its `profile`: 390 × 844 portrait, screen density 3, the
mobile tier, **SwiftShader (a software graphics chip), 4× CPU slow-down**, the worst frame of a run. So these are counts
of work (draw calls, meshes, bodies, texture megabytes, particles), taken on an emulated phone. **They are not frame
rates and they are not from a real phone.** `docs/PHONE-PERF-CHECK.md` says why: "Our test machine draws with a software
GPU, so it cannot tell us a phone's frame rate." The table's `measuredAt` reads 2026-10-14, but its own notes record
later re-measurements of single rows (see §9).

The phone ceiling (`ceiling` in the same file): 600 draw calls, 400 active meshes, 16 skinned bodies, 256 MB of
textures, 1,500 particles. Texture MB is the graphics chip's real texture memory (`textureUnitNote`).

### The worlds

| Row | Draws (measured / budget) | Active meshes | Bodies | Texture MB | Reading |
|---|---|---|---|---|---|
| `city` (Lanternside) | 76 / 76 | 56 / 56 | 1 / 2 | 88 / 88 | **On its row, no headroom.** 13 % of the ceiling's draws, 34 % of its texture memory |
| `venice_hub` | 67 / 67 | 50 / 65 | 1 / 2 | 84 / 88 | On its draw row |
| `coast_zone` | 136 / 164 | 67 / 81 | 5 / 6 | 63 / 76 | Inside |
| `adventure-story` | 81 / 86 | 39 / 52 | 6 / 8 | 36 / 48 | Inside |
| `adventure` | 69 / 83 | 28 / 34 | 1 / 2 | 101 / 122 | Inside |
| `adventure_br` | 86 / 104 | 34 / 41 | 3 / 4 | 169 / 203 | Inside |
| `sanctuary` | 232 / 279 | 154 / 185 | 1 / 2 | 50 / 60 | Inside |

Why the city's row is so tight: world rows were raised "to the measured worst frame with no headroom" by the owner's
own precedent (2026-12-01, 2026-12-02), so a row at 76 of 76 means "exactly what it costs today", not "the phone is
full". Why it is so far under the ceiling: the city is "placeholder massing … painted by vertex colour", adding "no
texture but two small ones" (`lib/adventure/city/cityView.ts`). The plan for a dressed city is much larger: at most
450 draws, 300 active meshes and 200 MB (`docs/WORLD-LOCATIONS-SPEC.md` §5.8, marked there as taken from the Adventure
plan's 75 % of the ceiling). **So the real test of the browser is still ahead: the dressed districts** (passes 10 and
11 built the dressing switched off; `docs/PASS-LEDGER.md` says "no phone sweep at Crossroads" and "phone sweep owed").

### The heaviest modes (the same table)

| Row | Draws | Active meshes | Bodies | Texture MB | Note |
|---|---|---|---|---|---|
| `velocitykart` | 323 / 388 | 66 / 80 | 6 / 8 | **284 / 284** | **Over the 256 MB ceiling; listed in `knownOver`** |
| `brainbrawl` | 308 / 370 | 108 / 130 | 15 / 16 | 149 / 179 | |
| `skateboard` | 264 / 317 | 81 / 98 | 9 / 11 | 212 / 255 | 1 MB under the ceiling at budget |
| `threepoint` | 238 / 264 | 99 / 103 | 8 / 10 | 160 / 173 | |
| `aeroaces` | 134 / 161 | 57 / 69 | 1 / 2 | 231 / 256 | Budget capped at the ceiling |
| `karate_vs` | 135 / 162 | 52 / 63 | 6 / 8 | 219 / 256 | Budget capped at the ceiling |
| `threevthree` | 204 / 208 | 84 / 98 | 8 / 10 | 166 / 174 | |
| `dunk` | 129 / 155 | 76 / 81 | 7 / 9 | 201 / 220 | |

Texture memory is the limit the records keep naming: "texture memory, not draw calls, is the phone's binding limit"
(`docs/WORLD-LOCATIONS-SPEC.md` §5.2, citing `docs/VENICE-HUB-PLAN.md`).

### What is not measured

| Question | State | Source |
|---|---|---|
| Frame rate of any mode or world on a real phone | **Not measured.** Every pass 8 proof reads "owed: a phone" | `docs/QA-GATE-RUNBOOK.md` |
| The owner's phone PERF reports | **Not on record.** Listed as still open | `docs/OWNER-DECISIONS.md` (phase 1 entries: "no PERF report from a phone yet"; "the owner's phone PERF report for each mode … still open") |
| Total memory used by the page on a phone | **Not measured.** iPhones do not report JavaScript memory at all (`heap … n/a`); Android reports it in the PERF box only | `docs/PHONE-PERF-CHECK.md` |
| How often a real phone kills the tab or loses the graphics context | **Not measured.** The game reports a context loss to its diagnostics (`reportDiag('context', …)`), but no count is recorded in the repo | `lib/babylon/core/ModeHarness.ts` |
| Whether a phone gets hot and for how long | **Not measured** on a device. The governor has a heat detector, untested on real phones in the records | `lib/babylon/core/PerfGovernor.ts` (`ThermalWatch`) |
| WebGPU on a phone | **Not measured.** The test machine's WebGPU crashes; "your phone is the first real WebGPU test" | `docs/PHONE-PERF-CHECK.md` |
| The city with the day clock or the weather on | **Not measured on a phone**; the recipe exists | `docs/QA-GATE-RUNBOOK.md` #70 |
| The dressed districts on the phone profile | **Not measured** | `docs/PASS-LEDGER.md` passes 10, 11 |
| The look effects' cost (1.5 ms allowance) | **Not measured**: every `measuredMs` is empty | `lib/qa/modeBudgets.ts` `LOOK_EFFECT_COSTS` |
| The city's interiors as their own row | **No `city_interior` row exists**; the spec planned one. Rooms are quoted at 35 draws / 12 active meshes in the decisions log | `docs/WORLD-LOCATIONS-SPEC.md` §5.8; `docs/OWNER-DECISIONS.md` city-finish entry |

### Known memory notes in the code

- **Old graphics contexts stayed alive.** "OOM-HYGIENE (2026-09-07)": a replay gave each run a new canvas and the old
  context lived on; Chrome keeps at most 16 per page and drops the oldest; "on a memory-starved box the GPU process dies
  first". Fixed by losing the context on dispose (`lib/babylon/core/createEngine.ts`, `loseContextOnDispose: true`).
- **A lost context ends the game.** The page shows an error and offers a reload; there is no in-place recovery
  (`lib/babylon/core/ModeHarness.ts`: "the one failure the player cannot recover from by playing on").
- **The dev server fills the disk** and the machine has a 12 GB free-space floor (`docs/LANES.md` §5). That is a build
  machine limit, not a phone one, but it bounds how much measuring can run at once.

## 3. What in-browser streaming already does

| What | Switch | Where |
|---|---|---|
| The city's near detail follows the player in rings: 3 × 3 pieces full and 5 × 5 simplified on a phone (5 × 5 and 7 × 7 on a desktop), rebuilt once per 64 m walked | `city.streamOn` (1) | `lib/adventure/city/cityView.ts`, `cityUi.ts` |
| Everything far is one mesh, capped at 4,500 triangles; landmarks are one more | always | `cityView.ts`; `lib/adventure/city/cityFarTrim.ts` |
| Hidden faces are left out of the far mesh (no pixel changes) | `city.farTrim` (1) | `cityFarTrim.ts` |
| Venice is hidden past 360 m from its park and shown again inside 320 m | `city.streamOn` | `lib/babylon/modes/CityMode.ts` (`VENICE_HIDE_M`, `VENICE_SHOW_M`) |
| From the city, Venice is hidden piece by piece, and repeated shapes are drawn as one mesh | `city.veniceCull` (1), `city.veniceBatch` | `lib/adventure/city/cityVeniceCull.ts` |
| The Coast streams its zone in rings, with sliced loading | `coast.streamOn`, `coast.streamFull`, `coast.streamLod`, `coast.streamKeep`, `coast.streamSliced` | `lib/babylon/modes/CoastZoneMode.ts` |
| Interiors are separate small scenes behind doors | room switches per district | `docs/WORLD-LOCATIONS-SPEC.md` §5.3 |
| Party friends are one mesh inside the people caps | `city.presence` (0) | `lib/adventure/city/cityPresence.ts` |
| Phones load phone-size body files | built in | `docs/QA-GATE-RUNBOOK.md` #54 |
| The quality ladder: resolution 1 → 0.6, shadows less often, fewer particles, a still crowd; a 60 or 30 cap with even pacing; a heat detector | built in | `lib/babylon/core/PerfGovernor.ts` (`LEVELS`, `FramePacer`, `ThermalWatch`) |
| Staged loading of scenery after first play | `venue.deferScenery` (1) | owner 2026-11-18 |
| Compressed textures for phone bodies | `art.phoneKtx2` (0) | `lib/feel-panel/knobs.ts` |

**What it does not do yet:**

- **The ladder has no memory step.** Its levers are resolution, shadows, particles and crowd; none frees texture memory
  (`PerfGovernor.ts` `LEVELS`).
- **Nothing counts memory at run time against a cap.** The row is checked on the rig, not on the player's phone.
- **Districts do not yet have their own texture sets.** The spec's rule (one shared atlas set per district, at most
  64 MB, with seam streets between) is a plan with an `assumption:` mark (`docs/WORLD-LOCATIONS-SPEC.md` §5.2).
- **Arena streaming** (plan item #55) "has no code in this pass" (`docs/QA-GATE-RUNBOOK.md`).
- **No recovery from a lost context** (§2).
- **Open flight across continents** would need a moving origin past about 4 km; not needed at the city's 1.3 km
  (`docs/WORLD-LOCATIONS-SPEC.md` §5.2).

## 4. The next steps for streaming and memory (P4)

In the recommended order. Each is behind a switch, off until measured, as every pass in the ledger is.

1. **Count what is not counted (P8).** Context losses and unexpected reloads per session, by device class, in the
   anonymous stats that exist (`lib/babylon/core/perfStats.ts`, named in `docs/PHONE-PERF-CHECK.md`). Without this there
   is no crash number to hold against any bar.
2. **District streaming with real textures.** One atlas set per district (the spec's 64 MB is an assumption to
   measure), seam streets that use shared materials only, load ahead and drop with a margin, so two districts' full
   textures are never held at once. Add the per-district guard the spec describes.
3. **Texture and mesh detail levels.** Compressed textures on phones (P5, the owner's call: a decoder is a
   dependency). Automatic lighter meshes (the owner's 2026-12-04 item 2, `meshoptimizer`, also waiting). The repo's own
   measured reason: "a console-grade hero is ~270 MB of uncompressed textures … six players on the court do not fit the
   3v3 phone row's 174 MB without it" (`docs/OWNER-DECISIONS.md` 2026-12-04).
4. **A memory step on the quality ladder.** When the page's own texture count nears a cap, drop texture size for far
   things and free what is out of the rings, before the phone does it for us. `assumption:` the cap would start at the
   row's budget; the right number comes from step 1's data.
5. **Resume after a lost context.** Save the player's place before the error, and on reload put them back where they
   stood. A true in-place restore is harder and not proposed first.
6. **Arena streaming** (#55): court and player first, the rest in the background, as first-dunk already does.

## 5. The bars that would mean "browser limits are hit" (P2)

`assumption:` every number here is a proposal. A bar counts as failed only **after** the §4 steps that apply have been
built and measured, on both target phones (P3), in an installed build, battery saver off.

| # | Bar | Failed when | Measured with |
|---|---|---|---|
| 1 | Frame rate | A shipped world or mode cannot hold `PASS-30` (at least 28.5 fps, 95th-percentile frame at most 45 ms, no stall over 1 s) even at the ladder's lowest level | `scripts/qa/phone-report.mts` (`lib/qa/frameGate.ts`) |
| 2 | Texture memory | A world needs more than the 256 MB ceiling on a phone after compressed textures and detail levels | the PERF box's texture line; `scripts/qa/budget-table.mts`; `scripts/probes/_perf-sweep.mts` |
| 3 | Crashes | More than 1 session in 100 loses its graphics context or reloads unexpectedly; or any loss in the 20-minute walk of §7 on both phones | the new counter (P8); the walk |
| 4 | Loading | First play over 8 s or full load over 20 s after streaming is in | the PERF report's `READY` line |
| 5 | Heat | The governor's heat detector trips within 10 minutes in the city on both phones | the PERF box's level line; the owner's note "did it get warm" |
| 6 | Input lag | Press-to-motion over 100 ms on a phone at a steady frame rate | a real phone; no shared press-to-motion tool was found in `scripts/qa` (owed) |

One more kind of limit is not about speed: **a thing the phone's browser does not offer at all.** The repo records one
already: iOS Safari has no vibration call, so the big-play buzz falls back to a flash (`docs/OWNER-DECISIONS.md`
2026-12-03, cam-impact). Each such gap should be listed as found; a list of them is the honest case for a store app.

## 6. The options

**General statements about native wrappers and cloud rendering below are `assumption:` and unverified. Nothing was
looked up or priced for this document.**

### A. Stay on the web and optimise (recommended)

- **What it is:** §4, then the measurements.
- **For:** it is what the owner chose (web first, stores after). One build for phone, desktop and TV. No store review,
  no store fee, no install. Works with the offline PWA decision. No new running cost.
- **Against:** the phone's browser decides how much memory a tab may use and can kill it without warning; there is no
  reliable way to ask how much is left (iPhones report nothing, §2). Some device features are missing on some phones.
- **Cost:** agent and owner time only.

### B. A native wrapper

A store app that is a thin shell around the same web game, running in the phone's built-in web view.

- **What it may fix:** a store listing; an icon without the install step; features the shell can bridge (haptics,
  notifications, screen-on, orientation); a fixed, known web view version to test against.
- **What it does not fix:** it runs the same code on the same graphics chip through the same kind of web view, so frame
  rate, shader compile stalls and texture memory should be expected to be about the same. `assumption:` whether a web
  view gets more or less memory than the browser tab differs by phone and system version and **must be measured, not
  assumed**; it could be worse.
- **What it adds:** two store accounts, store review, an age rating for a game with minors and social features, store
  rules about selling digital goods (which may affect how FEL Pro, cosmetics and the season pass are sold: check the
  stores' current rules before deciding), a build per store, and updates that wait on review. Each of those is an
  owner account or a legal matter.
- **Check at:** the two stores' developer programme pages for fees and payment rules.

A **true native rebuild** (the engine's native runtime, or another engine) is a different thing: every mode
(`lib/babylon/config/mobileBudget.json` has a row for each), the rig, the physics and the feel numbers the owner has signed off would have to be ported or re-proven. It is
the only option here that could change the memory and speed ceiling in kind, and it is the largest project on this
page. Not recommended unless bars 1 to 3 fail after everything in §4.

### C. Pixel streaming (cloud rendering)

The game runs on a server with a graphics card; the phone shows a video of it and sends its touches back.

- **What it fixes:** the phone's memory and graphics limits stop mattering; a weak phone shows desktop-grade pictures.
- **Trade-offs, in general terms:**
  - **Cost grows with players, not with accounts.** Each person playing at the same moment needs a share of a
    graphics server for as long as they play. `assumption:` commonly priced by the graphics-server hour, in the range of
    tens of US cents to over a dollar per player-hour depending on quality and how many share a card. **Unverified;
    check a cloud provider's graphics-instance pricing and a managed streaming service's pricing page.** The app has no
    ads and a free tier, so this cost has no matching income per hour played.
  - **Lag.** Every press travels to the server and the picture travels back. The owner's budget is 100 ms press to
    motion; streaming adds the network's round trip and video encode and decode on top of the game's own time. On mobile
    data it may not fit, and it changes with the player's signal. The shot meter and the timing windows the owner has
    felt and signed off would feel different.
  - **No offline play**, against the offline PWA decision.
  - **A new service and likely a new vendor**; players' input and video pass through it (a privacy-text change).
  - **Server capacity planning**: a queue when servers are full.
- **Fits best as:** an optional "high quality" door for a showcase, not the way to play. Not recommended now.

### How they compare

| | Web, optimised | Wrapper | Cloud rendering |
|---|---|---|---|
| Raises the phone's memory or speed ceiling | No; uses it better | Not expected to (measure) | Yes |
| Running cost | None new | Store fees (check) | Per player-hour (check) |
| Input lag | As today | As today | Higher, varies with network |
| Offline | Yes (PWA) | Yes | No |
| New accounts, vendors, legal | None | Stores, ratings, payment rules | Vendor, privacy text |
| Size of the work | Passes of the usual size | Small to medium, plus store process | Large, plus operations |

## 7. The measurement plan that should decide it

Uses the pass 8 tools as they are (`docs/QA-GATE-RUNBOOK.md`). Results go to `~/Claude/outbox/qa-gate/`, outside the
repo. **Needs the owner's two phones; no agent can do the phone half.**

| Step | What | Tool | Output |
|---|---|---|---|
| 0 | Turn the readout on for the owner | `docs/PERF-TAB-OWNER-STEPS.md` | the PERF tab |
| 1 | **Baseline, as shipped.** One minute each: 1v1, 3v3, Dunk, the city at the Commons, Venice, the Coast, the story | `docs/PHONE-PERF-CHECK.md`; `scripts/qa/phone-report.mts reports.txt --device "<phone>"` | `PASS-60` / `PASS-30` / fail per row, per phone |
| 2 | **The city's switched-off hooks**: clock at four day parts, storm, both at night | runbook #70; `scripts/qa/city-hooks-probe.sh` for the rig half | reports against the `city` row |
| 3 | **The dressed districts** (passes 10 and 11's switches on), one stop per district | `scripts/probes/_perf-sweep.mts` on the rig; then the PERF tab on the phones | draws, meshes, texture MB per district; frame rate on phones |
| 4 | **The 20-minute walk.** City → a door → a game → back, ten times, then a lap of every district. Note any black screen, reload or error card, and whether the phone got warm | the PERF box left open; a screen recording | context losses (bar 3), heat (bar 5), texture MB over time |
| 5 | **Loading.** Each world opened fresh | the PERF report's `READY` line | bar 4 |
| 6 | **The budget table** for every world and mode | `scripts/qa/budget-table.mts --scope registered` | the limits each report is held to |
| 7 | **Phone files** load on phones | `scripts/qa/network-check.mts` | pass or fail |
| 8 | **Field data**, once P8's counter is in: two weeks of anonymous counts by device class | `game_diag` | sessions with a context loss, per 100 |
| 9 | Repeat 1, 3, 4 after each §4 step lands | the same | before and after |

**The decision rule (proposed):**

- All six bars pass on both phones with the dressed city: **stay web-only.** Revisit when continents and planets
  (Chapter 3 onward) are built, since open flight is the next real jump in world size.
- A bar fails, and the §4 step that targets it is not built yet: **build that step, measure again.**
- Bars 1, 2 or 3 still fail after §4: **P6**, the phone cut first. Only if the cut is unacceptable to the owner's eye
  does a native rebuild or cloud rendering come back as a decision, with real numbers attached.
- Only "missing device features" are the problem: **that is the case for the thin wrapper (P7a)**, on the timetable
  the owner already set (after the web launch).

Also wait for pass 27 (a proven WebGPU route) before a final call: WebGPU may move bars 1 and 5, and its phone result
is not known (`docs/PHONE-PERF-CHECK.md`).

## 8. What is the owner's, whatever is picked

The two phones and the checks on them; turning the PERF tab on in production (two server settings and a deploy); the
KTX2 and `meshoptimizer` dependencies; raising any budget row; any store account, fee or filing; any cloud-rendering
vendor or spend; any privacy sentence for a new counter; the look of any phone cut (the owner's eye is the judge).

## 9. Notes on the records used

- `lib/babylon/config/mobileBudget.json` `measuredAt` says 2026-10-14, but its `profile` note and
  `docs/OWNER-DECISIONS.md` record rows re-measured through December (adventure-story on 2026-12-01, venice_hub on
  2026-12-02, threepoint and the body counts on 2026-12-03). Read each row's date from the notes, not from the header.
- `docs/VENICE-HUB-PLAN.md` §3 says "one court with its bodies already takes 214 MB of the 256 MB ceiling" for 1v1.
  The table's `onevone` row reads 130 MB measured today (budget 156). The plan's figure is older and in a different
  unit (the table now counts the graphics chip's real texture memory, `textureUnit: "gpu"`). The plan's conclusion
  (texture memory binds first) still stands on the rows in §2; its 214 figure should not be quoted.
- `docs/WORLD-LOCATIONS-SPEC.md` §5.8 budgets the city at up to 450 draws / 300 meshes / 200 MB; the `city` row that
  was actually added is 76 / 56 / 88, because the city that exists is placeholder shapes. The two numbers answer
  different questions: what a dressed city was planned to be allowed, and what today's city costs.
- `docs/QUALITY-PLAN-ITEMS.md` #54 says phones get the 3.03 MB desktop kit; `docs/QA-GATE-RUNBOOK.md` #54 found phones
  already load the phone body files and calls that line out of date.
