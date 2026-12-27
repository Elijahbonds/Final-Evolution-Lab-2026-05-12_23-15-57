# Anatomy figure brief: the muscle-and-skeleton figure

**For:** the owner's 3D art agent. **From:** the owner's decision card, 2026-12-26. Asked: "The peel-to-anatomy view and
the 3D explorer need a muscle-and-skeleton figure. Where does it come from?" Owner: **"Art agent builds an original;
placeholder here meanwhile."**

Writing this file into the repository is the send. No agent posts it anywhere; the owner hands it to the art agent.

**What it is for.** Two screens in the exercise library (`docs/LIBRARY-VS-BAR.md`, slices 2 and 6):

1. **The peel.** On an exercise's demo, one tap swaps the player's athlete for this figure doing the same movement.
   The owner's answer on what a demo shows: "Both, switchable."
2. **The explorer.** A body the player spins, peels by layer and taps. The owner: "Yes, and tapping a muscle opens
   its exercises."

**Where every fact here comes from.** The joint list and file rules are `docs/art-briefs/OUTFITS-BRIEF.md` section 3
(the same contract outfits meet). The rest pose and triangle counts were read from the kit body files in
`public/models/candidates/` on 2026-12-26. The muscle list is `lib/library/vocab.ts` (`MUSCLES`). The phone ceilings are
`lib/babylon/config/mobileBudget.json`. Anything the owner has not decided is marked `[PLACEHOLDER]` and listed in
section 12. **This brief invents no name a player would read.**

---

## 1. Ownership: original work that FEL owns outright

This is the first rule and it has no exception.

- **Make every vertex, every map and every label position yourself.** FEL must own the figure outright.
- **No share-alike source, in any part.** No base mesh, scan, atlas, texture, brush or reference model under a
  share-alike (SA), non-commercial (NC) or no-derivatives (ND) licence, and nothing unlabeled. Several well-known open
  anatomy models are share-alike: do not start from one, retopologise one, project from one or bake from one.
- **Copy nothing.** Do not trace, match or closely follow the meshes, colours, layer scheme or look of any anatomy
  app, atlas, textbook plate or model. Named products are a quality bar in the owner's planning only. Nothing of
  theirs is a source.
- Anatomy itself is fact: where a muscle attaches and how it lies is not anyone's property. The shapes, the
  stylisation, the colours and the cuts are yours and must be original.
- A `CREDITS.md` goes beside the files (section 9). If a tool, brush or reference cannot be named with its licence,
  do not use it.

## 2. The bar, in words

- It reads as a real human body with the skin off: muscle bellies with direction, tendons where they belong, bones
  with true landmarks. A coach should be able to point at it and teach.
- It is **FEL's**, not a medical chart: clean, athletic, calm. It sits beside the player's own stylised athlete
  without looking like it came from another product. `[PLACEHOLDER]` The exact style (how stylised, the colour of
  muscle and bone, how fibres are drawn) is the owner's to approve from your first sheet.
- It holds up **moving**. A figure that is right standing still and wrong in a deep squat or with the arms overhead
  fails (section 10).
- It reads at phone size: each of the 28 zones can be told from its neighbours on a body about as tall as a thumb.
- No gore, no organs, no face detail beyond the skull and the muscles of the neck and jaw. Players are 13 and up.

## 3. The skeleton contract: every exercise loop must play unchanged

The app has 942 authored exercise loops. They are not stored as files: code builds each one on the kit body's
skeleton at run time, by joint name, from that skeleton's own rest pose. So the figure must be skinned to **that
skeleton, exactly**.

### 3.1 The joints

One skin, with exactly these **22 joints and no others** (`docs/art-briefs/OUTFITS-BRIEF.md` section 3.3):

`Hips, Spine, Spine1, Spine2, Neck, Head, LeftShoulder, LeftArm, LeftForeArm, LeftHand, RightShoulder, RightArm,
RightForeArm, RightHand, LeftUpLeg, LeftLeg, LeftFoot, LeftToeBase, RightUpLeg, RightLeg, RightFoot, RightToeBase`

No prefix on any name. No finger, toe, jaw, twist or helper joints. No extra root joint in the skin.

Parents:

| Joint | Parent |
|---|---|
| `Hips` | the rig root (`Human.rig`, not in the skin) |
| `Spine` → `Spine1` → `Spine2` | each the one before; `Spine` under `Hips` |
| `Neck` → `Head` | `Neck` under `Spine2` |
| `LeftShoulder` → `LeftArm` → `LeftForeArm` → `LeftHand` | `LeftShoulder` under `Spine2`; the same on the right |
| `LeftUpLeg` → `LeftLeg` → `LeftFoot` → `LeftToeBase` | `LeftUpLeg` under `Hips`; the same on the right |

### 3.2 Take the skeleton from the kit files. Do not rebuild it

- **Import `fel-kit-male.glb` and `fel-kit-female.glb` and skin to the armature that is in each file.** The joints'
  rest rotations are not zero (the upper leg's is close to a half turn), and the loops are built from them. A
  skeleton re-made with the same names and positions and different rest rotations will play every loop wrong.
- Do not move, rotate, scale, rename, re-parent or re-roll a joint. Do not apply a rest pose.
- T-pose, metres, +Y up, facing +Z, transforms applied on the meshes.

### 3.3 The rest pose, so you can check your import

Joint positions in the male kit file at rest, in metres (x is the figure's left, y is up, z is forward), read from
the file's node transforms on 2026-12-26. Right-side joints mirror the left within 15 mm.

| Joint | x | y | z |
|---|---|---|---|
| Hips | 0.00 | 0.958 | 0.011 |
| Spine | 0.00 | 1.049 | 0.023 |
| Spine1 | 0.00 | 1.146 | 0.006 |
| Spine2 | 0.00 | 1.298 | −0.019 |
| Neck | 0.00 | 1.478 | 0.005 |
| Head | 0.00 | 1.512 | 0.019 |
| LeftShoulder | 0.063 | 1.435 | 0.012 |
| LeftArm | 0.175 | 1.403 | 0.003 |
| LeftForeArm | 0.423 | 1.396 | −0.029 |
| LeftHand | 0.658 | 1.393 | −0.015 |
| LeftUpLeg | 0.105 | 0.910 | 0.005 |
| LeftLeg | 0.103 | 0.488 | 0.037 |
| LeftFoot | 0.086 | 0.068 | 0.018 |
| LeftToeBase | 0.082 | 0.022 | 0.157 |

**The female file is different, and its joints are not where her mesh is.** In `fel-kit-female.glb` the arm and leg
joints sit at the same positions as the male's, while `Hips` (y 0.878), `Spine`, `Spine1`, the shoulders (y 1.337)
and `Head` (y 1.420) are lower. This was found when the first scripted outfit was cut. So:

- **Fit each figure to that body's mesh, not to its joints.** Use the `base` mesh in each kit file as the skin
  surface your muscles sit under.
- The female figure is fitted to the default female rig. A re-rigged female body (`fel-kit-female.rerig-v1.glb`,
  `-v2`) would need its own fit. `[PLACEHOLDER]` Whether the re-rig replaces the default is not decided.

### 3.4 Skin weights

- Every primitive has normals, UVs, joints and weights. **At most four influences a vertex.**
- Bones (the skeleton layer) should be weighted so that each bone moves rigidly with its joint: a femur does not
  bend. The spine, ribcage and shoulder girdle are the exceptions and need care (section 10).
- Muscles deform with the joints they cross. There are no twist joints, so the forearm and the upper arm will
  candy-wrap unless the weights are spread along the limb. Judge it in the poses, not at rest.
- No shape keys are required. `[PLACEHOLDER]` Whether the figure should follow the Creator's body-build sliders
  (the athlete can be made broader or leaner) is not decided. Build so that it is possible: keep the muscle layer's
  vertex order stable between the male and female files where you can, and keep your source.

## 4. The muscles: 28 zones today, finer later

### 4.1 The 28 zones

The app knows these 28 muscle ids (`lib/library/vocab.ts`, `MUSCLES`). Every exercise names its main and helping
muscles from this list, and a tap on the figure must come back as one of these ids. **The id is the contract; the
label is the app's and may change.**

| Id | Label in the app today | Area | Seen from |
|---|---|---|---|
| `neck` | Neck | upper | both |
| `traps` | Upper back (traps) | upper | back |
| `delts` | Shoulders | upper | both |
| `rear-delts` | Rear shoulders | upper | back |
| `rotator-cuff` | Rotator cuff | upper | back |
| `chest` | Chest | upper | front |
| `serratus` | Serratus | upper | front |
| `biceps` | Biceps | upper | front |
| `triceps` | Triceps | upper | back |
| `forearms` | Forearms and grip | upper | both |
| `lats` | Lats | upper | back |
| `mid-back` | Mid back | upper | back |
| `lower-back` | Lower back | trunk | back |
| `abs` | Abs | trunk | front |
| `obliques` | Obliques | trunk | front |
| `deep-core` | Deep trunk | trunk | front |
| `diaphragm` | Breathing muscles | trunk | front |
| `hip-flexors` | Hip flexors | hip | front |
| `glutes` | Glutes | hip | back |
| `glute-med` | Side glutes | hip | back |
| `adductors` | Inner thigh | hip | front |
| `abductors` | Outer hip | hip | both |
| `quads` | Quads | lower | front |
| `hamstrings` | Hamstrings | lower | back |
| `calves` | Calves | lower | back |
| `soleus` | Lower calf (soleus) | lower | back |
| `tibialis` | Front of the shin | lower | front |
| `foot` | Foot | lower | both |

Today these are painted windows on the athlete's skin (`lib/library/anatomy.ts`, `MUSCLE_REGIONS`, over the body
chart in `lib/babylon/creator/paint/bodyChart.ts`). That file is where to see which patch of the body the app
currently means by each id. Your figure replaces the painted patch with a real shape.

### 4.2 Each muscle is its own pickable piece

- **One mesh per muscle, per side.** Name each `Anat_muscle_<id>_<fine>_<side>` (section 8). The `<id>` is one of
  the 28 above, exactly as written, hyphens kept.
- Every muscle mesh belongs to **exactly one** of the 28 ids. A tap resolves by the mesh's name; nothing else is
  read. If you would rather deliver fewer meshes, section 4.4 is the other way.
- Left and right are separate meshes (`_L`, `_R`). A midline muscle that is one piece in the body (the diaphragm)
  is one mesh with side `_C`.
- Some ids are deep and hidden by others (`rotator-cuff`, `deep-core`, `diaphragm`, `hip-flexors`, `glute-med`,
  `soleus`, `serratus` in part). They must exist as real shapes underneath: the explorer hides the muscles on top to
  show them (section 5). Do not paint them onto a surface muscle.

### 4.3 The path to finer muscles

The owner's bar names "fine muscle detail" and the app has 28 zones. So build finer now and group it:

- Where an id covers several real muscles, **model them as separate meshes** and put the muscle's own name in
  `<fine>`: for example `Anat_muscle_quads_rectus-femoris_L`, `Anat_muscle_quads_vastus-lateralis_L`. The app reads
  the id and ignores `<fine>` today; a later version can light one head on its own with no new art.
- Where an id is one muscle, repeat the id or use `main` as `<fine>`.
- `<fine>` is lower case, a to z and hyphens, the plain anatomical name in English. It is a file name, not a label:
  players never read it.
- Send the list as data too (section 7): one row per mesh with its id, fine name, side and layer depth.
- `[PLACEHOLDER]` How many fine muscles is enough. Recommended floor: every muscle a strength coach names when
  cueing (each head of the quads, hamstrings, calf, delts, triceps, biceps and brachialis, pecs upper and lower,
  the erectors, the rotator cuff's four, the glutes' three, the adductor group, the hip flexors' two). The owner
  approves the list from your first sheet.

### 4.4 If separate meshes cannot fit the budget: mask ids

One mesh per layer with a **mask map** is accepted instead, if section 6's phone numbers cannot be met otherwise:

- A single-channel id map (PNG, not compressed, nearest-neighbour safe: no anti-aliased edges, at least 4 px of
  padding round each island) where each texel holds the muscle's index, and a table from index to mesh name in the
  data file. Index 0 is "not a muscle".
- UV islands must not put two different muscles within 4 px of each other at 1024.
- Say which way you built it. Separate meshes are preferred: picking is exact and layers hide cleanly.

## 5. Layers that come apart

The explorer toggles **muscles / skeleton / joints** and peels layers. Deliver them so that each can be shown or
hidden alone, with nothing baked across them.

| Layer | Mesh names | What it is |
|---|---|---|
| Muscles, surface | `Anat_muscle_…` with depth 1 in the data | What you see with the skin off |
| Muscles, deep | `Anat_muscle_…` with depth 2 or 3 | Revealed when the layer above is hidden |
| Tendons and fascia that belong to no single muscle | `Anat_tissue_<name>_<side>` | Optional. Hidden with the muscles |
| Skeleton | `Anat_bone_<name>_<side>` | Bones as separate meshes at the level a coach names them (femur, tibia, fibula, pelvis, each rib or the ribcage as one, each vertebral region, scapula, clavicle, humerus, radius, ulna, hand, foot, skull, jaw) |
| Joints | `Anat_joint_<name>_<side>` | A simple marker shape at each joint a coach cues: shoulder, elbow, wrist, hip, knee, ankle, and the spine's regions. The app colours them |

- With the muscles hidden the skeleton must look finished: no holes, no inside faces showing.
- With the surface muscles hidden the deep ones must look finished from outside.
- No mesh spans two layers. No single map bakes shadow from one layer onto another (ambient occlusion from the
  muscles onto the bones would stay behind when the muscles are hidden). Bake occlusion per layer.
- The skin is **not** part of this delivery. The peel fades from the player's own athlete to this figure.
- `[PLACEHOLDER]` Layer names a player reads ("Muscles", "Skeleton", "Joints") are the owner's words, not yours.

## 6. Budgets

The figure replaces the athlete on the stage, so it must cost about what the athlete costs. The kit body is the
yardstick (triangles of the `base` body mesh, read from the files):

| Kit body file | Body triangles |
|---|---|
| `fel-kit-male.glb` (desktop) | 26,756 |
| `fel-kit-male.lod1.glb` | 13,378 |
| `fel-kit-male.lod2.glb` | 6,688 |
| `fel-kit-male.lod3.glb` | 2,674 |

The game's phone ceilings for a whole scene (`lib/babylon/config/mobileBudget.json`, `ceiling`): **600 draws, 400
active meshes, 256 MB of textures, 16 skinned bodies.** A mode's own budget is its measured worst frame times 1.2.
The library stage has **no row in that table yet**, so the figure's own numbers below are proposed, not measured.

`[PLACEHOLDER]` Proposed, for the owner to confirm before you start:

| | Desktop (what you deliver) | Phone (made here from yours) |
|---|---|---|
| All muscle meshes together | at most 60,000 triangles | at most 20,000 |
| All bone meshes together | at most 40,000 triangles | at most 12,000 |
| Joint markers | at most 2,000 | the same |
| Materials | one for muscles, one for bones, one for joints | the same: three draws when meshes are merged per layer |
| Maps | base, normal and ORM per layer; powers of two; at most 2048 | 1024 or 512 |

What that means for you:

- **Phone files are made here, not by you.** The reduced meshes, smaller maps and any merging are the game team's
  work. Build so it can be reduced: triangles in the silhouette and where things bend, not in flat bellies.
- On a phone, 100 or more separate skinned muscle meshes would break the active-mesh budget on their own. The app
  will merge per layer for drawing and keep your separate meshes for picking. **So every muscle must share one
  material and one UV atlas per layer.** Do not give a muscle its own material.
- Colour comes from the app (a muscle lit as "main", "helping" or "resting"). Paint the base map as neutral muscle
  and bone with value and fibre direction; do not bake a highlight colour into any muscle.
- The detail must survive 512 maps. Judge your bake at 512 before you send it.

## 7. Labels are data, not paint

- **No text, number, leader line or arrow in any map or mesh.** The app draws every label, in the player's language.
- Send `anatomy-figure.json` beside the files, one row per mesh:

  ```json
  {
    "version": 1,
    "meshes": [
      { "mesh": "Anat_muscle_quads_rectus-femoris_L", "layer": "muscle", "muscleId": "quads",
        "fine": "rectus-femoris", "side": "L", "depth": 1,
        "anchor": [0.11, 0.72, 0.09], "anchorJoint": "LeftUpLeg" }
    ]
  }
  ```

  - `muscleId`: one of the 28, for muscle meshes only.
  - `depth`: 1 is surface; a higher number is hidden by lower ones.
  - `anchor`: where a label's pointer should touch, on the mesh's surface at rest, in metres in the file's space.
  - `anchorJoint`: the joint that point moves with most, so a label can follow the moving body.
  - Bones and joints have rows too (`"layer": "bone"` or `"joint"`, no `muscleId`), with the plain English
    anatomical name in `fine`.
- The names in `fine` are identifiers. `[PLACEHOLDER]` The words a player reads for each fine muscle and each bone
  are the owner's, drafted with sources and approved (the owner's rule for training knowledge).

## 8. Files, names and where they go

- `anatomy-male.glb` and `anatomy-female.glb`, lower case. Uncompressed `.glb`: **no** Draco, meshopt or KTX2, **no**
  animations, **no** shape keys unless section 3.4's placeholder is decided. PNG maps embedded.
- Placed in `FEL-full-app/public/models/anatomy/`, with `anatomy-figure.json` and `CREDITS.md`. `[PLACEHOLDER]` This
  folder does not exist yet; the game team creates it when the first file is accepted.
- Mesh names, exactly:
  - `Anat_muscle_<id>_<fine>_<side>`
  - `Anat_bone_<name>_<side>`
  - `Anat_joint_<name>_<side>`
  - `Anat_tissue_<name>_<side>`
  - `<side>` is `L`, `R` or `C`. `<id>` is one of the 28. `<name>` and `<fine>` are lower case with hyphens.
- Material names: `anat.muscle`, `anat.bone`, `anat.joint` (and `anat.tissue` if used).
- The same mesh names in the male and the female file. A muscle present in one is present in the other.
- There is no intake command for this figure yet. `[PLACEHOLDER]` The game team will write one from this section
  (the outfit one is `scripts/outfit-validate.ts`); until it exists, send the mesh list from the data file and the
  triangle count per layer in your notes.

## 9. Credits and licences

- A `CREDITS.md` beside the files naming **every** source and tool that left a trace in the delivery, and its
  licence. For work that is wholly yours, say so in one line and say that all rights pass to the owner.
- Only licences on the game's allow-list ship (`lib/credits/credits.ts`): the owner's own work, FEL's own work, and
  open licences such as CC0. **No NC, no ND, no SA, no personal-use licence, nothing unlabeled.**
- Section 1 is stricter than the allow-list on purpose: for this figure, a permitted open-licence base is still
  not wanted. The owner's words are "builds an original" and "FEL owns it outright".
- When the figure is accepted, the game team adds its entry to `lib/credits/credits.ts` from your `CREDITS.md`.

## 10. Acceptance

A delivery is judged on these, in this order. Send the pictures with the files.

### 10.1 The poses

Each figure, with muscles on and then with the skeleton alone, from the front, the side and the back, in:

1. **Rest** (the file's T-pose) and a relaxed stand.
2. **Deep squat**, thighs below level.
3. **Hip hinge** (a deadlift's bottom), back flat.
4. **Arms overhead**, elbows straight.
5. **Push-up bottom**, chest near the floor.
6. **Lunge**, back knee near the floor.
7. **Hanging knee raise** (hips and knees bent past a right angle, arms overhead).
8. **Deep elbow and knee bend** together (a curl's top with a full squat) to judge the hinges.

`[PLACEHOLDER]` The game team will send these as pose files or pictures from the app's own loops, so that you judge
the same poses the players see. Until then, pose the kit armature by hand.

In every pose: no muscle passing through a bone or another muscle by more than a few millimetres; no collapsed
joint (the knee and elbow keep their volume); no candy-wrap on the forearm or upper arm; the shoulder blade sits on
the ribcage; the ribcage does not fold; the pelvis and the femur's head stay together; the kneecap stays in front of
the knee; nothing detaches from its tendon.

### 10.2 Both bodies

Everything in 10.1 on the male **and** the female figure. Neither is the other one scaled.

### 10.3 Layers and picking

- Muscles hidden: the skeleton looks finished. Surface muscles hidden: the deep ones look finished.
- A sheet with each of the 28 ids lit alone, front and back, on both figures. Each one reads as its own shape and
  touches the right neighbours.
- A sheet with every mesh a different flat colour, to show that nothing is merged across ids.

### 10.4 Phone size

Shrink each picture until the figure is about as tall as it stands on a phone in the library, with the maps at 512.
The 28 zones can still be told apart, and bone still reads as bone.

### 10.5 The numbers

- Exactly the 22 joints, one skin, four influences at most, no animation, no compression.
- Every muscle mesh name carries one of the 28 ids. Every one of the 28 ids has at least one mesh on each side it
  exists on.
- The data file lists every mesh in the `.glb` and no mesh that is not there.
- Inside section 6's desktop numbers, once they are confirmed.

### 10.6 What happens after you send it (not your work)

The game team runs the file on the stage against all 942 loops through the clip-quality probe, makes the phone
versions, measures the stage for the budget table, and shows the owner. The owner's eye is the judge.

## 11. The placeholder you are replacing

So that the swap is a drop-in, the code-made placeholder is being built to **this same contract**:

- **What it will be** (`docs/LIBRARY-VS-BAR.md` slice 2): the kit body's own skin cut into the 28 zones as separate
  shells, one per id and side, and a simple skeleton of generated bone shapes fitted to the rig. Made by script in
  Blender from the kit files, so it is FEL's own work.
- **What it is not:** anatomy. The shells are patches of skin, not muscle shapes; there are no deep muscles, no
  fine muscles and no real bone landmarks. It exists so the peel, the layers and the picking can be built and
  tested. It ships behind a switch that stays off until your figure lands.
- **What stays the same when yours arrives:** the two file names, the folder, the mesh-name pattern, the material
  names, the 22-joint skin and the data file's shape. Your files replace the placeholder's and the code does not
  change. `assumption:` the placeholder is not built yet as this brief is written; if its lane has to change any
  name above, this section is updated before you are asked to deliver.
- In the placeholder every `<fine>` is `main` and every depth is 1.

## 12. Not decided yet

Each is marked `[PLACEHOLDER]` above. None blocks a first style sheet of one limb.

1. The look: how stylised, and the colours of muscle and bone at rest (section 2).
2. The triangle, material and map budgets (section 6). Proposed here, not measured.
3. The list of fine muscles (section 4.3).
4. Whether the figure follows the Creator's body-build sliders (section 3.4).
5. Whether the re-rigged female body replaces the default (section 3.3).
6. Every word a player reads: layer names, fine-muscle names, bone names (sections 5 and 7).
7. The folder and the intake command (section 8).
8. The pose files for acceptance (section 10.1).

## 13. Do not

- Do not start from, trace or bake from any existing anatomy model, atlas or app, whatever its licence.
- Do not add, remove, rename, move or re-roll a joint, or rebuild the armature.
- Do not put text, numbers or arrows in a map or a mesh.
- Do not give a muscle its own material, or bake a highlight colour into one.
- Do not bake one layer's shadow onto another.
- Do not send compressed files, animations or phone versions.
- Do not include skin, organs, or anything unsuitable for players of 13.
- Do not name anything a player would read. Names are the owner's.
