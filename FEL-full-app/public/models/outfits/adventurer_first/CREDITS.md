# CREDITS: models/outfits/adventurer_first/ (2026-12-26)

The first tailored adventurer outfit (outfit id `adventurer_first`, code `v1`): a knee-length open travelling coat with a standing
collar, shoulder yoke, turned-back cuffs and two back vents, over a quilted high-collared shirt, with a wide belt and frame buckle, a
chest strap, a belt pouch, fitted trousers, palm gloves and knee boots with a folded top. Built with no hand steps by
`scripts/avatar/outfits/build.py adventurer_first` (Blender 5.3 as a Python module, numpy); drawn by
`lib/babylon/creator/clothes/tailored.ts` behind the knob `closet.tailored`, and only when an outfit is worn (`closet.outfits`).

| file | what |
|---|---|
| adventurer_first-male.glb, adventurer_first-female.glb | the intake file and the desktop file: base and normal maps 2048, ORM 1024, one skin on the body's 22 joints; also the bulk map (`_FEL_ANCHOR`) and the skirt's own swing chains (`_FEL_SWING_J`, `_FEL_SWING_W`, `felOutfit.swing`), all made by the same script from the same body mesh (docs/OUTFITS.md §9) |
| adventurer_first-male.mobile.glb, adventurer_first-female.mobile.glb | the phone file: the same cloth, 512 maps |
| adventurer_first-male.mask.png, adventurer_first-female.mask.png | the colour mask: R main, G second, B trim, A metal |

**Licence: CC0 1.0** for the only source used. Checked 2026-12-26. CC0 asks for no credit; it is recorded here and in
`lib/credits/credits.ts` (`makehuman`) anyway.

| what | from | author | licence |
|---|---|---|---|
| the body surface the cloth is cut from, its skin weights and its 22 joints | `public/models/candidates/fel-kit-male.glb`, `fel-kit-female.glb` (MakeHuman's base mesh, already in this repo) | MakeHuman Community | CC0 |

Everything else is our own work, made by the script: the cut of every piece, the collar, yoke, cuffs, skirt panels, belt, buckles,
strap, pouch, boots and soles, the bulk map, the swing chains and capsules, and all three maps (the weave, the quilting and the leather grain are procedural patterns baked in
Blender's Cycles; no photograph, scan, texture pack or font was used). The design is original: it copies no game's, film's or brand's
outfit or character.
