# The rich city, first part: Crossroads Court and the street to the market

Owner, 2026-12-30: "Yes, whole game", and for the sky "Day, then pink". One switch, **`art.richCity`, ships 1**: the owner saw the pictures and clicked "Yes, turn it on"
(2026-12-31). Not tried on a real phone yet: do that before the deploy. Pictures: `docs/handoff/rich-city-film/`. At 0 nothing of it is downloaded and nothing changes.

## What it does

- **Ground.** One mesh takes the place of the flat colours: laid stone with dark rings on the square, blacktop with kerbs, crossings and lane dashes
  on the street, four planted beds, the fountain's rim and water. Shade from the buildings and trees is worked out once and laid on it.
- **Light and sky.** The sky is worked out in the shader (no picture): a clear blue day, gold then pink toward evening, a blue night with stars, lamps, lit
  windows and pools of light. Rain wets the ground.
  The sun does not cross the sky: its colour and strength follow the hour, its place does not.
- **What stands on it.** Trees, palms, bushes and flowers (the nature set); lamps, benches and bins (the street set). Shopfronts with goods
  in the window and awnings are drawn on today's own walls. The Map Stone has a cap and the city's own map, in the districts' colours. No building or road model is new.

**One draw.** Ground, sky, plants and street furniture are one mesh with one material (`venue_props_city_rich_ground`), in the slot of the backdrop's
dome. So the city draws no more than before from anywhere, and the next part of the city can go into the same mesh and the same pictures.

It replaces: the flat patches and fountain in the far mesh, today's lamp posts there, the dressing kit at Crossroads Court, the backdrop's dome.
Collision is untouched: every new lamp stands on the post that was solid already, and trees, benches and bins are not solid (as today's dressing).

## Files

`lib/adventure/city/richCity.ts` (switch, light by the hour), `richCityPlan.ts` (where things stand, the shade), `richCityShade.ts` (the shaders), `richCityStone.ts` (the Map Stone's dress),
`richCityView.ts` (the mount), `richCity.test.ts`. Hooks: `cityView.ts` (`dropLamps`, `skinWalls`), `cityTimeView.ts`, `cityDressSpecs.ts`, `CityMode.ts`.

## Costs

Phone page, 390 x 844, software renderer (the city's row: 76 draws, 56 meshes, 88 MB of pictures).

| Where the player looks | Today: draws / meshes / triangles | New |
|---|---|---|
| Arrival, play camera | 36 / 26 / 78k | 32 / 22 / 120k |
| The square, side view | 26 / 15 / 46k | 22 / 11 / 88k |
| The street | 23 / 11 / 23k | 19 / 7 / 65k |
| The market, 16 headings all round: worst | 35 draws | 35, and equal at each of the 16 |
| The Commons, 16 headings, day and evening: worst | 43 draws | 43, and equal at each of the 32 |

- **Picture memory** 85.5 MB today, 85.4 new.
- **Whole phone frame** (780 x 1688, arrival, 16 rounds in turn): new 12 % faster than today; today against itself 2.5 % apart. The machine was busy and
  single rounds swing by a third, so read it as "not slower". The build before it measured 5.1 % slower (control 2.6 %); the shaders were then made to
  skip shop goods, lamp light and wet sheen wherever there is none.
- **Computer**, 1280 x 720, arrival: draws 317 and meshes 40, both as today; pictures 660 to 670 MB; triangles 132k to 251k. Its frame time was not measured.
- **Switch at 0** (measured on the first pass; the hooks in today's files have not changed since): the page built from this branch and from its parent gave
  the same counts, and the square and street pictures were the same to the pixel. In the play view only the breathing player differed, as much as the
  parent differed from itself.

## Known limits

- The light, the sky and the wall drawing change the whole city, and Venice's park as seen from it, not only the square. Only the square and the street
  have been judged by eye.
- Away from the square the ground and props are still today's.
- Every colour, light and shade number here is new and unsigned (marked `[TUNE]`). `SHADE_TOP` throws a tower's shade as from 18 m at most: in truth the
  towers would keep the arrival in shade.
- The rich mesh is always in the frame (it holds the sky), so its triangles are sent from everywhere in the city, up to about 50k more; trees drop out at
  280 m, bushes at 130 m. Leaves are cut out in the same shader as the ground, which some phone chips like less.
- Times are from a software renderer: only the comparison means anything. A real phone has not been tried.

Pictures: `MODE=city STILL=1 scripts/probes/rich-look/look.mts`; `scene.metadata.felRichCity.hold(hour)` holds an hour there.
