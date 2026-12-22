# The models pass: the audit and the 10-phase plan (lane/models-audit, 2026-12-18)

**Owner, 2026-12-17 (verbatim):** "There needs to be a 10 phase pass on all the models- The sanctuary creatures, the actual models etc,
kaelor, all the partners."

`assumption:` "models" means how every body and creature **looks and moves**: mesh, rig, materials, faces, animation and what it costs a
phone. Not gameplay: no rule, score, timer, hitbox, camera or tuned feel number is part of this pass.

This file is phase 1: the inventory, the measurements, the findings and the plan. **Nothing in the app was changed by this lane**: the only
new files are this one and the read-only probes in `scripts/probes/models-audit/`. Measured on `lane/finish-release` at `b3da0c38`,
with `lane/sanctuary-finish` (PR #838), `lane/movement-depth` (PR #835) and `lane/story-ch2` read for their current state and not
edited. All three landed while this was written (`lane/finish-release` at `e0240487`, merged here); none touches `lib/sanctuary/body.ts`,
`world/view.ts`, `CharacterLibrary.ts`, the boss and monster defs, `mobileBudget.json` or the evolution's `redrawPartner`, so the
measurements stand. Chapter 2's new bodies are in the inventory (§2c) from the code.

It follows the 2026-09 athlete pass (`docs/PLAN-MODELS-10PHASE.md`: the 22 Meshy bodies converted, cast and later taken off the roster)
and the 2026-12 art pass (`docs/PLAN-ART-10PHASE.md`: faces, eyes, hair, the LOD chain and the art briefs for people). It does not redo
them: what they built is counted in the inventory, what they left at 0 is listed once (§7), and their art blocks are referenced, not
repeated (§6).

---

## 0. The answer in one paragraph

**The people are in good shape; the creatures are not.** Every person in the game (the player's kit body, the coach, the 24 forge
rivals, the crowd) is one 22-joint rig with 313–314 clips and a face rig, idles and runs without a T-pose or a pop, and reads as a person at the
story's camera; what is left on them is phone cost (phones still load the 30–38k-triangle rivals because `perf.autoLod` is at 0) and
the art pass's close-range work, and one fault the rig found: the kit's hair floats above the head the second time the body is
spawned in a scene (F11). The creatures are where the pass is needed: **the partner the player raises has two bodies** (a real
little animal in the Sanctuary, a capsule with a flat box for wings in the story, the Coast and the Battle Royale), its feet slide
40–97 % of every step, its wings are flat discs and it has no mouth; **every foe and boss is a box or a capsule that never moves**;
an evolution pops in one frame; **Kaelor and the companions are only a picture**; and the best creature in the game, the ride dragon
(65 bones, 8 clips, 3 LODs), is shown by no mode. The 10 phases fix this in-engine first, so nothing waits on art: one body per
creature everywhere (2), feet that plant (3), foes and bosses that move (4), growth that reads (5), people on phones (6), crowds (7),
Kaelor's line as the flying last stage every partner grows into with four finishes chosen by care (8, shipped at 0 until the owner
picks the version), a creature loader ready for the art agent's files (9), and the sweep (10). Three build lanes, every change behind a
knob at 0, no phone row raised, the Physics Arena untouched. Four owner's calls (§8), one of them taste (which Kaelor) and one that
cannot be undone in production (taking 63 MB of retired bodies off the deploy).

---

## 1. How it was measured

**The rig** (`scripts/probes/models-audit/`, this lane's port **:3927**, one `gate-run.sh` hold at a time):
- `gallery-entry.ts` is bundled with esbuild (the Sanctuary rig's way, `scripts/probes/sanctuary/garden-rig.mts`) and served by the
  hoops-gap static server with `public/`. It builds every body through **the same builders the modes call**: `CharacterLibrary.spawn`
  for the people (Gate 0, the clip set, the face rig, eye life, the identity pipe for a player, the NPC variety for a rival), the
  ride dragon's own LOD files and clips, `lib/sanctuary/body.ts` (`buildGardenBody` + `animateBody`) for the Sanctuary's creatures,
  and `adventure/world/view.ts` (`buildCreatureBody`, `buildMonsterBody`) for the story's, the Coast's and the Battle Royale's. Light:
  the shipped `goldenHour` rig at the page's tier (desktop: 4096 shadows, SSAO, MSAA; phone: one 512 shadow map, FXAA). Render size
  capped at DPR 2, as the game's `canvasFit` does.
- `gallery-rig.mts JOB=sheet`: **desktop** 960×600, per subject front, three-quarter, back, a move frame (a run clip, a glide, the walk
  cycle at its walking speed), a close-up and **play distance** (the story's follow camera, 7.5 m back and 3.2 m up,
  `adventure/host/camera.ts`); rows of many (the 24 rivals, the 22 Meshy athletes, the crowd, the garden's stages and lines, the
  placeholders, the foes). One contact sheet per subject.
- `gallery-rig.mts JOB=phone`: the **phone profile** of `mobileBudget.json` (390×844, DPR 3 → 780×1688, touch, the mobile tier, the
  page's JS throttled 4× over CDP), **a fresh page per subject** so its files and textures are its own, against **the control** (the
  same stage, empty) in the same browser: real draws, active meshes, GPU texture MB (PerfMonitor's count), people, the subject's height
  on screen (the face's for a person), the load time, the mean frame time. At play distance, close up, and for a person at a court
  camera (a 1.8 m player at ~9 % of the screen's height).
- `glb-stats.mts`: every shipped body file read directly (triangles, primitives, joints, clips, morphs, materials, maps and their GPU size).
- `gait-slide.mts`: how far the Sanctuary bodies' feet slide, from the walk cycle's own numbers (control: a leg built to plant reads 0 %).

**The FEL Look.** These sheets were shot under the shipped `goldenHour` rig, before the owner's FEL Look switches (`look.fel*`: the
golden rig, the Venice Golden and Night skies, the character ramp, the cyan rim, haze, grade, bloom and the hero camera, all default
on) reached `lane/finish-release`; they were on `main` and on their way here when this was written. The owner judges models under
that look, so **the sheets are re-shot under it as soon as it lands** (the rig needs no change: it builds through the same light rig
and spawn the look hooks, `assumption:`) and every phase's before / after pictures are taken under it. The faults in §3 are shape,
motion and cost, which a look does not change; the one finding a look can move is F2's "flat plastic" material, which the character
ramp and the rim may soften on the people and, if they reach it, on the garden bodies.

**What it cannot say.** SwiftShader is a CPU rasteriser: a frame time here is the rig's, compared only with the control; a phone's
frame rate is the owner's phone. The isolated cost of a body is not a mode's row: each mode's row (`lib/babylon/config/mobileBudget.json`,
last re-measured by the lanes named there) is quoted beside it, and **every phase below re-measures the rows it touches**. Not
measured: a real device, production, the replay and intro close-ups, Chapter 2's bodies (merged at `e0240487`, built dark behind `story.ch2` 0: read, not run).

The pictures: `/tmp/claude-0/s/588657014458/scratchpad/models-audit/` (`sheet-<id>.jpg`, `shots/<id>-<shot>.jpg`,
`shots/phone-<id>-<dist>.jpg`) and a copy of the ones the findings name in `.../models-audit/evidence/`.

---

## 2. The inventory

Triangles and maps are the files' own (`glb-stats.mts`; "GPU" is the maps decoded, 4 B/px with mips, KTX2 at 1 B/px). Bones, clips and
meshes as spawned are the rig's (`sheet-*-results.json`). The phone column is what the phone loads today.

### 2a. People

| Who | Where it draws | How | File (desktop / phone) | Triangles | Maps (file → GPU) | Rig, clips, face | Status |
|---|---|---|---|---|---|---|---|
| **The player's body** (the Closet's male and female kit; guests the male) | the hero of every sport mode, the story's player, Venice, the city, the Coast | MPFB2 kit GLB, dressed by the identity pipe | `candidates/fel-kit-{male,female}.glb` / `.mobile.glb` (maps halved); `.mobile-ktx2.glb` built, `art.phoneKtx2` 0 | 42,299 (body 26,756, head 8,217; six hair styles and the old garments in the file) | 11 maps, 1.2 MB → 61.6 MB (phone 17.6 MB) | 22 joints (13 skin copies), 313 clips; 7 morphs in the file + the CC0 face rig's 51 shapes at runtime (`art.faceRig` 1), blinks, eye looks, effort and shout (`art.faceLife` 1), eye life, brows, hair flow | shipped; LOD1–3 built for the male (`bodyLods.json`), `perf.autoLod` **0**; `art.clothSway` **0**; `art.skinScatter` **0** |
| Court kit sets | every hoops body | garment GLBs swapped by `applyKit` | `kits/sets/fel-kit-*.jerseys.glb`, `.shorts1p.glb` | jersey 5,314–5,646 (two), shorts 1,520–1,584 | none (code weave) | the 22 joints | shipped |
| **The scan hero** (the owner's account only, server allowlist) | the owner's hero everywhere | one Meshy scan mesh | `elijah-meshy.glb` / `.mobile.glb` | 97,219 / 69,442 | 2 maps, 3.7 MB → 42.7 MB (phone 10.7 MB) | 22 joints, 313 clips; **no face rig** (one mesh, one material: clothes, hair and face baked) | shipped; a remake is PLAN-ART decision 9 (the owner's) |
| **The coach** (prep2, the owner's approved likeness) | the owner's body when `DEMO_COACH_BODY_ENABLED`; `/try`'s guest when `TRY_GUEST_COACH_BODY_ENABLED` (server settings, off by default) | MPFB2 builder body | `coach/fel-elijah-coach.prep2.glb` / `.mobile.glb` | 39,432 | 11 maps, 0.5 MB → 50.6 MB (phone 18.6 MB) | 22 joints, 313 clips, **39 morphs** | shipped behind server settings |
| **The 24 forge rivals** | every mode's rivals (`MODE_CAST`, 27 modes), the Venice watchers and the Coast's townsfolk (`Onlookers`, `coast.townsfolk` 4), Venice's locals (desktop), a Creator-character partner (tinted) | MPFB2 GLBs (MakeHuman CC0) wearing the kit contract | `rivals/<key>.glb`; LOD1–3 beside each | 30,226–37,570 (LOD1 ~16–19k, LOD2 ~8k, LOD3 ~3.3k) | 7–8 maps → 8.3–9.6 MB | 22 joints, 314 clips; **0 morphs in the file**, the face rig at runtime | shipped; phones load LOD0 (`perf.autoLod` 0) |
| The 22 Meshy athletes + 7 named Meshy bodies | **nothing** (`REPLACED_MESHY`, owner 2026-10-16) | Meshy scans on the FEL rig | `athletes/m22-*.glb`, `sage`, `flint`, `onyx`, `dune`, `cobalt`, `vega`, `iris` | 15,461–15,652 (named 4,367–34,244) | 1–4 maps → 5.3–21.3 MB | 22 joints, one mesh | on disk only |
| 11 retired athletes | **nothing** (`RETIRED_ATHLETES`: torn skin) | Meshy | `athletes/atlas`, `blitz`, `nova`, `titan`, `ember`, `frost`, `vex`, `ranger`, `juno`, `lyra`, `amir` | 4,367–37,416 | → 16–21 MB | 22 joints | on disk only. `public/models/athletes/` is **63 MB that no spawn loads** |
| **The crowd** (5 Meshy spectators) | the Dunk's and 3-Point's stands (baked vertex animation, thin instances; phones paint cards, no GLB), the 1v1 / 3v3 watchers (3D on phones too), the city's people | one shared 1024² atlas, baked once a scene | `crowd/{bramble,dodge,marlow,pike,scout}.glb` | 4,903–6,028 | 4 maps (the bake keeps the base colour) → 21.3 MB | 22 joints, the crowd clips | shipped |
| The forge front row | the stands' front row | 4 forge rivals + their own v4 clips (cheer, clap, idle, seated) | `crowd-forge-v4/`, `crowd-forge-v4set/` (clips only) | — | — | clip files | built, **off** (`crowd.forgeFront` 0, `CROWD_FORGE_FRONT_ENABLED` off) |
| Your party in the city | `/play/city` with `city.presence` | **one mesh of eleven boxes** a friend, vertices moved on the CPU | code (`cityPresenceView.ts`) | ~220 vertices a figure | none | no rig | built, `city.presence` 0 |
| The guide (The Lamplighter) | the story | a voice | — | — | — | — | no body (by design: "mentors appear only briefly") |

### 2b. Creatures and partners

| Who | Where it draws | How | Builder / file | Size (as built) | Rig and motion | Face | Status |
|---|---|---|---|---|---|---|---|
| **The partner in the story, the Coast and the Battle Royale** (Hearthpup, Skipwing, Mossbud; stages Pup / Ember Hound / Pyre Wolf, Chick / Strider / Skyraptor, Sprout / Bloom / Elderwood) | `AdventureMode` (story, yard), `CoastZoneMode` (`zoneLife`), `AdventureBRMode` | **the A2 placeholder**: a capsule and a sphere in the element's colour, a flat box as wings from stage 2 | `adventure/world/view.ts buildCreatureBody` | 2–3 meshes; 0.96 / 1.28 / 1.6 m long | **none**: no animator (`NO_ANIM`); the movement view only tilts the whole body | none | shipped placeholder `[PLACEHOLDER]` |
| **The same partner in the Sanctuary** | `/play/sanctuary` | the garden's own body: a four-legged pup (`quad`), a two-legged strider, a round sprout | `lib/sanctuary/body.ts buildGardenBody` | 15–19 meshes, ~1,800–2,200 vertices (trimmed on phones and the garden: `sanctuary.bodyTrimOn` 1); stage scale 0.62 / 0.82 / 1.02 | procedural: walk cycle, breathing, blink, 16 acts (sit, sleep, eat, pet, happy, train…), growth look (size, belly, bearing, wag, warmth; `sanctuary.growthShowOn` 1) | two sphere eyes with a shine; blink by squash; **no mouth** | shipped (lane/sanctuary, finish-p6) |
| Branch lines | the Sanctuary | War: horns and mass · Swift: longer legs, ears, bigger wings · Sage: a glowing crest | `body.ts` | +2 meshes | — | — | shipped (`sanctuary.growthLookOn` 1) |
| Tints and accessories | the Sanctuary's look picker | a chosen colour; scarf, bow, cap, bell on primitives | `body.ts`, `custom.ts` | +1–2 meshes | — | — | shipped (`sanctuary.tintOn` 1, `sanctuary.accessoriesOn` 1) |
| The alignment look and the apex form (Pole A halo, Pole B crest) | — | — | `alignment.ts` (the model only) | — | — | — | **planned, not built** (SANCTUARY-PLAN slices 8–10; names and palette are the owner's) |
| Residents (the two species you did not pick) | the Sanctuary | the garden body at stage 0 | `roster.ts`, `body.ts` | as above | as above | as above | shipped |
| **The Coast's four creatures** (`[PLACEHOLDER]` Shellhopper, Ember Gull, Palm Glider, Reef Stone) | the Coast (wandering, logged) **and** the Sanctuary (visiting once met) | **two different bodies**: the A2 placeholder at the Coast, the garden body (`VISITOR_LOOK`: round, strider, strider, quad) in the garden | `zoneCreatures.ts` + `view.ts`; `roster.ts` + `body.ts` | — | none at the Coast; procedural in the garden | none / eyes | shipped placeholders |
| **The ride dragon** | **no mode** (`loadDragonRig` is exported and never called) | a real rigged creature, the art precedent | `dragon/fel-dragon-p4s5-lod{0,1,2}.glb`; rider `elijah-hero.glb` | 30,802 / 10,350 / 3,389 triangles; 3 maps → 12 / 12 / 3 MB | 65 `DR_` bones, **8 clips** (idle coil, glide, surf, mount, dive, launch, swoop dunk, jump-off), 5 morphs, LOD forcing, rider seat | none | built, unmounted |
| **Kaelor and Kaelor's four looks** (Sand, Tide, Ember, Court) | — | — | proposal only: `docs/world-concepts/partner-roster.jpg` (Blender blocks), the winged partner of the car-dunk key art | — | — | — | **proposal**: "change, as described" (OWNER-DECISIONS 2026-12-03); nothing wired until the art arrives |
| **The six named companions** | — | — | proposals (`partner-roster.jpg`) | — | — | — | C3 panther, C7 bison: **skip**. C4 ram, C5 manta: **change** into world creatures (log them, as the Coast's). C6 owl: a cameo by the guide. C8 fox: the friend's partner at the end of Chapter 2 |

### 2c. Story foes and bosses

| Who | Where | How | Builder | Size | Motion | Status |
|---|---|---|---|---|---|---|
| A2's five archetypes (`[PLACEHOLDER]` Brute, Skitter, Caster, Flyer, Swarmling) | the story's camps, the yard | primitives in the archetype's colour: brute a box, flyer a sphere with a flat box, swarm a sphere, skitter and caster a capsule | `view.ts buildMonsterBody` | 1–2 meshes, sized to the capsule | **none** (no animator; the attack's tell, strike and recovery are not shown on the body) | placeholder |
| The Glints (light spirits on the chain) | Chapter 1, the chasm | the flyer placeholder, 0.5 / 0.8 m, `light` | as above | 2 meshes | none (hovers) | placeholder |
| Stonebanner (mid-boss) | Chapter 1's arena | the brute placeholder at 3.1 m | as above | 1 box | none | placeholder |
| The Stillwarden (Chapter 1's boss) | Chapter 1 | a capsule with two orange spheres (its weak points) | as above | 3 meshes | none | placeholder |
| World 2's foes (`[PLACEHOLDER]` Drizzle = the swarm, Gust = the flyer, the Storm Skitter = a Glint-like anchor in a skitter's body, the rim anchors = Glints at rim height) | Chapter 2 (`story.ch2` **0**, built dark; merged at `e0240487`) | A2's placeholders in storm grey `#64748b` | `world/ch2/bestiary.ts`, `world/ch2/view.ts`, A2's `buildMonsterBody` | 1–2 meshes each | none | built dark, read, not run |
| The Downpour (Chapter 2's mid-boss) | Chapter 2 | A2's brute **box** at 1.1 / 3.2 m | as above | 1 box | none | built dark |
| The shadow rival (Chapter 2's boss) | Chapter 2 | **the player's own look, spawned a second time** through `CharacterLibrary` and drained to grey `#8b8f96`; casts no shadow; weak points at a player's height | `AdventureMode.ts` (`spawnShadow`), `ch2/bestiary.ts SHADOW_BOSS` | one person (the kit's cost, §3 F8) | the people's clips | built dark; **a second kit spawn in one scene: the first screen to check for F11** |
| The friend (a younger kid) | Chapter 2, outside the fence | **one capsule and a sphere head**, merged, sky blue and hood navy | `world/ch2/view.ts` | 1 mesh | none | built dark `[PLACEHOLDER]` |
| The art for all of them | — | — | `docs/ART-PROMPTS.md` §3b, `docs/ART-BRIEF-CONSOLE-GRADE.md` §4 | — | — | asked for, not delivered |

---

## 3. What the pictures and numbers show

Each finding names its picture (in `.../models-audit/evidence/`, the rest beside it). **F** = a fault to fix; **K** = a fact the plan
keeps (it works and is not touched).

**F1. One creature has two bodies.** The partner the player raises wears the garden's body in the Sanctuary (eyes with a shine, ears,
legs that walk, a tail, its line's horns or crest: `sheet-garden-quad-s2-war.jpg`) and **a capsule, a sphere and a flat box** in the
story, the Coast and the Battle Royale (`sheet-ph-fire-s2.jpg`: the same Pyre Wolf at stage 2). The Coast's four creatures are the same
split: a placeholder where they are met, the garden body when they visit. The placeholder has no face, no legs and no animation at
all (`NO_ANIM`; the movement view tilts the whole body). Nobody who raised a pup in the garden will recognise it on the road.

**F2. The garden body is built from primitives that read as primitives up close.** Wings are flat ellipse discs pushed through the body
(`sheet-garden-strider-s2-swift.jpg`: from the front, a T; `sheet-garden-round-s2-sage.jpg`), legs are six-sided cylinders cut flat
with no feet (`sheet-garden-quad-s1-scarf.jpg`), there is **no mouth** (eat, happy and refuse show only on the body), and the material
is one flat plastic colour per part (no texture, no fur, no rim). It reads well at the garden's own camera and size; it is the shape the
art will replace, so phase 5 fixes what the art keeps (the feet, the wings' membrane, a mouth, the faces' names) and no more.

**F3. Feet slide.** The walk cycle swings the legs at a fixed rate whatever the speed, so a foot on the ground moves slower than the
ground (`gait-slide.txt`; control: a leg built to plant reads 0 %): the pup slides **40–72 %** of its stride (`shots/garden-quad-s2-war-
move.jpg`), the strider **9–54 %**, the sprout, whose legs are 4 cm stubs, **94–97 %** (it glides). The faster and smaller the creature,
the worse.

**F4. Foes and bosses are boxes and capsules that do not move.** Chapter 1's boss, the Stillwarden, is a brown capsule 4.2 m tall
(`sheet-foe-stillwarden.jpg`) whose two weak points, the things the player aims at, are **drawn inside it**: the core (a 0.6 m sphere
0.9 m forward) sits wholly within the capsule's 1.6 m radius, and the cracked shoulder shows a sliver (`combat/bosses/defs.ts`
offsets against `world/view.ts`'s body; any lock-on marker is not part of the body); Stonebanner is a red box; a Glint a sphere
with a flat bar; the five archetypes the same (`sheet-line-foes.jpg`). None plays its attack: the tell (`tellSec`, 0.38–0.9 s), the strike and the recovery are timed in the defs and
shown only by the telegraph on the ground. Chapter 2's storm-born and the Downpour (merged at `e0240487`, built dark behind `story.ch2` 0) are the same
placeholders tinted grey. The art is asked for (ART-PROMPTS §3b) and not delivered; nothing stands in for it.

**F5. Growth reads as size.** Stage 0 → 1 → 2 scales the body 0.62 → 0.82 → 1.02 and adds parts (wings at stage 2, the line's horns,
legs or crest): `sheet-garden-quad-s0.jpg` against `sheet-garden-quad-s2-war.jpg`, and the row `sheet-line-garden.jpg`. The look at
each stage is right; **the moment between them** is not: `SanctuaryMode.redrawPartner` disposes the body and builds the next stage in
the same frame, so the size and the new parts pop, with a burst of emotes above it (only the growth look, belly and bearing, eases back
in). At the story's camera a creature is small: a stage-0 pup is 50 px of a 600 px desktop frame (`shots/garden-quad-s0-play.jpg`),
the stage-0 sprout 59 CSS px of a phone's 844 (`shots/phone-garden-round-s0-play.jpg`), and the line's marks (the war horns, the sage
crest) are a few pixels of that: the line shows at the garden's camera and hardly on the road.

**F6. The ride dragon is the best creature in the game, and nothing shows it.** A real rigged creature (65 `DR_` bones, membrane wings,
horns, a glowing chest, eight clips, three LODs: `sheet-dragon-lod0.jpg`), on the art brief's own pattern (a prefixed skeleton, clips as
separate groups, LODs). `loadDragonRig` is exported and never called. It is the proof that the creature pipeline phase 9 needs already
works in this engine, and the look reference for Kaelor's wings.

**F7. On phones, the rivals carry desktop triangles.** A forge rival is 85 CSS px tall at a court camera on the phone profile
(`shots/phone-rival-ace-court.jpg`; the crowd body beside it 79) and loads its LOD0, 30–38k triangles and 8–10 MB of maps, because
`perf.autoLod` is 0 (its LOD2, ~8k triangles, is built and shipped beside it). The player's kit on a phone already loads its halved maps
(19.7 MB against 61.6 on desktop) and is the body the camera is closest to.

**F8. What one body costs a phone** (the phone profile, a fresh page per body, against the empty stage: 8 draws, 1 mesh; the
pictures are `shots/phone-<id>-play.jpg`):

| Body | Draws (over the empty stage) | Active meshes | Texture MB | Load, s | Frame time vs the empty stage | Height at the story camera / a court camera, CSS px |
|---|---|---|---|---|---|---|
| empty stage (control) | 8 (+0) | 1 (+0) | 0.0 | 0 | 1.00x | 0 / — |
| the scan (owner), phone file | 15 (+7) | 7 (+6) | 10.6 | 13.6 | 1.64x | 212 / 79 |
| the kit, male (guest) | 25 (+17) | 12 (+11) | 19.7 | 14.7 | 1.26x | 204 / 76 |
| the kit, female | 23 (+15) | 10 (+9) | 19.5 | 15.5 | 1.24x | 189 / 71 |
| the coach | 26 (+18) | 12 (+11) | 19.0 | 12 | 1.33x | 209 / 78 |
| a forge rival (ace), LOD0 | 24 (+16) | 8 (+7) | 11.1 | 13.4 | 1.32x | 229 / 85 |
| a crowd body (bramble) | 12 (+4) | 4 (+3) | 21.2 | 9.1 | 1.19x | 214 / 79 |
| ride dragon, LOD0 | 20 (+12) | 7 (+6) | 12.0 | 15.1 | 2.05x | 432 / — |
| ride dragon, LOD2 | 19 (+11) | 6 (+5) | 3.0 | 12.6 | 1.58x | 431 / — |
| garden pup, stage 2, War line | 35 (+27) | 15 (+14) | 0.0 | 4.8 | 1.09x | 130 / — |
| garden strider, stage 2, Swift | 29 (+21) | 12 (+11) | 0.0 | 4.9 | 1.10x | 183 / — |
| garden sprout, stage 0 | 21 (+13) | 8 (+7) | 0.0 | 5.1 | 1.10x | 59 / — |
| A2 placeholder, fire, stage 2 | 15 (+7) | 4 (+3) | 0.0 | 5.5 | 1.12x | 121 / — |
| the Stillwarden (A2 boss) | 15 (+7) | 4 (+3) | 0.0 | 5.3 | 1.17x | 547 / — |
| empty stage again | 8 (+0) | 1 (+0) | 0.0 | 0 | 1.02x | 0 / — |

The surprise is the garden body: **a stage-2 pup costs a phone +27 draws and 14 meshes, more than a whole forge rival (+16, 7) and
more than the ride dragon (+12, 6)**, even trimmed, because it is fifteen to nineteen separate primitives and each one is drawn twice
(the colour pass and the one shadow map). The A2 placeholder costs +7 and 3. The story's row has 5 draws of room
(`adventure-story` 81 / 86 upright) and the Battle Royale's 18 (86 / 104), so **the garden body cannot simply replace the placeholder
on a phone**: phase 2 has to build it as one mesh. That is the same shape the art will arrive in (one skinned mesh per creature,
ART-BRIEF §4), so the work is not thrown away when the files land.

**F9. Kaelor and the companions exist only as a picture.** `docs/world-concepts/partner-roster.jpg` (Blender blocks) and the car-dunk key
art; no file, no builder, no knob. The card's verdict (OWNER-DECISIONS 2026-12-03): Kaelor "change, as described" (the last, flying
stage the partner grows into, not a slot-1 creature; the four looks as branches driven by the Sanctuary's care, one system); the ram
and the manta become world creatures; the owl a cameo by the guide; the fox the friend's partner; the panther and the bison skipped.
The alignment look the Sanctuary plans (Pole A / Pole B, `alignment.ts`) is a model with no body yet.

**F10. 63 MB of retired bodies ship with every deploy.** `public/models/athletes/` (the 22 Meshy athletes and 19 named Meshy bodies,
`sheet-meshy-m22.jpg`, `sheet-line-meshy22.jpg`) is loaded by no mode since the owner took them off the roster (2026-10-16); only the
credits list and the dev model viewer name it.

**F11. The second time the kit body is spawned in one scene, its hair floats above the head.** Measured, not guessed: in one page,
spawn the guest's kit, dispose it with `SpawnedCharacter.dispose()` (the modes' own way) and spawn it again. The first body's buzz cut
sits on the head (its box 1.53–1.74 m, the head bone at 1.53); the second body's is a 2 cm sliver at **1.81–1.83 m**, floating above a
bald head (`sheet-kit-male.jpg`, `shots/kit-male-close.jpg`; the first spawn, `shots/phone-kit-male-close.jpg`, is right). It repeated
on two runs (the second with the modes' own dispose only), and no first spawn on either profile shows it. Not established: which
screens spawn the kit twice in one scene (Chapter 2's shadow rival is one by construction: the player's look spawned again, drained
to grey; a look change in the Closet's preview, a rematch and a story respawn are the other candidates) and
why (the hair's fit or the merge on a second spawn, assumption). Phase 6 starts with it.

**K1. The people hold up.** The kit (`sheet-kit-male.jpg`, `sheet-kit-female.jpg`), the coach (`sheet-coach.jpg`) and the 24 forge
rivals (`sheet-rival-ace.jpg`, `sheet-line-rivals.jpg`) are one rig (22 joints, 313–314 clips), all idle without a T-pose, run without a
pop, carry the face rig at runtime (the rivals' files have no morphs; the 51 CC0 shapes are added on spawn) and read as people at the
story's camera (`shots/rival-ace-play.jpg`). The work left on them is the art pass's (faces at close range, the collar's points on the
kit tee: `shots/kit-female-front.jpg`) and phone cost (F7). The crowd's Meshy bodies (`sheet-crowd-bramble.jpg`) are fine at the
stands' distance, which is the only distance they are seen at.

**K2. The scan** (`sheet-scan.jpg`) is one mesh with clothes, hair and face baked in: no face rig, by construction. Its remake is the
owner's decision 9 in PLAN-ART and is not re-opened here.

---

## 4. The bar for a model change to ship ON

The same bar the depth pass and the art pass used, applied to bodies:

1. **0 restores today exactly.** Every change ships behind a new knob appended to `lib/feel-panel/knobs.ts` at 0, and a same-frame A/B
   (the knob at 0 against `main`'s build) shows no difference in the pictures or the rows.
2. **No row is raised.** Every `mobileBudget.json` row the change can reach is re-measured upright **and** sideways with that row's own
   sweep, and stays inside on draws, active meshes and texture MB. Where a row has no room (the city's 76 / 76, Venice's 67 / 67), the
   change ships less there and says so; it never asks for a bigger row.
3. **The pictures say yes.** This lane's sheets re-shot tile for tile, before beside after, at play distance and close up, on both
   profiles. A body that is better in the close-up but worse at play distance is not better.
4. **No gameplay moves.** Hitboxes, capsules, speeds, timings, camera numbers and scores are untouched; a body is drawn inside the shape
   the game already tests against (a test pins its bounds where a phase changes one).
5. **A creature can never brick a mode.** A missing or failing file falls back to today's body, as the people's Gate 0 already does.
6. **The full gate:** `npx tsc --noEmit` 0, `scripts/ci-suite.ts` green, the three vitest shards green, counts only up.

---

## 5. The 10 phases

**Three build lanes, never more** (LANES §5, PLAN-FINISH "Capacity"): **C, the creatures** (phases 2–5 and the sweep), **P, the people**
(phases 6–7), **K, Kaelor and the art landing** (phases 8–9). C and K share `lib/sanctuary/body.ts`, so K starts its body work after C's
phase 5 lands; P touches no creature file. **The Physics Arena is frozen: no phase touches `PhysicsArena*`, `lib/babylon/arena/**` or
its rows.** Every phase ships behind a new knob appended to `lib/feel-panel/knobs.ts` (0 = today exactly), with a same-frame A/B under the FEL Look (`look.fel*` on, the owner's look), the
full gate, its rows re-measured upright and sideways on the rows' own method, and this lane's sheets re-shot tile for tile.
`lib/sanctuary/**` is free now that `lane/sanctuary-finish` (#838) has landed; `lane/story-ch2` has landed too (`e0240487`), so `AdventureMode.ts` / `world/view.ts` are free;
their hooks into those files stay small and commented.

**No phase raises a row.** Where a row has no room (the city's 76 / 76 draws, Venice's 67 / 67), the phase ships less there and says
what is left.

| # | Phase | Lane | Needs owner input? | Size |
|---|---|---|---|---|
| 1 | Baseline audit and this plan | models-audit | no | done |
| 2 | One body per creature, everywhere | C | no | M |
| 3 | Feet that plant, and motion on every creature | C | no | S–M |
| 4 | Foes and bosses: in-engine stand-ins that move | C | no | M |
| 5 | Growth that reads: wings, feet, faces, the evolution moment | C | no | M |
| 6 | People on phones: the LOD chain and the cloth, row by row | P | no | M |
| 7 | Crowds and onlookers: the forge front row, the retired files | P | the retired files' removal only | S |
| 8 | The Kaelor line, in-engine (stand-in) | K | which version (call 1), shipped at 0 until then | M–L |
| 9 | The creature loader, ready for the art | K | no | M |
| 10 | The sweep: every row, the before/after book | C | no | S |

### Phase 2 — One body per creature, everywhere (lane C)
**Scope.** The partner in the story, the Coast and the Battle Royale, and the Coast's four creatures, wear **the Sanctuary's body**
instead of the A2 capsule, with the same species, stage, line, tint and accessory the save gives it in the garden. The movement view's
speed and air state drive the garden's acts (walk, run, idle, a jump pose, a landing). One creature, one look, in every place (F1).
Because the garden body costs a phone +27 draws against the placeholder's +7 (F8), it goes on the road **as one mesh**: the garden
body's parts baked into a single vertex-coloured mesh on a small skeleton (body, head, four legs, tail, two wings: about ten bones),
the bones driven by the same `animateBody` numbers, so the garden and the road move alike. One skinned mesh per creature is also the
shape the art arrives in (ART-BRIEF §4), so phase 9 swaps the file in under the same bones' jobs. Knob **`art.creatureBodyV1`** 0.
**Files.** New `lib/babylon/adventure/world/creatureBody.ts` (the adapter: a `PlaceholderBody`-shaped wrapper, so every caller and
`ch2/view.ts`'s storm tint keep working) and `lib/sanctuary/bodyBake.ts` (the one-mesh bake of a `GardenBody`, pure of any mode); one-line
hooks where `buildCreatureBody` is called (`AdventureMode.ts`, `AdventureBRMode.ts`, `lib/adventure/coast/zoneLife.ts`); `body.ts`
imported, not edited.
**Bar.** On the phone profile a baked creature costs **≤ +7 draws and ≤ +3 meshes** (the placeholder's own cost, this lane's rig);
`adventure-story` ≤ 86 draws / 52 meshes, `coast_zone` ≤ 164 / 81, `adventure_br` ≤ 104 / 41, both orientations, on each row's own
sweep. If a row will not hold, that mode keeps the placeholder on phones and the phase says so. Pictures: the story, the Coast and the
BR at play distance, before / after, both profiles.

### Phase 3 — Feet that plant, and motion on every creature (lane C)
**Scope.** The walk cycle's stride follows the ground speed (ω from the speed and the leg's length, so a foot on the ground moves with
the ground): today the feet slide 40–72 % on the pup, 9–54 % on the strider and 94–97 % on the sprout (F3). The sprout, whose feet are
4 cm long, **hops** instead (contact on each landing). A lean into turns, a squash on landing, the head leading a turn. Knob
**`art.creatureGait`** 0.
**Files.** A new `lib/sanctuary/gait.ts` (pure: stride, contact, lean), called from `animateBody` by one commented hook.
**Bar.** `gait-slide.mts` < 10 % at walk and run for every shape and stage (its control reads 0 %); no new mesh (`sanctuary` row
unchanged: 232 / 279 draws, 154 / 185 meshes sideways); the move frames on the sheet.

### Phase 4 — Foes and bosses: in-engine stand-ins that move (lane C)
**Scope.** The story's capsules and boxes (F4) become **stand-ins built in code** from ART-PROMPTS §3b's own descriptions, until the art
agent's files arrive: the Glint a glowing orb with two ribbon trails; the Skitter a bramble critter; the Flyer a wind sprite; the Brute
and Stonebanner stacked stone with a banner; the Caster and the Swarmling; the Stillwarden a stone-and-moss gatekeeper whose two weak
points are glowing cores **set in its surface where the def puts them** (today they are inside its body, F4: the body is shaped round
the weak points, the weak points never move). One merged, vertex-coloured mesh per still part, the moving parts on nodes. Each moves from its def's own
timings (no number changed): the tell (`tellSec`) a wind-up lean, the strike, a flinch on a hit, a collapse on defeat. Chapter 2's
storm tint still paints them. Knob **`art.foeBodiesV1`** 0.
**Files.** New `lib/babylon/adventure/world/foeBodies.ts`; one hook in `world/view.ts buildMonsterBody` (Chapter 2's storm-born take it through the same call).
**Bar.** `adventure-story` ≤ 86 / 52 on the whole-world sweep; on the phone profile the boss ≤ +7 draws (its placeholder's cost today) and each foe no more than its placeholder today; hitboxes and capsules
unchanged (the body is drawn inside the same capsule: a test pins its bounds, and that each weak point's centre is on or outside
the body's surface, facing out).

### Phase 5 — Growth that reads (lane C)
**Scope.** The Sanctuary's body at console intent, from code: wings shaped as a membrane over three finger bones, not flat discs (F2);
legs that end in feet; a mouth that opens for eat, happy and refuse, and brows of the head's own colour for sad and notice (the faces of
ART-BRIEF §4's morph names, `blink`, `happy`, `eat`, `sad`, `surprised`, so the art drops into the same calls); the evolution moment
without a pop (the stage's size eases, new parts grow in over ~1 s with a burst of the element's light, F5); the line's marks sized to
read at play distance on a phone (≥ 3 CSS px, F5). The garden takes phase 2's one-mesh bake too, so the new parts cost the
`sanctuary` row nothing: at this rig's +13 to +27 draws a creature, the seven in a full garden are most of that row's 232 (an estimate; the row's own sweep decides). Knob **`art.growthReads`** 0.
**Files.** `lib/sanctuary/body.ts`, `lib/sanctuary/bodyBake.ts` (phase 2's), `lib/sanctuary/bodyBatch.ts`.
**Bar.** The `sanctuary` row with the fullest garden (7 creatures) ≤ 279 draws / 185 meshes sideways, ≤ 60 MB; the 3 × 3 × 3 sheet
(shape × stage × line) re-shot.

### Phase 6 — People on phones: the LOD chain and the cloth, row by row (lane P)
**Scope.** First the kit's hair on a second spawn in one scene (F11): find which screens hit it (Chapter 2's shadow rival first), fix it, and pin it with a test
(spawn, dispose, spawn: the hair's box on the head). Then two things the art pass built and left at 0 (§7): `perf.autoLod` (phones load the player's LOD1 and every rival's LOD2) shipped
0 because the 1v1 row's draws rose 101 → 110 with it on; find why (`bodyMerge.ts` against a LOD file's parts is the first suspect,
assumption), fix it, then turn it on mode by mode where every row holds or drops. Then `art.clothSway` on each hoops row. Also the
phone rival at LOD0 today carries 30–38k triangles to stand 85 CSS px tall at a court camera (F7). New knob **`perf.autoLodRows`** (the per-mode list) 0.
**Files.** `lib/babylon/core/autoLod.ts`, `autoLodDistance.ts`, `bodyMerge.ts`, `clothSway.ts`.
**Bar.** `onevone`, `threevthree`, `dunk`, `dunkduel`, `threepoint`, `volleyball`, `football` rows hold or drop on draws and meshes, and
drop on texture MB; the face at the court camera no worse (PSNR to desktop as lane/phone-ktx2 measured it).

### Phase 7 — Crowds and onlookers (lane P)
**Scope.** The forge front row (`crowd.forgeFront` 0; its v4 clips delivered, groan rejected) measured on the Dunk and 3-Point rows and
turned on where they hold, so the faces nearest the camera are the forge people rather than the Meshy scans the owner took off the
roster. The retired files leave the deploy **only if the owner says so** (call 3). Knob: the existing one, no new knob.
**Files.** `lib/babylon/visual/crowd/crowdFront.ts`, `crowdFrontSet.ts`.
**Bar.** `dunk` ≤ 155 / 81 / 220 MB, `threepoint` ≤ 264 / 103 / 173 MB, both orientations.

### Phase 8 — The Kaelor line, in-engine (lane K)
**Scope.** Kaelor, **"change, as described"** (STORY-PROPOSALS §5 C1–C2): not a slot-1 creature, but **the last, flying stage the
partner grows into**, for every species, and Kaelor's four looks as **finishes on that stage, chosen by the Sanctuary's own care**: one
system, not two. Recommended version (call 1, A): at stage 2 every species grows Kaelor's frame (swept membrane wings, a long tail with
a fin, the brow horn, the chest plate) in its own colours and with its own head, and the finish follows the line its care leans to:
**Ember** = War (power, fire: ember veins, a bigger horn), **Sand** = Swift (hang time: long light wings, sand-gold banding), **Tide** =
Sage (fins on tail and elbows, water-blue sheen), **Court** = no line ahead (climbing: claws, a court-line pattern). A finish shows only
once its chapter has opened it (Sand Chapter 6, Tide Chapter 7; Ember and Court from the start: assumption). The names stay
`[PLACEHOLDER]`. Built from the garden body's parts and phase 5's wings. Knob **`art.kaelorLine`** 0: **it ships 0 until the owner
picks the version**, then 1 if the rows hold.
**Files.** New `lib/sanctuary/kaelorLine.ts` (the frame and the finishes), one hook in `body.ts`.
**Bar.** `sanctuary` ≤ 279 / 185 sideways with the partner at stage 2 in each finish; `adventure-story` and `coast_zone` as in phase 2
when the partner is grown; a sheet of 3 species × 4 finishes.

### Phase 9 — The creature loader, ready for the art (lane K)
**Scope.** PLAN-ART phase 9's loader half, built now so the art drops in: `creatureLoader.ts` on `DragonRig.ts`'s precedent (its own
prefixed skeleton, LOD1 / LOD2 files, clips as separate files, KTX2 maps), a **creature Gate 0** (one prefix, ≤ 70 bones, the clip
names `idle walk run eat sleep happy pet notice`, the morph names `blink happy eat sad surprised`), the life sim's acts mapped onto
clips, and the procedural body as the fallback when a file will not load (a creature can never brick a mode). Proven on the shipped
dragon files (65 `DR_` bones, 8 clips, 3 LODs) and a small fixture. Knob **`art.partnersV2`** 0 (PLAN-ART's name).
**Files.** New `lib/babylon/creatures/creatureLoader.ts`, `creatureGate.ts`, `scripts/creature-gate-tests.ts`.
**Bar.** The gate's tests (a good fixture passes, a bad prefix, a missing clip and 71 bones fail); the dragon through the loader on the
sheet; the `sanctuary` row with 7 creatures at LOD2 (≤ 2,000 triangles each, ART-BRIEF §4) inside 279 / 185.

### Phase 10 — The sweep (lane C)
**Scope.** Every row this pass touched re-measured upright and sideways and dated in `mobileBudget.json` (measured values only, no
budget moved); this lane's sheets re-shot tile for tile (before / after); the owner's card with the pictures and the knobs.
**Bar.** Every touched row inside; every knob's 0 restores today exactly (the same-frame A/B per phase).

---

## 6. The art list

**Already asked for, not repeated here** (use those blocks as they are): the three partner species at three stages
(`docs/ART-PROMPTS.md` §2a, raised to console grade by `docs/ART-BRIEF-CONSOLE-GRADE.md` §4 and §4.1's paste block); the accessories
(ART-PROMPTS §2e); Chapter 1's foes, Glints, Stonebanner and the Stillwarden (ART-PROMPTS §3b, budgets in ART-BRIEF §4); people,
faces, hair and the court kit (ART-BRIEF §1.7–§1.9); the crowd bodies (ART-BRIEF §2.3). Their stand-ins are phases 2–5.

**New here:** Kaelor's line and its four finishes, the world creatures the companions became (the Coast's four, the manta, the ram), the
two cameos (the owl, the fox), and Chapter 2's storm-born. How to use a block, as in `docs/ART-BRIEF-SANCTUARY.md`: copy one whole
block, send it, put what comes back in `~/Claude/inbox/art/<YYYY-MM-DD>-models-<item>/` with a short `README.txt`; a lane takes it
through phase 9's loader and Gate 0. Nothing is sent anywhere by an agent. Names are working ids and stay `[PLACEHOLDER]`.

**The rules every creature file follows** (ART-BRIEF §0 and §4): glTF 2.0 binary, one creature per file, uncompressed (we compress);
metres, +Y up, facing +Z, feet on y = 0, transforms applied; its own skeleton with every bone prefixed by its id (≤ 70 bones; the ride
dragon's `DR_` is the precedent); PBR metallic-roughness, at most 3 materials; PNG maps `basecolor`, `normal` (OpenGL), `orm`, emissive
only where something glows, plus a 256² grey `sway` mask; face morphs `blink`, `happy`, `eat`, `sad`, `surprised`; clips as separate
animation-only `.glb` files on the same skeleton, 30 fps, seamless loops, no root motion; you make LOD0 only (our pipeline makes LOD1 and
LOD2); the owner's own artwork made with Grok on the owner's account; original designs, no likeness of any existing creature, character,
game or logo.

### 6.1 Kaelor's line: the partner's flying stage, and its four finishes (first)

**Why first:** the owner named Kaelor; it is the finale's partner (the car-dunk key art) and the shape every partner grows toward.
**Stand-in until it arrives:** phase 8 (`art.kaelorLine`), on the garden body.

> **Paste to the art agent:**
>
> **Make the grown, flying stage of three original creature companions for a family-friendly real-time 3D game, at console quality,
> sharing one family frame.** Each is the last stage of a partner the player has raised from a hatchling (the three species are a fire
> pup with ember markings and a flame-tipped tail, orange `#ea580c`; a light, long-legged wind runner with feathered crests, mint
> `#34d399`; a sturdy mossy earth creature with stone plates and sprouts, ochre `#a16207`). At this stage each keeps **its own head,
> colours and marks** and grows **the shared flying frame**: four strong legs, two broad swept wings with a soft membrane between three
> long wing fingers, a long tail ending in a fin, a single swept horn on the brow, a light chest plate. About **2.4 m long**, wingspan
> about **4 m**, a back a person could sit on (a saddle point between the shoulders, named `<id>_Seat`). Big, kind eyes; a readable
> silhouette from a high camera; hopeful, never fierce.
> Then **four finishes for each**, as extra material sets on the same mesh (no new geometry except where noted):
> **Ember** — glowing ember veins along the wings and tail (emissive), a slightly larger horn (a separate horn mesh);
> **Sand** — long light wings with sand-gold banding, a pale belly;
> **Tide** — small fins at the elbows and along the tail (separate fin meshes), a wet blue-green sheen;
> **Court** — climbing claws (separate claw meshes), a pattern of crisp painted lines like a court's markings across the wings.
> **Spec:** per species one `.glb` (`<species>-s2.glb`), LOD0 ≤ 20,000 triangles with a groomed fur or feather card layer ≤ 30 % of
> them, bones prefixed `<species>_` (≤ 70, wings with three finger bones each), the finishes as materials `<species>_<finish>_body`
> (2048² `basecolor`, `normal`, `orm`; `emissive` for Ember only), face morphs `blink`, `happy`, `eat`, `sad`, `surprised`, a 256²
> `sway` mask (white at wing tips, tail fin, crest). Clips, separate files: `idle`, `walk`, `run`, `eat`, `sleep`, `happy`, `pet`,
> `notice`, plus `takeoff`, `glide`, `land`. Original design; no likeness of any existing creature, dragon, character or game.

### 6.2 The world creatures: the Coast's four, the manta and the ram

**Stand-in until it arrives:** phase 2 (the garden body in its `VISITOR_LOOK` shape, everywhere).

> **Paste to the art agent:**
>
> **Make six small original wild creatures for a family-friendly 3D adventure game's sunny coast and climbing gym, at console quality,
> one `.glb` each.** They are met, befriended and logged by the player, never fought, and they visit the player's garden.
> `shellhopper` — a round little shore hopper with a spiral shell on its back, water blue `#0284c7`, about 0.4 m;
> `embergull` — a seabird with warm ember-tipped wings, orange `#ea580c`, about 0.8 m tall, wingspan 1.4 m;
> `palmglider` — a light gliding lizard with skin flaps between its legs, mint `#34d399`, about 0.9 m long;
> `reefstone` — a sturdy four-legged creature with coral and stone on its back, ochre `#a16207`, about 0.9 m long;
> `seaglider` — a gentle manta-like glider that skims over shallow water, deep blue, wingspan about 2 m;
> `cliffram` — a sure-footed climbing ram with curled horns, pale stone colours, about 1.1 m at the shoulder.
> **Spec:** each LOD0 ≤ 8,000 triangles, one material, 1024² `basecolor`, `normal`, `orm`; its own skeleton prefixed with its id
> (≤ 40 bones); face morphs `blink`, `happy`, `surprised`; clips `idle`, `walk` (or `swim` / `glide`), `run`, `notice`, `happy`, `sleep`.
> Rounded, readable shapes; big eyes; painterly. Original designs; no likeness of any existing creature, character or game.

### 6.3 Two cameos: the guide's owl and the friend's fox

**Stand-ins until they arrive:** none drawn (the guide stays a voice; the friend's partner is Chapter 2's end card, not built). Phase 9's
loader takes them when they land.

> **Paste to the art agent:**
>
> **Make two small original companion animals for a family-friendly 3D game, at console quality.** `lampowl` — a small round owl
> with soft amber eyes and a tiny lantern-glow on its chest feathers (emissive), about 0.35 m, who sits on a lamp post and carries a
> kind mentor's short messages; clips `idle`, `blink-look`, `hop`, `fly-in`, `fly-out`. `friendfox` — a small, bright, quick fox-like
> creature with oversized ears and a white-tipped tail, about 0.5 m long, the first partner of a younger kid the player helps; clips
> `idle`, `walk`, `run`, `happy`, `notice`, `sleep`. **Spec:** each LOD0 ≤ 8,000 triangles, one material, 1024² maps, own skeleton
> prefixed with its id, face morphs `blink`, `happy`, `surprised`. Original designs; no likeness of any existing creature or game.

### 6.4 Chapter 2's storm-born and the Downpour

**Stand-in until it arrives:** phase 4's foes in the storm grey Chapter 2 paints them (`world/ch2/view.ts`).

> **Paste to the art agent:**
>
> **Make three original storm creatures and one storm mid-boss for a family-friendly 3D adventure game set on a childhood street court
> in a storm, at console quality.** They are the storm's mood made solid, never scary for kids, no gore. `drizzle` — a small swarm
> creature like a living raindrop with stubby legs, about 0.6 m; `gust` — a darting wind kite with ribbon tails, about 1.2 m;
> `stormskitter` — a scuttling creature of storm debris (leaves, a bent sign, chain-link) held together by wind, about 0.9 m;
> `downpour` — the mid-boss, a hulking rain giant about 3.2 m tall whose body is a moving curtain of water over a stone core that glows
> when it can be hit. Grey-blue `#64748b` storm palette with a warm weak point. **Spec:** the three foes LOD0 ≤ 8,000 triangles, the
> boss ≤ 40,000; one material each (the boss two), 1024² maps (the boss 2048²); own skeleton prefixed with its id; clips `idle`, `move`,
> `attack`, `hit`, `defeat` (the boss adds `phase2`). Original designs; no likeness of any existing creature, game or logo.

---

## 7. Already built, waiting at 0 (not proposed again)

These exist in `main`'s code, were built by the art and perf passes, and ship at 0 or off. The plan uses them; it does not rebuild them.

| What | Knob / switch | Why it is at 0 | Where this plan picks it up |
|---|---|---|---|
| Phones load the player's LOD1 and the rivals' LOD2 | `perf.autoLod` 0 | the 1v1 row's draws rose 101 → 110 with it on | phase 6 |
| Cloth sway (shirt, shorts hem) | `art.clothSway` 0 | not yet measured on each hoops row | phase 6 |
| Light scattering under the skin (desktop and TV only) | `art.skinScatter` 0 | a look for the owner's eye; not a phone item | not in this pass |
| Full-size compressed (KTX2) kit maps on phones | `art.phoneKtx2` 0 | phones keep the halved PNG maps as before | phase 6 measures it again beside the LOD chain |
| Forge front row in the crowd | `crowd.forgeFront` 0 | v4 clips delivered, not yet measured on the Dunk and 3-Point rows | phase 7 |
| The female kit's re-rig (`rerig-v1` / `rerig-v2`, a bind-pose change on all 22 joints) | `heroBody.femaleRig` = `'v0'` (`lib/babylon/core/heroBody.ts`) | "off by default until the owner's GO" (anatomy plan) | not in this pass: it is already the owner's open call there |
| The ride dragon (65 bones, 8 clips, 3 LODs) | not mounted by any mode | the ride was never wired | phase 9 uses it as the loader's proof; mounting it is call 4 |

Shipped at 1 and counted as today's look (not changed by this pass): `art.faceRig`, `art.faceLife`, `art.eyeLife`, `art.hairFlow`,
`art.inkHeadOff`, `art.courtWatchers`, `art.veniceLocals`, `coast.townsfolk` (4), `sanctuary.growthLookOn`, `sanctuary.tintOn`,
`sanctuary.accessoriesOn`, `sanctuary.bodyTrimOn`, `sanctuary.growthShowOn`, `sanctuary.rebirthOn`, `city.lifePhonePeople`.

---

## 8. The owner's calls

Only the calls that are taste or cannot be undone. Everything else in the plan is reversible and needs no answer: it ships behind a knob
at 0, and the owner's eye on the pictures is the judge, as always. Each call has a recommended option; per the standing rule, a lane may
take the recommendation and flag it, except where marked **wait**.

1. **Which Kaelor (taste, wait).** The card's verdict was "change, as described": the last, flying stage the partner grows into, not a
   slot-1 creature, with the four looks as one branching system tied to the Sanctuary's care.
   - **A (recommended):** every species grows Kaelor's frame at stage 2 (the wings, the tail and fin, the brow horn, the chest plate),
     keeping its own head, colours and marks; the four looks are **finishes** on that frame, picked by the care line (Ember = War,
     Sand = Swift, Tide = Sage, Court = no line ahead), each opened by its chapter (Sand Chapter 6, Tide Chapter 7). One system, every
     partner, no second roster.
   - **B:** Kaelor is one more stage beyond stage 2 (an apex form), reached late; the stages the player has today stay as they are.
     Costs a fourth stage in the save, the growth rules and the art (a schema-free change, but a bigger one).
   - **C:** Kaelor is one shared creature every partner turns into at the end (the picture on the roster card, the same for all).
     Simplest art; loses "your partner, grown".
   Phase 8 builds A in-engine at `art.kaelorLine` 0 and does not turn it on until the owner picks.
2. **The finish for each line (taste; a lane may take the recommendation).** Ember = War, Sand = Swift, Tide = Sage, Court = no line
   ahead, as above. The alternative is to let the player pick a finish once it is open. Recommended: the care picks it (the card's own
   words: "driven by the Sanctuary's care").
3. **Take the retired athletes off the deploy (cannot be undone in production; wait).** `public/models/athletes/` (**63 MB**, 41 bodies: the
   22 Meshy athletes and 19 named Meshy bodies) is shipped with every deploy, yet no mode spawns from it: only the credits list and the
   dev model viewer name it (`lib/credits/credits.ts`, `app/dev/model/loader.tsx`). Recommended: **yes**, remove it from `public/` and
   the credits list in one lane, the files kept in git history (and the owner's archive) so they can come back. The other large
   folders (`meshy/` 38 MB, `candidates/` 52 MB) are still used by props, the dunk prefetch and the hero body, so they stay.
4. **Mount the ride dragon? (taste; not in this pass.)** The dragon is the best creature in the game today (a real 65-bone rig, eight
   clips, three LODs, membrane wings) and no mode shows it. Recommended: **not in this pass**; phase 9 uses it to prove the creature
   loader, and the ride is a gameplay question for the story's plan, not a models one.

Already open elsewhere and not re-asked: the female kit's re-rig (`heroBody.femaleRig`, the anatomy plan) and the art agent's licence
terms for its outputs (ART-BRIEF §0).

---

## 9. Assumptions and what was not measured

- `assumption:` "models" means looks and motion, not gameplay (stated at the top). No hitbox, speed, timing, camera or score is in any
  phase.
- `assumption:` the rig is an **esbuild bundle**, not a Next build (the Sanctuary rig's way). It builds the bodies through the modes' own
  builders, but not inside the modes: lights, fog, post and the other bodies of a scene are the mode's, so **a mode's row is quoted, not
  re-measured** here. Each phase re-measures its rows with their own sweeps. The rig writes its bundle into the scratch folder and
  deletes it on exit; no `.next-*` build was made, so none is left behind.
- The static page has no API, so a player spawn resolves as a guest. For the scan, the rig answers the page's `/api/v1/hero-body` read
  with what the server answers the owner (`body: 'scan'`), and the spawn is otherwise the game's own. No account, email or server
  setting was read or written.
- `assumption:` the people were shot as a **guest's default look** (the identity pipe's default) and the rivals with the NPC variety's
  pick for their id; a saved look can be heavier (hair, a jersey).
- `assumption:` the Sanctuary bodies were posed with `animateBody` at a fixed time and the walk at the shape's walking speed; the garden's
  life sim (eating, sleeping, the growth show) was not run.
- `assumption:` the foot slide numbers come from the cycle's own formula (`gait-slide.mts`), not from tracking feet in the pictures; the
  control (a leg built to plant) reads 0 %, and the move frames on the sheets agree by eye.
- `assumption:` Ember and Court open from the start, Sand at Chapter 6, Tide at Chapter 7 (the card ties Sand and Tide to those
  chapters and says nothing on the other two).
- `assumption:` the FEL Look (`look.fel*`, on `main`, not yet in `lane/finish-release` at the audit's base) changes how the bodies
  are lit and graded, not their shape, rig, motion or draw count; the sheets are re-shot under it when it lands (§1).
- SwiftShader: frame times are relative to the control only; GPU memory is the textures' count, not the driver's.
- Not measured: a real phone; production; the replay and intro close-ups; Chapter 2's bodies (merged at `e0240487` behind `story.ch2` 0: read, not run, and not on the sheets); the
  ride dragon inside a mode (none mounts it); the people's saved looks; the Sanctuary with seven creatures at once (the row's own sweep
  owns that).
- Nothing in the app changed. No knob was added, so no knob ships; no tuned number moved; no test was relaxed.

---

## 10. Phases 2, 3, 4, 5 and 10 carried out (lane/models-c, 2026-12-22)

- **Phase 2** (`art.creatureBodyV1`, ships 0): `lib/sanctuary/bodyBake.ts` bakes a built garden body into one vertex-coloured mesh whose
  vertices follow the body's own nodes on the CPU (no skeleton: a skinned mesh counts as a person in `skinnedBodies` and takes the
  people's AnimeInk, kicker, ramp and rim passes; phase 9 should know). `lib/babylon/adventure/world/creatureBody.ts` wears it on the
  road through one hook each in `AdventureMode.ts`, `AdventureBRMode.ts` and `zoneLife.ts`; a failing build falls back to the capsule.
  Phone cost +3 draws / +1 mesh a creature (the bar: +7 / +3). Not shot: the modes at play distance.
- **Phase 3** (`art.creatureGait`, **ships 1**): `lib/sanctuary/gait.ts`. Slide (`scripts/probes/models-c/gait-measure.ts`, both feet
  of a pair counted, which is why today's cycle reads about 100 % where §3 F3 counted the stance half): pup 100 % → 0–0.2 %, strider
  100–170 % → 0 %, sprout 99–100 % → 0.8–3.9 % (a hop with a Hermite flight curve).
- **Phase 4** (`art.foeBodiesV1`, ships 0): `lib/babylon/adventure/world/foeBodies.ts`, one hook in `world/view.ts buildMonsterBody`.
  Tests pin each body inside its capsule and each weak point's centre on or outside the surface, facing out. The Stillwarden's
  weak points are on its surface now (F4). Left: the read at play distance (§8 note in OWNER-DECISIONS).
- **Phase 5** (`art.growthReads`, ships 0): `lib/sanctuary/{face,reads}.ts` and `body.ts`: a mouth and brows (the five faces by
  ART-BRIEF §4's names), membrane wings over three bones, paws, the evolution eased over 1.1 s with a burst, the body baked to one mesh
  in the garden (a failing bake keeps the parts). Left: the 27-tile sheet.
- **Phase 10**: the rows re-measured upright and sideways (FEEL-PANEL, "models-c"); none rose, so `mobileBudget.json` is unchanged
  (as shipped every row is its value with the knobs at 0, which matches the file's `sanctuary` 232 / 154 / 50). Finding:
  `coast_zone` reads 84 MB of texture with every knob at 0, over its 76; not this lane's. The sheets were re-shot under the FEL Look,
  before beside after, desktop and phone.
- `assumption:` the road partner wears no growth-look size; `assumption:` the strider's wings are membranes as the pup's; the growth
  look's warmth now glows every baked part (it lit only the body's own material before).

---

## Phases 8 and 9, as built (lane/models-k, 2026-12-22)

- **Phase 8**, `lib/sanctuary/kaelorLine.ts`, one hook in `body.ts` (the frame before the trim and the bake), the partner's spec in
  `SanctuaryMode.ts` and `creatureBody.ts` (`partnerRoadSpec`). `art.kaelorLine` ships **1**: the bar held (the `sanctuary` row in
  every finish, worst 265 / 171 sideways of 279 / 185; the road rows reachable only with `art.creatureBodyV1`, where the partner stays one
  mesh inside the capsule; the 3 species x 4 finishes sheet). With `art.growthReads` 1 the frame costs nothing (baked into the one mesh).
- **Phase 9**, `lib/babylon/creatures/{creatureGate,creatureLoader}.ts`, a fixture made in code, `scripts/creature-gate-tests.ts`.
  `art.partnersV2` ships **0** (no art yet; no mode calls it). The dragon passes its own rules and loads at each LOD; seven ride dragons
  at LOD2 cost 63 draws / 49 meshes on the phone profile against today's seven procedural bodies' 81 / 60 (the gallery, not the row's
  sweep: an estimate until the first file).
- Rows, numbers, flags and what is left: `docs/FEEL-PANEL.md`, "models-k".

## 10. Phases 6 and 7: results (lane/models-p, 2026-12-22)

The rows, the method and the pictures are in docs/FEEL-PANEL.md, "lane/models-p". The decisions and the findings for the owner are in
docs/OWNER-DECISIONS.md, "The models pass, phases 6 and 7". The evidence (sheets and raw rows) was left in the lane's scratch folder
and named in its report. The evidence is not in the repository.

| Item | Result | Knob, ships |
|---|---|---|
| F11 (the hair on a second spawn) | **fixed**: CPU skinning wrote the posed shape into geometry shared with the loaded file; the part now copies it first. Pinned by `scripts/kit-respawn-tests.ts` | `art.sharedSkinGuard` **1** |
| Chapter 2's shadow rival | not a second kit spawn as built: a tinted request gets a forge roster rival (`rosterUrlFor`), so it never hit F11 and does not wear the player's look (§2c's row is what the outline wants, not what is built) | none; recommendation in OWNER-DECISIONS |
| `perf.autoLod`'s 1v1 rise (101 → 110) | not reproduced on today's tree; the rise left is the Dunk's onlookers casting into the phone shadow map, a load-timing race that also happens with every knob at 0 | `perf.crowdPhoneCastNow` 0 (it reaches every phone mode with onlookers; those rows were not re-measured) |
| `perf.autoLod` row by row | `onevone`, `threevthree`, `dunkduel`, `threepoint`, `volleyball` hold on draws and meshes upright and sideways and drop 41 to 73 MB of texture memory. The LOD1 file's maps are closer to desktop at the court camera. `dunk` holds only with the crowd fix. `football` is not listed | `perf.autoLodRows` 0, `AUTO_LOD_ROWS` measured; the pictures are not complete |
| `art.clothSway` on the hoops rows | **bug fixed**: with the knob at 1, 1v1 failed to load on phones and the Dunk's kit drew white (the cloth plugin was not registered, so a cloned garment material threw). With the fix, the 1v1 and Dunk rows hold upright and sideways (no draw added); 3v3, Dunk Duel and 3-Point not re-measured | 0 (the owner's eye) |
| `crowd.forgeFront` (phase 7) | phone rows identical on and off in both modes and orientations (a phone never bakes the fans); the desktop picture could not be shot on software GL | `crowd.forgeFront` 0 |

What is left: the desktop pictures of `crowd.forgeFront`; the sideways and three remaining modes' pictures and a same-frame LOD-geometry A/B for
`perf.autoLodRows`; the other phone onlooker rows for `perf.crowdPhoneCastNow` (then the Dunk joins `AUTO_LOD_ROWS`); a football repeat;
the owner's look at `art.clothSway`.
