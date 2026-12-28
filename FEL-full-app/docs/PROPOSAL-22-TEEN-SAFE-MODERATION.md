# Proposal 22: teen-safe moderation (chat limits, reporting)

Pass 22 of `docs/PASS-LEDGER.md` (audit Phase 14). Written 2026-12-23. **A proposal only: no code, route, gate, policy
text or server was touched.** Nothing was run against a live server. Every claim about the code cites the file it was
read from. **This document states no legal conclusion.** Where the law may apply it says so and asks for a lawyer.

## Summary

The owner's rules are already strict: minors get no voice and no free text, parties are friends-only, nothing said is
recorded, and reports are kept 12 months (`docs/OWNER-DECISIONS.md` 2026-10-09, 2026-10-13). The owner also already
chose the moderation set: community guidelines, a report flow, an admin queue with warn, mute and ban, a teen-safe
defaults audit, a word filter and appeals (2026-10-20). Two things stand between those decisions and a safe social
layer. First, the code is looser than the rules in eleven places (`docs/DESIGN-CREWS-SOCIAL.md` §7); the two worst let
an adult's free text reach a teen. Second, **nobody reads a report today**: the row is written and nothing shows it to
anyone. This proposal gives the full map of how one person can reach another, a fix order, and the decisions only the
owner can make: who reads reports and how fast, what happens automatically, what a guardian sees, and how a serious
report is escalated. Where the docs are silent, the stricter option is the recommendation.

## The decisions (pick one each; the first option is the recommendation)

**M1. Fix the two highest findings now, before anything social is switched on?**
- a. **Yes: both, as code fixes that make the code match the rules already written (Recommended).** No policy text changes.
- b. Fix the party text one now; hold the coach one for the coach lane.
- c. Wait for the whole pass.

**M2. The rule for every way of reaching a minor, from now on.**
- a. **"Nothing a minor receives from another person was typed, spoken or uploaded by that person." One exception: the coach thread, only after guardian consent (Recommended).**
- b. The same, with no exception: the coach thread is closed to 13 to 17 as well.
- c. Rule by feature, as today.

**M3. Names other people see (party names, group first names, team names).**
- a. **Minors and guests pick from preset words; adults may type, screened by the one shared word screen; an unscreened name is never shown to a minor (Recommended).**
- b. Everyone types, screened.
- c. Everyone picks presets.

**M4. Adults and minors in the same party or hub.**
- a. **Allowed only by a signed-in host's let-in, with every channel to the minor preset-only, no guests in a party that holds a minor, and a limit on code guesses (Recommended).** Age cannot be proven (it is a typed birth year), so the protection is what can be said, not who is in the room.
- b. A party that holds a minor admits only accounts that are not verified adults. Looks stricter; an adult can enter as a guest, so it is not enforceable without (a)'s guest rule.
- c. As today.

**M5. Who reads reports?**
- a. **The owner, in a private admin queue, with one named backup (Recommended).**
- b. The owner alone.
- c. An outside moderation service (a paid vendor that would see reports about minors: a new data use).

**M6. What happens automatically when a report is filed, before anyone reads it?**
- a. **The two people stop being shown to each other at once; a second report from a different person in 30 days removes the reported account from parties, squads and coach threads until a person reviews it (Recommended).**
- b. The block only.
- c. Nothing automatic.

**M7. How fast a person looks at a report (targets, not promises to players).**
- a. **Within 24 hours for "Sexual talk" or "Threats or danger", or any report where either side is a minor; within 72 hours for the rest (Recommended).**
- b. 24 hours for everything.
- c. A weekly review.

**M8. What is kept about a report.**
- a. **As today: who, whom, where, a fixed reason, when; no words; 12 months. Add what was done about it and by whom (Recommended).**
- b. Also let the reporter attach the lines on their own screen. This stores chat for the first time: a new data use and a policy change.

**M9. What a parent or guardian can see and do.**
- a. **A guardian who has given consent gets a notice when their teen is reported, reports someone, or is muted or banned, with what was done but never the other person's identity; and can switch their teen's social features off (Recommended).**
- b. Notice only for a mute or a ban.
- c. Nothing new (the guardian's training report stays as it is).

**M10. Serious reports (a threat of harm, sexual contact with a minor, self-harm).**
- a. **Write a short escalation procedure with a lawyer before any social switch is turned on for minors; until then those switches stay off (Recommended).**
- b. Write it ourselves now, lawyer later.
- c. Handle case by case.

**M11. The report button outside parties.**
- a. **Add the same report flow to every place a person can reach another: coach thread, squads and teams, the code challenge, share links (Recommended).**
- b. Parties and the coach thread only.

**M12. The public and code-based leaks (findings 7 and 8).**
- a. **The code challenge shows "A friend" unless both are verified adults who agreed to show a name, and never sends a user id; `POST /api/share` is limited to verified adults and screened (Recommended).**
- b. Switch both off for minors only.

**M13. Appeals.**
- a. **One appeal per action, read by the owner, answered within 7 days; a ban on a minor's account also notifies the guardian on file (Recommended).**
- b. No appeals for mutes; appeals for bans only.

---

## 1. The rules that exist (not re-asked)

| Rule | Source |
|---|---|
| Teens (under 18 **or unknown age**): friends-only (invited) parties, no voice, no free text, preset quick-chat and emotes only, enforced by the server | owner 2026-10-09 |
| Adults: voice and text. Everyone can mute, block, report. The host can kick. Never recorded | owner 2026-10-09 |
| Party reports and creator inquiries: kept 12 months, deleted automatically; a daily cleanup | owner 2026-10-13 |
| Safety: "community guidelines for approval + report flow + admin queue warn/mute/ban; teen-safe defaults audit; word filter; appeals" | owner 2026-10-20 (QUALITY, PLATFORM) |
| Studio share links: "auto text screen + reports + takedown"; public listing needs owner approval; teens build but private | owner 2026-10-20 (NEXUS remaining) |
| Teens save training data only, with guardian consent; Mirror scans and health data are adults-only | owner 2026-10-20 |
| Scouting: minors never searchable by default. No Creator Card of an under-18 account appears in the world | owner 2026-10-20; CARD-SAFE-1 |
| No marketing pushes to teens. No ads ever. No ad pixels | owner 2026-10-20 |
| Under-13 classes: only after a lawyer's review | owner 2026-10-20 |
| Your party only walks your city: no strangers, no public room | owner 2026-11-17, 2026-12-08 |
| Pickup games refuse anyone who is not a verified adult; the switch ships off | 2026-12-08 hoops-online entry |
| Policy text is the owner's. Disclosure-only privacy text may land after 48 hours in the Owner Inbox | standing rules, 2026-10-20 |

## 2. What the code enforces today

| What | Enforced where |
|---|---|
| Unknown age is treated as a minor | `lib/age/ageRules.ts` `isVerifiedAdultStrict`; `lib/groups/rules.ts` `ageBand`; `lib/age/arenaAgeBand.ts` |
| Adult rights come only from a signed ticket built from the database birth year; no ticket means teen rules | `app/api/party/ticket/route.ts`; `server/netd/src/ticket.ts`; `server/netd/src/partyServer.ts` `hello` |
| A teen's typed chat is refused; an adult's typed chat is sent to adults only | `server/netd/src/party.ts` `p_chat` |
| Voice only between two admitted adults who both turned it on and have not blocked each other | `party.ts` `p_voice`, `p_sig` |
| Presets and emotes from closed lists (12 lines, 8 emotes) | `server/netd/src/partyRules.ts` `QUICK_CHAT`, `EMOTES` |
| A non-adult always knocks; a party holding a non-adult is invite-only | `party.ts` `connect`, `inviteOnly` |
| Adults' typed chat is masked against a word list, 200 characters at most | `partyRules.ts` `cleanChatText`, `maskProfanity` |
| Rate limits per member per kind | `partyRules.ts` `RATE` |
| Block: the server stops relaying between the two, and ends their voice | `party.ts` `p_block`, `audience` |
| Kick: host only; that account cannot rejoin that party | `party.ts` `p_kick`, `banned` |
| Report: six fixed reasons, no typed text; the server seals who and whom so the reporter cannot read or forge it | `partyRules.ts` `REPORT_REASONS`; `ticket.ts` `sealSlip`; `app/api/party/report/route.ts` |
| Reports kept 365 days, purged on save and by the daily job | `lib/party/social/reports.ts`; `lib/retention/retentionJob.ts` |
| A teen's look colours are never relayed | `server/netd/src/together.ts`, `togetherRules.ts` `cleanPlace` |
| Squads: no free text for anyone; names from preset words; every teen is refused today (consent not live) | `lib/groups/**`; `lib/groups/gates.ts` `SQUADS_CONSENT_SINCE` (null); `lib/groups/copy.ts` `TEEN_SAFE_LINE` |
| Studio share text is screened and refused, not rewritten | `lib/nexus-studio/shareScreen.ts` |
| A guardian's training report for a teen with accepted consent | `app/api/coach/guardian-report/route.ts` |

**What does not exist:**

- **A reader for reports.** `app/admin/review/page.tsx` is the Creative Card review queue; nothing reads `PartyReport`
  (`lib/party/social/reports.ts`: "There was no moderation path for people in this repo"; §7 finding 10).
- **The report table in production**, unless its pending SQL was applied (`prisma/pending/2026-10-13-party-report.sql`).
  Until then a report answers `stored: false` and nothing is written (`app/api/party/report/route.ts`).
- **A report route for anything but a party.** The only other "report" route is the guardian's progress report.
- **The shared word screen.** `lib/nexus-studio/shareScreen.ts` says the safety lane's `lib/safety/textScreen.ts` had
  not merged; no `lib/safety` folder is in this tree. The party word list is the only list, and it is known to over-mask
  ("as", "night", "Nigel") and to miss spaced-out letters (`partyRules.ts`, `shareScreen.ts`).
- **Warn, mute or ban for a person**, an appeal path, or community guidelines text. Decided on 2026-10-20; not found
  built.
- **A friends list.** "Friend" means whoever holds your party code (`docs/DESIGN-CREWS-SOCIAL.md` §1).
- **Any age check beyond a typed birth year** (same section).

## 3. The contact map

Every way one person's words, name or image can reach another person, as read from the code. "Minor" is 13 to 17 or
unknown age. Under 13 has no account. **Gap** marks where the code is looser than the rule.

### Words

| Channel | What travels | Reaches a minor? | Where |
|---|---|---|---|
| Party typed chat | 200 characters, masked | No | `party.ts` `p_chat` |
| Party voice | live audio, peer to peer | No | `party.ts` `p_sig` |
| Party quick chat, emotes | a preset id | Yes, by design | `partyRules.ts` |
| **Party activity line** | **40 characters, free at the protocol level** | **Yes. Gap (finding 2)** | `party.ts` lines 318 to 322 |
| **Host's bracket frame** | **the host's JSON, up to 6,000 characters, team names drawn on screen** | **Yes. Gap (finding 3)** | `party.ts` lines 449 to 456 |
| **Match rooms** | **any JSON, no ticket; the remote HUD text is drawn** | **Yes. Gap (finding 6)** | `server/netd/src/index.ts` line 83; `lib/net/play.ts` |
| City presence | place, facing, one of five acts | Yes, numbers only | `togetherRules.ts` |
| Squad and team feed | preset reactions and nudges | Yes when teens can join (not live) | `lib/groups/**` |
| **Coach thread** | **2,000-character messages both ways; a 500-character goal** | **Yes, and before guardian consent. Gap (finding 1)** | `app/api/v1/camp/plans/route.ts`; `app/api/coach/messages/route.ts` |
| **`POST /api/share`** | **the account's text on a public link** | **Public. Gap (finding 8)** | `app/api/share/route.ts` |
| Studio share links | venue name and banner text, screened; verified adults make them | Signed-in players open them | `lib/nexus-studio/shareScreen.ts` |
| AI coach chat | person to model | Adults with consent only | `app/api/coach/chat` |
| Creator inquiry form | to staff only | n/a | `lib/creator/**` |

### Names

| Where a name shows | Whose, and how it is made | Reaches a minor? | Gap |
|---|---|---|---|
| Party member list, chat lines, the knock list | A party name: the account's cleaned name or a guest's typed one, 12 characters, letters, digits, space, hyphen | Yes | **Not screened (finding 4).** A teen host deciding a knock sees only this |
| Squad and team members | The first word of the account name typed at sign-up | When teens can join | **Not screened (finding 11)** |
| Team name | Typed by a certified coach, 2 to 32 characters | When teens can join | **No word screen (finding 11)** |
| Squad name | Two preset words | Yes | none |
| Challenge links | A verified adult's first name with consent; everyone else "A friend" | Yes | none |
| **Async code challenge** | **Each side's account name and user id** | **Yes, no age gate. Gap (finding 7)** | the user id is what finding 1 needs |
| Arena list | Open adult duels' creator names are sent to a teen's browser, not drawn | Sent, not shown | finding 11 |
| Ladders | "Player" | Yes | none |
| Coach's name on a program | The coach's account name | Yes, through finding 1 | finding 1 |

### Images and looks

| What | Reaches a minor? | Where |
|---|---|---|
| A look's five colours in the city | Adults' colours only; a teen's never leave the device | `togetherRules.ts` |
| Crew emblem and colour | Preset lists, kept on the device | `lib/crews/**` |
| Creator Cards and highlights | Published cards of verified adults only (CARD-SAFE-1) | `docs/OWNER-DECISIONS.md` |
| Coach video review, live coach calls | Adults' store; **not audited for this proposal** | `components/coach-store/**` |
| Uploaded pictures between players | None found in the social code read by pass 20. **Not searched app-wide for this proposal** | `docs/DESIGN-CREWS-SOCIAL.md` §1 |

### Who can start contact with a minor who did not ask for it

| Path | Today |
|---|---|
| Guess or obtain a party code and knock | Possible; no limit on guesses; the teen host sees an unscreened name (findings 4, 5) |
| Open a coach thread with any user id | Possible for a certified facilitator with a paid plan (finding 1) |
| Send a code challenge | Needs the code passed outside the app; then both see names and ids (finding 7) |
| A blocked under-13 browser joining a party as a guest | Possible (finding 9) |
| Search, a public list, a profile page | Not possible: none exists for minors |

## 4. The findings as a fix list, in order

Order: an adult's free text reaching a minor first; then free text among party members; then ways to start contact;
then names; then the leaks; then the missing reader. `docs/DESIGN-CREWS-SOCIAL.md` §8.10 proposed 1, 2, 3, 5, 8, 7;
this list adds 6 and 4 early because the hub (pass 19) rides the same socket.

| Order | §7 | The gap | The fix (code; no policy text) | Where | Size |
|---|---|---|---|---|---|
| **1** | **1** | **A coach thread can be opened with any account, with no roster, age or consent check; messages flow before guardian consent** | Draft a plan only for someone on the coach's live roster (as `app/api/coach/programs/route.ts` lines 41 to 47 does); refuse a minor without accepted consent at **draft**, not only at `activate`; `app/api/coach/messages/route.ts` re-checks consent on every read and write when the client is a minor; existing threads that fail the check go read-hidden until consent | `app/api/v1/camp/plans/route.ts` lines 69 to 88; `app/api/v1/camp/templates/route.ts` lines 68 to 78; `app/api/coach/messages/route.ts` | small; needs a look at existing rows (owner: a read-only count in production) |
| **2** | **2** | **The party activity line is free text to everyone, teens included, blocks ignored** | The page sends a mode id from the closed list; netd builds the line; blocked members do not get it | `server/netd/src/party.ts` lines 318 to 322, 123 to 126 | small; additive; needs the owner's netd redeploy |
| 3 | 3 | The host's bracket carries typed team names to every member | Team names from preset words or member party names only; netd checks the frame's shape and drops unknown fields | `party.ts` lines 449 to 456; `components/hoops/last-form-bracket.tsx` | small |
| 4 | 6 | Match rooms relay any JSON with no ticket | A room id handed out by the party (they already are: `pt-…`, `mg-…`) must come with a seat the party issued; cap the frame size; the receiving game draws no remote text | `server/netd/src/index.ts` line 83; `lib/net/play.ts` lines 338 to 352 | medium; old pages must keep working |
| 5 | 5 | No limit on code guesses; the knock is the only separation | A limit on failed joins per connection and per network address; D6a of Proposal 19 (no guests where a minor is) | `server/netd/src/partyServer.ts` `hello` | small |
| 6 | 4, 11 | Party names, group first names and team names are not screened | M3: presets for minors and guests; the shared screen for adults | `partyRules.ts` `cleanPartyName`; `lib/groups/rules.ts` `checkGroupName` | medium; depends on the shared word screen existing |
| 7 | 9 | The under-13 block does not cover `/party` | Cover `/party` and `/play/city` | the under-13 block's path list (not located for this proposal; its tests are `lib/privacy/age-block-cookie.test.ts`) | small |
| 8 | 7 | The code challenge shows account names and user ids, with no age gate | M12 | `app/api/v1/mp/create`, `join`, `list` | small |
| 9 | 8 | `POST /api/share` publishes any account's text publicly | M12 | `app/api/share/route.ts` lines 28 to 66 | small |
| 10 | 10 | Reports have no reader | §7 below | new admin page and routes | medium |
| 11 | 11 | Arena list sends adult names to teens' browsers; kicks and blocks do not follow a guest | Do not send what is not drawn; guests cannot rejoin a party they were kicked from in the same session; D6a removes most of it | `app/api/arena/list/route.ts`; `party.ts` `connect` | small |

Findings 1 and 2 were read by pass 20's builder and re-read for this proposal: the plan route does take any `menteeId`
that exists and checks consent only under `activate`; the messages route checks only coach-or-client; `p_status` stores
the cleaned string with no rights check and `stateFor` sends it to every member. Findings 3, 5 and 6 were also re-read
and match. Findings 7, 8, 9 and 11 are reported as pass 20's second reader found them; they were not re-read here.

**Each fix needs a test that fails without it** (a hand-made frame or request that used to get through). Pass 20
added no test that pins a gap in place, so nothing needs removing.

## 5. Preset-only communication for minors

The rule proposed in M2, stated so it can be tested:

1. A minor's client never shows a string that another person typed. Names shown to a minor are presets, or an adult's
   typed name that passed the screen (M3).
2. A minor never sends a string. Every message a minor's page sends to another person is an id from a closed list or a
   number that is clamped.
3. The server enforces both. A check in the page is a convenience, never the rule.
4. Every new message kind is listed in one registry with "carries typed text: yes or no" and "may reach a minor: yes
   or no", and a test fails when a kind that carries text may reach a minor. Findings 2, 3 and 6 were all a new field
   added beside the rule; the registry is what stops the fourth.
5. The preset lists themselves (`QUICK_CHAT`, `EMOTES`, squad words, crew emblems) are content the owner approves; a
   change to them goes to the Owner Inbox.

The one exception is the coach thread, after an accepted guardian consent, between a certified coach and a teen on
their roster (owner 2026-10-20: "progress reports incl. guardian for teens"). M2b closes it entirely. If it stays open,
proposed limits for a minor's thread: the shared word screen on both sides, no links, no contact details (phone,
handle, email patterns), and the guardian can read it (M9).

## 6. Names and word screening

- **One screen, used everywhere.** Today there are two partial ones: the party list (`partyRules.ts`) and the share
  adapter over it (`shareScreen.ts`), which already lists the party list's wrong catches. The planned
  `lib/safety/textScreen.ts` is the single place; it is not in this tree. Until it is, no new typed field should ship.
- **Refuse, never rewrite** for names (as `shareScreen.ts` does): a masked name is still a name someone chose.
- **Contact patterns** (phone numbers, handles, "add me on") are refused in any text a minor could read. The party
  list does not look for them today.
- **A screen is not a guarantee.** A word list misses new slang and spaced letters (`partyRules.ts` says so). That is
  why minors get presets and not a filter.
- **The lists are in the repo** (no dependency, no outside service): keep it that way, so no text about a minor is
  sent to a vendor.

## 7. Block, kick, report, and who reads reports

### Today

- **Block:** on the device and on netd for the life of the party; a remembered block is re-sent when that person is
  in a party again (`lib/party/social/client.ts`). It follows an account's handle, not a guest.
- **Kick:** host only, for that party.
- **Report:** from the party panel, a fixed reason. The row: reporter id, reported id, reported name, party code,
  reason, time (`prisma/schema.prisma` `PartyReport`). No words. A guest's id is null.
- **Reader:** none.

### Proposed flow

1. **Report** (M11: from every place in the contact map). Fixed reasons, no typed text from a minor. The page says
   what happens next in one plain line.
2. **At once, automatically** (M6): the two stop being shown to each other, everywhere, not only in that party.
3. **The queue** (M5): a private admin page listing open reports, newest and most serious first: reason, where, when,
   the two accounts' age bands (minor or adult, never a birth year), how many reports each has had in 12 months.
   Roles re-checked against the database on every action, as the card review routes do (`app/admin/review/page.tsx`).
4. **Actions** (decided 2026-10-20): no action, warn, mute (social features off for a period), ban. Each writes who
   did it, when and why (a fixed reason plus a short staff note).
5. **Tell people:** the reported person is told what was done and how to appeal (M13). The reporter is told only that
   it was looked at.
6. **Automatic hold** (M6): a second report from a different person within 30 days turns the reported account's social
   features off until a person has looked. `assumption:` the count and the window are proposals.
7. **Abuse of reporting:** rate-limited already (`party.ts`, `control`); a person who files many reports that are all
   closed "no action" is flagged in the queue, not punished automatically.

### Response time targets (proposals, M7)

| Kind | Looked at within |
|---|---|
| "Sexual talk" or "Threats or danger"; or either side is a minor | 24 hours |
| Everything else | 72 hours |
| Appeals | 7 days |

These are internal targets. They should not be promised in player-facing text without the owner's approval, and a
single reader cannot meet 24 hours every day of the year: M5's named backup, and M6's automatic hold, are what cover
the gap. Whether any law sets a time limit for a kind of report is a question for the lawyer (§10).

## 8. Record keeping

| Record | Kept | Source or proposal |
|---|---|---|
| Party messages, voice, places in the city | Never stored | owner 2026-10-09; `partyServer.ts` |
| A report (who, whom, where, reason, when) | 12 months, then deleted | owner 2026-10-13; `lib/party/social/reports.ts` |
| What was done about a report (action, by whom, when, note) | **Proposed:** with the report, same 12 months; a ban's record for as long as the ban stands | new; needs a table (asked first, owner 2026-12-08) and a privacy sentence (owner) |
| An escalated serious report | **Not proposed here.** How long, and whether it may be deleted on the usual schedule, is a legal question (§10) | lawyer |
| Coach thread messages | Stored today (`ProgramMessage`) | existing; in the account export and delete paths per `docs/DATA-RIGHTS.md` (not re-checked here) |

Because nothing said in a party is stored, a report has no evidence beyond the reason and the pattern of reports. That
is the price of "never recorded", and this proposal keeps it (M8a). It is another reason minors get presets only:
there is then nothing harmful a stored transcript would have shown.

## 9. What a parent or guardian sees

**Today:** a guardian exists in the product only through `GuardianConsent` (name, email, the teen's birth year, accept
and revoke; `prisma/schema.prisma`) and the training progress report emailed as a signed link
(`app/api/coach/guardian-report/route.ts`). A teen with no coach has no guardian on file. Nothing social is shown to a
guardian.

**Proposed (M9a):**

- A notice to the guardian on file when their teen is reported, files a report, or is muted or banned: what happened
  in plain words and what was done. Never the other person's name or account.
- A guardian switch: "social features off" for their teen (parties, hub, squads, coach thread).
- If the coach thread stays open to teens (M2a): the guardian can read it by the same kind of signed link.
- A teen with no guardian on file: the stricter default is that social features needing consent stay off, as squads do
  today (`SQUADS_CONSENT_SINCE` is null). Parties do not need consent today (owner 2026-10-09 allowed teen parties
  without naming consent). **Whether parties and the hub should need guardian consent for 13 to 17 is silent in the
  docs; the stricter option is yes. This is listed as open question O1 below, not decided here.**

Each of these is a new use of the guardian's email and of report data: privacy text and the owner's approval first.

## 10. Escalation for serious reports

**Reporting duties to authorities, what must be preserved, time limits, and what may be told to a parent or to the
reported person vary by country and by state. This document does not say what the law requires. A lawyer must review
this section before any social feature is switched on for minors (M10a).** The owner already holds under-13 classes
for a lawyer's review (2026-10-20); this belongs in the same review.

What the lawyer should be asked (questions, not answers):

1. For a report that suggests sexual contact with, or exploitation of, a minor: what must be reported, to whom, how
   fast, and what must be kept and for how long?
2. For a credible threat of harm to a person, or signs of self-harm: what may or must be done, and whom may we contact?
3. Does "never recorded" (no stored chat) create any problem for those duties?
4. What age checks, consents and parental rights apply to 13 to 17 year olds where players live, and to anyone under
   13 who gets past the gate (finding 9)?
5. What must the terms, the privacy policy and the community guidelines say about all of this?

What can be prepared now without legal conclusions:

- **One internal page** naming who is called first (the owner), the backup, and the steps: secure the report row so
  the retention job does not delete it while it is open, turn the reported account's social features off, write down
  what was seen and when, call the lawyer.
- **A "this is urgent" reason** routes the report to the top of the queue and sends the owner an alert at once.
- **In the product, for the person reporting a threat or danger:** a plain line that the app is not an emergency
  service and to contact local emergency services if someone is in danger. The exact words are policy text (owner).

## 11. Policy text (owner only) versus code

| Owner only: text, new data use, accounts | Code an agent may build behind a switch and flag |
|---|---|
| Community guidelines (decided 2026-10-20: "for approval") | The eleven fixes in §4: each makes the code match a rule already written |
| Any sentence in `lib/policies.ts` (terms, privacy), except disclosure-only text under the 48-hour rule | The message registry and its test (§5) |
| Notices to guardians (a new use of their email and of report data) | The admin queue, its routes and role checks |
| Keeping what was done about a report; any new table | The automatic block on report; the automatic hold (thresholds flagged as new numbers) |
| The preset word lists, emote list, emblem list | The shared word screen, with its fixtures |
| Who the readers are; the response targets; the escalation page | Rate limits on joins and reports |
| Anything in §10 | The report button in more places |
| Turning any social switch on for minors; applying pending SQL; the netd redeploy | |
| Guardian consent for squads going live (`SQUADS_CONSENT_SINCE`, card C08) | |

A caution on fix 1: it changes what an existing coach can do, and may hide
threads that exist. It is reversible code, but the owner should see the count of affected threads before it ships.

## 12. Open questions the docs do not answer

Listed so they are not guessed. Each has the stricter option first.

- **O1. Should parties and the hub need guardian consent for 13 to 17?** Stricter: yes. Today: no consent is asked
  (owner 2026-10-09 allowed teen parties with presets only).
- **O2. Should a minor be able to host a party?** Stricter: yes, but only signed in, and the knock list shows preset
  names only. Today: anyone hosts, and the host sees an unscreened name.
- **O3. Should the Mirror camera stay open to under-18s?** Out of this pass's scope; `docs/PASS-LEDGER.md` pass 6 lists
  it as the owner's call (`MIRROR_CAMERA_ADULTS_ONLY`, unset).
- **O4. Crews against crews, and crews in tournaments, for groups that hold a minor.** `docs/DESIGN-CREWS-SOCIAL.md`
  §8.4 and §8.5 propose "never" and "adults-only until this policy exists".
- **O5. Is a stronger age check than a typed birth year wanted for adult-only features (voice, typed chat, pickup
  games)?** Any such check is a vendor, a cost and a new data use.

## 13. Proof plan

| What | Proof |
|---|---|
| Each fix in §4 | A test that sends the hand-made frame or request and is refused; a control showing the test fails on the old code |
| The registry (§5) | The test fails when a text-carrying kind is marked as reaching a minor |
| The teen view | One scripted party with an adult and a teen on a local netd: every frame the teen's socket receives is checked for any string outside the closed lists |
| The queue | Local throwaway database only (never production): a report appears, an action writes its record, the reported account's social features turn off, the appeal reopens it |
| Retention | The existing purge tests, extended to the action record; an open escalated report is not purged |
| The word screen | Must-pass and must-fail fixtures, including the known wrong catches listed in `shareScreen.ts` |
| Real devices | Two phones, one a teen account: the owner's check after the netd redeploy |

Nothing in this plan can prove that a determined adult cannot reach a minor. It proves that the app's own channels do
not carry typed words to one, and that a report now reaches a person.
