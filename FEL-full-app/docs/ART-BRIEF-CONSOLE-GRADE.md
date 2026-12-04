# Art brief: console-grade models for the 3D art agent (lane/art-plan, 2026-12-04)

**Owner, 2026-12-04** (chat, relayed by the coordinator): *"Might need to plan a pass for the art, models and environments. Still
not at the bar. A lot better tho. The models should be console grade."* The owner's 3D art agent (Grok) makes the base models. We
finish them in the repo: rig fixes, LODs, materials and wiring. Every model is built at console grade, and lighter versions for
phones are made **automatically**. The order is players, then courts and arenas, then the story worlds and Venice, then creatures and
partners. The plan that uses this brief is `docs/PLAN-ART-10PHASE.md`. The decisions are in `docs/OWNER-DECISIONS.md` (2026-12-04).

**How to use this file.** Each section has a **"Paste to the art agent"** block. Copy the whole block, fill in the bracketed parts,
and send it. Everything outside the blocks is for us. The blocks repeat the shared rules on purpose, so each one works alone.

**The look benchmark** is the top commercial basketball sim, **for the look only**. No name, character, logo, likeness, arena, UI or
asset of any game is used, copied or described in a prompt. The prompts ask for original work, and they name no game and no real
person.

---

## 0. The rules every file follows

These are what the repo's loaders actually read. They were measured from the shipped files on 2026-12-04 with
`scripts/probes/art-plan/asset-audit.mjs` (see `docs/PLAN-ART-10PHASE.md`, "What is true today").

| Rule | Value | Why (where the repo reads it) |
|---|---|---|
| Format | **glTF 2.0 binary, `.glb`**, one character or prop per file | Babylon's glTF loader; every shipped model is `.glb` |
| Units | **metres**. A person is real height: 1.70–2.05 m for a player | `heroBody.ts`, `athleteRoster.ts` scale by height; the kit male's `Head` joint is at 1.512 m |
| Axes | **+Y up, the model faces +Z** (glTF's own convention), the character's left hand on **+X** | Babylon converts on import; `docs/avatar/AvatarSkeletonSpec.md`'s "forward −Z" is the same model after that conversion |
| Origin | **between the feet, on the floor** (feet at y = 0) | GroundLock and foot planting read the bones against y = 0 |
| Bind pose | **T-pose**: arms straight out, within 5° of horizontal, palms down, legs straight, feet hip-width apart and pointing forward | Measured on `fel-kit-male.glb`: upper arm 1.6° below horizontal. Gate 0 (`lib/babylon/anim/rigNormalize.ts` `gateContainerRig`) rejects a rig it cannot read |
| Transforms | All applied (scale 1, rotation 0) on every mesh; the armature node at identity | Kit packs bind by bone name onto the body's own skeleton |
| Materials | **PBR metallic-roughness**, one material per surface type, **named by the contract below** | `playerIdentity.ts`, `skinShading.ts`, `kit.ts` match materials by name |
| Textures | PNG inside the `.glb` (we convert). Base colour in **sRGB**; normal, roughness, AO and masks in **linear** | glTF |
| Normal maps | **Tangent space, OpenGL convention (green up, +Y)**, baked from a high-poly sculpt | glTF |
| Packed map | **ORM**: red = ambient occlusion, green = roughness, blue = metalness | glTF's own packing (occlusion R, roughness G, metal B) |
| Animations | **None in a model file.** The game drives the body with its own clip library | The clips key the 22 bones by name |
| Compression | **None.** No Draco, no meshopt, no KTX2 in what you hand over. We compress | We keep one clean master |
| Names | Letters, digits, `_` and `-` only. No spaces, no accents | URLs and the material contract |

**The licence line.** Every file under `public/` needs a credit in `lib/credits/credits.ts` (`lib/credits/credits.test.ts` walks every
shipped file). Grok output made on the owner's account is recorded as `by: 'The owner, made with Grok (xAI)'`,
`licence: "Owner's own artwork"`, `status: 'first-party'`, and a folder of new files gets a `CREDITS.md`. `assumption:` (carried over
from `docs/ART-PROMPTS.md`) xAI's terms give the user the output; **the owner confirms this once before the first file lands.**
Every prompt asks for original work, so no third-party likeness, logo or design is in the file.

**Hand-over.** The owner puts each delivery in **`~/Claude/inbox/art/<YYYY-MM-DD>-<asset-type>/`** (outside the repo; the source files
are big and are never shipped as they are), with the source files, the reference sheets and a short `README.txt`: what it is, which
section of this brief it answers, and anything the art agent flagged. An agent lane takes it from there: Gate 0, the pipeline, the LODs,
the credit, and the commit of the **finished** files to the paths below. Nothing is sent anywhere by an agent.
`assumption:` the inbox folder name; the 2026-09-22 models pass used `~/Downloads/Meshy_models_*` the same way.

**Where finished files go in the repo** (written by the pipeline, not by hand):

| Asset | Finished path | LOD files the pipeline writes beside it |
|---|---|---|
| Player body (head, body, eyes, teeth) | `public/models/players/<id>.glb` | `<id>.lod1.glb`, `<id>.lod2.glb`, `<id>.lod3.glb` |
| Garment (top, shorts, shoes, socks) | `public/models/kits/<itemId>.glb` (a kit pack, `docs/BRIEF-WARDROBE.md`) | `<itemId>.lod1.glb`, `<itemId>.lod2.glb` |
| Hairstyle | `public/models/hair/<style>.glb` | `<style>.lod1.glb` (cards thinned) and `<style>.low.glb` (your shell, §1.4) |
| Court and arena pieces | `public/models/courts/<venue>/<piece>.glb` | `<piece>.lod1.glb`, `<piece>.lod2.glb` |
| Crowd body | `public/models/crowd/<name>.glb` (shipped folder) | `<name>.lod1.glb` |
| Story and Venice set pieces | `public/models/story/<id>.glb`, `public/models/props/venice/<id>.glb` | `<id>.lod1.glb`, `<id>.lod2.glb` |
| Creature or partner | `public/models/creatures/<species>-s<stage>.glb` (`docs/ART-PROMPTS.md` §2a) | `-lod1`, `-lod2` |

`assumption:` `players/`, `hair/` and `courts/` are new folder names. The existing folders (`kits/`, `crowd/`, `creatures/`, `story/`)
keep the names `docs/ART-PROMPTS.md` and `docs/BRIEF-WARDROBE.md` gave them.

---

## 1. Players (first)

### 1.0 The rig: the 22-bone FEL skeleton

Every human in the game plays one clip library on one skeleton. The bone names are the project's ABI
(`docs/avatar/AvatarSkeletonSpec.md`): **22 bones, unprefixed, exactly these names, in this hierarchy**
(`lib/babylon/types/avatar.ts` `REQUIRED_BONES`):

```
Hips
├─ LeftUpLeg ─ LeftLeg ─ LeftFoot ─ LeftToeBase
├─ RightUpLeg ─ RightLeg ─ RightFoot ─ RightToeBase
└─ Spine ─ Spine1 ─ Spine2
            ├─ LeftShoulder ─ LeftArm ─ LeftForeArm ─ LeftHand
            ├─ Neck ─ Head
            └─ RightShoulder ─ RightArm ─ RightForeArm ─ RightHand
```

- **Joint positions:** bind to the FEL donor skeleton, the one in `public/models/candidates/fel-kit-male.glb` (`Hips` at 0.958 m, `Head`
  at 1.512 m, `LeftToeBase` 0.14 m in front of `LeftFoot`). A taller or shorter body scales that skeleton; it does not move joints
  to new places. Give the art agent that file as the reference skeleton.
- **Two ways in, both accepted.** (a) **Best:** the body skinned to the donor skeleton, with these names. (b) Unrigged, or rigged to
  any other skeleton (Mixamo's `mixamorig:` names are stripped at load). We then run `scripts/meshy/skin-transfer.py` onto the donor
  skeleton, the route the 2026-09-22 models pass proved on 22 bodies (`docs/PLAN-MODELS-10PHASE.md`, phase 2: a rig with
  `Spine01/Spine02/neck` names in an A-pose is **rejected** by Gate 0, so route (b) re-skins it).
- **Weights:** at most **4 bone influences per vertex**, normalised. Smooth weights at the shoulder, elbow, hip and knee: the game
  measures torn and spiking skin in motion (`athleteRoster.ts` `RETIRED_ATHLETES`: a body with ≥ 300 triangle edges stretched past
  20 cm in a dunk, run or jump shot is retired).
- **Extra bones** (fingers, twist bones) are **allowed and ignored today** (AvatarSkeletonSpec: "ignored, not rejected"). If the art
  agent can, add the **30 finger bones with Mixamo's names** (`LeftHandThumb1–3`, `LeftHandIndex1–3`, `LeftHandMiddle1–3`,
  `LeftHandRing1–3`, `LeftHandPinky1–3`, the same on the right): the owner's finger-and-face lane (2026-11-12, item 10) will use them.
  **No face bones**: the face moves by blendshapes (§1.2). Using extra bones in play is a rig change, which waits for the owner's
  sign-off.
- **One skeleton per character.** Every mesh of one character (head and body, eyes, teeth, hair, garments) is skinned to the same
  armature. Garments delivered separately are skinned to an identical copy of it (same names, same bind).

### 1.1 Head and body

The head and body are **one skinned mesh** (no seam at the neck) with **two materials**: `skin` on the body and `skin.face` on the
head, so the face gets its own full texture set. Eyes, teeth and tongue are separate meshes (§1.3).

| | LOD0 (what you make) | Notes |
|---|---|---|
| Triangles, head + body | **35,000–45,000**, of which the head **≥ 12,000** | today's kit body is 26,756 for the whole base mesh, the head 8,217 of it |
| Topology | quads, clean edge loops round the eyes, mouth, nose, shoulders, elbows, knees and fingers; no n-gons; no overlapping UVs | the loops are what the blendshapes and the elbows bend on |
| UVs | head on its own 0–1 layout; body on its own 0–1 layout; **texel density on the face ≥ 2× the body's** | `skin.face` and `skin` |
| Face maps, 2048² | `basecolor` (no light, no shadow baked), `normal` (pores, wrinkles, lips), `orm` (AO, roughness: oilier nose and forehead, wetter lips, drier cheeks), `thickness` (white = thin: ears, nostrils, eyelids), `cavity` (pores and creases, for the specular) | thickness and cavity are separate PNGs beside the `.glb` |
| Body maps, 2048² | `basecolor`, `normal` (muscle definition, veins, knuckles, nails), `orm`, `thickness` | |
| Skin tones | deliver **one** neutral, mid-tone base colour with no make-up; the game tints it to the player's tone (`playerIdentity.ts` tints the map toward the chosen tone, and keeps a grey version for fantasy tones) | so do not bake a strong hue |
| Material names | **`skin`** (body) and **`skin.face`** (head) | `skinShading.ts` keys on names starting with `skin` |

### 1.2 Face blendshapes (morph targets)

The face is animated by **morph targets**, not bones. Every face mesh (the head, both eyes, the teeth, the tongue, the brows and
lashes) carries **the same names**, so one weight drives all of them together. Names are camelCase, start with a lower-case letter,
and are 24 characters or fewer (`lib/creator/look/faceMorphList.ts`: `^[a-z][A-Za-z0-9]{1,23}$`, at most 64 per face).

1. **Keep the Creator's seven, with these exact names**, because the Closet and the Creator sliders already drive them
   (`lib/babylon/core/faceMorphs.ts`): `faceLong`, `faceRound`, `faceSquare`, `faceHeart`, `faceDiamond`, `jawOpen`, `browRaise`.
2. **The performance set**, so a player can blink, grimace on a dunk, shout after a make and look at the ball. These are the
   industry-standard facial expression names:
   `eyeBlinkLeft`, `eyeBlinkRight`, `eyeSquintLeft`, `eyeSquintRight`, `eyeWideLeft`, `eyeWideRight`,
   `eyeLookUpLeft`, `eyeLookUpRight`, `eyeLookDownLeft`, `eyeLookDownRight`, `eyeLookInLeft`, `eyeLookInRight`, `eyeLookOutLeft`,
   `eyeLookOutRight`, `browDownLeft`, `browDownRight`, `browInnerUp`, `browOuterUpLeft`, `browOuterUpRight`, `jawForward`,
   `mouthClose`, `mouthFunnel`, `mouthPucker`, `mouthSmileLeft`, `mouthSmileRight`, `mouthFrownLeft`, `mouthFrownRight`,
   `mouthStretchLeft`, `mouthStretchRight`, `mouthPressLeft`, `mouthPressRight`, `cheekPuff`, `noseSneerLeft`, `noseSneerRight`.
   That is 34, so 41 with the seven.
3. **Optional, the rest of the 52-name standard set** (`mouthRollLower`, `mouthShrugUpper`, `cheekSquintLeft`, …), up to the cap of
   64. Lip-sync visemes are not needed.
4. Each target is a **full-strength** shape at weight 1. They are additive with each other (a blink and a smile at once look right).
   Eye-look targets turn the iris about 25° to 30°.

### 1.3 Eyes, teeth, tongue, brows and lashes

| Part | LOD0 triangles | Construction | Material name | Maps |
|---|---|---|---|---|
| Eyeballs (×2) | ≤ 1,000 together | a sphere per eye with the iris **dished in** (a concave iris under a clear cornea bulge), skinned 100 % to `Head` | `eyes` | `basecolor` 1024² (sclera with faint veins, the iris in a neutral grey-brown; the game draws the iris colour), `normal` |
| Cornea (×2) | ≤ 400 | a transparent shell over each eye, a little larger than the eyeball, for the wet highlight | `eyes.cornea` | none (we shade it) |
| Tear line and eye shadow | ≤ 400 | a thin strip along each lower lid and a soft shadow shell under the upper lid | `eyes.occlusion` | `basecolor` with alpha, 256² |
| Teeth, gums | ≤ 2,500 | upper and lower rows; the lower row follows `jawOpen` (carry the morph) | `teeth` | `basecolor`, `normal`, `orm` at 512² |
| Tongue | ≤ 500 | carries `jawOpen` | `teeth` (shared) | shared |
| Brows and lashes | ≤ 2,000 | alpha cards following the lids and brow ridge, carrying the eye and brow morphs | `hair.brows` | `basecolor` with alpha, 512² |

### 1.4 Hair

Our engine draws hair as **alpha-tested cards** with a directional highlight, and moves the long parts with a **sway in the renderer**
(the owner's 2026-11-13 rule for cloth, applied to hair: no new bones). So:

- **Cards, not strands, not a solid helmet.** 3–4 layers of strip cards over a **scalp cap** mesh that carries a painted hair-root
  texture, so no skin shows through at a parting. **LOD0: 12,000–20,000 triangles for short and medium styles, up to 35,000 for long
  ones.**
- **Maps (one hair texture set, 2048²):** `basecolor` with **alpha** in the alpha channel (strand clumps, soft tips), `normal`,
  `flow` (the strand direction in the card's tangent space, red-green), and a packed `hairmask` (red = root-to-tip gradient, green = a
  per-card random ID, blue = AO). Neutral dark-brown base colour; the game tints it.
- **Sway mask:** a 256² grey `sway` PNG on the same UVs: black = pinned (roots, the scalp cap), white = free (the tips of long hair,
  braids, ponytail ends). The renderer moves the vertices by this mask.
- **Skinning:** all of it to `Head` only; long hair may also take `Neck` and `Spine2` where it rests on the shoulders.
- **Low version, made by hand:** for each style, a **`low` shell of 1,500 triangles or fewer** (a sculpted solid shape with the hair
  painted on, no alpha) for phones and far players. Card hair does not decimate well, so this one is not automatic.
- **Material name:** `hair.<style>` (for example `hair.braids`), which is how the Closet tints it.

### 1.5 Clothing: jersey, shorts, shoes, socks

Each garment is its own file, a **kit pack** the game already loads (`docs/BRIEF-WARDROBE.md`): one skinned mesh named
`Kit_<slot>_<itemId>` on the 22 bones, with the material named `<slot>.<itemId>`.

| Garment | LOD0 triangles | Maps (2048² unless shown) | Construction |
|---|---|---|---|
| Basketball jersey | ≤ 8,000 | `basecolor` (white or light grey, no print: the game tints and prints), `normal` (mesh weave plus **folds baked from a sculpt**: under the arms, at the waist, at the hem), `orm` | sleeveless, wide armholes, a hem that falls over the shorts; real fabric thickness (5–8 mm) at the hem, collar and armholes; **a second UV map named `decal`** in the layout `lib/babylon/core/jerseyDecals.ts` reads (from `scripts/avatar/mpfb/jersey.py` §4): the chest (20 × 20 cm) filling the left half, the back (25 × 35 cm, between the shoulder blades) filling the right half, the top of each box at the neck, and every other face collapsed to the point (0, 1). `kit.jerseyDecals` prints the player's number and name there |
| Shorts | ≤ 6,000 | same set | long, loose basketball shorts; an inseam panel; a waistband that sits **under** the jersey's hem (the game keeps 6 mm between them, `kit.layerGap`) |
| Shoes (pair) | ≤ 8,000 | `basecolor` 1024², `normal` 1024², `orm` 1024² | the **sole as its own band of geometry** at the bottom (the game splits it off to colour it; **do not bake a sole colour**); laces modelled, tongue and collar with thickness |
| Socks | ≤ 1,000 | shares the shoe's set | crew height, a rib in the normal map |

- **Sway mask** for every garment, as for hair: a 256² `sway` PNG (black at the waistband and shoulders, white at the jersey's tail
  and the shorts' legs). The owner chose **"a sway in the renderer, no rig change"** for cloth (2026-11-13), so a garment never needs a
  bone of its own.
- **Fit:** garments sit 4–8 mm off the skin over the whole donor body in the T-pose; nothing of the body pokes through under a raised
  arm (KIT-FIT-PLAN §9.6's rig measures it) or in a deep crouch.
- **Material names:** `jersey.<itemId>`, `shorts.<itemId>`, `shoes.<itemId>`, `sock.<itemId>`. Without the right name, the Closet's
  colour does not land on it.

### 1.6 What we do with it (not the art agent's job)

Gate 0 on the rig; the face morph names checked against the list above; the maps converted (WebP now; KTX2 if the owner chooses it);
the shading (skin scattering, eyes, hair highlight, cloth sway) wired; the **LOD chain generated** (§6); the credit; the before and after
pictures at both device profiles; and every phone row in `lib/babylon/config/mobileBudget.json` re-measured.

### 1.7 Paste to the art agent: a console-grade player

> **Make one original, realistic adult basketball player as a 3D model for a real-time game, at the quality of a current-generation
> console sports game.** [DESCRIBE THE PERSON: build, height in metres, age range, skin tone family, face shape]. An original person,
> not anyone real, no likeness of any athlete.
>
> **Deliver:**
> 1. `<id>_body.glb`: the head and body as **one skinned mesh**, 35,000–45,000 triangles (the head at least 12,000), quads, clean
>    loops round the eyes, mouth, shoulders, elbows and knees. Two materials: `skin` (body) and `skin.face` (head), each with its own
>    0–1 UV layout; the face at twice the body's texel density.
> 2. In the same file: two eyeballs (concave iris, material `eyes`), two cornea shells (`eyes.cornea`), a tear line and lid shadow
>    strip (`eyes.occlusion`), upper and lower teeth with gums and a tongue (`teeth`), and alpha-card brows and lashes (`hair.brows`).
> 3. **Rig:** skin everything to the 22-bone skeleton in the attached reference file (`fel-kit-male.glb`): bone names exactly
>    `Hips, Spine, Spine1, Spine2, Neck, Head, LeftShoulder, LeftArm, LeftForeArm, LeftHand, RightShoulder, RightArm, RightForeArm,
>    RightHand, LeftUpLeg, LeftLeg, LeftFoot, LeftToeBase, RightUpLeg, RightLeg, RightFoot, RightToeBase`, no prefix. Optional: the
>    30 finger bones with Mixamo's names. No face bones. Max 4 weights per vertex, smooth at every joint.
> 4. **T-pose**, arms within 5° of horizontal, palms down. **Metres, +Y up, facing +Z, feet on y = 0**, all transforms applied.
> 5. **Face blendshapes** on every face mesh, full strength at 1.0, these exact names: `faceLong, faceRound, faceSquare, faceHeart,
>    faceDiamond, jawOpen, browRaise, eyeBlinkLeft, eyeBlinkRight, eyeSquintLeft, eyeSquintRight, eyeWideLeft, eyeWideRight,
>    eyeLookUpLeft, eyeLookUpRight, eyeLookDownLeft, eyeLookDownRight, eyeLookInLeft, eyeLookInRight, eyeLookOutLeft, eyeLookOutRight,
>    browDownLeft, browDownRight, browInnerUp, browOuterUpLeft, browOuterUpRight, jawForward, mouthClose, mouthFunnel, mouthPucker,
>    mouthSmileLeft, mouthSmileRight, mouthFrownLeft, mouthFrownRight, mouthStretchLeft, mouthStretchRight, mouthPressLeft,
>    mouthPressRight, cheekPuff, noseSneerLeft, noseSneerRight`.
> 6. **Textures, PNG, baked from a high-poly sculpt:** face 2048² `basecolor` (neutral mid-tone, no make-up, no lighting baked),
>    `normal` (OpenGL, green up: pores, fine wrinkles, lips), `orm` (red AO, green roughness: oilier T-zone, wetter lips, blue
>    metal = 0), `thickness` (white where light passes: ears, nostrils, eyelids), `cavity`. Body 2048² `basecolor`, `normal`
>    (muscle, veins, knuckles, nails), `orm`, `thickness`. Eyes 1024² `basecolor` + `normal`; teeth 512² set; brows and lashes 512²
>    with alpha.
> 7. Glb with the textures embedded and the separate `thickness` and `cavity` PNGs beside it, **uncompressed** (no Draco, no KTX2),
>    **no animations**, plus a turnaround render (front, side, back, three-quarter) and a face close-up.
>
> **Look:** photoreal, athletic, natural skin with visible pores and subtle colour variation, believable eyes with a wet highlight.
> Original design. No logos, no text, no tattoos of real brands, no likeness of a real person.

### 1.8 Paste to the art agent: a hairstyle

> **Make one original hairstyle for the real-time basketball player above: [STYLE, e.g. short twists / braids to the shoulders /
> a high-top fade / a ponytail].** Built as **alpha-tested hair cards** in 3–4 layers over a **scalp cap** mesh with a painted
> hair-root texture, fitted to the attached head (`<id>_body.glb`). LOD0 12,000–20,000 triangles (up to 35,000 for long styles).
> Skinned to the `Head` bone only (long hair may also use `Neck` and `Spine2`). Material named `hair.<style>`.
> Textures 2048², PNG: `basecolor` with strand alpha in the alpha channel (neutral dark brown, the game tints it), `normal` (OpenGL),
> `flow` (strand direction, red-green), `hairmask` (red root-to-tip, green random per card, blue AO). Plus a 256² grey `sway` mask on
> the same UVs: black at the roots, white at the free tips. **Also make a `low` version**: one solid sculpted shell of 1,500 triangles
> or fewer with the hair painted on, no alpha, same skinning. Metres, +Y up, facing +Z, T-pose head, no animations, uncompressed `.glb`.
> Original; no logos.

### 1.9 Paste to the art agent: the court kit (jersey, shorts, shoes, socks)

> **Make an original basketball kit for the real-time player above, as four separate skinned garments** fitted to the attached body
> (`fel-kit-male.glb`, and again for `fel-kit-female.glb`), each skinned to the same 22-bone skeleton (names as given), T-pose,
> metres, +Y up, facing +Z, all transforms applied, no animations, uncompressed `.glb`:
> 1. `Kit_tops_<itemId>`: a sleeveless basketball jersey, wide armholes, the hem falling over the shorts, real fabric thickness (5–8 mm)
>    at the hem, collar and armholes; ≤ 8,000 triangles; material `jersey.<itemId>`. **A second UV map named `decal`**: the chest
>    (20 × 20 cm) filling its left half, the back (25 × 35 cm, between the shoulder blades) filling its right half, the neck at the
>    top of each, every other face collapsed to the point (0, 1). The game prints the number and name there.
> 2. `Kit_shorts_<itemId>`: long, loose basketball shorts with an inseam panel, the waistband sitting under the jersey; ≤ 6,000
>    triangles; material `shorts.<itemId>`.
> 3. `Kit_shoes_<itemId>`: a pair of basketball shoes, laces modelled, **the sole as its own band of geometry** (no sole colour baked);
>    ≤ 8,000 triangles; material `shoes.<itemId>`.
> 4. `Kit_socks_<itemId>`: crew socks; ≤ 1,000 triangles; material `sock.<itemId>`.
>
> Every garment sits 4–8 mm off the skin; nothing of the body shows through in a raised-arm or deep-crouch pose. Textures, PNG,
> **white or light grey with no print and no logo** (the game tints and prints them): 2048² `basecolor`, `normal` (OpenGL; fabric weave
> **plus natural folds baked from a sculpt** under the arms, at the waist and the hem), `orm`; shoes 1024². Plus a 256² grey `sway`
> mask per garment: black at the waistband and shoulders, white at the jersey's tail and the shorts' legs. Original design, no
> brand marks.

---

## 2. Courts and arenas

What exists is in `docs/PLAN-ART-10PHASE.md` ("What is true today"). The hoops courts today are outdoor (Venice and the other
locations), and the hoop is one 97,233-triangle scan with the pole, board, rim and net in one mesh and one material.

| Piece | LOD0 budget | Maps | Construction and names |
|---|---|---|---|
| Hoop: stanchion and padding | ≤ 6,000 tri | 2048² `basecolor`, `normal`, `orm` | its own mesh, `court.stanchion` |
| Backboard | ≤ 1,500 tri | the frame shares the stanchion set; the glass has none | glass panel `court.glass` (we shade it: reflection and transparency), the frame and the shot-clock box `court.board` |
| Rim | ≤ 2,500 tri | shares the set | `court.rim`, with **eight net hooks** as separate small loops; the rim centre at 3.05 m |
| Net | ≤ 3,000 tri | 512² `basecolor` with alpha, `normal` | **12 cords** modelled as a real diamond mesh, top ring 0.46 m across, 0.45 m long, as its own mesh `court.net`, with a `sway` mask (black at the hooks, white at the bottom) |
| Ball | ≤ 4,000 tri | 1024² `basecolor`, `normal` (pebbled leather, seams), `orm` | `ball.<style>`, 0.24 m across (size 7) |
| Indoor floor | the court plane is ours | **tileable** 2048² `basecolor`, `normal`, `orm` of maple boards at real plank width (5–6 cm), plus a 2048² `wear` mask | we lay the lines and the logos on top (no lines baked into the wood) |
| Outdoor court | ours | tileable 2048² sets: weathered asphalt, painted acrylic court surface, chain-link fence | the same rule: lines and logos are ours |
| Arena bowl (seats, rails, tunnels, scoreboard) | ≤ 60,000 tri for the whole bowl at LOD0, in **modules** (a seat block, a stair, a rail, a tunnel mouth, a scoreboard) of ≤ 5,000 each | one or two 2048² trim sheets shared by every module | modules repeat, so the bowl is a few merged draws |
| Crowd bodies | ≤ 8,000 tri each, 12 bodies | **one shared** 2048² `basecolor` atlas for all twelve, `normal` optional | on the 22-bone rig, **arms skinned to the arm bones** (today's crowd cannot clap: `docs/ART-PROMPTS.md` §5b), seated and standing T-pose variants not needed (the game seats them) |
| Courtside people (a referee, a coach, a photographer, two bench players) | ≤ 40,000 tri | as §1.1 | the full player spec, so they share the rig and clips |

### 2.1 Paste to the art agent: the basketball hoop and ball

> **Make an original, realistic basketball hoop and ball for a real-time game, at console quality, as separate meshes in one `.glb`
> (the hoop) and a second `.glb` (the ball).** Metres, +Y up, the backboard facing +Z, the base on y = 0, transforms applied, no
> animations, uncompressed. The hoop: a padded steel stanchion (`court.stanchion`, ≤ 6,000 triangles), a glass backboard 1.83 × 1.07 m
> with a steel frame and a small shot-clock box on top (the glass as its own flat mesh `court.glass`, the frame `court.board`,
> ≤ 1,500 triangles), an orange rim with its centre at 3.05 m and eight small net hooks (`court.rim`, ≤ 2,500), and a white net of
> 12 cords as a real diamond mesh, 0.46 m across at the top and 0.45 m long (`court.net`, ≤ 3,000, its own mesh). Textures, PNG,
> 2048² `basecolor`, `normal` (OpenGL), `orm` (red AO, green roughness, blue metal) shared by the stanchion, frame and rim; the net
> 512² with alpha; plus a 256² grey `sway` mask for the net (black at the hooks, white at the bottom). The ball: 0.24 m across,
> ≤ 4,000 triangles, 1024² `basecolor`, `normal` (pebbled grain and black seams), `orm`; material `ball.classic`. No logos, no text,
> no brand marks.

### 2.2 Paste to the art agent: an indoor arena

> **Concept and 3D modules for an original indoor basketball arena for a real-time game, at console quality.** A 28 × 15 m maple
> court in a bowl of about 8,000 seats in two tiers, a centre-hung scoreboard, tunnel mouths at the corners, a press row, LED ribbon
> boards between the tiers, and a lighting truss over the court. Its own identity, no team, league or brand marks, no real arena.
> **Deliver:** a concept painting from the main broadcast angle and from courtside; then the bowl as **modules** (`seat_block`,
> `stair`, `rail`, `tunnel`, `ribbon_board`, `scoreboard`, `truss`, `press_table`), each ≤ 5,000 triangles, the whole bowl ≤ 60,000,
> sharing one or two 2048² trim sheets (`basecolor`, `normal`, `orm`); and a **tileable** 2048² maple floor set (`basecolor`,
> `normal`, `orm`, plus a `wear` mask), boards at a real 5–6 cm width, **no lines or logos on the wood**. Metres, +Y up, transforms
> applied, uncompressed `.glb`, no animations.

### 2.3 Paste to the art agent: crowd bodies

> **Make 12 original, diverse adult basketball fans for a real-time game's crowd**, each a separate `.glb`, ≤ 8,000 triangles, casual
> clothes in varied colours, no team logos, no text, no real people. All twelve share **one** 2048² `basecolor` atlas (and optionally
> one `normal`). Each is skinned to the 22-bone skeleton in the attached file, names exactly as listed, **with the arms skinned to the
> arm bones** so they can clap and cheer. T-pose, metres, +Y up, facing +Z, feet on y = 0, no animations, uncompressed.

---

## 3. Story worlds and Venice

| Piece | LOD0 budget | Maps | Rules |
|---|---|---|---|
| Building or set module | ≤ 5,000 tri | shared 2048² trim sheets per district (`basecolor`, `normal`, `orm`) | modular, snaps on a 0.5 m grid; ≤ 3 materials for a whole district |
| Hero prop (a lifeguard tower, a food stall, a bench, a lamp) | ≤ 3,000 tri | the district's trim sheet, or one 1024² set | one material |
| Tree and palm | ≤ 6,000 tri at LOD0, **plus a hand-made card (impostor) for far away** | 1024² bark set, 2048² leaf atlas with alpha | a 256² `sway` mask (black at the trunk base, white at the leaf tips) |
| Ground | ours | tileable 2048² sets: sand, boardwalk wood, concrete, grass, rock | lines and decals are ours |
| Sky | ours | — | we use an HDR sky (`docs/ART-PROMPTS.md` §5a) |

Venice's palms are already the model to follow: `public/models/props/venice/env2/palm_hero_lod0/1/2.glb` are 3,848, 904 and 158
triangles.

### 3.1 Paste to the art agent: a district kit

> **Make an original modular building kit for [DISTRICT: a seaside boardwalk / a neighbourhood of courts / a storm-grey city block] for a
> real-time game, at console quality.** Modules on a 0.5 m grid (walls with and without windows, corners, doors, a shop front, an awning,
> roof edges, stairs, a fence, a lamp post, a bench, a bin), each ≤ 5,000 triangles, all sharing two 2048² trim sheets (`basecolor`,
> `normal`, `orm`), at most three materials for the whole kit. A concept painting of a street built from the kit. Metres, +Y up, the
> fronts facing +Z, transforms applied, no animations, uncompressed `.glb`. Original, no brand names or real places' signs.

---

## 4. Creatures and partners

The partner creatures, the story's foes and bosses and the accessories are specified in `docs/ART-PROMPTS.md` §2 and §3, with the
names and clips the code uses. This brief raises their **LOD0** to console grade, and the phone versions come from the LOD chain:

| Creature | LOD0 (was in ART-PROMPTS) | LOD1 | LOD2 (the phone garden) |
|---|---|---|---|
| Partner, grown stage | **≤ 20,000** (3,000–5,000) | ≤ 6,000 | ≤ 2,000 |
| Partner, hatchling and juvenile | ≤ 12,000 | ≤ 4,000 | ≤ 1,500 |
| Story boss | **≤ 40,000** (10,000–15,000) | ≤ 12,000 | ≤ 5,000 |
| Story foe or light spirit | ≤ 8,000 (1,500–3,000) | ≤ 3,000 | ≤ 1,200 |

- **Rig:** each creature's own skeleton, every bone **prefixed with its id** (`cinderpup_Spine`), like the ride dragon's `DR_`
  (`public/models/dragon/fel-dragon-p4s5-lod0.glb`: 65 bones, 30,802 triangles, with its own LOD1 and LOD2). At most 70 bones.
- **Face:** morphs named `blink`, `happy`, `eat`, `sad`, `surprised` on every face mesh.
- **Fur and feathers:** a groomed **fur card** layer over the body for LOD0 (≤ 30 % of its triangles), and the same look painted into
  the base colour and normal for LOD1 and LOD2; a 256² `sway` mask for ears, tails, crests and wing tips.
- **Clips:** the ones the code names (ART-PROMPTS §2a and §3b), delivered as **separate** animation-only `.glb` files on the creature's
  skeleton, 30 fps, seamless loops, no root motion.
- **Maps:** 2048² `basecolor`, `normal`, `orm` (LOD0); emissive only where something glows.

### 4.1 Paste to the art agent: a partner creature

> **Make an original, friendly [ELEMENT] creature companion for a family-friendly real-time 3D game, at console quality, in three growth
> stages** ([STAGE SIZES from docs/ART-PROMPTS.md §2a]). Each stage is its own `.glb`: the grown stage ≤ 20,000 triangles, the younger two
> ≤ 12,000, with a groomed fur-card layer on LOD0, big expressive eyes, and a readable silhouette. Its own skeleton, every bone named
> with the prefix `[species]_` (≤ 70 bones), in a neutral standing pose, metres, +Y up, facing +Z, feet on y = 0. Face morphs: `blink`,
> `happy`, `eat`, `sad`, `surprised`. Textures, PNG: 2048² `basecolor`, `normal` (OpenGL), `orm`, and a 256² grey `sway` mask (white at
> the tips of ears, tail and crest). Clips as separate animation-only `.glb` files on the same skeleton, 30 fps, seamless loops, no root
> motion: `idle`, `walk`, `run`, `eat`, `sleep`, `happy`, `pet`, `notice`. Stylised, painterly, warm. Original design; no likeness of any
> existing creature, character or game.

---

## 5. Acceptance: what we check on every delivery

1. **Gate 0** passes (`gateContainerRig`): the 22 names, no prefix left, T-pose read; the bind matches the donor skeleton within 2 cm per
   joint.
2. **Counts** inside the section's table, read by `scripts/probes/art-plan/asset-audit.mjs` (triangles, joints, morph names, materials,
   map set and sizes).
3. **Motion:** the body plays idle, run, a jump shot and a dunk with fewer than 300 torn edges and no spike (the `RETIRED_ATHLETES`
   measure, `_model-sheet.mts STRETCH=1`).
4. **Pictures:** face, full body and court at **1280×720 desktop** and on the **phone profile** (`scripts/probes/art-plan/art-shots.mjs`),
   before and after, for the owner's card.
5. **Phones:** the auto-made LODs keep every hoops row of `mobileBudget.json` inside its budget, upright and sideways.

## 6. The LOD chain, in one table (what the pipeline makes from your LOD0)

The art agent makes **LOD0 only** (and the hand-made `low` hair shells). The pipeline (`docs/PLAN-ART-10PHASE.md`, "The LOD pipeline")
makes the rest:

| Level | Used for | Triangles (a player) | Largest map | Parts |
|---|---|---|---|---|
| LOD0 | desktop and TV: the hero and everyone within ~12 m; close-ups and replays | as delivered (≤ ~90,000 with hair and kit) | 2048² | all |
| LOD1 | desktop beyond ~12 m; **the phone's hero** | ~50 % | 1024² (face 1024², body 512²) | all; hair cards thinned |
| LOD2 | **every other player on a phone**; desktop far | ~25 % | 512² | teeth, tongue, tear line and lashes dropped; hair = the `low` shell |
| LOD3 | crowd and far figures, the soccer 3v3's far players | ≤ 4,000 | 256², one material | one atlas, no eyes |

`assumption:` the switching points are set by how tall the body is on screen, not by metres (§6 of the plan), and the numbers above are
this lane's, to be checked on the owner's phone.
