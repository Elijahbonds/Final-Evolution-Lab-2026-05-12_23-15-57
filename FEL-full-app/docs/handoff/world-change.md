# Hand-off: world-change

## The switches, for the owner's review one at a time (the owner, 2026-12-29: every one stays off for now)

| Switch | Now | What a player sees with it on | Needs |
|---|---|---|---|
| `world.restore` | 0 | Three places on the Coast have gone grey, and a light spell brings their colour back for good | `world.change` (on) |
| `world.changeReact` | 0 | Light wakes five old lamps on Palm Key that give energy; water puts out fire; a dark patch hides you from foes in the story | the lamps need `world.change` (on) |
| `world.changeStory` | 0 | Between chapters, your own spells raise stone and leave marks in World 1, and foes walk round the stone | `fx.magicOne` (on) |
| `world.changeSoft` | 0 | Spells leave flowers, frost, puddles or chalk on the street in Venice and Lanternside for a short while | `world.showMoves` (0); 2 = phones too |
| `world.changeShared` | 0 | Everyone in your party sees and stands on the same changed ground | a party server started with `NETD_GROUND_ON=1` |

Already on since the owner's approval of 2026-12-28, and not changed: `world.change` (spells and slams shape the Coast's ground) and `world.breaks` (rocks,
palms, bushes and crates break and burn).

## 2026-12-29, night: what the plan promised and the code did not yet do (`world.changeReact`, 0 = off)

The table named results that did nothing: "wakes", "swept", "dim: foes lose sight of you", water on fire. Built, behind one switch:
- **Five old lamps on Palm Key** (slice 4's dark machines). They stand dark; light wakes one, and so does lightning, also through a puddle that touches it.
  25 energy at once, and 8 a second to whoever stands within 5 m. Lit until you leave and come back. Nothing locked, nothing saved. One draw, 240
  triangles; the worst place in sight of them is 73 of 75 draws and 42,042 of 42,900 triangles.
- **Changes act on each other:** water puts out scorch and saves a burning bush, fire dries a puddle, wind sweeps loose marks, lightning runs through puddles
  that touch. Only flat marks come and go, never a hole, stone or ice. In a party it goes for everyone.
- **The dark hides you, in the story:** a foe 5 m off or more neither comes, strikes nor throws while you stand in the dark patch (12 s).
- `assumption:` that the lamps are there, where, and what they give. The Coast lends ice, earth, fire and light only, so water, wind, lightning and shadow
  are for players whose own spells reach a place (the story, and the city with `world.changeSoft`).

Also run now: two real pages of one party in the city (the same ground, no difference).
**This lane has nothing left to build that does not wait for the owner.** The switch-ons, `world.showMoves` and the party server are theirs.

## 2026-12-29, later: the gaps closed (every switch still OFF)

- **Your partner goes round stone** (`world.changeStory`). Before, it waited behind a wall (8 s run); now it is beside you within 5 s. It never breaks a
  stone: shut out on all sides, it waits until one goes. With no stone up its walk is the same, tick for tick. New: `AdventureWorld.roundStone` (optional).
- **A cone and a ring blast stop at stone too**, as swings and bolts do.
- **Soft marks seen in a browser.** The first pictures found a fault: on a city street the marks lay under the paving and only flowers showed. They now lie
  6.2 cm over the ground (2.6 before; the story keeps 2.6), over every street layer; a test reads those heights from the city's own source.
- **Two real pages of one party on the Coast**, through this tree's own party server on this machine: each sees the other's wall and flowers; over 1,517
  points the ground differs by 3 mm at most. The same server without `NETD_GROUND_ON`: each plays alone, no error. Nothing was deployed.
- netd's own socket tests ran here with the repo's stand-in for its missing package: 15 of 15 (13 before, 2 new in `ground.socket.test.ts`). With
  `NETD_GROUND_ON=1` three of the old ones ask for the exact feature list and refuse the extra name: whoever starts netd that way keeps that in mind.
- `scripts/probes/hoops-online/ws-shim.mjs` (probe only) had fallen behind netd, whose `/healthz` reads the open sockets: added, and it can now act as a client too.

Still not checked: a real phone, and a party over the internet.
Run it: `npx tsx scripts/probes/world-change/party.mts <new folder> --job=soft|coast|city|off|lamps`.

## 2026-12-29: the last three phases are built, all three OFF

| Switch | 1 gives the player | What it waits for |
|---|---|---|
| `world.changeStory` 0 | between chapters, their own spells change World 1's field and last arena | the owner's look; a hand on a pad in a real fight |
| `world.changeSoft` 0 | flowers, frost, puddles and chalk in Venice and Lanternside, for seconds | `world.showMoves` (0, lane/open-fire): magic is not cast there without it. On a phone (value 2): a row with a free draw |
| `world.changeShared` 0 | the party stands on the same changed ground on the Coast (and in the city) | a party server built from this branch and started with `NETD_GROUND_ON=1`: the owner's to do. Nothing was deployed |

**The story.** Earth raises a wall, a ramp when running, a pillar in the air, for 20 s; the other spells leave their mark. Only on the two wide floors, never
while a chapter runs (a chapter starts on clean ground), never on a spawn, a gate, a challenge's circle or a cover. No craters: the arena is the old court.
HEAVY stays the heavy strike. Nothing lent, nothing saved.

**Foes and stone, on the real host**
| | before (nothing bent) | now |
|---|---|---|
| a foe with a wall between you | held at it for good (12 s run) | in reach within 5 s (swarm, skitter, brute) |
| shut in by four walls | would be safe | the stone cracks after 2 s of pressing; at you within 8 s |
| on a pillar | out of reach | they bring it down |
| 80 s of scripted fights | took 220, gave 1,460 | hiding behind walls: took 180, gave 1,260 |

No swing goes through a wall, theirs or yours, and what a foe throws breaks on it.

**The shared ground.** Three pages on netd's own party rules (loopback, no socket): the same ground to 2 mm within a quarter of a second, whatever each
page's clock; when there are too many changes every page drops the same ones; a late friend is told what is there. Party only, blocks kept, nothing
recorded, every change checked again on arrival. What you break and the colour you bring back stay your own.

**Files of other lanes touched (small, and answering as before with the switches at 0):** `contracts.ts` and `hostWorld.ts` (`walled`, `indoors`, both optional),
`monsters/brain.ts` and `combat/index.ts` (three lines: no swing through stone), `storyMap.ts`, `showMoves.ts`, `cityRooms.ts`, `AdventureMode.ts`,
`party/social/client.ts` (one frame name), `server/netd/src/{party,partyRules,partyServer}.ts` and two new files there.

**Not done or not checked**
- (The partner, the wide spells, the soft marks' pictures and two pages of one party: done later the same day, above.)
- Seen in a browser: the story, phone size and computer size, on a machine without a graphics card. Nothing timed on a real phone.
- (netd's own suite: run later the same day, above.)
- `assumption:` the numbers in `OPEN`, `WAY`, `AT_FOE` and `STREET`, and the marks' colours, are first cuts nobody has played.

Film: `npx tsx scripts/probes/world-change/story-film.mts <new folder> --size=phone|desk`.

## 2026-12-29: `world.restore` is finished behind its switch, and OFF (ready to merge)

The owner decides the player switch-ons in one review (asked for on 2026-12-29). To switch it on: `WORLD_RESTORE` in `zoneGrey.ts`, `def` in its knob row
and the FEEL-PANEL line, 0 > 1. Nothing else depends on it, and no budget number changes.

**What a player gets, switched on.** Three places on the Coast have lost their colour: the southern dunes, Reef Rock and Gull Key. The land, the palms
and the rocks are grey, and no brush grows. The first time you walk in, a note says "The colour is gone here. Try Bloom." One light spell and the colour
runs out from where it lands over three seconds; palms and rocks take their colour as it passes, bushes spring up, flowers open. "Colour is back: 1 of 3."
It stays for good. Films: sheets 6 (computer) and 7 (phone).

**New since the first version**
- Palms and rocks go grey too (before, only the land did). No draw added.
- A bush the grey has taken cannot burn or stop a spell.
- The note that says what helps.
- The painting: only the grey is worked out again, not the land's own colours. In a test run without a graphics card, 95 of 100 frames under 2 ms and the
  worst 9 ms. Not timed on a phone.

**Repairs that players get now, because `world.change` is on (all of them picture or aim, no land moved)**
| Fault | before | now |
|---|---|---|
| A spell thrown from a hilltop flew off level and did nothing | Reef Rock: always | meets the ground up or down hill |
| Where two near 64 m pieces meet, the ground was drawn below the feet | up to 1.11 m (Reef Rock) | the true ground; no crack (tested on a walk there and back) |
| Flowers or scorch changed the shape of a steep hill | up to 1.5 m | a mark is colour only |

**Tested:** `zoneRestore.test.ts` mounts it as the game does: a light spell in each hollow, every ground colour back to the last vertex, the save told once,
still there after a reload, and with the switch off nothing is painted. The random players are now sixty, a third of them with grey land about: none shut in.

**Not mine, for whoever owns it**
- Reef Rock's top has creases up to 1.5 m deep that the 2 m picture smooths over, so feet sink to the waist near the summit (2.5% of the island; Gull Key
  0.5 m). `coastGround.test.ts` records the pinch as "a finding, not a fix". Fading the shore's wobble out inland cures it (1.51 > 0.26 m) but makes the
  `palmkey-reefrock` walking line step 0.51 m at (-119, 67), over its 0.45: the line's points would need to move with it. I tried it and took it back.
- On an upright phone the hint "JUMP twice to fly" lies over the Quests button.

## Switched on: `world.change` 0 > 1 and `world.breaks` 0 > 1 (owner's approval, 2026-12-28)

`world.restore` stays 0: it was not in the approval. GitHub was green on `52cb5634a`, the last code before this. With both on, the full suites ran
here: 37,946 unit tests and 237 suites passed; the two that failed (`ciSuiteRunner`, `nexus-hub-request`) failed only because that run sat in a
copy with borrowed packages, and pass in the real folder. The budget's `PLACE_DRAWS` went down, 87 > 75. To go back: the two constants and rows to 0,
and `PLACE_DRAWS` to 87.

## 2026-12-28, 21:30Z: made ready to switch on (the owner approved the film; `lane/decisions-1228`)

The approval covers `world.change` and `world.breaks`. `world.restore` is not in it and stays 0.

**The bars, measured**
| Bar | before | now, switches on |
|---|---|---|
| Place draws in the worst place (limit 87) | 87, full | 72 with every change at its limit at once |
| Triangles there (limit 42,900) | 41,388 | 42,844 with every change at its limit at once |
| Phone, scripted walk through town and beach, most draws / meshes (row 164 / 81) | 105 / 54 | 105 / 55 |
| Trapped: 30 restless players, 40 s each, casting and slamming at random | | none; the old ice fault, put back, fails the test |

**How the room was made:** the far ground is one mesh in place of one a piece (tested triangle for triangle), and a piece more than one away
shows the far ground. Both only with `world.change` on. Limits, from > to: craters 6 > 4, stones 6 > 4, ice 10 > 8, marks 24 > 16; patch
squares 0.4 > 0.5 m, still under 5 cm because each little square is split the better way.
**New on film (sheet 5, phone):** a burning bush has flames that sway (no blinking), shrivels, and passes the fire on. One draw while it burns.
Fire passes on within 7 m (was 5: Palm Key's bushes stand 6.3 m apart, so it never did there).

**For the magic-fx session, the hooks:** casts and bolts are the magic system's own (`spell:cast`, `magic.bolts`); `zoneChangeOn.ts` draws the
bolts only when no `adv_bolt_none` mesh is there, so mount yours first and mine steps aside. What happened to the ground comes as
`ChangeEvent { kind, src, x, y, z, r, ops, stamp }` from `ChangeCaster`'s `onEvent`: hang landings and dust there, in place of my `burst` calls.

## 2026-12-28, night: light brings grey land back to colour (switch `world.restore`, 0 = off; needs `world.change`)

**What a player notices.** Three places on the Coast have lost their colour: the dunes in the south, Reef Rock and Gull Key. No brush grows
there. Touch one with light and the colour runs out from that spot over three seconds, bushes spring up, flowers open as it reaches them,
and a note says how many are back. It stays for good. Film: sheet 6.

**Where it is kept:** one number in the Adventure save, flag `coast.colour` (a bit a place), the way the sea glass is. No table, no save version.
**Cost:** no draw at all; for three seconds the land under it is painted again about sixteen times a second (its cost on a phone is not measured).
**assumption:** that the Coast has grey places, and where. The owner's list of drained places never named the Coast.

**Also checked now:** a ridden mount swims up on to an ice path and off its far end, and crosses the deepest crater (`zoneRide.test.ts`); all
of it on a phone, upright and sideways (sheet 4). Sideways there is no room for the energy bar yet.

**Next, in order:** (1) burning brush on film; (2) soft marks in the city and Venice, inside a draw that exists (`world.changeSoft`), once
`lane/magic-fx`'s shared draws land; (3) the party sees the same ground (`world.changeShared`); (4) when `lane/open-fire` and
`lane/fight-moves` land: drop `stepBolts` for their bolt rule, and give the slam and the casts their body clips.
**Recommended to drop:** saving craters while you are away. They last three minutes; the one change worth keeping, the colour, is kept.

**Order to try the switches in:** `world.change`, then `world.breaks`, then `world.restore`. All three on is the whole of it.

## 2026-12-28, later: things break, burn and grow back (switch `world.breaks`, 0 = off; needs `world.change`)

**What a player notices.** A slam shatters rocks and crates; fire or a slam fells a palm, away from you; fire burns a bush, passes to the
next one close by, and it grows back after five minutes. Crates (three piles on the beach, one on Palm Key) give back 25 energy. An old
ring of stones with a roof stands on Palm Key: you cannot walk or hop in, one slam brings it down, and inside flowers open and your
energy is full. Wood and stone stay broken until you leave and come back. Film: sheet 5.

**Cost with the switch on:** two more draws (crates, ring). The props keep their own draws; broken ones are the same models, small or tipped.
**New numbers, first cuts:** bush gone 300 s, burning 1.6 s, passes on within 5 m; a palm falls in 0.9 s; a slam reaches 2.6 m, a bolt 0.7 m.
**Found on the way:** a hop at any wall lands you on top of it (the fault `lane/travel` measured), so the ring has a roof; tall walls left
the camera no room, so all of it comes down at once. The camera's clear view now knows the ring, the crates and raised walls.
**Not checked:** burning bushes on film (tested headless only).

## 2026-12-28, evening: the Coast answers to magic (switch `world.change`, 0 = off)

**What a player notices with the switch on.** On the Coast you have four spells and a slam. Freeze: a path of ice runs out from your feet over
the sea, and freezing on carries you from the end of the dock to Palm Key. Raise: stone comes up, a wall when you stand, a ramp when you
run (jump off it), a pillar under you when you are in the air. Burn: scorched ground, a crater when thrown from a jump, and it melts ice.
Bloom: flowers. Slam: a hop, straight down, and a crater you run through. It all mends by itself. Films: `docs/handoff/world-change-film/`

**How.** Phone: five buttons on the right, one tap each, energy under them. Keyboard: 5 to 8 cast, I slams (F casts the lit one). Pad: d-pad
picks, R2 casts, Y slams.

| Measured | before | now |
|---|---|---|
| Drawn crater against the ground under the feet, worst gap | 29 cm (2 m mesh) | 4.4 cm |
| Draws added at most / with nothing changed | | 4 / 0 |
| Triangles added at most (six craters, all marks, all ice, all stone) | | under 16,000; 2,000 in the films |
| Dock to Palm Key on ice (real host) | not possible | 5 casts, 65 of 100 energy, never turned back |

CI: `5656948f2` (the first piece of this) is green on GitHub: type-check, lint, unit tests, suites and build. Later heads: read the check.

**Switches.** `world.change` 0 (new). At 0 nothing is built and the fight presses are thrown away as before.
**Tuned, all first cuts:** crater 2.2 to 3.1 m wide by 0.4 to 0.66 m deep by the height of the fall; slam speed 27 m/s; path 11 x 4.4 m; ice at
+0.05 m (was -0.08, so feet and picture agree); rim 1.5 (was 1.35); six craters at once (was eight). No shipped number changed.
**Tests:** new `coastChange`, `patch`, `view`; the two STAGED lines in `lib/nav/modules.test.ts` are gone. None relaxed.
**The film found, and tests now hold:** a sill of new ice shut a player in on the last path's edge; a cast straight off the dock was refused
because of the moored boat; a cast at a run, early, threw a bolt in place of the next length.

**The bolt repair, for lane/open-fire or lane/fight-moves** (until then `cast.ts` does it from outside, for your own party only, and
`stepBolts` goes when this lands):
1. `magic/index.ts` `land`, case `'bolt'`, no target: `dy` = `-min(0.6, (from.y - ground) / 8)` on the ground, `-1.1` in the air, in place of `0`.
2. `combat/projectiles.ts` `step`, after the shot moves: when `p.y <= top(p.x, p.z)` or `!ctx.world.clear(previous, now)`, end it and emit
   `bolt:land { ownerId, element, x, y, z }`. `top` must NOT be `world.groundY`: the Coast answers deep water with a 2 m wall there. Ask
   the place for its surface and take the higher of that and the sea.

**Not checked.** A real phone; frame time in a browser (the machine has no graphics card); two pages
of one party; `lane/open-fire` merged with this (it edits the same lines of `CoastZoneMode.ts`; our view of the bolts steps aside when theirs
is there); the body has no cast or slam clip until `lane/fight-moves` lands.

**Next:** see the newest entry above.

---
Older notes, 19:25Z the same day:


Branch `lane/world-change`, cut from `lane/finish-release` at `40b994c0b` (finish-release has moved since, to `55284e756`: merge it first).
Subject: magical attacks that change the environment. The plan is `docs/WORLD-CHANGE-PLAN.md`; its OPEN marks are the unfinished parts.
The stage-one brief: plan, survey, first headless slice. Nothing a player can notice yet: nothing is wired in, no knob exists.

## Findings
- Magic does nothing on the Coast, in Venice or the city until `lane/open-fire`'s `world.showMoves` is there and on.
- A bolt never lands: it flies level for 20 m, through hills.
- The Coast's 2 m ground mesh would show a crater up to 29 cm away from where the feet are; at 0.5 m 9 cm, at 0.25 m 3 cm.
- City 76 of 76 draws, Venice 67 of 67: no room for one more. The Coast's own `PLACE_DRAWS` 87 is full too, its budget row has 28 left.
- Ice that goes from under a player would trap them: the water's edge rule puts them back where they last stood. The state holds such ice.
- The sim's step limit is per tick, so any sloped side can be crept up: stone has upright sides.
- Foes chase straight; a wall would hold them. Not measured yet.

| Walking (real movement host), stick at | metres made in 10 s, flat | across a 0.63 m crater |
|---|---|---|
| 0.2 | 9.1 | 8.7 |
| 0.3 | 20.3 | 18.8 |
| 0.6 | 53.4 | 51.9 |
| 1 | 108.2 | 106.7 |

## Done
- `lib/adventure/change/table.ts`, `state.ts`, `change.test.ts` (slice 1a).
- `lib/nav/modules.test.ts`: two STAGED lines, because nothing imports the two files yet. **Slice 1b deletes them.**

## Next, in order
1. Merge finish-release; read CI on this branch.
2. Finish the plan's OPEN parts; settle the seams (section 7) with `lane/travel` and `lane/homes-cities`: their plans were not there yet.
3. Slice 1b. In `zoneLayout.ts`: a `setGroundChange(field | null)` hook read by `surfaceY` only, never by `terrainY`; decks win over ice. In
   `zoneWorld.ts`: `clear` asks the field. In `zoneCreatures.ts` `creatureCanStand`: not on stone. Write `cast.ts` (section 4) and
   the Coast's materials: water below -0.05 m, rock on Reef Rock's top, sand to 1.9 m, then ground; props within 1.2 m are wood, plants or rock.
4. Slice 2, the drawing, then a film once open-fire has landed.

## Traps
- Measure craters on ground at 1 m or higher. At sea level the bowl is cut at `BOWL_FLOOR_Y` (-0.35 m); the first numbers here were wrong for
  that reason and were taken again.
- A riding mount swims 0.5 m down and steps 0.45: ice lies at -0.08 for that reason. Not run yet.
- `lane/open-fire` and `lane/land-waves` both edit `CoastZoneMode.ts`; land-waves also edits `magic/index.ts` and `story/view.ts`.
- `lane/magic-fx` draws short marks where bolts land (`magicFx/elements.ts` `mark`): agree who draws scorch before slice 2.
- Test probes that only print were thrown away; the numbers above came from one that ran the host for 40 s a row and compared grids.

## Rules given
Reversible steps only; push only this branch; no PR, main, deploy, dependency, schema, money or policy text. Knobs start at 0. Budgets
are never raised. No other commercial game named anywhere. Homes and placed things are never touched; no gore; no terror scenes in the city.

## Open questions
Three for the owner, with recommendations, in the plan's section 9.
