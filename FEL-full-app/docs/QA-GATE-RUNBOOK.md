# QA gate runbook (quality pass 8, plan Phase 10)

Built 2026-12-22 for items #53–#58 and #70 of `docs/QUALITY-PLAN-ITEMS.md`. One command per proof, what a pass looks like,
and where the result goes.

**Nothing below has been proven.** The session that built this had no phone, no browser, no server and no local model. It
built the tools and their unit tests. Every proof in the table is still owed, and each needs a screen.

| Item | Proof the plan asks for | State |
|---|---|---|
| #53 | frame-time captures on a 3–4-year-old phone | tool built; **owed: a phone** |
| #54 | a phone's network log loads the phone file, a desktop's the full file | tool built; **owed: a browser run** |
| #55 | look effects inside 1.5 ms, texture memory inside each mode's limit, fast first play | table and registry built; late dressing built for one pilot (Free Run) behind `perf.lateDressing`, ships 0; **owed: the measurements** |
| #56 | captures at 1280x800 and 390x844, compared with the last approved frames | tool built; **owed: the first capture and a person's approval** |
| #57 | the local model flags frames, a person confirms the flags | tool built; **owed: a run on the Mac Mini and the person** |
| #58 | the after frame picked blind for every phase | tool built; **owed: a picker and the frames** |
| #70 | city clock and weather proven on real phones | recipe written, rig script built; **owed: a phone** |

| Phase 16 | a WebGPU route, proven (quality pass 27, added 2026-12-23) | route, recorder and tool built; **owed: a machine with a GPU** (see "WebGPU proof") |
| #36 | a measured capture of a full session reports the loudness values (plan Phase 6, added 2026-12-28) | recorder and tool built; **owed: a browser with sound, and a person playing** (see "Loudness") |

## Before you start

- **A server you start yourself.** No script here starts one or reads an env file. The browser scripts take `--base <url>`.
  The default route is `/dev/mode/{mode}?agent=1&perf=off`, which exists only under `next dev`. Use a throwaway database
  (`docs/LANES.md`): the lane's local env points at production.
- **Scripts run as** `node --import tsx scripts/qa/<name>.mts`.
- **Results go outside the repo:** `~/Claude/outbox/qa-gate/` (set `QA_GATE_OUT` to move it). Nothing is overwritten.
- **Scope:** every registered mode except `dunk` and `dunkduel` (the plan leaves the Venice dunk modes out).
  `lib/qa/qaModes.ts` reads the list from the registry.
- **Exit codes, all scripts:** 0 pass · 1 fail · 2 a person must look, or it could not be judged · 3 it could not start.

## #53 Frame rate on a phone: 60 target, 30 floor

Every mode is already on the quality ladder: `ModeHarness` mounts `perfGuard` once for whatever mode it runs, and no mode
builds its own engine (`lib/qa/ladderGate.test.ts` holds both).

**Proof (a real phone, 3–4 years old, battery saver off).** For each non-dunk mode, follow `docs/PHONE-PERF-CHECK.md`: open
`/play/<mode>?playtest=1`, open the **PERF** tab, play one minute, tap **Copy report**. Paste all the reports into one file.

```
node --import tsx scripts/qa/phone-report.mts reports.txt --device "iPhone 12, iOS 18.2"
```

**Pass:** every report reads `PASS-60` or `PASS-30`. `PASS-60` = at least 57 fps with p95 frame time at most 22.5 ms.
`PASS-30` = at least 28.5 fps with p95 at most 45 ms. Any stall over 1 s or frame of 250 ms or more fails.
**Results:** `~/Claude/outbox/qa-gate/phone/<date>/phone-report-<time>.json`.

`assumption:` the 5 % slack on 60 and 30, the 250 ms freeze line and the 150-frame minimum are the agent's (in
`lib/qa/frameGate.ts`). The 1.35 late factor is the governor's own.

**A finding, behind a switch.** Under a load that sits on the edge of a level, the wait before quality steps back up backs
off to 2 minutes and then falls back to 20 seconds, so the ladder keeps moving (waits measured in the test: 22, 123, 32,
113, 33, 114 s). `perf.ladderHoldBackoff` (off) holds the 2 minutes until the phone has been calm for 2 minutes (22, 123,
113, 114, 113, 112 s). To judge it: play a heavy mode for 10 minutes with it off, then on, and compare how often the
PERF box's `L` number changes.

## #54 Phone-size character files

**What the tree says today.** A phone already loads phone files for the player's body: the scan, the coach and both kit
bodies (3.07 / 3.23 MB full, 2.24 / 2.25 MB phone) are swapped on the mobile tier by `heroBody.bodyUrlForTier`. The plan's
"phones get the 3.03 MB desktop kit" is out of date for those. `fel-hero.mobile.glb` is served by nothing, and neither is
`fel-hero.glb` in play: a request for it becomes the player's scan or kit body. `perf.heroPhoneFile` (off) teaches the
rule the forge hero's phone file, for any caller that asks for that file directly; no game path does today.

**Proof.**

```
node --import tsx scripts/qa/network-check.mts --base http://127.0.0.1:3000 --mode onevone
```

**Pass:** the phone line lists a phone file (`fel-kit-male.mobile.glb` for a guest) and no full body file; the desktop line
lists the full file and no phone file. `2` means the page fetched no body file at all, which proves nothing.
**Results:** `~/Claude/outbox/qa-gate/network/<date>/`.

The phone file is the same body as the full one: `lib/babylon/core/heroPhoneFile.test.ts` reads both GLBs (37 nodes, 13
skins on the same 22 joints, the same rest pose, meshes, morph targets and materials; no Draco in either).

## #55 Load and memory budgets

```
node --import tsx scripts/qa/budget-table.mts            # add --scope registered for the places (city, sanctuary, …)
```

Prints one row per mode: its limits from `lib/babylon/config/mobileBudget.json` (draw calls, active meshes, skinned
bodies, texture MB, particles) beside the bars every mode shares (60 / 30 fps, 1.5 ms of look effects, first play in 8 s).
`lib/qa/modeBudgets.test.ts` now **fails** when an enabled non-dunk mode has no row (before, a missing row was only printed).

- **Texture memory and draws on a phone:** the same `phone-report.mts` run as #53 checks each report against its row.
- **Re-measure a mode on the rig:** `scripts/probes/_perf-sweep.mts` (its header has the command; `CHECK=1` compares, `WRITE_TABLE=1` writes).
- **First play:** the PERF report's `first play … after the page opened` line, against 8 s (the owner's budget, 2026-10-20). Open the link fresh.
- **Look-effect cost (1.5 ms).** `LOOK_EFFECT_COSTS` in `lib/qa/modeBudgets.ts` lists the plan's six look items (#25–#30).
  Every `measuredMs` is empty, so the registry answers `unproven`, never `pass`. To fill a row: on a phone, in one mode,
  copy a PERF report with the effect's switch off and one with it on (same spot, one minute each); the cost is the rise in
  `cpu per frame p50` plus any rise in `frame p50` past the frame target. Write the number, the phone and the date in the row.
  `assumption:` the split of 1.5 ms across the six items (0.2 / 0.4 / 0.2 / 0.3 / 0.2 / 0.2) is the agent's; the plan gives only the total.
- **Arena streaming:** built as late dressing (option A below) for one pilot mode, Free Run, behind `perf.lateDressing`
  (ships 0). See "Late dressing: built for one pilot" below. No other mode streams anything new.

### Arena streaming: a design note, not code (quality pass 30, 2026-12-28)

**Why it is a note.** The plan's whole text is one clause: "stream arenas so first play starts fast". It does not say which
arenas, what may arrive late, or how fast is fast enough beyond the 8 s bar above. No per-mode first-play number was to hand
either: every `first play` figure is owed from a phone (#53's report prints it). Building a loader on a guess would move
tuned load order with nothing to check it against, so nothing was built and no switch was added.

**What the tree already does.** The harness waits for a mode's whole `load()` before READY. Inside it most venues are built
or fetched in full (the court, the props, the far scenery). Some parts already arrive after READY: the stands
(`mountModeCrowd` is not awaited), the recorded sound banks, the booth's voice bank. The city streams its districts by
distance. Every game sends its time to READY and to first play (`lib/babylon/core/perfStats.ts`).

**Measure first (one evening, a phone).** For each non-dunk mode, open the link fresh and copy the PERF report. The line
`READY … after the mode started · … after the page opened · first play …` gives the three times. A mode already inside 8 s on
the 3-4-year-old phone needs no streaming. List the ones that are over, slowest first, and beside each the largest files its
load fetches (`scripts/qa/network-check.mts` prints the body files; the browser's network tab has the rest).

**Three ways to build it, smallest first.**

| | What streams | What the player sees | Cost and risk |
|---|---|---|---|
| A. Late dressing | Each slow mode marks the parts play does not touch (far scenery, props outside the lines, the second texture set) and loads them after READY, a few per frame | Play starts on the court alone; the surroundings fill in over the first seconds | Small: one helper plus a few lines a mode. A piece popping in during the first rally is the risk; a fade hides most of it |
| B. Small pictures first | Every arena loads its phone-size textures first and swaps in the full ones after READY (the body files already have this split) | The arena is whole at once, soft for a moment, then sharp | Medium: needs a small copy of each arena picture (new files, so an owner decision on the build step) and holds both in memory during the swap |
| C. Warm the next arena | While the player is on a menu or an end card, fetch the files of the mode they are most likely to open next | No change in the game; the next game opens faster | Small code, but it spends a phone's data and memory on a guess, and does nothing for the first game of a visit |

**Recommended:** measure, then A for the modes that are over the bar, behind one switch in the group "Performance · QA gate"
that ships 0, with the test being the same PERF report before and after. B only if A is not enough. C is a separate question
(it is about the second game, not first play).

**Owed from the owner before any of it:** which reading of "stream arenas" is meant (A, B or C), and whether a piece of the
arena arriving after play starts is acceptable at all. **Answered 2026-12-28: A, late dressing.** "The playable arena first,
scenery and props just after. Measure first, switch off."

### Late dressing: built for one pilot (quality pass 30, 2026-12-28)

**Nothing here was measured on a phone or seen on a screen.** Built and tested headless. The switch ships 0.

**What was built.**

- `lib/babylon/core/lateDressing.ts`: the switch (`perf.lateDressing`, group "Performance · QA gate", ships **0**), a queue
  that runs a mode's dressing steps a few milliseconds a frame (order fixed, cancel, a done promise, a clock the tests
  own), a driver that ticks it from the scene's frames and cancels it when the scene goes, and a timing record.
- **The pilot is Free Run (`freerun`), and only Free Run.** Its dressing is the props and the yard deck beside the course
  (`lib/babylon/visual/freeRunDressing.ts`: AC units, signs, pipes, containers, columns). It was picked because it is the
  one dressing in the tree that is already a single call whose handle play never reads (its handle is `dispose` and two
  counts), it stands outside the slab on a deck 5 m below it, it has no collider, no light and nothing the camera frames
  on, and the mode already rebuilds it after READY whenever a track is picked, so "dressing made after READY" is a path the
  mode has always had.
- With the switch on, the course (every piece, collider, gate and merged ground) is built in the load exactly as before.
  The dressing is queued. Its first slice runs on the first frame after the mode has left `loading` (so never inside the
  load or the phone's shader pre-warm). One prop a step, switched off as it is made; then **one last step** makes the signs
  and bulbs, lays the yard, merges each material's pieces and shows the lot.
- With the switch 0 the mode makes the same one call it always made (`mountFreeRunDressing`), now timed.

**It pops.** The whole dressing appears on one frame, a moment after READY. There is no fade: a fade would turn opaque
meshes into blended ones for its length, and nobody has seen whether the pop is noticed at all. On Free Run the first
thing after READY is the track pick card, so the pop is expected to land while the card is up. That is a guess.

**What the tests hold (`lib/babylon/core/lateDressing.test.ts`, `lib/babylon/visual/freeRunDressing.late.test.ts`).** Once
whole, the late build is the one-call build mesh for mesh on all four tracks and both tiers: names, vertex and index counts,
positions, world matrices, flags (pickable, receives shadows, frozen), materials and their colours, and the same meshes
joined the scene under the same names (the light rig sorts shadow casters by the name a mesh has when it joins). Nothing of
it is drawn before the last step. Stopped half way (a track changed, the mode left, the scene disposed) the rest is
dropped and no mesh, material or frame observer is left. The one-call build is pinned by sums taken after a one-off compare
with the file as it stood before it was cut into steps (every vertex equal).

**How to measure, on a phone (the proof owed).** Free Run, the same phone, the same track, a fresh page each time:

1. Switch 0. Open the mode, copy the PERF report. Note `READY … after the mode started` and `first play`. Three times.
2. Switch 1 (Feel panel, "Performance · QA gate"), reload. The same three reads.
3. The saving is the fall in `READY … after the mode started`. The most it can be is the dressing's own build time.
   That time is printed on the console as `[FEL-LOAD] freerun dressing … ms inside the load` (switch 0) or `… after READY,
   over N frames (longest frame … ms, longest step … ms)` (switch 1), and kept on `window.__felDressing`; the load's own
   marks are on `window.__felLoadMarks` (`ready` is the READY card). `dressingSummary` in `lateDressing.ts` turns the two
   lists into: time to playable, dressing READY waited for, dressing moved behind it, when the last piece was in. A phone's
   console needs a cable (Safari Web Inspector, or chrome://inspect).
4. **If `dressing … inside the load` reads a few milliseconds, the switch saves nothing worth a pop and should stay 0.**
   That is the likeliest answer: this dressing is boxes made in code, not downloads.

**What the owner must look at, Free Run, switch 1, each of the four tracks, a phone and a desktop:**

- The moment after READY: do the props and the yard deck visibly snap in, and is it before or after the pick card is up?
- Pick another track on the pick card: the old props go at once and the new ones arrive a moment later (with the switch 0
  they swap on the same frame). Is the gap ugly?
- The frame they land on: is there a hitch (the last step is one unsliced piece of work; `longest step` in the console
  line is its length)? A first-time shader compile for the sign material may add to it on a phone: the phone's shader
  pre-warm runs before READY and cannot warm a material that does not exist yet.
- The props once in: the same brightness and the same shadows as with the switch 0.
- Desktop, high tier only: reflections. See below.

**Known differences with the switch on, none seen, all to be checked:**

- **High tier reflections.** The harness takes one reflection capture of the venue as the load ends
  (`LightRig.captureVenue`). Late dressing is not in it. Glossy surfaces will not reflect the yard props.
- **The phone's shadow cache.** A build inside the load is in the first bake: no re-bake. The late build is expected to cost
  one or two re-bakes when it lands (it lands in one frame so it joins the cache together). Not measured. A queue that is
  still half made after 1 s finishes in one frame, so its loose pieces never sit long enough to join the cache one by one
  (`LATE_DRESSING_MAX_SPREAD_MS`, held under the cache's 2 s by a test).
- **`look.phoneShadowFit` above 0 on a phone (it ships 0).** The rig then judges a late mesh by its real size a frame after
  it joins, and leaves out of the shadow map anything wider than 25 m, which is most of this dressing. A build inside the
  load is judged while still empty and stays in. A track picked on the pick card already takes the late route today.
- **The material pass.** The harness lifts every material's glow to 6 % of its colour once, as the load ends. The late
  build gives its own meshes the same pass as they land (`liftBlackMaterialsOf`), for the load's dressing only. A finding,
  not changed: a track picked on the pick card has never had that pass, with the switch on or off, so its dark props are
  slightly darker than the first track's.

**Still unmeasured:** every mode's READY and first play on a phone; the dressing's build time on any device; the pop; the
hitch on the landing frame; the re-bake count; the 3 ms budget and the 1 s limit (both guesses).

**Next modes, and what blocks each (read from the call sites, not measured).** The queue is one wrap; the work is proving
that nothing play reads is inside the wrap.

| Mode | Dressing call | What blocks a one-line wrap |
|---|---|---|
| Sprint | `buildSprintDressing` | Play reads its handle: the finish clock (`setClock`) and the starter's gun (`fireGun`, at GO). The clock and gun must be split from the rest and built in the load |
| 3-Point | `mountShootoutDressing` | Its handle is the scoreboard and the lit racks, updated every frame; the racks light the play. Over its phone row already, so any new re-bake needs measuring first |
| Dunk Duel | `mountDuelDressing` | The score tower and the judges' table show the score. A dunk mode: tuned, not a place to pilot |
| Dance | `mountDanceStage` | The stage is driven by the beat every frame (`update`, `setTrack`) and is most of what the player looks at |
| Skate (Warehouse) | `mountWarehouseDressing` | Lamps, shafts and haze: lights that change how the play reads may not arrive late |
| Big Air | `mountBigAirEvent` | The judges' cards and the fireworks are fired by play; the kicker's layout comes from the same call |
| Tennis, Volleyball | `mountNetCourtFx`, `buildBeach` | The beach is the ground to the horizon and the sea; the court's lines and cage are in the same builders. Needs a split first |
| 1v1, 3v3 | `mountStreetball` (`court/mount/hoopsCourt.ts`) | Shared by four hoops modes, tuned and budgeted to the draw; the fences and benches sit beside the lines. Measure READY first: these are the slowest loads on record |
| Every venue mode | `mountVenue` (`core/NexusVenue.ts`) | The venue is the floor, the lines and the far scenery in one call. The far scenery is the real prize and the hardest split |

Already late today, so nothing to gain: the venue props (`mountVenueProps` is not awaited in Kart, Surf, Skate, Snowboard,
Big Air, Aero and the arenas), the stands (`mountModeCrowd`), the recorded sound banks.

## #56 Screenshot regression

```
node --import tsx scripts/qa/capture-shots.mts --base http://127.0.0.1:3000 --label "after pass 7"
node --import tsx scripts/qa/diff-shots.mts --current ~/Claude/outbox/qa-gate/shots/<date>
```

The capture opens every non-dunk mode at 1280x800 and 390x844 (touch), starts play, waits 120 frames, and shoots angle 0
(the mode's own camera: the fixed shot) and the camera turned 90, 180 and 270 degrees round what it looks at (the
rotating shots). The diff blurs each pair, counts the pixels that still differ, and writes `diff/report.md` and a
red-on-grey picture of each changed frame.

**The first time** there is no approved set and the diff exits 2. A person looks at the frames, then:

```
node --import tsx scripts/qa/diff-shots.mts approve --current ~/Claude/outbox/qa-gate/shots/<date> --by "<your name>"
```

**Pass:** `PASS`: every approved frame was retaken and under 2 % of it changed. `FAIL` names the frames. `REVIEW` = new
frames with no approved twin. **Results:** `~/Claude/outbox/qa-gate/shots/<date>[-tag]/` and `shots/approved/`.

`assumption:` blur 2 px, a pixel changed past 12 of 255, a frame fails past 2 %; the four angles; device scale 1. None was
tuned on a real capture. **First job on the Mac Mini:** capture the same build twice (`--tag a`, `--tag b`), approve `a`,
diff `b`. If an unchanged game fails, raise `--settle` or the thresholds until it passes, and write the numbers here.

**Known limits, untested against a live page:** the camera turn needs the agent bridge (`?agent=1`, dev or loopback only)
and reaches the scene through it; a mode whose camera cannot be turned is recorded `no-rotate` and fails the run unless
`--fixed-only`. The page's random numbers are seeded; its clock is not, so a mode with free-running animation will differ
a little between runs (the blur is there for that).

## #57 Local visual review (gemma4:12b)

On the Mac Mini, with Ollama running and the model pulled:

```
node --import tsx scripts/qa/vision-review.mts --frames ~/Claude/outbox/qa-gate/shots/<date>
```

Each frame is checked against bar A (one clear light direction, #25), B (cohesive sky and distance, #27), C (floor and
court materials, #28) and `ground` (contact shadows, #26). It writes `vision-review.md` and `.json` in the frames' folder:
the flagged frames first, each with an empty `human:` line. **The model's pass clears nothing.** The proof is a person
writing "agree" or "disagree" on every flag.

It refuses any endpoint that is not this machine (`localhost`, `127.0.0.1`, `::1`). Nothing in the app or its tests calls it.
`assumption:` the plan's own prompt wording was not in the transcription; the prompts are each item's proof sentence.

## #58 Blind A/B against the references

```
node --import tsx scripts/qa/blind-ab.mts make --before <captureDir> --after <captureDir> --phase "Phase 5" --refs <dir> --only onevone
node --import tsx scripts/qa/blind-ab.mts score --key <out>/key.json --picks picks-<sheet>.json
```

`make` pairs the frames the two captures share, shuffles order and sides from a recorded seed, copies them to neutral
names (re-encoded, so no label travels in the file) and writes `sheet/index.html` and `key.json`. Give the picker the
`sheet` folder only. They pick left, right or no difference and save `picks-….json`. `score` reads both.

**Pass:** the after frame was picked for **every** pair of the phase. "No difference" and a skipped pair count against.
Use `--only` to leave out shots the phase did not change, or they will read "no difference" and fail it.
The sheet makes no outside request (its policy line forbids it) and shows the key's hash, so a key edited later does not score.
**Results:** `~/Claude/outbox/qa-gate/blind-ab/<sheet id>/`. `--refs <dir>`: reference stills, shown beside the pairs
(`<dir>/<mode>/*.png` only beside that mode's). No reference stills are in the repo; bring the plan's.

## #70 Lanternside's switched-off hooks on a phone

`city.lifeTime` (the day clock and the regulars' routines) and `city.weather` stay **0**. This pass changed neither.

**Phone recipe** (a local or preview build; your account on `FEEL_PANEL_USERS`, see "Turning it on" in `docs/FEEL-PANEL.md`):

1. Open `/play/city?playtest=1`. Open **PERF**. Walk to the Commons Courts and stand there. Play one minute. **Copy report.** This is the control: both switches off.
2. **FEEL** tab → `city.lifeTime` to 1 → reload. Repeat the minute and the report at `?daypart=morning`, `midday`, `evening` and `night` (add it to the URL; it previews that part of the day).
3. `city.lifeTime` back to 0, `city.weather` to 3 (storm) → reload → one minute → report.
4. Both on, `?daypart=night` → one minute → report. Then set both back to 0.
5. Record: the phone's model and OS, whether it got warm, and one screen recording of night with rain (the owner's note: night reads dark on a phone).

```
node --import tsx scripts/qa/phone-report.mts city-reports.txt --device "<phone>" --label "city hooks"
```

**Pass, per report:** the #53 bar (`PASS-60` or `PASS-30`) and the `city` row of the budget table (draw calls 76, active
meshes 56, texture memory 88 MB, first play 8 s). `assumption:` and the frame cap in each hook's report is the control's
(a hook that drops the phone from 60 to 30 is a finding to report, not a pass). The go/no-go stays the owner's.

**Rig half (no phone; draws and meshes only, never a frame rate):**

```
scripts/qa/city-hooks-probe.sh ~/Claude/outbox/qa-gate/city-hooks/<date>
```

Runs the city's own turning rig with both hooks off, the clock on at each day part, the storm, and both at night, each
checked against the `city` row. It builds a static page with esbuild and serves that; it does not start the app.


## WebGPU proof (quality pass 27, audit Phase 16)

Added 2026-12-23. **Nothing in this section has been proven.** The session that built the WebGPU route had no browser and
no GPU. It built the route (off), the page's recorder and this tool, and unit-tested what they decide. Every proof below is
owed, and each needs a real machine with a screen.

**What the route is.** `gpu.webgpuRoute` (the owner's knob, ships 0) or `?engine=route` (a dev build, or the owner) lets a
mode on the allow list try WebGPU on a device the probe accepts, and fall back to WebGL on anything else. The allow list is
data: `lib/babylon/core/webgpuRoute/modeAllow.ts`. It starts with one mode, `threepoint`, marked `unproven`. The older
`?engine=webgpu` owner trial and the `NEXT_PUBLIC_WEBGPU` build switch are untouched (`docs/PHONE-PERF-CHECK.md`).

**Proof 1: the numbers and the pictures, one command.** Start a dev server yourself (throwaway database), then on that machine:

```
node --import tsx scripts/qa/webgpu-proof.mts --base http://127.0.0.1:3000 --machine "Mac Mini M2, Chrome 131"
```

For each allowed mode it plays the mode twice, same seed, same pinned tier (`--tier desktop`): once with `?engine=webgl`
(the control) and once with `?engine=route`. Each leg records 30 s with the page's own recorder (`?gpuproof=1`, dev or agent
runs only) and takes one screenshot. Per leg it records: the engine in use and why, every frame interval (so p50, p95, the
worst frame and the frame rate), draw calls (median and highest), active meshes, the texture count and an estimate of
texture memory, the JS heap where Chrome reports it, how many shader programs were compiled during play, device losses,
and any effect kept off because it is written in GLSL only. The browser reports no real GPU memory figure; the texture
estimate is the hint.

**Pass (every bar is an `assumption:`, in `lib/qa/webgpuProof.ts`, none tuned on a real capture):**

| Bar | WebGPU must be |
|---|---|
| it ran | WebGPU on the route leg, WebGL on the control, the same tier on both. Otherwise the verdict is `NOT-RUN`, never a pass |
| frame rate | not under the #53 floor on its own (60 target, 30 floor, no 250 ms freeze) |
| p95 frame time | at most 1.10 x WebGL's |
| average frame rate | at most 5 % under WebGL's |
| stalls | at most 2 more frames of 50 ms or longer than WebGL had (a shader compiling mid-play shows here) |
| draw calls | highest count at most 1.10 x WebGL's |
| texture memory | estimate at most 1.25 x WebGL's |
| the device | never lost |
| nothing kept off | no GLSL-only effect was switched off. If one was, the verdict is `REVIEW`: a person looks |

At least 300 frames a leg, or the verdict is `NO-DATA`. **Results:** `~/Claude/outbox/qa-gate/webgpu-proof/<date>/proof.md`
and `proof.json`, with the frames in `webgl/` and `webgpu/`.

**Proof 2: the pictures match.** The command above prints this line with the folders filled in. The WebGL frames are the
approved set, so no `approve` step is needed:

```
node --import tsx scripts/qa/diff-shots.mts --current ~/Claude/outbox/qa-gate/webgpu-proof/<date>/webgpu --approved ~/Claude/outbox/qa-gate/webgpu-proof/<date>/webgl
```

**Pass:** `PASS` (#56's own bar: under 2 % of each frame changed after a 2 px blur). `assumption:` that bar was set for one
engine against itself. Two engines may differ a little in anti-aliasing and in a free-running animation's phase. Run
proof 1 twice with `--tag a` and `--tag b` first and diff `a/webgl` against `b/webgl`: that is the noise floor on this
machine. Only a WebGPU difference above it is a finding.

**Proof 3: the fallback, by hand (one minute).** On the same dev server open `/dev/mode/threepoint?engine=route` and read
the corner label. Then:

| Do this | The label must read |
|---|---|
| a browser with WebGPU on a real GPU | `WebGPU · route` |
| open `/dev/mode/onevone?engine=route` (not on the allow list) | `WebGL2 · route off: mode-not-allowed` |
| a browser with WebGPU turned off | `WebGL2 · route off: no-webgpu` |
| a headless or virtual machine (software GPU) | `WebGL2 · route off: denied-adapter` or `fallback-adapter` |
| a phone, with `gpu.webgpuRoute` 1, `gpu.webgpuBadge` 1 and `gpu.webgpuPhones` 0 (no `?engine=route`) | `WebGL2 · route off: phone-policy` |

**Pass:** each line reads as shown and the game plays. In every `route off` case the browser console has one
`[FEL-WEBGPU-ROUTE] WebGL for …` line and no error. `assumption:` these five cases cover the fallbacks that can be
provoked by hand; a failed or slow engine start cannot be, and is held only by the unit tests.

**Proof 4: a phone.** The route keeps phones out until `gpu.webgpuPhones` is 1. To try one on purpose, open
`/play/threepoint?playtest=1&engine=route` signed in as the owner (an explicit ask on the device passes the phone rule),
play one minute, open **PERF**, **Copy report**; then the same without `&engine=route`. Judge both with `phone-report.mts`
(#53). **Pass:** the WebGPU report's verdict is not worse than the WebGL one. `assumption:` "not worse" is the bar.

**What the proof does not cover.** One mode. A mode is added to the allow list only after it passes proofs 1 and 2 on a
real machine; write the machine and the date in its `proof` field. Under WebGPU these are known to differ, from reading the
code and the installed Babylon 9.23 source, not from seeing them: the heat haze over fire and lava and the baked ground
light are switched off (each logs why); the cached static shadows, skin scatter and IBL contact shadows already stand
down; the grass sway, the horizon haze, the wet court, the snow glint, the ocean waves and the sky gradient fall back to the
plain material; the rain sheet is off. The avatar paint tool reads pixels back in a way WebGPU cannot answer at once
(`lib/babylon/creator/paint/renderPaint.ts`): it is not on any allowed mode's path and was not changed.

**If the tab crashes under WebGPU.** The route sets a note in the tab's own session storage before it starts WebGPU and
clears it after 120 good frames. A reload that finds the note uses WebGL until the tab is closed. `?engine=route` clears
the note (a person asking to try again).

## Loudness (plan Phase 6, #36; quality pass 30)

Added 2026-12-28. **Nothing in this section has been proven.** The session that built it had no browser and no sound. It
built the page's recorder, the judge and this tool, and unit-tested them with a made-up audio graph. The capture is owed.

**What the plan asks.** Master loudness −16 LUFS integrated, true peak at or under −1 dBTP, and no effect louder than the
coach voice. Proof: a measured capture of a full session.

**The recorder.** A page opened with `?loudness=1` on a dev build (or an agent run on this machine; never the deployed
site) publishes `window.__FEL_LOUDNESS__` at the first press. It takes a second wire off the game's master, after the
limiter, into a gain of 0: the speakers are unchanged and nothing is saved or sent. The meter is
`lib/audio/loudnessMeter.ts` (ITU-R BS.1770 integrated loudness with both gates; true peak at 4x oversampling).

**Proof: a person plays (this is the one the plan means).** Start a dev server yourself (throwaway database), then on a
machine with a screen:

```
node --import tsx scripts/qa/measure-loudness.mts --base http://127.0.0.1:3000 --modes onevone --manual --stems --seconds 180 --machine "Mac Mini M2, Chrome 131"
```

A window opens on the mode. Press START and play. Recording begins at your first press and runs for `--seconds`. Turn the
game's sound and voice on first (a silent capture reads `NO-DATA`). `--stems` also records the voice, effects, music and
crowd buses, so the order can be read; play long enough for the coach or the MC to speak, or the order reads "not measured".
Several modes: `--modes onevone,threevthree,football`.

**A quick look, nobody playing:**

```
node --import tsx scripts/qa/measure-loudness.mts --base http://127.0.0.1:3000 --modes onevone,football --seconds 60
```

The page's agent bridge starts each mode and nothing is pressed. That capture is the crowd bed, the music and whatever the
mode does on its own. It shows the tool works and how loud the resting mix is. It is **not** the plan's full session.

**Pass, per mode (exit 0):** integrated loudness within 1 LU of −16 LUFS, true peak at most −1 dBTP, and, with `--stems`,
no lower tier of the mix order louder than a higher one (voice, then effects, then music and crowd).
**`FAIL` (exit 1)** names the bar. **`NO-DATA` (exit 2):** under 30 s, or silent. **`NOT-RUN` (exit 2):** the audio never
started, or the page published no recorder. Neither is ever a pass.
**Results:** `~/Claude/outbox/qa-gate/loudness/<date>/loudness.md` and `loudness.json`. No audio file is written.

`assumption:` 30 s is the shortest capture judged (`lib/qa/loudnessProof.ts`); the 1 LU tolerance is pass 3's
(`lib/audio/mixOrder.ts`); a capture is at most 15 minutes, 5 with `--stems` (memory). None was tuned on a real capture.

**Known limits, untested against a live page.**
- Only sound that plays through the game's own master is measured. Anything a page plays outside it is not in the number.
- A stem is taken after its bus's own level and before the master's compressor and limiter, so the stems say which is
  louder than which, not how loud each is at the speakers.
- The number is the mix as it leaves the game, on the output setting the game picked for that machine (phone, TV or
  headphones). Say which in `--machine`. A phone's own speaker is not measured by this.
- The scripted run starts the browser with `--autoplay-policy=no-user-gesture-required` so sound can start without a press.
  If the page still has no recorder it clicks the canvas once. If the audio never runs the verdict is `NOT-RUN`.
- The limiter is a compressor, not a true-peak brick wall: a `FAIL` on true peak is a real finding, not a tool fault.

## Tests for the tools

```
env -u DATABASE_URL -u DIRECT_URL npx --no-install vitest run lib/qa lib/babylon/core/heroPhoneFile.test.ts
```


The loudness recorder and its judge (quality pass 30):

```
env -u DATABASE_URL -u DIRECT_URL npx --no-install vitest run lib/audio/loudnessTap.test.ts lib/qa/loudnessProof.test.ts
```

The WebGPU route and its proof tool (quality pass 27):

```
env -u DATABASE_URL -u DIRECT_URL npx --no-install vitest run lib/babylon/core/webgpuRoute lib/babylon/core/createEngine.test.ts lib/qa/webgpuProof.test.ts
```
