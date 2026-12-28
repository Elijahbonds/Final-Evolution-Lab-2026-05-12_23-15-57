# DRAFT privacy corrections

**DRAFT — owner approves; lawyer reads.** Nothing here is live. No policy page was edited.

Owner, 2026-12-26, asked what should happen about the privacy policy's mismatches: **"I draft corrections, you
approve"**.

This file takes each sentence listed in `docs/LEGAL-REVIEW-PACK.md` §A10, puts it next to what the code does, and
offers one replacement sentence. It gives no legal opinion. Whether a sentence is a problem, and whether the
replacement is right, is for the owner and counsel.

The policy text is `PRIVACY_CONTENT` in `lib/policies.ts`. The version read here is `2026-10-27b`. Line numbers are
that file's lines on 2026-12-26.

**How to apply one, when approved** (the owner's step, not done here): change the sentence in `lib/policies.ts`, set a
new `CURRENT_POLICY_VERSION`, add the change note in that file's header as earlier versions did, and decide with counsel
whether users must be asked to accept again.

---

## The eight, as cards

Owner, 2026-12-26: **"Send me the eight as a card, one by one"**. One card each: what it is, the sentence now, the
sentence proposed. Long sentences are cut to their changed part; the full text and the code behind each are in the
numbered sections below. Every one is a DRAFT: owner approves, lawyer reads.

**Card 1. Health data for under-18s.** The policy says two different things; the app saves none for under-18s.
- Now: "If you are under 18 ... a parent or guardian has to give that consent before any of it is collected"
- Proposed: "This health data is saved only for players who are 18 or over. A parent or guardian's consent does not change that."

**Card 2. "Never leaves your browser".** True except in a live session, when both adults turn video on.
- Now: "The camera picture ... never leaves your browser and is never stored."
- Proposed: "The camera picture is never stored. It leaves your device only in a live session, if you are 18 or over and you and your coach both turn video on."

**Card 3. Live sessions are not described.** Add a short paragraph saying what the coach sees.
- Now: nothing about live sessions with a coach on your roster.
- Proposed: "In a live session your coach sees a stick figure of your movement and your rep count, and you can talk. Video is off unless you both turn it on. Nothing is recorded."
- **Owner, 2026-12-27, on this card: "Change it"**, with **"I'd rather I actually see the athlete too"**. On
  2026-12-28 he chose how: "Athlete is asked at the start of each session", and for group sessions "Yes, I see each
  athlete's video on my board". **Revised sentence, DRAFT for his approval (not approved, not applied):**
  "In a live session your coach sees a stick figure of your movement and your rep count, and you can talk. At the
  start your coach may ask to see you on camera: you choose, and you can stop at any time. In a group session only
  the coach can see your video. Nothing is recorded."
  - What must be true for that sentence, and is in the code behind the off switches: the question is asked on the
    athlete's own phone; no camera picture leaves the phone before their own tap; "Stop video" ends it at once; in a
    group the picture goes to the coach's page only; an account under 18 or of unknown age is never asked.
  - What the sentence does not say and a lawyer may want: that video is for 18 and over only; and, if a relay is set
    up, that video can pass through it (card 8's relay sentence).
  - Card 2's proposed sentence ("...if you are 18 or over and you and your coach both turn video on") stays true under
    this answer: the coach turns it on by asking, the athlete by answering yes.
  - Section 2 below still carries the longer "Live sessions" paragraph written for the 2026-12-26 answer. Its sentence
    "Video is off unless you and your coach both turn it on during the session" needs the same revision once he
    approves the short one. It was left as it is: no policy text and no approved wording was edited.

**Card 4. "Only numbers" and the skeleton replay.** Body-point positions are also saved (form review) and sent (live).
- Now: "only numbers worked out from the camera (for example jump height, rep counts or form reads) may be saved"
- Proposed: "Only numbers are saved or sent, never the picture. Two features use the positions of points on your body: a form review you send (kept 90 days) and a live session (not saved)."

**Card 5. The coach is named as Elijah Bonds.** Other coaches can also coach on FEL.
- Now: "Your coach (today that is Elijah Bonds) sees your booking details, notes, clips and messages"
- Proposed: "In the Final Evolution coach store the coach is Elijah Bonds. Another coach you train with on FEL sees what you share with them in the same way."

**Card 6. How "18 and over" is worked out.** From a birth year, a person counts as an adult from 1 January after turning 18.
- Now: "Only adults 18 and over can buy ... based on the birth year given when the account was created."
- Proposed: "We work out your age from your birth year. Because a year does not tell us your birthday, we treat you as an adult from the start of the year after you turn 18."
- Once the full date of birth is live: "based on the date of birth on your account."

**Card 7. Date of birth is not listed in "Data We Collect".** Sign-up asks for it.
- Now: "Account data: email, name, hashed password."
- Proposed: "Account data: email, name, hashed password, and your birth year. Sign-up asks for your date of birth; we keep only the year."
- Once the full date is saved: "... and your date of birth, used only to apply the right rules for your age."

**Card 8. Connection data and a relay.** Two rooms keep connection data for different times; a relay is not mentioned.
- Now: "Live session connection data: it expires after 10 minutes and is then cleared."
- Proposed: "Live session connection data: cleared within 10 minutes for a booked call, and within 2 hours for a live training session."
- Only if a relay is set up: "If a direct connection is not possible, the call passes through a relay server we run, which forwards it without recording it."

**Not a card: the coach fee.** §A10's sixth item is not privacy text. The live Coach Terms already say 5% on Coach
Free and 0% on Coach Pro; only an old draft file disagrees (section 6 below). Suggested: mark that file superseded.

How the cards map to the sections below: card 1 is section 1; cards 2 and 3 are section 2; card 4 is section 3; card 5
is section 4; card 6 is section 5; card 7 is section 7; card 8 is section 8.

---

## 1. Health data for under-18s: two rules in one section

DRAFT — owner approves; lawyer reads.

**The sentences.**

`lib/policies.ts` line 246, §5 "Consent first, always":

> If you are under 18, or you have not told us your birth year, a parent or guardian has to give that consent before
> any of it is collected, and a pain check-in from an under-18 account always tells you to stop and tell an adult
> rather than offering anything else.

`lib/policies.ts` line 256, §5 "Training logs are not health data":

> That yes never unlocks the intake, pain check-ins, daily check-ins, the Dial-Up Breath or any other health data:
> those are saved only for players 18 and over, with or without it.

**What the code does.** The second. `lib/privacy/healthWriteGate.ts` `canWriteHealthData` lets a health write through
only for a verified adult, read from the account's birth year in the database. An accepted guardian consent does not
unlock it. The intake, the pain check-in, readiness and the consent grant routes each call it
(`app/api/health/intake`, `pain`, `readiness`, `consent`) and answer 403 `health_data_adults_only` otherwise.

**Replacement for the line 246 sentence.**

> This health data is saved only for players who are 18 or over. If you are under 18, or we do not know your age, none
> of it is collected or saved, and a parent or guardian's consent does not change that. If something hurts while you
> train and you are under 18, the app tells you to stop and tell an adult.

Line 256 can stay as it is.

assumption: the last sentence of the replacement describes what a teen sees on the screen. Not checked on a screen in
this pass. `lib/health/painRule.ts` has the `stop_tell_adult` answer; where a teen meets it now that the pain write is
refused was not traced. Check before approving, or drop that sentence.

---

## 2. "It never leaves your browser", and live sessions

DRAFT — owner approves; lawyer reads.

**The sentence.** `lib/policies.ts` line 262, §6:

> The camera picture is processed on your device, in your browser. It never leaves your browser and is never stored.

And line 290, §10, of the coach store's rooms:

> Live sessions are not recorded. The video room has no recording feature, and the video goes directly between your
> device and the coach's device.

**What the code does.** Two rooms can send a camera picture to another person. Both are switched off today.

- The coach's live session (`/coach/live`, `NEXT_PUBLIC_COACH_LIVE_ENABLED`, off). Since 2026-12-26 it follows the
  owner's answer **"Skeleton and rep count by default, video if both agree"**:
  - the coach gets a stick figure of the client's movement, the rep count, form flags and voice;
  - the stick figure is numbers (19 points, no picture), sent device to device; when no direct connection exists they
    pass through FEL's server, which holds at most a room's last 200 messages for up to 2 hours
    (`lib/coach/live/server.ts`, Controller Link's store) and saves none to the database;
  - camera video is sent only after the coach and the client have each agreed during that session; either can stop it
    at once; an account under 18, or of unknown age, can never turn it on (`lib/coach/live/videoConsent.ts`,
    `lib/coach/live/gate.ts`);
  - nothing is recorded; the one thing kept is a text summary of sets, reps and flags in the program's thread.
- The coach store's booked call (`/session/[bookingId]`, coach store switch, off). Adults only. Since 2026-12-26 it
  joins on voice, and video (or a shared screen) is sent only while both have agreed.
- Roster sessions (coach and a client on the coach's roster, not a store booking) are not named anywhere in the policy.
- Video is sent device to device. If the owner sets up a relay server (TURN: `PARTY_TURN_URLS`,
  `COACH_CALL_TURN_URLS`; not set today), video and voice can pass through that server in encrypted form when no
  direct path exists. The policy says nothing about a relay.

**Replacement for the line 262 sentences.**

> The camera picture is processed on your device, in your browser, and is never stored. It leaves your device in one
> case only: a live session with a coach, if you are 18 or over and you and your coach have both agreed to video
> during that session (see Live sessions below).

**A new paragraph for §6, "Live sessions".**

> **Live sessions.** In a live session your coach sees a stick figure of your movement, your rep count and form notes,
> and you can talk. The stick figure is made of numbers worked out on your device, not a picture. Video is off unless
> you and your coach both turn it on during the session, and either of you can turn it off at any moment. Video is
> never available to an account under 18, or one whose age we do not know. Live sessions are not recorded: no video,
> voice or stick figure is saved. When the session ends we keep a short written summary of the sets, reps and form
> notes in your messages with your coach. Voice and video go directly between your device and your coach's device.
> [IF A RELAY IS SET UP: If a direct connection is not possible they pass through a relay server we run, which
> forwards them without recording them.] If a direct connection is not possible, the stick figure numbers and rep
> counts pass through our server for the length of the session and are not saved.

**Replacement for the line 290 sentences.**

> Live sessions are not recorded. A session starts with voice only. Video is sent only while you and your coach have
> both agreed to it during the session, and it goes directly between your device and the coach's device.

assumption: "we keep a short written summary" matches the coach's live session (`lib/coach/live/session.ts`
`summaryText`). The booked call room writes no summary.

Not checked: whether the party voice room and any other place sends a camera picture. A search for camera requests
found the two rooms above and the on-device features. The owner or a reviewer should confirm.

---

## 3. "Only numbers worked out from the camera", and the skeleton replay

DRAFT — owner approves; lawyer reads.

**The sentence.** `lib/policies.ts` line 264, §6:

> When you play, only numbers worked out from the camera (for example jump height, rep counts or form reads) may be
> saved to your history.

And line 215, §1 "Form reviews":

> ... the rep data worked out on your phone and a skeleton replay (the positions of points on your body, never the
> video). ... We keep the skeleton replay for 90 days, then delete it.

**What the code does.** Both are true of different features. The line 264 sentence begins "When you play", and a form
review is not play, but a reader of §6 alone would not learn that body-point positions can be saved. A live session
also sends body-point positions (item 2).

**Replacement for the line 264 sentence.**

> From the camera, only numbers may be saved or sent, never the picture: for example jump height, rep counts and form
> reads, saved to your history. Two features use the positions of points on your body, which are also numbers: a form
> review you choose to send to your coach (kept 90 days, see §1), and a live session with your coach (shown live, not
> saved).

Not checked here: whether body-point positions count as a special kind of data under any law. That is question 1 in
`docs/LEGAL-REVIEW-PACK.md` §B1.

---

## 4. The coach named as "Elijah Bonds"

DRAFT — owner approves; lawyer reads.

**The sentence.** `lib/policies.ts` line 296, §10:

> Your coach (today that is Elijah Bonds) sees your booking details, notes, clips and messages so they can coach you.

**What the code does.** §10 covers the coach store, which sells as Final Evolution LLC and where the coach is the
owner today. Separately, other coaches can sell their own packages through Stripe Connect (`lib/coach-business/**`,
the Coach Terms at `/coach-terms`), and a client on such a coach's roster shares training logs, messages and, with
consent, health data with that coach. §2 "Coached training" speaks of "your coach" without saying who that can be.

**Replacement for the line 296 sentence.**

> Your coach sees your booking details, notes, clips and messages so they can coach you. In the Final Evolution coach
> store the coach is Elijah Bonds. If you train with another coach who runs their own coaching business on FEL, that
> coach sees what you share with them in the same way: the training you log on their programs, your messages with
> them, any form review you send them, and your health data only if you turn on coach access for them (§5).

assumption: an independent coach is a separate business that receives the client's data. Whether the policy must say
more about that (who is responsible for the data, what the coach may do with it) is question 10 in §B2 of the legal
pack.

---

## 5. "18 and over", and how age is worked out

DRAFT — owner approves; lawyer reads.

**The sentences.** `lib/policies.ts` line 286, §10:

> Only adults 18 and over can buy, book or join a session, based on the birth year given when the account was created.

Line 256, §5: "those are saved only for players 18 and over". Line 227, §2: "only between verified adults (18+)".

**What the code does.** An account holds a birth year. The adult check is `this year minus birth year > 18`
(`lib/age/ageRules.ts` `isVerifiedAdultStrict`). So a person is treated as an adult from 1 January of the year they
turn 19. Someone who is 18 today, and in some months of the year everyone who is 18, is treated as under 18. The rule
errs to the careful side: nobody under 18 is treated as an adult.

**Replacement while the year-only rule is live** (line 286; the same idea fits lines 227 and 256).

> Only adults can buy, book or join a session. We work out your age from the birth year you gave us. Because a year
> does not tell us your birthday, we treat you as an adult from the start of the year after you turn 18.

**Replacement once the full date of birth is used** (item 7; `docs/PROPOSAL-DATE-OF-BIRTH.md`).

> Only adults 18 and over can buy, book or join a session, based on the date of birth on your account. If your account
> has only a birth year, we treat you as an adult from the start of the year after you turn 18 until you add your
> birthday.

---

## 6. The coach fee: the draft terms and the live Coach Terms

DRAFT — owner approves; lawyer reads.

**The sentences.** `docs/DRAFT-coach-terms.md` line 14:

> FEL keeps 5% of the coach's listed price on each sale made through FEL (the application fee).

The live Coach Terms, `lib/coach-terms.ts` line 97:

> FEL's share: [5%] of your listed price on each sale you make on Coach Free, and [0%] on Coach Pro.

**What the code does.** The live Coach Terms match the code and the owner's decision (2026-12-26: **"0% on paid plans,
5% on free, retire 15%"**). `docs/DRAFT-coach-terms.md` is an older draft and is not shown to anyone.

**Suggested step.** Not a privacy sentence. Add one line at the top of `docs/DRAFT-coach-terms.md`:

> Superseded. The live Coach Terms are `lib/coach-terms.ts` (`/coach-terms`). The fee is 5% on Coach Free and 0% on
> Coach Pro.

Not done here: that file was not edited, so the owner sees the mismatch as it stands.

---

## 7. Date of birth is not listed in "Data We Collect"

DRAFT — owner approves; lawyer reads. Not in §A10; found while checking item 5.

**The sentence.** `lib/policies.ts` line 206, §1:

> **Account data:** email, name, hashed password.

Line 244, §5, speaks of "the birth year you gave us here", and line 286 of "the birth year given when the account was
created".

**What the code does.** Sign-up asks for a date of birth: year, month and day. Today only the year is saved
(`User.dobYear`). The full date has a column prepared but not applied (`prisma/pending/2026-10-19-user-dob.sql`); see
`docs/PROPOSAL-DATE-OF-BIRTH.md`. §1 lists neither the year nor the date.

**Replacement today** (year only saved).

> **Account data:** email, name, hashed password, and your birth year. Sign-up asks for your date of birth; we keep
> only the year. We use it to apply the right rules for your age.

**Replacement once the full date is saved.**

> **Account data:** email, name, hashed password, and your date of birth. We use your date of birth only to apply the
> right rules for your age. It is never shown to other players, coaches or the public, and never used for ads.

assumption: "never shown to coaches" is the intent. It was not traced through every coach screen. The reader table in
`docs/PROPOSAL-DATE-OF-BIRTH.md` §5 is where that check belongs before this sentence is approved.

---

## 8. "A Google connection server", and connection data

DRAFT — owner approves; lawyer reads. Not in §A10; found while checking item 2.

**The sentences.** `lib/policies.ts` line 296, §10:

> To connect a live session, your device uses a Google connection server, and your device and the coach's device can
> see each other's network (IP) address, as in any direct video call.

Line 298, §10: "Live session connection data: it expires after 10 minutes and is then cleared."

**What the code does.** Both are true of the booked call room (`lib/coach-store/call/iceServers.ts`: Google's public
STUN server; `SIGNAL_TTL_MS` = 10 minutes). The coach's live session uses the same Google server
(`lib/party/social/iceServers.ts`) but a different store for connection data: at most 200 messages a room, cleared
after 2 hours (item 2). Neither sentence covers a relay server, should the owner add one.

**Replacement for the line 298 clause, if roster live sessions are switched on.**

> Live session connection data: cleared within 10 minutes for a booked call, and within 2 hours for a live training
> session.

**Addition to the line 296 sentence, only if a relay is set up.**

> If a direct connection is not possible, the call passes through a relay server we run, which sees both network
> addresses and forwards the call without recording it.

---

## What this file does not do

- It changes no policy page, no terms page and no version number.
- It does not say whether any current sentence breaks a law or a promise. That is counsel's reading.
- It does not cover the Terms of Service, the Store Terms, the Purchase Terms or the guardian consent wording.
- The replacement sentences were written from the code on 2026-12-26. If the live-session rooms change again before
  they are switched on, items 2, 3 and 8 need a second look.
