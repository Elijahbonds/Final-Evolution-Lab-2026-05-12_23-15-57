# Creatures brief: the partner line and Chapter 1's two bosses

**For:** the owner's 3D art agent. **From:** the owner's decision card, 2026-12-26: "Creatures are the weakest art in the game. Send
the art brief for the partner line and Chapter 1's two bosses to your 3D art agent now?" Owner: **"Yes, send the brief."**

Writing this file into the repository is the send. No agent posts it anywhere; the owner hands it to the art agent.

**What this covers, in the order to make it:**

1. The partner line: three species, three stages each, and the grown stage's four finishes (section 2).
2. Stonebanner, Chapter 1's mid-boss (section 3).
3. The Stillwarden, Chapter 1's boss (section 3).

**What it does not cover** (already briefed elsewhere, unchanged): the Coast's creatures, the cameos, Chapter 2's storm, the Glints
and the two common foes (`docs/MODELS-PASS-AUDIT.md` §6, `docs/ART-PROMPTS.md` §3b).

**Where every fact here comes from.** Names and story facts are taken only from text the owner approved: `docs/OWNER-DECISIONS.md`,
`lib/babylon/adventure/story/names.ts` (the one file of owner-picked names) and the approved Chapter 1 script
(`lib/adventure/story/chapters/01-first-gate.json`, stamped "owner 2026-12-03 (card v14)"). Technical numbers are read from the code
and from the art briefs already in the repo; each says where. Anything the owner has not approved is marked `[PLACEHOLDER]` and
listed in section 7. **Nothing in this brief invents a name or a line of story.**

---

## 1. The quality bar

- **Originals only.** Every creature is an original Final Evolution Lab design. The best-looking modern games are a **bar to
  clear, never a reference to copy**: no likeness of any existing creature, monster, dragon, character, mascot, game or logo, and
  no name borrowed from one. (Owner, 2026-12-26, on the clothes: the other games "are the quality bar only"; the same rule is
  written into every creature prompt in `docs/ART-BRIEF-CONSOLE-GRADE.md` §4.1.)
- **Console grade.** A sculpted, baked, hand-finished model: a high-poly sculpt baked to the game mesh, real material breakup
  (stone, moss, fur, feather, membrane read as different surfaces), clean silhouettes. Today's creatures are shapes built in code;
  this replaces them.
- **Reads from the play camera.** The story camera is high and far. The silhouette, the face and the one or two marks that say
  which creature this is must read at that distance, upright on a phone. Recorded for the owner on 2026-12-22: the grown stage's
  frame (wings, tail, horn) reads there, the finishes are small. Make the finishes read by colour and value, not by small detail.
- **Family-friendly.** Partners are warm and hopeful, never fierce. Bosses are imposing, never gory or frightening to a child: no
  blood, no wounds, no horror.
- **One cast.** The three species and both bosses must look like they come from one game: the same shape language, the same
  painterly finish, the same eye treatment across the partners.

---

## 2. The partner line

### 2.1 What the owner has decided

| Fact | Source |
|---|---|
| The three partners are **Hearthpup**, **Skipwing** and **Mossbud**. Their file and code ids stay `cinderpup`, `strideraptor`, `gardenite`. | owner 2026-12-03 (card v14); `names.ts` `SPECIES_NAMES` |
| Each has three stages, and "their stages keep the Garden's labels": Hearthpup **Pup, Ember Hound, Pyre Wolf**; Skipwing **Chick, Strider, Skyraptor**; Mossbud **Sprout, Bloom, Elderwood**. | owner 2026-12-03; `lib/babylon/core/EvolutionGarden.ts` `SPECIES` |
| **Kaelor's frame is every species' last, flying stage**, with **four finishes** chosen by the care line, not by the player: **Ember** (the War line), **Sand** (Swift), **Tide** (Sage), **Court** (no line). Sand opens in Chapter 6, Tide in Chapter 7. | owner 2026-12-22, "Which Kaelor: A" |
| A grown partner grows Kaelor's frame **in its own colours and with its own head**. | `docs/OWNER-DECISIONS.md`, models pass phases 8 and 9 |
| The partner is with the player from the first scene. Approved lines: "Your partner found you before you found yourself." "I'm right here. Where you go, I go." | Chapter 1 script, approved |
| The partner shares its element with the player: "Feel that? My element is yours now. Reach for it." | Chapter 1 script, approved |
| At the end of Chapter 1 the player and the partner join and fly: "Now. Together, as one." "We're one. We can fly! Home is just across the void." | Chapter 1 script, approved |
| The partner trains with the player and lives in the Sanctuary, where it is fed, petted and sleeps. | owner 2026-12-17 and 2026-12-22 (rewards, the Sanctuary) |
| Creature bodies read as big at play distance as the capsules they replace. | owner 2026-12-22, "Scale up, then on" |

### 2.2 The look to design from

`assumption:` these descriptions are the working look the current in-engine stand-ins were built from (`docs/ART-PROMPTS.md` §2a,
`docs/MODELS-PASS-AUDIT.md` §6.1). The owner has approved the names and the Kaelor decision, **not these words as a design**. Treat
them as the starting point and show turnarounds first (section 6, step 1).

| Id | Name | Working look | Working colour |
|---|---|---|---|
| `cinderpup` | Hearthpup | a pup-like creature with ember markings and a flame-tipped tail | warm orange `#ea580c` |
| `strideraptor` | Skipwing | a light, long-legged runner with feathered crests | mint green `#34d399` |
| `gardenite` | Mossbud | a sturdy, mossy creature with stone plates and small sprouts on its back | ochre brown `#a16207` |

Each species' element is `[PLACEHOLDER]` in the code (`lib/babylon/adventure/partner/species.ts`, marked `[TUNE] [PLACEHOLDER]`:
fire, wind, earth). Design to the look above, not to an element name.

**The three stages** (sizes from `docs/ART-PROMPTS.md` §2a, the body the game draws today):

| Stage | File suffix | Body length | What it is |
|---|---|---|---|
| 0 (Pup / Chick / Sprout) | `-s0` | about 0.96 m | the hatchling: about knee height, round, all eyes |
| 1 (Ember Hound / Strider / Bloom) | `-s1` | about 1.28 m | the juvenile: about hip height; it can carry a rider on the ground |
| 2 (Pyre Wolf / Skyraptor / Elderwood) | `-s2` | about 2.4 m, wingspan about 4 m | the grown stage on **Kaelor's frame**: it flies and carries a rider |

**Kaelor's frame (stage 2), shared by all three species** (`docs/MODELS-PASS-AUDIT.md` §6.1): four strong legs; two broad swept
wings with a soft membrane between three long wing fingers; a long tail ending in a fin; a single swept horn on the brow; a light
chest plate; a back a person could sit on, with a saddle point between the shoulders named `<species>_Seat`. Each species keeps
**its own head, colours and marks** on that frame. Big, kind eyes; hopeful, never fierce.

**The four finishes**, as extra material sets on the same stage 2 mesh (new geometry only where noted):

| Finish | Care line (owner) | Working look (`assumption:`, MODELS-PASS-AUDIT §6.1) |
|---|---|---|
| Ember | War | glowing ember veins along the wings and tail (emissive); a slightly larger horn (a separate horn mesh) |
| Sand | Swift | long light wings with sand-gold banding; a pale belly |
| Tide | Sage | small fins at the elbows and along the tail (separate fin meshes); a wet blue-green sheen |
| Court | none | climbing claws (separate claw meshes); crisp painted lines like a court's markings across the wings |

**Growth must read.** A player raises one creature through all three stages, so stage 0, 1 and 2 of a species must be
recognisably the same animal growing up: the same face, the same marks, the same colour.

### 2.3 Deliverables for the partner line

- 9 models: `cinderpup-s0`, `-s1`, `-s2`; `strideraptor-s0`, `-s1`, `-s2`; `gardenite-s0`, `-s1`, `-s2`.
- For each `-s2`: the four finishes as materials named `<species>_<finish>_body`, and the separate horn, fin and claw meshes.
- Per species, the clips in section 4.4 (stage 2 adds the three flight clips).
- Turnaround sheets for all nine and for the four finishes, before any modelling (section 6, step 1).

---

## 3. Chapter 1's two bosses

### 3.1 What the owner has decided

| Fact | Source |
|---|---|
| The mid-boss is **Stonebanner** (the data used to say "Champion"). The player's goal reads "Defeat Stonebanner". | owner 2026-12-03 (card v14); `names.ts`; Chapter 1 script |
| The boss is **The Stillwarden**. He is the warden himself, and one of Chapter 1's two speakers. The goal reads "Defeat the Stillwarden". | owner 2026-12-03; `names.ts` |
| The Stillwarden's words when the player reaches him: "Turn back. Nobody leaves this place. Nobody ever has." | Chapter 1 script, approved |
| The chapter's recap: "You crossed the first world, beat the warden who said nobody leaves, and came home fused with your partner. The high ground is open now." | Chapter 1 script, approved |
| When he falls, the place comes apart: "It's falling apart. The ground is going. Take my hand!" | Chapter 1 script, approved |
| "The Stillwarden's fight telling his story" is to be built, with no new words. He is "he". | owner 2026-12-25 |
| The world they stand in is **Stonerise**, World 1: "Only one way from here: forward, and up." | owner 2026-12-03; Chapter 1 script |
| Stonebanner is met before the player first uses the partner's element; the Stillwarden after the second camp. | Chapter 1 script, beat order |
| For the owner's eye, still open: "Stonebanner's brighter stone and red". | `docs/OWNER-DECISIONS.md`, 2026-12-23 |

**What the owner has not written** and this brief does not supply: why the Stillwarden keeps the gate, what he was before, what
Stonebanner is to him, and anything either of them says beyond the one approved line. See section 7.

### 3.2 The look to design from

`assumption:` as in 2.2, these are the working descriptions the current stand-ins were built from (`docs/ART-PROMPTS.md` §3b,
`lib/babylon/adventure/world/foeBodies.ts`), not owner-approved design words.

| Id | Name | Working look | Size |
|---|---|---|---|
| `champion` | Stonebanner | a proud arena champion made of living stone and banners, with a heavy shield arm; today: stacked stone with a banner on its back, a red mantle and a shield across its chest | about 3 m tall |
| `warden` | The Stillwarden | an ancient gatekeeper of a sealed gate: a towering armoured figure of carved stone and moss with a glowing core | the game tests a capsule 4.2 m tall, radius 1.6 m (`combat/bosses/defs.ts`) |

**Design rules that come from how the fights work:**

- **Stay inside the shape the game hits.** The Stillwarden must fit the 4.2 m by 1.6 m radius capsule. Stonebanner's stand-in
  fills the circle the game hits and no more ("about three quarters of the boxes' width", owner record 2026-12-23). A limb or a
  banner may swing outside in an attack clip; the rest pose may not.
- **The Stillwarden has two weak points and they must be visible on his surface**, glowing, where the game puts them
  (`combat/bosses/defs.ts` `weakPoints`, offsets from his feet, +Z is his front): part `core` at x 0, y 2.4 m, z 0.9 m (centre of
  the chest, facing out), and part `shoulder` at x 1.1 m, y 3.4 m, z 0.2 m (his left shoulder). Each is its own emissive island on
  the texture so the game can light it, and each has a bone or an empty named `warden_WeakCore` and `warden_WeakShoulder` at that
  point. Their on-screen labels are `[PLACEHOLDER]`.
- **Three phases.** The Stillwarden changes at two thirds and at one third of his health, getting faster each time
  (`bosses/defs.ts` `phases`). The model must be able to show it: a `phase2` and a `phase3` clip, and an emissive map the game
  can brighten. What the change means in his story is not written (section 7).
- **Attacks the clips must carry** (the attack names are `[PLACEHOLDER]` in the code; the shapes are fixed): a two-handed slam in
  front of him; a wide low sweep through 220°; a shockwave all round him; a thrown stone that travels 18 m. Each has a readable
  wind-up before it lands (0.5 to 0.9 s in the code today).
- **Stonebanner's banner and shield are his read.** They must be readable from the high camera and survive the phone LOD.
- **One skinned mesh and one material per boss**, because the story's phone frame has almost no room (section 4.2).

### 3.3 Deliverables for the bosses

- 2 models: `champion` (Stonebanner) and `warden` (The Stillwarden), with the clips in section 4.4.
- Turnaround sheets for both, with the Stillwarden's two weak points marked, before any modelling.

---

## 4. Technical constraints (from the code)

### 4.1 The file

From `docs/ART-BRIEF-CONSOLE-GRADE.md` §0 and §4, which is what the loaders read:

| Rule | Value |
|---|---|
| Format | **glTF 2.0 binary, `.glb`**, one creature per file |
| Units and axes | metres; +Y up; the model faces +Z; feet on y = 0; origin between the feet |
| Transforms | all applied (scale 1, rotation 0); the armature node at identity |
| Pose | a neutral standing pose (wings half open on stage 2) |
| Materials | PBR metallic-roughness, at most 3 per file (a boss: 1) |
| Textures | PNG inside the `.glb`. `basecolor` (sRGB), `normal` (tangent space, OpenGL, green up), `orm` (R occlusion, G roughness, B metal), `emissive` only where something glows, and a 256² grey `sway` mask (white at ear tips, tails, crests, wing tips, banners) |
| Compression | **none**: no Draco, no meshopt, no KTX2. The pipeline compresses |
| Names | letters, digits, `_` and `-` only |
| LODs | **you make LOD0 only.** The pipeline makes LOD1 and LOD2 |

### 4.2 Triangles, draws and textures

**Triangles** (per model, `docs/ART-BRIEF-CONSOLE-GRADE.md` §4; the LOD1 and LOD2 columns are what the pipeline must reach from
your LOD0, so build a mesh that reduces cleanly):

| Model | LOD0 (yours) | LOD1 | LOD2 (phones) | Maps at LOD0 |
|---|---|---|---|---|
| Partner, stage 2 | **≤ 20,000**, fur or feather cards ≤ 30 % of them | ≤ 6,000 | ≤ 2,000 | 2048² |
| Partner, stages 0 and 1 | **≤ 12,000** | ≤ 4,000 | ≤ 1,500 | 2048² |
| Stonebanner, the Stillwarden | **≤ 40,000** | ≤ 12,000 | ≤ 5,000 | 2048² |

`lib/babylon/config/mobileBudget.json` holds **no triangle number**. It holds, per mode, the draws, active meshes, skinned bodies,
texture memory and particles of the worst phone frame, and those are the budgets a creature has to live inside:

| Phone row (`modes.*.budget`) | Draw calls | Active meshes | Skinned bodies | Texture MB | Who is in it |
|---|---|---|---|---|---|
| `adventure-story` | 86 (measured 81) | 52 (39) | 8 (6) | 48 (36) | the partner and both bosses |
| `sanctuary` | 279 (232) | 185 (154) | 2 (1) | 60 (50) | up to 7 partners at once |
| `adventure` | 83 (69) | 34 (28) | 2 (1) | 122 (101) | the partner on the road |
| `adventure_br` | 104 (86) | 41 (34) | 6 (6) | 203 (169) | the partner as a summon |
| `coast_zone` | 164 (136) | 81 (67) | 6 (5) | 76 (63) | the partner beside the Coast's creatures |

The whole-phone ceiling is 600 draws, 400 active meshes, 16 skinned bodies, 256 MB of textures (`ceiling`).

What that means for the art:

- **The story frame has 5 draws and 12 MB of texture to spare.** So on a phone each boss is **one skinned mesh, one material, one
  draw**, and the partner is one mesh and one draw. Separate horn, fin and claw meshes are for desktop; the pipeline folds them
  into the body for phones, so paint them on the same atlas.
- **The garden holds 7 partners** inside its row at LOD2 (≤ 2,000 triangles each, `docs/MODELS-PASS-AUDIT.md` phase 9's bar).
- Phone textures are made by the pipeline (KTX2, 512² or 1024²). Keep the important detail large on the atlas so it survives.

### 4.3 The skeleton (creature Gate 0)

A creature does **not** use the players' 22-bone skeleton. `lib/babylon/creatures/creatureGate.ts` checks every creature file, and
a file that fails never reaches a mode (the game keeps its current body):

- **Its own skeleton, every bone prefixed with the creature's id and an underscore**, all the same prefix: `cinderpup_Spine`,
  `warden_Head`. The ride dragon's `DR_` is the precedent (`public/models/dragon/`, 65 bones).
- **At most 70 bones** (`MAX_CREATURE_BONES`). Stage 2 wings have three finger bones each.
- **Face morphs on every face mesh of a partner:** `blink`, `happy`, `eat`, `sad`, `surprised` (`PARTNER_MORPHS`). The bosses
  need none.
- **No cloth or hair bones.** Ears, tails, crests and banners that only sway use the `sway` mask; the renderer moves them
  (the owner's 2026-11-13 rule for cloth, "a sway in the renderer, no rig change", applied here to creatures: `assumption:`).
- The seat on stage 2 is a bone named `<species>_Seat`.

### 4.4 The clips

Separate animation-only `.glb` files on the same skeleton, 30 fps, seamless loops where the clip loops, **no root motion**, named
by the clip (`cinderpup-s2.idle.glb`).

| Who | Clips | Source |
|---|---|---|
| Every partner, every stage | `idle`, `walk`, `run`, `eat`, `sleep`, `happy`, `pet`, `notice` | `creatureGate.ts` `PARTNER_CLIPS` (the gate fails a partner without all eight) |
| Stage 2 as well | `takeoff`, `glide`, `land` | `docs/MODELS-PASS-AUDIT.md` §6.1 |
| Stonebanner | `idle`, `move`, `attack`, `hit`, `defeat` | `docs/ART-PROMPTS.md` §3b |
| The Stillwarden | `idle`, `move`, `hit`, `defeat`, `phase2`, `phase3`, and one attack clip per shape in 3.2: `attack_slam`, `attack_sweep`, `attack_shockwave`, `attack_throw` | §3b; `bosses/defs.ts` |

`assumption:` the four `attack_*` names and `phase3` are this brief's; §3b names one `attack` and one `phase2`. The lane that
takes the files in maps clip names to attacks, so a different name is not a failure.

The game already times a foe's wind-up, strike and recovery from its own numbers. Make each attack clip in three clear parts
(wind-up, strike, recovery) so the game can stretch each to its timing.

### 4.5 Where files go, and how they are credited

**You deliver to the owner, not to the repository.** The owner puts each delivery in
`~/Claude/inbox/art/<YYYY-MM-DD>-creatures-<item>/` with the source files, the turnaround sheets and a short `README.txt` (what it
is, which section of this brief it answers, anything you want flagged). An agent lane takes it from there.

Where the finished files land (written by the pipeline, `docs/ART-BRIEF-CONSOLE-GRADE.md` §0):

| Asset | Finished path | Beside it |
|---|---|---|
| A partner | `public/models/creatures/<species>-s<stage>.glb` | `-lod1`, `-lod2`, the clip files |
| A boss | `public/models/story/<id>.glb` (`champion`, `warden`) | `.lod1`, `.lod2`, the clip files |

**Credits.** Every file under `public/` must be covered by an entry in `lib/credits/credits.ts`; `lib/credits/credits.test.ts`
walks every shipped file and fails on one with no entry. The lane writes the entry, not the art agent, but it needs these facts
from you in the `README.txt`: who made it, with what tool, on whose account, and from what source material. An entry is:

```ts
{ id, section: 'models', title, by, used, licence, status, recordedIn: [...], covers: ['models/creatures/'] }
```

Work the owner makes with Grok on the owner's account is recorded as `by: 'The owner, made with Grok (xAI)'`,
`licence: "Owner's own artwork"`, `status: 'first-party'`, and each new folder gets a `CREDITS.md` that the entry's `recordedIn`
points at. If any part of a model comes from somewhere else (a base mesh, a scan, a texture, a brush pack), say so with its
licence: **no NC, no ND, no SA, nothing unlabelled** can ship. `assumption:` (carried from the earlier briefs) the tool's terms
give the owner the output; the owner confirms that once before the first file lands.

---

## 5. Acceptance checks

A delivery is accepted when all of these hold. The lane runs them; none needs the art agent's machine.

1. **Creature Gate 0 passes** (`lib/babylon/creatures/creatureGate.ts`; `npx tsx scripts/creature-gate-tests.ts` holds the gate
   itself): one prefix, at most 70 bones, a partner's eight clips and five morphs present.
2. **Counts inside section 4.2**: triangles, materials, map set and sizes at LOD0, read from the file.
3. **Orientation and scale**: metres, +Y up, facing +Z, feet on y = 0, the sizes of sections 2.2 and 3.2. The Stillwarden's two
   weak points sit within 5 cm of their offsets, on his surface, facing out.
4. **It reduces**: the pipeline's LOD1 and LOD2 reach their rows in 4.2 and the creature is still recognisable at LOD2.
5. **Phones hold**: with the creature in, each row of 4.2 stays inside its budget, upright and sideways, re-measured by
   `scripts/probes/_perf-sweep.mts`. No budget is raised to make room.
6. **Motion**: every clip loops without a pop, feet do not slide in `walk` and `run`, nothing tears or spikes.
7. **Pictures for the owner**: each creature at the play camera and close up, at 1440×900 and on the phone profile, beside the
   body it replaces. For the partners, the 27-tile growth sheet (species × stage, and the finishes on stage 2).
8. **A credit** for every file (4.5), and `lib/credits/credits.test.ts` green.
9. **Original**: no likeness to an existing creature, character, game or logo. The owner is the judge.

A failing file never breaks the game: the loader falls back to today's body (`creatureLoader.ts`). The switches that turn the
new files on (`art.partnersV2`, 0 today) are the owner's to flip after seeing the pictures.

---

## 6. Order of work

1. **Turnarounds first, for the owner's eye**: front, side, back and three-quarter on a plain background. The three species at
   three stages on one sheet each; Kaelor's frame with the four finishes; Stonebanner; the Stillwarden with his weak points
   marked. No modelling until the owner has picked.
2. **Hearthpup, all three stages**, with clips. It proves the whole path (gate, LODs, phone rows, credit) on one species.
3. Skipwing and Mossbud.
4. The four finishes on each stage 2.
5. Stonebanner.
6. The Stillwarden.

---

## 7. Gaps: what the owner has not approved

Nothing below was invented to fill a hole. Each needs the owner's word before it is treated as decided.

| # | Gap | Where it shows | Status |
|---|---|---|---|
| 1 | The partners' visual descriptions and colours (2.2) are working words from earlier briefs, not an approved design. | section 2.2 | `[PLACEHOLDER]` until the owner picks from the turnarounds |
| 2 | Each species' element (fire, wind, earth). | `partner/species.ts` | `[PLACEHOLDER]` in the code |
| 3 | The looks of the four finishes (the owner named them and tied them to care lines; the looks are working words). | section 2.2 | `[PLACEHOLDER]` |
| 4 | Stonebanner's and the Stillwarden's visual descriptions (3.2). | section 3.2 | `[PLACEHOLDER]` |
| 5 | The Stillwarden's history: why nobody leaves, what he guards, what he was. The owner asked for his fight to tell his story "with no new words"; the story itself beyond his one line is not written. | section 3.1 | `[PLACEHOLDER]`: not supplied here |
| 6 | Who or what Stonebanner is, beyond being the mid-boss of Stonerise. | section 3.1 | `[PLACEHOLDER]` |
| 7 | The names of the bosses' attacks ("Ground Slam", "Tail Sweep", "Shockwave", "Stone Shard") and of the weak points ("Core", "Cracked Shoulder"). | `combat/bosses/defs.ts` | `[PLACEHOLDER]` in the code |
| 8 | What the Stillwarden's phase changes show. | section 3.2 | `[PLACEHOLDER]` |
| 9 | Stonebanner's exact height and hit circle (this brief gives "about 3 m"; the stand-in is drawn inside the shape the game hits). | section 3.2 | `assumption:` to be read from the running game at intake |
| 10 | Whether Kaelor is also a named character of his own. The owner decided "Kaelor's frame is every species' last, flying stage"; anything more about Kaelor is not in approved text. | section 2.1 | `[PLACEHOLDER]` |
| 11 | The stage 2 size (about 2.4 m, wingspan about 4 m) comes from the Kaelor block of MODELS-PASS-AUDIT, while ART-PROMPTS gives a grown body of 1.6 m. The owner's "scale up" call is about reading as big as the capsule on the road. | section 2.2 | `assumption:` 2.4 m; confirm on the turnaround |
| 12 | Sand and Tide open in Chapters 6 and 7, which are not written; Ember and Court are assumed open from the start. | `docs/OWNER-DECISIONS.md` 2026-12-22 | `assumption:` recorded there |
| 13 | That the tool's terms give the owner the output. | section 4.5 | the owner confirms once |
