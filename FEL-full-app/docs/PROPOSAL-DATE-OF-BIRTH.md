# Proposal: the age check reads a full date of birth

**Owner, fitness service card 2 (2026-12-26): "Ask for full date of birth."** Asked because the age check uses a
birth year with "older than 18", so someone in the year they turn 18 is not treated as an adult.

**This is a plan. It needs the owner's sign-off before it is built**, because it touches the shared Profile (the
account's own age) and applies a database change. `docs/AGENT-OPERATING-RULES.md`: "Wait for sign-off on anything
touching physics, the rig, or the shared Profile object." Nothing in it was done except section 8.

Paths are under `FEL-full-app/`. Written from the code on 2026-12-26. It draws no legal conclusion.

---

## 1. What is true today

**More of this exists than the card assumed.** Sign-up already asks for a full date, and a column for it is already
written. What is missing is that the date is thrown away on production and almost nothing reads it.

| Fact | Where |
|---|---|
| The account stores a birth **year**: `User.dobYear Int?` | `prisma/schema.prisma` line 135 |
| Sign-up and the `/age` step already ask "When were you born?" with year, month and day | `components/age-step.tsx`, `lib/privacy/ageScreen.ts` (`AGE_QUESTION`, `birthDateFor`) |
| The full date is sent to the server and written to `User.dob`, **only if that column exists** | `app/api/signup/route.ts`, `app/api/account/birth-year/route.ts`, `lib/age/userDob.ts` |
| The column is a **pending SQL file the owner has not been recorded as applying**: `ALTER TABLE "User" ADD COLUMN "dob" DATE;` | `prisma/pending/2026-10-19-user-dob.sql` (FN-BOX-1b, 2026-10-19) |
| `prisma/schema.prisma` has **no** `dob` line. The pending file's own steps add it | same file, "THE OWNER'S STEPS" |
| A full-date adult rule exists and is tested: adult from the 18th birthday; 29 February counts on 1 March | `lib/age/ageRules.ts` `isAdult18` |
| **Only one feature reads the date:** playing a fight game with your body, and the under-18 body-play prompt | `lib/babylon/core/bodySeam.ts`, `lib/move/bodyPlayGrownUp.ts`, four `page.tsx` files that call `readUserDob` |
| Everything else reads the **year** | 203 source files name `dobYear` or `birthYear`; section 5 groups them |
| Whether production has the column cannot be read from the repo | `npx tsx scripts/pending-sql/cli.ts plan` answers it (`docs/SWITCH-ON-SESSION.md` 1.2) |

**The year rules in force** (`lib/age/ageRules.ts`, `lib/privacy/ageScreen.ts`):

| Rule | Arithmetic | Used for |
|---|---|---|
| Verified adult, strict | `thisYear - dobYear > 18` | buying, health data, saving movement numbers, the coach store, live sessions, voice in parties, Practice Duels entry, referrals |
| Adult, at least 18 | `thisYear - dobYear >= 18` | the creator card, whether a guardian is needed (camp, consent) |
| Under 13, blocked | `thisYear - dobYear <= 13` | sign-up, the coach roster, the Mirror's under-13 screen |
| Real-money competition | `getUTCFullYear() - dobYear < MIN_AGE_YEARS`, its own line | `lib/competition.ts` (kept off by the owner's decisions) |
| Unknown age | never an adult; asked for first | every gate |

The strict rule refuses a real 18-year-old for up to a year. The at-least-18 rule can treat a 17-year-old as an adult
for up to a year. A full date removes both errors.

---

## 2. The schema change (not made; the owner's step)

**No new schema is needed for option A below.** The change is the pending file that already exists:

```sql
-- prisma/pending/2026-10-19-user-dob.sql
ALTER TABLE "User" ADD COLUMN "dob" DATE;
```

and, in `prisma/schema.prisma`, one line in `model User` after `dobYear`:

```prisma
dob             DateTime?   @db.Date // Full date of birth (FN-BOX-1b); dobYear stays
```

The file's header gives the five steps in order (add the line, preview, apply, verify, regenerate the client and
commit `public/_prisma/client`). It is additive: one nullable column, no default, no backfill, no index. Its rollback
is `ALTER TABLE "User" DROP COLUMN "dob";` and loses only the stored dates.

**Why an agent does not do it:** it is a production database change, an edit to `prisma/schema.prisma`, and a
regenerated `public/_prisma/client`. CLAUDE.md puts all three with the owner.

**The order matters** (from the file): the regenerated client must be deployed **after** the SQL is applied, because
it selects `dob` on every `User` read that has no `select`.

Option C in section 4 would need one more column. It is described there and not recommended as the first step.

---

## 3. The flows

### 3.1 A new account

Unchanged on screen: the first step already asks year, month and day. After the column exists the date is stored.
The under-13 block keeps reading the **year alone, first** (`ageScreenOutcome`), exactly as now: a blocked year
stores the year, sets the lock cookie and stores no date. Whether a full date should ever let a 13-year-old in
earlier than 1 January is a legal question (section 7), so this plan does not change it.

### 3.2 An existing account that has only a year

Today these accounts **cannot** add a date: `/age` redirects away once a year is on file, and
`POST /api/account/birth-year` answers `409 birth_year_locked`.

Proposed:

1. **Who is asked.** Only an account whose year leaves the answer open: the year gap is exactly 18 (may be 17 or 18),
   or exactly 13 if the under-13 line ever moves to dates. In 2026 that is birth year 2008. Everyone else's answer
   cannot change with a date, so they are not interrupted. Optionally anyone may add it from their account page.
2. **When.** At the moment it matters: when a gate refuses them as "under 18" and a date could change that
   (a purchase, the health opt-in, live video, Practice Duels entry). The refusal says why and offers the question.
   No pop-up on sign-in.
3. **What is asked.** Month and day only. The year on file is **never changed** (the standing rule: "A year already
   on file ... is not updated"). A date in a different year is refused.
4. **Set once.** Like the year, the date is written only when blank (`WRITE_SQL ... AND "dob" IS NULL`). A mistake is
   corrected by support, not by the player, so the answer cannot be tuned until a gate opens.
5. **Until they answer: the stricter reading.** They are treated exactly as now, as the youngest they could be
   (`ageOn` with a year alone: 17 for the whole year they turn 18). Nothing they have is taken away by not answering.
6. **A teen who answers** learns nothing new is unlocked until the birthday. The reply says the date it opens, in
   plain words, and nothing else changes.

New pieces: `POST /api/account/birth-date` (signed in; year on file required; month and day; same-year check; set
once; rate-limited), a small step on `/age` for "you gave a year, add the day", and one line on each adult-only
refusal. **New on-screen words would be needed**; none is written here.

### 3.3 Accounts with no age at all

Unchanged: asked for the full date first, as a new account is.

### 3.4 A guardian consent

`GuardianConsent.menteeBirthYear` is a year a guardian typed. It stays a year and keeps the strict reading. Asking a
guardian for a child's full date is a new collection about a minor: section 7.

---

## 4. How much to store: three options

| | A. Store the full date | B. Store "adult from" (the 18th birthday) | C. Store a yes and discard the date |
|---|---|---|---|
| What is kept | `User.dob` (a date) beside `dobYear` | One date: the day they turn 18 | For an adult: `adultConfirmedAt` (when they were found to be 18 or over) and no date. For an under-18: the date, deleted on the 18th birthday |
| Schema | The pending file. Nothing new | A new column, or reuse `dob` with a different meaning | A new nullable column `adultConfirmedAt DateTime?`, plus the pending file for under-18s |
| Is it less data? | No. It is the fullest | **No.** The birth date is that date minus 18 years. It only looks smaller | **Yes for adults**: FEL would hold a year and a yes. Under-18s still need a date so the gate knows when it opens |
| Under-13 line by date | Possible | Not possible | Possible while the date is held |
| Can the check be audited later | Yes | Yes | Only "was confirmed on this day"; the evidence is gone |
| A wrong date can be corrected | Yes, by support | Yes | Not after it is discarded |
| Work | Smallest. The write path and the rule exist | Same as A, with a confusing column | More: a sweep that deletes dates on birthdays, and every reader takes two shapes |

**Recommended: A now, and ask counsel whether C is worth its cost** (section 7). A is already written, is additive,
and can be narrowed to C later by deleting dates for confirmed adults. B is not recommended: it keeps the same
information under another name. `assumption:` the owner's "full date of birth" means storing it; the card did not say.

Whichever is chosen: the date is read only on the server, from the database, never from the session token or a
request body (the rule `lib/stripe/adult-gate.ts` already states); it is never shown back, never put on a public
page, a share link or a coach's view, and never sent to an AI provider (Privacy §1 already promises the last for the
birth year).

---

## 5. Every reader that changes

203 source files (tests excluded) name `dobYear` or `birthYear`. They reach the age through a small number of doors.
To regenerate the list:
`grep -rlE "dobYear|birthYear" --include=*.ts --include=*.tsx app lib components server | grep -v '\.test\.'`

**The move:** one server reader that returns the account's birth as "a date when there is one, else the year", and
one rule that judges it (`lib/age/ageOn.ts`, built). Each door below swaps its year for that value. Behaviour changes
only for an account that has a date on file.

| Door | Files | Today | After |
|---|---|---|---|
| The year reader | `lib/privacy/scanSaveGate.ts` `readDobYear` | `User.dobYear` | A sibling `readBirth` returning the date (`lib/age/userDob.ts` `readUserDob`) or the year |
| Verified adult, strict | `lib/age/ageRules.ts` `isVerifiedAdultStrict`, re-exported as `lib/privacy/verifiedAdult.ts` `verifiedAdult`; named in 89 files | year, `> 18` | `isAdultOn(today, birth)`. Year alone: identical. With a date: exact |
| Purchases | `lib/stripe/adult-gate.ts` (`buyerAgeRefusal`, `adultBuyerGate`), `app/api/stripe/checkout/route.ts`, the book and coach-store checkouts | strict year | date when present |
| Coach store, referrals, uploads, live booking | `lib/coach-store/adult.ts` `isVerifiedAdult` → `canWriteHealthData`; `lib/coach-store/gate.ts`; `lib/coach-store/webhook.ts` `recordReferral`; `lib/marketing/referralAdult.ts` | strict year | date when present |
| Health data | `lib/privacy/healthWriteGate.ts`; `app/api/health/{intake,pain,readiness,guardian}/route.ts`; `lib/health/intake.ts`, `pain.ts`, `painRule.ts` | strict year | date when present. `HealthIntake.birthYear` stays a year |
| Saving movement numbers | `lib/privacy/scanSaveGate.ts`, `scanSaveOptIn.ts`, `scanSaveRecord.ts`, `mirrorScanSaveOptIn.ts`; the Mirror routes | strict year + opt-in | date when present |
| Database filters by age | `lib/profile-v2/gate.ts` `verifiedAdultUserWhere` (`dobYear <= thisYear - 19`); `lib/creator/creative-card-review.ts` `adultDobYearMax` | SQL on the year | Either keep the strict year filter (safe: it leaves out some real adults) or add `OR dob <= today - 18 years`. Needs the regenerated client |
| Teen rules on a coach's roster | `lib/coach/teenGate.ts`, `teenGateServer.ts`; `lib/coach/formReview/gate.ts`; `lib/coach/readiness/gate.ts`; `lib/coach/protocolGate.ts`; `lib/coach/taxonomy.ts` `youthRules`; `lib/workout/plan-revision.ts` `planAudience` | `ageScreenOutcome(year)`: blocked / teen / adult | `ageOn`: under 13, 13 to 17, adult. The under-13 line stays on the year until counsel answers |
| Live sessions | `lib/coach/live/server.ts` (`coachAdult`, `clientVerifiedAdult`, `askerAdult`), `lib/coach/live/gate.ts` | strict year | date when present. Video still needs a verified adult client and both people's agreement |
| Parties and voice | `lib/party/social/ticketServer.ts`; `app/api/party/ticket/route.ts`; `server/netd/src/ticket.ts` reads the signed `adult` flag only | strict year | date when present. **netd needs no change**: it never sees a birth |
| Practice Duels entry, the ladder | `lib/age/arenaAgeBand.ts`; `app/arena/page.tsx`; `components/arena/teen-arena-view.tsx` | strict year | date when present |
| Guardian needed? | `lib/consent/guardianGate.ts` `needsGuardian` (`< 18`); `lib/camp/certification.ts`; `lib/creator/cardProgression-server.ts` `isAdult` (`>= 18`) | at-least-18 by year | date when present. **This group gets stricter for a 17-year-old in their 18th-birthday year**, who is read as an adult today |
| Mirror's youth rules | `lib/mirror/youth.ts`, `screenCorrectives.ts`, `correctives.ts`; `components/mirror/*`; `app/play/mirror/**` | strict year | date when present |
| Body play | `lib/babylon/core/bodySeam.ts`, `lib/move/bodyPlayGrownUp.ts`, `lib/move/useHeldDobYear.ts` | **already reads the date** | unchanged; becomes the shared reader |
| Bar speed, combine, hoops cam, lift, breath | `lib/vbt/gate.ts` (its own `TEEN_MIN_GAP = 14`), `lib/combine/gate.ts`, `lib/hoops-cam/gate.ts`, `lib/lift/lift.ts`, `lib/breath/rampGate.ts` | year, mixed | `ageOn` bands |
| Real-money competition | `lib/competition.ts`, `lib/competition/payoutGate.ts`, `app/api/competition/*` | its own UTC-year line | date when present. Kept off by the owner's decisions; change last |
| AI and cloud features for 13 and over | `lib/nexus-studio/aiAccess.ts`, `cloudSave.ts`, `share.ts`; `lib/coach/aiChatAccess.ts`; `lib/babylon/adventure/save/policy.ts` | year | `ageOn >= 13` only if counsel moves the under-13 line |
| Selling, teaching, coach business | `lib/seller/canSell.ts`, `lib/teach/server.ts`, `lib/coach-business/{profile,profileServer,server,reviews,feeCard}.ts`, `lib/onboarding/coachSetup.ts` | strict year | date when present |
| The account's own data | `lib/account/exportData.ts` (exports `dobYear`), `app/api/account/delete/route.ts`, `lib/data-rights/*` | year | **export and delete must include `dob`** the day it is stored |
| The question itself | `components/age-step.tsx`, `components/auth-form.tsx`, `app/age/page.tsx`, `app/api/signup/route.ts`, `app/api/account/birth-year/route.ts` | asks the date; stores the year, and the date if the column is there | plus the existing-account path of 3.2 |
| The token | `lib/auth` session | carries no age for gates | unchanged. No date ever goes in a token |

**What the browser may hold.** Client components that take `dobYear` as a prop today (the Mirror gates, drills,
`useHeldDobYear`) should be handed the **answer** ("adult", "teen", "ask") computed on the server, not the date.

---

## 6. Tests needed

1. **The rule** (built, section 8): birthdays, 29 February, the turn of the year, time zones; year alone bit for bit.
2. **The reader:** date present, date absent, column absent (`P2021` / probe false), a failed read; each answers
   "unknown" or the year, never throws, never logs the date.
3. **Each door**, three accounts on the same day: born 18 years and 1 day ago (adult), 18 years less 1 day (not),
   year only in the 18th-birthday year (not: the strict reading). The launch-sales matrix
   (`lib/stripe/launch-sales-matrix.test.ts`, `lib/coach-store/launch-sales-matrix.test.ts`) already has an adult, a
   minor and an unknown age: add the two birthday accounts.
4. **Never looser by accident:** for every door, an account with a date is never treated as older than the same
   account judged by the door's old year rule **except** in the one case the owner chose: 18 or over by date in the
   18th-birthday year. One table test over all doors.
5. **The guardian group gets stricter:** a 17-year-old by date in the 18th-birthday year needs a guardian.
6. **The existing-account path:** asks only when the answer could change; month and day only; a different year
   refused; set once; rate-limited; 409 on a second write.
7. **Privacy:** the date never appears in a response body, a log line, the session token, an export other than the
   account's own, or an AI request (extend `tests/try-age-bands-fix-1/routes.test.ts`, which already hunts a forged
   birth field at any depth).
8. **The under-13 lock is unchanged** by a date (until counsel says otherwise).
9. **Export and delete** include `dob`.
10. **The pending-SQL guard:** `lib/db/prismaSchemaSync.test.ts` and `scripts/prisma-artifact-tests.ts` after the
    owner regenerates the client.

---

## 7. Legal questions

Added to `docs/LEGAL-REVIEW-PACK.md` as B9, questions 40 to 46. In short: is collecting a full date from everyone
(including 13 to 17) proportionate, or should adults be reduced to a yes (option C); may a full date move the
under-13 line; what a self-declared date proves for sales and health data; which "today" the server must read;
whether asking existing accounts needs notice or consent; what the policy must say (Privacy §1 lists neither the
year nor the date under "Account data" today); and whether a guardian may be asked for a child's full date.

---

## 8. What was built now (no schema, nothing visible)

- `lib/age/ageOn.ts` (the code sits at the foot of `lib/age/ageRules.ts`, which must stay import-free): `ageOn(on, birth)` and `isAdultOn(on, birth)`. `birth` is a year or a full date. A year alone
  gets the strict reading: the youngest the person can be. Unknown is never an adult. Also `earliestTodayOnEarth`
  (the calendar date at UTC-12), used by nothing: it is there for question 43.
- `lib/age/ageOn.test.ts`: 38 tests. Birthdays, 29 February (including 1900 and 2000), the first and last minute of a
  year, four time zones.
- **The existing check now reads its answer from it.** `lib/age/ageRules.ts` `isVerifiedAdultStrict` calls
  `isAdultOn(now, dobYear)` for a number and refuses everything else, as before. **Risk: MEDIUM, shared age rule.**
  Proof that nothing changed for year-only data: the test holds a frozen copy of the old lines and compares every
  birth year from 1850 to 2110 on every day of four years (382,104 checks), the turn of the year in three zones, and
  24 odd inputs (blank, NaN, fractions, strings, dates, objects). The 600 existing tests under `lib/age`,
  `lib/privacy` and the age route tests pass unchanged.
- No caller was given a date. No gate behaves differently for anyone today.

---

## 8b. Built up to the database step (2026-12-27)

**Owner, 2026-12-26: "Build everything up to the database step."** Everything below ships **off**, behind one switch,
`BIRTH_DATE_ENABLED` (`lib/flags.ts` `isBirthDateEnabled`). `prisma/schema.prisma` and the committed client were not
touched. The owner's steps are `docs/SWITCH-ON-SESSION.md` 1.2b.

**Risk: MEDIUM. This is the shared Profile's age.** Four doors that every lane relies on were edited. With the switch
off they answer exactly as before and read nothing new; a test pins that. Switching it on needs the owner's sign-off.

| Part | File | What it does |
|---|---|---|
| The seam | `lib/age/accountBirth.ts` | `BirthStore` (read the year, read the date, write the date once). `memoryBirthStore` for tests. `prismaBirthStore` for production: the year by the client, the date by `lib/age/userDob.ts`'s raw SQL, which answers "no date" until the column exists |
| The account's birth | same, `accountBirth` | The date when the switch is on **and** its year is the year on file; otherwise the year. No year: unknown |
| Adult or not | same, `isBirthAdult` | Year alone: today's rule, unchanged. Full date: 18 once the birthday has arrived everywhere on Earth (UTC-12) |
| Who is asked | same, `birthdayWouldMatter` | Only an account with a year, no date, and a year that leaves "18 or not" open today |
| Adding a birthday | same, `addBirthday`; `app/api/account/birth-date/route.ts` | Month and day only, in the year on file. Set once. An under-13 year is never opened. The answer is "adult: yes/no", never the date |
| The screen | `app/account/birthday/page.tsx`, `components/account/birthday-form.tsx`, words in `lib/age/birthdayWords.ts` | A 404 while off. Never handed the year or the date |
| The doors | `lib/privacy/scanSaveGate.ts`, `lib/privacy/healthWriteGate.ts` (and through it `lib/coach-store/adult.ts`), `lib/stripe/adult-gate.ts`, `lib/coach/live/server.ts` | After the year has said "not an adult", each asks `adultByBirthday`. Off: false, with no read |

**Why it can only add adults.** A year that proves 18 proves it for every date in that year, so the doors still take
the year's yes first. The date is consulted only for the one birth year that leaves the question open, and only says
yes once the birthday has passed. A test walks every year and three dates in each.

**Doors NOT moved, and why.** Switching on today would make the product disagree with itself for a person who is 18
by date: the four doors above would say adult, and these would still say teen. That is the safe side (they stay more
restricted), but it will look broken. Move these before the switch goes on, or accept it knowingly:

- **The teen rules on a coach's roster, bar speed, combine, hoops cam, Mirror's youth rules, Practice Duels' band**
  (`ageScreenOutcome` and the gap helpers in `lib/age/ageRules.ts`). They sort by year into blocked / teen / adult.
- **Pages that are handed `dobYear` as a prop** and judge it in the browser. They need the answer from the server.
- **Parties and voice** (`lib/party/social/ticketServer.ts`): the signed `adult` flag is still by year.
- **The at-least-18 group** (guardian needed, camp, creator card): moving these makes some 17-year-olds stricter
  (§5). Left for the owner to see first.
- **Database filters** (`verifiedAdultUserWhere`, `adultDobYearMax`): need the regenerated client.
- **Selling, teaching, coach business, referrals** that call `verifiedAdult` directly rather than a door above.
- **Real-money competition** (`lib/competition/payoutGate.ts`): its own line, feature off, last.

**Existing accounts are "asked once" only in part.** The rule (who to ask) and the screen exist. **Nothing links to
the screen**: no prompt was put on the Profile or anywhere else, because that is a shared surface. Until one is, the
page is reachable only by its address, `/account/birthday`. Where the prompt goes, and that it shows once, is a
one-line mount for the owner to place.

**Not built:** a rate limit on the route (the write is set-once and answers only yes/no, so there is nothing to
guess; say if you want one anyway); a support path to correct a wrong birthday.

**Flag: a privacy gate now imports from the age lane.** `lib/privacy/scanSaveGate.ts`'s header says it imports nothing
from `lib/coach`. It still does not directly (its test passes), but `lib/age/userDob.ts`, which it now reaches, uses
`lib/coach/pendingSchema.ts` for its probe, as it has since 2026-10-19.

---

## 9. Order of work

| # | Step | Who | Reversible? |
|---|---|---|---|
| 0 | Sign off this plan, and choose A or C | **Owner** | — |
| 1 | Counsel answers questions 40 to 46 | **Owner** | — |
| 2 | Privacy text for the date of birth (a draft sentence is in `docs/DRAFT-privacy-corrections.md` item 7) | **Owner approves** | Policy text |
| 3 | Apply `prisma/pending/2026-10-19-user-dob.sql`, add the schema line, regenerate and commit the client, deploy | **Owner** | Rollback loses stored dates only |
| 4 | `readBirth` beside `readDobYear`; export and delete include `dob` | Agent, lane PR | Yes |
| 5 | Move the strict doors (purchases, coach store, health, movement numbers, live, parties, Practice Duels) to `isAdultOn(today, birth)`, one door per commit, each with test 3 | Agent | Yes |
| 6 | Move the at-least-18 group (guardian, camp, creator card). **Flag: stricter for some 17-year-olds** | Agent, after the owner sees the flag | Yes |
| 7 | The existing-account question (3.2) with words the owner approves | Agent builds, **owner approves words** | Yes |
| 8 | The band doors (teen rules, bar speed, combine, AI 13+) and the database filters | Agent | Yes |
| 9 | The under-13 line, only if counsel says a date may move it | **Owner** | — |
| 10 | Real-money competition's own line | Last; the feature is off | Yes |

Steps 4 to 8 change nothing for anyone until step 3 has stored a date, so they can be built and merged first.

## Not verified

- Whether production already has the `dob` column, and so whether dates given since 2026-10-19 were kept.
- How many accounts have a year gap of exactly 18 (the people step 7 would ask). It is one count on production.
- Each of the 203 files was not read line by line. The table groups them by the helper they call; a file with its
  own arithmetic is what test 4 in section 6 is for.
- (2026-12-27) The date path has never run against a database with the `dob` column. The stores are tested against
  stand-ins; `lib/age/userDob.ts`'s SQL is the 2026-10-19 code, unchanged.
- (2026-12-27) `/account/birthday` was not opened in a browser. The switch is off, so it is a 404.
- (2026-12-27) The live-session door with the switch on was tested only through `adultByBirthday`, not through a
  whole room.
