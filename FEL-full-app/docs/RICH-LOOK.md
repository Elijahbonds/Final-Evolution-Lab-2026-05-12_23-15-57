# The rich look: one showpiece court, and the recipe for every other place

Owner, 2026-12-30: "Let's upgrade the graphics too ... the visuals should be rich." The proof is the 1v1 court at Venice, behind one
switch, **`art.showcaseCourt`, ships 1 since the owner's yes the same day**. At 0 nothing of it is downloaded and nothing anywhere changes. No cartoon outline. Pictures, today beside new: `docs/handoff/rich-look-film/today-beside-new.jpg`, and `behind-the-play-camera.jpg` beside it.

## What made today's court look cheap (from its own pictures, most noticed first)

1. Sand: one flat mustard smear that ends in a knife edge at the court.
2. The court reads as blue carpet: no cracks, wear or sheen, lines drawn on top.
3. Light from nowhere: almost no shade on the ground, so nothing sits in it.
4. The court ends in nothing: no fence, benches, planters or gear.
5. The street is far off and empty: a few flat stalls, a bus, bare walk.
6. One pink and mustard cast over everything, sky included.
7. The hoop is a thin pole with no base or pad.
8. The walk is one flat grey.
9. The players wear an outline the world does not have.
10. The sea is a flat band, and nothing stands between it and the street.

Built: 1 to 5, and with them 6 to 10, because one set replaces the lot.

## The recipe

1. **Lay it out in code.** `scripts/art/showcase-court/build.py` (Blender as a module) builds the place as **one mesh per material**. Where
   things stand decides the picture: frame the play camera first, the low camera second.
2. **Paint the surfaces.** `textures.py` starts from CC0 photo scans and lays the place's own story on top: worn paint, cracks along the
   slab joints, court words, a sun mural, dirt where people walk. A plain scan looks like a sample; the wear makes it a place.
3. **Bake the light as a share.** Each point stores the light that reaches it divided by what it would get in the open. That share multiplies
   the game's live light, so shade is rich and free, and the players' live shadows still land. Flat faces: a light map on the second
   UV set. Round things and leaves: the vertex colour.
4. **One sun.** The bake, the live sun and the sun in the sky picture point the same way; a test holds them together. Late sun from the
   side, warm; blue sky in the shade; air that gets warmer with distance.
5. **Depth in layers.** Court, fence, planters, shops with goods behind the glass, a second row of buildings, far palms, hills, haze.
6. **Pack it.** `encode.mjs`: compressed textures, Draco shapes, two sets of files (computer, phone). The phone drops most relief maps.
7. **Mount it beside, not into.** `showcaseHook.ts` asks mode and place; `showcaseCourt.ts` puts the set up instead of today's dressing and
   puts today's back if a file does not come. Other modes at Venice never see it.
8. **Computers get more, and it steps down.** Reflections of the real place in glass and sea, a soft mirror on the court under a low
   camera, light shafts. Only a strong graphics card (the game's `high` tier) starts with them; every other computer starts, and stays, at the
   level without them, which costs less than the court before. On the strong ones, after 2 s, 1.5 s of frames over 22 ms take one level away,
   and it does not come back in that match (`showcaseLevel.ts`).
9. **Let the evening come.** The game already turns its sun down as a match goes on; the sky, the air and the lamps of the place follow it.
10. **Look, then fix the biggest thing.** `scripts/probes/rich-look/look.mts` takes today and new at the same moment and camera.

## What it costs

Same moment, the behind-the-play camera, today against new; the computer at 1280 x 720 on the level a plain laptop gets. Files as on disk, whole page.

| | Phone today | Phone new | Computer today | Computer new |
|---|---|---|---|---|
| Whole frame, software renderer (phone twelve turns, computer seven) | 1,181 ms | **611 ms (45 % less)** | 2,909 ms | **1,784 ms (36 % less)** |
| Files | 26.8 MB | **24.9 MB (1.8 less)** | 42.6 MB | **50.0 MB (7.4 more)** |
| Texture memory | 133 MB | **85 MB** | 617 MB | 606 MB |
| Draws, play camera | 84 | **67** | 588 | 583 |
| Triangles, play camera | 196,000 | 154,000 | 474,000 | 505,000 |

The phone is lighter because the set replaces the old dressing, and because the outline (each body drawn twice) is off here. Asked for: a phone at most 5 %
slower and 3 MB more, a computer at most 12 MB more. The phone's row in `mobileBudget.json` was not raised.

**Only a real graphics card can tell:** the frame rate on a computer, whether the step-down picks the right level, how the shafts and the
mirror look in motion, and heat on a phone. This machine draws in software.

**A place, as a budget:** about 2.7 MB of files on a phone and 10 MB on a computer, 25 to 30 materials, one light map for the ground and one for
the rest. It must replace what stands there today, not stand on top of it: that is why the phone gets lighter, not heavier.

## For whoever does the open world (after `lane/switch-on-world` has joined)

Take these from the court as they are; `S` = `lib/babylon/scene/showcaseCourt.ts`, `A` = `scripts/art/showcase-court/`.

- **One sun, for the bake, the live lamp and the sky picture:** toward the sun (-0.80, 0.39, 0.32), about 24 degrees up (`S` SHOWCASE_SUN, `A` build.py SUN).
  Bake: sun (1, .74, .47) x 5.2, sun disc 1.1 degrees, sky (.30, .33, .42).
- **Live light** (`S` SHOWCASE_LIGHT): sun `#ffc795` 6.2; sky fill `#b4c6e6` over `#8a6a55` at .42; surroundings .55; shadow floor .12; exposure 1.18,
  contrast 1.36, vignette 1.6; bloom .18 above .86; haze `#e9bd98` .0026; saturation +4, warm highlights (32/12), cool shade (222/12). Players: warm edge
  `#ffb070` x 1.9, fill .18. Haze and shadow reach were set for a court 26 m long: a street needs its own.
- **Evening:** `eveningOf()` follows the game's own sun: sky dims 30 % and warms to `#6b2c4e`, haze goes to `#d98a80`, lamps x 2.2.
- **Bake steps:** `python3 A/textures.py <scans> <tex>`, then `<Blender python> A/build.py <scans> <tex> <set>` and again with `--phone` (about 3 minutes
  and 1 minute here), then `node A/encode.mjs <tex> <set> public/art/showcase`. What is stored is light divided by open light, white = 1.6, deepened by the
  power 1.35. For a city keep that share in the **vertex colours** (stored at half; `S` SHOWCASE_COLOUR) of each building kind and block of ground.
- **Fan palm:** `palm()` in `A` build.py: 46 leaves on a golden-angle spiral (23 on a phone), half as many dry ones hanging, trunk of 9 rings (5). Its
  pictures: `leaves.ktx2` (cells 0 and 1), `bark_d.ktx2`, `bark_n.ktx2`. Sources and licences: `lib/credits/credits.ts`, `showcase-court`.
- **Plants:** the nature set (`lib/babylon/visual/nature`, `art.natureOne`). **Furniture:** the street set (`lib/babylon/visual/street`, `art.streetOne`,
  branch `lane/rich-street`, which sits on the nature branch). Both draw a kind once however many stand there, and share one light. Before they stand beside
  this look: add the fan palm as a kind, put the scanned bark on the striped trunks, round the star-shaped grass edges, and **use the game's light, haze and
  grade instead of their own tone curve**, or they read as another world. On a phone the city is at its draw limit: they replace what stands there.
- **Baked things must not cast.** The light rig lists a mesh as a shadow caster the moment it is loaded, under the name in the file: here the palms alone were
  over half a computer's frame that way. `dropCasters()` in `S` takes them out; check the shadow list, not the name.
- **The high camera** takes any single mesh under 25 m across for a room it stands in and pulls close. Never merge far-apart things at camera height
  into one mesh of that size, or put `ring`, `net` or `paint` between underscores in its name.

## Order of work (the owner, 2026-12-30: "Yes, whole game")

1. **The open world:** ground and light first, then building fronts with depth repeated by instances, then things on the pavements.
2. **The other Venice courts:** 3v3 and 3-Point are built (below), behind `art.showcaseVenice`, ships 0. No other open mode is played on this court.
3. **The other courts,** one at a time, each its own layout and bake with these scripts.
4. **The people:** next to this court the players are the weakest thing in the frame.

Locked modes (Karate Endless, Dunk Contest, Dunk Duel, Physics Arena) keep their pictures.

## The other Venice courts: 3v3 and 3-Point (`lane/rich-venice`, 2026-12-31)

One switch, **`art.showcaseVenice`, ships 0**; it needs `art.showcaseCourt` at 1 as well. Same mesh, pictures, sky and painted FEL sun as 1v1, no new file.
Pictures, today beside new: `docs/handoff/rich-venice-film/`. In the evening pictures the light alone is moved on, so 3-Point's clock still reads 59.

- **Where it stands:** `showcaseMode()` in `showcaseHook.ts`. It asks the running game, never the venue spec, and says no to every game that keeps its picture.
- **Unchanged:** lines, arc, racks, rim, collision, cameras. The new floor is the same rectangle with the same painted metres as today's (a test holds both).
- **3v3:** brings its team rings alone; the set has its own fence, benches and lamps. The people watching stand inside that fence, behind the benches. If the
  set's file does not come, today's court and its cage go up.
- **3-Point:** the evening is new to it. The practice rack stays day, the qualifying run goes to 0.6 of the evening, the final to the end. The scoreboard
  stands inside the fence (a palm hid the score), and the onlooker who stood in the first rack's lens is gone.
- **Both:** clear water without haze; the same haze turned the sea to sand in these wider views. 1v1 keeps its own water.
- **A trap:** two materials whose settings read the same share one compiled shader, even when a plugin has added numbers to one of them. On a phone 3-Point's sky
  took the hidden dome's shader and every draw of it was refused, without an error in the game. The sky is now marked opaque, which gives it a shader of its own.

| | 3v3 today | 3v3 new | 3-Point today | 3-Point new |
|---|---|---|---|---|
| Phone, worst frame of a 6 s run (row: 208 / 98 / 174 and 264 / 103 / 173) | not re-run | 126 draws, 65 meshes, 119 MB | not re-run | 140 draws, 78 meshes, 112 MB |
| Phone, one same frame | 188 draws, 166 MB | 121 draws, 119 MB | 142 draws, 159 MB | 105 draws, 112 MB |
| Phone, whole frame's time against today (today against itself) | (+0.1 %) | 33 % less | (+4.0 %) | 26 % less |
| Computer, one same frame | 1027 draws, 702 MB | 948 draws, 704 MB | 1284 draws, 619 MB | 1099 draws, 572 MB |
| Computer at 854 x 480, whole frame's time (today against itself) | (+6.5 %) | 31 % less | (+4.9 %) | 31 % less |
| Files, computer | 45.5 MB | 52.9 MB | | |

The times come from a software renderer on a shared machine: only the comparison means anything, and the controls show it is good to about 7 %. Not measured:
a real phone's or graphics card's frame rate, heat, landscape pictures, the feel in motion.
