# Finishing the story (lane/story, 2026-11-21)

**Owner, 2026-11-21:** "Make sure the story and online play is finished." This lifts the story hold of 2026-11-12 and 2026-11-17
(recorded in `docs/OWNER-DECISIONS.md`). Online play is its own lane; this file is the story.

`assumption:` "the story" is **the Adventure's story** (`/play/adventure`): the one story the game has now, with Venice as its hub
(owner 2026-10-20 "Adventure REPLACES Story"; 2026-11-17 "Venice replaces the plain plaza hub as the Adventure's hub"). The old Story
mode, The Nexus Initiative (`/story`), is retired from the menu but not deleted (deleting it is the owner's call).

`assumption:` "finished" means finished **up to the last chapter that exists**, Chapter 1. Every chapter after it is the owner's
autobiography (ADVENTURE-PLAN Phase E), so it waits on the owner's text.

---

## 1. What the story is today, measured by playing it

How it was measured:
- **Headless, the whole chapter** (`lib/babylon/adventure/story/playthrough.test.ts`, `progress.test.ts`): a scripted player plays
  Chapter 1 through the real input path and every system — the hub, the gate, the rail, the wall run, the homing chain, two camps,
  the mid-boss, a choice, the boss, the first fusion, the flight home.
- **Continue, from every step** (`progress.test.ts`, `scripts/probes/story/resume-sweep.ts`): the chapter's saves are written to a
  device store, read back as a reload reads them, and the chapter is played on from each one.
- **In a browser, the real page** (`scripts/probes/story/story-rig.mts`): the real `/play/adventure` stage (picker, start screen, HUD,
  dialogue box, pause, end card) rendered on a 390 × 844 touch screen, the chapter played by the page's own `?demo=1` script, a
  picture of every screen; and the real Venice hub mode walked to the story gate. The pictures are in the lane's scratch folder; the
  contact sheet is `story-contact-sheet.jpg` there.

**The story, start to finish (Chapter 1, 16 beats):**

| # | Beat | What the player does |
|---|---|---|
| 1 | Home (scene) | The guide and the partner talk: 4 lines |
| 2 | Objective | Step through the first gate in the hub |
| 3 | Travel | Through the gate into World 1 |
| 4 | Dialogue | 2 lines on arrival |
| 5–7 | Objectives | Grind the rail across the gap; run the wall; chain across the chasm (homing dash) |
| 8 | Fight | Clear the camp (40 XP) |
| 9 | Boss | Beat the mid-boss (60 XP) |
| 10 | Scene | The partner's element becomes yours: you learn its bolt |
| 11 | Fight | Clear the second camp (50 XP) |
| 12 | Choice | "Side by side" or "I go first" (saved as a flag; nothing reads it yet) |
| 13 | Boss | Beat the chapter's boss (120 XP) |
| 14 | Scene | The first fusion: fusion and flight unlock |
| 15 | Travel | Fly home across the void |
| 16 | Scene | Home again (100 XP); "Rest. The next gate will wake soon." |

The first time, the player picks a partner (one of three creatures, or a character from their own Creator looks) and sees the
controls. The save is on the device (`fel.adventure.save.v1`), written at every beat and every 30 s; nobody's save goes to the
server yet (that needs the owner's database table).

## 2. Where a player hit a dead end, a placeholder, missing text, a broken link or a crash (measured, before this lane)

| # | What | How it was measured | Before |
|---|---|---|---|
| D1 | **A camp that can never be cleared.** A monster knocked off a camp's edge fell for ever, still alive, so the fight never ended: a soft lock. | Continue sweep: 48 resumes (16 saved steps × 3 seeds) | 3 of 48 never finished: a skitter at y −14,629, a swarm at y −14,246 (and one more), the player standing at the checkpoint for good |
| D2 | **No ending.** The last scene ends straight into the hub with no word that the chapter is over, what it gave you, or what comes next. | Browser rig, the chapter's end | See §2b |
| D3 | **The start screen always says START and Chapter 1's title**, mid-chapter and after it. The resume itself worked. | Browser rig, a reload mid-chapter and after the end | See §2b |
| D4 | **No way out of the page.** The start screen and the pause screen had no link back to Play or Venice. | Browser rig, every link on every screen | See §2b |
| D5 | **No way in.** `/play/adventure` was linked from nowhere; the Play tab's "Story" door opened the old Nexus story. | `lib/babylon/adventure/host/hiddenRoute.test.ts` held it unlinked | 0 doors |
| D6 | **No door from Venice**, the story's hub. | Venice's spots (`lib/adventure/venice/layout.ts`) | 0 doors |
| D7 | **Hub gates that say nothing.** After the chapter, two of the hub's three gates lead nowhere yet; walking into one does nothing and says nothing. | Headless: `runtime.gateAt()` in each | 2 silent gates |
| D8 | **Placeholders everywhere a name goes** (the hub, the guide, the warden, the worlds, the chapter, the bosses, the partner species) and the dialogue box's PLACEHOLDER tag on every line. | `lib/adventure/story/*.json`, the bestiary | By design until the owner names them |
| D9 | **No account reward.** The chapter pays Adventure XP into the save only; no account XP, no Lab Credits. | `app/play/adventure/stage.tsx` `resultSink` does nothing | Owner's decision (money) |

### 2b. The browser rig, before → after

The same rig on the release tree (`fc6dc94e`, before) and on this lane (after), a 390 × 844 touch screen, a guest on a fresh device.

| Screen | Before | After |
|---|---|---|
| Partner picker (first run) | shown; no link out | shown; no link out (the next screen has one) |
| Start screen | "THE ADVENTURE · [PLACEHOLDER] Chapter 1 — The First Gate", one button START, **0 links** | "THE ADVENTURE · CHAPTER 1", the chapter's title, START, **Back to Play** |
| Start screen after the chapter | START and Chapter 1's title | "ALL 1 CHAPTER PLAYED · THE HUB IS YOURS TO EXPLORE", **EXPLORE THE HUB**, Back to Play |
| Start screen after a reload mid-chapter | the same START and Chapter 1 title (the resume itself worked: it landed at the saved step's checkpoint) | "CHAPTER 1 · 8 OF 16 · Clear the camp", **CONTINUE** (landed at the camp's checkpoint, as before) |
| A scene | the dialogue box with its PLACEHOLDER tag and SKIP | the same |
| Play | the HUD and the objective line; the touch deck | the same |
| Pause | MIRROR, REBIND, RESUME, **0 links** | the same, **Back to Play**, and "Your progress is saved on this device at every step." |
| The chapter in the browser (the page's own `?demo=1` script, fast-forwarded) | stuck at camp 1 for good: 803 s of game time in, the player back at the checkpoint, the camp never cleared (D1) | **finished**: all 16 beats, the end card ("Chapter 1 complete", +370 Adventure XP, level 4, the partner's bolt, fusion and flight, "To be continued", Keep exploring / Back to Play); the save on the device says the chapter is done |
| Venice | no door to the story | the story gate's card ("Play the story" → `/play/adventure?from=venice`); the story says **Back to Venice** (`/play/venice?spot=story.gate`); back in Venice the player stands at (36.5, −69), beside the gate, facing it |
| Page errors | 0 | 0 |

## 3. What "finished" needs

Sizes: S ≤ 1 day, M 2–4 days, L a week or more. Order is the build order.

| Order | Gap | Kind | Size | State |
|---|---|---|---|---|
| 1 | D1 the camp soft lock | Code | S | **Built** (knob `story.foeFallBack`) |
| 2 | D4 a way out of every screen | Code | S | **Built** |
| 3 | D2 the end card and "to be continued" | Code + owner words | S | **Built**; the words approved as drafted (owner 2026-12-03, card v14), no `[DRAFT]` mark |
| 4 | D3 the start screen: START / CONTINUE / EXPLORE THE HUB | Code | S | **Built** (knob `story.startProgress`) |
| 5 | D5 the Play tab's Story door opens the Adventure | Code | S | **Built** (switch `NEXT_PUBLIC_STORY_DOOR=nexus` puts it back) |
| 6 | D6 the story gate in Venice, and the way back to it | Code | M | **Built** (knob `venue.storyDoor`) |
| 7 | D7 a shut gate says so | Code | S | **Built** (knob `story.shutGateLine`) |
| 8 | Continue proof from every step, and the story walk in a browser | Tests | S | **Built** |
| 9 | Names for everything marked `[PLACEHOLDER]` | **Owner** | — | **Done** (owner 2026-12-03, card v14; `lane/story-apply`): every story name picked and applied, display text only, ids and save keys unchanged (§4). The move names, the A2 monsters' names and the Battle Royale's names were not on the card and keep their `[PLACEHOLDER]` |
| 10 | Chapter 1's 16 lines, its recap and "to be continued": the real words | **Owner** (or approve the drafts) | — | **Done** (owner 2026-12-03, card v14: "approve the draft"): `docs/STORY-PROPOSALS-2026-12.md` §2 applied word for word; the chapter is `placeholder: false` with `approved: "owner 2026-12-03 (card v14)"`, no `[PLACEHOLDER]` or `[DRAFT]` mark left |
| 11 | Chapters 2 onward (the autobiography: ADVENTURE-PLAN Phase E) | **Owner** fills Chapter 2's real-life slots; then code M per chapter (world pieces, encounters, beats) | L | Chapter 2's **outline approved** (card v14; STORY-PROPOSALS §3), **built** (2026-12-18) and **on** since the owner approved its words on 2026-12-25 (the slots kept fictional). Chapters 3 onward: the ladder is recorded (§4), nothing built |
| 12 | Account XP and Lab Credits for a chapter | **Owner** decides the amounts (money); then code S | S | Waiting |
| 13 | The save on the account, across devices | **Owner** approves the `AdventureSave` table (a database change); then code M | M | **Built** on `lane/cloud-save` (owner 2026-12-03 "Yes, add it"), switch `ADVENTURE_CLOUD_SAVE_ENABLED` off; the table already existed; the owner's steps: `docs/CLOUD-SAVE-OWNER-STEPS.md` |
| 14 | Creature and boss bodies (today: placeholder shapes); the 3D Art agent's Kaelor, gym and rival models | **Owner / art** (the Grok `.glb` files are not in the repo) | L | Waiting |
| 15 | The story's worlds placed in Venice's zones (VENICE-HUB-PLAN V6: the hub's gates become Venice doors) | Code XL, needs names and art | XL | Later |
| 16 | Retire The Nexus Initiative for good (delete or redirect `/story`) | **Owner** (a deletion) | S | Waiting |
| 17 | Recorded voice for the lines (today: the browser's voice) | **Owner** | — | Waiting (the approved Chapter 1 lines are ready to record) |

## 4. What the owner decided, and what is left

### 4.1 Decided (owner 2026-12-03 22:39 UTC, card v14; applied on `lane/story-apply`)

**Names** (`lib/babylon/adventure/story/names.ts`; display text only: every id and save key is unchanged, so saves keep working):

| What | Was | Now | Where a player sees it |
|---|---|---|---|
| The story mode | "The Adventure" | **Open Run** | the page title, the start screen and title card, the loading card, Venice's "Play Open Run" button |
| The hub | "The Hub" | **Crossroads Court** | the story data, the start screen after the chapter ("Crossroads Court is yours to explore"; the button says EXPLORE THE COURT) |
| World 1 / 2 / 3 (the hub's gates) | "World 1", "World 2", "World 3" | **Stonerise**, **Stormside Courts**, **The Lantern Gym** | the gates and World 1's own title |
| Chapter 1's title | "Chapter 1 — The First Gate" | **Chapter 1 — Where You Go, I Go** | the start screen, the title card, the end card |
| The guide | "Guide" | **The Lamplighter** | the dialogue box |
| The warden (and Chapter 1's boss) | "Warden", "Chapter 1 Warden" | **The Stillwarden** | the dialogue box, the boss, "Defeat the Stillwarden" |
| The mid-boss | "Champion" | **Stonebanner** | the boss, "Defeat Stonebanner" |
| The light spirits on the chain | "Wisp" | **Glints** (one is a Glint) | the homing chain's targets |
| The partners | cinderpup, strideraptor, gardenite | **Hearthpup**, **Skipwing**, **Mossbud** | the partner picker, the Sanctuary's card (their stages keep the Garden's labels) |
| The spells | Fire Bolt … Bond Burst | **court words**: Hot Hand, Splash, Hard Screen, Outlet, Snap Pass, Ice Water, Spotlight, No-Look, Pick Up, Timeout, Hands Up, Read the Floor, Give and Go, Alley-Oop | the HUD, and the Battle Royale's scrolls |
| The Venice story gate | "The Story Gate" | **The Lamplit Gate** | the walk-up card and the mini-map line |

The guards that said "must stay `[PLACEHOLDER]`" (the story map, the spell table, the bestiary, the bosses, the index's cast and hub)
now say "`[PLACEHOLDER]`, or a name the owner picked" (`namedOrPlaceholder`): a name nobody picked still fails (`names.test.ts`).

**Words.** Chapter 1's script, its recap and "to be continued" are the approved drafts (STORY-PROPOSALS §2): seven lines changed, nine
kept, the same beats, line ids, speakers, choices, objectives, numbers and flags. The format gained a third state for it: a chapter
the owner approved on a card (`approved`), which needs no manuscript and may carry no `[PLACEHOLDER]` or `[DRAFT]` mark anywhere.

**Chapter 2's outline: approved** (STORY-PROPOSALS §3). Built on 2026-12-18; its names and words approved by the owner and `story.ch2` turned on, 2026-12-25 (`docs/OWNER-DECISIONS.md`).

**The ladder** (STORY-PROPOSALS §4.2), recorded only; nothing is built, and it comes after Chapter 2:

| Rung | Chapters | Name |
|---|---|---|
| The home continent | 3–4 | **Hearthland** |
| The far continent | 5–6 | **Duneward** |
| Your ship | end of 6 | **The Rebound** |
| The first planet | 7 | **Tidemere** |
| The second planet | 8 | **Lumen** |
| The third planet | 9 | **Seedfall** |
| The finale's world | Finale | **The Everlit Arena** |

**The cast** (STORY-PROPOSALS §5), recorded only; no art or creature is wired into the game until the art files arrive:
- **Change, as described:** Kaelor (the partner's last, flying stage, not a forced slot 1); Kaelor's four looks (branch looks for every
  species, from the Sanctuary's care, one system); the car-dunk posters (no real car badge, our own staging, for the finale); the keyframes
  (references, re-mapped to the owner's chapters); the manta (a Coast creature); the owl (a cameo beside the guide); the ram (a world
  creature); the rival (Chapter 4's rival; the owner still picks between the painted sheet and the Blender WIP); the "Vane" idea (keep the
  idea, drop the name); the world map (the zones become the ladder); the fox (the friend's partner at the end of Chapter 2).
- **Use:** the Chapter 2 district layout (as the layout reference); the Chapter 1 foes and boss designs (ART-PROMPTS §3b); the gym and
  street kit (once pushed as `.glb` with a licence line); the Sanctuary (built); the set paintings (as look references, re-numbered).
- **Skip:** the bison and the panther.

### 4.2 What is left for the owner

- **The real-life slots** in Chapter 2's outline (`[REAL-LIFE SLOT: …]`): the court, the first thing that called you away, the mentor,
  the friend. Chapter 2 is built once they are filled.
- **What a chapter pays to the account** (XP, Lab Credits), or "none": the separate money decision (row 12).
- **The art files:** the Grok `.glb` models with a licence line (the gym and street kit, the rival, the creatures and bosses), and the
  posters for the finale (row 14).
- **Recorded voice** for the lines (row 17).
- **Chapter 2's build**, once the slots are filled (row 11), and the names a later card picks for it (the Downpour, the shadow rival,
  the storm-born foes, the chapter's title).
- Still open from before: whether The Nexus Initiative (`/story`) is deleted, redirected or kept (row 16), and the **name search** for
  any picked name before it goes outside the app (outward-facing, so no agent does it).

## 5. Built in this lane (phase 2), and how it was checked

| What | Where | Checked by |
|---|---|---|
| A foe that falls out of the world goes back to its spawn (D1) | `lib/babylon/adventure/world/story/runtime.ts` (`story.foeFallBack` 1) | Resume sweep: before 3 of 48 resumes never finished (control, knob 0); after 128 of 128 finish (16 saved steps × 8 seeds); the browser chapter finishes |
| START / CONTINUE / EXPLORE THE HUB, where you are (D3) | `lib/babylon/adventure/story/progress.ts`, `app/play/adventure/stage.tsx` (`story.startProgress` 1) | `progress.test.ts`; the browser rig's reload screens |
| The chapter's end card, "to be continued" (D2) | `components/adventure/StoryEndCard.tsx`, `progress.ts` `chapterEnding`, the `ending` lines in `lib/adventure/story/*.json` (`[DRAFT]`), `AdventureMode` (`story.endCard` 1) | `progress.test.ts` (the card's numbers against a real headless run; the `[DRAFT]` guard with mutation checks); the browser rig |
| The way out: Back to Play, or Back to Venice (D4) | `app/play/adventure/stage.tsx`, `lib/adventure/venice/storyDoor.ts` `storyExitFor` | `storyDoor.test.ts`; the browser rig (start, pause, end card) |
| The Play tab's Story door opens the Adventure (D5) | `lib/nav/doors.ts` (`NEXT_PUBLIC_STORY_DOOR=nexus` restores `/story`) | `lib/nav/storyDoor.test.ts`, `hiddenRoute.test.ts`, `reachability.test.ts` |
| The story gate in Venice and the way back to it (D6) | `lib/adventure/venice/storyDoor.ts`, `storyDoorView.ts` (one draw), `VeniceHubMode.ts`, `app/play/venice/{stage,wayfinding}.tsx` (`venue.storyDoor` 1) | `storyDoor.test.ts` (the walk on the real host with every solid, from the court gate, each court and the boat); the browser rig (the real Venice mode: the walk, the card, the landing at 36.5, −69) |
| A shut hub gate says "This gate is still asleep" (D7) | `AdventureMode.ts` `storyObjective` (`story.shutGateLine` 1) | `progress.test.ts` (both shut gates answer shut after the chapter) |
| Continue from every saved step | `progress.test.ts`, `scripts/probes/story/resume-sweep.ts`, `resume-diag.ts` | 16 saved steps: each written to a device store, read back, CONTINUE names the right step, the chapter plays on to the end |
| The story walk in a browser | `scripts/probes/story/story-rig.mts` (+ `story-entry.tsx`, `venice-entry.tsx`, `contact-sheet.mts`) | One guest from the picker to the end card, a reload, a mid-chapter CONTINUE, the Venice round trip; 0 page errors |

Not measured: a real phone; the production build (the rig renders the real stage and modes with esbuild, not `next build`); a signed-in
player (the save policy is unchanged: everyone's story stays on the device); The Nexus Initiative's own pages (`/story`, which needs
the database and sign-in).

**No bracket tags on screen** (coordinator 2026-11-21: "Players must never see the literal bracket tags"; the next deploy puts the
doors live). The data keeps its `[PLACEHOLDER]` and `[DRAFT]` marks for the owner and the tests (since card v14, Chapter 1 and the
story's names carry none: they are the owner's); every story string on screen goes
through `lib/babylon/adventure/story/shown.ts`, so the HUD says "Fire Bolt", not "[PLACEHOLDER] Fire Bolt", and the dialogue box's
PLACEHOLDER chip and the end card's DRAFT chip are hidden. Knob `story.showDraftTags` 0 (default); 1 shows the tags and chips for the
owner's review (feel panel or a `?playtest=1` run). `shown.test.ts` plays Chapter 1 and renders every line, choice and the end card at 0:
no tag; at 1 the chips are back.

Every new behaviour is behind a switch whose 0 restores the old one: `story.foeFallBack`, `story.endCard`, `story.startProgress`,
`story.shutGateLine`, `venue.storyDoor`, `story.showDraftTags` (feel knobs, `docs/FEEL-PANEL.md`) and `NEXT_PUBLIC_STORY_DOOR` (the Play door). No tuned number
was changed.
