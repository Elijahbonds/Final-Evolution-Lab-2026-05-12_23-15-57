# Characters art brief: what the re-sculpt and the new skinning start from (quality pass 9, 2026-12-23)

Quality plan Phase 2, "Characters & Avatar Builder", items #63, #64 and #65, and the parts of #7–#12 that code cannot do.
The pass ledger says #63 and #64 are "an in-house Blender re-sculpt and new skinning, judged by eye against four named
games". This file gives that work its starting numbers.

**What this file is not.** The exact texts of #7–#12 and #63–#65 were never transcribed into the repo
(`docs/QUALITY-PLAN-ITEMS.md` holds Phases 3–10 only), and the four games are not named anywhere in `docs/`. Nothing below
invents them. The owner's plan is the authority; when the item texts are to hand, check this file against them.
The **targets** for a new body (triangle counts, maps, blendshapes, file rules) are already written in
`docs/ART-BRIEF-CONSOLE-GRADE.md` §1 and are not repeated here. This file is the **"today" column**: what is on disk, measured.

**How it was measured.** `node --import tsx scripts/probes/_characters-measure.mts` (add `--json` for the full table, or
file paths to measure a new export). It reads each GLB's own data: no engine, nothing rendered. Joint numbers are the
**rest pose** in metres. They say where the joints are, not how the body looks: nobody has looked at any of this in this
pass. `lib/babylon/core/rigSanity.test.ts` runs the same measurement in the test suite and pins the defects below by name.

## 1. The bodies on disk

| Body | File (under `public/models/`) | Who wears it | MB | Vertices | Triangles | Meshes | Joints | Face shapes | Textures |
|---|---|---|---|---|---|---|---|---|---|
| Male kit | `candidates/fel-kit-male.glb` | every player who is not the owner (the default) | 3.0 | 27,595 | 42,299 | 13 | 22 | 7 | skin 2048², seven 1024², three smaller (WebP) |
| Female kit | `candidates/fel-kit-female.glb` | players who pick the female body | 3.2 | 27,591 | 42,298 | 13 | 22 | 7 | the same set |
| Female kit, re-rigged | `candidates/fel-kit-female.rerig-v2.glb` | nobody yet (`heroBody.femaleRig` is `v0`; the owner's open call) | 3.1 | 27,591 | 42,298 | 13 | 22 | 7 | the same set |
| Forge hero | `fel-hero.glb` | the male kit's body on the older path | 3.1 | 27,595 | 42,299 | 13 | 22 | 7 | the same set |
| Owner's scan | `elijah-meshy.glb` | the owner only (a server allow list) | 8.4 | 69,187 | 97,219 | 1 | 22 | 0 | two 2048² JPEG |
| Coach | `coach/fel-elijah-coach.prep2.glb` | the coach | 2.2 | 21,270 | 39,432 | 7 | 22 | 39 | one 2048², four 1024², six 512² (WebP) |
| Rivals (24) | `rivals/<name>.glb` | opponents and city people | 0.6–0.8 each | 16,759–21,332 | 30,226–37,570 | 7–8 | 22 | 0 | one 1024², one or two 512², five 256² (WebP) |
| Crowd (5) | `crowd/<name>.glb` | the stands | 0.6–0.7 each | 4,256–5,488 | 4,903–6,028 | 1 | 22 | 0 | four 1024² JPEG |
| Older hero exports | `elijah.glb`, `elijah-hero.glb` | not measured here whether any mode still loads them | 0.9, 2.0 | about 18,500 | about 23,600 | 1 | **52** | 0 | one 1024² KTX2 |

Each kit body and each rival also has phone and LOD files (`.mobile.glb`, `.lod1`–`.lod3.glb`); the script measures them
too when named.

Inside a kit body (the male kit; the female kit is the same list):

| Mesh | Vertices | Triangles | Note |
|---|---|---|---|
| `base` (the skin: head, body, hands and feet in one mesh) | 14,517 | 26,756 | the MakeHuman base; all 7 face shapes live here |
| Six hair meshes (`afro01`, `braid01`, `hair_bun_brown`, `short01`, `short03`, `ponytail01`) | 540–2,673 | 960–2,759 | one is shown at a time |
| `shoes01`, `hero_boots_1` | 646 each | 972 each | two materials each |
| `tank_keyhole_neck`, `crude_male_shirt` | 408 each | 720 each | **no UVs** (colour only) |
| `jean_shorts` | 316 | 528 | **no UVs** |
| `low-poly` (the eyes) | 53 | 86 | |

Every rival is the same `base` mesh (14,517 vertices, 26,756 triangles) fitted to a different build, with one hair, brows,
two shoes, one top and one bottom. So the skin of every player and every rival is **one 26,756-triangle body**. The
console-grade brief asks for 35,000–45,000 on the body alone, with the head at 12,000 or more.

**What the files do not have** (all of it bears on #63 and #64):

- **No finger joints, no toe-end, no jaw, no eye joints, no twist joints.** 22 joints: hips, three spine, neck, head, and
  four per limb. The hand is one rigid piece on the `Hand` joint. A forearm twist is carried by the elbow and wrist alone.
- **One set of four weights per vertex** (`JOINTS_0` / `WEIGHTS_0` only).
- **Seven face shapes on the kit bodies** (`faceLong`, `faceRound`, `faceSquare`, `faceHeart`, `faceDiamond`, `jawOpen`,
  `browRaise`); **none on any rival, the scan or the crowd**. The coach has 39 (the seven, 12 body-build shapes, and face
  ones such as `eyeBlinkLeft` and `mouthSmileLeft`).
- **No eye shape, mouth or nose shapes at all.** The Studio's Eye Shape, Mouth and Nose rows change the 2D sketch only
  (`lib/babylon/core/faceMorphs.ts`: `FEATURE_WEIGHTS` is empty). Of the brow options only some have a shape.
- **No UVs on the kit's own two tops and shorts**, so no cloth detail map can go on the default outfit.

## 2. Proportions at rest, from the joints (metres)

| Body | Hips | Neck joint | Head joint | Shoulder joints apart | Upper arm | Forearm | Arm (shoulder to wrist) | Thigh | Shin | Leg (hip to ankle) | Ankle height | Arms at rest |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Male kit, forge hero, scan, coach, crowd | 0.958 | 1.478 | 1.512 | 0.351 | 0.250 | 0.236 | 0.486 | 0.423 | 0.421 | 0.844 | 0.068 | 1.6° below level (a T-pose) |
| Female kit as shipped (`v0`) | 0.878 | 1.478 | **1.420** | 0.351 | 0.250 | 0.236 | 0.486 | 0.423 | 0.421 | 0.844 | 0.068 | 1.6° below level |
| Female kit, re-rigged (`rerig-v2`) | 0.886 | 1.386 | 1.416 | 0.417 | 0.272 | 0.194 | 0.465 left, 0.467 right | 0.399 | 0.373 | 0.772 | 0.071 | **10.4° above level** |
| Older hero exports (52 joints; the file is centred, not on the floor) | n/a | n/a | n/a | 0.396 | 0.344 | 0.306 | 0.650 | 0.483 | 0.456 | 0.939 | n/a | level |

Read with care:

1. **The male kit, the scan, the coach and the crowd share one set of joints**, to the millimetre. The scan's skin
   stands 1.80 m tall (its vertex bounds run from −0.014 to 1.786 m). The kit bodies store their vertices in a packed form,
   so their skin height was not read here. **Measure the skin's standing height in Blender first.**
2. **The arm joints are short for the body.** Shoulder to wrist is 0.486 m on a 1.80 m body: 27 % of standing height.
   A commonly quoted adult figure is about 33 % (roughly 0.60 m at 1.80 m). The legs are close to the usual figure
   (0.844 m, 47 %). `assumption:` those reference shares are general textbook proportions, not measured for this project.
   Whether the *mesh's* arm is short, or only the joints sit inside a normal arm (the shoulder joint too far out, the wrist
   joint too far up), cannot be told from joints alone. **Check it in Blender before sculpting**: it decides whether the
   fix is a sculpt or a re-bind. The older 52-joint export has a 0.650 m arm (36 %).
3. **The female kit as shipped is the male skeleton with two joints moved** (hips down 8 cm, head down 9 cm). Her Head
   joint sits 58 mm **below** her Neck joint. Her re-rig moves all 22 joints onto her body (legs 7 cm shorter, shoulder
   joints 6.6 cm further apart, neck 9 cm lower), but it binds with the arms 10° above level and its left and right arms
   differ by 2 mm, so a clip made on the T-pose body will carry her arms about 10° off unless that is handled. That switch
   is already the owner's open call (`docs/MODELS-PASS-AUDIT.md`).

## 3. The rivals: one skeleton scaled, with the Head joint misplaced on ten

Heights in metres at rest. "Head over neck" is how far the Head joint sits above the Neck joint. On a body whose joints
were fitted it is +34 mm (the male kit) or more.

| Rival | KB | Vertices | Triangles | Hips | Neck joint | Head joint | Head over neck | Shoulders | Arm | Leg | The Head joint is |
|---|---|---|---|---|---|---|---|---|---|---|---|
| ace | 688 | 17,697 | 31,897 | 1.080 | 1.582 | 1.698 | +116 mm | 0.375 | 0.520 | 0.903 | placed |
| blaze | 754 | 17,361 | 30,751 | 1.008 | 1.529 | 1.589 | +60 mm | 0.363 | 0.502 | 0.873 | placed |
| bolt | 704 | 17,364 | 30,751 | 1.034 | 1.570 | 1.630 | +60 mm | 0.372 | 0.516 | 0.896 | placed |
| colt | 746 | 17,246 | 30,771 | 1.004 | 1.600 | 1.585 | −15 mm | 0.379 | 0.525 | 0.913 | **misplaced** |
| dash | 674 | 17,305 | 31,187 | 1.008 | 1.479 | 1.586 | +107 mm | 0.351 | 0.486 | 0.844 | placed |
| echo | 720 | 19,432 | 32,985 | 1.008 | 1.635 | 1.632 | −3 mm | 0.388 | 0.537 | 0.933 | **misplaced** |
| fable | 628 | 16,759 | 30,226 | 1.120 | 1.696 | 1.767 | +71 mm | 0.402 | 0.557 | 0.968 | placed |
| grit | 666 | 16,760 | 30,226 | 1.098 | 1.626 | 1.733 | +107 mm | 0.386 | 0.534 | 0.928 | placed |
| halo | 778 | 19,082 | 32,902 | 0.929 | 1.560 | 1.501 | −59 mm | 0.370 | 0.512 | 0.890 | **misplaced** |
| jinx | 787 | 18,194 | 31,956 | 1.041 | 1.597 | 1.637 | +40 mm | 0.379 | 0.524 | 0.912 | placed |
| kite | 738 | 18,239 | 32,441 | 0.962 | 1.694 | 1.555 | −139 mm | 0.402 | 0.556 | 0.967 | **misplaced** |
| lux | 798 | 18,378 | 31,321 | 1.067 | 1.558 | 1.679 | +121 mm | 0.370 | 0.512 | 0.890 | placed |
| mako | 798 | 18,712 | 32,065 | 1.131 | 1.737 | 1.785 | +48 mm | 0.412 | 0.571 | 0.992 | placed |
| nyx | 768 | 21,332 | 35,158 | 0.961 | 1.566 | 1.559 | −7 mm | 0.371 | 0.514 | 0.894 | **misplaced** |
| orbit | 673 | 17,306 | 31,187 | 1.089 | 1.635 | 1.718 | +83 mm | 0.388 | 0.537 | 0.933 | placed |
| quill | 716 | 17,760 | 31,350 | 0.937 | 1.569 | 1.514 | −55 mm | 0.372 | 0.515 | 0.895 | **misplaced** |
| rook | 796 | 18,714 | 32,065 | 1.005 | 1.520 | 1.584 | +64 mm | 0.361 | 0.499 | 0.868 | placed |
| sol | 689 | 18,122 | 32,699 | 1.019 | 1.597 | 1.608 | +11 mm | 0.379 | 0.524 | 0.912 | **misplaced** |
| tusk | 618 | 16,761 | 30,226 | 1.135 | 1.675 | 1.791 | +116 mm | 0.397 | 0.550 | 0.956 | placed |
| umber | 802 | 18,377 | 31,321 | 0.984 | 1.600 | 1.596 | −4 mm | 0.379 | 0.525 | 0.913 | **misplaced** |
| volt | 693 | 17,706 | 31,898 | 1.072 | 1.592 | 1.686 | +94 mm | 0.378 | 0.523 | 0.909 | placed |
| wisp | 722 | 18,684 | 32,280 | 0.915 | 1.570 | 1.477 | −93 mm | 0.372 | 0.516 | 0.896 | **misplaced** |
| yara | 789 | 20,482 | 34,301 | 0.949 | 1.625 | 1.534 | −91 mm | 0.385 | 0.534 | 0.928 | **misplaced** |
| zeal | 802 | 20,655 | 37,570 | 1.023 | 1.552 | 1.610 | +58 mm | 0.368 | 0.510 | 0.886 | placed |

- Every rival's arm-to-leg ratio is the male kit's (0.576): the limbs were scaled together, not fitted to each body.
- **Ten rivals have the Head joint at, under, or barely over the Neck joint**: colt, echo, halo, kite, nyx, quill, sol,
  umber, wisp and yara. On kite it is 139 mm under. Clips key rotations, so these bodies still animate. What is wrong is
  anything placed from the Head joint (a headband before it is measured, a part on the head) and the point the neck and
  head bend around. **This is the first job of the new skinning**: refit the rest joints to each fitted body and recompute
  the inverse binds, as the female re-rig did, then re-run the measurement until the test's pinned list is empty.
  (`candidates/fel-hero-mpfb.glb`, an unshipped candidate, has the same fault.)
- On the "placed" rows the Hips and Head joints were fitted but the spread (+40 to +121 mm) says they were not fitted to one
  rule. Treat every rival's joints as unverified until refitted.
- No rival has a face shape, so no rival's face can move.

## 4. What code did in this pass, and what it cannot do

Done in code, each behind a switch that ships off (`docs/FEEL-PANEL.md`, "quality pass 9"):

- The Studio's tabs: one tool row, plain words, a reset per tab (`chars.builderTabs`).
- One drawn height where the Closet height and the hoops playing height met and multiplied (`chars.heightOneSource`).
- No unmeasured headband on a body whose Head joint is misplaced (`chars.rigSafeFit`).
- The measurement above as a test, so a new export is measured before it ships.

Needs Blender, and then the owner's eye:

| What | Why code cannot | Where it shows |
|---|---|---|
| Refit the rest joints on the ten rivals and the shipped female kit | joints and inverse binds live in the file | the neck and head bend; items placed on the head |
| Short arm: decide sculpt or re-bind (§2, note 2) | needs the mesh and the joints side by side | every reach, dribble and shot pose |
| Hands that can close: finger joints, or a few hand poses as shapes | 22 joints, one rigid hand | the ball in the hand, fists, grips |
| A twist joint, or corrective shapes, at the forearm, shoulder and hip | four weights, no helper joints | a raised arm, a turned wrist |
| Face shapes for eye shape, mouth and nose; any face shapes on rivals | there is no shape in the file to drive | the Studio's three sketch-only rows; rivals' faces |
| A new body mesh to the console-grade counts | the skin is one 26,756-triangle MakeHuman base | silhouettes, hands and faces up close |
| UVs and maps on the kit's own tops and shorts | the garments carry no UVs | the default outfit |
| The chain accessory fitted to the chest | it is still a fixed offset from a spine joint | rivals of a different build |
| The female re-rig bound in the T-pose, arms mirrored | a bind-pose choice | her arms in every clip |

## 5. A checklist for the re-sculpt and the new skinning (#63, #64)

Each line is something the measurement script or an existing test can confirm. None of them says the result looks right.

1. Keep the **22 joint names and their hierarchy** exactly (`FEL_BONES` in the script). Clips key rotations by name. Extra
   joints (fingers, twists) only as children that no existing clip names; run the whole clip set afterwards.
2. Bind in the **T-pose**: arms within 5° of level (`T_POSE_DEG`), left and right limbs equal to 1 mm (`SIDE_MATCH_M`).
3. The Head joint above the Neck joint by at least 2 % of the hips-to-neck length (`HEAD_ABOVE_NECK_MIN_SHARE`): in
   practice at the base of the skull, 3 cm or more above the neck joint.
4. Float skins (or `KHR_mesh_quantization`), a sibling `.json` manifest, four weights per vertex unless the loader is
   changed first (`scripts/avatar-pipeline-tests.ts` is the gate).
5. The origin on the floor between the feet, +Y up. Note the recorded trap: the game draws the forge bodies mirrored left
   to right against Blender, so printed text is painted mirrored. That is not root-caused.
6. Keep the seven face shape names. Add eye, mouth and nose shapes under the names in
   `docs/ART-BRIEF-CONSOLE-GRADE.md` §1.2, so the Studio's sketch-only rows start to move the body.
7. One standing height for the standard body, written in the manifest. Height in play is a **look only**: 96–104 % on the
   root, never on a joint (`lib/babylon/core/playFrame.ts`). Do not bake a tall or a short body into the joints.
8. Phone and LOD files from the same source by the existing pipeline (`scripts/avatar/`), not by hand.
9. Textured, or it does not ship: a body without its maps is a stand-in and must be called one.

## 6. #65 and anything else

The text of #65 is not in the repo, so nothing was built for it and nothing here guesses at it.

## 7. Owner decisions this brief is waiting on

1. The four reference games, and the item texts for #7–#12 and #63–#65, pasted into `docs/QUALITY-PLAN-ITEMS.md`.
2. The short arm (§2, note 2): confirm by eye in Blender, then sculpt or re-bind.
3. Fingers: real finger joints (a rig change every clip must survive) or a small set of hand shapes.
4. The female re-rig (`heroBody.femaleRig`), still open from the anatomy plan, now with its two measured faults.
5. Whether rivals get faces that move (face shapes on 24 bodies) or stay as they are.
