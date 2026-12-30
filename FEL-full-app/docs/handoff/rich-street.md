# The street set (`lane/rich-street`, 2026-12-30)

**What it is.** The second code-made set, after the nature set: what stands on a pavement. Ten kinds: street lamp, bench,
bin, bollard, planter, fence panel, bike rack, bus shelter, signpost, hydrant. Each has a near and a far shape. Painted metal,
steel, wood, concrete; metal shines in the late sun and the lamps glow. It shares the nature set's light, so trees and
furniture sit in one picture. Every shape and picture is made in code; nothing is downloaded; no new dependency.

**Switch.** `art.streetOne`, ships **0**. Nothing in the city, the Coast or Venice reads the folder; a test guards that.
It is shown only in the nature set's test scene.

**Pictures.** `docs/handoff/rich-street-film/1-computer-old-beside-new.jpg` and `2-phone-old-beside-new.jpg`.
`assumption:` the old half is a stand-in. The lamp is today's city lamp to the centimetre (`cityView.propMaster`: two boxes);
the bench, bin, bollard, planter, fence and sign follow the city dressing kit's box pieces in similar colours. The city has
no bike rack, bus shelter or hydrant today, so the old half leaves those out. Planting and ground are the nature set on
both halves. The rig draws in software, so colours on a real screen may differ a little.

## Phone cost (the test scene: 58 pieces)

| | Phone | Computer |
|---|---|---|
| Draws for the furniture | 10 to 16 | 16 to 17 |
| Triangles for the furniture | 2.3k to 5.1k | 4.6k to 7.7k |
| Texture | one 512 px sheet, about 1.4 MB with its smaller copies | one 1024 px sheet, about 5.6 MB |
| Near ring | 13 m | 30 m |
| Small things (bin, bollard, rack, hydrant) | not drawn past 70 m | always drawn |

A kind at a distance is one draw however many stand there, so a street of 200 lamps costs the same two draws.
Triangles per piece, near/far: lamp 291/69, bench 206/90, bin 172/18, bollard 160/30, planter 48/10, fence 68/32,
bike rack 444/108, bus shelter 126/48, signpost 29/10, hydrant 288/46.
**Not measured:** frame time on a real phone. The city is at its phone limit (76 of 76 draws), so there this set must
replace the box furniture's draws, not add to them.

## Tests

`lib/babylon/visual/street/street.test.ts`, 24 tests: off builds nothing; no app file imports the set; shapes are sound, real
sizes, far shapes under 62% of near; only the lamp glows; cut-outs; one draw per kind per distance; no flicker on the line;
phone culls small things; dispose leaves the scene clean; furniture stands on paving.

## Flags

- **Shared code moved, behaviour unchanged:** the batching left `natureField.ts` for `nature/batches.ts` so every set uses
  one copy. The 25 nature tests pass unchanged apart from the one below.
- **One nature test widened:** "no file outside the folder imports it" now lets `visual/street` import the nature set, and
  also catches relative imports it used to miss. The street set has the same guard of its own.
- **New numbers, all `[TUNE]`:** near ring 30 m / 13 m, phone small-thing cull 70 m, lamp glow 0.55. No existing feel number changed.
- **Base:** this branch sits on `lane/rich-nature`, because it needs it. Merge that first.
- `assumption:` GLSL only, as the nature set.

## Limits

- No real shadows: shade is the round kind painted on the ground.
- Signs carry pictures only, no words.
- Lamps do not light the ground; they only glow.

## To use it in a place

`mountStreet(scene, placements)` returns null while the switch is 0, so keep drawing today's furniture then.
Call `field.update(camera.globalPosition)` each frame and `field.takeShade(ground.shade)` if a nature ground is there.

## The rig

`node scripts/probes/rich-nature/build.mjs <site>` then `PAGE=street OUT=<dir> SITE=<site> npx tsx scripts/probes/rich-nature/shots.mts`
and `PAGE=street IN=<dir> OUT=<dir> npx tsx scripts/probes/rich-nature/sheet.mts`.
