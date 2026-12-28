# cloth-bar: hand-off, 2026-12-28

**State: findings done, plan ready, no garment made yet.** Nothing in the game changed and no switch was added. On the branch are this page and two
small tools (`scripts/avatar/tailor/`). Rules: `docs/handoff/CLOUD-LANES.md` if the coordinator has put it here, `CLAUDE.md`, `docs/AGENT-OPERATING-RULES.md`.

**The owner's words, 2026-12-28:** "The clothes still look not up to par, let's fix that issue or find a solution." Earlier: "make the clothes appear to be
skin tight and not baggy"; "The models should be console grade". Read together: a close athletic cut of real cloth, not a painted-on swimsuit and not a sack.

**Your subject:** how a garment is cut, sewn, folded and shaded, for every lane. First proof before making more: hoops jersey and shorts, and a T-shirt, for a man
and a woman, on the finished bodies AND on the bodies players see today. Then the rest of the wardrobe in order of screen time, handed to lane outfits.

## 1. Findings

From the pictures the coordinator had, the files themselves (`scripts/avatar/tailor/measure.py`, rest pose) and the code. "Strays" is how far an open edge's points lie
off the edge's own smooth line: the saw teeth, in millimetres.

| Garment | Triangles | Its maps | Neck strays | Arm hole strays | Hem strays | Chest / waist / hem tape, over the body's |
|---|---|---|---|---|---|---|
| Hoops jersey today, man | 1,640 | none | 13.5 mm | 10.2 mm | 5.3 mm | 97 / 84 / 98 cm over 92 / 78 / 88 |
| Hoops jersey today, woman | 1,972 | none | 7.0 mm | 12.3 mm | 14.5 mm | 108 / 72 / 87 cm over 108 / 66 / 76 |
| T-shirt today (`top_lab`, `top_bonds`), man | **720** | none | 11.9 mm | 42 mm (the sleeve's inner end) | 12.6 mm | 106 / 88 / 101 cm over 92 / 74 / 88 |
| T-shirt today, woman | **720** | none | 13.0 mm | 38 mm (same) | 13.2 mm | not read / 76 / 85 cm over 108 / 66 / 76 |
| Court shorts today, man | 1,520 | none | waist 5.7 mm | | legs 7.8 mm | 91 / 94 cm over 88 / 91 (seat / thigh top) |
| Finished jersey, man (`hero-one.glb` on this branch, older than the final shape) | 7,844 | colour, folds, shine | 2.9 mm | 2.3 mm | 1.9 mm | 108 / 90 / 104 cm over 97 / 74 / 90 |
| Finished shorts, man (same) | 5,377 | same sheet | waist 3.9 mm | | legs 2.5 mm | 95 / 96 cm over 90 / 88 |

(Chest 1.22 m, waist 1.06 to 1.14 m, hem 0.94 m. A tape above 1.25 m also catches the arms, so it is left out.)

### What is wrong, why, and mend or remake

| Fault players see | Cause | Kind | Mend or remake |
|---|---|---|---|
| One flat shine, no knit, seam, hem or fold | Today's jersey, tee and shorts have **no map of any kind**: one colour on 720 to 1,970 triangles | texture | remake |
| Saw-tooth collars and arm holes | The edge follows triangles 27 to 60 mm long; it turns 20 to 41 degrees at every point, 113 at worst | mesh | remake |
| Collar with no thickness, cloth like paper | One layer; the edge is where the triangles stop. No rolled hem, no rib | mesh | remake |
| Puffed, faceted T-shirt shoulders | The tee is **three separate pieces, never sewn**: a body of 576 triangles that has NO arm hole (it is closed over the shoulder) and two sleeves of 72, each a tube whose open inner end, 12 points round 84 to 92 cm, is pushed into it. At load all three are moved out along their normals and flared at the edges (`garmentFixes.liftOffBody`, 13 mm; `bodyMask.EDGE_FLARE`), so the joint stands up as a ridge | mesh, run-time lift | remake, and no lift on what is remade |
| Swimsuit look: sucked in at the waist | The cloth is the body's surface pushed out. The man's jersey loses 13 cm from chest to waist and gains 14 back at the hem; the woman's loses 36 | cut | remake: a real side seam is nearly straight |
| Deep, crooked neckline | The neck is whatever triangles were left after a cut on a 29 mm grid; the weights pull each side with its own shoulder | mesh, weights | remake |
| Shorts of some players are lumpy sacks | Rivals wear their own shorts of 528 triangles (17 of 24 `shorts_baggy`, 5 cargo trousers, 2 jean shorts), pockets painted on, not the court short; their tops are the same 720-triangle three-piece tee under other names (13 tee, 9 jersey, 2 polo) | mesh | remake, and give rivals the same pattern |
| Chest number tiny | `jerseyDecals.ts` draws it 92 px high in a 256 px box of 20 cm: a digit about 5 cm high. A real chest number is about 10 cm, a back number 20 to 25 | print | mend in code (a tuned size: flag it) |
| Numbers smeared on some shirts | Rivals: painted into one small picture for the whole top (0.5 to 17 kB each). Kit jersey: some faces stretch their print area (`printSafe` explains it) | texture, chart | goes away with a flat pattern as the chart |
| Specks and torn shirts from a game camera | The depth offset (found by lane phone-cloth): `art.clothWhole`, 0 | depth | mended; never put the slope offset on a new garment |
| Weave close up looks like a crumpled towel | It tiles on UVs that are not in centimetres, so its thread is as wide as a finger | texture | remake: thread size from a metre chart, faded by distance |
| Shoes crumple | Seen in the pictures, not looked into. 892 triangles today; lane outfits has made good ones for the finished bodies | mesh, weights | last on the list |
| **Finished bodies:** "a smooth tube" | The panels ARE cut, laid flat and draped (`cloth.py`), but the lengths each thread keeps are read off the round 3D surface (`rest_from(D, …)`), so every panel has the body's own bulges sewn in and nothing is left over to fold. Chest to waist still loses 18 cm | cut | change the lengths, not the solver |
| **Finished:** folds fixed | One drape in one pose, one normal map; the fold does not know about the arm | shader | wrinkle blends |
| **Finished:** a ragged arm hole | The turned-in edge has turns of 150 to 160 degrees at a few points; weights there jump from arm to flank | mesh, weights | remake the edge as its own band |

**Not reachable in a browser on a phone, plainly:** cloth simulated live on ten players; layers that rub on each other; single threads or fuzz seen at arm's length;
folds that travel as a body moves (we blend between two or three baked states); a silhouette that flaps in the wind. Reachable: the right cut, thick clean edges, seams,
print, knit close up, folds that answer the arm, hip and waist, a hem that lags a little. At game distance the outline, the clean edges and the fold shading decide.

## 2. The plan: one tailor for all of them

Keep it in files of its own (`scripts/avatar/tailor/`). **Do not edit `garments.py`, `cloth.py`, `body.py` or `weights.py`** in `hero-one`: any edit makes both finished bodies
drape again, 8 to 15 minutes each. Import from them. The old path stands until the tailor replaces it.

**One pattern, every body.** The kit bodies of today, the finished pair and the 24 rivals all have 14,517 vertices, 26,756 triangles and 22 joints. The vertices are in the same order with the same chart (checked: both kit bodies, the finished pair, four rivals); up to 20 triangles are split along their other diagonal, so go by vertex and chart, not by triangle number. So a cut described on
the kit man's vertices is at the same place on everybody (that is how `garments.Dress` already works), and a garment made for one body can be carried to another by triangle,
place in it and height off it. That is how the rivals get theirs without 24 drapes. (Not tried yet.)

1. **Cut.** Start from the taut surface as `garments.surface` does, cut on smooth curves, lay flat (`lscm`). Then **redraft the flat piece**: side seam nearly straight, hem level,
   and take each thread's length from the FLAT piece, not from the 3D surface. Only then does cloth have to fold where a body is round. Ease to try first (`assumption:`, by eye
   later): jersey chest 7 %, waist 13 %, hem over the shorts 7 %; tee chest 6 %, sleeve 10 %; shorts seat 7 %, leg opening 18 %. Knit gives: up to about 8 % stretch.
2. **Edges as their own pieces.** Rib collar 18 mm, arm binding 12 mm, each a rolled tube 2.5 to 3 mm thick, cut 7 % short so it draws in; hems turned 20 mm with two rows of stitching.
   Every edge is a ring of its own, never the end of a triangle grid.
3. **Drape** in a standing pose with the arms down, then move the body slowly, cloth following, into arms up, deep crouch, sprint (left and right) and twist. The committed
   solver (`cloth.drape`) uses a fixed distance grid that takes seconds to make: for a moving body ask the nearest points of the skinned body once a frame instead. 11 mm cloth first, then 5.5.
4. **Weights learned from the drapes.** Per vertex, the four joints and shares that best put it where the simulation did in all poses, evened out with its neighbours. That is what holds
   under the arm and at the crotch, lets the shirt ride up when the arms go up, and keeps the flank off the arm.
5. **Maps.** The flat pattern is the chart, so fine and coarse cloth share it and baking is a raster (`hlib.raster`), no ray needed but for shade. For each pose compare the fine cloth's
   normal with the coarse mesh POSED BY THE GAME'S OWN SKINNING: that gives the picture that is right in the game. Shade, roughness and trim share in one map.
6. **Wrinkle blends.** One extra RGBA picture holds two folds states (two normals, two channels each): arms up and crouch for a top; crouch and stride for shorts. A small material plugin
   blends them by shoulder, hip and waist angle, left and right apart by the chart's middle line (no new vertex attribute, so the phone's body merge is not split).
7. **Knit** in the shader from the chart's metres (loops about 0.8 mm, eyelets about 3 mm), gone when a thread is under a pixel. No picture. Off on phones in play, on in the Closet.
8. **Sway:** `clothSway.ts` exists (`art.clothSway`, 0). Computers and strong phones.

**How it reaches the game.**
- Today's bodies: `kitGarmentSet.ts` swaps a garment by item name at load, from a small file in the body's own space (`graft.ts` writes it). Give it `*.tailored.glb` for `top_basketball`,
  `top_lab`, `top_bonds`, `shorts_court`, `shorts_glitch`; `applySetFabric` shows how a set's own maps go on. For a tailored garment switch OFF the lift, the flare, the waistband fit, the inseam
  shade and the made-up UVs. Second UV map: the print (chest left half, back right half: `jerseyDecals.ts`), read straight from the pattern.
- Finished bodies: same part and material names (`Kit_tops_*`, `Kit_shorts_*`, `jersey.*`, `shorts.*`), three painted colours and `extras.felDress` (`docs/HERO-CLOSET.md` 4 and 5). A phone wears ONE mesh and
  ONE sheet with the shoes on it, so there the clothes must go through cast-one's bake (`cloth_maps.Atlas`), not beside it.
- One switch at 0, for example `art.clothTailored`, in `lib/feel-panel/knobs.ts` ABOVE the quality-phase rows of its group.

**Limits:** computer jersey 8,000 triangles, shorts 6,000; phone kit 16,500 triangles, 3 draws, 4.5 MB for everything worn; aim for one draw and one sheet a kit, and well below on phones, since today's kit is
about 3,200 triangles. Rows of `lib/babylon/config/mobileBudget.json` never raised; phone frame time never worse than today.

**Proof to hand in:** today beside new, front, side, back, close on collar and arm hole, a crouch, a jump with the arms up, a sprint, in phone and computer game light, him and her, both kinds of body; the table
of section 1 again for the new ones; frame time and memory. **Clothed pictures only.**

**Order after the proof** (most seen first; `assumption:` read from the mode tables, not measured): tee everywhere, court shorts, hoops jersey on rivals, tank, sport shorts, joggers, hoodie, football top, shoes of today's bodies.

## 3. The bodies to drape on, on a fresh machine

The final shapes of the finished pair are NOT in git and must never be: no `body.npz`, no `.pkl`, no picture of a bare body. They are made again in seconds. **Checked here on 2026-12-28:** both came out
byte for byte the same with the third step below. **No input exists only on the old machine.**

1. Sources: `git fetch origin lane/cast-face-arms-2 && git merge origin/lane/cast-face-arms-2` (at `151755b2a23f7e39ebbc1db157cc550052cee0ec`; merge finish-release first. If the branch has moved on, the sha256 below no longer hold: ask the coordinator which shape is final).
   This branch alone still has the OLD shapes. To keep it apart: a second worktree of that branch, and `--app <it>/FEL-full-app` below.
2. Blender and the free packs, once: `npx tsx scripts/avatar/hero-one/make.mts --setup` (needs Python 3.13 exactly; about 1.4 GB in `~/.fel-character`; it checks each pack's sha256 and unpacks only what is used).
   It gives `BLENDER_PY=~/.fel-character/py/bin/python` and `DATA=~/.fel-character/cc0`.

   | Pack (all CC0; licences in `public/models/players/hero-one/CREDITS.md`) | From | sha256 of the zip |
   |---|---|---|
   | `mpfb` 2.0.18, 44 MB: `data/targets`, `data/3dobjs` | `extensions.blender.org/download/sha256:<sha>/add-on-mpfb-v2.0.18.zip` | `c075b3e9b94b8e5556a5f03f4653602d02ea306de08126e8f55ed6dee28a2dad` |
   | `system` (makehuman_system_assets), 268 MB: `eyebrows`, `skins/young_african_female` | `files.makehumancommunity.org/asset_packs/makehuman_system_assets/makehuman_system_assets_cc0.zip` | `b542127a8e25547c7c29c19f2d1d2adb9a664c80396ecd694095dbc8028a0107` |
   | `skins02`, 73 MB: `skins/mindfront_skin_male_african_middleage` | `files.makehumancommunity.org/asset_packs/skins02/skins02_cc0.zip` | `1613f1ef3afca53094511d26620ed7cf1d2dedc29ed3d384d60bdebe250698ae` |

   Hosts the network must allow: `extensions.blender.org`, `files.makehumancommunity.org`, PyPI. All answered from here. The bodies alone need only `mpfb`.
   The old Blender environment, whole: Python 3.13.18; bpy 5.2.6, numpy 2.5.5, scipy 1.18.1, numba 0.68.1, llvmlite 0.50.0, pillow 13.0.0 (these are pinned by the setup but for llvmlite), and
   attrs 26.1.0, cattrs 26.2.1, certifi 2026.11.20, charset-normalizer 3.5.3, Cython 3.3.2, idna 3.22, requests 2.34.2, typing_extensions 4.16.0, urllib3 2.8.1, zstandard 0.26.0.
3. The two bodies (six seconds each), into a folder outside the repo:

   ```
   for who in hero_one cast_one; do "$BLENDER_PY" -P scripts/avatar/tailor/body_only.py --who $who --data "$DATA" --out ~/fel-bodies; done
   ```
   | | file | sha256 |
   |---|---|---|
   | him | `hero_one.body.npz` | `ce9d003d836fac218a762ea961d658cf06686e6b0a0def2747e3069db66256a9` |
   | her | `cast_one.body.npz` | `35c037a15cf893c41be38431f4ebf222a281477b8f5ffc303b58de7fe098c238` |

   It prints whether it is the final body, and the sums to compare if another processor rounds the last digit differently (him: height 1.718548, sum of p 16865.85499853068; her: 1.706777, 16755.303214401836).
4. A whole finished character, only when you need one (a quarter of an hour each, up to 11 GB of memory; it overwrites `public/models/players/<name>/` and the rows of `bodyLods.json`, which belong to cast-one: do not commit them):

   ```
   BLENDER_PY=... scripts/avatar/hero-one/cast.sh hero_one hero-one "$DATA" ~/fel-cast
   BLENDER_PY=... scripts/avatar/hero-one/cast.sh cast_one cast-one "$DATA" ~/fel-cast
   ```
   It leaves `~/fel-cast/<id>/body.npz` (the same bytes as step 3) and `body-<hash>.pkl` (that body before the finger step, with skeleton, seams, chart and face shapes). For draping, take the same from memory:
   `b = build_body(...)`, `soft_shoulders`, `fuller`, as `body_only.py` does: `garments.Dress(b)` wants that `b`.

**The bodies players see today** are in git: `public/models/candidates/fel-kit-{male,female}.glb`, part `Body` (`hlib.Glb(path).prim('Body')` gives metres, weights and joints). Same vertices in the same order.

## 4. What is on this branch

| File | What |
|---|---|
| `scripts/avatar/tailor/body_only.py` | the bare body to drape on, checked against the final sha256; refuses to write inside the repo |
| `scripts/avatar/tailor/measure.py` | the numbers of section 1 for any garment in any file: `"$BLENDER_PY" -P scripts/avatar/tailor/measure.py <body.glb> <garment.glb>=<node> ...` e.g. `public/models/kits/sets/fel-kit-male.jerseys.glb=Kit_tops_top_basketball` |

No game file, no public file, no knob, no test was touched. Port 4007 was this lane's.

## 5. Decisions given by the coordinator

- cast-one's body shapes are final at 151755b2a: drape on these. Keep the tailor in files of its own; let the old path stand until yours replaces it.
- Everything behind one switch at 0. The coordinator shows the proof to the owner. Hand in after the findings with the plan (this page), then with the proof, then the wardrobe.
- Lanes: **cast-one** owns the finished bodies and their files; **outfits** dresses each sport and will use these garments (it has made the Evolution Low-Tops, `lowtops.py`); **art-on** has the weave at 0; **phone-cloth** made
  `art.clothWhole`. No real brand, team or logo, no bought asset, no new dependency.

## 6. Traps

- A garment's space in the kit files is NOT metres (a unit is about 0.17 to 0.25 m; the scale sits in the inverse binds). `hlib.Glb.prim` and `graft.ts` handle it.
- The game draws every body mirrored left to right: lettering is painted reversed.
- `bodyMerge.ts` (phones) joins parts only when their vertex attributes match: a new attribute on a garment splits it off and costs a mesh. Read `groupKeyOf` before adding one.
- A material plugin on a material that is cloned must be registered (`RegisterClass`), or 1v1 does not load.
- Any test that reads a file's source will notice edits to modes: `grep -rl "<FileName>" lib tests scripts` first.
- `measure.py`'s tape reads the outline within 12 mm of a height, |x| under 23 cm: arms get in above 1.25 m, and a coarse mesh with no point near a height gives nonsense (two readings, left out above).
- `docs/OUTFITS.md` section 9 has a second garment pipeline (Blender, `tailor.py`), a loader for whole outfits on the body's skeleton (`creator/clothes/tailored.ts`) and a "bulk map" that lets a garment follow a player's build. Take the ideas; do not make a third loader.

## 7. Open

- Not checked by me: the running game (no picture taken, all pictures were the coordinator's), rivals' garments beyond their triangle counts, shoes, hoodie, tank and joggers, frame time.
- Not tried: anything in section 2. The ease numbers are guesses to start from.
- For the owner, later, with the proof beside it: how close the cut should be (a slightly closer and a slightly easier jersey side by side), and how big the numbers are.
