# Proposal: the installable web app, with reminders

**A plan, not a build.** Owner, 2026-12-26, asked when FEL should get push notifications and an installable phone
app: **"Installable web app with reminders, soon"**. Notifications to under-18s stay off.

One small piece was built, wired to nothing: the rule that decides whether a reminder may be sent
(`lib/reminders/eligibility.ts`, 22 tests). Everything else here waits for the owner's answers in §9.

---

## 1. What exists today

Checked in the code on 2026-12-26.

| Piece | State | Where |
|---|---|---|
| Web app manifest (name, colours, start page, standalone window) | **Built, live** | `lib/pwa/manifest.ts`, served at `/app.webmanifest` |
| Icons: 192, 512, maskable 512, Apple touch 180 | **Built, live.** Made from the favicon until logo art arrives (an assumption recorded in the manifest file) | `public/icons/` |
| "Install FEL" offer (Chrome's install event; a Share hint on iPhone) | **Built, live**, on hub pages only, once per device | `lib/pwa/installPrompt.ts`, `components/pwa/install-prompt.tsx` |
| Service worker: offline page, cached static files, cached camera model | **Built, switched off** (`NEXT_PUBLIC_SW_ENABLED`). It waits on the owner's device check (`docs/LAUNCH-CHECKLIST.md` steps 12 and 13, F7 and F8) | `public/sw.js`, `lib/pwa/sw.ts`, `components/pwa/sw-register.tsx` |
| Offline page | **Built** | `public/offline.html` |
| Push notifications | **Nothing.** No `push` or `notificationclick` handler in the worker, no permission request, no subscription store, no sender, no keys | searched: `pushManager`, `showNotification`, `Notification.`, `web-push`, `firebase/messaging`, `VAPID` |
| A scheduler that runs something at a time | **A pattern exists**: Cloud Scheduler calls a protected route (`docs/OWNER-RUNBOOK.md` retention job; `docs/COACH-DELIVERY.md` automation sweep) | |
| Email | **Built, switched off** (`EMAIL_ENABLED`; `docs/SWITCH-ON-SESSION.md` 1.3) | `lib/mail/` |
| Calendar files (.ics) | **Built** for booked sessions | `lib/coach-store/ics.ts` |

So "installable" is done apart from one switch. The work is **reminders**.

---

## 2. What a reminder needs

A push reminder has five parts. None exists.

1. **The worker handles a push.** Two handlers in `public/sw.js`: one shows the notification, one opens the right page
   when it is tapped. The worker must be switched on (`NEXT_PUBLIC_SW_ENABLED`), so the device check comes first.
2. **The person says yes.** A screen with the opt-in words (§6), then the browser's own permission box. The browser
   then gives the page a subscription: an address and two keys.
3. **FEL stores the subscription.** One row per device: the account, the address, the two keys, the time zone, the
   types switched on, when the person agreed and to which wording.
4. **Something decides and sends.** A protected route that a scheduler calls every few minutes. It asks the rule
   (`lib/reminders/eligibility.ts`) for each person, then sends.
5. **A key pair** that identifies FEL to the browsers' push services (called VAPID keys). The private half is a secret.

**On iPhone and iPad**, web push works only after the person has added FEL to the Home Screen, on iOS 16.4 or later,
and the permission box can only be opened from a tap. So on iPhone the order is: install first, then offer reminders.
Not verified on a device in this pass.

---

## 3. What needs the owner's sign-off

| Need | Why | Class |
|---|---|---|
| **A table for subscriptions** (`PushSubscription`, or the name you prefer) | Part 3 above. There is no place to keep a device's push address without one | **Schema change. Not made. Stop.** Proposed shape in §4 |
| **A way to send** | Sending a push means signing a token and encrypting the message. Three ways, §5 | **Option A is a dependency.** Option B needs none. Option C is a dependency and a Google service |
| **Two secrets**: the VAPID private key and a secret for the scheduler's route | Secrets reach the server through `firebase.json` (`frameworksBackend.secrets`) | **Deploy config. Not changed** |
| **One public value** (`NEXT_PUBLIC_VAPID_PUBLIC_KEY`) | The page needs it to subscribe | Environment, with a rebuild |
| **A Cloud Scheduler job** | Part 4 | The owner's console step, like the retention job |
| **The opt-in words and each reminder's words** | On-screen text | **Owner approves** (§6) |
| **Privacy text** | A push subscription is new data, and the browser's push service (Apple, Google, Mozilla) carries the message | **Policy text; counsel** (`docs/LEGAL-REVIEW-PACK.md` §B9, questions 49 to 51) |
| **Service worker on** | Already an owner step (F8) | Owner |

---

## 4. Proposed table (not created)

For the owner to read. No file under `prisma/` was touched.

```
PushSubscription
  id            text, primary key
  userId        text, the account           (deleted with the account)
  endpoint      text, unique                (the browser's push address for this device)
  p256dh        text                        (the device's public key)
  auth          text                        (the device's auth secret)
  timeZone      text                        (IANA name, read on the device at opt-in)
  typesOff      text[]                      (reminder types the person switched off)
  consentCopy   text                        (which version of the opt-in words they agreed to)
  createdAt     timestamp
  lastSentAt    timestamp, nullable
  sentLocalDay  text, nullable              (the person's local day of the last send, "2026-12-26")
  sentToday     integer, default 0
```

Rules that go with it:

- A row is written only for a verified adult. The check is on the server, from the database, never the browser's word.
- Turning reminders off deletes the row. So does a push service answering "gone" (the person removed the app).
- The row is included in "download my data" and removed by "delete my account".
- No row is ever written for an account under 18 or of unknown age.

---

## 5. Three ways to send

| | A. The `web-push` package | B. Write it with Node's built-in crypto | C. Firebase Cloud Messaging |
|---|---|---|---|
| New dependency | **Yes** (`web-push`) | **No** | **Yes** (the Firebase client and admin packages) |
| Work | Small | Medium: a signed token (ES256) and message encryption (the web push standard, RFC 8291), about 150 lines, with the standard's own test vectors as tests | Medium |
| Third parties that see a message | The browsers' push services (unavoidable for any web push) | The same | The same, plus Google's messaging service for every device |
| Risk | A maintained package does the cryptography | We own cryptography code; the standard's test vectors catch mistakes | A second service to set up, and another sentence in the privacy policy |

**Recommended: B**, because this repo's rule is no new dependency without the owner, and the standard publishes test
vectors. **A** is the cheaper choice if the owner would rather add one small package than own that code.
assumption: C brings nothing FEL needs; it was not costed.

**Two ways to remind with no push at all**, which can ship first or instead:

- **Add to calendar.** A training plan's days as a calendar file the person adds to their own phone. The phone's
  calendar does the reminding. No permission, no table, no key, no scheduler; works on every phone. The code for
  calendar files exists (`lib/coach-store/ics.ts`).
- **Email**, once `EMAIL_ENABLED` is on. Needs the same rule and the same adult check, and an unsubscribe link.

---

## 6. Reminder types

In the rule's list today (`REMINDER_TYPES`). Each says what the person planned or what is waiting for them.

| Type | When | Draft words (owner approves) |
|---|---|---|
| `training_day` | The time the person chose, on a day their plan has a session | "Your session is ready: Lower body, about 35 minutes." |
| `coach_message` | Their coach sent a message | "Your coach sent you a message." (never the message itself) |
| `session_soon` | 30 minutes before a booked live session | "Your live session starts at 5:00 pm." |
| `checkin_due` | The weekly check-in opened | "Your weekly check-in is open." |
| `review_ready` | A form review came back | "Your form review is ready." |

**Left out on purpose:** anything that presses. No "you will lose your streak", no countdown, no "your friends
trained today", no "come back" after a quiet week. A test fails if a type's name suggests one.

**What a notification may show.** It appears on a lock screen, where other people can read it. So: no health words,
no pain, no body numbers, no message text, no coach's name unless the owner approves it.

**Draft opt-in words** (owner approves; adults only see this screen):

> **Reminders**
> Get a reminder when a session you planned is ready, when your coach writes, or before a live session.
> You choose which ones. We never send reminders at night, and never more than 2 a day.
> You can turn them off here at any time.
> [Turn on reminders] [Not now]

"At night" and "2 a day" follow the two numbers in §7 and change with them.

---

## 7. The rule that was built

`lib/reminders/eligibility.ts`, pure, imported by nothing. `reminderDecision(input)` answers "send" or the first
reason not to, in this order:

1. **off**: `REMINDERS_ENABLED` is false. It ships false.
2. **not_adult**: **the hard rule.** Under 18, or age not known: no reminder of any type, whatever was chosen. The age
   comes from the one age rule (`lib/age/ageOn.ts`), so a birth year alone gets the strict reading, and a full date of
   birth is read on the person's own calendar day.
3. **not_opted_in**: no yes on this device.
4. **type_off**: the person switched that type off.
5. **bad_clock**: the time zone is missing or unknown. A reminder at an unknown local hour is not sent.
6. **quiet_hours**: inside quiet hours where the person is.
7. **daily_limit**: the day's limit is reached.

**Feel numbers for the owner to set.** Both are placeholders marked `assumption:` in the file.

| Number | Placeholder | In the file |
|---|---|---|
| Quiet hours, local time | 9 pm to 8 am | `DEFAULT_QUIET_HOURS` |
| Most reminders in one local day | 2 | `DEFAULT_DAILY_LIMIT` |

Open question on quiet hours: should `session_soon` be sent inside them when the person booked a session for that
hour? Today the rule says no reminder in quiet hours, of any type.

---

## 8. Fit with Firebase hosting

- **The worker's address and reach.** `/sw.js` is a plain file in `public/`, served from the site's root, so it can
  control the whole site. No hosting change.
- **Sending** happens in the server function (Cloud Run). It makes ordinary outbound HTTPS calls to the push services.
  No hosting change.
- **The scheduler.** A Cloud Scheduler job calls a protected route. The site already runs with one instance always
  warm (`minInstances: 1`), so a call every few minutes starts nothing new. A route like this must be safe to call
  twice: `sentLocalDay` and `sentToday` are updated in the same transaction that claims the send.
- **Secrets.** The VAPID private key and the scheduler's secret are added to `firebase.json`
  `frameworksBackend.secrets`. That is the one deploy-config change, and it is the owner's.
- **Headers.** The site's `Permissions-Policy` names camera, microphone and location. Notifications need no entry
  there. Not verified against a deployed build.
- **Cache.** The worker is fetched fresh on every update check (`updateViaCache: 'none'`). Adding push handlers changes
  `public/sw.js`, which `tests/pwa/sw-routes.test.ts` runs as the real file.
- **As this repo's rules say:** a green suite does not prove a deploy. Push needs a real deploy and a real phone.

---

## 9. What the owner decides

1. Push, or start with **Add to calendar** (no permission, no table, no keys)?
2. If push: way **A** (one dependency) or **B** (none)?
3. The table in §4: approve, change or refuse.
4. Quiet hours and the daily limit (§7), and whether `session_soon` may pass quiet hours.
5. The opt-in words and each reminder's words (§6).
6. Which types ship first. Suggested: `session_soon` and `coach_message`, because both answer something the person
   asked for.
7. Counsel's answers to questions 49 to 51 in `docs/LEGAL-REVIEW-PACK.md` §B9.

## 10. Order of work, once decided

| Step | What | Who |
|---|---|---|
| 1 | Device check, then the service worker on (F7, F8) | Owner |
| 2 | "Add to calendar" for a plan's days | Build; no sign-off beyond the button's words |
| 3 | The table | **Owner applies** |
| 4 | Keys and secrets; `firebase.json` secrets | **Owner** |
| 5 | Worker handlers, the opt-in screen, subscribe and unsubscribe routes, behind a switch that ships off | Build |
| 6 | The sender and the scheduler's route, calling the rule | Build |
| 7 | Privacy text | **Owner approves; counsel reads** |
| 8 | A real phone: Android Chrome, and an iPhone with FEL on the Home Screen | **Owner** |
| 9 | Switch on for adults | **Owner** |

## 11. Built to the edge (2026-12-27)

**Owner, 2026-12-26, on reminders: "Build to the edge, I apply at switch-on."** Option B of §5 (no package) was built.
All of it is off; the owner's steps are `docs/SWITCH-ON-SESSION.md` 3.9.

| Part | File | State |
|---|---|---|
| Encrypting a message to a device and signing FEL's token, with Node's own crypto | `lib/reminders/webPush.ts` | Built. The test runs the standard's own worked example (RFC 8291 Appendix A) and gets its exact bytes |
| Where devices are kept: the seam, a test stand-in, and the real one in raw SQL behind a probe | `lib/reminders/store.ts` | Built against §4's table. The table does not exist, so the real one answers "not ready" |
| The switch and the keys | `lib/reminders/config.ts` | Off unless `REMINDERS_ENABLED` and all three key settings are present and well formed |
| Saying yes on a device, and taking it back | `lib/reminders/subscribe.ts`, `app/api/reminders/subscription/route.ts` | Built. 404 while off. Adults only, checked from the database |
| Sending one reminder | `lib/reminders/send.ts` | Built. Nothing calls it |
| Showing it, and opening the app on a tap | `public/sw.js` (`push`, `notificationclick`) | Built. The worker itself is still off (F8) |

What the sender guarantees, each with a test: never to an under-18 or an unknown age (no device is even read); nothing
while off or without keys; each device's own quiet hours; the daily limit holds when ten sends arrive at once; a device
the push service reports gone is forgotten; a caller cannot pass text, so only the five fixed lines can reach a lock
screen; a notification's link can only be a path on this site.

Not built: the opt-in screen, anything that raises a reminder, the scheduled job and its route, and the data-rights
entry for the table. Reasons are in the switch-on step.

## Not verified

- No push was sent. Nothing about iPhone behaviour was tested on a device; the iOS notes are from the platform's
  published behaviour as known on 2026-12-26.
- The cost of Cloud Scheduler calls and of push sending was not priced. Push services charge nothing at this size, as
  far as is known; treat as an assumption.
- Whether a notification's words on a lock screen raise a privacy question is for counsel.
- (2026-12-27) No notification has been sent to a real device or a real push service. The encryption matches the
  standard's published example and a browser-side decrypt written for the test; Apple's, Google's and Mozilla's
  services were not called.
- (2026-12-27) The real store's SQL has not run against a database. Its statements are read by a test, not executed.
- (2026-12-27) `public/sw.js`'s two new handlers were not run in a browser. The pure part (`notificationFor`) runs in
  the test; the handlers are checked by reading the file.
