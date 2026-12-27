# Legal review pack: what a lawyer should read before premium sells

**Owner, fitness service card 2026-12-26:** "Yes, before premium sells." A lawyer reads the premium pages, the camera
and health data handling, and the coach terms before any premium offer is sold.

**How to use this.** Part A is facts, each with the file it was read from. Part B is the questions those facts raise,
for counsel to answer. **This document draws no legal conclusion.** It was written by an agent from the code and the
policy text on 2026-12-26; it is not legal advice, and no policy, consent or terms text was changed to write it.

Paths are under `FEL-full-app/`. "Off" means the code's default: what production has set cannot be read from the repo.

---

## Part A. The facts

### A1. What to read, in order

| # | What | Page | Text lives in | Version |
|---|---|---|---|---|
| 1 | Privacy Policy | `/privacy` | `lib/policies.ts` (`PRIVACY_CONTENT`) | `2026-10-27b` |
| 2 | Terms of Service | `/terms` | `lib/policies.ts` (`TERMS_CONTENT`) | `2026-10-27b` |
| 3 | Purchase Terms and Refund Policy (FEL's own sales) | `/purchase-terms` | `lib/purchase-terms.ts` | `purchase-terms-2026-10-27` |
| 4 | Store Terms (the coach store: buyer's terms) | `/store-terms` | `lib/store-terms/text-a.ts`, `text-b.ts` | `store-terms-2026-10-12` |
| 5 | Coach Terms | `/coach-terms` | `lib/coach-terms.ts` | `coach-terms-2026-10-27`; its header says it is **not lawyer-reviewed** |
| 6 | Guardian consent | `/consent/guardian`, `/consent/guardian/[token]` | `lib/consent/guardian-copy.ts`, `lib/consent/guardianGate.ts`, `lib/consent/guardianAccept.ts` | scopes in `guardianGate.ts` |
| 7 | Guardian's training report | `/guardian/report` | `app/guardian/report` | |
| 8 | Check-in health wording (draft, off) | inside a check-in | `lib/coach/checkins/copy.ts` (names ending `_DRAFT`) | draft |
| 9 | The business's legal name and address | footers, terms | `lib/legal/business.ts` | |

An earlier draft of the coach terms is `docs/DRAFT-coach-terms.md`. It is a working draft and differs from the live
text in places: its line 14 says the 5% is "fixed", while the live Coach Terms state 5% on Coach Free and 0% on
Coach Pro from the code's constants.

### A2. What is sold or built to be sold

Nothing takes real money today by default: every money switch is off (`docs/SWITCH-ON-SESSION.md`).

| Offer | Page | Price in code | Seller | Buyer rule in code |
|---|---|---|---|---|
| FEL Pro (subscription) | `/pro` | $6 a week or $9.99 a month (`lib/stripe.ts`) | FEL | Verified adult (`lib/stripe/adult-gate.ts`) |
| Signature programmes | `/signature` | Included in FEL Pro; one free starter week (`docs/SIGNATURE-PROGRAMS.md`) | FEL | As FEL Pro |
| Coach store: programme, membership, live 1-to-1, video review | `/coach/[slug]` | Set per listing | "Final Evolution LLC" (Privacy §10); the coach today is the owner | Adults only (Privacy §10; `lib/coach-store/policy.ts`) |
| Coach packages through Stripe Connect | `/coach/business`, a coach's page | Set by the coach | The coach, as their own business (Coach Terms §2) | Verified adult buyer and seller |
| Coach Pro (the coach's monthly plan) | `/coach/business` | $39 default (`lib/coach-business/config.ts`) | FEL | Verified adult |
| Coach directory | `/coaches` | — | — | Off (`COACH_MARKETPLACE_ENABLED`) |
| Coins, shards, season pass, cosmetics | `/shop`, `/wallet` | In `lib/stripe.ts`, `lib/wallet` | FEL | Verified adult |
| Books | `/press` | In `lib/books` | FEL | Closed; test keys only (`docs/LAUNCH-SALES.md` §7.4) |

**"Premium" has no page yet.** The owner's decisions (2026-12-26) are: premium means all of concierge, results-led
coaching, the best tools and the best game; it is for "Everyone, tiered"; premium coaching and concierge launch for
**adults only, with the owner as the first coach**. The offer's words, the reply-time promise and the price are not
written (`docs/PREMIUM-FITNESS-RESEARCH.md` §6). When they are, they are part of this pack.

**FEL's share of coach income** (`lib/fees.ts`, owner 2026-12-26): 0% on a paid coach plan, 5% on the free plan, for
every kind of coach sale. The buyer pays Stripe's processing fee on top of a coach's package price in the Connect
path; in the coach store the card fee comes out of the coach's share. The Coach Terms state these numbers from the
same constants. The creator marketplace (15%) and the referral programme are separate and unchanged.

### A3. Camera and pose data: what stays on the device and what is sent

| Feature | What is processed | Where | What leaves the device | What is stored on FEL's servers | Read from |
|---|---|---|---|---|---|
| Body tracking (all camera features) | The camera picture, by a pose model | In the browser. Model files are served from FEL's own host under `/pose/` | Nothing: "The camera picture never leaves the browser" | Nothing | `lib/pose/PoseService.ts` |
| Face scan | A camera picture or a chosen photo | In the browser; its model file is downloaded from `storage.googleapis.com` (Privacy §6) | Nothing | The face settings it picks | Privacy §6; `FACE_SCAN_ENABLED` is off, "held for legal review" |
| The Mirror, movement screen, Prove It | Numbers worked out from the pose | In the browser | Numbers only. The routes refuse media and landmark streams | For a **verified adult who has opted in**: numbers (`WorkoutScan`, `PrqEntry`). Anyone else: 403, nothing saved | `app/api/mirror/assessment/route.ts`, `app/api/mirror/screen/route.ts`, `app/api/mirror/prove-it/route.ts`, `lib/privacy/scanSaveGate.ts` |
| Mirror training record | Reps, tempo, fault counts | In the browser | A session summary (numbers) | Same adult opt-in gate | `app/api/mirror/sessions/route.ts` |
| Mirror comparison when results are not saved | One number per finished set | On the device only | Nothing | Nothing | `lib/mirror/deviceProgress.ts`; Privacy §6 |
| **Form review** (send a graded set to your coach) | Rep data and a "skeleton replay" | Worked out in the browser | **17 body-joint positions (x, y, visibility) at 20 frames a second for up to 4 reps, about 19 KB. No video** | The rep numbers, and the joint tracks for **90 days** (`TRACKS_KEEP_DAYS`), readable by that coach | `docs/COACH-VIDEO-REVIEW.md` §3 and §6; `lib/coach/formReview/store.ts`; `app/api/coach/form-reviews/route.ts`; Privacy §1 |
| **Live session** (coach and client) | Pose, voice, and for adults video | Peer to peer between the two devices; signalling through FEL's server; a TURN relay when set | Adults: video, voice, pose. **A teen who passes the gate: pose and voice only, no picture** | Nothing: "a live room writes nothing to sessions, scores, ladders or wallets". Privacy §10: "Live sessions are not recorded" | `lib/coach/live/gate.ts`, `lib/coach/live/wire.ts`, `docs/COACH-LIVE.md` |
| **Coach-store video review** | Real video clips the buyer uploads | — | Up to 3 clips of up to 60 seconds (Privacy §10) | A private bucket (`COACH_REVIEWS_BUCKET`), signed links, originals deleted 30 days after delivery (Privacy §10) | `lib/coach-store/storage.ts`; off (`COACH_REVIEW_UPLOADS_ENABLED`) |
| A client's own clip inside form review | — | — | — | **Not built** (`CLIP_UPLOADS_LIVE = false`) | `docs/COACH-VIDEO-REVIEW.md` §5 |
| Share or export of a clip | The player's own recording | On the device | Only when the player taps Share or Export | — | `lib/capture/privacy.ts` |

Other facts stated in code:

- `VIDEO_TRAINING_USE = false` (`lib/capture/privacy.ts`): video is not used to train a model.
- Form review for a teen is built and off: `TEEN_POSE_REVIEW_ENABLED = false` (`lib/coach/formReview/gate.ts`).
- The opt-in to save movement numbers has a version, `SCAN_SAVE_CONSENT_VERSION = 'ab04-2026-10-03'`, and needs a
  table that is pending SQL (`prisma/pending/2026-10-04-adult-optin-ab04.sql`). Until that is applied the opt-in is
  false for everyone and no movement number is saved to an account.
- "Adult" in these gates is `thisYear - dobYear > 18`, read from `User.dobYear` in the database
  (`lib/privacy/scanSaveGate.ts`). FEL stores a birth **year**, not a birth date. A person in the calendar year
  they turn 18 is not an adult by this rule. Other helpers in the code use `>= 18` (that file's own header lists
  three that disagree).
  *Corrected 2026-12-26:* sign-up and the `/age` step **ask** for the full date (year, month, day:
  `components/age-step.tsx`). The server keeps the day and month only if the column `User.dob` exists, which is a
  pending SQL file (`prisma/pending/2026-10-19-user-dob.sql`); whether production has it cannot be read from the
  repo. One feature reads the date today (playing a fight game with your body). The owner has decided the age check
  should read a full date: `docs/PROPOSAL-DATE-OF-BIRTH.md`.

### A4. Health data

| Data | Collected by | Who may have it saved | Consent | Read from |
|---|---|---|---|---|
| Health intake (training history, red-flag symptoms) | `app/api/health/intake` | Verified adults only | A `health_data` grant, checked first | `lib/health/intake.ts` (`INTAKE_VERSION '2026-09-29'`), `lib/privacy/healthWriteGate.ts` |
| Pain check-in | `app/api/health/pain` | Verified adults only | `health_data` grant | same |
| Daily readiness (sleep, soreness, energy, mood, each 1 to 5) | `app/api/health/readiness` | Verified adults only | `health_data` grant; with the grant withdrawn, stored rows are no longer used | `app/api/health/readiness/route.ts` |
| A coach seeing the above | `coach_view` grant, per coach | — | Revocable per coach | `lib/health/consent.ts` (an append-only consent ledger) |
| Health questions in a coach's check-in (sleep, mood, body weight, food) | The check-in | Adults with the grant | **Off** until the owner approves the draft words (`COACH_PARITY_HEALTH_ENABLED`) | `lib/coach/checkins/rules.ts`, `copy.ts` |

- The rule in code (`lib/privacy/healthWriteGate.ts`, 2026-09-29): "health and movement data save ONLY for a verified
  adult. Unknown age is NOT an adult ... an accepted GuardianConsent never unlocks a health write."
- The intake's red-flag handling was shipped without a clinician's review (`lib/health/intake.ts`, "decision #15").
- Export and erase of health data are separate from the account's (Privacy §5).
- Check-ins have no pain question; a teen's check-in has no free text (`lib/coach/checkins/rules.ts`).
- The weekly draft for a coach is made by rules, with AI off unless `ABACUS_ENABLED` is set
  (`docs/COACH-AI-DRAFT.md`). What an AI provider would be sent was not traced for this pack.

### A5. Minors, as implemented

| Rule | Where |
|---|---|
| No account under 13; nothing saved from the under-13 movement screen | Terms §2; `lib/privacy/ageScreen.ts`, `lib/coach/teenGate.ts` |
| Buying, booking and agreeing to store terms: verified adults only | Terms §2; `lib/stripe/adult-gate.ts` |
| A teen (13 to 17) on a coach's roster needs a guardian consent that covers coach training. **No consent covers it today** (`COACH_TRAINING_CONSENT_SINCE = null`), so every teen is refused | `lib/coach/teenGate.ts`, `lib/coach/coachConsent.ts` |
| A blank birth year is asked for first, and is not treated as adult | `lib/coach/teenGate.ts` |
| Health data: adults only, with or without a guardian's yes | `lib/privacy/healthWriteGate.ts`; `CONSENT_UNDER_18_LINE` |
| Live session: a teen sends pose and voice, never video; the coach must be a verified adult | `lib/coach/live/gate.ts` |
| Squads and teams for teens: off (`SQUADS_CONSENT_SINCE = null`) | `lib/groups/gates.ts` |
| The guardian's withdraw path is not live (`GUARDIAN_WITHDRAW_LIVE`) | `lib/consent/guardianGate.ts` |
| Bookmarks and viewing history (decided 2026-12-26, not built): device only under 18, account for adults | `docs/OWNER-DECISIONS.md` |
| Premium coaching and concierge at launch (decided 2026-12-26): adults only | `docs/OWNER-DECISIONS.md` |

The guardian consent lines shown today (`lib/consent/guardian-copy.ts`):

> "Nothing more is needed here: you're 18 or over, or a parent or guardian has said it's OK. Their OK lets a camp
> plan your coach builds with you go live."

> "Pain check-ins and the daily check-in save only for players who are 18 or over, so under 18 they stay off, with
> or without a guardian's OK. The Mirror runs on your device either way; under 18 it keeps nothing."

### A6. Health-claim wording

- The library's rule (`lib/library/types.ts`, `validate.ts`): a caution is "Never a condition, a diagnosis or a
  promise"; every prehab entry carries exactly "General prehab, not treatment." (`PREHAB_NOTE`); every line passes a
  medical-claim screen (`lib/share/screen.ts`).
- The muscle view is labelled as estimated engagement (`docs/LIBRARY-VS-BAR.md`).
- Privacy §5 ends: "camera-based reads are labelled estimates, they do not diagnose or name a condition, and they
  describe what a movement builds capacity for, never what it prevents or reduces the risk of."
- Privacy §3: "Outputs are generated guidance, not professional advice."
- **Planned, not written:** theory lessons and research summaries for the library. The owner's answer: "I draft with
  sources, you or a coach approve." `docs/LIBRARY-VS-BAR.md` recommends no injury or treatment content. 4,153 library
  entries are unapproved drafts and none cites a source (`docs/LIBRARY-DRAFT-BATCHES.md`).
- One signature programme is named "Pain-Free Prehab" (`docs/SIGNATURE-PROGRAMS.md`); the research doc names it and
  readiness as the copy closest to the line.

### A7. Refunds and cancellation

- FEL's own sales: a refund on request within 14 days (`PURCHASE_REFUND_DAYS`); FEL Pro can be cancelled any time
  and keeps access to the end of the paid period (`lib/purchase-terms.ts`).
- **Cancelling FEL Pro in the app is not built.** `/api/stripe/portal` exists and nothing links to it, so the terms
  name email as the way to cancel. The file's own note: link the portal "before FEL Pro goes on sale".
- What a refund does in code: ends FEL Pro at once and cancels the subscription; closes a season pass's paid lane;
  takes coins back, never below zero (`lib/stripe/refund-revoke.ts`). A refunded coin pack's purchases stay; a
  refunded studio-credit pack keeps its credits (`docs/LAUNCH-SALES.md` §8).
- Coach packages: the coach's refund minimum is a full refund for any session or programme week not yet delivered,
  and a refund returns the processing fee too (`lib/purchase-terms.ts` header; Coach Terms).
- Coach-store bookings: free cancel and reschedule up to a set number of hours before the start
  (`lib/coach-store/policy.ts`).
- Disputes: handled in code for the coach store only. The Coach Terms give FEL the right to recover a lost dispute
  and a negative balance from a coach's future payouts; **no code does it** (`lib/coach-terms.ts` header,
  `docs/COACH-BUSINESS.md`). With destination charges FEL is liable to Stripe for both.
- The coach store does not reverse its sale in FEL's ledger on a refund (`docs/LAUNCH-SALES.md` §8.6).

### A8. Coaches

- Coach Terms §2: "You are an independent business. You are not FEL's employee, agent or partner, and you can't make
  promises for FEL."
- Insurance is "recommended, not required"; a coach may claim only credentials they hold and may not call
  themselves a licensed professional unless licensed (Coach Terms §9).
- FEL sets: the fee, the free plan's client limit (3), the invite path (FEL's own code or link only), the rules on
  teens, what a coach may publish (the medical-claim screen), and the refund minimum.
- A coach sets: prices, programmes, schedule, which clients to take.
- Today the only coach is the owner. In the coach store the seller of record in the Privacy Policy is Final
  Evolution LLC; in the Connect path the coach is.

### A9. Creator content and intellectual property

- Terms §4, whole: "You retain ownership of content you create. By submitting content, you grant us a non-exclusive
  license to display it within the Service."
- Decided 2026-12-26: creators and coaches may sell "Programmes and plans, 1-to-1 coaching, Courses and challenges,
  Game content". Game content means story packs and creatures made in FEL's tools
  (`docs/PREMIUM-FITNESS-RESEARCH.md` §5.4 step 8). Selling it is not built.
- Text a trainer publishes on a public FEL link is screened for medical claims (`lib/share/screen.ts`). What screens a
  creator's sold game content is not built.
- Remixing exists with a fixed coin royalty (`REMIX_ROYALTY_COINS`), in the game's own currency.
- Coaches can attach their own demo clips to exercises (decided; `COACH_VIDEO_UPLOADS_ENABLED`, off).
- Art FEL commissions must be original and owned outright, with no share-alike source
  (`docs/art-briefs/ANATOMY-FIGURE-BRIEF.md`, `lib/credits/credits.ts`).

### A10. Sentences in the policy text to read against the code

These are places where two statements can be laid side by side. Whether any is a problem is counsel's call.

1. Privacy §5 "Consent first, always": "If you are under 18, or you have not told us your birth year, a parent or
   guardian has to give that consent before any of it is collected". Privacy §5 "Training logs are not health
   data": "those are saved only for players 18 and over, with or without it." The code follows the second.
2. Privacy §6: the camera picture "never leaves your browser and is never stored." The live session sends an
   adult's video to the other person's device, and Privacy §10 says of the coach store's rooms "the video goes
   directly between your device and the coach's device." Live sessions between a coach and a roster client (not a
   store booking) are not named in the policy (`docs/COACH-LIVE.md` "Owner calls" 3).
3. Privacy §6: "only numbers worked out from the camera ... may be saved". Privacy §1 describes the form review's
   "skeleton replay (the positions of points on your body, never the video)", kept 90 days.
4. Privacy §10 names the coach as "Elijah Bonds" "today". Other coaches selling through Connect are not described
   there.
5. The age line is a birth year and `> 18` (A3). The policy says "18 and over".
6. `docs/DRAFT-coach-terms.md` and the live Coach Terms differ on the fee (A1).

Draft replacement sentences for each of these, and for two more found on the way (date of birth missing from "Data We
Collect"; the connection server and connection data), are in `docs/DRAFT-privacy-corrections.md` (2026-12-26). They
are drafts for the owner to approve and counsel to read. Since 2026-12-26 live video needs both people's agreement
during the session (`docs/COACH-LIVE.md`), which item 2 there reflects.

---

## Part B. Questions for counsel

No answer is suggested here.

### B1. Pose and camera data

1. Are body-joint positions (the 17-point tracks kept 90 days for form review, and the live pose stream) "biometric"
   data under any state law that applies to FEL's users? The research doc names Illinois, Texas and Washington as
   unresearched. If so, what notice, consent, retention schedule and deletion duty follow?
2. Is the on-device pose processing itself (nothing sent) within any of those laws?
3. Does the current opt-in (`ab04-2026-10-03`) and the form-review send screen meet whatever consent standard applies?
4. Peer-to-peer live video with a relay: is "not recorded" enough, and what must the policy say about the relay and
   signalling server?
5. Real video clips (the coach store's review clips, and a client's clip in form review if it is built): what
   consent, retention and deletion terms are needed? The owner's rule is that video never trains a model.
6. The face scan is held for this review. What would it need to be switched on?

### B2. Health data

7. Are readiness, pain check-ins, the intake, and the check-in's sleep, mood, body-weight and food answers "consumer
   health data" under Washington's My Health My Data Act and similar laws? The policy already extends those
   protections to everyone: is the consent flow and the separate policy text sufficient?
8. Does the FTC's Health Breach Notification Rule apply to FEL, and what breach-notice process is required? The
   research doc records that law firms disagree after the 2026 withdrawal of a policy statement.
9. The intake's red-flag screen shipped without a clinician's review. What is needed before a paid coach relies on it?
10. A coach reading a client's health data under `coach_view`: what must the coach agree to (confidentiality, no
    onward sharing, retention after the client leaves)?
11. Later data uses not built (wearables, lab results, food logging): what changes when they arrive?

### B3. Minors

12. Is the amended COPPA rule satisfied by "no accounts under 13, nothing saved from the under-13 screen"? Class
    play is on hold for this answer.
13. For 13 to 17: is a guardian's consent by emailed link sufficient for coached training, and what must the wording
    and the withdraw path contain before `COACH_TRAINING_CONSENT_SINCE` is set?
14. A paid adult coach messaging a teen: what safeguards are required beyond the roster gate, the guardian report and
    no free text in check-ins?
15. Can a guardian's consent ever cover a teen's live video or pose review? The code reads no consent as covering it.
16. Is a birth year (not a date) with the `> 18` rule an acceptable age check for sales and for health data?
17. Bookmarks and viewing history stored on the device only for under-18s: does that raise or settle anything?

### B4. Selling

18. Automatic renewal: FEL Pro has no in-app cancel. What must exist before it sells (California and other states)?
19. Are the Purchase Terms, the Store Terms and the 14-day refund rule sound, and consistent with each other?
20. Sales tax and VAT on digital subscriptions and on coaching: FEL as seller, and FEL as a platform for coaches.
21. FEL is liable to Stripe for refunds and disputes on coaches' sales. Are the Coach Terms' recovery rights
    enforceable, and what should happen while the code cannot yet collect?
22. In the coach store the seller is Final Evolution LLC; in the Connect path it is the coach. Should one model be
    used, and what does each mean for liability and tax?
23. Virtual currency: coins and shards "have no real-world monetary value". Does selling game content for them, or
    paying creators in them, change that?
24. "Premium" and "concierge": what may the offer page promise about results, reply times and access, and what
    disclaimers must sit beside a price?

### B5. Coaches as independent businesses

25. Does the control FEL keeps (fee, client cap, invite path, content screen, refund minimum, teen rules) risk a
    coach being treated as an employee or agent in any state FEL operates in?
26. Should insurance, certification or a background check be required, at least for coaches who take teens?
27. FEL's responsibility for a coach's advice and for an injury in a coached or live session; what waiver or
    assumption-of-risk text, if any, belongs at sign-up or before a session.
28. Tax forms for coaches (1099-K through Stripe) and what FEL must collect.
29. The owner as the first coach: any difference when the platform's owner is also the seller.

### B6. Content and intellectual property

30. Terms §4 grants FEL only a licence "to display it within the Service". Is that enough to host, adapt for phones,
    promote, translate and sell a creator's programme, course, clip or game content, and to keep serving a buyer
    after the creator leaves?
31. Game content made in FEL's tools from FEL's own assets: who owns what, and what may a creator take elsewhere?
32. Remixes: the terms needed for derivative work and its royalty.
33. Coaches' own clips showing other people: releases and takedown.
34. A notice-and-takedown process and a registered agent for copyright complaints.
35. Training knowledge drafted by an AI agent "with sources" and approved by a coach: attribution, the limits on
    summarising published research, and who answers for an error.

### B7. Health claims

36. A copy rule for premium pages, the library's theory lessons and research summaries: which words are safe
    (builds, trains, prepares) and which are not (prevents, treats, fixes, reduces the risk of).
37. Does "estimated engagement" on the muscle view, and "General prehab, not treatment.", do what they are meant to?
38. The programme named "Pain-Free Prehab": is the name itself a claim?
39. Named competitor products appear in internal documents as quality bars only. Anything to avoid in public
    comparison copy.

### B8. Open questions carried from the research

From `docs/PREMIUM-FITNESS-RESEARCH.md` §5.5, §6 and §7:

- "Biometric and consumer-health-data rules by state were not researched in depth."
- Store fees and rules if native apps are ever added.
- A vetting standard, a reply-time rule and removal terms for coaches.
- Whether a breach-notice duty exists, confirmed before wearables or labs.

### B9. Added 2026-12-26 (fitness service card 2)

Numbered on from 39 so no earlier number moves. No answer is suggested.

**Date of birth** (the owner chose "Ask for full date of birth"; the plan is `docs/PROPOSAL-DATE-OF-BIRTH.md`):

40. Is collecting and storing a full date of birth from every account, including 13- to 17-year-olds, proportionate
    for an age check? Or should an adult's date be discarded once it has shown they are 18 or over, keeping only a
    yes and the day it was confirmed (the plan's option C)?
41. Today the under-13 line reads the year alone, so a child who has already turned 13 this year is still turned
    away until 1 January. May a full date let them in from the 13th birthday, and does holding a date for someone
    turned away at sign-up create any duty? (Today nothing but the year is stored for a blocked sign-up.)
42. The date is typed by the person and not checked against any document. What does a self-declared date establish
    for sales, for health data and for live video, and does any of them need more?
43. Which "today" must the server read? It runs on one clock; the person may be in a time zone where their birthday
    has not started. (The code can read the last time zone on Earth, so nobody is an adult early.)
44. Existing accounts gave a year only. Does asking them for the day and month need notice, a policy update first,
    or consent? May a purchase or a health opt-in be made to wait on the answer?
45. Privacy §1 "Account data" lists "email, name, hashed password". It lists neither the birth year nor a date, though
    §5 and §10 refer to the birth year. What must the policy say, and where, before the date is stored?
46. A guardian's consent records the child's birth **year**. May a guardian be asked for the child's full date, and
    should they be?

**Live sessions** (the owner chose "Skeleton and rep count by default, video if both agree"):

47. Video now needs both adults to agree inside the session, and either can stop it. Is that agreement, shown as one
    line on each screen, enough, or must it be recorded (who agreed, when)? Nothing is recorded today, on purpose.
48. The stick figure and rep count are sent by default with no separate choice inside the session. Is joining the
    session enough for that, given question 1 (whether joint positions are biometric data)?

**Reminders and the installable app** (the owner chose "Installable web app with reminders, soon";
`docs/PROPOSAL-INSTALLABLE-APP.md`):

49. Push notifications to adults: what consent and what unsubscribe path are required, and do training reminders
    count as marketing under any law that applies?
50. The rule is no push to under-18s or to an account of unknown age. Is anything further required (for example
    for a device a teen shares with an adult account)?
51. A push message passes through the browser maker's push service. What may its text contain? The plan keeps
    health words, names and numbers out of it.

**Training that earns in the game** (the owner chose "Yes, graded reps earn in-game progress";
`docs/PROPOSAL-TRAINING-EARNS.md`):

52. Privacy §5 says health data "never earns Lab Credits, shards or any other reward". Camera-graded reps are
    training data, not that health data, in the policy's own terms. Does paying XP for graded reps sit safely on
    the right side of that sentence, and should the policy say so?
53. Rewards for exercise offered to 13- to 17-year-olds: any rule on design that pressures a minor to train (daily
    streaks, loss of progress, limited-time rewards)? The plan uses none of them for under-18s.

**The coach-store double count** (fixed 2026-12-26, payments still off): no question. It is listed so counsel knows
the ledger never ran with real money while the fault existed.

---

## What this pack does not cover

- Anything production has set: this is the code and the text in the repo on 2026-12-26.
- The premium offer page: it does not exist yet.
- What an AI provider receives when `ABACUS_ENABLED` is on: not traced here.
- Competition with entry fees, payouts and the ladder's prizes: kept off by the owner's decisions.
- Any law. Every statement about a statute above is quoted from FEL's own policy or the research document.
