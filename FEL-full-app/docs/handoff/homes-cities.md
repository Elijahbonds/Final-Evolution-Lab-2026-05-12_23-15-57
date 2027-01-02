# homes-cities: hand-off

**Ready to merge: the head of `lane/homes-cities`.** Green here at `7b981cdc9`: types, 240 script suites, 39,237 unit tests (72 skipped, as before); the head adds only this line. It merges without
a conflict into `lane/finish-release` and `lane/join-16`. The two door lists that were red at `24a187d3e` are right again as they were, because the switches are 0.
 Every homes switch ships **0**: `homes.on`, `homes.build`, `homes.city`, `homes.doors`, `homes.nexus`, `homes.account`, and the new ones below. The owner,
2026-12-29: homes, the street and the walk-in doors stay built and off for players, no home is kept on an account, and all of it is decided in one review. This replaces the switch-on this file named
for an hour. `homes.nexus` was not named; it is off with the rest (`assumption:`).

**What a player gets from this merge with the switches at 0:** three repairs, on.
- **Red eyes, mended for every mode with the fixed ink line** (`AnimeInk.ts`, `INK_FACING`). Not the armchair: the same standing, on both bodies. After a body Babylon writes the ink line's swollen shell into the
  depth buffer; it swelled toward the camera too, 15 mm before the skin, over the eye sockets, and the eyeballs behind it were lost. It now swells only where the skin turns away. The line round the body
  looks as it did; the hairline is whole again too. **Shared file: worth a look in a fight.** On WebGPU, as before.
- **Room in the city on a phone** (`city.veniceFar` 1), below.
- **Standing still** (the earlier repair, already in the release).

## The Build Store's door on Soundcheck Row (`city.storeDoor`, ships 0; sheets 22, 23)

World plan P0. A door in the free wall two along from the Maker Loft (`city.9.5.01`, x 448, z -91). It opens as you walk up; its card's "Go in" opens `/play/build-store`, and the way back is the door.
**The store keeps its own rules.** The city page asks the store's own server switch (`FEL_BUILD_STORE_V1_ENABLED`, off, not touched) and its own age gate; when its page would answer "not found", the door says "Opens soon"
and has no button. While the store's switch is off nothing is read. Signed out, "Go in" leads to its sign-in, as the page itself does.

**Changing the model (3D Art): one file, `lib/adventure/city/storeDoorModel.ts`.** Put the `.glb` under `public/models/`, name it in `STORE_DOOR_MODEL.url`, and name its two hinged nodes (`leaves`) or its opening clip (`clip`).
Made to: metres; origin on the ground in the middle of the opening, on the wall's face; the street at -z; an opening 2.6 wide by 3.1 high; each leaf's origin at its hinge. `scale`, `yaw`, `lift` and `turn` fix one that was made
otherwise. The stand-in stands until the file is ready, and stays if it fails or is not what its entry says. No other file knows which is up (a test holds that).

**2026-12-31: the shop itself, made here** (`storeShop.ts`; owner: "You make it", from their picture of the Build Store / Game Shop; sheet 23). Grey brick, cream plaster, striped awning, the lit sign with three building blocks
(a picture, no word), three windows over it, a dark ribbed roof you can land on; one glass door in gold posts, opening on the lit shelf. It stands in the row like a terrace house, 11 m wide and 12.2 m high, its front 0.55 m proud of the
wall and solid. No file to download: painted faces, four draws, under 1,600 triangles. `stats().model` still says `stand-in`: a finished file named in `storeDoorModel.ts` takes the place of the whole of it (one door on its own hinge:
`leaves: ['Door_Main']`, `COL_` colliders never drawn, `yaw: Math.PI`; then check `shopSolids()` against its size).
The camera goes through the city's walls when you turn round; inside the building the shop is not drawn, so nothing of it stands between you and the camera.
Phone, worst of eight ways at the door: 51 draws / 26 meshes; the bare wall 43 / 21 (row 76 / 56). The other three buildings in the picture (restaurant, library, live-events venue) are not made.
**[TUNE]** every size in `SHOP`; it is drawn from 70 m on a phone and 150 m on a computer (`STORE_NEAR.show`), so it comes up on the plain wall at that distance.
**assumption:** the plan itself is on no branch I can read, so the place on the Row and the button (not walking through the doorway) are mine to be corrected. **[TUNE]** `STORE_DOOR`, `STORE_NEAR`.
**Seen, not mine to change:** the store page's own shelf sign (`BUILD_STORE_COPY.staffPicksSign`) has a person's first name in it.
**Not checked:** flying onto its roof by hand (a test holds its height), a real `.glb` (the swap is tested with made-up ones), a real phone, the store page itself behind its switch.

## 2026-12-29, last: the Corner Store (`homes.cornerDoor`, ships 0; sheet 21)

Walked into like the other older rooms: its doors open as you come, its front and awning let go over the camera, its own card is at the counter. It is the one old room whose door looks south, so it has its own
path (`hollowSouthOf`); `hollowOf` still answers thirteen. Phone, worst of eight ways: 66 draws / 42 meshes at the door, 60 / 37 inside (row 76 / 56), with the street and the keepers on.

**Two mistakes of mine mended on the way, both behind switches at 0:**
- The people at the older rooms' desks (`homes.doorsFolk`) were drawn as the flat picture of a far crowd, nearly black. They are bodies now, in all ten rooms.
- With `homes.city` and a walked-into building together, what stands on its roof was solid down on the floor of the room. It counts only where there is a roof under it.

**The other nine old rooms cannot be walked into as they are:** the arcade, the clubhouse, the arena, the banners, the two Cedar gyms and the lift are stands with no building behind them; the climbing walls' front has no
doorway; the garage's building is 6 m deep for a room of 14. Each needs a building of its own first, and where buildings go is the owner's to say.
**What is left in this lane needs somebody else:** the party server for visits, the owner for where the eleven new kinds stand, and the Hub together with the AI builder's list (the Hub pins its text by a hash).
**New numbers [TUNE]:** `SOUTH_DOOR` (`hollow.ts`), `SHOP_M` (`hollowView.ts`). **Test:** `cornerDoor` (new file; no existing test edited).

## 2026-12-29, later: the remaining phases, built and switched off

The owner: finish the remaining phases, new features off by default, on this branch only, no pull request yet. Every switch below ships **0**, and with all of them at 0 nothing of this is loaded or drawn.

| Slice | Switch | What it does | Seen |
|---|---|---|---|
| 5 | `homes.upstairs` | **A second floor.** One tile, "Second floor": a floor over the whole house, its windows over yours, and the stairs find their own place. You walk up and down them, build upstairs, move and paint the stairs. They cannot be taken away, walled in or blocked, and no door opens on the air | 17 |
| 5 | with `homes.on` | **Roofs hold you.** Coming down out of the sky you stand on the roof; you used to drop into the room. The street's roofs too (`homes.city`) | 17, 20 |
| 5 | `homes.unlocks` | **What a bigger home is earned by:** second floor: chapter 1, or 2 training weeks; coast plot: chapter 2, or 4 weeks. Never coins, never taken back. 0 = open | tests |
| 7 | `homes.nexus` | **The other eleven kinds:** arcade, recovery room, ride garage, school, rooftop house, market, neighborhood court, road, landing strip, launch ramp, dock. `waysOf` hands the last four to the travel lane in its own shape | 18 |
| 9 | `homes.visits` | **Your party at your door.** You open it; a member taps Visit; your house stands on their plot until one of you ends it. Look and use, never change. Nothing typed, no trophies, nothing kept by the server | 20 |
| 10 | `homes.coast` | **A second home on the Coast**, behind the beach north of the town, facing the sea, saved beside the first (`fel.homes.coast.v1`) | 19 |
| small | `homes.night` | Windows glow in the evening and at night: your home, the street, its neighbour blocks | 20 |
| small | `homes.doorsFolk` | Somebody at the desk in nine of the thirteen older rooms, by day. The other four have no counter by their desk | 20 |

**Phone, worst of eight ways** (rows not raised). A two-floor home with the street and the night light: ground floor 55 draws / 35 meshes, upstairs 59 / 39, yard 57 / 34, street 59 / 36 (row 76 / 56).
The Coast with the home on it: 133 / 69 in the yard, 119 / 54 inside (row 164 / 81); at the dock 125 / 54, and 117 / 54 without it.

**Waits for somebody else**
- **Visits need the party server put out again.** Its new message, `p_home`, is in `server/netd/src/together.ts` and does nothing until then; an older server is left alone. To see each other, `city.presence` too.
  Tried here against the server's own rules in the test, and the house swap in the page; **not on two phones.** `PARTY_FEATURES` names nothing new, because existing tests pin that list: the page learns by asking.
- **Where the eleven kinds stand in the city** is the owner's to say. None does.
- `homes.unlocks` reads training weeks from `/api/training-days` (signed in, and only while that record is on); without it the story is the road. On the Coast the weeks are known only if the page had them
  when it loaded; the chapter always counts.

**Not built, on purpose:** a lighter far version of the house (its cost is well inside the row, so nothing asks for it); the partner walking home with you in the city (no partner walks with you there; on the Coast it does, into the yard).

**assumption:** a "bigger home" is the second floor and the coast plot (a wider ground floor stays open to all); two floors is the most; the coast plot is at x 113, z -80 and starts as Sunset Villa.
**New numbers [TUNE]:** `STAIRS`, `STOREY` (`upstairs.ts`), `NEEDS` (`unlocks.ts`), `VISIT` (`visits.ts`), `COAST_PLOT` (`coastPlot.ts`), `BEHIND` (`hollowFolk.ts`), the evening's 0.6 (`knobs.ts` `homesNight`), every new layout in `moreTemplates.ts`.
**Tests:** six new files (`upstairs`, `unlocks`, `moreTemplates`, `visits`, `coastPlot`, `leftovers`). **No existing test was edited, relaxed or skipped.**
**Files of other lanes touched, small and marked:** `CoastZoneMode.ts`, the Coast's `stage.tsx`, `zoneLayout.ts`, `zoneDressing.ts`, `zoneChange.ts`; `netd` `party.ts`, `together.ts`, `togetherRules.ts`; `CityMode.ts`; the probe page `city-c2/ui-entry.tsx` (`?view=coast`).
**Not checked:** a real phone, a pad, two phones for a visit.

## 2026-12-29: seats, the second look (sheet 6 filmed again, in the game's own camera, card and all)

| Asked | Done |
|---|---|
| The card lay over the face | On a seat it is a low bar at the foot, over the controls. Everywhere else as it was |
| Heads cut off | A camera of its own (`seatCam.ts`): it comes round to your front, as near as it can with head and feet in the free part of the picture, from the side with the least in the way. LOOK turns it round you. Phone upright and sideways, computer |
| Red eyes | Above |
| The shoes fall apart from the side | The model, not the seat and not the phone: the same 892 triangles are in the phone's and the computer's file, with spikes in them, also standing and with the ink off. **For the lane of the player bodies** |

**Seen at a dining table:** the tabletop hides your legs from some sides; your face and the tips of your feet are in the picture. The spike under the shorts is the clothes lane's.
**New numbers [TUNE]:** `FREE`, `SEAT_CAM` (`seatCam.ts`), `INK_FACING`. **Tests:** `seatCam`, `inkFacing`. The text guard in `city-budget-tests.ts` names the cull's new argument.
**Not checked:** LOOK on a real thumb; a pad; a real phone.

## 2026-12-29: room for them on a phone, and what a player will meet

**Room in the Commons** (`city.veniceFar`, new, on; `16-commons-room.jpg`: top before, bottom after). Draws / active meshes at the stop, a full turn, the plane parked beside you; row 76 / 56, not raised:

| | Before | After | Free |
|---|---|---|---|
| Sideways | 75 / 55 | **65 / 45** | 11 / 11 |
| Upright | 74 / 53 | **64 / 43** | 12 / 13 |

My street and your home cost nothing there: the same 75 / 55 with them off. It was Venice, 200 to 300 m off in the haze. Its posts, poles, benches, bushes, low palms and the pier are now one mesh from
80 m; its watchers and gulls, about three pixels tall, are not drawn past 230 m. The same view off and on: 0.1 % of pixels differ at the stop, 0.4 % at the seam street, the player's own movement included.
With `travel.whistle` at 1 and the partner out beside you in the air: 65 / 42 sideways, 65 / 41 upright.
Round my own places, upright: at most 62 / 39 (the cafe's door).

**The garden opposite your gate** has mown grass, a stone path to the old tree and round it, flowers, benches, leaves on its hedges and boards on its gate. As solid as before.

**What a player meets the first time** (`15-first-visit.jpg`, `firstvisit.steps.mjs`, phone size, every homes switch at 1):

| Checked | Found |
|---|---|
| First arrival in the city, signed out | Nothing of homes is loaded until you come near Stormside; nothing is stored |
| Your gate, your door, in, out | On foot, no card. Looking round stores nothing |
| Change something, close the page in the house, come back | The change is there; you stand outside your door |
| All five homes, and a full one (room left 0 %) | In and out of each |
| All eleven street buildings | In and out of each; ten keepers' cards reached by the probe's straight walk, the library's is behind its tables (the walking test reaches it) |
| Teens | **By reading, not run:** nothing here asks an age. No free text, no visitors, nothing sent; the pages behind the cards keep their own gates |

**New:** `gardenDress`, `cityVeniceFar`.
**New numbers [TUNE]:** `PLANT`; `VENICE_FAR_M` 80, `VENICE_FAR_HYST_M` 10, `VENICE_CROWD_M` 230.
**Not checked:** a real phone, a pad, night.
**For the owner's review:** (and now sheets 17 to 20, above) homes (sheets 1, 2, 3, 6, 8, 15), the street (4, 7, 10 to 12), its neighbour blocks and the garden (14, 15; both come with `homes.city`), the walk-in doors (13), Nexus (5, 9), and whether a home may be kept on the account.

## 2026-12-29, last: the street's shop fronts and roofs, carried into the neighbour blocks

Behind `homes.city`, 0. Film: `14-neighbour-blocks.jpg`. The picture idea from sheet 6's review.

**What a player notices with it at 1.** The plain blocks round the street have shop fronts with panes, sign boards and striped awnings; tiled brows, water tanks and stair huts on
their roofs. The market across the avenue wears the same. Blocks too far away for that already have the colours they will have when you come near, so a street runs on into the
distance in one set of colours. The shops' own doorways are rolled-down shutters: a door in this city leads somewhere. Where the city hung a door, a stand or a sign
on a wall, the lower 5 m of that wall stay as they were (this also mends The Corner Store's door, which the first version covered).

**Cost**, phone size, worst of eight directions: unchanged, 61 draws / 38 meshes (row 76 / 56). A city piece is at most 9,052 triangles (my own limit in `blockDress.test.ts` went from
9,000 to 9,500 for it), and a phone draws them within 36 m as before; past that only the colours reach.
**What stands on a roof is solid**, if you land there. Awnings are over your head and are not.
**Tests changed, and why:** `street.test.ts` held that no other piece changes at all with the street on; now the two dressed districts may change colour, and nothing else about them.
**New:** `dressLooks.ts` (looks, lean, read by the city's block data), `wallMarks.ts` (what hangs on the city's walls), four tests. **[TUNE]:** `DRESS.awning` 1.1 m, `DRESS.bare` 5 m.
**Not done:** the other districts (Soundcheck Row, Dawnline and the Crossroads have a door or a dress of their own on nearly every wall). Beside the street the plainest things left are the
green box of the First Court's hedge and tree. **Not checked:** a real phone; landing on a tank.

## 2026-12-29, later: thirteen of the city's older rooms are walked into (second part of "integrated seamlessly")

New switch **`homes.doors`**, 0. Film: `13-older-doors.jpg` (top: one unbroken walk in and out of Evolution Hall; below: the other twelve rooms, just inside the door).
`docs/WORLD-SEAMS.md` (lane/travel) was read: this is its step 7 for doors inside the city; it needs none of its other steps.

**What a player notices with it at 1.** At the music and dance studios, the theatre, the cinema, the record shop, the maker loft, The Chair, Cedar Dojo, Evolution Hall, the Print Studio,
the Teacher Wing, the Classroom and the Help Desk, two doors swing open as you come and you walk in. No card at the door, no fade, no jump to a room elsewhere. The room is the
same one, inside its own building, with the street outside two real windows. The place's card is at its desk inside. You come out where you went in. The ring in front of these
doors is gone. From the air, or from afar, the building is one solid block with a roof, as before.

**How** (`lib/homes/hollow.ts`, `hollowView.ts`). Only the building you are at on foot is hollow: its solid block is switched off and walls with a doorway are switched on. Its street wall is
taken out of the city's big meshes by changing a few numbers on the graphics card, and stands again as its own pieces with a hole. All of it is given back when you go. Works out
by itself which rooms fit, from the door, the building and the room's data.

**Cost**, phone size, test machine, worst of eight directions, draws / active meshes (row 76 / 56): 0: 65 / 42, 1: **71 / 48**, both at the record shop. It adds 5 to 11 draws at the doors measured.

**Doors now, every switch on:** 25 walked through (12 ours, 13 here). **Still a card and a fade (10):** The Corner Store (its door faces south and its front is in another mesh: next), Frame Walls (its front is a
wall of frames, no doorway), Pit Row Garage (does not fit), the arcade, the clubhouse, Triumph Arena, Hall of Banners, Ring Hall, Neon Cage, the Cable Car (no plain building behind the door).
The 8 dark arches are as they were.

**New numbers, all [TUNE]:** `HOLLOW` (`hollow.ts`), `ON_FOOT` 2.2 m, `SOLID_IN` / `SOLID_OUT` 9 / 14 m, `BACKING` 1.4 m (`hollowView.ts`). **Tests:** `hollow.test.ts`, seven.
**Not checked:** a real phone; a pad; a party's figures in these rooms; the desktop walk was seen only at The Maker Loft and Evolution Hall. The rooms are as plain as they were: their
furnishing (`city.dressRooms`) and people are the next thing a player would miss. The street in front of Soundcheck Row is dark by day with the switch at 0 too.
`assumption:` a door that is walked through needs no card outside; the place is named at its desk.

## 2026-12-29: sitting and lying, mended (the three faults seen in sheet 6)

`6-use.jpg` is filmed again: both bodies, every seat of the kit, computer and phone size.

| Fault | What it was | Mended |
|---|---|---|
| Legs without feet on a chair | Neither the pose nor the skinning. The game decides what is in the picture by a box round each part, and that box does not follow a pose: seated, the shoes counted as out of view. Phone and computer alike, both bodies | While you sit or lie, every part of the body is drawn. Given back as it was when you get up |
| Shoes in shards, in bed | The shoe itself (`Kit_shoes_shoes_evo`, `KitSole_evo`): its underside is jagged, also on a player standing still seen from below. Any clip that shows a sole shows it, not only ours. **For the lane of the player bodies**; not touched here | In bed a cover now lies over you, in the bed's own colour, so no sole shows |
| Skin at the belly, in bed | You looked in under the shirt's hem from the feet | The cover, and flat legs |
| Legs in the air, in bed | Our pose | Flat on the mattress, arms along the sides |
| The blue ring through the body | The ring stands on the floor and the hips moved | Hidden while a seat or bed is in use |

The other lying and sitting clips of the game can lose parts in the same way (the same box, the same rule); they belong to their modes and were **not** checked.
Tests: `live.test.ts`, two new (whole body and no ring in both poses, and both given back; the cover over the body, on the bed, clear of the face).
**New numbers [TUNE]:** `COVER` (`sit.ts`); the bed's place moved 0.28 m toward the pillow (`SEATS.bed` z 0.2 to -0.08).
**Not checked:** a real phone. The cover is stiff: it does not breathe with you.

## 2026-12-28, last: every door of ours is a doorway you walk through (first part of "the world and its places are integrated seamlessly")

`docs/WORLD-SEAMS.md` was on no branch when this was written; this follows the coordinator's note. **Film:** `10-walk-street-cafe.jpg`, `11-walk-corner-home-yard.jpg`
(stills of one unbroken walk; `scripts/probes/homes-cities/walkfilm.steps.mjs` makes the video), `12-one-town.jpg`.

**What a player notices** (all behind `homes.on` and `homes.city`, still 0):
- The door opens as you come, you see the room and its people through it, and you walk in. No card, no cut, no black. The room stands inside its own building; over the
  camera the outer walls melt away. Outside the windows is the real street, with its light and people. This holds for your home and all eleven street buildings.
- You come out where you went in. Time of day, music and partner never stopped. You step off your board at the door and it is under you again outside (**not run in the
  page**, only written). A bike stays off: the city only lends one at a rack.
- At home the build tool is a hammer button beside the map (it was on the door's card, which is gone).
- The plain Stormside blocks round the street wear the street's own walls, frames, bands and cornices, in its colours. They have no doors: a door leads somewhere.

**Every door, and where it leads** (every switch on):
- **You walk through, no cut (12):** your home; Corner store, Barber, Cafe, Gym, Community center, Apartments, Tailor, Library, Coaches' office, Workshop, Card shop.
- **Still the old way (23): a card, a short fade, a room off to the side.** Fifteen would fit inside the building they belong to, so walkIn can reach them next: the music and
  dance studios, the theatre, the cinema, the record shop, the maker loft, The Chair, Cedar Dojo, The Corner Store, Evolution Hall, Frame Walls, Print Studio, Teacher Wing,
  Classroom and Help Desk. Pit Row Garage does not fit; the arcade, the clubhouse, Triumph Arena, Hall of Banners, Ring Hall, Neon Cage and the Cable
  Car have a building of their own shape that has to be looked at one by one.
- **Doors with no place behind them today (8 dark arches):** the lantern and side gates, the station, the set and the green room, the Nexus lobby, the Stormside bus stop, the
  hangar. They are not opened by this work: each needs a place, or to go.
- One link behind a real door is closed: the Corner store's "Your list and today's meals" (`/kitchens/fuel`) reads "Opens soon".

**Cost** (phone size, test machine, draws / active meshes; the row is 76 / 56): worst 61 / 38 (at the cafe's door), in the cafe 56 / 33, in your home 54 / 34; all off, 44 / 24.

**New numbers, all [TUNE]:** `WALK` (`walkIn.ts`: ready 14 m, door 2.7 m, melt 0.35 s, swing 0.45 s), `WAY` 0.88 m half width of doors and the garden gate, `STREET_ROOM_FOLK_M` 8 m,
`DRESS` and `DRESS_M` 36 / 150 m. Stools no longer stand in your way.
**Tests changed, and why:** `city.test.ts` and `street.test.ts` held that nobody can ever stand in a house. They now hold that you reach every keeper on foot by the door and by no
other way. New: `blockDress.test.ts`, the shell and room adding up, the camera staying out of the house next door.
**Known faults:** when you turn straight round and run at the camera, the player is out of the picture for about half a second (not checked whether the open street does the same).
Rooms have no ceiling: you look in over the walls. **Not checked:** a real phone, night, a pad.
**Next:** the fifteen rooms that fit; then the odd-shaped ones; then the dressing outward from Stormside.

## 2026-12-28, late night: legs on the floor, things you can use, a second row of doors, two more homes, the editor by hand

**The folded legs were the game, not the film rig.** Every time the player stopped, in Venice, the city, the coast, the Sanctuary and the Adventure, the legs froze
in the last stride or the fall: the standing clip (`idle_stand`) keys no leg. A foot stood 0.13 to 0.66 m up after a walk, a jump or a door; now 0.07 to 0.08 m.
**Repaired and ON** (a repair by the lane rules, no switch): the shared movement view stands in `bball_idle_stand`, the clip hoops uses for the same reason. The arms'
rest changes a little with it. Test: `lib/babylon/adventure/movement/standing.test.ts`. Same frames again: `1-yard.jpg`, `2-inside.jpg`.
The frame "sitting on the floor" was that fault from the side. Real sitting now exists: see below.

**With the homes switches at 1 (all still 0), a player also notices:**
- **Things answer** (`6-use.jpg`): sofas, chairs, benches and stools seat you, the bed lets you lie down, a button or a step gets you up. Lamps go out and the room darkens,
  the stove lights, the fridge opens. The music corner plays the game's own soundtrack (next record, needle up) with a turning record. The home gym opens `/workout` and the
  exercise library (it was Today's drill and Training). Nothing used is saved.
- **Two more homes** (`8-homes.jpg`): Harbor Loft and Garden House, beside the cottage, the villa and the open plot.
- **A second row of doors** (`7-second-row.jpg`), further along the same street, for rooms of the app that had no door in the city: Tailor (Closet, your player), Library
  (exercise library, lessons), Coaches' office (coaching, progress), Makers' workshop (`/create`), Card shop (cards, signature). `/studio` is held and unlinked, so no door names it.
- **Nexus** (`9-nexus-editor.jpg`): the same eleven city templates and five homes, now driven by mouse on the real editor page: added, painted, undone, reloaded. It found a fault,
  fixed: every new building landed on the court, inside the last one. One added from the shelf now takes free ground beside the court, its front to the play; one
  dropped by hand stays where it was dropped.

**Cost** (phone size, test machine, draws / active meshes, worst of eight directions; the row is 76 / 56): with home and both rows on, at most 49 / 29; all off, at most 44 / 24.
The two rows are 64,260 triangles together when both are near. The city's kit is 0.77 MB on a phone (was 0.62), asked for only near the street.

**New numbers, all [TUNE]:** `LIVE_REACH` 0.7 m, `NEXT_BY` 0.25 m (`cityHome.ts`), `SIT` (`sit.ts`), `SPOT` (`buildingSpot.ts`).
**Tests changed, and why:** `movement/look.test.ts` (the new standing clip is borrowed from outside the view's suites); this lane's own `street.test.ts` (two blocks instead of one).
New: `standing`, `live`, `account` tests, and "adding from the shelf" in `buildings.test.ts`.
**assumption:** "each real place in the app" was read as: the app's open rooms that had no door in the city. Names are plain kinds.
**Not checked:** a real phone; a pad in hand; the records' sound (the test page has the player but no song files playing); the editor at phone size.
**Not built:** the list of what earns a bigger home (story chapters and training weeks, never coins): there is still one plot size, so nothing is locked.

## 2026-12-28, night: the film, for the owner

Five sheets in `docs/handoff/homes-cities-film/`, stills taken from the real page at phone size (a test machine, not a phone):
1. `1-yard.jpg`: the plot, the front door, a shot in the air, the make.
2. `2-inside.jpg`: in the door, the trophy wall, the gym side, the whole room. The wall shows a **sample** record (two chapters, four garden runs).
3. `3-build.jpg`: an armchair held over the floor, a sofa that does not fit and says why, new walls and floor, the room after.
4. `4-street.jpg`: the street, the cafe, the barber, the gym.
5. `5-nexus.jpg`: the same buildings and a home on Nexus's stage (the stage alone, not the whole editor page).

**To try it:** the feel panel, group "City · homes": `homes.on`, `homes.build`, `homes.city`, `homes.nexus` to 1, then open the city again. (`next dev` cannot
show the city, see Traps; on this lane it was run with city-c2's rig, as `scripts/probes/homes-cities/play.mjs` says.)
**The question:** turn them on for everyone? They stay 0 until the owner says so.

**The film found a fault, fixed:** at the hoop, the card covered the ring on an upright phone. Standing still there now brings the camera behind your
shoulder, with the ring under the card; it lets go when you walk. New feel numbers, all [TUNE]: `HOOP_CAM` in `lib/homes/hoopShot.ts`.

**Test changed, and why:** `scripts/city-budget-tests.ts` looked for the exact words `reserve: cityPeopleReserve`. The street's people now count toward a phone's
six too, so that line has a second part. The check now asks for both parts. (It was red on `6277ec73`: the full scripts suite had not finished when that was pushed.)

**Cost with `homes.on` and `homes.city` at 1** (phone size, draws / active meshes, worst of eight directions; the row is 76 / 56):

| place | all 0 | home and street on |
|---|---|---|
| the street before the gate | 42 / 22 | 46 / 26 |
| the gate | 44 / 23 | 46 / 26 |
| the yard | 42 / 22 | 45 / 25 |
| the Stormside stop | 42 / 19 | 48 / 25 |
| the courts | 44 / 20 | 48 / 27 |
| the building street, three places | 44 / 24 | 49 / 29 |

**The copy on the account is built and off** (`homes.account` 0; its code is not even loaded). It waits for the owner's answer to the question in the plan,
section 12. A home travels as one ordinary Studio project (`home_v1`) through the "Save to account" routes that exist: no new table, route or server rule, so
sign-in, 13 and over, the server switch, the size caps, the data export and deletion hold as they are. The first copy waits for a tap; later changes follow
when you leave the build tool; if two homes differ, the player picks, and the one replaced on the device goes to the spare slot. **Seen by its design:** the home also
shows in the Studio's list of saved projects as "Your home", and counts as one of its 20. Run on the real page with the routes answered by the probe
(`scripts/probes/homes-cities/account.steps.mjs`) and in tests with the real route handlers over a table in memory; **not** against a real database.

## 2026-12-28, night (slice 8): the same buildings in Nexus

**What a creator notices with `homes.nexus` at 1** (it ships 0: the shelf is exactly today's; an older project reads and exports as before either way): a Buildings shelf with
the six city templates, three homes and "Your home" from this device. Place, turn and scale them like anything else; walls, frames and roof take a named colour.
Play mode swaps them into a running round. The publish check keeps a building's whole plot off the play.

**Tests changed, and why:** `doc.test.ts`: its "every kind of object" sample gets a building, because there is a new kind. `hubSkill.test.ts`: it walks the list the AI
and the Hub are given (`aiCatalog`), not the whole shelf, because buildings are left out of that list on purpose (the Hub pins its text). New: `buildings.test.ts`.
**Not checked:** the editor by hand with a mouse on `/studio` (its stage was run with five buildings and a home in it; see `nexus-entry.mjs`).

## 2026-12-28, late (slices 1 to 6): your home stands in Stormside, and round the corner a street you can go into. All behind switches at 0

**Sha:** see the branch's head. **CI:** read it on that sha; the local gate is in the numbers below.

**What a player notices with `homes.on` and `homes.build` at 1** (today, at 0, nothing at all):
- Opposite the partner's garden in Stormside stands your own cottage: tiled roof, lanterns by the door, a garden gate, a path, trees and flower beds.
- You walk in. It is warm: lamplight on the floor, a kitchen, a bed, a sofa in front of a trophy wall. The wall shows only what you really won
  (chapters, mastery tiers, garden ribbons), and says what to try next.
- Things do something: the home gym opens today's drill, the wardrobe the Closet, the music corner the music page, the garden the Sanctuary, the rack
  gives you your board. The hoop in the yard shoots: let go when the mark is in the middle.
- "Change your home": drag, tap, set down, with one thumb. 37 things, 24 named colours, walls of plaster, boards, brick or stone, windows, a bigger
  or smaller house in one tap (walls and roof follow), three finished homes to start from. A thing that does not fit says why. Every change can be undone,
  and a home you replace waits in a spare slot.

**With `homes.city` at 1:** round the corner from your gate stand a corner store, a barber, a cafe, a gym, a community center and four floors of
apartments, each made from a template of the same kind as your home. Picture signs, awnings, tables on the pavement. You can go into all six. Each has
a keeper, and regulars who come at their own hours (more in the evening, few at night), and opens a page that is open today.

**Switches:** `homes.city` 0, `homes.on` 0, `homes.build` 0, `homes.account` 0 (waits for the owner). Group "City · homes".

**Numbers** (phone size, test machine, the same camera places and eight directions; draws / active meshes, worst of each place; the city row is 76 / 56):

| place | homes.on 0 | homes.on 1 |
|---|---|---|
| the street before the gate | 42 / 22 | 45 / 24 |
| the gate | 44 / 23 | 46 / 26 |
| the yard | 42 / 22 | 45 / 25 |
| the Stormside stop | 42 / 19 | 45 / 23 |
| the courts | 44 / 20 | 47 / 24 |

The cottage is 17,700 triangles from the street on a phone and is drawn within 120 m. The kit is 0.8 MB on a phone (2.1 MB on a computer) and is asked for
only within 300 m of the plot; its one picture is 42 KB, one grey channel, about 1.4 MB in memory.

**Tests:** new `lib/homes/{homes,tool,city}.test.ts`: the document, the rules, the edits, three thousand random presses, the templates, the save, the kit
file, the plot in the city. No existing test was changed.

**Shared files touched, short and marked `lane/homes-cities`:** `CityMode.ts`, `VeniceHubMode.ts` (one hook: a place may take the input), `cityRooms.ts` (a room
may draw itself), `cityBlocks.ts`, `cityDoors.ts`, `cityArches.ts`, `cityUi.ts`, `cityReturn.ts`, `app/play/city/stage.tsx`, `knobs.ts`, `credits.ts`.

**assumption:** the plot is 32 by 28 m; you shoot from 2 to 7 m; the house is drawn to 120 m on a phone; a home may hold 300 parts and 160 things. All [TUNE].

**Not checked:** no real phone. A pad was not held in hand (its buttons are read by the same tool the tests play). Night (`city.lifeTime` is 0).

**Names:** the six buildings carry plain kinds ("Barber", "Cafe"), not proper names: the spec's list has none for them, and names are the owner's.

**Question for the owner:** may a home be kept on the account? The exact words, and a draft sentence, are in `docs/HOMES-CITIES-PLAN.md` section 12.

**Traps:** `next dev` cannot show the city (strict mode mounts the stage twice and the first one's cleanup takes the graphics away): use city-c2's rig, as
`scripts/probes/homes-cities/play.mjs` says at its top. After `build_kit.py`, run `thumbs.mjs`. `PARTS` holds floors too: filter by `group` before you look at edges.

**Next:** the second storey, then more streets from the same templates.

---
# The first hand-off (survey and plan)

## Job
The owner's words: `docs/OWNER-DECISIONS.md`, "owner 2026-12-28 (chat)". Three parts: your home (plot, template or piece by piece, furniture
that does things); the city's enterable buildings from templates; one build tool for phone and pad, with the same templates in Nexus.
Rules from the coordinator: `travel` owns moving across the world; `world-change` owns how the world answers to magic; this lane owns plots,
homes, buildings, furniture, the build tool and enterable buildings. Shared files get short marked edits. A home and anything a player placed is
never damaged by magic. Roads, strips, ramps and docks are templates travel can use. One place-and-save format for all three.
Never name the benchmark titles anywhere. Questions to the owner: three at most, each with a recommendation.

## Findings, with numbers
| Finding | Number | Source |
|---|---|---|
| City phone row has no room at its worst place | 76 draws / 56 meshes measured, budget the same | `lib/babylon/config/mobileBudget.json` |
| Stormside has room | 45 / 24 upright, 45 / 27 sideways | OWNER-DECISIONS, FEEL-PANEL "city-finish" (test machine, not a real phone) |
| Free lots with no walk-up ring | Stormside pieces (7,11), (7,12), (8,12) and others | the probe below |
| A finished room costs little | 362 to 502 triangles of 6,000 | the probe below |
| `sts.home` "Your Place" is named and not built | dark arch at (336, 195) | the probe below |
| A home can be saved to the account without a new table | `StudioProjectSave`, ages 13+, 1 MiB | `cloudSave.ts`; behind `STUDIO_CLOUD_SAVE_ENABLED` |
| No friends list found; visits = party | `city.presence` 0 | `cityPresence.ts` |
| No furniture or house models in the repo | 0 | git file list of `public/models` |

## Done, half done, next
- Done: the survey, the plan, the owner's words, one probe.
- Next: (1) finish section 12 and agree the seams with `lane/travel` and `lane/world-change` (read their plans once pushed); (2) slice 1,
  `lib/homes/`, headless; (3) slice 2, the starter house standing in Stormside behind `homes.on` 0.

## Files touched
`docs/OWNER-DECISIONS.md` (one section appended, for all three lanes), `docs/HOMES-CITIES-PLAN.md`, this file,
`scripts/probes/homes-cities/stormside-lots.ts`.

## Run the probe
In `FEL-full-app`: `npx tsx scripts/probes/homes-cities/stormside-lots.ts` (seconds, no browser).

## Traps
- `lib/nav/modules.test.ts` fails a module in `lib/` that nothing imports. Slice 1 needs a real user: the smallest is Nexus's `doc.ts`
  reading `builds?` through the new sanitiser. Otherwise a named, dated line in `NOT_IMPORTED`, as `lib/sanctuary/exhibition.ts` has.
- Dark arches vanish when their place is built: `sts.home` needs a real door or its arch stays.
- Everything solid is a box along the axes: quarter turns only.
- `mountRooms` hides the city and puts the room at (1152, 600); the saved position is the door's way back, never the room.
- Room doors are joined in `lib/babylon/modes/CityMode.ts` near line 260; door cards in `app/play/city/stage.tsx` near line 357.
- The far city mesh is near its triangle cap (sports and edges have their own near meshes for that reason).
- `lane/quality-waves-3-7` changes `roomView.ts` and adds the dressing kits: merge finish-release before editing those files.

## Not checked
(As of the survey.) Nothing had been run in a browser then.

## Open for the owner
The three questions in plan section 11.
