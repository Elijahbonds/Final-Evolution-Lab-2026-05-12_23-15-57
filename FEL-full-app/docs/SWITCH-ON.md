# Switch on: every switch that is off, why, and what turns it on

**Owner, 2026-11-10:** "anything that's turned off because it needs to be improved, let's improve it and turn it on."
Lane `lane/switch-on`. Read on `lane/finish-release` at `d394b11b`; rechecked after merging `84e9ef8c` (the dunk lane's #560).

Each switch is in exactly one class:

- **A. Off because it is not good enough yet.** This lane improves it to a written, measured gate and then turns it on.
  Every off value still restores the old behaviour exactly, with a test.
- **B. Off for a reason that is not quality.** Money or payments going live, legal or policy text, age or consent rules, an
  account or key the owner must create, a pending SQL table (`docs/PENDING-SQL.md`), a production environment variable, or
  an explicit owner decision. Listed with what turns it on and who does it. **Not flipped here.**
- **C. Not really off.** 0 is the newer behaviour, an A/B kept to compare, or a developer tool. Listed only.

Where I looked: every feel knob in `lib/feel-panel/knobs.ts` whose default is 0; every `process.env.*ENABLED*`,
`NEXT_PUBLIC_*` and `lib/flags.ts` switch, and `.env.example`; every code constant `X_ENABLED / X_ON / X_LIVE / X_READY /
X_BUILT = false | 0`; every "coming soon" / "opens soon" gate in `app/`, `components/`, `lib/`. Why each is off comes from the
comment at the line, `docs/`, `docs/OWNER-DECISIONS.md`, and the git log of the commit that made it off.

---

## 1. Class A, this lane's (in order of how many players see it)

| # | Switch | What it does | Why it is off | Status |
|---|---|---|---|---|
| A1 | `anim.inertial` (feel knob, `lib/babylon/anim/inertialize.ts ANIM_INERTIAL_ON`) | A clip change cuts to the new clip at once and the old pose's difference decays out (Holden inertialization), instead of a linear crossfade. | AF-1 (2026-10-28) landed it off to A/B it; never measured on before. | **Owned by gameplay-clean** (`lane/gameplay-clean-6`, coordinator 2026-11-10). This lane measured it, found and fixed three faults, and handed the work over: §6. Nothing of it is on this branch's head. |
| A2 | `anim.holdLast` (feel knob, `lib/babylon/anim/basketballTree.ts ANIM_HOLD_LAST_ON`) | The jumpshot holds its last frame while the shot state lasts, instead of wrapping (the wrap jumped 173°). | AF-11 (2026-10-29) landed it off to A/B it. | **Left off, routed to the hoops lane.** Its only effect is inside `basketballTree.ts`, which `lane/hoops-p05` is rewriting now. The hero's shot is a mode-owned hold in 1v1 and 3v3 (the tree's `shot_release` loop is overridden while the mode holds the jumpshot), and the rig's scripted player never shoots in a 14 s run (no shot clip in any 1v1 / 3v3 recording, knob on or off), so the rig cannot measure it. Not measured. |
| A3 | `NEXT_PUBLIC_WEBGPU` (`lib/babylon/core/createEngine.ts`) | WebGPU engine instead of WebGL2. | `TintMaterialPlugin` injects GLSL only, so every tinted avatar breaks under WebGPU. | Not attempted: the fix is a WGSL port of the tint plugin, and this machine has no WebGPU adapter to measure it on (software GL only). It is also a build-time variable (the owner's). Floor: unmeasured. |
| A4 | `NEXT_PUBLIC_IBL_SHADOWS` (`lib/babylon/scene/IblShadows.ts`) | Soft contact shadows from the sky light. | Cost: it voxelizes the scene and runs a pass every frame; a phone budget call. | Not attempted: a GPU cost cannot be measured on this machine's software renderer. Build-time variable (the owner's). |
| A5 | Face options "coming soon" (`lib/babylon/core/faceMorphs.ts FEATURE_WEIGHTS`, empty) | Eye shape, mouth, nose and all brows but Arched in the character editor. | The kit bodies carry seven face morphs; these need new baked morphs (CREATOR-PLAN phase 5). | Not attempted: baking morphs into the body files is model work (GATE 0, not this lane's). |
| A6 | `BOOTS_LIVE` (`lib/babylon/adventure/br/loot.ts`) | Boots spawn as loot in the Adventure bot battle royale. | The run speed does not read `speedMult` yet, so boots would do nothing. | Lowest reach: `/play/adventure-br` is unlisted (no player can reach it from the app). Not attempted; wiring speed into movement would also change every Adventure run's speed by PRQ band, which is in the owner's open Adventure decisions. |

## 2. Other lanes' switches (listed, not edited)

| Switch | Lane | What it does, and why it is off | Class |
|---|---|---|---|
| `dunk.preloadSet` | dunk | Loads the rival and onlookers during the intro. Off: they load between rounds. | A (dunk lane turning it on) |
| `dunk.landLeadSec` (0) | dunk | Landing crouch starts before touchdown. 0 = as shipped. | A (dunk lane) |
| `dunk.realJumpPersonal` | dunk | A verified adult's own best jump fills the take-off. | A (dunk lane); uses verified-adult data |
| `dunk.slamVariants` | dunk | Stick held at the slam picks REVERSE / TWO-HAND POWER. Off by the 2026-11-10 delegated call 1, then turned on by the dunk lane (#560, merged into release the same evening: default 1; `docs/DUNK-FLAGSHIP.md` §18). | on (dunk lane) |
| `cam.dunkFraming` | dunk | The dunk contest's camera fixes (QA 1–3, 8). | A (dunk lane) |
| the dunk landing | dunk | — | dunk lane |
| `hoops.blockDiceOn`, `hoops.stealDiceOn`, `hoops.aiBlockReactOn` | hoops | 1 puts back the old dice rolls / the AI's block wait. 0 is the newer "hand meets ball" rule (owner 2026-10-20). | C |
| `hoops.turnTrueArc` (0), `hoops.kickSec` (0), `hoops.cutSec` (0), `hoops.jerk` (0) | hoops | H3a's smoother turn, turbo kick, cut cost and jerk limit; H3a recommends 1 / 0.10 / 0.08 / 900. Off = as shipped. | A (hoops lane, `lane/hoops-p05`) |
| `hoops.reversePlantHold` (0) | hoops | A stick thrown back at pace slides the old way for the plant. | A (hoops lane) |
| `hoops.ftDistNarrow01` (0) | hoops | Free-throw green narrowed like a jumper. 0 = the full window (owner 2026-10-24). | C (owner's value) |
| `STRONG_HAND_RETURNS` (`core/StrongHand.ts`) | hoops | The ball goes back to the strong hand on its own. Off by owner decision 2026-10-20. | B (owner decision) |
| `OCCLUDER_FADE_OFF` (dunk, 1v1, 3v3) | dunk / hoops | Scenery between the camera and the player fades. Every other mode has it; these three wait for their lanes. | A (their lanes) |
| `lib/babylon/modes/baseballBat.ts` | bat | — | bat lane |
| `anim.inertial` and its sub-knobs | gameplay-clean (`lane/gameplay-clean-6`) | Inertial clip transitions. Measured and fixed here, handed over (§6). | A (gameplay-clean) |
| Screens of home, party, profile edit, /account, /store, the Train label, the Play shelf, `boot-splash.tsx`, the 3D canvas label | screen-fixes | None of their switches were edited here. | — |
| `lib/library/**`, authored clips | demos-fix | — | — |

## 3. Class B: not a quality question (the owner's, or another step's)

"Env" means a production environment variable: only the owner sets it (Firebase / Cloud Run settings), and a `NEXT_PUBLIC_`
one also needs a rebuild and deploy.

### 3.1 Money and payments

| Switch | What turns it on | Who |
|---|---|---|
| `VIRTUAL_PURCHASES_ENABLED` (coins, shards, season PRO, Studio credits, marketplace) | An 18+ check and a refund path per product (`lib/flags.ts` B10), then env `VIRTUAL_PURCHASES_ENABLED=1` and the per-product allow list | Owner |
| `COACH_STORE_ENABLED`, `COACH_STORE_PAYMENTS_ENABLED`, `COACH_STORE_LIVE` | The live Stripe key, the store terms, then env | Owner |
| `COACH_CONNECT_PAYMENTS_ENABLED`, `PAYOUTS_ENABLED`, `STRIPE_TAX_ENABLED` | Stripe Connect (Express) account, tax registration, then env | Owner |
| `COACH_PRO_ENABLED` (Free/Pro gates and the Pro upgrade), `COACH_MARKETPLACE_ENABLED` (`/coaches`) | Price (`COACH_PRO_PRICE_USD_CENTS`), payments live, then env | Owner |
| `BOOK_STORE_ENABLED`; ebooks/bundles/downloads (EBOOK policy) | Store terms matching what is sold (EBOOK-1 terms for ebooks), payments, then env | Owner (legal) |
| `SEASON_PASS_PURCHASE` | Payments live, then env | Owner |
| `REAL_MONEY_COMPETITION` | Legal review (owner 2026-10-20: keep off) | Owner |
| `STUDIO_CREATOR_ENABLED` (Studio credits, cartridges, partner keys) | Payments live (`VIRTUAL_PURCHASES_ENABLED`) and a refund rule for credit packs (`docs/LAUNCH-SALES.md` §8.7), then env | Owner |
| Every "Opens soon" product card (`components/shop/opens-soon.tsx`, Pro, packages, 1:1 booking online) | Follows its store's payment switch above | Owner |

### 3.2 Legal, policy, age and consent

| Switch | What turns it on | Who |
|---|---|---|
| `FACE_SCAN_ENABLED` (Closet "Scan My Face") | Biometric consent text and a legal review; this lane never turns it on | Owner |
| `TRY_AGE_BANDS_ENABLED` (`/try` birth-date bands) | An age-rule decision (Cyber B1), then env | Owner |
| `TEEN_POSE_REVIEW_ENABLED`, `TEEN_VBT_SAVE`, `TEEN_E1RM`, `TEEN_READINESS`, `TEEN_SHOT_SAVE` (code constants) | Owner decisions on teen data (guardian consent; `docs/COACH-VIDEO-REVIEW.md`) | Owner |
| `GUARDIAN_WITHDRAW_LIVE` (`lib/consent/guardianGate.ts`) | The guardian withdraw path built, the consent words live, the `*_CONSENT_SINCE` go-live dates set | Owner (consent rule) |
| `ADULT_NUMBER_SYNC_ENABLED` (`lib/session-setup/sync.ts`) | The AB-04 opt-in (`prisma/pending/2026-10-04-adult-optin-ab04.sql`) | Owner (SQL + consent) |
| `CAMERA_TIMES_SAVED` (`lib/sprint/cameraSprint.ts`) | The movement-save opt-in's words cover sprint times (privacy text) | Owner |
| `CLIP_UPLOADS_LIVE` (form-review clips) | Storage bucket, lifecycle rule, consent text, retention, a table (`docs/COACH-VIDEO-REVIEW.md` §5) | Owner |
| `COACH_PARITY_HEALTH_ENABLED` (health questions in check-ins) | Health-data consent text approved | Owner |
| `NEXT_PUBLIC_COMBINE_DRAFT_COPY` | The combine's draft privacy and consent lines approved | Owner |
| `REVIEW_TEXT_PUBLIC` (coach review text on the public page) | The safety lane's shared abuse screen (SAF-06) wired in, and the CoachReview SQL | Safety lane, then owner |
| `STUDIO_SHARE_ENABLED` (Studio share links) | `prisma/pending/2026-10-26-studio-share.sql`; Terms §4 (user content shown to others) and Privacy text; the safety lane's report target; then env | Owner |
| `/teach/motion` (motion lessons, "opens soon") | The owner signs off the look (owner 2026-10-20) | Owner |
| `/play/adventure`, `/play/adventure-br` (unlisted) | The owner lists them (Adventure's open decisions) | Owner |

### 3.3 Accounts, keys and outside services

| Switch | What turns it on | Who |
|---|---|---|
| `ABACUS_ENABLED` (AI Coach chat, the Studio's AI builder, the importer's AI reader `COACH_IMPORT_AI_ENABLED`) | The AI service key (`ABACUSAI_API_KEY`) and its cost, then env | Owner |
| `EMAIL_ENABLED` (all mail) | The owner's Google Workspace mailbox (app password or service account; ops session), then env | Owner |
| `NEXT_PUBLIC_JOIN_LAB_ENABLED` (signed-out email form) | Mail on, then env and a rebuild | Owner |
| `NEXT_PUBLIC_PROGRAM_SIGNUP_ENABLED` | The email waitlist can save safely; the page no longer reads it | Owner |
| `COACH_REVIEW_UPLOADS_ENABLED`, `COACH_VIDEO_UPLOADS_ENABLED`, every `UploadsComingSoon` (soundtrack, creative card, branding, catalogue video) | The storage buckets (OWN-16), then env | Owner |
| `NEXT_PUBLIC_COACH_LIVE_ENABLED` (live coaching calls) | A TURN relay (`PARTY_TURN_URLS`, `PARTY_TURN_SECRET`), then env | Owner |
| `LIVE_RELAY_BUILT`, `BROADCAST_READY` (stream to Twitch / YouTube) | A paid WebRTC → RTMP relay server | Owner |
| `LIVE_STREAM_SCHEDULE_ENABLED` (`/live/schedule`) | The owner's real stream schedule, then env | Owner |
| `NEXT_PUBLIC_NEXUS_ENABLED` (Nexus gateway client) | A Nexus gateway (`NEXUS_GATEWAY_URL`) | Owner |
| `NEXT_PUBLIC_SW_ENABLED` (installable app's service worker) | "The owner turns it on after a device check" (`lib/pwa/sw.ts`); build-time | Owner |

### 3.4 A pending SQL table (the owner's `pending-sql` step, `docs/PENDING-SQL.md`)

Each of these says "coming soon" / "opens soon" until its file is applied; nothing else is missing. `npx tsx
scripts/pending-sql/cli.ts plan`, then `apply`, against production (the owner's step).

| Screen | File |
|---|---|
| Squads and teams (`/squads`) | `2026-10-25-teams-squads.sql` |
| Combine day (`/train/combine`, results) | `2026-10-25-combine-day.sql` |
| Teaching on FEL (`/teach`, the queue, course studio) | `2026-11-03-teacher.sql` |
| Group booking (`/groups`, one-on-one, coach groups) | `2026-11-02-group-booking.sql` (plus the gym config and a coach listing) |
| Coach check-ins, habits, roster calendar, automations, paste a program | `2026-10-26-coach-parity.sql` |
| Signature programs | `2026-10-25-signature-programs.sql` |
| Readiness check-in | `2026-10-25-coach-readiness.sql` |
| Sending sets to your coach (form review) | `2026-10-24-coach-form-review.sql` |
| Library review decisions | `2026-10-25-exercise-library.sql` |
| Adventure server save (`ADVENTURE_CLOUD_SAVE_ENABLED`, the story cloud save, `docs/CLOUD-SAVE-OWNER-STEPS.md`; on `lane/cloud-save`) | `2026-10-07-adventure-save.sql` (already applied, per the schema comment; step 2 there checks) |
| Studio account save (`STUDIO_CLOUD_SAVE_ENABLED`, on `lane/studio-save`) | its own SQL, in the owner's deploy session (owner 2026-10-17 Q8) |

### 3.5 Explicit owner decisions to keep it off

| Switch | Decision |
|---|---|
| `crowd.forgeFront` (forge rivals in the crowd's front row) | Off by the PM on 2026-10-30; "crowd forge front parked by Elijah 9:45 AM Nov 9" (`lane/demo-models-1`, 30dfdae5, which also adds `CROWD_FORGE_FRONT_ENABLED`). |
| `NEXUS_STUDIO_ENABLED` (the editor at `/studio`) | "/studio stays unlinked (flag-gated) until the owner says ship" (2026-10-14). See §5. |
| `COACH_SOLO_DRAFTS_ENABLED` | "OFF, AND NOT WIRED TO ANY SURFACE: an owner call" (`lib/coach/weeklyDraft/solo.ts`). |
| `dunk.slamVariants`, `STRONG_HAND_RETURNS` | §2. |

## 4. Class C: not really off

| Switch | Why it is not "off" |
|---|---|
| `hoops.blockDiceOn`, `hoops.stealDiceOn`, `hoops.aiBlockReactOn` | 0 is the newer rule; 1 restores the old dice for an A/B. |
| `HAS_TIME_WINDOWS` (`lib/courts/CheckIn.ts`) | A deliberate "no": the courts system has no late-night windows, by the mission. |
| `VIDEO_TRAINING_USE` (`lib/capture/privacy.ts`) | A promise, not a setting: video never trains a model. |
| `FEEL_PANEL_ENABLED`, `FEEL_PANEL_USERS` | The owner's dev panel. |
| `NEXT_PUBLIC_JUMP_PILOT_CAPTURE` | The force-plate lab's build only. |
| `NEXT_PUBLIC_PLAYTEST_MODE` | Named in `.env.example`; no code reads it. |
| `NEXT_PUBLIC_SKINNED_BODY`, `NEXT_PUBLIC_PROCEDURAL_ENVIRONMENTS`, `NEXT_PUBLIC_PROCEDURAL_CHARACTERS`, `NEXT_PUBLIC_PREMIUM_DRESSING`, `NEXT_PUBLIC_MOCAP_DUNK`, `NEXT_PUBLIC_DUNK_FINISH_VARIETY`, `NEXT_PUBLIC_FEL_BODY_RIDE` | Already on (the variable is a rollback); body ride is on for kart and plane in `RIDE_DEFAULT_ON`. |
| `CHI_BURST_ENABLED` (Karate) | `true`: on. |
| `?noplant=1`, `?noposture=1`, `?nomotion=1`, `?nolegs=1`, `?norimaim=1`, `?noreach=1` | Development-build A/B flags for the rig. |
| `WALLED` (`lib/babylon/modes/shipStatus.ts`) | The in-development wall is empty: no mode is behind it. |

## 5. Nexus Studio

The owner wants Nexus to be the best editor in the world. Its three switches are production environment variables, so "on" here
means: the code works with the switch on and passes its gates, and the owner gets the exact line to set.

| Switch | What it opens | Why it is off | Class | What turns it on |
|---|---|---|---|---|
| `NEXUS_STUDIO_ENABLED` | The editor at `/studio`, for **founder and admin accounts only** (the role is read from the database on every request; everyone else gets the same 404 as with the switch off, NEX-01) | The owner's decision: "/studio stays unlinked (flag-gated) until the owner says ship" (2026-10-14). Not a quality hold. | B | The owner sets `NEXUS_STUDIO_ENABLED=1` in production. Nothing links to `/studio`, so only an owner or admin who types the address sees it. |
| `STUDIO_SHARE_ENABLED` | Share links (`/play/shared/<token>`) | The `StudioShareLink` table (`prisma/pending/2026-10-26-studio-share.sql`) is not applied; Terms §4 (user content shown to others), the Privacy lines, and the safety lane's report target are not done (`docs/NEXUS-ROADMAP.md` §2.3, §3.5) | B | Apply the SQL, approve the Terms and Privacy text, land the safety lane's report target, then `STUDIO_SHARE_ENABLED=1`. |
| `STUDIO_CREATOR_ENABLED` | The paid surface: Studio credits, cartridges, partner keys | Money: it sells credit packs (`VIRTUAL_PURCHASES_ENABLED` and a refund rule first, `docs/LAUNCH-SALES.md` §8.7) | B | Never by this lane. |

**Measured with the switch's code on (2026-11-10, release `d394b11b`).** The studio-easy rig (`scripts/probes/_studio-easy-probe.mts`:
the real `/studio` page, its eleven creator tasks at a phone 390 × 844 and a desktop 1280 × 800) on today's code: **18 of 22 task
runs done**, with the same tap counts as the studio-easy audit's "after" (`docs/STUDIO-EASY-AUDIT.md` §5): new project 2 taps,
first court 2, place 3 + 1 key, AI builder 4 + 1, character 4, script 2 (5 graph nodes take focus), save 0 (autosave 1.5–1.6 s),
reopen 1, publish 2 (the publish gate passed and downloaded the venue file on both). The four that did not finish were the rig, not
the Studio:

- **Play-test (both widths) and phone first court:** "Invalid URL" — the rig reads the new tab's address before the tab has one.
  The same "Play it" button opened the game in the same run on desktop first court, and that code has not changed since the audit
  measured it working (`components/nexus-studio/studio-app.tsx`, last change `00b6255b`).
- **Phone, the light's colour** (the audit's one open item, "the colour fill timed out on the phone"): measured on its own
  (`scripts/probes/switch-on/studio-colour.mts`): at 390 × 844 the colour field is there, enabled and not covered; it sits about
  170 px below the first screen once Inspect is open, and filling it worked (`#ff3366`) on the phone and the desktop. Not reproduced.
  JPG: `colour-390.jpg` in the lane's scratch folder.

**Re-measured by `lane/studio-22` (2026-11-11, owner: "Fix the last 4 first"): 22 of 22.** The claim above was checked, not
trusted (`docs/STUDIO-EASY-AUDIT.md` §8). Play-test and first court were the rig, as said: reproduced 4 of 4 on `bd030d9d`, and the
rig had never followed the tab into the game at all. The phone colour was **both**: the rig never pressed Inspect (Playwright counted
the colour inside the hidden sheet as visible), and once Inspect is pressed the light's colour sat 192 px below the screen in a
108 px sheet. The rig is fixed and now follows Play-test into the real game page; the Studio's phone Inspect now opens on the
object's own fields (192 px below → on the first screen). Results, the 11 tasks at 390 × 844 and 1280 × 800:

- **Production build (what `NEXUS_STUDIO_ENABLED=1` serves), three runs: 66 of 66, 22 of 22 in each run.** Play-test moves the tab
  to `/play/tennis?variant=tiebreak&share=…`; the game loads the Studio's venue (the one handed over, not competitive), the run
  starts as practice (`playtest: true`), and after "Make it for me" the scene holds the Studio's four floodlights under its night light.
- **Development build (the audit's configuration), one run: 22 of 22.** Play-test opens `/dev/mode/tiebreak?venue=…` in a new tab
  and the game loads the same venue.
- Tap counts held against the audit's §5 in every run; the phone's "place" is now measured at 4 taps + 1 key (Floodlight, Inspect,
  the colour picker, Ctrl+Z), where §5 had it open.

JPGs (studio-22 scratch): the game running from the Studio, `prod/phone-playtest-game-run3.jpg`, `prod/desktop-firstcourt-game-run2.jpg`;
the phone's Inspect before and after, `inspect-390-before.jpg`, `inspect-390-prod.jpg`.

**Recommendation for the owner:** set `NEXUS_STUDIO_ENABLED=1` when you want to use the Studio in production yourself. It opens
the editor to founder and admin accounts only, opens no paid surface and no share links, and is undone by unsetting it.


## 6. Handed over: `anim.inertial` (owned by gameplay-clean since 2026-11-10)

The coordinator moved `anim.inertial` to `lane/gameplay-clean-6` while this lane was measuring it. The work is kept in this branch's
history for that lane to take (`git diff d394b11b fe7b6868 -- FEL-full-app/lib FEL-full-app/docs/FEEL-PANEL.md`), and removed
from the branch's head, so this lane's PR touches none of its files. Rig: `scripts/probes/gameplay-clean/` (one build, the knob set
by `&playtest=1&feel=`), 14 s anim-only runs, two a side where shown, the reset-aware counter; `scripts/probes/switch-on/abtable.mjs`
adds the control that the knob really took (an "on" run shows 0 % of frames mid-crossfade; an "off" run 5–27 %).

**As shipped (AF-1), on is worse:** karate 42.4 → 50.6 hard pops a minute, karate VS 31.8 → 63.5, mixed combat 19.0 → 51.2,
football 4.3 → 25.6, derby 0 → 16.9; showdown, duel, skateboard, 1v1, 3v3 and dunk about the same.

**Three faults, found frame by frame and reproduced headless on the hero, each fixed behind its own knob (0 = AF-1 exactly):**
1. `anim.inertialAllBones`: the 'guard' capture keys 7 bones and not the legs, so AF-1 kept no history for the legs while it played;
   the next clip that keys them (guard → guard step / run) got no offset and the knee jumped 32–62° on the switch frame. The other way
   (run → guard) the legs froze mid-stride, 55° off where a linear fade leaves them. Fix: history for every node any clip keys, and a
   bone the new clip does not key eases onto its bind pose.
2. `anim.inertialMinHalfLifeSec` 0.045 s: the half-life is 0.5 × the fade, 0.02–0.03 s on the fighters' 0.04–0.06 s switches, so two
   thirds of an 80° offset went in one frame (karate VS jab → run, forearms 55–58°). Chosen from 0 / 0.045 / 0.07.
3. `anim.inertialMatchVel`: the offset is a 3-D rotation vector starting at the old motion's velocity minus the new clip's (Holden).

**With the three fixes, hard pops a minute (off → fixed, two runs a side; "default build" = the fixes as defaults, no knob set):**

| Mode | Off (linear) | Fixed, knobs set | Fixed, default build |
|---|---|---|---|
| karate | 42.4 | 14.9 | 16.9 |
| karate VS | 31.8 | 17.0 | 17.0 |
| showdown | 23.3 | 14.9 | 14.9 |
| mixed combat | 19.0 | 16.9 | 12.8 |
| duel (wired by this lane) | 19.1 | 12.7 | 8.5 |
| skateboard | 21.2 | 4.2 | 4.2 |
| football | 4.3 | **17.0** (worse) | – |
| derby | 0 | **17.0** (worse) | – |
| 1v1 (one run) | 21.1 | **34.1** (worse) | – |
| 3v3 (one run) | 59.1 | 59.4 | – |
| dunk (one run) | 80.4 | 80.9 | – |

The recommendation this lane would have shipped (commit `fe7b6868`, never on the head): on by default in the six modes that measured
better (a new knob `anim.inertialModesOn` 1, 0 = linear there exactly), the global switch left at 0. Open for gameplay-clean: why
football and derby get worse, and a hit react → guard frame in showdown (thighs 66° in one frame, once in two runs) that looks like a
hard cut dropping a live offset.
