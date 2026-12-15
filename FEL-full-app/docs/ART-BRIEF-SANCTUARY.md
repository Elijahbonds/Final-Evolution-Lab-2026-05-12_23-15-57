# Art brief: the Sanctuary's hero models, for the owner's 3D art agent (lane/env-sanctuary, 2026-12-05)

**Owner, 2026-12-05** (chat, relayed by the coordinator): *"The models and the environments still need big updates. For just about every
game mode. Story mode, Venice, the sanctuary, etc."* Picks: **worlds first** (Story World 1, Venice and the Sanctuary in parallel), and
**build now + the owner's art agent**: we build the garden in-engine now (light, sky, haze, materials, set dressing, life) from code and
CC0 files, and the art agent makes the hero models from this brief; we swap each one in as it arrives.

**How to use this file.** Each numbered item below is a **"Paste to the art agent"** block, in priority order. Copy one whole block,
send it, and put what comes back in `~/Claude/inbox/art/<YYYY-MM-DD>-sanctuary-<item>/` with a short `README.txt` (what it is, which
item it answers). An agent lane takes it from there (`docs/ART-BRIEF-CONSOLE-GRADE.md` §0 "Hand-over" and §5 "Acceptance"). Every
block repeats the shared rules, so each works alone. Nothing is sent anywhere by an agent.

**The world, in its own words.** The Sanctuary is the partner's home: a walled garden where your creature and the ones you have met
live, wander, nap, eat fruit off the trees and come running when you arrive. Mostly fantasy, real heart, hopeful. A calm late-morning
place: soft warm sun, a painted sky, long grass and flower beds, a clear pond fed by a little spring, an old tree on the hill behind it
all. It should feel cared-for and lived-in, handmade, a little magical (crystals that glow, blossoms that shine), never busy and never
spooky. Benchmarks are a feel only: no other game's names, characters, buildings or layouts are used or described.

**Names are placeholders** (owner, 2026-12-01: "Keep placeholders for now"). The file names below are working ids, not names for the
player. **Palette:** the placeholder tints stay (owner, 2026-12-01 round 2: "Keep placeholder tints") — the shelter's roof red
`#9f1239`, the beds' yellow `#fcd34d`, the crystals' violet `#a78bfa`, the three fruit red `#e11d48`, blue `#3b82f6`, gold `#f59e0b`.
Design to those hues; the owner can move them later.

---

## 0. The rules every file follows (from `docs/ART-BRIEF-CONSOLE-GRADE.md` §0, §3, §6)

| Rule | Value |
|---|---|
| Format | glTF 2.0 binary `.glb`, one model per file, **uncompressed** (no Draco, no meshopt, no KTX2: we compress) |
| Units and axes | **metres**, **+Y up**, the front faces **+Z**; all transforms applied (scale 1, rotation 0) |
| Pivot / origin | **at the base, centred on the footprint, on the ground (y = 0)** unless the item says otherwise |
| Materials | PBR metallic-roughness; **at most 3 materials per model** (one is best); names `<item>_<surface>` (e.g. `oldtree_bark`) |
| Maps | PNG inside the `.glb`: `basecolor` (sRGB), `normal` (tangent space, **OpenGL, green up**), `orm` (R occlusion, G roughness, B metal). 2048² for a hero, 1024² for a prop, unless the item says otherwise |
| Foliage | alpha-tested leaf cards on a **2048² leaf atlas with alpha**; plus a **256² grey `sway` mask** (black where nothing moves — trunk base, stems' feet — white at the leaf tips) |
| Far view | trees and the landmark also come with a **hand-made card (impostor)**: one quad, its own 1024² picture with alpha |
| Animations | **none in the file** (the breeze is ours, in the shader, read from the sway mask) |
| Names | letters, digits, `_` and `-` only |
| LODs | you make **LOD0 only**. Our pipeline (`scripts/art/lod-build.mts`) makes LOD1 (~50 %, maps to 1024²) and LOD2 (~25 %, 512²) and the phone loads only those |
| Where it lands | `public/models/props/sanctuary/<id>.glb` (+ `<id>.lod1.glb`, `<id>.lod2.glb` written by the pipeline) |
| Licence | the owner's own artwork, made with Grok (xAI) on the owner's account; original designs only, no likeness of any existing game, creature, character, logo or place |

**The garden's fixed layout** (`lib/sanctuary/layout.ts`; +z is north, the gate is south at z = −30): a 60 × 60 m walled garden; the
round feeding plaza in the centre (7 m radius); fruit trees round it at 11.5 m; the half court north-west; the pond north-east (centre
17, 17, radius 7); the climb wall east; the sand pit west; the rest shelter south (x −6..6, z −27..−20); crystals here and there. **Where
a model stands in a place a body walks, its footprint and height must match the solid already there** (the game's colliders are fixed
boxes; the art never changes where anyone can walk). The items below give each footprint.

---

## 1. The old tree — the garden's landmark (first)

**Why first:** it is the one thing you see from the gate, over the plaza, on every visit; today it is a placeholder built from code
(`lib/sanctuary/art/gardenArt.ts` `heartTree`: a flared trunk, four limbs, lumpy crown masses, glowing blossoms).

**Where it goes:** past the north fence, on the slope, at (3, 47), its foot about 3 m up the hill. No collider (out of bounds).

> **Paste to the art agent:**
>
> **Make an original, ancient, gentle fantasy tree for a cosy creature garden in a family-friendly real-time 3D game, at console
> quality.** It stands alone on a grassy hill behind the garden and is the first thing you see when you arrive. About **30 m tall**,
> crown about **24 m across**, a broad, slightly leaning trunk about **3 m thick at the base** with big roots gripping the slope, four
> or five great limbs, and a full, soft crown of leaves in layered masses. Small pale-pink and gold blossoms are scattered through the
> crown and **glow softly** (put the glow in an emissive map, only on the blossoms). Mossy bark, a hollow at the base big enough for a
> small creature to sleep in. Hopeful and warm, never spooky.
> **Spec:** one `.glb`, `oldtree.glb`, **LOD0 ≤ 20,000 triangles**, pivot at the trunk's base centre on y = 0, metres, +Y up, front +Z,
> transforms applied, no animations, uncompressed. Three materials: `oldtree_bark` (2048² `basecolor`, `normal` OpenGL, `orm`),
> `oldtree_leaves` (alpha-tested leaf cards, 2048² leaf atlas with alpha + `normal` + `orm`), `oldtree_bloom` (small, with an
> `emissive` map). A 256² grey **`sway` mask** (black at the trunk and limbs, white at the leaf tips). Also a **far card**:
> `oldtree_card.png`, 1024² with alpha, the tree seen from the front. Original design; no likeness of any existing tree, game or
> place.

---

## 2. The rest shelter — where the creatures sleep (creature home)

**Today:** four posts, a flat red roof of two boards, eight yellow discs for beds (`lib/sanctuary/view.ts`), a plank deck under it (this
lane). **It must keep the footprint and the colliders:** the four posts' centres at (±5.6, −26.6) and (±5.6, −20.4), each post inside
0.4 × 0.4 m and at least 3.2 m tall; everything else is above head height (≥ 2.4 m) or flat on the floor (≤ 0.12 m), so nobody
bumps into anything that is not a post.

> **Paste to the art agent:**
>
> **Make an original open-sided rest shelter for a cosy creature garden in a family-friendly real-time 3D game, at console quality,**
> where small friendly creatures curl up to nap. Footprint **12 m wide (x) × 7 m deep (z)**, open on all sides. Exactly **four** sturdy
> round wooden posts, one at each corner, their centres at **x ±5.6 m, z ±3.1 m** from the middle, each **no thicker than 0.4 m** and
> **3.2 m to the eaves**. A soft, thick **thatched roof** over all of it (its lowest edge ≥ 2.4 m up), with a deep red ridge cap and
> trim (`#9f1239`). Under it: a plank floor 3 cm high, and **eight round nests** of straw and soft cloth (about 1.1 m across, under
> 0.12 m tall) in yellows (`#fcd34d`), their centres at x, z from the middle: (−4, 0), (−1.5, −1), (1.5, −1), (4, 0), (−2.8, 1.5),
> (2.8, 1.5), (0, 1), (0, −2) (the game's sleeping spots; +z is the side open to the garden). Four little paper lanterns hang from the eaves (≤ 300 triangles each, a warm `emissive`).
> **Spec:** `shelter.glb`, **LOD0 ≤ 6,000 triangles** in total, pivot at the floor's centre on y = 0, metres, +Y up, front (the open
> side to the garden) +Z, transforms applied, no animations, uncompressed. One 2048² texture set (`basecolor`, `normal` OpenGL, `orm`)
> shared by all of it, and an `emissive` for the lanterns. Separate nodes named `post_0`..`post_3`, `roof`, `floor`, `nest_0`..`nest_7`,
> `lantern_0`..`lantern_3`. Original design.

---

## 3. The fruit trees — three kinds, one per fruit

**Today:** the Kenney CC0 kit's low-poly trees, tinted green by this lane, with primitive fruit spheres hung in the crown. Six trees round
the plaza (`FRUIT_TREES` in `layout.ts`), two of each fruit. **Collider:** a 0.7 × 0.7 m trunk box, solid to 6 m: the trunk must fit
in it from the ground to 2.4 m, and the crown must start above 2.4 m (you stand under it to pick fruit).

> **Paste to the art agent:**
>
> **Make three original small fantasy fruit trees for a cosy creature garden in a family-friendly real-time 3D game, at console
> quality**, one for each fruit: a **red** fruit tree (`#e11d48`), a **blue** fruit tree (`#3b82f6`) and a **gold** fruit tree
> (`#f59e0b`). Each about **7 m tall**, a crown about **6 m across** that starts **at least 2.4 m up** (people stand under it), a single
> trunk **no thicker than 0.6 m** up to 2.4 m. Each kind has its own leaf shape and bark, all three clearly from the same gentle,
> painterly garden. Three **empty nodes** named `fruit_0`, `fruit_1`, `fruit_2` in the crown where the fruit hangs (the game hangs its
> own fruit there). No fruit in the model.
> **Spec:** `fruittree_red.glb`, `fruittree_blue.glb`, `fruittree_gold.glb`, **LOD0 ≤ 6,000 triangles each**, pivot at the trunk's
> base on y = 0, metres, +Y up, front +Z, transforms applied, no animations, uncompressed. Two materials each: bark (1024²
> `basecolor`, `normal` OpenGL, `orm`) and leaves (alpha-tested cards, 2048² leaf atlas with alpha + `normal`). A 256² `sway` mask each,
> and a 1024² far card each. Original designs.

---

## 4. The pond and the spring — water features

**Today:** a disc of water (this lane: clear PBR water with a moving surface, rings, reeds and stones from code), a stone torus for a
rim, flat lily pads, a heap of code stones with a falling sheet of water (`SPRING` in `lib/sanctuary/art/plan.ts`). The pond is a circle
of radius 7 m at (17, 17); nobody can walk into it. **Everything in this item stays inside that circle** (the rim stones' outer edge at
r ≤ 7.0 m), so it needs no collider.

> **Paste to the art agent:**
>
> **Make an original garden pond kit for a cosy creature garden in a family-friendly real-time 3D game, at console quality.** Pieces:
> (a) a **ring of rim stones**, mossy, rounded, set into the water's edge, for a round pond **14 m across** (the stones' outer edge on
> a 7.0 m radius, their tops no more than 0.35 m above the grass), as **8 arc pieces** that tile round the circle; (b) **a little spring**:
> a heap of mossy boulders about **2.3 m across and 1.5 m tall**, with a smooth stone lip the water spills over, and the water's shape
> modelled as a separate thin mesh (we animate it); (c) **lily pads** in three sizes (0.5–0.9 m) and **two lotus flowers**, pale pink
> and white; (d) **a reed clump** and **a cattail clump**, 1.2–1.6 m tall, as alpha cards; (e) **two stepping-stone shapes** (flat,
> 0.5 m) to sit in the shallows.
> **Spec:** one `.glb` per piece: `pond_rim_arc.glb`, `spring.glb` (nodes `spring_rocks`, `spring_water`), `lily_pad_s/m/l.glb`,
> `lotus.glb`, `reeds.glb`, `cattails.glb`, `stepstone_a/b.glb`. **LOD0:** the rim arc ≤ 2,500, the spring ≤ 6,000, each lily, lotus or
> stepping stone ≤ 600, each reed clump ≤ 800 triangles. Pivot at the base on y = 0 (the rim arc's pivot at the pond's centre), metres,
> +Y up, transforms applied, no animations, uncompressed. One shared 2048² set (`basecolor`, `normal` OpenGL, `orm`) for the stones and
> the spring; one 1024² alpha atlas for the lilies, lotus and reeds, with a 256² `sway` mask. Original designs.

---

## 5. The garden kit — the small things that make it lived-in

**Today:** this lane's code-built tufts, five-colour flower heads on stems, the kit's bushes and rocks. **All of it is ground cover on
walkable grass: every piece ≤ 0.6 m tall** (bodies walk through it; there is no collider and there must not need to be one).

> **Paste to the art agent:**
>
> **Make an original garden ground-cover kit for a cosy creature garden in a family-friendly real-time 3D game, at console quality.**
> All low, soft and walk-through: (a) **four grass tufts** (0.25–0.5 m), (b) **six flowering plants** (0.25–0.55 m) in soft pinks,
> butter yellow, white, lavender, sky blue and apricot, each a small clump with leaves, (c) **two clover and moss patches** (flat,
> 1–2 m across), (d) **three small garden stones** (≤ 0.25 m), (e) **a fallen-petal decal** and **a leaf-litter decal** (flat, alpha),
> (f) **a butterfly**: body and two wings as separate quads (we flap them), 0.12 m wingspan, in four wing patterns.
> **Spec:** one `.glb` per piece (`tuft_a..d.glb`, `flower_a..f.glb`, `clover_a/b.glb`, `pebble_a..c.glb`, `decal_petals.glb`,
> `decal_leaves.glb`, `butterfly.glb` with nodes `body`, `wing_l`, `wing_r`). **LOD0 ≤ 400 triangles each** (they are drawn by the
> hundred). Every piece ≤ 0.6 m tall, pivot at its base on y = 0, metres, +Y up, transforms applied, no animations, uncompressed. All of
> them share **one 2048² alpha atlas** (`basecolor` with alpha, `normal` OpenGL) and one 256² `sway` mask. Original designs.

---

## 6. The feeding plaza set (creatures eat here)

**Today:** a flat stone disc (CC0 cobbles from this lane), a stone ring, a primitive basket of fruit. **Colliders:** the basket's box is
1.4 × 1.4 m, 0.7 m tall, at the centre; the plaza disc is 14 m across and 8 cm high.

> **Paste to the art agent:**
>
> **Make an original round feeding plaza for a cosy creature garden in a family-friendly real-time 3D game, at console quality:** a
> **14 m** stone disc, worn smooth, of fitted pale stones with moss in the joints and a low kerb round its edge (8 cm above the grass,
> walk-over), and in the middle a **big woven fruit basket** (1.4 m across, 0.7 m tall) with low feeding bowls round its foot (all
> inside a 1.4 m square). No fruit in the model (the game places it).
> **Spec:** `plaza.glb` (nodes `disc`, `kerb`) **LOD0 ≤ 4,000 triangles**, `basket.glb` **≤ 2,500 triangles**, pivots at the centre on
> y = 0, metres, +Y up, transforms applied, no animations, uncompressed. One 2048² set for the plaza, one 1024² set for the basket
> (`basecolor`, `normal` OpenGL, `orm`). Original designs.

---

## 7. Crystals and the climb wall (the magic and the play)

**Today:** six violet crystal clusters of code cones (`CRYSTALS` in `layout.ts`: each a 1.2 × 1.2 m solid, 1.2–2.0 m tall) and five
stepped stone ledges (`climbLedges`: boxes, each 0.55 m higher than the last). **Their footprints and heights are colliders: match them
exactly.**

> **Paste to the art agent:**
>
> **Make (a) three original glowing crystal clusters and (b) a stepped rock climbing wall for a cosy creature garden in a family-
> friendly real-time 3D game, at console quality.** (a) Each cluster grows from a mossy stone base that fits a **1.2 × 1.2 m** square,
> **1.3 m, 1.6 m and 2.0 m tall**, soft violet (`#a78bfa`) and faintly glowing from inside (emissive), with smaller shards around the
> foot, all inside the square. (b) A climbing wall of **five stacked stone ledges**, each **0.55 m** higher than the one below, the top
> one 2.75 m: we send the exact box sizes with the order (`climbLedges()` in `lib/sanctuary/layout.ts`); each ledge's walkable top must
> be flat and level and exactly its box's top, with natural rock sides and a few hand-holds.
> **Spec:** `crystal_a/b/c.glb` **LOD0 ≤ 1,500 triangles each** (one 1024² set + `emissive`), `climbwall.glb` **≤ 5,000 triangles**
> (one 2048² set), pivots at the base on y = 0, metres, +Y up, transforms applied, no animations, uncompressed. Original designs.

---

## 8. The fence and the gate

**Today:** two plain rails and a post every 3 m round the garden, a half-ring arch over the gate (south, 4.4 m wide). **Collider:** the
fence band is the outer 1 m of the garden, 3 m high: the fence must stand inside it.

> **Paste to the art agent:**
>
> **Make an original garden fence and gate arch for a cosy creature garden in a family-friendly real-time 3D game, at console
> quality:** a low, friendly wooden fence (posts 1.3 m tall, two rails at 0.55 m and 1.05 m) with climbing roses and ivy on some
> sections, as a **3 m straight section**, a **corner post**, and a **gate arch** 4.4 m wide and 3.4 m tall with a woven top and
> flowers, the gate itself open. All of it fits within a band 1 m deep.
> **Spec:** `fence_section.glb` (≤ 1,200 triangles), `fence_corner.glb` (≤ 400), `gate_arch.glb` (≤ 4,000), pivots at the base on
> y = 0 (a section's at its left post), front +Z, metres, +Y up, transforms applied, no animations, uncompressed. One shared 1024² set
> (`basecolor`, `normal` OpenGL, `orm`) and the ground-cover atlas (§5) for the roses and ivy. Original designs.

---

## What we do with each delivery (not the art agent's job)

Gate checks (`docs/ART-BRIEF-CONSOLE-GRADE.md` §5: counts, maps, names), the LOD chain and KTX2 maps
(`scripts/art/lod-build.mts`), the far cards wired as impostors past ~60 m, the sway from the mask (`lib/sanctuary/art/shaders.ts`
`SwayPlugin`), the credit (`lib/credits/credits.ts`, `public/models/props/sanctuary/CREDITS.md`), each model behind an `art.sanctuary*`
switch whose 0 is the code-built placeholder, the frozen-frame before/after at both profiles, and the phone measured inside the
garden's budget. The colliders never change: a model that does not fit its footprint goes back with the numbers.
