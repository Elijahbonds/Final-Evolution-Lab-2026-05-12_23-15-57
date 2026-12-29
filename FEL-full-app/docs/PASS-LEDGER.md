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
