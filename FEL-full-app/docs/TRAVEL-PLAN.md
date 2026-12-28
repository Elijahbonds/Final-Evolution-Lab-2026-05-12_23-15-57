# Travel: one flowing motion across the open world (lane/travel)

State on 2026-12-28, evening: **the four faults, slices 1 to 5 are built** (`travel.flow`, `travel.plane`, `travel.whistle`, all 0; `docs/handoff/travel.md`). One contextual button took the
place of the wheel, so slice 2 needed no `travel.wheel`. Below is the survey as it was written before. Parts marked
(unfinished) are for the next session. "Measured" means `scripts/probes/travel/handover-faults.ts` printed it on the shipped
movement at `40b994c0b`; "read" means read in the code and not run.

The wish: from the open world a player can run, climb, leap, skateboard, ride what the city has, fly alone, fly on or with the
partner, and fly a plane, and pass from one to the next without a stop. Run, pop the board out, hit a ramp, jump, fly, land running.

## 1. What exists, what works, what is missing

| Way | Exists | State |
|---|---|---|
| Run, jump, dash, grind, wall run | `lib/babylon/adventure/movement/` (pure, 60 Hz) | Works. Jog 6, run 9, flow to 14, hard cap 22 m/s |
| Climb, vault, super jump, hover board | `lib/adventure/traverse/` on `lane/quality-waves-3-7`, four knobs at 0 | Built, being landed by another lane. Do not build a second one |
| Bike, board in the city | `lib/adventure/city/cityVehicles.ts`, `cityRideView.ts` | Works on flat ground, from a rack card or page chip. No pad or key button (read) |
| Kart, car | `core/KartModel.ts`; the taxi is a cutaway | Kart is for circuits only, by the owner's decision of 2026-12-08 |
| Flight | `movement/flight/`: free 14 m/s, cruise 18 to 40, ceiling 120 m | Works fused or on a flying partner. Not alone (`flight/gate.ts`, owner rule 2026-10-06) |
| Riding the partner | `movement/riding.ts` | Works on the Coast. The city and Venice start with an empty save, so no partner there (read) |
| Plane | `lib/babylon/racing/ArcadeFlight.ts`, `toyPlane.ts` | Works in its own mode only. Never stalls, lowest speed 14 m/s, no take-off roll or landing |
| Airstrip | `cityBlocks.ts` case `airfield`; parked plane and windsock at door `sf.airfield` (`cityEdges.ts`) | Paint only: x 736..1120, z -234..-214 (384 m by 20 m). Long enough |
| Boats, surf | Coast jetty is a door card; the surf spot opens the surf mode | Nothing rideable in the open world. Stays that way until slice 7 |
| Friends seen moving | `cityPresence.ts` (`city.presence` 0), `server/netd/src/togetherRules.ts` CITY_ACTS | Ground only: no height, no flying, no plane |

### What breaks the flow today

| # | Fault | Evidence |
|---|---|---|
| 1 | A ramp gives no lift. Up speed at the lip is 0.00 m/s; highest point is the lip itself (2.39 and 2.40 m off a 2.40 m lip), at a run and at the board's pace | Measured. `stepGround` sets `vel.y = 0` |
| 2 | The board is thrown off by any slope, so it can never use a ramp | Measured. `rideTop('board', ..., flat: false)` is `'off'` |
| 3 | Landing fast is a wall: 32 or 40 m/s in the air becomes 22.0 one tick after touchdown. 18 m/s lands clean | Measured. `ground.ts:114` clamps to `maxSpeed` |
| 4 | Jumping at a 12 m building puts you on its roof: a rise of 10.48 m in one tick | Measured. `tryLand`; `boxFlight` does the same in flight (read). The traverse kit's `clampAir` fixes the jump |
| 5 | Edge blocks are 6 m tall (`NOGO_H`): a flyer passes over them and could land on sea or hills | Read |
| 6 | The city and the Coast clear the fuse, ascend and descend presses (`walkOnly`, `zoneMoveOnly`) | Read |
| 7 | Deep water is a wall and `WaterEdge.hold` pulls an unmounted body to shore: no flight over the sea | Read. `coast.rideRule` is 0 |
| 8 | All flight plays one falling pose, `freerun_air_hold` | Read |

## 2. Design

**One travel record.** `{ way, pos, vel, heading, sinceSec, from }`, `way` one of foot, board, bike, fly, partner, plane. It is
derived from the actor and never kept twice. One function hands over: position is unchanged, speed and direction are carried
exactly, and the new way reaches its own limits with its own acceleration. Nothing is cut in one step.

**Hand-overs.**
- Foot to board: the board comes out underfoot at the speed you have.
- Board or foot off a ramp: lift from the board core's own lip rule (`lib/board/board-physics.ts`: 0.92 of the climb speed above 1.6 m/s).
- Air to flight: hold the travel button or choose Fly; upward speed is at least 4.8 m/s, as `takeOff` does now.
- Flight to ground: touch down running; above 22 m/s a run-out slows you over about a second instead of a cut.
- Whistle: the partner flies in from behind and below, matches your speed, then you are on. No pop into view.
- Plane: walk up, get in, roll down the strip, lift. Land where the ground is flat, clear and long enough; step off while it rolls.

**One call for all of them.** Tap D-pad down or key 2 stays fuse or mount. *Holding* it for 0.25 s opens a wheel; the stick
points, letting go takes it; on a ride, a tap gets off. Touch: a small row of chips where the ride chip is now. Attack, magic, lock and
guard buttons are untouched. `assumption:` a hold is not used by anything on that button (check against lane/open-fire's `fuseOpen`).

**Walls.** Flight and planes slide along a face and never pop to a roof. Landing refuses edge blocks, deep water, crowds and indoors.
Use the `edge()` answer of the traverse kit's `traverseWorldOf`.

**Hooking in.** The waves add `MovementSystem.setTraverse(hook)` with `pre` and `air`. Travel should compose with that hook, not add
a second path. Keep the plane outside `movement/` (a purity test forbids Babylon there and `ArcadeFlight` imports `Vector3`).

**Safety.** Walking pace within 10 m of people, as the bike has today. Nobody is hurt; people step aside. Indoors you are on foot.

**Earned or free.** `assumption:` everything is free in the open zones; story chapters keep their own rules (fused or on a partner). The
own ship and planets stay for Chapter 3.

**Zone edges.** A soft turn-back inside the edge (`boundSteer`). From the city's sea side, an offer card to the Coast, with the load between.

**Reasons to go.** Air rings, roof finds and trick lines, saved the way the Coast's glass finds are (`zoneFinds.ts`). No pay change.

**Camera.** Rigs exist: follow 7.5 m, ride 8.5, flight 9, cruise 11; the plane keeps its own 13.5. Ease between them over the existing 0.25 s hold.

**Clips.** Exist: `board_ride_idle`, `board_grind`, `prop_bike_rider`, `freerun_air_hold`. Missing: hover, cruise, take-off, flare and
landing, astride a creature, pilot seat (check the registry first), board pop-out and catch, whistle.

## 3. Data and saving

No new table. Finds and the last way used go in the Adventure save beside the Coast's finds, on the device as today. A table would only be
needed if a chosen plane or board had to follow a player between devices; that waits for the owner.

Seams with `world-change` and `homes-cities` (proposed; their plans were not written when this was):
(a) magic never damages a home or anything a player placed. (b) Strips, ramps, docks and roads are building templates that carry
`{ kind: 'strip' | 'ramp' | 'dock' | 'road', at: [x, y, z], yaw, length, width, rise? }`; travel reads those and nothing else.
(c) One place-and-save format; travel only reads it.

## 4. Phone budget

Phone rows in `mobileBudget.json` for the city have no room left: 76 of 76 draws, 56 of 56 active meshes. So a plane (about 3 draws)
must be paid for by hiding near walk-up rings and signs above a height. Pieces are 64 m: 1.6 s each at 40 m/s, 2.5 s at 26. The phone's outer ring
is 128 to 192 m ahead. Starting ceilings `[TUNE]`: phone plane 26 m/s, desktop 32, Coast 24 (it is 512 m wide). Nothing measured on
a device yet (unfinished).

## 5. Slices, a day or less each

| # | Slice | Test | Knob | Film |
|---|---|---|---|---|
| 1 | Record and hand-overs, ramp lift, run-out, solo flight, headless | The whole line run by script: no jump in position, no speed lost at a hand-over; knob 0 is tick for tick today | `travel.flow` 0/1 | none |
| 2 | Wheel, chips, board stays on over slopes in the city | Button table on pad, key, touch; attack and magic unchanged | `travel.wheel` | run, board, ramp |
| 3 | Solo flight in the city and Coast: walls, edges, landing, camera | No roof pop from any building face; never lands on an edge block | `travel.fly` | jump, fly, land running |
| 4 | Partner in the city, whistle | Partner's distance and speed match before the mount | `travel.whistle` | whistle in the air |
| 5 | Plane at Skyfield: roll, lift, land, step off | Take off and land by script; refuses short or blocked ground | `travel.plane` | a circuit |
| 6 | Streaming and phone cost at speed, zone edge | Next pieces are in before arrival; budget rows held | ceilings | phone size |
| 7 | Coast: over the sea, a small strip, boat if it earns it | Swims and falls handled; no pull to shore in flight | `travel.coast` | sea crossing |
| 8 | Finds, rings, trick lines | Saved once each | `travel.finds` | one line |
| 9 | Friends in the air | Old server ignores new acts; friends then show as walking | `city.presence` | two players |
| 10 | Clips from the animation lanes | Every way has its own clip | none | all ways |

All are changes of feel, so each knob ships at 0 until the owner has seen a film.

## 6. Questions for the owner

1. Is flying alone free in the open zones from the start? *Recommended: yes; story chapters keep their own rules.*
2. Should there be cars to drive in the city? You chose bike, board and taxi in December. *Recommended: keep that, look again after the plane.*
3. Seeing friends fly needs the party server redeployed. *Recommended: do it with the next planned redeploy, not on its own.*
