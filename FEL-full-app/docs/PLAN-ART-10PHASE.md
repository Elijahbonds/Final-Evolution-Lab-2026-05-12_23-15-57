# The art pass: ten phases to console-grade players, courts, worlds and creatures (plan, 2026-12-04)

**Owner, 2026-12-04** (chat, relayed by the coordinator; recorded in `docs/OWNER-DECISIONS.md`, "owner 2026-12-04: the art pass"):
*"Might need to plan a pass for the art, models and environments. Still not at the bar. A lot better tho. The models should be console
grade."*

**Status: PLAN.** Lane `lane/art-plan` wrote this file and `docs/ART-BRIEF-CONSOLE-GRADE.md`, added two read-only probes
(`scripts/probes/art-plan/`), and changed no game code, art or tuned number.

| Question | The owner's answer (multiple choice) |
|---|---|
| What first | **The players:** bodies, faces, skin, hair, jerseys, shoes. Then courts and arenas, then the story worlds and Venice, then creatures and partners |
| Where the art comes from | **The owner's 3D art agent (Grok) makes the base models. We finish them:** rig fixes, LODs, materials, wiring |
| Phones | **Full detail, auto-scaled.** Every model is built at console grade; lighter versions are generated automatically so phones stay inside their `mobileBudget.json` rows. Desktop and TV get full detail |
| What "console grade" means | **All four:** faces and skin; hair and cloth motion; lighting and materials (shine, shadows, sweat, the wood floor, the glass backboard); living environments (a reacting crowd, weather, life, no empty spaces) |
| Benchmark | **The top commercial basketball sim**, for players and arenas, **as a look benchmark only.** Its name and assets are never used or copied |

## The ten phases at a glance

| # | Phase | Needs new art? | "Done" in one line |
|---|---|---|---|
| 1 | Players in-engine: skin, eyes and hair shading | no | Face close-ups before/after at both profiles; desktop skin scatters light, eyes have a wet highlight, hair has a flowing highlight; 0 shader programs linked during play; every hoops phone row still inside |
| 2 | Players in-engine: cloth and hair motion, and the LOD pipeline | no | Jersey tails and shorts sway (≥ 2 cm at a sprint, 0 skin-through pixels); the LOD build script and the in-game LOD switch run on today's bodies, and every hoops row holds or drops |
| 3 | Players art I: the console-grade body and face | **yes** | One male and one female body from the art agent pass Gate 0 and §5 of the brief, play every clip, and replace the kit body behind a knob; the phone uses only LOD1/LOD2 and stays inside every hoops row |
| 4 | Players art II: hair, the court kit, shoes, and the cast | **yes** | Four hairstyles, the jersey, shorts, shoes and socks at the brief's spec on both bodies; rivals and teammates move onto the new bodies; rows hold |
| 5 | Courts in-engine: floor, glass, light and crowd life | no | Real venue light (HDR), a varnished floor and a glass backboard on every hoops court, the crowd reacting on every make; 0 "empty" court frames in a 60 s sample; rows hold |
| 6 | Courts art: the hoop, ball, an indoor arena and the crowd bodies | **yes** | The split hoop (stanchion, glass, rim, moving net) and ball replace the 97k-triangle scan; an indoor arena location behind a knob; 12 crowd bodies that clap; rows hold |
| 7 | Venice: the hub and its courts at console grade | partly | Venice's set, foliage and life to the bar; `venice_hub` and the court rows inside, with headroom back |
| 8 | Story worlds: World 1 and the Coast | partly | World 1 and the Coast districts built from kits to the bar; `adventure-story` and `coast_zone` inside |
| 9 | Partners: the three creatures and the ride dragon | **yes** | The three partners at three stages replace the primitive bodies in the Sanctuary, the Coast and the story; the `sanctuary` row (finish phase 6) holds |
| 10 | Story foes and bosses, and the sweep | **yes** | Foes, spirits and bosses replace the placeholders; every row re-measured; the before/after book at both profiles on the owner's card |

Phases 1, 2 and 5 need **no new art**: they are the in-engine work we can start now (§ "Start now"). Phases 3, 4, 6 and 9–10 start
when the art agent's files arrive, in the brief's order.

---

## How this fits the finish pass (docs/PLAN-FINISH-10PHASE.md)

The owner asked for this pass to run **alongside the finish pass's phases 3, 5 and 6**. It does not add a lane on top: the machine's
limit is **3 lanes at a time in total** (PLAN-FINISH "Capacity": 4 cores, one browser rig at a time), and the art lanes take the
finish phases' look slots.

| Finish phase | Its lanes (PLAN-FINISH) | The art pass beside it | How they share |
|---|---|---|---|
| **3** Basketball: looks finished, sound and juice | finish-p03-net, finish-p03-sound, finish-p03-look | **Art phases 1, 2 and 5** | `assumption:` art-p01 **is** finish-p03-look's bodies half (the shading), and art-p05 its courts half; finish-p03-look keeps the HUD hosts. The moving net stays finish-p03-net's (art phase 6 later replaces the hoop model under it, keeping its net rig) |
| **5** Story + Venice: controls, look, sound | finish-p05-move, finish-p05-look, finish-p05-sound | **Art phases 7 and 8** | art-p07/p08 **are** finish-p05-look |
| **6** Sanctuary: the care loop's feel, look and sound | finish-p06-garden, finish-p06-care, optionally finish-p06-look | **Art phase 9** | art-p09 **is** the optional finish-p06-look; the partners' bodies are its work |

Art phases 3, 4, 6 and 10 depend on when the art arrives, not on the finish pass, and run in whatever slot is free. Every art lane
follows PLAN-FINISH "How every phase ships": behind a feel-panel knob whose off value restores today exactly, a same-frame A/B, the full
gate, the phone rows re-measured, a card with pictures and numbers.

**Capacity, in practice:** at most 3 lanes at once across both passes; one browser rig at a time (`/home/user/wt/gate-run.sh`); heavy
CPU jobs through `/home/user/wt/cpu-run.sh`. Disk was 8.2 GB free on 2026-12-04, under LANES §5's floor: **every art lane deletes its
bundles, LOD trial files and frame strips at the end of each phase.** Art files are big: a delivery's source files stay in the owner's
inbox (`~/Claude/inbox/art/`), never in a worktree.

---

## The console-grade bar, in numbers

The benchmark is the top commercial basketball sim, judged as **qualities anyone can see**: no names, layouts, systems or assets of
it. Our target is **WebGL2 on desktop and TV** (the `desktop` and `high` tiers of `lib/babylon/scene/QualityTier.ts`); phones get the
same models through the automatic LOD chain, inside their `mobileBudget.json` rows. **Every bar below is this lane's,** marked
`assumption:`, with the reasoning. The owner's eye is the final judge of the look.

### A. Faces and skin

| Measure | Desktop / TV bar | Phone bar | Reasoning (`assumption:` all) |
|---|---|---|---|
| Head + body triangles (LOD0) | 35,000–45,000, the head ≥ 12,000 | LOD1 ~50 % (hero), LOD2 ~25 % (others) | A face reads at console grade when its loops carry the expressions; 12k on the head is about what a broadcast close-up needs, 1.5× today's 8,217 (MakeHuman's head, measured by skin weight) and half the owner's scan's 23,605 |
| Face maps | 2048²: base colour, normal, ORM, thickness, cavity | 1024² (hero), 512² (others) | Today the face shares one 2048² base colour with the whole body and has no roughness, AO or thickness map |
| Skin shading | **screen-space subsurface scattering** driven by the thickness map (Babylon PBR's `subSurface.isScatteringEnabled` with the prepass renderer); roughness by region (ORM); cavity in the specular; sweat (shipped, A9.14) by region | translucency as today (no prepass on phones) plus the 1024² normal and ORM | Scattering is what turns "painted plastic" into skin under hard sun; the prepass is a full-screen cost a phone cannot pay |
| Face rig | ≥ 41 named blendshapes (the Creator's 7 + 34 expression shapes), on every face mesh | the same morphs (they cost memory, not draws) | Blinks, eye looks and an effort face are what make a close-up alive; morphs need no rig change |
| Eyes | eyeball with a dished iris, a cornea shell with a wet highlight, a tear line and lid shadow; the eyes look at the ball or rival | the cornea and the tear line dropped at LOD2 | Today's eyes are an 86-triangle MakeHuman pair under one alpha-blended material |
| Teeth and tongue | modelled, ≤ 3,000 triangles | dropped at LOD2 | A shout after a dunk shows the mouth; today there is no mouth interior |
| Life | a blink every 2–6 s; eye look-at; an effort face on the gather, a shout on a big make | the same, at 30 Hz | |
| Cost | scattering ≤ 1.0 ms a frame at 1280×720 on desktop; **0 shader programs linked during play** (all compiled at load) | ≤ 0.2 ms | The 1v1 audit found 9 programs linked in the first 5.5 s of play, the worst 216 ms (CONSOLE-1V1-AUDIT §3.5) |

### B. Hair and cloth motion

| Measure | Desktop / TV bar | Phone bar | Reasoning (`assumption:` all) |
|---|---|---|---|
| Hair construction | alpha-tested cards over a scalp cap, 12,000–20,000 triangles (long styles ≤ 35,000), 2048² with a flow map | LOD1: cards thinned; LOD2: the art agent's `low` shell (≤ 1,500) | Cards are what real-time engines use for console hair; strands are out of WebGL's budget for ten bodies |
| Hair shading | anisotropic highlight along the flow map (Babylon PBR `anisotropy` with a direction texture), root-to-tip tint, alpha-to-coverage with MSAA | anisotropy off (as today), alpha test | Today: a 1024² base colour with alpha, anisotropy with no direction map |
| Hair motion | tips sway by the mask: ≥ 3 cm at a sprint, settled ≤ 0.6 s after a stop; the code-built hair keeps its spring chains | the same sway at 30 Hz | The owner's rule: a sway in the renderer, no new bones (2026-11-13) |
| Cloth construction | jersey ≤ 8,000, shorts ≤ 6,000, shoes ≤ 8,000 triangles; folds baked into a 2048² normal from a sculpt | LOD1/LOD2 | Today: jersey 1,640 and shorts 1,520 triangles, no texture at all (a generated weave in code) |
| Cloth motion | **the renderer sway** (KIT-FIT-PLAN phase 4) on the jersey's tail and the shorts' legs: ≥ 2 cm at a sprint or a cut; **0 skin-through pixels** on the kit-fit rig | the same, ≤ 0.2 ms a frame (KIT-FIT phase 4's own bar) | The owner chose it on 2026-11-13; it is not built yet |
| Wrinkles that move | desktop only, stretch goal: two fold normal maps blended by the hip and shoulder angles | none | The classic console trick for cloth that is not simulated |

### C. Lighting and materials

| Measure | Desktop / TV bar | Phone bar | Reasoning (`assumption:` all) |
|---|---|---|---|
| Venue light | a real HDR environment per venue (`.env`, 256 px faces), not today's procedural 64 px gradient cube (`EnvironmentIBL.ts`) | the same `.env` at 128 px | `venue.iblEnvV1` exists and is off; no `.env` file ships (`docs/ART-PROMPTS.md` §5a) |
| Indoor floor (the wood) | tileable 2048² maple set (base colour, normal, ORM, wear), clear-coat, the players mirrored at their feet (planar mirror: shipped for desktop on the Dunk, 3-Point, 1v1 and 3v3, `GlossyFloor.ts`) | the venue probe's reflection (`look.venueProbeTiers` 2: today 0) | The varnished floor with the players in it is the arena look |
| Outdoor court | tileable 2048² asphalt and acrylic sets with wear; the lines sharp into the distance (shipped: `venue.courtDetailV2`) | 1024² | |
| Glass backboard | transparent glass with a Fresnel reflection of the venue, a visible steel frame, a separate rim and net | the same, probe reflection | Today the hoops courts' hoop is one scanned mesh (97,233 triangles, one material) with the board painted on; only the Physics Arena has glass (`arena.materialsV1`) |
| Shine and sweat | skin sweat by region (shipped, A9.14, roughness 0.58 → 0.34); the ball's pebble grain and the rim's paint read in a close-up | sweat as today | |
| Shadows | 4096 cascades (shipped), contact-hardening (`look.desktopPcss`, shipped at 0), SSAO2 (shipped), a tight cascade on the players | one 1024 map fitted to the play area (`look.phoneShadowFit`, shipped at 0) | |
| Post | ACES, bloom, MSAA 4× (shipped), a per-venue grade, DOF only in replays | ACES, light bloom, FXAA (shipped) | |
| Player light | a rim (kicker) light on the players tinted by the venue (VISUAL-PASS A9.6) | none | The single biggest "reads on a TV" win for people |

### D. Living environments

| Measure | Desktop / TV bar | Phone bar | Reasoning (`assumption:` all) |
|---|---|---|---|
| Indoor arena crowd | ≥ 400 3D fans (baked vertex animation, shipped tech: `crowdBake.ts`) + ≥ 1,500 cards; ≥ 12 body variants tinted; `high` ≥ 600 + 2,000 | ≥ 300 cards (today 140), 3-frame animated cards | Today: desktop 300 fans + 220 cards, high 400 + 260, phone 140 cards (`crowdLayout.ts`), from 5 bodies whose arms cannot clap |
| Crowd behaviour | ≥ 8 reactions (idle, clap, cheer, stand, groan, point, film with a phone, sit down), started ≤ 0.25 s after the event, rippling along the rows (shipped: `crowdReact.ts` has 4: cheer, groan, stand, finish) | the cards flip to a cheer frame | |
| Outdoor courts | ≥ 8 watchers round a 1v1 or 3v3 court on desktop, ≥ 3 on a phone; a far pickup game; gulls; palms and flags in the wind | the same, fewer | Today 1v1 and 3v3 have no crowd at all (the owner removed the stands, 2026-09-05; the cut-out cards are off) |
| Courtside life | a referee, a bench, a photographer row, a live scoreboard | the referee and the scoreboard | |
| Weather | wind always (foliage, nets, flags); rain and wet courts as a venue mood (`WeatherFx.ts` exists) | wind | |
| No empty space | **0 "empty" frames** in a 60 s sample of play: no court-camera frame whose area outside the court lines has nothing moving | the same | `assumption:` this is the measurable form of "no empty spaces"; the probe counts animated things in the camera's view per frame |

---

## What is true today (measured 2026-12-04, base `1c4f17dd`)

Read from the shipped files with `scripts/probes/art-plan/asset-audit.mjs` (control: `--selftest`, 9 checks pass) and from the code
named. The pictures are in the scratchpad (§ "Pictures").

### Players (all the hoops modes)

| Model (who wears it) | Triangles | Bones | Maps in the file | Material / shader at runtime | Eyes, teeth, hair | Cloth | LODs | Face rig |
|---|---|---|---|---|---|---|---|---|
| **Kit body** `candidates/fel-kit-male.glb` / `-female.glb` (every player's hero, guests included) | 42,299 in the file: the base mesh 26,756 (head 8,217) + six hair styles (960–2,759 each, one shown) + the old garments | 22 (13 skin copies of one skeleton) | skin: one 2048² base colour; hair: 1024² base colour with alpha; eyes 1024²; shoes 512² + 256² normal; jersey and shorts **none** | PBR. Skin: a CC0 photographed skin map (3 tones × 2 sexes, 2048²) tinted to the tone, a 2048² photographed detail normal, **translucency** (not scattering), sweat. Cloth: sheen + a generated weave normal. Hair: roughness 0.5, anisotropy (desktop) with no direction map | eyes: MakeHuman's 86-triangle pair, alpha-blended, iris drawn in code (256²); **no brows, lashes, teeth or tongue**; hair: the Creator's **code-built hair** (one mesh, vertex colours, spring chains for hanging parts) or MakeHuman cards | skinned to the 22 bones; **no motion of its own** | **none** (the `.mobile.glb` is the same mesh with maps halved: skin 1024², the rest 512²) | 7 morphs: 5 face shapes, `jawOpen`, `browRaise`; no blink, no expressions, no face bones |
| **Court jersey and shorts** `kits/sets/fel-kit-*.jerseys.glb`, `.shorts1p.glb` | jersey 1,640 (football 3,674); shorts 1,520 | 22 | **none** (generated weave in code; a `decal` UV map for the number) | PBR + sheen + weave | — | none (KIT-FIT phase 4 sway: decided, not built) | none | — |
| **Forge rivals** `rivals/<key>.glb` (24; the hoops casts draw 6–12 of them) | 31,321–31,897 | 22 | skin 1024²; garments, eyes, hair 256²–512² | as the kit body | MakeHuman cards for hair; the same eyes; no teeth | skinned, none | none | **none** (0 morphs) |
| **The owner's scan** `elijah-meshy.glb` (his account only) | 97,219 (phone file 69,442) | 22 | 2048² base colour + 2048² normal (phone 1024²) | PBR, one material | baked into the scan | baked into the scan | the phone file only | none |
| **Crowd bodies** `crowd/*.glb` (5, the Dunk's and 3-Point's stands) | 5,477 | 22 | one 1024² base colour shared by all five (the bake drops the rest) | baked vertex animation, thin-instanced | — | — | cards on phones | — |

**In one table, players today against the console bar:**

| Quality | Today | Console bar (desktop / TV) | Gap |
|---|---|---|---|
| Body + head triangles | 26,756 (the head 8,217 of it: the triangles skinned only to `Head`) | 35,000–45,000, head ≥ 12,000 | ~1.5× both |
| Face maps | one 2048² base colour for the whole body + a shared detail normal | face 2048² × 5 maps of its own | no roughness, AO, thickness or cavity anywhere on a person |
| Skin shading | translucency + photographed detail normal + sweat | screen-space scattering by a thickness map | the scattering step |
| Face rig | 7 shape morphs, 0 on the rivals | ≥ 41 incl. blinks, eye looks, expressions | ~34 morphs; a face that never moves |
| Eyes / mouth | 86-triangle eyes that read as dark slits, no brows or lashes on the hero, no teeth | eyeball + cornea + tear line; teeth and tongue | all of it |
| Hair | cards with a 1024² colour map, or code-built hair | cards with flow, mask and a 2048² set; a hand-made low shell | flow highlight, density, the low shell |
| Cloth | 1,500–1,700 triangles, no texture, no motion | ≤ 8,000, baked folds, the renderer sway | folds and motion |
| LODs | none on any person | LOD0–LOD3 generated | the whole chain |
| Texture compression | none (WebP / JPEG in the file, raw RGBA on the GPU) | KTX2 | an owner decision (below) |

### Courts and arenas

- **Hoop:** the hoops courts dress every hoop with the owner's scan (`meshyProps.ts` `dressHoop`): `meshy/hoop.glb`, 97,233
  triangles, **one mesh and one material** (pole, board, rim and net together; 1024² base colour + normal), Draco. The rim spring and
  net squash are a juice-only wireframe (`HoopJuice.ts`). The moving net is approved (2026-11-12) and is finish phase 3's.
- **Ball:** `meshy/ball-basketball.glb`, 20,957 triangles, one 1024² base colour, no normal or roughness.
- **Floors:** the hoops courts are outdoor (Venice by default, and the other locations); grounds are painted `DynamicTexture`s with a
  tiling detail map (`groundTextures.ts`) and painted court planes; Venice's baked map `maps/baked/venice-blacktop.glb` is 49,955
  triangles with 1024² maps. The planar mirror of the players runs on desktop for the Dunk, 3-Point, 1v1 and 3v3
  (`GlossyFloor.ts`, `look.glossyCourtOnes` 1). **No indoor hardwood court exists for the hoops modes** (`GymHall.ts` serves
  volleyball).
- **Backboard glass:** only the Physics Arena (`arena.materialsV1`).
- **Crowd:** the Dunk and 3-Point have stands: desktop 300 baked 3D fans + 220 cards, high 400 + 260, phone 140 cards
  (`crowdLayout.ts`), with 4 reactions (`crowdReact.ts`) and 4 front-row clips. **1v1 and 3v3 have no crowd** (the stands removed by the
  owner 2026-09-05; `venue.halfCourtCrowdCards` 0). Venice has watchers, court life and gulls (`venue.veniceLife`, `veniceCourtLife`).
- **Light and post** (`QualityTier.ts`): desktop 4096 shadows (cascaded outdoors), SSAO2, MSAA 4×, the glow layer, ACES, bloom; `high`
  adds the venue reflection probe; phone one 512 shadow map, FXAA, light bloom, no SSAO. Image light is a procedural 64 px cube; **no
  `.env` ships**. **No KTX2 texture ships** (0 `.ktx2` files).

### The story worlds and Venice

- **Venice:** the palms are the one hand-made LOD chain on a set (`props/venice/env2/palm_hero_lod0/1/2.glb`: 3,848 / 904 / 158
  triangles), plus a 1,044-triangle boardwalk kit, crowd cards, the Kenney CC0 nature kit and baked court maps. Its phone row
  (`venice_hub`) is at its budget (66 / 66 draws, PLAN-FINISH phase 4).
- **World 1 and the Coast:** procedural dressing (`adventure/world/dress.ts`), the Kenney kit, the Gerstner sea (`coast.oceanSurface` 1);
  `story-hub.glb` is a 59,999-triangle single-mesh scan. `adventure-story` is at its budget (86 / 86 draws, 52 / 52 meshes).

### Creatures and partners

- **The partners and the Coast's creatures are primitive shapes** (`adventure/world/view.ts` `buildCreatureBody`: a capsule and a
  sphere; the Sanctuary likewise).
- **The ride dragon is the one real creature:** `dragon/fel-dragon-p4s5-lod0/1/2.glb`, 30,802 / 10,350 / 3,389 triangles, 65 `DR_`
  bones, 5 morphs, 8 clips, 1024² skin set with normal, roughness and AO. It is the model for the creature spec.

### Pictures

Taken with `scripts/probes/art-plan/art-shots.mjs` on the hoops-gap rig (the real 1v1 through `runMode`, SwiftShader), at **1280×720
desktop** and on the **phone profile** (390×844, DPR 3, touch: the mobile tier), the game's own camera parked on the body so the light,
post and materials are the shipped ones. Folder:
`/tmp/claude-0/-home-user-Final-Evolution-Lab-2026-05-12-23-15-57/e156aa0c-5ac6-5a64-b2e0-57cb533692fe/scratchpad/art-plan/shots/`
(not committed).

| File (`onevone-<profile>-<shot>.jpg`, desktop and phone) | What it shows against the bar |
|---|---|
| `-face`, `-face34` | The hero (the kit body, a guest's default look). **No eyebrows or lashes** (the kit file has no brow mesh; the rivals carry a 192-triangle `eyebrow003`); the **eyes read as two dark slits** at 0.75 m; the hair is the code-built style, a solid shell with a hard hairline; the lips a flat line; the skin smooth with no pores at this distance; the **ink outline** (`AnimeInk`) draws a purple line round the whole head, which reads as a cartoon on a realistic face. Phone: the same, softer |
| `-body` | The jersey is smooth with no folds (1,640 triangles, no texture); the shorts a flat black block; the number prints (`kit.jerseyDecals`); the hands and shoes read |
| `-rival-face` | A forge rival: a 720-triangle tee with visible facets at the shoulder, **a headband floating off the head** (a code-built accessory at the wrong size, cf. `accessoryFit.ts`), a noisy pore normal, no morphs |
| `-court` | The 1v1 at Venice from the play camera: the players about 8–9 % of the screen's height; a handful of still watchers; no reflection visible on the outdoor court; a palm frond across the desktop frame |

Caveats: the stills are frozen frames rendered by hand on SwiftShader, so the dev perf panel in some of them (fps, draws) is meaningless;
the intro's letterbox bars were still up because the rig's game clock barely advanced in 14 s of wall time. `assumption:` a guest's hero
is representative (a signed-in player's Creator look changes colours, face sliders and hair style, not the model).

---

## The LOD pipeline: full detail in, phone versions out, automatically

### What the repo already has

| Tool | What it does | Limits |
|---|---|---|
| `scripts/meshy/decimate-pack.py` (Blender, the owner's Mac) | decimates a skinned pack keeping its armature and weights; scales maps | Blender only; no Blender in the cloud |
| `scripts/meshy/vehicle-lod.mts` (gltf-transform + sharp) | a texture-only LOD (maps halved, mesh kept) | no triangle step |
| `scripts/avatar/import-mpfb.mts --textures-only` | the kit body's `.mobile.glb` (maps halved) | same mesh |
| `lib/babylon/core/heroBody.ts` `bodyUrlForTier` | the phone loads a body's phone file instead | three bodies only; one level |
| `lib/babylon/arena/bodyLod.ts` | far bodies drop their ink and sun shadow (soccer 3v3) | no geometry change |
| `scene/thinLodBatch.ts`, `perf.thinLodProps`, the dragon and palm LOD files | prop LODs and batching | props only |
| `@gltf-transform/functions` (`simplify`, `weld`, `textureCompress`, `prune`, `dedup`) + `sharp` | everything an automatic LOD step needs | `simplify` needs `meshoptimizer` (below) |
| Babylon `addLODLevel` and screen-coverage LOD | per-mesh LOD switching | per mesh, not per skinned body |

**Measured trial** (`scripts/probes/art-plan/lod-trial.mjs`, output to the scratchpad, never `public/`): today's kit body and a rival,
reduced automatically with the installed tools. Skins, all 22 joints and all 7 morphs survive every step.

| Body | Step | Triangles | Largest map | GPU texture MB (uncompressed) | File KB |
|---|---|---|---|---|---|
| kit male | source | 42,299 | 2048² | 61.5 | 2,960 |
| | 50 % · 1024² (error 5 %, borders free) | 21,143 | 1024² | 45.6 | 2,071 |
| | 25 % · 512² | 10,743 | 512² | 13.6 | 885 |
| | 10 % · 256² | 4,886 | 256² | 3.7 | 392 |
| | 50 % with a 1 % error bound and the borders locked | 24,383 | | | |
| | 10 % with a 1 % error bound and the borders locked | 13,379 | | | |
| rival `ace` | 50 % · 512² / 20 % · 256² | 16,479 / 8,133 | 512² / 256² | 5.7 / 2.7 | 380 / 199 |

What the trial shows: (1) the installed tools can make a body's LOD chain with no new code beyond a script; (2) a tight error bound with
locked borders stops at about a third (13,379), because hair cards and garment hems are open borders, so the far LODs need the looser
setting **and** a hand-made low hair (the brief asks the art agent for one); (3) the maps, not the triangles, are what a phone row
feels: 1024² for six hair styles costs 45.6 MB even when the mesh halves. The LOD pictures are not yet taken (phase 2 takes them).

### The design

1. **One build script**, `scripts/art/lod-build.mts` (phase 2), gltf-transform only: in = a finished LOD0 `.glb`; out = `.lod1`,
   `.lod2`, `.lod3` by the table in ART-BRIEF §6:
   - triangles by `simplify` (error-bounded, borders locked for LOD1, free for LOD2/3), after `weld`;
   - maps by `textureCompress` (sharp) to the level's caps, WebP as the kit files use today (`EXT_texture_webp`);
   - parts dropped by name (teeth, tongue, tear line, cornea, lashes at LOD2+);
   - the hair swapped for the delivered `low` shell at LOD2+;
   - at LOD3, every material merged into one 256² atlas (sharp composite + a UV remap);
   - skins, joints, morph names and the material-name contract checked unchanged at every level (the trial's measures, as a test).
2. **One body, several mesh sets, one skeleton.** All of a body's LOD meshes bind to the **same** skeleton, so the animation runs once
   and switching LOD is a visibility flip (no reload, no pop in the pose). A small controller in the spawn layer (beside
   `CharacterLibrary`, the `bodyLod.ts` pattern) picks the level every 0.25 s.
3. **Switch by size on screen, not by metres** (`assumption:`): LOD0 while the body is ≥ 25 % of the screen's height, LOD1 at 10–25 %,
   LOD2 at 4–10 %, LOD3 under 4 %, with 10 % hysteresis; never inside a replay cut. **Caps per tier:** the phone never loads LOD0
   (its hero plays LOD1, everyone else LOD2, the crowd and far figures LOD3); desktop and TV load LOD0 for anyone near.
4. **The phone never downloads LOD0** (the `bodyUrlForTier` rule, extended to the LOD files).
5. **A guard** in `ci-suite` (`scripts/art-lod-tests.ts`, phase 2): every shipped body has its LOD files and each is inside the brief's
   table. The phone rows stay guarded by `scripts/mobile-budget-tests.ts` and `scripts/hoops-phone-budget-tests.ts`.

### How the chain fits each phone row

The rows (`lib/babylon/config/mobileBudget.json`) cap **draws, active meshes, skinned bodies (people), texture MB and particles**. They
have **no triangle or skinned-vertex row**; the soccer 3v3's 158,000 skinned vertices against the hoops 3v3's 106,000 is the recorded
precedent for "too heavy" (PHYSICS-ARENA-PLAN §9).

| Row | Bodies on a phone | Chain | Fit (`assumption:` estimates until phase 2 measures them) |
|---|---|---|---|
| `onevone` (draws 202, meshes 83, texture 256 MB) | hero + rival + watchers | hero LOD1, rival LOD2 | fewer meshes than today (LOD2 is 3 materials, today a body is ~7 meshes); texture +30 MB uncompressed for the new hero (measured 197 MB in Nov.) → inside |
| `threevthree` (208, 98, 174 MB) | 6 | hero LOD1, 5 × LOD2 | **texture is the risk:** ~117 MB of bodies uncompressed against ~69 MB today, on a row whose last measure (237 MB, Nov.) was already over. **Needs KTX2, or LOD2 at 256² on this row** |
| `threepoint` (264, 93, 173 MB) | hero + rivals + 140 crowd cards | hero LOD1, LOD2, cards | meshes already over sideways (113 vs 93, trim-threepoint); LOD2's fewer parts help |
| `dunk` (173, 81, 220 MB) | hero + rivals + crowd cards | hero LOD1, LOD2 | inside on the Nov. numbers |

**Desktop has the same problem, larger.** A console-grade hero at LOD0 is ~270 MB of uncompressed maps (face, body, hair, kit and shoes
at 2048²), against the desktop monitor's 512 MB (`PerfMonitor.ts` `DESKTOP_BUDGET`) and a desktop median of 132 MB per mode
(`textureBudget.json`). Sharing the kit and hair maps across players and keeping LOD0 for the near bodies helps, but **six console-grade
players do not fit uncompressed.** KTX2 (Basis) cuts GPU texture memory by 4–8×. The owner's operating rules already name KTX2 as the
target ("KTX2 arrives with real skins (pass 3)", AGENT-OPERATING-RULES); what is open is the tooling, below.

### Owner decisions the pipeline needs (no dependency was added)

1. **KTX2 texture compression.** It needs an encoder on the build machine (KTX-Software's `toktx` or `basisu`, a tool install) and
   Babylon's KTX2 decoder files (the transcoder WASM) served from our own `public/`, which come from the `babylonjs-ktx2decoder` package or
   a vendored copy (a dependency), or else loaded from Babylon's CDN at runtime (an outside service). **Recommended: yes, self-hosted.**
   Without it: the fallback caps above (hero face 2048², everyone else 1024²/512², 3v3 phones at 256²).
2. **Declare `meshoptimizer`** (MIT, already in `node_modules` as `@types/three`'s dependency, version 1.1.1) as a dev dependency so the
   LOD step can run in the cloud and in CI. **Recommended: yes.** The alternative needs no dependency: run the triangle step in Blender on
   the owner's Mac (`decimate-pack.py`), and the cloud does the maps only.

---

## Start now: the in-engine work that needs no new art

All of it is code on today's bodies and courts, behind knobs, and it carries over to the new art unchanged:

1. **Skin:** screen-space scattering on desktop/high (the prepass renderer; translucency stays on phones), driven by a thickness mask
   (a generated one from the MakeHuman UV layout until the art's arrives); roughness by region from a generated mask (T-zone, lips);
   the cavity term from the detail normal.
2. **Eyes:** a wet highlight (clear-coat or a cornea shell made in code over the 86-triangle eyes), an eye shadow under the lid, and
   eye look-at on the existing look-at target (`SecondaryMotion`'s head look). Blinks need a morph the kit lacks: phase 3.
3. **Hair:** a generated flow map for the MakeHuman cards and the code-built hair, the anisotropic highlight along it, alpha-to-coverage
   with MSAA on desktop, and the renderer sway on the hanging parts.
4. **Cloth:** the renderer sway on today's jerseys and shorts (the owner's 2026-11-13 decision, KIT-FIT-PLAN phase 4), and a generated
   fold normal at the armholes, waist and hem.
5. **Floors and glass:** the venue's real reflection on phones (`look.venueProbeTiers`), the HDR image light (`venue.iblEnvV1` with CC0
   HDRIs), a glass backboard on the hoops courts' hoop (a code-built glass plane over the scan's board, the arena's material), and a
   varnished wood floor as a new location.
6. **Crowd life:** the 4 shipped reactions to 8 (clip work on the 22-bone crowd clips), watchers round the 1v1 and 3v3 courts (the
   Venice onlooker code), wind on palms, flags and nets.
7. **The LOD pipeline and switch** on today's bodies (a 42k kit body to LOD1/LOD2 on phones), which pays for phase 1's shading.
8. **Brows on the hero.** The kit body has no brow mesh; the forge rivals carry MakeHuman's `eyebrow003` (192 triangles). Fitting it to the
   kit head is one mesh from a shipped file.
9. **The ink outline on faces.** `AnimeInk` draws a fixed-width line round every skinned part, including the head in a close-up
   (`-face` pictures). VISUAL-PASS A9.6 already asked for the decision: keep it for the party modes, and for the sports drop it from
   the head or scale it with distance. That is a visible style choice, so it is the owner's (behind a knob).
10. **Accessory fit.** The rival's headband floats off the head in the close-up (`-rival-face`); `accessoryFit.ts` sizes it from the
    bones, and the forge rig's offset bones still beat it.

---

## Phase 1 — Players in-engine: skin, eyes and hair shading

**Goal.** Today's bodies look like people under the court's light: skin that glows where it is thin, eyes that catch the light, hair
with a highlight that flows.

**What "done" means:**
- **Pictures:** face, three-quarter and full-body stills of the hero and a rival at 1280×720 desktop and on the phone profile
  (`art-shots.mjs`), knob off / on, on the owner's card.
- **Skin:** desktop/high scattering on the `skin` material (knob `art.skinScatter`, 0 = today); phone unchanged except the region
  roughness. Cost ≤ 1.0 ms a frame at 1280×720 on the rig's desktop profile (`assumption:`), measured against the knob off in one gate hold.
- **Eyes:** the wet highlight and the lid shadow on every body; the eyes follow the ball in play.
- **Hair:** the flow highlight on desktop; alpha edges with no shimmer at 1280×720 (MSAA on).
- **Brows and ink:** the hero has brows; the face's ink line follows the owner's choice (start-now items 8 and 9); no floating accessory in
  the close-ups.
- **No hitch:** 0 shader programs linked during play in the first 10 s (the CONSOLE-1V1-AUDIT §3.5 measure), every new variant compiled
  at load.
- **Rows:** the four hoops rows re-measured with the knobs on; no number goes up past its budget; a same-frame A/B with the knobs off
  reads 0 px changed.

**The art agent delivers:** nothing.
**We build:** the shading, the generated masks and flow maps, the knobs, the measurements.

**Lanes (2):** **art-p01-skin** (`core/skinShading.ts`, `creator/eyes/**`; beside finish-p03); **art-p01-hair**
(`creator/hair/renderHair.ts`, `core/hairStyles.ts`). The shared files `ModeHarness.ts` and `QualityTier.ts` take one-line hooks only.

**Owner-only choices:** the look (his eye); whether scattering ships on `desktop` or `high` only; the ink outline on sports faces.

**Risks.** The prepass renderer adds a G-buffer target on desktop and has to work with the ink outline and the SSAO (`QualityTier.ts`:
"G-buffer passes need `forceGeometryBuffer`"); MSAA plus alpha-to-coverage cost fill rate on a weak TV GPU. Every new material variant
is a compile: pre-warm it at load (the 2026-10-16 owner-1016 precedent) or the first dunk hitches.

---

## Phase 2 — Players in-engine: cloth and hair motion, and the LOD pipeline

**Goal.** Jerseys and shorts move with the body, and every body can be made lighter for phones automatically.

**What "done" means:**
- **Cloth:** the renderer sway on the jersey's tail and the shorts' legs (knob `art.clothSway`): ≥ 2 cm at a sprint or a cut, settled
  ≤ 0.6 s after a stop; **0 skin-through pixels** on the kit-fit rig in a run, a dunk and a crouch; ≤ 0.2 ms a frame on the phone
  profile (KIT-FIT-PLAN phase 4's bar). A frame strip at both profiles.
- **Hair motion:** the same sway on hanging hair; the code-built hair's spring chains unchanged.
- **LOD build:** `scripts/art/lod-build.mts` makes LOD1–LOD3 of the kit bodies and the 24 rivals; the guard
  `scripts/art-lod-tests.ts` in ci-suite; the trial's checks as its tests (joints, morphs, material names kept).
- **LOD switch:** the body-level switch (knob `art.bodyLod`, 0 = today) on the phone tier first: hero LOD1, others LOD2. Each hoops row
  re-measured (3 runs a side, both orientations): every number **holds or drops**. LOD pictures at phone size beside today's.

**The art agent delivers:** nothing.
**We build:** the sway (a vertex-shader plugin, GLSL), a generated sway mask for today's garments, the LOD script and switch, the guard.

**Lanes (3):** **art-p02-cloth** (`core/fabric.ts`, `core/kit.ts`, a new sway plugin); **art-p02-lod** (the script, the guard, the
switch beside `CharacterLibrary`); **art-p02-rows** (the measurement, `scripts/probes/trim-*` method; no scene file).

**Owner-only choices:** declaring `meshoptimizer` (above); how much the cloth moves (a feel number, from → to, flagged).

**Risks.** A sway that pushes the hem into the thigh shows skin (the kit-fit rig is the judge). Morph targets on a simplified mesh:
the trial kept all 7, but a face morph on a collapsed edge can tear (check the faces at LOD1 in pictures, not only by count). The
switch must not double the skinning (one skeleton per body).

---

## Phase 3 — Players art I: the console-grade body and face

**Goal.** The body every player wears is console grade: the face, the skin, the eyes and the mouth.

**What "done" means:**
- **Delivery accepted** against ART-BRIEF §5 for one male and one female body: Gate 0; ≥ 41 morphs with the brief's names; the counts
  and maps inside §1.1–1.3; < 300 torn edges in idle, run, jump shot and dunk.
- **Wired** behind `art.heroBodyV2` (0 = the kit body): the Closet's tones, face sliders and kit packs work on it; the Creator's code-built
  hair and clothes fit it; blinks and the effort face play.
- **Phones:** only LOD1/LOD2 download; the four hoops rows hold, measured.
- **Pictures:** the same stills as phase 1, side by side with the kit body, both profiles.

**The art agent delivers:** the two bodies with head, eyes, teeth and tongue, the face morphs and the maps (brief §1.7).
**We build:** Gate 0 and the skin transfer if needed, the map conversion (KTX2 if chosen), the shading hook-up, the morph drivers
(blink, look, effort), the LODs, the credit, the wiring into `heroBody.ts` and the Creator.

**Lanes (2–3):** **art-p03-body** (import, Gate 0, LODs, `heroBody.ts`); **art-p03-face** (the morph drivers, eyes, mouth);
optionally **art-p03-creator** (the Creator and Closet on the new body).

**Owner-only choices:** the look of the two people (his eye); the xAI licence confirmation (once); KTX2; whether the new body replaces the
kit body for everyone (a switch he flips) and whether his scan is remade to match.

**Risks.** RIG-ADJACENT: a new body is a new bind. The 22 names and the donor joint positions are the contract; anything else is a
re-authoring of every clip (AvatarSkeletonSpec). The Creator's face sliders and the kit packs assume the MakeHuman base mesh's shape:
the code-built clothes (`creator/clothes`) build from the body's own triangles and must be re-checked. Texture memory (above).

---

## Phase 4 — Players art II: hair, the court kit, shoes, and the cast

**Goal.** Everyone on the court is a console-grade person in a console-grade kit.

**What "done" means:**
- **Four hairstyles** (brief §1.8) with their `low` shells; **the court kit** (jersey, shorts, shoes, socks, brief §1.9) for both
  bodies; all pass §5.
- **The decal UV** prints the number and name (`kit.jerseyDecals`); the Closet tints every piece.
- **The cast:** the hoops rivals and teammates move onto the new bodies with their own faces (`athleteRoster.ts` `MODE_CAST`), the
  forge rivals' signatures (`rivalWear.ts`) carried over; behind `art.castV2`.
- **Rows:** all four hoops rows hold with a full 3v3 on the new bodies (the texture row is the test: KTX2 or the fallback caps).

**The art agent delivers:** the hairstyles, the kit, and 8–12 more faces on the two bodies (brief §1.7 with a new description each).
**We build:** the kit packs (`fit-outfit.py` if a fit is needed), the hair and cloth sway masks wired, the cast table, the LODs.

**Lanes (3):** **art-p04-hair**; **art-p04-kit** (`core/kit.ts`, `closet/wearable-catalog.ts`, `sportKitDefaults.ts`);
**art-p04-cast** (`athleteRoster.ts`, `rivalWear.ts`).

**Owner-only choices:** the faces and styles (his eye); the cast; what the new kit costs in the store (`TUNE(elijah)`, BRIEF-WARDROBE).

**Risks.** Twelve unique faces are twelve sets of face maps: texture memory again. Hair cards and alpha sorting under the ink outline.

---

## Phase 5 — Courts in-engine: floor, glass, light and crowd life

**Goal.** Every hoops court is lit by its place, the floor and glass shine like the real thing, and nothing around the court is ever
empty or still.

**What "done" means:**
- **Light:** a CC0 HDR `.env` per hoops venue mood (`venue.iblEnvV1` → 1, measured), the player rim light on desktop (A9.6).
- **Floor:** the venue reflection on phones (`look.venueProbeTiers` 1 → 2 if the rows allow it; a budget call otherwise); an indoor
  wood floor from a CC0 texture set as a new court location behind `art.indoorCourt` (the arena set itself is phase 6).
- **Glass:** a glass backboard on the hoops courts' hoop (the Physics Arena's material, `arena.materialsV1`, reused).
- **Crowd:** 8 reactions (from 4); the 1v1 and 3v3 courts get watchers (≥ 8 desktop, ≥ 3 phone; the Venice onlooker code), knob
  `art.courtWatchers`; wind on palms, flags and the net.
- **No empty space:** a probe counts moving things in the camera's view: 0 empty frames in 60 s of 1v1, 3v3, Dunk and 3-Point play.
- **Rows** hold; the sweep and A/B as every phase.

**The art agent delivers:** nothing (the HDRs are CC0, `docs/ART-PROMPTS.md` §5a's own advice).
**We build:** the light, the materials, the watchers and reactions, the probe.

**Lanes (3):** **art-p05-light** (`scene/**`: IBL, the rim light, the probe tier); **art-p05-court** (`court/**`, `visual/CourtSurface.ts`,
the glass) — after finish-p03-net, which holds `court/**` first; **art-p05-crowd** (`visual/crowd/**`, `visual/Onlookers.ts`).

**Owner-only choices:** watchers round 1v1 and 3v3 (he removed the stands on 2026-09-05: watchers are not stands, but it is his call);
an indoor court as a location; any phone budget a look change needs.

**Risks.** The 3v3 has 1 draw of headroom (207 / 208); watchers and reflections spend draws first. CC0 HDRs must be checked against the
procedural light the moods were tuned under (the owner felt those).

---

## Phase 6 — Courts art: the hoop, ball, an indoor arena and the crowd bodies

**Goal.** The hoop, the ball, an arena and its crowd at console grade.

**What "done" means:**
- **Hoop and ball** (brief §2.1) replace the 97k scan and the 21k ball (`meshyProps.ts`): the hoop ≤ 15,000 triangles in four meshes,
  the glass a real pane, the net its own mesh driven by finish-p03's net motion; the ball ≤ 4,000 with a pebble normal.
- **The indoor arena** (brief §2.2) as a hoops location behind `art.indoorArena`, with the bowl in modules, the crowd seated in it at the
  bar's density, and its own `.env` and grade.
- **Crowd bodies** (brief §2.3): 12 bodies with arms that clap, on the 22-bone crowd clips; the bake (`crowdBake.ts`) takes them.
- **Rows:** the arena location measured as a new row per mode or inside the modes' rows (an owner call), 3 runs a side.

**The art agent delivers:** the hoop, the ball, the arena modules and floor set, 12 crowd bodies, courtside people (brief §2).
**We build:** the venue (`nexus/venueSpecs.ts`, a location), the crowd seating and reactions, the LODs, the light, the credit.

**Lanes (3):** **art-p06-hoop**; **art-p06-arena**; **art-p06-crowd**.

**Owner-only choices:** whether the indoor arena is a location for all four hoops modes; its look; a phone row for it.

**Risks.** The rim's collider and the shot geometry are the hoops lanes' tuned numbers: the new hoop must put the rim exactly where the
old one was (`HOOP_RIM_OFFSET`: y 3.05, z 0.72) or every shot changes. A full arena on a phone is mostly cards.

---

## Phase 7 — Venice: the hub and its courts at console grade

**Goal.** Venice reads as a real, busy beach park at console grade.

**What "done" means:** the district kit (brief §3.1) and hero props for the boardwalk and the courts; foliage with LODs and wind;
walkers, cyclists, players on far courts; before/after sheets of every Venice view at both profiles; `venice_hub` **and** the hoops
rows (played at Venice, the default court) inside, with the headroom finish phase 4 asks for (≥ 10 % under the budget, its `assumption:`).

**The art agent delivers:** the Venice kit and hero props (brief §3). **We build:** the set, the LODs, the life, the streaming.

**Lanes (2):** **art-p07-set**, **art-p07-life**, as finish-p05-look's slot.

**Owner-only choices:** the look; any budget raise.

**Risks.** `venice_hub` is at 66 / 66 draws today: the kit has to come in merged and thin-instanced, or something comes out.

---

## Phase 8 — Story worlds: World 1 and the Coast

**Goal.** Chapter 1's world and the Coast look built, not blocked out.

**What "done" means:** the districts built from kits (brief §3); the sky and sea to the bar; `adventure-story` (86 / 86 today) and
`coast_zone` inside, measured; before/after sheets.

**The art agent delivers:** a district kit per world, its hero props. **We build:** the dressing, the LODs, the light.

**Lanes (2):** **art-p08-world1**, **art-p08-coast**, as finish-p05-look's slot.

**Owner-only choices:** the look; names stay placeholders (owner 2026-12-01 and 2026-12-03).

**Risks.** World 1's dressing is the heaviest change on that row's record (PLAN-FINISH phase 4); the story is on the owner's terms (names,
words): no game text changes here.

---

## Phase 9 — Partners: the three creatures and the ride dragon

**Goal.** The partners are creatures you want to care for, at console grade, from the Sanctuary to the ride.

**What "done" means:** the three species at three stages (brief §4.1; `docs/ART-PROMPTS.md` §2a for the names and clips) replace the
primitive bodies in the Sanctuary, the Coast and the story behind `art.partnersV2`; the eight care clips play; the fur look at LOD0,
painted at LOD1/LOD2; the dragon's materials finished (its wing membrane and horns have no maps today); the `sanctuary` row (built in
finish phase 6) holds with 8 creatures.

**The art agent delivers:** the creatures, their rigs and clips, the accessories (ART-PROMPTS §2e). **We build:** the creature loader
(none exists yet: the dragon's `DragonRig.ts` is the precedent), the LODs, the care reactions, the credit.

**Lanes (2–3):** **art-p09-partners**, **art-p09-loader**, optionally **art-p09-dragon**; as finish-p06-look's slot.

**Owner-only choices:** the designs (Kaelor and the companions stay proposals, OWNER-DECISIONS 2026-12-03); names stay placeholders.

**Risks.** Eight furred creatures in one garden on a phone: LOD2 at ≤ 2,000 triangles and one material each, or the row fails.

---

## Phase 10 — Story foes and bosses, and the sweep

**Goal.** The story's foes, spirits and bosses are real creatures, and the whole pass is proven on every row.

**What "done" means:** the foes, spirits, mid-boss and boss (ART-PROMPTS §3b, budgets from brief §4) replace the placeholder shapes;
**every** row in `mobileBudget.json` that this pass touched re-measured and dated; the art-shots book (players, courts, Venice, World 1,
the garden, the bosses) at both profiles, before and after, on the owner's card.

**The art agent delivers:** the foes and bosses. **We build:** the wiring, the LODs, the sweep.

**Lanes (2):** **art-p10-foes**, **art-p10-sweep**.

**Owner-only choices:** the designs; anything a row cannot hold without a budget raise.

**Risks.** A boss is one skinned mesh and one material on a phone (ART-PROMPTS §3b); the console LOD0 is desktop only.

---

## Owner decisions this plan needs

Defaults were taken where the choice is reversible (the standing rule, OWNER-DECISIONS 2026-10-20), flagged here; the rest wait for the
owner.

| # | Decision | Recommended | Reversible? |
|---|---|---|---|
| 1 | **KTX2 texture compression**: an encoder on the build machine plus Babylon's decoder files self-hosted (a dependency), or the CDN at runtime (an outside service) | **Yes, self-hosted.** Without it, six console-grade players do not fit the 3v3 phone row or the desktop texture budget | the dependency is the owner's |
| 2 | **Declare `meshoptimizer`** as a dev dependency for the automatic LOD step | **Yes.** Else the triangle step runs in Blender on the Mac only | the dependency is the owner's |
| 3 | **Face by blendshapes**, not face bones | **Blendshapes** (no rig change; the Creator already drives morphs) | default taken, flagged |
| 4 | **30 finger bones** in the new bodies (ignored until the finger-and-face lane) | **Yes, ask for them now** | default taken, flagged; using them in play is a rig change and waits for sign-off |
| 5 | **The xAI licence**: confirm once that Grok's output is the owner's to ship | — | owner only |
| 6 | **An indoor arena location** for the hoops modes (the wood floor and glass the owner named) | **Yes**, behind a knob, as a location beside Venice | default taken, flagged |
| 7 | **Watchers round the 1v1 and 3v3 courts** (no stands; the owner removed those on 2026-09-05) | **Yes**, behind a knob | owner's look call |
| 8 | **The bars in this file** (triangles, maps, crowd density, the LOD switch points) | as written, every one `assumption:` | the owner can move any |
| 9 | **Remake the owner's own scan** at console grade | later, after phase 3 | owner only |
| 10 | **A skinned-vertex number in the phone rows** (today the rows have none) | measure and record it, no budget yet | a guard; the owner sets any budget |
| 11 | **The ink outline on realistic faces** in the sports modes (VISUAL-PASS A9.6: drop it from the head, or thin it with distance) | **Off on the head in the sports modes**, behind a knob, kept in the party modes | owner's look call |

---

_How this was checked: `scripts/probes/art-plan/asset-audit.mjs` on every model named above (its `--selftest` control passes 9 of 9
checks); `scripts/probes/art-plan/lod-trial.mjs` on `fel-kit-male.glb` and `rivals/ace.glb` (its `--selftest` passes: a 2,048-triangle
grid to 512); `scripts/probes/art-plan/art-shots.mjs` on the hoops-gap rig (its `--selftest` checks the camera maths); the code named in
each row (`skinShading.ts`, `playerIdentity.ts`, `skinLibrary.ts`, `renderEyes.ts`, `renderHair.ts`, `heroBody.ts`, `athleteRoster.ts`,
`crowdLayout.ts`, `crowdReact.ts`, `QualityTier.ts`, `GlossyFloor.ts`, `meshyProps.ts`, `PerfMonitor.ts`, `bodyLod.ts`,
`faceMorphList.ts`, `jerseyDecals.ts`, `types/avatar.ts`); `lib/babylon/config/mobileBudget.json` and `textureBudget.json`; the docs
cited. Nothing was run on a device or on production._

---

## The Sanctuary (appended by lane/env-sanctuary, 2026-12-05)

**Owner, 2026-12-05** (chat, relayed by the coordinator): *"The models and the environments still need big updates. For just about every
game mode. Story mode, Venice, the sanctuary, etc."* Picks: **worlds first** (Story World 1, Venice and the Sanctuary in parallel);
**build now + the owner's art agent**. The Sanctuary was not in the ten phases above (phase 9 covers its creatures, not its garden); this
section is its environment pass. Status and numbers: `docs/FEEL-PANEL.md` "env-sanctuary"; decisions: `docs/OWNER-DECISIONS.md`
"owner 2026-12-05: the Sanctuary's look pass"; the art agent's brief: `docs/ART-BRIEF-SANCTUARY.md`.

### What was true before (base `ff02ad0f`)

The garden (`lib/sanctuary/view.ts`) was code primitives on the procedural ground textures (512² canvases), the Kenney CC0 nature kit's
mint-teal low-poly trees, flat flower blobs, a turquoise disc for the pond, and the harness's **"park" backdrop: a beach-and-pier
photograph with a sunset haze** behind a 60 × 60 m garden, under the plain daylight rig. A daylight mood also gave it the harness's
**stadium murmur** as its sound bed. Nothing moved but the creatures and the player.

### What this pass built (in-engine, CC0, behind "Art · Sanctuary"; each knob's 0 is the garden before)

| Bar (§C, §D above) | Before | After |
|---|---|---|
| Light | the daylight rig (sun 2.6 white, 30° off the vertical) | a warm late-morning sun (2.35, `#fff0d6`), 50° up ahead-right of the gate, a softer greener sky light |
| Sky | a beach photograph with a pier | a CC0 partly-cloudy sky (Poly Haven), its sun where the light comes from |
| Air | the mood's haze, half gone at ~296 m | the sky's horizon colour, half gone at 140 m; the hills and far trees fade into it |
| Ground | 512² procedural canvases | CC0 PBR lawn (2-green slow variation, never a visible tile), worn paths to every corner, cobbles, mossy stone, planks; normal maps on desktop/TV |
| Water | an opaque turquoise disc | clear deep water with a moving surface, rings from drops and the spring |
| No empty space | an open lawn to a photo | grass tufts, flower beds, reeds, stones, a spring, lanterns, rolling hills with a tree ring, and an old tree on the north hill as the landmark |
| Wind | none | one breeze through the grass, flowers, reeds and every tree (vertex shader) |
| Life | the creatures | + butterflies, glints rising from the crystals, motes over the plaza and pond, lanterns stirring, birds wheeling far off |
| Sound | a stadium murmur | a soft breeze bed (`SoundKit` "wind") |

Untouched: every creature, walk path, collider, trigger, camera and tuned number (`lib/sanctuary/art/plan.test.ts` holds the walk rules
to the base's hash, and that nothing placed on walkable grass is taller than ground cover).

### What is next for the Sanctuary

1. **The hero models from the art agent** (`docs/ART-BRIEF-SANCTUARY.md`, in its order): the old tree, the rest shelter, the three fruit
   trees, the pond and spring kit, the ground-cover kit, the plaza and basket, the crystals and climb wall, the fence and gate. Each
   replaces its code-built placeholder behind its own `art.sanctuary*` switch, through the LOD chain and KTX2, with impostor cards for
   the trees past ~60 m.
2. **Birdsong and garden sounds:** recorded CC0 sounds and a "garden" bed in `SoundKit` (it has stadium, dojo, ocean, wind, none); the
   care sounds of `docs/ART-PROMPTS.md` §2d with it.
3. **Time of day:** a soft dusk for the evening (lanterns and glints come up, fireflies by the pond) when the garden's clock wants it
   (the sanctuary lane's call; the light is one table, `GARDEN_LIGHT`).
4. **The two themed gardens** (SANCTUARY-PLAN slice 9): their palettes and light are this pass's levers, once the owner names them.
5. **A `sanctuary` row in `mobileBudget.json`** (PLAN-FINISH phase 6): the garden has none; the measured numbers (worst of 3, upright /
   sideways: draws 308 / 363, active meshes 107 / 164, texture 80.8 MB, particles 0, bodies 1; `docs/FEEL-PANEL.md` "env-sanctuary") are ready for it.
6. **The real phone:** the owner's eye on the look, and on the phone's frame time with the shafts and the water (SwiftShader cannot time
   fill rate).
