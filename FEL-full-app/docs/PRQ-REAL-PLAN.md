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

## 4. For the owner to decide

1. **Movement beside percentiles.** Proposed: meets the coach's standard 85, borderline 75, not yet 65; the weaker side counts and a gap
   between sides costs 5 more; at least 3 checks. It can never pass 85, because a pass mark cannot say "better than most". The row says **"coach's standard"**.
2. **Retests**, from the program's rhythm: Jump and Agility every 14 days, everything else every 28. A result older than **56 days** (the
   program's length) is marked "retest", still shown and still counted. The brief said 90.
3. **A 20-second side-step beside the T-Drill.** The T-Drill is the Agility test you see first; the side-step is what gives a rating today.
4. **Endurance drop-off**, your own idea of it: four T-Drills at 90 s rest, last against first, in percent. Shown, no comparison.
5. **Sit-ups or grip for Strength.** Both have a sound table; grip is used when both exist. Neither is whole-body strength.

## 5. Drafts, not shipped

- Asking for sex: "Compare me with: women / men / both. Stays on this phone. You can change or clear it any time."
- Asking for body weight: "Body weight, only to show a lift against it. Stays on this phone."
- Policy line: "If you choose a comparison group or type a body weight for your body ratings, it is kept on your device and is not sent to us."
- Promise line on the screen, from the program: "What I don't promise: inches, or that you'll dunk by a date."

## 6. Who, and the phases

Adults as the scan gate allows. 13 to 17: own results on their own device, no rating, no comparison, nothing saved or shared. Under 13: nothing.

1. The score. 2. The tables. 3. A server reader over what is stored already. 4. The age rules. 5. The screen (waits for the
coordinator). 6. Casual play, own knob `prq.casualOn` (0).
