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

## 5. The words the owner approved

The owner said "Yes" to all three on 2026-12-27 (`docs/OWNER-DECISIONS.md`). Used exactly as written:

- "Compare me with: women / men / both. Stays on this device. You can change or clear it any time."
- "Body weight, only to show a lift against it. Stays on this device."  (owner 2026-12-29: "device" in place of "phone", everywhere the words stand)
- Privacy page: "If you choose a comparison group or type a body weight for your body ratings, it is kept on your device and is not sent to us."

Both questions are optional and only for adults; until answered, the middle of men and women. The privacy line follows the shipped `prq.realOn`
(`lib/prq-real/shipped.ts`), so page and feature go live together.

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

A Jump, Speed, Agility or Strength rating over 75 adds a few points to one of the hoops ratings the builder already has: Jump to finishing, the higher of Speed and Agility to
speed, Strength to defense (assumption: the mapping, and 10 points at 99, a quarter of the way from 50 to 90). Same bands, same ceiling of 90. 75 and under, no result, signed out, no
answer in time, or a teen: exactly today, never less. The run rates what the person's own page rates: the account's results and the tests typed on this device, against the group they chose.
Agility was added on 2026-12-29 because no sprint has a table, so Speed alone could never add anything.

**Where it reaches.** Casual 1v1 and 3v3 only. 3-Point, Dunk and Dunk Duel read no player rating at all today, not even the builder's, so a body adds nothing there. Ranked, staked, arena,
challenge, online and party runs return before anything is asked.

**How big it is** (`scripts/probes/hoops-builder/bands.mts`, a standard player):

| | Today, and any rating up to 75 | Body rating 87 | Body rating 99 |
|---|---|---|---|
| Top speed | 6.40 m/s | 6.45 | 6.50 |
| Ground covered in the first second | 5.39 m | 5.42 | 5.46 |
| Slide on defense | 4.35 m/s | 4.42 | 4.48 |
| Layups a decent thumb makes through a close defender | 51 in 100 | 52 | 53 |
| Steal reach | 1.60 m | 1.61 | 1.62 |
| Blocks, over a one-second spread of jump times | 31.1 in 100 | 31.6 | 32.1 |

**What the screen says**, on the start card under "Your hoops player", read from the run itself: "From your body rating: Finishing +8, Speed +4, Defense +8", or "Your body rating changes nothing in this
game yet. A rating over 75 adds a little." With no test: nothing.

**The owner's try, for one visit, while the switch is 0.** Signed in, open `/play/onevone?playtest=1&mybody=me` (or `/play/threevthree?...`) for your own results, `mybody=99` for a body rated 99
everywhere, `mybody=75` for the middle. It is a playtest run: it pays nothing and records no score. The server allows it only for an account named by a setting that already names the owner:
`FEEL_PANEL_USERS`, `FEL_SCAN_OWNER_EMAILS`, or the owner / admin role (`lib/prq-real/mayTry.ts`). Anyone else plays today's numbers and reads "This try is not open for your account."
Leaving the page ends it: nothing is kept. Pictures: `scripts/probes/prq-casual-probe.mts`. Tests: `tests/prq-real/casual.test.tsx`.

### Where the old PRQ, which starts from random numbers, moves play today

| Place | Today | At `prq.realOn` 1 |
|---|---|---|
| `components/games/game-shell.tsx`: `grade` and `prq` to every game | the older games (3v3 3D, karate, soccer, snow, three-point, baseball, golf, dunk, surf, skate, big air, boss, tennis, rail) run at 0.9 to 1.15 speed and −0.1 to +0.3 hang | everyone READY: 1.0 and 0 |
| `components/games/karate-babylon.tsx`: `prqBand` | Karate Endless: health 0.92 to 1.12, speed, and which moves are open | no band = READY. **An ELITE or PRIMED account loses its extra moves there** |
| `app/play/dunkduel/_components/prove-it.tsx` | a filmed dunk is judged against it | the page's own 60 |
| `lib/story-service.ts`: doors at 55, 60, 70, 75 | shut under the number | open |
| Versus karate, mixed combat, adventure, Venice, the coast, sanctuary | can read a band, nobody hands them one | the same: READY |
| `app/api/coach/chat/route.ts` (the live AI coach) and `lib/coach-service.ts` (an older prompt nothing calls) | send one or two of the random starting numbers, and "their weakest attribute", to the outside AI service (not play) | no number is read or sent; the coach is told it has none and asks what to work on |
| `lib/progression.ts`: the door's label | "PRQ 55+" on doors at 55, 60, 70, 75 | the label no longer names it |

The builder's ceilings read fresh measured results only, so they are not on this list. At 0 every one of these is as before.

## 8. The screen (step 5), built on `lane/prq-screen`

`/profile/body` is the page, `/profile/body/<test>` is each test's own page. Both are a 404 at `prq.realOn` 0. On `/profile` at 1 the old PRQ ring becomes the
big number and a row of six bars sits above Stats; the old "Measured skills" list and "Log a measurement" go, because those numbers never said which test they were.
Someone else's profile (`/u/...`) shows no body number and no old one.

- **One big number, one main button.** The button is always one next test: first what gives a rating (Jump, Strength, Agility, Movement, Endurance), then anything
  never tried (Speed), then the retest that is due, or will be first. Never grip (it needs a meter). Jump is the camera check when the person saves camera results, else the
  standing long jump. Endurance is the shuttle until we know which brisk walk is theirs, then the walk, which is gentler.
- **24 tests can be typed**, each with what you need, the steps, limits and an undo: Jump 4, Agility 3, Strength 4, Endurance 6 with the drop-off, Movement 4, Speed 6 (no comparison).
  Five of the six ratings can be reached with a tape measure and a phone. A number the test cannot give is refused. A number that is possible and unusual, or a quarter away from the last one,
  is asked about once ("If it is right, save it"). `assumption:` the "usual" range of each test (`lib/prq-real/entry.ts`), about four spreads either side.
- **Clocks.** 20 and 30 second counts, and the beeps of the shuttle run. `assumption:` the beep speeds are worked out from the official record sheet's run counts (8 km/h, 9, then half a km/h a
  level): they give exactly its 247 runs over 21 levels. Not checked against the official recording.
- **Where it is kept.** Typed results, the comparison group and body weight are in this browser's storage under a hash of the account (`lib/prq-real/phone.ts`), marked "saved on this phone". A new
  phone starts empty. Nothing is sent: `tests/prq-real/stays-here.test.tsx` and `scripts/probes/prq-screen-probe.mts`.
- **Old typed numbers** ("4.8 sec, May 3. Which test was it?"): name it or leave it, once.
- **Hoops** is its own card: makes, attempts and percentages by spot, dribbles, last 28 days. No 60 to 99 number. Its head is the same as a rating's, so one can take the empty place on the right.
- **13 to 17:** their own results, days and what moved, on their phone. No rating, comparison, overall, camera link, Hoops card, question about sex or weight. No request is made for them.
- **65 and over:** the comparison people stop at 64, and the page says so. Movement still rates.
- **No tier word** (coordinator, 2026-12-27). **Look at it:** `next dev`, then `/dev/prq`: a made-up man, woman, teen and an empty account. It is not in a production build.

Open, for later: the casual nudge (section 7) reads the account only, so a typed sit-up count does not move a game; saving typed tests to the account needs a place for the test's name.

## 9. The switch-on (`lane/prq-on`; the owner said yes on 2026-12-28)

One merge turns it on: `PRQ_REAL_ON` in `lib/prq-real/shipped.ts` is 1, and so is the row's `def` in `lib/feel-panel/knobs.ts`. **Back again is the same number at 0**: every place below,
the privacy text and its version follow that one constant. No table, saved run, streak, payout or stored entry changes either way.

The policy version is `2026-12-28` while the constant is 1 (one approved sentence in Privacy §5, nothing else) and `2026-10-27b` at 0. Nobody is asked to accept again: nothing reads the stored
version back.

| Place | At 1 |
|---|---|
| The top bar | An adult's body rating with its ring, or "Get your rating". Both open `/profile/body` |
| Every game's header, and its menu on a phone | The body rating, or nothing |
| Brain Brawl, Who Scene It | The same rating in place of the old badge, or nothing |
| The ladder | Your own body rating, or "Get your rating". Never anybody else's |
| Fuel | The rating beside the plan, or nothing. The plan itself reads a middle score of 50, not the random start |
| Edit profile | An adult: "Your body tests" and a link. The old attribute form is gone |
| 26 older drawn games | No "PRQ 52 · READY" line, no grade word, no floating "+N PRQ" |
| The end of a game | No PRQ tile. The run is saved as before |
| The creator card, its picture and its editor | No PRQ stat and no eight bars. A card is public, and a body number is nobody's to show around |
| "What to do next" on the Profile | Gone: every line of it came from the old eight numbers |
| The coach's roster, board, weekly draft, camp and AI coach | No PRQ and no change in it. A coach sees nothing of a body rating |
| The story's summit badge, the menu's default line, three lessons, Train | Reworded so they hold in both states |

A teen, a child under 13, an account without a birth year, and anyone looking at someone else: nothing in any of these places. Tests: `tests/prq-real/places.test.tsx`, `switch.test.tsx`. Pictures:
`scripts/probes/prq-places-probe.mts`.

One place was missed and is fixed since (lane `prq-coach`): the "Progression" panel on a public card showed the old number with a Verified mark. At `prq.realOn` 1 it shows what was earned only.

Left as they are, for the owner:

- The card's rarity colour: section 10, behind `prq.coachSignals`. The course texts: reworded there too.
- The session message to the Nexus gateway still carries `prqAfter`. The receiver is not in this repository, so whether it accepts a message without it cannot be checked
  here; the app's own route turns a missing one into 0, which a receiver could read as a score of nothing. Nothing is sent while `NEXT_PUBLIC_NEXUS_ENABLED` is unset.
- `prq.casualOn` stays 0: body results change no game yet, casual ones included.

### What a PRIMED or ELITE account loses in play

The old number starts at 40 to 70 for each of eight skills, at random. A new account is PRIMED by luck about 1 time in 20, never ELITE; the others got there by playing and by typed numbers.

| At 1, everyone is READY | RECOVERING (under 40) | READY (40 to 59) | PRIMED (60 to 79) | ELITE (80 and up) |
|---|---|---|---|---|
| Karate Endless: health | 92 to 100, **gains 8** | 100 | 106 to 100, loses 6 | 112 to 100, loses 12 |
| Karate Endless: walking speed | 0.90 to 1.00, gains | 1.00 | 1.05 to 1.00, loses 5 % | 1.15 to 1.00, loses 13 % |
| Karate Endless: time to chain a combo | same | 1.10 s | 1.27 to 1.10 s | 1.43 to 1.10 s |
| Karate Endless: named combos | same | Triple, Crusher | loses Sweep and Breaker | loses Sweep, Breaker and Storm |
| Older games: the player's speed (3v3 3D, karate, soccer, three-point, dunk) | 0.90 to 1.00, gains | 1.00 | 1.05 to 1.00 | 1.15 to 1.00 |
| Older games: hang time (dunk, big air, some points in snow and baseball) | −0.10 to 0, gains | 0 | +0.15 to 0 | +0.30 to 0 |
| Older games: the aiming and timing bars, pitches and enemies | 10 % slower to normal | normal | 5 % faster to normal, **easier** | 15 % faster to normal, **easier** |

Nothing is lost in the hoops, combat, board and adventure modes: no band is handed to them today. Two ways to soften it, if wanted: leave Karate Endless reading the old band until the real rating
can feed it, or open Sweep, Breaker and Storm to everyone there.

## 10. What a coach reads, and what to do next (lane `prq-coach`, 2026-12-28): `prq.coachSignals`, ships 0

| At 1 | What it is | Where |
|---|---|---|
| The coach's board: "Tests and planned sessions" | A test that went up, or down, past its own normal error since the last one (the same test, the same way of measuring, news for 14 days); the test that has waited longest for its retest; every planned session of the last 7 days done. A missed week keeps the line the board already had. One row an athlete, two lines, six rows | `lib/prq-real/coachSignals.ts`, `lib/coach/testSignalsServer.ts`, `components/coach/test-signals.tsx`, `GET /api/coach/test-signals` |
| "What to do next" on the Profile | One card or none: the next test while there are fewer than three ratings, then a retest that came, then the program for the lowest rating, then a test never taken | `lib/prq-real/nextMove.ts`, `components/prq-real/next-move.tsx` |
| A creator card's colour | Games won and best score only, the same thresholds with the old PRQ at 0. The Walk of Fame orders by games won | `lib/creator/cardColour.ts` |

Whose results a coach reads: an athlete on their live roster, a verified adult, with a live `coach_view` grant for that coach. A camera number also needs the live movement-save opt-in. Hand-timed
results come only from that coach's own combines, push-ups only from their own programs. The week's sessions need the live roster and the coaching age rule, so no teen today. Never read: the daily
jump check (readiness has its own row and rule), pain, health, and anything typed on the athlete's phone, which no server has. No rating and no comparison reaches a coach.

assumption: 14 days as the length of news is the board's own "current" window. The retest dates are section 4's.

The program for a rating: Vertical Jump for Jump; Athletic Foundation for Speed, Agility, Strength and Movement. Where the programs are not open, the plan builder is offered in the person's own words,
and never to somebody who already has a plan, because a new one replaces it. Endurance has no workout: the programs are light on it, and the builder files it under "Fitness and fat loss", which a
body rating must not point at. A new name for that goal would open it (`ASK` in `nextMove.ts`).

Look at it: `next dev`, then `/dev/prq?place=next&who=fresh`. Tests: `tests/prq-real/coach-signals.test.tsx`. Pictures: `scripts/probes/prq-next-probe.mts`.
