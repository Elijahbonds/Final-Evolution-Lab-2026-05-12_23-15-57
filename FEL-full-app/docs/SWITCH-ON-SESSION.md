# The switch-on sessions: your steps, in order

**Owner, fitness service card 2026-12-26:** "Yes, prepare the checklist." Most coach and store features are built and
switched off, waiting on steps only you can do. This is the one ordered list of those steps.

**Agents change nothing live.** No agent runs a step below, applies SQL, sets a production value, creates a key or a
bucket, deploys, or edits policy text. Nothing here was run. Every command is copied from the repo document named
beside it; where the repo records no command, the step says **not documented** and does not invent one.

Written from `docs/SWITCH-ON.md` (2026-11-10), `docs/OWNER-RUNBOOK.md`, `docs/PENDING-SQL.md`,
`docs/LAUNCH-SALES.md`, `docs/COACH-BUSINESS.md`, `docs/COACH-LIVE.md`, `docs/COACH-VIDEO-REVIEW.md`,
`docs/NETD-REDEPLOY-CHECKLIST.md`, `docs/NEXUS-HUB.md` and the code's own switches (`lib/flags.ts`,
`lib/coach-business/config.ts`, `lib/mail/config.ts`, `lib/payments/allowlist.ts`). What production has set today
cannot be read from the repo: every "off" below is the code's default.

## How to read a step

- **You do:** the command or console path, as the repo documents it.
- **Unlocks:** what a player or coach can then do.
- **Check:** how you know it worked.
- **Undo:** how to go back.
- **Cost:** money or a paid service, if any.
- A step marked **[YOURS, IRREVERSIBLE]** is a schema change, payments going live, or policy text. It stays yours
  every time, whatever else is delegated.

"Env file" means the deploy tree's production env file (`.env.production` or `.env.local`): a server value reaches
production only through that file and a deploy, and a `NEXT_PUBLIC_` value is baked in at build time
(`docs/OWNER-RUNBOOK.md` §10).

## The three sessions on one page

| Session | What it turns on | Money moves? | Irreversible steps |
|---|---|---|---|
| **1. The coach loop** | Check-ins, habits, form review, readiness, weekly drafts, the roster calendar, automations, squads, the library's review screen, email, parties and live sessions | No | The SQL (step 1.2) |
| **2. Paid training** | FEL Pro and the signature programmes on sale, the "Trained today" line | Yes, test mode first | The SQL; going live (2.7); the price |
| **3. Premium coaching** | Adults buy coaching from you as the first coach: packages through Stripe, Coach Pro, live sessions on any network | Yes | Going live (3.8); the offer's words; the lawyer's read (3.1) |

Do them in this order. Each session can stop after any step that is not a deploy and be picked up another day: the
SQL is additive and the running app ignores tables it does not yet use (`docs/OWNER-RUNBOOK.md` §0).

---

## Session 1. The coach loop, without money

Nothing in this session sells anything. It needs no Stripe key.

### 1.1 Load the production database address, without printing it

- **You do** (`docs/OWNER-RUNBOOK.md` §3), in the deploy tree's `FEL-full-app/`:
  ```sh
  export PROD_DIRECT_URL="$(grep -E '^DIRECT_URL=' .env.production | head -1 | cut -d= -f2- | sed -e 's/^"//' -e 's/"$//')"
  test -n "$PROD_DIRECT_URL" && echo "PROD_DIRECT_URL set (${#PROD_DIRECT_URL} chars)"
  ```
- **Check:** `PROD_DIRECT_URL set (NN chars)`.
- **Undo:** `unset PROD_DIRECT_URL` when the session ends.
- **Cost:** none.

### 1.2 Apply the pending tables **[YOURS, IRREVERSIBLE]**

- **You do** (`docs/PENDING-SQL.md` §1). The first command only reads:
  ```sh
  npx tsx scripts/pending-sql/cli.ts plan     # read-only: what production lacks, and the order
  npx tsx scripts/pending-sql/cli.ts apply    # the same plan, then applies each APPLY line
  ```
  To apply only some files: `apply --only <file>,<file>` (file names from `prisma/pending/`).
- **The coach-loop files** (from `docs/SWITCH-ON.md` §3.4 and the files' own headers). `plan` tells you which of
  these production still lacks; apply only what it lists:

  | Unlocks | File in `prisma/pending/` |
  |---|---|
  | Check-ins, habits, the roster calendar, automations, paste a programme | `2026-10-26-coach-parity.sql` |
  | Weekly drafts for the coach to approve | `2026-10-24-coach-ai-draft.sql` |
  | Sending graded sets to your coach (form review) | `2026-10-24-coach-form-review.sql` |
  | The 30-second readiness check | `2026-10-25-coach-readiness.sql` |
  | Coach scheduling | `2026-10-26-coach-delivery.sql` |
  | Squads and teams (`/squads`) | `2026-10-25-teams-squads.sql` |
  | Group booking (`/groups`) | `2026-11-02-group-booking.sql` (plus the gym config and a coach listing) |
  | Library review decisions (approving drafts: `docs/LIBRARY-DRAFT-BATCHES.md`) | `2026-10-25-exercise-library.sql` |
  | The adult opt-in to save movement numbers (form review needs it) | `2026-10-04-adult-optin-ab04.sql` |
  | Teaching on FEL (`/teach`) | `2026-11-03-teacher.sql` |
  | Combine day, bar speed | `2026-10-25-combine-day.sql`, `2026-10-26-vbt.sql` |
  | Keeping the day and month of a date of birth (sign-up already asks). **Read `docs/PROPOSAL-DATE-OF-BIRTH.md` first: it needs your sign-off and has its own five steps and deploy order in the file's header** | `2026-10-19-user-dob.sql` |

- **Unlocks:** each feature probes for its table and lights up on its own; no deploy is needed
  (`docs/PENDING-SQL.md` §1). A running instance may keep a "not there" answer until it restarts.
- **Check:** one `applied  <file>` line per file, then `done: N file(s) applied.` A second `plan` says `0 to apply`.
- **Undo:** there is no clean undo once a table holds rows. Each file's header carries its own rollback statements;
  `docs/OWNER-RUNBOOK.md` §5.5 is the rule. A `STOP` line means do nothing with that file and read what it says.
- **Cost:** none.
- **Not for an agent, ever:** CLAUDE.md forbids agents any database write outside a local throwaway.
- **Still closed after this, on purpose:** `/squads`, `/groups` and `/teach` are closed rooms in `lib/nav/rooms.ts`.
  The tables make them work by address; putting them back on the menus is one line each there, and your call.

### 1.2b The full date of birth **[YOURS: schema, and the shared Profile's age]**

**Decided (owner, 2026-12-26):** "Ask for full date of birth", then "Build everything up to the database step." The
code, the screen and the tests are built and off (`docs/PROPOSAL-DATE-OF-BIRTH.md` §8b). These are the steps that
are yours. **Risk: MEDIUM.** Step 5 changes who counts as an adult across the product.

Do them in this order. Do not do step 5 on the same day as steps 1 to 4: let dates be stored first.

1. **Apply the SQL.** `prisma/pending/2026-10-19-user-dob.sql`, by step 1.2's commands (`apply --only
   2026-10-19-user-dob.sql`). One nullable column, `User.dob`. From about five minutes later, sign-up keeps the full
   date it already asks for. Nothing else changes: no age decision reads it yet.
2. **Add the schema line.** In `prisma/schema.prisma`, in `model User`, after `dobYear`:
   ```
   dob             DateTime?   @db.Date // Full date of birth (FN-BOX-1b); dobYear stays
   ```
3. **Regenerate the committed client, on Linux** (a Mac bakes the wrong engine: CLAUDE.md, "The trap that has cost the
   most deploys"):
   ```sh
   node scripts/copy-prisma-schema.mjs && npm run prisma:generate
   npx vitest run lib/db/prismaSchemaSync.test.ts
   npx tsx scripts/prisma-artifact-tests.ts
   ```
   Commit `prisma/schema.prisma`, `public/_prisma/schema.prisma` and `public/_prisma/client`, and bump `PARENT` in
   `lib/privacy/u13-lock-log.test.ts` to that commit (the SQL file's header, step 5).
4. **Deploy that**, after step 1 and never before: the regenerated client selects `dob` on every `User` read.
5. **Flip the switch:** `BIRTH_DATE_ENABLED=1` in the env file, then deploy. Before you do:
   - Read "Doors NOT moved" in `docs/PROPOSAL-DATE-OF-BIRTH.md` §8b. Today, a person who is 18 by date would be an
     adult for purchases, health data, saved movement numbers and live sessions, and still a teen on the screens that
     were not moved.
   - Approve the words on `/account/birthday` (`lib/age/birthdayWords.ts`), and decide where the one-time prompt goes.
     Nothing links to that page yet.
   - The privacy text must say a full date of birth is kept (`docs/DRAFT-privacy-corrections.md`, card 7), and counsel's
     answers to questions 40 to 46 should be in.

- **Unlocks:** an account in the year it turns 18 counts as an adult from its birthday, at the four doors. An account
  with only a year can add its birthday once at `/account/birthday`.
- **Check:** before step 5, `/account/birthday` and `/api/account/birth-date` are 404s. After it, signed in with a
  birth year that turns 18 this year, the page shows the two pickers; signed in as anyone else it says there is
  nothing to add.
- **Undo:** remove `BIRTH_DATE_ENABLED` and deploy: every decision is by the year again, at once. Stored dates stay.
  Dropping the column is the SQL file's rollback line and loses the dates.
- **Cost:** none.

### 1.3 Email on

- **You do:** create the Google Workspace service account with domain-wide delegation, scope `gmail.send`
  (`lib/mail/config.ts`). **The console path is not documented in the repo.** Then put in the env file
  (names from `.env.example` lines 342 to 352): `EMAIL_ENABLED=true`, `MAIL_FROM=<the mailbox>`,
  `MAIL_FROM_NAME=<the From name>`, `GOOGLE_MAIL_SA_EMAIL=<client_email>`, `GOOGLE_MAIL_SA_PRIVATE_KEY=<the PEM key>`.
  `NEXTAUTH_URL` must be the live site: links in mail are built from it.
- **Unlocks:** coach invites by email, the guardian's weekly report (once 1.6 is done), mail alerts.
- **Check:** `missingMailSettings` returns nothing (`lib/mail/config.ts`); send yourself a coach invite. To rehearse
  first, `MAIL_TRANSPORT=log` writes one line and sends nothing.
- **Undo:** remove `EMAIL_ENABLED` and redeploy. Every caller carries on: an invite still has its link and code.
- **Cost:** none beyond the Workspace seat you already have. `assumption:` the mailbox exists.
- **Do not turn on yet:** `NEXT_PUBLIC_JOIN_LAB_ENABLED` (the signed-out email form). It needs mail on and is a
  separate decision.

### 1.4 The game server (parties, and the signalling that live sessions use)

- **You do:** `docs/NETD-REDEPLOY-CHECKLIST.md`, top to bottom. It has two checks before you start, the secret
  (`party-ticket-secret`), the note of what is serving now, the deploy command, and a two-phone test.
- **Unlocks:** parties by code, 3v3 with six people, brackets.
- **Check:** `/healthz` shows `"room":{"features":["br1","to1","seat1","lim1"]`.
- **Undo:** route back to the revision name you wrote down in its step 2.
- **Cost:** one always-on Cloud Run instance (`--min-instances 1`). The monthly figure is not in the repo.
- A deploy ends every party and game on the server: do it when nobody is playing.

### 1.5 A TURN relay, so live sessions carry voice and video on every network

- **You do** (`docs/COACH-LIVE.md` "Owner calls" 1): run coturn on a small VM (UDP 3478 plus a relay port range;
  Cloud Run cannot serve UDP). Then set `PARTY_TURN_URLS` and `PARTY_TURN_SECRET` in the env file. **The VM set-up
  commands are not documented in the repo.**
- **Unlocks:** voice and video in a live session when two strict networks cannot reach each other. Without it those
  pairs still get reps, flags, cues and the stick figure, and no voice or video.
- **Check:** the two-phone test on mobile data (`docs/OWNER-RUNBOOK.md` §13).
- **Undo:** remove the two lines and redeploy.
- **Cost:** a VM and its traffic, about 0.5 Mbps each way per relayed session (`docs/COACH-LIVE.md`).
- This step can wait for Session 3. It is listed here because parties use the same relay.

### 1.6 Consent wording **[YOURS: policy text]**

Each of these is off until you approve words. None is flipped by an agent. Have the lawyer read them first
(`docs/LEGAL-REVIEW-PACK.md`).

| Switch | What your approval opens | Where |
|---|---|---|
| `COACH_PARITY_HEALTH_ENABLED` | Health questions in an adult's check-in, saved only with their health grant | env; draft words in `lib/coach/checkins/copy.ts` |
| `COACH_TRAINING_CONSENT_SINCE` (a date, `null` today) | Teens on a coach's roster with a guardian's yes. `null` means every teen is refused | `lib/coach/coachConsent.ts` (a code change and a deploy) |
| `GUARDIAN_WITHDRAW_LIVE` | The guardian's withdraw path named in the consent words | `lib/consent/guardianGate.ts` |
| Privacy line for live sessions | The policy does not yet mention live sessions | `docs/COACH-LIVE.md` "Owner calls" 3 |
| `SQUADS_CONSENT_SINCE` (`null` today) | Teens in squads | `lib/groups/gates.ts` |

- **Undo:** unset the switch or set the date back to `null`. Words a person has already agreed to cannot be
  un-agreed, which is why this is yours.
- **For Session 1 you can leave all of these off.** The coach loop then runs for adults only.

### 1.7 Turn the coach switches on, then deploy

- **You do:** add to the env file, then deploy (`docs/OWNER-RUNBOOK.md` §11):

  | Switch | Opens |
  |---|---|
  | `COACH_SETUP_ENABLED` | The five-step coach set-up (`/welcome/coach-setup`) |
  | `COACH_STOREFRONT_ENABLED` | A coach's storefront page (`/coach/[slug]/storefront`) |
  | `COACH_MIRROR_INTAKE_ENABLED` | The Mirror intake that leads to a matched free programme |
  | `NEXT_PUBLIC_COACH_LIVE_ENABLED=1` | Live sessions (after 1.4; `CONTROLLER_LINK_KV_URL` and `_TOKEN` are needed on more than one instance) |
  | `CRON_SECRET` and an hourly call to `/api/coach/automations/sweep` | Coach automations. **The scheduler command is not documented in the repo** |

  The deploy:
  ```sh
  git checkout -- public/_prisma/client yarn.lock
  npx -y firebase-tools@latest deploy --only hosting --project final-evolution-lab --force
  ```
- **Check:** `docs/OWNER-RUNBOOK.md` §11.3 (health, the coach thread). Then, as a coach account: invite a client,
  assign a programme, send a check-in, open a live session with a second device.
- **Undo:** remove the line and redeploy; to go back a whole deploy, §11.4.
- **Cost:** none.
- **Leave off:** `ABACUS_ENABLED` (the AI coach chat and AI reader need a paid key: its own decision);
  `COACH_VIDEO_UPLOADS_ENABLED`, `COACH_REVIEW_UPLOADS_ENABLED`, `CLIP_UPLOADS_LIVE` (step 3.6);
  `FACE_SCAN_ENABLED` (held for legal review).

**Session 1 is done when** an adult coach and an adult client can run a full week (programme, logged sets, check-in,
form review, readiness, a live session) with no money anywhere.

---

## Session 2. Paid training

Everything here is tested in Stripe **test mode** on a preview before any live key exists.

### 2.1 Decide the prices **[YOURS]**

- FEL Pro is $6 a week or $9.99 a month in code (`lib/stripe.ts`). The signature programmes are "included in the
  athlete Premium subscription" (`docs/SIGNATURE-PROGRAMS.md`). `docs/PREMIUM-FITNESS-RESEARCH.md` §6 decision 1 is
  still open: keep $9.99, add a higher training plan, or both.
- **Decided (owner, 2026-12-26): "One training plan at the low end, $15-20 a month".** One training plan above FEL
  Pro, which stays the $9.99 game upgrade.
- **Still yours:** the exact price inside $15 to $20, and the plan's name. No plan, price or Stripe id for it exists in
  code. Until you pick them it is not buildable.

### 2.2 The SQL for selling **[YOURS, IRREVERSIBLE]**

- **You do:** step 1.2's two commands, for `2026-10-25-signature-programs.sql` and `2026-10-26-payments-ready.sql`.
  FEL Pro itself needs no new table (`docs/LAUNCH-SALES.md` §4).
- **Check / Undo / Cost:** as 1.2.

### 2.3 Stripe, test mode

- **You do** (`docs/LAUNCH-SALES.md` §5 step 1): in the env file of a **preview** deploy,
  `STRIPE_SECRET_KEY=<the platform test key, sk_test_…>`. In the Stripe Dashboard, test mode, add one webhook
  endpoint `https://<preview host>/api/stripe/webhook` with the events that section lists, and set
  `STRIPE_WEBHOOK_SECRET` to its signing secret. `NEXTAUTH_URL` = the preview's origin.
- **Check:** `npx tsx scripts/payments-preflight.ts --env-file <deploy env file>` exits 0. It prints no secret and
  calls nothing.
- **Undo:** remove the keys. **Cost:** none in test mode.

### 2.4 Open only the products you mean to sell

- **You do:** `VIRTUAL_PURCHASES_ENABLED=1` **and** `PURCHASES_ALLOWLIST=fel_pro` (add `coins` only if you sell them).
  Without the allow-list that one switch also opens FEL Coach, FEL Facility, shard packs, the legacy coach block
  and marketplace listings (`docs/LAUNCH-SALES.md` §8.1, `lib/payments/allowlist.ts`).
- **Unlocks:** `/pro` sells FEL Pro, with the 18+ check and the store-terms tick.
- **Undo:** unset the switch. Buyers keep what they own; refunds keep working with every switch off.

### 2.5 The "Trained today" line

- **You do:** `TRAINING_DAYS_ENABLED` in the env file (`lib/flags.ts`; the route answers 404 without it).
- **Unlocks:** one training tick a day pays its XP and feeds the partner.
- **Undo:** unset it.

### 2.6 Test purchases

- **You do:** `docs/LAUNCH-SALES.md` §6, with three accounts (a verified adult, a 15-year-old, no birth year) and
  card `4242 4242 4242 4242`: the minor is refused, the adult buys, a reload grants nothing twice, a full refund
  revokes, a partial refund revokes nothing. Then a renewal and a failed payment.
- **Check:** every webhook delivery answers 200 in the Dashboard.

### 2.7 Going live **[YOURS, IRREVERSIBLE: real money]**

- **Before it:** the lawyer's read of the Purchase Terms and the automatic-renewal terms
  (`docs/LAUNCH-SALES.md` §9; `docs/LEGAL-REVIEW-PACK.md`); the sales-tax decision with an accountant; an in-app
  cancel for FEL Pro (the terms say "cancel by email" until one is linked).
- **You do** (`docs/LAUNCH-SALES.md` §7): a **live** webhook endpoint on production with the same events,
  `STRIPE_WEBHOOK_SECRET` = its secret, `STRIPE_SECRET_KEY` = the live key. One real low-price purchase and refund,
  then watch the deliveries for a day.
- **Undo:** unset `VIRTUAL_PURCHASES_ENABLED`. A charge already taken is undone only by a refund.
- **Cost:** Stripe's card fee on each charge (2.9% + 30¢ assumed in `lib/coach-business/config.ts`; your account's
  real rate is Stripe's).

**Session 2 is done when** an adult can buy FEL Pro with a real card, train a signature programme, and be refunded.

---

## Session 3. Premium coaching: adults only, you as the first coach

**Decided (owner, 2026-12-26): "Adults only, you as first coach."** Buyers are verified adults. Teens are not sold
coaching until 1.6's guardian wording and withdraw path are live. Money rule (same card): **0% on paid coach plans,
5% on the free plan; the coach store's 15% is retired** (`lib/fees.ts`).

### 3.1 The lawyer's read **[YOURS, before anything premium sells]**

- **You do:** hand over `docs/LEGAL-REVIEW-PACK.md`. Decided on the card: "Yes, before premium sells."
- **Cost:** counsel's fee. Nothing in this session's later steps should go live before it.

### 3.2 The SQL **[YOURS, IRREVERSIBLE]**

- **You do:** step 1.2's commands for `2026-10-25-coach-business.sql` (6 tables; `docs/COACH-BUSINESS.md`) and, for
  the coach store, the five `2026-10-04-coach-store-*.sql` files in the order `docs/LAUNCH-SALES.md` §4 gives
  (instructor, program-access, booking, call-signal, referral).

### 3.3 Stripe Connect, test mode

- **You do** (`docs/COACH-BUSINESS.md` "Turning payments on"): in the Stripe Dashboard, test mode, enable Connect
  with Express accounts, the platform profile and branding; set the platform as liable for refunds and disputes
  (read Stripe's risk terms: destination charges make the platform liable for both). On the existing webhook
  endpoint add `invoice.created`. Set `STRIPE_CONNECT_WEBHOOK_SECRET` for the "events on connected accounts"
  endpoint. Then `COACH_CONNECT_PAYMENTS_ENABLED=1` with the test key.
- **Check:** onboard yourself as a test coach, sell a package to a second adult account with card 4242, refund it,
  and read the ledger rows. On a paid coach plan the application fee is the processing fee only (FEL's share is 0%);
  on the free plan it is 5% plus the processing fee.
- **Undo:** unset the switch: every money route answers `store_closed`, and pages say "Payments aren't live yet."

### 3.4 You as the first coach

- **You do:** `COACH_STORE_ENABLED=1`, `COACH_STORE_COACH_USER_IDS=<your user id>`, then
  `COACH_STORE_PAYMENTS_ENABLED=1` (`docs/LAUNCH-SALES.md` §5 step 2). The allow-list is also what makes you a paid
  plan for fees (`lib/coach-business/plan.ts`), so your sales pay FEL 0%.
- **Unlocks:** your public coach page with listings: programme, membership, live 1-to-1, video review.
- **Decided (owner, 2026-12-26):** premium coaching is **"Around $199"** a month, and you take **"Up to 25"**
  clients at launch. Both are held as data in `lib/coach-store/premiumCoaching.ts` ($199.00, 25 places, `sellable`
  false). Nothing reads that file yet: no page shows the offer and no checkout sells it.
- **Still to write, yours:** the premium offer's words and the reply-time promise
  (`docs/PREMIUM-FITNESS-RESEARCH.md` §6 decisions 3 and 5). No page states them today.
- **Still yours:** the exact price, set when you create the Stripe price (test mode first). Then a build step wires
  the offer and the 25-place cap to checkout, the way the Founders cap is wired (`FOUNDERS_CAP_ENABLED`).
- **Decided (owner, 2026-12-26): "Founders = first 10 of the 25, at $129 locked".** One roster of 25 places. The
  first 10 clients are Founders at $129 a month, locked for as long as they stay. Places 11 to 25 are $199. The rule
  for which price the next client gets is in `lib/coach-store/premiumCoaching.ts` (`offerForNewClient`), still read by
  nothing.
- **Decide before it is wired:** when a founder leaves, does a $129 place reopen? The new rule says no (`assumption:`
  "first 10" means the first ten clients ever; the freed place is a $199 place). The Founders cap already in the code
  (`lib/coach-store/foundersCap.ts`, `FOUNDERS_CAP_ENABLED`, off) says yes: it counts places held now. They must be made
  to agree before either is switched on.

### 3.5 Coach Pro on sale (when other coaches join)

- **You do:** `COACH_PRO_ENABLED=1` (price `COACH_PRO_PRICE_USD_CENTS`, default $39; Free keeps 3 clients). Add
  `fel_coach` to `PURCHASES_ALLOWLIST` if the Coach Pro checkout is to open. `COACH_MARKETPLACE_ENABLED=1` opens
  `/coaches` once there are coaches to list.
- **Not needed while you are the only coach.**

### 3.6 Storage buckets, only if you want clips

- **You do:** create the buckets in Google Cloud Storage. **The console path and commands are not documented in
  the repo**; what each must be is:

  | Env | Bucket | Rule the repo states |
  |---|---|---|
  | `COACH_REVIEWS_BUCKET` + `COACH_REVIEW_UPLOADS_ENABLED=1` | Private, for paid video reviews | Originals under `coach-reviews/originals/`, replies under `coach-reviews/replies/`; a lifecycle rule on originals (`lib/coach-store/storage.ts`) |
  | `CREATOR_MEDIA_BUCKET`, `CREATOR_MEDIA_PUBLIC_BUCKET` | Pending (private, 30-day lifecycle on `pending/`) and public-read with CORS | Creator uploads, logos, soundtracks (`docs/OWNER-RUNBOOK.md` §10.3) |
  | `COACH_VIDEO_UPLOADS_ENABLED` | A coach's own demo clip on an exercise | `lib/library/coachVideo.ts` |

- **Cost:** storage and traffic, billed by Google. No figure is in the repo.
- **Not built, so no switch helps:** a client's own clip in form review (`CLIP_UPLOADS_LIVE`,
  `docs/COACH-VIDEO-REVIEW.md` §5). It needs consent words, a retention rule and two columns first.

### 3.7 The relay

- Step 1.5, if it was left for now. Live sessions are FEL's clearest lead and fail on some networks without it.

### 3.7b Group sessions (placeholder)

**Decided (owner, 2026-12-26):** training sessions in the app are group sessions: station circuits, 3 to 8 athletes
each on their own phone, two 25-minute blocks, graded reps only, the coach's live voice for adults. Another lane is
building them. This step is a placeholder so the dependencies are not forgotten; its detail comes with that build.

- **Depends on:** the game server and signalling (1.4); the relay (1.5 / 3.7), because voice to several phones fails
  on some networks without it; live voice, adults only.
- **Athlete video (owner, 2026-12-28: "Yes, I see each athlete's video on my board").** This replaces the "Never:
  athlete video" line that stood here. Each adult athlete is asked at the start of a session and chooses; the
  picture goes to the coach only; under 18 or age unknown, never (`docs/COACH-LIVE.md` "Coach sees the athlete").
- **So the relay is no longer optional for this step.** Eight small pictures into the coach's page are an estimated
  1.2 to 1.55 Mbit/s (stick figures alone: 68 kbit/s, measured). An athlete on a network with no direct path is a
  stick figure with no voice until the relay (1.5 / 3.7) exists. Worst case through it, all eight relayed: an
  estimated 0.6 to 0.7 GB a session, a few cents at usual cloud egress prices, plus the VM
  (`docs/GROUP-SESSIONS-PLAN.md` section 11).
- **Before it is switched on:** the privacy sentence approved (`docs/DRAFT-privacy-corrections.md` card 3), the new
  on-screen words approved, the door that says who is a verified adult, and a run on real phones.
- **Its switch:** `train.groupSessions` (0). **Not written yet:** its SQL, its check and its undo.

### 3.8 Going live **[YOURS, IRREVERSIBLE: real money]**

- **Before it:** 3.1 done; the Coach Terms read by counsel (`/coach-terms`, `lib/coach-terms.ts`, "not
  lawyer-reviewed"); tax registration (`STRIPE_TAX_ENABLED`); the business address set (it is: `lib/legal/business.ts`).
- **You do** (`docs/COACH-BUSINESS.md` step 7, `docs/LAUNCH-SALES.md` §7): `COACH_CONNECT_LIVE=1`,
  `COACH_STORE_LIVE=1` and the live key, with a live webhook endpoint. `PAYOUTS_ENABLED` stays off: no transfer
  exists yet.
- **Check:** `npx tsx scripts/payments-preflight.ts --env-file <deploy env file>`, then one real low-price sale
  and refund.
- **Undo:** unset the live switches. Money already paid is undone only by a refund.
- **Known and not built:** recovering a dispute's loss from a coach's future payouts (the terms give the right;
  no code takes it); the coach store does not reverse its sale in the ledger on a refund
  (`docs/LAUNCH-SALES.md` §8.6).

**Session 3 is done when** a verified adult can buy coaching from you, be coached for a week with graded sets and
a live session, and be refunded in full.

---

### 3.9 Reminders (built to the edge; off)

**Decided (owner, 2026-12-26):** "Build to the edge, I apply at switch-on." The code that encrypts and sends a reminder,
the rule for who may get one, the place a device is kept and the service worker's handlers are built and tested, with
no package added (Node's own crypto). Nothing sends until every step below is done. Reminders are for verified adults
only: never under 18, never an unknown age (`lib/reminders/eligibility.ts`, `lib/reminders/send.ts`).

Do these in order. Steps 1, 3 and 6 are yours every time.

1. **The table [YOURS, IRREVERSIBLE].** No file was added under `prisma/`. The SQL the code is written against:
   ```sql
   CREATE TABLE "PushSubscription" (
     "id"           TEXT PRIMARY KEY,
     "userId"       TEXT NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
     "endpoint"     TEXT NOT NULL UNIQUE,
     "p256dh"       TEXT NOT NULL,
     "auth"         TEXT NOT NULL,
     "timeZone"     TEXT NOT NULL,
     "typesOff"     TEXT[] NOT NULL DEFAULT '{}',
     "consentCopy"  TEXT NOT NULL,
     "createdAt"    TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
     "lastSentAt"   TIMESTAMP(3),
     "sentLocalDay" TEXT,
     "sentToday"    INTEGER NOT NULL DEFAULT 0
   );
   CREATE INDEX "PushSubscription_userId_idx" ON "PushSubscription"("userId");
   ```
   - **Before you apply it,** have it made into a file in `prisma/pending/` the usual way. That file must come with an
     entry in `lib/data-rights/registry.ts` (its test refuses a pending table that is not classified), so that
     "download my data" includes the rows and "delete my account" removes them. That entry is **not written**.
   - The code reads and writes this table with raw SQL behind a probe (`lib/reminders/store.ts`), so it needs no line
     in `prisma/schema.prisma` and no regenerated client to work. Adding a model there later is tidier, not required.
   - **Undo:** `DROP TABLE "PushSubscription";` loses every device's yes. People would have to say yes again.
2. **Make the key pair** (once; on your machine, not in a chat):
   ```sh
   node -e "const c=require('crypto').createECDH('prime256v1');c.generateKeys();console.log('NEXT_PUBLIC_VAPID_PUBLIC_KEY='+c.getPublicKey('base64url'));console.log('VAPID_PRIVATE_KEY='+c.getPrivateKey('base64url'))"
   ```
   The public key is not a secret. The private key is: anyone holding it can send notifications as FEL.
3. **Two secrets [YOURS: deploy config].** `firebase.json` was not changed. Add to `frameworksBackend.secrets`, and
   create each in Secret Manager first:
   - `VAPID_PRIVATE_KEY`: the private key from step 2.
   - `REMINDER_CRON_SECRET`: a long random value for the scheduled job's route. **That route is not built** (see
     "Not built" below); add this secret when it is.
4. **Three plain values** in the env file: `NEXT_PUBLIC_VAPID_PUBLIC_KEY` (step 2; baked in at build),
   `VAPID_SUBJECT` (`mailto:` and an address you read, or an `https://` page: push services use it to reach you about
   a problem), and `REMINDERS_ENABLED=1`.
5. **The service worker on**: `NEXT_PUBLIC_SW_ENABLED` (already an owner step, F8). No worker, no notifications.
6. **The words [YOURS].** The five lines a lock screen shows are drafts in `lib/reminders/send.ts` (`REMINDER_WORDS`).
   The opt-in screen and its words do not exist yet. The privacy text must say a device's push address is kept and that
   Apple, Google or Mozilla carry the (encrypted) message: `docs/LEGAL-REVIEW-PACK.md` §B9, questions 49 to 51.
7. **Deploy.**

- **Unlocks:** `/api/reminders/subscription` stops being a 404 for a signed-in adult. On its own this shows nobody
  anything: see "Not built".
- **Check:** signed in as an adult, `GET /api/reminders/subscription` answers `{ "publicKey": "..." }`; as an under-18
  or an account with no age, `POST` answers 403 `adults_only`. Then one real notification on your own phone, installed
  to the Home Screen on iPhone (iOS shows web notifications only for an installed app).
- **Undo:** remove `REMINDERS_ENABLED` and deploy. The routes are 404s again and nothing sends. Stored devices stay
  until the table is dropped.
- **Cost:** none. The push services are free.
- **Not built, on purpose:**
  - **The opt-in screen** and the page code that asks the browser for permission. Its words are yours.
  - **Anything that raises a reminder.** `sendReminder` has no caller: no scheduled job, no "your coach sent a
    message" hook. Each one is a small change once you have chosen which reminders exist (`docs/PROPOSAL-INSTALLABLE-APP.md` §6).
  - **The scheduled job's route** and its Cloud Scheduler job.
  - **Per-type off switches on a screen.** The store keeps them; nothing sets them.

## Not in these sessions

- **The Hub builder** (the builder agent on your Mac Mini): its own runbook is `docs/NEXUS-HUB.md`, and Cyber
  reviews it before it is switched on (`docs/OWNER-DECISIONS.md`, 2026-12-25). It pushes only its own `hub/...`
  branch and you merge.
- **Nexus Studio** (`NEXUS_STUDIO_ENABLED`, `STUDIO_SHARE_ENABLED`, live publish): `docs/OWNER-RUNBOOK.md` §15.
- **Books** (`BOOK_STORE_ENABLED`): cannot go live by a switch; it is a code change (`docs/LAUNCH-SALES.md` §7.4).
  Owned books are reachable today at `/press/library`.
- **Real-money competition, the face scan, payouts:** kept off by your decisions.
- **Concierge:** nothing to switch on. It is a written service standard and an application, both yours.

## What stays yours, always

1. Any SQL against production.
2. Any live Stripe key, and the day real money moves.
3. Any policy, consent or terms text, and the lawyer's read of it.
4. Any deploy, and `firebase.json`, the build script, `public/_prisma/**`.
5. Any paid outside service (the relay VM, buckets, an AI key).

## Not verified

- What production has set today. Run the check in `docs/OWNER-RUNBOOK.md` §10.1 first.
- Which pending files production already has. `plan` (step 1.2) is the answer.
- Monthly costs of Cloud Run, the relay VM and storage: no figure is in the repo.
- The Google Workspace, coturn, Cloud Scheduler and bucket set-up paths: the repo names what is needed and not how.
