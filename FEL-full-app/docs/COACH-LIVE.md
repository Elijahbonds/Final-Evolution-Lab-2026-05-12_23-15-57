# Live remote coaching (COACH-LIVE, 2026-10-25)

Owner's coaching decisions of 2026-10-24, lane 4: **live remote sessions, built in, peer-to-peer on the existing WebRTC
mesh, no paid video service.** Future and Caliber sell video-only remote coaching. Here the coach also sees the client's
**pose skeleton over the video, a live rep count, and form flags** from the Mirror's own audits. 1-on-1 first.

Ships **off**: `NEXT_PUBLIC_COACH_LIVE_ENABLED=1` turns it on (server routes, the page, and the "Go live" / "Live
session" links all read it). Until then every live route and the page are 404s and the links draw nothing.

## Video by agreement (owner, 2026-12-26)

**"Skeleton and rep count by default, video if both agree."** This replaces the lobby tick box the first build had,
where an adult client alone chose video and it was ticked to start with.

- A session starts with **no video**. The coach receives the stick figure, the rep count, the form flags and voice.
- Video is sent only after **both** the coach and the client press "Turn on video", each on their own screen,
  **during the session**. There is no choice in the lobby and nothing is remembered between sessions.
- **Either can stop it at any moment** ("Stop video"). The client's phone takes the camera off the link inside that
  same call and ends the track; the coach's page stops drawing the picture.
- If either person leaves, reloads or joins again, their yes is gone and must be given again.
- **An under-18, or an account whose age is not known, can never turn video on.** The door decides
  (`lib/coach/live/gate.ts` `clientVideo`: a verified adult client; the coach is always a verified adult). Their pages
  are not shown the control, and a yes that arrives anyway is ignored.
- **Both screens show the same state**, one line: "Video: off · You: yes · Coach: no".
- **Group sessions: replaced 2026-12-28.** The rule of 2026-12-26 was that a group session never carried athlete
  video. The owner then decided **"Yes, I see each athlete's video on my board"**. An agreement is still between two
  people: a group holds one per athlete (the coach and that athlete), the picture goes to the coach only, and no
  athlete receives another athlete's. See "Coach sees the athlete" below.
- The camera track for the link **is not made** until both have agreed. Until then the camera is read on the phone for
  the stick figure only.

## Coach sees the athlete (owner, 2026-12-27 and 2026-12-28)

**2026-12-27: "I'd rather I actually see the athlete too".** He is the coach and wants the athlete's camera picture
in a live session, not only the stick figure. Three ways were put to him:

| | How the camera comes on | What it needs |
|---|---|---|
| A | On by default for an adult who ticked a one-time consent when booking or joining | A stored consent (a database column and its erase rule), a camera-on indicator, a one-tap off, new consent wording for a lawyer, and a policy change: video would no longer be agreed in the session |
| **B (chosen)** | The athlete is asked once at the start of each session: "Your coach would like to see you on camera." "Turn on video" / "Not now" | Nothing stored. The existing agreement, said a different way. New words, and the privacy sentence |
| C | As it was: each presses "Turn on video" during the session | Nothing |

Under 18, or age unknown: never, in every option.

**2026-12-28: "Athlete is asked at the start of each session".** Option B, built behind the existing switch
(`NEXT_PUBLIC_COACH_LIVE_ENABLED`, off):

- **The coach's yes** is a choice on the coach's own start screen, "Ask to see your client on camera". It is made each
  session and never saved. `assumption:` it starts on for an adult client; the coach can turn it off before starting.
  Starting with it off is the session as it was.
- **The client's yes** is their answer to one question on their own phone, put when the coach's yes arrives.
  "Turn on video" is the same action as the standing button. "Not now" agrees to nothing: the question goes away, the
  standing button stays. The question is put once a session, not on every reconnect.
- **Nothing about consent itself changed.** Video is sent only while both yeses stand. No camera track exists for the
  link before the client's own tap (tested on the link: `lib/coach/live/videoAsk.test.ts`). Either stops it at once.
- **While the camera is going to the coach**, the client's screen says "Camera on: your coach can see you".
- **Under 18 or age unknown:** the coach's page has no choice to make, the client is never asked, no yes counts.
- Code: `lib/coach/live/videoAsk.ts` (pure), drawn by `components/coach/live/coach-live.tsx` and `client-live.tsx`.

**New words, all DRAFTS for the owner** (`VIDEO_ASK_WORDS`):

| Where | Words |
|---|---|
| Client, the question | "Your coach would like to see you on camera." |
| Client, under it | "You choose. You can stop at any time. Nothing is recorded." |
| Client, the two answers | "Turn on video" (the approved button) / "Not now" |
| Client, while sending | "Camera on: your coach can see you" |
| Coach, start screen | "Ask to see your client on camera: yes / no" |
| Coach, under it (on) | "Your client is asked when the session starts. Video starts only if they turn it on." |
| Coach, under it (off) | "Your client is not asked. You see the stick figure and the rep count." |

The lobby line "Video is off unless you both turn it on during the session." is unchanged and still true.

### Group sessions (owner, 2026-12-28: "Yes, I see each athlete's video on my board")

This replaces "group sessions never carry athlete video". Built behind `train.groupSessions` (0):

- Each adult athlete is asked at the start, the same question and the same two answers.
- **The picture goes to the coach only.** The network is a star: each phone has one link, to the coach's page. An
  athlete's phone has no link to another athlete, the coach's page has no call that sends a picture, and what an
  athlete is told about video is one bit about themselves (`lib/group-sessions/star.ts`, tested on real links).
- A tile on the coach's board is that athlete's picture while they agree, and the stick figure at every other time.
- The athlete can stop at any time; the coach can stop asking one athlete or all.
- Under 18 or age unknown: never. Their link is made with no video slot at all (`LiveLink`'s `video: false`).
- Detail, the bandwidth and the relay: `docs/GROUP-SESSIONS-PLAN.md` sections 11 and 13.

Not done, and needed before any of it reaches a person: the group's signal routes and its door (who is a verified
adult), which need the database; the relay; a run on real phones. No real camera has been through either build.

Where it lives: the rule is `lib/coach/live/videoConsent.ts` (pure); the track's life is
`lib/coach/live/videoSender.ts`; the link's `setVideo` is in `lib/coach/live/link.ts`. Tests:
`videoConsent.test.ts`, `videoSender.test.ts`, `link-video.test.ts`, and the source scan in `tests/coach-live/`.

**New on-screen words, for the owner to approve** (all in `VIDEO_WORDS`, `lib/coach/live/videoConsent.ts`):

| Where | Words |
|---|---|
| State line, both screens | "Video: on" / "Video: off", then "You: yes" / "You: no", then "Coach: yes" / "Coach: no" (the client's screen) or "Client: yes" / "Client: no" (the coach's) |
| The button, both screens | "Turn on video" / "Stop video". **Owner, 2026-12-26: "Change the button to 'Turn on video'"** (it was "Agree to video"). Pressing it is still only that person's yes: video starts when both have pressed |
| Under the button | "Video starts when you both agree. Either of you can stop it at any time." |
| Lobby, adults only, both screens | "Video is off unless you both turn it on during the session." |
| Coach's lobby, changed | "You will see your client's movement as a stick figure, a live rep count and form flags, and you can talk." (it said "your client's camera with their pose drawn over it") |

Removed: "Your coach sees your camera with your movement drawn over it, your rep count and form notes, and you can
talk." and the tick box "Show my coach my camera video (off: they see a stick figure of your movement)". An adult now
reads the same lobby sentence a teen does, which was already approved product copy.

Not measured: the two-device run below was made before this change. The agreement flow was tested with fakes of the
browser's peer connection, not on two real devices. That run is the owner's check before switching on.

### The booked call room follows the same rule

The coach store's booked 1-on-1 call (`/session/[bookingId]`, `components/coach-store/call/room.tsx`, adults only, behind
the coach store switch, off) was a second place where coach and client met on video. It **opened both cameras at Join
and sent them at once**. It now uses the same rule, the same code and the same words: Join opens the microphone only;
each person presses "Turn on video" during the call; a camera is opened only when both have; either stops it at once;
screen sharing is offered only while both agree. In this room both people send their camera once agreed (it was a
two-way video call), where in the coach's live session only the client does.

**Where a booked call opens (owner, 2026-12-26, "Fitness service card 3").** This room has no stick figure and no
rep count, and the owner's answer names both as the default. The coach's live session has them, and its door already
accepts a paid booking (`b_<bookingId>`). So:

- **Live sessions on** (`NEXT_PUBLIC_COACH_LIVE_ENABLED`): `/session/[bookingId]` no longer opens this room. It shows
  the way in to `/coach/live/b_<bookingId>` and keeps the two choices a paid booking has when the connection will not
  hold ("Reschedule", "Switch to video review": the same endpoint and words as before, now in
  `components/coach-store/call/trouble.tsx`).
- **Live sessions off:** this room, voice first, video by agreement, as described above.
- The rule is `lib/coach-store/call/destination.ts` (pure, tested). No new switch.

New words on that page, for the owner to approve (`BOOKED_LIVE_WORDS`): "Your session opens in the live room. Your
coach sees a stick figure of your movement and your rep count, and you can talk. Video is off unless you both turn it
on during the session." · "Open live session" · "Trouble connecting?". "Not recorded" is unchanged.

What the live session does not have that this room does: **screen sharing**. A booked call that opens in the live
session cannot share a screen. Not verified: a booked session was never run through the live room on two devices, and
what the live session's end-of-session summary does for a booking (it posts to a program's thread) was not traced.

**The booked call room on the live link (2026-12-29, behind a switch that is off).** With live sessions off this room
still drives its own peer connection. `NEXT_PUBLIC_COACH_CALL_LINK_ENABLED` (unset everywhere; `lib/coach-store/call/
linkFlag.ts`) makes the session page mount `components/coach-store/call/room-link.tsx` instead: the same page and
words on `LiveLink` (`lib/coach-store/call/linkCall.ts`), signalling over the booked call's own signal route as it
stands (`linkSignaller.ts`; no server, route or schema change, and it polls no more often than the room does: 1 s
connecting, 5 s connected, 10 s hidden). Unset, the page mounts `room.tsx` exactly as before; `room.tsx` was not
edited. Tested on a fake peer connection and a fake of the route, never on two devices or against the real route.

The owner's call before it is turned on, because these change what a person gets:
- **the coach's camera is not sent.** The live link carries the client's picture only; in the room today both people
  send their camera once agreed;
- **no screen sharing** on the link;
- a dropped call is put back by the link (ICE restarts), where the room stays down;
- the two flows do not understand each other's signals, so the switch is build-time and both people are always on
  the same one. A page left open across the deploy that turns it on would have to be reloaded.

The buttons "Camera off" / "Camera on" are gone from this room; "Stop video" replaces them. The words "Not recorded",
"Join", "Mute", "Unmute" and "Share screen" are unchanged. One new sentence: "Your camera could not start."

Test: `lib/coach-store/call/no-recording.scan.test.ts` (one test added; the recorder scan is unchanged).

## What a session is

| | Coach (`/coach/live/p_<programId>`, desktop or tablet) | Client (same link, on a phone) |
|---|---|---|
| Sees | the client's skeleton (the default), and the client's camera video under it only while both have agreed to video (never for a teen; not on the relay) | their self-view (`SelfView`), the coach's cue in large type, the exercise and how to stand, the set's rep count |
| Hears | the client (mic, echo cancellation on) | the coach |
| Does | picks the exercise (squat, lunge, hip hinge, push-up), starts and stops each set, sends a preset cue, ends the session | joins; an adult may agree to video during the session, and stop it |
| Gets | per set: reps, flagged reps, the flag words ("Knee drifting inward on the descent (left) — reps 3, 6") | — |

**End** posts one message to the program's thread: the sets, reps and flags, worded by the server
(`lib/coach/live/session.ts` `summaryText`). That message is the only thing a session keeps.

## How it works

- **Transport** (`lib/coach/live/link.ts`): one native `RTCPeerConnection`, coach ↔ client, with the party voice mesh's
  own connection numbers (`CONNECT_TIMEOUT_MS`, `DISCONNECTED_GRACE_MS`, `RESTARTS_MAX`) and mic constraints, and the
  party's ICE servers (`partyIceServers`: STUN; TURN with short-lived credentials when `PARTY_TURN_URLS` and
  `PARTY_TURN_SECRET` are set). The coach offers its mic and a receive-only video slot; the client answers with its mic
  and an inactive video slot. Its camera goes on that slot only while both have agreed to video (above). Two data channels on fixed ids: `ctl` (reliable, JSON control) and `pose`
  (unordered, no retransmits).
- **Signalling** (`app/api/coach/live/signal`, `lib/coach/live/server.ts`): Controller Link's signal store
  (`getSignalStore()`: in memory, or the KV store when `CONTROLLER_LINK_KV_URL` is set), under room codes
  `live:<kind>:<id>`. Those contain lower-case letters, and Controller Link's own routes upper-case every code, so they
  can never reach a live room. The server sets the sender and the recipient from the caller's role.
- **Pose frames** (`lib/coach/live/wire.ts`): 105 bytes each (19 landmarks; 16-bit x/y, 8-bit visibility; no depth, no
  picture), thinned to 20 Hz (`POSE_SEND_HZ`) from the camera's ~30.
- **Reps and flags** are read **on the client's phone**, on every camera frame, by the Mirror's audits
  (`lib/coach/live/reader.ts`), and each rep goes to the coach as it closes. At the stop, the whole set (`set_done`)
  settles any rep message the channel lost. The audits count frames, and they assume ~30 fps, so they cannot run on
  the coach's 20 Hz copy.
- **Cues** travel as a preset's key. The client's page looks the words up, so nothing a coach types can appear on an
  athlete's screen. The presets are each movement's existing Mirror cue lines plus six general ones, and all of them
  pass `lib/coach/cueLint.ts`.
- **No direct path** (strict NAT, some school and carrier networks): after `RELAY_AFTER_MS` (10 s) with no direct
  connection, control messages and pose frames (8 Hz, batched every 500 ms) go through the signal route, and both
  screens say so. **Voice and video cannot use the relay.** Media needs a direct path or a TURN relay (owner call 1).
  If the direct path comes up later, everything moves back onto it.

## Who can open a room (`lib/coach/live/gate.ts`)

- `p_<programId>`: the program's coach and client, while they have a **live roster link** (a `CoachClient` row with no
  `endedAt`).
- `b_<bookingId>`: a **booked live session**, by the coach store's own `decideJoin`. It must be `live_1on1` and `PAID`,
  joined inside its window, by adults.
- Anyone else gets the same 404, whether or not the room exists.
- The coach must be a verified adult. The client goes through the coach loop's teen gate unchanged. Under 13 is never
  allowed. A blank birth year must be filled in first. A teen needs a guardian consent that covers coach training,
  and none does today, so every teen fails closed until that wording goes live.
- **Live video only from a verified adult, and only while both people agree** (above). A teen gets **pose + voice**:
  their phone never hands its camera to the link.
- Never ranked or paid: nothing here touches sessions, scores, ladders, wallets or payments. `tests/coach-live/` pins
  that, along with no recorder, no device storage, one database write (the summary), `SelfView` only, cues by key, and
  a minor's camera never reaching the link.

## Measured (two-browser rig, 2026-10-25)

`npx tsx scripts/probes/_coach-live-probe.mts <outDir>` runs two Chromium contexts with
`--use-fake-device-for-media-stream`, the esbuild static rig and a signalling stub that runs the real relay. The
client's pose is the pose service's dev feed playing the Mirror's fixture squats, which include a modelled 66 ms
pipeline latency. Everything ran on loopback, so the network part is near zero. A real network adds its own round trip.

| Scenario | Result |
|---|---|
| Adult, direct | Connected 951 ms after Join (host path). Coach gets audio and 640×480 video (20 fps, ~514 kbps; audio ~8.6 kbps). Pose **20 Hz** (min 19.5), capture → coach **p50 68 / p95 73 ms** (66 modelled + ~2 ms transport), **16.8 kbps**. **5/5 reps, 1 flagged** (left knee, rep 3). Each rep reaches the coach's screen 2 ms (p50; max 4) after the client's. A cue shows 72 ms after the click, with a 13 ms ack round trip. Summary posted once. |
| Teen (consented) | No video choice. Camera video is never requested. Coach gets 0 video tracks and 1 audio track, plus the pose stage at 20 Hz. 3/3 reps, 1 flagged, from an upright phone. |
| No direct path (every ICE candidate dropped) | Relay after 10.2 s, said on both screens. Pose at **8 Hz** through our server (p50 403 ms old). 3/3 reps, 1 flagged. Cue round trip 199 ms. |

Shots: `scratchpad/round7/coach-live/shots/`.

## Owner calls

1. **TURN.** Without it, a pair of strict NATs gets the relay: reps, flags, cues and the stick figure, but **no voice
   or video**. The brief's "fall back to audio plus pose" cannot be done peer-to-peer when no direct path exists,
   because audio needs the same path video does. To carry voice and video there:
   - run coturn on a small VM (UDP 3478 plus a relay port range; Cloud Run cannot serve UDP);
   - set `PARTY_TURN_URLS` and `PARTY_TURN_SECRET` (the party already reads them, and these sessions use the same
     slot);
   - nothing else changes.
   - The costs are a VM and its egress, about the video bitrate for each relayed session, roughly 0.5 Mbps each way.
   - **This matters more since 2026-12-28.** The owner chose to see the athlete on camera, 1-to-1 and in groups. On a
     network with no direct path there is no picture and no voice without the relay; the session falls back to the
     stick figure. A group's numbers are in `docs/GROUP-SESSIONS-PLAN.md` section 11.
2. **Minors and live video.** Teens get pose + voice, never video. Whether a guardian consent could ever cover live
   video is the owner's call. No consent wording says it does today, so none is read as covering it.
3. **Copy.**
   - The privacy policy does not yet mention live sessions:
     - the camera video goes peer-to-peer to the coach, only while both adults have agreed to it
       (draft wording: `docs/DRAFT-privacy-corrections.md`);
     - in relay mode, pose numbers (no picture) pass through our signal store, bounded to its last 200 messages and
       its 2 h room TTL;
     - the summary is kept in the thread.
   - That sentence is for the owner and legal; none was written here.
   - The new UI lines (the lobby, the relay note, the refusals, six general cue presets) are product copy for review.
4. **Turning it on:** `NEXT_PUBLIC_COACH_LIVE_ENABLED=1`, after 1–3. In production, signalling needs
   `CONTROLLER_LINK_KV_*` on a multi-instance deploy, the same requirement as Controller Link.

## Follow-ups

- **When PR #438 lands**, replace `lib/coach/live/reader.ts` with the re-export named in its header, keeping its test.
  This also removes the BORROWED numbers.
- **Small groups (up to 4)**, the stretch goal, are not built. The design is a star from the coach's page: one
  `LiveLink` per client, peer ids in place of the two roles (the signal store already addresses by peer id), a stage
  grid, and a gate scoped to a coach's group. The pure layer (wire, reader, session) carries over unchanged.
- **The booking page**: the coach store's `/session/[bookingId]` call does not link to `/coach/live/b_<id>` yet. That
  is one line in a file this lane does not hold.
- The skeleton is drawn from the newest pose frame, with no delay to match the video. On a real network the video can
  run ~100–200 ms behind the pose. A small video-delay estimate (`getStats` jitter buffer) could hold the skeleton
  back to match.
- The coach sends voice only. A coach camera for the client is one transceiver, if wanted.
- Keep the client's screen awake during a session (`MirrorWakeLock`, as drills do).
