# Art brief: Venice, the hub (lane/env-venice, 2026-12-05)

**Owner, 2026-12-05** (chat, relayed by the coordinator): *"The models and the environments still need big updates. For just about every
game mode. Story mode, Venice, the sanctuary, etc."* His picks: build in-engine now (light, sky, water, materials, set dressing, life)
with code and CC0 files, and **his 3D art agent makes the hero models from a brief per world**; we swap them in as they arrive.

This is Venice's brief. It follows `docs/ART-BRIEF-CONSOLE-GRADE.md` (the shared rules: §0 the file rules, §3 the world budgets, §3.1
the district kit, §5 acceptance, §6 the LOD chain) and only adds what Venice needs. The plan is `docs/PLAN-ART-10PHASE.md`, phase 7.

**How to use this file.** The models are in **priority order**. Each has a **"Paste to the art agent"** block: copy the whole block,
fill in nothing (every number is already in it), and send it. The blocks repeat the shared rules on purpose so each one works alone.
Everything outside the blocks is for us.

**The look we want, in Venice's own words.** A sun-bleached beach park at the end of the afternoon. Wide sand running down to a long,
slow Pacific swell; a pale concrete boardwalk and a bike path between the sand and a row of small, scruffy, colourful shops; tall,
thin palms leaning a little from years of sea wind; four outdoor courts behind chain-link, painted blue and worn grey at the key; a
wooden pier running out over the surf; lifeguard towers on stilts every couple of hundred metres. Paint that has faded in the salt and
sun, hand-painted shop signs, rust at the bolts, sand blown up against every kerb. Lived in, warm, a little rough, never dirty. No real
business names, no real logos, no real place's signs, no other game's buildings or layouts.

---

## 0. What Venice has today, and what each delivery replaces

| Piece | Today (measured from the shipped files) | Replaced by |
|---|---|---|
| Shop row | `public/models/props/venice/env2/venice_boardwalk_kit.glb`: 1,044 triangles, baked into one row behind Court 3 | **1. The boardwalk shop kit** |
| Palms | `props/venice/env2/palm_hero_lod0/1/2.glb` (3,848 / 904 / 158 triangles, hand-made LODs); the Kenney CC0 `tree_palmShort` in the planters | **2. The palm family** |
| Lifeguard tower | none | **3. The lifeguard tower** |
| The boat landing and the pier | placeholder boxes painted by vertex colour (`lib/adventure/venice/coastDoorView.ts`: one mesh) | **4. The pier kit** |
| Benches, bins, lamps, bikes, racks | procedural boxes and cylinders (`courtsDressing.ts`), the Kenney CC0 planter | **5. The boardwalk furniture kit** |
| The story gate | placeholder boxes (`storyDoorView.ts`) | **6. The Lamplit Gate** (the owner's name, 2026-12-03) |
| Sky, sea, sand, concrete, light | ours: done in-engine by this lane (`art.venice*` knobs), CC0 Poly Haven ground sets on desktop | nothing to make |

**The phone is the hard limit.** The `venice_hub` phone row is at **66 of 66 draws** and **84 of 88 MB** of textures (2026-12-02). Every
piece below is built so it can be **merged and instanced**: a whole kit on one or two trim sheets and at most three materials, so a
street of twenty shops is two or three draws, not twenty. A delivery that needs its own material per piece cannot ship on a phone.

---

## 1. The boardwalk shop kit (first)

The single biggest change a player sees: the row of shops along the boardwalk is what every hub camera has behind the courts.

**Spec (from ART-BRIEF-CONSOLE-GRADE §3 and §3.1):**

| Rule | Value |
|---|---|
| Pieces | modular, on a **0.5 m grid**: ground-floor shop front (3 widths: 4 m, 6 m, 8 m), upper-floor wall with and without windows, corner, side wall, parapet / roof edge, flat roof cap, an awning (striped canvas, roll-out, 2 widths), a roll-up shutter (open and closed), a hand-painted sign board (3 widths, **blank**: we paint the names), an outdoor menu board, a vendor stall (a table, a canopy, crates) |
| Size | a two-storey row 7–8 m high; ground floor 3.5 m; shop fronts set 0.3 m back from the wall plane |
| Triangles | **≤ 5,000 a module** (most should be far under: a wall ≤ 800, a front ≤ 3,000); the vendor stall ≤ 3,000 |
| Materials | **at most 3 for the whole kit**: `venice_trim_a` (walls, stucco, trim, roof), `venice_trim_b` (shop fronts, shutters, awnings, signs, wood), `venice_glass` (the shop windows: we shade it) |
| Textures | two **2048² trim sheets** (`basecolor` sRGB, `normal` OpenGL, `orm`), shared by every module; the window glass uses none |
| Colour | faded pastels (coral, mint, sand-yellow, sky-blue, white), weathered by the trim sheet, **not** one paint per module: we tint the walls per shop in the engine (keep the wall areas a light neutral in the sheet, the trims and signs in their own colours) |
| Pivot and facing | origin at the **front-bottom-left corner**, on y = 0; **fronts facing +Z**; metres, +Y up, transforms applied |
| Names | file `public/models/props/venice/shopkit.glb` with one node per module: `shop_front_4m`, `shop_front_6m`, `shop_front_8m`, `wall_upper`, `wall_upper_window`, `corner`, `side_wall`, `parapet`, `roof_cap`, `awning_3m`, `awning_5m`, `shutter_open`, `shutter_closed`, `sign_board_2m`, `sign_board_3m`, `sign_board_4m`, `menu_board`, `vendor_stall` |
| LODs | the art agent makes **LOD0 only**; our pipeline makes `.lod1` (~50 %) and `.lod2` (~25 %), and the phone loads LOD1 at most (§6) |

### 1.1 Paste to the art agent: the boardwalk shop kit

> **Make an original modular building kit for a sunny seaside boardwalk for a real-time game, at console quality: a row of small,
> scruffy, colourful two-storey beach shops.** Faded pastel stucco and painted wood, salt-weathered, hand-made, lived in, never dirty.
> Modules on a 0.5 m grid, all in ONE uncompressed `.glb` named `shopkit.glb`, one node per module, named exactly: `shop_front_4m`,
> `shop_front_6m`, `shop_front_8m` (ground-floor fronts 3.5 m tall, the glass set 0.3 m back), `wall_upper`, `wall_upper_window`,
> `corner`, `side_wall`, `parapet`, `roof_cap`, `awning_3m`, `awning_5m` (striped canvas on a frame), `shutter_open`,
> `shutter_closed` (roll-up metal), `sign_board_2m`, `sign_board_3m`, `sign_board_4m` (painted boards, **blank, no text**),
> `menu_board`, `vendor_stall` (a table, a striped canopy, crates). Each module ≤ 5,000 triangles (walls well under 1,000, fronts
> under 3,000). The whole kit uses **at most three materials**: `venice_trim_a` (walls, trim, roofs), `venice_trim_b` (fronts,
> shutters, awnings, signs, wood) and `venice_glass` (window panes only, no texture). The two trim materials share two **2048²** trim
> sheets, PNG: `basecolor` (sRGB), `normal` (OpenGL, green up) and `orm` (red = ambient occlusion, green = roughness, blue = metal).
> Keep the big wall areas a light neutral in the sheet (they are tinted per shop in the game); trims, shutters, awnings and signs
> carry their own colours. Each module's origin at its **front-bottom-left corner** on the floor (y = 0), **fronts facing +Z**,
> metres, +Y up, all transforms applied, no animations, no compression. Also send **one concept painting of a street built from the
> kit** at golden hour. Original design only: **no brand names, no logos, no real business or place names, no text anywhere**.

---

## 2. The palm family

Venice's skyline is its palms. The hand-made `palm_hero` set is the model to follow (three hand-made LODs); this adds the two shapes
that make a real beach read: very tall thin fan palms in loose rows, and fat date palms in the planters and by the courts.

**Spec (ART-BRIEF-CONSOLE-GRADE §3, "Tree and palm"):**

| Rule | Value |
|---|---|
| Species (shapes only, no botany needed) | `palm_fan_tall`: a 18–24 m thin, slightly leaning trunk with a small round fan crown and a skirt of dry fronds; `palm_date`: a 6–9 m thick, textured trunk (cut frond bases in a diamond pattern) with a big full crown of feathery fronds; `palm_young`: a 2.5–3.5 m planter palm |
| Variants | two of each (a straighter and a leaning one) |
| Triangles | **≤ 6,000 at LOD0** each; **plus a hand-made card (impostor) LOD** for far away (two crossed quads or a camera-facing card, ≤ 50 triangles) |
| Textures | a **1024²** bark set (`basecolor`, `normal`, `orm`) shared by all trunks; a **2048²** frond atlas with alpha (`basecolor` with alpha, `normal`, `orm`), shared by all crowns |
| Wind | a **256²** greyscale `sway` mask per atlas: black at the trunk and the frond bases, white at the frond tips (the engine sways the tips) |
| Materials | `palm_trunk`, `palm_frond` (the same names the shipped palms use: our sway shader finds them by name), `palm_card` for the impostor |
| Pivot | the trunk's foot centre on y = 0; metres, +Y up, transforms applied |
| Names | `public/models/props/venice/palm_fan_tall_a.glb`, `palm_fan_tall_b.glb`, `palm_date_a.glb`, `palm_date_b.glb`, `palm_young_a.glb`, `palm_young_b.glb`; inside each: the meshes `trunk`, `crown`, `card` |

### 2.1 Paste to the art agent: the palm family

> **Make six original palm trees for a real-time beach scene, at console quality, each its own uncompressed `.glb`.** Two very tall,
> thin fan palms 18–24 m tall with small round fan crowns and a skirt of dry brown fronds (`palm_fan_tall_a.glb` straight,
> `palm_fan_tall_b.glb` leaning ~8°); two thick date palms 6–9 m tall with diamond-patterned trunks of cut frond bases and big full
> crowns of long feathery fronds (`palm_date_a.glb`, `palm_date_b.glb`); two young palms 2.5–3.5 m tall for planters (`palm_young_a.glb`,
> `palm_young_b.glb`). Each ≤ 6,000 triangles, built as three meshes: `trunk`, `crown` (alpha-tested frond cards) and `card` (a
> hand-made far-distance impostor of the whole tree, two crossed quads, ≤ 50 triangles). Materials named exactly `palm_trunk`,
> `palm_frond` and `palm_card`. All six share ONE 1024² bark texture set and ONE 2048² frond atlas (with alpha), PNG: `basecolor`
> (sRGB; the atlas with alpha), `normal` (OpenGL, green up), `orm` (red AO, green roughness, blue metal); the impostor cards use a
> 1024² render of each tree in the same atlas style. Also a 256² greyscale `sway` mask for the frond atlas: black at the frond bases,
> white at the tips. Origin at the trunk's foot centre on the ground (y = 0), metres, +Y up, transforms applied, no animations, no
> compression. Sun-bleached greens and dry browns, the look of palms that have lived in sea wind for decades. Original, no reference
> to any real park or game.

---

## 3. The lifeguard tower

The one landmark every beach camera wants: a small hut on stilts with a ramp, painted bright, facing the sea. It goes on the sand
between the courts and the water, where the hub camera looks from the court gate; later one every ~150 m along the beach.

**Spec (ART-BRIEF-CONSOLE-GRADE §3, "Hero prop"):**

| Rule | Value |
|---|---|
| Shape | a square hut ~3 × 3 m on four stilts, its floor 2.2 m up, a slanted roof, a wraparound deck with a rail, a ramp down to the sand on the land side, big windows on three sides facing the sea, a rescue board and a red rescue buoy hung on the rail, a flag pole |
| Size | about 4.5 m tall overall; the ramp 6 m long |
| Triangles | **≤ 3,000** (a hero prop) |
| Material | **one**: `venice_tower`, one **1024²** set (`basecolor`, `normal`, `orm`); the windows painted dark in the texture, not glass |
| Variants | the same mesh, three colourways in the texture is NOT needed: we tint it in the engine (keep the walls white/light in the map, the trims in colour) |
| Pivot | the centre of the hut's footprint on the sand (y = 0); **the windows (the sea side) face +Z**, the ramp runs toward −Z |
| Names | `public/models/props/venice/lifeguard_tower.glb`, one mesh `tower` |

### 3.1 Paste to the art agent: the lifeguard tower

> **Make an original beach lifeguard tower for a real-time game, at console quality: one uncompressed `.glb` named
> `lifeguard_tower.glb`, one mesh named `tower`, ≤ 3,000 triangles.** A small square hut about 3 × 3 m raised on four timber stilts,
> its floor 2.2 m above the sand, a slanted roof, a narrow wraparound deck with a rail, big windows on three sides, a ramp 6 m long
> down to the sand at the back, a rescue board and a round rescue buoy hung on the rail, and a short flag pole on the roof. About 4.5 m
> tall overall. Painted wood, sun-faded, sand at the stilts' feet. ONE material named `venice_tower` with ONE 1024² texture set, PNG:
> `basecolor` (sRGB), `normal` (OpenGL, green up), `orm` (red AO, green roughness, blue metal); paint the windows dark in the texture
> (no glass mesh); keep the walls white in the texture and the trims in colour (the game tints the walls). Origin at the centre of
> the hut's footprint on the sand (y = 0), **the windows facing +Z** (the sea), the ramp toward −Z, metres, +Y up, transforms applied,
> no animations, no compression. Original design: **no text, no logos, no agency markings, no real beach's numbering**.

---

## 4. The pier kit

The boat to the coast leaves from a placeholder jetty (`coastDoorView.ts`); the hub's layout has a pier to the south
(`lib/adventure/venice/layout.ts`, district `pier`). One modular wooden pier kit builds both: the short landing now, the long pier when
its district opens.

**Spec (ART-BRIEF-CONSOLE-GRADE §3.1, a district kit):**

| Rule | Value |
|---|---|
| Pieces | `deck_6m` (a 6 × 4 m span of planks on two crossbeams), `deck_end` (the pier head, 8 × 8 m), `piling_pair` (two round timber pilings 0.4 m across, 8 m long so they reach down into the water), `rail_6m` (a timber rail, 1.1 m), `lamp_post` (a pier lamp, 4 m), `steps_down` (stairs to the water), `bench_pier`, `bollard`, `ladder` |
| Snap | 0.5 m grid; the deck top at **y = 0.5 m** above the module origin (the landing's walk height today); spans join end to end along **+X** |
| Triangles | ≤ 5,000 a module (most far under: a deck span ≤ 1,200, a rail ≤ 600) |
| Materials | **2**: `pier_wood` (decks, pilings, rails, benches) and `pier_metal` (lamps, bolts, bollards, ladder), sharing one **2048²** trim sheet (`basecolor`, `normal`, `orm`) |
| Pivot | each module's origin at its start edge, centre line, on the deck's underside plane minus 0.5 m (so the deck top is at y = 0.5) |
| Names | `public/models/props/venice/pierkit.glb`, one node per piece, named as above |

### 4.1 Paste to the art agent: the pier kit

> **Make an original modular wooden pier kit for a sunny ocean beach, for a real-time game, at console quality: ONE uncompressed
> `.glb` named `pierkit.glb`, one node per piece, named exactly** `deck_6m` (a 6 m long, 4 m wide span of weathered planks on two
> crossbeams), `deck_end` (an 8 × 8 m pier head), `piling_pair` (two round timber pilings 0.4 m across and 8 m long, with barnacles
> and green weed in the bottom metre), `rail_6m` (a 1.1 m timber rail), `lamp_post` (a 4 m pier lamp, painted metal), `steps_down`
> (stairs down to the water), `bench_pier`, `bollard`, `ladder`. Each piece ≤ 5,000 triangles (a deck span about 1,200, a rail about
> 600). Spans join end to end along **+X** on a 0.5 m grid; the deck's top surface at y = 0.5 m above each piece's origin; the origin
> on the piece's start edge at its centre line. Two materials only: `pier_wood` and `pier_metal`, sharing ONE 2048² trim sheet, PNG:
> `basecolor` (sRGB), `normal` (OpenGL, green up), `orm` (red AO, green roughness, blue metal). Sun-bleached silver-grey wood, rusted
> bolts, salt stains. Metres, +Y up, transforms applied, no animations, no compression. Original design: no signs, no text, no logos,
> no real pier.

---

## 5. The boardwalk furniture kit

What fills the empty concrete: today's benches, bins and poles are code-built boxes. One kit, one trim sheet, so all of it is a few
instanced draws.

**Spec (ART-BRIEF-CONSOLE-GRADE §3, "Hero prop"):**

| Piece | Triangles | Notes |
|---|---|---|
| `bench_slat` | ≤ 1,500 | a 3.2 m slatted wooden bench on cast-iron legs (today's bench is 3.2 × 0.45 m, seat 0.48 m: keep it) |
| `bin_round` | ≤ 800 | a round slatted litter bin with a dome lid, 1 m tall |
| `lamp_boardwalk` | ≤ 1,500 | a 4.5 m lamp post with a round globe |
| `light_court` | ≤ 2,000 | a 9 m court light pole with a two-lamp head (today's procedural pole stands at each court corner) |
| `bike_rack` | ≤ 800 | a 3 m wave-shaped steel rack |
| `bike_cruiser` | ≤ 3,000 | a beach cruiser bicycle, parked (kickstand down), wide handlebars, a front basket |
| `parasol` | ≤ 1,200 | a beach umbrella 2.4 m across, closed and open variants, striped canvas |
| `picnic_table` | ≤ 1,500 | a weathered wooden picnic table |
| `surfboard_rack` | ≤ 2,000 | a timber rack with four boards in it |
| `drinking_fountain` | ≤ 800 | a concrete pedestal fountain |
| `bollard_concrete` | ≤ 300 | a round concrete bollard |

| Rule | Value |
|---|---|
| Materials | **2**: `venice_furniture` (everything solid) and `venice_canvas` (parasol and awning cloth, double-sided), sharing ONE **2048²** trim sheet (`basecolor`, `normal`, `orm`) |
| Pivot | each piece's footprint centre on y = 0; long pieces (bench, rack) run along **+X**; the bench's front faces +Z |
| Names | `public/models/props/venice/furniture.glb`, one node per piece, named as in the table |

### 5.1 Paste to the art agent: the boardwalk furniture kit

> **Make an original kit of beach-boardwalk street furniture for a real-time game, at console quality: ONE uncompressed `.glb` named
> `furniture.glb`, one node per piece, named exactly:** `bench_slat` (a 3.2 m slatted wooden bench on cast-iron legs, seat 0.48 m
> high, ≤ 1,500 triangles), `bin_round` (a round slatted litter bin with a dome lid, 1 m, ≤ 800), `lamp_boardwalk` (a 4.5 m lamp post
> with a round globe, ≤ 1,500), `light_court` (a 9 m court floodlight pole with a two-lamp head, ≤ 2,000), `bike_rack` (a 3 m
> wave-shaped steel rack, ≤ 800), `bike_cruiser` (a parked beach cruiser bicycle, kickstand down, wide bars, a front basket,
> ≤ 3,000), `parasol_open` and `parasol_closed` (a striped beach umbrella 2.4 m across, ≤ 1,200 each), `picnic_table` (≤ 1,500),
> `surfboard_rack` (a timber rack holding four boards, ≤ 2,000), `drinking_fountain` (≤ 800), `bollard_concrete` (≤ 300). Two
> materials only: `venice_furniture` (every solid piece) and `venice_canvas` (the parasol cloth, double-sided), sharing ONE 2048² trim
> sheet, PNG: `basecolor` (sRGB), `normal` (OpenGL, green up), `orm` (red AO, green roughness, blue metal). Sun-faded paint, worn
> wood, a little rust. Each piece's origin at its footprint centre on the ground (y = 0), long pieces along +X, the bench's front
> facing +Z, metres, +Y up, transforms applied, no animations, no compression. Original: **no text, no logos, no brand marks** (a
> bicycle with no maker's name).

---

## 6. The Lamplit Gate (the story gate)

The owner named it on 2026-12-03 ("The Lamplit Gate"). Today it is a placeholder: two stone posts, a lintel and a violet glow
(`storyDoorView.ts`). It stands on the east sand facing the courts; the player walks through its ring to open the story.

**Spec (ART-BRIEF-CONSOLE-GRADE §3, "Hero prop"):**

| Rule | Value |
|---|---|
| Shape | an old stone archway, weathered and sand-scoured, two lamps on iron brackets either side, a carved keystone, vines; inside the arch a flat panel where the engine draws the glow (a separate mesh `gate_glow`, a simple quad, no texture) |
| Size | the opening **4.8 m wide** and **4.6 m high** (today's frame: posts 2.4 m either side of the centre line, lintel at 4.6 m); the posts ~0.7 m square |
| Triangles | ≤ 3,000 for the stonework, the glow panel 2 triangles |
| Materials | `gate_stone` (one 1024² set: `basecolor`, `normal`, `orm`), `gate_glow` (no texture: we shade it) |
| Pivot | the centre of the opening on the ground (y = 0); the arch's face toward **+Z** |
| Names | `public/models/story/lamplit_gate.glb`, meshes `gate` and `gate_glow` |

### 6.1 Paste to the art agent: the Lamplit Gate

> **Make an original, slightly magical old stone archway standing alone on a beach, for a real-time game, at console quality: one
> uncompressed `.glb` named `lamplit_gate.glb`.** Two weathered, sand-scoured stone posts about 0.7 m square, a lintel with a carved
> keystone, an opening exactly **4.8 m wide and 4.6 m high**, a lamp on an iron bracket on each post, a few vines. Mesh `gate`
> (≤ 3,000 triangles, ONE material `gate_stone`, ONE 1024² set, PNG: `basecolor` sRGB, `normal` OpenGL green up, `orm` red AO / green
> roughness / blue metal), plus a separate flat quad filling the opening named `gate_glow` (2 triangles, material `gate_glow`, no
> texture: the game makes it glow). Origin at the centre of the opening on the ground (y = 0), the arch's face toward +Z, metres, +Y
> up, transforms applied, no animations, no compression. Hopeful and old, like a doorway into a story. Original: no text, no symbols
> of any real religion, brand or game.

---

## 7. What we do with each delivery (not the art agent's job)

1. The owner drops it in `~/Claude/inbox/art/<YYYY-MM-DD>-venice-<piece>/` with a short `README.txt` (ART-BRIEF-CONSOLE-GRADE §0).
2. A lane checks it against §5 of the shared brief (counts with `scripts/probes/art-plan/asset-audit.mjs`; names, pivots, facing).
3. The pipeline (`scripts/art/lod-build.mts`) makes `.lod1` / `.lod2`, converts the maps to KTX2 and writes the finished files to the
   paths above; the credit goes in `lib/credits/credits.ts` (`by: 'The owner, made with Grok (xAI)'`, `licence: "Owner's own artwork"`,
   `status: 'first-party'`) and a `CREDITS.md` beside the files.
4. The set code swaps the placeholder for the model behind the art knob it belongs to, **merged and instanced** (a kit = a few draws),
   and the phone row `venice_hub` is re-measured (3 runs upright and sideways, the worst frame) before it ships on phones.
5. Nothing moves the walk: every collider, walk-up ring and path stays where `lib/adventure/venice/hubSolids.ts` and `layout.ts` put
   it. A model that would stand in a walk is placed elsewhere, never the walk moved.

`assumption:` the file paths under `public/models/props/venice/` and `public/models/story/` (the shared brief's table names those
folders); the shop kit's three-material cap and the furniture kit's two (this lane's, from the phone row's 66-draw ceiling).
