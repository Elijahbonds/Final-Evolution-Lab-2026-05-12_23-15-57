# Outfits brief: the first four outfits

**For:** the owner's 3D art agent. **From:** the owner's decision card, 2026-12-26. Asked: "The scripted Wayfarer Coat is a real
garment but short of your bar (flat cloth, stiff skirt, torn armpit with arms raised). How do we get outfits at the bar?" Owner:
**"Art agent builds, coat stays as placeholder."**

Writing this file into the repository is the send. No agent posts it anywhere; the owner hands it to the art agent.

**What this covers, in the order to make it:**

1. **Wayfarer Coat** (high-fantasy adventurer). First, because a scripted version exists to measure against (section 4.2).
2. **Tip-Off Set** (pro athletic).
3. **First Form** (anime fighter).
4. **After Hours** (streetwear).

Each is one whole outfit, made twice: once for the male kit body and once for the female kit body.

**What it does not cover:** the starter kit, hero-one's tailored set, single wearable items, hair, the body itself. The contract for
those is `docs/ART-BRIEF-CONSOLE-GRADE.md`.

**Where every fact here comes from.** The four names are the owner's (decision card 2026-12-26). The contract, the ceilings and the
intake check are read from `docs/OUTFITS.md`, `scripts/art/outfitCheck.ts` and `lib/outfits/registry.ts`. The coat's numbers are the
ones measured in the game's renderer (`docs/OUTFITS.md` §9). Anything the owner has not approved is marked `[PLACEHOLDER]` and listed
in section 9. **This brief invents no outfit name, no piece name a player would read, and no story.**

---

## 1. The bar

The owner's words (2026-12-26): the clothes must **"beat the best-looking modern games."** High-fantasy RPG outfits, anime
arena-fighter outfits and the top basketball sim's apparel are named as **the quality bar only**.

- **Originals only.** Every outfit is an original Final Evolution Lab design. A named game is a bar to clear, **never a reference
  to copy**: no outfit, character, costume, silhouette, logo, emblem, lettering, pattern or name taken from any game, show, film,
  team, league or brand. No real brand marks. No text baked into any map.
- **Each family has its own silhouette language.** A player must be able to tell the four apart as black shapes, at phone size,
  before any colour is on them. Section 4 says what each family's shape is built from. If two of them read alike in silhouette, one
  is wrong.
- **Console grade.** Sculpted or simulated cloth baked down to the game mesh. Folds that follow gravity and the body under them.
  Cloth, leather, rubber, knit and metal read as different surfaces. Seams, hems and edges that have thickness.
- **Reads at phone size.** Most players see the outfit on a phone, the body a few centimetres tall. The silhouette, the two main
  colours and the trim line must read there. Detail that only reads in a close-up is welcome and is not the test.
- **Family-friendly.** Nothing revealing, nothing gory, no weapons modelled on the outfit.

---

## 2. What an outfit is, and what is fixed

| Fact | Source |
|---|---|
| An outfit is **one finished, tailored set**, not freely mixed pieces. It has colour and trim choices. | owner 2026-12-26, "The clothes and the Closet" |
| The four first families are pro athletic, high-fantasy adventurer, anime fighter and streetwear. | owner 2026-12-26 |
| The names are **Tip-Off Set**, **Wayfarer Coat**, **First Form** and **After Hours**. | owner 2026-12-26 |
| The body has **22 bones and gains none**. Cloth motion is "a sway in the renderer, no rig change". | owner 2026-11-13, restated 2026-12-26 |
| The scripted Wayfarer Coat stays in the game as a placeholder until an art file replaces it. | owner 2026-12-26 |

| Name | Outfit id (file and code name; never shown to a player) | Family |
|---|---|---|
| Tip-Off Set | `athletic_first` | pro athletic |
| Wayfarer Coat | `adventurer_first` | high-fantasy adventurer |
| First Form | `fighter_first` | anime fighter |
| After Hours | `streetwear_first` | streetwear |

---

## 3. The contract every file meets

This is `docs/OUTFITS.md` §4 and §5, restated. Where the two differ, `scripts/art/outfitCheck.ts` is the authority, because it is
what runs.

### 3.1 Bodies

- Two files per outfit: one fitted to **`fel-kit-male.glb`**, one fitted to **`fel-kit-female.glb`**. Fit each to that body's own
  mesh. **Do not fit to the joints:** the female kit's skeleton is not where her mesh is (found while cutting the scripted coat).
- The female file is fitted to the default female rig (`v0`). A re-rigged female body needs its own fit.
- T-pose, metres, +Y up, facing +Z, transforms applied.

### 3.2 Files, names and where they go

- `<outfitId>-male.glb` and `<outfitId>-female.glb`, lower case. Uncompressed `.glb`: **no** Draco, meshopt or KTX2, **no**
  animations.
- They are placed in `FEL-full-app/public/models/outfits/<outfitId>/`, beside a `CREDITS.md` (section 3.8) and the colour masks
  (section 3.6).
- **Phone files are made here, not by you.** The LOD chain, the smaller maps and the `.mobile.glb` are the game team's work.

### 3.3 Skin

- One skin, with exactly these 22 joints and no others: `Hips, Spine, Spine1, Spine2, Neck, Head, LeftShoulder, LeftArm,
  LeftForeArm, LeftHand, RightShoulder, RightArm, RightForeArm, RightHand, LeftUpLeg, LeftLeg, LeftFoot, LeftToeBase, RightUpLeg,
  RightLeg, RightFoot, RightToeBase`.
- Every primitive has normals, UVs, joints and weights. At most four influences a vertex.
- The one exception being built, for skirts and other long hanging cloth, is in section 5.4. Read it before you add a bone.

### 3.4 Meshes, materials and triangle ceilings

Each garment is its own mesh. The names are checked; the Closet's colour does not land on any other material name.

| Mesh | Material | LOD0 triangles, at most |
|---|---|---|
| `Kit_tops_<outfitId>` | `jersey.<outfitId>` | 8,000 |
| `Kit_coat_<outfitId>` | `jersey.<outfitId>` | 10,000 |
| `Kit_layer_<outfitId>` (a shirt under a coat) | `jersey.<outfitId>` | 4,000 |
| `Kit_shorts_<outfitId>` (any legwear) | `shorts.<outfitId>` | 6,000 |
| `Kit_shoes_<outfitId>` (any footwear, the pair) | `shoes.<outfitId>` | 8,000 |
| `Kit_socks_<outfitId>` | `sock.<outfitId>` | 1,000 |
| `Kit_gloves_<outfitId>` (the pair) | `gloves.<outfitId>` | 2,000 |

**The whole file: at most 26,000 triangles.**

### 3.5 Budgets, and the measured coat as the yardstick

The scripted Wayfarer Coat, measured in the game's renderer on top of the bare body:

| | Triangles | Draws | Maps |
|---|---|---|---|
| Desktop | **16.4k** (16,427 male, 16,438 female) | **1** | base **2048**, normal **2048**, roughness / metal / occlusion **1024** |
| Phone | the same mesh | **1** | three **512** maps |

**The phone ceiling for any outfit: 16,500 triangles, 3 draws, 4.5 MB of textures on the GPU.** The coat sits just under the
triangle line at one draw.

What that means for you:

- Your LOD0 may use the full 26,000. The game team reduces it for phones. **Build so that it can be reduced:** put triangles in the
  silhouette and the places that bend (shoulder, armpit, elbow, hip, knee), not in flat panels; keep hard pieces (buckles, studs,
  eyelets) as separate small shells that can be dropped or merged; no long thin triangles across a hem.
- **Aim for one atlas.** One base map, one normal map and one ORM map for the whole outfit is one draw. Three draws is the ceiling,
  not the goal.
- Maps are powers of two and **at most 2048**. Cloth 2048; footwear and gloves may be 1024 if they have their own set.
- The detail must survive the phone's 512 maps. Judge your bake at 512 before you send it (section 6).

### 3.6 Maps and the colour mask

- `basecolor`: see section 5.5. Painted, in a **neutral light value** where the cloth is dyed by the player, in its own true colour
  where it is not (leather, rubber, raw metal).
- `normal` (OpenGL): the weave, the seams, the stitching and **the folds baked from the sculpt or the simulation**.
- `orm`: occlusion, roughness, metal.
- `sway`, 256², one a garment: black where the garment is held (waistband, shoulders, collar), white where it hangs free (a hem, a
  jersey's tail, a hood).
- **Colour mask**, the same size as the base colour, PNG, RGBA: **R = main, G = second, B = trim, A = metal** (hardware: buckles,
  eyelets, zips, studs). A texel may mix two channels at a boundary. The four sum to 1 where the garment is dyed and to 0 where the
  base colour shows as painted.
  - Name it in the material's `extras.felMask`, or place it beside the file as `<outfitId>-<body>.mask.png`. A file with no mask
    can be worn in one colourway only.
- **Trim regions.** Say in your notes which parts of the mask are the **edge** (piping, binding), the **panel** (a side stripe, a
  yoke, a half) and the **body**. The game offers trim options from those regions. The options each outfit has today
  (`lib/outfits/registry.ts`):

  | Outfit | Trim options |
  |---|---|
  | Tip-Off Set | Edged, Side stripe, Shoulders, Plain |
  | Wayfarer Coat | Edged, Shoulders, Plain |
  | First Form | Edged, Half and half, Plain |
  | After Hours | Edged, Side stripe, Half and half, Plain |

  "Shoulders" puts the trim colour on the yoke. "Plain" draws the trim in the main colour, a little deeper, so the edge still
  reads. Make the yoke, the side panel and the half split clean regions with a clean boundary.

### 3.7 Validation: run this before you send anything

From `FEL-full-app/`:

```
npx tsx scripts/outfit-validate.ts <path>/<outfitId>-male.glb <path>/<outfitId>-female.glb
```

Exit 0 means every file passes. It prints `PASS` or `FAIL` for each file with its triangle count, then each `error:` and `note:`.
It changes nothing. It fails a file for: a wrong file name; more or fewer than one skin; a bone outside the 22 or a missing one;
an animation; Draco, meshopt or KTX2; a mesh not named `Kit_<slot>_<outfitId>`; an unskinned mesh; a primitive with no normals,
UVs, joints or weights; a wrong material name; a missing base, normal or ORM map; a garment or the file over its triangle ceiling;
a map over 2048 or not a power of two. It notes a missing colour mask.

**A pass means the file can be finished here. It does not mean the outfit is at the bar.** Section 6 is the bar.

### 3.8 Credits and licences

- A `CREDITS.md` beside the files, naming **every** source (a scan, a base mesh, a texture, a brush pack, a pattern) and its
  licence.
- Only licences on the game's allow-list ship (`lib/credits/credits.ts`): the owner's own work, our own work, and open licences
  such as CC0. **No NC, no ND, no SA, no personal-use licence, nothing unlabeled.** An asset with no stated licence cannot ship.
- When an outfit is accepted, the game team adds its entry to `lib/credits/credits.ts` from your `CREDITS.md`. If you cannot name a
  source's licence, do not use the source.

---

## 4. The four outfits

The piece lists are the design each outfit was registered with (`docs/OUTFITS.md` §4). They say **what the set is made of**. How it
looks is yours to design, inside section 1. The triangle split is a guide that adds up inside the file's 26,000.

### 4.1 Tip-Off Set (`athletic_first`, pro athletic)

- **The set:** a sleeveless game jersey with deep-cut armholes and a V neck; long loose shorts to the knee with a side panel and an
  inseam gusset; mid-cut court shoes with the sole as its own band of geometry; crew socks.
- **Silhouette language:** the body's own athletic line, shown. A clean, open shoulder; a jersey that hangs straight from the chest;
  shorts wider than the thigh that break at the knee; a shoe with visible volume at the ankle. Light, vertical, fast.
- **Meshes:** `Kit_tops_`, `Kit_shorts_`, `Kit_shoes_`, `Kit_socks_`. Guide: jersey 8,000, shorts 6,000, shoes 8,000, socks 1,000.
- **Must get right:** the armhole (section 5.2), because the arm is bare and nothing hides it. The jersey's hem over the shorts'
  waistband with no body between them in a jump. Loose shorts that are **actually loose**: the stand-in's are 3 cm off the skin and
  read as tights.
- **Do not bake:** a number, a name, a team mark, a league mark, a maker's mark. **Do not bake a sole colour:** the game colours the
  sole band.
- **Swinging pieces:** none.
- **Default colours** (the registered stand-in's; yours to keep or change in the proposal, section 6.4): main `#F4F1EA`, second
  `#B3122B`, trim `#16233F`, metal `#C9CED6`.

### 4.2 Wayfarer Coat (`adventurer_first`, high-fantasy adventurer)

- **The set:** a knee-length travelling coat, open at the front, with a standing collar, a shoulder yoke, turned-back cuffs and two
  back vents; a high-collared quilted shirt under it; a wide belt with one buckle and a strap across the chest; fitted trousers;
  gauntlet gloves; knee boots with a folded top.
- **Silhouette language:** layered and weighted. A long coat line that breaks at the knee; a strong shoulder from the yoke; a waist
  marked by the belt; a diagonal from the chest strap; a heavy boot. It should look like it has been worn on a road.
- **Meshes:** `Kit_coat_`, `Kit_layer_`, `Kit_shorts_` (the trousers), `Kit_gloves_`, `Kit_shoes_` (the boots). Guide: coat 10,000,
  shirt 4,000, trousers 6,000, gloves 2,000, boots 8,000, **trimmed to fit 26,000**.
- **Must get right:** everything in section 5. Each requirement there is a place the scripted coat fell short.
- **Swinging pieces:** the skirt of the coat below the belt, and its two tails below the vents (section 5.4).
- **Default colours:** main `#5B3A21`, second `#2C3A33`, trim `#C9A25A`, metal `#C9A25A`.
- **The placeholder to beat** is in `public/models/outfits/adventurer_first/`. Look at it; do not start from it.

### 4.3 First Form (`fighter_first`, anime fighter)

- **The set:** a wrapped training jacket crossed left over right with a bound edge and elbow-length sleeves; a wide tied sash with
  two hanging ends; loose trousers gathered at the ankle; hand wraps to the knuckles; flat training shoes.
- **Silhouette language:** bold, graphic and asymmetric. A strong V from the crossed front; a wide sleeve opening at the elbow; a
  knot and two sash ends off one hip; trousers that are widest at the knee and close at the ankle. Big simple shapes that hold a
  pose. This is the family that most needs to read as a black shape.
- **Meshes:** `Kit_tops_`, `Kit_shorts_` (the trousers), `Kit_gloves_` (the wraps), `Kit_shoes_`. Guide: jacket 8,000, trousers
  6,000, wraps 2,000, shoes 6,000. The sash is part of the jacket's mesh or a separate shell inside the jacket's count; say which.
- **Must get right:** the crossed front staying closed in a crouch and a jump. Trousers that are **actually loose**, with gathers
  that fold at the ankle. The wraps as wound cloth with thickness, not a painted glove. The sash ends (section 5.4).
- **Not this:** no outfit, uniform, colour block, emblem or hair from any named fighter, series or school.
- **Swinging pieces:** the two sash ends.
- **Default colours:** main `#ECE7DC`, second `#1B2550`, trim `#C8102E`, metal `#C9CED6`.

### 4.4 After Hours (`streetwear_first`, streetwear)

- **The set:** a heavyweight hoodie with a lined hood (worn down), a kangaroo pocket, dropped shoulders and ribbed cuffs and hem;
  loose cargo trousers with a thigh pocket on each side and a drawcord; chunky court shoes.
- **Silhouette language:** volume and weight up top, stacked below. A shoulder line that sits off the body; a hood that reads as a
  mass behind the neck; a hem that blouses over the rib; trousers that stack at a big shoe. Relaxed, heavy, rounded.
- **Meshes:** `Kit_tops_`, `Kit_shorts_` (the trousers), `Kit_shoes_`. Guide: hoodie 8,000, trousers 6,000, shoes 8,000.
- **Must get right:** a hoodie that reads as **heavy** cloth: thick folds at the elbow and above the rib, not ribbing all over. The
  hood down and clear of the head and neck with the head turned. The dropped shoulder with the arms overhead (section 5.2). Pockets
  with real depth and a flap edge.
- **Do not bake:** a logo, a word, a graphic print, a maker's tag.
- **Swinging pieces:** the two hood cords (optional).
- **Default colours:** main `#3D4350`, second `#4A5240`, trim `#E9E4D8`, metal `#C9CED6`.

---

## 5. What the scripted coat could not do: requirements

Two serious scripted passes were made on the Wayfarer Coat. This is the honest list of where it still falls short
(`docs/OUTFITS.md` §9), turned into what a file must do. **They apply to all four outfits wherever the outfit has that feature.**

### 5.1 Drape: sculpted or simulated, then baked down

*What the script did:* the sleeve folds read as ribbing, the cloth is flat, and in a run the back skirt panel balloons with the
trailing leg while the hem stays stiff.

**Required:** sculpt or simulate the drape on the high-poly garment (sleeve, skirt, yoke, hood, trouser leg), then bake it to the
game mesh's normal and occlusion maps. Large folds are in the geometry; small folds and weave are in the normal map. Folds follow
gravity, gather where the body bends, and are different on the two sides. No even, repeating fold pattern.

### 5.2 Armhole, shoulder and armpit: judged with the arms raised

*What the script did:* with the arms overhead the sleeve head tears into a ragged edge at the armpit. The female strap's top end is
torn at the shoulder and her yoke has ragged notches at the shoulder tops.

**Required:** cut the armhole and **paint the shoulder and armpit weights by eye, in the arms-overhead pose**, then check the T-pose
again. In that pose: no torn edge, no skin, no undershirt showing where it should not, no sleeve head collapsing into the chest, no
strap leaving the shoulder. A sleeveless armhole (Tip-Off Set) keeps a clean bound edge all the way round. This is the single most
visible fault in a basketball game, because the arms go overhead on every shot.

### 5.3 The female pattern: fitted by eye

*What the script did:* it fitted the female pattern by casting rays at her mesh. The yoke and strap came out wrong at the shoulder.

**Required:** fit the female file as its own pattern, by eye, on her mesh. Not the male garment scaled or re-projected. Check the
bust, the waist, the shoulder width and the strap's path. Both bodies must look equally tailored.

### 5.4 A skirt with its own bones (the approach being built; naming provisional)

*What the script did:* the coat's skirt is skinned to the hips and thighs, so the legs push it and it never swings. A first try at
hanging separate strips on the game's swing chains drew as flat rigid boards standing off the coat.

**How it stands in the code today.** `lib/babylon/creator/clothes/tailored.ts` draws the outfit as one mesh on **the body's own
skeleton**, and refuses any file that names a joint the body does not have. `scripts/art/outfitCheck.ts` fails a file with a bone
outside the 22. So today a file with skirt bones is **rejected**, on purpose.

**What is being built (owner, 2026-12-26: "Contained version").** Bones that belong to the outfit and to nothing else:

- The outfit's GLB carries a small number of **outfit-private bones** for its hanging cloth, each parented under one of the 22.
- Their names start with **a reserved prefix that the loader reads**. The loader keeps them in a skeleton private to the outfit and
  moves them itself. **Nothing is added to the body's 22-bone rig**, so no clip, no other outfit and no other mode is touched.
- **The prefix, the naming pattern, the chain count and the chain length are provisional.** They are being fixed in the loader now.
  Do not treat any name in this section as final, and ask before you export.

**What to do until the naming is fixed:**

1. In your source file, build the skirt (and sash ends, coat tails, hood cords) **for bones**: clean edge loops running round the
   skirt at even heights, enough of them to bend, and vertical seams where one chain's cloth meets the next.
2. Plan short chains down the cloth, rooted at the belt line, left and right of each vent and of the front opening. Weight the
   cloth to them smoothly, with the top row blending into `Hips` so the belt line does not move.
3. **Deliver the 22-bone file as well**, with the same cloth weighted to `Hips`, `LeftUpLeg` and `RightUpLeg`. It is the file the
   intake command passes today, and it is what the game draws if the private bones are switched off.
4. Keep the bone version ready to export under whatever prefix the loader lands on. That is one rename.

The same rule covers First Form's sash ends, the coat's tails and After Hours' hood cords. If an outfit has no hanging cloth, it has
no private bones.

### 5.5 Hand-painted wear and tone

*What the script did:* the cloth is one even tone with no wear, and the boot-fold tops carry dark blotches from the bake.

**Required:** paint the base map by hand over the bake. Tone variation across each panel; wear and lightening at edges, cuffs,
elbows and knees; darkening and dirt at a hem that would touch the ground; scuffs on leather and rubber; a cleaner, newer look for
Tip-Off Set than for Wayfarer Coat. No bake blotches left in. **The painted variation must survive being dyed:** keep it as value
and saturation changes on a neutral base, so that it reads in every colourway (section 6.4), and keep it out of the colour mask.

### 5.6 Creator bulk: shape keys, or a nearest-body-vertex map

*What the script did:* at Creator girth 1.6 on the neck, chest, belly, arms and legs the coat does not change at all, so a bulked
body looks standard in it, and the thickened neck comes through the collar as ragged skin. Inflating the garment along its normals
was tried and rejected: the buckle became a ball and the seams tore.

**Required, one of the two (say which you delivered):**

- **Bulk shape keys** on the garment that follow the body's bulk, region by region (neck, chest, belly, arms, legs), with hard
  pieces (buckles, studs, soles) moving as rigid pieces rather than swelling; **or**
- **A nearest-body-vertex map:** for every garment vertex, the index of the body vertex it rides on, so the game can add that body
  vertex's bulk to it. Hard pieces are tagged so that they move by their centre only.

`[PLACEHOLDER]` The names of the shape keys and the file format of the map are not fixed. Ask before you export; until then, keep
the data in your source file.

### 5.7 A clean collar at the throat

*What the script did:* the throat shows a black ring between the shirt's band and the chin.

**Required:** every collar, neckband and hood opening closes cleanly against the neck: no dark ring, no gap that shows the inside of
the garment or empty space, with the head level, turned fully left and right, and tipped up for a shot. The inside of a collar is
modelled and painted, not left open. The same holds at cuffs and at the boot top.

### 5.8 The rest of the scripted version's limits

- **Loose means loose.** The script's loosest fit was 3 cm off the skin, so its "loose trousers", "heavy hoodie" and "long shorts"
  all read as close-fitting. Yours have real air in them.
- **Thickness at every edge:** 5 to 8 mm at every hem, collar, cuff and opening. Garments sit 4 to 8 mm off the skin; a layer over
  another sits 6 mm off it.
- **Gloves inside 2,000 triangles for the pair.** The script's cost 6,580, so its adventurer set had none.
- **Clean trim.** The script's trim was a jagged edge. Yours is a clean piped or bound edge in geometry, with a clean mask
  boundary.
- **Nothing through the cloth.** No skin through cloth, and no inner layer through an outer one (the script's shirt showed at the
  coat's waist in a run), in any pose of section 6.1.

---

## 6. Acceptance

A delivery is judged on these, in this order. Send the pictures with the files.

### 6.1 The poses

Each outfit, on each body, is looked at from the front, the side and the back in:

1. **Idle**
2. **Run**
3. **Jump shot**
4. **Crossover**
5. **Landing crouch**
6. **Arms overhead**

In every pose: no torn or ragged edge, no skin or inner layer through the cloth, no cloth ballooning away from a moving limb, no
stiff board where cloth should hang, no collar ring, hems that stay level and thick. Pose 6 is where section 5.2 is passed or
failed.

### 6.2 Both bodies

Everything in 6.1, on the male kit body **and** the female kit body. Neither is the other one scaled.

### 6.3 Phone size

Shrink each picture until the body is about as tall as it stands on a phone in a match, and look again. The four outfits must be
told apart **by silhouette alone**, and each must still show its two main colours and its trim line. Then judge the bake with the
maps reduced to 512: the folds and the weave must still read as cloth.

### 6.4 Four colourways

Each outfit is shown in **four colourways**: its default (section 4) and three more, chosen so that one is light, one is dark and
one is strongly saturated. In all four the hand-painted wear still reads, the trim stays distinct from the main colour, the metal
reads as metal, and nothing painted as leather or rubber has been dyed. `[PLACEHOLDER]` The three extra colourways are yours to
propose; the owner approves them, and none has a name yet.

### 6.5 The numbers

- `npx tsx scripts/outfit-validate.ts` passes on both files (section 3.7).
- Each garment and the file are inside section 3.4's ceilings.
- The outfit is built so that the phone version can reach **16,500 triangles, 3 draws and 4.5 MB** (section 3.5).

### 6.6 What happens after you send it (not your work)

The game team runs Gate 0 on the rig, builds the phone files, registers the outfit under the same id, measures it on both tiers,
runs the clipping probe, shoots the Closet pictures and adds the credits. The outfit is shown to the owner. **The owner's eye is the
last check.** Until an outfit passes it, the Closet's outfits tab stays switched off and the scripted coat stays as the placeholder.

---

## 7. What to send

For each outfit:

- `<outfitId>-male.glb` and `<outfitId>-female.glb` (the 22-bone files that pass the intake command).
- The colour masks, and the `sway` masks.
- `CREDITS.md`.
- Notes: which mask regions are edge, panel and body; which pieces are meant to swing and how you laid out their loops and chains;
  which bulk answer you built (section 5.6); anything you could not meet, said plainly.
- Pictures: the six poses, both bodies, front, side and back; the four colourways; the phone-size sheet with all outfits delivered
  so far side by side as black silhouettes.
- Your source file, kept by you, with the bone version of the hanging cloth and the bulk data ready to export.

---

## 8. Do not

- Do not copy, trace or closely follow any outfit, character or mark from any game, show, film, team, league or brand.
- Do not add a bone to the body's 22, or deliver a file whose only version needs one.
- Do not bake a logo, a word, a number or a print into any map.
- Do not send compressed files, animations or phone versions.
- Do not use a source whose licence you cannot name.
- Do not name anything a player would read. Names are the owner's.

---

## 9. Not decided yet

Each of these is marked `[PLACEHOLDER]` above or is provisional. None of them blocks starting the Wayfarer Coat.

1. The reserved prefix, naming pattern, chain count and chain length for outfit-private bones (section 5.4). Being built now.
2. The names of the bulk shape keys, or the file format of the nearest-body-vertex map (section 5.6).
3. The three extra colourways for each outfit, and whether colourways are named at all (section 6.4).
4. Names for the pieces inside an outfit, if a player is ever shown them. Today a player sees only the outfit's name.
5. Any outfit after these four. No fifth outfit is approved, and none is named.
