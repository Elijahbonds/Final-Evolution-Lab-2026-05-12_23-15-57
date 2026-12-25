# The muscle view

Lane `muscle-view`, 2026-12-24. Owner, the same day: "Models that beat the competition", and named the exercise app he wants to pass. That
app is a quality bar only. Nobody here opened it, and nothing of it was copied, traced or measured. The scores below are our own eye on our
own pictures against what a person training needs to see.

The switch is `art.muscleLayer`. It ships 0: nothing of this loads and the Muscles tab is as it was.

## 1. Where we stand, 0 to 10

Judged by eye from our own pictures: the stage on a phone-sized screen and on a desktop-sized one, front and back, before (`art.muscleLayer` 0)
and after (1). "After" is the three proof exercises; the rest of the library is in the last column.

| What a person sees | Before | After, on the three | What the rest of the library gets with the switch on |
|---|---|---|---|
| Body quality | 4: today's kit body | 5 on the kit body, 7 on the finished 1v1 player | The same body |
| Muscle shape and detail | 2: flat patches of paint on a grey body | 7: separate muscles with fibres, tendons, gaps and height | The same 7: the shapes are on the body, not on the exercise |
| Muscles lighting in time with the rep | 0: the body stood still | 7: bright on the working part, dimmer on the return, dark at rest | 3: the exercise plays, the right muscles are lit, evenly. No timing is claimed |
| Main and helping muscles told apart | 5: yellow and blue patches | 8: gold muscles, dimmer blue helpers, everything else steps back | 8 |
| Camera and speed control | 4: turn only | 7: turn, pause, normal, half and quarter speed | 7 |
| Front, back, turn | 7 | 8: it opens on the side that shows the main muscle, and a push-up is seen from under it | 7: most floor moves have not been looked at one by one |
| Cues and common mistakes | 7: every entry has both, about 3 cues and 2 mistakes, in words | 7: unchanged | 7 |
| Exercises with a true moving demo | 5: 2,650 of 5,026 (247 more are held poses, 2,129 have none) | 5: unchanged, this lane adds none | 5 |
| Phone speed | 7 | 6: see section 5 | 6 |

### The gaps, in the order a person training would notice them

1. **Two in five exercises have nothing to watch** (2,129 of 5,026). Section 6 is the plan.
2. **The timing is right on 240 entries only.** The other moving ones light evenly. Section 6, part A.
3. **The person.** The kit body's shirt, hands and hair are the weak part of the picture now. The finished man and woman fix it (section 4).
4. **One layer deep.** We draw what lies on top. A deep muscle (the rotator cuff, the deep hip and tummy muscles) lights the area over it,
   with no way to lift the top one off.
5. **Mistakes are words, not pictures.** Showing the wrong rep next to the right one would need a second loop an exercise.
6. **Muscles do not really bulge.** They rise a little when they work; they do not shorten and thicken like the real thing.
7. **The push-up's hands are not planted.** Measured on the kit body: the wrists ride up and down 3 cm through the rep and the toes sit
   2 to 3 cm in the floor. That is the move, not the muscles, and it was there before this lane. A fix for whoever owns the loop.

## 2. Where real muscle shapes can come from

| Source | Licence, read at its own page on 2026-12-24 | Fit | Call |
|---|---|---|---|
| **Our own surface**, drawn for our body in `scripts/avatar/muscle/` | Ours. The body under it is MakeHuman's base mesh, CC0 | Same skin, same skeleton, any body built on the kit | **Built.** |
| BodyParts3D (Database Center for Life Science, Japan), `dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html` | **CC BY 4.0** now ("last updated 2025/02/27"). The files' own comments, and everyone who built on them, still say CC BY-SA 2.1 Japan | One man, lying down, bones and muscles as separate solids. It would need posing, thinning and binding to our skeleton | Usable with a credit line if the owner wants true solids later. Not downloaded. The two licence texts disagree, so ask the publisher in writing first |
| Z-Anatomy, `github.com/Z-Anatomy/Models-of-human-anatomy` | **CC BY-SA 4.0**, built on BodyParts3D; some parts of it are non-commercial (NC) | The most complete free set | **Owner decision.** Share-alike: what we build from it must be given away on the same terms. The NC parts cannot be used in a paid app at all. Listed only |
| Open 3D Model (Leiden, `anatomytool.org`) | **CC BY-SA**, built on Z-Anatomy | As above | **Owner decision**, as above. Listed only |
| Human Reference Atlas (HuBMAP / NIH) | CC BY 4.0 | Organs from the Visible Human scans. No full set of limb muscles found | Not useful here |
| Open Anatomy Project (Brigham and Women's Hospital) | No licence for the atlases found on the pages read | Head, knee, abdomen | Not used: no clear licence |

**What we chose and why.** Our own surface. It fits our bodies exactly, moves on the same bones, costs one small file a body, and nobody
else has a claim on it. What it cannot do: show a deep muscle under a shallow one, or a muscle as a solid you can lift away.

### How ours is made

1. `anatomy.py` holds each muscle as a few fibre lines from where it starts to where it ends, on the kit man's skin, with its thickness, how
   much of each end is tendon, and what lies over what. Left is drawn; right is its mirror.
2. `field.py` turns the lines into a curved sheet and answers, for any point on the skin: which muscle, how far along it, how near its edge.
3. `build.py maps` bakes that into three pictures (colour with fibres and tendons, relief, which-muscle), shared by every body.
4. `build.py body` writes one body's layer: a mesh 1.5 mm under its skin with the muscles' shallow shape, on the 22 joints.

## 3. The proof: a squat, a hinge, a push

`bodyweight-squat`, `romanian-deadlift`, `pushups`, chosen because they are the loops behind the most lifts in the library (`ex_squat`,
`ex_squat_bar`, `ex_hinge` and `ex_pushup` show 240 entries).

**When a muscle lights.** The joint it opens is read off the moving skeleton through one loop (knee, hip, ankle, elbow). Opening against the
load is bright, giving way is dimmer, standing still is nearly dark. The helpers follow the same curve at 62 % of the glow, in blue. A muscle
that only holds something still (the lower back in the hinge) is lit evenly. The screen says: "A teaching picture, not a measurement."

The colour is strongest coming out of the bottom and a little less near the top, because the deeper the bend the longer the load's lever on
the joint. `assumption:` the levels themselves are for the eye. The one claim made is the order: working part, then return, then rest. What the studies say:

| Claim | Source |
|---|---|
| Squat: quads, glutes and hamstrings work harder on the way up | Aspe and Swinton, J Strength Cond Res 2014 (doi 10.1519/JSC.0000000000000462): all lower-body muscles higher in the upward part of the back squat. Muyor and others, PLoS ONE 2020 (doi 10.1371/journal.pone.0230841): the upward part higher in the one-leg squat, lunge and step-up |
| Hinge: hamstrings, glutes and lower back work harder on the way up | Martín-Fuentes and others, PLoS ONE 2020 (doi 10.1371/journal.pone.0229507), a review: "the concentric phase showed greater muscle activation than the eccentric phase for every single case" that split them. Coratella and others, IJERPH 2022 (doi 10.3390/ijerph19031903): the way down "implies overall eccentric actions that require less muscle excitation" |
| Push-up: chest, front shoulder and triceps are the movers | Marcolin and others, J Athl Train 2015 (doi 10.4085/1062-6050-50.9.09); Calatayud and others, Phys Sportsmed 2014 (doi 10.3810/psm.2014.11.2097) |
| Push-up: brighter on the way up | **Weaker.** Intziegianni and others, Muscles 2026: the raw signal is higher on the way up, but after scaling to each person's peak the two parts did not differ. We keep one rule for all three and say it is a picture |

**Main and helping muscles: the library's own list against the references.** The view shows the library's list. Where a reference disagrees
it is written here for the owner; no training text or data was changed.

| Exercise | The library says | What the references say | For the owner |
|---|---|---|---|
| Bodyweight squat | Main: quads. Helping: glutes, hamstrings | Quads as main holds. The glutes grow with depth: 17 % of the four muscles' work in a partial squat, 28 % at parallel, 35 % full (Caterisano and others 2002, doi 10.1519/1533-4287(2002)016<0428:teobsd>2.0.co;2). In trained women with a heavy bar the outer quad still averaged 110 % of its test effort, the lower glutes 45 %, the hamstring 15 % (Contreras and others 2015, doi 10.1123/jab.2014-0301) | **Your call: glutes up to main?** Fair for a full-depth squat, and most coaches teach it that way. The two studies do not show them equal to the quads. The hamstrings are the weakest of the three |
| Romanian deadlift | Main: hamstrings. Helping: calves, glutes, lower back | The studies measure glutes, hamstrings and lower back together as the muscles this lift is for (Coratella and others 2022, above; Andersen and others 2021, doi 10.52082/jssm.2021.181). Neither lists the calves | **Your call: glutes up to main, calves off.** This is the clearest disagreement. The calves cross the knee, not the hip: at most they steady the leg, and here they glow as if they lifted |
| Push-up | Main: chest. Helping: shoulders, triceps | The triceps read higher than the chest in the newest study (Intziegianni and others 2026, doi 10.3390/muscles5010018), and Cogley and others 2005 (doi 10.1519/15094.1) measured the two as the pair a push-up trains | **Your call: triceps up to main?** Both are fair |

**Each muscle's place and job**, checked against two textbooks: OpenStax *Anatomy and Physiology 2e* (11.3 back, 11.5 arm and chest, 11.6
hip and leg) and TeachMeAnatomy (the page named).

| Muscle | Where it runs | Job here | TeachMeAnatomy page |
|---|---|---|---|
| Quads: rectus femoris, vastus lateralis, vastus medialis | Front of the hip and thigh bone, through the kneecap to the shin | Straighten the knee | Thigh, anterior |
| Hamstrings: biceps femoris, semitendinosus, semimembranosus | Sitting bone to both sides below the knee | Straighten the hip (and bend the knee) | Hamstrings |
| Gluteus maximus | Back of the pelvis and tailbone, down and out to the thigh and the outer band | Straightens the hip | Gluteal region |
| Adductors | Pubic bone to the inner thigh bone | The big one helps straighten the hip | (OpenStax 11.6) |
| Calves: gastrocnemius over soleus | Above the knee (gastrocnemius), shin (soleus), to the heel | Push the foot down | Leg, posterior |
| Spinal erectors | Either side of the spine, pelvis to neck | Hold the back against the lean | Back, intrinsic |
| Pectoralis major | Collarbone, breastbone and ribs to the front of the upper arm bone | Brings the arm across and forward | Pectoral region |
| Deltoid, front part | Collarbone to the outside of the upper arm | Lifts the arm forward | Shoulder |
| Triceps | Shoulder blade and back of the arm bone to the elbow | Straightens the elbow | Upper arm |

## 4. A new body: one command

```
<blender python> scripts/avatar/muscle/build.py body --who <body> --name <id> --work <scratch>
```

writes `public/models/muscle/<id>.felm`, its phone file, and the head's box in `muscles.json` that tells the stage whose layer it is. The
pictures are shared, so a new body never needs new art. Then add the id to the list in `lib/babylon/library/muscleLayer.test.ts`.

**It works on a man, a woman, and the finished player.** `kit-male`, `kit-female` and `hero-one` are built. `hero-one` is the test that
matters: that file has no skin under the clothes, so the command finishes the body from the kit it was made from (91 % of the skin that is
there matches it within 1.5 mm).

**What the lanes building the new people need to give us** (`cast-one`, `hero-closet`; nothing of theirs was changed):

1. The same 22 joints, in the same resting places. If a joint moves by more than 4 mm the stage refuses the layer and shows today's view.
2. The skin still in the kit's vertex order. Best: the whole naked body saved beside the file as `body.npz` (`p` positions in metres, `W`
   weights to the 22 joints, `sex`). Then `--who body.npz` is exact, even if the body's build was changed.
   Without it, a body whose build differs from the kit's gets the kit's shape under the clothes.
3. The head's skin left in the file, in a mesh named `Body` or `Body_face`: it is how the stage knows whose body it is. Two people with the
   same head to 4 mm would be taken for each other.
4. Clothes named `Kit_tops…`, `Kit_shorts…`, `Kit_shoes…`, and hair on the head joint. A phone file that joins them in one piece works too.
5. One run of the command for each person, and a look at the pictures: `OUT=<dir> WEAR=<file> FADE=1 npx tsx scripts/probes/_library-anatomy.mts layer`.

The library stage wears whatever body the player wears (`exercise-stage.tsx` asks the same place as every mode), so once `hero-closet` puts a
new person on, the muscles follow with nothing to change here.

## 5. What it costs on a phone

Measured on the rig's phone profile (390 × 844, DPR 3, 4× slower CPU, the stage 358 × 268, software drawing on this shared box), the squat,
today's Muscles tab against the new one, in the same run. This is not a phone: read it as "about the same", not as frame rates.

| | Today's Muscles tab | Muscle layer | The Demo tab, same squat |
|---|---|---|---|
| Extra download | 0 | 0.7 MB of shapes and pictures, and 44 KB of code | 0 |
| Stage ready | 9.8 s | 12.7 s (box noise: the other pair was 13.7 and 14.5) | 12.9 s |
| The muscles, after the stage is ready | in the first picture | 1.4 to 2.4 s later. The person shows first, then fades | not shown |
| Script time a frame, middle | 20 ms | 6 ms (the other pair 21 and 14) | 9 ms |
| Whole frame, middle | 51 ms | 45 ms (the other pair 49 and 93, with other work on the box) | 77 ms |
| Script memory | 130 MB | 104 MB | 111 MB |
| Picture memory | today's | today's + 13 MB | today's |
| Parts drawn | 4 | 7 | 5 |

The library stage has no row of its own in `mobileBudget.json`. With 7 parts and one body it is
under the smallest parts limit of any mode; the 13 MB of pictures was counted, the stage's whole picture memory was not. With the switch at 0 the page asks for none of the muscle files.
The pictures were redrawn on 2026-12-25 with sharper fibres (0.1 MB more to download, the same size in memory). If the muscle pictures
cannot be drawn on a device, the person stays whole: nothing is faded until the layer is ready.

**Not measured: a real phone.** The frame time there is the graphics chip's, and this box has none. That is the check to do before the
switch goes to 1.

## 6. The rest, in batches

Of 5,026 entries, 2,650 play a true moving demo, 247 are held poses and 2,129 have none (`lib/library/demo.ts`, counted 2026-12-24).
The library does not record which exercises people open, so `assumption:` "most used" means the most entries served by one piece of work,
lifts before drills. A cheap first step is to start counting opens.

**A. Timing on loops that already move.** One row each in `lib/library/muscleTiming.ts`, checked against two sources and looked at from both sides.

| Batch | Loops | Entries | Cost |
|---|---|---|---|
| Done | squat, bar squat, hinge, push-up | 240 | |
| A1 | curl, press, reverse lunge, row, bench press, skull crusher | 286 | 6 rows, two new readings (shoulder, trunk), 12 pictures to check |
| A2 | overhead triceps, seated press, preacher curl, incline curl, chest row, bridge, alternating press, incline push-up, split squat, side lunge, front raise, lunge, pulldown, one-leg hinge, incline press, pushdown | about 370 | 16 rows. One-arm loops need left and right lit apart |
| A3 | the other lifts | about 900 | One row a family. The long tail |
| A4 | jumps, runs, court moves | the rest | Not a row each: a landing and a push-off light different muscles, so these need the foot's contact with the floor too |

**B. New loops for entries with none** (2,129).

| Batch | What | Entries | Cost |
|---|---|---|---|
| B1 | The lifts: triceps, curl, row, raise, one-arm upper body, overhead press, knee and hip capacity, one-leg squat, step-down, leg curl, split squat | about 190 | 20 to 30 authored loops by the way `exercise*.ts` does it now, no new download |
| B2 | Holds and mobility: the stretch matrix, isometrics, foot and balance | about 90 | 15 to 20 held poses |
| B3 | Jump, land, cut, sprint and shuffle families | about 330 | 40 to 60 loops. Authored footwork reads as stiff; recorded motion would be better, and that is a purchase or a capture day: owner decision |
| B4 | Basketball without a ball drawn: off-the-dribble shots, handle combos, catch-and-shoot, finishes, passing | about 620 | The ball has to be drawn on the library stage first (one job), then the game's own moves can be reused |
| B5 | Other sports (soccer, football, volleyball, racket) and machines | about 180 | Needs props and coaches' eyes. Last |

The five batches name the 60 biggest families, 1,599 of the 2,129. The other 133 families hold 530 between them.

## 7. Wording for the owner to approve

New words a player reads. In `lib/library/musclePlain.ts`: a plain name and one short sentence for each of the 28 muscles ("Front of the
thighs. Straightens your knees."), shown on the picture's label and, on a tap, under it. In `components/library/library-demo.tsx`: "Working", "Easing back", "Hold", "A teaching picture, not a
measurement.", and the speed buttons 1×, ½, ¼. No health, injury or treatment claim is made anywhere.
