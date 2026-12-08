# Art brief: Stonerise (World 1) hero models, for the owner's 3D art agent (lane/env-world1, 2026-12-05)

**Owner, 2026-12-05** (chat, relayed by the coordinator): *"The models and the environments still need big updates. For just about every
game mode. Story mode, Venice, the sanctuary, etc."* Owner picks the same day: worlds first; we build in-engine now, the owner's art agent
makes the hero models from a brief per world, and we swap them in as they arrive.

This is World 1's brief. World 1 is **Stonerise** (the owner's name, card v14, 2026-12-03): Chapter 1's world, *"a stone world you climb
out of"*. The in-engine pass that is already built (lane/env-world1, `lib/babylon/adventure/world/art/stonerise.ts`, knob `art.world1`)
gives it a real cumulus sky, a warm stone light, photographed CC0 grass, cliff and wall surfaces, flagstone causeways, an old court on
the arena floor, columns, lanterns, banners, floating rocks and birds — all from code and CC0 sources. **What it cannot make is hero
models.** Every item below replaces a code-built stand-in that is already placed in the world, at the place and scale it already has.

**How to use this file.** Each item has a **"Paste to the art agent"** block. Copy the whole block and send it. The blocks repeat the
shared rules on purpose, so each one works alone. Everything outside the blocks is for us. The order is the order to make them in.

**The shared rules** are `docs/ART-BRIEF-CONSOLE-GRADE.md` §0 (format, units, axes, origin, PBR material names, maps, no animation, no
compression, names), §3 (the budgets for set modules, hero props, trees, ground and sky), §3.1 (a district kit) and §6 (we make the LODs
from your LOD0). Hand-over: `~/Claude/inbox/art/<YYYY-MM-DD>-stonerise-<item>/` with the `.glb`, the reference sheet and a `README.txt`.
Finished files land at `public/models/story/stonerise/<id>.glb`; the pipeline writes `<id>.lod1.glb` and `<id>.lod2.glb` beside them.

**The world in its own words** (use these, not another game's): sunlit stone islands floating over a sea of morning cloud. Old
flagstone causeways run between them over the drops, with broken columns along their edges and lanterns the Lamplighter keeps lit. Moss
and short grass in every crack. Banners on old posts (the mid-boss is Stonebanner). At the top, an amphitheatre whose floor is an old
court, worn smooth, with a stone-slab rim at each end and tiered stands — the first court the hero climbs to. Light spirits (Glints)
drift in the air. The mood is **hopeful**: late morning, warm stone, blue sky, nothing ruined beyond repair. Mostly fantasy, real heart.

**Palette.** Warm pale limestone and sandstone (`#d9c9ae`, `#bfa985`), darker layered cliff rock (`#8a7357`), moss and grass greens
(`#6f8a3e`, `#4f6b2c`), iron gone dark brown (`#3a3633`), a rim's old orange (`#c0571f`), banner slate blue (`#2c3d5e`) with a gold mark
(`#d8b062`), lantern light `#ffc46b`.

**No brand names, no real places' signs, no other game's names, characters, logos or look** in any file or prompt. Original work only.

---

## Priority order (what replaces what)

| # | Item | Replaces in-engine today | Budget (LOD0) | File |
|---|---|---|---|---|
| 1 | The old court's rim: stone slab backboard, iron rim, chain net, wall bracket | a code box + torus on each arena side wall | ≤ 3,000 tri, one 1024² set | `stonerise/court_rim.glb` |
| 2 | Stonerise district kit (causeway, edges, columns, steps, walls) | box-projected stone boxes, cylinders, the flagstone overlay | each module ≤ 5,000 tri; two shared 2048² trim sheets; ≤ 3 materials for the kit | `stonerise/kit_<module>.glb` |
| 3 | The First Gate (the arch the party walks out from under) | two stone boxes and a lintel | ≤ 5,000 tri, the kit's trim sheets | `stonerise/first_gate.glb` |
| 4 | The Lamplighter's lantern post | an iron cylinder, an arm, a glowing box | ≤ 3,000 tri, one 1024² set with an emissive map | `stonerise/lantern_post.glb` |
| 5 | Banner post and banner | an iron pole and a flat textured plane | post ≤ 1,500 tri; banner ≤ 800 tri with a sway mask | `stonerise/banner_post.glb`, `stonerise/banner_cloth.glb` |
| 6 | The Old Stands (amphitheatre tiers) | three stone boxes per side on a rock footing | each module ≤ 5,000 tri, the kit's trim sheets | `stonerise/stands_<module>.glb` |
| 7 | Floating rock islands, three sizes + far cards | the nature kit's small rocks, scaled up | ≤ 4,000 / 2,500 / 1,200 tri; one 2048² rock set; an impostor card each | `stonerise/float_rock_<l|m|s>.glb` |
| 8 | Highland trees: a wind-bent pine and a broad stone-oak | the nature kit's low-poly pines and oak | ≤ 6,000 tri each + an impostor card; 1024² bark, 2048² leaf atlas; 256² sway mask | `stonerise/tree_<pine|oak>.glb` |
| 9 | Ground life: grass tufts, moss clumps, rubble | the nature kit's grass, bushes and small rocks | each ≤ 600 tri, one shared 1024² atlas with alpha, sway mask | `stonerise/clutter_<name>.glb` |
| 10 | The high ground on the horizon: the spire the party climbs toward | nothing (the sky photograph only) | ≤ 8,000 tri + an impostor card; seen from 300 m+ | `stonerise/far_spire.glb` |

Appendix A (queued, **not** World 1): Chapter 2's childhood court, the one the owner's story starts on next (STORY-PROPOSALS §3, SET-01).

---

## 1. The old court's rim (`court_rim`)

Where it goes: one on each arena side wall (x = ±29, the wall's inner face at the arena's long axis, z = −145), the rim's centre 3.05 m
up. The wall is a solid piece, so the rim needs no collider. The old court's lines are painted on the floor in code.

> **Make an original hero prop for a real-time game, at console quality: an old outdoor basketball rim hung off a stone wall, in a
> fantasy world of sunlit stone islands ("Stonerise").** The backboard is a single slab of pale limestone (1.80 m wide, 1.10 m tall,
> 12 cm thick), edges chipped and softened by weather, a faint painted shooter's square worn almost away, a little moss in the chips.
> An iron rim (inner diameter 45 cm, 2 cm bar, dark iron with old orange paint flaking) on a short iron bracket bolted through the slab;
> a short chain net (12 hooks, galvanised chain gone dull). The slab is held off the wall by two iron brackets with big square bolts.
> One object, **≤ 3,000 triangles**, PBR metallic-roughness, **one 1024² set**: `basecolor`, `normal` (OpenGL, from a sculpt), `orm`
> (R = AO, G = roughness, B = metal). Materials named `stone_slab`, `iron`, `chain` (≤ 3). Metres, +Y up, **the rim faces +Z**
> (the court side), **origin at the back face of the slab, at the slab's bottom edge, centred** (it mounts flush on a wall).
> Transforms applied, no animation, uncompressed `.glb` named `court_rim.glb`. A reference sheet: front, side, three-quarter, and the
> net close up. Original design: no logos, no brand names, no real places' signs.

## 2. Stonerise district kit (`kit_*`)

Where it goes: every lane deck (the islands' tops are 20 m wide, the field 36 m, the arena 60 m), their edges over the drops, the
columns along the edges every ~15 m, the coping on the low walls the party fights round.

> **Make an original modular kit of weathered stone pieces for a real-time game, at console quality: "Stonerise", sunlit limestone
> islands floating over a sea of cloud, joined by old flagstone causeways.** Modules on a **0.5 m grid**:
> `kit_causeway_4x4` (a 4 × 4 m patch of worn flagstones with moss and short grass in the joints, 25 cm thick, its edges soft so it
> sits into grass), `kit_causeway_edge_4` (the same with a kerb along one side), `kit_island_edge_4` (4 m of an island's rim: the
> grass lip, a band of broken stone, then layered cliff rock falling 6 m, the face ragged), `kit_island_corner`, `kit_column_whole`
> (a fluted column 0.9 m across, 5 m tall, on a square plinth), `kit_column_broken_a/b/c` (the same broken at 1.5, 2.8 and 4 m, the
> break ragged, a fallen drum beside one), `kit_wall_low_2` (2 m of dry-stone wall, 1.1 m tall, with a coping course), `kit_wall_low_end`,
> `kit_steps_2` (2 m of three wide steps). Each module **≤ 5,000 triangles**, all sharing **two 2048² trim sheets** (`basecolor`,
> `normal` OpenGL, `orm`), **≤ 3 materials for the whole kit** (`stone`, `cliff`, `moss_grass` with alpha-tested blades). Metres, +Y up,
> the fronts facing **+Z**, origin at the module's bottom-left-back corner on the grid, transforms applied, no animation, uncompressed
> `.glb` per module. A concept painting of a causeway built from the kit, crossing a drop between two islands. Original; no brand names
> or real places' signs.

## 3. The First Gate (`first_gate`)

Where it goes: over the start of World 1 (z = −598.6), two piers 8.4 m apart, 6.4 m tall, the party walks out from under it.

> **Make an original stone archway for a real-time game, at console quality: the first gate of a world of sunlit stone islands
> ("Stonerise").** Two square piers (1.5 m across, 6.4 m tall) and a heavy lintel spanning 8.4 m between their inner faces, the lintel
> carved with a simple rising-sun-over-three-steps mark (the world's own sign: a half sun with seven short rays above three stacked
> bars), weathered limestone, moss on the tops, a crack through one pier mended with an iron band, a lantern bracket on each pier.
> **≤ 5,000 triangles**, using the Stonerise kit's two 2048² trim sheets (`stone`, `moss_grass`), plus one 512² `basecolor`/`normal`/
> `orm` decal set for the carving if needed. Metres, +Y up, the gate's front facing **+Z** (the way the party walks), **origin on the
> ground at the centre between the piers**. Transforms applied, no animation, uncompressed `first_gate.glb`. Reference sheet: front, side,
> top, three-quarter. Original; no logos or real places' signs.

## 4. The Lamplighter's lantern post (`lantern_post`)

Where it goes: beside every causeway every ~20 m, alternating sides, and at the arena's four corners. The guide's promise is "I'll keep
the lights on": these are those lights.

> **Make an original lantern post for a real-time game, at console quality, in a hopeful fantasy world of sunlit stone ("Stonerise").**
> A slim dark-iron post 2.6 m tall on a small stone footing, a curled arm at the top holding a hanging lantern (a four-paned iron cage,
> 26 × 36 cm, with warm glass). The glass and the flame are an **emissive** map (`emissive`, warm `#ffc46b`); everything else is PBR.
> **≤ 3,000 triangles**, **one 1024² set**: `basecolor`, `normal` (OpenGL), `orm`, `emissive`. Materials `iron`, `glass_glow`, `stone`
> (≤ 3). Metres, +Y up, the arm pointing **+Z**, origin at the centre of the footing on the ground. Transforms applied, no animation,
> uncompressed `lantern_post.glb`. Reference sheet with the lantern lit at dusk and by day. Original; no logos.

## 5. Banner post and banner (`banner_post`, `banner_cloth`)

Where it goes: in pairs along the field's outer edges every ~34 m and either side of the arena's mouth (z = −177). The cloth sways in
the engine (a vertex shader), driven by your sway mask.

> **Make an original banner post and its banner for a real-time game, at console quality, for a fantasy world of sunlit stone
> ("Stonerise").** The post: a dark-iron pole 5.5 m tall on a stone socket, a cross-bar at the top 1.3 m long with ring fittings
> (**≤ 1,500 triangles**). The banner, a separate file: a cloth 1.1 m wide and 2.5 m long hanging from the bar, slate blue `#2c3d5e`
> with a gold `#d8b062` border at the top and a gold mark (a half sun with seven short rays above three stacked bars), a frayed hem
> (alpha-tested), modelled with gentle folds, **≤ 800 triangles**, enough rows to bend (at least 8 down its length). Both PBR,
> **one 1024² set** each (`basecolor` with alpha for the cloth, `normal` OpenGL, `orm`), plus a **256² `sway` mask** for the cloth
> (black along the top edge, white at the hem). Metres, +Y up, the cloth facing **+Z**; the post's origin on the ground at its centre,
> **the cloth's origin at the middle of its top edge**. Transforms applied, no animation, uncompressed `.glb`. Original; no real
> heraldry, no logos.

## 6. The Old Stands (`stands_*`)

Where it goes: outside the arena's east and west walls (x = ±30 to ±37), along its 64 m length, standing on a rock footing that drops
into the void.

> **Make an original modular amphitheatre stand for a real-time game, at console quality: the old stone tiers round an outdoor court at
> the top of a world of sunlit stone islands ("Stonerise").** Modules on a 0.5 m grid: `stands_tiers_4` (4 m of three tiers, each 2.2 m
> deep and 0.85 m higher than the last, worn seat edges, moss in the joints, a few blocks missing), `stands_stair_2` (a 2 m stair cut
> through the tiers), `stands_end` (the tiers' end, stepping down), `stands_footing_4` (4 m of the rock the tiers stand on, dropping
> 7 m into the void, ragged underneath). Each **≤ 5,000 triangles**, the Stonerise kit's two 2048² trim sheets, ≤ 3 materials. Metres,
> +Y up, the tiers facing **+Z** (toward the court), origin at the module's front-bottom-left corner. Transforms applied, no animation,
> uncompressed `.glb` per module. Original; no stadium branding.

## 7. Floating rock islands (`float_rock_l`, `float_rock_m`, `float_rock_s`)

Where it goes: in and beyond the voids, 40–140 m to the sides of the path, from 46 m below the decks to 15 m above them; a few deep in
the drops between the islands. They are scenery only.

> **Make three original floating rock islands for a real-time game, at console quality, for a world of sunlit stone islands over a sea
> of cloud ("Stonerise").** Each is a chunk of layered limestone with a grassy, mossy top and a jagged underside tapering to a point,
> a few roots and loose stones hanging under it: large (about 18 m across, 22 m top to tip), medium (9 m, 11 m), small (4 m, 5 m).
> **≤ 4,000 / 2,500 / 1,200 triangles**, sharing **one 2048² rock set** (`basecolor`, `normal` OpenGL, `orm`) with the grass top as an
> alpha-tested `moss_grass` material (≤ 2 materials each). **Plus a hand-made card (impostor) for each**, for 150 m and beyond (a
> 512² `basecolor` with alpha on a single quad). Metres, +Y up, origin at the **centre of the top surface**. Transforms applied, no
> animation, uncompressed `.glb`. Original.

## 8. Highland trees (`tree_pine`, `tree_oak`)

Where it goes: the wide places' outer margins (the field and the arena) and the islands' edges, 3.6–5 m tall today. They sway in the
engine, driven by the sway mask.

> **Make two original trees for a real-time game, at console quality, for a windy highland world of sunlit stone ("Stonerise"):** a
> wind-bent pine (6 m, its crown leaning one way, roots gripping a rock) and a broad, low stone-oak (5 m, a wide crown, a twisted trunk).
> Each **≤ 6,000 triangles at LOD0**, **plus a hand-made card (impostor)** for far away. Maps: **1024² bark set** (`basecolor`, `normal`
> OpenGL, `orm`), **2048² leaf atlas with alpha** (alpha-tested cards), and a **256² `sway` mask** (black at the trunk's base, white
> at the leaf tips). Materials `bark`, `leaves` (≤ 2). Metres, +Y up, origin at the **base of the trunk on the ground**. Transforms
> applied, no animation, uncompressed `.glb`. Original.

## 9. Ground life (`clutter_*`)

Where it goes: along every lane's edges and round the columns' feet, many times (we instance them).

> **Make an original set of small ground clutter for a real-time game, at console quality, for a world of sunlit stone islands
> ("Stonerise"):** `clutter_grass_tuft_a/b` (a clump of short highland grass, 40–60 cm), `clutter_moss_clump` (a cushion of moss on a
> stone, 50 cm), `clutter_rubble_a/b` (a few fallen flagstones and chips, 1 m across), `clutter_flowers` (small pale-yellow wild flowers
> in grass, 40 cm). Each **≤ 600 triangles**, all sharing **one 1024² atlas** (`basecolor` with alpha, `normal` OpenGL, `orm`) and a
> **256² `sway` mask** (black at the base, white at the tips). ≤ 2 materials for the set. Metres, +Y up, origin at the centre of the base
> on the ground. Transforms applied, no animation, uncompressed `.glb` per piece. Original.

## 10. The high ground on the horizon (`far_spire`)

Where it goes: far ahead to the north beyond the hub, seen from World 1 the whole climb: the "high ground" the partner says is theirs
once they fly ("Look up. The high ground is ours now.").

> **Make an original distant landmark for a real-time game, at console quality: a tall spire of pale stone rising out of a sea of cloud,
> with smaller islands stepping up toward it, in a hopeful fantasy world ("Stonerise").** About 180 m tall, seen from 300 m and further:
> broad, clear silhouette, layered stone, green ledges, a faint warm light near the top. **≤ 8,000 triangles**, **one 2048² set**
> (`basecolor`, `normal` OpenGL, `orm`), plus a **hand-made card (impostor)** at 1024². Metres, +Y up, origin at the centre of its base.
> Transforms applied, no animation, uncompressed `far_spire.glb`. A concept painting of it from a stone causeway. Original.

---

## What we do with each delivery (not the art agent's job)

Gate on arrival (`scripts/probes/art-plan/asset-audit.mjs`: triangles, materials, maps and sizes against the table above); the LODs and
KTX2 maps from `scripts/art/lod-build.mts` (LOD1 ~50 %, LOD2 ~25 %, maps 1024² / 512², phones load LOD1 at most); the credit in
`lib/credits/credits.ts` and a `CREDITS.md` in `public/models/story/stonerise/` (`by: 'The owner, made with Grok (xAI)'`); placement
at the stand-in's exact place, scale and footprint from `lib/babylon/adventure/world/art/stonerisePlan.ts`, so no path, collider, spawn
or story trigger moves; the phone row `adventure-story` re-measured upright and sideways (worst of 3 runs) before it ships; before/after
pictures from the game's own cameras.

---

## Appendix A — queued for Chapter 2, not World 1: the childhood court (`home_court`)

The coordinator's World 1 brief named "the childhood courts and neighbourhood the hero rises from". In the game as the owner approved it,
those are **Chapter 2's world** (Stormside Courts: "the childhood courts in a storm", STORY-PROPOSALS §1.4 and §3; "Chapter 2 starts on
the childhood courts"), and Chapter 2 is approved as an outline but **not built**. World 1 is Stonerise. The prompt is here so it is
ready when Chapter 2 is built; the look reference is the set painting SET-01 (the park court), the layout the Ch. 2 District greybox.

> **Make an original small neighbourhood park basketball court for a real-time game, at console quality: the court a kid grew up on,
> sunny and quiet, a little run-down but loved.** A half court of cracked, patched asphalt (15 × 14 m) with faded lines, a chain-link
> fence round three sides (3 m, one section sagging, a gate), **one bent rim** on a steel pole with a weathered board, a wooden bench,
> a drinking fountain, a light pole, weeds in the cracks, a few leaves. Split into: `home_court_ground` (≤ 5,000 tri), `home_court_hoop`
> (≤ 3,000), `home_court_fence_4` module (≤ 2,000, alpha-tested mesh), `home_court_bench`, `home_court_fountain`, `home_court_light`
> (≤ 1,500 each). Shared 2048² trim sheets (`basecolor`, `normal` OpenGL, `orm`), ≤ 3 materials for the set. Metres, +Y up, the hoop
> facing **+Z**, origin at the centre of the court's baseline on the ground. Transforms applied, no animation, uncompressed `.glb` per
> piece. A concept painting at mid-morning. Original: no team names, logos, sponsors or real places' signs.
