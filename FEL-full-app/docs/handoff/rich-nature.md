# rich-nature: hand-off

**Branch `lane/rich-nature`, cut from `main` at `70db6546` as the brief says. Pushed. No pull request, no deploy.**
The owner, 2026-12-30: "Our open world looks blocky: simple palms, flat ground."

A reusable nature set in `lib/babylon/visual/nature/`, behind one switch, **`art.natureOne`, ships 0**. With the switch
at 0 nothing of it is built, and nothing in the app mounts it either way: the city, the Coast and Venice do not read
the folder (a test scans for that). It is shown in its small test scene only.

Pictures, old beside new, six views each:
- computer: `docs/handoff/rich-nature-film/1-computer-old-beside-new.jpg`
- phone: `docs/handoff/rich-nature-film/2-phone-old-beside-new.jpg`

## Tests

Green here on the final tree: types 0 errors; 241 script suites passed, 0 failed, 11 skipped (the database suites, no
database here); 3,226 unit test files, 40,692 tests passed, 0 failed, 72 skipped. This lane adds one test file
(`lib/babylon/visual/nature/nature.test.ts`, 25 tests) and one switch test in `knobs.test.ts`. The rig also checks that
the wind moves the picture (5.7 % of it in a second) against today's models as the control (0).

## What is in the set

| Thing | Kinds | Near / far triangles |
|---|---|---|
| Palms | tall street palm with a skirt of old fronds; lower feather palm, curved trunk, coconuts | 750 / 194, 682 / 164 |
| Other trees | shade tree, flowering tree (violet), cypress | 788 / 96, 788 / 88, 346 / 80 |
| Bushes | green, in flower | 36 / 12 |
| Grass | grass tuft, wild flowers (near only) | 6 |
| Stones | one weathered boulder, sized per placement | 320 / 20 |
| Ground | sand, grass, dirt, paving on one mesh | one draw |

- **Trunks and leaves:** round tapered trunks with bark, forking limbs on the two crown trees, fronds that bend under
  their own weight and fold along the spine, crowns of leaf sprays shaded as one round body.
- **Wind:** in the vertex shader. The whole plant leans with the gusts, each leaf flutters, every plant starts at its
  own moment so a row never moves as one. With reduced motion it drops to 12 %, a breath.
- **Ground:** the four surfaces blend by their own height, so grass comes up through the paving joints first instead
  of one picture fading into the next. The mesh rolls gently and lies flat under paving. Tree shade is painted into
  the ground's control picture along the sun; grass, bushes and stones standing in it are shaded too.
- **Light:** warm late sun, blue sky in the shade, sun glowing through leaves seen against it.
- **Made in code.** Every shape and every texture is drawn by the files in the folder when the scene opens. Nothing
  was downloaded, no file was added under `public/`, no dependency was added. Credited as one first-party entry,
  `fel-nature-set`, in `lib/credits/credits.ts`.

## Phone cost

Counted in the test scene (140 trees, bushes and stones, plus grass) from six viewpoints, phone build:

| | Phone | Computer |
|---|---|---|
| Draw calls, plants and stones | 9 to 18 | 11 to 18 |
| Draw calls, ground | 1 | 1 |
| Triangles, plants and stones | 10,600 to 27,900 | 19,300 to 63,300 |
| Triangles, ground | 1,536 | 6,144 |
| Texture memory (uncompressed, with mips) | 3.1 MB | 14.9 MB |
| Extra render passes, shadow maps | none | none |
| Time to build the scene on this machine | 0.6 s | 2.5 s |

- One draw per kind per distance, however many stand there, so a district with 1,000 palms costs the same two draws.
- The phone gets half-size pictures, far shapes from 28 m (48 m on a computer), under half the grass and only inside
  16 m, a coarser ground mesh, no normal pictures (the late sun is painted into the colour instead), no moving shade.
- Each frame costs nothing on the CPU until the eye has moved 1.5 m; then one pass over the placements.

**Not measured, and it matters:** no frame time on a real phone. The rig draws in software, so a time from it says
nothing; I removed that readout rather than report it. The real phone risk is fill rate from the cut-out leaf cards
close to the camera, and that needs a device. The 0.6 s build is this machine's CPU; `assumption:` a mid phone takes
two to four times that, as a one-off hitch when the scene opens.

## Flags

- **Base branch.** `docs/LANES.md` says cut from `lane/finish-release`; the brief says from `main`. I followed the
  brief. `main` was the only other branch on origin in this checkout.
- **Shared files, appended only:** `lib/feel-panel/knobs.ts` and `knobs.test.ts` (the one switch and its test),
  `lib/credits/credits.ts` (one entry), `docs/LANES.md` (this lane's row).
- **New numbers, all marked [TUNE]:** the per-build budget (`NATURE_BUDGET`), the late-sun light (`LATE_SUN`), sway and
  flutter distances, the ground's blend depth. No existing feel number was changed. No test was relaxed or skipped.
- **`assumption:` the "old" half of the sheet is a stand-in.** It stands the same kit models the Coast uses, at the
  Coast's sizes, on the Coast's ground recipe (the app's sand picture tinted per vertex), on the same spots. It is not
  the Coast scene itself, which I was told not to touch.
- **`assumption:` GLSL only.** `OceanSurface.ts` records that this project does not run WebGPU; these two shaders
  follow it.
- **The pictures were drawn by a software renderer.** Colours and shapes are right; nobody has looked at this on a
  real GPU or a real phone yet.

## Known limits

- **The look is rich and stylised, not photographic.** Code-drawn leaves at these picture sizes read as painted up
  close. Photo-real bark and leaves would need scanned or sculpted source art (CC0 files or baked sculpts).
- **No real shadows.** Trees shade the ground and the low plants through a painted picture. They do not shade each
  other, and a character walking under a crown is not darkened.
- **Near and far swap in one step** at the ring, with no fade.
- **Building blocks the page** for the time in the table. Baking the pictures to files, or painting in slices, removes
  it.
- **One field is one box for culling.** A world wider than a few hundred metres mounts one field per district.
- **Nothing collides.** The set is drawn only; a scene that mounts it keeps its own colliders.

## To wire it into a place later

`mountNatureGround(scene, { x0, z0, width, depth, surfaceAt, casters: castersOf(placements) })`, then
`mountNature(scene, placements)`, `field.takeShade(ground.shade)` and `field.update(camera.globalPosition)` each frame.
Both mounts return null while the switch is 0, so the caller keeps what it draws today. `natureShowcase.ts` is the
worked example.

## To see it and to remake the pictures

```
node scripts/probes/rich-nature/build.mjs <site>
OUT=<shots> SITE=<site> npx tsx scripts/probes/rich-nature/shots.mts
IN=<shots> OUT=<sheets> npx tsx scripts/probes/rich-nature/sheet.mts
```

Live, with the wind moving: `node scripts/probes/hoops-gap/serve.mjs <site> 4017`, then open
`/nature.html?fly=1` (new), `?fly=0` (today's models), add `&tier=mobile` for the phone build. W A S D and the mouse.
