# Hand-off: lane/travel

**On since the owner's review, 2026-12-31** (`docs/OWNER-DECISIONS.md`), `world.seams` with them:
| Switch | What it does at 1 | Film |
|---|---|---|
| `travel.poses` | your flying body has its own hover, cruise and banked turns | `travel-film/poses.jpg` |
| `travel.whistle` | off the ground, whistle and your partner flies beside you or carries you | `travel-film/partner-phone.jpg` |
| `travel.moves` | the body's take-off, landing flare, whistle and hop onto the board; best with `travel.poses` | `travel-film/moves-close.jpg` |
| `travel.finds` | sky rings to fly through, a lantern on a roof in every district, a ring over every kicker | `travel-film/finds-phone.jpg` |
| `travel.coastStrip` | a landing strip on the Coast with the plane on it; with `world.seams` too, you fly the plane there and back | `travel-film/strip-phone.jpg` |

**Tried at 1 on the merged code, phone:** both together no errors; the partner comes, keeps up at 40 m/s, carries you and lets you off; at the Commons, the fullest stop, 64 draws and 41 meshes
at most against the row of 76 and 56.
**Ready to merge:** `lane/join-16` is merged into this lane (four files had clashed, both sides kept), so it goes back without conflicts.
**Gate on the merge:** 241 script suites, none failed (11 skipped, as always without a database); types clean; 39285 unit tests passed. One more, `ciSuiteRunner`, fails only in the separate copy the run
used and passes in the lane's checkout.

## 2026-12-31, the owner's four answers (`docs/OWNER-DECISIONS.md`), and what is done of them
**1. Six switches are on:** `travel.poses`, `travel.whistle`, `travel.moves`, `travel.finds`, `travel.coastStrip`, `world.seams`. Only the lines that held them at 0 were changed, in five test files, with the
owner's yes. `drawOwnHeight` now asks the place for its switch instead of reading one itself, so its test stands as it was.
**The game as it now ships, no setting touched, phone profile:** the plane from Skyfield to the Coast and back: biggest loss of pace 0.27 m/s, at most 73 draws in the city (row 76) and 138 on the Coast (row 164),
140 MB of textures. At the Commons, the fullest stop: 66 and 42 at most, with your partner carrying you (row 76 and 56).
**Not checked: a real phone. Do that before a deploy.**
**4. Friends in the air, slice 9 (`travel.friendsAir`, 0).** Your party's figures fly, sit in a plane or ride a partner where they really are. Two fields go along with a place, a way and a height
(`server/netd/src/togetherRules.ts`); a party server from before them drops both and friends run below, as today. Relayed, never kept; party only. `lib/adventure/city/cityPresenceAir.ts`. One more draw, only while a friend is in a
plane or on a partner. **It waits for:** the party server's redeploy (its own yes), `city.presence` on, and the two-phone test that switch asks for.
**2. The story in the world, and 3. walking onto a court:** allowed now, not started.
**Gate:** 39372 unit tests pass and one fails (next line); script suites green (`city-budget` was red once: the planes were drawn from the figures' file, which may hold one mesh; they have their own now, `cityPresenceCraft.ts`); types
and lint clean; the party server's own 13 socket tests pass in a scratch copy.
**Seen, not mine:** `tests/try-age-bands-fix-1/shell.test.tsx` fails on 31 December only: its "birthday tomorrow" is then in the next year, which the page blocks to be safe, as another test there asks.

## 2026-12-29, slice 10: the moments between the ways of moving (`travel.moves`, 0; nothing changes for a player)
**What the body does with the switch on.** Into the air: gathered, then long with the arms pressed down, then the hover (0.55 s). Coming down on your own, under 3.2 m: the chest up, the legs reaching for the
floor, the arms wide. The travel button calling your partner: a hand to the lips, flying gently or in a cruise. The board: it rolls over once from your hip to under your feet while you hop (0.32 s).
**Looks only.** The movement is the same to the last bit with it on and off (`travelMoves.test.ts` compares the paths). The shapes are this game's own (`travelClips.ts`), built on the player's body only and only
with the switch on, so nobody else's load pays for them. City, Coast and the open world; the story keeps its own.
**Filmed close on the real city page, phone size:** all four, no errors, 44 draws at most. The whistling hand was lowered a little afterwards (it hid the face) and measured, not filmed again.
**Gate:** 39365 unit tests in 3118 files, none failing; script suites all green; types and lint clean.
**Flags.** `assumption:` every shape and time is a first cut by eye. New numbers: flare opens at 3.2 m and 1.5 m/s down, kept to 4.4 m and 0.4 m/s. No sound for the whistle: the audio files are not this lane's to touch.
**No existing test was changed.** **Not checked:** a real phone; on the Coast's own page by eye.

## 2026-12-29, slice 8: things to find on the way (`travel.finds`, 0; nothing changes for a player)
**What there is, in the city:** five lines of five gold rings in the sky (Skyfield, Floodlight Hill, Hearth Market, Harborline, Soundcheck Row), each ring showing you the next; a lantern on 12 roofs, one or two
a district; and a teal ring over the landing of every kicker, taken by a jump, not by flying. Each counts once. A short line and the sea glass's sound when you take one; the counts and the places with something left are on
the city's map. Nothing is paid, timed or priced.
**Remembered on the device only,** under its own key (`fel.travel.finds.v1`). It never reads or writes the Adventure save, so the open question about the story's save does not touch it.
**Tested with the real movement** (`finds.test.ts`): every line flown alone and in the plane, every roof landed on, every ramp ring jumped on the board; every line clear of every building whatever doors are open.
**On the real page, phone size:** Floodlight Hill's line flown, five rings, the notes and the map right, no errors. It costs one draw and one mesh: at the Commons, the fullest stop, 64 and 42 at most (row 76 and 56).
**Gate:** 39353 unit tests in 3117 files, none failing; script suites all green; types and lint clean.
**Flags.** `assumption:` the places, sizes and counts, and that they are only in the city (not Venice's park, whose phone picture is full, and not the Coast, which has its sea glass). Nobody has flown them by hand.
**No existing test was changed.** **Not checked:** a real phone; a pad.

## 2026-12-29, a landing strip on the Coast (`travel.coastStrip`, 0; the owner's yes the same morning; nothing changes for a player)
**What it is.** A painted runway, 120 by 14 m, on the high grass east of the Coast's town, with a windsock. The ground there is level already, so no ground was changed. The plane stands at its south end.
**With `world.seams` at 1 too** you fly the plane from Skyfield through the cloud to the Coast, land, step out, get in again and fly home, in one motion. There is one plane: it waits on the strip of the
place you are in. **With `world.seams` at 0** the Coast's own page has the strip and a plane to fly round the Coast, and Skyfield keeps its own.
**The cloud has a base** where the strip is on: the strip lies 22 m from the side you cross to the city by, inside the cloud. Clear under 16 m, all cloud from 30 m. Under it the side turns you back; to leave,
climb and point outward. This also holds for flying without the plane while the switch is on. At 0 the cloud is as it was.
**Flown on the real pages, phone profile:** the whole round trip; biggest loss of pace in a frame 0.27 m/s, plane and pilot never apart, at most 137 draws on the Coast (row 164), 140 MB of textures. The
Coast's own page by keyboard: walk up, get in, take off. In the test: both top speeds, the boat taken from the map while you fly, the Coast not built in time, and 16 restless flights of 50 s (worst jolt 1.9 m/s).
**Flags.** `assumption:` the place, the size, and that the plane does not go to the Sanctuary (nowhere to land). First cuts nobody has felt: cloud base 16 to 30 m, 20 degrees outward to be taken over, the plane
turning itself back 30 m from a side instead of 60 while the switch is on. With the richer Coast plants (`coast.richGround`) on, the few that would stand on the runway are left out.
**Gate:** script suites all green; 3116 unit test files, none failing (run in two parts: the first run met its time limit halfway); types and lint clean.
**No existing test was changed.** **Not checked:** a real phone; a pad.

## 2026-12-29, step 5 of the seams, the part that stands alone, and two gaps closed (`world.seams`, still 0; nothing changes for a player)
**The story.** Mid-chapter, or with every chapter played, you walk straight in; the title card is for a new story and a new chapter. In free roam you come back to the spot you left. A chapter in progress keeps its
own checkpoints: nothing of this is read or written while one runs. Tried on the real page: off = the card and the hub's start as today; on = straight in, on the spot; mid-chapter = its checkpoint.
**Your partner comes through the cloud** with you, beside you or carrying you, both ways (`travel.whistle` and `world.seams` at 1). Into the garden it goes home: there it is one of the garden's own.
**The browser's Back and Forward** between the city, the Coast and the island keep the running world and take you there through the haze; to any other page everything ends as before.
**New numbers:** the story's spot is kept every 2 s and used if the floor is within 0.6 m of where your feet were.
**Gate on steps 4 and 5 together (`42727e3d3`):** 241 script suites, none failing (one, `library-clip-quality`, hit its time limit while three runs shared the machine; alone it passed, 14 of 14, in 92 s); 11 skipped
without a database; types and lint clean; 39327 unit tests passed, and `ciSuiteRunner`, which fails only in the separate copy, passes in the checkout. No existing test was changed.
**What is left of the plan, and why it is not built**
- *Step 5, the story's scene in the world:* waits on a data question. The story's page brings a signed-in adult's save together with the account's copy before the story loads, and later saves are copied up.
  In the world the story would be built while you are still in the city. **Question for the owner:** "When the story is part of the open world, may a signed-in adult's story save be matched with their
  account's copy as soon as they enter the city, instead of only when they open the story?" Without a yes the story could load an older copy, so nothing was built that way.
- *Step 6, walking onto a court into the game:* needs the court and rim files, which this lane may not touch under the standing rules.
- *Step 7, homes as doors:* lane/homes-cities' streets are in the city already and behind that lane's own switches.
- *The plane to the Coast:* the owner said yes to a strip on 2026-12-29; built, see the entry above.
- *Starting on the Coast's own address:* still the older way with its stall; the cure makes that page load longer (the city first), so it waits until the owner has seen the rest.

## 2026-12-29, step 4 of the seams: the Sanctuary is an island you can fly or sail to (`world.seams`, still 0; nothing changes for a player)
Pictures: `travel-film/isle-phone.jpg` (a sixth sheet; the five before it stay because their switches wait for the review). See step 4 in `docs/WORLD-SEAMS.md` for how it works.
**The save.** The Coast and the garden each held their own copy of the one save; side by side, the older copy would have wiped the newer place's work. Each now reads it again as you arrive.
`islandSave.test.ts` shows the fault and holds the repair; picked in the garden, then a walk on the Coast, and the fruit was still there.
**Phone, the whole round trip:** at most 225 draws and 109 meshes in the garden's row of 232 and 154 (its fixed pieces are one mesh a material on the island); 145 MB of textures with all three places standing.
**Longest hold, Coast to island, processor slowed four times:** 98 and 109 ms, and once 148 (a memory clean-up), against 62 to 72 with nothing built: inside the 50 allowed twice of three.
**Found, not mine to change here:** for some seconds after you arrive on the Coast its townsfolk are dressed, with holds up to 420 ms on that profile, island or not.
**Repaired on the way (behind the switch):** flying along one edge of a place toward another could keep you in the cloud.
**Flags.** `assumption:` the island lies west of the Coast. First cuts: 200 m of water round it, beach to 45 m, wading to 52. The garden's own page now builds its creatures a step at a time; same garden, same tests.
**No existing test was changed;** the city-and-Coast table those tests hold is as it was, the island has its own.
**Not checked:** a real phone; a signed-in player's garden.

## 2026-12-29, step 3 of the seams: one map, one button, one height (`world.seams`, still 0; nothing changes for a player)
**One map.** The city's map has a third tab, "Every place"; the Coast has a Map button and the M key, as the city does. You, the city and its stops, the Coast, the Sanctuary, the story. A stop picked on
the Coast sails you there through the haze, without a page; the Sanctuary and the story still open their own pages. `lib/adventure/world/worldMap.ts`, `components/adventure/world-map.tsx`.
**One button.** The travel button (key 2, D-pad down, the touch button) is your board on the Coast too, at the city's pace, on land and decks; at the water you step off. In the one-scene Coast a press used
to be queued and never answered. `lib/adventure/coast/zoneBoard.ts`. Where `coast.rideRule` is on, the button keeps its older meaning there: your partner's back.
**One height.** The Sanctuary and the story drew the standard body; now your playing height, drawing only. The online fight is left alone. `core/ownHeight.ts`.
**Found and repaired on the way:** picking a far stop opened the haze for one frame. `oneSceneStop.test.ts`.
**Flags.** `assumption:` where the places lie on the sheet (Coast north over 600 m of sea, Sanctuary west of it, story east); all in one file. New number: the board wants ground 0.05 m out of the sea.
`cityDoors.test.ts` keeps the city's address out of other pages' files, so the address for a Coast opened on its own is given by the world module, as the crossings' addresses are; no existing test was changed.
**Not checked:** a signed-in player's own height in the Sanctuary and the story (needs an account and the builder's answer; tested with stand-ins), a real phone.
**Gate:** 241 script suites, none failed (11 skipped without a database); types and lint clean; full run 39305 unit tests passed, two failed, both `token-ratchet`: the map had hand-picked colours. They are
tokens or map data now and that test passes with 2864 page, design and world tests; the full run was not repeated.
**Next:** step 4, the Sanctuary as an island you can fly or sail to.

## 2026-12-29, later: three repairs seen in the film
**Film of the repaired part, phone:** `travel-film/seam-repairs-phone.mp4` (18 s; `travel.poses` and `world.seams` switched on for it).
1. **You stay in the picture when you turn round. On for everyone** (city, Venice, Coast). While the camera swung round behind you, the look-ahead pointed sideways; on an upright phone that pushed you
   past the edge for about a second. New number, flagged: the look-point may stand 0.55 of the half-width aside of you (`OPEN_WORLD_IN_VIEW`). Every other mode has it off. `CameraDirector.inView.test.ts`.
2. **The grey dome is the city's own mountain** behind Highpine: a plain slope 520 m wide and 150 m high, drawn without haze. It filled the picture because you were not in it. Left as it is.
3. **No door card from the air or from a roof. On for everyone:** shops, courts, the boat, the gates, the Coast's rings. Within 4 m of the street and not flying. `onGround.test.ts`.
4. **Real water between the shores, only with `world.seams`:** the Coast's own water from Venice's surf and the harbour out (`lib/adventure/world/straitSea.ts`), one draw more. It is made while the city
   loads and seen from your first flight; its far end is further out than the haze over the streets (220 to 1500 m).
**Longest hold with it, same measure:** 94, 107, 112 ms in three runs; one of 166 ms was the city's own courtside crowd being built, which also comes with nothing of this running (141). The city alone
that hour: 79, 85, 95, and once 138. The bar (50 beyond) holds for what is mine.
**Gate:** 241 script suites, none failed (11 skipped without a database); types clean; 39292 unit tests passed in the full run and one failed, `doorsFinish` (it reads the text of a call I had
reworded); the code was put right, not the test, and it passes with its neighbours.
**Not done:** the slow way round, a start on the Coast's own address. It is a big job: the city would have to be built into the Coast's scene, or the Coast's page would have to load the city first.

## 2026-12-29, morning: the Coast is part of the city's own scene, and the boat takes the same water (`world.seams`, still 0)
**The film:** `travel-film/seam-phone.mp4`, one unbroken take, phone upright: run, board, up a ramp, fly, over the sea, the cloud, the Coast, down on the beach, along the dock, the boat's
haze, Venice's sand. `travel-film/seam-desk.jpg` is the same on a computer. `travel.poses` was switched on for both films; it ships off.
**Longest single frame during both clouds, phone profile slowed four times: 102 ms, against 84 ms for the city today: 18 beyond, the bar is 50.** Two runs through both clouds: 92 and 102; two of the way out alone: 89 and 94. Before: 1823 ms.
Measured with the drawing kept out of it, because this computer draws in software; a real phone has not been tried. The film itself runs on a counted clock (one picture is one step), so it
shows what is drawn, not how fast this computer draws it.
**Weight on the phone profile:** over the Coast 93 draws at most (row 164), 51 meshes; textures 137 MB with both places standing (ceiling 256).
**Light and sound:** one evening and one sun over both shores; the cloud keeps that colour; the surf never stops. At 1 a Coast opened by its own address has the same evening. `assumption:` the
city's evening wins, because the Coast's plain day was the odd one out.
**Everywhere, also at 0:** clothes and accessories read a body's bones once instead of once a piece (`core/skinFloats.ts`): the same fit, less waiting. `skinFloats.test.ts` holds the numbers equal.
**Where it still breaks, plainly**
- Start on the Coast's own address and fly to the city: the older way, two games for a moment, up to 1.8 s of standing still on the phone profile.
- The plane turns back at the city's side. The partner does not come along. On foot and on the board the sea still ends the city.
- The browser's Back after a crossing opens the city afresh, with its loading line.
- The boat is a haze of about two seconds that hides everything, you too; you do not see yourself sail.
**New numbers, first cuts:** the boat's haze 1.1 s each way, up to 1.2 m from the camera; building at most about 6 ms a turn.
**`travel.whistle` on a phone:** nothing stands in its way: with a partner in the city the phone counted 74 draws and 50 meshes upright, 75 and 52 sideways, against 76 and 56.

## 2026-12-29: from the city to the Coast and back in one flight (`world.seams`, off until the owner has seen the film)
**What a player notices at 1** (needs `travel.flow`). Fly out over the western sea or the northern side of the city. Haze gathers, closes for about a second, and opens over the Coast: same pace,
same heading, still holding the same buttons. The same back: east or south off the Coast and you are over Venice's sea. No page load, no loading line, no black frame. Direct links, the boat and Back work as before.
**Measured** (the real page components, `scripts/probes/seams/flight.mjs`): 40.0 m/s held through both clouds; the next place was standing before the haze closed. If it is late you fly on in the
cloud until it is ready; if it cannot be built twice in a row, the ordinary page takes over.
**Film:** replaced by the film above.
**How.** `lib/adventure/world/`: `crossings` (where the places lie, pure), `veil` (the cloud, one draw), `seam` (one place's end), `stage` (the canvas that outlives the page). `core/stageGate.ts` lets the
harness build a place behind another; no other mode passes one, so every sport and the Physics Arena run as before.
**New numbers, all first cuts:** called for at 280 m, haze from 120 m, whole at 60, change at 45; borne up to 34 m if you fly lower.
**Assumptions:** the Coast lies up the shore from the city. Low flyers are lifted while the haze closes.
**Gate:** 238 script suites green, types clean, 37973 unit tests passed; the two that failed in the full run were a test helper in the wrong place (moved, passes) and `ciSuiteRunner`, which fails
only in the separate copy. GitHub on `026994125` and `f40ed7080`: green.
**Not done or not checked:** a real phone (whether building stutters there is the open risk); the boat and the plane do not cross yet; on foot and on the board the sea still ends the city; light and sky do not blend beyond the haze;
Next's own page change was stood in for by a 250 ms gap.

## 2026-12-28, late: one world without seams, the survey and the plan (`docs/WORLD-SEAMS.md`)
Every way between places, timed, with what is lost, the dead ends and a one-page plan. `world.seams` does not exist yet.
**Repaired, on: the ways back that were lost.** City, Coast, then a sport or the Sanctuary, and the boat still goes to the city; the Sanctuary sets you down beside its sign on the Coast; the story
keeps the city as its way out after the Sanctuary; a Coast sport left mid-game goes to the Coast; tiebreak goes back to its door; a game from the city map's list comes back to where you stood; a game's
header names the place it goes to. `origin.test.ts`. Changed test: `doorsFinish.test.ts`, the two addresses the garden's link has now.
**Next:** step 2 of the plan, `runMode` on a given engine and the zone manager, City and Coast first.
**Repaired, on: the switch-on had made the city slow to open.** Looking for room for the ramps froze its load for 8 s on this computer, 33 s with the processor slowed four times. It was in
`49d337bb` and `ae8d1da5`; **any branch that took those needs this commit too.** Same twelve ramps, a hundredth of the work. The city now opens in 11 to 15 s on that slowed profile (was 42).
`cityRamps.test.ts` counts the questions asked.
Gate on `49d337bb` (the switch-on): 238 script suites green, types clean, 37954 unit tests passed; one more (`ciSuiteRunner`, where a tool is installed) failed only in the separate
copy the run used and passes in the lane's checkout. GitHub's check was still running.


## 2026-12-28, night: a hover, a cruise and a bank of its own (`travel.poses`, off until the owner has seen the film), and walls you slow down for (on)
**Poses.** Four clips from the authored clip tools: hover, cruise, bank left, bank right (the right one mirrored). Until now one falling pose, arms hanging, served for
every way of flying. Film: `travel-film/poses.jpg`, top row today, bottom row new: hover, cruise, a turn to the right, a turn to the left. The camera is put near for the film; in play
it is further off. The bank comes in at 0.42 rad and goes at 0.26. Hub, city and coast only; the story keeps its pose. For lane/anim-wiring: the clips are `freerun_fly_*` in
`lib/babylon/anim/authored/flight.ts`, registered in `authored/index.ts` and `clipRegistry.ts`.
**Walls.** `movement/solid.ts` `easeToFace`: part of `travel.flow`, so it came on with it. New numbers, flagged: braking 115 m/s², 145 for a wall seen late, planned at 70, stopping
0.35 m short. Cost, measured on this computer and not on a phone: 0.14 ms a step over the city at full speed, 0.4 ms in the hub, before the last change, which adds no look-ups. The test
is `flyCity.test.ts` (60 flights).
**Question for the owner:** turn on `travel.poses` after the film? Recommended: yes.

## 2026-12-28, evening: skating, flying and the plane are ON (`travel.flow` 1, `travel.plane` 1), as the owner approved
The approval: docs/OWNER-DECISIONS.md, "Switch-ons, owner 2026-12-28". The switch is one commit of its own (constant, knob row, table, test). `travel.whistle`
was not in it and stays 0.

| Asked for | Measured |
|---|---|
| No jolt over 3 m/s in one frame | The filmed circuit: 1.5 (it was 18). A restless thumb on the real city, headless: every one of the 60 flights in the test is under 3. By hand, 1000 flights (about 17 hours of flying): two over, one of 3.1 (the turn has been eased since) and one hard stop of 13.7, where the last rule keeps the pilot out of a building |
| The same, flying on your own | It was a dead stop at any wall (25.7 in one frame). Now you slow over the last metres and slide along. A restless thumb, 1200 flights of 40 s: one frame over, 3.1; never inside a building. Not counted: the frame you burst in a new direction, and a run that jumps with its nose on a wall (the run's own stop, as before) |
| Landing and stepping out safe everywhere | In those flights about 980 landings and 980 step-outs: never inside a building, never on the sea or a hill, never outside the city |
| The phone row in the worst place, plane and kickers in view | Commons, row 76 / 56: upright 74 / 52, sideways 76 / 55. **No room left there.** Sideways it read 78 before; the racks and the people on the street are not drawn while you fly the plane on a phone |
| Under-13 and chapter rules | Untouched: no line of either changed. A test holds that the story and the royale never set `flow`, `solidAir` or the plane |

**Also repaired, on:** in the open places nobody goes past the world's side any more. Past the city's north side was a fall for ever, on foot too.
**A wing brushes past lamp posts and tree trunks** it did not manage to steer round: assumption, better than a dead stop.
**Tests:** new `planeCity.test.ts`. Changed: `travel.test.ts`, the switches' own line. GitHub on `e37e5a2e` (before this): green.
**Not checked:** a real phone.

## 2026-12-28, fourth piece: whistle for your partner (`travel.whistle`, off until the owner has seen the film), and the waves merged in
**What a player notices with `travel.flow` and `travel.whistle` at 1.** Off the ground, the one button whistles. Your creature partner (the loaned one if you have
none) flies in from behind and takes your pace beside you. Again: it is under you, in the air and down on the street, where it runs with you. Again: you are off
and it flies beside you. It leaves when you walk about. Whistle while falling and you are flying at once. Film: `travel-film/partner-phone.jpg`.
**How.** `lib/adventure/travel/wing.ts`: it matches you and never moves you, so there is nothing to hand over (`wing.test.ts`: the same flight with it and without it, tick
for tick). It is not the Adventure's partner system: no fight, no fusion, nothing written to the save. Nothing is built until you whistle.
**Assumptions to confirm:** in the open zones it comes with wings whatever its stage in the story; a built (human) partner does not carry, so the loaned creature
comes. With this switch on, the button no longer readies the board while you fly.

**The phone's cost**, worst draws / meshes in a full turn of the camera, upright, row 76 / 56 (`scripts/probes/travel/cost.mjs`):

| Stop | street | flying at 12, 40, 100 m | on your partner, same heights | on it on the street |
|---|---|---|---|---|
| Commons (the dearest) | 73 / 51 | 73, 72, 71 / 49 | 71, 72, 72 / 47 | 74 / 50 |
| Cedar | 69 to 72 / 39 | 65, 64, 63 / 36 | 62, 61, 60 / 37 | not measured |
| Eight other stops | 41 to 66 | never above the street's | not measured | not measured |

The partner's 2 to 4 draws are paid for on a phone: while it is out the bike racks are not drawn, and from 10 m up the people on the street are not either. The plane's
2 draws were not counted at Commons (73 + 2 is inside the row). These are counts in a software renderer, not frame times on a real phone.

**The waves are in** (merged from `lane/finish-release`). Their climb, vault and hover board work beside this; nobody has tried them together with `travel.flow` at 1.

**Next, in order:** slice 7 (a board and a strip on the coast; flying there works, unfilmed), slice 6 (a soft turn at the city's edge and an offer to go to the coast), slice 8 (rings, roof
finds), slice 10 (clips from the animation lanes: hover, cruise, landing flare, pilot seat, astride, whistle). Slice 9 (friends in the air) waits for the party server.

**Questions for the owner:** 1. Turn on `travel.flow` after the film? Recommended: yes. 2. Then `travel.plane` and `travel.whistle`? Recommended: yes, after a try on a real phone. 3. Chapter 1's
chasm forgives a miss through a fault (see the first piece). Recommended: a ledge to catch, then solid walls there too.

## 2026-12-28, second and third piece: one motion across the city, and a plane (both off until the owner has seen the film)
**What a player notices with `travel.flow` at 1.** In the city: press jump again in the air and you fly, alone, at no cost. Jump held climbs, L1 (Q,
the deck's DOWN) lets down, dash held cruises. One button (D-pad down, key 2, the deck's BOARD) brings the board out at the speed you
have, puts it away, or readies it so you touch down rolling. Kickers stand in the road near the bike racks. You come down from a cruise
running. The sea and the hills are flown over, never landed on. On the coast: flying, over the sea too.
**With `travel.plane` at 1 as well.** A plane stands on Skyfield's runway. Walk up, press the same button, roll, hold jump to lift. It lands
where the ground is flat, clear and 36 m long, and says "Too short to land here" or "No landing here" where it is not. Step out while it
rolls and you run on; step out in the air and you fly on. It banks away from buildings and slides off what it still meets.

**Film** (`docs/handoff/travel-film/`): `line-phone.jpg` (and the same on a computer until 2026-12-28, in the history): top row today, bottom row new, the same presses at the same moments.
`plane-phone.jpg`, `plane-desk.jpg`: get in, lift, turn, land, run on. Made by `scripts/probes/travel/film.mjs` in the real city.

| The filmed line | today | new |
|---|---|---|
| Highest point | 2.3 m | 13.9 m |
| Top speed | 17 m/s | 40 m/s |
| Biggest loss of pace in one frame | 0.0 | 0.3 m/s |

**Changed from the plan:** no wheel. One button that does the one thing that makes sense where you are needs no menu and leaves every fight
button alone (assumption: right for the owner too).
**New numbers, to flag:** `carryDecay` 6 m/s², `edgeFloorM` 1.5 m, kicker 5 x 3 x 1.5 m, and all of `PLANE` in `lib/adventure/travel/plane.ts` (top 32 m/s,
26 on a phone; lift at 15; landing room 36 m).
**Where it plugs in:** `flow` and `setCarrier` in `movement/index.ts`; `lib/adventure/travel/` for the rest. When the waves land, their `setTraverse` sits
after `setCarrier` in `stepBody`; the two do not touch. When lane/open-fire lands, its `keys.ts` replaces `travel/travelKey.ts`.
**Not done or not checked:** no real phone. Flying has one pose (the falling one); the animation lanes have the list in the plan. The coast has no
board. The plane's pilot uses the bike pose.

## 2026-12-28, first piece: the four hand-over faults are repaired (on, no knob)
**What a player notices.** In the city, Venice, on the coast and in the Sanctuary: a ramp now throws you, on foot and on the board. The
board stays under you over kerbs, slopes, ramps and jumps. A fast landing runs out for about a second instead of stopping dead. A
jump at a building stays on the street; at a slant you slide along the wall, also when flying. (The city has no ramp yet: that is next.)

| Fault | Before | Now |
|---|---|---|
| Off a 2.4 m ramp, up speed | 0.00 m/s | 2.39 at a run, 2.75 on the board |
| Landing at 40 m/s, one tick later | 22.0 | 39.7, and 22 after about a second |
| Jump at a 12 m wall | on the roof, 10.48 m up in a tick | on the street |
| The board on a slope | thrown off | 13 m/s |

**Feel numbers added, to flag** (`movement/params.ts`, `ground.ts`): `runOutDecel` 18 m/s² (new, above the 22 m/s cap only), `lipShare` 0.92
and `lipMinRise` 1.6 m/s (the board mode's own lip rule), a lip counts from a 0.15 m drop. Ramp lift and run-out hold everywhere the
movement runs, story and royale too, the same for everybody. No older number was changed.
**The board and flat ground.** The decision of 2026-12-08 said the board rides "on flat ground". That clause is what threw it off;
it is gone on the coordinator's order. The owner may overrule.
**The story and the royale keep the old air** (`solidAir` is asked for by the open places only). Chapter 1's chasm leans on it: a player
who falls short of the far side is put up on the deck from as deep as 24 m under it. With solid walls the scripted player who
resumes at `b04-arrival` never gets across. *Recommended:* give that deck a ledge catch, then turn solid walls on there too.
**Tests.** New: `movement/handover.test.ts` (6 of 10 fail on the old code), `lib/adventure/travel/solidPlaces.test.ts` (no place in the city,
Venice or the coast can be entered and not left). Changed: `cityLifeTwo.test.ts`, the line that said the board steps off on a
slope: it described the fault. **For whoever lands the waves:** their "today, measured" tests build a host without `solidAir`, so they stay true.
**Not checked:** no film and no device yet for this piece.


## 2026-12-28 19:15Z, survey
**State:** survey done, plan drafted in `docs/TRAVEL-PLAN.md`, a measuring probe added. **No game code changed**, so a player notices
nothing yet. Slice 1 is not started.

## Findings, measured
Run `npx tsx scripts/probes/travel/handover-faults.ts` (no browser, seconds). On the shipped movement at `40b994c0b`:
- Off a 2.4 m ramp: 0.00 m/s of lift, at a run (8.6 m/s at the lip) and with the board's top speed (10.0 at the lip).
- Landing at 32 or 40 m/s: 22.0 m/s one tick after touchdown. At 18: no loss.
- Jumping at a 12 m wall: on the roof, 10.48 m up in one tick.
- The board is `'off'` on any ground that is not flat.
Everything else in the plan's tables was read, not run, and is marked so.

## Next, in order
1. Merge `origin/lane/finish-release`. Check whether the waves (`lane/quality-waves-3-7`, via `lane/land-waves`) are in: they bring
   `MovementSystem.setTraverse` and `clampAir`. If they are, compose with them; if not, shape your hook like
   `TraverseHook { pre(a, b, inp, w, env, dt, groundTop): boolean; air(a, b, env): void }` and mark the lines `// lane/travel:`.
2. Read `docs/` on `lane/world-change` and `lane/homes-cities`; settle the three seams in section 3 of the plan.
3. Slice 1 in new files under `lib/adventure/travel/`, tested with `movement/testkit.ts` (`fakeWorld`, `makeActor`, `Runner`).
   Turn the probe's four faults into tests that fail with the knob at 0 behaviour and pass at 1; also test that 0 equals today tick for tick.
4. Then slices 2 to 10, each behind its knob at 0, each with a film.

## Decisions carried from the coordinator
- Free in the open zones, story chapters keep their rules (an assumption, to be confirmed by the owner).
- Reuse the skateboard, plane and kart feel cores; no new physics. The own ship and planets stay for Chapter 3.
- Benchmark titles never go into code, text, commits or docs. New tables, dependencies, prices and policy text wait for the owner.
- Magic never damages a home or anything a player placed; strips, ramps, docks and roads are building templates; one place-and-save format.
- Lanes: `world-change` owns how the world answers to magic; `homes-cities` owns plots, homes, buildings and the build tool.
- Broken things ship repaired and on; changes of feel go behind a knob at 0 until the owner has seen a film.

## Traps
- `lib/board` physics has its own analytic ground and a 15.5 m fence: reuse its numbers and lip rule, not the class.
- `FlightModel.ts` is the stall simulation. The plane to reuse is `ArcadeFlight.ts`. It holds 14 m/s at least, so rolling and landing are new.
- `movement/` has a purity test; keep the plane adapter outside it.
- `applyWarp` zeroes speed: never use a warp for a hand-over.
- `walkOnly` (VeniceHubMode, CityMode) and `zoneMoveOnly` (CoastZoneMode) clear the presses flight needs; lane/open-fire edits the same place.
- The city uses `emptyAdventureSave(0)`: no partner until that changes.
- Phone budget rows for the city have no room (76 of 76 draws, 56 of 56 meshes).
- Knob rows: the `lane/fel-quality-phase1` rows stay last in their groups; add a section to `docs/FEEL-PANEL.md`; run
  `npx vitest run tests/fel-quality-phase1 lib/feel-panel`.
- Many tests read source text: grep the tests for a file's name before you push a change to it.
- Probes that import the app's `.ts` must be `.ts` themselves, not `.mts` (named exports fail to load).
- This branch may track `lane/finish-release`: push with `git push origin lane/travel:lane/travel`.

## Files added
`docs/TRAVEL-PLAN.md`, `docs/handoff/travel.md`, `scripts/probes/travel/handover-faults.ts`. No existing file changed.

## Not checked
tsc and the suites were not run here (GitHub runs them on the push). No film, no page, no device. The phone ceilings are arithmetic.

## Questions open
The three in section 6 of the plan: solo flight free from the start, cars in the city, the party server redeploy.
