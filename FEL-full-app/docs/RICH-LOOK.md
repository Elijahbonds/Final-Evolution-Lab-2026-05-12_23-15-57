# The rich look: one showpiece court, and the recipe for every other place

Owner, 2026-12-30: "Let's upgrade the graphics too ... the visuals should be rich." The proof is the 1v1 court at Venice, behind one
switch, **`art.showcaseCourt`, ships 1 since the owner's yes the same day**. At 0 nothing of it is downloaded and nothing anywhere changes. No cartoon outline in this pilot. Pictures, today beside new: `docs/handoff/rich-look-film/today-beside-new.jpg`.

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
   camera, light shafts on the top setting. Three seconds of slow frames take one level away (`showcaseLevel.ts`). Blur behind
   replays and dead balls is the game's existing one.
9. **Let the evening come.** The game already turns its sun down as a match goes on; the sky, the air and the lamps of the place follow it.
10. **Look, then fix the biggest thing.** `scripts/probes/rich-look/look.mts` takes today and new at the same moment and camera.

## What it costs

Same moment, same camera, today against new. Files as on disk, whole page.

| | Phone today | Phone new | Computer today | Computer new |
|---|---|---|---|---|
| Whole frame, software renderer, twelve turns each | 1,253 ms | **693 ms (43 % less)** | not measured | not measured |
| Files | 24.5 MB | **22.3 MB (2.3 less)** | 40.4 MB | **47.9 MB (7.5 more)** |
| Texture memory | 133 MB | **84 MB** | 617 MB | 606 MB |
| Draws, play camera | 89 | **67** | 651 | 822 |
| Triangles, play camera | 216,000 | 165,000 | 305,000 | 445,000 |

The phone is lighter because the set replaces the old dressing, and because the outline (each body drawn twice) is off here. Asked for: a phone at most 5 %
slower and 3 MB more, a computer at most 12 MB more. The phone's row in `mobileBudget.json` was not raised.

**Only a real graphics card can tell:** the frame rate on a computer, whether the step-down picks the right level, how the shafts and the
mirror look in motion, and heat on a phone. This machine draws in software.

**A place, as a budget:** about 2.7 MB of files on a phone and 10 MB on a computer, 25 to 30 materials, one light map for the ground and one for
the rest. It must replace what stands there today, not stand on top of it: that is why the phone gets lighter, not heavier.

## The nature set (`lane/rich-nature`) and this court

The court keeps its own palms. They are fan palms, the kind that lines the real street, with scanned bark, a hanging skirt of dry leaves and
baked light; the set's are feather palms in a painted style, lit by a shader of its own that skips the game's lamps, fog and grade. Side by side they
read as two worlds. What the set should take over from here, in this order:
- the **fan palm** (`palm()` in `build.py`: leaf cards on a golden-angle spiral, dry skirt below), as a new kind beside its two;
- the **scanned bark** for its striped trunks;
- the **game's own light and grade** instead of its private tone curve, so one evening covers plants, streets and people.
What this court should take from the set: its **wind**, its one draw per kind however many stand there, and its blended ground.
Its grass patches still end in hard star shapes; this lane did not touch the set.

## Order of work for the other places, honestly

1. **The open world's ground and light** (weakest today). Blended ground, one sun with the bake's share in the vertex colours, haze in layers.
   No light map per street: too much to download. The nature set goes into the city and the Coast **after `switch-on-world` has joined**.
2. **Its buildings:** a kit of fronts with depth (awnings, signs, goods, lit windows), as here, repeated by instances. Then things on the pavements.
3. **The other half-court modes at Venice** (3v3, 21): the same set nearly as it stands. Days, not weeks; needs the owner's yes to the pilot first.
4. **The other courts,** one at a time, each a new layout and bake with these scripts.
5. **The people.** Next to this court the players are the weakest thing in the frame: the finished bodies, then cloth and skin in this light.

Not planned: Karate Endless, Dunk Contest, Dunk Duel and Physics Arena keep their pictures until the owner asks.
