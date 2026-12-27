# Group sessions: the plan

Owner, 2026-12-26: **"Make my training sessions in the app group sessions. Mirror what I was doing at the dstrkt."**

This is the plan, what is built, and what waits for the owner. His answers are quoted from
`docs/OWNER-DECISIONS.md`, "Group sessions, in-game screens and service answers not yet built (decision cards,
2026-12-26)". Nothing here is switched on: `lib/group-sessions/switches.ts` `GROUP_SESSIONS_ON = 0`, no page a
player can reach draws it, no schema changed, no dependency added, nothing deployed.

"dstrkt" appears nowhere in the repo. What is known about his sessions is what he answered on the cards, plus
his in-person group numbers in `lib/group-booking/config.ts` (6 to 8 people, two sessions a week, 8 weeks).

## 1. What he said, and what it became

| His answer | What it means in the build |
|---|---|
| "Stations / circuit" | The group is spread over stations and moves one along together. |
| "Small group, 3-8" | 3 to 8 athletes and one coach. A ninth phone is not seated. |
| "Live online, each on their own phone" | Each phone links to the coach only. |
| "25 min strength and conditioning  25 min skill/ movement/ plyos" | A session is two **blocks**, each with its own stations, timings and scoring. |
| "5-6 stations, quick rotations" | Five stations a block, one set, 20 s to move. Six fits: it is one more row of data. |
| "The clock, and I can hold or skip" | The session runs on the coach's clock. Hold, Go and Skip are the coach's three buttons. |
| "Graded reps only" | Only reps the camera read with no fault add to the standings. |
| "Jump measures where possible, coach-entered otherwise" | A jump station is scored by the phone's jump measure. Other plyo and skill stations take the coach's number. |
| "Live voice, adults only" | Planned on the 1-to-1 transport. Needs the relay (section 10). Not built. |
| "Vertical / broad jump", "Strength numbers" | The session ends on a vertical jump test. Broad jump and strength numbers are coach-entered (section 8). |
| "Both" (standing crew first, then open spots) | Section 5. Needs the database. |
| "Included with premium coaching only" | Section 5. No price of its own. |
| "Body weight and a band" | Every default station needs nothing or a band. Named products: section 15. |
| Recap, all four | Winners and bests are built. Streak, his notes and the shareable card need storage (section 9). |

## 2. What already existed and was reused

- **1-to-1 live sessions** (`lib/coach/live/**`, `docs/COACH-LIVE.md`, off behind `NEXT_PUBLIC_COACH_LIVE_ENABLED`).
  Reused, read-only: the 105-byte pose frame (`encodePose` / `decodePose`) and the clock sync (`ClockSync`).
  The transport to build on is its `LiveLink`: one per athlete, in a star from the coach's page, which is the
  follow-up `docs/COACH-LIVE.md` already names.
- **The Mirror's rep reader and grader** (`lib/coach/formReview`): squat, lunge, hip hinge, push-up. It runs on the
  athlete's phone. Its fault ids and labels are what the board shows.
- **The exercise library** (`data/library`, `lib/library/demo.ts reviewMovementOf`): every station is an approved entry.
- **The squads' reactions** (`lib/groups/types.ts REACTIONS`): the five shout-outs. No new words.
- **The jump check** (`lib/jump`): the measure a jump station will send. Not wired yet (section 7).
- **The design system** (`lib/design`, `components/ui/fel`) and the skeleton drawer (`app/play/mirror/assess`).

## 3. The session template

A template is data (`lib/group-sessions/template.ts`): blocks, each with stations, rounds, sets, work, rest, move and
round-break seconds, and a yes or no to scoring; a get-ready, a break between blocks, an optional test and finisher;
and the coach's voice slots.

The default (`templates/stationCircuit.ts`), 51 min 50 s:

| Block | Stations | Scored by |
|---|---|---|
| 1. Strength and conditioning, 5 rounds, 40 s work, 20 s move (24:40) | Bodyweight Squat, Pushups, Band Good Morning, Bodyweight Walking Lunge | camera, clean reps |
| | Mountain Climbers | not scored |
| 2. Skill, movement and plyometrics, 6 rounds, 30 s work, 20 s move (24:40) | Rocket Jump | the phone's jump measure, cm |
| | Standing Long Jump, Lateral Bound, Double Leg Butt Kick | the coach's number |
| | World's Greatest Stretch | not scored |
| Test, 60 s | Rocket Jump (vertical jump) | the phone's jump measure |

Every exercise and every number in that table is a first value for the owner to change (section 15).

## 4. Rotation and the clock

- **Rotation.** Each athlete has a slot for the whole session. On step s of a block with N stations they are at
  station (slot + s) mod N. Nobody is ever moved. A late joiner takes the next slot. Someone who drops keeps their
  seat and comes back to the station the rotation has reached. The two blocks may have different station counts.
- **The clock** is the coach's. Phones sync to it and work out the segment themselves, so nothing but the clock
  travels. Hold stops every phone on the same second; Skip moves the whole group to the next segment.

## 5. Scheduling, the crew, joining and what it is sold as (needs the database)

- A **crew** is a standing list the owner invites. A **session** is a time, a template and up to 8 places.
- **Joining** ("Both"): crew members hold their place until a cut-off before the session; places still empty after
  it open for booking to his other premium coaching clients. `assumption:` the cut-off is 24 hours. His call.
- **Invite-only at the door.** The coach's page seats only ids on the session's list. Built and tested: an uninvited
  phone is sent nothing and its messages are dropped.
- **Sold as** "Included with premium coaching only": no checkout of its own. The gate is the premium coaching
  entitlement (`lib/coach-store/premiumCoaching.ts`, not sellable today).
- **Attendance and streak.** Attendance is built (whole session, joined late, left early, part). A streak counts
  sessions attended in a row and is shown as a number that can grow. Missing a session ends the count quietly: no
  message, no lost reward, nothing taken away. For under-18s no streak pressure of any kind (no reminders, no
  "about to lose" wording).

## 6. The two screens (built, dev harness only)

- **Coach's board** (`components/group-sessions/coach-board.tsx`): the clock, the block and round, Hold / Go, Skip,
  End; up to eight tiles, each a stick figure, name, station, count and place; a chip on a tile only when the coach
  needs to look (Resting, Away, Not in frame). Tap a tile to open it: bigger figure, the fault the camera flagged on
  the last rep, a shout-out to that athlete, and the score steppers at a coach-scored station. On a wide screen the
  standings and a shout-out to everyone sit beside the grid.
- **Athlete's screen** (`components/group-sessions/athlete-view.tsx`): the clock, the station and the one after it,
  their own figure, their count, the round's board (name, station, number), the five shout-outs. A banner says so
  when the coach's link is down and tells them to keep going.
- **Recap** (`recap-panel.tsx`), the same on both: standings in clean reps, the best at each measured station,
  stations won, bests and first marks, attendance.
- `/dev/group-session` runs both over the real engine with simulated athletes (404 outside development).

## 7. Scoring

**"Graded reps only."** The standings are the sum of clean reps (read by the camera, no fault) at camera stations.
Raw reps and percent-of-own-best are also built and tested, unused.

**Stations the camera cannot grade**, as he chose:
- **Jump** stations: the phone measures the jump; the best of the visit is the score. The coach can enter it instead.
  *Not wired yet*: `AthleteSession.measure(cm)` is the seam; `lib/jump`'s reader has to call it from the phone's
  camera loop.
- **Coach-entered** stations: only the coach's number counts. A phone cannot score itself (tested).
- A broad jump is a distance along the floor. The phone's jump check measures height, so the broad jump is
  coach-entered and not faked.
- **Not scored** stations say "Not scored" and take no number.

**Open, his call.** A jump height and a coach's number are not reps. `assumption:` they win their own station and
set bests, and are **not** added into the standings. Alternatives: (a) place points per station (1st = 8, 2nd = 7…)
so every station counts equally; (b) keep as built. With (a) the standings stop being a count of clean reps.

Also `assumption:` the test is a measurement, not a contest, so it is left out of the standings; ties share a place.

## 8. Testing and progress

- The test block's result per athlete is in the recap (`Recap.test`) and `nextBests` carries each athlete's bests
  forward, keyed by station and seconds. Today both live in memory only.
- He tracks "Vertical / broad jump" and "Strength numbers". Built: vertical jump as the test. Proposed: a second
  test slot per session (the template holds one test and one finisher today) and a coach-entered "strength number"
  form outside the live session. `assumption:` "strength numbers" means max clean reps in a set time for bodyweight
  work; if he means loads lifted, that is a coach-entered number.
- Writing to progress history needs the database (section 14). An athlete's result is saved to their history only
  for adults by default; under-18 results follow the existing health-data rule.

## 9. The recap and where it goes

| He chose | State |
|---|---|
| "Winners and personal records to the crew" | Built on both screens. A first mark is called a first mark. Posting it to a crew feed needs storage. |
| "Attendance and streak for each athlete" | Attendance built. Streak needs storage. |
| "Your notes to each athlete" | Not built. A private note, coach to one athlete, written after the session. Adults only (free text). Needs storage. |
| "Shareable card" (adults only, never for teens) | Not built. First name, clean reps, bests; no one else's name without their yes. |

## 10. Coach voice

**"Live voice, adults only."** Not built. The plan:
- The coach's microphone is one audio track added to each athlete's existing 1-to-1 connection. No new dependency,
  no media server. Athletes hear the coach; they do not hear each other (that would need a mesh or a media server:
  a separate decision).
- The other agent's video-consent work (`worktree-agent-a1b63a91b0c11baf0`: `videoConsent.ts`, `videoSender.ts`)
  is untouched and unaffected: group sessions never carry video.
- **It needs the TURN relay** (`docs/SWITCH-ON-SESSION.md` step 1.5: coturn on a small VM, `PARTY_TURN_URLS`,
  `PARTY_TURN_SECRET`). Without it, voice fails for people on strict networks; the fallback relay carries pose and
  counts but not voice. Adding the service is the owner's step.
- Estimate, not measured: voice at about 32 kbit/s per listener is 256 kbit/s up from the coach for 8. If every
  athlete needed the relay that is about 115 MB through it per session; usually a minority do. A small VM covers it.
- **Until then, and always for a crew with anyone under 18:** pre-recorded lines in the template's voice slots.
  Every slot is `[PLACEHOLDER]` today and draws and plays nothing.

## 11. Network: measured

Shape: a star. Each phone talks to the coach's page only. No phone ever receives another athlete's pose (tested:
the in-memory hub refused zero such sends because none was attempted, and the coach sends no pose).

Measured over the scripted 51:50 session with 8 athletes:

| | Per second | Whole session |
|---|---|---|
| One phone, pose (10 frames of 105 bytes) | 1,051 bytes (8.4 kbit/s) | 3.3 MB with its counts |
| One phone, counts and pings | 15 characters, 0.6 messages | |
| Coach to all eight phones | 430 characters, 7.2 messages | |
| Coach, down from eight phones | 8.5 KB (68 kbit/s) | 26.5 MB |

Opening one tile raises that phone to 20 frames a second (2.1 KB/s). Largest messages: the seat list 512
characters, a board 167, the recap 1,612 (sent once).

- **netd is not used and needs no redeploy.** Its rooms cap at 6 and relay to everyone; a star over the 1-to-1
  links fits better.
- **TURN** is needed for voice only (section 10).

## 12. Failure modes (all built and tested in memory)

| What happens | What the session does |
|---|---|
| An athlete drops | Their tile says Away. Their seat and counts are kept. |
| They come back | Same seat, the station the rotation has reached. A reloaded phone is handed its counts back. |
| The coach's page drops | Every phone carries on by its own clock and keeps counting, with a banner. |
| The coach reloads on the same device | Carries on from what it saved: same second, seats and counts. |
| The coach comes back on another device | Asks the phones for the time and their seats, takes the newest, carries on. |
| A phone's clock is hours off | Synced by ping; every phone was within 120 ms of the coach all session. |
| A forged or late count | A total never goes down; nothing counts in a block that has not begun, at a station that is not scored, or at a coach-scored station. |

## 13. Safety and privacy

- **Adults first.** Premium coaching is adults only at launch, so the first crews are adults.
- **A crew with anyone under 18 or of unknown age** needs, before it can exist: no voice (recorded lines only), no
  video ever, fixed-list shout-outs only (already the only kind), no coach free-text notes, invited members only,
  no shareable card, no streak pressure, and a guardian's consent in wording the owner and a lawyer approve.
- **No video, ever**, in a group session. The screens hold no picture element and never ask for a camera stream of
  their own (tested).
- **Pose is not stored.** The coach's page keeps only the newest frame per athlete, in memory, and drops it after
  2 seconds. The recap and the coach's reload snapshot hold numbers only (tested).
- **Nothing typed travels.** Shout-outs and cues are keys from fixed lists; an unknown key shows nothing.
- A lawyer reads the camera and health-data handling before anything premium sells (owner, 2026-12-26).

## 14. What needs the database (proposal only; nothing was changed)

```prisma
model Crew           { id String @id @default(cuid())  coachId String  name String  createdAt DateTime @default(now()) }
model CrewMember     { crewId String  userId String  joinedAt DateTime @default(now())  @@id([crewId, userId]) }
model GroupSession   { id String @id @default(cuid())  crewId String  coachId String  templateId String
                       startsAt DateTime  openAt DateTime?  status String  /* scheduled | live | ended | cancelled */ }
model GroupSeat      { sessionId String  userId String  source String  /* crew | booked */  attended String?
                       visits Int?  @@id([sessionId, userId]) }
model GroupResult    { sessionId String  userId String  stationKey String  kind String  /* station | test | finisher */
                       value Int  unit String  /* cleanReps | cm | coach */  @@id([sessionId, userId, stationKey, kind]) }
model GroupCoachNote { sessionId String  userId String  note String  createdAt DateTime @default(now())  @@id([sessionId, userId]) }
```

No pose, no audio, no picture is in any of them. The engine is built against in-memory seams (`bests` in,
`Recap.nextBests` out), so it runs and is tested without these.

## 15. What needs the owner

1. **His words.** 22 voice slots in the default template, all `[PLACEHOLDER]`: welcome, one per block (2), one per
   station (10), work, ten left, rest, move, round break, block break, test, finisher, wrap. And his own shout-outs
   if he wants more than the five.
2. **The on-screen labels** in `components/group-sessions/words.ts` (new words, written plainly for him to change):
   Get ready, Work, Rest, Move on, Round break, Break, Test, Finisher, Session over, clean reps, "cm, best jump",
   "your coach scores this", Not scored, Block N of N, Round N of N, N counted, Next, Station, This round,
   Standings, You, Start, Hold, Go, Skip, End, Close, "Waiting for your coach to start", "Start when the crew is
   here", On hold, "Coach reconnecting. Keep going.", Working, Resting, Away, Not in frame, Shout-out, To everyone,
   Score, Save, Session recap, Stations won, Best of the crew, First mark, Personal best, was N, Attendance,
   "N of N stations", Whole session, Joined late, Left early, Part of the session, Your marks, No score.
3. **Feel numbers, all first values:** strength work 40 s, skill work 30 s, move 20 s, 5 and 6 rounds, one set,
   get ready 10 s, break between blocks 60 s, test 60 s; shout-outs 8 per 10 s; pose 10 and 20 frames a second.
4. **Which exercises** fill the ten stations, and which one is "skill" (no sport-skill entry is approved yet).
5. **Scoring** of jump and coach-entered stations in the standings (section 7).
6. **The relay** for live voice (section 10).
7. **The database change** (section 14) and the booking cut-off (section 5).
8. **Teens:** whether a teen crew exists at all, and the guardian consent wording (section 13).
9. **Named products.** He named a band and a board he used. They appear only as equipment an athlete can tick
   ("band"), with no brand name or artwork until he says so.
10. **The feel catalogue.** Four knobs are written but not registered, because an existing test pins another knob
    as the last entry and no existing assertion was to be changed:
    `train.groupSessions` 0 (0 to 1), `train.groupStrengthWorkSec` 40 (10 to 180), `train.groupSkillWorkSec` 30
    (10 to 180), `train.groupRotateSec` 20 (5 to 180), group "Train · group sessions", sources in
    `lib/group-sessions/switches.ts`.

## 16. For the library agent

The station card does not show the exercise demo yet; when it does it will use `components/library`'s stage.
Loops to check or author for the default stations (clips were not built here):
- `mountain-climbers`: `ex_mountain_climber` is on the failing list (a pop at the leg).
- `rocket-jump`, `standing-long-jump`, `lateral-bound`: the entries name the generic `jump` clip. A broad jump and
  a lateral bound each need their own loop (forward travel; side to side).
- `double-leg-butt-kick`: names the generic `sprint` clip.
- `worlds-greatest-stretch`: names the generic `stretch` clip.
- A bodyweight standing hip hinge with nothing to hand does not exist as an approved entry (the default uses the
  band good morning).

## 17. Build order

| Slice | State |
|---|---|
| 1. Engine: template, timeline, rotation, clock, scoring, recap | Built, tested |
| 2. Wire, in-memory transport, simulated athletes, scripted full session | Built, tested |
| 3. Coach's board, athlete's screen, recap, dev harness | Built, pictured |
| 4. Default template as data, voice slots | Built |
| 5. Real transport: a star of `LiveLink`s from the coach's page (touches `lib/coach/live`, another agent's files) | Next |
| 6. The phone's camera loop: the Mirror reader feeding `rep()`, the jump check feeding `measure()` | Next |
| 7. Database, crew, schedule, booking, entitlement | Owner: schema |
| 8. Progress history, streak, crew feed, coach notes, shareable card | After 7 |
| 9. Live voice | Owner: the relay |
| 10. Recorded lines played at each voice slot | Owner: his words and recordings |
| 11. Teen crews | Owner and a lawyer |
