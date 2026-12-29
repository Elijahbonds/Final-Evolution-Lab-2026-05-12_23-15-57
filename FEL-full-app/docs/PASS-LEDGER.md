# The pass ledger: 30 numbered passes to the goal

Owner, 2026-12-22: "Let's number and execute the passes. You said about 30 right? Let's get it."

**The goal.** The "antithesis target" of the two owner-approved plans (2026-12-21): the FEL Product Quality Upgrade Plan
(70 numbered improvements, Phases 1–10) and the FEL vs. GTA 6 Antithesis Gap Audit (Phases 11–16). The audit scores FEL 34
of 100 today, about 51 after Phase 10, target about 87. Those scores are the audit's estimates, not playtests.

**What "done" means.** The plan's rule: an item is done only when its bar-met proof passes on real frames or a real
playthrough. A pass here ends at **built**: code merged behind a switch, tests green. **Proven** is a separate column and
needs a screen. Nothing in this ledger is proven until a row says so.

**Order.** `assumption:` the order below is the agent's, chosen so the passes a headless code session can finish come
first and the ones that need Blender, a phone or the owner's eye come when those are to hand. The owner can reorder it.

## Before the ledger

| What | Where | State |
|---|---|---|
| Quality Phase 1: Core Feel & Quick Wins (#1–#6) | PR #848, merged | built, switches off; not proven |
| Movement, venues, gameplay mechanics passes | PR #835, merged | built; overlap Phases 3–5 but not built to the numbered items |
| Board sports fun pass (not one of the 70 items) | PR #845, open | built; not proven |

## The quality plan: passes 1–9

| Pass | Plan phase | Items | Built | Proven |
|---|---|---|---|---|
| 1 | Phase 3: Combat Feel | #13–#18, #66, #67 | built 2026-12-22, `lane/quality-wave1`; 7 switches, all off | no |
| 2 | Phase 4: Basketball & Court Feel | #19–#24 | built 2026-12-22, `lane/quality-wave1`; all switches off. Open: #22 random presser 16.0% against a 15% bar; #24 stop plant and timing not retuned | no |
| 3 | Phase 6: Audio & Mix | #31–#36 | built 2026-12-22, `lane/quality-wave2`; 9 switches, all off; nothing heard. Open: loudness target unmeasured; perfect/early plant layers have no caller | no |
| 4 | Phase 7: Glassy UI/UX & Onboarding | #37–#42 | partly, 2026-12-22, `lane/quality-wave1`: glass behind `ui.glassMenus` (off), text sizes, signed-out path, plain words, empty screens. Open: #41 route merge (proposal), 17 flagged rewrites in `COPY-FLAGS-PASS4.md` | no |
| 5 | Phase 9: Progression & Retention | #48–#52, #61, #69 | built 2026-12-22, `lane/quality-wave1`; 5 switches, all off, device storage only. Open: account-side storage needs a schema change; the player card has no 3D look | no |
| 6 | Phase 8: Mirror & Coaching Loop | #43–#47, #59, #60, #62 | partly, 2026-12-22, `lane/quality-wave2`; 8 switches, all off. Open: #43 the Mirror opens the camera for under-18s today by a recorded decision (owner's call; `MIRROR_CAMERA_ADULTS_ONLY`, unset); #62 has no 3D view; #47 coach-side storage needs a schema decision; food figures need a check | no |
| 7 | Phase 5: Environments & Lighting | #25–#30, #68 | built 2026-12-22, `lane/quality-wave2`; 9 switches, all off; nothing seen. Open: "crowd fan v14" not found under that name; phone sweeps owed with each switch on | no |
| 8 | Phase 10: Performance & QA Gate | #53–#58, #70 | tools only, 2026-12-22, `lane/quality-wave2`; 2 switches, both off; no proof taken (`docs/QA-GATE-RUNBOOK.md` has one command per proof). Arena streaming (#55) not built | no |
| 9 | Phase 2: Characters & Avatar Builder | #7–#12, #63–#65 | partly, 2026-12-23, `lane/quality-wave6`: tab tools, one height source, a rig-safe headband; 3 switches, all off. The item texts for #7–#12 and #63–#65 are not in the repo, so #8, #10, #11, #65 are not built; #63/#64 need Blender (`docs/CHARACTERS-ART-BRIEF.md`) | no |

Pass 9 is last on purpose. #63 and #64 are an in-house Blender re-sculpt and new skinning, judged by eye against four named
games: a code session can build the builder tabs, the heights and the rig fixes (#7, #9, #12), not the sculpt.

## The expansion: passes 10–29

The audit's Phases 11–16, each split into passes of the usual size. The audit says each needs the owner's GO before it
starts, and that they come after the quality plan.

| Pass | Audit phase | The pass |
|---|---|---|
| 10 | 11: Open-world dressing and traversal | A repeatable dressing kit; one Lanternside district to final art. Built 2026-12-23, `lane/quality-wave3`: the kit (18 piece kinds) and Crossroads Court dressed; 2 switches, both off; nothing seen; no phone sweep at Crossroads. |
| 11 | 11 | The other districts dressed; interiors. Built 2026-12-23, `lane/quality-wave4`: ten more districts in data and dressing for the 23 existing rooms; 2 switches, both off; no new rooms; nothing seen; phone sweep owed. |
| 12 | 11 | The traversal kit: climbing, parkour routes, super-jump, hover boards. Built 2026-12-23, `lane/quality-wave3`: climb, vault, super-jump, hover board; 4 switches, all off; stand-in clips; no wall-run; nothing felt. |
| 13 | 12: Living world | City people react to the player and remember them. Built 2026-12-23, `lane/quality-wave3`: reactions and device memory; 3 switches, all off; no wave clip (a turn stands in); reputation not connected yet; nothing seen. |
| 14 | 12 | Reputation and Rivalries (the clean stand-in for wanted levels). Built 2026-12-23, `lane/quality-wave3`: device-only ledger, 8 rivals, card on Train; 3 switches, all off; every number a guess; cross-device needs a schema decision. |
| 15 | 12 | Tournament Hype and world events, heroic and mentor. Built 2026-12-23, `lane/quality-wave4`: hype calendar, four world events, reputation connected to city people; 3 switches, all off; event props not drawn; nothing seen. |
| 16 | 13: Magical combat in the world | Elemental skill trees. Built 2026-12-23, `lane/quality-wave4`: 8 trees of 9 nodes, bounded effects, free refund, save field additive; 1 switch, off; names and numbers are drafts. |
| 17 | 13 | Shield breaks, ring-outs, light-burst KOs as win conditions. Built 2026-12-23, `lane/quality-wave4`: posture, aura, knockback, ring-out, one result record, air follow-up; 8 switches, all off; the ring is not drawn in the scene; nothing felt. |
| 18 | 13 | Roaming encounters and co-op challenges. Built 2026-12-23, `lane/quality-wave5`: five roaming groups, four challenges (the AI partner is the second player; two-human co-op not built); 2 switches, both off; nothing played. |
| 19 | 14: Shared hubs and social world | An authoritative shared-hub server: many players in one place, reconnects. Proposal written 2026-12-23: `docs/PROPOSAL-19-SHARED-HUB-SERVER.md`; waits for the owner. |
| 20 | 14 | Crews and the social layer. Design and a crew card over the existing squads, 2026-12-23, `lane/quality-wave5`; 3 switches, all off. `docs/DESIGN-CREWS-SOCIAL.md` §7 lists eleven safety findings in existing code, unfixed, for the owner. |
| 21 | 14 | Live tournaments and spectator arenas. Built 2026-12-23, `lane/quality-wave6`: a tournament model and a solo bracket against existing rivals; 2 switches, both off. Live tournaments and spectators are a design only (`docs/DESIGN-TOURNAMENTS-SPECTATORS.md`). |
| 22 | 14 | Teen-safe moderation: chat limits, reporting. Proposal written 2026-12-23: `docs/PROPOSAL-22-TEEN-SAFE-MODERATION.md`; waits for the owner. |
| 23 | 15: Story and multiverse | Chapter 2. Audited and six gaps fixed behind `advStory.chapter2Polish` (0), 2026-12-23, `lane/quality-wave5`; the chapter stays off by the owner decision of 2026-12-22; see `docs/CHAPTER-2-READINESS.md`. |
| 24 | 15 | Chapter 3 and side stories, rivals and mentors. Scaffold 2026-12-23, `lane/quality-wave6`: a side-story system, two draft side stories, a ten-beat Chapter 3 draft with every line an open slot; 2 switches, both off. No approved outline exists (`docs/CHAPTER-3-AND-SIDE-STORIES.md`). |
| 25 | 15 | The Coast and islands as story ground. Built 2026-12-23, `lane/quality-wave6`: ten named Coast places with anchors, three activities; 2 switches, both off; no new art (`docs/COAST-AND-ISLANDS.md`). |
| 26 | 15 | The other worlds and planets. Framework 2026-12-23, `lane/quality-wave7`: a world as data with a lint, a registry and a keeper, and one stand-in proving world of plain boxes; 1 switch (`worlds.proving`), off. No planned world, name, art or story was made; continents and planets still need streaming and the ship (`docs/WORLDS-AND-PLANETS.md`). |
| 27 | 16: Platform scale | A proven WebGPU route. Route built, NOT proven, 2026-12-23, `lane/quality-wave6`: probe, fallback, allow list (threepoint proposed), proof tools; switch off. No frame has run on WebGPU. |
| 28 | 16 | World audio: district ambience, weather sound, in-world radio. Built 2026-12-23, `lane/quality-wave5`: district beds, weather sound, radio as a level controller over the soundtrack; 3 switches, all off; nothing heard. |
| 29 | 16 | World streaming and memory on phones; the native or streaming decision. Proposal written 2026-12-23: `docs/PROPOSAL-29-PLATFORM-STREAMING.md`; waits for the owner. |

## The close: pass 30

| Pass | The pass |
|---|---|
| 30 | The proof pass: every built item played on real frames, each "Proven" cell filled or the item reopened |

Passes 19, 22 and 29 hold decisions only the owner can make (a server that costs money to run, moderation policy, the
platform). They stop at a proposal until those are answered.

## Wave 8 (2026-12-28, branch `lane/quality-wave8`): loose ends of passes 3, 4, 6, 8, 15, 16, 17, 18, 24, 25, 26, 28

Built, every switch still 0, no new knob. Details are in the "quality pass 30" section of `docs/FEEL-PANEL.md`.

- **Pass 17:** the ring is now drawn in the scene (`advWin.ringOut`); fight results show on the chapter end card and the Battle Royale end screen (`advWin.result`); element weakness feeds the aura (`advWin.shield` + `advSkills.trees`). This replaces row 17's "the ring is not drawn".
- **Pass 24:** side-story tracker on the pause screen and a side-story end card (`advStory.sideStories`).
- **Pass 15:** World Event props and hype posters drawn with the dressing kit (stand-in shapes, not art).
- **Passes 18/26:** roaming uses a registered world's zones (`worlds.proving` + `advRoam.encounters`). **Pass 25:** the Coast marker is in the place guard; with `coast.events` on the place is one draw over (finding, not fixed).
- **Pass 6:** capture-guide trust caps the result cards and the reveal; Athlete Brain 3D view; iPhone level-check button; the coach-rows read for the muscle map is built but not connected (owner decision: who may get it).
- **Pass 3:** plant layers called from the 1v1/3v3 jumper landing; crowd swell fed from eight more modes; a loudness measuring script (never run). **Pass 8:** arena streaming (#55) is a design note with three options, not code.
- **Pass 4 regression fixed:** the 404 page is public and static again (`scripts/not-found-tests.ts` forbids a session read there); four assertions of the wave 1 test that pinned the session read were removed.
- **CI scripts, first run:** 224 of 238 pass when run one by one; the other 14 need a database, `.env.example` or a helper process the sandbox blocks. The runner `scripts/ci-suite.ts` itself cannot run in the sandbox.

Pass 30 (proof on real frames) is still not started.

## Wave 9 (2026-12-28, branch `lane/quality-wave9`): the owner's eight answers of 2026-12-28 (`docs/OWNER-DECISIONS.md`)

- An element advantage counts once against an aura (wave 8's second multiplier removed).
- The muscle map's coach rows are read for verified adults only, and only once `mirrorLoop.strainMap` ships at 1 (a feel-panel override gives the device-only map).
- The iPhone level-check button stays; the old "never prompts" test is reworded and a new one pins that the request happens only inside the tap.
- Arena streaming (#55) is built as late dressing for one pilot, Free Run, behind `perf.lateDressing` (0). It pops in on one frame; nothing is measured.
- The two child-safety fixes are on their own branch, `lane/safety-coach-thread-party-text`, off `lane/finish-release`.

## Pass 30, the local leg (2026-12-28, branch `lane/quality-wave9`): started; nothing proven on real frames

**The short answer: no "Proven" cell above changes.** The ledger's rule is proof on real frames or a real playthrough.
This session could produce neither, and the reason is the machine's sandbox, not the code:

| What a real-frame proof needs | What happened here |
|---|---|
| The app served on `127.0.0.1:3000` | A process may not listen on a port in this sandbox (measured: `listen` fails with EPERM). No dev server, no `next start` |
| A browser to draw the frames (`scripts/qa/capture-shots.mts`, `webgpu-proof.mts`, `measure-loudness.mts`) | No Playwright browser is installed, and every one of those scripts needs the server above |
| A phone (#53, #70), ears (pass 3, 28), Blender (pass 9), the owner's eye | Not something a code session has |

So no switch was turned on in a running game, no screenshot was taken, and no frame time was read. **No shipped switch was
turned on in committed code.**

### What was run, and what it says

| Check | Result |
|---|---|
| `tsc --noEmit` | clean. It needs `NODE_OPTIONS=--max-old-space-size=10240` on this branch: at node's default heap it runs out of memory at 4 GB. A finding for whoever runs the gate |
| `vitest run` | 36,012 passed, 62 failed: the standing 62 in the same 14 files (they need `tsx`'s helper process, `.env.example` or a database, all blocked here) |
| Every `scripts/*-tests.ts`, one by one (`node --import tsx`; the runner `scripts/ci-suite.ts` cannot start here) | 224 of 238 pass, the same count as wave 8. The 14: ten need a database (`arena`, `coach-store-db`, `creative-card`, `economy`, `ledger`, `m2`, `m3`, `m4`, `prq`, `wallet`), `env-example` cannot read `.env.example`, and `avatar-pose`, `full-picture`, `move-feel` start a helper process the sandbox blocks |
| `scripts/qa/budget-table.mts` (#55, offline) | Runs. It prints the per-mode phone rows as measured on 2026-10-14 (not re-measured), `velocitykart` over the phone texture ceiling, and the six look effects (#25 to #30) as "measured no" |

### One thing measured: #55, late dressing (the Free Run pilot)

`lib/babylon/visual/freeRunDressing.pass30.measure.test.ts` (new) times the dressing's own build on the main thread, the
one call the mode makes with `perf.lateDressing` 0 against the sliced build it makes at 1. Node 26, a NullEngine, the real
clock, the median of seven builds a row. **This is a floor for the CPU work on a desktop machine. It is not a frame on a
screen and not a phone**: nothing is uploaded to a GPU, no shader is compiled, no shadow is baked.

| Track | Tier | Props | One call, first build | One call, after | Sliced: work | Sliced: frames | Longest frame | Longest step |
|---|---|---|---|---|---|---|---|---|
| neon-rooftop | desktop | 30 | 17.7 ms | 3.9 ms | 3.7 ms | 1 | 3.3 ms | 1.7 ms |
| neon-rooftop | mobile | 10 | 1.1 ms | 1.1 ms | 1.1 ms | 1 | 1.1 ms | 0.4 ms |
| hydro-dam | desktop | 28 | 10.0 ms | 5.7 ms | 5.1 ms | 2 | 4.0 ms | 1.7 ms |
| hydro-dam | mobile | 10 | 1.8 ms | 2.9 ms | 1.7 ms | 1 | 1.7 ms | 0.4 ms |
| freight-terminal | desktop | 31 | 13.1 ms | 2.7 ms | 2.5 ms | 1 | 2.5 ms | 0.6 ms |
| freight-terminal | mobile | 11 | 1.2 ms | 1.1 ms | 1.1 ms | 1 | 1.1 ms | 0.3 ms |
| sunken-temple | desktop | 32 | 8.3 ms | 2.7 ms | 2.6 ms | 1 | 2.6 ms | 0.6 ms |
| sunken-temple | mobile | 11 | 1.0 ms | 0.9 ms | 0.9 ms | 1 | 0.9 ms | 0.2 ms |

What it says, and no more than that:

- On the phone tier the whole dressing is 10 or 11 props and about 1 to 3 ms of main-thread work here. The runbook's own
  rule for this switch is "if it reads a few milliseconds, the switch saves nothing worth a pop and should stay 0". Even
  at ten times slower on a phone that is 10 to 30 ms taken off READY, against a pop. **This leans toward leaving
  `perf.lateDressing` at 0 for Free Run.** It does not settle it: the GPU upload, the sign material's first shader compile
  and the shadow re-bake are not in the number, and only a phone's PERF report has those.
- The 3 ms budget barely slices this dressing: it lands in one or two frames here. On a slower device the same work would
  spread over more frames; that is the design, and it is unmeasured.
- The first build on a cold page costs 8 to 18 ms on the desktop tier here (the code's first run), four times a warm one.
  A player's first load is a cold one.

### Proven, and still unproven

| Passes | Built items | Proven on real frames | What the local run adds | What each still needs |
|---|---|---|---|---|
| 1, 2 (combat, court feel) | pass 1's 7 switches and pass 2's | no | Their tests pass | A playthrough with each switch on; #22 and #24 are still open |
| 3, 28 (audio, world audio) | 12 switches | no | Their tests pass | To be heard; `measure-loudness.mts` has never run (it needs the server and a browser) |
| 4 (UI) | `ui.glassMenus` and copy | no | Their tests pass; the 404 page guard passes | A screen: `capture-shots.mts` before and after |
| 5, 14, 15 (progression, reputation, events) | 11 switches, device storage | no | Their tests pass | A playthrough; the account-side storage decision |
| 6 (Mirror and coaching) | 8 switches | no | Their tests pass, the wave 9 adults-only read among them | A camera on a real device; `MIRROR_CAMERA_ADULTS_ONLY` is the owner's to set |
| 7 (environments and lighting) | 9 switches | no | Their tests pass; the budget table still shows all six look effects unmeasured | A phone sweep with each switch on (#53), and the eye |
| 8 (performance and QA gate) | tools, `perf.lateDressing` | no | **#55 measured headless (above)**; the budget table runs | #53, #54, #56, #57, #58, #70: every one needs the server, a browser or a phone |
| 9 (characters) | 3 switches | no | Their tests pass | Blender for #63 and #64; the missing item texts |
| 10 to 13, 25, 26 (districts, traversal, city people, Coast, worlds) | 14 switches | no | Their tests pass | To be seen and walked; a phone sweep per district |
| 16 to 18 (skill trees, win conditions, roaming) | 11 switches | no | Their tests pass, the wave 9 "advantage counts once" among them | To be played |
| 20, 21, 23, 24 (crews, tournaments, chapters) | 8 switches | no | Their tests pass | To be played; the eleven safety findings of pass 20 (two are fixed on `lane/safety-coach-thread-party-text`) |
| 27 (WebGPU) | route, switch off | no | Its tests pass | `webgpu-proof.mts` on a real GPU: no frame has ever run on WebGPU |
| 19, 22, 29 | proposals | n/a | n/a | The owner's answers |

"Their tests pass" means the suite above is green for them. It is the bar for **built**, which they already met. It is not
proof, and it moves no cell.

### To carry pass 30 on, outside this sandbox

1. Serve the app locally and run `docs/QA-GATE-RUNBOOK.md` top to bottom: #56 screenshots first (one capture with every
   switch 0 as the approved set, then one per switch).
2. Free Run on a phone, `perf.lateDressing` 0 and then 1, three reads each: the runbook's "Late dressing" steps. The table
   above is the number to beat.
3. `measure-loudness.mts` for pass 3.
4. `webgpu-proof.mts` for pass 27.

## Wave 10 (2026-12-28, branch `lane/quality-wave10`): pass 12's missing wall-run

Built, not proven: nothing was played or seen. Row 12 above says "no wall-run"; this is it.

- **The wall-run and the wall-jump** (`lib/adventure/traverse/traverseWallRun.ts`, in the kit through `traverseHook.ts`), behind the
  new switch `traverse.wallRun` (**0**), in its own knob group "Traversal · wall-run (wave 10)" with two numbers
  (`traverse.wallRunSec` 0.9, `traverse.wallJumpApexM` 1). In the air at 5 m/s or more, beside a face at least 1.2 m above the feet
  and within 0.7 m, with the stick held, the body runs along it: level at first, sinking faster the longer it lasts, for at most
  0.9 s. JUMP leaves the wall: away from it, on along it, up by at most 1 m. One wall an airtime, so walls cannot be chained
  upward; a run never gains height. Every number is a guess.
- **Measured (headless, the real movement sim, a yard with one wall):** a scripted run takes one wall-run and adds no height to the
  jump; a wall-jump carries the body 0.82 m clear of the wall; two minutes of random input at a 40 m wall with every traversal move
  on: 29 wall-runs, 27 wall-jumps, never in the wall, under the ground or out of the world, and the most one airtime gained was
  4.70 m against a cap of 8.67 m.
- **A pass 12 defect, found and fixed only where the wall-run is on.** With any traversal switch on, a jump pressed on landing lost
  all its run (measured: 15.7 m/s to 0): the solid rule read the body's own floor as a face, because a fast fall's last air step
  carries the feet under the floor before the sim lands it. The fix is in `traverseHook.ts`. It is applied only with
  `traverse.wallRun` on, because pass 12's own fuzz test pins its stop count ("> 10"; it reads 7 with the fix) and existing tests are
  not edited here. **So pass 12's four switches without the wall-run still have the defect.** Applying the fix to them needs that one
  assertion in `lib/adventure/traverse/traverseHost.test.ts` re-measured.
- **Not built:** no pose for the wall-run (the body shows the sim's own air clip); no scripted route uses it (`traverseRoutes.ts`);
  grapple, mounts and partner flight (audit Phase 11) are not started.
- **The height cap grows by the wall-jump's rise** (`wallRunGainCap`, 1 m) when the switch is on. Nothing in the city was checked
  against the larger cap.

## Wave 11 (2026-12-28, branch `lane/quality-wave11`): pass 25's draw-count finding on the Coast

Built, not proven: nothing was seen.

- **The finding (wave 8):** the Coast's place counts 87 draws of 87, so `coast.events`' one marker has no room (88).
- **A draw freed, behind `coast.postsInDeck` (0):** the dock's and the bridge's posts are built as boxes inside the decks' one
  mesh, tinted dark through the vertices, not drawn as a second thin-instanced mesh with its own material
  (`lib/adventure/coast/zoneView.ts`). Measured headless: one mesh and one material fewer, the same triangles, every post where it
  stood. With it on the place is 86, and 87 with the marker.
- **Not done:** `scripts/coast-zone-budget-tests.ts` still counts 7 fixed draws whatever the switch says (an existing guard, not
  edited here). The day both switches ship on, its `FIXED_DRAWS` has to read this one.
- **To look at:** the posts wear the plank texture tinted dark, not the flat brown. Whether that reads as the same posts is unseen.

## Wave 12 (2026-12-28, branch `lane/quality-wave12`): pass 5's player card look (#51)

Built, not proven: nothing was seen.

- Row 5 says "the player card has no 3D look". The card now can draw **a small figure of the look** beside the build label, behind
  `progress.playerCardFigure` (0, its own knob group): skin tone, hair by its style (all 35 catalogue styles map to one of six
  shapes), top, shorts, shoes, headwear, wristband and the jersey number (`lib/progress/playerCardFigure.ts`,
  `components/progress/player-card-figure.tsx`).
- **It is a drawing, not the 3D body.** The builder page keeps one engine; a second for a card would cost a phone a whole scene. A
  still taken from the builder's own canvas would be the real 3D look and needs a screen to check. So #51's "the card renders the
  current builder look" is met by a drawing of it, and row 5's line stays open for the 3D still.
- No personal details: the figure is made only from the card's own fixed fields; a look with no skin tone or hair colour is drawn in
  a flat grey, never a guessed one. It is drawn on the device and is not part of what a share sends.
- With the switch 0 the card's markup is exactly what it was.

## Wave 13 (2026-12-28, branch `lane/quality-wave13`): the wall-run's pose

Built, not proven: nothing was seen.

- Wave 10's wall-run shipped with no pose. While the feet are on a wall the body now plays the free-runner's sprint, looped
  (`lib/adventure/traverse/traverseWallLook.ts`, asked for by `traverseMount.ts`), and hands back to the movement view's own clip
  when the run ends. The wall-jump and the fall are the movement view's own air clips. No new switch: it acts only with
  `traverse.wallRun` on.
- **There is no wall-run clip in the library** in the open world's scope, so this is a borrowed clip, upright, with no lean into
  the wall. A real one is an art ask, with the mantle and the vault pass 12 already listed.
- Still not built: a scripted route that uses the wall-run (`traverseRoutes.ts` and its test pin the route list).

## Wave 14 (2026-12-28, branch `lane/quality-wave14`): the grapple (audit Phase 11)

Built, not proven: nothing was played or seen.

- **The grapple** (`lib/adventure/traverse/traverseGrapple.ts`, in the kit through `traverseHook.ts`), behind the new switch
  `traverse.grapple` (**0**), in its own knob group with three numbers (range 14 m, tallest ledge 9 m, pull 18 m/s). A LOCK press
  aims along the stick; the first face ahead in range whose top is 2.4 to 9 m above the feet, with room to stand on it, pulls the
  body in a straight line to the lip, and it steps over the edge and stands. From the ground or the air. It only ever ends
  standing; there is no swing and no release in mid-air.
- **Measured (headless, the real movement sim, a ringed yard):** a press in front of a 6 m building ends standing on its roof; a
  14 m tower is refused from the ground (past the cap) and reached from the building's roof; a thin fence and the no-go ring are
  never anchors; two minutes of random LOCK, JUMP and DASH with every traversal move on took 30 grapples and never ended under the
  ground, out of the world or on its edge.
- **What a screen will say first:** NO LINE IS DRAWN. The body is pulled by nothing the eye can see. The line is a view to build
  with a screen to hand. The pose is the climb's two borrowed clips.
- **It opens the rooftops.** With the switch on, any top within 9 m of the feet with room to stand can be stood on, roof to roof.
  Whether every roof in the city is somewhere the player should be, and can get down from, was not checked against the city's
  data. `assumption:` LOCK is free in the hub and the city (nothing to lock on to there).
- **Still not built of the audit's Phase 11 list:** fantasy mounts or partner flight in the city (the Coast has riding, wave 2 of
  the open-world pass), energy boards beyond the hover board, enterable interiors beyond the 23 rooms.

## Wave 15 (2026-12-28, branch `lane/quality-wave15`): pass 6's Athlete Brain, the personal records (#62)

Built, not proven: nothing was seen.

- #62 asks for "personal records, movement screen findings, workout notes and coaching cues as a connected map". The brain had one
  personal record (the kept screen's best jump). Behind `athleteBrain.records` (0, its own knob group) it now also shows the bests
  the device's own stores hold (`lib/mirror-loop/brainPrs.ts`): the best kept set per Mirror movement (by that movement's own
  headline and direction: clean reps up, things to fix per rep down), the longest logged session per workout area, and the most
  sessions logged in one week.
- The brain's two rules hold, tested: each is one point, once; its links are only to the saved record or records it was read
  from; tapping one opens the session that set it. A best needs two entries to be a best of something.
- Nothing new is stored, sent or read. With the switch 0 the brain is exactly what it was.
- **Still open on row 6:** #43 (the Mirror camera for under-18s: `MIRROR_CAMERA_ADULTS_ONLY`, the owner's to set), #47
  (coach-side storage needs a schema decision), the food figures' check. The 3D view's look is a stand-in.

## Wave 16 (2026-12-28, branch `lane/quality-wave16`): partner flight on the Coast, measured and fenced (audit Phase 11)

Built, not proven: nothing was seen.

- The audit's Phase 11 lists "fantasy mounts or partner flight". The Adventure already has both (a creature carries you from its
  rideable stage and flies from its flyable stage), and the open-world pass let riding through on the Coast behind
  `coast.rideRule` (0) with the note "flight presses passed through while riding but untested". This wave is the test.
- **Measured on the real host (`lib/adventure/coast/zoneFlight.test.ts`):** mount, JUMP twice, hold up: the pair flies. A level
  flight lasts 13.6 s and covers 161 m, then the mount's stamina ends it and the pair comes down and swims where it lands. Held
  up all the way it reaches 82 m. Flying from the Landing to Palm Key, coming down and getting off works.
- **A hole found and closed.** The zone's edge is a wall on the ground and nothing in the air: a flight north from Gull Key left
  the zone, came down on the 2 m "wall" the world answers outside it, walked about there with nothing drawn, and could not get
  off. `ZoneRide.fence` (called by the mode after each frame while riding) puts a pair found outside back where it last was inside,
  and on the ground there if it had come down. With it, a flight held at each edge of the map for a minute never leaves.
- No new switch: the fence is part of riding, which ships off.
- **Not seen:** the rider on a flying mount, the camera at 82 m, the sea plane and the sky from up there, the streaming at flight
  speed. **Not built:** a partner in the hub or the city (neither has one), so no mount or flight there.

## Wave 17 (2026-12-28, branch `lane/quality-wave17`): the grapple's line

Built, not proven: nothing was seen.

- Wave 14's grapple pulled the body with nothing drawn. The hub now draws **one thin unlit line** from the player's chest to the
  lip for the length of the pull (`lib/adventure/traverse/traverseGrappleView.ts`; three one-line calls in `VeniceHubMode.ts`).
  One mesh, one material, no texture; one draw while a grapple is on, none otherwise. No new switch: nothing is registered with
  `traverse.grapple` 0.
- A stand-in: a straight line with no hook, no hand pose and no sag. Its thickness and colour are guesses.
- The Venice hub's place budget was not re-counted for the one extra draw while a grapple is on.

## Wave 18 (2026-12-28, branch `lane/quality-wave18`): the grapple against the real city

Measured headless, not seen. A test only: no source file changed.

- Wave 14 said the city's data had not been checked for roofs the grapple opens. Checked the way pass 12 checked the climb and the
  super-jump (the city on a 2 m grid; everything reachable from the square, then everything that can reach it again):
  **no trap**: every place the kit with the grapple can reach can get back to the square.
- **How much roof it opens:** pass 12's kit reaches 7,251 roof cells (4 m² each), the highest 6 m. The grapple from the ground:
  16,774, the highest 9 m. From the top of a plain jump: 23,930, to 11 m. From the top of a full super-jump: 34,898, to 22 m.
  That is up to about five times the roof, and the owner has seen none of it from up there.
- The real kit with the grapple, the wall-run and pass 12's four moves, driven at random in three districts for a minute each:
  24 grapples, never under the ground, out of the world or on its edge; the highest it stood was 11 m.
- Still unchecked: what is DRAWN on those roofs (a roof nobody was meant to stand on may have no top face or no art), and the
  camera up there.

