# QA gate runbook (quality pass 8, plan Phase 10)

Built 2026-12-22 for items #53–#58 and #70 of `docs/QUALITY-PLAN-ITEMS.md`. One command per proof, what a pass looks like,
and where the result goes.

**Nothing below has been proven.** The session that built this had no phone, no browser, no server and no local model. It
built the tools and their unit tests. Every proof in the table is still owed, and each needs a screen.

| Item | Proof the plan asks for | State |
|---|---|---|
| #53 | frame-time captures on a 3–4-year-old phone | tool built; **owed: a phone** |
| #54 | a phone's network log loads the phone file, a desktop's the full file | tool built; **owed: a browser run** |
| #55 | look effects inside 1.5 ms, texture memory inside each mode's limit, fast first play | table and registry built; **owed: the measurements** |
| #56 | captures at 1280x800 and 390x844, compared with the last approved frames | tool built; **owed: the first capture and a person's approval** |
| #57 | the local model flags frames, a person confirms the flags | tool built; **owed: a run on the Mac Mini and the person** |
| #58 | the after frame picked blind for every phase | tool built; **owed: a picker and the frames** |
| #70 | city clock and weather proven on real phones | recipe written, rig script built; **owed: a phone** |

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
- **Not built:** "stream arenas so first play starts fast" has no code in this pass. The 8 s bar and its measurement exist; the streaming does not.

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

## Tests for the tools

```
env -u DATABASE_URL -u DIRECT_URL npx --no-install vitest run lib/qa lib/babylon/core/heroPhoneFile.test.ts
```
