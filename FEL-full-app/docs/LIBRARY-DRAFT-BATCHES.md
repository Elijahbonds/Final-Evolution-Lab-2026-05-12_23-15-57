# Library drafts: proposed approval batches

**Owner, fitness service card 2026-12-26:** asked how the 4,153 draft exercises should be approved, the answer was
**"In batches by family, clean demos first."**

**Nothing here is approved, and nothing was changed.** This is a proposal of the order. Approval is the owner's or a
coach's. The script that made the lists only reads.

Made on 2026-12-26 by:

```sh
npx tsx scripts/probes/library-audit/clip-quality.ts <quality.json>      # about 3 minutes: every loop, both bodies
npx tsx scripts/probes/library-audit/draft-batches.ts <quality.json> [out.json] [out.md]
```

`out.md` is the full id list of every batch, by family (about 160 KB, so it is not copied here). Run the two commands
again after any loop is fixed or any text is rewritten: entries move between batches by themselves.

## 1. The counts

| | |
|---|---|
| Entries in the library | 5,026 |
| Approved (players can see them) | 873 |
| **Drafts** (players cannot) | **4,153** |
| Exercise loops measured, on both kit bodies | 942 |
| Loops that fail the motion check | 173 |

The drafts, by what their demo is:

| Demo | Drafts | Meaning |
|---|---|---|
| Clean | 1,785 | Its loop passes every gate of the motion check on the male and the female body |
| None | 1,920 | The entry has no moving demo |
| Not measured | 308 | Its demo is a court or game clip the check does not sweep (36 clips) |
| Failing | 140 | Its loop fails at least one gate (116 loops) |

The drafts, by their words:

| Words | Drafts | Meaning |
|---|---|---|
| Template only | 3,043 | Every line it has (set-up, cues, mistakes, fixes) is also in another entry |
| Some of its own | 1,110 | At least one line is in no other entry |

1,239 drafts share their **whole** text (set-up, every cue, every mistake) with at least one other entry.
Across the library, 14,753 cue lines are 1,942 different lines.

## 2. The batches

Each rule takes what the earlier ones left. Every draft is in exactly one batch.

| # | Batch | Drafts | Families |
|---|---|---|---|
| **1** | **Strength and conditioning: clean demo, some words of its own** | **68** | 28 |
| 2 | Strength and conditioning: clean demo, template words only | 1,279 | 48 |
| 3 | Trunk, power and plyometric: clean demo | 171 | 22 |
| 4 | Mobility, recovery and prehab: clean demo | 235 | 30 |
| 5 | Speed and agility, and sport skill: clean demo | 32 | 10 |
| 6 | Any family: a court or game clip the check has not measured | 308 | 23 |
| 7 | Any family: no moving demo | 1,920 | 161 |
| 8 | Any family: the demo fails the motion check | 140 | 47 |
| | | 4,153 | |

### Batch 1. Strength and conditioning, clean demo, some words of its own (68)

64 strength, 4 conditioning. 52 different loops. 65 are marked suitable for under-18s; 10 carry a caution line.

| Family | Count | Entries |
|---|---|---|
| arm-accessory | 1 | `tempo-dumbbell-curl` |
| bench-press | 1 | `paused-bench-press` |
| bridge | 1 | `banded-glute-bridge` |
| calf-raise | 6 | `bent-knee-calf-raise`, `dumbbell-single-leg-calf-raise`, `eccentric-single-leg-calf-raise`, `seated-dumbbell-calf-raise`, `single-leg-step-calf-raise`, `wall-calf-raise-hold` |
| cardio | 1 | `step-in-mountain-climber` |
| carry | 4 | `overhead-kettlebell-carry`, `sandbag-bear-hug-carry`, `suitcase-carry`, `trap-bar-carry` |
| db-hinge | 2 | `dumbbell-staggered-stance-romanian-deadlift`, `dumbbell-swing` |
| db-press | 1 | `kettlebell-floor-press` |
| dip | 1 | `dip-support-hold` |
| hamstring-curl | 3 | `band-assisted-nordic-curl`, `eccentric-nordic-curl`, `nordic-curl` |
| hinge-accessory | 1 | `band-pull-through` |
| hinge-pattern | 1 | `wall-hip-hinge` |
| isometric-hold | 1 | `push-up-top-hold` |
| jump-rope | 3 | `basic-rope-jump`, `double-under`, `single-leg-rope-jump` |
| kb-lower | 1 | `double-kettlebell-swing` |
| overhead-press | 2 | `half-kneeling-dumbbell-press`, `half-kneeling-landmine-press` |
| pull-extra | 1 | `kettlebell-high-pull-light` |
| push-extra | 2 | `dumbbell-push-press`, `staggered-hand-push-up` |
| push-up | 7 | `band-resisted-push-up`, `deficit-push-up`, `eccentric-push-up`, `pike-push-up`, `tempo-push-up`, `wall-push-up`, `weighted-push-up` |
| row | 1 | `band-row` |
| single-leg-hinge | 2 | `single-leg-hip-airplane`, `supported-single-leg-romanian-deadlift` |
| single-leg-squat | 1 | `skater-squat-to-pad` |
| split-squat | 4 | `band-rear-foot-elevated-split-squat`, `band-split-squat`, `kettlebell-offset-split-squat`, `supported-split-squat` |
| squat | 7 | `band-front-squat`, `band-under-feet-squat`, `bodyweight-box-squat`, `goblet-squat-to-box`, `goblet-squat-with-3-second-lower`, `pause-back-squat`, `wall-sit` |
| standing-cable | 4 | `band-single-arm-press`, `band-single-arm-row`, `standing-single-arm-cable-press`, `standing-single-arm-cable-row` |
| step-up | 3 | `barbell-box-step-up`, `lateral-step-up`, `low-box-step-up` |
| upper-back | 1 | `prone-dumbbell-rear-fly` |
| vertical-pull | 5 | `active-hang`, `band-pulldown`, `dead-hang`, `eccentric-pull-up`, `half-kneeling-single-arm-cable-pulldown` |

**What the reviewer must check, for each entry:**

1. **The demo is this exercise.** The loop passed a motion check, which says the body moves cleanly. It does not
   say the loop shows *this* variation. 68 entries share 52 loops: a "paused" or "tempo" or "banded" version may be
   playing the plain movement's loop. Decide whether that is acceptable for each.
2. **The equipment.** Nothing held in the hand is drawn yet (the ball and the bar come first, by the owner's
   answer). A dumbbell, kettlebell, band, sandbag or cable exercise shows empty hands today.
3. **The set-up line and each cue** are true for this exercise and say what a coach would say.
4. **Each mistake and its fix** belong to this exercise.
5. **The muscles:** the main one and the helpers.
6. **Easier and harder versions** point at the right entries.
7. **The under-18 mark and the caution line.** 3 entries are marked not for under-18s; check the other 65.
8. **No health claim:** no condition named, no treatment or prevention promised.
9. **The name** is what a player would search for.

**Known weaknesses of this batch:**

- "Some words of its own" is a low bar. Of the 68, 26 have **one** line of their own and 30 have two, out of 8 or 10
  lines. Only 7 have four or more. The rest of each entry is shared template text.
- No entry cites a source (0 of 68 have a source link). The owner's rule for training knowledge is "I draft with
  sources, you or a coach approve."
- The motion check measures seam, pop, trunk, head, legs, planted feet and wander. It does not measure whether the
  movement is the right one, its range, or its tempo.

### Batch 2. Strength and conditioning, clean demo, template words only (1,279)

1,257 strength, 22 conditioning; 161 different loops. Largest families: curl 158, overhead-press 115, row 95,
raise 86, triceps 85, lunge 71, squat 64, push-up 47, db-lower 39, pulldown 30, bench-press 29, hinge-pattern 29,
kb-lower 29, fly 25. 774 come from one authoring batch (`authored-b4-strength`).

- **Check:** everything in batch 1, and first whether the entry should exist at all. 683 of these share their
  whole text with another entry, and 1,163 are a variation of another entry (grip, stance, tempo, one arm).
- **Known weakness:** not one line in any of the 1,279 is unique to its entry. Approving them as they are puts
  1,279 near-identical cards on the shelf. The better order is: pick the families that matter, rewrite their
  words with sources, and they move to batch 1 by themselves on the next run.
- **Suggested split for review:** one family at a time, largest first.

### Batch 3. Trunk, power and plyometric, clean demo (171)

106 core, 39 power, 26 plyometric. 67 have some words of their own, 104 are template only. Largest families:
pallof-matrix 47, med-ball-throw-matrix 29, plank-matrix 17, pogo 10.

- **Check:** as batch 1; for plyometric and power entries, the landing cue and the under-18 mark first.
- **Known weakness:** the three "matrix" families (93 entries) are generated grids of one movement.

### Batch 4. Mobility, recovery and prehab, clean demo (235)

154 mobility, 64 prehab, 17 recovery. 169 have some words of their own. Largest family: mobility-flow 113.

- **Check:** as batch 1. On every prehab entry the note must read exactly "General prehab, not treatment.", and
  no line may name a condition or promise relief. This is the batch closest to a health claim.
- **Known weakness:** a hold shows as a still or near-still loop; the check passes it and the eye may not.

### Batch 5. Speed and agility, and sport skill, clean demo (32)

21 speed and agility, 11 sport skill.

- **Check:** as batch 1. Most sport-skill entries are basketball and are shown without a ball.

### Batch 6. A court or game clip the check has not measured (308)

286 sport skill. 36 clips, led by `bball_hop_step` (24 entries), `jumpshot` (23), `bball_layup_gather` (22).
Largest family: finish-series 149.

- **Before review:** extend the motion check to these clips (`docs/LIBRARY-VS-BAR.md` slice 3). Then each entry
  joins the batch of its family.
- **Known weakness:** nothing is known about these demos' quality. 265 are template words only.

### Batch 7. No moving demo (1,920)

985 sport skill, 248 speed and agility, 237 strength, 149 plyometric, 116 prehab, 79 mobility, 67 conditioning,
28 core, 10 power, 1 recovery. 161 families. 1,259 are template words only.

- **Before review:** decide whether an entry with no demo is shown at all. The owner's bar is a demo on every
  exercise.
- **Check, if they are reviewed on words alone:** as batch 1, items 3 to 9.

### Batch 8. The demo fails the motion check (140)

116 loops. By fault: planted feet sliding 60 entries, a pop 38, the trunk 37, the legs 5, the head 2. Largest
families: mobility-flow 49, med-ball-throw-matrix 18.

- **Held.** The owner's answers: "Yes, all fault types" (fix them by fault type, with a before and after strip)
  and "Hide the clearly broken demos". When a loop is fixed its entries move to their family's batch on the next
  run.

## 3. How approval is recorded today

- Each entry is a record in `data/library/seed/*.json` or `data/library/authored/*.json`, with
  `review: { status, reviewer, batch }`. `status` is `draft`, `approved` or `rejected`. `batch` is the **authoring**
  batch the entry was written in (`authored-b4-strength` and so on), not one of the batches above.
- Players see approved entries only.
- The review screen is `/coach/admin/library` (`components/library/library-review.tsx`), for the admin role only
  (`lib/admin/requireAdmin.ts`). It calls `POST /api/admin/library` (`lib/library/server.ts`, `reviewAct`) with:
  - `approve` or `reject` and a list of ids (at most 2,000 in one call);
  - `approve-batch` and an authoring batch name: every draft in it;
  - `edit` an entry, with or without approving it;
  - `moderate` a coach's submission.
- A decision is saved as a row in the `LibraryExercise` table, which overrides the file's status, with the
  reviewer's account id.
- **That table is not in production yet.** Its SQL is pending (`prisma/pending/2026-10-25-exercise-library.sql`),
  so every write answers 503 `library_not_ready`. **Nothing can be approved until the owner applies it**
  (`docs/SWITCH-ON-SESSION.md` step 1.2).
- A coach cannot approve today: the route is admin only.

## 4. What a batch-approve tool would need

Not built. Listed so it can be sized.

1. **The pending SQL applied** (the owner's step). Without it there is nowhere to record a decision.
2. **A way to name these batches.** `approve-batch` works on the authoring batch, which mixes clean and failing
   demos and all kinds of text: `authored-b4-strength` alone holds 884 drafts across batches 2, 7 and 8 above.
   Either the screen takes this script's id list (the `approve` action already accepts ids, 2,000 at a time), or
   the proposed batch number is stored on each entry.
3. **The evidence beside each entry:** the loop playing, its motion-check result, which of its lines are shared
   and with how many entries, and its source. The screen shows the entry today, not these.
4. **Filters:** by family, by demo state, by "has words of its own", by under-18 mark.
5. **Approve one, approve the page, never approve unseen.** A count of how many entries were opened before a bulk
   approve, so 1,279 template entries are not approved in one tap by accident.
6. **Who may approve.** Today: the admin role. The owner's answer names "you or a coach": a reviewer role for a
   named, qualified coach, and the reviewer's name kept on the entry (the field exists).
7. **Undo:** `reject` exists; there is no "back to draft". A history of decisions per entry.
8. **A re-check on change:** an approved entry whose loop is later replaced, or whose text is edited, should come
   back for a second look.
9. **The gate:** the motion check run as part of approval, so a failing demo cannot be approved (it is a separate
   probe today).

## 5. Not measured

- Whether each clean loop shows the right exercise. Only a person can say.
- The 308 entries on court and game clips.
- Whether the under-18 marks and caution lines are right.
- Which template lines are wrong for the entry they sit on, as opposed to merely shared.
