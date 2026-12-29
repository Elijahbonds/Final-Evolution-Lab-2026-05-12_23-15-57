# Safety fix: the coach thread before consent, and the party activity line

Owner decision 2026-12-28 ("Fix both child-safety gaps now", `docs/OWNER-DECISIONS.md`, "Eight answers on the quality waves",
answer 1). The two gaps are findings 1 and 2 of the social design audit of 2026-12-23 (section 7, "Findings for the owner").
Both were re-read in the code before anything was changed, and each was measured: the new tests were run against the old
files (32 of them failed) and against the fixed files (all pass).

Nothing here was tried against a running server or a real database. No data is deleted or changed, there is no schema change,
no new dependency and no new setting. Every change tightens a check; none loosens one.

---

## 1. The coach thread

### What was true

| Claim in the audit | Found |
|---|---|
| `POST /api/v1/camp/plans` takes any user id as `menteeId` and writes a `CoachingProgram` with that account as the client | **True.** It checked only that the account exists. |
| `POST /api/v1/camp/templates` (`action: 'import'`) does the same | **True.** It did not even check that the account exists. |
| `POST /api/coach/programs` checks the roster | **True** (`lib/coach/rosterLookup.ts`, owner-approved 2026-10-06). |
| Guardian consent is read only on a camp plan's `activate` | **True** for this path. |
| `GET` and `POST /api/coach/messages` ask only "coach or client of this program" | **True.** A 15-year-old with no consent, and the adult on the other side, both read and wrote. |
| `GET /api/coach/programs` sends the client the goal text and the coach's name | **True.** The program's name is the first 80 characters of the goal text; the plan's `goalText` and `coachName` are in the row. |
| "Whether the client screens show the thread to a teen was not checked" | Still not checked. The fix is on the server, so it does not depend on the screens. |

Two more places read the same thread and were closed with it: `POST /api/coach/messages/read`, and the coach's reply shown on
top of the athlete's Today (`lib/coach/coachReply.ts`, which reads the coach's newest thread message).

### Which rule the owner's record gives

The record has no line that says "no free text between a coach and a teen". The 2026-10-09 line is about parties: "Teens
(under 18 or unknown age): friends-only (invited) parties, NO voice, NO free text". For coaching the record says (ATHLETES,
2026-10-20) "teens save TRAINING data with guardian consent", and on 2026-12-28 "a coach thread must not open before guardian
consent". So this fix is **consent-gated**: the thread stays possible for a teen, after a guardian's accepted consent. Whether
it should be closed to 13 to 17 altogether is still the owner's open question (section 4).

### What each gate now requires

1. **Drafting a camp plan, or importing a template for a mentee.** The mentee must be on the facilitator's live roster: a
   `CoachClient` row for this coach that has not ended. That row is written when the athlete accepts the coach's invite, which
   is where the age and guardian gate for coaching already runs. Anyone else gets `404 client_not_on_roster`, the same answer
   whether or not an account exists behind the id. Nothing is written. Same helper as `POST /api/coach/programs`.
2. **Reading the thread, writing to it, marking it read.** If the program's client is 18 or over by the birth year on file,
   nothing changes. If the client is under 18, or has no birth year on file, there must be an accepted guardian consent that has
   not been withdrawn. Without it **both** sides get `403 guardian_consent_required`: the coach cannot write into the thread or
   read it either. If the age or the consent cannot be read, the thread stays closed.
3. **The coach's reply on Today.** Same question; without consent there is no reply line.
4. **`GET /api/coach/programs`.** A client under 18 (or of unknown age) with no accepted consent is not sent the programs they
   are the client of at all. The coach still lists every program they wrote.

The consent and the age line are exactly the ones a camp plan's `activate` uses: `needsGuardianConsent`
(`lib/camp/certification.ts`) and a `GuardianConsent` row with `acceptedAt` set and `revokedAt` null. The helper is
`lib/coach/threadConsent.ts`.

### Existing rows

Nothing is deleted or migrated. The check runs on every read and write, so a thread that exists today with a client under 18 and
no accepted consent simply stops being served, to both sides, and comes back unchanged the moment a consent is accepted. A
withdrawn consent closes it again. A program written before this fix for someone who is not on the roster stays in the table;
its thread follows rule 2.

### Flagged

- **A camp plan for a 13 to 17 mentee cannot be drafted today.** The roster is joined through the invite, and the invite's teen
  gate is closed for every teen until the coach-training consent wording goes live (`lib/coach/coachConsent.ts`,
  `COACH_TRAINING_CONSENT_SINCE` is null). Before this fix the camp path walked around that gate; now it does not. A teen who
  was already on a roster before that gate existed is still on it. This is what "the same roster relationship" means, and it is
  reversible, but it does pause the camp plan flow for new teens. `scripts/camp-walk.mts` (a hand-run walk, not in CI) drafts
  for a mentee who is not on the roster and will now stop at its first step.
- **The lookup that fills the camp form is wider than the gate.** `GET /api/v1/camp/mentees` also finds someone the facilitator
  "already has a camp plan with". Such a mentee is found by email and then refused at draft if they are not on the live roster.
- **The refusal word changed** on the camp draft: `mentee_not_found` is gone, `client_not_on_roster` answers for both cases (so
  an id cannot be probed for an account). The camp screen shows the error as text either way.
- **assumption:** the consent the thread asks for is the camp one (any accepted, unwithdrawn consent), as the brief said. The
  coach loop's own teen gate (`lib/coach/teenGateServer.ts`) is stricter: it also wants the consent to have been asked under the
  coach-training wording, and refuses under 13 outright. Swapping to it is a few lines in `lib/coach/threadConsent.ts`; it would
  close every teen's thread until that wording is live. Owner's call (section 4).
- **assumption:** 18 by the calendar year counts as an adult here, because `activate` counts it so. The coach loop's gate treats
  exactly 18 by year as a teen.

---

## 2. The party activity line

### What was true

| Claim in the audit | Found |
|---|---|
| `p_status` stores 40 characters of the sender's text with no rights check | **True** (`server/netd/src/party.ts`). Control characters were stripped; nothing else. |
| It goes to every member in `p_state`, blocks ignored | **True.** |
| "The app only ever sends 'Playing X'" | **Nearly.** The app sends three kinds of line, all built by the page, none typed: "Playing <game>", "Picking a game", and the court lines "At Venice Beach · Court 1 to 4" and "In Lanternside · <one of four courts>". The court lines are read back by each member's countdown, so they must arrive letter for letter. |

### What the server now requires

`p_status` accepts only:

- a known mode id (for example `threepoint`): the server builds "Playing Downtown" itself; or
- a line that is exactly one the server would build, or one of the nine fixed page lines above.

Anything else sets no activity (the member reads "In the menus"). This holds for every sender, adults too. What is stored and
sent is always the server's own copy of the line. The list is in `server/netd/src/partyRules.ts`
(`ACTIVITY_MODE_IDS`, `ACTIVITY_FIXED_LINES`, `partyActivity`).

The wire format is unchanged: pages that send the finished line keep working against the new server, and the new pages keep
working against the old server. No page was changed.

**This takes effect only when the owner redeploys netd.** Until then the running server still relays typed text.

### Flagged

- **A new game needs a row.** A mode whose id is not in `ACTIVITY_MODE_IDS` is safe but quiet: its players read "In the menus".
  `tests/party-chat/netd-activity.test.ts` fails when the mode registry, the party shelf, the online modes, the Venice courts or
  the city courts gain a line the server does not hold. A page that mounts a game under an id that is in none of those is not
  caught by the test. assumption: eight older page ids were added by reading the code, not by watching a page send them.
- **An existing test was changed** (`tests/party-chat/netd-party.test.ts`, "presence: an activity line, cleaned and capped"). It
  sent "Playing Downtown" followed by eighty typed characters and expected them stored, cut to 40. That assertion was the gap.
  It now expects the clean line to pass and the typed tail to set nothing.
- Blocked members still receive the activity line. It is no longer anyone's text, so nothing typed crosses a block.

---

## 3. Tests

New: `tests/camp/coach-thread-consent.test.ts` (16), `tests/party-chat/netd-activity.test.ts` (26), and nine cases added to
`lib/coach/messageRoutes.test.ts`. That file's stand-in database gained a `user` and a `guardianConsent` table (the client it
has always called "teen" is 15 with an accepted consent unless a case says otherwise); none of its existing assertions changed.

Not run here: `server/netd/test/*.socket.test.ts` (they open a port, and the netd folder has no installed packages in this
checkout). The state machine they sit on is covered without a socket.

---

## 4. Still open

For the owner:

1. Should the coach thread be open to 13 to 17 at all after consent, or closed to them? (Built: open after consent.)
2. Should the thread ask for the coach-training consent (stricter, closes every teen today) instead of the camp consent?
3. A read-only count in production of programs whose client is under 18 with no accepted consent, and of camp plans whose
   mentee is not on the facilitator's roster. Those threads are now closed; the count says how many people will notice.
4. The netd redeploy.

Other doors to the same words, read but not changed here:

- `GET /api/coach/me/today` and `GET /api/coach/programs/[id]` send a client their program's name, block and session labels
  and the coach's name without asking for consent. The message thread and the program list are closed; these two are not.
- `GET /api/coach/messages/unread` still counts unread messages in a closed thread (a number, no text).
- Coach-side writers that post into a thread from elsewhere (the queue's presets, form-review cues, automations, the weekly
  draft, group booking, team fees) were not re-read here. Several run the coach loop's teen gate first; whatever any of them
  writes is unreadable through the thread while it is closed.
- "Presets only to a teen's thread" is a rule of the coach's queue screen (`lib/coach/queue.ts`), not of the server: with
  consent, a coach can still type free text to a teen through `POST /api/coach/messages`.

Findings 3 to 11 of the audit are untouched and still open: the bracket frame carrying the host's text; party names not
screened; knocking across the adult and teen line and no limit on code guesses; match rooms relaying any JSON with no ticket;
the code challenge with no age gate and both sides' names and ids; `POST /api/share` with no coach or age check; the under-13
browser block not covering `/party`; party reports with no reader; and the smaller ones (Arena list names, kicks and blocks not
following a reconnecting guest, unscreened first names and team names).

---

## 5. To try by hand

On a preview with a throwaway database, never production:

1. As a certified, paid facilitator, draft a camp plan for an account that never accepted your invite. Expect "client_not_on_roster".
2. Draft one for an adult athlete on your roster. Expect it to work as before, and the thread to work both ways.
3. With an existing program whose client is 15 and has no accepted consent: open the thread as the coach and as the teen. Expect
   neither to see or send anything, and the teen's program list to be empty. Accept the guardian link; expect both to return.
4. After the netd redeploy: join a party from two browsers, start a game in one, and check the other shows "Playing ..." for
   it. Walk to a Venice court as host, press "Start together", and check the member comes back to that court afterwards.
5. From the browser console in a party, send `{ t: 'p_status', activity: 'call me 555 0100' }` on the party socket. Expect the
   other member to see "In the menus".

## Second pass (2026-12-28, local only): the other doors to the same words

Closed in this pass, all with the thread's own rule (`lib/coach/threadConsent.ts`; `clientThreadState` is new: `adult`, `teen`
(open, presets only) or `closed`):

| Door | Before | Now |
|---|---|---|
| `GET /api/coach/me/today` | Program name, coach name, labels, cues and coach comments sent with no consent read | Closed thread: the "no program" shape, the athlete's own safety lines kept (`lib/coach/todayConsent.ts`). A plan the athlete coaches themself is not closed |
| `GET /api/coach/programs/[id]` | The tree sent to its client with no consent read | Its client gets 403 `guardian_consent_required` while the thread is closed. The coach reads it as before |
| `GET /api/coach/messages/unread` | Counted every thread | A closed thread is not counted (`lib/coach/unreadOpen.ts`) |
| `POST /api/coach/messages` | A coach could type anything to a consented teen | The coach's words to a client who is not a verified adult must be one of the queue's preset lines, whole, else 403 `presets_only` |
| Group class message (`lib/group-booking/server.ts`) | Typed text into every member's thread, no age or consent read | Verified adults only; others counted as `skippedMinor` |
| Weekly draft note (`lib/coach/weeklyDraft/approve.ts`) | Typed note to a consented teen's thread | Posted to a verified adult's thread only; the approval itself is unchanged |
| Form-review reply (`lib/coach/formReview/server.ts`) | No age or consent read at reply time | Closed thread: 403. Typed note to a non-adult: 403 `presets_only`. Preset cue and "mark reviewed" unchanged |
| Live session summary (`lib/coach/live/server.ts`) | Stored on a cached door decision | Not stored while the thread is closed (the text is built by the server, no typed words) |
| Automations (`lib/coach/automations/server.ts`) | The coach's own text could go to a consented teen | A typed-text automation skips a teen (`skipped_teen`); a preset one is unchanged |
| Team fee (`lib/coach-business/teamFee.ts`) | Already verified adults only | Unchanged |

Seven existing tests now fail because they assert the old behaviour (a client with no birth year or no consent loading Today
or a program; a coach typing to a consented teen). They were not edited. They are listed in the commit.

Left for the owner, not decided here: whether the thread stays open to 13 to 17 after consent, and whether it should ask for
the coach-training consent instead of the camp consent. This pass does not touch the teen's own messages to the coach.

## Third pass (2026-12-28, local only): the owner's two answers, 7:57 PM PT

Questions 1 and 2 of section 4 are answered (`docs/OWNER-DECISIONS.md`):

1. **13 to 17 year olds can message their coach once a parent has given consent.**
2. **The consent that unlocks it is the existing coach-training parent consent**, not the camp consent.

So the first pass's assumption ("the thread asks for the camp consent") is replaced. `lib/coach/threadConsent.ts` now reads the
coach loop's teen gate (`lib/coach/teenGateServer.ts readTeenGate`, the rule in `lib/coach/teenGate.ts`), and every door in the
table above follows because each one already asked that file:

| Client | Thread |
|---|---|
| A verified adult (more than 18 by calendar year) | Open; the coach may type |
| 13 to 17, newest consent request accepted, not withdrawn, asked on or after `COACH_TRAINING_CONSENT_SINCE` | Open; the coach's words are presets only, the teen's are their own |
| 13 to 17 with a camp-only consent (asked before that date) | Closed to both sides |
| 13 to 17 with a withdrawn or pending consent, or none | Closed to both sides |
| 18 by calendar year (may still be 17) | As 13 to 17. **Changed:** the first pass let this account through with no consent |
| No birth year on the account | The year an accepted coach-training consent recorded; otherwise closed |
| Under 13 | Closed, whatever a guardian said (unchanged) |
| Any read that fails | Closed |

**Every 13 to 17 thread is closed today.** `COACH_TRAINING_CONSENT_SINCE` is null: the coach-training wording is approved but not
live on the guardian's screen, so no consent on file covers it. Nothing here sets that date. When the owner takes the go-live
steps (`lib/consent/guardianGate.ts`) the threads open for teens whose guardian says yes to the new wording, with no further code.

A camp plan's own 'activate' still reads the camp consent: that is the plan going live, not the thread, and it is not changed.

Tests: `tests/camp/coach-thread-coach-training-consent.test.ts` (new) covers the rule after go-live and today. The earlier files
(`tests/camp/coach-thread-consent.test.ts`, `lib/coach/messageRoutes.test.ts`, `tests/camp/coach-thread-other-doors.test.ts`) hold
cases written for the camp-consent assumption. They were not edited and those cases now fail; the commit lists them.
