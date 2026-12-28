# Hand-off: world-change (2026-12-28, about 19:25Z)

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
