# Art prompts for Grok (owner 2026-12-01: "Ask Grok to make it")

The owner chose **Grok** for every open art need (docs/OWNER-DECISIONS.md, 2026-12-01). This file has one entry per need:

1. **Prompt:** ready to paste into Grok.
2. **Spec:** what the repo's real loaders expect. It names the file path, the format, the rig and bones, the clip names, the
   polygon and texture budget, and the scale.
3. **Grok directly?** One honest line: whether Grok's output can go straight in (pictures), or whether it needs a 3D, rigging,
   animation or sound step after Grok.

Rules for every entry (agents follow them; the owner pastes the prompts):

- **Original designs only.** No other game's names, characters, logos, UI, creature designs or art style. The prompts below ask
  for original work and name no game. Do not add "in the style of" anything.
- **Names stay placeholders** (owner 2026-12-01). The prompts describe each creature, boss and place by what it is, never by a
  name, and the file names use the repo's working ids.
- **Nothing is sent anywhere by an agent.** The owner pastes the prompts and drops the results into the repo (or hands them to
  an agent to place).
- **The licence line.** Every file under `public/` needs a credit in `lib/credits/credits.ts`; `lib/credits/credits.test.ts`
  walks every shipped file. Grok output made on the owner's account is recorded like the venue cards: `by: 'The owner, made with
  Grok (xAI)'`, `licence: "Owner's own artwork"`, `status: 'first-party'` (one of `FIRST_PARTY_LICENCES`). A folder of new files
  also gets a `CREDITS.md`. `assumption:` xAI's terms give the user the output, as OpenAI's and Meshy's do for the art already
  recorded; the owner should confirm that once before the first file lands.
- **GATE 0** for anything with a skeleton: before and after, the rig's names and rest state are checked
  (`lib/babylon/anim/rigNormalize.ts` `gateContainerRig`). The FEL rig is **22 bones, unprefixed** (`lib/babylon/types/avatar.ts`
  `REQUIRED_BONES`): `Hips, Spine, Spine1, Spine2, Neck, Head, LeftShoulder, LeftArm, LeftForeArm, LeftHand, RightShoulder,
  RightArm, RightForeArm, RightHand, LeftUpLeg, LeftLeg, LeftFoot, LeftToeBase, RightUpLeg, RightLeg, RightFoot, RightToeBase`.
  A `mixamorig:` prefix is stripped at load, so a Mixamo-named rig also works. Bind pose: T-pose.
- **Units and axes:** glTF 2.0 binary (`.glb`), metres, Y up, the model facing +Z, its feet at y = 0. A person is real height
  (about 1.75–1.95 m).

What is measured today, the budgets below are set against these (read from the files with `scripts/probes/owner-calls/glb-info.mjs`):

| File | Triangles | Textures | Skeleton |
|---|---|---|---|
| `public/models/fel-hero.glb` (the hero, desktop) | 42,299 | 1024² ×7, 2048² skin | 22 bones |
| `public/models/fel-hero.mobile.glb` (the hero, phone) | 42,299 | 512² ×7, 1024² skin | 22 bones |
| `public/models/rivals/ace.glb` (a rival) | 31,897 | 256²–1024² | 22 bones |
| `public/models/crowd/scout.glb` (a crowd body) | 5,477 | 1024² | 22 bones |
| `public/models/dragon/fel-dragon-p4s5-lod0.glb` / `lod2` (the ride creature) | 30,802 / 3,389 | 1024², 512² | 65 bones (`DR_`), 8 clips |

---

## 1. Stepping defence clips (8 clips)

The gap audit's biggest basketball gap is defenders who skate (docs/HOOPS-GAP-PLAN.md §6b). The code already loads these clips
by name behind `hoops.steppingDefenceOn` (`lib/babylon/anim/basketballTree.ts` `STEP_CLIPS`); without them, today's clips play.

**Prompt (one sheet per clip; Grok makes the reference, not the motion):**

> A clean motion reference sheet for a 3D animator. An athletic adult basketball defender in plain grey training clothes on a
> white background, drawn as 8 evenly spaced key poses across one full loop of the movement, side view on the top row and front
> view on the bottom row, with a thin ground line and footprints marking where each foot is planted. The movement: [CLIP
> DESCRIPTION]. Show the planted foot staying exactly in place through its stance, knees bent, hips low, back straight, hands
> active. Plain technical illustration, no logos, no text except small pose numbers 1–8.

Clip descriptions to put in `[CLIP DESCRIPTION]`, one sheet each:

1. `bball_defend_slide_left_v2`: "a defensive slide straight to the left, chest square to the camera's right, a push-step and a
   close-step, never crossing the feet"
2. `bball_defend_slide_right_v2`: the exact mirror of 1, from the same take.
3. `bball_defend_slide_hard_left_v2`: "the same slide to the left in a deep sat-down stance, hips very low, hands wide"
4. `bball_defend_slide_hard_right_v2`: the mirror of 3.
5. `bball_def_retreat_run_left`: "a turn-and-run backward on a diagonal to the back-left at 135 degrees, hips open toward the run,
   chest and head turned back to watch the attacker"
6. `bball_def_retreat_run_right`: the mirror of 5.
7. `bball_def_cross_run_left` / `bball_def_cross_run_right`: "a sideways crossover run, the trailing leg crossing in front, at a
   running pace" (a re-key of today's authored clip).
8. `bball_hop_step`: "a two-foot hop-step gather, both feet landing together and staying planted"

**Spec:**
- Format: one `.glb` per clip with the animation only (like `public/models/crowd-forge-v4set/*.glb`), or a take for the capture
  pipeline (`scripts/mocap/retarget.mts` reads a `.glb` animation; `scripts/mocap/gen-opponent-clips.mts` writes the pose keys into
  `lib/babylon/anim/authored/mocapOpponents.ts` as `bball_mc_<name>`; an authored clip is `bball_<name>`).
- Rig: the 22-bone FEL rig above, GATE 0 before and after. The glTF animation's name is the clip name.
- Loop: a seamless seam (the last key equal to the first), at least two full steps a loop, root motion **not** carried (code moves
  the body; `StrideMatch` paces the clip).
- Stride speed at rate 1: 2.4 m/s (1–2), 2.5 m/s (3–4), 4.0 m/s (5–6), 2.8 m/s (7).
- Acceptance: the slide bench (`scripts/probes/hoops-gap/slide-bench.mts`) reads planted-foot p90 ≤ 3 cm a frame at every speed in
  HOOPS-GAP-PLAN §6b, and at most 2 leg pops in its 2.5 s run.
- Size: about 100–130 KB a clip (the crowd v4 clips: 30 fps, 22 bones, about 125 KB).

**Grok directly?** No. Grok can draw the pose reference sheets. The motion itself has to be captured (the owner's DeepMotion
takes) or keyed by an animator in Blender on the 22-bone rig.

---

## 2. Sanctuary: creatures, animations, fruit, garden props, care sounds and accessories

The garden is built (`lane/sanctuary`, docs/SANCTUARY-PLAN.md), on primitive shapes. The three partner species are the Garden's
working ids `cinderpup` (fire), `strideraptor` (wind) and `gardenite` (earth), three stages each
(`lib/babylon/adventure/partner/species.ts`).

### 2a. The three partner creatures (3 species × 3 stages)

**Prompt (one per species; repeat for each):**

> Original creature design for a family-friendly 3D game. A small, friendly [ELEMENT] creature companion, shown as a character
> turnaround sheet: front, side, back and three-quarter views on a plain light background, plus three growth stages side by side
> (a hatchling about knee height, a juvenile about hip height, and a grown form about 1.6 m long that a person could ride, with
> wings on the grown form). Rounded, readable silhouette; big expressive eyes; simple shapes that read from far away; a clear
> palette built around [COLOUR]. Soft, painterly, stylised, not realistic. No text, no logos.

- `cinderpup`: `[ELEMENT]` = "fire: a pup-like creature with ember markings and a flame-tipped tail", `[COLOUR]` = "warm orange
  (#ea580c)"
- `strideraptor`: "wind: a light, long-legged runner with feathered crests", "mint green (#34d399)"
- `gardenite`: "earth: a sturdy, mossy creature with stone plates and small sprouts on its back", "ochre brown (#a16207)"

**Spec:**
- Files: `public/models/creatures/<species>-s<stage>.glb` (stages 0, 1, 2), plus `-lod1` for the phone. `assumption:` the folder
  name; no creature loader exists yet. The dragon is the precedent (`lib/babylon/dragon/DragonRig.ts`: its own rig, LOD files,
  named clips).
- Size today (`lib/babylon/adventure/world/view.ts` `buildCreatureBody`): body length 1.6 × k m with k = 0.6 + 0.2 × stage
  (0.96 m, 1.28 m, 1.6 m); head at 0.95 × k m.
- Budget: 3,000–5,000 triangles (lod0), 1,500 or fewer (lod1); one 1024² base-colour texture (512² on the phone), no emissive.
  Up to 8 creatures share the garden, so each must be lighter than a rival.
- Rig: the creature's own skeleton (not the 22-bone human rig), prefixed with its id, like the dragon's `DR_`.
- Clips (the garden's verbs, `lib/sanctuary/life.ts` and `emotes.ts`): `idle`, `walk`, `run`, `eat` (the chewing bob), `sleep`
  (lying down), `happy` (a hop), `pet` (a wiggle), `notice` (looks up). Loops at 30 fps, root motion not carried.
- Credit: `lib/credits/credits.ts` and `public/models/creatures/CREDITS.md`.

**Grok directly?** Partly. Grok can make the turnaround sheets and stage art. The `.glb` needs an image-to-3D step (the owner's
Meshy subscription is already used for the crowd and the Venice court), then a rig and the eight clips in Blender.

### 2b. Fruit (3)

**Prompt:**

> Three original fantasy fruits for a cosy garden game, on a plain background, each shown whole and cut in half: a round red fruit
> with a soft glow at its stem, a teardrop blue fruit with pale spots, and a small star-shaped golden fruit. Stylised, chunky
> shapes, readable at a small size. No text.

**Spec:** `public/models/props/sanctuary/fruit_{red,blue,gold}.glb`, about 0.15 m across, 300 or fewer triangles each, one shared
256² texture. Colours today (`lib/sanctuary/layout.ts` `FRUIT_COLOR`): red #e11d48, blue #3b82f6, gold #f59e0b. Their names
stay placeholders. **Grok directly?** The pictures, yes. The models need image-to-3D (low triangle counts are easy for these).

### 2c. Garden props

**Prompt:**

> An original set of props for a cosy walled creature garden, as a clean prop sheet on a plain background: a round stone feeding
> plaza with a woven fruit basket, a rest shelter with a soft thatched roof and straw beds, a small wooden climbing ledge, low
> garden posts, and three glowing crystal clusters in soft colours. Stylised, warm and handmade-looking, readable from a high
> camera. No text, no logos.

**Spec:** `public/models/props/sanctuary/<prop>.glb`: `basket` (about 0.6 m), `shelter` (12 × 7 m footprint, the `SHELTER` rect in
`lib/sanctuary/layout.ts`), `ledge`, `post`, `crystal`. 500–3,000 triangles each, one shared 1024² atlas. The garden is 60 × 60 m.
The trees, bushes, rocks and grass stay the shipped Kenney CC0 kit in `public/models/props/nature/`. **Grok directly?** The
pictures, yes. The models need image-to-3D.

### 2d. Care sounds

**Prompt (for a sound tool):**

> Short, soft, friendly game sound effects, each under one second, no music: a creature munching a fruit; a happy chirp; a
> contented purr when petted; a sleepy yawn; a small surprised "!" squeak; a fruit picked from a branch; a gentle sparkle for a
> heart gained.

**Spec:** `public/audio/sanctuary/<name>.mp3`, mono, 44.1 kHz, about 80 kbps, 0.2–1.0 s each, leading silence cut, normalised (the
hoops foley set's format: `public/audio/hoops/`, built by `scripts/audio/hoops-foley/build.mjs`). Suggested names: `munch`, `chirp`,
`purr`, `yawn`, `notice`, `pick`, `heart`. **Grok directly?** No. Grok makes pictures and video, not stand-alone sound files: use
a sound-effects tool, or free CC0 recordings as the hoops set did.

### 2e. Accessories (4)

**Prompt:**

> Four small original accessories for a creature companion, on a plain background, each shown on its own and worn by a simple
> round creature: a knitted scarf, a ribbon bow, a tiny cap, and a small bell on a collar. Cute, chunky, readable at a distance.
> No text, no logos.

**Spec:** the slots in `lib/sanctuary/custom.ts` `ACCESSORIES`: `scarf`, `bow`, `cap`, `bell`. One `.glb` each,
`public/models/props/sanctuary/acc_<id>.glb`, 400 or fewer triangles. Each attaches to a named creature bone (`<id>_Neck`,
`<id>_Head`), so it follows the 2a rig. The owner chose accessories ON (2026-12-01); the switch `sanctuary.accessoriesOn` is the
sanctuary lane's, and until these models exist it draws the primitive shapes.
**Grok directly?** The pictures, yes. The models need image-to-3D and a socket on the creature's rig.

---

## 3. Story: creatures, bosses and the partner-picker card art

The story's foes and bosses are placeholder shapes today (docs/STORY-FINISH-PLAN.md item 14). The cast stays placeholders by the
owner's 2026-12-01 pick, and the 3D Art agent's proposals (Kaelor and the companions) stay proposals: nothing here uses them.

### 3a. Partner-picker card art (3 cards)

**Prompt (one per species):**

> A vertical collectible-card illustration of an original friendly [ELEMENT] creature companion (the 2a design), standing proud
> in a simple glowing frame of its element, soft painterly lighting, a clean dark background so the creature reads clearly, full
> body, centred. No text, no numbers, no logos.

**Spec:** the picker (`components/adventure/PartnerPicker.tsx`) draws a 44 px `CreatureSilhouette` per species today. A card: a
JPG (or WebP) at 600 × 800 px (3:4), under 120 KB, in `public/story/cards/<species>.jpg`. `assumption:` the folder; the picker needs
a small code change to show an image in place of the silhouette. **Grok directly?** Yes. These are pictures; they go in as they
are (resized and compressed).

### 3b. Foes, the mid-boss, the boss and the light spirits

**Prompt (one each):**

> Original enemy design for a family-friendly 3D adventure game, character turnaround (front, side, back, three-quarter) on a plain
> background: [DESCRIPTION]. Strong silhouette that reads from a high camera, a clear weak point, no gore. Stylised, painterly,
> readable colours. No text, no logos.

- the light spirits on the chain: "a small floating spirit of light, a soft glowing orb with ribbon-like trails, about 0.5 m"
- the mid-boss (placeholder title "Champion"): "a proud arena champion made of living stone and banners, about 3 m tall, a
  heavy shield arm"
- the chapter's boss (placeholder title "Chapter 1 Warden"): "an ancient gatekeeper of a sealed gate, a towering armoured figure
  of carved stone and moss with a glowing core, about 4 m tall"
- two common foes: "a small hopping critter of brambles" and "a darting wind sprite"

**Spec:** `public/models/story/<id>.glb` (`wisp`, `champion`, `warden`, `foe_bramble`, `foe_sprite`). Budgets: a boss 10,000–15,000
triangles with a 1024² texture (512² on a phone LOD); a foe or a spirit 1,500–3,000 triangles, 512². The story's phone row in
`lib/babylon/config/mobileBudget.json` (`adventure-story`) holds the scene to 82 draws and 52 active meshes a frame (raised for the
dressed World 1 on 2026-12-01), so a boss is one skinned mesh and one material. Own skeleton per creature, prefixed with its id.
Clips: `idle`, `move`, `attack`, `hit`, `defeat` (bosses add `phase2`). **Grok directly?** Partly. Turnarounds yes; the `.glb`
needs image-to-3D, a rig and the clips.

---

## 4. Players: faces, jersey and shorts folds, the tee's shoulder and sleeve

### 4a. Faces that read at play distance

**Prompt:**

> A set of 8 original, diverse adult athlete face studies for a sports game, front and three-quarter views, neutral expression,
> even studio lighting, no make-up, no hats, plain background. Strong readable features: clear brows, defined eye sockets, a mouth
> line, and a nose shadow that still read when the face is only 20 pixels tall. Realistic proportions, slightly stylised. No text.

**Spec:** the face lives on the body's skin texture: `middleage_lightskinned_male_diffuse`, 2048² on desktop
(`public/models/fel-hero.glb`) and 1024² on the phone (`fel-hero.mobile.glb`), on the material `skin`. A face that reads at 1v1
distance is a painted face region on that UV layout (brows, eye sockets, lip line), plus an optional 512² face normal map.
No new mesh. GATE 0 unchanged (texture only). **Grok directly?** No, not straight in. Grok's faces are the reference; a texture
artist has to paint or project them onto the skin's UV layout in Blender (or with a face-projection tool).

### 4b. Jersey and shorts folds (a baked fold normal map)

**Prompt:**

> A seamless, tileable fabric reference: a sleeveless mesh basketball jersey and loose athletic shorts photographed flat and worn,
> showing natural soft folds at the waist, under the arms and at the hem; neutral grey, even light, no logos, no text.

**Spec:** the kit sets `public/models/kits/sets/fel-kit-{male,female}.jerseys.glb` (meshes `Kit_tops_top_basketball`,
`Kit_tops_top_football`; materials `jersey.<top>`) and `.shorts1p.glb` (`Kit_shorts_shorts_court`, material `shorts.<id>`). A fold
normal map per garment, 1024² (512² on the phone), tangent-space OpenGL (+Y), baked on the garment's own UVs (KIT-FIT-PLAN §9:
the kit has real UVs now). It goes in as the material's `normalTexture`. Today's tiling weave (`fabric.weaveFits`) stays on authored
UVs only (the `kitGlitch` tests). **Grok directly?** No. Grok's picture is a reference only; a fold normal map has to be baked from
a high-detail sculpt of the garment (Blender) onto its UVs.

### 4c. The tee's shoulder and sleeve

**Prompt:**

> A technical garment reference for a 3D artist: a fitted athletic crew-neck tee on a neutral mannequin in a T-pose, front, side
> and back, with the shoulder seam, the sleeve cap and the armpit drawn clearly, showing how the sleeve hangs and bunches when the
> arm is raised. Plain background, no logos, no text.

**Spec:** the fray is the garment's shape, not its weights (KIT-FIT-PLAN §12.3): the tee mesh needs a re-modelled shoulder and
sleeve cap that sits off the skin under a raised arm. The 22-bone rig, skinned to `Spine2`, `LeftShoulder`/`RightShoulder`,
`LeftArm`/`RightArm`, the shipped triangle count ± 10 %, real UVs kept. Accepted by the kit-fit rig (KIT-FIT-PLAN §9.6: torn edges
and skin-through pixels no worse on any measured body). **Grok directly?** No. The reference sheet only; the shape is a 3D
modelling job.

---

## 5. Worlds: env maps, a crowd with moving arms, the arena set, the /play row artwork

### 5a. Environment light maps and skies

**Prompt (one per mood):**

> A seamless 360-degree equirectangular panorama (2:1) of [MOOD], the horizon exactly on the middle line, no people, no text, no
> logos, no buildings closer than 200 m, a photographic sky with soft clouds. 8K, evenly exposed, no lens flare.

Moods (the light rig's `IBL_ENV` keys, `lib/babylon/scene/venueQualityV1.ts`): `goldenHour` "a warm seaside boardwalk at golden
hour", `daylight` "a bright clear beach at midday", `dusk` "a calm seaside at dusk", `overcast` "an open grassy park under a
partly cloudy sky", `alpine` "a high mountain meadow", `indoorArena` "an empty indoor gym, warm overhead lights", `nightGame` "an
outdoor court at night under floodlights", `dojoWarm` "a quiet wooden hall with warm lamps".

**Spec:** two uses. (1) The image light: `public/env/<file>.env`, Babylon's prefiltered environment format, 128 px faces, about
0.3–0.5 MB each, the names in `IBL_ENV` (or new names with that table edited), behind `venue.iblEnvV1`. (2) The sky domes: the
baked backdrops in `public/backdrops/baked/*.jpg` are 1024 × 512 today, and higher resolution is wanted (VISUAL-PASS-PLAN A9):
2048 × 1024 JPG under 400 KB. **Grok directly?** Partly. The sky dome panoramas go in as pictures. The `.env` light maps need real
high-dynamic-range light; a Grok picture is not HDR, so a converter step (or CC0 HDRIs, which the table was first written for)
is needed, and the result should be checked against the procedural light.

### 5b. A crowd with moving arms

**Prompt:**

> An original crowd of 12 diverse adult basketball fans for a 3D game, character turnaround sheets (front, side, back) in a relaxed
> T-pose, casual streetwear in varied colours, no team logos, no text, no famous people, realistic proportions, readable shapes.

**Spec:** the crowd bodies are `public/models/crowd/<name>.glb` (`lib/babylon/visual/crowd/crowdBake.ts` `CROWD_BODY_URLS`), on the
**22-bone FEL rig**, about 5,500 triangles each, sharing **one** 1024² base-colour texture (the bake keeps the base colour only and
one material for the whole crowd). The arms must be skinned to the arm bones (today they are skinned to the torso, so they cannot
clap). Clips are separate files per body: `public/models/crowd-forge-v4set/<body>.crowd_<clip>-v4.glb`, clips `crowd_idle`,
`crowd_clap`, `crowd_seated`, `crowd_seated_clap` (`crowdFrontSet.ts` `FRONT_SET_CLIPS`), each a 4.0 s loop, 30 fps, 121 keys with
the last equal to the first, absolute local TRS on that body's own bind. Phones draw cards (`crowdCards.ts`), so the 3D bodies are
a desktop cost. **Grok directly?** Partly. Turnarounds yes; the bodies need image-to-3D, a skin to the 22 bones (the crowd was
skinned with `skin-transfer.py` from a donor), and the clap and cheer clips keyed in Blender.

### 5c. The Physics Arena's own set

**Prompt:**

> Concept art for an original outdoor physics sports arena, seen from a high sideline camera: a compact half basketball court and
> a small walled five-a-side pitch inside a modern open-air cage of steel and glass, floodlight towers, tiered concrete steps with
> benches, a clean skyline far behind, evening light. Its own identity: bold geometric shapes, a teal-and-red accent colour pair
> for the two sides. No text, no logos, no brand names, no existing stadium.

**Spec:** the set mounts in `lib/babylon/arena/arenaSet.ts` (`arena.setV1`) and uses the shipped streetball cage today. The play
area: the hoops half court is |x| ≤ 7.3 m, z −2 to 11.6 m (`hoopGeometry` `COURT`, the rim at z −0.6); the soccer pitch is 16 × 26 m
(`soccerGeometry` `PITCH` halfW 8, halfL 13) inside 1 m boards; the apron runs 160 m each way. Nothing in the set has a collider.
New pieces: `public/models/arena/<piece>.glb` (cage panels, floodlight tower, steps, skyline card), 20,000 triangles or fewer for
the whole set, one or two 1024² atlases. The phone's arena rows in `mobileBudget.json` (`physics_arena*`) hold its draws, so a set
should be a few merged meshes. **Grok directly?** Partly. The concept art and a far-skyline card (a picture on a plane) go in
directly; the near set pieces need modelling (image-to-3D or Blender).

### 5d. /play row artwork

**Prompt (one per game row):**

> Square key art for a sports game's menu tile: [SCENE], dramatic but clean composition with the action in the middle third,
> strong light, rich colour, no text, no logos, no real people, no brand names.

Rows: the venues in `lib/game-data.ts` `VENUES` (each has `key` and `image`): for example `venicebeach` "a streetball game at a
seaside court at sunset", `tenniscourt` "a tennis rally on a seaside court", `dojo` "a karate duel in a quiet wooden dojo".

**Spec:** `public/venues/<key>.jpg`, 800 × 800 JPG (the shipped sixteen are 800²; 2.7 MB for all sixteen, so about 170 KB each),
drawn by `MediaCard` (`components/shell/venue-strip.tsx`, a tall card at 280 px). Credit: the `venue-cards` entry in
`lib/credits/credits.ts` (`Owner's own artwork`). **Grok directly?** Yes. Pictures go in as they are (resized and compressed).

---

## 6. Lighter far-player models for soccer 3v3

`arena.soccer3v3` **stays OFF** until these exist (owner 2026-12-01).

**Prompt:**

> A simple, low-detail original soccer player figure for a 3D game, seen from 20 metres: a T-pose turnaround (front, side, back)
> with blocky readable shapes, a plain short-sleeved kit with a single body colour and a contrasting shorts colour, no logos, no
> numbers, no face detail, clean flat colours.

**Spec:** the soccer 3v3 is the arena's heaviest mode on a phone because of its eight skinned bodies' vertex work: about 158,000
vertices against the hoops 3v3's 106,000 (docs/PHYSICS-ARENA-PLAN.md §9, slice 2). Its draws are not the problem. A far body:
`public/models/arena/far-player-{male,female}.glb` on the **22-bone FEL rig** (so every clip plays on it), **4,000 or fewer
triangles** (a crowd body is 5,477), one 256² texture with the kit as flat colour blocks so the team colours can be tinted in code,
the same height and bind as the kit bodies. Swapped in past a distance, like `arena.bodyLod` (14 m today). Acceptance: the soccer
3v3's phone p95 within the hoops 3v3's on `scripts/probes/physics-arena/perf-soccer.sh`, and its `mobileBudget.json` row inside
budget. **Grok directly?** Partly. The turnaround, yes; the low-poly mesh needs image-to-3D or a quick Blender model, then a skin to
the 22 bones and GATE 0.
