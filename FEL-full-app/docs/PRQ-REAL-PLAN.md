# PRQ-REAL: the PRQ as a real rating of the body (lane `prq-real`, 2026-12-27)

Owner, 2026-12-27: the PRQ becomes a real rating with real data about the body (`docs/OWNER-DECISIONS.md`, "2026-12-27").
Their choices: compared with **your age and sex**; changes play in **casual games only**; the overall is the **body only**, with real
basketball skills in a separate Hoops rating beside it. The same day, approving the plan: **"That works, research our own material as
well."** and, of the two books: "These are old versions that have been revised, can still be used as material."

Everything is behind `prq.realOn` (0 = today). No table, schema, policy or legal text is changed by this lane.

## 1. The score (`lib/prq-real/`)

Six ratings: Jump, Speed, Agility, Strength, Endurance, Movement. Recovery and Mental are not body results: shown apart, never counted.

- **A result keeps itself:** value, unit, test, how it was taken, date, error. A rating is never shown without it.
- **Curve:** the percentile for your age and sex becomes a normal z, then `75 + 24 × z/2.326` above the middle and `75 + 15 × z/2.326`
  below it, held to 60 to 99. So the middle person is 75, better than 84 % is 85, better than 90 % is 88, 99 needs the top 1 %.
- **Overall:** the plain mean of the ratings that have one, rounded; shown from 3 of 6, "4 of 6 tested" until complete. Under 3: no
  number and the next test to take.
- **A rating moves** only when the change beats both tests' own error (`1.645 × √(e₁² + e₂²)`, the jump check's rule).
- **Never counted:** played games, seeds, a unit that does not fit the test, a number outside the test's possible range.
- **Labels:** "you logged it", "coach timed", "camera, estimated". Only a clean measured result gets the mark.
- **No sound table:** the real result is shown with "no comparison yet" and stays out of the overall.
- **Sex not given:** the z is the middle of the men's and women's tables, and the row says so.

### Worked example (made up; pinned in `lib/prq-real/prq-real.test.ts`)

A man of 34. "Better than" is against the survey's or study's men of his age band.

| Rating | Real result | Middle of the table | Better than | Rating |
|---|---|---|---|---|
| Jump | 38.0 cm (15.0 in), hands on hips, camera | 32.4 cm | 76 % | 82 |
| Speed | 40 yd in 5.30 s, coach timed | no table | no comparison yet | none |
| Agility | side-step 56 (T-Drill 11.2 s shown beside it) | 52.9 | 66 % | 79 |
| Strength | 25 sit-ups in 30 s, logged | 27.3 | 34 % | 72 |
| Endurance | 60 shuttles | 62.2 | 46 % | 74 |
| Movement | single leg uneven, landing and ankle meet it | coach's standard | not a percentile | 80 |

Overall: (82 + 79 + 72 + 74 + 80) / 5 = **77**, "5 of 6 rated". Speed has no table for anyone, so 5 of 6 is the most a person can reach today.

## 2. Our own material beside the published source

Book numbers are from the **earlier version** of the Playbook and the Blueprint: the owner checks them against the revised text.

| Rating | Our own source | Published source used | Still missing |
|---|---|---|---|
| **Jump** | `docs/JUMP-PRO.md` §10 (hands-on-hips check, arms and no-arms never mixed); `docs/VERTICAL-EASY-AUDIT.md` §7 (two series); `programs/DUNK-PROGRAM.md` §7 to 10 (every 14 days: jump, arm swing score, approach, pogos); Blueprint ch 8, 11, 12 (arm swing worth about 10 to 20 %, approach 6 to 8 in over standing) | Hands-on-hips check: Finnish lifespan study 2026. Standing long jump: Japan's national survey 2025 | A comparison for the arms-free vertical and the approach jump. Force-plate pilot (`docs/JUMP-PILOT-PROTOCOL.md`) for any accuracy claim |
| **Speed** | `docs/SPRINT-BENCHMARK.md` §3 (hand times run 0.225 s fast on 40 yd); no standard in either book | None. No sound adult sprint table by age and sex was found | Everything: shows seconds, "no comparison yet" |
| **Agility** | Playbook ch 7 T-Drill: 10 yd, 5 left, 10 right, 5 back, 10 backpedal, touch each marker, no crossover, retest every 2 weeks; `docs/SPRINT-BENCHMARK.md` §3 (5-10-5 error) | T-Drill: same course as the published agility T-test, but no adult table could be opened. 20-second side-step (three lines 1 m apart): Japan's national survey 2025 | An adult T-test table; a T-Drill station in `lib/combine/catalogue.ts` (hand-timed) |
| **Strength** | Blueprint: relative to the body, never a bar total. Playbook ch 8: clean push-ups; Blueprint ch 9: 25 single-leg calf raises. `docs/VBT-BENCHMARK.md`: an estimated max needs two or more loads, always with its band, never for a minor | 30-second sit-ups (no gym) and grip: Japan's national survey 2025 | Push-ups, calf raises and lifts relative to body weight |
| **Endurance** | `lib/curriculum/blueprint.ts` m1/endurance: form held when tired, compare early and late. No test in either book | 20 m shuttle run and brisk walk: Japan's national survey 2025 | A comparison for the drop-off test, the 1.5 mile and the 12-minute run |
| **Movement** | Playbook ch 3 (single-leg 30 s each side: stable, borderline, fail; the gap between sides matters more than severity; every 4 weeks), ch 6 (12 in step, 3 s hold, two feet then one). Blueprint ch 7, 9, 14 (ankle 8 cm knee to wall, trunk rotation 45°, hip internal rotation 35°, under 10° side to side). `docs/MIRROR-ASSESS-THRESHOLDS.md` T1 to T3 bands (proposed, not signed) | None on purpose: the coach's standard, not a percentile | The owner's sign-off on the bands and on the scale in section 4 |

Never scored: posture checks (heel line, knee window, hip level, rib angle, head float), readiness, body weight. No risk wording anywhere.

### Where our material and a study disagree (both listed, the owner picks)

1. **Best or average.** The program compares set averages, never one jump. The Finnish study took the best of 3 to 6, so the comparison
   uses the best. "Did it change" is held back by the test's error and by the best of the last 28 days, so one bad day moves nothing.
2. **30 s on one leg.** Springer 2007 (549 adults, US clinic volunteers): the average best of three is 44.7 s of a 45 s limit at 18 to 39 and about 41 s
   to age 59. So 30 s is a pass mark most healthy adults meet, not a rank. The study found no difference between men and women.
3. **Arm swing.** The books say 10 to 20 %. Walsh 2007 found more: about 23 % in men and women (31 to 38 cm and 22 to 27 cm, 50 college
   students). No correction is applied either way: the two jumps are never compared.
4. **Hip rotation 35° for all.** Hogg 2018 (339 college athletes, not general adults) found 38° in women and 29° in men, so one line asks more of men.
5. **25 calf raises.** Hébert-Losier 2017 (566 adults, on a 10° slope): the middle was 24 for men and 21 for women. Only its summary could be opened.
6. **Practice or test.** The T-Drill's practice dose is 4 with 90 s rest. A test is all-out on a fresh day.

## 3. The published sources

| Source | Test | Sample | Licence | Used |
|---|---|---|---|---|
| Japan Sports Agency, national physical fitness survey, fiscal 2025 (published 2026-10), tables 1-1 to 1-3; test rules 20 to 64 | side-step, shuttle run, brisk walk, sit-ups, grip, long jump | 151 to 1,459 per sex and age band | Government of Japan standard terms (free reuse with credit, works with CC BY 4.0). Say it was edited | Yes |
| Koivunen et al. 2026, Scand J Med Sci Sports 36:e70322 | hands-on-hips jump, contact mat | 30,217 in all, mostly junior footballers; adult bands 4 to 502 | CC BY 4.0 | Adult bands of 30 people or more |
| Statistics Canada, table 13-10-0324-01 (2018 and 2019) | grip, step-test fitness | 5,797 measured, all ages | Statistics Canada Open Licence | Cross-check only: its test rules and row counts are not in the table |
| Norwegian adults, BMC Sports Sci Med Rehabil 2016, s13102-016-0059-4 | jumps, 40 s push-ups, balance | 726 | CC BY 4.0 | Held: the test rules are in an appendix we could not open |
| Winslow et al. 2025, Front Sports Act Living 7:1552365 | 1-minute push-ups | 152 staff of one company; 11 to 24 per band | CC BY 4.0 | No: too few |
| Canadian jump percentiles, Health Reports 2019 | arms-free jump | about 5,000 | Open licence | No: the page refused us. It also swings the arms, so it does not fit the hands-on-hips check |
| Pauole et al. 2000 | agility T-test | 304 college-aged | All rights reserved | No: only the summary opened, and college age only |
| Korea National Fitness Award | grip, shuttle run | 559,430 | CC BY-NC | No: not for commercial use |

**No sound adult comparison found:** sprints of any length, 5-10-5, T-Drill, lifts relative to body weight, push-ups to failure, calf raises,
arms-free vertical, approach jump, 1.5 mile and 12-minute run, ankle angle.

**What is not proven.** The survey people are Japanese adults who agreed to a fitness test; the Finnish adult groups are volunteers. The tables give a
mean and a spread, so a percentile assumes a bell curve: good near the middle, rough at the ends. Our jump is a phone estimate against a contact mat
and no published correction for that gap exists, so none is applied.

## 4. Settled by the coordinator, 2026-12-27 (the owner is told and may overrule)

1. **Movement:** meets the coach's standard 85, borderline 75, not yet 65; the weaker side counts and a gap between sides costs 5 more; at
   least 3 checks. **Waits for the coach's sign-off.** The row always says "coach's standard", never "better than".
2. **Retests:** Jump and Agility every 14 days, everything else every 28. Older than **56 days** is marked "retest", still shown and counted.
3. **Strength:** grip before sit-ups, and the rating names its test: "Strength, from grip", "Strength, from sit-ups, core only". Push-ups,
   calf raises and lifts relative to body weight stand beside it with "no comparison yet".
4. **Agility:** the T-Drill is the test you see; the 20-second side-step beside it gives the rating.
5. **Best and average:** the best is rated, because the study took the best of its jumps and the two must match. The average of the same tries
   is shown beside it. "Did it change" still needs more than both tests' error.
6. **"5 of 6 rated"** stays: Speed shows its real result and no rating.

## 5. Drafts, not shipped

- Asking for sex: "Compare me with: women / men / both. Stays on this phone. You can change or clear it any time."
- Asking for body weight: "Body weight, only to show a lift against it. Stays on this phone."
- Policy line: "If you choose a comparison group or type a body weight for your body ratings, it is kept on your device and is not sent to us."
- Promise line on the screen, from the program: "What I don't promise: inches, or that you'll dunk by a date."

## 6. Who, and what the reader reads (steps 3 and 4)

Adults as the scan gate allows. 13 to 17: own results on their own device, no rating, no comparison, nothing saved or shared; the reader
reads no row of theirs. Under 13, or no birth year: nothing.

`GET /api/prq/real` answers the signed-in person with their own rows and writes nothing. The score runs on their device, so sex and body
weight never reach the server. Camera numbers need the live saving opt-in, on the day they are read.

| Read | Becomes | Note |
|---|---|---|
| Quick Screen jump (hands on hips) | Jump | best rated, average and its own error beside it |
| Daily jump check | Jump | same; its table is not on production yet |
| Quick Screen squat, ankle, single-leg squat; posture screen's one-leg stand | Movement | 4 checks, 3 needed; a leg not finished is not graded; posture itself is never read |
| Coach's combine: jump, approach, 5-10-5, sprints | Jump, Agility, Speed | best attempt, "coach timed"; table not on production yet |
| Push-ups in the coach log | Strength, no comparison | only a set logged with nothing left (0 in reserve) |
| Squat, bench, deadlift (coach log, bar tracker) | beside Strength | heaviest in 56 days; against body weight on the device only |
| Old typed numbers with no test name ("4.8 sec") | "add the test's name" | shown, never rated |
| Shots by spot, dribbles, last 28 days | Hoops, beside | counts only |

**Left out:** everything a game wrote, seeds, typed "scores", jumps in games and dunk clips (arms swing), calf raises in the coach log (it has no
left or right), 3-cone and shuttle stations (no test in the catalogue), camera sprint times (not saved today).

**The gap.** Side-step, grip, sit-ups and shuttle run have nowhere to be typed WITH their name, so today a person can reach Jump and Movement at
most: 2 of 6, and no overall. The overall needs that entry form (section 8, question 1).

## 7. In the game (step 6, `prq.casualOn` 0, `prq.casualPoints` 10)

A real Jump, Speed or Strength over 75 adds a few points to one of the hoops ratings the builder already has: Jump to finishing, Speed to speed,
Strength to defense (assumption: the mapping, and 10 points at 99, a quarter of the way from 50 to 90). Same bands, same ceiling of 90. 75 and under,
no result, signed out, no answer in time, or a teen: exactly today, never less. Ranked, staked, arena, challenge, online and party runs return
before anything is asked. Today only Jump can add anything: Speed has no table, and no saved result rates Strength yet. The owner can try it with the panel in a playtest run.

### Where the old PRQ, which starts from random numbers, moves play today

| Place | Today | At `prq.realOn` 1 |
|---|---|---|
| `components/games/game-shell.tsx`: `grade` and `prq` to every game | the older games (3v3 3D, karate, soccer, snow, three-point, baseball, golf, dunk, surf, skate, big air, boss, tennis, rail) run at 0.9 to 1.15 speed and −0.1 to +0.3 hang | everyone READY: 1.0 and 0 |
| `components/games/karate-babylon.tsx`: `prqBand` | Karate Endless: health 0.92 to 1.12, speed, and which moves are open | no band = READY. **An ELITE or PRIMED account loses its extra moves there** |
| `app/play/dunkduel/_components/prove-it.tsx` | a filmed dunk is judged against it | the page's own 60 |
| `lib/story-service.ts`: doors at 55, 60, 70, 75 | shut under the number | open; the label can still say "PRQ 55+" |
| Versus karate, mixed combat, adventure, Venice, the coast, sanctuary | can read a band, nobody hands them one | the same: READY |
| `lib/coach-service.ts` | tells the AI coach the old number (not play) | **not changed yet**; goes with the screen |

The builder's ceilings read fresh measured results only, so they are not on this list. At 0 every one of these is as before.

## 8. The screen (step 5): the layout, not built. Waits for the coordinator

Profile "Stats" first, the same block on the card later and only what its owner chooses to show. One column at 390 px, `fel-*` classes, 12 px floor.

```
+--------------------------------------+
|  BODY RATING                         |
|   77   5 of 6 rated                  |  under 3: no number, "Test 1 more to get your rating"
|        Adults like you: men 30 to 34 |  no sex given: "adults 30 to 34"
|  Next: grip test, due 4 Jan    [Go]  |  one next test: untested first, then the oldest due
+--------------------------------------+
|  Jump                             82 |  bar 60 to 99, a tick at 75 "middle"
|  38.0 cm (15.0 in) · average 36.6    |  the real result, always the biggest line after the number
|  Better than 76 % of men 30 to 34    |
|  20 Dec · camera, estimated · +2.1 cm|  change only when it beats the error; else "about the same"
+--------------------------------------+
|  Speed                             - |
|  40 yd 5.30 s · average 5.36         |
|  No comparison yet                   |
|  18 Dec · coach timed                |
+--------------------------------------+
|  Agility, from the side-step      79 |
|  56 touches · Better than 66 %       |  T-Drill 11.2 s beside it, "no comparison yet"
+--------------------------------------+
|  Strength, from sit-ups, core only 72|
|  25 in 30 s · Better than 34 %       |  push-ups, calf raises, squat 1.4 x body: "no comparison yet"
+--------------------------------------+
|  Endurance, from the shuttle run  74 |
|  60 shuttles · Better than 46 %      |
+--------------------------------------+
|  Movement                         80 |
|  3 of 8 checks · Coach's standard    |  the side to work on, in words; never "better than"
+--------------------------------------+
|  4.8 sec, typed in May. Which test?  |  old rows: pick the test's name, or leave it
+--------------------------------------+
|  HOOPS (beside, not in the 77)       |
|  Shooting 41 of 96 · best: left wing |  makes by spot, last 28 days, no 60 to 99 number
|  Handles  212 dribbles, 18 crossovers|
+--------------------------------------+
|  How this works                      |  who you are compared with (Japan's national fitness survey; Finnish
|                                      |  volunteers for the jump), best of the tries, what is estimated
+--------------------------------------+
```

- A tap on a row opens its history and "how to test". A result over 56 days keeps its number and says "retest".
- Teens 13 to 17: the same rows with result, date, how and change. No numbers from 60 to 99, no "better than", no overall, no share button; from their own device.
- Not on it: anyone else's body numbers, a leaderboard, weight, looks, risk words, a promise.

**Questions before it is built** (my pick first):

1. **Where do named tests get typed?** On the device, like the teen results, with "saved on this phone". No table and no policy text needed; a new phone
   starts empty. Saving them to the account needs a place for the test's name, so it waits for the owner.
2. **How do you see it before it ships?** A development-only page under `app/dev`, with the made-up man above: the panel's knobs reach games only, never the profile.
3. **A 60 to 99 Hoops number?** No: nothing sound to compare makes with. Real counts first.
4. **Tier word beside the overall?** The brief asks for one. I would leave it out: "better than most" already says it, and the old tier words
   belong to the old number. If wanted: under 70 Building, 70 to 79 Solid, 80 to 89 Strong, 90 and up Standout.
5. **Asking for sex and body weight:** the words are in section 5 and wait for the owner. Until then: the middle of men and women, lifts in kg.
