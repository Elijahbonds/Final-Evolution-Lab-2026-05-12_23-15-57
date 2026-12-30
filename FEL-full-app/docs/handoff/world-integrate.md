# Hand-off: world-integrate

Branch `lane/world-integrate`, from `lane/join-17` at `89e0d2d5a`. One new switch, `world.one`, ships **0**; no other default moved. What it does:
`docs/WORLD-ONE.md`.

## 2026-12-30, later: your home and the shut doors too; all fifteen against none, stop by stop

**What else was drawn for nothing.** Within 14 m of any door the whole furnished room stood behind its shut door and walls (six draws, 8,000 triangles and more): it rests now until the door
moves (`walkIn.ts`). The home, its yard and the shell you walk into are drawn by what faces you and what is in the picture, the yard in patches of 8 m, with lighter looks from 26 and 55 m (`view.ts` `look`); the
yard at your door 13,606 triangles before, 4,774 now. Soft shade rests past 45 m. The home card's state is written out once a frame, not twice. At your door and at the store's **not one pixel differs** from before.

Phone size, all fifteen on against all off, whole frame, one browser taking turns (`ab.mjs`; the same page against itself 0 to 1 %). "Before" is the coordinator's reading on `lane/world-on` (processor time), so its scale is not quite this one's:

| Stop | Before | Now, every run | Middle |
|---|---|---|---|
| Commons | +0.5 % | +0.8, +0.8 | **0.8 %** |
| Crossroads | +4 % (0 to 8) | -1.2, +0.2 | **0 %** |
| The street, outside the store | +16 % (9 to 23) | +3.0, +3.0, +3.3, +5.2 | **3 %** |
| Stormside's stop | +10 % (4 to 17) | +4.2, +4.9, +5.2, +5.3, +5.4, +6.3, +6.5, +7.3 | **5.3 to 5.4 %** |
| Your home's gate | +12 % (9 to 16) | +5.1, +5.2, +5.8, +5.9, +6.1, +6.3 | **5.8 to 5.9 %** |

**So two stops are still a little over the 5 % promised: Stormside's and your gate,** by about half a per cent and one. Neither is one thing any more: 7 or 8 draws and some 15,000 triangles of what is
really in view there, `homes.on` and `homes.city` together. If it must be under 5 % before a real phone is looked at, the one to wait is `homes.city`: without it the gate and the stop are `homes.on` alone, 4 % before this. The game's own code
is 0.3 to 0.5 ms a frame more at these three places (8 to 16 % of its 3.5 ms), nearly all of it the engine's cost of a draw. A computer without a graphics card throughout; **no phone yet.**

A new player's route (`ROUTE=new`), after all of it: rooms are there as their door opens, a bush built and kept, never stuck, one page.
**The switches:** they are on in `lane/world-on` (`f3a1fd4bd`), where the owner's yes is carried out. The commit that also turned them on here is undone, so that this branch brings the mend alone; its defaults are 0.

## 2026-12-30: the street of shops costs a phone a third of what it did (`homes.city`)

**What it was.** Not the people, the rooms or the lights: one mesh. The near block's outside was one draw of 40,918 triangles, whole, from up to 115 m off.
**What is done**, in `lib/homes/`: `sides.ts` gives a row of buildings only the triangles that face the eye (exact, asked again when the eye has moved 3 m) and, on a phone, only the
buildings in its narrow picture; `lighter.ts` makes a lighter copy of each kit piece once, used past 26 m, and a coarser one past 55 m (55 and 110 on a computer). The dressed plain blocks are one mesh now,
not one a city piece. The soft shade on the pavement rests past 45 m. The buildings are prepared one a frame on your way there; until a block stands, its plain boxes do.

| Phone size, `homes.city` on against off, one browser taking turns | Before | After |
|---|---|---|
| Stormside's stop | +12 and +15 % | **+3.1, +4.3, +4.5, +4.8 %** |
| In the street, outside the store | not measured | +3.9 and +5.2 % |
| Walking up to it (352, 292) | not measured | +2.4 % |
| Triangles of the near block from the stop | 40,918 | 7,500 to 9,700 |
| Draws more than without the street, at the stop | 8 | 4 |

A computer without a graphics card, as before: **a real phone is still to be looked at.** `homes.on` is its own 4 % at the gate and could have the same (its house is 13,600 triangles).
**Looks** (`world-integrate-film/street-before-after.jpg`, before on the left): 10 m, not one pixel different; 35 m, 0.3 % of them, in the window trim; 75 m, the bars in the windows are gone.
`[TUNE]` the distances and how light: `STREET_PAST_M`, `STREET_LIGHTER`, `STREET_SHADE_M` in `cityStreetView.ts`.

## 2026-12-30: the fifteen picks ship 1 on this branch (the owner, in this chat: "Yes, switch it on")

homes.on, .build, .city, .doors, .doorsFolk, .cornerDoor, .upstairs, .unlocks, .coast, .night; travel.whistle, travel.poses, travel.coastStrip; world.seams; world.restore. In the modules, the panel
and FEEL-PANEL.md; held by `lib/adventure/world/picksOn.test.ts`. Still 0: `world.one` and everything the owner was not asked. `assumption:` "it" is the fifteen, `homes.city` among them,
although it costs about 15 % of a frame by its street on a computer without a graphics card: **look at it on a real phone before a release.** One commit, so it is undone by one revert.
**Seventeen older tests pin the old shipped 0** (homes 8, city 2, coast 1, travel 2, world 3, own height 1) and fail until they say 1; nothing else fails (241 script suites and 39,774 unit tests pass).

## 2026-12-29, third pass: ready for the fifteen picks (nothing switched on here; every default is 0)

For the coordinator, who makes the switch-on elsewhere. All of this was measured with the fifteen on **for the running page only** and `world.one` 0.

**Without this pass the picks would have taken something away.** The Coast you fly to replaces the Coast's own page, and until now its magic, your home there, the memory
budget and the smooth crossing asked for `world.one`. With the fifteen alone a player would have had no spells on the Coast, no home and no way to light a grey hollow. They
follow `world.seams` (and `world.change`, `homes.coast`, `world.restore`) now. Only the sparring ring still asks for `world.one`.

**A new player's evening** (`ROUTE=new node scripts/probes/world-integrate/drive.mjs ...`), phone and computer: up the path, a bush planted and kept, in and out of the house, down the
street, into a shop and out, by the map to the beach, off the ground, the partner whistled for, over the sea in the air, a grey hollow lit and saved, home by boat. One
page load, the same engine and body at the end, never stuck, no error but the test server's missing game API. Films: `world-integrate-film/new-player-phone.mp4`,
`new-player-desk.mp4` (drawn frame by frame, played at the game's own pace).

**Phone rows, eight ways round at every city stop, at home and along the street** (`rows.mjs`): city at most 64 draws and 41 meshes (row 76 and 56); the Coast at most 124 and 73 (row 164 and 81). None is
over, none was raised. Textures: 141 MB at most with everything standing (230). The city itself holds about 6 MB more with the homes near, by a count that takes
every map as uncompressed; `homes-cities.md` gives the kit's one picture as 1.4 MB. **The city's texture row (88) has no room, and this computer cannot count compressed maps as a phone does: check it on a phone.**

**Speed, on against off** (`ab.mjs`: both pages in one browser, taking turns; the same page against itself differs by 0 to 1 %):

| Place, phone size | Whole frame | The game's own code |
|---|---|---|
| Commons, Venice, Crossroads | 0 to +1 % | 0 to +5 % |
| At your gate | +8 % | +8 % |
| Stormside's stop | **+16 %** | +12 % (0.5 ms) |

Opening the city: no difference beyond the order the two were opened in. At Stormside, one group at a time: `homes.city` **+15 %** (8 draws more), `homes.on` +4 % (3 draws more), the doors +1 %, seams,
strip, whistle, poses and colour 0 %. **So the one switch over the 5 % bar is `homes.city`,** in sight of its own street only. This computer has no graphics card and pays for
every triangle in its processor, so a phone may well pay less: my advice is `homes.city` waits for one look on a real phone; the other fourteen hold.

**Long frames on the crossing, the fifteen on:** at most 0.30 s on the phone size (one frame), the rest 0.21 s or less; 0.33 s on the computer size, as the light spell first bursts. A townsperson's parts are now compiled one a frame while
they wait. **Seen, not fixed, there before any of this:** the map's jump to Venice takes one frame of 1.0 to 1.4 s the first time (the park's palms and crowd drawn for the first time).
**Seen, not fixed, `homes.city`:** running out of the store toward the lens, the camera is behind the shop's front wall and window for about a second (film, about 0:24). The street's own code; for its lane.

## 2026-12-29, second pass: crossing without a hitch (`world.one`, still 0; no new switch)

**What was wrong.** On the test drive single pictures took 0.5 to 0.9 s, setting off for the Coast, stepping ashore and sailing home, while the game's own
code took 9 to 28 ms of them. The graphics driver finishes a shader's work the first time something is drawn with it, and a new place brought a dozen at once.
**What is done.** What is about to be seen is drawn once beforehand, one new look a frame, clipped to one pixel (`lib/babylon/core/firstDraw.ts`): the Coast and
the garden before you may come, what you never saw of the city before you sail home, the market and each townsperson as they land. A townsperson waits
under their spot until they are one body, then stands up whole (`lib/adventure/coast/comeUp.ts`).
**Measured, the same drive, phone profile, a computer without a graphics card:** pictures over 0.2 s after the start: 17 to 19 before, 5 now; the longest 0.92 to 1.06 s
before, 0.31 s now; sailing home 0.78 to 0.87 s before, 0.26 s now. Draws and textures at most 119 and 141 MB, unchanged budgets.
The drive's own clock was at fault for some of them (it stood still inside a frame, so "stop after 4 ms" loops never stopped); with that alone put right there were still
nine up to the end of the beach, the longest 0.82 s. What is left is shaders being compiled, which this browser cannot do in the background and most phones can. **Still no real phone.**
**Also:** in the plane on the Coast the spell buttons are put away and no spell is cast.
`assumption:` a townsperson may take a second or two longer to appear; the city keeps you off its shore for at most 4 s while its unseen parts are drawn (not seen to matter).

## 2026-12-29: the parts act as one world (`world.one`, 0)

**Connects now, in one scene with one player and no page load:** the city and Venice's park, your home and the street, the Coast with its magic, your home
there and a sparring ring, the plane between Skyfield and the Coast's strip (`travel.coastStrip`, merged from `lane/travel` at `9d82a5191`), the Sanctuary's island. Your spells, health and board carry over; the Coast's spells are lent and handed back.

**The test drive, real pages, phone profile, on a computer without a graphics card:** 69 s of play, 4,115 frames: street, in at the door, out, Coast, stone,
flowers, the stone gone again, through the town, a fight won, city. 1 page load, the same engine, host and body at the end, never stuck.
Textures at most 141 MB (the shared phone ceiling is 230, the hard limit 256). The city alone, seams on and `world.one` off, reads 109 MB by the same count, so
the homes and soft marks add about 5. Draws on the Coast at most 137 (its row is 164). Page memory 293 MB at the start, 259 at the end. Frame times here say
only that no part of the run is slower than another (13 to 16 a second everywhere); single long frames: 0.6 s setting off for the Coast,
1.1 s stepping ashore, 0.9 s sailing home. **A real phone has not been measured.** The page's only errors were the drive's own server having no game API.

**The plane, the same way** (`seams/flight.mjs … strip` with `world.one` 1): Skyfield, over the sea, down on the Coast's strip, out, in again and home: one page, never black,
textures at most 144 MB, 92 draws. A computer-size drive reads the same: 1 page load, 141 MB, 148 draws on the Coast.

**Wall-run and grapple:** hooks only (`lib/adventure/traverse/traversePlugs.ts`), nothing taken from another branch, no switch rows yet.

**To judge, all reversible:** `assumption:` the ring's place (150, -25), its three creatures and that losing costs nothing; the phone ceiling of 230 MB and the
180 s after which an empty place is let go.

**Not joined:** the story's scene (owner question in `docs/handoff/travel.md`).
The long frames and the spell buttons over the plane: see the second pass above.
