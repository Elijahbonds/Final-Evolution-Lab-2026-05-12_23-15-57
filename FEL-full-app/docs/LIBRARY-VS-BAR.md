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

- `scripts/probes/_library-anatomy.mts`: its `ui` job looks for `card-link-<tab>`, which no longer exists.
- `scripts/probes/visual-pass/screens-static.mts`: the `programs` page errors (`process.cwd is not a function`), and it
  has no library page, so its `library` shot is blank.
- `clip-quality.ts` flags crossed-leg and hands-on-head poses as faults (see the worst-20 notes).
