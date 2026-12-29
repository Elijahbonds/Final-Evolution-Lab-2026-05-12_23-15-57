# One world (`world.one`)

The switch that makes the open world's parts act as one. Ships **0**. Built on `lane/world-integrate`.

## What it counts as on

`world.seams`, `homes.on`, `homes.city`, `homes.doors`, `homes.coast`, `world.showMoves`, `world.changeSoft` (computers only),
`world.changeReact`, `world.changeStory`, `travel.coastStrip` (the plane flies to the Coast, lands, and home). Each keeps its own switch, default and off path; `world.one` only answers "yes" beside it.

Not included, each still its own switch: `world.restore` (the owner keeps it off), `world.changeShared` (needs the party server),
`travel.whistle`, `travel.poses`, `traverse.*`.

## What comes with `world.seams` alone, and what waits for `world.one`

The Coast you fly to replaces the Coast's own page, so whatever that page has must be there with `world.seams` alone: its magic (`world.change`, `world.restore`),
your home (`homes.coast`), the memory budget and the smooth crossing follow those switches and not `world.one`. Only the sparring ring, and the switches counted above, are `world.one`'s.

## What it adds between them

| Seam | Before | Now |
| --- | --- | --- |
| Magic on the Coast you flew to | only on the Coast's own page | ice, stone, burn, bloom and slam change the ground there too |
| Your spells | the city's | the Coast's five are lent on arrival; yours are handed back, untouched, when you leave |
| Your home on the Coast | only on its own page | stands on its plot, walk in, build tool and all |
| A fight | none on the Coast you flew to | a sparring ring at (150, -25): step in, three creatures rise, step out and they go. No player is hurt for good |
| Cover | none | raised stone hides you from creatures and they walk round it |
| Memory | each place counted alone | one budget (`lib/adventure/world/budget.ts`): when the next place will not fit, the one you left longest ago goes first; never the one you are in, never the city |
| The first picture of a place | a dozen looks drawn for the first time at once | drawn ahead out of sight, one a frame (`lib/babylon/core/firstDraw.ts`) |
| The place's ground | the city's rules everywhere | soft marks, stone and the traversal kit read the place you are in |

One engine, one scene, one player, one camera director and one set of buttons throughout: that is `world.seams`' design, kept.

## Where the wall-run and the grapple plug in

`lib/adventure/traverse/traversePlugs.ts`. Neither move is here, and neither `traverse.wallRun` nor `traverse.grapple` has a knob row
yet: the port brings its switch, its row and its code, calls `plugTraverse({ id, on, make })` once, and imports that file beside
`mountTraverse`. It is then asked by the movement system on the player's steps, sees the ground and walls of whichever place the
player is in, holds the body alone while it runs, and is dropped when the player changes places or goes indoors. With nothing registered,
nothing is mounted.

The city has no wall segments of its own (`walls: []`), so a wall-run there reads faces from `ground.piecesAt(x, z)`. The Coast and the
Sanctuary have neither walls nor pieces: only heights (`ground.groundY`).

## The test drive

One unbroken run: a city street, in at your door and out, the Coast, stone and flowers, a fight, and the city again.

- Headless, with the unit tests: `npx vitest run lib/adventure/world/testDrive.test.ts` (step cost, memory, errors, no sudden moves).
- On the real pages, with pictures, frame times, draws, texture and page memory, page loads and errors:

      node scripts/probes/seams/build.mjs <site> --prod
      npx tailwindcss -i app/globals.css -o <site>/tw.css
      node scripts/probes/world-integrate/drive.mjs <site> <newOutDir> phone      # or desk; ONE=0 for the switch off

The drive fails nothing by itself; it prints a table and writes `<size>.json`. On a computer without a graphics card the frame times only
compare one part of the run with another.

## Not joined

- **The story** is still a page of its own (a crossfade, no loading line). Joining its scene waits on an owner answer: `docs/handoff/travel.md`.
