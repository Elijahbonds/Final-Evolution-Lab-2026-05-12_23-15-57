# Group sessions: the plan

Owner, 2026-12-26: **"Make my training sessions in the app group sessions. Mirror what I was doing at the dstrkt."**

This is the plan, what is built, and what waits for the owner. His answers are quoted from
`docs/OWNER-DECISIONS.md`, "Group sessions, in-game screens and service answers not yet built (decision cards,
2026-12-26)". **2026-12-28: he decided the coach sees each athlete's video on the board** ("The coach sees the
athlete" in that file); sections 6, 11 and 13 carry it. Nothing here is switched on: `lib/group-sessions/switches.ts` `GROUP_SESSIONS_ON = 0`, no page a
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
- **The jump check** (`lib/jump`): the measure a jump station will send. The live body reader is wired; the checked read is not (section 7).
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
- **The seams (2026-12-29, `lib/group-sessions/seams/`).** The crew, the schedule, places and the entitlement as
  interfaces (`types.ts`, shaped like section 14's proposed tables), the decisions as pure rules (`rules.ts`), stores
  that keep everything in memory (`memory.ts`) and the calls a page would make (`service.ts`, written against the
  interfaces only). The database step is a second implementation of `types.ts`. Nothing in the app imports the folder;
  there is no schema, migration or route. What the rules say today:
  - a crew member can take their place from the day the session is scheduled, and still after the cut-off while a
    place is left; someone off the list can book only from the cut-off (`assumption:` a claimed place is the hold;
    an unclaimed one opens);
  - eight places; the store gives the last place in one step, so two people can never both get it;
  - a place is only for a verified adult who is a premium coaching client of that coach; an athlete who has lost
    premium coaching since taking a place is not let in at the door (`assumption:`);
  - under 18 or age unknown cannot be put on a crew or book a place today (`TEEN_CREWS_ALLOWED = false`; section 13
    and 15.3 item 8 are unchanged). If that ever changes the door already fails closed: such a person is never
    eligible for video, their presence takes voice away from the whole session, and a booked place is never theirs;
  - the door hands the coach the list and who on it is a verified adult, and hands an athlete themselves only.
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
- **Video (2026-12-28).** A tile is that athlete's camera picture while they and the coach both agree
  (`video-tile.tsx`, the only picture element, coach's board only), and the stick figure otherwise. The board has
  "Ask to see athletes on camera" / "Stop asking for video". The athlete's screen puts the question once
  ("Turn on video" / "Not now"), then shows "Camera on: your coach can see you" with "Stop video" for as long as the
  picture is being sent. Ten new labels, all drafts (`VIDEO_W` in `words.ts`).
- **Athlete's screen** (`components/group-sessions/athlete-view.tsx`): the clock, the station and the one after it,
  their own figure, their count, the round's board (name, station, number), the five shout-outs. A banner says so
  when the coach's link is down and tells them to keep going.
- **Recap** (`recap-panel.tsx`), the same on both: standings in clean reps, the best at each measured station,
  stations won, bests and first marks, attendance.
- `/dev/group-session` runs both over the real engine with simulated athletes (404 outside development).
- **The station's demo (2026-12-29, section 16).** Between sets (get ready, moving, resting, waiting to start) the
  athlete's card shows the exercise library's own 3D stage playing that station's loop beside their own figure
  (`station-demo.tsx`). While they are working the card is their own figure alone. `assumption:` between sets only;
  his eye is the judge.
- **The coach's start screen (2026-12-29).** Before Start, "Ask to see athletes on camera: yes / no" is a switch that
  starts on (owner, 2026-12-28: "Start ticked"), drawn only when someone on the list is a verified adult. Once the
  session runs it is the board's button, as before.
- **The two page pieces (2026-12-29, switched off, mounted by no page).** `athlete-live.tsx` (the phone: the link, the
  camera loop, the demo, the video question) and `coach-live.tsx` (the board on the star of links). Both draw nothing
  while `train.groupSessions` is 0. Their logic is in `lib/group-sessions/athletePhone.ts` and `coachRoom.ts`, tested
  over real `LiveLink`s on the fake peer connection (`liveRoom.test.ts`). They wait for the door and the signal
  routes (section 14) before any page can mount them.
- `/dev/group-session?cam=a2` runs one athlete through the real camera loop on a made-up camera (`fakeCamera.ts`:
  Mirror test takes for the squat, lunge, hinge and push-up, a jump-test take for the jump); `demo=1` shows the
  station demos; `video=1` shows the video agreement with adults, a "Not now", an unanswered ask, and two athletes
  who are not adults.

## 7. Scoring

**"Graded reps only."** The standings are the sum of clean reps (read by the camera, no fault) at camera stations.
Raw reps and percent-of-own-best are also built and tested, unused.

**Stations the camera cannot grade**, as he chose:
- **Jump** stations: the phone measures the jump; the best of the visit is the score. The coach can enter it instead.
  Built 2026-12-27 (`lib/group-sessions/phone.ts`): each camera frame goes to the right reader for the station the
  athlete is at. A camera station uses the Mirror's own set reader (`lib/coach/formReview/reader.ts`); a jump
  station uses the games' live body reader (`lib/pose/BodyReader.ts`), which times each flight. Tested with the
  app's own made-up takes (four squats with one caving knee count 4 and 3 clean; three jumps of 40, 42 and 41 cm
  read within 4 cm). Nothing calls it from a real camera yet: the session has no page outside the dev harness.
- **The jump number is the live read, not the checked one.** The Mirror's checked jump (`gradeT5` with `lib/jump`'s
  re-timing and refusals) reads a whole recorded take with the space check's calibration, so it cannot score a jump
  as it lands. **The TEST is now the checked number (2026-12-28)** when the page gives the camera's shape
  (`testAspect`): `lib/jump/seam.ts` `readJumpTake(frames, { aspect })` does the stand, `gradeT5` and
  `bestJumpRecord` in one call and changes no number (it equals the three calls exactly on nine bench takes).
  `phone.ts` keeps the test's frames and reads them each time a jump has landed and settled; that best is what the
  session records, and the live reader's height is not. Two limits: a jump landing in the last moment of the test is
  not read in time; and the session keeps the largest number it was given. Every other jump station is still the
  live read. `assumption:` jumps under 5 cm are ignored as hops.
- **Coach-entered** stations: only the coach's number counts. A phone cannot score itself (tested).
- A broad jump is a distance along the floor. The phone's jump check measures height, so the broad jump is
  coach-entered and not faked.
- **Not scored** stations say "Not scored" and take no number.

**Open, his call: do jump and coach-scored stations count overall?** Both ways are built (2026-12-27). A template
carries `standings`:
- `gradedReps` (the default, his answer): the standings are clean reps at camera stations. A jump or a coach's
  number wins its own station, sets bests, and adds nothing to the total.
- `placePoints`: every scored station is worth the same. At each one the crew is ranked (clean reps there over the
  whole session; the best jump; the coach's best number). First takes as many points as there are athletes, second
  one fewer; a tie shares the higher points; no score, no points. The finisher counts as one more station. The
  board then says "points", and clean reps still show beside them.
No template uses `placePoints`. With it the standings stop being a count of clean reps, which is why it is his call.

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
- Video is separate from voice and is now in the plan (owner, 2026-12-28; section 11, "Video on the board"). It
  reuses `videoConsent.ts` and `videoSender.ts` as they are.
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

**The real link (2026-12-27).** `lib/group-sessions/star.ts` is the star as code: `CoachStar` holds one link per
athlete, `AthleteStar` holds one link, to the coach. A session start, counts, the board, a dropped athlete and the
relay's slower pose rate all run over it in tests with two-ended fake links. `LiveLink`'s `sendCtl`, `sendPose` and
`close` fit the link shape (checked by the compiler). The fake peer connection in
`lib/coach/live/link-video.test.ts` is private to that test file, so it could not be imported.

**It runs on `LiveLink` (2026-12-28).** The one change section 11 asked for was made in `lib/coach/live/link.ts`
(+26 -9 lines): `LinkOptions<M = Ctl>` / `LiveLink<M = Ctl>` with an optional `parse`, and an optional
`video: false`. A 1-to-1 link passes neither and runs the same statements as before; no existing test in
`lib/coach/live` or `tests/coach-live` was edited and all pass. `lib/group-sessions/liveStar.ts` makes the star's
links out of real `LiveLink`s with the group's parser, and returns nothing while `train.groupSessions` is 0.
`liveStar.test.ts` runs a coach and three phones over real links on a two-ended fake peer connection
(`tests/helpers/fakePeer.ts`): a session start, counts to the board and back, the star's shape, a session with no
direct path (through the relay), a phone that reloads, a phone that leaves.

Still missing before a real session, none built:
1. **A way to open the link.** `HttpSignaller` talks to a booked 1-to-1 session's routes. A group needs the same
   routes per (session, athlete) pair, behind the group's own entitlement check. Needs the database (section 14).
   `liveStar.ts` takes the signaller from its caller for this reason.
2. **The door.** Who is in the session and who is a verified adult must come from the server. `liveStar.ts` and the
   two session classes take that answer as an option; nothing supplies it yet, so today nobody is eligible.
3. **A run on real phones.** Nothing here has been through a real browser's peer connection or a real camera.

### Hardening found by testing the pages on the links (2026-12-29)

- **A late joiner on a link that started through the relay was never asked for video.** The coach's page could seat
  the phone and send its ask before that phone's direct channel opened; the phone then wiped the ask when the channel
  came up. Fixed in `athlete.ts`: the coach's ask is cleared when the link goes down (and on the coach's own hello),
  not when it comes up.
- **"Camera on: your coach can see you" could show with no camera on the link** (both said yes, the camera gave no
  track). The phone's page now says it only while a track really is on the link (`athletePhone.ts`).
- **The picture's size follows the open tile with no page code**: the coach opening a tile raises that phone's pose
  rate, and the phone's page moves its picture to the larger size on the same signal, and back.
- **After the coach's page reloads** the new page starts ticked again and an athlete's standing yes still stands, so
  their camera comes back on without a new tap (the 1-to-1 session behaves the same way). An athlete who had said
  "Not now" is not asked again. Flagged for the owner in section 15.3.
- Pinned by test as well: the under-18 or unknown-age phone's camera is never asked for a video track; a phone that
  reloads loses its yes and is asked again; an athlete who leaves keeps seat and count and their picture is not
  handed to a tile; the coach's page opens one link per invited athlete and closes them all.

### Video on the board (owner, 2026-12-28: "Yes, I see each athlete's video on my board")

This replaces the earlier rule that a group session never carries athlete video. Built behind the same switch:

- **One agreement per athlete**: the coach and that athlete, the 1-to-1 rule (`lib/coach/live/videoConsent.ts`), held
  per athlete by `CoachSession` and per phone by `AthleteSession`. The coach's yes is "ask athletes for video",
  chosen before starting or on the board; the athlete's yes is their own tap on the question their phone puts once.
- **To the coach only.** An athlete's camera track goes on that athlete's one link, which ends at the coach's page.
  `CoachStar` has no call that sends a picture or takes a stream in; the coach's `LiveLink` never sends video. What
  a phone is told about video is one bit about itself (`{"t":"vd","a":1}`, 16 characters).
- **No track before the tap.** The page's `LiveVideoSender` makes the camera track only while both yeses stand, and
  takes it off the link and ends it inside the call that stops it (tested on the links).
- **Under 18 or age unknown: never.** Their link is made with `video: false` (no slot at all), their phone is not
  asked, and a yes from it, forged or not, reaches no tile (tested).
- **The board** shows the picture in a tile only while that athlete agrees and a stream is there; a stream without
  the agreement is never drawn. The athlete's screen has no picture element and cannot show anyone.

**What eight pictures cost. ESTIMATES, not measured** (the skeleton row is measured; no real camera has been through
this build). A picture is capped at the sender: longer edge, frames a second, and bit rate.

| Into the coach's page | Per athlete | 8 athletes | Whole 51:50 session |
|---|---|---|---|
| Stick figures only (measured) | 8.4 kbit/s | 68 kbit/s | 26.5 MB |
| **Small tiles: 320 px, 15 a second, 150 kbit/s (the build's first value)** | 150 kbit/s | 1.2 Mbit/s | about 470 MB |
| Small tiles, one tile open at 640 px, 24 a second, 500 kbit/s (first value) | | 1.55 Mbit/s | about 600 MB |
| Medium tiles: 426 px, 15 a second, 250 kbit/s | 250 kbit/s | 2.0 Mbit/s | about 780 MB |
| Large tiles: 640 px, 24 a second, 500 kbit/s | 500 kbit/s | 4.0 Mbit/s | about 1.6 GB |

- The first values are the small tile with the opened tile larger: about 18 to 23 times the stick figures. Each phone
  sends about 58 MB a session instead of 3.3 MB. A tile on a board of eight is small on screen, so 320 px is enough to
  see a body; the opened tile is where detail matters. `GROUP_VIDEO` in `lib/group-sessions/liveStar.ts`; his eye is
  the judge. The 1-to-1 session measured about 514 kbit/s for 640x480 at 20 a second, which is where the large row
  comes from.
- The stick figures keep going beside the picture: the rep count and the form flags come from them, not the video.
- Not measured and a real risk: the coach's device decoding eight pictures at once, and a phone encoding video while
  it runs the pose model.

**It needs the relay (TURN).** Video and voice cannot use the app's own fallback, which carries numbers only. On a
network with no direct path an athlete's tile stays a stick figure unless the relay from the switch-on checklist is
set up (`docs/SWITCH-ON-SESSION.md` 1.5 / 3.7: coturn on a small VM, `PARTY_TURN_URLS`, `PARTY_TURN_SECRET`).
What a session costs through it, `assumption:` cloud network egress at about $0.08 to $0.12 a GB (no price was
looked up or quoted by a provider):
- Only the athletes with no direct path go through the relay; usually that is a minority.
- Worst case, all eight relayed, small tiles plus voice: about 0.6 to 0.7 GB a session, about 5 to 9 cents.
- With large tiles: about 1.7 GB, about 14 to 20 cents.
- Plus the VM itself, running whether or not a session is on (a small one is a few dollars a month).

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
  video ever for that athlete (built: never asked, no video slot on their link), fixed-list shout-outs only (already the only kind), no coach free-text notes, invited members only,
  no shareable card, no streak pressure, and a guardian's consent in wording the owner and a lawyer approve.
- **Video (owner, 2026-12-28: "Yes, I see each athlete's video on my board").** This replaces "No video, ever".
  An adult athlete is asked at the start of each session and chooses; the picture goes to the coach only; no athlete
  receives another athlete's; either stops it at once; nothing is recorded. The athlete's screen holds no picture
  element; the coach's board holds one per agreeing athlete (tested). The privacy sentence for this is a draft
  (`docs/DRAFT-privacy-corrections.md` card 3).
- **Pose is not stored.** The coach's page keeps only the newest frame per athlete, in memory, and drops it after
  2 seconds. The recap and the coach's reload snapshot hold numbers only (tested).
- **Nothing typed travels.** Shout-outs and cues are keys from fixed lists; an unknown key shows nothing.
- A lawyer reads the camera and health-data handling before anything premium sells (owner, 2026-12-26).

## 14. What needs the database (proposal only; nothing was changed)

**Why this is text and not a file in `prisma/pending/`.** The repo's rule (`lib/data-rights/registry.test.ts`) fails
the build when a table in `prisma/pending/*.sql` has no entry in `lib/data-rights/registry.ts`, and
`scripts/pending-sql-tests.ts` reads every file there. So a pending file cannot land without a registry edit, and
both are written here for the owner to approve first. No `schema.prisma` edit.

**Names.** `GroupSeat` and `GroupClass` already exist in `prisma/pending/2026-11-02-group-booking.sql` (his in-person
gym groups). These tables are prefixed `Crew` so the two never collide.

```sql
-- prisma/pending/<date>-crew-sessions.sql (PROPOSAL). Additive only: six new tables. No foreign key to "User"
-- (user ids are plain text, as in the coach and group-booking tables). No pose, sound or picture in any of them.
CREATE TABLE IF NOT EXISTS "Crew" (
  "id" TEXT PRIMARY KEY, "coachUserId" TEXT NOT NULL, "name" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX IF NOT EXISTS "Crew_coachUserId_idx" ON "Crew" ("coachUserId");

CREATE TABLE IF NOT EXISTS "CrewMember" (
  "crewId" TEXT NOT NULL REFERENCES "Crew"("id") ON DELETE CASCADE, "userId" TEXT NOT NULL,
  "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY ("crewId", "userId"));
CREATE INDEX IF NOT EXISTS "CrewMember_userId_idx" ON "CrewMember" ("userId");

CREATE TABLE IF NOT EXISTS "CrewSession" (
  "id" TEXT PRIMARY KEY, "crewId" TEXT NOT NULL REFERENCES "Crew"("id") ON DELETE CASCADE,
  "coachUserId" TEXT NOT NULL, "templateId" TEXT NOT NULL, "startsAt" TIMESTAMP(3) NOT NULL,
  "openAt" TIMESTAMP(3),                       -- when unfilled spots open for booking; NULL = crew only
  "status" TEXT NOT NULL DEFAULT 'scheduled',  -- scheduled | live | ended | cancelled
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX IF NOT EXISTS "CrewSession_crewId_startsAt_idx" ON "CrewSession" ("crewId", "startsAt");

CREATE TABLE IF NOT EXISTS "CrewSeat" (
  "sessionId" TEXT NOT NULL REFERENCES "CrewSession"("id") ON DELETE CASCADE, "userId" TEXT NOT NULL,
  "seat" INTEGER,                              -- 1..8; UNIQUE with the session, so a session never holds nine
  "source" TEXT NOT NULL,                      -- crew | booked
  "attended" TEXT,                             -- whole | late | leftEarly | part; NULL = did not come
  "visits" INTEGER, PRIMARY KEY ("sessionId", "userId"));
CREATE UNIQUE INDEX IF NOT EXISTS "CrewSeat_sessionId_seat_key" ON "CrewSeat" ("sessionId", "seat");
CREATE INDEX IF NOT EXISTS "CrewSeat_userId_idx" ON "CrewSeat" ("userId");

CREATE TABLE IF NOT EXISTS "CrewResult" (
  "sessionId" TEXT NOT NULL REFERENCES "CrewSession"("id") ON DELETE CASCADE, "userId" TEXT NOT NULL,
  "stationKey" TEXT NOT NULL, "kind" TEXT NOT NULL,   -- station | test | finisher
  "value" INTEGER NOT NULL, "unit" TEXT NOT NULL,     -- cleanReps | cm | coach
  PRIMARY KEY ("sessionId", "userId", "stationKey", "kind"));
CREATE INDEX IF NOT EXISTS "CrewResult_userId_stationKey_idx" ON "CrewResult" ("userId", "stationKey");

CREATE TABLE IF NOT EXISTS "CrewCoachNote" (
  "sessionId" TEXT NOT NULL REFERENCES "CrewSession"("id") ON DELETE CASCADE, "userId" TEXT NOT NULL,
  "coachUserId" TEXT NOT NULL, "note" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY ("sessionId", "userId"));
CREATE INDEX IF NOT EXISTS "CrewCoachNote_userId_idx" ON "CrewCoachNote" ("userId");
```

```ts
// lib/data-rights/registry.ts (PROPOSAL; the erase rules are the owner's and a lawyer's to confirm)
Crew:          { subjects: [{ col: 'coachUserId', export: true, erase: 'delete', why: "The coach's own crew; its members, sessions and results go with it." }] },
CrewMember:    { subjects: [{ col: 'userId', export: true, erase: 'delete', why: OWN }] },
CrewSession:   { subjects: [{ col: 'coachUserId', export: true, erase: 'delete', why: "The coach's own schedule." }] },
CrewSeat:      { subjects: [{ col: 'userId', export: true, erase: 'delete', why: "The person's own seat and attendance; a future seat is freed." }] },
CrewResult:    { subjects: [{ col: 'userId', export: true, erase: 'delete', why: "The person's own training numbers (health data: saved for 18 and over only)." }] },
CrewCoachNote: { subjects: [
  { col: 'userId', export: true, erase: 'delete', why: 'A note about the person; it goes with them.' },
  { col: 'coachUserId', export: OTHERS, erase: { scrub: { note: '' } }, why: "The coach's words about someone else: the athlete's record stays, the words go." },
] },
```

`assumption:` deleting a coach deletes the crew and everyone's results in it; the alternative is to keep each
athlete's results and blank the coach. `CrewResult` holds training numbers, so by the privacy policy's approved
wording it is written for adults only. The engine is built against in-memory seams (`bests` in, `Recap.nextBests`
out), so it runs and is tested without any of this.

## 15. What needs the owner

### 15.1 His words: the 22 coach lines (card-ready)

Every one is `[PLACEHOLDER]` and draws and plays nothing. Each is a line of text on screen, a recording, or both.
`assumption:` the lengths are proposed limits, not built: 60 characters is what fits one line under the clock on a
phone held sideways, and a clip must end before the thing it announces does.

| # | Slot | When it fires | Longest text | Longest clip |
|---|---|---|---|---|
| 1 | welcome | Once, when the session starts (the 10 s get ready) | 60 | 8 s |
| 2 | part-strength | Once, as block 1 (strength and conditioning) begins | 60 | 8 s |
| 3 | part-skill | Once, in the 60 s break, as block 2 (skill, movement, plyos) begins | 60 | 8 s |
| 4 | station-squat | Each time an athlete arrives at the squat station (to that athlete) | 60 | 6 s |
| 5 | station-pushup | Arriving at the push-up station | 60 | 6 s |
| 6 | station-hinge | Arriving at the band hinge station | 60 | 6 s |
| 7 | station-lunge | Arriving at the lunge station | 60 | 6 s |
| 8 | station-climbers | Arriving at the mountain climbers station | 60 | 6 s |
| 9 | station-jump | Arriving at the jump station | 60 | 6 s |
| 10 | station-broad | Arriving at the broad jump station | 60 | 6 s |
| 11 | station-bound | Arriving at the side bound station | 60 | 6 s |
| 12 | station-kick | Arriving at the butt kick station | 60 | 6 s |
| 13 | station-stretch | Arriving at the stretch station | 60 | 6 s |
| 14 | work | Every time the work clock starts (55 times) | 24 | 2 s |
| 15 | ten-left | Ten seconds before each work ends | 24 | 2 s |
| 16 | rest | Every time a rest starts (none in the default: one set per station) | 24 | 2 s |
| 17 | rotate | Every time the group moves on (20 s) | 24 | 3 s |
| 18 | round-break | Between rounds, where a template has a round break (none in the default) | 40 | 5 s |
| 19 | part-break | The 60 s break between the two blocks | 60 | 8 s |
| 20 | test | As the jump test starts | 60 | 6 s |
| 21 | finisher | As a finisher starts (none in the default) | 60 | 6 s |
| 22 | wrap | Once, when the session ends, over the recap | 60 | 10 s |

Also his: more shout-outs than the squads' five, if he wants them.

### 15.2 The on-screen labels (58, all new words; `components/group-sessions/words.ts`)

Plain labels written by the build for him to read and change. None is his voice.

| Where | Labels |
|---|---|
| The clock's word (9) | Get ready · Work · Rest · Move on · Round break · Break · Test · Finisher · Session over |
| Under the count (4) | clean reps · cm, best jump · your coach scores this · Not scored |
| Where you are (5) | Block 1 of 2 · Round 1 of 5 · 12 counted · Next · Station |
| Boards (5) | This round · Your marks · Standings · points · You |
| Coach's controls (8) | Start · Hold · Go · Skip · End · Close · Score · Save |
| Waiting and trouble (4) | Waiting for your coach to start · Start when the crew is here · On hold · Coach reconnecting. Keep going. |
| An athlete's state (4) | Working · Resting · Away · Not in frame |
| Shout-outs (2) | Shout-out · To everyone |
| Recap (13) | Session recap · Place 1 · Clean reps · Stations won · Best of the crew · First mark · Personal best · was 12 · Attendance · 9 of 11 stations · Test · No score · Simulated athletes (dev only) |
| Attendance (4) | Whole session · Joined late · Left early · Part of the session |

**Live page labels (3, added 2026-12-29, drafts; `LIVE_W` in the same file).** Camera off: reps are not counted ·
Start camera · The camera did not start. The page has no sentence explaining why the camera is wanted: that wording
is his. The start-screen switch reads "Ask to see athletes on camera: yes" / "…: no" (the existing label and two
plain words). The demo box reuses the exercise library's own "Demo", "No 3D demo for this one yet." and
"3D is off on this device."

**Video labels (10, added 2026-12-28, all drafts; `VIDEO_W` in the same file).** Your coach would like to see you on
camera. · Only your coach sees it. The other athletes do not. You can stop at any time. Nothing is recorded. ·
Turn on video · Not now · Stop video · Camera on: your coach can see you · Your coach sees your stick figure ·
Ask to see athletes on camera · Stop asking for video · Video. ("Turn on video" and "Stop video" are the 1-to-1
session's approved buttons.)

### 15.3 The rest

3. **Feel numbers, all first values:** strength work 40 s, skill work 30 s, move 20 s, 5 and 6 rounds, one set,
   get ready 10 s, break between blocks 60 s, test 60 s; shout-outs 8 per 10 s; pose 10 and 20 frames a second.
4. **Which exercises** fill the ten stations, and which one is "skill" (no sport-skill entry is approved yet).
5. **Scoring** of jump and coach-entered stations in the standings (section 7).
6. **The relay** for live voice (section 10).
7. **The database change** (section 14) and the booking cut-off (section 5).
8. **Teens:** whether a teen crew exists at all, and the guardian consent wording (section 13).
9. **Named products.** He named a band and a board he used. They appear only as equipment an athlete can tick
   ("band"), with no brand name or artwork until he says so.
11. **Video after the coach's page reloads (2026-12-29).** Today an athlete who had said yes is on camera again as
    soon as the coach's new page asks, with no new tap. Should the phone ask again instead?
12. **The demo on the athlete's card (2026-12-29)** shows between sets only, beside their own figure. His eye.
13. **Live jump reads at 30 frames a second** came out 47, 43 and 39 cm for made-up jumps of 40, 42 and 41 cm (within
    4 cm at 60 a second). The checked jump test asks the camera for the faster rate; the group page does not yet.
10. **The feel catalogue.** Registered 2026-12-27, the last block of `lib/feel-panel/knobs.ts`:
    `train.groupSessions` 0, `train.groupStrengthWorkSec` 40, `train.groupSkillWorkSec` 30, `train.groupRotateSec` 20.

## 16. The station's demo, and for the library agent

**Built 2026-12-29.** The station card shows the exercise demo on `components/library`'s stage
(`components/group-sessions/station-demo.tsx`; which loop is `lib/library/demo.ts` `demoFor`'s answer for the
station's library entry, through `lib/group-sessions/stationDemo.ts`). A station whose entry has no faithful loop, or
that the library hides, shows a plain box with the station's name and the library's own line "No 3D demo for this one
yet."; it never plays another movement. No clip was authored here.

Measured 2026-12-29 (`stationDemo.test.ts` prints it): all ten default stations have a loop today.
`squat` ex_squat · `pushup` ex_pushup · `hinge` ex_good_morning · `lunge` ex_walking_lunge_bw ·
`climbers` ex_mountain_climber · `jump` ex_jump · `broad` ex_broad_jump_stick · `bound` ex_lateral_bound ·
`kick` ex_heel_kick_jump · `stretch` ex_worlds_greatest.

Measured by the library lane 2026-12-29 (round 4; this replaces the earlier note that stations lacked loops and that
`ex_mountain_climber` might be on the failing list):
- None of the ten loops is on the motion guard's list (`scripts/library-clip-quality-allowlist.ts`), on either body.
  `ex_mountain_climber` passes it: its sharpest moment reads x2.0 on the male body and x1.2 on the female one, against a
  limit of x2.5.
- Four of the ten are on the form guard's list (`scripts/library-clip-form-allowlist.ts`) for a foot that slides:
  `ex_jump` 0.059 m, `ex_heel_kick_jump` 0.055 m, `ex_walking_lunge_bw` 0.359 m (also sink 0.063 m and a joint 19 degrees
  past range), `ex_lateral_bound` 0.672 m. These are known, listed faults, not new ones; the other six are clean there.
- A bodyweight standing hip hinge LOOP exists (`ex_bw_hinge`, shown by the lesson `bodyweight-hip-hinge` and the catalogue's
  "Bodyweight RDL, 3-Second Hold"). What does not exist is an approved library ENTRY with nothing to hand, so the default
  station still uses the band good morning (the demo shows the band only where the library's held-gear switch is on).
  Owner's question, recorded: "Should the library get an approved entry for a bodyweight standing hip hinge, so the hinge
  station can use it instead of the band good morning?"

## 17. Build order

| Slice | State |
|---|---|
| 1. Engine: template, timeline, rotation, clock, scoring, recap | Built, tested |
| 2. Wire, in-memory transport, simulated athletes, scripted full session | Built, tested |
| 3. Coach's board, athlete's screen, recap, dev harness | Built, pictured |
| 4. Default template as data, voice slots | Built |
| 5. Real transport: a star of `LiveLink`s from the coach's page | Built 2026-12-28 on real `LiveLink`s; 2026-12-29 the two page runtimes on it, with late join, reload, drop and no-direct-path tested on a fake peer connection; needs signal routes and the door (database) |
| 5b. Athlete video to the coach's board, by each athlete's own yes | Built 2026-12-28 behind the switch; 2026-12-29 the ask starts ticked on the coach's start screen and the picture's size follows the open tile; needs the door, the relay, real phones |
| 6. The phone's camera loop: the Mirror reader feeding `rep()`, the body reader feeding `measure()` | Built; 2026-12-29 wired into the athlete's page piece (`athlete-live.tsx`, off) and the dev harness (`?cam=`), counting from a made-up camera feed; no real camera or phone has run it |
| 6b. The station's demo on the athlete's card (section 16) | Built 2026-12-29, pictured in the dev harness |
| 7. Database, crew, schedule, booking, entitlement | 2026-12-29: the seams only (`lib/group-sessions/seams/`: interfaces, the rules, in-memory stores, tests). No schema, migration or route. Owner: schema |
| 8. Progress history, streak, crew feed, coach notes, shareable card | After 7 |
| 9. Live voice | Owner: the relay |
| 10. Recorded lines played at each voice slot | Owner: his words and recordings |
| 11. Teen crews | Owner and a lawyer |
