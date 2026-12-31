# Chapter 3 and side stories (quality pass 24, audit Phase 15 second pass, 2026-12-23)

This pass built two things for Open Run's story, both switched off:

- **Side stories**: a reusable system for short optional arcs attached to a mentor or a rival, with two draft stories to exercise it.
- **Chapter 3**: scaffolding only. A draft outline of ten beats, a switch, the unlock after Chapter 2, and a scripted run to its end.

**Nothing here was seen or played.** The pass was built headless: no dev server, no browser, no phone. Every "plays" below means the
scripted player finished it in the pure simulation.

**Nothing here is approved story.** The owner decided on 2026-12-22 that the owner writes the story's names and real-life moments
(`docs/OWNER-DECISIONS.md`: "Story Chapter 2 stays off until the owner writes its names, real-life moments and title"). So this pass
holds structure and marked drafts. No final name was written, and both switches ship 0.

## 1. The short answer

| Question | Answer |
|---|---|
| Is there an approved outline for Chapter 3? | **No.** `docs/STORY-PROPOSALS-2026-12.md` §4.3 has one sketched line for it ("3 — Break Out"), and §4 says of itself "a sketch for the owner's interview, not a plan". The owner's card recorded the ladder's place names and said "Nothing is built: the ladder comes after Chapter 2". |
| So what is the Chapter 3 file? | A **draft outline** that follows that one line as far as existing pieces allow. Every spoken line is an open slot. It is §3 below, offered as a proposal. |
| Are side stories in any approved plan? | The idea is: §4.1 lists "side quests from people you meet" and "the people you lifted". No side story has an outline. The two here are drafts. |
| What ships on? | Nothing. `story.ch3` 0 and `advStory.sideStories` 0. With both at 0 the game is exactly as before (tested by object identity). |

## 2. The switches

| Switch | Where | Ships | What it does |
|---|---|---|---|
| `story.ch3` | `lib/babylon/adventure/story/ch3.ts` `STORY_CH3` | **0** | Chapter 3's scaffold is listed third in the story, so it starts once Chapter 2 is finished. It needs `story.ch2` on too. Alone it changes nothing. |
| `advStory.sideStories` | `lib/babylon/adventure/story/sideStories.ts` `ADV_STORY_SIDE_STORIES` | **0** | Side stories are offered in free roam. |
| `story.ch2` | `story/ch2.ts` | 0 | Chapter 2. Not changed by this pass. |
| `story.showDraftTags` | `story/shown.ts` | 0 | 1 shows the `[PLACEHOLDER]`, `[DRAFT]` and slot notes for the owner's review. Not changed, except that it now also covers `[LINE SLOT: …]`. |

Both new switches are feel knobs in the group "Adventure · story (pass 24)".

**How Chapter 3 stays out of the story.** It mirrors Chapter 2. `lib/adventure/story/index.json` (approved) lists Chapter 1 only.
`ch2-index.json` adds Chapter 2 while `story.ch2` is on. `ch3-index.json` adds Chapter 3 on top of that while `story.ch3` is also
on (`story/data.ts` `STORY_INDEX_CH3`). A chapter file the index does not list is never read.

## 3. Chapter 3: the draft outline (a proposal)

Working title: `[PLACEHOLDER] Chapter 3 — Break Out` (the words of §4.3's line). File:
`lib/adventure/story/chapters/03-break-out.json`. It is `placeholder: true`, with no `approved` card.

The source line, in full: "The storm parts, and for the first time you fly out over the home continent, riding your partner (now
big enough to carry you). A team across town needs one more player, and you learn to play as one of five, not one alone. Your first
pickup games start the board of people you lifted."

"Stand-in" in the table means the beat is played in a place that exists today because the real place is not built.

| # | Beat | Kind | Where today | What the player does | Lines | What the real chapter needs |
|---|---|---|---|---|---|---|
| 1 | `b01-sky-opens` | cutscene | World 2, the event court | Reads | c3l01 (slot), c3l02 (**real-life slot**), c3l03 (slot, only if `ch02.answer` is `together`) | The gap in the clouds drawn (also open from Chapter 2's last beat) |
| 2 | `b02-to-the-edge` | travel (a cut) | World 2: event court to the arrival spot | Nothing: the party is placed at the storm's edge | none | **Stand-in.** The walk out through the district |
| 3 | `b03-first-flight` | travel (flight) | World 2 to the hub's south landing, about 180 m over the void | Fused by the story, takes off, flies, lands | none (HUD) | **Stand-in.** The open flight over the home continent, riding the partner. The home continent (Hearthland on the owner's card) does not exist |
| 4 | `b04-team-calls` | dialogue | The hub's landing | Reads | c3l04 (slot), c3l05 (**real-life slot**), c3l06 (slot, only if `ch01.stance` is `lead`) | The teammate has no body |
| 5 | `b05-your-part` | choice | The hub's landing | Picks "I find the open player" or "I take the shot" (both `[DRAFT]`). Writes `ch03.role` | c3l07 (slot) | The owner's choice and its words |
| 6 | `b06-across-town` | travel (gate) | The hub, up 8 m to the upper gate, into World 2 | Fused, flies up, walks into the gate | none (HUD) | **Stand-in** for "across town to the gym". The hub's ground gate (`gate.w3`, The Lantern Gym) leads nowhere |
| 7 | `b07-meet-the-team` | objective (reach) | World 2, the park court | Walks onto the court | none (HUD) | **Stand-in** for the gym (SET-02) and a team of five on it |
| 8 | `b08-grey-edges` | fight | World 2, the park court | Sends off three Drizzles and a Gust | none (HUD) | **Stand-in** for "learn to play as one of five": a team basketball beat. Nothing in the game judges one yet |
| 9 | `b09-one-of-five` | cutscene | The park court | Reads. Sets `ch03.team` | c3l08 (slot: the grey is restored, nothing hurt), c3l09 or c3l10 (slot, by `ch03.role`), c3l11 (**real-life slot**) | The team on the court |
| 10 | `b10-people-you-lifted` | cutscene | The park court | Reads. The chapter's done flag is set | c3l12 (slot), c3l13 (slot) | The board of people you lifted (not built) |

Facts about the scaffold:

- **13 lines, all open slots.** No agent wrote a spoken line of Chapter 3. Ten are `[LINE SLOT: what the line does]` and three are
  `[REAL-LIFE SLOT: …]`. A player sees "…" for each. The slot's note says what the line is for.
- **No boss, no spell, no XP.** §4.3 names no boss for Chapter 3. Whether it has one is the owner's call.
- **It reads what came before.** Lines c3l03 and c3l06 are conditional on Chapter 2's answer and Chapter 1's stance; c3l09 and
  c3l10 on its own choice. `ch03.team` is written for a later chapter to read.
- **Its world id is `w2`.** `assumption:` a stand-in, because a chapter must name a world that exists. It is flagged in
  `ch3-index.json` and `story/ch3.ts`.
- **One new encounter, no new body.** `ch3.grey1` places four existing storm foes round the park court's spawn. It is laid over
  World 2 only while Chapter 3 is in the index; `world2.ts` is not edited.

**What the script proves.** From a real finished-Chapter-2 save the scripted player plays all ten beats in order in 83 story
seconds, with no fall and no error; the flight of beat 3 is about 13 s in the air. Every one of the ten saves resumes at its beat
after a reload and plays to the end. A save that is mid-Chapter-3 still loads with `story.ch3` off (free roam, its place kept).

### Chapter 3: every slot the owner must write

| Slot | Kind | Note in the data |
|---|---|---|
| Title | name | Working title "Break Out" |
| Cast: `teammate` | name | `[PLACEHOLDER] Teammate` |
| c3l02 | real-life | The first time you left the court you grew up on: where you went, and how it felt to go |
| c3l05 | real-life | The first team that asked you to play with them: who asked, and what they said |
| c3l11 | real-life | The moment you first felt like one of five and not one alone |
| c3l01, c3l03, c3l04, c3l06 to c3l10, c3l12, c3l13 | story lines | Ten lines; each note says what the line does |
| The two choices of beat 5 | words | Drafts: "I find the open player", "I take the shot" |
| Seven HUD lines | words | Drafts, each `[DRAFT]` |
| The recap and "to be continued" | words | Drafts, each `[DRAFT]` |
| Then | approval | `placeholder: false` and an `approved` card on the chapter, as Chapter 1 has |

### Chapter 3: what it needs that does not exist (not faked, listed)

| Need | Today | Size (from STORY-PROPOSALS §4.4) |
|---|---|---|
| The home continent (Hearthland) as a world you fly over | Not built. Beats 2, 3 and 6 use the hub and World 2 | XL: seamless continents, streaming |
| Riding the partner in open flight | Beat 3 is a fused flight. The partner is "now big enough to carry you" only in the outline | Part of the flight work |
| The gym (SET-02) and its kit | The models are not in the repo (STORY-PROPOSALS §5, C14) | Art |
| A team of five: four bodies, names, a way to play as one of five | Not built. Beat 8 is a fight as a stand-in | A new kind of beat, bodies, art |
| A basketball beat outside Chapter 2 | The only judge of a `court` beat is Chapter 2's own director, tied to Chapter 2's beat numbers | M: a general court judge |
| Pickup games, drifting glints, the board of people you lifted | Not built | M each |
| The teammate's body; the gap in the sky | Not drawn | Art |
| Where `gate.w3` leads | Nowhere. The names card calls World 3 "The Lantern Gym"; the interview says Chapter 3 opens into continents | The owner's call |

## 4. Side stories: the system

A side story is a short optional arc of **3 to 5 beats** that belongs to one mentor or one rival. It is data: one JSON file beside
the chapters, in `lib/adventure/story/side/`. Its beats are the chapter format's own beats, so the one chapter runner plays it and
the dialogue box, the HUD line, the taps and the skips are the ones a chapter uses.

| Part | How it works | Code |
|---|---|---|
| Authoring | `id`, `kind` (mentor or rival), `castId`, a `[PLACEHOLDER]` title, where it starts, what unlocks it, its beats, the encounters it brings, what it pays | `story/sideStories.ts` `SideStory` |
| Unlocking | Chapters finished (their done flags), other flags, the partner's bond, a reputation step, other side stories finished. The bond and the reputation step arrive as plain numbers | `sideUnlocked` |
| Tracker | One row per story: locked (and what is missing), available (and its hint), active (beat 3 of 5 and its HUD line), done | `sideTracker`, `sideLog` |
| Encounters | Existing foes only, placed by offset round an existing spawn. Laid over the map without editing any world file | `story/extraEncounters.ts` |
| Offering | In free roam, the first story that this map can play, is unlocked and is not done, waits at its start spawn | `story/sideDirector.ts` `offer` |
| Starting | Stand on the start for 1.5 s, having first been somewhere else. Loading in on the spot, or finishing a chapter there, does not start it | `SideStoryDirector.update` |
| Save | Three story flags and nothing else: `side.active`, `<id>.beat`, `<id>.done`. No save version change, no new field. A side story never writes `story.chapterId` or `story.beatId` | `sideDirector.ts`; `story/chapter.ts` `start(…, { aside: true })` |
| Resume | A save taken mid-story resumes at its beat when the session starts | `resume` |
| Rewards | Adventure XP through the story's own grant; a story fusion (see below) | `onRunnerEvent` |

**Rewards use only what exists.** XP goes through the story's own `xp` event (source `story`). For the bond there is **no direct
grant anywhere in the game**: the bond grows when the party fuses (+3) and when it fells a foe together (+1). So a side story's bond
reward is a story fusion at its end (`reward.fuse`), the same call Chapter 1's finale makes. No bond function was added.

**Old saves load unchanged.** A real finished-Chapter-1 save and a real mid-Chapter-1 save, both taken from a scripted run, load
field for field with the switch off and on, and a session on them writes no side flag until a story is picked up. A save that is mid
side story still loads with the switch off: free roam, the three flags kept for when it is back on.

**It does not look like a chapter to the rest of the app.** A side story's beat and its end are not passed on as a chapter's, so
the page does not stamp chapter pay for it and does not raise a chapter end card. A side story pays no account XP and no LC.

### The schema test

`story/sideStories.test.ts` validates both files and shows each rule bites by breaking a copy. The rules:

- 3 to 5 beats; every beat kind exists; a side story may not use a `court` beat or a `storm` or `callers` goal (only Chapter 2's
  director can judge those); it teaches no spell.
- Every place exists in its world: the start, each checkpoint, each travel target, each gate, each reach goal, each encounter's
  spawn. The whole map with the side encounters laid over it passes the map's own lint (every foe on the ground, every id once).
- Every foe and boss has a def in the story bestiary.
- Every speaker is in the cast, and the mentor or rival it belongs to is too.
- No dangling flag: every flag it reads is written by a chapter, a system gate or itself; every flag it writes is its own
  (`<id>.…`) and is read by one of its lines or listed in `keeps`.
- It is a draft and says so: a `[PLACEHOLDER]` title, `placeholder: true`, every line `[DRAFT]` or a `[REAL-LIFE SLOT: …]`, every
  HUD line and choice `[DRAFT]`. There is no "approved" state for a side story yet (see §8).

## 5. The two draft side stories

Both start on the hub's south landing (`hub.landing`). Both are drafts written to exercise the system.

### 5.1 The mentor's: `side.mentor.lamplight`

File `lib/adventure/story/side/mentor-lamplight.json`. Title `[PLACEHOLDER] Side story — The Dark Lamp`. Attached to the cast id
`guide` (The Lamplighter, the owner's name). Unlock: Chapter 1 finished. Pays 40 XP and a story fusion. It plays on the story as
it ships today (Chapter 1 only).

| # | Beat | Kind | Where | What the player does | Lines |
|---|---|---|---|---|---|
| 1 | `s1-ask` | dialogue | The hub's landing | Reads | sml01 (draft), sml02 (**real-life slot**), sml03 (draft) |
| 2 | `s2-gate` | travel (gate) | The hub, into the Stonerise gate | Walks into the gate | none (HUD) |
| 3 | `s3-lamp` | fight | Stonerise, by the arrival spot | Sends off two swarms and a skitter | none (HUD) |
| 4 | `s4-lit` | cutscene | Stonerise | Reads | sml04 (draft: nothing was hurt), sml05 (**real-life slot**) |
| 5 | `s5-home` | travel (a cut) | Back to the hub's home | Nothing: the party is placed at home | none |

Drafted strings (an agent's, for the owner to approve or rewrite):

| Id | Who | Text |
|---|---|---|
| hint | HUD | Someone is waiting at the south landing |
| sml01 | The Lamplighter | The first lamp out past the gate has gone dark. Would you walk out and wake it for me? |
| sml03 | partner | A walk and a lamp. We can do that. |
| s2-gate | HUD | Step through the first gate |
| s3-lamp | HUD | Send the grey off the old lamp |
| sml04 | partner | It is lit again. Nothing was hurt. The grey just went home. |
| s5-home | HUD | Head home |
| recap | end | You walked back out to the first lamp and woke it. Some jobs only make sense once they are done. |

Slots for the owner: the title; sml02 (something a real mentor asked you to do that you did not understand until later); sml05
(what your mentor said, or did not say, when you came back).

### 5.2 The rival's: `side.rival.echo`

File `lib/adventure/story/side/rival-echo.json`. Title `[PLACEHOLDER] Side story — You Will Hear Me Again`. Attached to the cast id
`shadow` (Chapter 2's shadow, whose last line is "You'll hear me again"). Unlock: Chapter 2 finished and a bond of at least 10. It
carries a reputation step of 0, so the field is exercised without needing reputation. Pays 60 XP and a story fusion. It needs
`story.ch2` on: its cast entry and its world come with Chapter 2.

| # | Beat | Kind | Where | What the player does | Lines |
|---|---|---|---|---|---|
| 1 | `s1-voice` | choice | The hub's landing | Reads, picks an answer. Writes `side.rival.echo.reply` | sre01 (draft), sre02 or sre03 (draft, by `ch02.answer`), sre04 (**real-life slot**) |
| 2 | `s2-up` | travel (gate) | The hub, up to the upper gate, into World 2 | Fused, flies up, walks in | none (HUD) |
| 3 | `s3-old-court` | objective (reach) | World 2, the park court | Walks onto the court | none (HUD) |
| 4 | `s4-rematch` | fight | The park court | Outplays the echo: one boss body | none (HUD) |
| 5 | `s5-quiet` | cutscene | The park court | Reads | sre05 or sre06 (draft, by its own choice), sre07 (**real-life slot**), sre08 (draft) |

Drafted strings:

| Id | Who | Text |
|---|---|---|
| hint | HUD | A voice you know is waiting at the south landing |
| sre01 | shadow | Told you. You would hear me again. |
| sre02 | shadow, if you answered "I'm still playing" | You said you were still playing. Are you? Or are you just busy? |
| sre03 | shadow, if you answered "Not alone, I'm not" | You said not alone. Look around. Who came with you today? |
| choice | player | Meet me at the old court / Say what you came to say |
| s2-up, s3-old-court, s4-rematch | HUD | Fly up to the upper gate / Go back to the old court / Outplay the echo |
| sre05 | shadow, if "Meet me at the old court" | Fine. You played. I will be quiet for a while. |
| sre06 | shadow, if "Say what you came to say" | I only say what you are already thinking. Quiet now. For a while. |
| sre08 | partner | It is not gone. It is just quiet. That is enough for today. |
| recap | end | The voice came back, the way it said it would. You went to the old court and played it quiet again. |

Slots for the owner: the title; the echo's name (the HUD says `[PLACEHOLDER] echo`); sre04 (a time the quitting voice came back
after you thought you had beaten it: when, and what it said); sre07 (what you do now when that voice comes back).

The rival is restored, never ended: its last lines say it is quiet, not gone. The rematch is a `fight` beat, so it adds nothing to
the save's list of cleared bosses.

**What the script proves.** The mentor's story is played to its end on the Chapter-1-only story (about 21 story seconds from the
first line), it is saved at every beat, and each of those five saves resumes at its beat after a reload and finishes. After a real
Chapter 2 run, one session plays the mentor's story and then the rival's, starting from World 2 and walking home through World 2's
own gate. In both runs the only flags added are the stories' own, and the story's chapter, beat, bosses and spells are untouched.

## 6. Art asks

Nothing new was drawn, and no model was added. Everything a side story or Chapter 3 shows is a body or a place that already exists.

| What | Today | The ask |
|---|---|---|
| The echo (the rival's rematch) | **A stand-in.** The generic boss body the game builds in code. It is not the grey copy of the hero that Chapter 2's shadow wears (that body is tied to Chapter 2's own boss id in `AdventureMode.ts`), and not the player's own look | The shadow's body here too, then the player's own look, as Chapter 2 asks |
| The mentor at the landing | Nothing is drawn. The Lamplighter is a voice | A body at the landing, or the owner's decision that the guide stays a voice |
| A sign that a side story waits | Nothing is drawn and the HUD says nothing (§7) | A marker at the landing, and the hint line on the HUD |
| The dark lamp at Stonerise | Nothing is drawn: the fight happens on the arrival ground | A lamp that is dark, then lit |
| The side story's foes | Chapter 1's code-built stand-in bodies | As Chapter 2's art asks: real bodies |
| The teammate, the team, the gym, the home continent, the sky | Not drawn or not built (§3) | As listed in §3 |
| Voice | Device text-to-speech | Recorded lines, the owner's call |

## 7. What remains

**The owner's words and decisions** (§8 lists the decisions): everything in the slot tables above.

**Not wired to the screen.** The system is complete in the simulation; the page shows less than it knows:

- The hint ("Someone is waiting at the south landing") is ready (`session.side.hint()`), but the story page's HUD does not read it.
  That is one line in `lib/babylon/modes/AdventureMode.ts`, which this pass did not edit. So with the switch on today, a player
  finds a side story only by standing on the landing.
- ~~There is no tracker on screen.~~ **Wave 8 (2026-12-28):** the story pause screen lists the side stories under the SKILLS
  entry (`components/adventure/SideStories.tsx`, `story/sideUi.ts`): locked and what is missing, waiting and where, the step being
  played, done. Read-only, asked for each time the pause screen opens. Its words are an agent's drafts. Nobody has seen it.
- ~~A side story has no end card.~~ **Wave 8:** a finished side story raises the chapter's end card saying SIDE STORY COMPLETE,
  with its recap and its XP. It is a draft card by rule (the DRAFT chip shows with `story.showDraftTags` on). It is not saved: a
  reload after a side story shows no card. The story fusion it pays is not listed on the card. Nobody has seen it.
- (The hint line above was wired in wave 6: `story/sideHud.ts`.)
- The start-of-beat sound a chapter plays is not played for a side story, because its beat events are held back from the page.
- Nothing passes a reputation step in (it reads as 0). The seam is `StorySessionOptions.reputationStep`, a plain number. Connecting
  it means `AdventureMode.ts` reading `lib/reputation`, which needs a line on `lib/reputation/isolation.test.ts`'s allow list.

**Limits of the design as built:**

- Side stories are offered only in free roam. A chapter in progress, or one that starts on load, comes first. With every chapter on,
  the window for a Chapter-1 side story is short (after the end card, before a reload starts Chapter 2). A real fix is for chapters
  to start from their hub gate and not on load; that is a larger change and an owner decision.
- One side story at a time, in the data's order. There is no way to decline one or to leave one part-way except by closing the game.
- A beat's own progress is not saved (as in the chapters): reloading mid-fight restarts that fight.
- The mentor's story ends with the party fused at the hub for the length of a fusion, because the fusion is the bond reward.
- A side story cannot use a basketball beat (see §3: no general court judge).
- The chapter runner still holds one chapter director (`session.ch2`). Chapter 3's scaffold needs none.

**Tests that pin the story as shorter.** As pass 23 recorded for `story.ch2`, older tests say the shipped story is Chapter 1 only,
approved and unmarked. They were not run with `story.ch2` or `story.ch3` at 1. They must be rewritten in the same change that flips
either switch, along with the "ships 0" pins in `ch3.test.ts`, `sideStories.test.ts` and `knobs.test.ts`.

**Chapter pay.** Chapter 3 is not in `lib/rewards/chapterPay.ts` and pays nothing. Not added: it is a money decision.

**Captures and play.** None was taken. Before either switch is considered: a frame of every beat of both side stories and of the
Chapter 3 scaffold; the `adventure-story` phone row re-measured with the rival's boss body on the park court; and a person playing
the pick-up (is 1.5 s on the landing right, and is it clear that something started?).

## 8. Owner decisions owed

1. **Chapter 3's outline.** This draft is a proposal built from one sentence. Approve, change or replace it; and say whether
   Chapter 3 has a boss.
2. **Where the ground gate leads.** `gate.w3` is named The Lantern Gym; the interview says Chapter 3 opens into continents.
3. **Should the Lamplighter have a side story at all?** The owner said mentors appear only briefly, and the Lamplighter was picked
   so that "the owner's real mentor [is] free for a real-life slot later". The draft is attached to `guide` so it can be tried
   without Chapter 2. It could belong to Chapter 2's `mentor` instead.
4. **Which rival.** The draft uses Chapter 2's shadow. The proposals also hold a human rival for Chapter 4 (C9).
5. **When side stories may start**: only in free roam (as built), or between chapters by choice.
6. **What a side story pays**, and whether it should ever pay more than Adventure XP and a fusion.
7. **An approved state for side stories.** Today the lint refuses a side story that is not a placeholder. When the owner approves
   one on a card, the lint needs the same third state the chapters have.

## 9. Files and tests

New: `lib/babylon/adventure/story/sideStories.ts`, `sideData.ts`, `sideDirector.ts`, `extraEncounters.ts`, `ch3.ts`,
`sideStories.test.ts` (26 tests), `ch3.test.ts` (19 tests); `lib/adventure/story/ch3-index.json`,
`lib/adventure/story/chapters/03-break-out.json`, `lib/adventure/story/side/mentor-lamplight.json`,
`lib/adventure/story/side/rival-echo.json`; this file.

Edited: `story/data.ts` (the Chapter 3 index and file), `story/chapter.ts` (`start(…, { aside })`: a side story leaves the story's
own place alone), `story/session.ts` (the side director, the add-ons' encounters), `story/shown.ts` (`[LINE SLOT: …]` shows as a
pause), `story/playthrough.ts` (the script plays a beat by its kind for any chapter that is not Chapter 1 or 2, and walks to a
waiting side story), `lib/feel-panel/knobs.ts`, `lib/feel-panel/knobs.test.ts`, `docs/FEEL-PANEL.md`.

Not edited: any world file, `AdventureMode.ts`, Chapter 1, Chapter 2's file and overlay, `roam/`, `combat/`, `magic/`, `skills/`.

Run: `env -u DATABASE_URL -u DIRECT_URL npx --no-install vitest run lib/babylon/adventure/story lib/babylon/adventure/world`.
