# Outfits: what is built, what it measures, and the art that is still needed

Owner's decision card, 2026-12-26 (`docs/OWNER-DECISIONS.md`, "The clothes and the Closet"): the clothes and the Closet must beat the
best-looking modern games; outfits are whole sets with colour and trim choices; four first families (pro athletic, high-fantasy
adventurer, anime fighter, streetwear); art from both the scripted tailoring pipeline and the owner's 3D art agent; cloth motion stays
"a sway in the renderer, no rig change". Every outfit is an original FEL design. Other games are a quality bar and nothing else.

## 1. Which art path was taken, and why

**No new tailored garment was made, and none is faked.** The scripted pipeline (`scripts/avatar/hero-one/build.py`) runs inside
Blender's Python and needs `bpy`, `mathutils`, `scipy`, `numba` and the unpacked CC0 packs (`mpfb/`, `skins02/`, `system/`). On the
machine this pass ran on, `which blender` finds nothing, and `import bpy`, `import scipy` and `import numba` all fail. Installing them
was out of bounds (no new dependency). So this pass did the three things that need no Blender:

1. **hero-one's tailored set is the first registered outfit** (`hero_one`), behind its own switch (`art.heroOne`, 0), in 1v1 only, as
   the owner left it. Its colours cannot be changed yet: its number, lettering and panels are baked into one base-colour map, so a tint
   would dye the print too. It needs the colour mask of §5, which `build.py` must write.
2. **Code-only upgrades**, measured (§3).
3. **Exact art briefs and an intake checklist** for the four first outfits (§4, §5), with a validator command that a delivery must pass.

## 2. What an outfit is (`lib/outfits/`)

| File | What it holds |
|---|---|
| `types.ts` | `OutfitDef`: id, a two-character code, family, name, how it is made for the male and the female body, four colour channels (main, second, trim, metal), trim options, optional swinging pieces, a budget per tier, what the account must own |
| `registry.ts` | the outfits, and the ceilings no outfit's budget may pass (from the art brief's garment table) |
| `validate.ts` | the rules: piece and part counts, the 22 bones, which shapes may swing, budget against ceiling, measured cost against budget |
| `wear.ts` | the swap. Pure. A whole set goes on, the last one comes off |
| `measured.json` | what the rig measured, per outfit, body and tier, and the clipping numbers |
| `switches.ts` | the four switches (§7) |

**No saved shape changes.** A character slot already saves worn items, code-built clothes, parts and kit colours, and every mode
already draws those. Wearing an outfit writes those fields, so the Closet, a share code and every mode show it with nothing new on the
slot, the Profile or the database. Which outfit is worn, its trim and its colours are read back from the ids of its pieces
(`zo<code><trim><n>`). Existing item ids are untouched: an owned top, short or shoe is still listed, still equips, and comes back when
an outfit comes off.

**Three ways a set can be made**

- `built`: cut from the body's own surface by the free clothes builder (`lib/babylon/creator/clothes`). The four first sets.
- `kit`: today's kit garments by item id. The starter kit, which is also the probes' control.
- `finished`: one finished character file whose clothes are modelled in. hero-one. The body is swapped, not dressed.

**The scanned body** wears the male fit. The builder cuts each piece from whatever body is loaded, so a set follows the scan's own
shape. A `finished` set is a whole character, so it is offered for the male kit body only.

**Rivals do not wear outfits.** A rival's clothes are its team's, which is how a player tells the sides apart, and 3v3 on a phone has 4
draws to spare (`lib/babylon/config/mobileBudget.json`).

## 3. What was done in code, and what it measures

See the tables at the end of this file (§8) for the numbers. In words:

- **True colour.** The game hands a hex colour to a material as a linear value, so everything is drawn lighter and greyer than its
  swatch: navy `#16233F` drew pale blue, a deep red drew pink. An outfit's colours are now converted before they are written, so a set
  is drawn in the colour its card shows. The rest of the game's colours are untouched (every one of them has been seen as it is).
- **Earned looks can be worn** (`closet.wearEarned`, on). The Wearables tab listed the coin store only, so a season, chapter, Training
  Kit, friends or Lab Credits look could be owned and never put on. Each slot now lists the store's items, then the earned looks the
  account owns, marked "Earned". Nothing earned is priced.
- **Items that draw nothing are not offered.** Seven season names draw nothing on the body (§6). An owned one is listed as "Yours. Not
  wearable yet." with no button. The season visor now draws (the store visor's shape in its own colour).
- **The Lab Credits shelf says what is true:** where the look now is, and "Never sold for coins or money".
- **The stage** (`closet.stageV2`, on since 2026-12-30): a soft shadow under the feet, a warmer and higher key light, a near-neutral fill, the cyan back
  light kept as an accent, daylight reflections. The old light tinted a white garment blue and rimmed every dark cloth in cyan.
- **Swinging pieces** (`closet.outfitSwing`, off, and **not ready**): an outfit's coat tails and sash ends are parts on the game's
  own swing chains, with a new keep-out rule (a chain may lean only 0.06 rad towards the hip or leg it hangs beside; no bone is
  added to the body). The rule is unit-tested. On the rig the pieces did not hang as chains at all: they drew as flat rigid boards
  standing off the coat (filmstrips, §8). The switch stays off.

**What code could not do.** The builder's loosest fit is 3 cm off the skin, so "loose trousers", a "heavy hoodie" and "long shorts" are
all close-fitting; a flared coat balloons round a raised leg and opens at the waist seam in a run, a jump and a dunk (filmstrip,
§8); a pair of built gloves costs 6,580 triangles because the hands are the densest part of the body (so the adventurer set has
none); its trim is a jagged edge at this triangle size; there is one flat-shaded surface with no weave, no seam and no
fold. The four first sets read as a silhouette and a colourway. They are stand-ins, and they do not meet the owner's bar.

**Not done in this pass** (each needs more than this pass had): generated fold, seam and weave normal and roughness maps for the kit
and for built cloth (the built cloth mesh has no UV layout to carry a map: its UVs point at colour swatches); real hem thickness; the
leg sleeve (an open rigid cylinder, `core/accessories.ts` ~:299) and the headband (a torus that keeps its reference size, ~:326) cut
from the body's surface; `art.clothSway` judged on a moving body. `art.clothSway` only reaches materials named `jersey.*` and
`shorts.*` (`clothSway.ts` `isSwayGarment`), so it does nothing to a code-built set today.

## 4. Art briefs for the four first outfits

One brief per outfit. Each is a whole set for `fel-kit-male.glb`, and again for `fel-kit-female.glb`, on the same 22 bones. Everything
in `docs/ART-BRIEF-CONSOLE-GRADE.md` §1.5 and §1.9 applies (kit packs, material names, thickness, the sway mask, no compression). What
is added here is the design of each set and the colour mask.

**Common to all four**

- **Original design.** No other game's outfit, character, logo, emblem, lettering or name. No real brand marks. No text baked in.
- T-pose, metres, +Y up, facing +Z, transforms applied, no animations, uncompressed `.glb`, one file per outfit and body:
  `<outfitId>-male.glb`, `<outfitId>-female.glb`.
- Skinned to the 22 bones only (names in §5). **No cloth bones.** The game sways hems in the renderer and hangs swinging pieces on its
  own chains; deliver a coat tail or a sash end as a **separate flat strip mesh**, listed in the notes, not skinned to a new bone.
- Each garment its own mesh named `Kit_<slot>_<outfitId>`, material `<prefix>.<outfitId>` (§5's table).
- Real thickness (5 to 8 mm) at every hem, collar, cuff and opening. Garments sit 4 to 8 mm off the skin; a layer over another sits
  6 mm off it. Nothing of the body shows through with the arms raised or in a deep crouch.
- Maps, PNG, 2048² for cloth and 1024² for footwear and gloves: `basecolor` in **white or light grey with no print** (the game
  colours it), `normal` (OpenGL; the weave, the seams and **folds baked from a sculpt**), `orm`, a 256² `sway` mask (black where the
  garment is held, white where it hangs free), and the **colour mask** (below).
- **Colour mask**, the same size as the base colour, PNG, RGBA: **R = main, G = second, B = trim, A = metal** (hardware: buckles,
  eyelets, zips, studs). A texel may mix two channels at a boundary; the four must sum to 1 where the garment is dyed and to 0 where
  the base colour is to show as painted (a leather strap, a rubber sole).
- Trim options are regions of the mask: say in the notes which regions are the **edge** (piping, binding), the **panel** (a side
  stripe, a yoke) and the **body**, so the game can offer "edged", "side stripe", "shoulders" and "plain".

| Outfit id | Family | The set | Triangles (LOD0, whole set) | Swinging strips |
|---|---|---|---|---|
| `athletic_first` | pro athletic | A sleeveless game jersey with deep cut armholes and a V neck; long loose shorts to the knee with a side panel and an inseam gusset; mid-cut court shoes with the sole as its own band; crew socks | ≤ 23,000 (jersey 8,000, shorts 6,000, shoes 8,000, socks 1,000) | none |
| `adventurer_first` | high-fantasy adventurer | A knee-length travelling coat, open at the front, with a standing collar, a shoulder yoke, turned-back cuffs and two back vents; a high-collared quilted shirt under it; a wide belt with one buckle and a strap across the chest; fitted trousers; gauntlet gloves; knee boots with a folded top | ≤ 26,000 (coat 10,000, layer 4,000, shorts slot for the trousers 6,000, gloves 2,000, shoes slot for the boots 8,000; trim to fit the total) | the two coat tails below the vents |
| `fighter_first` | anime fighter | A wrapped training jacket crossed left over right with a bound edge and elbow sleeves; a wide tied sash with two hanging ends; loose trousers gathered at the ankle; hand wraps to the knuckles; flat training shoes | ≤ 23,000 (tops 8,000, shorts slot 6,000, gloves 2,000, shoes 6,000) | the two sash ends |
| `streetwear_first` | streetwear | A heavyweight hoodie with a lined hood (down), a kangaroo pocket, dropped shoulders and ribbed cuffs and hem; loose cargo trousers with a thigh pocket on each side and a drawcord; chunky court shoes | ≤ 22,000 (tops 8,000, shorts slot 6,000, shoes 8,000) | the two hood cords (optional) |

Phone versions are made here (the LOD chain and KTX2), not by the art agent. The phone budget an outfit must reach after that:
**≤ 16,500 triangles, ≤ 3 draws, ≤ 4.5 MB of textures on the GPU** (one 1024² atlas: base colour, normal, ORM).

## 5. Intake checklist

Run this on every file before anything else:

```
npx tsx scripts/outfit-validate.ts <path>/<outfitId>-male.glb <path>/<outfitId>-female.glb
```

It passes when all of these hold (`scripts/art/outfitCheck.ts`):

- **File name:** `<outfitId>-<male|female>.glb`, lower case, digits and `_`; the id is one in `lib/outfits/registry.ts`.
- **Bones:** one skin with exactly these 22 joints, no others: `Hips, Spine, Spine1, Spine2, Neck, Head, LeftShoulder, LeftArm,
  LeftForeArm, LeftHand, RightShoulder, RightArm, RightForeArm, RightHand, LeftUpLeg, LeftLeg, LeftFoot, LeftToeBase, RightUpLeg,
  RightLeg, RightFoot, RightToeBase`.
- **Mesh names and ceilings:**

  | Mesh | Material | LOD0 triangles |
  |---|---|---|
  | `Kit_tops_<id>` | `jersey.<id>` | ≤ 8,000 |
  | `Kit_coat_<id>` | `jersey.<id>` | ≤ 10,000 |
  | `Kit_layer_<id>` | `jersey.<id>` | ≤ 4,000 |
  | `Kit_shorts_<id>` (any legwear) | `shorts.<id>` | ≤ 6,000 |
  | `Kit_shoes_<id>` (any footwear, the pair) | `shoes.<id>` | ≤ 8,000 |
  | `Kit_socks_<id>` | `sock.<id>` | ≤ 1,000 |
  | `Kit_gloves_<id>` (the pair) | `gloves.<id>` | ≤ 2,000 |

  The whole file ≤ 26,000 triangles.
- **Every primitive** has normals, UVs, joints and weights, and its material has a base colour, a normal and an ORM map.
- **Maps** are powers of two and at most 2048².
- **No** animations, Draco, meshopt or KTX2.
- **Colour mask:** named in the material's `extras.felMask`, or beside the file as `<outfitId>-<body>.mask.png`. The command notes it
  when it is missing; a set without one can be worn in one colourway only.
- **Licence:** a `CREDITS.md` beside the file naming every source and its licence. Only licences on the allow-list ship
  (`lib/credits/credits.ts`): no NC, no ND, no SA, nothing unlabeled.

After it passes, the agent lane does the rest: Gate 0 on the rig, the LOD chain and KTX2, registering the outfit under the same id with
`source: 'art'`, the measurement (`JOB=sheet WRITE=1`, both tiers), the clipping probe (`JOB=clip WRITE=1`), the Closet pictures
(`JOB=thumbs`), and `npx tsx scripts/outfit-tests.ts`.

## 6. For the owner

**Names chosen (owner, decision card 2026-12-26).** The four first sets carry the owner's names and are no longer placeholders:
`athletic_first` "Tip-Off Set" (was the working name "Game Day Set"), `adventurer_first` "Wayfarer Coat" (was "Road Coat Set"),
`fighter_first` "First Form" (was "Dojo Wrap Set"), `streetwear_first` "After Hours" (was "Block Hoodie Set").

**Names still to choose.** Two names are still invented and marked `[PLACEHOLDER]` in the data (the Closet shows the working name
without the mark): `hero_one` "Tailored Game Day"; the starter kit is named "Starter Kit" (plain, not a story name).

**Settled 2026-12-26:** the finished file that replaced it has a jersey of 7,844 triangles, inside the limit; three of its hair maps
are not a power of two, which `scripts/outfit-tests.ts` now reports instead. The finding as first written:

**A finding on your tailored player.** hero-one's jersey is 8,242 triangles; the art brief's ceiling for a jersey is 8,000. The
intake check reports it. Nothing was changed: either the ceiling moves to fit it or the next build trims 242 triangles.

**Season names that draw nothing yet** (owned ones are listed as not wearable): Boardwalk Grip Tape, Copper Sun Emblem Set, Golden Hour
Glow Trail, Horizon Pulse Aura, Sandline Ankle Tape, Sunset Chalk Dust, Twilight Ripple Gloves. Each needs a decision: what it is on
the body, or that it is an effect and belongs somewhere other than the Closet.

## 7. Switches

| Switch | Ships | What it does |
|---|---|---|
| `closet.outfits` | **1** | the Wearables tab opens with outfits by family |
| `closet.wearEarned` | **1** | earned looks you own are listed and can be worn; items that draw nothing are not offered |
| `closet.stageV2` | **1** | the shadow under the feet and the fabric light |
| `closet.outfitSwing` | 0 | an outfit's coat tails and sash ends go on with it |
| `art.heroOne` | 0 | unchanged: the tailored player in 1v1 |

## 8. Numbers

Rig: `scripts/probes/outfits/rig.mts` (the Closet's own stage, dressed through `applyIdentity`). Jobs: `sheet` (pictures and cost),
`thumbs` (the cards' pictures), `stage` (the light, before and after), `clip` (the body through the cloth), `motion` (filmstrips).

**Cost of what is worn** (triangles / draws; `lib/outfits/measured.json`, 2026-12-26). Code-built cloth uses no texture.

| Outfit | Male desktop | Male phone | Female desktop | Female phone | Phone budget | Phone ceiling |
|---|---|---|---|---|---|---|
| `starter_kit` (control) | 3,212 / 5 | 3,212 / 5 | 3,276 / 5 | 3,276 / 5 | 3,300 / 5 | n/a |
| `athletic_first` | 10,330 / 1 | 9,160 / 1 | 8,681 / 1 | 7,672 / 1 | 9,500 / 1 | 16,500 / 3 |
| `adventurer_first` | 15,232 / 3 | 13,362 / 3 | 14,480 / 1 | 12,830 / 1 | 14,000 / 3 | 16,500 / 3 |
| `fighter_first` | 12,885 / 2 | 11,715 / 2 | 11,908 / 1 | 10,899 / 1 | 12,000 / 3 | 16,500 / 3 |
| `streetwear_first` | 13,164 / 3 | 11,994 / 3 | 12,238 / 1 | 11,229 / 1 | 12,500 / 3 | 16,500 / 3 |
| `hero_one` (counted in its files, not on this rig) | 20,102 / 3 | 16,021 / 1 | none | none | 16,100 / 1 | 16,500 / 3 |

The whole dressed body on the Closet stage, phone tier, male: 11 draws and 29,337 triangles in the starter kit; 7 to 9 draws and
31,363 to 31,845 triangles in an outfit. An outfit is one merged cloth mesh, and the skin it covers is not drawn, so it costs a phone
2 to 4 **fewer** draws than the kit and about 2,000 to 2,500 more triangles. The scanned body wears the male fit at the male cost
(`JOB=sheet BODIES=scan`). The female fits carry no belt or pocket parts yet (their placement on the female body is unseen), which
is why they are one draw.

**In play.** `closet.outfits` ships 1 since 2026-12-30 (the owner picked "Whole outfits"). The table above is the same dressing every mode does: an outfit costs a phone 2 to 4 fewer draws than the kit, so no row can rise. As first written: no outfit could be worn in a match and the phone rows in
`mobileBudget.json` are untouched (1v1 105 of 126 draws, 3v3 204 of 208). The mode perf sweep (`scripts/probes/_perf-sweep.mts`,
1v1 and 3v3) with an outfit worn has **not** been run. It must be run before the switch is turned on.

**The body through the cloth** (`JOB=clip`: skin specks of at most 60 pixels with cloth all round them, as a share of the body's
pixels, over idle, run, jump, dunk and crouch from the front, side and back).

| | starter kit (control) | athletic | adventurer | fighter | streetwear |
|---|---|---|---|---|---|
| male | 0.00005 | 0.00001 | 0.00003 | 0.00067 | 0 |
| female | 0.00012 | 0.00001 | 0.00004 | 0.00078 | 0.00003 |

Known-bad control (`BAD=1`: the adventurer's buckle painted as skin): 0.00033 against 0.00003. The first cut of the probe read 0 for
everything, the bad control included: it treated antialiased edge pixels as background. That is fixed, and the suite allows the
control's number plus 0.001. The probe counts skin only. Cloth through cloth (the shirt showing at the coat's waist in a run) is not
counted and is visible on the filmstrips.

**The stage light** (`JOB=stage`, male, before to after): white jersey chest luminance 144 to 165, blue minus red +5 to −20 (the
cloth's own colour is −10); slate hoodie blue minus red +31 to +13 (its own colour is +19); face luminance 90 to 95; blown-out share
of the picture 0.0247 to 0.0234.

## 9. Tailored outfits cut here, in Blender (2026-12-26)

The owner approved Blender in the cloud container (a tool in the environment, not a repo dependency). An outfit can now be cut by a
script instead of waiting for an art file: `scripts/avatar/outfits/`.

**Install (worked 2026-12-26 on the cloud container: Linux x86-64, system Python 3.13; PyPI only, no other host needed).** Kept
outside the repo. These are the lines for an environment setup script:

```
mkdir -p "$BL" && cd "$BL"                       # BL = any folder outside the repo, about 1.7 GB
pip download bpy --no-deps -d ./whl               # bpy-5.3.1-cp313-cp313-manylinux_2_28_x86_64.whl, 428 MB
python3 -m venv venv
./venv/bin/pip install ./whl/bpy-5.3.1-cp313-cp313-manylinux_2_28_x86_64.whl numpy scipy pillow
./venv/bin/python -c "import bpy; print(bpy.app.version_string)"     # 5.3.1
```

Do not name a script `inspect.py` (or any standard-library name) in the folder you run from: Blender's start-up imports it and dies.

**Build** (from `FEL-full-app/`, about one minute a body on four cores):

```
$BL/venv/bin/python scripts/avatar/outfits/build.py adventurer_first            # both bodies -> public/models/outfits/adventurer_first/
npx tsx scripts/outfit-validate.ts public/models/outfits/adventurer_first/adventurer_first-male.glb public/models/outfits/adventurer_first/adventurer_first-female.glb
JOB=tailored OUT=<dir> ONLY=adventurer_first npx tsx scripts/probes/outfits/rig.mts   # before | after sheets in the game's renderer
```

**How a piece is made** (`tailor.py`). Two ways, both measured off the kit body's own mesh (never its joints: the female kit's
skeleton is not where her mesh is), so one design script fits both bodies:
- `shell`: the body's own surface, stood off the skin, relaxed so it does not show every muscle, cut along planes, its open edges
  turned in. It keeps the body's skin weights exactly, so it bends as the body bends and nothing under it can come through.
- lofted rings (`slab`, `tube`, `frame`): skirt panels, collar, cuffs, belt, strap, boots, laid round the body's measured outline,
  with real thickness.
`build.py` then unwraps everything into one atlas, bakes the maps in Cycles (normal with weave, quilting and grain; ambient
occlusion; base; roughness and metal; the colour mask) and writes the file itself (`glb.py`), with the body's own 22 joints and
inverse bind matrices.

**How it reaches a body.** A built fit may name its tailored file (`art` in `lib/outfits/types.ts`). The worn pieces stay the
record, so nothing saved changes; `lib/babylon/creator/clothes/tailored.ts` draws the file as one mesh and one material on the
body's skeleton in place of the built pieces and the hung belt, and hides the skin under it. The built pieces show until the file
has loaded, if it fails, on the scanned body, and with `closet.tailored` at 0. Colours are vertex colours by channel over a neutral
base map; the trim options work (Edged, Shoulders = the yoke takes the trim colour, Plain = the trim is the main colour, deeper).

**Wayfarer Coat (`adventurer_first`), measured in the game's renderer, on top of the bare body (second pass, 2026-12-26; triangles as of the third pass, the maps are the same sizes):**

| | triangles | draws | GPU texture | ceiling |
|---|---|---|---|---|
| male, desktop | 16,426 | 1 | 47.88 MB | 23,000 / 4 / 80 MB |
| female, desktop | 16,439 | 1 | 47.88 MB | 23,000 / 4 / 80 MB |
| male, phone | 16,426 | 1 | 3.99 MB | 16,500 / 3 / 4.5 MB |
| female, phone | 16,439 | 1 | 3.99 MB | 16,500 / 3 / 4.5 MB |

Desktop file: base and normal maps 2048, roughness/metal/occlusion 1024 (one seen face gets about 1.2 mm a texel). Phone file: the
same mesh, three 512 maps. The probe's texture figure is read as (after wearing) minus (the stand-in page's figure): the body's own
maps finish loading after the "bare" reading, so the raw difference (92.02 / 15.38 MB) counts them too. assumption: that 44.14 /
11.39 MB is the body, because it is the same on the page that never loads the tailored file, and the remainder is exactly the
maps' size.

**The black cracked strokes were not the ink.** The Closet stage draws no outline at all. They were the tailored material's
slope-scaled depth bias (`zOffset -4`, borrowed from the built garments): on two-sided cloth with real thickness the steep inner
faces of a cuff, hem or fold were pulled forward further than the flat outer faces and won the depth test. Measured: strokes at -4,
none at 0. The tailored material now uses a constant bias only (`TAILORED_Z_UNITS`); nothing else in the game changed.

**Second pass, what changed in the cut.** Lofted pieces carry their own flat pattern (the atlas went from 26-34% to 50-52% used);
the yoke is one ray-laid sheet with a folded hem and piping; sleeves are lofted rings with gathers inside the elbow, a taper and a
welted armhole seam; cuffs are 7 mm thick with a piped edge; pouch has a bevelled body, flap, strap loop and stud; buckles are round
wire; stitched seams are painted into normal, base and occlusion; cloth is a fine twill, leather a finer grain.
`JOB=tailoredBig` shoots the large close-up and motion sheets (`SHAPE=` a girth json, `TAG=` a suffix).

**Third pass, the six named faults (2026-12-26; the owner's decision: the art agent builds the final outfits, this coat stays as
the placeholder and its contained faults are fixed).** Evidence sheets: `JOB=tailoredBig` (`SETS=close,motion,boots`).

| fault | cause, measured | fix (all in `adventurer_first.py` unless said) |
|---|---|---|
| black ring at the throat | the shirt band's top was 46 mm above the base of the neck on a neck 36 to 38 mm long (it cut the chin), stood 8.5 to 13 mm off the throat with an open top, and the coat collar stood 4 to 8 mm outside it: a dark slot (baked occlusion 0.09) | the band stops under the jaw (`band_top`), closes onto the neck (5 to 9 mm), and the collar's lower rows sit on it; the skin is hidden from just under the band's top |
| female yoke notched at the shoulder tops | her arms stand above the base of her neck at rest, so the yoke's ray-laid start was never found toward the arms: 28 grid points met nothing (male 3) | the start is the neckline or 135 mm from the neck's axis, the ray surface keeps the arm to the elbow, the smoothed edge may not pass the cloth under it: 0 missed on both bodies |
| female strap torn at its top end | it was weighted to the trunk only, so it stayed up when her shoulders came down and cut the yoke in a saw-toothed line | it takes the skin's own weights under it, evened out round each ring |
| sleeve head torn with the arms overhead | each sleeve vertex read the nearest skin's weights, so neighbours on one ring alternated arm and flank; and the first sleeve ring was tucked under the coat body | `sleeve_weights`: evened out round the ring and along the first 15 cm; the sleeve head lies over the body all the way |
| boot-fold tops blotched | the fold was a band 4 to 10 mm outside the boot and 5 mm thick: at its top its inner face lay 0.5 mm INSIDE the boot's leather (depth fight, and the bake read it as buried) | the fold comes up from inside the boot's mouth, rolls over the lip and hangs clear (same triangle count) |
| the Creator's bulk did nothing; the neck came through | the file knew nothing of the body under it | the bulk map, below |

**The bulk map (convention for ANY tailored file; the loader is `lib/babylon/creator/clothes/tailored.ts`).**
- The file carries a vertex attribute **`_FEL_ANCHOR`** (VEC3 float, same space as POSITION): for cloth, the point of the skin
  nearest the vertex; for a **hard piece** (a buckle, a pouch, a stud: the design's `HARD` groups) ONE point for every vertex of the
  piece (the skin nearest its middle). `extras.felOutfit.bulk` names the attribute. `build.py` writes it; an artist's file needs the
  same attribute (a Blender attribute named `_FEL_ANCHOR` exported with the mesh is enough).
- The loader finds the body vertex nearest each anchor (once per body and file), reads the body's own bulk offset there
  (`shapeDelta`, the same table the body itself uses), evens the offsets out over the outfit's own surface (10 passes, vertices at
  one place welded: without this, neighbours held on neck and shoulder tear apart) and adds them, times 1.12 (`BULK_EASE`), to the
  rest positions. A hard piece has one offset throughout, so it moves whole.
- **Never a mis-fitted coat.** On a bulked body the file is drawn only if it has the map AND its anchors lie on this body (mean
  distance to the nearest body vertex at most 15 mm, `BULK_FIT_MAX_M`). Otherwise the built stand-in is drawn (it is cut from the
  body's surface, so it always fits). A body that is not bulked is drawn from the file exactly as before.
- **Which bodies.** Measured (`fitcheck.py` in the scratch tools; anchors to nearest vertex): the body a file was cut on 5.7 to
  6.4 mm, and that is the SAME for the desktop, phone, `rerig-v1` and `rerig-v2` female files (one mesh; only joints and inverse
  binds differ, and the outfit is skinned by the body's own). lod1 7 to 8 mm, lod2 10.6 to 12.1 mm: drawn. lod3 17 to 20 mm and the
  other sex 21.8 to 24.7 mm: refused when bulked (stand-in). So the female file supports every rig the Creator offers.

**Swing (`closet.outfitSwing`, ships 0). Built, contained (owner's card: "Contained version").**
- **Nothing on the body's rig.** The skirt's bones are the OUTFIT's. With the switch on, the tailored mesh is skinned on a private
  skeleton made by the loader (`tailoredSwing.ts`): the body's skin matrices, copied each frame (read only), then the swing bones.
  No bone is added to the body, nothing is written to it, no animation or physics file changed. With the switch off the file is
  drawn by its ordinary 22-joint weights, as before, and nothing of the swing is built (zero cost).
- **Never twice.** While the file swings its own skirt, the stand-in's swinging strips are left out (`tailoredLook().restNoSwing`).
  A file with no swing data keeps the old behaviour.
- **File convention.** `JOINTS_0/WEIGHTS_0` stay the body's 22 joints (the intake check is unchanged; this is also the fallback).
  Two more vertex attributes, both VEC4: **`_FEL_SWING_J`** (unsigned byte: swing bone numbers) and **`_FEL_SWING_W`**
  (unsigned byte, normalized: their weights; the four add up to the share of the vertex that swings, 0 for a vertex that does
  not, and the body weights are scaled by what is left). `extras.felOutfit.swing` = `{ links, chains: [{ panel, bone, anchor:
  [x,y,z], points: [[x,y,z] × links] }], capsules: [{ bone, a, b, r }] }`, rest space, metres. **Bone numbering: swing bone =
  chain index × links + link index** (link 0 hangs from the pin); a bone pivots at its upper end and turns to follow its lower
  end. `chain.bone` is the BODY joint the pin rides (name only, e.g. `Hips`); chains with the same `panel`, listed next to each
  other, are tied across. A capsule rides one body joint. Names of body joints are the 22 kit names; there are no named swing
  bones in the file (they are numbers), so nothing can collide with a rig name.
- **Solver** (`skirtSwing.ts`, pure, no allocation per frame): position-based chains, 1/120 s steps at every frame rate (30 fps
  = 4 steps), link lengths kept from the pin down, neighbours tied, a pull to the tailored shape (strong at the top), capsules
  pushing points AND link middles out along the cloth's own outward direction (the nearest way out of a lifted thigh is between
  the legs). Frame time capped at 1/15 s; a pause over 0.25 s, a jump over 0.75 m, 5 undrawn frames or a non-finite number resets
  to the tailored shape.
- **Feel numbers (NEW, not seen moving by the owner; `SWING_FEEL`):** gravity 1 (real), drag 0.9 (share of speed lost per
  second), shape pull 0.34 / 0.20 / 0.11 per 1/60 s (top row to hem: keeps the coat's cut; lower = floatier), capsule pad 8 mm,
  3 passes. Thigh capsule = mean thigh radius + 18 mm (at + 10 the thigh's front came through; at the 90th percentile the side
  panels ballooned).

**Where it stands against the owner's bar (honest, after three passes).** A cleaner placeholder, still NOT at the bar; the art
agent's outfits replace it. Holds now: no ring at the throat; the female yoke and strap match the male's; no saw teeth at the
armpit; the coat follows the Creator's bulk on both bodies with buckles and pouch intact; boot folds clean; with the switch on the
skirt hangs from its own bones and the side panel no longer balloons in the run. Still short:
- the shirt band sits in the collar's shadow (baked occlusion about 0.10): a dark band, no longer a black slot;
- arms overhead: a dark stepped patch stays in each armpit (the coat body under the stretched sleeve head). A hand-cut armhole and
  weights painted in the raised pose would remove it;
- swing, switch ON: **the thighs still come through the front panels** in large patches when a knee lifts or both knees bend (jump
  shot gather and landing, crouch, the run's lead leg; final sheets `*-swing-6/7-*`): the capsules hold a point of the cloth off the
  leg, but with 51 points the cloth between them is a flat board that the round thigh cuts. It is NOT ready to switch on. The
  links also stretch in the rig far past the unit test's 8 % (measured `JOB=swingCost`: male run 36 %, female run and jump shot
  about 185 %): the capsule push runs after the length pass and wins. Cost at 4x CPU slowdown, 51 points: median 0.8 to 2.6 ms a
  frame, 95th percentile 3.5 to 9.7 ms (loaded box; single spikes to 80 ms), which is too much for a phone as it stands. The
  cloth is also carried by the thigh as a stiff board in a wide stance, and the pouch (it rides the thigh, not the skirt) cuts into the panel beside it;
  with the switch OFF (as shipped) the old faults remain: the back-side panel balloons with the trailing leg, the hem is stiff;
- at girth 1.6 the neck stays inside the collar, but the collar opens into a wide loose ring, small skin specks show on the male's
  shirt band, the belt's top edge and the hem band are ragged; 1.3 is clean on both bodies and on the female `rerig-v2`;
- sleeve folds read as ribbing, the cloth is one even tone with no wear (unchanged).
`closet.outfits` stays 0.

**What a person has to do that this script cannot.** Sculpt or simulate the drape and bake it down; cut the armhole and paint the
shoulder and armpit weights by eye in the raised-arm pose; paint the base map by hand. (Fitting the female pattern and giving
the skirt its own bones are done above.)

**Other limits.** Phone files are the same cloth with 512 maps, not KTX2; there is no lower-triangle phone mesh (not built: the
file is at 16,426 / 16,439 of 16,500, and a decimated copy needs its own bake and a second bulk map). "Deep squat" is not a Closet
clip: the motion sheet uses the dunk-landing crouch. A 2048 build of both bodies takes about six minutes on a loaded box, not one.
The rig's played frames now open and close the engine's frame (`entry.ts` `tick`), so `engine.getDeltaTime()` is real there;
before, anything reading it in the rig read 0.
