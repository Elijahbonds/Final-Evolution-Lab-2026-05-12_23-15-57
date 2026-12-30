# The other worlds and planets (quality pass 26, audit Phase 15 last pass, 2026-12-23)

Phase text: "…side stories, then the Coast and islands and the multiverse worlds and planets."

This is the furthest-out part of the plan. Almost all of it is art and story the owner has not written yet, so this pass did
three small things and one honest one:

- an **audit** of what "worlds" exist today and what the docs promise;
- a **world framework**: a new world is now one data file and one line in a list;
- one **proving world**, a stand-in made of plain boxes, switched off;
- this file, which says which parts of "worlds and planets" are code and which are art and writing.

**Nothing here was seen, heard or played.** The pass was built headless: no dev server, no browser, no phone. "Walks" below
means the scripted player did it in the pure simulation.

**Nothing here is a planned world.** No continent, planet, landing square, ship or arena was built. No name was written. The
owner decided on 2026-12-22 that the owner writes the story's names and real-life moments.

## 1. The short answer

| Question | Answer |
|---|---|
| Is any continent or planet built? | **No.** Not as ground, art, story or travel. |
| Is "multiverse" in the game anywhere? | **No.** The word is in the plan's phase title only. No code file uses it. |
| What worlds does Open Run have? | The hub, Stonerise (Chapter 1) and Stormside Courts (Chapter 2, switched off). A third hub gate, The Lantern Gym, is sealed and leads nowhere. |
| Can a new world be added without new engine code? | **Yes, now.** A `WorldSpec` data file, a switch, one registry line (§3, §4). |
| What does a new world still need that code cannot give? | Its art, its name, its story, its foes, a phone measurement, and for a planet the ship and the flight between worlds (§5, §6). |
| What ships on? | Nothing. `worlds.proving` is 0. With it 0 the game is exactly as before (tested by object identity). |

## 2. The audit

### 2.1 The worlds that exist

| World | Id | File | Size | Reached by | State |
|---|---|---|---|---|---|
| Crossroads Court (the hub) | `hub` | `lib/babylon/adventure/world/hub/hub.ts` | 72 × 72 m | where the story starts | ships |
| Stonerise (Chapter 1) | `w1` | `world/ch1/world1.ts` | 64 × 490 m | hub gate `gate.w1` | ships |
| Stormside Courts (Chapter 2) | `w2` | `world/ch2/world2.ts` | 100 × 290 m | hub gate `gate.w2`, on the hub's upper level, needs flight | built, off (`story.ch2` 0) |
| The Lantern Gym | — | a label on hub gate `gate.w3` | — | — | **a sealed gate only.** `to: null`: it leads nowhere. No world behind it |
| The test yard | `sandbox` | `world/sandbox.ts` | 128 × 274 m | the Adventure's test face | a developer yard, not a story world |
| The Battle Royale map | — | `lib/babylon/adventure/br/map.ts` | its own map | its own mode | separate from the story map |

Other walkable places are their own modes on their own routes, each with its own ground code and budget row: the Venice hub
(`/play/venice`), the city (`/play/city`), the Coast and islands (`/play/coast`, `docs/COAST-AND-ISLANDS.md`), the Sanctuary.
They are not "worlds" in Open Run's sense: you reach them through doors and page loads, not hub gates.

There is no world list, planet table, portal or multiverse object in code. The only "planet" in the game is a backdrop sphere
behind the hoop on the Orbit court (`lib/babylon/nexus/courtLocations.ts`). The only planet entries in data are five rows of
`docs/world-locations.json` (`pl.duneward`, `pl.tidemere`, `pl.lumen`, `pl.seedfall`, `pl.everlit`), which is a planning
document: no code reads those rows as worlds.

### 2.2 How a world is defined

A story world is a `StoryWorldSpec` (`world/story/spec.ts`), plain data:

| Part | What it is |
|---|---|
| Ground | A list of pieces (`world/pieces.ts`): flats, ramps and blocks. The ground under a point is the highest piece covering it; no piece means a void |
| Solids | Blocks. On the ground a block is a wall: a run stops at a step taller than 0.45 m. A block also blocks line of sight |
| Spawns | Named points, `{ pos, yaw }`. Checkpoints and gates name a spawn, never raw coordinates |
| Gates | A ring with a radius and a target `{ worldId, spawnId }`. `to: null` is a sealed gate |
| Encounters | Foes from the story bestiary at fixed spots, started by a story beat or by the player coming near |
| Footprint and kill height | A rectangle on the ground plane, and a height below which a body has fallen out |
| Art | Not in the spec. Each world's art is separate code keyed by its id: `world/art/stonerise.ts` for Stonerise, `world/ch2/view.ts` for Stormside. A world with no art file gets the generic view (merged boxes in flat colours) and the generic dressing |
| Story | Not in the spec. A chapter is a JSON file that names a world id (`lib/adventure/story/chapters/*.json`) |
| Budget | Not in the spec. One row, `adventure-story`, covers the whole story map |

All story worlds share **one coordinate space** (`world/story/storyMap.ts`): the hub at the origin, Stonerise to the south,
Stormside to the north, voids between. The host never swaps its world.

### 2.3 How the player travels between worlds

| Way | Code | Notes |
|---|---|---|
| A gate, in free roam | `world/story/runtime.ts`: an open gate the player walks into warps the party to its spawn | `story/gates.ts` `HubGates` says whether a gate is open: sealed by flight, leading nowhere, or its chapter not reached |
| A gate, in a chapter | the chapter runner's own gate objective | free-roam gates step aside while a chapter runs |
| Flight | `lib/babylon/adventure/flight/` | unlocked after Chapter 1's boss; the map's flight bounds turn a flyer back at the sides |
| A fall | `runtime.ts`: below the kill height, the party is put back at its checkpoint | the save is never lost to a fall |

There is no ship, no space, no continent flight and no loading between worlds. All of that is planned (§5) and none is built.

### 2.4 How a world's phone budget is recorded and tested

- **Recorded:** `lib/babylon/config/mobileBudget.json`, one row per mode or place: the measured worst frame and the budget
  (draw calls, active meshes, skinned bodies, texture MB, particles). The story's row is `adventure-story`: 81 of 86 draws, 39
  of 52 active meshes.
- **Measured:** by browser rigs under `scripts/probes/` on a throttled phone profile. A count from code is not a measurement.
- **Tested:** `scripts/mobile-budget-tests.ts` holds every row under the phone ceiling; place guards
  (`scripts/city-budget-tests.ts`, `coast-zone-budget-tests.ts`, `venice-hub-budget-tests.ts`, `sanctuary-budget-tests.ts`)
  count files and textures for their place.
- **Room:** `docs/PROPOSAL-29-PLATFORM-STREAMING.md` reads the rows: the city's row has zero headroom (76 of 76 draws); the
  story's row has 5 draws. That proposal says to revisit the platform question "when continents and planets … are built,
  since open flight is the next real jump in world size."

### 2.5 What the docs promise for other worlds

From `docs/OWNER-DECISIONS.md` (2026-12-03), `docs/STORY-PROPOSALS-2026-12.md` §4 and `docs/WORLD-LOCATIONS-SPEC.md` §2.5:

- **"I want continents and planets"** (owner, verbatim). From Chapter 3 the story breaks out of the storm.
- **Across continents:** seamless open flight, fused or riding the partner, the land streaming in as you approach.
- **Planet to planet:** the player's own ship, earned and upgraded.
- **What a planet is:** a new rung of the rise, and a world the grey drained of the game. You bring play back.
- **What a world holds:** themed versions of the city's places, plus a landing square with a local guide, a callboard, a map
  stone, a small card house and a diner. "A world is a re-skin of proven places plus its story set. It is not a new city."
- **Status, in the owner's card:** "Nothing is built: the ladder comes after Chapter 2." §4 calls itself "a sketch for the
  owner's interview, not a plan."

## 3. The world framework

New directory: `lib/babylon/adventure/worlds/`.

| File | What it is |
|---|---|
| `spec.ts` | `WorldSpec`: a world as data, in its own coordinates. `compileWorld` turns it into what the game already runs |
| `validate.ts` | The lint. Empty list = the world may be listed |
| `registry.ts` | The list of worlds, each behind its own switch. A world is listed only when its switch is on **and** it passes the lint |
| `keeper.ts` | What actually stops the party leaving a registered world (§3.3) |
| `budget.ts` | Counts a world's meshes, draws and triangles from the rules of the code that draws it |
| `switches.ts` | `worlds.proving` and the lint's margins |
| `proving.ts` | The proving world (§4.2) |

### 3.1 What a `WorldSpec` holds

| Field | Meaning |
|---|---|
| `id` | Lower-case letters and digits. A save key: never renamed once shipped |
| `name` | `[PLACEHOLDER] …` until the owner names it. A stand-in must say "stand-in" in its name |
| `kind` | `proving`, `continent`, `planet` or `arena` (the plan's own words) |
| `mood` | Flat colours for the undressed view and for the dressed view, and a note. No texture, no model |
| `size`, `place` | Half the footprint, and where its centre sits on the story map |
| `ground` | Either pieces, or a heightfield grid (`cellM`, `baseY`, `heights[row][col]`) that is turned into pieces |
| `solids` | Raised boxes: cover, terraces |
| `rim` | The wall round the footprint: how thick, how high |
| `killY` | The fall-out height |
| `spawns`, `arrive` | Named spawns, and which one the hub gate lands on |
| `gates` | The gates back to the hub |
| `hubGate` | The gate that stands in the hub and leads here |
| `zones` | Roaming zones in pass 18's `RoamZone` shape |
| `anchors` | Named spawns a side story may start at or place foes round (pass 24's `start.spawnId` and an encounter's `at`) |
| `walkLines` | The paths the scripted player walks |
| `art` | A state (`stand-in`, `blockout`, `art-in-progress`, `final`), a note, and what it still needs |
| `budget` | The `mobileBudget.json` row it sits in, the counted numbers, and `phoneMeasured` (null until a phone rig has measured it) |

### 3.2 What the lint checks

| Rule | What fails it |
|---|---|
| Names | A name or gate label that is neither `[PLACEHOLDER] …` nor a name the owner picked; a stand-in that does not say so; unfinished art with nothing listed as owed |
| Ids | An id already on the map; a spawn, zone, piece or gate id that does not start with the world's id |
| Footprint | Within 16 m of another world; a piece past the edge; a hole in the ground |
| Standing | No arrival spawn; a spawn or anchor in the air or under the ground |
| Gates | No gate back; a gate to a spawn the hub lacks; a spawn standing inside a gate; a hub gate off the hub, on a hub spawn, on another gate, or where the hub's home cannot walk to it |
| Reach | A gate or spawn that cannot be walked to from the arrival |
| Closed bounds | No rim, or a rim a walk can climb; walked ground that touches the edge or borders a hole; anything placed outside the ground the keeper holds |
| Walk lines | None; a step too tall; a drop over 2 m; not starting at the arrival; none ending in a gate home |
| Zones | Smaller than 8 m a side; not level; nothing for a level 1 player; an unknown group; within roaming's own safe distance of a spawn (16 m) or a gate (14 m plus its radius) |
| Kill height | Less than 5 m under the lowest ground |
| Budget | No row named; counted numbers that are not what the drawing code makes |

`worlds.test.ts` breaks a copy of the proving world 41 ways and checks each rule bites.

### 3.3 A finding: a wall of boxes does not close a world

On the ground a block is a wall. **In the air it is not.** A falling body whose feet are below the ground under it is put on
that ground, with no sideways test (`movement/air.ts` `tryLand`). So a body that jumps into a block of any height lands on its
top. The scripted player went over a 4 m rim and out of the world in about five seconds.

This is how the engine has always behaved. It is true of the hub's 1 m rim and Stonerise's 2 m arena walls today. There, a
void and the checkpoint respawn catch you: you lose ground, never your save. **This pass did not change that**, because it is
existing movement and changing it would change how every existing world plays.

For registered worlds the framework adds a **keeper** (`worlds/keeper.ts`): a body that was on the world's kept ground and is
found just outside it is put back at the edge, with the outward part of its speed removed. A body that had landed on the rim
drops back to the floor on the next step. A body moved by a gate or a respawn is let go. A body that was never inside is never
touched. The keeper is made only when the map holds a registered world, so with the switch off it does not exist.

`assumption:` being put back reads acceptably on screen. Nobody has seen it. A jump into the rim will show the body on the
rim's top for one step before it drops.

### 3.4 The travel seam

The hook is one line in `world/story/storyMap.ts`:

```ts
return withRegisteredWorlds(ch2 ? [buildHub({ ch2: true }), buildWorld1(), buildWorld2()] : [buildHub(), buildWorld1()]);
```

`withRegisteredWorlds` adds each listed world and gives the hub a copy with that world's gate. With nothing listed it returns
the very array it was given. Everything after that already existed and is unchanged: the story map lays the worlds out,
`HubGates` answers which gate you stand in, and the runtime's free-roam warp moves the party.

Three more small hooks, all inert while the switch is off:

| File | Hook |
|---|---|
| `world/story/runtime.ts` | makes the keeper when the map holds a registered world, and calls it once a step for the player and the partner |
| `world/story/view.ts` | a registered world's undressed colours (`registeredMood(id)?.bare`) |
| `world/dress.ts` | a registered world's dressed colours (`registeredMood(id)?.dressed`) |

**Not wired, and the exact hooks needed** (the first row was wired in wave 8, 2026-12-28):

| What | Why not | The hook |
|---|---|---|
| Roaming in a registered world | **Wired in wave 8 (2026-12-28).** | `roam/mount.ts` `roamZonesFor(worldIds)`: roaming's own zones, then `registeredRoamZones(worldIds)`. With `worlds.proving` 0 it is the old list, entry for entry. It needs `worlds.proving` and `advRoam.encounters` both on. Tested on the real host: a group turns up in `pw.zone.east` (`roam/registeredZones.test.ts`). Not played |
| A side story starting in a registered world | Nothing to wire: an anchor is a spawn of the world, and the side-story lint reads spawns from the map. A side story file only has to name it. Tested |
| A planet's ship flight | Not built at all (§5) | A registered world's `hubGate` would be replaced by a landing-pad arrival; the spec has `kind: 'planet'` for that day and nothing reads it yet |
| A streamed continent | Phase F streaming does not exist | A continent is far bigger than one footprint on the shared ground plane. The framework fits a gate-reached world of about hub-to-chapter size, not a streamed land |

### 3.5 How to add a world in data

1. Copy `worlds/proving.ts`. Give it a new `id` and a `[PLACEHOLDER]` name.
2. Write its ground, solids, rim, spawns, gates, zones, anchors and walk lines in its own coordinates.
3. Pick a `place` at least 16 m clear of every other world. Today: the hub is at the origin, Stonerise is south, Stormside is
   north, the proving world is east.
4. Pick a spot in the hub for its `hubGate`.
5. Add a switch that defaults 0 in `worlds/switches.ts` and a knob row for it.
6. Add one line to `WORLD_REGISTRY` in `worlds/registry.ts`.
7. Run `worlds.test.ts` and `scripts/worlds-budget-tests.ts`. Fix what the lint says. Set `budget.counted` to what it reports.
8. Before the switch goes on for players: a phone measurement of the row with the world in it.

A world added this way has no art, no story and no foes. Those are §5 and §6.

## 4. The proving world

### 4.1 What it is

**A stand-in. Not a place.** Its name in the data is `[PLACEHOLDER] Proving world (stand-in)`. It is the smallest world that
takes the framework from end to end. It is not one of the planned worlds and should not be shown to players as one.

| Part | Detail |
|---|---|
| Switch | `worlds.proving`, ships **0**. Knob group "Worlds · quality pass 26" |
| Where | 150 m east of the hub across a void. 96 × 64 m |
| Ground | One flat floor; a 15 % ramp up to a 1.5 m terrace; two 2.2 m cover blocks; a 4 m rim 2 m thick |
| Spawns | The arrival; two side-story anchors (one on the terrace, one on the floor) |
| Gates | `gate.pw` on the hub's plaza (south-west); `gate.pw.home` in the world, back to the hub's landing |
| Roaming zone | The east end, 16 × 52 m, 66 m from the arrival. Used by roaming when `advRoam.encounters` is also on (§3.4, wave 8) |
| Foes, story, sound | None |
| Art | None added. Plain boxes from the story view. No new file of any kind |

### 4.2 What the scripted player did (switch on, a finished Chapter 1 save)

| Step | Result |
|---|---|
| Walk from where the save puts the party to the hub's new gate | warped to the arrival; the partner came too |
| Walk the walk line: lane, ramp, terrace, off its east edge, round the field, back along the north side | every step inside the footprint, on the ground, no bad numbers; stood on the terrace |
| Walk into the gate home | back at the hub's landing |
| The save afterwards | the story record, the progress summary, the player and the partner all equal to before. No flag written |
| Pushed at each of the four sides for 25 s, jumping every 40 steps and dashing | never left the kept ground; no respawn; the keeper put it back each time |
| The control: the same push with no keeper | over the rim and out, then respawned at the checkpoint |

Old saves: a real finished-Chapter-1 save and a real mid-Chapter-1 save (taken from a scripted run) store, load and start in
the same place with the switch off and on. A save mid-chapter keeps its chapter: free-roam gates do not act while a chapter runs.

### 4.3 What it costs, counted from code

**This is not a phone measurement.** It is arithmetic over the rules of `world/story/view.ts`.

| What | Meshes | Draws | Triangles |
|---|---|---|---|
| Ground (floor + ramp, merged) | 1 | 1 | 24 |
| Blocks (4 rim + terrace + 2 cover, merged) | 1 | 1 | 84 |
| Gate rings (one in the hub, one in the world) | 2 | 2 | 2,304 |
| **The undressed view** | **4** | **4** | **2,412** |

Against the `adventure-story` row, as if all of it were in view on the row's worst frame: 81 + 4 = 85 of 86 draws, 39 + 4 = 43
of 52 active meshes. It fits on paper with 1 draw to spare.

**Not in that count:** the world dressing, which ships on (`story.worldDressed` 1) and dresses every story world. For the
proving world it adds 2 trim meshes and 17 nature-kit props (bush, grass, tall pine, two rocks) over 5 kit models, at least one
draw per model. That is at least 11 draws, 6 more than the row has on paper. The props are existing textured models from the
kit the hub and Stonerise already use. Shadow passes, the party and particles are not counted either.

So: **a phone measurement is owed** before this switch is on for anyone on a phone. `scripts/worlds-budget-tests.ts` prints
this every run.

## 5. Candidate worlds, from what the docs already promise

Every row is drawn from `docs/STORY-PROPOSALS-2026-12.md` §4, `docs/WORLD-LOCATIONS-SPEC.md` §2.5 and
`docs/world-locations.json`. Where the docs are silent the cell says "not specified". The names are the owner's (card v14,
2026-12-03). **None is built.**

| World | Kind | Chapters | How you get there | Its places (as the docs list them) | Size, layout, mood | Unlock flag |
|---|---|---|---|---|---|---|
| The Lantern Gym | a hub gate | not specified (the gate is sealed; WORLD-LOCATIONS-SPEC also lists a Lantern Gym building restored when Chapter 2 is done) | hub gate `gate.w3` | not specified | not specified | not specified |
| Hearthland | home continent | 3–4 | open flight from Skyfield, riding the partner | town courts, a team gym | not specified | not specified (no `pl.*` row exists for it) |
| Duneward | far continent | 5–6 | "the longest flight", across the ocean and over the mountains | desert courts, the Desert Course, a desert kart circuit, a market town diner | not specified | `chapter.ch04.done` |
| Tidemere | planet 1 | 7 | the ship (The Rebound) | a beach version of every Venice spot, a beach cypher | not specified | `planet.tidemere` (proposed) |
| Lumen | planet 2 | 8 | the ship | training halls, Recovery and Measuring halls, practice rooms | not specified | `planet.lumen` (proposed) |
| Seedfall | planet 3 | 9 | the ship | its first school, a coach house, the kids' courts | not specified | `planet.seedfall` (proposed) |
| The Everlit Arena | the finale's world | finale | the ship, with everyone you lifted | the arena's dunk stage, the hall of everyone you lifted | not specified | `planet.everlit` (proposed) |

What each needs before it can exist:

| World | Art | Story | Budget | Travel |
|---|---|---|---|---|
| The Lantern Gym | all of it: not specified what it looks like | what the gate leads to is not specified | fits a gate-reached world; a measurement of the story row | the hub gate exists; give it a target |
| Hearthland | town and court art; set painting SET-02 (gym) is a proposal | Chapters 3–4. Chapter 3 has a draft scaffold on Stormside as a stand-in (`docs/CHAPTER-3-AND-SIDE-STORIES.md`); no approved outline | a streamed land: its own row and Phase F's budget work | open flight across a streamed continent: **not built** (Phase F) |
| Duneward | desert art; SET-04 is a proposal | Chapters 5–6, one line each; a real-life slot is open | as Hearthland | the longest open flight: not built |
| Tidemere | a beach re-dress of the Venice spots; SET-03 is a proposal | Chapter 7, one line | its own row; a landing square is five places | the ship: **not built** (take-off, space, landing, upgrades) |
| Lumen | training-hall art; SET-05 is a proposal | Chapter 8, one line | as Tidemere | the ship |
| Seedfall | school and kids' court art | Chapter 9, one line | as Tidemere | the ship |
| The Everlit Arena | arena art; SET-06 and the key art are proposals | the finale, one line | an arena with a crowd: the heaviest row of all, not sized | the ship |

Sizes from STORY-PROPOSALS §4.4, unchanged: seamless continents XL (Phase F); the ship XL (a new vehicle and its art); each
planet's grey M per world; pickup games, drills, glints, the lifted board and care boosts M each.

## 6. The honest state: code or art and writing

| Part of "worlds and planets" | Code | Art | Writing | Today |
|---|---|---|---|---|
| A world as data, linted, behind a switch | ✔ | | | **built this pass**, proven by a stand-in |
| A hub gate to a new world, and back | ✔ | | | **built this pass** on the travel that existed |
| Keeping the party inside a new world | ✔ | | | **built this pass** (the keeper) |
| Roaming and side stories in a new world | ✔ | | | shapes accepted and tested; roaming mounted in wave 8 behind `worlds.proving` and `advRoam.encounters`, not played |
| A new world's ground and layout | ✔ data | ✔ concept | | none designed; the docs give no size or layout for any world |
| A new world's look | | ✔ | | none. No model, texture or painting was made |
| A new world's name, people and chapter | | | ✔ owner | none. Names of the ladder are recorded; nothing else |
| A landing square (guide, callboard, map stone, card house, diner) | ✔ | ✔ | ✔ | not built; the city's versions of these are also not all built |
| Open flight across a streamed continent | ✔ XL | ✔ | | not built (Phase F) |
| The ship | ✔ XL | ✔ | ✔ | not built |
| Each planet's grey | ✔ M | ✔ | | Chapter 2's storm exists, switched off, at one world's scale |
| A phone budget for any new world | ✔ measure | | | not measured. The story row has 5 draws of room; the city row has none |

In one line: **the plumbing for a gate-reached world is code and is done; every actual world is art and writing and is not
started; continents and planets also need two XL systems (streaming and the ship) that do not exist.**

## 7. Assumptions

Every new number is a starting value nobody has looked at.

| Number | Value | Where |
|---|---|---|
| Least gap between two worlds' footprints | 16 m | `WORLD_LINT.gapMinM` |
| How far inside the rim the keeper holds a body | 0.4 m | `WORLD_LINT.keepBodyM` |
| A kept body found farther out than this was moved, not walking | 3 m | `WORLD_LINT.keepSnapM` |
| Deepest drop a walk line may step off | 2 m | `WORLD_LINT.walkDropM` |
| Kill height under the lowest ground | 5 m | `WORLD_LINT.killBelowM` |
| The reach check's grid | 1 m | `WORLD_LINT.cellM` |
| Tallest step a walk climbs | 0.45 m | `WORLD_LINT.stepUpM` (held equal to the movement's own `stepUp` by a test) |
| Least side of a roaming zone | 8 m | `WORLD_LINT.zoneMinM` (roaming's own rule) |
| The proving world: where it sits, its size, rim, terrace, ramp, cover, spawns, gates, zone, anchors | see `worlds/proving.ts` | chosen so the lint passes with room |
| The proving world's hub gate | x −22, z −20, radius 2.6 | chosen to be clear of the hub's spawns and gates; nobody has looked at whether it is in the way |

Other assumptions: that a new world belongs on the story's shared ground plane (true for a gate-reached world, not for a
streamed continent); that the `adventure-story` row is the right row for it; that being put back by the keeper reads
acceptably.

## 8. Owner decisions

1. **The Lantern Gym.** The hub's third gate has had this name since card v14 and leads nowhere. Is it a world behind that
   gate, the building in the city, or both? Nothing in the docs says what is in it.
2. **Do gate-reached worlds continue after Chapter 2?** The 2026-12-03 decision says continents by open flight and planets by
   ship. The framework here adds gate-reached worlds. Is there any world you want reached by a hub gate, or should every later
   world wait for flight and the ship?
3. **Which world first, and its brief.** No planned world has a size, a layout or a mood in the docs. Whichever is first needs
   that from you, or a concept to react to.
4. **Names and words.** Every name and line for every new world is yours (2026-12-22). The ladder's place names are recorded;
   the landing-square guides, the people and the chapter titles are not.
5. **Walls you can jump over.** A jump into any wall lands on top of it, in the hub and Stonerise today (§3.3). Leave it (a
   void and a respawn catch you), or ask for a real sideways wall in the movement? That would be a change to tuned movement
   and to how the existing worlds play, so it is yours.
6. **The keeper's look.** Being put back at a registered world's edge has not been seen. Keep, change or replace once you
   have looked.
7. **Phone budget for a new world.** The story row has 5 draws of room and the dressing alone uses more than that for one
   small world. Give each new world its own row and measurement, turn the dressing off on phones for new worlds, or cut
   elsewhere?
8. **Roaming in new worlds.** The hook is applied (wave 8, §3.4) and both switches ship 0. Adding the world's zone changes the story map's day order of zones. Is that wanted when a real world exists?
9. **The proving world.** Keep it as a permanent test fixture behind its switch, or delete it once a real world is in the
   registry?
10. **The order of the two XL systems.** Streaming (continents) and the ship (planets) are each a large build with their own
    art. Which comes first, and does either start before Chapter 2 is switched on?

## 9. What to look at

With `worlds.proving` on, on a desktop, `/play/adventure`, a save with Chapter 1 finished:

- The hub's plaza, south-west: is the new gate in the way of the landing, the nest or the first gate?
- Walk in. The world is grey boxes. The dressing (on by default) will have put grass, bushes, rocks and a few pines along the
  floor's edges: does that make a stand-in look like more than it is?
- Jump into the rim. You should be put back. What does that look like?
- Walk into the gate in the south-west corner of the world. You should be back at the hub's landing.
- Not on a phone until it has been measured.

## 10. Tests

| Command | Holds |
|---|---|
| `npx vitest run lib/babylon/adventure/worlds` | the switch off; the lint and 41 ways to break it; roaming's and side stories' own rules; the scripted walk; the four sides; the control; old saves off and on; the counted budget |
| `node --import tsx scripts/worlds-budget-tests.ts` | every registered world's row, its counted numbers, the paper headroom, and a control; prints what is owed |
