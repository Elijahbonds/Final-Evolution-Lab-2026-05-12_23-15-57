# The rich city, first part: Crossroads Court and the street to the market

Owner, 2026-12-30: "Yes, whole game", and for the sky "Day, then pink". One switch, **`art.richCity`, ships 0** until the owner has seen the
pictures: `docs/handoff/rich-city-film/`. At 0 nothing of it is downloaded and nothing changes.

## What it does

- **Ground.** One mesh takes the place of the flat colours: laid stone with dark rings on the square, blacktop with kerbs, crossings and lane dashes
  on the street, four planted beds, the fountain's rim and water. Shade from the buildings and trees is worked out once and laid on it.
- **Light and sky.** A clear blue day, gold then pink toward evening, a blue night with lamps, lit windows and pools of light. Rain wets the ground.
  The sun does not cross the sky: its colour and strength follow the hour, its place does not.
- **What stands on it.** Trees, palms, bushes and flowers (the nature set); lamps, benches and bins (the street set). Shopfronts and awnings are drawn on
  today's own walls. No building or road model is new.

It replaces: the flat patches and fountain in the far mesh, today's lamp posts there, the dressing kit at Crossroads Court, the backdrop's dome.
Collision is untouched: every new lamp stands on the post that was solid already, and trees, benches and bins are not solid (as today's dressing).

## Files

`lib/adventure/city/richCity.ts` (switch, light by the hour), `richCityPlan.ts` (where things stand, the shade), `richCityShade.ts` (the shaders),
`richCityView.ts` (the mount), `richCity.test.ts`. Hooks: `cityView.ts` (`dropLamps`, `skinWalls`), `cityTimeView.ts`, `cityDressSpecs.ts`, `CityMode.ts`.

## Costs

Phone page, 390 x 844, software renderer (the city's row: 76 draws, 56 meshes, 88 MB of pictures).

| Where the player looks | Today: draws / meshes / triangles | New |
|---|---|---|
| Arrival, play camera | 36 / 26 / 78k | 35 / 25 / 121k |
| The square, side view | 26 / 15 / 46k | 25 / 14 / 89k |
| The street | 23 / 11 / 23k | 21 / 9 / 42k |
| Arrival, evening, camera turned all round: worst | 36 / 26 / 78k | 35 / 25 / 121k |
| The Commons (the city's worst place), evening, all round: worst | 43 / 30 / 440k | 43 / 30 / 440k |
| The market, all round: worst | 35 / 23 / 65k | **37 / 25** / 112k |

- **Two more draws at the market**, and at some headings from the Commons: seen from there the square's trees and lamps are two sets, and nothing of
  today's dressing leaves in exchange. Under the row, but not "no more than today". The recorded worst of the city, 71 / 47, was not reached on this rig.
- **Picture memory** 85.5 MB today, 87.8 new, against 88: it fits with 0.2 MB to spare. The next part of the city must reuse these pictures.
- **Whole phone frame** (780 x 1688, arrival, 12 rounds in turn): new 2.8 % faster than today; today against itself 2.1 % apart, so no difference is shown.
- **Computer**, 1280 x 720: draws 317 to 322, meshes 40 to 43, pictures 660 to 683 MB, triangles 132k to 252k. Its frame time was not measured.
- **Switch at 0**: the page built from this branch and from its parent give the same counts, and the square and street pictures are the same to the
  pixel. In the play view only the breathing player differs, as much as the parent differs from itself.

## Known limits

- The light, the sky and the wall drawing change the whole city, and Venice's park as seen from it, not only the square. Only the square and the street
  have been judged by eye.
- Away from the square the ground and props are still today's.
- Every colour, light and shade number here is new and unsigned (marked `[TUNE]`). `SHADE_TOP` throws a tower's shade as from 18 m at most: in truth the
  towers would keep the arrival in shade.
- Times are from a software renderer: only the comparison means anything. A real phone has not been tried.

Pictures: `MODE=city STILL=1 scripts/probes/rich-look/look.mts`; `scene.metadata.felRichCity.hold(hour)` holds an hour there.
