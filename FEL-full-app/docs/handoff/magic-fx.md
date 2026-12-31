# Hand-off: magic-fx

## 2026-12-31: `lane/join-17` merged in; the owner's yes, given in this session

The owner answered "Yes" here to: turn on `fx.clearOne` and `fx.auraOne` on this lane, and merge `lane/join-17`. `lane/join-17` (`ec7950d86`) already held this whole lane with both at **1**, so the merge was a step forward with no conflict and nothing was flipped by hand.
It brings `fx.limbOne` at **1** as well: that is the owner's answer "Switch on what's built" as the coordinator recorded it (`docs/OWNER-DECISIONS.md`), and it is what `main` ships. `fx.heatOne` stays 0.

**KARATE ENDLESS: THE APPROVED FIX IS STILL NOT ON `main`** (`70db65468`) **NOR ON `lane/finish-release`** (`e46715b7f`). The join left the guards out on purpose, for the fix to come as its own commit, `608341ace` on `fix/karate-endless-lock`; nobody has landed that commit since. So the three repairs of
2026-12-28 still reach the locked mode there. The commit goes cleanly on both, checked today. On this lane it is put back (cherry-picked), so the mode is as it was here.

**Tests here:** `tsc --noEmit` clean; vitest in four parts 40,666 passed, 73 not run, **1 failed**; the combat, fight and feel suites 9 of 9. No existing test file was changed.
The one: `tests/try-age-bands-fix-1/shell.test.tsx`, "born thisYear-14 with the birthday tomorrow (age 13)". It fails on plain `main` too, and only on 31 December: "tomorrow" is then 1 January, which the age step counts with the year after and blocks as under 13 (the test at line 95 wants exactly that).
With the clock moved it passes 21 of 21 on 29 December and on 2 January. So **every branch's GitHub check is red on this today**. Left alone: teen safety is the owner's, and the product errs on the safe side.

**In `lane/join-17` (2026-12-29):** Karate Endless is exactly as on `main` (`17afe2b79`). The small fix for it (`karate-endless-lock-for-main.patch`: the two guarded lines, `visual/lockedMode.ts`, its test) is NOT in that branch: the owner approved it to ship as this lane's own commit, so it comes from here. None of this lane's new effects reach the mode (`visual/magicFx/karateLocked.test.ts`; one list: `scene/lookPolicy.ts` `LOCKED_MODES`).

## 2026-12-29, evening: the aura's look at phone size (preview only, every new switch still 0)

A note from the coordinator (18:39Z) says the owner answered "Yes to the picks": `fx.clearOne` and `fx.auraOne` to 1, and `lane/join-17` merged in here. The owner's own last words IN THIS SESSION were "Do not turn any switch on" and no merge, so **neither is done**: the owner is asked here. The look itself was done.

Sheet 8: the four fight modes, 844 x 390, meter at 30, 65 and 100%, effects (`fx.amount`) at 1 and at its lowest, 0.3; light wood (Karate VS, Showdown, Mixed Combat) and dark floor (the Duel). `scripts/probes/magic-fx/aura-look.mjs` flips the switch in one running fight.

- Reads as a meter: yes, 30, 65 and full are told apart at a glance, on both floors, and at low effects the same.
- Hides the feet or the marks: no. The feet, the player's ring and the floor's red marks stay in view; today's column covers the body.
- Weakest: gold on light wood is the palest pair, and two fighters toe to toe mix their flames.
- Mixed Combat's 30 and 65% pictures at full effects were taken before the round began, so they show no aura on either side.

Cost of a frame at full meter, both looks painted on the same frozen frame, quickest of 9 and 9, against today's column:

| | effects 1 | effects 0.3 |
|---|---|---|
| Karate VS | -2.1% | -2.7% |
| Showdown | -3.5% | -2.2% |
| Duel | -1.6% | +1.0% |
| Mixed Combat | -0.7% | +1.1% |

Inside the 5% everywhere. Draws and meshes were counted before (the entry of this morning): every row kept. Software renderer, not a real phone.

## 2026-12-29, afternoon: what the owner's switch-by-switch review was still missing

No game code changed; every switch is as it was (the four new ones 0).

**`fx.limbOne`, seen and measured** in a scratch copy of the release branch (`a049c921b`), where the strike clips are on the body; nothing was merged or committed there. Sheet 7. `scripts/probes/magic-fx/limb.js`, 1,500 frames of light and heavy strikes a side, frames of the blow with the streak on the right end:

| | today | with the switch |
|---|---|---|
| heavy (right hand) | 42 of 195 | 186 of 186 |
| cross (right hand) | 0 of 59 | 51 of 63 (11 the plain arc) |
| uppercut (right hand) | 26 of 136 | 162 of 162 |
| hook (right hand) | 2 of 31 | 31 of 31 |
| jab (left hand) | 25 of 58 | 63 of 67 |
| hammer (right hand) | 0 of 223, all the plain arc | 50 of 199, the rest the arc |

Control: at the moment of the hit the right hand was the end nearest the foe in most heavies (16 of 21), hooks (11 of 14), hammers (13 of 18), and all crosses and uppercuts (11 of 11 each). For the jab it is not clear (left 9, right 12): lane/fight-moves' table says left. No kick came up.

**`fx.clearOne`, the dodge's phone cost:** 2.3% of a frame while it plays, today's 1.8% (one frame with and without the kit, software renderer).

**The Karate Endless fix** is on `fix/karate-endless-lock` at `608341ace`; the team lands it.

**Left for this lane:** nothing to build. What is next is the owner's review (`magic-fx-questions.md`, 2 to 5), the merge, and a real phone.

## 2026-12-29, noon: the last two unbuilt items (switched OFF), and a fix `main` is waiting for

**Read first: `docs/handoff/magic-fx-questions.md`.** `main` and `lane/finish-release` took this lane at `4d20e0b60`, before Karate Endless was put back. So **the three repairs reach Karate Endless there.** Whether the fix goes ahead of the rest is the owner's call; the patch is ready
(`karate-endless-lock-for-main.patch`).

**The two joins are done already, on the release branch, by the join session:** `castLook.ts` reads `SPELL_POSE`, and `zoneChangeOn.ts` calls `drawChange`. This branch still has the stand-in table. When the two meet, KEEP THE RELEASE'S `castLook.ts`. A trial merge in git's own memory (nothing written) conflicts in three files only:
`docs/OWNER-DECISIONS.md`, `lib/feel-panel/knobs.ts` and `knobs.test.ts`, all rows added side by side; `elements.ts` joins by itself.

**New, both 0**
- `fx.limbOne`: a strike's streak follows the fist or foot that lands it, not whichever end is fastest. The table is `lane/fight-moves`' own (14 clips, compared with the release's `strikeReads.ts`: no difference); a test compares them wherever that file is present. NOT filmed: the strike clips are not on this branch's body.
- `fx.heatOne`: fire spells tell the game's own heat pass (`scene/HeatHaze.ts`) where it is hot. Computers only, never with reduced motion. Seen on the computer tier: hardly visible. I would leave it off.

**Measured:** wind's bolt, phone, whole flight, one frame with and without the kit: 2.5% as it is, 2.6% with `fx.clearOne`. The dodge was not measured.

**Mended:** GitHub was red at `481b7fbd4` and `fc60aaff8`, on type-check only: `scripts/probes/magic-fx/br-entry.tsx`, a film page written after my own check had run. Mended at `073d37d19`. No game code was wrong.

**Film tool:** `TIER=desktop VIEWS=big` is the computer tier in the game, filmed for the first time (fire wave and cone: good).

**Tests.** New file `magicFx/thirdLook.test.ts` (7); no existing test changed. On this machine, over the final files: `tsc --noEmit` clean, vitest in four parts 38,741 passed, 73 not run, 0 failed, the combat, fight and feel suites 9 of 9.

## 2026-12-29, morning: Karate Endless put back, and the last phases (new looks switched OFF)

**Karate Endless is exactly as it was.** The owner: it "must look and play exactly as it did before". The three repairs of 2026-12-28 that reached it through shared files (the phone's slam crack, the kit models that did not draw, and with them the scene that never became ready)
now leave it alone: `lib/babylon/visual/lockedMode.ts` is asked in `combat/combatFx.ts`, `visual/kitSurfaces.ts` and the switches. The other modes keep the repairs. Compared with a build of the release from before this lane (`d781142a`), same seed, two fights each: the same things do not draw in both
(banner, column, statue, tree, wall, the crack), meshes 66 and 67 before, 68 and 67 now, draws 158 and 162 before, 161 and 162 now. Frame-by-frame positions differ, as they do between two runs of the OLD build. The mode's own files were never touched. Held by `lockedMode.test.ts`.

**New, both at 0, never in Karate Endless, not seen by the owner yet** (sheet 6: "today" above, "new" below)
- `fx.clearOne`: the three the films could hardly show. Wind in flight and wind's ring get a dark edge and more width; the dodge leaves a body's shape (head, shoulders, legs), not a mist. First values, by eye.
- `fx.auraOne`: the fight modes' aura as a meter. An arc round the feet as long as the meter is full, flames on the lit part, two threads when full; what is in front of the body stays faint, so the fighter is no longer behind a column. On a phone it is part of the kit's one mesh, and it needs no particles. Worst frame over 1,800 frames, phone sideways, draws / meshes, with it on, and in brackets the shipped build as counted the same way earlier: Karate VS 131 / 55 (131 / 55), Showdown 97 / 43 (98 / 44), Duel 99 / 42 (102 / 43), Mixed Combat 106 / 45 (107 / 45). No errors, every row kept. One run each.

**Filmed, nothing to mend:** the Battle Royale (`br.mts`, new: the real stage and match; the moments are sent over its bus, so it shows the drawing, not a bot casting) and two more places of the story (`film.mts` with `BEAT=b03-court` or `b05-storm` and `SPOT=here`). Water, fire, ice and lightning read on the pale island, grey paving and dark green, by day and at dusk.
The finisher's picture in the Battle Royale missed (the rival was out by then).

**Correction, skate park:** the entry of 2026-12-28 says the fault "hid the skate park's rails, half-pipe and obstacles". That was read from the model files. Photographed now at two moments, before and after the repair, the Venice skate park looks the same: nothing was missing there. It holds only for a place that uses those kit models.

**Not done, and why**
- The casting poses from `lane/fight-moves`, and the one line in `lane/world-change`: neither has landed, and the owner asked for no merges. The line is in the entry of 2026-12-28.
- Distortion (heat haze, computers only): never built; it would add a full-screen pass.
- `origin/lane/finish-release` was NOT merged this time. It has moved on since `d781142a`.
- A real phone.

**Tests.** All new ones are in new files, no existing test was changed: `lockedMode.test.ts` (4), `magicFx/secondLook.test.ts` (9). On this machine: `tsc --noEmit` clean, vitest in four parts 38,734 passed, 73 not run, 0 failed, the combat, fight and feel suites 9 of 9.

## 2026-12-29, last: Karate Endless is locked and has no way to the new effects

**The owner:** leave it off; Karate Endless is a locked mode, do not change its files; the new effects are for the other fighting modes only, behind their switches. It had been filmed at the owner's request; its film, its trial switch and the crack drawn for it are taken out again. `fightOneOn` answers no for it
whatever `fx.fightOne` says, and a test holds that. No commit of this lane touches a file of the mode's own.

**What does reach it, through files it shares** (repairs from 2026-12-28, for the owner to know): on a phone a slam leaves its crack again; kit models that did not draw at all draw (`visual/kitSurfaces.ts`: columns, banners, statue, tree and wall where they stand); the scene can become ready, so its phone skins can load.

**Kept from the trial, for the four modes:** one special that lands on several rivals within 0.2 s gives the first the full cuts, the second 0.6, the rest a flash each (first values, by eye). One rival at a time looks as it did.

**The shipped build** played for 1,800 frames, phone sideways, draws / meshes, no errors: Karate VS 131 / 55 (row 162 / 63), Showdown 98 / 44 (99 / 51: one draw of room), Duel 102 / 43 (213 / 92), Mixed Combat 107 / 45 (160 / 62).

**Tests here:** `tsc --noEmit` clean, vitest in four parts 38,721 passed, 0 failed, the combat, fight and feel suites 9 of 9. GitHub wholly green at `25af5ade`, `ac705ee8` and `5246dcf3` (the last code commit).

## 2026-12-29, later: the fight modes switched ON

**Switch.** `fx.fightOne` 0 to **1**: the owner's answer to the question with sheet 3 was "All of them" (`docs/OWNER-DECISIONS.md`). Constant, knob row, tests and table together. To take it back, set it to 0. `origin/lane/finish-release` at `d781142a` is merged first.

**What a player notices** in Karate VS, Showdown, the Duel and Mixed Combat: hits, guards, parries, slams, smoke, debris and the blink in the same shapes as the Adventure's, and the whole sheet a blade or a staff cuts. Auras and the crack a slam leaves are as they were.

**Tests.** `combat/combatFx.test.ts` and the weapon streak's tests describe the sparks and the thin streak from before, so they set the switch to 0 themselves; no line in them is removed or loosened. New in `magicFx.test.ts`: on a phone every kind of blow, a slam, a blink, debris and a puff are drawn,
and none of them spends a particle (Karate VS may hold five). On this machine: `tsc --noEmit` clean; the whole of vitest in four parts 38,720 passed, 72 skipped, 1 todo, 0 failed; the combat, fight and feel suites 9 of 9.

**Not measured:** the frame time of the fight modes with it on (draws and meshes were, see below); a real phone.

**Karate Endless** shares the drawing and is left out: see the entry above.

## 2026-12-29: the fight modes fit their phone rows with `fx.fightOne` on

GitHub: green at `e250df51` (the switch-on) and at `a45d0c2b` (with the release branch merged). `origin/lane/finish-release` at `299bf39a` is merged since. Green too at `4d20e0b6`, which holds everything below. `fx.fightOne` is not among the owner's ten answers of 2026-12-29, so it stays 0 and is still to be asked, with sheet 3.

**Changed, seen only with `fx.fightOne` 1 on a phone:** the glow is painted into the solid layer (`Pen.fold`, 0.6 of its strength: a first value, by eye), so the kit is one mesh and one draw there, not two. Computers and the Adventure are as they were. Sheet 3 is filmed again with it.
Test: one mesh on a phone, two on a computer.

**Whole fights by the bot, phone, sideways, 2,600 frames, worst frame, meshes** (runs with the switch on in Karate VS stopped at 2,291 and 2,381, out of time)
| | switch off | switch on | row |
|---|---|---|---|
| Karate VS, before the prop repair | 55, 55 | | 63 |
| Karate VS, now | 55, 55 | 56, 56 | 63 |
| Showdown | not run again | 43 | 51 |
| Mixed Combat | not run again | 53 | 62 |
| Duel | not run again | 42 | 92 |

So the repair that brought the dojo's props back costs no mesh in Karate VS. **Correction:** the 62 and 64 in the table of 2026-12-28 were not steady play. In some runs Karate VS spikes to 62 to 71 meshes for a few frames (one was frame 90), while spectators' bodies are still separate parts. It was
seen with the switch off as well, and came when three or more browsers shared this machine. Three runs with the old build have not shown it, so whether it is older than this branch is not proved. It is over the row while it lasts, and belongs to whoever owns the crowd's loading.

**Looked at in the running Adventure, sideways on a phone:** waves of fire, water, lightning and the finisher read well. With reduced motion asked for by the device (`CALM=1`, new in `film.mts`) they are calm: no loose drops, lightning holds one shape, the wave keeps its true reach.

**Still not checked:** a real phone; the Battle Royale on film; other worlds. `lane/fight-moves` has not landed.

## 2026-12-28, late: magic and strikes switched ON

**Switches.** `fx.magicOne` 0 to **1** and `fx.hitsOne` 0 to **1** (owner's yes of 2026-12-28, `docs/OWNER-DECISIONS.md` on `lane/decisions-1228`: "once its named fix is done ... the water wave first"). Constant, knob row, test and table together, in the last code commit, so
reverting that one commit turns them off. `fx.fightOne` stays **0**: sheet 3 is its film, for the owner to see. `fx.amount` 1.

**The conditions, one by one**
| asked | measured |
|---|---|
| water reads as water | sheet 1 (computer), sheet 2 lower half (phone): a curling wall, a torn white lip, see-through, then a thin sheet |
| phone cost at most 5% over today, worst swarm | every element under it, see below |
| reduced motion | the tests hold: fewer pieces, softer glow, lightning keeps its shape, true reach. Not filmed in the game |
| flash limit | `flash.js`: share of the screen with more than three flashes in any second, one wave with 8 foes: lightning 19% (today 14%), ice 14 (11), light 12 (11), fire 12 (14). The rule allows 25%. Most of it is the camera moving over the paving, on both sides |

**Phone cost of a whole wave** (one frozen frame with and without the kit, quickest of 3 or 4 paints each way, 11 moments added up, run alone, software renderer): ice 2.9%, water 3.4, earth 3.4, wind 3.6, lightning 3.8, fire 4.2, shadow 4.6, light 4.8.
Before this trim, by the same method: earth 6.9, lightning 5.5, fire 5.2, wind 5.0, shadow 4.8, light 4.6, ice 4.5, water 4.1. **Single moments go higher, 7 to 11%, for a few frames.** "Without" means no effect at all, not today's sparks, so the true difference is a
little smaller. Readings repeat to about half a point, so light and shadow are close to the line. Not tried on a real phone.

**Trimmed, phones only (numbers to flag, by eye):** shadow feelers 0.44 / 0.30 to 0.34 / 0.22 wide and its smoke; the dark edge of a bolt 2.6 to 2.1 and its star 0.9 to 0.5; earth's dust, every other puff gone; fire's tongues about a tenth; wind's sickles 1.25 to 1.1, and every other one dark green so it
shows on pale stone; ice's mist.

**Found by switching on, and mended**
- A player rung out (`advWin.result`) got no light at all: no knock-out is sent for them, so the kit drew nothing, and the old burst was muted. The old burst now shows there. The test runs with the switch at 0 and at 1, and fails without the repair.
- The kit threw where there is no canvas (headless runs only; every browser has one). It now goes on with a blank sheet.

**Tests.** `view.test.ts` (two tests of the old ball and sparks) now sets the two switches to 0, because that is what it describes; `magicFx.test.ts` holds the same for the new look. No assertion removed or loosened. On this machine with the switches at 1: `tsc --noEmit` clean; the whole of vitest in four parts 37,942 passed, 72 skipped, 1 todo, 0 failed; the combat and feel suites 8 of 8. The other script suites run on GitHub only. GitHub was wholly green at `c52b98ff` (the trim and the repairs) before the switches were pushed (`e250df51`). `origin/lane/finish-release` at `c4ec8448` was merged after that: three conflicts, all rows added side by side, both kept. GitHub has to be read on the merge.

**Not checked:** a real phone; landscape; reduced motion filmed in the game; the Battle Royale filmed with the switches on; other worlds. `lane/fight-moves` has still not landed in `lane/finish-release`, so the cast table is the stand-in.

**For the owner to see:** sheet 3, for `fx.fightOne`. (Its one mesh too many in Karate VS is mended: the entry above.)

## 2026-12-28, night: the coordinator's four points

**What a player notices with no switch at all (repairs, on)**
- The dojo has its columns, banners, statue, tree and walls. They were **missing**, on phones and computers, in Karate VS, Showdown and Mixed Combat; the same fault hid the skate park's rails, half-pipe and obstacles
  and four fences wherever those models stand (found in the files, not photographed there).
- On a phone the player's face in the fight modes is the sharp one: it had stayed on the small picture.
- On computers World 1 has its second, lower cloud sea (not photographed).

**With `fx.magicOne` / `fx.hitsOne` / `fx.fightOne` at 1 (all still 0)**
1. *Water is water.* One swept body: a smooth back, a lip that curls over, torn foam, a wall you can see through, drops, and a thin sheet with a foam edge running out where it falls, then rain rings. Nothing in it has a hard edge, and ice is only ever
   blades, so the two cannot be mixed up. *Fire* stands on the ground, wide at the root, and dies by narrowing and sinking.
2. *The ring at a cast* is the element's own: tongues, a running ripple, stones, sickles, a jagged loop, needles, a sun, feelers. Small: at the feet it closes from 1.35 m to 0.55 m.
3. *The fight modes* also draw slams, smoke, debris and the blink in the kit (`combatFx`). Auras are as they were.
4. *The land* (`visual/magicFx/worldMarks.ts drawChange`): freeze, raise, burn, bloom, slam.

**The join for lane/world-change.** Nothing of theirs is changed here. In `lib/adventure/coast/zoneChangeOn.ts`, first in `onEvent` after the grey-land part, before `if (e.kind === 'refused')`:

    if (drawChange(scene, e)) { if (e.kind === 'refused') changeUi.note(); else if (e.kind === 'slam') o.juice?.shake(0.16, 200); else if (e.kind === 'raise') o.juice?.shake(0.07, 220); else if (e.ops.includes('crater')) o.juice?.shake(0.08, 160); return; }

with `import { drawChange } from '@/lib/babylon/visual/magicFx/worldMarks';`. Tried in a throwaway merge of both branches and filmed on the Coast (sheet 5): it works with their event as it is. Charges and bolts there already come from
this kit, through `bindMagicView`. With `fx.magicOne` 0 it answers false and their own sparks stay.

**Found on the Coast and mended:** the kit was painted under the Coast's sea too (a place of its own in the order, 1000; Venice's is 10). It now goes late, just under everything that has no place of its own, which is where the warning circles are: checked by
picture in the Adventure. And over deep water the event's height is the sea floor's, so the freeze takes the ice's own level.

**The clone() search.** Every `DynamicTexture.clone()` was caught at run time in Showdown and the Duel (a trap in the bundle), and the code was read for the rest.

| where | what it did | now |
|---|---|---|
| `combat/combatFx.ts` cracks on a phone | blank | repaired earlier today |
| `adventure/world/art/stonerise.ts` second cloud sea | blank | `visual/paintedCopy.ts` |
| `core/playerIdentity.ts` cloneForTint (the kit's weave) | a blank copy for a moment, then the real one put back | nothing worn is blank; left alone |
| ground flats, creator eyes, venue tints | already handled by hand | left alone |

A test holds that no file clones a texture it painted. The search turned up the bigger fault: a kit surface is a *detail map without a bump map*, and Babylon's shader for that does not compile when the model has tangents. `visual/kitSurfaces.ts`
drops the tangents nothing reads.

**Did phone skins stay on the heavy map?** Yes, on the 1024 JPEG, for as long as the fight lasted. Phone tier, a signed-in player (`ready.mts`):

| | scene ready | skin worn | worst frame, draws / meshes |
|---|---|---|---|
| Karate VS before | never | 1024 JPEG | 95 / 48 |
| Karate VS now | 0.3 s | 2048 KTX2 | 104 / 49 (row 162 / 63) |
| Duel before | never | 1024 JPEG | 82 / 35 |
| Duel now | 6 ms | 2048 KTX2 | 82 / 35 (row 213 / 92) |
| Showdown before | never | 1024 JPEG | 84 / 48 |
| Showdown now | 5 ms | not read again | see below |

Worst frame of a whole fight by the bot, 2,600 frames, sideways (`grade-rig`), draws / meshes, and the row:

| | before the repairs | now | now with `fx.fightOne` 1 | row |
|---|---|---|---|---|
| Showdown | 99 / 43 | 99 / **51** | 98 / 51 | 99 / 51: exactly full |
| Mixed Combat | 117 / 48 | 115 / 52 | 129 / 57 | 160 / 62 |
| Duel | not run | 105 / 43 | 101 / 44 | 213 / 92 |
| Karate VS (about 1,200 frames) | not run | 131 / 62 | 136 / **64** | 162 / 63: one mesh over with the switch on |

The fights differ from side to side, so a few draws either way are the fight's. No row was raised.

**Phone cost.** Limit asked for: 5% over today. A wave at its worst (8 foes, 3 casting), one frozen frame painted with and without the kit, all eight elements, 88 pairs: **median 5.0%, trimmed mean 5.7%, mean 6.3%**. So it is AT the limit, not
safely under it. Water -2, wind 3, ice 3, light 4, fire 5, lightning 6, earth 7, shadow 8 (medians of 11, so give or take several points each). It was +10% (fire) and +12% (water) this afternoon. The cut: wide rings are bands now, not squares with an
empty middle; on phones the light pool under a wave, the second glow layers and the wide see-through strips are gone. Painted area, mean over a wave, in screens: fire 2.16 to 0.80, water 1.79 to 0.71, wind 2.69 to 1.13, shadow 2.50 to 0.99 (before
one more trim). "Without" is no effect at all, and a software renderer overstates painted area. A real phone must judge. The pictures and these numbers are from before the last change of painting order, which adds no pixels.

**Numbers to flag:** parry in the fight modes 0.9 to 0.72 of its size. All shapes new today are first cuts by eye. `assumption:` the props were meant to be seen: they were placed and scaled by hand in `venuePropSets.ts`, and vanished when surfaces were laid on them (2026-12-17).

**Tests.** New: `paintedCopy.test.ts` (2), one in `kitSurfaces.test.ts`, three in `magicFx.test.ts` (29). None relaxed. Here: `tsc --noEmit` clean; vitest over adventure, combat, visual, feel-panel, nav, credits and fel-quality-phase1: 2565 passed, 4 skipped, 0 failed. CI wholly green at `7b84e670` (the repairs, the water, the fire, the rings, the land); the
commit with these notes was pushed after and has to be read on the branch.

**Not checked:** a real phone; the skate park, homes and World 1 by picture after the repairs; landscape in the Adventure; `lane/fight-moves` has still not landed, so the cast table is the stand-in.

**Probes, new:** `ready.mts` (is a mode ever ready, what waits, which skin), `fight-props.mts` (the arena from above), `fight-film.mjs` (the fight modes in play, today beside new, by kind of blow), `pair.js` (the kit's exact cost: one frozen frame painted
with and without), `cover.js` (how much of the screen each shape covers: no timing, the same every run).

**Next:** the cast table when fight-moves lands; pictures of the skate park and World 1; the other worlds; the faint ones (wind in flight, wind's ring at the feet, the dodge's shape).

**For the owner to see:** sheet 4. The dojo's props are back as they were placed; if the orange stone columns are not wanted there, that is a line in `venuePropSets.ts`. The slam's crack on phones is very dark and stays 6 s, as on computers.

## 2026-12-28, evening: seen in the real game, mended, first film sheets

Sheets, today above new, all from the running Adventure: `docs/handoff/magic-fx-film/` 1 bolts, 2 cones and waves, 3 mind powers and fusion, 4 strikes, guards and foes, 5 phone upright.

**What a player notices**
- With no switch, on a phone: a body slam in the fight modes leaves its crack in the floor again. It has been missing there.
- With `fx.magicOne` and `fx.hitsOne` at 1: a spell can be told by its shape, from the hand to the mark it leaves; the ward and the insight can be seen as long as they last; a cone and a wave show the ground they take;
  finisher, parry, block, broken guard, dodge, knock-out, fusion and revive each have a moment. Before, most of these drew nothing one could see.

**Switches.** All four as they were: `fx.magicOne` 0, `fx.hitsOne` 0, `fx.fightOne` 0, `fx.amount` 1. The crack repair is on, without a switch.

**What the first film found**
1. The new effects were painted UNDER World 1's paving: a wide see-through sheet that sorts after the kit, so spells showed on grass and monsters and nowhere on the court. No headless test could see it. Such floors now go first while
   the kit is up (flat, over 40 m, see-through), and get their place back after. Checked by picture: today's warning circles are NOT affected (the sheet's middle is 180 m away, over the void), so nothing was changed for them.
2. Cones and waves looked like rows of separate things. Each now pushes one joined wall of its element, and the cone's edges and lip are drawn on the ground.
3. Light added to pale stone turned white: ground light is now laid over it in its own colour.
4. The finisher was a white disc: now two crossing cuts. A broken guard threw brown squares: now splinters. A dodge leaves the body's shape behind. A ring closing on the feet shows a cast the body hides from the camera.
5. Pieces near the eye filled the picture: they thin out within 4.6 m. Near a foe winding up each piece is held back by where it stands, not by the middle of the wave. The partner's blows are drawn at 60% so they do not cover your foe.
6. Reduced motion drew a cone or a wave at 75% of the reach that hits. Now the true reach. Looked at on the test floor only: calm, fewer pieces, lightning still.

**The repair.** `combat/combatFx.ts`, `perf.fightPhoneOneFx` (ships 1): the phone's one crack mesh wore a cloned material, and Babylon's `DynamicTexture.clone()` is blank and never ready. So no crack was drawn, and `scene.executeWhenReady`
could not fire after a fight had mounted its effects; `core/phoneSkinMap.ts` starts its texture swap from it. Whether phone skins really stayed on the heavy map in the fight modes was NOT measured. Any other `material.clone()` over a
painted texture has the same trap; the rest of the code was not searched.

**Numbers, worst swarm** (8 foes, 3 casting, your wave going off, phone tier upright, software renderer, same 45 frames, sides in turn; `bench.js`), median ms a frame:

| | today | new |
|---|---|---|
| script and draws, picture shrunk (fire / shadow) | 38.8 / 37.4 | 39.2 / 38.2 |
| the kit's own script | | 0.2 to 0.3 |
| full size, first version (fire) | 262 | 306 (+17%) |
| full size, after thinning for phones (fire / water) | 263 / 268 | 288 / 300 (+10% / +12%) |

Draws 58 to 67 on both sides (row 86), at most 721 shapes a frame, none dropped. **So the bar "never slower than today" is NOT met on this renderer while a wave is up**, about half a second. A software renderer overstates what covering pixels
costs; it needs a look on a real phone. If it is too much there, `fx.amount` or fewer wall pieces on phones is the place to cut. (A build with the tone curve off read +8%, but washed the colours out, so it was taken back.)

**The two failing tests** in `adventure/world/dress.places.test.ts` were only missing models: 3 of 3 pass here, with nothing changed.

**Tests.** New: `combatFx.crackPhone.test.ts` (red without the repair, green with it) and four in `magicFx.test.ts` (27). None relaxed. On this machine: `tsc --noEmit` clean; vitest over adventure, combat, visual, feel-panel and fel-quality-phase1 2129 passed, 4 skipped, 0 failed (before the last small commit, whose own file then ran 27 of 27). CI was wholly green
on the head this session started from (`9edd43b9`); for the new commits read it on the branch, it had not finished when this was written.

**Numbers to flag** (all behind the knobs): others' blows 60%; pieces thin within 4.6 m of the eye; see-through floors over 40 m go first; knock-out gold `#ffe08a` to `#ffcf4a`. `assumption:` all by eye.

**Not checked:** a real phone; landscape; the true desktop tier in the game (the film runs on the phone tier; the desktop tier was seen on the test floor); the fight modes themselves with `fx.fightOne` (seen on the test floor only, there the
hits are clearer and the blade's cut was thin from the side, since given an edge line); reduced motion in the game; the other worlds.

**Waiting:** `lane/fight-moves` has not landed in `lane/finish-release`, so `castLook` is still the stand-in. Its `SPELL_POSE` was read: same hands, but for the insight (both hands there, the right one here).

**For the rig's owner:** the hero's bone `RightHand` is drawn on the LEFT of the screen when seen from behind (facing +z it stands at x -0.24, in a left-handed scene). Effects follow the bone, so they are in the right place on the body; the body
itself looks mirrored. Not touched.

**Still weak to my eye:** the wind bolt in flight (thin against pale stone); a dodge's afterimage is faint; a bolt's charge is mostly hidden by the body, so the ring at the feet carries it until the cast clips land.

**Next:** join the cast table; film karate, Showdown, the Duel and Mixed Combat; other worlds; landscape; reduced motion in the game; cut the wave's cost.

**Question for the owner:** after the sheets, may `fx.magicOne` and `fx.hitsOne` be turned on? Recommended: yes on computers now, on phones after a try on a real one.

---

# The first hand-off (2026-12-28, before anything had been seen)

Branch `lane/magic-fx`, port 4004, from `origin/lane/finish-release` at `40b994c0b`. The subject, in the owner's words: "Do a magic pass/ special effects pass".
Goal: magic and hits that look better than the best action games, original, readable and fast on a phone. All of it stays behind knobs at 0 until the owner has seen the film.

**The new effects have never been seen in a browser yet.** They pass headless tests; their look is unjudged. Seeing them is the first thing to do.

## What is there today, worst first

From 100-odd pictures of today's real Adventure (World 1 arena, 960 x 540, which runs on the phone tier), beside the live particle counts. The phone view was not taken. The pictures stayed on the old
machine; `film.mts` makes them again.

| # | effect | what is drawn today | what is wrong |
|---|---|---|---|
| 1 | Ward (barrier), Insight (foresight) | 16 specks for a moment, then nothing | up to 6 s and 5 s of protection that cannot be seen at all |
| 2 | Fusion, revive | nothing (0 particles) | the biggest moment with a partner is silent to the eye. A level gained was not photographed |
| 3 | Strike of your own, dodge, monster's blow | nothing in the air for the strike or the slip; a blow has the red circle and then a few specks | no arc, no trail, no afterimage |
| 4 | Partner's cone and wave | the cone: 60 specks, not to be seen at the play camera; no area shown. The wave: NOT seen, my rig's cast was refused (see traps) | you cannot tell where it reached |
| 5 | All eight bolts | the same 0.5 m ball in eight colours, about 10 pixels wide; 16 specks at the cast, 20 more at the hit | no charge, no hand, no trail, no landing, no mark. Only colour tells them apart |
| 6 | Hit, heavy, finisher, launch, block | the same few specks (18 to 52 live) | start in the MIDDLE of the body, so a big monster swallows them; a finisher looks like a jab |
| 7 | Broken guard, knock-out | dust, not visible in the picture | no moment |
| 8 | Parry | a few white specks | the best defence reads like nothing |
| 9 | Caster's shot | a plain yellow ball | looks like the player's own lightning |
| 10 | Stillness | a green-blue tint over the screen | no place, no clock |
| 11 | Lift | one thin lavender hoop | works, thin; nothing ties it to the hand |
| 12 | Fight modes: blade and staff streaks, hit stars | thin streak 0.1 to 0.15 m, star and sparks | from the code only, not photographed. Aura and supers are the best of the lot |

Also found: the charge makes no sound (`adventure/audio/storySfx.ts` plays only at the release; not this lane's file). Dunk Contest and hoops effects are out of this round and were not looked at;
the task still asks for a list of what looks weak there.

## Done

- `lib/babylon/visual/magicFx/`: `switches` (knobs), `atlas` (34 shapes painted by code on one sheet, nothing under `public/`), `batch` (the pen: two draws in all, one blended, one added), `kit` (one a scene, pools,
  clock, reduced motion, holds back to 55% within 3 m of a foe winding up), `palette`, `elements` (each element: head, tail, shed, sprout, splash, mark; cone = rows of sprouts, wave = rings of them), `mind`,
  `strikes`, `hands` (bones through `boneNode`), `spellView`, `fightView`, `fightHits` (fight modes), `magicFx.test.ts`.
- `lib/babylon/adventure/magic/castLook.ts`: stand-in table, spell -> clip, release second, bone.
- Wired by short edits in `adventure/magic/view.ts`, `adventure/combat/view.ts` (shared file), `combat/combatFx.ts` (hit only), `combat/weaponTrail.ts`.
- Knobs, group "Magic · effects": `fx.magicOne` 0, `fx.hitsOne` 0, `fx.fightOne` 0, `fx.amount` 1. Rows, test, `docs/FEEL-PANEL.md`, `docs/LANES.md`.
- At 0 nothing is built and today's sparks and balls are drawn (tested).

Headless numbers, phone tier, eight foes with some casting and a wave going off, most quads in one frame: fire 174, water 228, earth 254, wind 282, ice 282, light 174, shadow 633, lightning 749; room is 704 body +
416 glow and none is dropped. This is NOT a speed measurement. Today's draws in the pictures: 55 to 101 a frame (story row allows 86), 0 to 60 particles.

Tests: `magicFx.test.ts` 23 of 23. Wider local run on an earlier state (adventure, combat, feel-panel, fel-quality-phase1, magicFx): 1446 passed, 4 skipped, 3 failed: two in `adventure/world/dress.places.test.ts`,
which I put down to the light checkout having no models (assumption, not checked against GitHub), and one of mine, the shadow wave over its room, since fixed. No test was relaxed.

## Half done

- `scripts/probes/magic-fx/sheet.mts` and `sheet-entry.ts` build, but have never run in a browser: the job waited in the queue and was cancelled for this hand-off. Their `fight` set (today beside new) is the newest part.
- `film.mts` ran once, today's side only, desktop only, and hit its 15 minute cap (about 20 s an act).
- Fight modes: only the hit and the weapon sheet use the kit; slam, puff, aura and blink are as before.

## Next, in order

1. Read CI for this branch's head and mend what it says. The first push failed type-check (four errors, mended in the next two commits); type-check and lint then passed at `33722c09c`, its unit tests, suites and build were still running, and no whole green run has been seen.
2. Run `sheet.mts`, all sets, desktop and `TIER=mobile`, day and `NIGHT=1`. Look hard, rework the weak shapes. Doubts to check first: is every shape big enough at the play camera (about 8 m away), do light and wind read on pale sand,
   does the ward hide the hero, does crimson on a struck hero look like blood (kid-safe: it must not).
3. Merge `lane/fight-moves` when it lands on finish-release (it is pushed, head `294f00973`): `adventure/combat/fightLook.ts` has `SPELL_POSE` by spell SHAPE (`clip`, `clipSec`, `releaseSec`, `hand: 'RightHand' | 'both'`)
   and `STRIKE_READS` (which limb, contact second). Make `castLook` read it and drop the stand-in. Its `releaseSec` is on the CLIP's clock, already stretched to meet the sim's castSec, so keep the charge on `castingOf().t01`; mine is on
   the sim's clock. Let `STRIKE_READS` name the limb instead of the speed test in `fightView.swing`. Its hand for the ward and stillness is 'both', like mine; nothing else should change.
4. Merge `lane/land-waves` when it lands: it edits both `view.ts` files, `magic/{cast,index}.ts` and `combat/{index,damage,fightState}.ts`.
5. Film the game: every act, today beside new, `VIEWS=desktop,portrait`, split over several runs with `ACTS=`. For a true desktop tier use a view with a short edge above 540 (720 was the plan); 960 x 540 counts as a phone.
6. Measure the worst swarm moment on the phone tier, today and new: draws, meshes, frame milliseconds (act `swarm`; take the time without the software renderer's noise in mind). Never slower than today; budget rows are never raised.
7. Film karate, Showdown, the Duel and Mixed Combat with `fx.fightOne`; run their budget tests.
8. Reduced motion film. Distortion was left out: the task allows it on computers only, and none is built.
9. Hand in: the ranked list with pictures, then sheets spell by spell, today beside new, phone and computer.

## Decisions the coordinator gave

- The hero's body clips are fight-moves' work: build the effects against its table, do not add clips here.
- All look changes behind one knob group at 0 until the owner has seen the film. Repairs ship on, with a test that fails without them.
- Say which existing switch to turn on instead of writing a second version. My view, before any film: `combat.koBurst` and `combat.react` only add more of the same sparks, so `fx.hitsOne` would replace them; `combat.feel` (tell shapes, hit-stop) stands beside it.
- The monsters' ground circles belong to monster-bar; AdventureMode and the cast rules to open-fire; lock files to lock-swarm; strings, dash and defence to fight-moves; the clip registry to anim-wiring. Hoops and the Dunk are out. Physics Arena stays frozen.
- No other commercial game named anywhere, no blood, no fast full-screen flashing. Only `lane/magic-fx` is pushed: no PR, no `main`, no deploy, no dependency, no schema.
- Pictures go in one job; wide tests, tsc and builds run on GitHub.

## Guesses and numbers to flag (all behind knobs at 0)

`assumption:` a hand or foot over 4.5 m/s leaves its own streak, slower draws the strike's arc. Bolt drawn 0.66 m across (today 0.5; the sim's reach is unchanged). The picture joins the sim's line 0.12 s after the hand. Held back to 55% within 3 m of a wind-up.
New camera shakes on your own spells: bolt 0.05, throw 0.05, cone 0.05, wave 0.08; JuiceKit silences them for reduced motion.

## Running the probes

    node scripts/probes/magic-fx/build.mjs <site>             # story.js = the real Adventure, sheet.js = the kit on a plain floor; add "sheet" or "story" for one
    SITE=<site> OUT=<dir> SETS=bolts,surge,wave,mind,hits,swings,foes,fight TIER=desktop NIGHT=0 npx tsx scripts/probes/magic-fx/sheet.mts
    scripts/probes/magic-fx/sheets.sh <site> <dir> [mobile] [1 = night]          # every sheet, 20 s
    scripts/probes/magic-fx/films.sh <site> <dir> <view> <acts> <acts> <acts>     # the game, three processes; about 13 s an act and side
    node scripts/probes/magic-fx/contact.mjs <dir> <out.jpg> <view> <acts>        # today above new, under 400 KB
    PRE="$(cat scripts/probes/magic-fx/bench.js)" VIEWS=portrait ACTS=none SITE=<site> OUT=<dir> npx tsx scripts/probes/magic-fx/film.mts   # the swarm, run it alone
    SITE=<site> OUT=<dir> SIDES='today={};new={"fx.magicOne":1,"fx.hitsOne":1}' VIEWS=desktop,portrait ACTS=bolt-*,ward npx tsx scripts/probes/magic-fx/film.mts

Each starts its own server on 4004. `film.mts` needs `public/models`, `textures` and `audio`; `SERVE=<another checkout's serve.mjs>` serves them from there. `ALL=0` takes two elements for the cone and wave instead of eight.

## Traps

- In the first film the partner's second cone and both waves never cast (no `spell:cast`): most likely the cooldown left from the act before. The stage now clears cooldowns through `magic.adopt`; that mend has not been run. Do not read "nothing drawn" there as today's look.
- A test or a page must call `setFeelUser(true)` AND `setFeelSession(null)` before `setFeelOverride`, or the knob stays at its default without a word.
- A submesh with a shortened `indexCount` needs its own bounding info, or Babylon's sort throws.
- The light rig makes every new mesh a shadow caster unless its name starts with `__`, and the glow layer picks fixtures by name: the kit's meshes are `__fxkit_body` and `__fxkit_add`. Keep the word glow out of them.
- A light added on top shows nothing on bright sand: put the shape in `BODY`, only the heart in `GLOW`.
- `k.pts` is one borrowed array: finish a ribbon before the next painter fills it.
- Only `view.ts` may import Babylon inside `adventure/magic` and `adventure/combat` (a test holds it).
- The kit lives as long as its last painter; a mode without a view must hold one (`FightHits`).

## Open questions

None for the owner until there is a film.
