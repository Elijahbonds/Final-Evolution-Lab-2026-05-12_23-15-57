# The finish pass: ten phases to "feels like a top game" (plan, 2026-12-03)

**Owner, 2026-12-03** (chat, three rounds of multiple choice, relayed by the coordinator; recorded in `docs/OWNER-DECISIONS.md`,
"owner 2026-12-03: the next 10-phase pass"): focus on **launch-ready plus Nexus**; the finish line is **"feels like a top game"**.

**Status: PLAN.** The owner confirmed the phase order below, word for word. The mapping of the four Nexus items onto phases 8, 9
and 10 is the **coordinator's default, flagged**: the owner picked all four items for three phases and did not say which goes
where. Lane `lane/pass-plan` wrote this file and changed no code.

| Question | The owner's answer |
|---|---|
| Focus | **Launch-ready + Nexus** |
| Finish line | **"Feels like a top game"** |
| Split | **Feel first, Nexus last. Basketball first.** |
| Physics Arena | **Frozen: fixes only, no new features** |
| Scope | The basketball modes (1v1, 3v3, Dunk, 3-Point); the Sanctuary; Story + the Venice hub |
| The top-game bar | **All four:** smooth on phones; controls and movement; looks finished; sound and juice |
| Check-ins | A card after each phase: pictures, numbers, and only the choices that are the owner's to make |
| Deploys | After every phase. Each phase lands on `main` ready to deploy; the owner deploys and feels it on a real phone before the next card |
| Assets | Build what we can from existing assets and procedural effects. Anything that truly needs an artist or composer is listed on the card |

## The ten phases at a glance

| # | Phase | Pillar | "Done" in one line |
|---|---|---|---|
| 1 | Basketball: smooth on phones | smooth | All four modes inside every number of their `mobileBudget.json` row, upright and sideways, re-measured and dated on the merged release; the owner's phone PERF report for each mode holds 60 fps, or an even 30 |
| 2 | Basketball: controls, movement, camera | controls | Every press moves the body within 3 frames on the rig (≤ 100 ms on the owner's phone); planted feet slide ≤ 3 cm a frame; the rim is in frame 100 % of play at every court, upright and sideways; phase 1's rows still hold |
| 3 | Basketball: looks finished, sound and juice | look, sound | The hoops show audit re-scored with its own method and every dimension up from today's score; no synth stand-in where a recording or a procedural build exists; the moving net; phase 1's rows still hold |
| 4 | Story + Venice: smooth, and the first-time-player path | smooth | The hub, the Coast and World 1 inside their rows with headroom back, and a guest goes from the home page to the Venice courts, the story gate and Chapter 1 with 0 dead ends, timed and counted in taps |
| 5 | Story + Venice: controls, look, sound | controls, look, sound | One stick feel across the hub, the Coast and the story; 0 camera-inside-a-solid samples; sound in every place; Chapter 1's world dressed and inside its row |
| 6 | Sanctuary: the care loop's feel, look and sound | all four | The garden has its own phone row and sits inside it; every care action answers within the owner's 100 ms and is seen and heard; the alignment and apex systems stay OFF |
| 7 | Launch sweep | launch | `docs/LAUNCH-CHECKLIST.md` sections A–H all green, each row on evidence |
| 8 | Nexus: Studio in production, publish without a deploy | Nexus | The owner opens `/studio` in production, publishes a venue and sees it on the mode's splash within 60 s with no deploy; Unpublish and Restore work |
| 9 | Nexus: play-and-edit live, phone editing | Nexus | Play a mode inside the editor and edit it while it runs; the whole editor works by touch on a 390 px phone |
| 10 | Nexus: AI drafts a mode | Nexus | "Describe a mode" gives a playable draft: at least 8 of 10 fixed descriptions sanitise and play to the end |

Phases 8–10 are the coordinator's default mapping of the owner's four Nexus items (**flagged**). Phase 10 needs the data-driven mode
format (NEXUS-ROADMAP §2.6, "XL"), which does not exist yet (§10 below); that is the biggest risk in the pass.

---

## How every phase ships

- **One card per phase.** Pictures (before and after contact sheets at phone size), numbers (each phase's "done" list, before → after),
  and only the choices that are the owner's: a tuned feel number, a budget raise, a visible change on a "no visible change" job, a
  name, art, money, a schema change, a deploy. Reversible engineering choices take the recommended option and are flagged on the card
  (the standing rule, OWNER-DECISIONS 2026-10-20).
- **A deploy after every phase.** The phase lands on `lane/finish-release` through PRs the owner merges (LANES §1). The coordinator
  may fast-forward `main` when release CI, E2E and the preview checks are green, except where the phase touches deploy config, the
  schema or `public/_prisma/**`, payments, or policy text (CLAUDE.md, standing exception of 2026-10-20). The owner deploys with the
  deploy button (`docs/DEPLOY-BUTTON.md`) and plays it on a real phone before the next card. Phase 8 touches the schema, so its
  landing and deploy are the owner's, start to finish.
- **Standing rules.** Every new behaviour sits behind a feel-panel knob whose off value restores today exactly (`docs/FEEL-PANEL.md`,
  "Registering a knob"). An existing tuned number moves only flagged `TUNED from → to, why`, and the owner's eye is the judge. Knobs
  never apply in ranked, staked, arena, async-challenge or friend-link runs (the panel enforces it: PLAN-HOOPS-1V1-3V3-10PHASE,
  "Fairness"). No dependency, no schema change and no deploy without the owner.
- **Out of scope:** the Physics Arena gets fixes only (owner 2026-12-03). Alignment stays **Pole A / Pole B** placeholders and the
  apex form stays **OFF** (OWNER-DECISIONS 2026-11-25 and 2026-12-01). Every character, companion and place name stays a
  `[PLACEHOLDER]` (owner 2026-12-01: "Keep placeholders for now"). Benchmark games are a quality bar only: no name, art, mode, UI or
  sound of theirs is copied. The Sanctuary's garden benchmark (Chao Garden) is a feel benchmark only.
- **Assets.** Built from the shipped kits, Meshy pieces already in `public/`, procedural meshes and textures, and CC0 recordings (owner
  2026-11-12: "free CC0 recordings. Music: the owner's own tracks"). What truly needs an artist or a composer is listed per phase
  under "Needs an artist or composer", and again on the card. The prompts already written for those jobs are in `docs/ART-PROMPTS.md`
  (owner 2026-12-01: "Ask Grok to make it"); nothing is sent anywhere by an agent.

### Capacity: at most 3 lanes at a time

The cloud container has 4 cores (`nproc`) and 11 GB free on `/` (`df -h /`, 2026-12-03, under the 12 GB floor of LANES §5). So:

- **At most 3 lanes at once**, and only **one browser rig at a time**: every rig run goes through `/home/user/wt/gate-run.sh` (the
  shared `gate-queue.lock`), and heavy CPU jobs (tsc, vitest, ci-suite) through `/home/user/wt/cpu-run.sh` (2 slots).
- **The shared hoops files are held by one lane at a time:** `OneVOneMode.ts`, `ThreeVThreeMode.ts`, `BasketballCore.ts`,
  `HandleSystem.ts`, `anim/Dribble.ts`, `CourtMovement.ts` (PLAN-HOOPS-1V1-3V3-10PHASE, "Shared hoops files"). Other lanes in the same
  phase stay in `anim/**`, `scene/**`, `audio/**` or the HUD hosts.
- **Disk:** a lane deletes its own rig output (frame strips, bundles, `.next-*`) at the end of each phase and notes `df -h /`.

---

## The top-game bar: how each pillar is measured

These are the measures every phase's "done" list uses. Each one names where the number comes from; nothing below is new except where
it says `assumption:`.

| Pillar | Measure | Source | Target |
|---|---|---|---|
| Smooth on phones: content | Draw calls, active meshes, skinned bodies, texture MB, particles at the worst frame, upright 390 × 844 and sideways 844 × 390 | `scripts/probes/_perf-sweep.mts` on the profile in `lib/babylon/config/mobileBudget.json` ("profile": DPR 3, mobile tier, SwiftShader, 4× CPU, `?perf=off`, through the esbuild static page with `PAGE=`, `RASTER=4`, `SEED=7`), 3 runs a side, as `scripts/probes/trim-3v3/run.sh` and `trim-meshes/run.sh` run it | Every metric ≤ the row's `budget`; a budget is raised only by the owner |
| Smooth on phones: content, no GPU | The scene-description guard: draws, active meshes and texture MB from the GLBs and the phone rules | `scripts/hoops-phone-budget-tests.ts` (in ci-suite) | ≤ the row |
| Smooth on phones: frame time | The owner's PERF readout on his own phone: `fps`, frame p50 / p95, worst frame, stalls | `docs/PHONE-PERF-CHECK.md`; `lib/babylon/core/perfReadout.ts` | Owner 2026-10-20: **60 when the phone can hold it, else an even 30 with steady pacing**. 60 fps = 16.7 ms, 30 = 33.3 ms. `assumption:` "steady" is read as frame p95 ≤ 1.25 × the target interval and no single frame over ~50 ms after the first 4 s of play (PHONE-PERF-CHECK: "a visible stutter is over ~50 ms"); the owner can move it |
| Smooth on phones: frame time, rig | JS per frame p50 / p95 at 4× throttle; the worst frame in the first 4 s of play | `_perf-sweep.mts`; IMPROVE-10-PHASE-AUDIT §2.2 | Inside the tennis control's spread, 3 runs a side in one gate hold (the standing method: IMPROVE-10-PHASE-AUDIT §4). The rig is SwiftShader and cannot give a phone's frame rate (HOOPS-AAA-GAP-SHOW §9) |
| Smooth on phones: load | READY and first playable frame | `ttfp` in `lib/babylon/core/perfStats.ts`; the PERF readout's `READY` line | Owner 2026-10-20: **playable in 8 s, full in 20 s** on a mid-range phone. The rig overstates a phone (SHIP-READINESS §1) |
| Controls | Press → the body moves, in game frames on the rig's 1/60 s clock | `scripts/probes/hoops-gap/drive.mjs input` | Owner 2026-10-20: **≤ 100 ms press-to-motion on phones**; the rig gate is **≤ 3 frames (50 ms)** of game logic, the phone adding 2–4 frames of display and touch (PLAN-HOOPS-1V1-3V3-10PHASE, "How every phase is measured") |
| Movement | Planted-foot slide p90; pops a possession; root snaps | `hoops-gap/analyze.mjs`, `hoops-gap/slide-bench.mts` | Slide p90 ≤ 3 cm a frame (PLAN-HOOPS-1V1-3V3 phase 4; HOOPS-GAP-PLAN §6b's acceptance) |
| Camera | Snaps outside cuts; rim in frame; the player in frame | `scripts/probes/hoops-cam/possession.mjs` | 0 snaps; rim in frame 100 % (PLAN-HOOPS-1V1-3V3 phase 8; IMPROVE-10-PHASE-AUDIT phase 8) |
| No visible change | Same-frame pixel A/B: one frame rendered with the change on / on / off / off / on in one task, pixels read back | `scripts/probes/trim-3v3/draws.mts` (`JOB=ab`), `trim-meshes/meshes.mts` | 0 px changed, or the changed pixels counted and shown to the owner (the 2026-12-02 `perf.bodyShadowJoin` precedent: 15 px by 1/255, accepted by the owner) |
| Looks finished | Before / after contact sheets; the show audit's 1–10 scores | `scripts/probes/hoops-audit/show/`; LOOK-PASS-AUDIT, DEPTH-PASS-AUDIT pictures | Re-scored with the same method; the owner's eye is the judge |
| Sound and juice | Sound starts in play; each recording's level against the mix; a sound on its event's frame | `scripts/probes/hoops-sound/loudness.mts`; the improve-world sound counts (FEEL-PANEL "improve-world") | Each recording within 2 dB of what it replaces (the hoops-sound bar); every event that has a sound plays it on its frame |

---

## What is true today (measured, base `5be87353`)

`lane/finish-release` and `origin/main` are the same commit, `5be87353` (`git rev-list --count origin/main..origin/lane/finish-release`
is 0). `assumption:` what is deployed is not recorded in the tree; the owner's last deploy may be older.

### The four basketball rows of `mobileBudget.json`

The file's top-level `measuredAt` says 2026-10-14, but its `profile` note dates each row separately. Most basketball numbers are
**stale**: they are the 2026-10-06 sweep's or the 2026-10-14 phone pass's, taken before the Venice dressing, the forge rivals and the
look and depth passes reached the courts (HOOPS-AAA-GAP-SHOW §3.9).

| Row | Metric | Row's `measured` (when) | Budget | Latest measurement (source) | Today |
|---|---|---|---|---|---|
| `onevone` | draws | 168 (2026-10-06) | 202 | 86 upright / 110 sideways, one run a side, 2026-12-02 (FEEL-PANEL "trim-meshes", the shared code's other users); the scene guard 113 (`hoops-phone-budget-tests.ts`, run 2026-12-03 on `5be87353`) | inside; **row stale** |
| | active meshes | 69 (2026-10-06) | 83 | 45 upright / 62 sideways, one run, 2026-12-02 (same); guard 50 | inside; **row stale** |
| | skinned bodies | 12 (2026-10-06) | 15 | 11, sideways, 2026-11-12 (HOOPS-AAA-GAP-SHOW §3.9) | inside; unit changing (lane skinned-count) |
| | texture MB | 214 (2026-10-06) | 256 | 197, 2026-11-12 (same); guard 129 | inside |
| | particles | 10 (2026-10-06) | 12 | 0, 2026-11-12 (same) | inside |
| `threevthree` | draws | **207** (2026-12-01, lane trim-3v3, 3 runs; upright 184) | 208 | same | inside, **1 draw of headroom** |
| | active meshes | **91** (2026-12-02, lane trim-meshes, 3 runs; upright 83) | 98 | same | inside |
| | skinned bodies | 16 (2026-10-06) | 16 | 15, 2026-11-12 (HOOPS-AAA-GAP-SHOW §3.9) | at the budget and at the 16 ceiling; unit changing |
| | texture MB | 145 (2026-10-14) | 174 | **237**, 2026-11-12 (same, before the trims); guard 165 | **stale; not re-measured since it read over** |
| | particles | 10 (2026-10-06) | 12 | 0, 2026-11-12 | inside |
| `threepoint` | draws | 220 (2026-10-14) | 264 | **317 sideways** / 219 upright, 2026-12-03 (lane trim-threepoint, `scripts/probes/trim-threepoint`, as merged); guard 231 | **over sideways; row stale** |
| | active meshes | 77 (2026-10-06) | 93 | **137 sideways** / 79 upright, 2026-12-03 (same); guard **94** (its `STILL_OVER` finding, frozen at 94) | **over sideways; row stale** |
| | skinned bodies | 16 (2026-10-06) | 16 | 15, 2026-11-12 | at the budget and the ceiling; unit changing |
| | texture MB | 144 (2026-10-14) | 173 | **199**, 2026-11-12; guard 159 | **stale; not re-measured since it read over** |
| | particles | 0 (2026-10-06) | 0 | 0, 2026-11-12 | inside |
| `dunk` | draws | 144 (2026-10-14) | 173 | 69 upright / 76 sideways, one run, 2026-12-02 (FEEL-PANEL "trim-meshes") | inside; **row stale** |
| | active meshes | 67 (2026-10-06) | 81 | 45 upright / 52 sideways, one run, 2026-12-02 (82 sideways before that trim; 91 on 2026-11-12) | inside on one run; **row stale** |
| | skinned bodies | 12 (2026-10-06) | 15 | 5, 2026-11-12 | inside |
| | texture MB | 183 (2026-10-14) | 220 | 111, 2026-11-12 | inside |
| | particles | 10 (2026-10-06) | 12 | 4, 2026-11-12 | inside |

Notes on the table:
- The 2026-11-12 numbers (HOOPS-AAA-GAP-SHOW §3.9) were sideways only, through "the bare-mode bundle", before the 3v3 and 3-Point
  phone work (hoops-p08, trim-3v3, trim-meshes) and before `perf.thinLodProps`. The 2026-12-02 numbers are one run a side. Neither
  is a row-grade measurement (3 runs, both orientations, the row's page). Phase 1 re-measures all twenty numbers.
- `scripts/mobile-budget-tests.ts` checks the **table**, not the game ("checks the TABLE, and the table only moves when someone runs
  the browser probe": `hoops-phone-budget-tests.ts` header). It reads green today (882 checks, run 2026-12-03) because the stale rows are
  inside their own budgets. `hoops-phone-budget-tests.ts` models 1v1, 3v3 and 3-Point; **the Dunk has no scene guard**.
- **Skinned bodies:** the old counter counts skeleton objects, so one player's kit (eyes, body and hair, shoes, shorts, top) reads as
  several. Lane skinned-count (in flight) makes it count people; the old budgets stay frozen in the old unit until the owner chooses
  to re-derive them (its OWNER-DECISIONS block, 2026-12-03).

### Frame time, input and load (basketball)

| Measure | Today | Source |
|---|---|---|
| Frame rate on a real phone | **Not known.** No PERF report from the owner's phone is recorded in `docs/`. The anonymous `fps` stats are sent (`perfStats.ts`), but reading them needs the `admin` role (LAUNCH-CHECKLIST H3); `assumption:` nobody has read them | PHONE-PERF-CHECK; LAUNCH-CHECKLIST B5, H3 |
| JS per frame p50 / p95, rig at 4× (a ranking, not a phone) | 3v3 85.6 / 186.2 ms; 1v1 59.3 / 143.6; 3-Point 70.5 / 139.4; Dunk 27.5 / 58.3 | HOOPS-AAA-GAP-SHOW §3.9 (2026-11-12) |
| Animation CPU a frame, rig at 4× | 3v3 18.0 ms (about 4.5 ms on a phone); 1v1 11.1 | same |
| First-seconds hitch | one 2.4–2.8 s frame in the first 4 s of hoops play on the rig (tennis 1.2 s) | IMPROVE-10-PHASE-AUDIT finding 17 |
| Press → the body moves | 1v1 / 3v3: 2 frames for the stick; the first press of a game 50 ms with `hoops.introPressPlaysOn` 1 (was 383 ms); later presses 33 ms. Dunk: press → launch 17 ms, → feet off 67 ms. **3-Point: not measured** | HOOPS-PLAY-AUDIT §5.3; MOVE-FEEL-DIAGNOSIS; DUNK-FLAGSHIP.md |
| Load to READY, rig phone tier | 1v1 38.2 s, 3v3 44.3 s, 3-Point 29.1 s (tennis 22.0 s), with `perf.poseClipFast` and `perf.onlookerClipsOnly` on (owner turned both on, 2026-12-01). The owner's budget is 8 s on a phone; the rig overstates a phone | FEEL-PANEL "improve-hoops-2" phase 3 |
| The PERF tab in production | Needs `FEEL_PANEL_ENABLED=1` and the owner's id on `FEEL_PANEL_USERS` (OWNER-RUNBOOK §12). LAUNCH-CHECKLIST C7 says **not done** (2026-11-18 refresh); `assumption:` still not done | LAUNCH-CHECKLIST C7 |

### The other rows in scope

| Row | Draws (budget) | Active meshes (budget) | When | Note |
|---|---|---|---|---|
| `venice_hub` | 66 (66) | 50 (65) | 2026-12-02, lane hub-budget, 3 runs | **0 draw headroom**: the owner raised the budget to the measured worst frame |
| `adventure-story` | 86 (86) | 52 (52) | 2026-12-01, lane owner-calls | **0 headroom** on both: the owner's "raise the budget" for `story.worldDressed` 1; its other three numbers are 2026-10-14's |
| `adventure` | 69 (83) | 28 (34) | 2026-10-06 | stale |
| `coast_zone` | 136 (164) | 67 (81) | 2026-11-18, lane coast-islands phase A (`36448ce7`); the `profile` note does not date it | |
| the Sanctuary | **no row** | **no row** | — | `scripts/probes/sanctuary/garden-rig.mts` read 251–278 draws a frame and 92–96 active meshes (SANCTUARY-PLAN §7, 2026-11-25), about twice the Coast's 136 |

---

## Phase 1 — Basketball: smooth on phones

**Goal.** All four basketball modes stay inside every phone limit, upright and sideways, and play smoothly on the owner's phone.

**What "done" means:**
- **The rows are real.** `onevone`, `threevthree`, `threepoint` and `dunk`: all five metrics re-measured on the merged release as
  shipped, 3 runs upright and 3 sideways, on the row's profile; the worst of each written into the row with its date and probe in the
  `profile` note. No basketball number older than this phase is left in those four rows.
- **Every metric ≤ its budget**, both orientations, every run. Today that fails for 3-Point sideways (317 draws / 137 active meshes
  against 264 / 93) and may fail for 3v3 and 3-Point texture MB (237 / 199 on 2026-11-12 against 174 / 173; never re-measured).
- **No budget raised** unless the owner says so on the card (the owner chose "trim, no visible change" for 3v3 on 2026-12-01 and for
  3-Point on 2026-12-03).
- **No visible change** from any trim: the same-frame pixel A/B reads 0 px changed at the worst frame, upright and sideways; any
  non-zero pixel count goes on the card with the picture.
- **The Dunk has a scene guard** like the other three (`scripts/hoops-phone-budget-tests.ts` extended), with its own "as before"
  control that a regression would trip.
- **Frame time, on the owner's phone:** a PERF report (PHONE-PERF-CHECK) for each of the four modes, one minute of play each: 60 fps,
  or an even 30 (the pillar table above). On the rig: JS per frame p95 not worse than today's (above) and the first-4-s worst frame
  inside the tennis control's spread.
- **Input:** 3-Point's press → the shot measured on the rig (unknown today) and ≤ 3 frames; the other three keep today's numbers.
- **Load:** the PERF report's `READY` against the owner's 8 s; the rig's READY not worse than today's (1v1 38.2 s, 3v3 44.3 s,
  3-Point 29.1 s).

**Inputs to reuse:**
- `docs/HOOPS-AAA-GAP-SHOW.md` §3.9 (where the frame goes: shadow casters, animation CPU, heap churn, the over-budget finding).
- `docs/FEEL-PANEL.md` sections "trim-3v3", "trim-meshes", "owner-calls-3" (the pixel A/B method; what was already trimmed:
  `perf.bodyShadowJoin` 2, `perf.thinLodProps` 1, the pass ring as a shadow mover).
- `scripts/probes/trim-3v3/`, `trim-meshes/`, `owner-calls-3/record.sh`, `depth-world/hold.sh`, `hoops-p08/scene-census.mts`.
- `lib/babylon/scene/{phoneTextureCap,phoneCasters,thinLodBatch,ShadowCache}.ts` (the phone tier's existing levers).
- `docs/IMPROVE-10-PHASE-AUDIT.md` §2.2 and phase 3 (the hoops loads), FEEL-PANEL "improve-hoops-2" phase 3.
- `docs/PHONE-PERF-CHECK.md` (the owner's 5-minute check), `docs/DEVICE-TEST-CHECKLIST.md` "Hoops".
- `docs/VISUAL-PASS-PLAN.md` "Phone perf pass" and the 2026-10-14 phone-perf lane (LANES row "phone-perf").

**Lanes (3):**
1. **trim-threepoint** (in flight): 3-Point sideways 137 meshes / 317 draws → under 93 / 264, no visible change.
2. **skinned-count** (in flight): the phone check counts people, not skeletons.
3. **finish-p01** (starts when one of the two lands): the four rows re-measured (3 runs a side, all five metrics), the texture MB
   trims if 3v3 or 3-Point read over, the Dunk scene guard, 3-Point's press latency, and the rig frame-time read. It holds the
   `mobileBudget.json` basketball rows' `measured` values only (never a budget) and `scripts/hoops-phone-budget-tests.ts`.

**Known open items:** trim-threepoint and skinned-count (both in flight, both this phase's); the stale texture MB of 3v3 and 3-Point;
3v3 at 207 of 208 draws (one draw of headroom); the first-seconds hitch (IMPROVE finding 17); the PERF tab not on in production (C7).

**Owner-only choices expected on the card:**
- If a row cannot get under its budget with **no visible change**: take a small visible change (shown as a pixel count and a picture),
  or raise the budget to the measured worst frame (the hub's and the story's precedent).
- **The skinned-bodies budgets** in the new people unit: re-derive them from the people counts, or keep them frozen in the old unit.
- **The phone check itself:** turn on the PERF tab in production (two env values, OWNER-RUNBOOK §12) and send the four reports.

**Risks.** The rig is SwiftShader: it gives draws, meshes and bytes, never a phone's frame rate, so "smooth" is only proven by the
owner's phone. Every trim so far was a shadow or batching change; texture trims change pixels by nature, so expect a card choice.
Three lanes touch `mobileBudget.json` (merge conflicts in one JSON file: each lane edits only its own row and the `profile` note's own
dated sentence).

---

## Phase 2 — Basketball: controls, movement, camera

**Goal.** Every press answers at once, the bodies move with weight and keep their feet planted, and the camera never fights the player.

**What "done" means:**
- **Input (rig):** press → the body moves ≤ 3 frames for every verb in all four modes (stick, shot, pass, move, jump, block); the first
  press of a game ≤ 3 frames; 0 silent presses (a refused press says why). **Phone:** ≤ 100 ms by the owner's feel.
- **Movement:** planted-foot slide p90 ≤ 3 cm a frame at run, sprint and the defensive slide (today: run 11 cm, sprint 15–16 cm,
  MOVE-FEEL-DIAGNOSIS; the slide 4.5–10.4 cm, HOOPS-GAP-PLAN §2.4); severe pops 0; the stop and start clips play.
- **Camera:** snaps outside cuts 0; the rim in frame 100 % of play at every court, upright and sideways (Canopy Court upright 92.7 %
  today, IMPROVE-10-PHASE-AUDIT finding 13); 3-Point's rim in frame at every rack (owner 2026-10-08).
- **Dunk:** press → feet off ≤ 150 ms on every path (67 ms today; kept); no one-frame root speed change over 0.6 m/s before the plant
  (PLAN-DUNK-FLAGSHIP phase 1's gate).
- **Phase 1's rows still hold** (the sweep re-run once at the end of the phase).

**Inputs to reuse:** `docs/MOVE-FEEL-DIAGNOSIS.md` (the four causes and the six switches the owner turned on); `docs/HOOPS-PLAY-AUDIT.md`;
`docs/HOOPS-GAP-PLAN.md` §2.4, §5.2 and §6b (the slide bench, what was tried, the clip list and its acceptance); `docs/PLAN-HOOPS-1V1-3V3-10PHASE.md` phases 1, 4 and 8;
`docs/HOOPS-GOAL-GAP.md` (baselines); `docs/HOOPS-GATHER-ESCAPE-PLAN.md`; `docs/PLAN-DUNK-FLAGSHIP-10PHASE.md` phases 1–2 and
`docs/DUNK-FLAGSHIP.md`; `docs/IMPROVE-10-PHASE-AUDIT.md` phase 8 (the camera); FEEL-PANEL "hoops-cam", "improve-camera", "move-feel-2";
`docs/SPEC-MODE-CONTROLS.md`; `docs/GAMEPLAY-CLEAN-AUDIT.md` §5 (the hoops findings routed to the hoops lanes). Probes:
`hoops-gap/` (`drive.mjs input`, `slide-bench.mts`), `move-feel/stick-feel.mts`, `hoops-cam/possession.mjs`.

**Lanes (3):** **finish-p02-hands** (the shared hoops files: input and the stop / start, one lane only); **finish-p02-feet**
(`anim/**`, `core/StrideMatch.ts`, `anim/FootPlanting.ts`: the slide and stride, free of the shared slot); **finish-p02-camera**
(`CameraDirector.ts` and the hoops camera presets; the Dunk's run-up camera).

**Known open items:** the 3v3 follow camera the owner found hard in 1v1 (`hoops.threeVThreeCam` is on since 2026-12-01; re-measure);
the shot pressed mid-spin (1v1 waits 533 ms, 3v3 fires at 17 ms: IMPROVE finding 6; `hoops.spinShotCutsHalf` on since 2026-12-01,
re-measure); the hop step's planted foot (4–14 cm a frame, HOOPS-GAP-PLAN §2.3).

**Owner-only choices expected:** every tuned movement or camera number that moves (from → to, with a strip), one line each; whether
a switch the lane built ships on, where the measurement wins but the feel is the owner's (the gear, stop and turn numbers are his).

**Risks.** HIGH to tuned feel: the gear, stop and turn numbers and the camera distances are the owner's (PLAN-HOOPS-1V1-3V3 phase 1,
"Risk to tuned feel: HIGH"). Clip work is GATE 0 (verify the 22-bone rig first). A foot fix that adds clips can cost load time and
phase 1's numbers.

---

## Phase 3 — Basketball: looks finished, sound and juice

**Goal.** The courts, bodies, ball and net look finished, and every play sounds and lands like a top game.

**What "done" means:**
- **Re-scored:** the ten dimensions of `docs/HOOPS-AAA-GAP-SHOW.md` §2 re-scored with its own method on the merged release, every one
  above today's (camera 5, court 5, bodies 2, ball / rim / net 3, HUD 4, moments 5, audio 2, menus 4, performance 4, polish 4).
  `assumption:` "above" is the bar; the owner judges the pictures.
- **The net moves** (owner 2026-11-12 approved "a hoop with a moving net"): the hoop split so the net is its own mesh, a procedural
  cloth or a bone chain; the wireframe cone and glowing ring of `HoopJuice.ts` gone.
- **Sound:** every court event that has a cue plays it on its frame; a CC0 recording or a procedural build for each synth stand-in
  the hoops-sound lane left (the groan, whistle, score chime, whoosh, impacts, the body thud, the backboard: FEEL-PANEL "hoops-sound");
  each within 2 dB of what it replaces (`hoops-sound/loudness.mts`).
- **Juice:** the one shared impact kit (owner 2026-10-20: hit-stop, shake by size, brief slow-mo on the biggest, sound and rumble;
  reduced motion turns shake and slow-mo off) on every make, block and dunk in all four modes.
- **HUD:** 0 overlaps with a player or the rim, upright and sideways (`hoops-p08/hud-overlap.mts`).
- **Phase 1's rows still hold**, and the look additions are measured: no row goes over.

**Inputs to reuse:** `docs/HOOPS-AAA-GAP-SHOW.md` (scores, sinkers, §5's order); `docs/LOOK-PASS-AUDIT.md` (§2.1 costs, B1–B3);
`docs/DEPTH-PASS-AUDIT.md` (findings 1–7: shadows, reflections, body light); `docs/VISUAL-PASS-PLAN.md`; FEEL-PANEL "hoops-sound",
"hoops-items", "depth-light", "look-venues"; `docs/CUE-AUDIT.md`; `docs/VOICE-LINES-NEEDED.md` and `tools/voice/` (the licensed AI voice
decided 2026-10-06); `docs/KIT-FIT-PLAN.md`; `docs/ART-PROMPTS.md` §4 (faces, folds, the tee).

**Lanes (3):** **finish-p03-net** (the hoop and net, `court/**`, `HoopJuice.ts`); **finish-p03-sound** (`audio/**`, the impact kit);
**finish-p03-look** (the bodies' shading, the courts, the HUD hosts).

**Known open items:** "no CC0 net recording was found" (FEEL-PANEL "hoops-sound": the swish is a nylon rustle); black cut-out figures
behind the rim (HOOPS-AAA-GAP-SHOW sinker 4; `HALF_COURT_CROWD_CARDS`); the mirrored sign (sinker 13).

**Needs an artist or composer (on the card):** faces that read at play distance and the jersey and shorts folds (ART-PROMPTS §4);
a recorded net swish if no CC0 one exists; commentary voices (VOICE-LINES-NEEDED: rendered by the licensed AI voice, the owner's
service account); music (the owner's own tracks).

**Owner-only choices expected:** the look of anything visible (the owner's eye is the judge); any texture MB a look change adds
past a row; the commentary voice.

**Risks.** Look work spends phone budget, and 3v3 has one draw of headroom. Every new texture is measured before it ships
(LOOK-PASS-AUDIT §2.1: "texture memory is the tighter limit").

---

## Phase 4 — Story + Venice: smooth, and the first-time-player path

**Goal.** The hub, the Coast and Chapter 1 run smoothly on a phone, and a first-time player finds the courts, the story and their
partner without a dead end.

**What "done" means:**
- **Rows:** `venice_hub`, `coast_zone`, `adventure`, `adventure-story` re-measured (3 runs a side, all five metrics) and inside their
  budgets. **Headroom back** on the two rows at 0 today (`venice_hub` draws 66 / 66; `adventure-story` 86 / 86 and 52 / 52):
  `assumption:` at least 10 % under the budget, so the next addition does not need another raise; the owner can drop that bar.
- **Frame time:** the owner's PERF reports for the hub, the Coast and World 1: 60, or an even 30. On the rig, World 1's frame p95 with
  `story.worldDressed` 1 inside the control's spread (the improve-world measurement read 250 → 317 ms, then 150 → 217 ms after a cut).
- **The first-time path**, walked as a guest on the phone tier (the `improve-audit/firstvisit.mts` method, extended): home → the guest
  dunk → Play → the Venice door → a court and back → the story gate → Chapter 1's first objective. **0 dead ends, 0 page errors**,
  each step counted in taps and seconds, a picture of every screen; the hint never sits under a thumb button.
- **Load:** every door → playable, PERF `READY` against the owner's 8 s.

**Inputs to reuse:** `docs/VENICE-HUB-PLAN.md` (§3 streaming and the phone budget, §4 wiring, §8 V1); `docs/STORY-FINISH-PLAN.md` (§1–§5:
the chapter, the doors, the resume sweep); `docs/COAST-ISLANDS-PLAN.md`; `docs/ADVENTURE-PLAN.md`; `docs/IMPROVE-10-PHASE-AUDIT.md`
findings 3, 10, 15 and §2.4 / §2.6; FEEL-PANEL "improve-world", "depth-world", "venice-arrival", "owner-calls-3"; `docs/EVERY-SCREEN-JOBS.md`
"phase 6" (the first five minutes). Probes: `venice-hub/hub-rig.mts`, `venice-hub/walkthrough.mts`, `story/story-rig.mts`,
`improve-audit/firstvisit.mts`, `look-world/look-rig.mts`, `owner-calls/cost-rig.mts`.

**Lanes (3):** **finish-p04-hub** (the hub and Coast rows); **finish-p04-story** (World 1's row and frame time); **finish-p04-path**
(the walk, the doors and the hints; screens only).

**Known open items:** the onlooker's missing `catch_pass` clip (IMPROVE finding 22); `try.prefetchDunk` on since 2026-12-01 (the
41 s wait after the birth date, measured before it, needs re-measuring); the hub planters on whatever the numbers say (owner
2026-12-02).

**Owner-only choices expected:** a budget raise where a row cannot get headroom back without a visible change; anything that changes
which door a first-time player sees first.

**Risks.** The owner turned three look switches on here knowing their cost (planters, World 1 dressing, haze): a trim must not quietly
undo them. World 1's dressing is the heaviest change on record in that row.

---

## Phase 5 — Story + Venice: controls, look, sound

**Goal.** Walking, running and fighting feel the same good way in the hub, the Coast and the story; every place looks dressed and
sounds alive.

**What "done" means:**
- **Controls:** press → motion ≤ 3 frames on the rig in the hub, the Coast and the story; the floating phone stick in all three (owner
  2026-11-17); stop from a jog and turn measured with the hoops method and in the same band.
- **Camera:** 0 samples of the eye inside a solid on the Coast and story walks (`venue.camClearView` bar); the player never lost on
  arrival (the venice-arrival bar); 0 FrameGuard recentres on arrival.
- **Look:** before / after contact sheets of every district and World 1; Chapter 1's creatures and bosses no longer placeholder
  shapes where a shipped or procedural body can stand in.
- **Sound:** sound starts in 8 s of play in every place at least the control's (improve-world's counts: story 0 → 5–27); footsteps by
  surface; the ocean bed on the Coast.
- **Phase 4's rows still hold.**

**Inputs to reuse:** `docs/IMPROVE-10-PHASE-AUDIT.md` phases 5, 7, 9; `docs/LOOK-PASS-AUDIT.md` C1–C4; `docs/DEPTH-PASS-AUDIT.md` (lane L,
the world findings); `docs/SPEC-VENICE-DUALSHOCK-PAD.md`; `docs/VENICE-HUB-PLAN.md` §4 "Touch"; FEEL-PANEL "move-feel-2", "improve-world",
"look-world", "depth-light"; `docs/MOVE-FEEL-DIAGNOSIS.md` (the shared locomotion causes).

**Lanes (3):** **finish-p05-move** (the Adventure host's movement and camera); **finish-p05-look** (world dressing); **finish-p05-sound**.

**Known open items:** Chapter 1's 16 lines and the end card are agent drafts (STORY-FINISH-PLAN §4); the choice flag nothing reads yet.

**Needs an artist or composer (on the card):** creature and boss bodies and the partner-picker card art (ART-PROMPTS §3); recorded
voice for the story's lines (STORY-FINISH-PLAN §3 row 17); music (the owner's tracks).

**Owner-only choices expected:** the story's words and names (still placeholders by the owner's choice); the look of the dressed world.

**Risks.** Shared locomotion: a change in `CameraDirector`, `InputBus` or `CourtMovement` reaches the hoops modes; phase 2's gates are
re-run on any such change.

---

## Phase 6 — Sanctuary: the care loop's feel, look and sound

**Goal.** Caring for a partner in the garden feels warm and immediate: every touch is answered, seen and heard, on a phone.

**What "done" means:**
- **A `sanctuary` row** in `mobileBudget.json`, measured on the standard profile (3 runs a side), inside the phone ceiling, with its own
  guard. Today it has none; the garden rig read 251–278 draws, about twice the Coast's 136 (SANCTUARY-PLAN §7).
- **Every care action** (pet, feed, play, train) answers within 3 frames on the rig and the owner's 100 ms on a phone: the partner turns
  to you, reacts with a clip, and a care sound plays on the frame.
- **Growth shows:** each care change the save records is visible on the partner (SANCTUARY-PLAN §3.3).
- **Look:** before / after sheets of the garden at phone size; nothing on the card that is not in the shipped switches.
- **Unchanged:** `sanctuary.alignOn`, `sanctuary.alignLookOn`, `sanctuary.poleGardensOn` and the apex form stay **OFF**; the axis's
  ends stay Pole A / Pole B; names stay placeholders; the top-form pace stays the owner's (2026-12-01: `APEX_LIVES` 2, `APEX_BOND` 50,
  `APEX_HOLD_DAYS` 7); the garden pays no XP or currency.

**Inputs to reuse:** `docs/SANCTUARY-PLAN.md` (§3 design, §4 slices and bars, §7 log); OWNER-DECISIONS 2026-11-25 and 2026-12-01 (the
Sanctuary picks); FEEL-PANEL "sanctuary"; `scripts/sanctuary-tests.ts` (the visit sim); probes `sanctuary/garden-rig.mts`,
`sanctuary/page-rig.mts`; `docs/ART-PROMPTS.md` §2.

**Lanes (2–3):** **finish-p06-garden** (the row and the draw trim: "merging each creature's still parts", SANCTUARY-PLAN §7);
**finish-p06-care** (care feedback, sound); optionally **finish-p06-look**.

**Needs an artist or composer (on the card):** the three partner creatures at three stages, fruit, garden props, care sounds and
accessories (ART-PROMPTS §2a–2e).

**Owner-only choices expected:** names and palette (placeholders by his choice); exhibitions (`sanctuary.exhibitionsOn` 0 until
measured); anything that touches progression or rewards.

**Risks.** The garden's draw count; a creature trim must not change what the save records.

---

## Phase 7 — Launch sweep: launch checklist A–H all green

**Goal.** Every row of `docs/LAUNCH-CHECKLIST.md` is green on evidence, so the owner can announce.

**Today** (the checklist's own summary, refreshed 2026-11-18): A 2 done / 2 not / 3 unknown; B 6 / 2 / 1; C 0 / 8 / 0; D 3 / 1 / 0;
E 6 / 0 / 0; F 6 / 0 / 1; G 5 / 0 / 2; H 8 / 0 / 2. **Finding:** the summary counts C as 0 done, but its row C8 says **done** (the
`.env.example` row): the summary was not updated when C8 turned. Since then the owner deferred `PROD_DIRECT_URL` and the netd redeploy
("later", 2026-12-01), which C1, C5 and C6 depend on.

**What "done" means:** every row "done", each with its evidence in the row:
- **A:** the device pass (A2) on the owner's phone; page errors on a phone profile for every enabled mode (A3: 9 of the roster
  measured today); a desktop sweep (A4); the production crash log read (A6).
- **B:** a row for every enabled Babylon mode (B1: 15 of 30 today, `mobile-budget-tests.ts` prints the list); the three `knownOver`
  rows fixed or owner-accepted (B2: football and karate skinned bodies, velocitykart texture MB); real-phone memory and heat (B9).
- **C:** the ops session (OWNER-RUNBOOK), all eight items.
- **D:** the retention cron (D3, needs C4).
- **E:** green today; re-run the WCAG audit (`scripts/a11y/audit.mts`) after phases 1–6's screens.
- **F:** the home-screen standalone pass (F7), then the service-worker switch (`NEXT_PUBLIC_SW_ENABLED`) on the device result.
- **G:** the real-TV smoke (G6, `docs/DEPLOY-CHECKLIST-PARTY.md` §4) and the end screen zoomed for the couch (G7's routed part).
- **H:** the uptime monitor (H9) and the owner's `admin` role to read H3 and H7.

**Inputs to reuse:** `docs/LAUNCH-CHECKLIST.md`, `docs/OWNER-RUNBOOK.md`, `docs/DEVICE-TEST-CHECKLIST.md`, `docs/SHIP-READINESS.md`,
`docs/CAPTIONS-AUDIT.md`, `docs/DEPLOY-CHECKLIST-PARTY.md`, `docs/PENDING-SQL.md`, `docs/DB-GUARD.md`, `scripts/launch-checklist-sync-tests.ts`,
`scripts/probes/_all-modes-errors.mts`.

**Lanes (2):** **finish-p07-rows** (B1's fifteen missing rows, measured; A3 and A4 sweeps); **finish-p07-docs** (the checklist's rows and
summary kept true, the runbook's order). Most of this phase is owner steps; lanes prepare them as copy-paste.

**Owner-only choices and steps expected:** the ops session (C1–C7, including `PROD_DIRECT_URL` and the netd redeploy he deferred);
the device, home-screen and TV passes; the three `knownOver` rows (fix or accept); "TV launch = game screens only" or the full TV test
(LAUNCH-CHECKLIST blocker 5); the service-worker switch; the uptime monitor. Each is irreversible or outward-facing.

**Risks.** Most rows wait on the owner's time and devices, not code. The three `knownOver` modes are outside this pass's game scope;
fixing them is new work the owner may not want before launch.

---

## Phase 8 — Nexus: Studio in production, and publish without a deploy

**Coordinator default, flagged** (the owner picked all four Nexus items; this mapping is the coordinator's).

**Goal.** The owner edits and publishes venues from `/studio` on the live site, and players see the change without a deploy.

**Today:** `/studio` is held and unlinked (`lib/nav/reachability.test.ts`), a 404 unless `NEXUS_STUDIO_ENABLED` is on, and open only to
the `founder` and `admin` roles, read from the database on every request (`lib/nexus-studio/audience.ts`, NEX-01). Publishing is a
**reviewed JSON file** the owner commits (`lib/nexus-studio/published.ts`, NEX-02: "the merge ships it"), and nothing is published yet
(`published/index.ts`). The publish gate (keep-out, phone budget, readability) runs in the editor, at load and in CI (`publishGate.ts`,
NEX-04). Account save is built behind `STUDIO_CLOUD_SAVE_ENABLED`; its table waits on the guarded database job, which waits on
`PROD_DIRECT_URL` (owner: "later", 2026-12-01).

**What "done" means** (NEXUS-ROADMAP §2.2's definition of done):
- In production an admin opens `/studio`; a signed-in non-admin gets the same 404 a guest gets (a route test for each role, and for a
  role changed after sign-in).
- The owner publishes a venue and sees it on the mode's splash **within 60 s, with no deploy**; Unpublish removes it; Restore brings back
  the previous version. Rig proof against the real handlers, then one owner check in production.
- The publish gate runs **on the server** for a live publish, not only in the editor.
- `/studio` at 390 px: `scrollWidth` equals the viewport.

**Inputs to reuse:** `docs/NEXUS-ROADMAP.md` §2.1–§2.2, §3, §4; `docs/NEXUS-STUDIO.md` §14 (round 8: NEX-01 to NEX-06); `docs/NEXUS-STUDIO-SAVE.md`;
`docs/STUDIO-EASY-AUDIT.md`; `lib/nexus-studio/{audience,published,publishGate,cloudStore,share}.ts`; `docs/DB-GUARD.md`.

**Lanes (2):** **finish-p08-publish** (the live publication store, server gate, Unpublish and Restore); **finish-p08-ops** (the owner's
steps as copy-paste: env values, the reviewed SQL, the deploy order).

**Owner-only choices and steps expected:** the `StudioPublication` table (a schema change: stop and ask, CLAUDE.md); `PROD_DIRECT_URL`
for the guarded database job; `NEXUS_STUDIO_ENABLED` in production; studio-save's SQL and switch; the AI builder's paid-model switch.

**Risks.** A schema change and the `public/_prisma/client` trap (CLAUDE.md). A live publish reaches players without a PR, so the server
gate is the only review; a bad publish must be one tap from Restore.

---

## Phase 9 — Nexus: play-and-edit live, and phone editing

**Coordinator default, flagged.**

**Goal.** Play a mode inside the editor, change it while it runs, and do all of it by touch on a phone.

**What "done" means** (NEXUS-ROADMAP §2.4 and §2.5):
- A Tiebreak rally started in the Studio; a lamp's colour changed; the next frame shows it while the rally goes on (a frame capture
  and a rally-count probe). A mood change restarts the round and says so.
- A 2-minute play-and-edit session's network log has **no** request to `/api/sessions`, `/api/arena/*`, `/api/wallet*` or any score
  route.
- 20 layer hot-swaps leak nothing: mesh, material and texture counts return to their pre-edit values.
- At 390 × 844, no horizontal overflow on any tab; a test table of every command against its touch path (none keyboard-only); a scripted
  touch session places a stamp, moves a group, edits a colour, undoes twice and publishes. The owner does the same on his phone.
- The editor plus a running mode on the mobile tier stays under the 256 MB texture ceiling.

**Today:** NEX-05 already put the Studio on a phone (AI builder first, a thumb bar, `TOUCH_PATHS`, `scrollWidth` 390 on every track:
NEXUS-STUDIO §14.5). Left: the gizmo is mouse-sized, play-and-edit does not exist, no real-device check.

**Inputs to reuse:** NEXUS-ROADMAP §2.4–§2.5; NEXUS-STUDIO §4.1 (why the editor avoided `runMode`), §14.5; `lib/nexus-studio/{viewport,
stage,shareHandoff,phoneInspect}.ts`; `components/nexus-studio/phone-bar.tsx`.

**Lanes (2):** **finish-p09-live** (play here, edit while playing); **finish-p09-touch** (gizmo handles, touch paths, the device check).

**Owner-only choices expected:** none new (NEXUS-ROADMAP: "Nothing new"); the phone check is his.

**Risks.** `ModeHarness.ts` is shared by every mode; the session store, READY gate, watchdog and perf guard were built for a session, not
an editor. RIG-ADJACENT where a cast re-spawns.

---

## Phase 10 — Nexus: AI drafts a mode

**Coordinator default, flagged.**

**Goal.** Describe a mode in words, and the AI builds a playable draft the owner can edit.

**What "done" means** (NEXUS-ROADMAP §2.7):
- Ten fixed descriptions run against the real model: **at least 8** give a draft the sanitiser accepts **and** a scripted bot plays to
  the end. The owner plays the 10 and judges them.
- Each applied draft is one undo step; the request bodies carry nothing beyond the description and the mode data (a route test and a rig
  capture).
- User-made modes are practice only, no rewards (owner 2026-10-20, NEXUS).

**Prerequisite not built:** a data-driven mode format. Every mode today is hand-written code (NEXUS-ROADMAP §1.2, meaning 2); the design is
NEX-07, "Target Attack as data" (NEXUS-STUDIO §14.7), sized **XL** (NEXUS-ROADMAP §2.6). Phase 10 includes building its first slice: a
`StudioModeDef` for one archetype, a rules interpreter fenced off the wallet, sessions, arena, ladder and PRQ, and "a seeded scripted run
gives bit-identical scores twice".

**Inputs to reuse:** NEXUS-ROADMAP §2.6–§2.7 and §3; NEXUS-STUDIO §14.7; `lib/nexus-studio/{aiEdits,aiAccess,interpreter,scriptHost}.ts`;
`app/api/cell/venue/route.ts`.

**Lanes (2–3):** **finish-p10-format** (the mode format and its interpreter); **finish-p10-ai** (the mode vocabulary on the AI route,
after the format's first milestone).

**Owner-only choices and steps expected:** privacy §1, §2 and §3 text naming the mode requests (policy text, the owner's); the paid
model's switch; the first archetype (NEX-07 proposes Target Attack).

**Risks.** The format is XL and phase 10 is sized like the others: `assumption:` it runs past one phase and its card says so rather than
cutting the bar. A draft can be valid and dull; the vocabulary stays closed (no free code).

---

## Needs an artist or composer: the whole list

From the phases above, in one place for the cards. Everything else is built from shipped assets and procedural work.

| Need | Phase | Where it is specified | Status |
|---|---|---|---|
| Faces at play distance; jersey and shorts folds; the tee's shoulder and sleeve | 3 | ART-PROMPTS §4 | prompts written; owner: "Ask Grok" |
| A recorded net swish | 3 | FEEL-PANEL "hoops-sound" ("no CC0 net recording was found") | open |
| Commentary and story voices | 3, 5 | VOICE-LINES-NEEDED; `tools/voice/` (282 lines) | owner decided a licensed AI voice (2026-10-06); not rendered |
| Music | 3, 5, 6 | owner 2026-11-12: "the owner's own tracks" | owner |
| Creature and boss bodies; partner-picker card art | 5 | ART-PROMPTS §3 | prompts written |
| The partner creatures (3 × 3 stages), fruit, garden props, care sounds, accessories | 6 | ART-PROMPTS §2 | prompts written |
| Stepping defence clips (8) | 2 | ART-PROMPTS §1 | prompts written; GATE 0 when they arrive |

---

_How this was checked: `lib/babylon/config/mobileBudget.json` (the rows and the `profile` note's dated sentences); `npx tsx
scripts/mobile-budget-tests.ts` and `npx tsx scripts/hoops-phone-budget-tests.ts`, both run on `5be87353` on 2026-12-03; the docs named in
each row; `git log` of `lane/trim-threepoint` (`279681b0`) for 3-Point's measured worst frame; `lib/nexus-studio/{audience,published,
publishGate}.ts`, `lib/flags.ts`; `git rev-list` for `main` against `lane/finish-release`; `nproc` and `df -h /` in this container. Nothing
was run on a device, a browser or production for this file._
