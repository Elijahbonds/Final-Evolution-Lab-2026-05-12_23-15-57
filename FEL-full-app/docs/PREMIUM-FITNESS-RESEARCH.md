# The most premium service in fitness: market, what FEL has, and the tiered plan (research, 2026-12-26)

**Owner, 2026-12-26:** "Ask me questions so we can beat muscle and motion … Passion IO … True Coach / Train Farren.
Look at how we can offer the most premium service in the fitness space."

This file is research and a proposal. **No app code was changed, nothing was run, nothing was committed.** The code was
read on `claude/bold-mayer-in5glq` at `c2fae35b`. Every web fact was seen on **2026-12-26** and carries its link.
Named products are quality bars only: FEL copies nothing of theirs (no names, art, layouts or text).

Rules this proposal stays inside (from `docs/OWNER-DECISIONS.md` and `docs/AGENT-OPERATING-RULES.md`): no health
promises and no clinical claims ("estimated engagement", never a measurement); health, pain and readiness data are
adult-only; teens save training data only, with a guardian's consent; teens are never matched with strangers and are
never publicly listed; payments are not live and every price is the owner's; no ads ever; real-money competition stays
off; no new dependency without the owner's yes.

**Owner answers already given on 2026-12-26 (relayed by the coordinator), treated as decided here:**

- Premium means **all three at once**: the best self-guided product, a human coach on top, and a concierge tier.
- Audience: **everyone, tiered**: a free game, paid training, premium coaching.
- Creators and coaches get **their own branded space inside FEL**, not separate store apps.
- They may sell **programmes and plans, 1-to-1 coaching, courses and challenges, and game content**.
- A coach must be able to **build and assign programmes, see graded reps and results, message and check in, run groups
  and teams**.
- Money: **the coach pays a monthly fee and keeps client income.**
- "Train Farren" means **all the leading coach tools** (TrueCoach, Trainerize, TrainHeroic and similar).
- Build order **starts with the exercise library**: a free-rotate 3D anatomy explorer where tapping a muscle opens its
  exercises; demos that are **both** 3D and a coach's own clip, switchable; knowledge drafted with sources and approved
  by the owner or a coach.

---

## 1. One screen

1. **FEL has already built most of what the three bars sell, and most of it is switched off.** The coach tools, the
   store, live sessions, form review, check-ins, habits, readiness and four signature programmes exist in code. They
   wait on the owner's steps: pending SQL, email, Stripe, a TURN relay, storage buckets and approved consent words
   (`docs/SWITCH-ON.md` §3). The fastest route to "premium" is switching on and polishing, not building more.
2. **Where FEL is behind today:** anatomical depth and animation accuracy against the anatomy bar; native store apps,
   push messages, community and live payments against the creator bar; real client video, wearables, nutrition logging,
   email or push alerts and live payments against the coach bar.
3. **Where FEL is ahead and cannot be copied quickly:** the demo is the athlete's own body; the camera counts and
   grades reps on the phone and sends no video; a 30-second jump check sets the day; live sessions show the coach a
   skeleton and a rep count; and the client app is a game people open for fun.
4. **What people pay top prices for is a person.** Software-only fitness sells for about $6 to $35 a month. A named
   human coach in an app sells for about $150 to $300 a month. Concierge sells for $3,000 a month. The step up in price
   is accountability, personal plans and fast replies, not features (§2.6).
5. **The proposal is one ladder:** Free game → paid training → premium coaching → concierge, with one monthly plan for
   coaches and creators. FEL's own prices already in code fit the bottom two rungs; the top two have no FEL price yet
   and the market ranges are in §5.2 as options only.
6. **The three largest risks are legal, not technical:** health claims, minors, and camera and health data. Each has a
   rule in the repo already. A premium coaching tier that touches health data needs a lawyer's review before it sells.

---

## 2. Part A: the market

How to read this: prices are US dollars. "Official" means the vendor's own page. Where sources disagree, both are
shown. Most review sites that publish competitor pricing are competitors or affiliates themselves; they are marked.

### 2.1 The anatomy bar: Muscle and Motion

| | Finding | Source |
|---|---|---|
| What it is | A library of 1,200+ exercises, each with 3D anatomical analysis and common mistakes; a drag-and-drop workout builder; trainers assign programmes to clients, whose app is free | [muscleandmotion.com (trainers page)](https://www.muscleandmotion.com/?p=19577), [App Store](https://apps.apple.com/us/app/id1302056349) |
| Sister products | Anatomy, Posture and Yoga apps; online courses (anatomy and biomechanics, functional training anatomy) | [muscleandmotion.com/pricing](https://www.muscleandmotion.com/pricing/) (menu only was readable) |
| Price | Individual about $14.99 a month or $89 a year (share with 2 clients); Professional about $24.99 a month or $149 a year (up to 25 clients). **From App Store price trackers, not the official page.** Prices vary by country and change often | [apppricinglab.com](https://apppricinglab.com/iap/apple/1302056349) |
| Who pays | The individual or the trainer. Clients of a subscribed trainer pay nothing | [muscleandmotion.com (trainers page)](https://www.muscleandmotion.com/?p=19577) |
| Praise | The visuals and the explanations of form. Trustpilot 4.5 of 5 from 159 reviews (not invited by the company, so a small self-selected sample) | [Trustpilot](https://uk.trustpilot.com/review/muscleandmotion.com) |
| Repeated complaints | Refund delays and auto-renewal; "no training log, feels like a beta"; the money-back guarantee does not apply to App Store purchases | [Trustpilot](https://ca.trustpilot.com/review/muscleandmotion.com), [App Store reviews](https://apps.apple.com/in/app/id1302056349), [appshunter.io](https://appshunter.io/ios/app/muscle-and-motion-strength/id1302056349/how-to-cancel-subscription) |
| Not verified | A separate "Workout for Trainers" app was announced for Q1 2026; I could not confirm it launched. Official tier prices | [muscleandmotion.com (trainers page)](https://www.muscleandmotion.com/?p=19577) |

**What the bar really is:** every muscle is a real 3D shape under the skin, the body can be turned and peeled, every
exercise names its muscles and its common mistakes, and the animation is anatomically right. It is a reference product.
It does not watch the user, grade a rep, or know who they are.

### 2.2 The creator bar: Passion.io

| | Finding | Source |
|---|---|---|
| What it is | A no-code builder: a creator gets their own app with courses, communities, chat, check-ins and streaks, challenges and badges, in-app payments and an AI coach trained on their content | [passion.io/pricing](https://passion.io/pricing) (official) |
| Plans (annual billing) | Launch $119 a month; Scale $279 ("best value"; adds your own branding); Expand $599 (adds your own App Store listing, unlimited users, offline, video calls); Passion Plus custom. Monthly billing costs more (annual saves up to 20%) | [passion.io/pricing](https://passion.io/pricing) (official) |
| Fees | Passion's own payment fee runs from 3.9% on Launch down to 1.9% on Plus, **on top of** Stripe (typically 2.9% + $0.30) and Apple or Google's 15 to 30% on in-app purchases | [passion.io/pricing](https://passion.io/pricing), [Passion blog](https://passion.io/blog/creators-guide-to-passion-io-payment-processing-fees) |
| Who pays | The creator pays the platform; the creator's audience pays the creator | same |
| Praise | The builder, video features and support. Trustpilot about 4.3 to 4.5 from about 1,800 reviews | [Trustpilot](https://www.trustpilot.com/review/passion.io?page=4) |
| Repeated complaints | Refunds and cancellations are slow or disputed; charged after cancelling; "minimal customizability"; high price; could not launch the app | [Trustpilot p2](https://uk.trustpilot.com/review/passion.io?page=2), [Trustpilot p3](https://ca.trustpilot.com/review/passion.io?page=3) |
| Not verified | The Scale and Expand fee rates; a competitor's claim of 8 BBB complaints in 3 years ([ruzuku.com](https://www.ruzuku.com/learn/articles/passion-io-review), a competitor); monthly-billing prices |  |

Close neighbour: **Playbook** pays creators 80% of net revenue after store fees and keeps 20%; one reviewer puts the
creator's real share near 50% once Apple or Google take theirs
([creator agreement](https://www.playbookapp.io/creator-agreement), official;
[influencermarketinghub.com](https://influencermarketinghub.com/playbook/)).

**What the bar really is:** "your name on an app in the store, with payments, in a weekend." The app itself is a
course player with chat. Its weakness is cost stacking (a subscription, plus a platform fee, plus Stripe, plus the
store's cut) and an end product that looks like every other creator's.

### 2.3 The coach-software bar: TrueCoach, Trainerize, TrainHeroic and the rest

| Product | What it charges the coach | What stands out | Repeated complaints | Sources |
|---|---|---|---|---|
| **TrueCoach** | Starter $26.34 a month (5 clients), Standard $57.99 (20), Pro $136.99 (50); more is by quote. Clients use it free. Payments by Stripe, "no extra fees" on the page. Third parties list month-to-month prices higher ($29.98 / $69.98 / $164.98) | Programme builder, 3,000+ exercise videos, messaging, MyFitnessPal link; Standard and up add wearables (Apple, Garmin, WHOOP), a custom-branded app, public coach profiles. Capterra 4.8 (837), G2 4.6 (278) | The client cap forces upgrades and the price jumps between tiers; payment features limited by region; glitches; support hard to reach (one reviewer); Trustpilot 2.5 from 19 uninvited reviews | [truecoach.co/pricing](https://truecoach.co/pricing/) (official), [G2](https://www.g2.com/products/xplor-truecoach/pricing), [Capterra](https://capterra.com/p/155784/truecoach/reviews/), [fitbudd.com](https://www.fitbudd.com/insights/truecoach-pricing-explained-plans-costs-and-what-coaches-actually-pay) (competitor), [Trustpilot](https://nl.trustpilot.com/review/truecoach.co) |
| **ABC Trainerize** | Free (1 client); Grow $9; Pro from $23 (5 clients) up to 200 clients; Studio Plus $248 per location. **Add-ons cost extra:** nutrition $20 to $45, video coaching $10, Stripe payments $10, business $25, branded app $169 set-up | The widest feature list; Capterra 4.6 (694) | Crashes and glitches, worst on phones; lost data; the layout keeps changing; their logo shows instead of the coach's on lower plans; "nearly everything is an add-on" | [trainerize.com/pricing](https://www.trainerize.com/pricing/) (official), [Capterra reviews](https://www.capterra.com/p/140262/Trainerize/reviews/) |
| **TrainHeroic** | From $9.99 a month; assistant coaches $9.99 each. Marketplace: the official site says coaches keep 70%; a third party says a 30% fee applies when TrainHeroic brings the sale. A competitor describes $1 per athlete per month | Team and group delivery; a marketplace of programmes | Very few reviews (8 on Software Advice) | [trainheroic.com/coach](https://trainheroic.com/coach), [trainheroic.com/grow](https://www.trainheroic.com/grow/), [exercise.com](https://exercise.com/grow/how-much-does-trainheroic-cost) |
| **Everfit** | Free for 5 clients; Pro about $19; Studio from about $88 to $105 (50 clients) to about $430 (500). Add-ons on Pro: automation $29, meal plans $33 to $39, payments $9 | Automation; Capterra 4.8 (344) | "Numerous add-ons … significantly increase the overall cost" | [Capterra](https://capterra.com/p/202837/Everfit/pricing/), [fitbudd.com](https://www.fitbudd.com/insights/everfit-pricing-calculate-your-true-costs-in-2026) (competitor) |
| **CoachRx** | By active clients, every feature on every tier: about $25 to $29 (1–5), $67 to $79 (6–50), $169 to $199 (51–150), then $212 to $249 plus $1.25 per client | One price, no feature gating; G2 4.9 (12) | Few reviews | [coachrx.app/pricing](https://www.coachrx.app/pricing), [Capterra](https://www.capterra.com/p/253158/CoachRx/pricing/) |
| **Kahunas** | Older plans $35 / $69 / $99 (branded app on the top one); newer reports say $5 per seat with white label from 200 seats. **Sources conflict** | Branded app at no separate fee | — | [Capterra](https://www.capterra.com/p/10028886/Kahunas/pricing/), [coachway.io](https://coachway.io/articles/kahunas-pricing/) |

**"Train Farren."** The owner has since said this means all the leading coach tools. For the record, a real product by
that name exists: **Farren** (trainfarren.com, Farren Inc.), a consumer membership at **$34.99 a month** with a 7-day
trial, iOS only (Android "early 2027"). One membership gives every coach's plan; eleven named coaches are listed,
including Paul Fabritz, who is on the owner's earlier competitor list as PJF Performance
(`docs/COACH-COMPETITIVE-AUDIT.md`). Plans adapt to schedule and equipment, with spoken cues in the ear
([trainfarren.com](https://trainfarren.com/), official). Confidence that this is the product the owner typed: about
85%. It is not coach software; it is the nearest rival to FEL's own paid-training tier. Its investor list and any
funding could not be verified.

**What the bar really is:** speed for the coach (build once, assign to many), a clean daily screen for the client,
two-way messages with video, payments that just work, and a nudge when a client drifts. Every one of them delivers a
checklist with videos. Their shared weakness is price that climbs with every client or add-on, and stability.

### 2.4 The wider premium tier

| Product | What it is | Price | Source |
|---|---|---|---|
| **Future** | A named human coach in an app: a personal plan, daily messages, form review by video. No live sessions | About $199 a month, about $149 on annual; price is the most repeated complaint. An Apple Watch is expected | [garagegymreviews.com](https://www.garagegymreviews.com/future-app-review), [si.com](https://www.si.com/showcase/fitness/future-review) (editorial with affiliate links; **no official page read**) |
| **Caliber** | Free app; group coaching about $19; 1-to-1 coaching quoted per person, reported at about $149 to $300+ | Unverified, by consultation | [garagegymreviews.com](https://www.garagegymreviews.com/caliber-app-review), [trainwell.net](https://www.trainwell.net/blog/trainwell-vs-caliber-personal-coaching-apps-compared-2026) (competitor) |
| **Farren** | Every name coach's plan in one membership, adaptive, spoken cues | $34.99 a month | [trainfarren.com](https://trainfarren.com/) |
| **Ladder** | Coach-led teams, weekly plan, in-ear coaching | $29.99 a month or $179.99 a year | [joinladder.com/pricing](https://joinladder.com/pricing) (official) |
| **WHOOP** | A wearable with a membership | $199 / $239 / $359 a year; blood panels from $199 extra | [whoop.com](https://www.whoop.com/us/en/thelocker/which-membership-is-right-for-you/), [engadget.com](https://engadget.com/2242774/most-expensive-whoop-membership-life-why-pay/) |
| **Oura** | A ring with a membership and an AI adviser | $5.99 a month or $69.99 a year, plus the ring; 5 million paying members reported by June 2026 | [support.ouraring.com](https://support.ouraring.com/hc/lv/articles/4409086524819-Oura-Membership), [Fortune](https://fortune.com/2026/02/04/11-billion-oura-ceo-subscriptions-tom-hale-peloton-tesla-elon-musk/) |
| **Tonal 2** | A wall machine that measures every rep | $4,295 plus $59.95 a month for 12 months | [tonal.com](https://tonal.com/products/tonal-2) (official) |
| **Peloton** | Machines and classes; since October 2025 a camera that counts reps and corrects form | All-Access $49.99, App+ $28.99, App One $15.99 a month | [retaildive.com](https://www.retaildive.com/news/peloton-raises-membership-pricing-holidays/761567/), [onepeloton.com/peloton-iq](https://www.onepeloton.com/peloton-iq) |
| **Typical online coach** | Plan plus messages | $100 to $400 a month; "premium" packages $200 to $500 | [blog.trainero.com](https://blog.trainero.com/how-much-does-a-personal-trainer-cost/), [fitbudd.com](https://www.fitbudd.com/insights/how-much-does-a-personal-trainer-cost-complete-pricing-breakdown) (vendor blogs, not independent) |
| **Optimize by Equinox** | Concierge: 100-biomarker blood tests twice a year, about 16 hours a month of coaching and training, a sleep coach, a nutritionist, monthly massage, a ring | $3,000 a month, six-month minimum, gym membership extra: about $40,000 a year. **2024 launch coverage; today's terms not checked** | [NBC News](https://www.nbcnews.com/business/business-news/equinox-launches-40000-membership-help-live-longer-rcna150846), [Fortune](https://fortune.com/well/article/equinox-fitness-longevity-program) |

### 2.5 What customers complain about, across the whole field

1. **Stacked and creeping cost.** Per-client tiers, add-ons, platform fees on top of card fees on top of store fees.
2. **Billing trust.** Refunds, auto-renewal and cancellations are the loudest complaint at the anatomy bar and the
   creator bar.
3. **Stability.** Crashes and lost data on phones (Trainerize); glitches (TrueCoach).
4. **Sameness.** A creator's "own app" looks like everyone else's; the coach's logo is missing on cheap plans.
5. **Price of the human.** Future's only repeated fault is that it costs about $200 a month.
6. **No live eyes.** Human-coach apps review form by uploaded video, later. "No real-time coaching" is a listed con.

### 2.6 What "premium" means here: what people pay top prices for

| What they pay for | Evidence | How strong |
|---|---|---|
| **A named person who notices** (accountability) | The price ladder itself: $6 to $35 for software, $150 to $300 for a coach in an app, $3,000 for concierge (§2.4). In a three-year study of about 65,000 users of one app, people with a human plus AI coach lost 74% more weight in three months than AI alone (2.7% against 1.5% of body weight) and logged meals nearly twice as often | [Stanford GSB](https://www.gsb.stanford.edu/index%2Ephp/insights/ai-can-coach-you-lose-weight-human-touch-still-helps), [Michigan Ross](https://michiganross.umich.edu/news/human-ai-coaching-models-boost-weight-loss). Observational, matched, one app, weight loss not training. Suggestive, not proof |
| **A plan made for me that changes with me** | Future, Caliber, Farren and CoachRx all lead with it | Vendor claims and reviews |
| **Fast replies** | Coach apps sell daily messaging; "no real-time coaching" is a listed con of Future | Review themes |
| **Measurement** | Oura's 5 million paying members; WHOOP's $359 tier; Tonal at $4,295 | Strong (people pay) |
| **Form feedback** | Peloton added a camera that counts reps and speaks corrections; ATG's headline is form coaching (`docs/COACH-COMPETITIVE-AUDIT.md`) | Vendors moving this way. **No independent accuracy test found** |
| **Programme and content quality, with a name behind it** | Farren's whole pitch is the coach list; Ladder and Playbook the same | Vendor pitch |
| **Concierge extras** | Equinox: labs, sleep and nutrition coaches, massage | One product, 2024 |
| **Results guarantees** | Not found as a selling point. Passion's footer disclaims results. Muscle and Motion offers a money-back window on web purchases only | Weak. FEL's rule is "no health promises" in any case |
| **Community** | Ladder teams, Passion communities | Vendor pitch |

Plain reading: **premium is a relationship, backed by measurement, delivered without friction.** Features are the
entry ticket. Nobody at the top of the market sells more features; they sell more attention.

---

## 3. Part B: what FEL has today

Read from the code and the lane documents. **"Off" means the default in the repository is off.** The production
environment's variables cannot be read from the repository, so "off" below is the code's default and what
`docs/SWITCH-ON.md` (2026-11-10) and `docs/QUALITY-PLAN.md` (2026-12-26) record, not a live check.

| Area | State | What is there | What it waits on | Files |
|---|---|---|---|---|
| Coach: add clients | **On** | Invite link, typed code, QR, public invite, bulk paste or CSV, club roster exports | Email invites need mail | `lib/coach/invite.ts`, `inviteCode.ts`, `bulkImport.ts`, `app/coach/join/**` |
| Coach: programme builder | **On** | Blocks, sessions, templates with variation ladders, duplicate to one or a group, per-coach catalogue, cue lint, warm-up, cool-down, off days | — | `lib/coach/builder.ts`, `templates/`, `duplicate.ts`, `catalogue.ts` |
| Coach: paste a programme | Built, **off (SQL)** | Reads typed text or a spreadsheet with no AI; optional AI reader | `2026-10-26-coach-parity.sql` | `lib/coach/import/**` |
| Coach: weekly drafts to approve | Built, **off (SQL)** | Rules engine proposes next week's changes with reasons; coach approves each | `2026-10-24-coach-ai-draft.sql`; AI layer needs `ABACUS_ENABLED` | `lib/coach/weeklyDraft/**`, `docs/COACH-AI-DRAFT.md` |
| Coach: client loop | **On** | Today screen, set logging, progress series, attention board (who is drifting), triage | Alerts are in-app only: no email, no push | `lib/coach/today.ts`, `loop.ts`, `compliance.ts`, `attention.ts`, `alerts.ts` |
| Coach: messaging | **On** (basic) | One thread per programme; read markers | No push, no email, no voice notes, no video in the thread | `ProgramMessage` (`prisma/schema.prisma`), `lib/coach/messageReads.ts`, `app/api/coach/messages` |
| Coach: check-ins and habits | Built, **off (SQL)** | Weekly forms; habits with streaks; health questions adult-only behind consent | SQL; `COACH_PARITY_HEALTH_ENABLED` needs approved words | `lib/coach/checkins/**`, `habits/**`, `docs/COACH-PARITY.md` |
| Coach: groups and teams | Partly | Assign to a group; squads and teams page | `2026-10-25-teams-squads.sql`; `/squads` is a closed room | `app/coach/groups`, `lib/groups/**` |
| Coach: scheduling | Built, **off (SQL)** | Roster sessions on a calendar, clash check, signed calendar feed | `2026-10-26-coach-delivery.sql` | `lib/coach/schedule/**` |
| Coach: automations | Built, **off (SQL)** | On join, after missed sessions, weekly; posts into the thread only | SQL and an hourly job | `lib/coach/automations/**` |
| Coach: guardian report | Built, **fails closed** | A training-only weekly report for a teen's guardian | Mail; the consent wording (`COACH_TRAINING_CONSENT_SINCE` is `null`, so every teen is refused today) | `lib/coach/guardianReport.ts`, `coachConsent.ts`, `teenGate.ts` |
| Coach business | Built, **off** | Free and Pro plans, Stripe Connect (Express) packages, refunds, package changes, team fees, reviews, find-a-coach | Stripe Connect account, `COACH_CONNECT_PAYMENTS_ENABLED`, `COACH_PRO_ENABLED`, `COACH_MARKETPLACE_ENABLED` | `lib/coach-business/**`, `docs/COACH-BUSINESS.md` |
| Coach store | Built, **off** | Listings: programme, course, series, bundle, membership, live 1-to-1, video review; bookings, slots, calendar files; adults only | `COACH_STORE_ENABLED`, payments, live key, SQL | `lib/coach-store/**`, `app/coach/[slug]/**` |
| Coach storefront and set-up | Built, **off** | Five-step coach set-up; a storefront page; a Mirror intake that leads to a matched free programme | `COACH_SETUP_ENABLED`, `COACH_STOREFRONT_ENABLED`, `COACH_MIRROR_INTAKE_ENABLED` | `lib/onboarding/coachSetup.ts`, `lib/coach/storefront.ts`, `mirrorIntake.ts` |
| Branding (white label) | Built, small | A coach's name, accent colour and logo on their page and their athletes' Today | Logo upload needs the media bucket. **No white-label app, no own domain, no store listing** | `lib/coach/branding.ts` |
| Live 1-to-1 sessions | Built, **off** | Peer-to-peer call; the coach sees the client's skeleton over video, a live rep count and form flags; preset cues only; nothing recorded | A TURN relay; `NEXT_PUBLIC_COACH_LIVE_ENABLED` | `lib/coach/live/**`, `docs/COACH-LIVE.md` |
| Form review (async) | Built, **off (SQL)** | Phone counts reps and flags the bad one; sends pose data only; coach sees a skeleton replay of the flagged rep beside the best one. Four movements: squat, lunge, hinge, push-up | SQL. **Video clips are not built** (`CLIP_UPLOADS_LIVE`). Teens cannot send | `lib/coach/formReview/**`, `docs/COACH-VIDEO-REVIEW.md` |
| Camera grading (the Mirror) | **On** | Live movements: squat, lunge, hip hinge, push-up, press and row, vertical jump, and the movement screen; correctives; Mirror-to-programme | Saving numbers is 18+ and opt-in only | `lib/pose/**`, `lib/mirror/**`, `lib/coach/mirrorToProgram.ts` |
| Readiness | Built, **off (SQL)** | 30-second three-jump check against the athlete's own baseline; coach's rule eases the day and tells the coach; honest about camera noise | `2026-10-25-coach-readiness.sql`; adult-only | `lib/coach/readiness/**`, `docs/COACH-READINESS.md` |
| PRQ (the profile score) | **On** | Eight attributes, each value with a source and a time; camera values are marked estimates and never grant the verified shield | — | `lib/prq.ts`, `lib/prq-entries.ts`, `lib/prq-engine.ts` |
| Bar speed, sprint, vertical, combine | Built; several need SQL | Train tab tools | `2026-10-26-vbt.sql`, `2026-10-25-combine-day.sql` | `lib/vbt`, `lib/sprint`, `lib/vertical`, `lib/combine` |
| Exercise library | **On** | About 870 seeded exercises in nine files (513 strength), about 968 demo loops per the quality plan; 3D demo on the athlete's own avatar; a muscle view that paints primary and secondary muscles on the avatar's skin, front and back, colour-blind safe | Muscles are painted regions of the skin, **not 3D muscles under it**; no free-rotate layered body; review decisions need SQL | `lib/library/**` (`anatomy.ts`, `demo.ts`, `vocab.ts`), `components/library/**`, `data/library/seed/*.json` |
| Coach's own demo clip | Built, **off** | A coach uploads a clip for an exercise; no YouTube embeds anywhere | `COACH_VIDEO_UPLOADS_ENABLED` and the bucket | `lib/library/coachVideo.ts` |
| Signature programmes | Built, **off (SQL)** | Four programmes from the owner's books (vertical jump, basketball skills, athletic foundation, pain-free prehab), 8 to 12 weeks, adapt to retests and readiness; approved as drafted 2026-10-27 | `2026-10-25-signature-programs.sql`; price | `lib/signature/**`, `docs/SIGNATURE-PROGRAMS.md` |
| Session player | **On** | Guided session with a timer and spoken cues | — | `lib/session-player/**` (`speaker.ts`, `voice.ts`) |
| Training tied to play | Built, **off** | One "Trained today" tick pays 20 XP once a day; training turns on attribute upgrades (FEL Pro) | `TRAINING_DAYS_ENABLED`; **a workout cannot yet be a game level** (no session field names a mode: `docs/PLATFORM-ROADMAP.md` §1.1) | `lib/training-day`, `lib/progression/upgradeGate.ts` |
| Teaching and courses | Built, **off (SQL)** | Teacher role, course studio, PE plans, the Playbook as a course with a camera check | `2026-11-03-teacher.sql`; `/teach/motion` waits on the owner's look sign-off | `lib/teach/**`, `lib/education/**` |
| Creator Cards | **On**; shop sells nothing | Athlete card, creative cards in five disciplines, remix and review | Card shop is a closed room | `lib/creator/**` |
| Creator platform | **On**, examples only | `/team`, `/media-kit`, `/work-with-us`; every rate is an EXAMPLE | Inquiry table (SQL); the owner's real copy | `docs/CREATOR-PLATFORM.md`, `lib/creator/creatorCatalog.ts` |
| Nexus Studio | Built, **held** | The editor at `/studio`; share links, made modes and live publish each behind their own switch | The owner's "ship"; SQL; policy text | `lib/nexus-studio/**`, `lib/flags.ts` |
| Creator story packs and the monster maker | **Absent** | Decided 2026-12-25, nothing built | — | `docs/OWNER-DECISIONS.md` ("Creator stories and the monster maker") |
| Payments | Built, tested in Stripe test mode, **all off** | FEL Pro, Coach Pro, Facility, season pass, books, coach store, Connect; 18+ check; refunds revoke | Live keys and the owner's switch-on day (`docs/LAUNCH-SALES.md`) | `lib/stripe.ts`, `lib/stripe/**`, `lib/payments/**`, `lib/fees.ts` |
| Wearable imports | **Stub** | A typed seam only ("no integration in v1") | Everything | `lib/prq-entries.ts` (`DeviceSource`) |
| Nutrition | **Preview** | Kitchens: a meal plan and grocery list from the athlete's build, allergens, "NOT LIVE YET"; a plate scan score. No food logging, no macro targets | Recipes from the owner; the room is closed | `lib/kitchens/**`, `lib/babylon/nutrition/**`, `docs/SPEC-FEL-KITCHENS.md` |
| Email | **Off** | A mailer with no vendor package | The owner's mailbox and `EMAIL_ENABLED` | `lib/mail/**` |
| Push messages, installable app | **Off / absent** | Manifest and a service worker behind a switch; no push code found | `NEXT_PUBLIC_SW_ENABLED` after a device check | `lib/pwa/**` |
| Friends | **Absent** | No friends table in the schema; parties by code exist | New tables and privacy text | `prisma/schema.prisma` |
| AI coach chat | Built, **off** | Guarded chat; never sees health intake | `ABACUS_ENABLED` and a key | `lib/coach/aiChatGuard.ts`, `app/api/coach/chat` |
| Health and consent rules | **On** | Health writes 18+ with a live grant; a coach sees health data only with the athlete's `coach_view` grant; teen gates; data-rights registry | — | `lib/health/**`, `lib/privacy/**`, `lib/consent/**`, `lib/data-rights/**` |

**Prices and fees the owner has already set in code or decisions** (so nothing below invents one):
FEL Pro **$6 a week or $9.99 a month** (`lib/stripe.ts`); Coach Pro **$39 a month**, Free keeps **3 clients**
(2026-10-25); FEL Facility **$199 a month**; Studio Creator $29.99 marked `TUNE(elijah)`; cash-out threshold $25.
Fees: "15% everywhere" (2026-10-20, still the coach store's rate in `lib/fees.ts`), then "5% on Free, 0% on Pro" for
coach business (2026-10-27). Today's answer, "the coach pays a monthly fee and keeps client income", matches the 0%-on-Pro
rule and **disagrees with the two older ones** (decision 2 in §6).

---

## 4. Part C, first half: the scorecards

Behind / level / ahead is judged on what a user can reach **today**. A second column says where FEL lands once the
built-but-off pieces are switched on, because that is most of the gap.

### 4.1 Against the anatomy bar

| Feature | Today | When switched on | Evidence |
|---|---|---|---|
| Number of exercises | **Level** (about 870 to 970 against 1,200+) | Level | `data/library/seed/*.json`, `docs/QUALITY-PLAN.md:102` |
| Anatomical depth | **Behind**: painted skin regions, not muscles under the skin; no layers; no free rotation of an anatomy body | Behind until the explorer is built | `lib/library/anatomy.ts` |
| Animation accuracy | **Behind**: the owner has found joint faults (preacher curl, machine triceps elbow) and a visual pass on movements and exercises is in progress | Closes with the review queue | `docs/OWNER-DECISIONS.md` (2026-12-26), `components/library/library-review.tsx` |
| Common mistakes per exercise | **Behind / level**: faults and cues exist for template exercises and the Mirror's movements, not for all | Level with drafted, approved knowledge | `lib/coach/cueLint.ts`, `lib/mirror/patternCues.ts` |
| Theory lessons | **Level**: Playbook course, 12 knowledge packs, sourced | Level | `lib/education/**`, `lib/knowledge/packs` |
| The demo is your own body | **Ahead** | Ahead | `components/library/avatar-demo.tsx` |
| It watches you and grades the rep | **Ahead**: they have nothing here | Ahead | `lib/mirror/**` |
| Workout builder and sharing | **Ahead**: a full coach platform against a 2- or 25-client share | Ahead | `lib/coach/builder.ts` |
| Native apps, offline, many languages | **Behind**: web only, English only | Behind | `lib/pwa/**`, `lib/i18n` |
| Price | **Ahead**: the library is free | Owner's call | — |

**Honest answer to "are we beating it yet?" No.** FEL is ahead on everything around the library and behind on the
library's core: true anatomy and clean animation. That is the right first build.

### 4.2 Against the creator bar

| Feature | Today | When switched on | Evidence |
|---|---|---|---|
| Own app in the App Store | **Behind** (none) | Behind **by choice**: the owner chose a branded space inside FEL | Owner 2026-12-26 |
| Branding | **Behind**: name, colour, logo | Level once the space is built out (cover, sections, link, theme) | `lib/coach/branding.ts` |
| Courses and drip content | **Behind** (off) | Level | `lib/teach/**`, `lib/coach-store/manifest.ts` |
| Community and chat | **Behind**: one thread per programme; no friends, no group feed live | Behind until squads and friends land | `prisma/schema.prisma` |
| Payments | **Behind** (off) | Ahead on cost: one monthly fee and no platform cut, against a fee stack | `docs/COACH-BUSINESS.md` |
| Push messages | **Behind** (none) | Behind until the installable app ships | `lib/pwa/sw.ts` |
| Challenges, streaks, badges | **Ahead**: a real game, seasons, ladders | Ahead | `lib/season/**`, `lib/social/**` |
| AI coach from the creator's content | **Behind** (off) | Level | `lib/coach/aiChatGuard.ts` |
| Sell game content | **Ahead in kind**: nobody else can; **not built** (story packs) | Ahead | 2026-12-25 decision |
| Billing trust | **Level** (nothing sold) | Ahead if "refund in full" stays the rule | `REFUND_PROCESSING_FEE` |

### 4.3 Against the coach-software bar

| Feature | Today | When switched on | Evidence |
|---|---|---|---|
| Build and assign programmes | **Level** | Ahead (paste-in, weekly drafts, Mirror correctives) | `lib/coach/**` |
| Client's daily screen | **Level** on function; **behind** on being a native app | Level | `lib/coach/today.ts` |
| Exercise demos | **Behind** on count and on real video (about 900 against 3,000+ videos); **ahead** in kind | Level with coach clips on | `lib/library/coachVideo.ts` |
| See graded reps and results | **Ahead in design, off today** | **Ahead** | `lib/coach/formReview/**` |
| Message and check in | **Behind**: no push, no email, check-ins off | Level; still behind without push | `docs/COACH-PARITY.md` |
| Groups and teams | **Behind** (off) | Level | `2026-10-25-teams-squads.sql` |
| Drift alerts | **Level** in-app; **behind** out of app | Level with mail | `lib/coach/alerts.ts` |
| Live sessions | **Behind** (off) | **Ahead** (skeleton, rep count, flags) | `docs/COACH-LIVE.md` |
| Readiness that changes the day | **Behind** (off) | **Ahead** (they have none of their own) | `docs/COACH-READINESS.md` |
| Payments | **Behind** (off) | Level; ahead on fee | `lib/coach-business/**` |
| Wearables | **Behind** (stub) | Behind | `lib/prq-entries.ts` |
| Nutrition logging | **Behind** (none) | Behind | — |
| Branded app | **Behind** | Behind by choice | — |
| Price to the coach | **Ahead** if $39 with unlimited clients stands (theirs run about $26 to $137 for 5 to 50 clients, plus add-ons) | Ahead | §2.3 |
| Teens with a guardian's consent built in | **Behind** today (every teen is refused) | **Ahead** once the wording is live | `lib/coach/coachConsent.ts` |

### 4.4 The short list only FEL can do

1. **The game is the client app.** Every rival's client side is a checklist. A coached athlete here opens the app to play.
2. **Your own avatar does the exercise**, and soon shows its own muscles.
3. **Camera-graded reps on the phone, with no video leaving it.** A coach sees a skeleton and the flagged rep. Rivals
   ask clients to upload video and a person watches it later.
4. **Readiness tied to the day and to play:** a 30-second jump check eases the session and can feed the game.
5. **Training that upgrades the player:** real sessions turn on attribute upgrades and a partner creature that grows.
6. **Creators sell game content:** story packs, monsters, venues. No fitness platform has a product like it.
7. **Coach and game in one account**, with a guardian's consent path for teens that the coach tools already respect.
8. **Live sessions with a skeleton and a rep count**, on no paid video service.

---

## 5. Part C, second half: the one tiered service

### 5.1 The shape

One ladder for athletes, one plan for coaches and creators.

| Tier | Who it is for | What it contains | The rival it must out-do |
|---|---|---|---|
| **Free: the game** | Everyone, teens included | Every game mode, the story, the city; the exercise library and anatomy explorer; the Mirror on the device; the movement screen; the daily drill; Learn | Muscle and Motion's library (paid there, free here) |
| **Paid training** | Adults; teens with a guardian's consent for training data only | The four signature programmes, adapting to retests; the guided session player with spoken cues; graded reps saved and trended; the readiness check (adults); training that turns on player upgrades; progress timeline; a programme built for a goal | Farren ($34.99) and Ladder ($29.99): they have more name coaches; FEL has measurement, grading and the game |
| **Premium coaching** | Adults first | Everything above, plus a named human coach: a personal programme, weekly check-in, messages with a stated reply time, form reviews of graded sets, a monthly live session with the skeleton view, a readiness rule set by the coach | Future (about $199) and Caliber: they review uploaded video later; FEL's coach sees graded reps the same day and can go live |
| **Concierge** | A small number of adults | Premium coaching with the owner or a hand-picked coach; in-person or live assessment days; a weekly live session; a quarterly re-test and written plan; priority replies; game extras (a custom look, a named court). **No labs, no medical service** | High-end human coaching ($500+) and, in spirit, Equinox's programme, without its clinical parts |
| **Coach and creator plan** | Coaches, teachers, creators | A branded space inside FEL (page, colours, logo, link, their programmes, courses, challenges and game content); the full coach tools; one monthly fee; they keep client income | TrueCoach, Trainerize, TrainHeroic, Passion.io: all charge more as clients grow or stack fees |

### 5.2 Price ranges, as options only

FEL's own prices are the owner's. The table shows what is already set and what the cited market charges.

| Tier | Already set by the owner | What the cited market charges | Options for the owner |
|---|---|---|---|
| Free | Free | The anatomy bar charges about $89 to $149 a year | Stay free |
| Paid training | FEL Pro $6 a week or $9.99 a month; signature programmes "included in the athlete Premium subscription" | $15.99 to $34.99 a month (Peloton App One, Ladder, Farren) | (a) keep $9.99 and win on price; (b) a second, higher training plan inside the $15 to $35 band that carries the programmes; (c) both |
| Premium coaching | Not set | About $149 to $300 a month (Future, Caliber); typical online coaches $100 to $400 | A price inside $149 to $300, or let each coach set theirs inside a floor and ceiling |
| Concierge | Not set | $500 a month and up for high-touch coaches (weakly sourced); $3,000 a month at the clinical top | By application, a fixed number of places, priced per person above the premium coaching band |
| Coach and creator plan | Coach Pro $39 a month, Free keeps 3 clients; Facility $199 | $23 to $137 for 5 to 50 clients plus add-ons (Trainerize, TrueCoach); $119 to $599 for a creator app (Passion.io) | Keep $39 flat with no client cap and no add-ons: it undercuts every cited tool |

### 5.3 What each tier must contain to win, and the gap

| Tier | Must have | Exists | To build or switch on |
|---|---|---|---|
| Free | Anatomy explorer: turn the body, peel layers, tap a muscle to see its exercises | Painted muscle view | **Build** (the first job) |
| Free | Demos with no joint faults; both 3D and a coach clip, switchable | Demo, review screen, clip upload (off) | Finish the review pass; bucket; switch |
| Free | Common mistakes and cues for every exercise, sourced | Partial | Draft with sources, approve in batches |
| Paid training | Programmes on sale | Built, off | SQL, price, payments |
| Paid training | Graded reps beyond four movements | Squat, lunge, hinge, push-up, press and row, jump | More movements (each needs filmed takes and thresholds: `docs/MIRROR-CAPTURE-PROTOCOL.md`) |
| Paid training | A workout as a game level | Not built | Build (a session exercise names a mode challenge) |
| Paid training | Reminders | None | Installable app and push, or email |
| Premium coaching | The coach loop on | Built, off | The SQL files, mail, the switches |
| Premium coaching | A stated reply time, kept | 48-hour review rule in the store | A visible promise and a late-reply alert |
| Premium coaching | Live sessions that connect on any network | Built, off | A TURN relay (a paid service: the owner's yes) |
| Premium coaching | Real video when a coach wants it | Not built | Clip uploads (bucket, retention, consent words) |
| Premium coaching | Coaches worth the price | The owner; certified facilitators | A vetting rule and an application |
| Concierge | A written service standard | None | Write it; no code beyond a tag and a private page |
| Coach and creator | The branded space | Name, colour, logo | Cover, sections, short link, their catalogue, a "follow" door |
| Coach and creator | Sell four kinds of thing | Programmes, 1-to-1 and courses built (off); challenges partly; game content absent | Payments; challenge listing; story packs |
| Coach and creator | Groups and teams | Built, off | SQL |

### 5.4 Build order, after the library

Sizes as in `docs/PLATFORM-ROADMAP.md`: S up to a day, M 2 to 5 days, L 1 to 2 weeks, XL longer.

| # | Step | Size | Needs the owner |
|---|---|---|---|
| 0 | **Exercise library and anatomy explorer** (decided): layered body, tap a muscle, both kinds of demo, drafted knowledge, the fault review pass | XL | Approve the look, the knowledge batches, the bucket |
| 1 | **Switch-on session for the coach loop:** apply the coach SQL files; mail on; check-ins, habits, form review, readiness, drafts, schedule live | S of code, one owner session | SQL, mailbox, consent words for health questions |
| 2 | **Paid training goes on sale:** signature programmes, the training tick, the progress timeline | M | Price, live Stripe key, switch-on day |
| 3 | **Premium coaching, with the owner as the first coach:** the offer page, the reply-time promise, form review queue, monthly live session | M | TURN relay, the offer's words, price |
| 4 | **The branded space** for coaches and creators, and Coach Pro on sale | L | Stripe Connect account, coach terms (`docs/DRAFT-coach-terms.md`) |
| 5 | **Workouts as game levels**, and readiness feeding play | M | Feel numbers flagged |
| 6 | **Installable app and reminders** | M | Device check, push words (none to teens for marketing) |
| 7 | **Teens on rosters:** the consent wording, the guardian's withdraw path, the report | M | Wording approval; a lawyer's read |
| 8 | **Creators sell game content:** story packs and the monster maker, free first | XL | Review of each pack; payments later |
| 9 | **Concierge:** the written standard, an application, a cap on places | S | Everything about it is the owner's |
| 10 | **Later, each its own decision:** wearable imports, food logging, real video clips, store apps | L each | New data uses, new policy text, possibly dependencies |

Steps 1 to 3 are mostly switches. They are where FEL passes the coach bar on what a user can reach.

**Decided (owner, fitness service card 2026-12-26)**, recorded in `docs/OWNER-DECISIONS.md`:

- **Step 3 and step 9:** premium coaching and concierge launch for **adults only, with the owner as the first coach**.
- **Money:** a coach pays a monthly fee and keeps client income: FEL takes **0% on paid coach plans, 5% on the free
  plan**, and the coach store's 15% is retired (`lib/fees.ts`).
- **Step 1:** the owner's steps are one ordered list in `docs/SWITCH-ON-SESSION.md`.
- **Before step 3:** a lawyer reads `docs/LEGAL-REVIEW-PACK.md`.
- **Step 0:** drafts are approved in batches by family, clean demos first (`docs/LIBRARY-DRAFT-BATCHES.md`); bookmarks and
  history are kept on the device only for under-18s and on the account for adults.

### 5.5 Risks

| Risk | Why it bites | What the repo already does | What is still needed |
|---|---|---|---|
| **Health claims** | "Premium" and "concierge" pull copy towards promises. The owner's rule is no health promises; the pain-free programme and readiness sit closest to the line | Cue lint; "estimated engagement"; pain keeps one path with a "see a professional" line; no pain question in check-ins | A copy rule for every premium page: no outcomes promised, no diagnosis, no treatment words. A lawyer reads the premium and concierge pages |
| **Minors** | A paid human coach messaging a teen is the highest-risk surface in the product | Teens fail closed on rosters; no free text for teens in check-ins; no health data; guardian report; never listed, never matched with strangers | Premium coaching and concierge **adults only at launch**. Teens later, behind the consent wording and the withdraw path |
| **Payments** | Money to third-party coaches brings tax forms, disputes, refunds and seller checks | Connect Express built in test mode; 18+ buyer and seller gates; refund revokes | Coach terms, tax settings, a dispute rule. Store fees if native apps are ever added |
| **Camera and pose data** | Body landmarks may count as biometric data under some state laws. **Not verified here: needs counsel** (Illinois, Texas, Washington in particular) | Video never leaves the phone; pose only; 90-day replay in the Privacy Policy; "video never trains a model"; face scan held for legal review | A lawyer's read before form review and live sessions are sold; real video clips are a new data use |
| **Health data** | Readiness, pain, body weight, sleep. The FTC's Health Breach Notification Rule was widened to health apps in 2024, and a 2021 policy statement was withdrawn in 2026; law firms disagree on how much that narrows it. Washington's My Health My Data Act is named in FEL's own policy | Adult-only, grant-based, `coach_view` per coach, export and erase | Confirm the breach-notice duty; wearables and labs would each add a new class of data |
| **Children's rules** | The amended COPPA rule's main deadline was 2026-04-22 | No accounts under 13; nothing saved from the under-13 movement screen | Counsel confirms class play before it ships (already the owner's rule) |
| **Coach quality** | One bad coach at a premium price damages the brand | Certified facilitators; an owner-approved teacher role; reviews held private | A vetting standard, a reply-time rule, removal terms |
| **Promise against polish** | A premium price on screens the owner has called "cheap" | The quality plan | Premium pages go through the quality plan's standard before any price shows |
| **Too much at once** | The finish line has moved four times in three weeks (`docs/QUALITY-PLAN.md` §2) | — | Hold the order in §5.4; one platform step at a time beside the game work |

Sources for the legal rows: [FTC, Health Breach Notification Rule](https://www.ftc.gov/healthbreachnotificationrule),
[Federal Register, 2024 final rule](https://www.federalregister.gov/documents/2024/05/30/2024-10855/health-breach-notification-rule),
[Sheppard Mullin on the withdrawn statement](https://www.sheppard.com/insights/blogs/ftc-rescinds-policy-statement-on-breaches-suffered-by-health-apps),
[Federal Register, COPPA rule 2025](https://www.federalregister.gov/documents/2025/04/22/2025-05904/childrens-online-privacy-protection-rule).
This section is a map for a lawyer, not legal advice.

---

## 6. What the owner still has to decide

Each has a recommendation. None is asked again if already answered above.

| # | Decision | Recommendation |
|---|---|---|
| 1 | **Paid training's price and name.** Keep FEL Pro at $9.99, add a higher training plan in the $15 to $35 band, or both | Both: FEL Pro stays the game upgrade; the programmes sit in one higher plan. Start at the low end of the band |
| 2 | **The fee rule.** "Coach pays a monthly fee, keeps client income" disagrees with 15% in the coach store and 5% on Free coaches | 0% on every paid coach plan; keep 5% only on the Free plan so Free is not a way round the fee; retire 15% for coaches |
| 3 | **Premium coaching's price and who sets it** | A FEL floor and ceiling inside $149 to $300; the owner's own coaching priced first |
| 4 | **Who may coach at the premium tier** | The owner first, then certified facilitators by application, each approved by the owner |
| 5 | **The reply-time promise** | One working day for messages, 48 hours for a form review (the store's existing rule), shown on the page |
| 6 | **Adults only at launch** for premium coaching and concierge | Yes. Teens follow when the guardian wording and withdraw path are live |
| 7 | **A TURN relay** for live sessions (a paid outside service) | Yes: live sessions are FEL's clearest lead over the human-coach apps, and they fail on some networks without it |
| 8 | **Concierge: what is in it, how many places** | Human time and assessment only; no labs, no medical partners; a small fixed number of places; by application |
| 9 | **Real video clips** between client and coach (a new data use: storage, retention, consent words) | Not yet. Pose-only review is the differentiator and the safer path; revisit when coaches ask |
| 10 | **Wearable imports and food logging** | After step 6. Start with one import, adults only, as its own decision with its own policy text |
| 11 | **Store apps** (the coach and creator bars both have them) | Keep the 2026-10-20 order: web launch first, stores after |
| 12 | **A lawyer's review** of the premium pages, pose data and coach terms before anything premium sells | Yes, before step 3 |
| 13 | **The switch-on session** (step 1) | Book it next: it is the largest gain for the least building |

---

## 7. What I could not verify

- **Production's switches.** The repository shows defaults. Whether any flag is on in production, and which pending
  SQL files are applied, was not checked.
- **Nothing was run.** Feature states come from reading code and lane documents, several dated October and November.
- **Muscle and Motion's official prices** (the page would not load past its menu; figures are from App Store trackers)
  and whether its trainer app launched.
- **Passion.io's** monthly-billing prices, the Scale and Expand fee rates, and the complaint count a competitor cites.
- **TrueCoach's** month-to-month prices (third parties differ from the official page, which appears to show annual
  rates) and its payment fees beyond "no extra fees".
- **TrainHeroic's** marketplace share (70% kept against a 30% fee, from different sources) and a single report that it
  was bought by Garmin in 2026.
- **Kahunas's** current model (flat tiers against per-seat).
- **Future's and Caliber's** current prices: no official page was read. **CoPilot** was not found.
- **Equinox's programme** as it stands today: the facts are from 2024 launch coverage.
- **Farren's** investors, funding and whether the owner meant it (about 85% sure the name refers to it; the owner has
  since said the bar is all leading coach tools).
- **High-end coaching above $500 a month:** no solid source for what clients pay.
- **Independent accuracy of camera form feedback** in any product, FEL's included, beyond FEL's own bench numbers.
- **The law.** Biometric and consumer-health-data rules by state were not researched in depth. The risk table is a
  list of questions for counsel.
- **Review sites.** Most third-party pricing pages cited are competitors' or affiliates'. Official pages are marked.
