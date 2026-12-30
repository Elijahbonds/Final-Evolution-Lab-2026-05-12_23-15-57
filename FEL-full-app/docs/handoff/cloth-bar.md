# cloth-bar: notes

## 2026-12-30, eleventh entry: the Coast's townsfolk on a phone wear a sewn shirt (`art.clothFar`, OFF)

**What was wrong.** On a phone the four people who give quests on the Coast stand on their `.lod2` bodies for good, and those carry the old crumpled shirt, thinned.

**At 1** they wear the tailor's own shirt, thinned to the same price (`scripts/avatar/tailor/far.py`): `public/models/kits/sets/far/<id>.far.glb`, fetched only for those four files, only in `coast_zone`, only with `art.clothTailored` on. Every
other far body, and every other mode (Karate Endless uses such bodies too), is as it was. At 0 nothing is fetched. No body file changed. Read when the town loads.

| | triangles, old → new | bytes, old → new |
|---|---|---|
| Quill | 179 → 137 | 7,261 → 7,220 |
| Tusk | 180 → 177 | 8,552 → 8,140 |
| Yara | 180 → 178 | 13,183 → 12,660 |
| Lux | 180 → 177 | 10,436 → 9,748 |

"Old" is the shirt's share of the body file: points, triangles and picture. The new files have a few more points (Tusk 160 for 138), since the picture has seams.
**Two honest costs:** the old shirt still arrives inside the body file, so a phone fetches 37,768 bytes more in all, in four small files; only a new body file could save that. And it is four more requests, once.

**The Coast's phone row, 0 against 1, in the running town:** meshes 289 and 289, materials 186 and 186, textures 132 and 132, triangles 249,720 and 247,430, points 193,184 and 193,224, picture memory by our own count (every picture as if unpacked)
120.3 and 115.4 MB. Draws in the same four views do not rise. Not measured on a real phone.

**Seen** at talking distance on a phone, front and back, him and her, today beside new: `cloth-bar-film/4-coast-townsfolk-phone.jpg` (it replaced the older phone sheet). Left over: Yara has a speck of white shorts, two or three pixels, at the side;
small prints are soft at this size; the shorts are still the old ones.
**A trap, for the next one:** the tailor keeps every rival at one height. The first try went back through the rival's own taller skeleton, and the shirts came out a tenth too small, inside the body, with every count still right. A test holds the size now.
**Tuned:** the shirt stands 5 mm off the skin (12 at most) and 9 mm off the shorts (30 at most, 23 used). **Tests:** `clothFar.test.ts`.

## 2026-12-29, tenth entry: a new account wears the uniform of the mode (`closet.starterNoPick`, OFF, the owner is being asked)

**What was wrong.** The first read of a new account's closet writes the starter set into it (Lab tee, Court Shorts, Flight trainers). "A Closet pick always wins" then took it for a pick, so a signed-in player who never dressed wore no uniform
anywhere: guests and rivals did.

**What it does at 1** (`core/starterPick.ts`, called where a body is dressed): a slot that still holds its starter item counts as empty in a mode with a uniform of its own (a row in `sportKitDefaults.ts`). Slot by slot; anything else wins as before.
- **Colours:** one the player picked tints the uniform. One nobody picked is the uniform's own: the starter tee is violet, and without this the jersey and the gi were violet too.
- **Karate VS** (where the gi is on): white, and barefoot, for the starter shoes are not a pick there either. Shoes the player chose stay on.
- **Never** in the Dunk Contest, Dunk Duel, Karate Endless or the Physics Arena; nothing changes in the city, the Coast, the story, or the Closet's own mirror. Nothing is stored or sent.

**Can a starter tee chosen on purpose be told apart? No.** The Closet saves every slot at each save, touched or not (`closet-view.tsx` fills the empty ones in), so a player who chose the tee has the same row as one who only changed their hair. Both
get the uniform. What can be told is an account that never saved anything (no `creatorSlots` in its `face`). A real answer needs the Closet to note which slots were touched from now on, a new field in the saved look: not built, since this was to be
read time only. Until then such a player can still have a T-shirt: any other top, bought or earned, wins.

**To know before it goes on:** the shoes change too (the hoops modes' uniform has the high shoe), and the modes whose "uniform" is only another plain tee (tennis, volleyball, soccer, golf, sprint, dance) go from violet to cyan with dark shorts.

**Seen** in the joined version's page (a scratch copy, a real new account's answers, phone), today beside new, him and her: `cloth-bar-film/1-new-account-uniform.jpg`. 1v1, 3v3, football, soccer and Karate VS show the uniform; the Dunk Contest was
run as well and wears the same with the switch at 0 and 1. The finished body (`art.heroOne`, 0) dresses by its own rules and is not touched.
**Tests:** `starterPick.test.ts`, at 0 and at 1.

## 2026-12-29, ninth entry: the shirt that tore at the shoulder. It was every T-shirt, in every sport but hoops

The clothes check found the sewn baseball shirt torn open at the back shoulder in the derby. The plain sewn T-shirt tore the same way, in the same place: **putting the tee back as the default does not mend the derby for a woman's body,
who wears the sewn tee there.** The two are one drape. Three causes:

1. **Sewn for hoops alone.** All 112 poses the tailor fitted to were basketball. Now 72 poses of the other sports follow them (`poses.json`: bat, club, serve, punch, dive, skate, flight).
2. **Measured with the arm hanging.** There a point of the arm pit is as near the ribs as the arm, and it went with the wrong one. The shoulder, the arm pit and the sleeve are now set with the arms OUT (`mesh.py yoke`).
3. **In the game:** the skin under the clothes is cut in whatever pose the player holds at that moment. In the derby that is the stance, and the arm pit stayed drawn: skin in the hole for the whole match. A shirt made with the arms out
   says so in its file and has its skin cut there (`core/armsOut.ts`, `bodyMask.ts`).

Remade: the T-shirt, the football and baseball shirts, the rivals' T-shirts and polos, the gi jacket (its wide sleeve is left as cut) and its six rivals. **The jersey and shorts are byte for byte as they were** (`keep.py`), so
the dunk contests' own clothes do not move; a rival who wears a T-shirt there wears the mended one. Karate Endless takes none of these files.
Film: `cloth-bar-film/2-tshirt-today-bodies.jpg` (this sheet replaced the older one).

**Each piece, in every clip of every mode that wears it** (`probes/cloth-bar/wear.mts`: the clothes check's own rule, over 2 % and 8 points, five moments a clip, LIVE = the standing moment that check photographs):

| Piece | Computer, him / her | Phone, him / her |
|---|---|---|
| Baseball shirt (baseball, derby) | clean / clean | clean in the derby; baseball 2.6 % at most, unseen (below) / clean. Folded by the stance, see below |
| T-shirt (21 more modes and places, city to karate) | clean / clean | 2 to 3 % in side-steps, unseen; a real gap on him at the back of the sleeve in the heavy punch and a patch in the golf finish / clean but for one moment of a spin |
| Football shirt | clean / clean | clean / clean |
| Jersey (1v1, 3v3, three-point, carnival) | 3 to 8 single moments of 841 to 1,406, 2 to 5 % (@@J@@) | clean / 2 to 4 moments of a skip gather and of two karate moves carnival loads, as before |
| Shorts | clean / clean | thigh through in a kick, 3.7 %, in the plane mode only, where nobody kicks / clean |
| Gi, switched off (karate match; offline check) | 2 of 58 moves, lying down / clean | 2 of 58, tucked or lying / 2 of 58, the same |

Not measured: brainbrawl and who_scene_it on a computer (the probe finds no player there; on a phone both are as the T-shirt row). Not touched and not looked at: Karate Endless, Dunk Contest, Dunk Duel, Physics Arena.
Before the repair the same run on a phone found the T-shirt torn in 19 of 24 modes, up to 10.8 % (the city's flight).

**The clothes check itself** (run.sh of `lane/join-17` at `656dbf32`, this lane's files and `bodyMask.ts` put in, the baseball shirt switched on there, standing): 54 of 54 runs pass for the player, 0 or 1 point through: derby, baseball, golf, football,
tennis, Karate VS (T-shirt), city, free run, 1v1, him and her, phone and computer. One neighbour does not: the T-shirt rival who stands in baseball, 8 to 9 points, 2.4 to 2.6 %. Not mended.

**Baseball and the derby: please keep the sewn clothes out until the stance is mended** (below). The shirt is whole; the shoulder inside it is not.

**What the check cannot see.** It counts skin. Where the skin is not drawn, a hole shows the inside of the cloth and passes. `scripts/avatar/tailor/holds.py` counts what is seen of a garment from its wrong side. The T-shirt on her, 175 poses of
the other sports, a computer's: 132 torn before, 2 after. The gi on her: 43 of 58 karate moves before, none after. Please keep looking at the pictures as well.

**Not mended, and not the shirt's:**
- **The batting stance puts the lead upper arm through the chest** (it points 0.82 inward, 0.57 down and only 0.05 forward; turned 150 degrees from rest), so the body's own shoulder folds in, whatever is worn. On her a crumpled fold is
  still seen there, on him a pinch. The cause is one line, `anim/authored/baseball.ts` `BACK_POLES.Left = [0.2, -0.6, -0.8]`: the elbow is told to point backward. With `[-0.5, -0.8, 0.6]` in a scratch copy both stood like batters and the shirt was whole.
  Not changed here: it is the animation lane's, and a signed-off feel. The swing (`swingPoles`) wants the same look.
- **His phone T-shirt** goes over the rule by a hair in side-steps and one celebration (2 to 3 %, 8 to 10 points): the sleeve's seam under the arm, pressed between arm and ribs, where nobody sees it. It was there before at 7 points. Standing it
  passes, at up to 1.9 %, so a check may trip on it. Less room under the arm, a second clearance and a narrower cuff band were tried and change nothing.

**Tuned numbers, by eye:** `yoke` soft .3 (the drape's share), gap 7 mm, room 13 mm under the arm; for the gi soft 1, no room, ending at .24 to .34 m along the arm. `arms.py` ROOM for the T-shirt .032 to .009: the web a raised arm used to
draw in (`art.clothArms`, still 0) is mostly gone, and at .032 it moved nothing.

**The two questions about `lane/join-17` (read at `0dcc4207`, so with `63a99bfa`; measured in a scratch copy, not merged: that waits for the owner's word here).** Five moments of every clip, phone, him and her, this lane's new shirts in both columns:

| | join-17's rules alone | with this lane's arms-out cut on top |
|---|---|---|
| Gi (Karate VS, switched on in the copy) | her: 7 of 63 moves torn, 8.4 % in the high kick; him clean, at 2.3 % | both clean, 0.8 % at most |
| Football shirt | both clean, 1.2 % | both clean, 1.2 % |
| T-shirt in Big Air | him: 2 of 44 clips, 3.5 %; standing 1.3 % | him: 1 moment of a fall (`skate_bail`), 3.5 %; standing 0. Her clean |

- **The sleeve rule** (a forearm is covered by a sleeve alone, no arm by shorts) is right for both. The gi's sleeve hangs wholly on the arm's bones, so it covers the forearm; no arm is missing in the high kick or the block, front and back.
- **The 2 cm** is enough for the football shirt and not for the gi on her: its cloth stands further off, and an arm across the chest is no pose to measure it in. A bigger number is not the cure. With the arms out it is not asked at all: the gi, the
  T-shirt, the football and the baseball shirt no longer go through that rule. It still serves the jersey and may stay.
- **So keep both.** One place clashes in `skinnedWorld` (below); `armsOutHide` needs none of the new rules, because with the arms out no cuff lies on the ribs and no hand beside the shorts.
- **The strip on her sleeve, running in the Dunk Contest, seen from behind: not reproduced.** Looked at by eye on a phone in that contest (no contest file touched), her in the sewn T-shirt, `run` at .1, .35, .6 and .85 and `bball_mc_dribble_run` at .5:
  whole in all five with this lane's shirt and the arms-out cut, but whole in the old shirt as well, so this does not prove it mended. The frozen poses are dressed standing; the strip may need the moment she was dressed in. Please look at yours
  again once this lane is in, and send the clip and moment if it is still there.
- **Big Air** was the derby's shoulder. The same mend cures the arm across the body; the one moment of the fall is left.

**The switches are turned on in `lane/join-17`, by the coordinator, not here:** in this lane every one stays 0, nothing was merged and no existing test edited. Ready for it:

- `art.clothArms` can show in 1v1 alone (`clothArmsOn`, `clothArmsMode.test.ts`).
- `art.clothMove` never reaches the Dunk Contest, Dunk Duel, Karate Endless or the Physics Arena, whatever the switch says (`clothMoveOn`: the shared list of `lookPolicy.ts` and the two dunk modes; `clothMoveModes.test.ts`).
- Tests that hold the three at 0, for you to turn: `clothArms.test.ts`, `clothMove.test.ts`, `clothGi.test.ts`, and the "ships off" case of the two new ones.
- Seen with the switches on for the page only, phone and computer, him and her: `cloth-bar-film/5-karate-gi.jpg` (it replaced the older gi sheet). The gi is whole through a live match. The hems trail at a run's full lag (the clothes are held there
  for the picture). **The raised sleeve is only a touch now**: the mended shoulder did most of its work. It is clean; it may not be worth its file (40 kB on a phone).
- **Not measured: the speed on a phone** with them on. The 5 % you asked for is still to be checked where they are switched on.
- **His basketball jersey on a computer, in a finger roll:** two small slivers of skin at the top of the chest, with the switch off and on alike. The jersey is byte for byte the old one, so this was there before. Not mended.

**For the join:**
- **The baseball shirt's switch:** I did not add one here. This branch's `sportKitDefaults.test.ts` asks for the sewn shirt as the default and I may not edit an existing test. `SEWN_BASEBALL = false` of `lane/join-17` already is that switch, and
  I touched none of its lines. It can be true again when the stance is mended.
- `bodyMask.ts` will conflict in `skinnedWorld`: keep join-17's `skinFloats` lines and this lane's third argument (`at?.M ?? …`, `at?.W ?? …`). I ran the clothes check on exactly that mix in the derby.
- The binary sets under `models/kits/sets/` and `poses.json`: take this lane's whole.
- `make.py` writes jersey, T-shirt and shorts together, and would fit the first and last to the new poses too (half a millimetre on average, 1 to 2 cm at a waistband). To change one cloth alone, run `keep.py` after it (`docs/TAILOR.md`).
- No switch covers this: it repairs clothes that are on (`art.clothTailored`). At 0 none of it is loaded.

## 2026-12-29, eighth entry: a T-shirt too small in the city (REPAIRED, and it must reach the release), and the violet on the hair

**1. My fault, switched on in `lane/finish-release` at `a049c921`, not on `main`.** In every mode whose default top is `top_bonds` (the city, tennis, tiebreak, volleyball, sprint, soccer, penalty, golf, gymnastics, dance, and any mode without a
row of its own) the sewn T-shirt came out a quarter too small on him and a third on her: skin tore through at the shoulders and the waist. The body file stores `top_bonds` at another scale than `top_lab`, which the shirt was measured for,
and the shirt was put on both as it was. I had filmed only modes that wear `top_lab` or the jersey.
Now its points are taken through the one bind into the other when it is put on (`kitGarmentSet.rebind`). `clothRebind.test.ts` reads both body files and holds the two items to half a millimetre of each other, at every tier.
Seen in the city, him and her, front, side and back, beside the old clothes: `cloth-bar-film/2-tshirt-today-bodies.jpg`. **Please take this lane into the release (the repair, and the bone-lookup follow-up after it) before `art.clothTailored` ships, or ship with that switch at 0.**

**2. The dark violet patches on the hair: already gone in the release, nothing to repair.** My gi sheet was shot before the merge. With every switch at 0:

| | Before `18261f25` | The release (`a049c921`, merged here) |
|---|---|---|
| Karate match, phone and computer; the city, phone | Violet over the hair, the hair missing at the nape, red eyes, ragged sleeve ends | A line round the silhouette only |
| 1v1 | Never had it: no line is drawn on heads there (`art.inkHeadOff`) | The same |

The cause: after the body, the outline is drawn again into the depth alone, 15 mm in front of the skin. Close-lying hair is drawn later, lost to it, and left only its own violet hull. The facing rule of lane homes-cities (`18261f25`, 2026-12-29) ended
that. All seven hair shapes of the cast looked at from three sides in the karate match on a phone (braids, cap, buzz, afro, bun, ponytail and the kit's own): clean. (the sheet `4-phone.jpg` made room for the townsfolk; it is in the history). No look file was touched.
**Since when:** not traced to its first commit. A locked mode is handed the old line on purpose, so Karate Endless still has the patches, "exactly as it is".

**A correction:** the pale band on a rival's neck I reported in the sixth entry is my film rig (it puts one body's pose on another), not the body. The red eyes were real, and are mended by the same rule.

## 2026-12-29, seventh entry: the pale patch in the gi's sleeve, still OFF

The coordinator saw a grey-white patch where the elbow folds. It was not the inside of the cloth: it stayed with the inside faces hidden. It is the outside, stretched under the folded arm, where the normals stored in the
file end up pointing away from the camera. The game's edge light, and the cloth's sheen a little, read that as an edge and painted it white. On the white gi nobody could see it.

`clothInside.ts` turns such a normal back toward the camera and draws the cloth there at 0.74 of its colour (assumption: by eye). That covers a true inside as well. It sits on the materials of a gi and nothing else, phone and
computer, and needs no picture and no extra draw. Seen on red, white and a near-black blue, frozen on one pose with it off and on, and again in the match on both devices: `cloth-bar-film/5-karate-gi.jpg`, old above, new below. On the
near-black a faint sheen is left when looked at along the cloth.

`art.clothGi` stays 0. A test holds that only the karate match wears a gi: not Karate Endless, the Dunk Contest, the Dunk Duel or the Physics Arena.

**Tests:** 39,089 unit tests, all 240 suites that run here, types clean. New: `clothInside.test.ts`; no existing test edited.

**Merged after the owner's yes (2026-12-29, 6:42 Pacific):** `lane/finish-release` at `a049c921`. Its list of locked modes (`lookPolicy.LOCKED_MODES`) now guards every garment here: Karate Endless and the Physics Arena keep
what they had, whatever a switch says. What one mode alone wears (football, baseball, the gi) is added after that question, in `withModeSets` (`clothModeSets.test.ts`). The knit is off on both sides; here `art.clothKnit` can turn it on.
A pale glow of the same kind shows on a sewn T-shirt with the arms up; those are switched on, so I left their look alone.

## 2026-12-29: nothing left to build here without the owner

Every phase of the brief is built. The questions, word for word, each with what I would do:

1. **"Should the karate match be fought in the gi (`art.clothGi`)?"** I would switch it on: it costs nothing on the phone rig.
2. **"Should computers show the knit and the live folds (`art.clothKnit`)?"** I would, after one look on a real graphics card.
3. **"Should hems and sleeves trail the body (`art.clothMove`), and is this much right?"** How far the cloth moves was kept for the owner earlier.
4. **"Should raised sleeves be drawn in (`art.clothArms`)?"** In 1v1 yes; in 3v3 only after its phone row is measured again (five more active meshes).
5. **"In the karate match, should the gi win over clothes a player picked in the Closet?"** Built the way the standing rule says: the Closet wins.
6. **"With the gi off, should the karate rival come from the six of the karate cast, as the list was written, or from all 24, as it has been?"** Left as it was.

Needs a person: a real phone.

## 2026-12-29, sixth entry: the gi finished, still OFF

All four switches of the fifth entry are still 0. This closes most of its "not right yet" list.

| What | Now |
|---|---|
| The rival's red was dark | It was not the light: each rival's own team colours were painted over the red (one brown, one navy, one near black). Cloth dyed in the piece now keeps its colour (`keepDye`, called by `fits.wearFit`) |
| Shoes under a gi | Barefoot, both fighters, and the feet stand on the mat (`standsOn`). Shoes the player picked in the Closet stay on |
| Only one rival looked at | All six of the cast filmed in the match on a phone |
| Her jacket opened as low as his, over bare skin | Re-cut: hers closes just under the collarbones (`V_LOW` in `pattern.py`), on the kit body and on the women of the cast |
| The raised sleeve on computers | The furthest cloth hangs 5 to 6 cm off the arm where it hung 7 to 11 (it was 6 to 9 in the fifth entry) |
| `art.clothKnit` on the woman and on a T-shirt | Filmed on a computer: standing, close, crouched, one arm up |

Files outside this lane's own that got a line each: `fits.ts`, `kit.ts`, `CharacterLibrary.ts`. With `art.clothGi` at 0 none of those lines does anything. New test: `clothBarefoot.test.ts`; no existing test was edited. 39,085 unit tests, all 240 suites that run here (11 more need a database), types clean.

**Seen close up in the karate match, with the gi and without it, so not these clothes:** the woman's eyes are red, and the braided rival of the cast has a pale band round the neck. For whoever has the bodies. (The thick outline in the close pictures is the camera of the film rig: the line is drawn for the match's own distance.)

**The owner's to decide:** which of the four go on. **Still open:** a real phone. A player with Closet clothes keeps them in the match. A far opponent on a phone keeps the old sleeve. The outline and the shadow draw a swaying hem at rest.

## 2026-12-29, fifth entry: sway, raised sleeves, the karate gi, all switched OFF

**DONE, on `lane/cloth-bar` only.** Four new switches, every one 0. With them at 0 the game looks as it did. Pictures: `cloth-bar-film/3-raised-sleeves-sway-and-knit.jpg`, `5-karate-gi.jpg` (they replace the two sheets of the finished bodies).

| Switch | At 1 | Seen in the running game |
|---|---|---|
| `art.clothGi` | The one-on-one karate match: both fighters in a wrap jacket with stitched lapels, loose trousers and a tied belt. White on the player unless they picked a colour, red on the rival | Him and her, phone and computer, in play |
| `art.clothMove` | A shirt's hem and the shorts trail the hips, each sleeve trails its own arm. Outward only | Close up at rest and held at the largest lag; twelve seconds of 1v1 |
| `art.clothArms` | The web of cloth between a raised arm and the flank is drawn in | Him and her, arms up, one arm up, a jumper, on a phone |
| `art.clothKnit` | Computers: the mesh of a jersey and the rib of a T-shirt at true size, and folds that answer a crouch and raised arms | Jersey: standing, close, crouched |

**Two faults found on the way**

1. **The knit and the live folds never worked.** They were built with `art.clothTailored` and on with it, but Babylon calls a plugin's per-draw bind only if it asks for it, and mine did not: the shader ran with every number at 0, and
divided by one of them. This machine shrugs that off; a real graphics card may draw black. **`lane/closet-clothes` has the same code** (it merged `952c3d80`); `main` and `lane/finish-release` do not have it. Now the shader does
not run with the switch at 0, and works at 1. That is a change to something the owner had approved from pictures without it, hence the switch.
2. **`art.clothSway` never moved anything**, for the same reason. It does now, if somebody turns it on (still 0, not filmed). A new test holds every such plugin to it (`pluginHardBind.test.ts`).

**Cost on the phone rig** (upright, worst frame of 4 s, off against on)

| | our work, typical / slow frame | draws | active meshes | pictures |
|---|---|---|---|---|
| 1v1, sleeves and sway | 10.5 / 15.8 → 9.9 / 14.3 ms | 88 → 89 | 47 → 48 | 135 → 135 MB |
| 3v3, sleeves and sway | 15.1 / 22.4 → 16.0 / 25.9 ms | 178 → 179 | 71 → 76 | 168 → 168 MB |
| Karate match, the gi | 7.4 / 10.3 → 7.1 / 9.8 ms | 92 → 92 | 47 → 46 | 114 → 113 MB |

One run each, so a millisecond is noise. In 3v3 a shirt that changes shape can no longer share a mesh with the hair and shoes: look at that row's limit before switching `art.clothArms` on there.

**Numbers I chose** (assumption: all by eye): sway 17 cm of a shirt and 14 cm of shorts, at most 4 cm at the hem and 2.8 cm at a sleeve; sleeves drawn in from 35 to 115 degrees of arm (a jersey 70 to 150); the gi's red `#b3243a`.

**Tests:** 39,081 unit tests, all 240 suites that run here (11 more need a database), types clean. No existing test file was edited; new: `clothArms`, `clothMove`, `clothGi`, `pluginHardBind`.

**For other lanes**

- The karate cast in `athleteRoster.ts` is listed under `karate_vs`, but the match calls itself `karate-vs`: it has been drawing its rival from all 24. With the gi on it uses the cast of six, who have a gi. Off, I left it as it was.
- Karate Endless: no file touched, and a test holds that the gi never reaches it.

**Not right yet:** the raised sleeve is better, not solved: the furthest cloth hangs 4 to 7 cm off the arm on a phone where it hung 6 to 12, on a computer 6 to 9 where it hung 7 to 11. A far opponent on a phone keeps the old sleeve. The rival's
red is dark in the dojo's light. Both fighters keep their shoes: bare feet would need the shoe slot to allow none. A player who has picked clothes in the Closet keeps them in the match. The outline and the shadow draw the hem at rest.
**Not checked:** a real phone; the gi against each of the six rivals (their files are tested, one was filmed on a phone and one on a computer); `art.clothKnit` on the woman and on T-shirts.

## 2026-12-29, fourth entry: the new clothes are switched on

`art.clothTailored` ships **1** (the owner's yes, `docs/OWNER-DECISIONS.md`): `952c3d80` and the pictures after it. **DONE.** Jersey, T-shirt and shorts for him, her and the 24 rivals; football and baseball shirts for him and her. How to make more: **`docs/TAILOR.md`**.

**Asked for, and what came of it**

| Asked | Result |
|---|---|
| Specks of skin or cloth at her cuffs and at the throat on a phone | Gone. The skin mask read a collar only at its corners, 3 cm apart on a phone; it reads the whole edge now, with a test that fails without the fix |
| The bunched back of the arm hole in a sprint | The shirt's side is taken in where the arm presses. The elbow still passes through the flank in that clip, as it always has |
| Give back the 1.7 MB on a phone | Given back and more, against the old clothes in the same match: 1v1 135.5 MB (old 136.1), 3v3 169.0 (172.0), Dunk 201.0 (204.0), 3-Point 161.9 (164.3). Draws and our work a frame are level within the noise of the test machine |
| The "board" under a chest (lane outfits' finding) | The fault was in `sim.py` and is repaired for every garment. My shirts barely showed it: 3 to 7 mm off the breastbone before and after (the hoodie: 60 to 84). Between the shoulder blades 5 to 21 mm, the hollow of the back up to 38 mm on her, both ways |
| Fit to the final bodies (`795f1049f`) | Their shape is unchanged from what I had, so the fit stands |

**Found by watching it move, and fixed:** in the Dunk Contest the shorts came up to 8 cm through the back of the shirt when the body arched. A shirt's tail now rides on the seat and the hips, and 48
poses read off live play joined the 64 the tailor sews for.

**Looked at with the switch on, in motion:** 1v1 (phone, replay camera too), 3v3 (phone with the replay camera, computer), 3-Point (phone), Dunk Contest (phone and computer), the Closet (phone and computer, real app on a
local throwaway database). Him and her, and many more than three opponents. The profile loads the new clothes without an error, but see below.

In a deep defensive bend, seen by the replay camera, the waistband showed as slits in the T-shirt's belly. The part of the shorts that lies under a tailored shirt is no longer drawn while one is worn (`tuckShorts`),
and comes back under any other top.

**Tests:** on `952c3d80`, merged with `lane/finish-release` of the same morning: 39,038 unit tests and all 240 suites that run here green. CI was green on the switch-on commit (`44ea67af`); on `952c3d80` it was still running when this
was written. Changed: "ships off" is now "ships on", and the baseball guard (below). New: the edge test, the shorts under a shirt, the uniforms' files.

**For other lanes**

- The profile's character card stayed EMPTY for three minutes in a production build on this machine, with the new clothes on and with them off: not the clothes. Software graphics here; look on a real device.
- The replay camera in 3v3 films from behind a post for most of a clip (I asked the director for a replay; the angle was its own).
- `scripts/avatar/hero-one/poses.json` is still the old recording (entry two); `tailor/poses.json` has the poses the game plays now.

**Not right yet:** a T-shirt sleeve is wide when both arms go up (3-Point shows it most). A small skin speck by the armpit on the finished bodies' T-shirt. **Not checked:** a real phone; the 3-Point Contest on a computer.

**The sports uniforms** (`uniforms.py`): football (two sleeve stripes, the player's number and name) and baseball (button band, piping) hang on the T-shirt's drape, in a file of their own that only football,
baseball and the derby fetch. Filmed on a phone in play. Football: 149.0 MB of pictures (old 151.0), same draws, 8.4 ms (8.8). The baseball shirt is the default in its modes again: it had been taken
off in September because the old one tore in the batting stance; this one holds through the stance and the swing. Changed test: that guard now asks for the new shirt with the clothes on, and still forbids
the old one with them off. The derby is not timed (the timing tool gives no row for it).

**Left, not started:** a karate gi. It is a new garment (a wrapped jacket and trousers), not a new picture on this drape, and no mode wears one today. The tank of the wardrobe list is the jersey's cut.

## 2026-12-29, third entry: every rival dressed, and a warm-up set for lane outfits

State: first proof handed in, rivals done, sweatshirt and joggers cut. Not DONE: the tank and the hood are left, and the owner's look.
Second entry's push (e1e68aed): CI green; locally 38,568 unit tests and 239 suites passed. This entry's CI result: see the branch.

- **What a player notices** (switch on): all 24 rivals wear a real shirt AND real shorts now, the jeans and cargo wearers too, their print clean and gold in a black line as today. On a phone no skin
  nibbles at a cuff or a hem. Pictures: sheet 5, two rivals today and new.
- **Measured again on the final files** (phone, 1v1 / 3v3): draws 88 / 169 (today 88 / 173), picture memory 137.8 / 173.7 MB (today 136.1 / 172.0), work a frame 9.2 / 15.1 ms (today 9.2 / 14.7).
- **For lane outfits:** `outfit.py` writes garments as one Closet outfit file (the format of `creator/clothes/tailored.ts`: colour classes, bulk map, one mesh, one picture set).
  `make.py --who male --h .0085 --legs joggers --tops sweat`, then `outfit.py --id warmup_first --who male --out <dir>`: sweatshirt with ribbed cuffs and hem, joggers with ribbed ankles,
  13,607 triangles (phone 3,037), 1.4 MB. Both bodies pass `scripts/outfit-validate.ts`. **Not in the game:** the file has no shoe and the Closet takes the stand-in's shoes off with the
  rest, so it needs your shoe (and `ankleY` read beside `neckY` if feet are to stay drawn) before it is registered. Only looked at in the tailor's own viewer.
- **Weak spots of that set:** the jogger's rib sits about 16 cm off the floor (lower, the cut catches on the foot); a sharply bent elbow still pinches the woman's sleeve.
- **Tests:** the rivals' test now asks for a top and shorts on all 24 (before: shorts only on the 17 in baggy ones). Two new: the colours a rival ships are kept; replaced pictures are given back.

## 2026-12-28, second entry: the tailor works, and the first proof is in

**Switch:** `art.clothTailored` (Art · players), **0 as shipped**. Reload to change; `?art.clothTailored=1` for one load. At 0 nothing is fetched and nothing changes.
**Pictures:** `docs/handoff/cloth-bar-film/` (today beside new, the same frozen moment, camera and light of the real 1v1).

**What a player notices.** The jersey is a jersey: a round rib collar with thickness, bound arm holes, a level hem with two rows of stitching, side seams, straps that sit on the
shoulders, cloth that hangs from the chest and folds at the waist, a chest number you can read. The T-shirt no longer looks like torn paper at the shoulders and her neck is not in it.
The shorts hang from a waistband, crease with the leg and stay under the shirt. In a crouch, a sprint and a dunk nothing tears and no skin shows but for a
speck (listed under "Not right yet"). The 24 rivals wear the same cloth, in the colours and prints they have today.

**How it is made** (`scripts/avatar/tailor/`, one command a body, about four minutes; nothing by hand):

| Step | File | What |
|---|---|---|
| cut, redraft | `pattern.py` | pieces cut on smooth lines, laid flat, side seams and ease drawn as a cutter would; each thread's length is the FLAT piece's |
| sew, drape, pose | `sim.py`, `garment.py` | cloth simulation on the moving body: standing, the hem marked level and re-cut, then eleven poses (arms up, crouch, stride left and right, twists, shot, guard, dunk, lay-up), the clips' own as the game plays them now. The top is draped over the shorts |
| weigh, net | `mesh.py` | weights learned from all the poses; collar, bindings and hems are bands of their own with an outside, a rolled edge and an inside |
| bake | `maps.py`, `make.py` | folds, shade, seams, stitching and rib on the flat pattern at true size; let out where skin would show, shorts kept under the top over 75 poses (64 read off the running game) |
| pack | `pack.py` | `public/models/kits/sets/fel-kit-{male,female}.tailored(.mobile).glb`, swapped in by `kitGarmentSet.ts` |
| finished bodies | `finished.py` | a finished character's file with its jersey (or a T-shirt) and shorts replaced, same part and material names, the kit's three painted colours, dress code of HERO-CLOSET 4 |
| rivals | `prints.mts`, `carry.py` | the same garments carried onto the 24 rivals, their colours, bands and prints painted at true size |

```
npx tsx scripts/avatar/hero-one/make.mts --setup                                              once (Blender as a module, free packs)
PY=~/.fel-character/py/bin/python
$PY scripts/avatar/tailor/make.py --who male --h .0085            (female, hero_one, cast_one; --again = keep the drape, redo the rest)
$PY scripts/avatar/tailor/finished.py --who hero_one --top jersey --file <hero-one.glb> --spec <specs/hero_one.json> --out <outside public>
npx tsx scripts/avatar/tailor/prints.mts ~/fel-tailor/prints && $PY scripts/avatar/tailor/carry.py --prints ~/fel-tailor/prints
```

**In the game** (`lib/babylon/core/`): `clothTailored.ts` (which set, the pictures, "worn as made": no lift, no flare, no waistband fit, no inseam shade, no depth offset, no made-up
weave), `clothFolds.ts` (computers only: folds of two more poses blended by arm and hip, left and right apart; the knit drawn at true size, 2.6 mm eyelets on a jersey, gone before a repeat is
two pixels), `bodyMask.ts` (for a tailored garment only: skin up to 8 cm under loose cloth counts as covered, and the band kept beside an edge is measured along the cloth).

**Numbers** (`measure.py`; today's are in section 1 below):

| Garment (computer / phone) | Triangles | Neck strays | Arm hole or cuff strays | Hem strays | Chest / waist / hem tape, over the body's |
|---|---|---|---|---|---|
| Hoops jersey, man | 7,807 / 1,618 | 2.0 mm (was 13.5) | 1.5 mm (was 10.2) | 1.3 mm (was 5.3) | 100 / 86 / 104 cm over 92 / 74 / 88 |
| Hoops jersey, woman | 7,392 / 1,500 | 1.7 mm (was 7.0) | 1.7 mm (was 12.3) | 1.5 mm (was 14.5) | 100 / 84 / 91 cm over 108 / 66 / 76 (the bust sits higher than 1.22 m) |
| T-shirt, man | 7,737 / 1,723 | 1.8 mm (was 11.9) | cuff 3.1 mm | 1.4 mm (was 12.6) | waist 87, hem 104 cm |
| T-shirt, woman | 7,403 / 1,640 | 1.8 mm (was 13.0) | cuff 3.5 mm | 1.4 mm (was 13.2) | waist 85, hem 91 cm |
| Court shorts, man | 5,656 / 1,038 | waist 2.1 mm (was 5.7) | | legs 2.9 mm (was 7.8) | 93 / 95 cm (seat / thigh top) over 88 / 91 |
| Court shorts, woman | 5,436 / 991 | waist 3.2 mm | | legs 3.0 mm | 91 cm over 86 |

**Phone, today against new** (`_perf-sweep.mts`, portrait, the same seeded match, two runs of today and one of the final files; software graphics, so compare the pairs only):

| | Draws | Meshes | Points drawn | Picture memory | Our work a frame, middle / slowest 5 % |
|---|---|---|---|---|---|
| 1v1 today | 88 | 47 | 157 k | 136.1 MB | 9.3 / 12.3 ms |
| 1v1 new | 88 | 47 | 157 k | 137.8 MB | 9.3 / 13.5 ms (the runs before it: 9.4 / 13.5, 9.3 / 12.1) |
| 3v3 today | 170 to 175 | 69 | 212 to 217 k | 172.0 MB | 14.6 to 17.0 / 20.2 to 27.0 ms |
| 3v3 new | 170 | 70 | 227 k | 173.7 MB | 14.9 / 21.8 ms |

The player's jersey and shorts together are 2,656 triangles (today 3,160). One picture a garment and no normal map on a phone. **1.7 MB more picture memory is the one number that is worse.**
Set files: 1.7 MB a body for computers, 0.2 MB for phones, fetched only with the switch on.

**Tests:** `clothTailored.test.ts` (every garment sewn: no edge with three faces, exactly the right number of openings, limits, weights; the rivals' files, their colours against what ships;
replaced pictures given back), `clothFolds.test.ts`, one more in `bodyMask.test.ts`. None relaxed.

**Tuned sizes, flagged (only with the switch on):** chest number about 5 cm to 9 cm tall, back number about 12 cm to 18 cm (`pack.py` CHEST, BACK).
**`assumption:`** the ease (chest 4 %, waist 10 %, hem 4.5 %, shorts seat 3 %), how strong the folds and the weave are, the collar a shade deeper than the cloth, the phone's painted-in fold light.

**Found on the way, for other lanes**

- `scripts/avatar/hero-one/poses.json` is out of date: its `run` and its standing pose are not what 1v1 plays now (the captured run turns the upper arm 50 to 70 degrees about itself, the old
  recording 20). The finished bodies' shoulders and their own jerseys were fitted to it. The tailor has its own (`tailor/poses.json`, made with `probes/cloth-bar/poses.js` and `game_poses.py`).
- Shoes on today's bodies crumple at the ankle (892 triangles); lane outfits owns the shoe.

**Not right yet**

- Finished bodies, T-shirt with an arm raised: a skin speck beside the armpit. Those files draw the whole arm under the sleeve; the game's own skin mask does not run on them.
- In the sprint clip the elbow goes through the flank, today and new alike: the clip's fault.
- Phone, very close on the throat: a cloth speck of a few pixels. No game camera goes there.
- A raised sleeve is fuller than the simulation's. The chevrons of the finished kit are not on my version of it. The finished bodies' phone files still wear their own clothes.
- Cloth that sways (`art.clothSway`) is not tied in; the folds do follow the pose on computers.

**Not checked:** a real phone; modes other than 1v1 and 3v3; every player build in the Creator; the owner's eye.

**For the owner:** (1) Is this cut close enough, or closer still? One number a garment (`garment.py` EASE). (2) Is the bigger number right?


---

(The first hand-off page follows: findings, the plan it was built from, how to rebuild the bodies, traps.)

# The first hand-off, 2026-12-28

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
