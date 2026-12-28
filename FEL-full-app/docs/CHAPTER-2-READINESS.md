# Chapter 2 readiness (quality pass 23, audit Phase 15, 2026-12-23)

> **Update, 2026-12-28 (lane/land-waves). Read this first: this file was written while Chapter 2 was off.** Chapter 2 ships **on**
> since 2026-12-25 (`story.ch2` 1): the owner approved its words, filled its real-life slots and named its callers, and the
> hand-off from the Chapter 1 end card ships with it (`story/session.ts` `advance`). So sections 1, 2 and 6 below are history. What is
> still behind a switch at 0: `advStory.chapter2Polish` (Stormside relights beat by beat, five drafted lines the owner has not
> read, the friend stays on the court, the flight up fused again) and, new, `advStory.keepFused` (that last fix alone, no words).
> The callers' stand-ins are no longer seen by anyone: the owner's words win.

Chapter 2 of Open Run is "Play Through It", set in Stormside Courts. The plan says it is "built but switched off". This file says
what that means, what this pass fixed, and what is left before the owner can turn it on.

**Nothing here was seen or played.** The pass was built headless: no dev server, no browser, no phone. Every "plays" below means the
scripted player finished it in the pure simulation. Nobody has looked at a frame of it since lane/story-ch2's rig run on 2026-12-18.

## 1. The short answer

- **Built:** all 17 beats of the approved outline (`docs/STORY-PROPOSALS-2026-12.md` §3), World 2, the storm, the wall, the three
  callers, the Downpour, the shadow rival's three phases and the friend. A scripted player finishes it start to end.
- **Off, and why:** `story.ch2` ships 0. The owner decided on 2026-12-22 (`docs/OWNER-DECISIONS.md`, the models-pass block):
  "Story Chapter 2 stays off until the owner writes its names, real-life moments and title." The chapter's words are placeholders.
- **What was missing** between "built" and "a player can start it, finish it and keep their save": six gaps, all fixed in this pass
  behind one new switch that ships off (§4). Saving and continuing already worked; it had no test, and now has one from every beat.
- **What is left:** the owner's words, the art, a played and measured run, and ten older tests that pin the story as Chapter 1
  only (§6).

## 2. The switches

| Switch | Where | Ships | What it does |
|---|---|---|---|
| `story.ch2` | `lib/babylon/adventure/story/ch2.ts` `STORY_CH2` | **0** | Chapter 2 is in the story: the index lists it, the hub's upper gate leads to World 2. **This is the switch that turns Chapter 2 on.** Not changed by this pass. |
| `story.ch2Grey` | same file, `STORY_CH2_GREY` | 1 | The creeping grey on World 2's materials. Draws nothing while `story.ch2` is 0. Not changed. |
| `advStory.chapter2Polish` | `lib/babylon/adventure/story/ch2Polish.ts` `ADV_STORY_CH2_POLISH` | **0** | New in this pass. The six fixes of §4. Shows nothing unless `story.ch2` is also on. |
| `story.showDraftTags` | `story/shown.ts` | 0 | 1 shows the `[PLACEHOLDER]` and `[DRAFT]` tags and the real-life slot notes, for the owner's review. Not changed. |

All four are feel knobs, so the owner can try them on one device from the feel panel without a code change.

**How Chapter 2 stays out of the shipped story.** `lib/adventure/story/index.json` (the owner's approved index) lists Chapter 1
only. Chapter 2's entry, its three cast names and its "to be continued" line sit beside it in `ch2-index.json`. With `story.ch2`
on, `story/data.ts` plays the two together as `STORY_INDEX_CH2`, and `world/story/storyMap.ts` adds World 2 to the map. With it off
neither is read.

## 3. Beat by beat

"Lines" are the line ids in `lib/adventure/story/chapters/02-stormside.json`. `c2p..` lines are this pass's drafts and play only
with `advStory.chapter2Polish` on. "Slot" means the line is an open `[REAL-LIFE SLOT: …]`: a player sees "…" there.

Tests: **A** = `world/ch2/ch2.test.ts` "plays every beat of Chapter 2 in order and finishes" (two seeds). **B** =
`story/ch2Readiness.test.ts` "every step it saved resumes from a reloaded device save" (from this beat, knob off and on). **C** =
`ch2Readiness.test.ts` "closing the card starts Chapter 2 … plays every beat" (straight on from a real Chapter 1 run). Every beat has
A, B and C. The column lists what else covers it.

| # | Beat | Where | What the player does | Lines | Other tests | Art state |
|---|---|---|---|---|---|---|
| 1 | `b01-gate-wakes` cutscene | The hub, looking at the upper gate | Reads two lines | c2l01, c2l02 | "the upper gate: shut until Chapter 2 is reached" | The hub as it ships |
| 2 | `b02-up-to-gate` travel | The hub, up 8 m to the gate | Fused by the story, flies up, walks into the gate | none (HUD: "Fly up to the upper gate") | "the flight up to the gate: a fusion that runs out…" | The hub as it ships |
| 3 | `b03-court` dialogue | World 2, the park | Reads two lines | c2l03, c2l04 (slot) | "the outline: 17 beats…" (slots stay open) | Code-built court (see §5) |
| 4 | `b04-first-shots` court | The childhood court | Three makes. A make is a homing jump that lands on a rim | none (HUD count) | "Stormside in the city relights beat by beat" | Hoops are boxes and a ring; no ball is drawn |
| 5 | `b05-storm` cutscene | The childhood court | Reads one line; the light drops to 0.2 | c2l05 | "the storm is played back…" | The storm is a see-through cylinder |
| 6 | `b06-hold` objective | The childhood court | Plays the light up to full: makes, the fence rail, glints, the handball wall | none (HUD percent) | "standing still lets the storm in and raises the wall" | Storm wall is scaled boxes; glints as Chapter 1's |
| 7 | `b07-caller` objective | The park's gate, then a mark, then back | Reaches the caller, carries its task to the mark, returns to the court | none; the caller's label is a slot | "a caller is never fought…", "a caller reads as plain words…" | A caller is a glowing ball |
| 8 | `b08-storm-born` fight | The childhood court | Clears three Drizzles and a Gust with the partner | none | none beyond A, B, C | Code-built stand-in bodies, storm tint |
| 9 | `b09-wall` objective | The wall run and the chasm, to the district | Wall-runs and homes across three storm skitters | none | "Stormside in the city relights…" | Chapter 1's wall and chain, moved north |
| 10 | `b10-downpour` boss | The event court | Fights the Downpour (the big brute); it drains the light while it stands | none | same | Code-built brute stand-in, storm tint |
| 11 | `b11-mentor` cutscene | The event court | Reads the lines; learns Timeout (`mind.slowTime`) | c2p01 (draft), c2l06 (slot), c2l07 | "the Downpour is said to be restored…" | **The mentor has no body.** The camera stays on the player |
| 12 | `b12-balance` objective | Two doors either side of the event court | Answers both callers and plays the light to 0.6 | none; both labels are slots | "the storm is played back, the callers answered, Timeout learned and used…", "the switch turned off again over a save that is mid-Chapter-2" | Callers as beat 7; doors are yellow boxes |
| 13 | `b13-shadow-speaks` choice | The event court | Reads the shadow, picks an answer (`ch02.answer`) | c2l08, c2l09 (only if `ch01.stance` is `lead`) | "the shadow reads Chapter 1…" | The shadow is not on screen yet |
| 14 | `b14-shadow` boss | The event court | Phase 1: two makes before its clock. Phase 2: a fight; it slips a string you repeat. Phase 3: a low ceiling; three makes finish it | none (HUD per phase) | "…the shadow beaten in its three phases" | The default hero body drained grey, not the player's own look |
| 15 | `b15-pulls-back` cutscene | The event court | Reads the lines | c2l11, c2l12, then c2p02 or c2p03 (draft, by the answer) | "the choice of beat 13 is answered" | none new |
| 16 | `b16-friend` court | Outside the north fence, then the event court | Walks to the friend (the pass), then one make | none (HUD) | "the friend comes onto the court at the pass…" | **The friend is a blue capsule with a ball for a head** |
| 17 | `b17-two-on-court` cutscene | The event court | Reads the lines; the chapter's done flag is set | c2l13 (slot), c2l14, then c2p04 or c2p05 (draft), c2l15, c2l16, c2l17 | "the finished story's save round-trips" | The gap in the clouds and the far worlds are not drawn |

The chapter's own file has 16 lines (ids c2l01 to c2l17; there is no c2l10). Three of them are open slots.

## 4. What this pass found and fixed

All six are behind `advStory.chapter2Polish` (0). With it at 0 the game is exactly as before, which the tests check by object
identity: `activeChapterFiles()` returns the same object as before.

1. **Stormside in the city never relit during the chapter.** The city has read three flags since 2026-12-16 (`ch02.b04`, `ch02.b09`,
   `ch02.b10`: `lib/adventure/city/cityRestoreLinks.ts`), and its own note says "its lane sets them when the beats exist". The
   chapter never set them, so the six Stormside places could only relight at the chapter's end. **Fix:** the overlay sets them when
   beats 4, 9 and 10 are completed. `assumption:` "completed", not "entered".
2. **A player who lingered at beat 2 was stuck.** The story fuses the party once when the beat starts. A fusion lasts 30 to 60 s,
   and nothing in the hub refills its meter, so after that the gate is 8 m up with no way to it until a reload. Measured: 150 s
   standing at beat 2 ends unfused on the plaza. **Fix:** in a travel beat that fused the party, the story fuses it again after 3 s
   on the ground unfused.
3. **Chapter 2 did not start after Chapter 1.** Chapter 1's end card said "Next: Chapter 2", then closed into free roam with the
   upper gate still shut. Chapter 2 began only after leaving and coming back. **Fix:** closing the card starts the next chapter
   (`StorySession.continueStory()`, one line in `AdventureMode.ts`). `assumption:` this is what "Keep exploring" should do when a
   chapter is waiting; the button's words are unchanged.
4. **The choice of beat 13 changed nothing.** It wrote `ch02.answer` and nothing read it. **Fix:** four drafted lines, two in beat 15
   and two in beat 17; a player hears the pair that fits their answer.
5. **A caller read as "… · answer it".** A caller's HUD words are a real-life slot, and a player sees an open slot as "…". **Fix:**
   a plain stand-in per caller until the owner fills the slot. The slot itself is untouched, and review still shows its note.
6. **The friend never came onto the court.** After the pass the capsule stayed outside the fence, and it was hidden the moment the
   chapter ended. **Fix:** from the pass on it stands on the event court, and it is still there when you come back after the
   chapter. It does not walk there; it is placed.

One more line was added for the clean-combat rule (foes are restored, never ended): after the Downpour falls, the partner says it is
"just rain again".

**The eight drafted strings** (all in `lib/adventure/story/ch2-polish.json`; all are drafts for the owner to approve or rewrite):

| Id | Where | Who | Text |
|---|---|---|---|
| c2p01 | beat 11, first line | partner | Look, the Downpour is just rain again. It only needed the light back. |
| c2p02 | beat 15, if the answer was "I'm still playing" | partner | Then I'm playing too. |
| c2p03 | beat 15, if the answer was "Not alone, I'm not" | partner | And you won't be playing alone. |
| c2p04 | beat 17, if "I'm still playing" | player | I kept playing. Now there are two of us. |
| c2p05 | beat 17, if "Not alone, I'm not" | player | That's what I meant. Not alone. |
| caller.first | HUD, beat 7 | none | A voice at the gate |
| caller.home | HUD, beat 12 | none | A voice from home |
| caller.store | HUD, beat 12 | none | A voice from the store |

**What was already right and now has a test.** A Chapter-1-complete save and a mid-Chapter-1 save (both taken from a real scripted
run) load field for field as they were, with the new knob off and on. No save migration is needed: the chapter writes only story
flags, a spell, a checkpoint and a visited world, which the save's sanitiser already keeps. A save that is mid-Chapter-2 still loads
with `story.ch2` turned off again: the player is in the hub in free roam, and the save keeps its beat for when the switch is back on.

**Not changed:** no existing test assertion, no tuned number, no beat, no slot, no name, the chapter's own JSON file, Chapter 1.

## 5. Art asks

The owner's rule is "no untextured models". World 2's view was built under a "no new art" brief, so most of what Chapter 2 adds is
code-built shapes with flat colours. This pass did not replace any of them: no fitting textured model for them is in the repo, and
nothing could be looked at here.

| What | Today | Where in code | The ask |
|---|---|---|---|
| The friend | A blue capsule and a ball | `world/ch2/view.ts` (`story_w2_friend`) | A kid's body, textured and rigged, with an idle and a small cheer. The default hero body could stand in, but it is drawn through `AdventureMode.ts`'s actor bodies and the friend is not an actor; and the phone row's limit of 8 skinned meshes is already reached at beat 14, so it needs a measured run first. Not attempted. |
| The mentor | Nothing is drawn | beat 11 keeps the camera on the player | A body at the fence, or the owner's decision that the mentor is a voice only. |
| The shadow rival | The default hero body, colours drained | `AdventureMode.ts` `spawnShadow` | The outline says it wears the player's own look. A second copy of the player's look was not attempted by lane/story-ch2. |
| The Downpour, Drizzle, Gust, storm skitter | Chapter 1's code-built stand-in bodies in a storm grey | `world/foeBodies.ts`, `world/ch2/view.ts` `tint` | Storm-born bodies (the outline: A2's archetypes in storm colours). |
| The callers | A glowing ball each, and a flat mark at the drop | `world/ch2/view.ts` | A spirit shape for a "responsibility", if the owner wants more than a light. |
| The two courts | A flat painted floor, hoops made of boxes and a ring, the park's rim tilted | `world/ch2/view.ts` (`story_w2_ch2`) | The childhood court (SET-01: cracked court, bent rim, bench, chain-link) and the event court. The fence, benches and light poles are already the Venice court kit. |
| The district | Blocks with a tint; yellow boxes for doors; a pole for the bus stop | `world/ch2/world2.ts`, `world/dress.ts` | The school yard, the corner store, the home door, the bus stop, to the greybox (`docs/world-concepts/ch2-district-greybox-*.jpg`). |
| The storm | A see-through cylinder; a disc for the low ceiling; boxes for the wall | `world/ch2/view.ts` | A storm edge and a wall that read as weather. |
| The sky at the end | Not drawn | beat 17 | The gap in the clouds and the glint of other worlds. |
| The ball | Not drawn. A make is a homing jump onto a rim; the pass is walking to the friend | `world/ch2/storm.ts` | A real ball and shot (the outline's "later" option). |
| Voice | Device text-to-speech | `story/voice.ts` | Recorded lines, the owner's call. |

## 6. What is left before the owner can turn it on

**The owner's words** (the stated reason it is off):
- the chapter's title (working title "Play Through It");
- three names: the mentor, the shadow, the friend; and the foes' names (Drizzle, Gust, Storm Skitter, The Downpour, Shadow Rival);
- six real-life slots: three spoken lines (beats 3, 11, 17) and the three callers' words (the two at beat 12 carry the same note);
- the recap and the "to be continued" line (both `[DRAFT]`);
- a yes or a rewrite for the eight strings of §4;
- then `placeholder: false` and an `approved` card on the chapter and the index, as Chapter 1 has.

**Tests that pin "Chapter 1 only".** lane/story-ch2 recorded that with `story.ch2` at 1 ten older tests go red: `data.test.ts` 2,
`progress.test.ts` 4, `shown.test.ts` 1, `storyMap.test.ts` 2, `gates.test.ts` 1 (`docs/FEEL-PANEL.md`, "story-ch2"). Not re-run
in this pass. They say the shipped story is Chapter 1, approved, with no draft marks. They must be rewritten in the same change that
flips the switch, along with the two "ships off" pins (`ch2.test.ts` first test; `knobs.test.ts` `story.ch2`).

**Captures to take** (none was taken in this pass):
- `scripts/probes/story-ch2/ch2-rig.mts` `JOB=play` with `story.ch2` 1: one frame per beat, the end card. Then again with
  `advStory.chapter2Polish` 1.
- The `adventure-story` phone row re-measured, upright and sideways, at beat 4, beat 14 and after the chapter with the friend on the
  court. The last measure was 2026-12-18, before quality waves 1 to 4.
- Chapter 1 with every switch at 0, to show it is unchanged.

**Things to play** (a person, on a phone and with a pad):
- Chapter 1's end card closing straight into Chapter 2's first scene. Does it feel right, or should the card get its own button?
- Beat 2: the flight up. Is being fused again after 3 s helpful or annoying?
- Beats 4, 6 and 14: is a homing jump onto a rim readable as "a basket" with no ball?
- Beat 7 and 12: are the caller, the mark and the way back clear from the HUD line alone?
- Beat 14: all three phases. The script wins phase 2 by varying its strings; a person may not know to.
- Getting back to Stormside after the chapter. The upper gate needs flight, and in free roam only a full fusion meter fuses the
  party. Not tested here; it may need a way up.
- Stormside in the city (`/play/city`, with `world.lifeOn` on) after beats 4, 9, 10 and the end.

**Known gaps not fixed here:**
- A beat's own progress is not saved. Reloading mid-beat restarts that beat (the light, the makes, the callers of that beat). An
  answered caller's steady light is also forgotten on reload. Chapter 1 works the same way.
- The Downpour has no weak point and no grey aura of its own; the outline asks for both. It drains the court's light instead.
- The partner is not used the way the outline says at beats 7 and 12 (ride it out, send it to hold the court). Nothing requires it.
- Timeout is taught at beat 11 and never required; beat 12 can be finished without it.
- Beat 17's last line is the guide "at the hub on the way home". It plays at the event court with the others.
- Chapter pay (`lib/rewards/chapterPay.ts`) already lists Chapter 2. It waits on `ADVENTURE_CHAPTER_PAY_ENABLED` and on the money
  decision. In the story itself the chapter pays 0 XP.

**The exact switch to flip.** `lib/babylon/adventure/story/ch2.ts`: `export const STORY_CH2 = 0;` becomes `1`. For the fixes of §4,
`lib/babylon/adventure/story/ch2Polish.ts`: `export const ADV_STORY_CH2_POLISH = 0;` becomes `1`. To try either on one device first,
set `story.ch2` and `advStory.chapter2Polish` to 1 in the feel panel.

## 7. Seams for later passes (not built)

- **Chapter 3 (pass 24).** Copy Chapter 2's shape: a chapter file in `lib/adventure/story/chapters/`, a `ch3-index.json` beside
  `ch2-index.json`, a line in `story/data.ts` that adds it to the active index, a world in `world/story/storyMap.ts` `storyWorlds()`,
  and a gate. The hub already has `gate.w3` on the plaza leading nowhere (`world/hub/hub.ts`; `buildHub` takes an options object).
  A chapter's own rules go in a director like `world/ch2/storm.ts`, which the chapter runner asks through `StoryPort.goalDone`;
  `StorySession` holds one director today (`session.ch2`), so a second one means making that a list. Chapter 3 can read
  `ch01.stance` and `ch02.answer` with a line's `ifFlag`. `assumption:` the owner's interview says Chapter 3 opens into continents
  and flight, while the names card calls World 3 "The Lantern Gym"; which of the two `gate.w3` leads to is the owner's call.
- **Rivals and mentors (pass 24).** The shadow's last line is "You'll hear me again", and its id (`boss.shadow`) and the cast keys
  `shadow` and `mentor` are stable save and data keys. A returning rival can read `clearedBosses` and `ch02.answer`. The mentor is a
  cast entry and two lines; the spell a mentor teaches is a beat's `learnSpell`. The reputation rivals of pass 14
  (`lib/reputation`, `lib/rival-history.ts`) are not connected to the story.
- **Roaming encounters (pass 18).** Not imported here. The place they would attach is the story runtime's 'world' encounters
  (`world/story/runtime.ts` `worldEncounters`: an encounter with `life: 'world'` lives while the player is near). After Chapter 2,
  World 2 in free roam has only its rims and the storm skitters over the chasm. `Ch2Director.court()` is null outside the chapter, so
  a roaming encounter there would meet no storm, no wall and no callers.
- **The overlay pattern.** `story/ch2Polish.ts` `polishChapter` lays extra lines and flags over a chapter file without writing it.
  Side stories or a rival's interjections could use the same call with their own JSON.

## 8. Files and tests

New: `lib/babylon/adventure/story/ch2Polish.ts`, `lib/adventure/story/ch2-polish.json`,
`lib/babylon/adventure/story/ch2Readiness.test.ts` (29 tests), this file.

Edited: `story/data.ts` (the active chapter files), `story/chapter.ts` (the re-fuse), `story/session.ts` (`continueStory`, the
knob read), `world/ch2/storm.ts` (the caller's words, the friend's place), `world/ch2/view.ts` (one line: the friend stays shown),
`lib/babylon/modes/AdventureMode.ts` (one import, one line), `lib/feel-panel/knobs.ts`, `lib/feel-panel/knobs.test.ts`,
`docs/FEEL-PANEL.md`.

Run: `env -u DATABASE_URL -u DIRECT_URL npx --no-install vitest run lib/babylon/adventure/story lib/babylon/adventure/world/ch2`.
