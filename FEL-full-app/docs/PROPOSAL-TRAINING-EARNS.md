# Proposal: training earns in the game

**A plan, not a build.** Owner, 2026-12-26, asked whether workouts and programmes should pay out inside the game (XP,
looks, season progress): **"Yes, graded reps earn in-game progress"**. The card's condition: honest grades only, and no
pay for unverified reps.

**Decided the same day** (owner, "Fitness service card 3"), asked what it should pay and to whom: **"XP per completed
session, daily cap; teens by training day only"**. Sections 4 to 9 below are written to that answer. The earlier
per-rep draft of this plan is replaced.

One piece is built, wired to nothing: a pure rule, `trainingEarn()` (`lib/rewards/trainingEarn.ts`, 34 tests). Its
switch is 0 and no route, page or payout imports it. Every number in it is a placeholder for the owner (§8).

---

## 1. How the game pays today

Read in the code on 2026-12-26.

| Thing | How it is granted | Where |
|---|---|---|
| **Account XP** | A finished game session pays by score, capped per run (14,150) and per day (50,000). The server works it out | `lib/session-payout.ts`, `lib/economy-caps.ts`, `app/api/sessions` |
| **Level** | Read from account XP. Level 2 costs 500 XP; each next level 250 more, up to 15,000 a level. One ordinary game run pays about 650 to 6,000 | `lib/player-level.ts` |
| **Season pass XP** | Sessions and daily goals (a goal pays 100). A tier costs 450 + 68 × tier | `lib/season/season-pass-core.ts`, `lib/season/season-service.ts` |
| **Looks** | Earned-only looks for real progress: a story chapter, friends brought, **training weeks** (the Training Kit at 1, 2, 4 and 8 weeks) | `lib/rewards/earnedLooks.ts`, `lib/rewards/trainingKit.ts` |
| **Lab Credits, shards** | Wins, the streak, the daily drill, one movement screen. Capped per day | `lib/wallet/reward-rules.ts`, `lib/rewards/winLcCap.ts` |

**Training already pays a little, by the day and not by the rep** (owner, 2026-12-17, "approve the training loop"):

- a **training day** pays 20 account XP once a Pacific day, inside the daily XP cap (`lib/training-day/server.ts`);
- it counts the play streak day, with no Lab Credits;
- it pays 3 hoops upgrade points inside the 10 a day that games pay (`rewards.hoopsTrainDay`);
- on 2 or 3 days a week a daily goal is "Train today", paying 100 season XP like any goal;
- training weeks earn the Training Kit looks.

What counts as a training day: the daily drill, a movement screen, a finished coach session, a saved Mirror set, a FEL
programme session. Each is a row the server already has. None of them looks at a single rep.

So the question on the card is the step from "you trained today" to "these reps were good".

---

## 2. How the camera grades a rep

- The camera picture is read **on the phone**. It gives the positions of points on the body, about 30 times a second,
  each with a number for how sure the model is that it sees that point (`visibility`).
- A **set reader** counts reps for four movements: squat, lunge, hip hinge, push-up
  (`lib/coach/formReview/reader.ts`, used for filmed sets and live sessions alike). For each rep it gives when it
  started and ended, the **faults** the movement's audit found, and **`read`**: whether the audit could read the rep
  in its view at all. A rep can be counted and not read.
- A rep gets a **score** from 100 down, by its faults (`lib/coach/formReview/score.ts`). That file's own first line:
  "THE SCORE IS A SORTING AID, NOT A MEASUREMENT." A rep that was not read gets no score, is never flagged and is
  never called clean.
- Before a set, **framing** checks the body is in the picture, close enough and lit (`lib/mirror/framing.ts`). During
  a set, the **confidence floor** watches how clearly the body is seen and shows "Move closer, or add more light"
  when it drops under 0.5 (`lib/pose/confidenceFloor.ts`). It notes that when the model is unsure "it does not stop:
  it keeps handing over positions", and the graders then read a guess.
- Everything above is labelled an estimate in the product, and the numbers are marked proposed or `TUNE(elijah)`.

---

## 3. What "verified" can honestly mean

The card says no pay for unverified reps. There are three things FEL could mean by "verified". Only the first two
exist.

| Level | What it is | What it proves | What it does not |
|---|---|---|---|
| **1. Read by the camera** | The audit read the rep in its view, and the body was seen clearly throughout | On an honest phone, that a body did that movement | The phone belongs to the player. A changed app can send any numbers it likes. The server sees numbers, never the picture |
| **2. Seen by a coach** | A rep in a live session a coach watched as a stick figure, or in a form review the coach replied to | A person saw it | It is rare and costs a coach's time |
| **3. Checked again by the server** | The server re-runs the grading on the body positions | That the positions sent are a real rep | **Not possible today.** See below |

**Why the server cannot re-check today.**

- For most sets the server receives no positions at all. A Mirror set is saved as a summary, and only for a verified
  adult who opted in to saving movement numbers; that opt-in is not open to anyone yet
  (`lib/privacy/scanSaveGate.ts`, `scanSaveOptIn.ts`).
- A form review does send positions, but only for up to 4 reps of a set, at 20 frames a second
  (`lib/coach/formReview/payload.ts`). The audits count frames and assume about 30 a second
  (`docs/COACH-LIVE.md`: "they cannot run on the coach's 20 Hz copy").
- For an under-18, nothing read by the camera is saved at all.

**What the server can check**, without seeing a body:

- the day's and the set's caps, kept on the server so a claim cannot pass them;
- that a set is plausible: no more than 60 reps, a rep no shorter than a human can do one, a set no longer than 10
  minutes (`MAX_SET_MS`), not more sets in a day than a person can train;
- that the same set is not claimed twice (one row per set, keyed).

**So the honest word is "counted by the camera", not "verified".** The proposal is to say that on screen, to pay
little for it, to cap it low, and to let nothing it pays decide a game. Then a cheat gains almost nothing, and nobody
is told a guess is a fact.

assumption: the owner's "graded reps" means level 1. If it means level 2 only (a coach saw it), far fewer sessions
pay and the rule gets simpler.

---

## 4. What pays: a completed session

**Decided: XP per completed session, with a daily cap.** Not per rep.

**What "completed" means, exactly** (the rule's own definition, pinned by tests):

1. A session is the plan's **graded sets**: the sets of a movement the camera can grade (squat, lunge, hip hinge and
   push-up today). Sets the camera cannot grade are outside this rule. They neither help nor block.
2. A rep **counts** when the camera's audit read it in its view and the camera saw the body clearly while it happened
   (at or over the confidence floor's 0.5). A rep that was counted but not read, or seen under the line, or with no
   number, does not count. Only a set's first 60 reps are looked at.
3. A set is **done** when its counted reps reach **80% of its planned reps, rounded up** (8 of 10; 4 of 5; 10 of 12).
   The share is under 100% because the camera misses real reps. It is a placeholder for the owner.
4. The session is **completed** when it has at least one graded set and **every** graded set is done.

A rep's form never changes the answer. A rep with faults counts like a clean one, because the score is a sorting aid
and paying on it would treat it as a measurement.

**What it pays** (placeholders, §8):

| What | Placeholder | For scale |
|---|---|---|
| Account XP for a completed session | 50 | A training day pays 20 once; level 2 costs 500; one game run pays 650 to 6,000 |
| Season XP for a completed session | 50 | A daily goal pays 100; a tier costs about 500 |
| Sessions that pay in one day (the daily cap) | 1 | |
| Share of a set's planned reps the camera must count | 80% | |

A session that is not completed pays nothing from this rule. There is no part pay.

**Looks.** The rule pays no look. Looks for training already exist by training weeks (the Training Kit), where the unit
is a week of showing up. This proposal leaves them there.

**How it sits with the training day.** An adult who completes a session has also trained that day, so the existing
training day pays its 20 XP as well. assumption: the two add (70 XP on such a day with the placeholders). If the owner
wants the session pay to replace the day's 20, that is one line where it is wired.

---

## 5. The rules that do not move

Built into `trainingEarn()` and pinned by its tests.

1. **No pay for work the camera did not read.** A rep that was not read, or not seen clearly, does not count towards
   a set. A session made of such reps is not completed and pays nothing.
2. **A daily cap**, whatever is claimed. A count of today's paid sessions that cannot be trusted reads as "cap
   reached".
3. **A set is looked at up to its first 60 reps** (the set reader's own limit), and a planned count that is not a
   whole number from 1 to 60 can never be done.
4. **No pressure mechanics, for anyone.** No streak in the rule, no multiplier for coming back, no decay, no loss. A
   day off costs nothing; yesterday is not an input. A test fails if those words enter the file.
5. **Nothing that wins a game.** The result holds account XP and season XP and no other pay. It cannot pay Lab
   Credits, shards, hoops upgrade points, a rating or a ladder place.
6. **A teen earns nothing from this rule, and there is no option that changes that** (§6). Unknown age: nothing.
7. **The switch ships at 0.**

---

## 6. Teens

**Decided: teens earn by the training day only.**

That is the rule that already exists and already runs for them (`lib/training-day/server.ts`): 20 account XP once a
day for a training day, the "Train today" goal, and the Training Kit looks by training weeks. It reads rows the server
already has, and keeps nothing the camera read.

`trainingEarn()` answers a teen with nothing and the reason `teen_training_day`. It does not count a teen's sets at
all. The earlier draft had a switch that could let teens earn per rep; it is removed, and a test fails if it comes
back. The training-day code was not touched.

Why this is the careful choice: for an under-18, nothing the camera reads is saved today, which is a deliberate
privacy rule. Paying on camera-counted work would mean the server keeping a number worked out from a minor's camera.

Still for counsel (`docs/LEGAL-REVIEW-PACK.md` §B9, questions 52 and 53): for adults, Privacy §5 says health data
"never earns Lab Credits, shards or any other reward". Camera-read training is not what that section calls health
data, but the sentence is close enough that the two should be read together.

---

## 7. Balance with competitive modes

- Account XP sets a **level**, which is shown, and does not make a player stronger in a match. Season XP moves the
  **season pass**, which pays looks and Lab Credits by tier. Not verified in this pass: that no competitive mode
  reads the level for matchmaking or strength. Check before switching on.
- Training must never pay what decides a game: hoops upgrade points, Creator ceilings, ladder rating, Practice Duels.
  The rule cannot (rule 5). The training **day** already pays 3 hoops points inside the daily 10; this proposal adds
  none.
- The season pass pays Lab Credits at some tiers, so season XP is a slow path to Lab Credits. With the placeholders, a
  completed session is about a tenth of one tier.
- With the placeholders the most a day can pay is 50 XP, 0.1% of the account's daily XP cap of 50,000 and less than a
  tenth of one ordinary game run. A cheat who claims it every day gains almost nothing.

---

## 8. What the owner sets

**Feel numbers** (all in `lib/rewards/trainingEarn.ts`, marked `assumption:`; none has been felt in play):

1. XP for a completed session (`XP_PER_SESSION`, 50).
2. Season XP for a completed session (`SEASON_XP_PER_SESSION`, 50).
3. Sessions that pay in a day (`SESSIONS_PER_DAY`, 1).
4. The share of a set's planned reps the camera must count (`SET_DONE_SHARE`, 0.8).

**Calls:**

5. Does "graded" mean counted by the camera (level 1) or seen by a coach (level 2)?
6. Does the session pay add to the training day's 20 XP, or replace it?
7. A session with no graded set (all mobility, say) pays nothing here and still earns the training day. Is that right?
8. The on-screen words. Draft: "Session complete · +50 XP" and, when a set fell short, "Set 2: 6 of 10 reps read.
   Move closer, or add more light." Never "verified". Never a word that blames the athlete for a rep the camera
   missed.
9. Does a session done in a coach's live session, or in a group session, pay the same as one done alone?

---

## 9. What wiring it would take (not done)

| Step | What | Sign-off |
|---|---|---|
| 1 | The owner's numbers and calls in §8 | **Owner** |
| 2 | Counsel on questions 52 and 53 | **Counsel** |
| 3 | A place for "today's paid sessions". It fits the pattern the training day uses: one zero-amount ledger row a day, keyed `training_session:<day>:<user>`. `assumption:` that needs **no schema change**; not proven here | Build; check the claim first |
| 4 | "How clearly seen" for a rep. The set reader does not give it today; the confidence floor's per-frame read has to be carried onto each rep (the rule's `seen` input) | Build, in the Mirror's files |
| 5 | The plan's graded sets and their planned reps, handed to the rule from the programme the session came from | Build |
| 6 | A claim route: the phone sends each graded set's reps (read, seen), the server applies plausibility checks and `trainingEarn()`, and pays inside the existing daily XP cap in one transaction. Adults only; a teen's phone never calls it | Build, behind a switch that ships off |
| 7 | The switch moves to `lib/rewards/switches.ts` as `rewards.trainingEarn`, default 0, with its feel-panel row | Build |
| 8 | A real-database test of the claim under repeated and simultaneous calls, as the training day has | Build |
| 9 | Switch on | **Owner** |

## Not verified

- No payout path was touched or run. `trainingEarn()` was tested alone.
- "No schema change" in step 3 is an assumption from how the training day is stored.
- That level and season XP give no competitive edge was not traced through every mode.
- The placeholder numbers were not felt in play. They are sized from the constants named above and nothing else.
- Whether 80% is the right share was not measured against how many real reps the camera misses. The Mirror's fixtures
  could answer that; it was not run.
