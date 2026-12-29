# World seams: every way from one place to another, and how they become one world

lane/travel, 2026-12-28. The owner: "Make sure the world and its places are integrated seamlessly". Part 1 is how it is today, read from the code
at `49d337bb` and timed with `scripts/probes/seams/`. Part 2 is the plan. `world.seams` is 0 until the owner has seen the film.

## In short
- **Every change of place is a new page.** The engine, the player and the sound are thrown away and built again behind a loading line. Only the city and
  Venice's park are already one world; so are the story's hub and its two worlds.
- **Nothing you were doing comes along:** not speed, height, heading, board, plane, partner or camera. The city alone remembers where you stood.
- **There are ways that lose you:** seven ends with no way back and three that brought you back to the wrong place. Six of the ten are repaired.
- **Room for it:** the city and the Coast together weigh 164 MB of textures by their phone rows (88 + 76); the ceiling is 256. One can load behind the other.

## 1. Today

### How long, and what a place weighs
Leaving one place until you can move in the next, one page after another in the order below (`crossings.mjs`). This computer draws in software and the phone column slows its processor
four times, so these compare places with one another; they are **not** a real phone's times. No download is in them (the files' size is), nor the page change itself.

| Into | Computer: built / moving | Phone profile: built / moving | Longest freeze, computer / phone | Files, phone | Phone row: draws / textures |
|---|---|---|---|---|---|
| City (with Venice's park) | 1.9 s / 7.9 s | 11 to 14 s / 11 to 15 s | 3.2 s / 2.2 to 4.3 s | 9.4 MB | 76 / 88 MB |
| Coast | 1.2 s / 8.3 s | 11 s / 11 s | 3.8 s / 1.9 s | 5.9 MB | 136 / 63 MB |
| Sanctuary | 1.1 s / 11 s | 11 s / 12 s | 6.0 s / 2.1 s | 8.8 MB | 232 / 50 MB |
| Story | 0.8 s / 5.8 s | 8.1 s / 8.5 s | 2.7 s / 2.2 s | 3.1 MB | 81 / 36 MB |
| A sport (one on one) | 7.5 s / 37 s | 25 s / 28 s | 19 s / 4.0 s | 21.6 MB | its own row |

On a computer the wait after "built" is the software renderer preparing its materials; a graphics chip does that far faster. A second visit is hardly quicker than the first: nothing is kept.
**Found by this and repaired the same night:** the city froze for 8 s here (33 s on the phone profile) while `travel.flow` looked for room for its ramps. My own fault, pushed with the
switch-on in `49d337bb`; the search now asks a hundredth of the questions and finds the same twelve places. The row above is after the repair.

### The crossings
"New page" everywhere means: black or a loading line until the place is built, then you stand still at a fixed spot.

| From → to | How | You land | Lost on the way |
|---|---|---|---|
| City ↔ Venice's park | walk | where you walk | nothing: one world. The separate page `/play/venice` is the old, smaller one |
| City or Venice → Coast | the boat at the pier's end | on the dock, always | place, speed, flight, board, camera |
| Coast → City or Venice | boat, or the corner link | by the boat | the same (into the city's Venice park, when you came from the city) |
| City → Sanctuary | the Garden Gate in Stormside | the garden's gate | all; a guest is asked to sign in first |
| Coast → Sanctuary | the sign by the Landing | the garden's gate | all |
| Sanctuary → City | corner link | beside the gate | all |
| Sanctuary → Coast | corner link | beside the sign (repaired; it was the dock) | speed, camera |
| City or Venice → story | two gates | a title card, then the last checkpoint | all |
| Story → City or Venice | title card, pause or chapter end | beside the gate | all |
| Story → Sanctuary → story | chapter end card | title card | all (the story's way out stays the city's: repaired) |
| Hub ↔ Stonerise ↔ Stormside Courts (inside the story) | gates, a warp | the gate's landing | one world, no page. Stonerise has no gate home in free roam |
| City → a sport | court, door, start line or place card | the sport's own start | all |
| Sport → City or Venice | end screen, or leaving mid-game | beside the door | speed, board, camera |
| Coast → a sport (surf, volleyball, golf, kart) | its ring | the sport's own start | all |
| Sport → Coast | end screen, or leaving mid-game (repaired; it went to Play) | outside the ring | speed, camera |
| City map → any game | the Modes tab | the sport's own start | place in the game; you come back to where you stood (repaired) |
| City → shops, coach, cards | service doors | the page | comes back beside the door |
| Rooms in the city | step in, a short fade | the room, then its door | speed |
| A party | "Start together" | the game | comes back to the host's court if it was named |
| Board, bike, plane, your own flight | the city only (flight on the Coast too) | - | ends at every page |
| Partner | follows on the Coast and in the story; tended in the Sanctuary; whistled in the city (off) | - | a different body in each |
| Homes | lane/homes-cities, not landed | - | - |

### Ends with no way back
1. A game opened from the city map's Modes tab. **Repaired.**
2. A Coast sport left mid-game: Play, not the Coast. **Repaired.**
3. Tiebreak tennis from the city: the redirect drops where you came from. **Repaired.**
4. The Physics Arena from the city: its corner goes to Play only. Frozen, left alone; the browser's Back works.
5. Game Night: its later stops forget the court (read from code, not run).
6. The first partner picker in the story: no exit until you pick, except to the Sanctuary.
7. Stonerise in free roam: no gate home; you fly, fall or reload.

### Ways that bring you back to the wrong place
City → Coast → a sport or the Sanctuary → Coast → boat ends on the old Venice page instead of the city; the Sanctuary returned you to the dock instead of the sign; the
story forgot the city after the Sanctuary. **All three repaired** (`lib/adventure/travel/origin.ts`).

### Places no open world leads to
The Adventure's battle royale page, the camera games page (map list only), the old Venice page (from Play and the Coast), and The Lantern Gym in the story, whose gate answers with a line.

### What changes between neighbours
| | City and Venice | Coast | Sanctuary | Story |
|---|---|---|---|---|
| Time and light | golden evening, sun low in the west-south-west | plain day, sun on the other side | day, warm sun at 50° | day; Stonerise its own |
| Haze | warm, half gone at 150 m | pale blue, half gone at 126 m | grey-blue, 140 m | thin, blue |
| Bed of sound | surf | surf | wind | wind |
| Button X / key 2 | board, plane | key 2 does nothing | feed | light hit / fuse |
| Q, E | down | down | play ball, pet | guard, lock |
| Your height | your own | your own | **the standard body** | **the standard body** |
| Fly alone | yes | yes | no | only as the story allows |
| Map | full map, no small one | a small map, off | none | none |
| Weather | none (one court's rain) | none | none | none |
| Camera | the same rig everywhere, but its direction is never kept | | | |
| Ground | 1344 by 1088 m, x -160 to 1184, z -448 to 640 | 512 by 384 m, own coordinates, sea at 0 | 60 by 60 m | 148 by 1088 m, own coordinates, drops instead of sea |

### The stutter, measured (2026-12-29, `scripts/probes/seams/stutter.mjs`)
The longest time the page is held in one go while you fly, phone profile (processor slowed four times), drawing kept out of it. The bar: 50 ms beyond the city's own.

| | Longest | Over 100 ms |
|---|---|---|
| The city alone, today | 84 ms (82 to 124 over the runs) | 0 |
| The Coast built behind it as a second game (`7aaf3023`, replaced) | **1823 ms** | 27 |
| The Coast built into the city's scene in slices, out by air and home by boat | **102 ms** (92, 102; the way out alone 89, 94) | 0 or 1 |

So the longest hold is 18 ms beyond the city's own in the worst run: **the bar is met on this measure**, which is a slowed computer and not a real phone. Two thirds of the old stall was
not the Coast at all but the same player built a second time (clothes, body, face, hair, moves). Now you are never rebuilt.

**Weight, phone profile, the whole journey** (`flight.mjs`): over the Coast 93 draws and 51 meshes at most, against its row of 164; textures 110 MB in the city, 137 MB with both places
standing, against the ceiling of 256.

## 2. The plan

**The goal, measured:** go from any place to any other with no loading line, black frame or title card, always moving; everything in the table above carries over; you come
back to the spot you left; light and sound meet; one map; one button, one meaning.

**The shape: one lasting stage.** The page keeps one engine, one player, one HUD and one sound. A place is a *zone* on it: its own scene, built behind the one you are in while you
approach, let go when you are well past. Today `runMode` always builds and destroys its own engine, so that is the first thing to change: it gets an engine to use, and a
place can be *built*, *entered* and *left* as three steps. Without the new options it does exactly what it does now, so every sport and the Physics Arena are untouched.

**What travels** is one small record, `Carry`: position on one shared map, velocity, heading and camera, the way of moving (run, board, flight, plane, on a partner), the partner, clothes,
light and music clock. The next zone starts its player from it in the same step of the simulation. Only zones that allow a way of moving accept it; else it ends softly at the border (you land running).

**Where the places lie.** City and Coast both have land to the east and open sea to the west, so they are neighbours on one shore: the Coast lies north of the city past about 600 m of sea and
haze: 15 s in a cruise, 45 s flying gently. The boat takes the same water. The Sanctuary is an island garden beyond the Coast's outer islet, reached by air, by boat or along the ice path. The
story's worlds have drops instead of sea: they are entered upward, through cloud, and through their gates.

**Where the change hides.** Flight and plane: the haze over the open sea thickens into cloud for as long as the next zone needs, and you steer all the way. Boat: the same sea haze. Gates and doors: a
passage you walk through. Courts: the walk onto the floor. If a zone is late, the cloud lasts longer; it never becomes a loading line.

**The real risk is not memory but a stutter:** building a place blocks the page (see the table). A zone must be built in small slices while you fly. That is measured before anything is filmed; if it cannot be held
on a phone, the fallback is a cover that keeps moving by itself, and I will say so.

**Steps, each on its own green commit**
1. The repairs above, on, with tests. **Done.**
2. City ↔ Coast by air and by boat. **Built, `world.seams` 0.** One engine, one scene, one you. While you fly toward the Coast it is built into the city's scene a few milliseconds a frame
   (`mountCoastGuest`); in the cloud the ground under the sim is changed (`twoGrounds`), the city is hidden and the Coast shown, and nothing about you is touched. The boat does the same behind a
   haze that rolls up to the camera for about a second. The canvas belongs to a lasting stage and not to the page, so the address and buttons follow and the picture does not change.
   The sky, the sun and the sea's sound are the same on both sides. If the Coast cannot be built twice, the ordinary page takes over.
   **Still open:** opening the Coast by its own address and flying to the city from there uses the older way (two games for a moment), which stands still for up to 1.8 s on the phone profile; on foot and on the board the sea still ends the city. The partner you whistled for now comes along, and the
   browser's Back and Forward between the world's places stay in the running world.
   **The plane, built, `travel.coastStrip` 0** (the owner's yes to a strip, 2026-12-29). A painted runway on the Coast's high grass, 120 m long, at x 170 (`lib/adventure/travel/coastStrip.ts`). With both
   switches at 1 the plane crosses like a flyer. The strip lies in the band where the cloud hangs, so the cloud has a base there (`lib/adventure/world/cloudBase.ts`): clear under 16 m, all of it from 30 m.
   Under it you circle and land and the side turns you back; to leave, climb and point outward. One plane, on the strip of the place you are in. It does not go to the Sanctuary, which has nowhere to land.
3. Light, haze and sound that meet half-way (**done for city and Coast**: one evening over both, one bed of surf); one map with every place on it, one meaning for the travel button, your own height
   (**built, `world.seams` 0**: a third tab in the city's map, a Map button and M on the Coast; the board under you on the Coast's land and decks; the Sanctuary and the story draw you at your own height).
   Left as it is: E and Q keep their garden and fight meanings in the Sanctuary and the story, where they do something else than fly.
4. The Sanctuary, an island west of the Coast. **Built, `world.seams` 0** (`lib/adventure/world/islands.ts`, `lib/sanctuary/island.ts`, `mountGardenGuest`). The same garden, creatures, care and save as its
   own page, with a beach, its own water and a gate you walk in by. By air from the Coast; by boat's haze from the Coast's sign, the city's Garden Gate and the map; home the same ways. You fly over it and walk in
   it; no board and no strikes among the creatures. It is built each time you come near and let go when you leave.
   **Still open:** the ice path waits for lane/world-change's ice; a garden opened by its own address, or restarted after you pick your partner, is the older single page (its links work as today).
5. The story: its hub joined by its gates and from the air; the title card only on a first visit; you return to the spot you left. Chapters keep their own rules.
   **Built, `world.seams` 0:** the title card is for a new story or a new chapter, else you walk straight in; in free roam you come back to the spot you left (`story/comeBack.ts`, on the device, never in the save).
   **Not built:** the story's scene joined to the world. It is its own game (fights, scenes, its party, its phone row) and would have to be taken apart as the garden was: a phase of its own,
   after the owner's word on when its save may be matched with the account (the question is in `docs/handoff/travel.md`).
6. Sports: walk onto the court, tip-off, walk off where you stood. First the four courts of Venice; every other game page follows the same road.
7. Homes, as doors of lane/homes-cities' streets.

**Kept as it is:** direct links to every page (each opens the stage at that place), saves, chapters, signed-out play, age rules, the browser's Back, ranked and staked play, the Physics Arena.
**Phone:** two zones at once only while both fit 256 MB and their rows; the far one is drawn never, only built. The rows stay as they are.
**Assumptions to confirm:** the Coast north of the city on the same shore; the Sanctuary an island past the Coast; the story through the clouds. All are numbers in one file and can move.
**Needs the owner:** nothing before the film.
