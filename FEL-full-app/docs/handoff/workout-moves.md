# Hand-off: lane/workout-moves (exercise demos), 2026-12-28

**For lane/join-16:** take `9e8ab51df` (the 31 demos, Neck Press and Leg Lift, the search test repaired) **green**: types, lint, unit tests, headless suites, production build (read 2026-12-29 05:05Z). Later commits are for the next version.

## 2026-12-29, twenty-eighth entry: the barbell lifts, a long bar on the floor, and a plate

**What a player notices.** Eleven more approved exercises show what they are done with; of 335 done with a weight, 9 are still empty-handed (20 before). Jefferson squats straddle a real bar; the one-arm side deadlift and the one-arm floor press balance one in the
fist; the barbell glute bridge has it across the hips; the two one-arm long bar rows and the two landmine presses hold the end of a long bar that stands on the floor; Car Drivers turns a plate; wrist rotations roll a bar at arm's length.
**New loops (3):** `ex_bridge_bar`, `ex_row_long_bar`, `ex_wrist_rotation_bar` (it played the wrist roller, a different exercise). **New drawn gear:** `longbar`, `plate`. New words on a row of `exerciseHold.ts`: `bar`, `pivot`, `plate`.
Same switch as before (`library.heldGear`), not touched; no new one.
**`assumption:`** Barbell Curls Lying Against An Incline is done chest down on the bench (its name says against it), so it plays the spider curl; it played the seated incline curl, where a bar would go through the hips.
**Numbers changed.** Landmine presses: hands 7 cm lower and 5 cm further out at the top, on the circle the bar allows; the two-arm dip is shallower (hips -0.12 -> -0.11, lean 14 -> 9 degrees). One-arm floor press: hand 9 cm wider at the bottom, over the elbow.
Jefferson squat: hands 7 to 9 cm lower and closer in, shoulders 10 degrees down, so the bar clears the hips.
**Lists:** form 297, contact pass 196, motion 57: unchanged; none of the eleven is on them.
**New test file:** `lib/library/barbellInHand.test.ts` (14). No existing test file edited. The probe `gear.ts` reads a long bar and a one-fist bar too; its limits are unchanged.
**Seen on the real library screen (phone size):** nine of the eleven; the bent-over long bar row plays the same loop as the other row, the incline curl in stills only. The long bar's foot is past the edge of the round floor, and the landmine's runs out of the picture.
**Checks here:** types clean; near tests 2,143 passed; all 241 headless suites green (11 more need a database and were skipped here), form 9, motion 14, gear 4 and library 30/30 among them. Full unit tests: 39,152 passed, none failed, 72 skipped and 1 to do.
**Sha:** a477e38c8. **CI:** not pushed (the owner asked for commits only).

**Left of the 9:** bar rows lying on a bench (2: the bar meets the bench), Clean from Blocks, the kneeling jump (plates through the floor), the renegade row and the close push-up (hands on handles on the floor), the one-leg seated calf raise (weight on the knee),
the lunge pass-through, the weighted sissy squat.

## 2026-12-29, twenty-seventh entry: nine lifts whose weight used to pass through the body

**What a player notices.** The kettlebell jerks (one and two), the double kettlebell snatch, the one-arm upright row, the one-arm kettlebell Arnold press, the one-arm preacher curl, the lying one-arm raise, the muscle snatch and the front raise with pullover
hold their weight, and it goes round the body. 20 of the 335 approved exercises done with a weight are still empty-handed (31 before, 142 this morning).
**How.** A row each in `exerciseHold.ts`. The two jerks and the snatch needed only that. Same switch as before (`library.heldGear`), not touched; no new one.
**Numbers changed.** One-arm upright row: top of the pull at (0.23, 1.27, 0.29) m and further from the chest. One-arm Arnold press: starts 2 cm further out and 9 cm wider. One-arm preacher curl: starts 18 degrees bent, was 12 (two arms keep 12; seen on the screen at 24, then eased so the wrist still starts below the elbow, as an existing test asks).
Lying raise: starts 11 cm higher (0.36 -> 0.47 m), over the hip. Front raise with pullover: starts 16 degrees up, was 8. Muscle snatch: hands on the floor bar at 0.20 m out, was 0.14.
**Not solved:** Clean from Blocks. As the elbows whip under, either the fist turns 26 degrees off the bar (limit 25) or the forearm spins past its own limit. It keeps the loop it had, empty-handed; no limit was moved.
**Lists:** form 297, contact pass 196, motion 57: unchanged; none of the nine is on them.
**New test file:** `lib/library/weightsInHand.test.ts` (10). No existing test file edited.
**Seen on the real library screen (phone size):** Double Kettlebell Jerk, One Arm Dumbbell Preacher Curl, Dumbbell One-Arm Upright Row, Lying One-Arm Lateral Raise, Muscle Snatch, Front Raise And Pullover. The other three in stills only.
**Checks here:** types clean; near tests 2,129 passed; form 9, motion 14, gear 4, library 30/30.
**Sha:** 4f329d8ce. **CI:** green, read on d1bdcdfa4.

**Left of the 20:** a barbell where the loop holds something else (one-arm bar lifts, Jefferson squat, incline bar curl, bar rows on a bench, the kneeling jump, the bar glute bridge, a weighted sissy squat); a landmine; a plate; a roller; hands on dumbbells on the floor.

## 2026-12-29, twenty-sixth entry: barbell loops of their own, and a trap bar

**What a player notices.** The barbell shrug holds a bar in front of the thighs, the standing barbell calf raises and the weighted jump squat carry one across the upper back, and the trap bar deadlift lifts a real trap bar. 31 of the 335 approved exercises
done with a weight are still empty-handed (36 before, 142 this morning).
**New loops (3):** `ex_shrug_bar`, `ex_calf_raise_bar`, `ex_jump_bar`, picked in `demo.ts` when the exercise lists a barbell; with other gear the same exercises keep the loop they had. New drawn gear: `trapbar` (`frame` on a row of `exerciseHold.ts`).
Same switch as before (`library.heldGear`); no new one.
**Lists:** form 297, contact pass 196, motion 57: unchanged; the three new loops are on none of them.
**New test file:** `lib/library/barDemos.test.ts` (6). No existing test file edited.
**Seen on the real library screen (phone size):** Barbell Shrug, Standing Barbell Calf Raise, Weighted Jump Squat (its take-off was reworked after the picture; that part in measurements only), Trap Bar Deadlift, and the handstand push-up of the last entry.
**Checks here:** types clean; near tests 2,118 passed and the one added after them; form 9, motion 14, gear 4, library 30/30.
**Sha:** f3d18a3e9. **CI:** green, read on de1794a57.

**Left of the 31:** weights that meet the body on their path (kettlebell jerks, double snatch, one-arm Arnold press, one-arm preacher curl, upright row, side-lying raise, muscle snatch, clean from blocks); one end of a long bar or a landmine; a plate; a roller;
hands flat on the floor.

## 2026-12-29, twenty-fifth entry: the five held repairs, and three test edits the owner allowed

**Owner, 2026-12-29 (6:42 AM PT):** yes to the three edits of existing test files; Neck Press stays adults only (18+), which it is (`youthOk: false`, unchanged).
**The edits.** `scripts/library-clip-form-tests.ts`: five loops named in `CALMER`. `exerciseTurn.test.ts` and `exerciseRun.test.ts`: the clip is paused while it is read. `emptyHands.test.ts`: at most 36 empty-handed, was 60. Nothing is loosened but the
five named loops' "still travels half as far" rule, each with its reason beside it.
**What a player notices.** In the handstand push-up the hands stay on the floor (they hung 17 cm over it at the top). In the hamstring and quad rolls the hands stay planted while the body rolls; in the upper back roll the feet do. The single-leg bridge's
palms stay put.
**Numbers changed.** Handstand push-up 16 cm lower at the top, hands 3 cm wider and nearer the wall.
**Lists:** form 301 -> 297; contact pass left out 197 -> 196; motion 57. **Seen** in stills only.
**Checks here:** types clean; near tests with the library's folder 2,113 passed; form 9, motion 14, gear 4, library 30/30.
**Sha:** caf74bc62. **CI:** green, read on 9bbba4955.

## 2026-12-29, twenty-fourth entry: one weight in both hands, and a bar that lies on the body

**What a player notices.** 24 more approved exercises show their weight; of 335 done with one, 36 are still empty-handed (142 this morning). A goblet squat, a halo, a pullover, a plié squat and a two-hand swing hold ONE weight between the hands. A front squat's
bar lies on the shoulders, a Zercher squat's in the crooks of the elbows. The hip thrust's bar lies across the hips under the hands, and the ab rollouts roll a real bar. A Zottman curl and a seated Arnold press keep turning their dumbbells.

**How.** Four new words on a row in `exerciseHold.ts`: `one` (one weight, half-way between the hands), `stands` (a dumbbell on end, a kettlebell bell up), `rest` (the bar on the shoulders or elbows), `asKeyed` (the hands stay as the loop keys them).
`heldGear.ts` draws them. Same switch as before (`library.heldGear`); no new one. The probe `gear.ts` no longer asks the fists to point along a bar that lies on the body (they do not hold it); the check and its list are unchanged.

**Still empty, and why (`bare.ts`).** The weight meets the body on its path (kettlebell jerks, double snatch, one-arm Arnold press, one-arm preacher curl, upright row, side-lying raise); a barbell where the loop holds dumbbells (shrug, calf raise, one-arm bar lifts);
a landmine, trap bar or roller that is not drawn; hands flat on the floor.

**Numbers changed.** Hands: hip thrust 9 cm higher and 3 wider; ab rollouts 13 to 16 cm up, on the bar over its plates (they were on the floor); halo circle 3 to 4 cm wider; high pull 12 cm further out; Arnold press 8 to 9 cm further out;
seated calf 3.5 cm higher; pistol squat 11 cm higher; vertical swing's catch lower and further out. `assumption:` a halo is held bell up.

**Lists:** form 302 -> 301; motion 57; contact pass 197. Nothing raised, nothing added.
**New test file:** `lib/babylon/library/oneWeight.test.ts` (10). No existing test file edited.
**Seen on the real library screen (phone size):** Goblet Squat, Kettlebell Halo, Zercher Squats, Front Barbell Squat, Barbell Hip Thrust, Straight-Arm Dumbbell Pullover, Kettlebell Sumo High Pull, Barbell Ab Rollout. The first Zercher bar ran through the shirt
there though the check passed (it reads the body as capsules); moved forward and seen again. The rest in stills only.
**Checks here:** types clean; near tests 2,077 passed, the library's own folder 36 passed; form 9, motion 14, gear 4, library 30/30. The arm-length guard caught rollouts whose arms had shortened; the bar rolls 8 to 12 cm further out for it.
`emptyHands.test.ts` (from the twenty-second entry) still allows 60: its limit should come down to 36, and it is an existing test file now.
**Sha:** 45a943187. **CI:** 0719fba23 green (types, lint, unit tests, headless suites, production build; read 2026-12-29 13:32Z).

## 2026-12-29, twenty-third entry: four floor loops

The spider crawl's planted hand and foot stay down while the body passes over them (the foot slid 43 cm, now 9; nothing goes through the floor). The tuck crunch's arms lie across the chest, not 9 cm into the floor. The groin
stretch's leg lifts clear before it opens. The seated calf stretch folds the resting hip less (40 -> 21 degrees past a person's range).
**Numbers changed.** Spider crawl 0.6 -> 0.9 s a step, both feet on one line 30 cm out (40 in front, 16 behind before).
**Lists:** form 304 -> 302; motion 58 -> 57; contact pass 197. Nothing raised, nothing added. **Seen** in stills only.
**Checks here:** types clean; near tests 2,077 passed; form 9, motion 14, gear 4, library 30/30. No existing test file edited.
**Sha:** dd382d321. **CI:** 85774ae6a green (read 2026-12-29).

**What is left on this lane, buildable without the owner:** 40-odd loops shown by approved exercises are still a little over one limit (`rank.ts`), most by 1 to 4 cm; 60 weighted exercises still show empty hands (`bare.ts`), most needing one weight
drawn in both hands or a bar across the body. **Waiting for a yes:** the five `CALMER` names (twentieth entry), the `g.pause()` line in two tests (nineteenth), merging `lane/finish-release` once #965 is in.

## 2026-12-29, twenty-second entry: the weights in the hands of 82 more exercises

**What a player notices.** 142 of the 335 approved exercises done with a barbell, dumbbells or a kettlebell were shown with empty, open hands: nearly every clean and snatch, the one-arm lifts, the good mornings, the reverse raises. Now 60 are.
The hands close round the weight and turn with it. A kettlebell travels a little further out from the body, and a snatched bar comes down in front of the face, not through it.

**What still shows none, and why:** one weight in both hands (goblet, halo, plié, single-dumbbell raise); a bar across the hips, knees or elbow crease (hip thrust, seated calf, Zercher); a bar run front to back or on a landmine; a hand flat on the
floor; lifts whose weight would touch the body or flick the arm (the two kettlebell jerks, double kettlebell snatch, clean from blocks, muscle snatch, one-arm upright row, front squats not tried). `scripts/probes/workout-moves/bare.ts` lists them.
This uses the switch the owner already said yes to (`library.heldGear`); no new switch.

**Numbers changed.** Kettlebell path 7 to 9 cm further out in the drive and the pull. Snatch hang and knee 4 to 8 cm higher and further out. Clean turnover's last elbow angle 86 -> 78 to 84 degrees in the power cleans. Palms-down bench
wrist curl +20/-40 -> -4/-68 degrees (the weight met the bench). `assumption:` the hand each weight is held with, read from which hand moves.

**Lists:** form 307 -> 304; motion 58; the gear check's own list unchanged, 237 loops and weights read (166 before). Nothing raised, nothing added.
**New test file:** `lib/babylon/library/emptyHands.test.ts` (2): at most 60 empty-handed, and that only goes down. This lane's own `exerciseStill.test.ts` caught a wrist curl made too short on the way.
**Seen on the real library screen (phone size):** Power Clean, Snatch, One-Arm Kettlebell Swings, Good Morning, One-Arm Dumbbell Row, Concentration Curls. The rest in stills only.
**Checks here:** types clean; near tests 2,076 passed, 1 failed (the known stall in `exerciseTurn.test.ts`, frame 127; passes alone); form 9, motion 14, gear 4, library 30/30. No existing test file edited.
**Sha:** dc4491c3d. **CI:** afd555198 green (types, lint, unit tests, headless suites, production build; read 2026-12-29).

## 2026-12-29, twenty-first entry: limbs out of the bench and the box, small foot drags

**What a player notices.** 25 loops, each shown by approved exercises. The free foot goes round the box, not through its corner (lateral box jump, stride jump crossover, single-leg push-off); arms and hands hang beside the bench, not in it
(incline front raise, lying dumbbell curl, wrist curls over a bench, kneeling triceps, bench leg raises and tucks, rollout from a bench, leg curl). Hops, butt kicks, knee and hip circles and the side long jump's walk back lift their feet.
Elbows and wrists that bent past a person's range are eased (elbow circles, dancer's stretch, lying machine squat).

**Lists:** form 318 -> 307, twelve of the rest milder; contact pass left out 197; motion 58. Nothing raised, nothing added.
**Numbers changed.** Supine one-arm throw 0.23 -> 0.30 s from the middle to the release; side long jump's way back in three side steps of 27 cm; lying machine squat's top 3 cm lower.
**New probe:** `scripts/probes/workout-moves/names.ts` (which approved exercises show a loop).
**Seen on the real library screen (phone size):** stride jump crossover, lateral box jump, incline front raise, lying dumbbell curl, wrist curl over a bench, rollout from a bench, kneeling triceps. The rest in stills only.
**Checks here:** types clean; near tests 2,077 passed; form 9, motion 14, gear 4, library 30/30. No existing test file edited.
**Sha:** 8014c0926. **CI:** dbf3a617a green (types, lint, unit tests, headless suites, production build; read 2026-12-29).

## 2026-12-29, twentieth entry: split lifts, jumps, sleds, crawls and standing hip work

**What a player notices.** Lifters come up out of a split one foot at a time (split clean, split snatch, clean and jerk, the two kettlebell split lifts). Jumps leave the floor cleanly (tuck, star, split jump, dumbbell vertical swing, kneeling
jump squat, clock push-up). The backward sled walks and the bear, leopard and crab crawls travel, each hand and foot set down once (they slid up to 34 cm on the spot, and the crawling hands went 10 to 15 cm into the floor).
The standing hip machines, the quad stretch and the thigh machines no longer scrape a foot along the floor. The upper back lies ON its roller (it hung about 20 cm over it).

**Numbers changed.** Split recovery 0.6 to 0.9 s -> 0.95 to 1.0 s. Sleds 1.4 s on the spot -> 4.8 s, four steps back and four forward. Crawls 1.4 s -> 4.9 s, two steps out and two back; leopard step 24 -> 20 cm, crab 20 -> 13.
Clock push-up 1.25 -> 1.2 s a rep. Kneeling jump squat landing 40 -> 34 cm wide. Thigh machines: feet 9 cm off the floor.
`assumption:` the thigh machine's feet ride on its foot rests (not drawn).

**Lists:** form 335 -> 318; contact pass left out 200 -> 197; motion 58. Nothing raised, nothing added.
**New:** test file `exerciseGround.test.ts` (10; 8 fail on the code before), probe `scripts/probes/workout-moves/rank.ts` (the loops with a fault, most-shown first).

**Held back, needs a yes (an existing test file would change).** Five repairs work but make planted hands or feet travel less than half of what they did, which the form check refuses unless the loop is named in its `CALMER` list, inside
`scripts/library-clip-form-tests.ts`: `ex_handstand_pushup` (its hands hang 17 cm over the floor at the top), `ex_hamstring_smr`, `ex_quad_smr`, `ex_upper_back_smr` (the feet), `ex_bridge_sl`. The loops are as they were.
Exact question: **may those five names be added to the `CALMER` list, so that planted hands and feet can stay planted?**
**Seen on the real library screen (phone size):** bear crawl, backward drag, clean and jerk, kneeling jump squat, thigh abductor, rhomboid roll. The rest in stills only.
**Checks here:** types clean; near tests 2,077 passed; form 9, motion 14, gear 4, library 30/30. Two existing tests caught pops in the sprint and the kettlebell split jerk: the sprint is as it was, the split step back to its height.
**Sha:** 1c928172e. **CI:** 5a85a0cfc: 1 of 39,109 unit tests failed, not from this lane: `lib/reminders/send.test.ts`, "off unless the switch is on and all three key settings are sound". It makes a random key each run, and about 1 in 300 comes out 31 bytes long,
which `lib/reminders/config.ts` refuses (66 of 20,000 measured here). For the reminders lane: pad a short key there as 4b295f849 did where it is used, or fix the key in the test. The next commits run the same code.

## 2026-12-29, overlap with #965 (`claude/bold-mayer-in5glq`, "Exercise clips round 2"), read at 27a9b0f08

Open, not merged into `lane/finish-release` yet. It is not merged here either: the user's standing rule for this lane is no merge, so that step waits for their yes.
- **Left to #965, not to be redone here:** its 16 loops, and every flow that goes through the squat, spider lunge or cossack poses (its form list changes there too). The "most-used flows" phase is dropped from this lane.
- **Changed by both:** one loop, `ex_lateral_skip`. The two versions have not been measured against each other yet.
- **A trial merge (nothing written) clashes in three files:** `exerciseSignature.ts`, `library-clip-form-allowlist.ts`, `library-clip-quality-allowlist.ts`. The code clash is to be settled by measuring the lateral skip; the form list by its own `--write`.
  The motion list has no `--write`: take off it every line either branch took off, lower the ceiling to the count, and run the check. Neither list is raised.

## 2026-12-29, nineteenth entry: the carries walk, two frozen wrist curls, jumps that leave the floor

**What a player notices.** The Farmer's Walk, the Rickshaw Carry and the Yoke Walk really walk: four short steps forward and four back, each foot put down once. Before, the farmer's walk slid its feet 40 cm a step on the spot, and
the **yoke walk stood dead still**. The seated barbell wrist curls (palms up and palms down, six approved exercises) **bend the wrist again**: they had been frozen since the hands were turned round the bar (this lane's own fault,
from the weights-in-the-hands work). Palms down, the pause is now at the top of the lift. The bench dip's heels stay on the floor.
Also cleaner, though no approved exercise shows them yet: squat thrust, burpee, power layup, catch-and-shoot hop, pull-up jumper, double broad jump and the other carries (feet leave and meet the floor over their own spot).

**How two frozen loops got past the checks.** The form and motion checks look for slides, sinks and jumps, and a body that stands still has none. New probe `scripts/probes/workout-moves/still.ts <0..2>` lists every loop that does not move
(1,052 looked at: only holds, a balance and the stomach vacuum are left). New test file `lib/babylon/anim/authored/exerciseStill.test.ts` (14): against the code before this entry 9 of the 14 fail. No existing test file was edited.

**Numbers changed.** Carries: 1.2 to 1.4 s on the spot -> 4.8 s, steps of 34 cm, half a second each. Bench dip feet 66 -> 62 cm out. Squat thrust and burpee: feet back in 0.47 s (was 0.41). Power layup stance 44 -> 38 cm wide.
`assumption:` a carry walks back the way it came, backwards, as the walking lunge already does here; a turn would need its own loop.

**Lists:** form 345 -> 335 loops, two of the rest milder; contact pass left out 201 -> 200; motion 58. Nothing raised, nothing added.
**Seen on the real library screen (phone size):** Farmer's Walk, Yoke Walk, Rickshaw Carry, both barbell wrist curls, Bench Dips. The rest in stills only.
**Not done:** the farmer's walk, yoke and rickshaw show no load in the hands.
**Checks here:** types clean; form 9, motion 14, gear 4, library 30/30; near tests 2,066 passed, 1 failed (see next line; it passes alone, 3 of 3). An existing test caught the first squat-thrust repair (the knee at 6.3 m/s, limit 6): the loop was slowed.
**A test that can fail on a busy machine:** `exerciseTurn.test.ts` and `exerciseRun.test.ts` (this lane's, already pushed) read a clip that is still playing, so a stall of a quarter second moves the pose on past the frame asked for and one
frame can fail (reproduced with a 250 ms stall; with the clip paused it passes). The cure is one `g.pause()` in each and loosens nothing. Not done: existing test files are not to be edited without a yes.
**Sha:** a344f1687. **CI:** 4fc997e99 green (types, lint, unit tests, headless suites, production build; read 2026-12-29).

## 2026-12-29, eighteenth entry: the direction-change drills

**What a player notices.** The 5-10-5 shuttle and the slide-run-slide really run now: real steps off the pushing foot, the arms turned with the body (they reached across the trunk, because the body was turned and the arms were not), the hand
straight down to the line and up off it, and a squared-up moment in the middle of the turn instead of a knee bent sideways. In the T drill every short step leaves the floor.
Shuttle: feet 39 -> 18 cm of slide, no sideways knee (25 degrees before). Slide-run-slide 24 -> 20, nothing through the floor. T drill 68 -> 33.

**Lists:** form 345 loops, three of them milder; motion 60 -> 58 (both running drills are off it); contact pass left out 202 -> 201. Nothing raised, nothing added.
**New test file:** `lib/babylon/anim/authored/exerciseTurn.test.ts` (2). It fails when the arms are not turned with the body. No existing test file was edited.
**Tuned numbers, from -> to (flag):** the shuttle takes 4.0 -> 6.5 s and the slide-run-slide about a second longer: a stride is 0.30 s, it was 0.20.

**Sha:** 145b53358. **CI:** 424daa765 green (types, lint, unit tests, headless suites, production build; read 2026-12-29).

## 2026-12-29, seventeenth entry: the stops, and arms that swing across from the legs

**What a player notices.** In the sprint start and the decel to stick the arm in front was on the same side as the leg in front; nobody runs like that. Now it is the arm across from it, in the jump stop too. The steps of all three push off
their own spots: decel to stick 16 -> 8 cm of slide, jump stop 16 -> 5. The three-step decel carries the planting foot out and sets it down: 46 -> 12 cm, nothing through the floor (18 cm before), no sideways knee, no arm whip.

**How.** One shared running step in two keys (`exerciseSignature.ts` stepDown, stepOff). The three-step decel is back on the floor-contact pass (`exerciseKeep.ts` 203 -> 202).
**Lists:** form 345 (three lines down), motion 61 -> 60. Nothing raised, nothing added.
**New test file:** `lib/babylon/anim/authored/exerciseRun.test.ts` (3): the hand in front is across from the foot in front. It fails with the old arms. No existing test file was edited.
**Tuned numbers, from -> to (flag):** decel to stick lands at 1.15 -> 1.46 s, jump stop 1.08 -> 1.48 s, the three-step decel's plant 0.70 -> 0.74 s.
**Rules from here (owner's coordinator, 2026-12-29):** no merges into this branch either; new features ship off; existing test files stay as they are.

**Sha:** e2fc8b3c7. **CI:** all green on 0632917b8, the build included.

## 2026-12-29, sixteenth entry: the sprint start, the approach jumps, and 21 loops back on the floor-contact pass

**What a player notices.** The two-point start's drive steps push off their own spots (a foot was dragged 57 cm and went 14 cm through the floor: 7 cm and none now). The two-step approach jump: 29 -> 8 cm of slide, no jerk; the three-step
24 -> 6. The sled push 32 -> 6. The barbell cleans, snatches and the clean and press, and the wall drive, are clean. The lateral bound is framed as a travelling loop, wide enough to keep the head in.

**How.** 21 loops no longer need to be left out of the contact pass (`exerciseKeep.ts` 224 -> 203): the two-point start by its new steps, the other 20 as they are. Each was compared with itself fault by fault: none worse, eight better.
**Lists:** form 351 -> 345, motion 61. Nothing raised, nothing added.
**Tuned numbers, from -> to (flag):** the two-point start's last drive step lands at 1.35 -> 1.46 s.

**Sha:** d673ae881. **CI:** all green on 08e0b6fb2, the build included.

## 2026-12-29, fifteenth entry: Neck Press lights the neck and is for adults only; Leg Lift lights the abs

Owner, 2026-12-29: both muscle labels, and Neck Press adults only (18+). In `scripts/library/ownerEntries.ts` and the two seed files. Neck Press: chest, shoulders, triceps -> neck. Leg Lift: glutes, hamstrings -> abs, still open
to everyone. Under 18, or with no birth year, Neck Press is not in the search, the library page, today's plan, an import or a built program (the library's own `youthOk` rule, as for the other neck exercises).
New test file `lib/library/ownerEntries.test.ts`. On this branch only.

**Sha:** 1a4fa5c12. **CI:** all green on 4f68f2e24, the build included.

## 2026-12-29, fourteenth entry: jumps leave the floor and land where they stand

**What a player notices.** In the jumps the pushing foot leaves from its spot and the landing foot comes down on its own; before, both were dragged along the floor. Lateral bound 67 -> 5 cm, split jump 15 -> 9, tuck jump 15 -> 11, star jump
12 -> 9, single-leg hop and stick 19 -> 10, lateral skip 21 -> 13. The single-leg jump and the open book are clean. In the standing hip lifts the free foot hangs clear of the floor: flexion clean, extension 38 -> 18,
adduction 30 -> 15, abduction 24 -> 22.

**Lists:** form 354 -> 351, motion 62 -> 61 (the lateral skip). Nothing raised, nothing added.
**Tuned numbers, from -> to (flag):** the lateral bound's hips at the top of the flight 6 -> 26 cm over standing (it was a slide, now it is a bound); the lateral skip's 10 -> 14 cm.

**Sha:** 0b8d97133. **CI:** all green on 84968687b, the build included.

## 2026-12-29, thirteenth entry: 13 demos repaired, 10 much better

**What a player notices.** Feet, hands and benches where they belong in demos people see often. Now clean on both bodies: the vertical jump and the single-leg RDL (the free toe scraped the floor), the supported single-leg RDL,
the box jump (a jerk stepping down), the drop landing (the foot went 11 cm through the box), the single-leg pogo, the lateral step and stick, the hands-elevated pike push-up (the hands were 15 cm in the bench), the hack
squat, the standing leg curl, the calf and piriformis rolls, lying face down. Much less, still listed: the split jump's slide 53 -> 15 cm, the prone Y-T's hands 91 -> 16 cm, the pogos and lateral hops 9-22 -> 4-6 cm, the dot
drill 30 -> 10 cm, the Copenhagen raise.

**Lists:** form 367 -> 354 loops; motion 62; contact pass left out 224. Nothing raised, nothing added.
**Tuned numbers, from -> to (flag):** box jump 3.6 -> 3.82 s to the last step down; the Copenhagen's bench 46 -> 41 cm; the wrist curl's bench is its own, 26 cm deep instead of 34.
**Changed guard (flag).** The calf roll is on the guard's list of loops that move less on purpose: the hands stay planted and the body rolls over them; they slid 14 cm along the floor.

**Sha:** c28a74e71. **CI:** all green on faf600018, the build included.

## 2026-12-29, twelfth entry: 11 more have a demo (93 -> 82), and why the rest keep the cue card

**What a player notices.** Ring dips, skating, sledgehammer swings, the lying bent-leg groin stretch, the side-lying floor stretch, the chest stretch and the balance on the ball, the ball torso rotation (and the
medicine-ball full twist), the lying quad stretch, the bench sprint. 8 new loops in `exerciseGymRest.ts`; three entries use a loop already here.

**Checked.** The 8 loops are clean on both bodies in both loop guards, no list grew, the weights guard passes, all 8 seen on the real screen at phone size. The ring dip's head was out of the picture there: it now has the bar dip's camera.
**assumption:** the lying quad stretch is done alone (the seed's has a partner); the bench sprint is the stride jump crossover; the medicine-ball full twist is shown without its partner.

**The 82 left** are, by what they lack: a partner (seated and lying glute, groin, hamstring and shoulder stretches); a machine or ball that has to move with the body (elliptical, stairs, ball pull-in, ball leg curl,
suspension straps, sled harness, tire, rope); one bell passed or held in ways no loop has yet (figure 8, get-ups, windmill variants, open-palm cleans); running and jumping drills over a distance (carioca, starts, bounds).
The cue card is the honest answer for the first two until the stage can move what it draws.
**Found (settled by the owner 2026-12-31: a loaded carry; a machine):** Conan's Wheel is a loaded carry with an ab wheel's words; Barbell Hack Squat is a bar held behind the legs with a machine's words. The owner's call, as Neck Press and Leg Lift were.

**Sha:** d2a73eb53. **CI:** all green on 64e7b966a, the build included.

## 2026-12-29, eleventh entry: 20 more approved exercises have a demo (113 -> 93 without one)

**What a player notices.** The glute-ham raise, the bodyweight triceps press on a bar, the depth jump (two entries), the jerk balance, the decline pullover, the decline press to skull crusher, the high-bench curl, the lying
two-arm throw, foam rolling for the shins, the foot and the neck, hugging the ball, the back raise over the ball, the stomach vacuum and the seated biceps stretch. 15 new loops (`exerciseGymRest.ts`; the jerk balance in
`exerciseOly.ts`, the depth jump in `exerciseSignature.ts`). Five more are a loop already here: the cable incline triceps extension, the calf-machine shrug, the leverage deadlift, the log lift, the plate hand squeeze.

**Checked.** All 15 clean on both bodies in both loop guards, no list grew, the weights guard passes; 15 of the 20 looked at on the real screen (7 at phone size, 8 at computer size).
**assumption:** the depth jump leap is the depth jump; the log lift is the clean and press; the leverage deadlift is the trap-bar one (the handles at the sides).
**Not drawn:** the thrown ball, the log, the plates.

**Sha:** c0df46110. **CI:** all green on 1bcd2c5ae, the build included.

## 2026-12-29, tenth entry: Neck Press and Leg Lift are what the owner says they are

Owner, 2026-12-29: **Neck Press** is standing, an upright isometric press with the hand against the head and the neck neutral. **Leg Lift** is lying on the back, a straight-leg raise with the lower back flat on the
floor. Wellness wording only.

**What a player notices.** Neck Press showed the cue card and told people to press a bar overhead; it now shows one hand, then the other, held against a still head, and says so. Leg Lift showed a standing leg curl with a
crunch's words; it now lies down and raises both straight legs (new loop `ex_leg_raise_floor`), and says so.

**Where.** `scripts/library/ownerEntries.ts` holds both, so a re-import of the seed keeps them; `apply-coach-muscles.ts` wrote them into the two seed files. Neck Press also moved from the overhead presses to the neck family
and lost its barbell, so no plan or search offers it as a press. The seed's photo link is dropped on both: it shows the other movement.

**assumption:** the hand goes to the side of the head, one side at a time, 2 x 10 s (was 4 x 6-8 with a bar); the leg lift raises both legs together.
**Answered 2026-12-29, see the fifteenth entry.** Was: Neck Press still lights the chest, shoulders and triceps, and Leg Lift the glutes and hamstrings. The like exercises already approved light the
neck, and the abs. Neck Press is also still open to young players, where the other neck exercises are adults only.

**Changed tests (flag).** `search.test.ts` used Decline Reverse Crunch as its exercise with no demo (red on e8fb49948: it has one since the ninth entry); now Suspended Reverse Crunch, with one more check. `generator.test.ts`
lets these two entries carry the owner's words.

**Sha:** cc7a1150d. **CI:** all green on 9e8ab51df, the build included.

## 2026-12-29, ninth entry: 31 more approved exercises have a demo (146 -> 115 without one)

**What a player notices.** On an exercise ball: the crunch, the crunch with the legs on it, the hip bridge, the push-up. The bike, the recumbent bike, the rower and the trail run. The dip machine, the reverse
pec deck, the one-hand hang and chin-up, the squat jerk, the clean-grip front squat, the Jefferson squat, the barbell rear-delt row, the press sit-up, the decline reverse crunch, three neck lifts, four on the Smith
machine (pistol, toe raise, hip raise, leg press), the donkey calf raise, the reverse hyperextension, the calf stretch on the forearms, and two one-arm kettlebell presses. Film: `workout-moves-film/4-new-lifts.jpg`
(it replaces the earlier batch's sheet, which is in git at 48321d878). 27 new loops, `exerciseGymMore.ts`.

**Order.** No coach plan or template names any of the 146, so "most used in plans" could not rank them; the most common gym lifts went first. (assumption)

**Found on the real screen, now held by a test.** The new loops passed every test and stood still in the browser: they were not rows of `authored/index.ts` authoredBuilders, the list the stage builds from.
`demo.test.ts` now fails when a loop a rule names, or any exercise loop, is not one.

**Checked.** All 27 are clean on both bodies in both loop guards, with no line added to a list; the weights guard passes with the new pairs; 18 were looked at on the real screen (12 at computer size, 6 at phone size).
**Changed test (flag).** `demo.test.ts` said the clean-grip front squat shows the cue card, because the clean's rack was no pose yet. It is one now, so it expects the loop.
**assumption:** the kettlebell military press to the side and the para press are the one-arm press from the shoulder; the donkey calf raise is shown with no partner.
**Not drawn:** the machines' handles, the ball and seat as they roll or slide (so the ball pull-in and the ball leg curl keep the cue card), the bar of the Jefferson squat, the clean-grip front squat and the Smith lifts.

**Sha:** 98e989e56. **CI:** one unit test red of 38,694 (the search test's example, repaired in the tenth entry); types and lint green; headless suites and build did not run.

## 2026-12-29, eighth entry: the weights are in the hands (`library.heldGear` 1)

Owner, 2026-12-29: yes (docs/OWNER-DECISIONS.md on lane/decisions-1229, "Switch-ons", item 7). Default, panel row and docs changed together.

**What a player notices.** A barbell, dumbbell, kettlebell or cable lift shows its weight, held in closed fists, on phone and computer. Film: `workout-moves-film/5-gear-in-hands.jpg` (the real library screen).

**Every pair of loop and weight was measured on both bodies and looked at** (161 pairs, the female body in stills; twelve on the real screen at phone and computer size). Before the repairs 68 of 174 pairs went through
something. Repaired in the movement, so they are better without the weight too: weights at the sides hang clear of the thighs; the press starts at the collarbones and goes round the face; the clean and
snatch pulls pass in front of the hips; the seated and incline curls clear the bench; the walking lunge no longer glides back to its start on both feet.

**New guard** `scripts/library-gear-tests.ts` (18 s, runs in ci-suite): no weight more than 3 cm in the body, 2.5 in the bench, 1.5 in the floor; bars level; fists along the bar. Eleven pairs are
listed just over a limit (3.2 to 4.1 cm at a thigh or the head, and two bars that tip or turn because the exercise does). The list only shrinks.

**These show no weight, on purpose:**
- Eight loops (`heldGear.ts` GEARLESS): incline curl with a bar; chest-supported row with a bar; renegade row (dumbbells, kettlebells); kneeling jump squat with a bar; single-leg box squat (dumbbells, kettlebells); lateral step-down with dumbbells.
- Exercises whose own weight is another kind than the loop would draw (`heldGearKnob.ts`): rope and V-bar attachments; one weight held in both hands (overhead and goblet lifts, kettlebell deadlift); one-sided kettlebell
  carries and squats; the calf raise that stands on a dumbbell; neutral-grip cable lifts.

**The hash test** (`library-demo.lit.test.tsx`, PINNED_AT_ZERO) holds, unchanged, with both its switches set off by the test itself; a new test covers the switch on.

**Tuned numbers, from -> to:** press rack: hands 0 -> 7 cm outside the shoulders, 5 cm above -> 8 cm below them; the clean's rack 5 above -> 6 below; the walking lunge's way back 2.4 -> 4.0 s, in steps.
**Lists:** form 371 -> 367 loops, contact pass left out 227 -> 224, motion 62.

**Not checked:** phone frame time with the weights drawn (at most six small shapes, no texture, no file).
**Sha:** 55a6e7232, merged with lane/finish-release as c2bc71635. **CI:** all green on both and on fad010fb4: types, lint, unit tests, headless suites, production build (read 2026-12-29 02:37Z).

## 2026-12-29, seventh entry: merged with lane/finish-release; both lanes' loop repairs reconciled

**Please take this merge as it is; do not merge the exercise files by hand.** While this lane worked, eight batches of loop repairs landed on lane/finish-release. Seven files
conflicted, and 33 loops that each lane had made right were wrong together. Each was repaired and measured on both bodies.

**Both guards are better than on either side:** loops on the motion list 83 (finish-release) and 118 (this lane) -> **62**; loops over a form limit 381 -> **371**; loops without
the whole contact pass 228 -> 227. The other lane's 127 loop tests (`exerciseFixes3`, `exerciseFixes4`) pass.

**What a player notices.** Mountain climbers: the knee comes up under the chest without scraping the floor. Butt kicks: the heel goes back and then up. The sprint start: one foot down
at a time. The approach jump's knee drives straight up. World's Greatest Stretch: the other lane's loop, both sides (this lane's one-sided copy is gone).

**Tuned numbers, from -> to:** mountain climber 0.9 -> 1.2 s a pair; sprint on the spot 0.25 -> 0.27 s a step; butt-kick ankle 0.87 -> 0.84 m; barbell cleans and snatches keep their
feet on one spot (they stepped 4 cm wider); split jerks and snatches take 0.38 to 0.54 s to step into the split (0.22 to 0.26).

**Test changed (another lane's):** `exerciseFixes4.test.ts`, the kettlebell splits: "the largest pop is not at a leg" now counts only above 2.4 m/s. The feet step at 1.8 to 2.3 (limit
3.2, unchanged); the arms got quieter still, so a leg is the largest of small numbers.

**CI:** 48321d878 passed everything, the build too. This merge (d585e19b4): all green too, the build included.

## 2026-12-28, sixth entry: presses, rows and pulls handed in; nine more demos; the gear filmed

**What a player notices.** Nine more approved exercises have a demo: World's Greatest Stretch, frog hops, the crossover reverse lunge, the halo with overhead extension,
isometric wipers, the lying lateral raises, straight raises on the incline bench, bear crawl sled drags. **No demo yet: 155 -> 146** of the approved. In the
kettlebell deadlift and the sumo squat the hands no longer sink into the hips at the top.

**Films, all replaced (five, so older ones are joined):** 1 floor, squats, hinges, lunges; **2 presses, raises, rows, pulls (new)**; 3 steps, boxes, jumps, calves; 4 every new
loop; **5 bars, dumbbells and kettlebells in the hands**. Every family now has its sheet, today beside new.

**For the owner to decide (film 5):** should the demos show the bar, dumbbells or kettlebells? The knob is `library.heldGear`, 0 today; the film is at 1. Known limits: 11 to 25% of the hand's
skin overlaps the bar up close; one bell held in both hands is not drawn yet.

**Checks.** 1,001 loops, both bodies: lists unchanged (381 and 118). New probe `hips.ts`: how long a wrist is inside the hips; no loop made here is.

`assumption:` Bear Crawl Sled Drags shows the bear crawl (no sled is drawn); the frog hops are on the spot.

**CI on 48321d878:** everything passed, the build too.

## 2026-12-28, fifth entry: arms long again; 26 loops for approved exercises that had none

**Ship this one, not the four commits before it.** They bent straight arms: the lateral and front raises (nine loops) and the new deadlifts and dumbbell squats
held the elbows bent 45 to 55 degrees, because my hand positions stopped 14% short of the arm's length. No limit saw it; a picture did. They are
straight now, all the way through the raise (before this lane they were straight only at the two ends and folded half-way).

**What a player notices.** 33 more approved exercises show their demo: block cleans and snatches, the dumbbell clean, the seated good morning, the sissy
squat, the one-arm side deadlift, the yoke walk, stone, keg and sandbag loads, the triceps lifts behind the head and to the chin, the pulldown behind the
neck, neck holds, oblique crunches, butt-ups, body-ups and more. **Approved exercises with no demo: 188 -> 155** (`no-demo.ts` lists them).
Film: `workout-moves-film/4-new-lifts.jpg`.

**Checks.** All 993 loops, both bodies: none is further over a limit than its line on the list, and the lists did not grow (381 and 118). New check in `library-clip-form-tests.ts`: an arm that was long still gets
long (`library-clip-range.json` has the straightest each elbow got before this lane). Looked at in the real library screen in Chromium at phone size: four of
the new demos, no page error, no SKINNING STALL.

**Tuned numbers, from -> to:** raises: the hand 0.47 -> 0.54 from the shoulder (an arm is 0.546 in these numbers); the row's start the same; the deadlifts' arm 0.478 -> 0.54.

`assumption:` Smith Machine Hang Power Clean shows the free-bar one (same body, the bar's path a little straighter); Plate Twist shows the Russian twist, Plate Pinch the farmer's hold,
Reverse Plate Curls the reverse curl. The stone, keg and sandbag loads stop at the chest: no platform is drawn.

**Not checked:** phone frame time. The bench dip's top (150 degrees, was 178) and the clean's rack (elbows down, not high) could still be better.

**CI on bf8672169: everything passed, the build too. It can ship.**

## 2026-12-28, fourth entry: each lift shows its own demo; 25 new loops

**What a player notices.** A deadlift starts on the floor (ten approved deadlifts played a Romanian deadlift that stopped at the shins). Front, goblet,
dumbbell, sumo and box squats, hammer and reverse curls, close and wide push-ups, the close-grip bench and the barbell lunge each show themselves,
not their neighbour. The push press, the power jerk and the split jerk have a demo for the first time. Film: `workout-moves-film/5-new-lifts.jpg`.

**The mapping, read by hand:** all 664 approved exercises that had a demo, name by name against the loop. The 2,233 drafts follow the same rules (they are mostly the
same lifts with a pause, a slower way down or a hold); only the largest groups of their names were read. Wrong ones went to the right loop
(`lib/library/demo.ts`, the first block of `DEMO_RULES`). Three show the cue card now, because no loop is honest for them: Front Squat (Clean Grip),
Barbell Hack Squat, Reverse Machine Flyes. A band hip adduction showed the leg going out, not in: repaired.

**Approved exercises with no demo: 211 before, 188 now** (26 found a demo, 3 lost a wrong one). The rest need new loops; see "Next".

**New loops** (`exerciseStrength.ts`, `exerciseOly.ts`), clean on both guards on both bodies. The deadlift is worked out from the body's own lengths; its bar drifts 2 cm.

**Answered 2026-12-29, see the tenth entry.** Was: is "Neck Press" the bench press lowered to the neck, or a standing press? Its words say standing, its name says the bench. It
shows the cue card until then. "Leg Lift" has crunch words and a standing leg curl for a demo: not touched, someone should say what it is.

**Tests changed:** `demo.test.ts`: three lines said a goblet or front squat plays `ex_squat`; they name the new loops now, and a new test holds 14 of these pairs.
`assumption:` the lit muscles' timing on the new squats and push-ups is the timing of the loop they played before (`muscleTiming.ts`); which muscles light is unchanged.

**CI:** f4a3fa222 and 3d5034176 passed everything, the build too (do not ship them: bent arms, see the fifth entry).

## 2026-12-28, third entry: steps, boxes, jumps, the incline bench; the pulldown moves again

**What a player notices.** The incline bench holds the athlete's back (a board used to go through the chest in all seven incline loops). Stepping up, no
foot goes through the box; the step-down's heel reaches the floor, off a lower box. In every jump the arms swing down and through instead of
cutting past the shoulders. In a bridge the arms lie long on the floor. Film: `workout-moves-film/3-steps-boxes-benches.jpg`, `4-jumps-calves-floor.jpg`.

**All 942 loops, both bodies, same limits:** any fault 710 -> 382, worse than today on any fault: **0**. Foot slides 435 -> 302, hand slides 230 -> 157, through
the floor 544 -> 182, floats 82 -> 69, through a prop 56 -> 21, past range 425 -> 193, flips 24 -> 4, jerk 78 -> 31, seam 10 -> 9. Weighted by use 69% -> 26%; in the
plans 118 of 149 loops -> 55.

**Found by looking, not by the limits, and now each has a check** (`library-clip-form-tests.ts`): the second entry's version (334147a6c) froze the
**pulldown** and the seated bar twist, almost froze the bar side bend and halved the pogo's hop. "No movement" was on no list of faults. The guard now holds every
loop's hips, hands and feet to at least half of how far they went before (`library-clip-range.json`; eight loops travel less on purpose, each with
its reason). **Ship this version, not 334147a6c.** Also new: no body lies through its tilted pad.

**Tuned numbers, from -> to:** step-down box 40 -> 22 cm (a prop of its own, `lowbox`; the drop landing keeps 40) and 2.4 -> 2.8 s; step-up 3.2 -> 3.9 s, with knee drive 3.2 -> 4.7;
box jump starts 14 cm further from the box; double broad jump 5.6 -> 5.8 s, .24 s more on the ground between the jumps; jumps: the dip .08 s sooner, so the push takes .22 to .24 s;
box squat 5 cm higher (the hips were in the box); prone bench post 34 -> 14 cm wide (the thighs went through it).
`exerciseBody.ts` dense: the key half-way between two now swings the hand round the shoulder and turns the elbow half-way; it used to lift the hand 10 cm.
19 loops keep the old half-way key (`mid`), so `exerciseKeep.ts` went from 219 to 228 loops in the same hour it landed, and does not go up again.

**CI on 334147a6c:** type-check, lint and 36,394 unit tests passed, one failed: `library-demo.lit.test.tsx`, because the demo always handed the stage the
exercise's equipment (since 2c7d323aa). Repaired here: it does so only with `library.heldGear` on; the test is unchanged. The headless suites and the
build did not run there. **CI on this entry's commit:** result to follow here.

## 2026-12-28, second entry: the contact pass repaired; push-ups, planks, squats, hinges, lunges ready to ship

**Superseded by the third entry (do not ship 334147a6c on its own).** It ships on: these are repairs.
One new switch, `library.heldGear`, ships 0.

**What a player notices.** Push-up hands lie flat on the floor and stay there; the body is one straight line, down for a second and up a little
quicker. The incline and decline push-ups no longer sag. Squats reach parallel with the heels down. The deadlift's hips travel back and the bar goes
straight up and down. In a lunge both knees are square and the front shin is upright. Feet do not skate, toes do not go through the floor.
Film: `workout-moves-film/1-pushups-planks.jpg`, `2-squats-hinges-lunges.jpg` (today left, new right, the female body).

**Every one of the 942 loops, both bodies, one fixed set of limits (`scripts/probes/workout-moves/faults.py`), before and after:**

| Fault | Today | New | Worse than today |
|---|---|---|---|
| Any fault | 710 | 409 | **0** |
| Foot slides | 435 | 305 | 0 |
| Hand slides | 230 | 166 | 0 |
| Through the floor | 544 | 191 | 0 |
| Floats | 82 | 69 | 0 |
| Through a prop | 56 | 34 | 0 |
| Past range | 425 | 203 | 0 |
| Flips | 24 | 7 | 0 |
| Jerk | 78 | 44 | 0 |
| Seam jump | 10 | 9 | 0 |

Weighted by how often people meet them, faulty loops went from 69% to 31%. In the plans: 118 of 149 loops to 66. (The older table further down counts 715 and
160: it was read with a tighter wrist limit. This table is one reading of both versions with one set of limits.)

**What was wrong in the pass:** the toe's bend was switched on and off in one frame; two spots close together both claimed the foot; a free hand chose
palm or back frame by frame; the pass knew the soles, the palms and three eggs for a trunk, so nothing set down a body that the hip fix had lifted
2 cm (`exerciseSkin.ts` now holds the skin's measured outer points of both bodies). It also spreads out one-frame spikes, its own and the loops'.

**Loops that cannot take all of it yet** keep what they had: `exerciseKeep.ts`, 219 loops, 105 of them wholly as before (most are mobility flows). It is
measured (`keep.py`, `pick.sh`), not chosen by hand, and may only shrink.

**Tests.** New guard `scripts/library-clip-form-tests.ts` over every loop (fails without the pass; 40 s on four cores). `library-clip-quality`: 33 loops
came off its list (159 to 126), none was added; it now reads its two bodies side by side. Changed on purpose, please look:
- `exercise.test.ts`, the hinge: the head's travel is read from the hips (they now go back 20 cm; before, the bar swung 39 cm forward), and the hips must go back.
- `exercise.test.ts`, the split squat: the back foot is held to its ball, not its ankle; the ankle rolls over the ball as the hips go down.
- `exercise.test.ts`, the floor test: each frame is posed once instead of once a joint (99 s to 13 s), same assertions.
- The new straight-body check started at 18 degrees, a guess; the clapping push-up reads 18.3 as it leaves the floor, so it is 20.

**Tuned numbers in this entry, from -> to:** incline and decline push-up .92 s down/.18/1.1 up -> 1.0/.25/.75 with .4 rest (they came up slower than they went
down); shoulder tap and bear tap 1.6 -> 2.4 s; staggered push-up 4.4 -> 5.6 s (the hands change places one at a time); plank shoulder height .515 -> .533 m
(arms straight); burpee and squat thrust: the chest lower so the hands reach the floor (they hung 23 cm over it).

**Not checked:** a browser (the SKINNING STALL warning, the closed hands, the gear, a phone's frame time when a loop is built). With `library.heldGear`
at 1 the closed hand is tighter than the bar: 11 to 25% of the hand's skin is inside the bar's radius (`grip.ts`); to be judged on the film.
The good morning's hands still leave the head as the chest folds. That is first in the next batch.

**CI:** see the third entry.

---

The owner asked for the workout animations to be repaired, with form a coach could teach from. This file is all the next session needs: nothing
outside this branch reaches it. (First entry, kept for its findings; where it differs, the second entry above holds.)

## The job, as given

1. Measure every demo the app can show, then rank by what people see most and by how bad it is.
2. Known faults to include: push-up hands and feet; hands closing on bars; `components/library/exercise-stage.tsx` must await `readyCleanDemo(clip)`
   before `buildAuthoredClip` in the demo and muscle stages; the library's SKINNING STALL warning; exercises with a wrong or generic clip.
3. Repair the worst first, a family at a time: foot and hand locks, controlled down, brisk up, real pauses, clean seams. Use widely accepted
   coaching standards. Never quote or copy the owner's books. The muscle choices shown are the owner's: do not change them.
4. Add a guard test over every clip, with measured limits.
5. Hand in the ranked table first, then each family with one sheet, today beside new.

Decisions from the coordinator and `docs/OWNER-DECISIONS.md`: a plain fault is repaired and ships on, with a test that fails without it. A changed
style of a move the owner approved goes behind a new knob at 0. Failing demos may be repaired and missing loops authored. Edit clip data and its
helpers only: a fault rooted in the skeleton, the shared animation code or the foot planter is reported. The allowlist and `HIDDEN_DEMOS` only
shrink. Things held in the hand: "Yes, ball and bar first" (rig-adjacent, flag it). Physics Arena is frozen. No dependency, schema, PR, `main`,
deploy or force-push. Merge `origin/lane/finish-release` (never rebase) before the last push. New knobs are appended in `lib/feel-panel/knobs.ts` and
`knobs.test.ts`, and the lane/fel-quality-phase1 rows stay last in their groups. Find bones with `findBone` / `boneNode`, never an exact-match `find`.

## What was measured

`scripts/probes/workout-moves/measured.tsv` has one line for each of the 942 loops, most seen first. A cell is `today|first pass|latest`, the worst of
the two kit bodies.

- **today**: all 942 loops, before any change.
- **first pass**: all 942 loops, on an earlier state of this branch.
- **latest**: 472 loops only (parts 1 and 2 of 4), the run was stopped for this hand-off. A row whose last value is missing was not read again.
  After that run started, only the stage, the gear file and `SkinningGuard.ts` changed; no clip did.
- One limit moved between the readings: the wrist's range went from 88 to 100 degrees, because a loaded hand on the floor reads about 101. That
  flatters `over` in "latest" a little.

### Findings, today, all 942 loops

715 of 942 loops had at least one fault. Weighted by how often people meet them, that is 69%. The app's plans use 160 of the loops.

| Fault (limit) | Loops | Exercises (approved) | Loops in plans | Examples |
|---|---|---|---|---|
| Hand, foot or body through the floor (over 4 cm) | 552 | 1,028 (223) | 87 | push-up hands 15 cm, jump toes 11 cm |
| Planted foot slides (over 4 cm) | 440 | 882 (187) | 76 | jump 12 cm, incline push-up 12 cm, split squat 10 cm |
| Joint past human range (over 10 degrees) | 425 | 1,020 (228) | 57 | knee twisted sideways: squat 20, back squat 19 |
| Planted hand slides (over 3 cm) | 230 | 333 (50) | 15 | bridge 25 cm, push-up 9 cm |
| Floats when it should stand (over 0.25 s) | 83 | 107 (9) | 7 | door row 1.2 s, calf raise 0.7 s |
| Jerk between frames | 78 | 88 (42) | 26 | approach jump, set shot, box jump, snap down |
| Through the bench, box or wall (over 5 cm) | 56 | 280 (88) | 14 | step-down 20 cm, incline push-up hands 17 cm, bench press hips 9 cm |
| Elbow or knee flips (over 30 degrees a frame) | 24 | 39 (14) | 8 | shuttle 71, set shot 47 |
| Jump at the loop's seam (over 0.3 m/s) | 10 | 17 (1) | 1 | speed dribble 0.81 |

Also found: every standing lift had 29 degrees of knee bend; hinge bar path drifted 32 to 39 cm; pull-up grip width changed 23 cm; the back-squat bar
tilted 14 cm; hands were open on every bar.

### The same 472 loops, today to latest

| Fault | Today | First pass | Latest |
|---|---|---|---|
| Any fault | 360 | 282 | 246 |
| Through the floor | 285 | 116 | 106 |
| Foot slides | 223 | 183 | 152 |
| Past range | 208 | 130 | 102 |
| Hand slides | 116 | 91 | 91 |
| Through a prop | 29 | 29 | 21 |
| Flips | 10 | 11 | 11 |
| **Floats** | 37 | 58 | **67** |
| **Jerk** | 42 | 138 | **119** |
| **Seam jump** | 4 | 25 | **13** |

**Got worse: the last three rows.** The contact pass caused them. Fix them before anything ships.

### Exercises with no demo

2,132 of 5,026 library exercises have no demo (2,129 have no matching loop, 3 are hidden by `HIDDEN_DEMOS`). They show the cue card, not a wrong
clip. 211 of them are approved. The full list is `scripts/probes/workout-moves/no-demo.tsv`. By category: sport skill 985, strength 338, speed and
agility 254, plyometric 161, prehab 121, mobility 104, conditioning 76, core 52, power 35, recovery 6. Largest families: off-dribble shooting 198,
handle combos 187, sprint starts 60, soccer ball skills 58, finish series 56.

**Not checked: whether the 2,894 exercises that do have a demo have the right one.** Nobody has read that mapping yet.

## Done

- **Contact pass** (`lib/babylon/anim/authored/exerciseContact.ts`, called from `loop()` in `exerciseKit.ts`): runs once per loop when it is built. It
  locks planted feet and hands, keeps feet and trunk over the floor, lines the kneecap up with the knee's bend, straightens standing legs, and
  keeps a bar level with a fixed grip. `exerciseHold.ts` says which loop holds what and how the hand is turned.
- **Forms rewritten, looked at in pictures**: push-up and planks (one straight body worked out from its lengths), squat and back squat (parallel),
  hinge, forward and reverse lunge, split squat, bench press, curl, raises, row. In each one's last reading these had 0 to 2 cm of foot slide, no hand
  slide and no sideways knee; the push-up's forearm still dips 5 cm into the floor at the bottom. The bench press, bridge, floor press, dead bug and
  reverse lunge were read again on their own after the first pass (bench: hips 9 -> 1 cm in the bench; bridge: hand slide 25 -> 0 cm), so their
  rows in `measured.tsv` are older than the code.
- **SKINNING STALL**: each part of a kit body carries its own skeleton over the same nodes. The guard watched the body being drawn but read the first
  part's bones, so a healthy body could be called stalled and put on CPU skinning for good. `lib/babylon/anim/SkinningGuard.ts` (not a lane file, small and
  marked) now judges the biggest part by its own bones. The new test fails without it. **Not confirmed in a browser.**

## Half done

- **Hands closing** (`lib/babylon/library/heldGear.ts`): wired into the stage and seen working in the offline pictures. No unit test, never run in a browser.
- **Gear drawn in the hands** (bar, dumbbells, kettlebells): draws in the offline pictures. The code reads `library.heldGear` (0), but **the knob has no row
  yet** in `knobs.ts`, `knobs.test.ts` (it expects the group "Library · demo" to hold `library.musclesLit` alone) or `FEEL-PANEL.md`. No ball yet.
- **`readyCleanDemo` awaited** in `exercise-stage.tsx` for the demo and muscle stages: written, no test. At `anim.cleanClipsOn` 0 nothing changes. The
  226 cleaned demo files were made from the old loops, so at 1 they would replace repaired loops with old ones: they need baking again first.

## Next, in order

1. Fix what the contact pass made worse: jerk (set shot is old; wall drive 71, single-leg pogo 40, single-leg hop and stick 102, step-up 29, lunge 21),
   seam jumps (walking lunge 0.53, the `ex_flow_*` loops), floats (single-leg calf raise 1.2 s, layups; the female body's ankle may just miss the limit).
2. `ex_jab_crossover` fails `exerciseFixes.test.ts`: right foot 2.1 cm off at the seam, limit 2 cm. `ex_russian_twist` failed three tests in
   `exerciseFixes2.test.ts`: its cause (lying loops' floor hands overriding `rel` hands) is fixed and its motion is back, but the tests were not run again.
3. Read all 942 loops again, then work down `measured.tsv`: incline push-up (feet 15 cm, hands 17 cm in the bench, hips sag), bridge family hands,
   step-ups and step-downs (feet in the box: pass `stand` heights), carries, knee-to-wall hands through the wall, incline press and curl (body in the pad),
   box jump, set shot, snap down, approach jumps.
4. Check that each approved exercise shows the right loop. Then tempo (`ex_pushup` is now 1.0 s down, 0.25 held, 0.75 up, 0.4 rest: confirm that
   `ISO_HOLD_SEC` and `hold:` in `lib/library/demo.ts` still land in the bottom hold) and left/right sides.
5. The knob row, tests for `settle`, `holdOf` and `closeHand`, and the guard `scripts/library-clip-form-tests.ts` with a list that only shrinks.
   Take repaired loops off `scripts/library-clip-quality-allowlist.ts`.
6. One browser job: hands, gear, console clean of SKINNING STALL, on a phone profile.
7. A row for the lane in `docs/LANES.md`. Near tests, `tsc`, and CI on GitHub. (`tsc` at the hand-off: one error,
   `lib/nexus-studio/catalog.ts` missing a file under `public/` that this machine's light checkout leaves out. No error in this lane's files.)

## Files touched

- New: `clipForm.ts` (the form reader), `exerciseContact.ts`, `exerciseHold.ts` in `lib/babylon/anim/authored/`; `lib/babylon/library/heldGear.ts`;
  `scripts/probes/library-audit/form-*` and `usage.ts`; `scripts/probes/workout-moves/`.
- Clip data: `exerciseKit.ts`, `exercise.ts`, `exerciseBody.ts`, `exerciseFamilies9.ts`, `11`, `12`, `exerciseProps.ts`, `exerciseVariants.ts`, `exerciseWarmup.ts`.
- Stage: `components/library/exercise-stage.tsx` and one prop in `library-demo.tsx`.
- Outside the lane: `lib/babylon/anim/SkinningGuard.ts` and its test.

Tuned numbers, from -> to: push-up down/hold/up/rest .9/.15/.8/.35 -> 1.0/.25/.75/.4 s; squat depth `hipsY` -.40 -> -.46; back squat -.38 -> -.46; lunge step
.62 -> .82 m; stance `z` .08 -> .045; bench bar's lowest wrist height .70 -> .605 m; curl top 1.34 -> 1.33 m high, .20 -> .17 m out. Why: parallel depth, square
knees, the bar to the chest, straight standing legs. `pivotFix` now runs on every loop; it was opt-in.

## Running the probes (from `FEL-full-app`)

The probes need `public/models/fel-hero.glb` and `public/models/candidates/fel-kit-{male,female}.glb`, which are in the repo.

    scripts/probes/workout-moves/all.sh /tmp/wm new           # whole library and the ranked list
    npx tsx scripts/probes/library-audit/form-read.ts - ex_squat ex_lunge
    npx tsx scripts/probes/library-audit/form-sheet.ts /tmp/a.bin female ex_squat_bar:5@bar ex_curl:5@dumbbells
    python3 scripts/probes/library-audit/form-raster.py /tmp/a.bin /tmp/a.jpg cols=5 cell=300 yaw=60
    scripts/probes/workout-moves/look.sh /tmp/top.jpg 1 45 3  # the 45 most seen loops, three pictures each

`form-raster.py` needs numpy and Pillow. For "today" beside "new", check out 1ff390fa1 in a second worktree and copy the form-* probes there.

## Traps

- The frame above the hips carries the importer's mirror. `settle` works inside that frame; check handedness by a sign test, never by reasoning.
- A lying loop's base pose carries `hands` on the floor, and `rel` overrides them. Read `rel` first.
- The stage draws the body's +x at -x.
- About 10 to 15% of each shoe's vertices follow the other foot, in both kits, so shoes smear when the feet part. That is the body file's fault,
  not a clip's, and nobody has been asked to fix it. The form reader leaves those vertices out.
- `git stash` is shared by every worktree and can take the sparse checkout's files away. Do not use it.

## Open questions for the owner

None blocks the work. When a film exists: should the bar and dumbbells be drawn by default (`library.heldGear` to 1)?

## 2026-12-31, the machine's own movement, and the long band

**The owner's words.** "Yes it's a loaded carry" (Conan's Wheel). "No it's a machine" (Barbell Hack Squat). "Make all the movements accurate to the type of machines they'd use." "A pjf band with an anchor point or
partner should be most of our database."

**What a player notices.** The 171 exercises shown with a machine, a cable, a sled or a strongman's implement are now joined to it: the guided bar runs on its rails, the cable comes from its pulley (low, chest or high), the
pads and handles move with the body, the sled follows its straps, the tire tips. 24 new loops (`exerciseMachines.ts`). 14 entries say what their machine is, not another movement (`scripts/library/machineEntries.ts`).
The exercise sheet has "Band + anchor" and "Band + partner" where a long band suits the exercise, with a line on how to set it up, and the demo plays that way. The library's equipment filter has "Long band + anchor or partner".

**Where it lives.** `lib/library/rigs.ts` (what is drawn: data), `lib/babylon/library/rigDraw.ts` (draws it and carries it with the body), `lib/library/longBand.ts` (the band ways, by family), `components/library/band-ways.tsx`.
Drawn by the same knob as the weights (`library.heldGear`, 1). No new switch.

**How much a band does.** 57% of the 873 exercises shown and 71% of all 5,026 (`scripts/probes/workout-moves/band-cover.ts`). Not offered: stretches, foam rolling, box and depth jumps, the Olympic lifts, wrist and neck work, cardio machines.

**assumption:** the library was not copied out again as 3,500 band entries; each exercise carries its band way. No brand is named in what a player reads. The Barbell Hack Squat's barbell is the plates the machine is loaded with (equipment: machine, plate).
Drag Curl was tagged a sled: it is a barbell curl. The tire is let down again so the loop closes. Pulley heights, handle places and all new wording are first values, for the owner's eye.

**Left.** Five cable exercises still have no demo: the Bosu ball crunch with side bends, the incline pushdown, the judo flip, the Russian twist, the one-arm high-pulley side bend. The partner is a plain figure that stands still.

**See it.** `scripts/probes/workout-moves/sheet.sh out.jpg 6 55 '#leg-press:3' '#barbell-squat:3!partner'`; `machines.ts` lists every machine exercise with its loop and rig; `form-one.ts <clip>` reads one loop against the form guard.
