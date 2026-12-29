# The exercise library against the anatomy bar

Audit date 2026-12-26. Branch `worktree-agent-a16fbc2c9d0f6bb7b` (merged up to `claude/bold-mayer-in5glq`).

The owner asked: are we beating the leading anatomy-and-exercise app yet? That app is a **quality bar only**. Nothing of
it is copied: no names, art, layouts, text or look. Every number below was measured on this tree with the rigs in
`scripts/probes/library-audit/`. Where something was not measured, it says so.

## The honest answer

**No. FEL is behind the bar in five of its six areas and level in one.** The parts are better than the screens show:
5,026 exercises, 942 authored 3D loops on the player's own body, a search that survives typos and everyday words, and a
plain-words Ask with a safety line. But an athlete sees 873 of those exercises, as a wall of text tiles with no picture.
The muscle view is painted zones on a body standing still, not on the movement. There is no skeleton, no layer peel, no
anatomy explorer, no anatomy theory, no bookmarks and no history. Nothing held in the hand is drawn, so 1,113 basketball
entries and every dumbbell and barbell lift are done with empty hands. 173 of the 942 loops fail a basic motion check.
FEL is ahead on one thing the bar cannot do: the demo is your own athlete, and it can connect to camera grading,
programmes and the game. That lead is real but mostly not wired into the library yet.

## 1. What exists, counted

Run: `npx tsx scripts/probes/library-audit/counts.ts`.

| Thing | Count |
|---|---|
| Exercises in the data files | 5,026 (2,571 base movements + 2,455 variations) |
| Approved, so an athlete can see them | 873 (all from the public-domain seed list, words by FEL) |
| Drafts waiting for review | 4,153 (all FEL-authored) |
| Exercises with a moving 3D demo | 2,897 (57.6%); of approved ones 664 of 873 (76.1%) |
| Authored loops | 942 builders; 919 used by an entry; 59 play for no entry |
| Most shared loops | squat 99 entries, hinge 84, curl 69, press 55 |
| Exercises with video footage | 0 |
| Muscle names | 28, all 28 painted as zones on the body |
| Main muscle listed | 100% of entries; other muscles 88.0% |
| Setup, cues, mistakes | 100% of entries; mean 2.94 cues and 2.11 mistakes each |
| Easier version / harder version linked | 57.6% / 40.9%; either 67.0%; broken links 0 |
| Cautions | 18.4% of entries |
| Other names (aliases) | 2.1% of entries |
| A source link | 17.4% of entries |
| Mapped to a camera-graded movement | 727 (hinge 258, squat 219, lunge 173, push-up 77) |

Demo coverage by type: strength 83.8%, recovery 82.4%, power 78.4%, trunk 77.0%, mobility 74.1%, conditioning 38.2%,
prehab 36.6%, plyometric 27.1%, sport skill 24.1%, speed and agility 15.1%.

**The words are thinner than the counts say.** 14,753 cue lines are 1,942 different lines. 10,617 mistake lines are 327
different lines. 5,026 setups are 933 different setups. The text is honest but templated by family.

**Props.** 188 loops draw a prop, from 52 kinds, and all of them are furniture: benches, boxes, bars to hang from, pads,
walls, rollers. **No hand-held implement is drawn at all.** Basketball: 1,113 entries, 289 loops, 0 with a ball. Cone:
637 entries, 0 drawn. Medicine ball: 84 entries, 0 drawn. No dumbbell, barbell, kettlebell or band is drawn either.

**Not in the code at all:** bookmarks, favourites, recently viewed, recommendations, thumbnails, a type chip
(one-joint or many-joint, cardio, stretch), a body-area chip on the row.

### Search

Run: `npx tsx scripts/probes/library-audit/search-quality.ts`. 48 everyday queries, about 3.9 ms each.

- Whole library: 47 of 48 found. Typos 6 of 6. Body parts 8 of 8.
- What an athlete gets (approved only): 41 of 48. Zero results for **burpee, nordic, jumping jacks, bulgarian** and
  "jump higher". Wrong results for "ball handling". "get faster" misses in both.

The search engine is good. The athlete's shelf is what fails it.

### Motion quality of every loop

Run: `npx tsx scripts/probes/library-audit/clip-quality.ts`. Every loop, male and female kit body, about 3 minutes. It
reuses the measures in `lib/babylon/anim/authored/exerciseFixes.test.ts` and adds four more. The probe was checked
against a known control first: on the tree before this week's fixes it flags all five known-bad clips (preacher curl,
one-arm preacher curl, machine triceps, kneeling rock, jab crossover) and passes the squat; on today's tree all five pass.

| Check | Loops failing |
|---|---|
| Clean on both bodies | **769 of 942 (81.6%)** |
| Fail at least one check | **173** |
| One-frame speed spike ("pop") | 60 |
| Hand or elbow inside the trunk | 52 |
| Foot-planter drags a body that is lying or kneeling | 55 |
| Hand inside the head | 7 |
| Legs through each other | 6 |
| Loop does not close / does not build / wanders off a pad | 0 / 0 / 0 |

204 exercises with a demo sit on a failing loop, 64 of them approved. 312 exercises use a loop outside this sweep (court
and game clips); **those were not measured.**

The numbers are candidates until a picture agrees. 39 of the worst were then played on the real stage and photographed
(`scripts/probes/visual-pass/stage-strips.mts`); the stage controls read clean (squat pop 0.98 m/s, loop join 0.011 m).

**Worst 20, ordered by how sure the fault is.**

Seen in the pictures (certain):

1. `ex_decline_skull_one` — the body arches in a high bridge off the bench instead of lying on it.
2. `ex_situp` — the legs are thrown at the loop join: 0.276 m jump on the stage. 2 approved entries.
3. `ex_russian_twist` — 0.336 m jump at the loop join; hands inside the trunk 51% of the loop. Approved.
4. `ex_heel_touch` — 0.259 m jump at the loop join; hands inside the trunk 50%. Approved.
5. `ex_side_bend` — one hand buried through the hip, the other arm tucked into the torso. Approved.
6. `ex_shotput_standing` and its five stance variants — the hand goes into the belly (19% of the loop).
7. `ex_quad_t_rot` — the hand merges into the head (37%).
8. `ex_backtoss_standing` — the hands cross through the head; no ball is drawn. 1 approved entry.
9. `ex_situp_34` — hands inside the trunk 68%, inside the head 24%.
10. `ex_landmine_180` — hands inside the trunk 44%; unreadable with no bar drawn. Approved.

Measured on the stage, needs the owner's eye in motion:

11. `ex_slide_run_slide` — 0.153 m jump at the loop join.
12. `ex_shuttle_5105` — 0.104 m jump at the join; leg spike 11.3 m/s.
13. `ex_power_layup` — 0.079 m jump at the join; no ball.
14. `ex_burpee` — spike 12.0 m/s.
15. `ex_butt_kick_one` — toe spike 12.1 m/s. Approved.
16. `ex_snap_down` — spike 11.8 m/s.
17. `ex_rebound_chin` — spike 10.6 m/s; no entry uses it.
18. `ex_split_jump` — 0.041 m join; hands inside the trunk 15%. 2 approved entries.
19. `ex_combo_cross_between` — spike 5.9 m/s; unreadable with no ball.
20. `ex_groiner` — spike 5.8 m/s; planter drift 0.18 m.

Flags that the pictures did **not** support, so they are not on the list: `ex_copenhagen_knee`, `ex_dancer_stretch` and
`ex_iron_cross_stretch` (legs are meant to be stacked or crossed), `ex_seat_twist` and `ex_rope_crunch_kneel` (hands are
meant to be at the head), `ex_kneeling_reach_rock` and `ex_flow_dog_spider_inchworm` (read fine in stills). The checks
over-report on crossed-leg and hands-on-head poses; the gate in phase 3 needs an allowlist with a reason per clip.

Most jump "pops" are hands at 15 to 19 m/s in the arm swing. They look plausible in stills. Whether they flick in motion
is the owner's eye, not a number.

### The motion guard and the fix list (slice 3, 2026-12-26)

`npx tsx scripts/library-clip-quality-tests.ts` now runs in the CI suite. It reads every loop on both kit bodies with the
audit's measures (moved to `lib/babylon/anim/authored/clipQuality.ts`) and fails on any failing loop that is not on
`scripts/library-clip-quality-allowlist.ts`. That list can only shrink: a fixed loop must come off it, a listed loop may
not get worse, and nothing may be added. Cold it takes about 2.5 minutes (CI allows 10; nothing is sampled); on the same
machine a loop whose keys have not changed is not read again (about 20 seconds).

**False positives fixed by rule, not by a list.** The first checks counted every frame a wrist was near the skull or two
leg bones were near each other, so a hand held at the head and legs held crossed read as faults. The measure now counts a
near frame only when the limb is passing (moving against the other faster than 0.3 m/s) or buried (wrist under 3.5 cm
from the skull's centre, leg bones under 2 cm apart). 173 failing loops became **164**. Cleared: the five poses the audit
named (`ex_copenhagen_knee`, `ex_dancer_stretch`, `ex_iron_cross_stretch`, `ex_seat_twist`, `ex_rope_crunch_kneel`) and
four more of the same two kinds (`ex_copenhagen_raise_knee`, `ex_hip_adduction_stand`, `ex_rope_crunch_twist`,
`ex_quad_t_rot`). Two things to know:

- `ex_quad_t_rot` was on the audit's picture-certain list ("the hand merges into the head"). By the numbers it is the same
  held pose as the seat twist the audit cleared (wrist 4.0 cm from the skull's centre against 4.8 cm). I opened the
  audit's frames again: the hand does sink into the head on one frame. **The guard cannot see it**; it stays on the fix
  list below as a picture finding. No approved exercise plays it.
- `ex_kneeling_reach_rock` and `ex_flow_dog_spider_inchworm` (read fine in stills) still fail, on the planter check, not
  on a pose check. See class D.
- The four extra cleared loops were not photographed by me. `assumption:` they are poses like the five that were.

**Controls.** The squat passes on both bodies. On the tree before 2026-12-26's fixes the same measure fails all five
fixed loops (preacher curl and one-arm preacher curl: elbow wanders 0.37 m; machine triceps 0.19 m; kneeling rock:
planter 0.12 to 0.16 m; jab crossover: arm in the trunk 10%); on today's tree all five pass. The guard also puts one
fault of each kind into the squat's own frames on every run and checks that each is seen, and that a held hand and held
crossed legs are not.

**The fix list, grouped for approval by defect class.** 164 loops; 58 approved exercises play one of them. The per-loop
line (what fails, the reading, the likely cause) is the allowlist file. "Likely" means read from the numbers and the
builder code; only the rows marked *seen* were confirmed in a picture.

| Class | Loops | Likely root cause | Where the fix lives |
|---|---|---|---|
| A. Arm or hand inside the trunk | 45 | A hand or elbow IK target keyed inside the body (hand target inside trunk). *Seen*: sit-up, 3/4 sit-up, russian twist, heel touch, side bend, shot put, landmine 180, back toss. | Authored clip data (the pose's `hands` / `rel` targets and poles). |
| A2. Resting arm 1 cm inside the trunk line, whole loop | 7 | A held arm keyed at 6.3 to 7.0 cm from the spine line against a 7 cm gate. Borderline; may be a pose. `ex_decline_skull_one`'s real fault (the body bridges off the bench, *seen*) is not one this guard measures. | Needs a picture each before any change. |
| B. One-frame pop, arm swing | 26 | Key spacing: the arms go from low to overhead between two keys a few frames apart (hands at 10 to 19 m/s). Plausible in stills. | Authored key times, if the owner's eye says they flick. |
| B2. One-frame pop, feet and knees | 18 | Key spacing: a foot target changes sides inside one or two frames. | Authored key times. |
| B3. One-frame pop, elbow | 16 | Elbow pole: the pole flips side between two keys, so the elbow jumps while the hand barely moves (the preacher curl's class). | Authored poles. |
| C. Limb through limb | 2 | `ex_leg_raise_side`: the swinging leg is keyed across the standing leg (bones 2 mm apart). `ex_backtoss_standing`: the wrists pass through the skull (*seen*). | Authored targets. |
| D. Foot planter would drag a foot (body down) | 55 | Planter band: on a lying, kneeling or all-fours loop an ankle sits in the planter's contact band while the clip slides it. **Root cause is shared code** (the planter has no notion of a floor loop), so I stopped on this class. Not confirmed on the stage; the two the audit photographed read fine. | The planter or the stage (not authored data). Owner decision. |
| E. Loop-join jump on the stage | 3+ | Sit-up 0.276 m, russian twist 0.336 m, heel touch 0.259 m at the join **on the stage**, but every loop's keys close exactly (seam 0.000 m on all 942). So the jump is most likely added after the keys, by the stage's shared layers (not traced). | Likely shared code. Not attempted; needs tracing on the stage first. |
| Picture only | 1 | `ex_quad_t_rot`, above. | Authored hand target. |

Order inside each class: loops an approved exercise plays first, worst reading first (the allowlist file is in that order
within a class). Loops per class:

- **A:** `ex_shuttle_5105`, `ex_db_vertical_swing`, `ex_box_pushoff`, `ex_stride_jump`, `ex_situp_34`, `ex_russian_twist`, `ex_heel_touch`, `ex_seat_side_bend`, `ex_landmine_180`, `ex_rope_crunch_stand`, `ex_rope_crunch_seat`, `ex_side_bend`, `ex_bear_tap`, `ex_situp`, `ex_turn_stop`, `ex_stretch_side_reach`, `ex_shotput_standing`, `ex_shotput_tk`, `ex_shotput_hk`, `ex_shotput_split`, `ex_shotput_stepin`, `ex_shotput_single`, `ex_open_book_rock`, `ex_scoop_tk`, `ex_scoop_hk`, `ex_chop_hk`, `ex_chop_standing`, `ex_split_jump`, `ex_scoop_standing`, `ex_scoop_split`, `ex_scoop_stepin`, `ex_scoop_single`, `ex_sidetoss_standing`, `ex_sidetoss_tk`, `ex_sidetoss_hk`, `ex_sidetoss_split`, `ex_sidetoss_stepin`, `ex_sidetoss_single`, `ex_arm_swing_up`, `ex_lift_hk`, `ex_lift_standing`, `ex_stretch_reach_up`, `ex_stride_jump_cross`, `ex_band_shoulder_sink`, `ex_backtoss_standing`
- **A2:** `ex_decline_skull_one`, `ex_decline_fly_one`, `ex_side_quad`, `ex_pos_side`, `ex_pos_clamshell`, `ex_pos_sideraise`, `ex_pos_sideer`
- **B:** `ex_rebound_chin`, `ex_approach_jump_two_step`, `ex_broad_jump_double`, `ex_snap_down`, `ex_approach_two`, `ex_approach_jump_one_step`, `ex_approach_one`, `ex_approach_jump_three_step`, `ex_box_jump`, `ex_launch`, `ex_squat_jump_stick`, `ex_wake_up`, `ex_broad_jump_stick`, `ex_approach_jump_one_foot`, `ex_burpee`, `ex_box_jump_lat`, `ex_spiderman_lunge_walk`, `ex_power_layup`, `ex_combo_cross_between`, `ex_drop_landing`, `ex_cross_layup`, `ex_dead_bug_press`, `ex_rip_through`, `ex_db_vertical_swing`, `ex_box_pushoff`, `ex_stride_jump`
- **B2:** `ex_butt_kick_one`, `ex_slide_run_slide`, `ex_mountain_climber`, `ex_squat_thrust`, `ex_butt_kicks`, `ex_fast_skip`, `ex_circle_hip`, `ex_bb_split_snatch`, `ex_sprint_spot`, `ex_rope_highknee`, `ex_two_point_start`, `ex_kb_split_jerk_one`, `ex_jump_stop`, `ex_change_pace_dribble`, `ex_kb_split_snatch_one`, `ex_lateral_skip`, `ex_speed_layup`, `ex_shuttle_5105`
- **B3:** `ex_lateral_hop_stick`, `ex_bb_clean`, `ex_sl_hop_stick`, `ex_bb_power_clean`, `ex_bb_clean_press`, `ex_bb_clean_jerk`, `ex_bb_split_clean`, `ex_combo_between_behind`, `ex_fast_leg`, `ex_kb_snatch_one`, `ex_kb_snatch_two`, `ex_kb_clean_one`, `ex_kb_clean_two`, `ex_kb_clean_jerk_one`, `ex_kb_dead_clean`, `ex_bb_power_snatch`
- **D:** `ex_flow_dog_spider_inchworm`, `ex_flow_fold_inchworm_spider`, `ex_kneeling_reach_rock`, `ex_flow_inchworm_spider_lowlunge`, `ex_flow_inchworm_spider_squat`, `ex_flow_halfsplit_spider_inchworm`, `ex_flow_dog_spider_lowlunge`, `ex_flow_dog_spider_squat`, `ex_flow_dog_spider_lizard`, `ex_flow_butterfly_ninety_kneel`, `ex_flow_butterfly_ninety_pigeon`, `ex_flow_butterfly_ninety_shinbox`, `ex_lying_leg_out`, `ex_flow_pigeon_child`, `ex_flow_pigeon_child_thread`, `ex_flow_inchworm_spider_lizard`, `ex_flow_frog_squat_spider`, `ex_flow_butterfly_squat_spider`, `ex_flow_cossack_squat_spider`, `ex_flow_cobra_child_pigeon`, `ex_flow_child_pigeon_lizard`, `ex_pushup_t`, `ex_flow_bear_inchworm_spider`, `ex_flow_ninety_butterfly_squat`, `ex_flow_fold_squat_spider`, `ex_flow_halfsplit_spider_squat`, `ex_flow_lowlunge_spider_squat`, `ex_flow_couch_lowlunge_spider`, `ex_flow_couch_lowlunge_kneel`, `ex_flow_frog_butterfly_ninety`, `ex_flow_lizard_spider_squat`, `ex_groiner`, `ex_flow_squat_spider`, `ex_flow_child_pigeon_ninety`, `ex_flow_halfsplit_kneel_ninety`, `ex_flow_dog_pigeon_ninety`, `ex_flow_lowlunge_kneel_ninety`, `ex_flow_inchworm_spider`, `ex_flow_pigeon_ninety_shinbox`, `ex_flow_lizard_pigeon_ninety`, `ex_upper_back_smr`, `ex_flow_kneel_ninety_pigeon`, `ex_flow_cobra_child`, `ex_flow_cobra_child_thread`, `ex_flow_cobra_child_frog`, `ex_flow_butterfly_ninety`, `ex_flow_fold_squat_frog`, `ex_flow_frog_child_pigeon`, `ex_flow_catcamel_child_pigeon`, `ex_flow_bear_child_pigeon`, `ex_flow_bear_child_cobra`, `ex_flow_catcamel_child_cobra`, `ex_flow_ninety_pigeon`, `ex_flow_couch_lowlunge`, `ex_slider_curl`

**Unreadable only because the ball or bar is not drawn** (left on the list for the hand-held equipment work; fixing the
hands first would be guessing where the ball is): the six shot puts, the six scoop tosses, the six side tosses,
`ex_backtoss_standing`, `ex_landmine_180`, `ex_chop_hk`, `ex_chop_standing`, `ex_lift_hk`, `ex_lift_standing`,
`ex_rope_crunch_stand`, `ex_rope_crunch_seat`, `ex_rebound_chin`, `ex_power_layup`, `ex_cross_layup`, `ex_speed_layup`,
`ex_combo_cross_between`, `ex_combo_between_behind`, `ex_rip_through`, `ex_change_pace_dribble`, and the barbell and
kettlebell cleans and snatches in B3 (a bar would also show whether the elbow jump is real).

**Hidden until fixed (owner, 2026-12-26).** Loops broken beyond doubt in pictures draw no demo (`lib/library/demo.ts`
`HIDDEN_DEMOS`); their exercises show the cue card, with words and muscles unchanged. The list began with seven loops
(8 approved exercises). Five were fixed the same day, so it holds **two** now, both waiting for the ball and the bar:
`ex_landmine_180` and `ex_backtoss_standing` (2 approved exercises).

**Fixed, batch 1 (2026-12-26): five loops, 6 approved exercises.** Before and after on the real stage, male kit body;
the sheet was opened (`fix-A-before-after.png`).

| Loop | Defect and cause | Before | After |
|---|---|---|---|
| `ex_situp` | Crossed wrists keyed inside the chest. Feet at the planter band's edge: knee thrown at the loop join. | arm in trunk 26%; join jump 0.276 m; 4.3 m/s | 0%; 0.001 m; 1.2 m/s |
| `ex_situp_34` | Same builder. | arm in trunk 68% | 0% |
| `ex_russian_twist` | The trunk turned AWAY from the hands (mirror sign), dragging the trailing arm through the chest. Same feet. | 51%; join jump 0.336 m; 5.0 m/s | 0%; 0.001 m; 1.0 m/s |
| `ex_heel_touch` | The resting hand keyed on the midline, inside the belly. Same feet. | 50%; join jump 0.259 m; 3.4 m/s | 0%; 0.000 m; 0.9 m/s |
| `ex_side_bend` | The trunk leaned AWAY from the weighted hand (mirror sign): wrist through the hip. Free hand tucked in the belly. | 32%, wrist 4.1 cm from the spine line | 0%, 15 cm |

Two things this batch found that change the table above:

- **Class E's cause is the planter band, and it has a fix in authored data.** The lying base pose (`SUPINE`) rests its
  ankles at 0.095 m, half a centimetre over the planter's contact band (0.09 m). On the stage an ankle dips in, the planter
  takes the foot as stood on, and the knee is thrown at the loop join. Resting the feet 2 cm higher (what the knee rock's
  fix did) removed the jump on all three loops measured. **Every other loop built on `SUPINE` has the same resting ankle and
  was not filmed**; the motion guard cannot see this fault (the keys are clean), so it needs a stage pass, not the guard.
- **A mirror sign is a cause inside class A.** Two of the five turned or leaned the trunk the wrong way for the hands.
  The other twisting and side-bending loops in A (`ex_seat_side_bend`, `ex_stretch_side_reach`, the chops, lifts, tosses
  and `ex_landmine_180`) should be read for the same sign before their hand targets are moved.
- One reading got worse and is for the owner's eye: the side bend's drawn loop seam is 0.042 m at the right toe (0.003 m
  before). The feet look planted in the stills.


### Screens

Run: `npx tsx scripts/probes/library-audit/screens.mts <out>` (the real library screen, with the library API answered by
the real search code) and `scripts/probes/visual-pass/screens-static.mts`. 19 library scenes at 390x844 and 1440x900,
plus /train, /learn, the Playbook and the programme builder. All were opened. 0 page errors, 0 sideways overflow, 0 text
under 12 px.

What the pictures show:

- **Library home** is an A-to-Z grid of text tiles: name, the word "Demo", level. First tile "3/4 Sit-Up". No picture,
  no rows, nothing chosen for the athlete.
- **Search** works as you type; "deadlfit" shows "Showing results for deadlift"; "abs" finds trunk work. No-result
  state is one line of text with no suggestion.
- **Filters** open as six groups of small chips with counts. On a phone 76 of them are under the 44 px touch size.
- **Ask** reads a sentence back as removable chips, and a pain question gets a plain "not a clinician" line first.
- **Exercise detail** is a sheet: Demo / Muscles tabs, the athlete on a stage, main muscle chip, three cues, one
  "Try it" button, then setup, mistakes with fixes, dose, source. Clean and on the type scale.
- **Muscles** is a grey body standing still with gold and cyan zones, Front / Back, and a legend. It reads well. It is
  not the movement and not anatomy.
- **Bench press** is pressed with empty hands. The goblet squat holds nothing.
- **Loading** is an empty panel with "Loading your athlete..." for 10 to 14 seconds on this box.
- **Desktop** is the phone column centred in a 1440 px page; two thirds of the screen is empty.
- **/train** and **/learn** are in the house style: one hero, one main action, the three-tab bar.

Raw colours and hand-set sizes still in library files: `library-browser.tsx` 4 hex / 14 px sizes, `library-demo.tsx`
6 / 21, `library-review.tsx` 8 / 17, `exercise-sheet.tsx` 1 / 0.

### Theory and sources

- The Playbook (the owner's book): 10 chapters, 119 sections, 11,137 words, with drills attached. Four paragraphs carry
  citation-like marks; `lib/education/furtherReading.ts` holds one book citation.
- Knowledge cards: 12 packs of 16 = 192 cards, every one with a `source` line. 16 are health.
- **None of the bar's theory exists:** no kinesiology, no anatomical terms, no origin and insertion, no research
  summaries with citations.

## 2. Scorecard

| # | Bar area | What FEL has today (measured) | Verdict |
|---|---|---|---|
| 1 | Home feed of card rows | One A-to-Z grid of text tiles. No rows, pictures, bookmarks, progress or "for you". | **Behind** |
| 2 | Exercise list with search and filter | Search 47/48 on the whole library, 41/48 on the athlete's shelf; typos and everyday words work; six filter groups with counts; plain-words Ask. Rows have no thumbnail, no type chip, no body chip, no bookmark. 873 of 5,026 visible. | **Behind** on rows and shelf, **ahead** on search and Ask |
| 3 | Demo with an anatomical figure beside footage | 3D demo on your own athlete for 57.6% of entries. Muscles as painted zones on a still body. No skeleton. 0 videos. No hand-held equipment. 173 of 942 loops fail a check. | **Behind** |
| 4 | Free-rotate 3D anatomy model | Drag-to-turn body with 28 zones and Front / Back. No layers, no skeleton or joints, no tap, no search, no focus, no peel. | **Far behind** |
| 5 | Theory | The owner's Playbook (11,137 words) and 192 sourced cards. No anatomy or kinesiology content, no cited research summaries. | **Behind** |
| 6 | Training tab, one look, one tab bar | /train with a daily drill, four signature programmes, a programme builder; one dark theme, one cyan action colour, one three-tab bar; 0 overflow, 0 small text. Filter chips too small to tap; desktop unused. | **Level** |

## 3. Where FEL can be ahead

Works today:

- **The demo is your own athlete.** Body, face and clothes are the player's. The bar shows a stock figure.
- **Search and Ask.** Typo-tolerant, everyday words, and a sentence read back as chips with a safety line.
- **"Try it" starts a session** for that one exercise from the sheet.
- **Camera grading exists**: Mirror at `/play/mirror` grades squat, lunge, hinge, push-up, press row and jump live, and
  there is a Quick Screen. Outputs are labelled estimates. Under-18s get no camera.
- **A daily drill chosen from your lowest score**, four signature programmes, and a programme builder from one sentence.
- **Every entry has an easier or harder neighbour** in 67% of cases, with 0 broken links.
- **A theory course that ends in drills** (the Playbook), which the bar does not have.

Partial or switched off, so not counted:

- The library does not link to the camera. 727 entries map to a graded movement; only the coach's form review uses it.
- Readiness is for verified adults only. The "Trained today" line waits on `TRAINING_DAYS_ENABLED` (off).
- The Mirror's thresholds are still marked proposed, pending the owner.
- Workouts tied to game modes: not measured in this audit.
- 4,153 drafts, including most sport-skill work, are invisible to athletes.

## 4. The build order

Fixed by the owner's decision card of 2026-12-26 (`docs/OWNER-DECISIONS.md`): demos show both the lit avatar and a
peel to an anatomy figure; an explorer where tapping a muscle opens its exercises; knowledge drafted with sources and
approved before it is public; footage only as coach-attached clips; the library is built first.

Sizes: S = one agent session, M = two to four, L = five or more. Every slice is original design on FEL's own design
system and kits (`STYLE_GUIDE.md`, `components/library/look.ts`), which is phase (f) running through all of them: the
library files come off raw hex and hand-set sizes as each is touched.

**Slices 1 and 3 can start now with no further owner input.** Slice 1 is first in the order.

### Slice 1. Muscles lit on your own athlete while it moves

- What: the 28 painted zones (`lib/babylon/creator/paint/bodyChart.ts`, `lib/babylon/library/anatomyLook.ts`) shown on
  the body during the loop, not on a still stand. A "Muscles" toggle on the demo; clothes dim or come off as now.
- Data: already there (main muscle 100%, others 88%). Art: none.
- Blender here: nothing needed. Art agent: nothing needed.
- Size S to M. Risk **MEDIUM** (the demo stage; no rig or clip change).
- Behind a switch: yes, a tuning knob defaulting off until the owner has seen it.
- Limit to say plainly: zones are painted areas of skin, not muscle shapes. It lights the right region; it is not anatomy.

### Slice 2. Peel to a muscle-and-skeleton figure

- What: one tap swaps the athlete for an anatomy figure doing the same loop on the same 22 bones.
- Art needed: a skeleton mesh and a muscle layer, skinned to the kit rig. **Neither is in the repo** (`public/` has no
  anatomy mesh; the credits list bodies, skins, hair, clothes and a face rig only).
- Blender here (bpy 5.3.1) can make: a placeholder figure by cutting the kit body into the 28 zones as separate shells,
  and a simple skeleton from generated bone shapes fitted to the rig. Enough to build and test the peel, the layers
  and the picking. Not good enough to ship as "anatomy".
- Art agent must make: the real figure. Anatomically shaped muscles and bones, original, skinned to the kit rig.
- Size M for the code and placeholder, L for the art. Risk **RIG-ADJACENT** (a new skinned mesh on the shared skeleton).
- Behind a switch: yes, off until the real figure lands. Waits on owner decision 1.

### Slice 3. A quality gate over every loop

- What: `clip-quality.ts` becomes a `scripts/*-tests.ts` guard. The 173 failing loops go on an allowlist, each with its
  reading and a reason. A new or changed loop that fails is red. The allowlist may only shrink.
- Then fix in order: the ten picture-certain clips, the stage loop-join jumps, the pops the owner marks in motion.
  Extend the sweep to the 312 entries on court and game clips that were not measured.
- Hand-held equipment (bar, dumbbell, kettlebell, ball, band, cone): simple original shapes Blender here can make;
  attaching them to hands is **RIG-ADJACENT** and waits on owner decision 3.
- Size S for the gate, L for the fixes. Risk **LOW** for the gate; **RIG-ADJACENT** for each clip fix (flag every one).
- Behind a switch: not needed for the gate. Hiding a broken demo from athletes is owner decision 8.

### Slice 4. Home, list, search, filters, bookmarks, history

- What: a home of rows in FEL's own words (continue, saved, picked for you, by body area, by sport); rows with a still
  picture of the demo, a type chip, a body-area chip and a save mark; filter chips at touch size; a no-result state
  that suggests; a desktop layout that uses the width.
- Data needed: a thumbnail per loop (rendered by the existing stage rig, no art); a type field. `assumption:` type can
  be derived from the movement pattern and how many muscles are listed, then spot-checked; it is not in the data today.
- Recommendations from history and, for verified adults, readiness. No new service.
- Size L. Risk **LOW to MEDIUM**.
- Behind a switch: the new home, yes. Bookmarks and history wait on owner decision 4 (where an under-18's list lives).
- **Decided (owner, 2026-12-26): "Device only for under-18s, account for adults."** Bookmarks and viewing history are
  kept on the device only for a player under 18 or of unknown age, and on the account for a verified adult. Not built yet.
  The words on the chips and rows wait on owner decision 9.

### Slice 5. Exercise detail

- What: cues, mistakes with fixes, muscles, easier and harder versions as tappable cards, the camera door for the 727
  mapped movements, and a place for a coach's own clip.
- Data: cue and mistake lines need de-templating (1,942 different cues across 5,026 entries); that is slice 7's
  approval flow, not an agent rewrite.
- Coach clips need upload, storage and review before anyone else sees them: owner decision 5. No footage otherwise.
- Size M. Risk **MEDIUM**. Camera door and coach clips each behind a switch.

### Slice 6. The 3D explorer

- What: spin the figure, toggle muscles / skeleton / joints, peel layers, search a muscle, focus, undo, and tap a
  muscle to open its exercises (the muscle-to-exercise index already exists in the search engine).
- Art: the slice 2 figure, with each muscle a separate pickable piece. Placeholder from Blender here; real one from the
  art agent.
- Size L. Risk **MEDIUM** (new screen; no shared rig change beyond slice 2).
- Behind a switch: yes, a closed room until the real figure lands.

### Slice 7. Sourced theory with an approval gate

- What: a content type for theory lessons, terms, per-muscle pages (where it starts, where it ends, what it does) and
  research summaries. Each claim carries a source. Status draft / approved; **drafts never render to the public**, with
  a guard test that fails if they could.
- Generated from structured data, safely: which exercises train a muscle, easier and harder ladders, equipment lists.
- Drafted by an agent with sources, approved by the owner or a coach: anatomy facts, terms, research summaries, new cues.
- Never written by an agent: the owner's story and the Playbook's voice.
- Cautions built in: no diagnosis or treatment claims; pain questions keep the "not a clinician" line; under-18
  content stays within the existing youth rules; every lesson shows its sources and its reviewer.
- Size M for the type, gate and review screen; L and ongoing for content. Risk **LOW** for the code. The content risk
  is being wrong, which is why nothing is public unapproved. Waits on owner decision 7 for the reviewer.

## 5. Decisions only the owner can make

1. **Where the anatomy figure comes from.** The researched open source (Z-Anatomy / BodyParts3D) is share-alike, which
   may bind FEL's own art. *Recommend:* the art agent builds an original figure FEL owns outright; Blender here makes
   the placeholder so slices 2 and 6 are not blocked.
2. **Approving the 4,153 drafts.** Athletes see 17% of the library and miss burpee, nordic, jumping jacks and
   bulgarian. *Recommend:* approve in batches by family, clean-loop strength and conditioning first.
3. **Drawing hand-held equipment.** *Recommend:* yes, simple original shapes, ball and bar first.
4. **Where bookmarks and history are kept.** *Recommend:* on the device only for under-18s, on the account for adults.
   **Decided (owner, 2026-12-26): "Device only for under-18s, account for adults."**
5. **Coach-attached clips.** Storage is a new cost, and footage can show minors. *Recommend:* visible only to that
   coach's own athletes until reviewed; no clip showing an under-18 without guardian consent; storage choice is yours.
6. **A camera door from the library** for the 727 mapped exercises. *Recommend:* adults only, labelled an estimate,
   after you sign off the Mirror's proposed thresholds.
7. **Who approves training knowledge.** *Recommend:* you plus one named, qualified coach; no injury or treatment content.
8. **Broken demos on approved exercises.** 64 approved entries sit on a failing loop. *Recommend:* hide the demo on the
   picture-certain ones (situp, russian twist, heel touch, side bend, landmine 180, standing back toss) until fixed.
9. **The words on screen** for row names, type chips and layer names. Agents do not name these. *Recommend:* I propose
   a list in FEL's voice for you to edit.

## 6. Not measured

- How many drafts are approved in the production database. 873 is the data files' count. `assumption:` production
  matches the files.
- The 312 entries whose demo is a court or game clip.
- How pops and loop joins look in continuous play; stage readings were taken while scrubbing.
- Speed on a real phone. The 10 to 14 second demo load is this box under heavy load.
- Workouts tied to game modes, and whether the Mirror's grades are accurate.
- Picture sheets `worst-01` to `worst-04` and `worst-10` were made but not opened; clips 11 to 17 and 20 above rest on
  stage numbers and four earlier spot pictures.
- No vitest or ci-suite run (the task's gate was `tsc --noEmit`, which is clean).

## 7. Rig faults found on the way (not product code, not fixed)

- `scripts/probes/_library-anatomy.mts`: the `ui` and `ttfc` jobs looked for `card-link-<tab>`, which no longer exists.
  Changed 2026-12-26 to open the tile and press the sheet's own tab. **Not run since the change.**
- `scripts/probes/visual-pass/screens-static.mts`: the `programs` page error (`process.cwd is not a function`) is fixed
  (2026-12-26, picture opened: the page draws). The `library` shot is **still blank** there; use
  `scripts/probes/library-audit/screens.mts` for the library.
- ~~`clip-quality.ts` flags crossed-leg and hands-on-head poses as faults~~ Fixed 2026-12-26 by the held-or-through rule
  (see "The motion guard and the fix list").

### Fixed, batch 2: the lying base pose (2026-12-27)

`scripts/probes/library-audit/band-read.ts` reads every loop where the body is down (268 loops) against the planter's contact
band on both kit bodies. 23 of them rested an ankle within 1.5 cm over the band without being planted in the headless rig. On
the real stage six of those threw a knee at the loop join; the rest read clean (join 0.000 to 0.002 m).

| Loop | Stage join before | after |
| --- | --- | --- |
| ex_crunch | 0.272 m | 0.001 |
| ex_crunch_overhead | 0.267 | 0.001 |
| ex_crunch_weight | 0.262 | 0.001 |
| ex_breathe_supine | 0.265 | 0.001 |
| ex_floor_press_alt | 0.470 | 0.001 |
| ex_supine_throw_one | 0.078 | 0.001 |

Fix: resting ankles from `ANKLE` to `ANKLE + 0.02` in `SUPINE` (exerciseFloor.ts), the crunch, overhead crunch and weighted
crunch builders, and `FLOOR_BASE` (exerciseFamilies7.ts). Also moved by the base pose, already clean and still clean:
ex_pos_supine, ex_supine_chest_throw, ex_ham_leg_up, ex_floor_press_one. Held by `exerciseFixes2.test.ts`.

**The motion guard still cannot see this fault.** No headless number separates the six from the seventeen that read clean
(ex_floor_press rests at 0.095 and is clean; ex_crunch at 0.094 is not): it depends on the stage body and the planter running
live. The stage sweep (`stage-strips.mts`, field `drawnSeamM`) is the measure. Still resting within 1.5 cm of the band and
clean on stage today: ex_floor_press, ex_pos_lizard, ex_pos_pike, ex_pos_straddle, ex_adductor_squeeze, ex_piriformis_smr,
ex_frog_situp, ex_leg_over_floor_press, ex_dead_bug. Not measured on stage: ex_copenhagen_raise_knee, ex_dancer_stretch,
ex_iron_cross_stretch and the side-lying poses (0.097). ex_spider_crawl is a different fault (stage slide 1.3 m).

### Class D, planter drag (55 loops): evidence for the owner, no change made

Owner: "Fix clips only; bring me the planter evidence."

1. **It is not the band-edge issue.** In all 55 the ankle is well inside the band (lowest ankle 0.026 to 0.087 m) for 5% to 100%
   of the loop, because the foot or shin really is on the floor: kneeling, pigeon, ninety-ninety, low lunge, spider. Raising
   an ankle 2 cm would lift a foot that should be down.
2. **What goes wrong.** The planter decides "stood on" from ankle height and speed alone. In a floor flow the leg is laid down,
   then slid to the next position. The planter pins the ankle where it first rested and holds it until it has drifted 0.32 m
   (`maxDrift`), then lets go. The guard measures 0.11 to 0.32 m of that drag.
3. **The stage disagrees with the guard on some.** Ten sampled on the real stage: four drag badly (ex_pushup_t 1.49 m,
   ex_flow_dog_spider_inchworm 0.74, ex_kneeling_reach_rock 0.53, ex_upper_back_smr 0.43), six read clean or near clean
   (ex_lying_leg_out 0.00, ex_slider_curl 0.00, ex_flow_butterfly_ninety 0.00, ex_flow_couch_lowlunge 0.00,
   ex_flow_pigeon_child 0.05, ex_groiner 0.05). So the guard's planter reading overstates the class; the true count needs the
   remaining 45 run on stage.
4. **Proposed change (needs sign-off, not made):** the planter should not plant a foot while the body is down (hips under half
   their standing height), or a loop should be able to declare "feet are not stood on". Either is a change to shared code
   every character runs, so standing, walking and game characters must be re-measured with it.
5. **Clip-only route, if the planter must stay as is:** re-key each flow so a leg lifts over 0.15 m between positions. That
   changes how the flows look (a step instead of a slide) and is 55 loops of hand work; not started.

### Muscles lit: clothes fade (2026-12-27, behind `library.musclesLit`, still 0)

Owner: "Clothes fade over the lit area". Built as the knob's behaviour (`LIT_CLOTHES = 'fade'`): over a MAIN muscle a garment
keeps one pixel in four (a faint shell) and is not tinted; the skin is lit as before; when most main muscles are on the back the
stage camera mirrors to the rear three-quarter. No draw, mesh, material or texture added.

**Not ready to switch on. What the pictures show:**
- Works where the skin exists under the cloth: the pull-up's lats read through the tee from behind, on both bodies and the
  darkest skin.
- Fails under the shorts, and in patches under the tee: the body is NOT DRAWN under a garment (core/bodyMask.ts removes the
  covered skin so it cannot poke through). The faded cloth opens onto nothing, so a squat, lunge, jump and hinge show a dark
  stipple with the background through it, and red only below the hem.
- Abs in a plank still cannot be seen (they face the floor).

**What it needs (not done, shared code):** while the muscles are lit, the body mask has to be lifted under the garments that
fade. bodyMask.ts is shared by every character, so that is a change for the owner to sign off. The alternative is to wait for
the anatomy figure.

**Colour (proposal only, nothing added):** the lit hue is still the crimson token, which is also the error colour. A dedicated
"work" accent token would separate the two meanings. It was not added: it needs the owner's choice of hue, then a check on all
three skin tones and AA for the legend.

### CORRECTION to the class D evidence above (2026-12-27)

Point 3 above misread the stage probe. Its `plantedSlideM` is how far a low toe travels in the DRAWN loop. A floor flow slides
its feet on purpose, so that number is large with the planter on, off, or absent (push-up T 1.24 / 1.18 m with the new switch
off / on). It is not the planter's drag. The honest measure is the drawn legs against the same loop with no planting at all
(`stage-strips.mts` with `DUMP=1`, builds `PLANT_NONE=1`, default, `PLANT_DOWN=1`).

### The planter's floor rule, `anim.plantDownOff` (ships 0; owner: "Yes make both fixes..")

**Rule:** per leg, on a body that asks (`setPlantingFloorAware`: only the library stage's athlete), a leg whose knee joint is
under 0.16 m over the root takes no foot plant. Chosen over a whole-body "down" rule and over a per-loop declaration:
- a rig-read rule applied to EVERY body changes 8 to 12 signed-off game clips with the switch on (karate knockdown, floor hold
  and get-up, keeper dive and rise, free-run slide, skate bail and ollie, board sketchy landing, tackled fall, splits
  celebration, ankle slip), measured over 259 non-library authored clips on both bodies (`down-rule.ts`);
- so the rule is gated on the body's mark. No game body is marked: with the switch on they run the same code path as today
  (unit test: bit-identical leg rotations and contact, 240 frames, kneeling and standing).
- knee, not pelvis: a lunge's standing leg stays planted while its kneeling leg does not; a bridge's feet stay planted.
  Lowest planted knee of a standing leg in the library: 0.32 m (deep squat rock, reverse lunge).

**Stage, largest distance of a drawn leg joint from the unplanted clip (switch off -> on), male body:**

| Loop | off | on |
| --- | --- | --- |
| ex_kneeling_reach_rock | 0.098 m (187 joint samples over 3 cm) | 0.002 (0) |
| ex_lying_leg_out | 0.172 | 0.001 |
| ex_flow_pigeon_child | 0.168 (62 samples) | 0.167 (14) |
| ex_pushup_t | 0.184 (38) | 0.175 (13) |
| ex_flow_butterfly_ninety | 0.166 (18) | 0.175 (13) |
| ex_flow_dog_spider_inchworm | 0.280 | 0.279 |
| ex_groiner | 0.156 | 0.156 |
| ex_flow_couch_lowlunge | 0.068 | 0.066 |
| ex_slider_curl | 0.072 | 0.070 |
| ex_upper_back_smr | 0.107 | 0.105 |
| ex_spider_crawl | 0.004 | 0.001 |
| ex_bridge | 0.070 | 0.176 |
| ex_squat (control, rule cannot apply) | 0.131 (175) | 0.135 (235) |

Read honestly: the rule clears the two loops whose dragged legs are kneeling or lying, helps two more, and does NOT fix the
rest. In those the dragged foot is flat on the floor with its knee up (spider, low lunge, inchworm, groiner): the foot IS stood
on and the flow slides it, which the planter resists by design. Those need re-keyed flows (a step instead of a slide), not a
planter rule. The measure is noisy between runs (the squat control and the bridge move without the rule touching them: the
probe freezes frames, so contact history differs run to run); only the two clears are well outside that noise.
Not done: captures of 1v1, a combat mode and free run with the switch on; the guard's class D count with the switch on.

### Muscles lit, round 3: the skin under fading cloth, and its own colour (2026-12-27; knob still 0)

- While lit, the stage's body draws its full index list (bodyMask's `felBodyIndices0`, as the Muscles tab already does), and
  every vertex the mask had hidden that is not in a MAIN muscle is dropped in the skin's shader. Skin shows under a garment only
  where that garment fades. bodyMask.ts is unchanged; restore() puts back the list the mask left.
- Colour: `muscle` token `#FF4B2E` (new; was crimson `#FF3366`, the error colour). On the card surfaces 5.2 to 5.9:1.
- **Pictures (8 exercises male mid skin phone; squat, lunge, jump, hinge female darkest phone; squat, hinge male lightest
  desk):** squat, lunge and jump now read as lit thighs through the shorts; the hinge shows the hamstrings from behind; the
  pull-up shows the lats; the curl shows the upper arm through the sleeve. Still weak: the bench press (chest is a faint
  stipple from that camera) and the plank (abs face the floor).
- Budget, phone tier, both kits: draws 10 -> 10, materials 22 -> 22, textures 36 -> 36, shader effects 11 -> 18 (as before
  this change). Triangles added by the full skin: not measured. On this rig the phone tier keeps the skin as its own mesh; a
  merged skin was not exercised.

### Fixed, batch 3: swapped sides (2026-12-27). Allowlist 159 -> 155 (trunk 47 -> 43)

| Loop | Fault | Guard trunk reading before -> after |
| --- | --- | --- |
| ex_stretch_reach_up | `rel` sides swapped (Left is -x): the arms crossed overhead, elbows through the neck | 7% (0.017 m) -> 0% (0.20) |
| ex_split_jump | the same swap in the air pose: hands crossed through the chest; swing arms also moved 6 to 8 cm out | 15% (0.010) -> 0% (0.22) |
| ex_stretch_side_reach | the lean's sign was the mirror: the trunk bent INTO the raised arm | 20% (0.066) -> 0% (0.17) |
| ex_seat_side_bend | lean sign flipped away from the supporting arm | 46% (0.058) -> 4% (0.05) |

Strips opened (male body, front view). Honest notes: the split jump shows one sample with an arm flung wide; the seated bend
now leans away from the hand on the bench with the raised arm going up rather than over. Both read as their exercise; the owner
may prefer the seated bend re-keyed properly.

**Lead for the next batch:** 77 poses across 16 authored files key `rel: { Left: [+x…], Right: [-x…] }`, the same swapped
signature (exerciseBody 11, exerciseFamilies9 10, exerciseFamilies 9, exerciseFloor 7 …). Some are meant to cross (hands on the
chest); the rest are likely the cause of much of class A. Each needs its strip looked at.

### Muscles lit, the bench (2026-12-27)

While lit, a loop on the bench whose main muscles are on the front of the trunk is framed from above (stage camera beta
1.2 -> 0.8): the bench press's chest now reads lit. A floor-level camera for the plank was shot and NOT kept: the abs still
face the floor.


### Fixed, batch 4: arcs, half-way keys, one mirrored leg, one new loop (2026-12-27). Allowlist 155 -> 140

By class (a loop that fails two checks counts in both): pop 60 -> 50, trunk 43 -> 37, head 1 -> 1, legs 1 -> 0, planter 55 -> 55.
Pinned in `lib/babylon/anim/authored/exerciseFixes3.test.ts` (34 tests; on the data before, 32 of the 33 that can run were red).
A digest of all 942 loops before and after shows exactly these 16 moved and no other; `ex_worlds_greatest` is the 943rd.

**The "77 swapped poses" lead was mostly not swaps.** Measured (`scripts/probes/library-audit/cross-read.ts`): 42 loops cross
the wrists at all, and most of those mean to (thread the needle, a hug, hands on the chest, a triceps stretch). Most of the 77
are hands keyed a few cm inside the shoulder line. One true swap was found by its picture, and it was a LEG: the side leg raise.

What the faults were, by cause:

| cause | loops | before -> after (male; female within 0.5) |
|---|---|---|
| a straight mix between "hands low/back" and "hands overhead" passes the shoulder, so the arm folds through the chest | `ex_arm_swing_up`, `ex_stride_jump`, `ex_stride_jump_cross`, `ex_box_pushoff` | trunk 8/4/6/4 % of the loop within 1 to 2 cm of the spine -> 0 %, nearest 0.19 to 0.22 m; pop 5.9 to 6.3 -> 2.9 to 3.7 |
| the same chord in a jump's arm swing (dip to push) | `ex_broad_jump_stick`, `ex_broad_jump_double`, `ex_box_jump`, `ex_box_jump_lat` | pop 11.5 / 13.3 / 11.5 / 10.5 m/s -> 3.7 / 4.9 / 7.7 / 6.9; a key `THROUGH` half-way (hands beside the hips, a little forward) |
| one key keys a limb by bone angle or a point in the room, its neighbour by a target from the shoulder or hip; the half-way key jumps | `ex_butt_kick_one`, `ex_sl_hop_stick`, `ex_lateral_hop_stick`, `ex_mountain_climber` | pop 10.6 -> 2.2; 4.7 -> 1.8; 5.9 -> 2.3; 8.0 -> 0.6 |
| the tapping hand crossed at shoulder height through the chest | `ex_bear_tap` | trunk 25 % (0.048) -> 0 % (0.226). The hand now crosses LOW under the chest to the far upper arm |
| the top hand of the open book travelled through the body | `ex_open_book_rock` | trunk 12 % (0.002) -> 0 % (0.167); the hand goes over the top shoulder on an arc |
| swapped sides: the LEFT leg lifted to the body's RIGHT, through the standing leg | `ex_leg_raise_side` | legs 29 % (0.002) -> 0 % (0.073); the foot 0.53 m right of the hips -> 0.59 m left |

`ex_seat_side_bend`: the note that it "leans away from the support hand" is NOT what the rig shows. Before this batch the trunk
already leaned toward the bench hand with the top arm over the head, both sides alike (joints read at the top of each bend, and
the strip). It got a light re-key only: the top hand reaches further over (0.20 -> 0.28 m across, 0.06 -> 0.10 m lower at the
top) and the bench hand sits wider (0.24 -> 0.30 m). If the owner sees a lean the wrong way on the device, that is a finding
about the stage, not this clip.

**New loop:** `ex_worlds_greatest` (9.4 s): plank, a lifted step of the foot to outside the hand, the inside hand to the
ceiling with the chest turned 56 degrees, back, other side. The approved "World's Greatest Stretch" had no loop. Clean on both
bodies (pop 1.7, planter 0.00). The other group-session loops asked for already exist: standing long jump is
`ex_broad_jump_stick` (fixed above), lateral bound `ex_lateral_bound` (clean), butt kick `ex_butt_kick_one` (fixed above;
`ex_butt_kicks`, the run, is a draft's loop and still pops 7.6), good morning `ex_good_morning` (clean).

**Doubtful, left alone for the owner's eye:**
- `ex_box_out`: the forearms fold up at the neck when the body turns. It reads as a box-out; the guard lists it for trunk.
- `ex_db_vertical_swing`: the hands meet at the chest on purpose ("draw the bell to the chest"). It waits for a dumbbell.
- `ex_bear_tap`: the hand reaches the far upper arm, not the shoulder itself; any higher and the wrist passes the hanging head on the smaller body.
- `ex_box_jump_lat` on the smaller body: pop ratio 2.5 against a gate of 2.5. It passes; it is the nearest to the line.

**Still to do** (in the order asked): the other one-frame pops (approach jumps, squat jump stick, snap down, burpee, drop
landing, `ex_butt_kicks`, fast skip, sprint on the spot, hip circle), class C, the floor flows whose flat foot slides
(55 planter lines, untouched), and the approved exercises still on a listed loop (46 at the start of this batch).

### Fixed, batches 5 to 8 (2026-12-28). Allowlist 140 -> 83 (pop 50 -> 18, trunk 37 -> 13, head 1, planter 55 -> 54)

Clip data only (`lib/babylon/anim/authored/**`); the planter, the stage, the game clips and the rig are untouched. Pinned in
`exerciseFixes4.test.ts` (93 tests). Every changed number is in the commit bodies as a feel number for the owner's eye.

| Batch | Loops off the list | Cause | Fix |
| --- | --- | --- | --- |
| 5 | 17: squat jump stick, launch, wake-up, six approach jumps, snap down, burpee, squat thrust, drop landing, butt kicks, fast skip, sprint on the spot, hip circle | the kit's `dense()` lifts a HAND 10 cm over both ends at its half-way key when it travels over 0.18 m (right for a stepping foot, wrong for an arm swing); a half-way key between an angle-keyed and an ankle-keyed leg; a kick-back keyed with the knees under the floor | explicit arc keys through the swing; both ends keyed the same way; the kick-back raised |
| 6 | 22: scoop, shot put, side toss (six stances each), chop and lift (half-kneeling, standing) | the half-way key between two trunk turns mixed the TURNED hand targets in a straight line, through the body | mix in the trunk's frame, turn by the half-way angle |
| 7 | 15: barbell cleans and snatches, kettlebell cleans, snatches, split jerk and split snatch | the elbow's whole turn under the bar fell on two or three frames (the later key's poles taken whole at one half-way key); the split step stopped in the air at the kit's 12 cm lift | the turnover and the split keyed at every quarter |
| 8 | 3: groiner, standing and seated rope crunch | the groiner's feet slid in and out along the floor; the rope crunch's hands were crossed at the throat | the feet come down onto their marks and leave straight up; each hand in front of its own shoulder |

Also moved, clean before and after (the same builders): 17 other stance actions (Pallof rotate, single-arm push, rotational
overhead) and 5 other barbell lifts (hang cleans, snatch, hang snatches).

**Doubtful, for the owner's eye:** the burpee and squat-thrust kick-back still passes through a low tuck (knees now over the
floor, were through it); `ex_rotoverhead_*` hands pass nearer the face on the way round; `ex_bb_split_snatch` and
`ex_kb_split_snatch_one` pass the pop gate by a small margin (x2.4 against 2.5); the groiner's knee is faster on the way out
(peak 5.3 -> 7.1 m/s) for the feet leaving straight up.

**Class D, the direct stage measure on all 55 (drawn leg, stage as shipped, against the same loop built `PLANT_NONE=1`, 41
samples, male).** Largest distance of a knee, ankle or toe from the unplanted clip:

- over 0.25 m (26 loops): every flow through `spider` or `lizard`+`spider`, and `ex_flow_ninety_butterfly_squat` 0.82,
  `ex_flow_butterfly_ninety_shinbox` 0.81, `ex_flow_pigeon_child_thread` 0.34, `ex_flow_cobra_child_pigeon` 0.32;
- 0.115 to 0.25 m (21 loops): the kneel / ninety / pigeon / child / frog flows, `ex_pushup_t` 0.18, `ex_groiner` 0.17 (before
  its fix). Five of these sit at the edge of the noise: `ex_flow_cobra_child_frog` and `ex_flow_cobra_child_thread` 0.12,
  `ex_flow_dog_pigeon_ninety` and `ex_flow_bear_child_cobra` 0.13, `ex_flow_lizard_pigeon_ninety` 0.14;
- under the noise of the measure (8 loops; the standing `ex_squat` control reads 0.13): `ex_lying_leg_out` 0.06,
  `ex_flow_couch_lowlunge` 0.07, `ex_flow_couch_lowlunge_kneel` 0.07, `ex_slider_curl` 0.07, `ex_flow_cobra_child` 0.09,
  `ex_kneeling_reach_rock` 0.10, `ex_upper_back_smr` 0.11, `ex_flow_catcamel_child_cobra` 0.11. These the guard flags and the
  stage shows clean; the guard's rule is unchanged and they stay listed.
- **The stepping reference does not read clean either:** `ex_worlds_greatest`, which the guard passes, reads 0.35 m at one
  sample of 41 (4 samples over 5 cm). So a peak in this measure is not by itself a drag: what separates a dragged flow from
  a stepping one is HOW LONG the leg is away (a dragged flow: 13 to 69 samples over 5 cm).

**Tried and NOT committed: stepping feet in the flows' shared move (`exerciseFloor.ts between()`).** One change (a foot target
that moves between two positions goes up off its mark, is carried 13 cm over the floor, and comes down on the next) cleared
21 flows in the guard with no loop newly failing, and on the stage cut the samples over 5 cm in each (29 -> 4, 38 -> 5,
61 -> 27, 48 -> 33; the peak stayed at about 0.3 m, like the stepping reference). It was dropped on the picture: both feet
leave the floor together, so the body hangs on the hands for a quarter second (squat to spider), and a kneeling shin lifts
off the floor (ninety to pigeon). It also moves 156 of the 162 flows, most of them clean. The patch is kept outside the repo
for a second pass that steps ONE foot at a time and only a foot that is stood on. Three other variants measured on the way:
stepping the hands-and-knees waypoint moves as well clears 44 of the 55 in the guard but pops a foot (2.1 m/s, x3.8) or opens a seam in 33
flows; a hand held high until the last key pops at 7.6 m/s; a foot still coming down on the last frame reads as a seam.

**Approved exercises still on a listed loop (6, none hidden; all read without a ball or a bar):** `ex_side_quad` (trunk, the
female only: the head rests on the bottom arm, elbow 0.063 m from the spine line by design), `ex_db_vertical_swing` (the hands
meet on purpose), `ex_lying_leg_out`, `ex_upper_back_smr`, `ex_slider_curl` (stage-clean, above), `ex_pushup_t` (the feet roll
to their edges; stage 0.18 m, male only in the guard). `HIDDEN_DEMOS` is unchanged (`ex_landmine_180`,
`ex_backtoss_standing`).

### Fixed, round 2 (2026-12-29). Allowlist 62 -> 46 (pop 12 -> 7, trunk 7 -> 3, head 1, planter 44 -> 37)

Clip data only (`lib/babylon/anim/authored/**`); the planter, the stage, the game clips and the rig are untouched.

| What | Loops off the list | Cause | Fix |
| --- | --- | --- | --- |
| Floor flows, second pass | 7: squat-spider and the six three-position flows through squat and spider | both feet slid along the floor between the positions, where the stage's planter holds a flat foot | where both feet move they step one at a time, the other on the floor (`exerciseFloor.ts between`, pinned in `exerciseFlowSteps.test.ts`) |
| Batch 9, pops | 5: rebound and chin, rip-through, lateral skip, rope high knees, crossover layup | an arm swing or a leg change keyed on two keys a few frames apart | the swing or change keyed along its way (per loop: `exerciseFixes5.test.ts` header) |
| Batch 9, trunk | 4: decline skull crusher and fly (one arm), turn and stop, banded shoulder sink | a resting wrist or elbow 6 to 7 cm from the trunk's line | the hand 2 cm out and up; the elbows a little out; the elbow pole to its own side |

**What the stage measure showed about class D (the flows).** The first pass's reading ("the planter drags a foot 0.25 m and
more") was the KNEE, not the foot: against the same loop with the planter off, the drawn ankle is at most 0.08 to 0.12 m off
for 1 to 4 samples of 41. A foot the planter holds is drawn with its knee over it, not at the keyed pole (the plain squat demo
reads 0.13 to 0.15 m this way), and a foot that lands while the hips are still moving keeps the knee plane it landed in. That
is why a foot stepping alone into the spider was drawn wrong for the whole hold, and why those moves are left as they were.

**The steps are held to both guards.** The first committed form (steps of a third of the move, 13 cm high, the furthest foot
always first) passed `library-clip-quality` and failed `library-clip-form` (lane/workout-moves): the back foot brought in first
from the plank folded the leg shut (a shin turning 45.8 degrees in a frame), the front foot lifted 13 cm under low hips bent the
hip 38 degrees past its range (29.6 in the position itself), and the hands slid 5.9 cm (4.6). Now: a foot coming in from the
toes steps last; a step under 0.6 m rises 9 cm at most; the steps are 0.32 and 0.36 of the move; hands that only the later
position puts down are held 5 cm over the floor until the last foot is on its way. `library-clip-form` reads the 14 flows that
moved no worse on any measure and better on most (float gone on 10, foot slide 0.43 -> 0.26 on 9): its list was rewritten
downward with its own `--write`.

**Still on the list, and why.** `ex_jump_stop`: a walk back in four steps cleared the pop and made the form reading's foot
slide 1 cm worse on the run in (0.157 -> 0.167); five steps made a jerk on the female body. Left as it was. `ex_shuttle_5105` and `ex_slide_run_slide`: the turn from the slide into the run is a quarter
turn of the whole body between two keys 0.2 s apart; it needs the turn rebuilt, not a key moved. `ex_combo_cross_between` and
`ex_combo_between_behind`: built from the game's handle moves, which this lane does not touch. `ex_fast_leg` and
`ex_change_pace_dribble`: a knee up and down inside 0.25 s, over the gate on the female body only (x2.6 and x3.2 against 2.5);
passing needs the step slowed, a feel number left for the owner. `ex_landmine_180` and `ex_backtoss_standing`: hidden demos.
The 37 planter lines: kneeling, lying and waypoint flows, where no foot is stood on.

**Doubtful, for the owner's eye:** `ex_rebound_chin`'s arms now swing out wide of the shoulders on the way up (front view);
`ex_band_shoulder_sink`'s left hand is still not on the hip (it hangs in front of the thigh, before and after; the elbow is
now on its own side); `ex_flow_frog_squat_spider` and `ex_flow_lizard_spider_squat` read one sample worse at the ankle.

### Fixed, round 3 (2026-12-29). Allowlist 46 -> 44 (pop 7 -> 5, trunk 3 -> 2, head 1, planter 37)

| Loop | Was | Now |
|---|---|---|
| `ex_shuttle_5105` | pop 16.6 m/s (x9) at a knee, an arm in the trunk 7 % of the loop. The plant was side-on at the line, so the turn into the next run was a half turn inside 0.2 s | The plant faces the front (a low lunge onto the outside foot, that hand down to the line), so each turn is a quarter turn. The trail foot steps first out of the stance and out of each plant. pop x2.2 / x2.3, trunk 4 % / 3 % |
| `ex_slide_run_slide` | pop 8.8 m/s (x5.7): out of the slide the run's first step went to a mark under the hips and the far knee flew 0.56 m in three frames | The trail foot steps first, through and past the lead foot; the run's last step is a short gather step and the stance squares up round it. In the slides each foot is off the floor while it moves. pop x1.7 / x1.9 |

Numbers that changed (old -> new): the shuttle's loop 4.0 s -> 4.8 s (a run step 0.20 s -> 0.24 s, the first step out of the
stance 0.20 s -> 0.34 s and out of a plant 0.20 s -> 0.42 s), its lines at 1.0 m -> 0.85 m from the middle (the plant's centre at
0.55 m), its stance feet 3 cm higher; the slide-run-slide's loop 5.33 s -> 5.6 s, its travel 2.0 m -> 2.26 m each way (starting at
x 1.0 -> 1.13). `library-clip-form` reads both no worse on any measure: its list was lowered with its own `--write` (the slide
loses sink, flip and jerk; the shuttle loses hand slide, and its jerk goes 98 -> 47).

**The group-session stations (`docs/GROUP-SESSIONS-PLAN.md` section 16), checked.** Every default station's entry already plays
a loop of its own movement through `demoFor` (lib/library/demo.ts), not the generic clip its `clip` field names, and each passes
both guards on both bodies: `mountain-climbers` -> `ex_mountain_climber` (no longer on the failing list), `rocket-jump` ->
`ex_jump`, `standing-long-jump` -> `ex_broad_jump_stick`, `lateral-bound` -> `ex_lateral_bound`, `double-leg-butt-kick` ->
`ex_heel_kick_jump`, `worlds-greatest-stretch` -> `ex_worlds_greatest`, `band-good-morning` -> `ex_good_morning`. The bodyweight
standing hip hinge has its loop too, `ex_bw_hinge` (the Playbook's chapter 8 lesson and the coach catalogue's "Bodyweight RDL"
play it); what does not exist is an approved library ENTRY for it. Nothing was authored and nothing an entry shows changed.

**Still on the list.** `ex_jump_stop`, `ex_fast_leg`, `ex_change_pace_dribble` (each needs its step slowed: a feel number),
`ex_combo_cross_between`, `ex_combo_between_behind` (game handle moves), `ex_landmine_180`, `ex_backtoss_standing` (hidden), the
37 planter lines.

### Round 4 (2026-12-29): the 37 planter lines. Allowlist 44 -> 43 (pop 5, trunk 2, head 1, planter 37 -> 36)

**Fixed (1).** `ex_lying_leg_out`: the leg left the floor and swung out in one move, so the heel travelled 0.19 m (0.24 m on
the female body) along the floor before it was clear of it. It comes up first now: a new key 0.35 s in, and 0.35 s before
the end, with the hip 14 degrees further up and 8 % of the swing made. Planter reading 0.19 / 0.24 -> 0.02 / 0.02; the form
guard's foot slide 0.088 -> 0.009 (its line came off with `--write`, ceiling 371 -> 370). `exerciseFixes7.test.ts` holds it.

**A fix that reads right but cannot land (1).** `ex_kneeling_reach_rock`: the deep end is the child's pose as it stands (feet
10 cm behind the hips) against a kneeling start (feet 42 cm behind), so both feet slide 0.32 m forward on every rock. With
the shins left where they kneel, the hips going back 0.30 m, and the planted hands 0.62 m out (0.86 m is past the arms'
reach once the hips are back), the planter reads 0.00, foot slide 0.331 -> 0.017, hand slide 0.031 -> 0.008 and the hip
10.5 -> 5.1 degrees past range. Blocker: `scripts/library-clip-form-tests.ts` "no repair took the movement out of a loop"
compares the feet's travel with `scripts/library-clip-range.json` (0.33 m, which IS the slide) and fails at 0.04 m; the
only way through is a line for this loop in that test file's `CALMER` table, and existing test files are not edited.

**Where a clip change does not pass both guards (the flows, 35 lines).** What the check sees, on both bodies:
- *A foot that lies on the floor* (child, cobra, pigeon, ninety, butterfly, kneel, shinbox, frog: 24 loops). A lying or
  kneeling foot rests with its ankle 6 to 15 cm up, inside the planter's contact band (it takes a foot at 9 cm or lower and
  lets go at 15 cm or 0.32 m of drift). So as a move begins or ends the check pins the foot for 5 to 8 frames while it is
  already travelling: 0.12 to 0.15 m.
- *The plank's toes and the step to the hand* (spider, inchworm, dog, lizard: 9 loops). The stepping foot lands with its
  ankle under 9 cm while still travelling forward, and the back foot on its toes sits at 8 to 14 cm: 0.17 to 0.29 m.
- *A stood foot under the squat and the fold* (`ex_flow_fold_squat_spider`, `ex_flow_fold_squat_frog`): 0.10 to 0.12 m, the
  feet moving between two stances less than a step apart.
Passing the foot's own speed to the contact rule, as the stage does, changes little: 36 of the 37 were still over 0.10 m.

Tried in `between()` (not committed): a travelling lying foot is carried 16 cm up at an eighth of the move and set down in
the last eighth. It clears the planter check on 32 of the 37 lines on both bodies with no new motion-guard failure, and in
frames without the planter the move reads the same as before. It does not pass the form guard, whose list only shrinks:
across the flows that share `between()` it reads 17 to 130 lines worse depending on how wide it is applied (hands that slide
0.5 to 3 cm further, a float of 0.27 to 0.30 s against 0.25, a kick at the seam on the child flows). Narrowed to the
waypoint moves alone it clears 15 lines and still worsens 17 to 23.

**What would have to change in the planter (sign-off territory, not touched).** The contact rule decides by ankle height
alone. assumption (not built, not measured): for a body that is down it should take a foot only when the SOLE is on the
floor, that is the toe joint no higher than about the ankle and the shin not lying along the floor. A lying or kneeling
foot (the top of the foot or its side on the floor) and a plank foot on its toes would then never be pinned, which would
remove the first two groups (33 lines) without moving a clip. The alternative with a smaller reach is a tighter release for
a body that is down (let go at 0.10 m of drift, not 0.32 m), which makes the planter's worst case equal to the check's
limit. Either is a change to `lib/babylon/anim/FootPlanting.ts` and to how `clipQuality.ts` calls it, and needs the owner's
eye on the stage.
