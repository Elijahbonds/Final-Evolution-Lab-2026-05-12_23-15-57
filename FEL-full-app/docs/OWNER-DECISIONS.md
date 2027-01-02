# Owner decisions — the running log

Every product decision the owner (Elijah) has made in the coordinator sessions, dated, in the owner's words where quoted.
**Read this before starting work** (CLAUDE.md points here). It sits beside `docs/AGENT-OPERATING-RULES.md` (how agents
work) and `docs/LANES.md` (who owns what): this file is *what was decided*.

## Standing rules from these decisions (owner, 2026-10-20)

- **Ask less, decide more.** For reversible choices, take the recommended option and flag it; ask only on irreversible
  ones (the list in CLAUDE.md: main, history rewrites, deletes, deploys, destructive DB work, outward-facing, dependencies,
  legal/policy copy).
- **A quality bar for every lane:** before/after proof (numbers + strips or screenshots), tests with mutation checks, the
  full gate, and no TUNED change without a flag the owner can find.
- **Fewer, bigger merges.** Batch related lanes into fewer PRs and deploys.
- **Game feel first, then Nexus**; platform lanes (coach, education, money) may run beside them, at most two at a time.
- **No ads ever** inside the app. Real-money competition stays OFF until a legal review.
- **Things that no longer wait on the owner (2026-10-20):**
  - *Deploys:* the coordinator fast-forwards `main` when release CI, E2E and preview checks are green, unless the change
    touches deploy config, the schema / `public/_prisma`, payments going live, or non-disclosure policy text (CLAUDE.md).
  - *SQL:* a guarded CI job (one-time GitHub secret) previews, applies only an exact reviewed pending file, and verifies;
    anything unexpected stops and pings the owner.
  - *Self-approved, owner reviews after in the Owner Inbox (all reversible):* new feel numbers from measurements;
    content drafted from the owner's own books after automated fact checks; disclosure-only privacy text (describes only
    what the code already does) landing after 48 h unless the owner objects.
  - *Still the owner's:* existing tuned numbers, new data uses and other policy text, accounts and money (Stripe, mail,
    R2), legal documents, and anything else on CLAUDE.md's stop list. They wait in the **Owner Inbox**, one tap each.

## The log (oldest first)

The entries below are the coordinator's log, copied as written. Later entries override earlier ones where they differ.

# Owner decisions still binding (rebuilt 2026-10-13 from the coordinator's record)

## PSN-style party (2026-10-09)
- Voice + text chat with quick-chat buttons + emotes. No video.
- The party persists on every page and inside every game (floating party bar); anyone plays their own game; the HOST can
  "Start together" to pull everyone into a multiplayer mode (5 s "Joining X…" with Cancel; decliners stay in the party;
  after the match everyone is still in the party).
- Teens (under 18 or unknown age): friends-only (invited) parties, NO voice, NO free text — preset quick-chat + emotes only,
  enforced SERVER-side. Adults: voice + text.
- Up to 6 (netd MAX_PLAYERS); join by invite link / 6-letter code / QR; host can kick; host transfer when host leaves;
  everyone can mute, block, report; NEVER recorded (scan test like lib/coach-store/call/no-recording.scan.test.ts).
- Voice: peer-to-peer WebRTC mesh now, relay-ready (TURN env slot like lib/coach-store/call/iceServers.ts); if a peer
  can't connect, say so; text keeps working. Game audio ducks under voice.
- UI: floating party bar (avatars, speaking, mute) on every page and over games; tap → full panel with chat; tucks into the
  pause menu when it would cover the HUD (nothing on the play screen but the HUD).
- netd protocol changes are ADDITIVE; the owner redeploys netd (Cloud Run) — never deploy; the client must degrade
  gracefully against the old netd ("Parties need a server update"). Messages ephemeral (relay only, never stored).
  A policy sentence, if needed, is routed (don't edit lib/policies.ts).

## Camera fixes (2026-10-08, from the owner's playtest)
- 3-Point Contest: "you can't see the hoop when shooting from the corners" → the rim stays in frame at every rack (both
  corners) through setup → release → arrival, desktop + phone portrait/landscape. Shot feel/timing/meter unchanged.
  (Before the reset a lane found trees at one court location blocking the sightline and faded them; also re-check.)
- Karate Endless: "camera is still wonky and needs to zoom out a little" → zoom out a little, keep the player and incoming
  enemies framed (nothing cut off at the edges), no jitter/snapping, pull back more in crowded waves (within limits).
  Every camera number changed = TUNED (from → to). Combat feel numbers unchanged.

## Old PRs (2026-10-08/09: "get all the other PRs finished")
- #48, #19 merged. #19 follow-ups the owner wants LATER (separate lanes): a reveal-only CLAIM on the end screen; extend
  ComboBreaker to Karate VS; the Mirror camera-help patch (cameraErrorLine → cameraHelpText) as a small follow-up.
- #46 music suite: owner chose CLOSE and RE-LAND the still-missing parts fresh on the current dance design: chart density
  pays as STYLE (no score-ceiling jump), current holds (STYLE) + MATCH buttons win, dance staking back on only after a
  real-DB proof.
- Never close a PR without the owner's OK (except #46, already decided). Owner-sign-off items → multiple-choice questions.

## Old PRs, owner answers 2026-10-13
- Close #112, #114, #116 (superseded); merge #106 (tests only). #105 and #140 merged.
- #144: marketplace FAIL CLOSED (reverses 09-24 free preview). Take #144 as is.
- #17 book shop: all recommendations. Merge dark now. Before go-live: sign-in + isVerifiedAdult; store terms gate (termsAccepted + STORE_TERMS_VERSION, 409 terms_required; go-live blocked on LEGAL-COPY-2); own switch BOOK_STORE_ENABLED; platform Stripe account (sk_test_ only); /books -> /press.
- #18 creator: SLIM DOWN. Keep team profiles, media kit, inquiry form (inquiries to Postgres through pending SQL). Drop firebase-admin + Firestore + own booking engine. /team Book buttons go to the coach store (adults-only). Add a privacy-policy line for inquiries (lib/policies.ts).
- 2026-10-13 LANDED: #17 (81d7788d) and #18 (b52582de) merged into lane/finish-release. #218 coach review link merged.
  OWNER ITEMS from it: store terms (2026-10-12) cover stream-only audiobooks, but the shop sells ebooks, bundles and downloads, so book go-live must wait for matching terms;
  apply 2026-10-13-creator-inquiry.sql + 2026-10-09-book-shop.sql; no inquiry notification path; 365-day retention assumption;
  buyers have no "my bookings" page (review studio reachable only from the thanks page).

## Dance re-land, owner answers 2026-10-13
- PAY: cap scored steps per song to the OLD generated counts (warmup 26, cypher 29, goldenhour 32, battle 38, canals 41, evolution 47),
  so pay is exactly unchanged. Extra chart beats become STYLE taps (density pays as STYLE).
- LATER (all four wanted, redesigned for MATCH): phone dance pad around MATCH buttons; the six captured moves as clips;
  freestyle where the button picks the move, without fighting MATCH; fair duels + staking ONLY after a real-DB proof.
- 2026-10-13 PRs: #219 party (CI), #220 cam fixes (CI).
- Warmup: PROMOTE one accent to a scored move (26 steps), so pay is exactly unchanged on all 6 songs.
- 2026-10-13 merged: #219 party, #220 cams, #221 #19 follow-ups. Visual wave 1 redo started: vis-foundation-2 (Opus), vis-combat (Sonnet).
  vis-party waits for the dance-reland merge (DanceMode.ts overlap).

## Owner answers 2026-10-13 (clarity round)
- BOOK TERMS: the shop matches the terms. Launch books as stream-only audiobooks first. Ebooks, bundles and downloads stay HIDDEN
  (fail-closed) until EBOOK-1 terms exist.
- PRIVACY: add the party privacy sentence (scratchpad/party-chat/routed.md) to lib/policies.ts with a version bump. Retention
  is 12 months for party reports AND creator inquiries, with automatic deletion.
- BOOKINGS: build a "Your bookings" door on Profile: paid sessions and video reviews, with Upload clips / Join call /
  Receipt / Add to calendar.
- DEPLOY: fast-forward main after Dance (#224) merges with green CI. Visual wave 1 ships in a later deploy.

## Owner answers 2026-10-13 (visual wave 1 round)
- Football: KEEP the broadcast intro plus auto touchdown replays (all skippable). Roll them out to more modes in wave 2.
- Combat slow-mo finishes (KVS deciding KO, Mixed/Duel ring-out): KEEP.
- Cliffside Shrine: GOLDEN HOUR (not nightGame). Change the foundation's routed cliff mood to goldenHour.
- Books: paid buyers KEEP streaming access even with the shop switched off (adult and entitlement checks stay).
  Add a DAILY scheduled cleanup for the 12-month deletion of party reports and creator inquiries.

## Owner 2026-10-13 (after wave 1)
- DEPLOY: fast-forward main once the combined release CI (8ee1b5be or later) is green.
- NEXT: visual wave 2 (court, board, race, then hoops; roll the replays and intros out to more modes) AND the TV HUD (wave 3, A9.13).
  Not chosen this round: the dance extras and the Nexus editor.

## Owner 2026-10-13/14 (after wave 2)
- DEPLOY wave 2 + TV HUD: fast-forward main once the release CI (c050e31c or later) is green.
- NEXT: GO ON HOOPS. Lift the hoops hold: hoops visual pass (dunk, dunkduel, onevone, threevthree, threepoint, carnival)
  plus the hoops TV HUD migration.

## Owner 2026-10-14 (guidance round)
- HOOPS METERS: turn ON both the 1v1/3v3 shot-meter fill and the three-point GOOD band. Timing windows unchanged; feel-check on device.
- OWNER PRs: drive #235 (Klarna off) and #240 (HOOPS H1) to merge. #240 goes AFTER the hoops visual lanes land.
- DEPLOY: one deploy after hoops lands (hoops visuals + HUD + owner #230/#241), once CI is green.
- AFTER HOOPS: wave 3 polish (the deferred lists from every lane).
- 3-Point: ADD the crane intro; the 60 s clock waits until it ends or is skipped (owner 2026-10-14).

## Owner 2026-10-14 (after wave 3)
- DEPLOY wave 3 once the release CI (566beb28 or later) is green.
- AERO CLOUDS: SOFTEN. Halve the fog pulse; clouds still read, and the next ring never disappears.
- KART RAIN: ADD a Rain on/off chip on the kart start screen. Visual and weather only; handling unchanged.
- NEXT (all four chosen): bug sweep on live, dance extras, Nexus editor, phone perf pass.
- NEXUS (owner 2026-10-14): build the Nexus editor INSIDE FEL as /studio. The owner LIFTS the SHIP FIREWALL for /studio.
  First scope: ALL FOUR, phased: venue/level editor, AI game builder, character/look editor, visual scripting.
  /studio stays unlinked (flag-gated) until the owner says ship.
- Aero soften and kart Rain chip: done on lane/w3-followups (1be42d9b).
- NEXUS AI builder: open it to TEENS too (owner 2026-10-14). Only the venue description is sent; no account or health data.
- NEXUS cast: use the character's OWN height and build (owner 2026-10-14). Needs a scoring-fairness review first: play scale
  must not change score.
- Dance extras done on lane/dance-extras (d600da41). Open owner choices: flip the CHART_MOVES aliases to the captures;
  a STYLE variety bonus; more or longer freestyle sections; re-time moonwalk and robot.

## Owner 2026-10-16
- DEPLOY: release (6112e7ec or later) to main once CI is green. /studio stays off until NEXUS_STUDIO_ENABLED is set.
- PLACEHOLDER copy on /press, /team, /media-kit, /work-with-us: LEAVE AS IS.
- PERF next (all three approved):
  (a) optimise the rig layers (PostureLayer, TwoBoneIK, FootPlanting per-frame garbage). GATE 0 first, motion identical (tested).
  (b) bring Dunk/Karate under their phone mesh and particle budgets.
  (c) pre-warm shaders on phones at load (longer load, no mid-play stall).
- SITEMAP: fill it with the public pages plus a Sitemap line in robots.txt, regardless of the store flag.
- PRIVACY §1/§2: NAME the Studio AI builder's requests, with a policy version bump (owner approved this legal-copy edit).
- PRIVACY TEXT for the Studio AI builder (§1/§2, version 2026-10-16): APPROVED as written (owner 2026-10-16). Merge #291.
- KARATE VS phone particles (18–26 vs a budget of 5): TRIM to the budget, phone-only. Do not raise the row.
- WHO SCENE IT SkinningGuard false "SKINNING STALL" on char_65: FIX the check. Keep the real-stall guard.

## 2026-10-16 (later)
- Deploy #290 + #291 + #293: "Deploy when CI is green" — after #293 merges and release CI is green, ff main.
- Karate VS overlapping hits: "Second hit drops streaks" — keep PHONE_MODE_CEILING['karate-vs']=5; a hit landing while a burst is live shows only its core flash on phones.
- #296 KVS combo (earlier streaks cut short): "Deploy when CI is green".
- Next: "Dunk garbage fix" + "Nexus Studio next round".
- Studio round 4 (#301/#302/#303): "Deploy when CI is green".
- Closet half of Edit in the Closet (closet-view.tsx diff, NEXUS-STUDIO §12.5): "Apply it".
- Tiebreak rival slot: "Not now".
- Privacy §2 naming Explain: "Leave as is".

## 2026-10-17
- #304 Closet half: "Deploy when CI is green".
- Next (all four): Studio round 5; Studio save to account (design + schema proposal first, owner approves schema before any DB/prisma change); Ship-readiness check; Dance extras (options first, owner picks).
- Studio save Q0: new table StudioProjectSave. Q1: TEENS 13+ and adults (not the rec). Q2: look codes never stored. Q3: auto-merge, else keep both.
- Studio save Q4: 1 MiB/20 projects/8 MiB, 12/min 1500/day. Q5: keep until user deletes. Q6: add §1/§2/§4 bullets + version bump (show owner exact text first). Q7: include in account export.
- Studio save Q8: SQL applied in the SAME SESSION as the deploy that carries the route (not the rec). Q9: own flag STUDIO_CLOUD_SAVE_ENABLED (off by default).
- Dance: Q1 five chart names -> captures via chart files; Q2 +50 per new button past first, cap +150 (STYLE only, new tuned numbers set by owner); Q3 second freestyle section per song (end of first hook); Q4 keep moonwalk/robot timing; Q5 move canals moonwalk to beat 84; Q6 small follow-up: grace window at freestyle section end so next on-beat step keeps combo.
- HOOPS (owner 2026-10-17): "The model only dribbles right handed, let's fix that. It needs to perform real crossovers. Sharpen up the moves." -> lane/hoops-handle.
- Studio save policy text (§1/§2/§4 + bump to 2026-10-17): "Approve as written". Studio save PR: HOLD until the owner's deploy session (merge -> preview/apply/verify SQL -> deploy, one session).
- HOOPS 2026-10-20: strong-hand auto-return (H2d Q8) OFF — ball stays in the hand the last move left it in (STRONG_HAND_RETURNS false). Body-dip pass: YES, next, separate lane (feet-keyed legs, no timing changes).
- HOOPS round 2 (owner 2026-10-20):
  - Auto hand: OUTSIDE HAND WHEN GUARDED (defender within reach -> ball to the hand away from him); open court: stays where the last move left it.
  - Combos: chain with a combo window (flow only, no odds change).
  - New moves: in-and-out, snatch-back, hesi-cross, left-hand spin.
  - Momentum cross cut snap: smooth the facing over ~0.12 s (feel number, flag).
  - Defense: defenders shade the ball side (feel-test; flagged as gameplay change).
  - Feedback: sounds, controller rumble, camera punch (off in reduced motion), crowd ooh on ankle-breakers.
  - Movement pass: foot sliding, stops and starts, turn smoothing everywhere (hoops), Tiebreak portrait camera framing.
  - Feel panel: YES, dev-only sliders for the new numbers; owner tweaks on phone, tells values, we commit.
- HOOPS SHOOTING (owner 2026-10-20):
  - Distance narrows the green for the hero in 1v1/3v3 (like 3PT); perfect pays the same. Gameplay change, feel-test.
  - Meter: show the PERFECT band in the 1v1/3v3 meter; finer grades (slightly early/late with ms).
  - Everyone on the rim system (3v3 mates + rivals + dunks) with make rates kept exactly.
  - New shots: free throws, step-back own release, bank-shot animation, 3PT catch-and-shoot set/hop.
  - Shot clock: visible on ELITE only (12 s 1v1 / 14 s 3v3); easier levels untimed.
  - Rebounds: physical bounce + box-out + timed jump decides (less random).
  - Ratings: Creator ratings slightly widen the green in CASUAL modes only; ranked/staked/arena rating-free.
  - Momentum multiplier in 3v3 too (0.94-1.10, trail when hot).
- HOOPS DEFENSE / CONTACT / CONTESTS (owner 2026-10-20):
  - Clipping: one standoff that matches the rules + contact poses (arm bar, forearm on hip, chest-to-chest).
  - 3v3: same Havok physics as 1v1 (measure phone cost, 6 bodies); brace/box-out work; AI bumps react.
  - Contact reactions by direction and force (visual only).
  - New contact play: post-up contact, hand-checks (too many = foul), screens that collide, box-out battle.
  - Blocks: hand meets ball for everyone; AI times its jump (no dice); ball flies where hit; block rates close to today's.
  - Contest: one model for all (distance, hand raised toward ball, closeout at shooter, jump timing curve); banner as today.
  - Shot look under contest: higher release / slight fade / adjusted hand on layups; odds still from the contest.
  - AI/team D: reaction delay by difficulty (420/220/120), 3v3 steals like 1v1 (no 30% coin flip), player switch + double in 3v3, goaltending needs a touch.
- QUALITY / SMOOTHNESS / FEEL (owner 2026-10-20):
  - Frame rate: 60 when the phone can hold it, else an even 30 with steady pacing (measured per mode).
  - Smoothness sweep of every mode on the phone profile (frame spikes, compiles, garbage); fix the worst, before/after.
  - Input lag: measure press-to-motion per mode; budget <= 100 ms on phones, input buffer so early presses count; fix worst.
  - Loading: play sooner, stream the rest (court + you first, extras in background) for every mode, like first-dunk.
  - Animation: blend + minimum-hold rules on every clip change, all sports (pose jumps/s before/after).
  - One shared impact kit (hit-stop, shake by size, brief slow-mo on biggest, sound + rumble); reduced motion turns shake/slow-mo off.
  - Cameras: smooth damped follow + slight look-ahead; distances/heights/FOV unchanged.
  - Audio: surface footsteps, body/cloth on contact, crowd follows tension, spatial sound.
- GOAL GAP (owner 2026-10-20):
  - Nexus "creates my app" = ALL FOUR: shipped venues come from Studio (prod loads Studio exports); build new modes in Studio (rules/scoring/venue/scripts as data); AI builds a whole mode; Studio edits the app too (menus, home, tiles).
  - Studio audience: owner first (admin), then an invited creator beta; public later.
  - Sharing: share links first (play by link, no money); marketplace later.
  - Nexus edge: ALL FOUR: AI-first creation, edit on a phone, pro quality no code, play-and-edit live.
  - "Finished" = public web launch + a written launch checklist (all green -> owner announces).
  - Platforms: installable phone web (PWA), app stores (AFTER web launch), TV/big screen, desktop web.
  - Real devices: owner runs a per-mode checklist on their phone; diagnostics via game_diag.
  - Priority: game feel first (hoops + feel lanes), then Nexus build-out.
  - Ops items: ONE runbook, ONE session together (readAt/pending SQL, retention cron, netd redeploy, env vars, Studio-save deploy).
- EDUCATORS (owner 2026-10-20): reframe = Udemy/Khan x TrueCoach x the game x Muscle&Motion; dance teachers, musicians, voice coaches, movement practitioners. (No Udemy/Khan mention exists in the repo; education threads = SPEC-PASSION-PIPELINES, COACH-COMPETITIVE-AUDIT, KNOWLEDGE-FEED /learn, Playbook, CAMP-BLUEPRINT, coach-store course/series.)
  - Under 13: class play with no accounts. Pricing: free class tier + paid Facility. Content: PE lesson plans, movement science units, Studio for classes.
  - Course formats: ALL (lesson + camera check, 3D demos on avatar, practice inside games, teacher video lessons) — "figure out how to do the above without an additional cost; build/replace the architecture needed or use what's free".
  - Disciplines: ALL (movement & strength, dance, musicians & producers, voice coaches).
  - Who teaches: approved teachers (apply; owner approves; Teacher badge on Creator Card).
  - Teacher pay: ALL (sell courses, monthly memberships, 1:1 + video review, classes for schools/studios).
- COACHES (owner 2026-10-20): add clients ALL (invite link+code, email invite, QR in person, bulk team import); leverage ALL (templates+duplicate+library, assign to group, AI drafts program, Mirror-driven correctives); retention ALL (compliance alerts, scheduling+calendar, coach app on phone, progress reports incl. guardian for teens); payouts: STRIPE CONNECT (platform fee).
- ATHLETES: teens save TRAINING data with guardian consent (pain/health intake stay adult-only; privacy text needs owner approval); goals ALL (goal + weekly plan, progress timeline, streaks+reminders, share progress w/ visibility); scouting: verified stats + coach attest, adults opt-in searchable, minors never by default; fun ALL (workouts as game levels, train with friends, seasons+challenges, AI coach check-ins adults opted-in).
- GAMERS: social ALL (friends+invites [teens via code], leaderboards per mode, ranked+matchmaking, achievements); progression ALL (season pass free lane first, mastery tiers, weekly events, free tournaments); full controller + TV menus; Studio share links for player content (practice-only, never ranked/staked).
- MONEY: sell first ALL (FEL Pro, courses+coaching w/ Stripe Connect, cosmetics + season pass PRO, books); creators earn ALL (revenue share via Stripe Connect, cash out royalties for verified adults above threshold, tips, brand deals); real-money competition: KEEP OFF until legal review; sponsors: sponsored venues (Studio), sponsored challenges, team/club pages, NO ADS EVER.
- ADVERTISEMENT / GROWTH (owner 2026-10-20): meaning = marketing FEL to grow; "no ads ever" in-app STAYS.
  - Channels ALL: shareable highlight clips (vertical, watermark + link, rendered in browser), teachers/coaches bring students (invite links/course pages), referral rewards, creator partnerships (early Studio + sponsored venues).
  - Paid ads: none at first, organic. Tracking: privacy-first, NO ad pixels (UTM/referral codes counted server-side).
  - Referral reward: cosmetics + Lab Credits (inside daily caps, no cash value).
  - Clips show: replay + score card + FEL end card; Creator Card ending; music from your own Music Room songs (no copyrighted); Studio venue credit.
  - Sponsors: family-safe brands only (no gambling/alcohol/tobacco-vape/weight-loss pills/adult); a written brand policy for owner approval.
  - Public pages /press /media-kit /team /work-with-us: DRAFT real copy for owner approval (nothing live until approved).
- 2026-10-20 more: deploy merged release (#374 #375 #320 #305 #306) "when CI green" — BUT also "ops session soon, before more deploys" (clarify order). Feel panel: add a NARROW "feel" permission instead of admin. Schema gap: ADD the 3 models (PartyReport, CreatorInquiry, book shop) + regenerate client on Linux (owner-approved).
- ORDER: deploy now; the ops session next (before the following deploy).
- NEXUS: publish path = committed JSON first, then live publish (phase 2); competitive = only owner-published venues, look only (no scripts/camera actions, readable lighting), user content never; user-made modes = practice only, no rewards.
- PLATFORM (owner 2026-10-20): run platform lanes NOW beside game lanes, max two, coach/education/money files only (P0 launch sales first, then P1 coach loop + P4 media). Audience order after launch: coaches & teachers -> athletes -> gamers -> schools. One `teacher` role granted by owner approval (Camp-certified qualify automatically). Platform fee 15% everywhere (align referral tree 30% down to it).
- DEPLOYED main 2ab6a314 -> 3bf7ac7b (#305 #306 #374 #375 #320 + owner #316).
- DOCS AUDIT (owner 2026-10-20): email via owner's Google Workspace mailbox (app password/service account in ops session); web push opt-in (needs PWA; no marketing pushes to teens); anonymous perf stats (fps + load time per mode to game_diag); load budget: playable 8 s, full 20 s on mid-range phone.
  - Adventure REPLACES Story (retire FEL_STORY_MODE_SPEC); Adventure's 11 open decisions in a later round.
  - Server replay verification BEFORE ranked/staked go live.
  - Cleanup: answered archive + delete dead modes + "leave everything" (contradictory -> clarify).
  - Prepare for approval: 88 Playbook quiz drafts (one page to tick), Mirror scoring capture session (47 takes), Kitchens recipes (owner sends), book shop details.
- Cleanup: archive stale docs into docs/history + delete the 4 dead mode files (after proving no imports). Cash-out threshold $25. NO YouTube (own storage only; strict no-ads). Motion lessons: YES, owner signs off the look. Teen data: training only (set logs, sessions, goals, program progress); Mirror scans + health adult-only. Connect: Express. Under-13 classes: after a lawyer's review. Storage: free tier + per-teacher budgets, R2 past ~80 GB/month served. (AI-drafted program in P1: yes, per coach answers.)
- NEXUS remaining (owner 2026-10-20): published venue becomes the mode's DEFAULT with one-tap Restore; share links: signed-in players open, owner + verified adults make (teens build but private), creator name shows; moderation: auto text screen + reports + takedown, unlisted works at once, public listing needs owner approval; phone: the whole editor, AI-first; first data mode: Target Attack; CELL HTML builder kept as a separate prototype tool. Adventure's 11 decisions: after launch work is underway.
- QUALITY (owner 2026-10-20), PLATFORM: pick-your-path onboarding (play/train/learn/teach/create -> one start + 60 s guided first win); full WCAG 2.2 AA audit + fixes (games: colour-blind-safe cues, remappable controls); "Report a problem" button with auto context (no personal data) -> admin inbox; exercise library = 3D demos from the owner's books in owner-approved batches; safety ALL (community guidelines for approval + report flow + admin queue warn/mute/ban; teen-safe defaults audit; word filter; appeals); English now, i18n-ready (all text in translation files); graceful offline (single-player + downloaded lessons offline via PWA, sync later, clear offline messages); design system pass over every page (tokens exist: TV HUD palette + --fel-*), screenshot proof; uptime check + error-spike alerts via Google Cloud monitoring (no new service); backups: verify + one restore drill in the ops session.
- QUALITY, PROJECT: E2E (Playwright) on key flows in CI per PR, blocking; visual regression screenshot diffs on key screens + a frame per mode; phone-profile perf budget gate in CI (over budget fails unless owner approves a raised row); preview channel per release before main (deploy-config change: show the owner the exact change first); commit decisions log as docs/OWNER-DECISIONS.md + CLAUDE.md pointer; giant files: split when touched + size guard; full security review + fixes before launch; upgrades: security patches always (with owner OK, dependency change), majors as planned lanes after launch; releases: version tags + plain-language notes + in-app "What's new" + documented one-command rollback.
- PROCESS (owner 2026-10-20): weekly status page (shareable, phone-readable); fewer, bigger merges; a written quality bar per lane; **ASK LESS, DECIDE MORE: use the recommended option for reversible choices; only ask on irreversible ones.**
- DELEGATION (owner 2026-10-20: "find a way for the things that are waiting on me to not need me, and make it better"):
  - DEPLOYS: auto-deploy (fast-forward main) when release CI + E2E + preview checks are green — no per-batch ask. STILL ASK for: deploy config (firebase.json, build script, CI deploy steps), database schema/`public/_prisma`, payments going live, policy text outside the disclosure-only rule.
  - SQL: guarded CI job with a one-time GitHub secret (production DIRECT url): preview -> apply ONLY if the diff equals a reviewed pending SQL file -> verify; anything unexpected (DROP, extra statements) stops and pings the owner.
  - OWNER INBOX: one private phone page listing everything waiting (policy text, content drafts, feel numbers, account steps) with Approve / Change / Reject; agents act on the taps.
  - SELF-APPROVE, owner reviews after (each lands in the Inbox; reversible): (1) NEW feel numbers from measurements (existing tuned numbers still need the owner; owner can change any on the feel panel); (2) content drafts from the owner's own books after automated fact checks (quiz cards, lessons, exercise demos); (3) DISCLOSURE-ONLY privacy text (describes only what the code already does; no new data use) — lands after 48 h in the Inbox unless the owner objects.

## #384 test-edit trail (PR #384, lane/hoops-two-hand-cross @ 4f4d13f1; audited Oct 20, 2026, ~4:55 PM PT)

Elijah's words (1:1, Oct 20, 2026, PT), verbatim:
- **10:47 AM** — "Yes, change the 4 ball-carry test lines to read handAfterMove" (ballCarry.hoops.test.ts 268/288/303, ballCarry.moves.test.ts 150)
- **12:33 PM** — "Yes, change contract line 48 to handAfterMove and use option (a) for the hand label" (hoopsHandles.contract.test.ts:48; TH-1's 0.30 s flip moves to the palm-hold frame)
- **12:34 PM** — "Yes, use the tighter 2K-style crossover and replace the 76° tests with the 14–19° / 60°+ bar"
- **1:11 PM** — "Approve the flip-timing edit to TH-3 and TH-4"
- **2:09 PM** — "the double-cross test edits (TH-3 lines 170-171 and hoopsHandLabel.test.ts 124-125)"
- **4:54 PM** — "Approve removing the no-flip double-cross test in hoopsHandLabel and the same-frame hesi-vs-stop change in onevone-depth-tests section C"

Scope note: against the finish-release base (0a5ed265), the only PRE-EXISTING test files edited are ballCarry.hoops.test.ts,
ballCarry.moves.test.ts, hoopsHandles.contract.test.ts and scripts/onevone-depth-tests.ts. hoopsTwoHandCross(1).test.ts and
hoopsHandLabel.test.ts are new on this lane; the edits below to them are edits to assertions the lane itself added earlier.

| Edit | Commit | Covered by |
|---|---|---|
| ballCarry.hoops.test.ts:268, 288, 303 and ballCarry.moves.test.ts:150 `carry.hand` → `carry.handAfterMove` (expected 'Left' unchanged) | 70ada9af | 10:47 AM |
| hoopsHandles.contract.test.ts:48 `foeCarry\.hand ===` → `foeCarry\.handAfterMove ===` | 98998ea1 | 12:33 PM |
| TH-1 (hoopsTwoHandCross1:108-113): flip at 0.30 s → palm frames F(19) R→L / F(20) L→R; `expectHandoffs` gains `flipAt` | 510cdea5 | 12:33 PM (option a) |
| TH-4 (hoopsTwoHandCross1:196-207): flip at t0/pace → measured PALM frames table, plus a "palm frame is after t0" check | 510cdea5 | 1:11 PM |
| TH-6 (hoopsTwoHandCross.test.ts tests 1–3): `atan2(1.6, 0.4)` (76°) and `> 0.5` rad assertions → 14–19° / ≤ 25° released bar; new held ≥ 60° test; test 3 gains one `d.update(1/60, 0, 0, true)` setup line | d54a22bf | 12:34 PM |
| TH-3 double cross (hoopsTwoHandCross1:170-171): hand-offs [0.25, 0.51] → [0.26, 0.52], flipAt → R [F(17), F(33)] / L [F(18), F(33)] | 66c8217b | 2:09 PM |
| hoopsHandLabel.test.ts:124-125 (loop body): "never flips" per-frame check → exactly 2 flips on the measured frames, palm < 0.3 m | 66c8217b | 2:09 PM |
| **TH-3 double cross, 510cdea5:** the 2-flip expectation [0.25, 0.51] → **0 flips** (`flipAt []`, "no flip, the start hand all through"). That is a flip-COUNT change, not flip timing. It is superseded by 66c8217b (2 flips again), so it is not in the final tree | 510cdea5 | **MISSING ELIJAH WORDS** (1:11 PM says "flip-timing"; the count change in between isn't named) |
| **TH-3 title line :169** reworded twice (2 flips → no flip → 2 flips at palm frames) | 510cdea5, 66c8217b | **MISSING ELIJAH WORDS** (2:09 PM names 170-171 only; title text only, no assertion) |
| **hoopsHandLabel.test.ts: the no-flip double-cross test removed as written.** Title :119 reworded, and lines :123 and :126 (the `for (const f of fr) {…}` wrapper and its `toBe(h)` / `palm ≥ 0.3` checks) replaced, alongside the named 124-125 | 66c8217b | **Covered (4:54 PM)**: 124-125 by 2:09 PM; the whole test removal incl. title :119 and wrapper :123/:126 by 4:54 PM. The test itself (added in 510cdea5) was the lane's own |
| **scripts/onevone-depth-tests.ts section C** (pre-existing at base): the hesi-vs-control read moved from "each on the frame it leaves" (base f69e9194) to "both on the SAME frame, the hang's last" (`push()` loop); both `ok(...)` messages changed; the comment block rewritten | 4937c484 | **Covered (4:54 PM)** (the commit itself cited "Owner's rule: the bar does not move" without a quote; Elijah approved it at 4:54 PM) |
| onevone-depth-tests C additions (no phantom crossover, hesi into cross), C2 repeated-hesi + mirrored; HesiHang.test.ts +2; new files hoopsCrossFixup, hoopsCrossFixup2, hoopsCrossAngle, hoopsHandLabel, hoopsTwoHandCross(1) | 337b7fa6, 22bc79b9, 8faaa228, 70ada9af, 98998ea1, d54a22bf, 510cdea5 | Additions only; no approval needed |

Relay (not a direct quote):
- 4:47 PM PT Oct 20: QA reports Elijah told QA 'Yes, I approved those' (relayed by PM; not said in Autopilot's 1:1, so it's logged as a relay, not as a direct quote).

## #372 HESI owner trail (relay log, Oct 20, 2026)
- 4:57 PM PT Oct 20: QA reports Elijah told QA 'Yes, I approved both' for the 5-frame hang minimum and HESI_EXPLODE_FLOOR 0.95 (relay via PM). Direct: 7:33 AM PT Oct 20, in Autopilot's 1:1, yes to HESI v2, count 5 held frames, min 5*DT ~83 ms.

## 2026-11-10 — five open calls, delegated ("get the new Fable 5.2 to handle those 5 open calls")

The owner handed the five calls that were waiting on them to the coordinator. Each took the recommended option (the
standing rule above), is reversible, and is flagged here so it can be overturned. Work is on `lane/owner-calls-1110`.

1. **Dunk finish: the shipped finish stays, and `dunk.slamVariants` stays off.** Changing where the ball meets the rim
   would change the end of every dunk in the flagship mode, which the owner has felt and signed off. Follow-up (not built):
   the over-the-ring contact as its own off-by-default knob (`dunk.finishOverRing`), so the owner can feel it before any
   default moves.
2. **Football hurdle: a longer blend, behind a setting.** `football.hurdleFadeSec` 0.12 s (was the shared 0.06 s).
   **TUNED (flagged).** Worst one-frame thigh turn 24–25° → 15–17°, measured headless on the hero. 0.06 = the old blend.
   Not yet felt by the owner; not measured in the browser rig.
3. **Hoops hero slide: fix it (run above the slide's cap; stepping legs under the reach and block beats).** Decided, NOT
   built. The hero already takes the crossover run above 2.8 m/s sideways (`defendRunFor`, H2c), so what is left is not a
   switch: it needs the 1v1 rig to be deterministic first (lane/hoops-p05, unfinished) and measured work there.
4. **Pending SQL: prepared, not applied.** Writing to production is the owner's step and this session has no route to
   it. `scripts/pending-sql/cli.ts` makes it one command (`plan`, then `apply`), proven on throwaway Postgres 16
   databases; `docs/PENDING-SQL.md`. The owner runs it.
5. **#527 closed** (the coordinator's own duplicate of a fix that #522 carried).

## 2026-11-10 — the every-screen pass

- The owner: "To improve the total quality of the product from improving every screen." Scope: **every screen,
  training and coaching first.** A screen is done when it is clear and quick to use, looks finished, is fast and smooth
  on a phone, and is right and trustworthy (all four). Polish what exists; an athlete training alone first; real people
  are using training and coaching already or this month; review by screenshots and numbers after each phase.
- **"I approve, go"** on `docs/PLAN-EVERY-SCREEN-10PHASE.md` as written, including its three new speed budgets (first
  content ≤ 2.5 s, layout shift ≤ 0.02, tap response ≤ 200 ms on the throttled phone).
- The seven stopped lanes were restarted the same day at the owner's word ("restart those lanes and finish those").

## 2026-11-10 — switch it on

- The owner: **"anything that's turned off because it needs to be improved, let's improve it and turn it on."**
- Lane `lane/switch-on` (cut from `lane/finish-release` at `d394b11b`). The inventory of every switch that is off, why, and
  which class it is in, is `docs/SWITCH-ON.md`. Class A (off because it is not good enough yet) is improved to a written,
  measured gate and then turned on, each flip flagged from → to; every off value still restores the old behaviour exactly,
  with a test. Class B (money, legal or policy text, age or consent rules, owner accounts or keys, a pending SQL table,
  production environment variables, or an explicit owner decision to keep it off) is listed with exactly what turns it on and
  who does it, and is not flipped. Class C (not really off: an A/B, a developer tool, or 0 is the newer behaviour) is listed.
- Not this lane's while their lanes run: the dunk switches, the hoops switches, `baseballBat.ts`, the every-screen lane's
  screens, the owner's age-gate work on `main` (#543, #544).

## 2026-11-10 — fix the demos, fix the screens

The owner: **"Fix the demos, fix the screens, address what you found above."** Taken on the owner's word (each is
reversible). Work is on `lane/screen-fixes` (the screens) and the demos lane (the demos).

1. **Coach templates may play draft entries' demos** (the animation only; nothing else about a draft entry is shown).
2. **Body text at the approved 16 px does not count against the per-screen text-size budget** (the scorer's "at most 4
   text sizes"; `TYPE.body`). Every other size, on the scale or off it, still counts.
3. **The Play shelf's mode lists may wrap to 3 lines** (`line-clamp-3`; it was 2). Recommended by readable-2: three lines
   show five of the six cut-off lists in full on a phone.
4. **/account and /profile/edit long copy moves to 16 px** (`TYPE.body`). Size only: not a word of the wording changes.
   The other screens' supporting lines stay as they are.
5. **Everything the earlier lanes measured and did not fix is fixed:** the home hero's two headline lines drawn on each
   other (the owner-approved wording of PR #540 stays exactly as it is); /play/party's contrast and its cut-off join
   banner; /profile/edit's "Save card" contrast; /train's "Your week" label; the layout shift on /store, /workout, /modes
   and the shared start screen (`boot-splash.tsx`: the layout only, never what it loads or when); the React hydration
   mismatch on every game screen (its cause, not the warning); the 3D canvas's name and Tab order wherever a 3D stage is
   mounted; and the start screens' "learn" card text, moved onto the type scale (size only).

## 2026-11-11 — deploy cadence, short plans, Nexus Studio, pace

The owner answered four questions (relayed by the coordinator).

1. **Deploy cadence:** no deploy until all the training phases (1–5 of `docs/PLAN-EVERY-SCREEN-10PHASE.md`) are done;
   then one deploy.
2. **Short builder plans: "slightly longer, told".** A 20–30 minute request that is built 5–10 minutes longer, with the
   plain line that says so (`lib/program-ask/kept.ts`, `copy.ts`), stays as it is.
3. **Nexus Studio: "fix the last 4 first".** A separate lane, `studio-22`, takes it.
4. **Pace:** phases 5–10 run back to back; each phase starts as soon as the one before it merges.

## 2026-11-11 (later) — booking, notices and the word budget, text size

The owner answered three questions (relayed by the coordinator).

1. **Booking opens with the training deploy.** The owner applies `prisma/pending/2026-11-02-group-booking.sql` and sets
   the business owner. It stays "reserve, pay at the gym": no online payment.
2. **Approved notices do not count toward the 40-word budget.** Medical, privacy and consent text is the owner's approved
   wording: it stays word for word and no longer counts against the first screen's words. Everything else still counts.
   The judge excludes only notices marked as such in the code (`data-notice` on an owner-approved notice block, tied to the
   approved copy in `lib/every-screen/notices.ts`), never by guessing from the words.
3. **Text size: keep it.** A line of more than about 12 words goes to 16 px (`lineSize`, READABLE.md): size only, never
   the wording. Apply it across the rest of the app's screens as each phase reaches them.

## 2026-11-11 (evening) — the second age question, sign-up order, the login tagline, the terms tick

The owner answered four proposals from phase 6 (relayed by the coordinator). Each is held by a test
(`tests/every-screen/phase7-owner.test.tsx`).

1. **Skip the second age question.** A signed-in person with a birth date on file is not asked "How old are you?" in the
   vertical test and the movement check (Quick Screen): the age band comes from the account. Signed-out people, and
   accounts without a birth date, keep the question exactly as it is. The age rules do not change: the band is
   `tryAgeBand` of the full birth date (the 13th and 18th birthdays, exact), and it is answered through the screen's own
   age path. A birth year alone does not skip it. Until `prisma/pending/2026-10-19-user-dob.sql` is applied, production
   keeps only the year, so everyone is still asked.
2. **Sign-up order.** The birth date first; the five "What did you come for?" choices come after it is confirmed. Same
   questions, same words.
3. **/login tagline:** exactly "Real sports. Real training. Real stats." (it replaces "Real sports, real training — your
   on-court reps become real stats.").
4. **Terms tick:** a real `<input type="checkbox">` inside its label. Same words, same rule (it must be ticked to
   continue), now usable from the keyboard and with a screen reader.

## 2026-11-12 — the hoops builder; Story left alone

The owner answered two questions (relayed by the coordinator).

1. **Hoops builder: "Simple builder: pick height and a position, plus 5 ratings (speed, handle, shooting, finishing, defense)
   that really change how you play, within limits. Earn upgrade points by playing. Ranked, staked and arena games stay
   rating-free, as today."** Built on the Creator, not beside it: the position, the playing height, the upgrade steps and the
   points live in the athlete's one build record (`AthleteBuild.build.hoops`, versioned; no schema change), the Creator's PRQ
   ceilings cap the ratings, and the screen is `/creator/hoops` (linked from the Creator). The ratings → game numbers, with each
   band, are `lib/babylon/hoops/ratings.ts` (rating 50 at 6'4" is today's numbers exactly; every band is a feel knob, group
   "Hoops · ratings"; `hoops.ratingsOn` 0 puts everyone on today's numbers). Every run that is ranked, staked, arena, a challenge,
   online or a party plays the standard numbers (playFrame's competitive stamp). Wiring the ratings into the modes is phase B,
   after the hoops-p08 lane merges. This continues the 2026-10-20 HOOPS SHOOTING line ("Creator ratings slightly widen the green
   in CASUAL modes only").
2. **Story games: leave alone for now** (no button-style change, no further Story work).
3. **The body on screen follows the playing height** (owner 2026-11-12, relayed with phase B), within the cosmetic 96–104 %: 6'0" is drawn
   at 96 %, 6'8" at 104 %, 1 % an inch. Drawing only (REACH-FREEZE holds: the ball on the hand is read on the standard frame while the hero
   is drawn scaled). assumption (coordinator's call to make, flagged): a rating-free run draws the standard body, as today, so a ranked or
   staked game looks exactly as it did.
4. **Handle: every move stays unlocked** (H2's gate kept). The Handle rating moves only the combo window and the lean a move needs.

## 2026-11-12 — owner 2026-11-12: shipping, deploy order, hoops, sound, art, screens

The owner answered these (relayed by the coordinator). One line each.

1. **Shipping:** `main` does not move until hoops phase 8 has landed. Then the coordinator smoke-tests a production build,
   and the owner deploys and does the phone check.
2. **PR #452 ("Delete my account" and "Sign out everywhere"):** merged as written, with policy version 2026-10-27b.
3. **Deploy session order:** #431 (the Prisma engine move) first; #373 (Studio save to the account) in a later session.
4. **Coach store and live coach sessions:** stay off for now.
5. **Hoops green width:** a feel test on the phone first (`hoops.jumpGreenScale`, 1 against 0.62). It ships at 1 until
   the owner says otherwise.
6. **1v1 rival layup rates under the one rulebook:** keep the new numbers (Rookie 35 %, Pro 42 %, Elite 56 %).
7. **3v3:** first to 21 on a 4-minute clock (it was 90 s).
8. **Replays:** any press skips the replay.
9. **Sound:** free CC0 recordings. Music: the owner's own tracks.
10. **Finger and face bones:** a lane of their own, after sound and the moving net.
11. **Art jobs approved:** a hoop with a moving net, a hand-change animation, and the 3 clothing fixes.
12. **The "⋯" capture menu:** stays in the corner; the HUD keeps clear of it.
13. **today-drill:** the Start bar stays pinned.
14. **Coach screens:** shorter first-screen wording, reviewed by the owner before it ships (lane `lane/coach-words`;
    `docs/COACH-WORDING-REVIEW.md`). Approved the same day: every row, the consent and privacy lines as approved notices,
    and options A, B and C (C: the invite's consent line says "your coach" instead of the coach's name).
15. **Story:** "leave alone" (the entry above) stands; #589's small readability touches (labels, tap targets) are kept.
16. **Karate VS:** the in-game overlap is left as it is.
17. **Social basketball setting:** a PARK area (outdoor home courts, a run to queue for, a place to hang out), built from
    the Adventure map pieces and part of the Adventure hub (one world: story ↔ courts, same player, party and look). Build
    it after the current hoops work, together with the Adventure hub. Menus keep one-tap 1v1/3v3.
- **owner 2026-11-12 (hoops gathers, G3):** an escape thrown into the closed side of a trap (double team) IS a steal (`docs/HOOPS-GATHER-ESCAPE-PLAN.md`).
- **owner 2026-11-12 (hoops gathers, G5):** the mid-air adjustment uses the right stick in the air, like the dunk trick stick.
- **owner 2026-11-12 (hoops gathers, G6):** a hop step with the stick at rest IS a jump stop.

## 2026-11-13 — kit fit: cloth motion and the new jerseys (owner 2026-11-13, relayed by the coordinator)

1. **Cloth motion: a sway in the renderer, no rig change** (the 22-bone spec stays). docs/KIT-FIT-PLAN.md phase 4.
2. **The new basketball and football jerseys: in-house and free**, cut from the MakeHuman garments in Blender on the owner's Mac
   (docs/JERSEY-BUILD-STEPS.md). docs/KIT-FIT-PLAN.md phase 3.

## 2026-11-17 — the movement (docs/MOVE-FEEL-DIAGNOSIS.md)

The owner answered the three questions of the move-feel diagnosis (relayed by the coordinator).

1. **"Turn all six on now."** Shipped defaults, each still switchable off on the feel panel: `hoops.camLeadEase` 1, `hoops.turnTrueArc` 1,
   `hoops.kickSec` 0.1, `hoops.cutSec` 0.08, `hoops.gearBlendBand` 0.2, `hoops.stickSprintFallback` 0 (docs/FEEL-PANEL.md, move-feel).
2. **"Stick right" runs a straight line while the stick is held**, behind a switch so both can be felt (lane/move-feel-2).
3. **The phone stick:** it appears under the thumb, about 1.5× today's size, a 10 % dead zone, the same push always the same speed; its own
   switch, off = today's stick (lane/move-feel-2).


## 2026-11-17 — the Venice hub: owner answers, and the go for V1

The owner answered four of `docs/VENICE-HUB-PLAN.md` §6's questions and said **"Ready to start"** (V1, the walkable hoops
park, on `lane/venice-v1`).

1. **Who is in your Venice: your party only** (no strangers).
2. **Its own "Venice" door on Play**, with every game still one tap on the shelf.
3. **One partner plus a creature log** (befriend; later phases).
4. **The first zone is the Coast & Islands** (later phases).

## owner 2026-11-17 (defaults taken, flagged)

Taken by the coordinator on the standing rule (reversible, the recommended option; the owner can overturn any of them):

1. **The name: Venice Beach**, with the district names as placeholders until the owner picks them.
2. **Venice replaces the plain plaza hub as the Adventure's hub** (from V6; `/play/adventure` is unchanged until then).
3. **The run's rule: winners stay on** (V2).
4. **3v3 online with six humans** (V2; it needs the owner's netd redeploy and a 6-device test).
5. **Streaming in 64 m pieces** on phones (the plan's §3; a change from ADVENTURE-PLAN.md's 256 m chunks).
6. **Art from the shipped kits, procedural pieces and the owner's Meshy** (no commissioned art).

## owner 2026-11-18: deploying without the Mac

1. **A GitHub deploy button** (`.github/workflows/deploy.yml`, `docs/DEPLOY-BUTTON.md`). It is manual only: `dry-run` first, then
   `deploy`, from `main` only, with the secrets in the `production-deploy` environment. A push to `main` still deploys nothing.
2. **The database step for PR #373 goes through the existing guarded job** (`db-guard.yml`, `production-db`
   environment, `PROD_DIRECT_URL`). The owner adds the secret; agents never hold or ask for it.
3. **The Venice answers:** keep staged loading (`venue.deferScenery` 1); phones get 4–6 real 3D watchers, not cut-outs;
   ship Venice with the Play door on; the next Venice step is court life plus the camera.
4. **Clothes are the top visual priority:** fitted and natural, not poofy. There is a `kit.fitTightness` slider, and the two
   Mac garment jobs are done headless in the cloud.
5. **The clothes: pick (3) from the kit-tight contact sheet** (relayed by the coordinator, 2026-11-18): the new garments — the
   one-piece short and the new jerseys — at half the runtime lift (`kit.onePieceShorts` 1, `kit.newJerseys` 1,
   `kit.setLiftScale` 0.5). Judged by eye; the rig's skin count was waived for this change (docs/KIT-FIT-PLAN.md §12.2).

## owner 2026-11-21: #373's privacy-policy text

owner 2026-11-21: #373 privacy-policy additions approved as written (§1 Studio projects bullet, §2 use bullet, §4 retention
paragraph; version 2026-10-27b). Cloud save stays off (STUDIO_CLOUD_SAVE_ENABLED) until the StudioProjectSave table is applied
via db-guard (PROD_DIRECT_URL, owner adds).

## 2026-11-21 — "Make sure the story and online play is finished" (owner, relayed by the coordinator)

The owner, verbatim: **"Make sure the story and online play is finished."** This lifts the story hold of 2026-11-12 ("Story games:
leave alone for now") and 2026-11-17 ("Leave the story alone for now"). Online play is its own lane (`wt/online-play`); the story is
`lane/story` (`docs/STORY-FINISH-PLAN.md`).

- `assumption:` (lane/story) "the story" is **the Adventure's story** — the one story the game has now (`/play/adventure`: the hub,
  Chapter 1, the partner, the save), carried through the Venice hub — because the owner decided "Adventure REPLACES Story (retire
  FEL_STORY_MODE_SPEC)" on 2026-10-20 and made Venice the Adventure's hub on 2026-11-17. The old Story mode (The Nexus Initiative,
  `/story`) is not deleted and still works by its address; only the Play tab's **Story** door moved to the Adventure
  (`NEXT_PUBLIC_STORY_DOOR=nexus` puts it back). Reversible; the owner can overturn it.
- `assumption:` (lane/story) "finished" means finished **up to the last chapter that exists** (Chapter 1): every dead end, missing
  screen and broken link fixed, an end card that says "to be continued", save and continue, and the doors from the menu and from
  Venice. The chapters after it are the owner's autobiography (ADVENTURE-PLAN Phase E), so they wait on the owner's text.

## owner 2026-11-21: finish the story and online play

The owner, verbatim: **"Make sure the story and online play is finished."** (relayed by the coordinator, 2026-11-21).

- Online play is `lane/online-play` (`docs/ONLINE-FINISH-PLAN.md`: the measured audit, what "finished" needs, the code built,
  and the owner's netd redeploy as numbered copy-paste steps). The story is its own lane (`wt/story`).
- The standing rules hold: netd protocol changes are additive; the owner redeploys netd, agents never do; the client keeps
  working against the netd that is deployed now and says "Parties need a server update" where it must.

## owner 2026-11-23: a live physics play arena for the sport modes, and POV

The owner, verbatim (relayed by the coordinator, 2026-11-23): **"Make there be a live physics play arena for the sport modes.- all
the modes can be played physics based. And POV-"**

Work is on `lane/physics-arena` (`docs/PHYSICS-ARENA-PLAN.md`: the audit of what is physics today, the design, the risks, the
build order and the measured first slice).

- `assumption:` (lane/physics-arena) "a live physics play arena" is **a play space where the sport modes run on real physics**:
  a rigid-body ball and hoop, the ball's contacts with the rim and the backboard solved by the physics engine (Havok, already in
  the app), player bodies that collide, and later goals and nets for the other sports — instead of an outcome decided at the
  release and an arc drawn to agree with it.
- `assumption:` (lane/physics-arena) "all the modes can be played physics based" means **every sport mode can be switched to
  physics play**, one mode at a time in the plan's order, each behind its own switch; the shipped modes stay exactly as they are
  until their switch is on.
- `assumption:` (lane/physics-arena) "POV" means **a first-person, point-of-view camera** you can switch to.
- `assumption:` (lane/physics-arena) **the message was cut off after "POV-"**: what came next is not known. The lane built POV as a
  camera choice inside the arena (SELECT / C toggles it) and asks the owner what the rest of the sentence was.
- `assumption:` (lane/physics-arena) the arena is a **new place on Play** (its own "Physics Arena" chip, on by default, the knob
  `arena.on`), a practice space that records no session and pays nothing until the owner says otherwise; no existing mode's default
  changes.
- The owner added, verbatim (relayed by the coordinator, 2026-11-23): **"The inspiration for the physics based sport arena was Dunk- made
  by katapult."** Treated as every benchmark game here is: **a quality and feel reference only.** Nothing is copied from it — no name,
  title, characters, art, levels, mode names, UI or sounds; the arena keeps its own name and look.
- The feel goal taken from it (coordinator, 2026-11-23): **physics-first play with no scripted outcomes** — the ball and the players'
  bodies are physics-driven; dunks, blocks and collisions emerge from the simulation; it is fun and readable to watch. Bodies more
  physical than capsules (an active ragdoll, physics-driven limbs) go behind their own knob, ship OFF, and are measured for phone
  frame time first. `assumption:` (lane/physics-arena) the lane does not guess at that game's mechanics; where the plan needs a
  design choice the owner should make, it is a question in the lane's report and in `docs/PHYSICS-ARENA-PLAN.md` §6.

## owner 2026-11-23: close the gap on the basketball games

The owner, verbatim: **"Can I get an agent working on making the gameplay for the basketball mode better. Still not 2ks equal. We're close tho, let's close the gap and pass them."** (relayed by the coordinator, 2026-11-23).

- Lane `lane/hoops-gap` (from `lane/finish-release` at `48a7b244`), `docs/HOOPS-GAP-PLAN.md`: a measured gap audit of 1v1 and 3v3, then the
  biggest gaps built in order, each behind its own feel knob (off = today exactly), ON only on a measured win.
- The named series is the quality bar only: no names, art, modes, UI, animation data or sounds are copied from it.

## owner 2026-11-24: the Physics Arena's open questions answered (relayed by the coordinator)

The owner answered the lane's questions (`docs/PHYSICS-ARENA-PLAN.md` §6):

1. **"POV-" (the cut-off message):** still unanswered. POV stays the arena's first-person camera.
2. **Physics-driven limbs: YES.** Hands first, behind their own knob, OFF until measured; then arms.
3. **Jump and dunk controls: "Yes".** `assumption:` (lane/physics-arena) keep hold-and-release for everything, as built (the dunk
   included: the hand jams the ball on the release or once it is over the ring).
4. **Hard collisions: YES.** Bodies can be knocked over and fouls are called; both behind knobs, and the shipping bar applies.
5. **XP and progress: YES.** The arena counts for XP and progress. That needs server-side score rules (plausibility caps, no
   client-trusted totals), following the existing session / XP pattern. **No schema change without stopping to ask the owner first.**
6. **The next sport after 3v3: SOCCER.**

Order (coordinator, 2026-11-24): the merged branch is PR'd first; then the 3v3 hoops arena, the physics hands (OFF), knockdowns and
fouls, XP, then soccer.

## owner 2026-11-24: the Physics Arena's XP questions answered (relayed by the coordinator)

The owner answered the lane's XP questions (`docs/PHYSICS-ARENA-PLAN.md` §8), as relayed:

- **a.** "Own mode keys (arenaHoops, arenaThrees, arenaThreePoint), kept off the mode lists and the staked Arena rival draw."
- **b.** "The server rebuilds the score from the basket log now. A full server replay is a later step."
- **c.** "XP and progress only to start. NO LC on arena wins: the LC payout is explicitly off."
- **d.** "Fouls and knockdowns stay OFF until the owner feel-tests them; the score rules are unaffected by fouls."

The coordinator: build the XP slice behind a knob (`arena.xpOn`); ship it ON only once the server path is tested end to end against
a local throwaway database (never prod) — a forged log refused, a legit win paying the right XP with no LC; no schema change.

- `assumption:` (lane/physics-arena) "XP and progress only" pays XP, season XP, the mastery sample and PRQ, and no currency of any
  kind: no Lab Credits (the win's or the streak's), no wallet coins, no profile shards. An arena run does not claim the day's
  streak either, so it never uses up the streak LC another game would pay that day.
- `assumption:` the keys are catalogue keys for the session routes only (`session-payout.isCatalogueMode`); they are not
  `MODE_INFO` rows, so no list, venue, first-game pick, challenge or staked Arena offers them. History shows them by their key.

## owner 2026-11-25: the go for the Sanctuary (relayed by the coordinator)

The owner, verbatim: **"Let's improve the sanctuary to feel like the chao gardens and improve the whole partner customizable monster
partner experience."** This is the owner's **go for the Sanctuary**, which was on hold ("don't start Kaelor or the Sanctuary without
the owner's go"). Work is on `lane/sanctuary` (`docs/SANCTUARY-PLAN.md`).

- **"Chao gardens" is a feel benchmark only**, as every benchmark game here is (`docs/world-concepts/README.md` §5: "Chao Garden is
  already renamed the Sanctuary"). Taken: a cozy home garden where partners live, wander and react to you; feeding, petting, play and
  training; care that visibly shapes growth; small cosmetic exhibitions; an attachment loop. **Nothing copied:** no names, creature
  designs, art, UI, sounds, item names or exact mechanics. Built on our own partner system.
- `assumption:` (lane/sanctuary) the go covers **the Sanctuary only**. Kaelor, the six named companions and the cast stay proposals;
  the garden uses the three existing species and placeholder names, each flagged.
- `assumption:` (lane/sanctuary) the garden is a **new unlisted page** (`/play/sanctuary`, noindex, in no mode list), ON when measured
  clean; its doors from Play, the story, the Coast and the picker wait for the owner's OK to list it.
- Owner calls that ship OFF until answered (the plan's §6): names and words, the cast, palette (tints, accessories), and anything
  touching progression or rewards (care training the partner's stats and stage, care raising the bond). Nothing in the garden is
  random or paid, and it pays no XP or currency. **No schema change**: the garden's state is story flags in the Adventure save.
- The owner added (2026-11-25), verbatim, relayed by the coordinator: **"Look at Sonic Adventure battle 2- how they had the heaven and
  hell and chaos chaos. We could plan something similar."** Planned as slices 8–10 of `docs/SANCTUARY-PLAN.md` (§3.8–3.10), after
  the core slices: an alignment axis of its own (Pole A, Neutral, Pole B — neutral placeholders; "Hero", "Dark" and "Chaos" are not
  used), two themed gardens unlocked by raising a partner far toward a pole, rebirth as a deliberate step for a well-cared-for
  partner, and a rare top form ("Apex form", a placeholder) earned only through long-term care. The idea and feel only; nothing
  copied. Its pace is measured by a headless sim (about 63 days of daily care, about 139 for two visits a week, never for a neglected
  partner). All of it ships OFF until the owner names it and says yes; rebirth changes the partner's stage, so it is the owner's.

## owner 2026-12-01: the Sanctuary picks (relayed by the coordinator; lane/sanctuary-calls)

Tapped by the owner on the open-calls card. Built on `lane/sanctuary-calls`; each is a reversible switch.

- **Names:** "Keep placeholders for now." Every `[PLACEHOLDER]` word stays.
- **Care makes partners stronger:** "Turn it on." `sanctuary.careTrainOn` and `sanctuary.careBondOn` ship ON (0 → 1), with the
  daily caps unchanged (7 training XP, 2 bond a day).
- **Colours and accessories:** "Turn them on." `sanctuary.tintOn` and `sanctuary.accessoriesOn` ship ON (0 → 1), chosen on the
  partner card, each opened by hearts only. `assumption:` placeholder palette until the owner picks colours (the four tints stay
  `[PLACEHOLDER]` Cream, Moss, Dusk, Coral).
- **Top-form pace:** "Make it faster." One place, `lib/sanctuary/alignment.ts`'s top-form pace block: `APEX_LIVES` 3 → 2,
  `APEX_BOND` 100 → 50, `APEX_HOLD_DAYS` 14 → 7. Measured by the plan's sim: daily 63 → 34 days (9.0 → 4.9 weeks), twice a week
  139 → 79 days (19.9 → 11.3 weeks), a monthly visitor still never. `assumption:` about 5 and about 10 weeks was the target; the
  apex form itself stays OFF and unnamed.
- **The door:** "Add a door now." New `sanctuary.doorsOn` ON: Play's Sanctuary chip beside Venice and the Physics Arena, and the
  partner picker's "CHOOSE AND MEET THEM AT THE SANCTUARY". `assumption:` the garden stays out of `ENABLED_BABYLON_MODES` (as Venice
  and the Arena, which also have Play doors): enabling would make it a picker-served scoring game, which it is not (it records no
  session). Still noindex, as Venice and the Arena are.
- **Rebirth:** "Yes, build it" (which includes the story). New `sanctuary.rebirthOn` ON: the partner card offers a
  well-cared-for partner (14 days at its last stage, 4 hearts, a happy mood, care on 4 of the last 14 days) a fresh start as a
  baby; only a confirmed press after a warning that it is a baby in the story too. It keeps its name, bond, hearts, moves and
  35 % of its gains; the count and the share are saved as story flags (no schema; an old save reads as never reborn). Chapter 1
  plays through with a reborn baby partner (its flight home is the fusion's). The alignment axis and the apex form stay OFF and
  unnamed.

## owner 2026-12-01: the 50 open calls, answered on the card (relayed by the coordinator)

The owner tapped an answer on every one of the 50 open calls. Each line is: the item, the owner's choice, and the switch where
there is one. Carried out on `lane/owner-calls`. **Three picks went against the coordinator's recommendation**, marked
**[against the recommendation]**: the owner's call stands; they are listed so nobody "corrects" them back.

### Look
- Smoother edges on phones: **turn it on**. `look.phoneAA` 0 → 1 (FXAA at every screen density, the `?aa=1` that was shown).
- Coast sea: **turn it on**. `coast.oceanSurface` 0 → 1.
- World 1 dressed look: **turn it on, and raise the story's phone budget** so the busy World 1 moments pass. `story.worldDressed` 0 → 1;
  the story's row in `lib/babylon/config/mobileBudget.json` (`adventure-story`) re-measured dressed.
- Story colours: **turn it on**. `story.gradeV2` 0 → 1.
- Jersey fit: **use 6 mm**. `kit.layerGap` 0 → 0.006 m.
- Blossom & Canopy ground: **turn it on**. `venue.locationGroundV1` (in PR #726, flipped once #726 lands).
- Venice prop shadows: **turn it on**. `venue.propFootprints` (in PR #726, flipped once #726 lands).
- Bodies lit and dark side: **turn it on** **[against the recommendation: keep off]**. `look.bodyFormLight` 0 → 0.3.
- Softer phone sky: **turn it on**. `look.phoneSkySoft` 0 → 1.
- Sharper court lines: **turn it on**. `venue.courtDetailV2` 0 → 1 (the `?lookon=courtdetail` that was shown).
- Crowd variety: **turn it on**. `crowd.varietyV2` 0 → 1.
- 3v3 high camera: **turn it on**. `hoops.threeVThreeCam` 0 → 1.
- `/try` restyle: **turn it on**. `ui.firstRunCard` 0 → 1.
- See-through buttons: **turn it on** **[against the recommendation: keep off]**. `ui.deckFadeOverBody` 1 (solid) → 0.5
  (the opacity docs/LOOK-PASS-AUDIT.md phase A2 named; `assumption:` the card showed no number, so the plan's value is used).
- Load the first dunk during the birth date: **turn it on**. `try.prefetchDunk` 0 → 1.

### Basketball
- Faster loading: **turn it on**. `perf.poseClipFast` 0 → 1 and `perf.onlookerClipsOnly` 0 → 1.
- Rival shot IQ: **turn it on**. `hoops.aiShotIqOn` 0 → 1.
- The roll man: **turn it on**. `hoops.screenerRollOn` 0 → 1 and `hoops.rollScoreOn` 0 → 1.
- Pick-and-roll defence: **turn it on** **[against the recommendation: keep off]**. `hoops.pnrCoverageOn` 0 → 1.
- Contact sounds: **turn it on**. `hoops.contactVoiceOn` 0 → 1.
- Drive-by steal needs the hand: **turn it on**. `hoops.driveByHandOn` 0 → 1.
- A shot cuts the spin's second half: **turn it on**. `hoops.spinShotCutsHalf` 0 → 1.
- Pass controls: **yes, build it**: hold = lob, double-tap = bounce pass. Work for a hoops lane (not this one).
- Rival make rate against tight defence: **"You can tune it"**: the agents may tune `hoops.aiTiming*Ms` from measurement, flagged
  from → to as always. Work for a hoops lane.
- Online 3v3, a friend passes and shoots: **turn it on, untested**. `net.remoteOffence` 0 → 1. The two-phone test has still not
  been done; the owner chose to ship it before that test.

### Physics Arena
- Team rings: **turn it on**. `arena.teamRings` 0 → 1.
- Physics hands: **turn on, then add arms**. `arena.physicsHands` 0 → 1; arms are the next arena step.
- Fouls and knockdowns: **both on**. `arena.fouls` 0 → 1 and `arena.knockdowns` 0 → 1 (this overrides the 2026-11-24 answer d,
  "stay OFF until the owner feel-tests them").
- Arena XP: **turn it on**. The client knob `arena.xpOn` is already 1; the switch that pays is the server's `ARENA_XP_ENABLED`
  (`lib/flags.ts`, SHIP-FIX-1), an environment value on the deployed server.
- Soccer goal pace: **first to 3**. Work for the arena lane.
- Soccer 3v3: **make lighter models (art)**. `arena.soccer3v3` **stays OFF** until lighter far-player models exist; the models go on
  the art list (`docs/ART-PROMPTS.md`).
- Arena set: **turn it on**. `arena.setV1` 0 → 1.
- Soccer apron: **turn it on**. `arena.soccerApron` 0 → 1.
- "POV-": **the first-person camera is right**. The cut-off message is closed: POV is the arena's first-person camera, as built.

### Sanctuary
- Names: **keep placeholders for now**.
- Care makes partners stronger: **turn it on**.
- Colours and accessories: **turn them on**.
- A door / listing for `/play/sanctuary`: **add a door now**.
- Top-form pace (about 9 weeks of daily play): **make it faster**.
- Rebirth: **yes, build it**.
(All Sanctuary work is the sanctuary lane's.)

### Story, privacy, setup
- Story names, words and chapters: **keep placeholders for now**. Kaelor and the companions stay proposals.
- `/try` requests before the age answer: **fine as is**.
- Venice "loses the player on arrival": **still happens (on live)**. Open bug for the Venice lane.
- `PROD_DIRECT_URL` secret: **later** (deferred by the owner; the guarded database job still waits on it).
- netd redeploy: **later** (deferred by the owner; the client keeps saying "Parties need a server update" where it must).

### Art
- All five art needs: **"Ask Grok to make it."** The stepping defence clips, the Sanctuary set, the story creatures and bosses and the
  partner-picker card art, the players (faces, jersey and shorts folds, tee shoulder and sleeve), the worlds (env maps, a crowd with
  moving arms, the arena set, the `/play` row artwork), plus lighter far-player models for soccer 3v3. The ready-to-paste prompts and
  each one's exact technical spec are in `docs/ART-PROMPTS.md`. Original designs only; nothing is sent anywhere by an agent.

## owner 2026-12-01, round 2: the second open-calls card (tapped 14:54–14:55 UTC; relayed by the coordinator)

The owner tapped a second round of open calls. Each line is the item, the owner's choice, and the switch. Carried out on
`lane/owner-calls-2`, except the 3v3 trim, which another lane does in the hoops 3v3 scene files.

- **Physics arms:** "Ball-only arms (2)". `arena.physicsArms` 0 → 2 (the arms touch the ball only; setting 1, the arms also meeting
  bodies, doubled the fouls).
- **Arena horizon:** "Links (cliffs and palms)". `arena.horizonV1` 0 → 3.
- **Glass backboard, cord nets, grass grain:** "Turn it on". `arena.materialsV1` 0 → 1.
- **Start card uses the court's real photo:** "Turn it on (after a speed check)". `ui.cardDepthV1` → 2 only if time to READY and the
  card's first paint stay within the tennis control's noise (phone tier, 3 runs a side). The result and the shipped value are in
  `docs/FEEL-PANEL.md` (owner-calls-2).
- **Play list: picture behind the list:** "Turn it on". `ui.menuDepthV1` 1 → 2.
- **Pass variants (hold = lob, double tap = bounce):** "Try it, shorter double-tap (120 ms)". `hoops.passVariantsOn` 0 → 1 and
  `hoops.passDoubleTapMs` 170 → 120. **The owner accepts that hold = lob replaces the hold pass fake.**
- **ROOKIE rival:** "In between (75 ms)". `hoops.aiTimingRookieMs` 54 → 75 (it was 100 before the hoops-calls re-tune).
- **Haze on the hub and the Coast:** "Half strength (0.5)". `look.zoneHaze` 0 → 0.5.
- **3v3 over its phone draw row:** "Trim it back under the limit" (worst frame sideways 253 against the row's 208). Another lane's work.
- **Sanctuary pace (11 weeks):** "Fine". No change.
- **Sanctuary palette:** "Keep placeholder tints". No change.
- **Venice corner:** "Top-left is good". No change. `assumption:` this is the sideways-phone panels in the top-left column
  (`venue.veniceSidewaysPanels`, already 1).
- **Hub planters:** **not answered.** `venue.hubMidgroundV1` **stays OFF** (0) until the owner answers.

## owner 2026-12-02: the third open-calls card (tapped 10:34 UTC; relayed by the coordinator)

Three more calls answered. Each line is the item, the owner's choice, and the switch. Carried out on `lane/owner-calls-3`, except
the 3v3 trim, which lane trim-meshes does in the hoops 3v3 scene files.

- **Hub planters:** "Turn it on". `venue.hubMidgroundV1` 0 → 1 (eight planter islands with a short palm and two bushes each on the
  open concrete east of the Venice courts, off every walk; two market tents on desktop and high). Measured after, for the record, in
  `docs/FEEL-PANEL.md` (owner-calls-3): it ships ON whatever the numbers say, because the owner decided; an overage is reported, not
  a reason to switch it back.
- **Shadow join:** "Keep 2 (under the limit)". `perf.bodyShadowJoin` **stays 2** (no change). **The owner accepts** that level 2 is
  not bit-identical to the old shadows (in the trim-3v3 lane's same-frame A/B one frame of six changed by 1 of 255 on a handful of
  pixels: 15 px in `docs/FEEL-PANEL.md`, 18 px in the lane's PR notes; the card said 18) in
  exchange for keeping the 3v3's sideways worst frame under its draw row (207 against 212 at level 1 and the row's 208).
- **3v3 active meshes:** "Trim it back under 98". The 3v3's active meshes at its worst frame (106 upright / 129 sideways) go under the
  `threevthree` row's `activeMeshes` budget of 98, with no visible change. Lane trim-meshes' work; the budget itself is not raised.
- **Venice hub draws over its phone limit** (a later card, tapped 20:40 UTC): "Re-measure and raise the limit." With the planters on
  (above) the hub's worst frame drew 61 upright / 66 sideways against the `venice_hub` row's `drawCalls` budget of 56 (owner-calls-3's
  measurement), and the row's recorded figures (46 draws, 58 meshes) were stale. Lane hub-budget re-measures the row on the merged
  release as shipped (planters on, `perf.thinLodProps` 1), on the profile the other rows use, and raises `drawCalls` to the measured
  worst frame with no headroom (the 2026-12-01 adventure-story precedent: the smallest raise that fits). Only a budget the new
  measurement exceeds is raised; none is lowered.

## 2026-12-03 — owner 2026-12-03: story cloud save

- **The card** (chat, multiple choice): "Story progress only lives on one device today. Carrying it across devices for signed-in
  adults needs a new database table (AdventureSave). Add it?" → **"Yes, add it."**
- **The terms the owner agreed to:** build and test it locally first; the live database change happens only when the owner runs
  it, from copy-paste steps (`docs/CLOUD-SAVE-OWNER-STEPS.md`); teens keep device-only saves.
- **Built on `lane/cloud-save`** behind `ADVENTURE_CLOUD_SAVE_ENABLED` (default off: `/api/adventure/save` is a 404 and the story
  keeps its save on the device, as before). Signed-in verified adults only (User.dobYear from the database, the strict rule);
  teens, an unknown age and guests stay device-only, refused by the server before the table is read.
- **Finding, flagged:** the `AdventureSave` table was not new. It has been in `prisma/schema.prisma` and the committed client since
  2026-10-07 (`prisma/pending/2026-10-07-adventure-save.sql`; the schema comment says the owner applied it on 2026-10-06). The lane
  used it as it is: **no schema change, no `public/_prisma` regeneration**; `updatedAt` is the revision for conflicts. The owner's
  steps check production read-only and apply the existing file only if it is missing.
- **Defaults taken (reversible, flagged):** a real conflict goes to the furthest story progress (an exact tie to the later save),
  without asking; the device's replaced copy is kept on that device. The privacy-policy line for story saves on the account is
  the owner's (no policy text was written).

## owner 2026-12-03: the next 10-phase pass (chat, relayed by the coordinator)

Three rounds of multiple choice in chat. The plan built on them is `docs/PLAN-FINISH-10PHASE.md` (lane/pass-plan).

- **Focus:** launch-ready + Nexus. **Finish line:** "feels like a top game".
- **Split:** feel first, Nexus last. Basketball first.
- **Physics Arena: frozen.** Fixes only, no new features.
- **Scope:** the basketball modes (1v1, 3v3, Dunk, 3-Point), the Sanctuary, and Story + the Venice hub.
- **The top-game bar, all four matter:** smooth on phones; controls and movement; looks finished; sound and juice.
- **Phase order** (the owner confirmed this exact list):
  1. Basketball: smooth on phones. All 4 modes inside every phone limit.
  2. Basketball: controls, movement, camera.
  3. Basketball: looks finished, plus sound and juice.
  4. Story + Venice: smooth, plus the first-time-player path.
  5. Story + Venice: controls, look, sound.
  6. Sanctuary: the care loop's feel, look and sound.
  7. Launch sweep: launch checklist A–H all green (legal, PWA, analytics, accessibility, TV).
  8. Nexus: Studio in production, plus publish without a deploy.
  9. Nexus: play-and-edit live, plus phone editing.
  10. Nexus: AI drafts a mode.
- **Nexus mapping: coordinator default, flagged.** The owner picked all four Nexus items (Studio in production with publish without a
  deploy; play-and-edit live; phone editing; AI drafts a mode) for three phases. Which item goes in which of phases 8, 9 and 10 is the
  coordinator's default, not the owner's pick; the owner can reorder it.
- **Check-ins:** a card after each phase, with pictures, numbers and only the choices that are the owner's to make.
- **Deploys: after every phase.** Each phase lands on `main` ready to deploy; the owner deploys and feels it on a real phone before the
  next phase's card.
- **Assets:** build what we can from existing assets and procedural effects. Anything that truly needs an artist or composer is listed
  on the card.

## owner 2026-12-03: the story (relayed by the coordinator)

The owner answered three story questions (chat, multiple choice) and then an interview about Chapter 2 onward. Work is on
`lane/story-calls` (`docs/STORY-PROPOSALS-2026-12.md`; the cards are its card items). **Nothing drafted ships as game text until the owner
approves it on a card**: the data keeps its `[PLACEHOLDER]` and `[DRAFT]` marks until then. This updates the 2026-12-01 pick "Story names,
words and chapters: keep placeholders for now". The placeholders stay on screen, now with drafted options for the owner to pick from.

1. **Names and Chapter 1's words: "Draft them, I approve."** For every `[PLACEHOLDER]` in STORY-FINISH-PLAN §4, the agent drafts 2–3
   original options. That covers the mode, the hub, the three gates/worlds, Chapter 1's title, the guide and the warden, the mid-boss,
   the boss, the light spirits, the three partner creatures, the spells and the Venice story gate. The agent also drafts a polished
   Chapter 1 script: its 16 lines, the recap and "to be continued", fitted to the arc below. The owner picks on a card.
2. **Chapter 2 onward: "Interview me."** The owner's answers:
   - **Core arc:** rising through the game.
   - **Chapter 2 starts** on the childhood courts.
   - **How real:** mostly fantasy, with a real heart.
   - **Tone:** hopeful and uplifting.
   - **The spark:** the court was escape and freedom.
   - **First big obstacle:** life outside the court.
   - **Companion:** just you and your partner creature; mentors appear only briefly.
   - **What winning means:** lifting others up.
   - **Chapter 2's world:** a storm you play through. Life outside is a storm closing in, and the game keeps it back.
   - **How the obstacle shows up: all of these.**
     - a creeping grey: colour drains where worry spreads, and playing brings it back;
     - voices calling you away: spirits of responsibilities pulling you off the court, and you learn to balance, not run;
     - a wall between worlds that grows when you stop playing;
     - a shadow rival: a mirror of you who wants you to quit, and is the chapter's boss.
   - **Chapter 2 ends** with bringing a friend onto the court.
   - **Real-life must-haves:** "I'll tell you later." The outline leaves marked slots (`[REAL-LIFE SLOT: …]`) for real places, people and
     moments, to be filled on review.
3. **Cast and art: "Show me the proposals."** A list of every proposal in `docs/world-concepts/` and elsewhere in the docs: Kaelor and
   its branches, the six companions, the rival, the keyframes K00–K17, the gym kit and the set paintings. Each has its image path, where
   it would be used, a recommendation (use / change / skip) and whether it fits the arc. Kaelor and the companions **stay proposals**,
   and none is wired into code or data. The names stay placeholders until the owner picks.
4. **Travel: continents and planets (revised).** The first answer, "fly between zones" (a sky route between a hub and zones, no
   continent or planet travel), was **withdrawn the same morning**. The owner, verbatim (about 08:00 UTC): **"I want continents and planets, I
   chose wrong, look at [the space-exploration TV franchise], look at all the [anime flight-brawler] series games."** (The bracketed
   words stand in for the titles the owner named, so the docs name no franchise.) Then, by multiple choice:
   - **Planet to planet:** the player's **own original ship**, earned and upgraded. You take off from a continent, fly through space and
     land on another world, with the partner riding along.
   - **Across continents:** **seamless open flight**, fused or riding the partner, over oceans and mountains. The land streams in as you
     approach, sized for phones.
   - **Timing:** **after Chapter 2.** Chapter 3 is where you break out of the storm and the world opens up, first into continents and then
     into planets. Chapter 2 itself stays on foot and through gates.
   - **Meaning: "Both."** Each planet is a **new level of the rise** (its own courts, rivals and creatures, climbing from street courts to
     the biggest arena in the universe) **and** a world where the creeping grey drained the game: you bring play back and lift that world's
     people up. `assumption:` (lane/story-calls) "Both" is the owner's answer to this planets-meaning question, as the coordinator relayed it.
   - **Also "Look at [the open-world anime action RPG]"** (about 08:10 UTC). It is a feel and structure benchmark: open lands you
     fly across between story battles, things to find in the air, side quests, training, downtime that helps, and a board of bonds. Our own
     versions, from Chapter 3: drifting glints, pickup games, training drills, partner care from the Sanctuary, and a board of the people
     you lifted.
   - **IP:** the space-exploration TV franchise, the anime flight-brawler games and the open-world anime action RPG are **feel and scope
     benchmarks only**. No name, ship, species, planet, character, power, item, catchphrase, menu or art is used or echoed, and the
     franchises are never named in game text. All names are original.

The standing lines hold:
- Alignment stays Pole A / Pole B, and the apex form stays OFF.
- "Hero", "Dark" and "Chaos" are not used.
- The Sanctuary's benchmark game is never named in game text.
- What a chapter pays (XP, Lab Credits) is the separate money decision.

`assumption:` (lane/story-calls) the shadow rival is drawn from the player's own look, so it needs no new model, and the red-and-white
rival art is proposed for a later chapter. Both are proposals on the cards, not decisions.

## owner 2026-12-03: the skinned-bodies counter (card, 03:00 UTC; relayed by the coordinator)

- **Hub "skinned bodies" counter reads 8 for one player:** "Fix the counter to count people." Carried out on `lane/skinned-count`.
  The `skinnedBodies` number of `lib/babylon/config/mobileBudget.json` now counts people (`lib/babylon/core/skinnedBodies.ts`, used by
  every rig that measures it and by the Studio's budget meter): the skeletons that share one body's bones are one body, so a player's
  eyes, body and hair, shoes, shorts and top (each on its own copy of the rig) count once, and a baked crowd (thin-instanced watchers
  drawn from an animation texture) is not counted as bodies. On the same frames the hub reads 1 (the old counter read 8: the player's 5
  skeletons plus 3 baked watcher figures). The in-game perf guard and governor were not touched: they never counted bodies. No budget
  was raised or lowered; the old budgets were set in the old unit, so the guard holds them frozen (they may shrink, never grow) until
  the owner chooses to re-derive them from the people counts. `assumption:` a baked crowd is not a "body" (its skeleton is folded away
  and never animated; its cost shows in draws, meshes and texture MB).

## owner 2026-12-03: the phone budget cards (relayed by the coordinator)

- **3-Point over its phone limits when sideways** (card, 03:00 UTC): "Trim it back under the limits." 3-Point's worst phone frame
  sideways was 137 active meshes and 317 draws against the `threepoint` row's 93 and 264 (upright 79 and 219, inside). Lane
  trim-threepoint trims it with no visible change and no gameplay change; the budget is not raised. What was trimmed, the pixel
  proof and what is left are in `docs/FEEL-PANEL.md` (trim-threepoint); the switch is `perf.threePointTrim` (1, new; 0 = as before).
  Result (trim-threepoint, measured): draws back under the row both ways up (worst 153 upright, 247 sideways, against 264); active
  meshes upright 75 (inside), **sideways 113, still over its 93**: what is left cannot be batched without changing pixels or a guarded
  shared path (the FEEL-PANEL section names the next steps and their size). The budget was not raised; the owner decides the rest.

## owner 2026-12-03: how merges flow (chat, relayed by the coordinator)

Asked because PRs merged straight to `main` kept landing while a tested release was waiting, forcing a re-sync (about an hour of CI
and a smoke build) five times on 2026-12-03.

- **"Everything goes via the release."** Every session and lane opens its PR into **`lane/finish-release`**, not `main`. The
  coordinator tests each batch once (smoke build + release CI) and fast-forwards `main` under the 2026-10-20 standing exception.
  `main` only ever moves by that fast-forward (or by the owner's own hand for the excluded paths: deploy config, schema,
  `public/_prisma/**`, payments live, policy text).
- **The coach-platform (PASSION) PRs stay with the owner's other session**, which also owns main fixes like #762. It retargets its
  open drafts (#748, #751, #753, #756) to `lane/finish-release`. The coordinator stays on basketball, the story and the 10-phase pass,
  and does not touch those PRs.

## owner 2026-12-03 (card v14): phase 1 limits, body budgets, PERF tab; story and cast picks recorded by lane/story-apply

The card was tapped 2026-12-03 22:39 UTC (relayed by the coordinator). Carried out on `lane/phase1-finish`. The card's story and cast picks
are recorded in lane/story-apply's block, not here.

1. **3-Point sideways, 113 active meshes against a limit of 93: "Do the two safe cuts, then raise to the measured number."**
   - The two cuts lane trim-threepoint named, each behind its own knob and each 0 px changed in the same frozen frame
     (`scripts/probes/phase1-finish/`; `docs/FEEL-PANEL.md` "phase1-finish"):
     - **the sock drawn in one mesh with the eyes and the sole** (`perf.bodyIndexJoin` 1, `core/bodyMerge.ts`, the body merge every
       mode shares). It joins only where the copy is exact: the rivals' and the 1v1 / 3v3 / Dunk opponents' socks join; the player's
       own sock (its kit on another copy of the rig) keeps its own mesh, because joined it changed pixels (up to 540 px sideways, the
       first A/B). 1v1, 3v3, Dunk and the hub were measured before and after in the same frame: **0 px changed in every frame** (3-Point 8 of 8,
       1v1, 3v3 and Dunk 4 of 4 each; the hub joins nothing), active meshes 1v1 −1, 3v3 −5, Dunk −3, 3-Point −6 sideways; and as
       shipped every one is inside its row (1v1 110 draws / 60 meshes, 3v3 207 / 85, Dunk 135 / 76, the hub 66 / 50, sideways
       worst). So it was not skipped.
     - **the two lamp posts and the two boats each one batch** (`perf.threePointSetBatch` 1, 3-Point only): 0 px in 8 of 8 frames.
   - **Then the raise:** the `threepoint` row re-measured as shipped, 3 runs upright and sideways: worst frame **103** active meshes
     sideways (73 upright) in all three runs, so its `activeMeshes` budget is **93 → 103** with no headroom (the 2026-12-01 / 2026-12-02
     precedent), and the measured value is written (77 → 103). Draws 243 sideways (budget 264, unchanged).
   - Findings, not changed: run 3 read **18 live particles** upright against the row's 0 (runs 1 and 2: 0); the Dunk read **13–14**
     against its 12; the body merge itself is not bit for bit on 3-Point sideways (the eyes; FEEL-PANEL "phase1-finish").
2. **Body limits: "Re-derive from people counts (+20%)."** Every `skinnedBodies` budget is now ceil(people × 1.2), at most the 16 ceiling,
   from the people counts lane skinned-count recorded; the frozen skeleton-era list is gone and `scripts/mobile-budget-tests.ts` has its
   two original rules again (budget = measurement + headroom; the ceiling applies). Every budget went down (none up):
   adventure 8 → 2, adventure_br 9 → 4, aeroaces 8 → 2, carnival 8 → 3, dunk 15 → 9, football 19 → 8, karate 22 → 16, karate_vs 16 → 8,
   mixedcombat 16 → 8, onevone 15 → 5, skateboard 16 → 11, surf 15 → 9, tennis 16 → 3, threepoint 16 → 10, threevthree 16 → 10,
   velocitykart 14 → 8, physics_arena 8 → 3, physics_arena_3v3 12 → 8, physics_arena_3pt 6 → 2, physics_arena_soccer 8 → 3,
   physics_arena_soccer_3v3 15 → 10; venice_hub 2 and coast_zone 6 unchanged.
   - `assumption:` (flagged) **dunk** is derived from **7** people, not skinned-count's 1: on the static zone page the hoops rows' draws
     and meshes are measured on, the Dunk shows 7 people (the player and six others), where skinned-count's page read 1. From 1 the
     budget would be 2 and the shipped Dunk would read 7 against it. The row's measured skinnedBodies is written as 7.
   - **golf** (it never loads on the static page) and **adventure-story** (not a registry mode) were not re-measured in people and keep
     their rows (golf 14, adventure-story 8; both already fit the restored rules in the old unit).
3. **The phone speed readout (PERF tab) on the live site: "Send me the steps; I'll set it."** `docs/PERF-TAB-OWNER-STEPS.md`: the two
   production settings the code reads (`FEEL_PANEL_ENABLED=1`, `FEEL_PANEL_USERS=<your user id>`; `lib/flags.ts`,
   `app/api/feel-panel/route.ts`), where to set them (the live server function, and `FEL_PROD_ENV` if you use it), how to check, and how
   to read each basketball mode on the phone and send the reports back. Nothing was set or deployed by the lane.

**Phase 1's "done" line, measured on this lane's build: not met yet.** Draws, active meshes, bodies and texture MB are inside their rows
for all four modes, upright and sideways (3-Point 3 runs a side; 1v1, 3v3 and Dunk one run a side, as shipped: 1v1 110 / 60 / 4 / 130,
3v3 207 / 85 / 8 / 166, Dunk 135 / 76 / 7 / 201, 3-Point 243 / 103 / 8 / 160, sideways worst). Not met: particles (3-Point 18 in one run
against 0, Dunk 13–14 against 12); the 1v1, 3v3 and Dunk rows are not re-measured with 3 runs a side; the Dunk has no scene guard; no PERF
report from a phone yet (the steps above); 3-Point's press-to-shot latency and the rig frame time are not measured (lane finish-p01's list).

## owner 2026-12-03 (card v14): 1v1 touch at the 2K bar (tapped 22:38 UTC; relayed by the coordinator; carried out on `lane/touch-2k`)

The owner's bar: **"The next deploy basketball wise should compete against 2k"** and **"Make the touch controls feel like 2K too."** The
top commercial basketball sim is a feel benchmark only: no names, button art, layouts or systems are copied (docs/CONSOLE-1V1-AUDIT.md §4
is the measured gap list). The picks, for 1v1 on a phone, by touch:

1. **"Right runs right": read the backwards dribble by screen direction** (audit gap #2: right + TURBO was stuck in a slow backwards
   dribble at 3.0 m/s while left sprinted at 6.4 m/s). Pushing toward a screen direction moves the player that way, the same speed both ways.
2. **Sprint lives on the left thumb: push past an outer ring of the move stick.** Inside the ring the 2026-11-17 rule holds (same push, same
   speed, a 10 % dead zone). Past the ring is sprint. This frees the right thumb (audit gap #3).
3. **Dribble moves: a floating zone where the dribble stick is.** It must never fire on touch-down (audit gap #1). Targets: ≥ 95 % intended,
   < 1 % accidental, with the audit's thumb model.
4. **A stick-size slider and a left-handed mirror**, in the controls settings, kept per device.
5. **Shot timing:** keep today's green width on touch. No change (`hoops.jumpGreenScale` stays 1).
6. **Pass controls: "Mirror 2k".** Replaces "hold = lob, double-tap = bounce" (`hoops.passVariantsOn`, `hoops.passDoubleTapMs`) on touch:
   the receiver chosen by aiming, with a clear target highlight; a normal pass; a bounce pass and a lob as distinct, reliable inputs on
   glass; a quick or flashy pass only if it fits cleanly. One-thumb gestures, reasoning written down; the old gestures kept behind the knob.
7. **Missing buttons and labels** (audit gap #4): box-out, post-up / sit-down defence, glass where it applies; labels change with the
   situation (SHOOT relabels to its defensive action on defence).
8. **Wider button spacing** for thumbs, safe areas respected upright and sideways.

**Built** (lane/touch-2k; every switch a feel knob in group "Hoops · touch", shipped ON because the owner chose it, its 0 the game before;
the numbers and the reasoning are in docs/FEEL-PANEL.md "touch-2k"):
- #1 `hoops.retreatScreenRead` **1**: the backpedal is a pull within 55° of screen-down (and against the facing). **Flag:** at 1 it applies to
  a **touch screen only**, because this lane's brief says the pad and the keys must not change; **2** gives a pad and the keys the same fix
  (they have the same 3.0 vs 6.4 m/s gap on the 1v1 view). That choice is the owner's.
- #2 `touch.sprintRing` 1, `touch.sprintRingK` 1.25 (the ring 90 px from where the thumb landed; full speed stays at 72 px). The TURBO pad
  leaves the deck; the ring sends exactly the TURBO pad's R2.
- #3 `touch.dribbleZone` 1, `touch.dribbleZoneRadiusPx` 40. **Finding, flagged:** with the audit's thumb model (±12° aim error) no 8-way
  reader can reach 95 % — the ceiling for eight equal ways is 93.9 % (the shipped reader's ways: 93.5 %). The zone measures 93.1–93.7 %
  meant, **0 %** accidental (landing, resting, a rolling thumb). At ±10° aim it is 97.5 %, at ±8° 99.2 %.
- #4 `touch.layoutSettingsOn` 1: STICK SIZE (80–130 %) and LEFT-HANDED on the CONTROLS card (READY, touch list, 1v1 and 3v3), kept in this
  device's storage only.
- #6 `touch.passSwipe` 1 (`touch.passSwipePx` 22, `touch.passTapMs` 90), `hoops.passMarkBoost` 1. **assumption:** the pass system lives in
  **3v3** (1v1 has no receiver). On the touch PASS: tap = the pass (no double-tap wait), swipe up = lob, swipe down = bounce pass. The pad
  and the keys keep `hoops.passVariantsOn` exactly. No quick / flashy pass: it did not fit cleanly (sideways is left free).
- #7 `touch.deckContext` 1 (1v1): SHOOT ↔ STEAL, POST UP / SIT DOWN (a toggle), GLASS (a toggle, inside the bank band), BOX OUT (held, ball
  off the rim).
- #8 `touch.wideDiamond` 1: the hoops diamond 148 → 176 px (the buttons were −4.6 px apart, now 15.2 px ≈ 2.5 mm upright, 2.1 mm sideways).

## owner 2026-12-03 (card v14): 1v1 camera, slow-mo, rival timing (card tapped 22:38 UTC; relayed by the coordinator; lane/cam-impact)

The owner's bar for the next deploy: **"The next deploy basketball wise should compete against 2k."** The commercial sim is the feel
benchmark only; nothing of it is copied. The picks, for 1v1 on a phone, and how they were carried out (numbers: `docs/FEEL-PANEL.md`,
"cam-impact"):

- **A closer camera when the phone is upright: "Build it to try side by side."** Built behind `hoops.highCamUprightPreset`, **shipped
  OFF** so the owner compares the two on the feel panel: on a phone held upright the 1v1 high view stands 8.5 m back (11.2), 4.2 m up
  (6.8), swung 12° (32°) and keeps the players above the bottom 0.28 of the screen (0.34); a phone on its side and a desktop never
  change. Each of the four numbers is its own panel knob. Before / after pictures at 390 × 844 in the lane's report.
- **Slow-motion on the biggest plays: "Yes."** Shipped **ON** (`hoops.bigPlaySlowMo` 1): a poster (mine or his), a dunk blocked at the
  rim and an ankle-breaker that drops him play 0.25 s at 0.4× of the whole game (the bodies, the ball, the clock and the clips
  together); the player's next press ends it at once, so it never costs a shot; never in online play. With it: a stronger camera punch in
  the 1v1 high view (`hoops.highCamPunchBoost` 0.35: 0.25 → 0.6 of the follow's push-in), and a phone buzz on the biggest plays and on
  the handle cues (a cross's catch, an ankle-breaker), which buzzed a gamepad only (`hoops.bigPlayBuzz` 1). iOS Safari has no vibration
  API: there the biggest plays add a soft white edge flash (the audit's fallback: the sound, the banner and the flash). **All of it is
  OFF under reduced motion.**
- **From the audit's next-deploy cut, the kickoff camera whip:** `hoops.kickoffCamClean` **2** (ships): the press that skips the intro
  cuts to the high view (the letterbox still opens); 1 = an eased orbit to the high view's real look; 0 = before. The cause was a stale
  target read (Babylon's `getTarget()` is the last rendered frame's), so the hand-over eased toward its own previous frame.
- **From the cut, the shader compiles during play: "if it can be done safely."** `perf.hoopsShaderWarm` 1 (ships): the 1v1 load
  compiles the court's shaders before play (capped at 2.5 s; anything not ready compiles on first sight, as before). Measured on the phone
  profile it takes them from **9 to 8**, not to 0: the 8 left are material variants made after play begins on the phone tier, which a
  warm at load cannot reach. Not solved; the next step (the same compile diagnostic on the phone profile) is in FEEL-PANEL "cam-impact".
- **The rival's timing: "You can tune it"** (standing permission for `hoops.aiTiming*Ms`, from measurement, flagged). **Not tuned: no
  number changed.** Measured: `hoops.aiTiming*Ms` is the spread of the rival's own SHOT release (`core/SharedShot.ts aiRelease`), so it
  has no path to the stops on the player's possessions (the audit's AI-defender gap, CONSOLE-1V1-AUDIT top-12 #10). The rig confirms it:
  the same seed with the PRO spread at 10 and 150 ms gives the same stops as at 38 (1 in 12, identical). Over four seeds (38 of the
  player's possessions) the lane's build reads 0.79 stops per 10 (2 strips, 1 block in 36 releases), against the 1–4 per 10 bar. What closing the gap needs instead is in FEEL-PANEL
  "cam-impact" and the lane's report (a beaten defender's recovery and contest from behind; the habit read is the longer arc).

## owner 2026-12-04: the art pass (chat, relayed by the coordinator)

The owner, in chat: *"Might need to plan a pass for the art, models and environments. Still not at the bar. A lot better tho. The
models should be console grade."* Then four multiple-choice answers. The plan built on them is `docs/PLAN-ART-10PHASE.md`; the specs the
owner pastes to the 3D art agent are `docs/ART-BRIEF-CONSOLE-GRADE.md` (lane/art-plan; no game code, art or tuned number changed).

- **Order:** the **players** first (bodies, faces, skin, hair, jerseys, shoes); then courts and arenas; then the story worlds and Venice;
  then creatures and partners.
- **Source:** the owner's **3D art agent (Grok) makes the base models. We finish them:** rig fixes, LODs, materials and wiring. Nothing is
  sent anywhere by an agent (the 2026-12-01 rule stands); the owner pastes the brief and drops the files in `~/Claude/inbox/art/`.
- **Phones: "Full detail, auto-scaled."** Every model is built at console grade, and lighter versions are generated automatically so phones
  stay inside their `lib/babylon/config/mobileBudget.json` rows. Desktop and TV get full detail.
- **"Console grade" means all four:** faces and skin; hair and cloth motion; lighting and materials (shine, shadows, sweat, the wood
  floor, the glass backboard); living environments (a reacting crowd, weather, life, no empty spaces).
- **Benchmark:** the top commercial basketball sim, for players and arenas, **as a look benchmark only**. Its name and assets are never
  used or copied, and no game text names it.
- **Fits the finish pass:** the art pass runs alongside `docs/PLAN-FINISH-10PHASE.md` phases 3, 5 and 6, inside the same 3-lane limit
  (the art lanes take those phases' look slots).

**Defaults taken by lane/art-plan (reversible, flagged; the owner can change any):**
- **The face moves by blendshapes, not face bones** (the Creator already drives morphs; no rig change). The brief asks for the Creator's 7
  morph names plus 34 expression shapes.
- **The 30 finger bones are asked for now**, ignored by the game until the finger-and-face lane (2026-11-12, item 10). Using them in play is
  a rig change and waits for the owner's sign-off.
- **An indoor arena** (the wood floor and the glass backboard the owner named) becomes a hoops location behind a knob, beside Venice.
- **Every number in the plan's "console-grade bar"** (triangles, maps, crowd density, LOD switch points) is the lane's `assumption:`.

**Waiting for the owner:**
1. **KTX2 texture compression** (an encoder on the build machine and Babylon's decoder files self-hosted, which is a dependency; or the
   decoder from Babylon's CDN at runtime, which is an outside service). Recommended: yes, self-hosted. Measured reason: a console-grade
   hero is ~270 MB of uncompressed textures at LOD0 against the desktop monitor's 512 MB, and six players on the court do not fit the 3v3
   phone row's 174 MB without it.
2. **Declare `meshoptimizer`** (MIT; in `node_modules` today only as `@types/three`'s dependency) as a dev dependency, so the automatic LOD
   step runs in the cloud. Recommended: yes. Without it the triangle step runs in Blender on the Mac.
3. **The xAI licence:** confirm once that Grok's output is the owner's to ship (carried over from `docs/ART-PROMPTS.md`).
4. **Watchers round the 1v1 and 3v3 courts** (people, not the stands the owner removed on 2026-09-05), behind a knob.
5. **Remaking the owner's own scan** at console grade (later, after the new body lands).
6. **The ink outline on realistic faces** in the sports modes: the close-ups show a purple line round the whole head. Recommended:
   off on the head in the sports modes, behind a knob, kept in the party modes (VISUAL-PASS-PLAN A9.6 asked for this call).

## owner 2026-12-03 (card v14): story names, Chapter 1 words, Chapter 2 outline, the ladder, the cast

Tapped 2026-12-03 22:39 UTC, relayed by the coordinator; the options are in `docs/STORY-PROPOSALS-2026-12.md`. Applied on
`lane/story-apply` (display text only: every id and save key is unchanged, so saves keep working). This supersedes the 2026-12-03 story
block's "the data keeps its `[PLACEHOLDER]` and `[DRAFT]` marks until then" for everything below.

- **Names: every recommended pick, approved.**
  - The story mode: **Open Run** (was "The Adventure").
  - The hub: **Crossroads Court**.
  - The worlds: World 1 **Stonerise**, World 2 **Stormside Courts**, World 3 **The Lantern Gym**.
  - Chapter 1's title: **Where You Go, I Go**.
  - The guide: **The Lamplighter**. The warden (and Chapter 1's boss): **The Stillwarden**.
  - The mid-boss: **Stonebanner**. The light spirits: **Glints**.
  - The partners: **Hearthpup, Skipwing, Mossbud** (cinderpup, strideraptor, gardenite). Their stages keep the Garden's labels.
  - The spells: **the court words**, exactly as STORY-PROPOSALS §1.12 lists them: Hot Hand, Splash, Hard Screen, Outlet, Snap Pass,
    Ice Water, Spotlight, No-Look, Pick Up, Timeout, Hands Up, Read the Floor, Give and Go, Alley-Oop.
  - The Venice story gate: **The Lamplit Gate**.
  - The names live in one file, `lib/babylon/adventure/story/names.ts`. The guards now accept a name that is `[PLACEHOLDER]` or one the
    owner picked, and still refuse any other.
- **Chapter 1's script: "approve the draft."** STORY-PROPOSALS §2's lines, recap and "to be continued" are in
  `lib/adventure/story/chapters/01-first-gate.json` and `index.json`, with their `[DRAFT]` marks removed. The chapter is no longer a
  placeholder: it cites this card (`approved`).
- **Chapter 2's outline: approved** (STORY-PROPOSALS §3). It is **not built**. The real-life slots stay for the owner to fill in.
- **The ladder: Hearthland, Duneward; the ship The Rebound; Tidemere, Lumen, Seedfall; The Everlit Arena.** Recorded only. Nothing is
  built; it comes after Chapter 2.
- **The cast** (STORY-PROPOSALS §5, recorded; no art or creature is wired in until the art files arrive):
  - **Change, as described** (the proposals doc's own recommendation applies): Kaelor, Kaelor's 4 looks, the car-dunk posters, the
    keyframes, the manta, the owl, the ram, the rival, the "Vane" idea (keep the idea, drop the name), the world map, the fox.
  - **Use:** the Chapter 2 district layout, the Chapter 1 foes and boss, the gym and street kit, the Sanctuary, the set paintings.
  - **Skip:** the bison and the panther.
- **Still the owner's:** the real-life slots, what a chapter pays (XP, Lab Credits; the money decision), the art files, recorded voice,
  Chapter 2's build, and the name search before any name goes outside the app.
- `assumption:` (lane/story-apply) one light spirit is "a Glint" (the owner picked "Glints" for the group); the free-roam button says
  "EXPLORE THE COURT" (the full name is long for the title card's 16rem button, estimated, not measured; the line above it says
  "Crossroads Court is yours to explore");
  Venice's story card button says "Play Open Run"; the Play tab's door keeps its plain label "Story". The Battle Royale's spell scrolls
  say the court word ("Timeout Scroll") but keep their `[PLACEHOLDER]` mark, since "Scroll" is not named.

## owner 2026-12-04: art phase 1 (players in-engine)

Relayed by the coordinator with the lane brief: *"The models should be console grade"* — the bar is faces and skin, hair and cloth motion,
lighting and materials, living environments; players first; full detail on desktop/TV, auto-scaled for phones; the top commercial basketball
sim as a look benchmark only. Owner decisions of 2026-12-04 applied here: **the ink outline on faces in the sports modes is OFF on heads,
behind a switch** (`art.inkHeadOff`; 0 brings it back); Grok's art-agent output is the owner's to ship (no new art arrives in this phase).

Built on `lane/art-p1` (docs/PLAN-ART-10PHASE.md phase 1; the switches and numbers are in docs/FEEL-PANEL.md "art-p1, 2026-12-04"). Six
switches in the feel panel's "Art · players" group, **five shipped ON** per the owner's direction, each at 0 = the look before:
- **Skin** (`art.skinScatter`): real subsurface scattering (screen-space, the pre-pass renderer) on desktop and TV; phones keep today's
  translucency. The sweat and the detail normal are unchanged. **Shipped OFF, against the direction to ship ON — flagged for the owner:**
  on the test rig the pre-pass cost the desktop its 4× MSAA (stair-stepped brows, hairline and silhouettes) and +32 MB of targets at
  720p. Built and testable with `?art.skinScatter=1` (FXAA runs while it is on but did not cure the stepped brows on the rig); the owner flips
  it after a look on a real screen.
- **Eyes** (`art.eyeLife`, every tier): wet clear-coat, a catch-light, a lid shadow on the eyeball (the "dark slits" of the audit are gone in
  the close-ups), and eyes that follow the ball (what the head watches), with small glances otherwise.
- **Hair** (`art.hairFlow`, desktop/TV): an anisotropic highlight across the strands, steered by a generated flow map, on the Creator's
  hair and the hair cards.
- **Brows and lashes on the hero** (`art.heroBrows`, desktop/TV): the rivals' brow shape bound to the kit body's face (it follows the face
  morphs) and upper lashes from the lid margin.
- **The rival's floating headband** (`art.rivalFit`): fitted as an oval on the head's own skin. **The faceted rival tee is not a normals
  fix** (its normals measure smooth; the facets are its 720 triangles): left for art phase 2/4.
- **The ink off the head** in the sports modes (`art.inkHeadOff`); the party modes keep the anime line.

Defaults taken (reversible, flagged): every switch ON but the scatter (above); the skin profile 1.8/0.7/0.4 mm; the eye catch-light, lid-shadow and gaze limits;
the hair anisotropy and roughness; the brows' fixed near-black brown (not the hair colour); the headband's 7.2 cm under the crown, 7 mm
off the skin and 1.6 cm thick. Every one is an `assumption:` on the look; the owner's eye is the judge. Phones get the eyes, the ink and
the headband only; brows, hair flow and scattering are desktop/TV (the phone rows have no room for two more parts per body, and the
pre-pass is a full-screen cost).
Phone rows re-measured with the switches on (docs/FEEL-PANEL.md "art-p1"): 1v1, 3v3 and the Dunk unchanged and inside; **3-Point's sideways
active meshes are over its row (93) with the switches off too** (113 at base 64c4cd3b; 107 with them on) — a finding for the owner, whose
fix is phase1-finish's 3-Point trim.

## owner 2026-12-04: art phase 2, the pipeline (KTX2, meshoptimizer, auto-LOD)

Chat, relayed by the coordinator (lane/art-pipeline, art plan phase 2, `docs/PLAN-ART-10PHASE.md`). These answer the art plan's owner
decisions 1 and 2 (the 2026-12-04 art pass block above, "Waiting for the owner" 1 and 2). The owner's approvals, verbatim:

- **KTX2 texture compression: "Yes, add it."** That covers the encoder tooling plus a self-hosted Basis/KTX2 transcoder (decoder) served
  from our own site. No third-party CDN at runtime.
- **meshoptimizer: "Yes, make it official."** Declare it as a **devDependency**. It is already present transitively.
- **Full detail on desktop/TV, auto-scaled for phones.**

What lane/art-pipeline added under them (nothing else in the package files changed):
- devDependencies, pinned exact: **`meshoptimizer` 1.1.1** (MIT) and **`ktx2-encoder` 0.6.0** (MIT; it bundles the Basis Universal
  encoder as WASM, Apache-2.0, so no system binary is needed in CI). `package.json` and `package-lock.json` only; `yarn.lock` untouched.
- The transcoder, self-hosted: `public/loaders/ktx2/` (Babylon's `babylon.ktx2Decoder.js` from `babylonjs-ktx2decoder` 9.23.0 and the
  transcoder `.wasm` files from `@babylonjs/ktx2decoder` 9.23.0, matching the installed `@babylonjs/core` 9.23.0; licences and sha256
  checksums in its README; credited on /credits as `babylon-ktx2`). `lib/babylon/core/ktx2Decoder.ts` points Babylon at it. No hosting
  header or `next.config.js` change.
- The auto-LOD build `scripts/art/lod-build.mts` (meshoptimizer for the triangles, KTX2 for the maps; `--selftest`), the guard
  `scripts/art-lod-tests.ts`, the LOD sets of the two kit bodies and the 24 rivals (`<id>.lod1/2/3.glb`), and the phone switch
  `perf.autoLod`.

Defaults taken by lane/art-pipeline (reversible, flagged; the owner can change any):
- **`perf.autoLod` ships 0** (the rule given: ON only if every hoops phone row holds or drops). Measured on the phone rig
  (`scripts/probes/art-pipeline/run.sh`, the rows' own method; one complete run a side so far, worst of upright and sideways), off → on:
  `onevone` draws 101 → 110, active meshes 53 → 62 (up: why it stays off), texture 130 → 118 MB (90 MB at the GPU's compressed rate);
  `threevthree` draws 207 → 207, meshes 91 → 91, texture 166 → 138 MB (93 at the GPU rate); `threepoint` texture 160 → 136 MB (94),
  its sideways and `dunk` not yet complete. The LOD sets, the decoder and the switch are built and tested; turning it on is one knob.
- **`art.clothSway` ships 0.** The cloth sway the owner chose on 2026-11-13 is built (a vertex-shader sway on the jersey's tail and the
  shorts' legs, outward only), but how much the cloth moves is the owner's call and the owner sees it first. Its new feel numbers: gain
  0.0045 s, cap 4 cm, spring ω 12 rad/s and ζ 0.62, the bottom 35 % of each garment.
- `assumption:` the knob is `perf.autoLod` (the plan wrote `art.bodyLod`); LOD3 swaps triangles only and keeps the body's own materials
  (the brief's one-atlas LOD3 is not built); only the female kit body as shipped (`v0`) has a LOD set, not the rerig files; every level
  number (triangle shares, map caps, the 4 % switch) is the art plan's own `assumption:`.

## owner 2026-12-04: art phase 5, courts in-engine

Relayed by the coordinator ("Start the next jobs"; the art pass, "The models should be console grade"). Carried out on `lane/art-courts`
(`docs/PLAN-ART-10PHASE.md` phase 5; details and every number in `docs/FEEL-PANEL.md`, "art-courts"). No new art file, no new dependency.

Defaults taken by lane/art-courts (reversible, flagged; each knob's 0 is the court as before):
- **`art.courtLight` 1** (desktop and TV): the venue capture on the hoops courts' ball, glass and court; a rim light on the ball in the
  place's own key colour (gain 0.85, new look number). Phones (2) built, ships off: the phone capture never completes on the rig.
- **`art.courtVarnish` 1** (desktop and TV): a clear coat on the court (intensity 0.5, roughness 0.08, new look numbers). `assumption:`
  no hoops court is wood today, so the varnish goes on each place's court; the wood floor waits for the indoor arena (phase 6, an owner
  call). Phones (2) built, ships off (its cost is the court's pixels, which this rig cannot time).
- **`art.glassBackboard` 1** (desktop and TV): the scanned hoop's board turns to glass (the Physics Arena's glass), with its border and
  shooter's square painted on. **Flag:** the rim's luminance contrast rises in every frame measured, its colour distance moves −15 % to
  +6 % (a light backdrop through the glass instead of the board's dark slate). The owner judges the rim; 0 puts the painted board back.
  Phones (2, a screen-door, no draw) built, ships off.
- **`art.crowdReactions` 1**: eight crowd reactions (make, dunk, block, buzzer added to cheer, groan, stand, finish) from the existing
  clips, heard from the mic's calls, for the crowds already there (the Dunk's and 3-Point's stands, the Venice rail). **No watchers were
  added round the 1v1 and 3v3** — card d1-watchers stays the owner's open question.

Waiting for the owner:
1. **The glass and the rim** — keep `art.glassBackboard` 1, or 0 (the painted board) after seeing the pictures.
2. **The phone options** (light, varnish, glass at 2): every phone row holds with all three on (measured), but the phone capture does not
   run and the varnish's GPU cost is not measurable here; recommended: leave at 1 until a real-phone check.
3. Found, not changed: the Dunk's live particles read 13 against the row's 12 with every art knob off (lane phase1-close's).

## 2026-12-04: phase 1 close (lane/phase1-close)

Phase 1 of `docs/PLAN-FINISH-10PHASE.md`, "Basketball: smooth on phones", taken as far as the rig can take it. Coordinator brief, 2026-12-04:
the particles phase1-finish left open, 3 runs a side for all four hoops rows, the Dunk's scene guard, and this report. No tuned feel
number, budget, dependency or deploy file changed. Details and pictures: `docs/FEEL-PANEL.md` "phase1-close".

- **The Dunk's particles (12–14 against 12): fixed, 0 px changed.** They were the preload's shader-warm bursts, fired 60 m under the court
  and left to live up to 1.4 s. They are now cleared at the end of the frame that drew them (`perf.dunkWarmClear` 1, new; 0 = as before).
  In the same frozen frame, drawn vs left out: 0 px changed in 4 of 4 frames, upright and sideways. After: 4 particles in every run.
- **3-Point's particles (18 against 0): a real effect and a stale limit.** The 18 is the net splash on a make (1,513 px on the frozen
  sideways frame), and a hot hand adds the ball trail (19 live). It shows whenever a make lands in the 6-second window: 4 of this lane's
  6 runs. Not capped (anything that caps it changes what the player sees) and not raised. **Waiting on the owner** (card item 1 below).
- **The Dunk has a scene guard** (`scripts/hoops-phone-budget-tests.ts` `SCENES.dunk`, its own "as before" controls, mutation-checked).
- **Rows re-measured, 3 runs upright + 3 sideways each, as shipped** (worst of the six; draws / meshes / bodies / texture MB / particles):
  onevone 107 / 57 / 4 / 130 / 0, threevthree 206 / 84 / 8 / 166 / 0, dunk 131 / 76 / 7 / 201 / 4, threepoint 243 / 103 / 8 / 160 / 18.
  Written as measured: all but five. threepoint particles 18 is over its 0. onevone 107 draws, 57 meshes and 130 MB, and dunk 131 draws, are so
  far under their budgets that the table's rule (budget ≤ measured × 1.2 + slack) fails if written without lowering the budget. They keep
  their older readings (onevone 168 / 69 / 214, dunk 144, threepoint particles 0) and wait on the owner (card item 2).

**Phase 1's done line, per mode** (budget in brackets; 6 runs each, 3 upright + 3 sideways, all inside unless marked):

| Mode | Draws | Active meshes | Bodies | Texture MB | Particles | Rows real (no older number) |
|---|---|---|---|---|---|---|
| 1v1 | 107 (202) pass | 57 (83) pass | 4 (5) pass | 130 (256) pass | 0 (12) pass | **fail**: 3 older readings kept (card item 2) |
| 3v3 | 206 (208) pass | 84 (98) pass | 8 (10) pass | 166 (174) pass | 0 (12) pass | pass |
| Dunk | 131 (173) pass | 76 (81) pass | 7 (9) pass | 201 (220) pass | 4 (12) pass | **fail**: 1 older reading kept (card item 2) |
| 3-Point | 243 (264) pass | 103 (103) pass | 8 (10) pass | 160 (173) pass | **18 (0) fail**, 4 of 6 runs | **fail**: particles not written (card item 1) |

- No budget raised: pass. No visible change from a trim: pass (0 px). The Dunk scene guard: pass.
- Not measured by this lane, still open on the done line: the owner's phone PERF report for each mode (`docs/PERF-TAB-OWNER-STEPS.md`; the
  owner's), the rig's JS-per-frame p95 and first-4-s worst frame, 3-Point's press-to-shot latency, and the READY load times.
- **Phase 1 is not done** until the two card items below are answered and the phone reports are in.

**For the owner's card** (both reversible; the lane took neither):
1. **3-Point's particle limit is 0, and a make's net splash is 18.** (a) **Raise to measured**: the `threepoint` particles budget 0 → 18
   (the precedent's no-headroom raise; a perfect or money make adds 20 sparks and a hot hand the trail, so a longer window reads more), or
   (b) **trim the effect**: give 3-Point a phone ceiling like the Dunk's 8 (`ParticleBudget.PHONE_MODE_CEILING`), which cuts the splash to 8
   or fewer particles on phones. That is a visible change at the rim on every make. Recommended: (a). Pictures: lane scratch
   `phase1-close/evidence/threepoint-landscape-7.45s-net-splash-zoom.jpg` and `threepoint-landscape-*-particles-sbs.jpg`.
2. **Four budgets are looser than the table allows for today's numbers.** 1v1 draws 202 / meshes 83 / texture 256 MB and the Dunk's draws
   173 were set when those modes cost more (1v1 168 / 69 / 214 MB, Dunk 144). (a) **Lower them to the measurement + 20 %**: 1v1 129 draws / 69 meshes
   / 156 MB, Dunk 158 draws (a tighter guard; nothing on screen changes), or (b) **keep them** and the older readings stay in the rows.
   Recommended: (a), so a regression is caught at today's cost, not at last month's.

`assumption:` (flagged) the Dunk guard models the player and the rival dunker as the bodies in frame and counts the five rail onlookers
for textures only (their draws and meshes are in the measured base), from the sideways scene census.

Checked again on the merged release (ee8f3662, after art-p1 and art-pipeline; one run per mode and orientation): every number at or below the
3-run worst above (1v1 95 / 51, 3v3 184 / 71, Dunk 129 / 76, 3-Point 241 / 103 sideways; draws / meshes). art-p1's head ink made 1v1 and 3v3
cheaper, so card item 2 would also cover 3v3's active-mesh budget (98, against 71 measured) if the owner picks (a).

## owner 2026-12-04: the 1v1 rival who defends (lane/ai-defender)

The owner's "Start the next jobs" (2026-12-04), and the card item **"1v1: a rival who actually defends"**, recommended **"Build it now"**.
`assumption:` that go covers this item (it was on the card the go answered); flagged here so it can be overturned. The bar stays the
owner's: "The next deploy basketball wise should compete against 2k" (a feel benchmark only; nothing copied).

What was built, every piece behind a new knob whose 0 is the rival before (group "Hoops · AI defender"; numbers in FEEL-PANEL
"ai-defender"), shipped **ON** because the measured targets were met at PRO:
- **A beaten man recovers** (`hoops.aiRecoverOn` 1, `aiRecoverBurstX` 1.3, `aiRecoverLeadSec` 0.35): he sprints a recovery path on his
  own legs, cutting you off on your line to the rim if he can still get there first, else trailing at your hip for the chase-down.
- **He reads the shot late and chases down layups** (`hoops.aiChaseJumpOn` 1, `aiChaseMinLeadSec` 0.12): a man shook at your gather
  gets his hand up once he is back in reach, and on a layup with time left he can jump at it from behind. The block is still his hand on
  the ball.
- **His block jump leans toward the ball** (`hoops.aiBlockLeanM` 0.25 m), at your jumper / finish release only.
- **Cut-off angles on a drive** (`hoops.aiCutoffLeadSec` 0.2 s).
- **He reads your favourite side** (`hoops.aiHabitReadOn` 1): ROOKIE never, PRO at most 35 % of the time, ELITE 75 %.

Decisions taken on the standing rule (reversible, flagged):
- **ROOKIE stays the rival before** (`hoops.aiRecoverRookie` 0), the audit's recommendation. Measured with the group on at ROOKIE, the
  rookie stopped 3.3 possessions in 10 and blocked 5 shots in 22, more than ELITE.
- **No tuned number changed.** The rival's run and sprint speeds, his block-jump choice (0.45), the reaction delays, the bump strip, the
  contest model and the block geometry are as they were. The new recovery burst is a new number (×1.3, only while he recovers): flagged.
- The player's points per possession fall at PRO (see FEEL-PANEL), which is the intent; the owner judges the feel on the phone.
- `assumption:` the habit is the SIDE a move goes (left / right), not the move's name: the same flick throws a hesi, an in-and-out or a
  between-the-legs by the ball hand, so "the same move" to a player is the same way.

## owner 2026-12-05: "Right runs right" on every device (lane/padright)

Card, tapped 2026-12-05 02:39 UTC: **"'Right runs right' on controllers too?" → "Yes, every device"**. Background: touch-2k shipped
`hoops.retreatScreenRead` 1, which read the 1v1 backpedal by screen direction on a touch screen only (its brief said the pad and the keys
must not change); on a controller and the keyboard a push to screen-right from the check still backed off slowly with the chest to the rim.

Built: a new switch, **`hoops.retreatScreenReadPad` 1** (group "Hoops · touch"), that carries the screen read to a pad and the keys while
`hoops.retreatScreenRead` stays at 1. 0 is exactly the touch-only game before; `hoops.retreatScreenRead` 0 still turns it off for every
device and 2 still forces it on. Chosen over shipping `hoops.retreatScreenRead` 2 so the panel's rule (0 = before) holds for the new
behaviour and touch-2k's row is not edited. **No tuned number moved**: the backpedal's cap (`hoops.retreatSpeedK` 0.7), its 55° cone round
screen-down, the jog and turbo speeds are as they were. Measured on the real 1v1 per device, upright and sideways: docs/FEEL-PANEL.md
"padright".

## owner 2026-12-05: watchers round the 1v1 and 3v3 courts (lane/watchers)

Card tapped 2026-12-05 02:39 UTC, relayed by the coordinator: "People watching around the 1v1 and 3v3 courts" → **"Yes, add watchers"**
("Living courts: a handful of animated watchers at the sidelines (not the stands removed in September). Kept inside each court's phone
limits."), and **"Keep"** for the new crowd reactions (`art.crowdReactions`). This answers art-plan item 4 (2026-12-02) and card
d1-watchers (art phase 5). Numbers and pictures: `docs/FEEL-PANEL.md` "watchers".

What was built, shipped **ON** (each knob's 0 is the court as before; with `art.courtWatchers` 0 nothing is built at all):
- **`art.courtWatchers` 1**: people on their feet in twos at the far sideline and at the two baseline corners — never behind the board,
  never on the side the high view stands, never on the court, outside the 3v3 cage. Not stands (the owner removed those 2026-09-05).
- **`art.courtWatchersDesktop` 8**, **`art.courtWatchersPhone` 4**, **`art.courtWatchersPhoneBodies` 2** (on a phone the four wear two of
  the crowd's bodies, two draws). Real 3D bodies on a phone too (the owner's Venice answer, 2026-11-18: "not cut-outs").
- They react to the plays with the eight crowd reactions (a make, a dunk, a block, the buzzer and the win). The bodies' arms cannot clap
  yet (art phase 6): a reaction is the body's posture and bob.
- A watcher the camera would look through (a replay's low angle, the follow camera a player can switch to) is put away until the view
  is clear. The default cameras never meet one (measured; the test holds it).

Defaults taken by lane/watchers (reversible, flagged):
- `assumption:` Orbit gets no watchers (its court floats in space; people on the starfield would read as a bug).
- `assumption:` the far sideline and the corners, not the near sideline: the high view stands off the near (+x) sideline in both modes,
  and at Venice the boardwalk rail already stands there.
- On a phone in 1v1 / 3v3 the watchers' one map is uploaded at 512² (the half-court far-prop cap), which keeps 3v3's texture memory
  inside its 174 MB.
- No `mobileBudget.json` change (lane budgets holds it this round); no mode file changed; no new art file; no dependency.

## owner 2026-12-05 (card, 02:39 UTC): phase 1's two budget items (lane/budgets)

Relayed by the coordinator. Carried out on `lane/budgets`: only `lib/babylon/config/mobileBudget.json` changed (details and every run in
`docs/FEEL-PANEL.md`, "budgets"). Nothing on screen changes.

1. **p1-3pt-splash: "Raise the limit to 18 (keep the splash)."** Done, and taken further as the card asked ("check the hot-hand ball
   trail … set the limit to cover the shipped look"): an ordinary make is 18 live particles, a make on a hot hand 41 (the ball trail
   23 + the splash) and a money-ball make 93 (+ the mode's sparks 20 + the rim's money sparks 32), measured. The `threepoint` particles
   budget is **0 → 118**: the 93 measured plus the rim flame of a hand on fire at its phone bound (25, not seen in the runs). **Flag:**
   the limit is 118, not 18, because 18 would fail on every hot-hand make. `assumption:` a money make on a hand on fire is the worst case.
2. **p1-tighten: "Lower them to measured +20%."** Re-measured fresh (3 runs upright and 3 sideways a row, the rows' own rig), every
   measurement written, and each loose limit lowered to ceil(measured × 1.2): **1v1** draws 202 → 126, active meshes 83 → 69, texture
   256 → 156 MB; **Dunk** draws 173 → 155. Every other budget of the four rows was already at or under measured + 20 % and is unchanged.
   1v1's new draws and meshes keep the room the sideline watchers need (lane watchers' 3v3 run: +4 draws, +4 meshes, +7 MB); the
   coordinator re-checks 1v1 and 3v3 after watchers lands (3v3 reads 204 of its 208 draws today).

Found, for the owner (not changed):
- **The Dunk's particles: no longer over.** 4 in every run (art-courts' 13–14 was measured before phase1-close's fix reached it).
- **1v1 and 3v3 particle limits are 12, and a make's net splash is 18 in both** (the 6 s window read 0: no make in it). The same stale
  limit 3-Point had. Options: (a) raise each to its measured make (as 3-Point), or (b) give them a phone ceiling (the splash shrinks on
  phones, a visible change). Recommended: (a), after a longer census measures them. Neither was done here.

## owner 2026-12-05: the Sanctuary's look pass (lane/env-sanctuary)

Owner, chat, relayed by the coordinator: *"The models and the environments still need big updates. For just about every game mode.
Story mode, Venice, the sanctuary, etc."* Picks: **"Worlds first"** (Story World 1, Venice and the Sanctuary in parallel) and **"Build
now + owner's art agent"** (in-engine now with code and free CC0 files; the art agent makes the hero models from a brief per world).

Built for the Sanctuary, shipped **ON**, group "Art · Sanctuary" (each knob's 0 is the garden exactly as before; with all five at 0
nothing is built): `art.sanctuaryLight` (sun, CC0 sky, haze, light shafts), `art.sanctuaryGround` (CC0 lawn, paths, cobbles, stone,
wood, water, the hills), `art.sanctuaryDressing` (grass, flowers, reeds, stones, the spring, lanterns, far trees, the old tree),
`art.sanctuaryLife` (the breeze, butterflies, glints, ripples, birds), `art.sanctuarySound` (a breeze bed instead of the stadium murmur).
The hero models the garden needs are in `docs/ART-BRIEF-SANCTUARY.md`, ready to paste. Numbers and pictures: `docs/FEEL-PANEL.md`
"env-sanctuary"; the plan: `docs/PLAN-ART-10PHASE.md` "The Sanctuary".

Defaults taken by lane/env-sanctuary (reversible, flagged):
- `assumption:` "Keep placeholder tints" (2026-12-01, round 2) covers the garden's structures too: the shelter's roof keeps its red, the
  beds their yellow, the crystals their violet, the fruit their colours; this pass changes their surfaces (wood, stone), not their hues.
- `assumption:` the Kenney kit's mint-teal leaves are not a palette choice: the kit trees in the garden take natural greens.
- `assumption:` the time of day is a calm late morning (the sun 50° up, ahead-right of the gate), not golden hour: "peaceful,
  hopeful" read as a bright, soft day. One number (`GARDEN_LIGHT` in `lib/sanctuary/art/gardenArt.ts`) moves it.
- `assumption:` the beach-and-pier photograph behind the garden (the "park" backdrop's bake) was a placeholder, not a choice: the CC0 sky
  and the hills replace it while `art.sanctuaryLight` is on.
- No `mobileBudget.json` row exists for the Sanctuary; nothing was added (the brief: never edit the limits). Measured against the
  Adventure's phone budget (450 draws, 300 active meshes) and the table's ceiling; see FEEL-PANEL.
## owner 2026-12-07: every mode and feature gets a place in the open world (lane/world-map-spec)

Relayed by the coordinator. The owner, verbatim: **"All of the game modes and features and functions of the app should have physical
locations within the open world story map. There should be a music studio, a dance studio, basketball gyms, spec every location that
exist within our ecosystem system. Race tracks, remember every game modes and function of the app, there should be gyms, restruants,
we could really brain storm this out to be the most interactive world."**

The owner's picks (2026-12-07):
1. **World first, menus stay.** Going to a place is the main way in; a quick menu and the map's fast travel still jump straight there.
2. **Home city + planets.** One big home city with districts holds every mode and feature (including the childhood neighbourhood,
   Venice Beach and new districts); the planets after Chapter 2 add themed versions and their story levels.
3. **Core open, rest by story.** Basics are open from day one; other places open as the story brings them back to life (drained →
   restored).
4. **Real services.** Buildings open the real pages (coach booking, marketplace, store, wallet and the rest). Payments, prices and legal
   text stay on the real pages exactly as now.

Added the same day (relayed by the coordinator), verbatim:
- **"Brainstorm creator card usage and a place for creator cards in the open world."**
- **"Even a physical place for nexus, so I can help people make their own games. Brainstorm."**
- **"You should be able to play the games you make multiplayer within the app."**

The spec is `docs/WORLD-LOCATIONS-SPEC.md` and the place list `docs/world-locations.json` (a design lane: no code, no tuned number,
no schema, no dependency). It holds:
- the inventory of all 234 routes and every mode;
- the home city (Lanternside `[PLACEHOLDER]`) with twelve districts;
- 108 places in the city plus 5 later-world landings;
- Creator Cards in the world (§4c, Evolution Hall `[PLACEHOLDER]`);
- the Nexus campus (§4d);
- multiplayer for player-made games (§4e);
- the build outline and a 12-phase plan;
- 23 open owner decisions, each with a recommendation (§6.1).

Defaults taken by lane/world-map-spec (reversible, flagged):
- `assumption:` the childhood neighbourhood is **Stormside**, Chapter 2's Stormside Courts (World 2 in the story's data). The pick
  called it "Story World 1"; World 1 in the data is Stonerise, which stays a gate world. This is decision 2 on the list.
- `assumption:` a story place's door still opens its game while drained. The menu always does. This is decision 3.
- `assumption:` no Creator Card of an under-18 account appears anywhere in the world (CARD-SAFE-1 is stricter than "under 13").
- `assumption:` "Forge Floor" is renamed the Build Floor, to avoid another game series' editor-mode name.
- `assumption:` the "7 Dec art/env picks" named in the lane brief are not in the repo at `ff02ad0f`. The spec follows the
  2026-12-05 env picks ("Worlds first", "Build now + owner's art agent").

## owner 2026-12-07 (later): the in-house channel and in-world promos (lane/world-map-spec)

Relayed by the coordinator. The owner, verbatim: **"Put a live stream of our own in house stream and advertising like how it is in
2kTV in the open world."** The basketball series' in-game TV show is a feel and scope benchmark only: it is never named in game text,
and no format names, graphics, set or hosts are copied.

The owner's picks:
- **Ads: in-house promos only.** Billboards, screens and the show promote our own things: new modes, events, tournaments, creators,
  made games, store items. **The standing rule "No ads ever inside the app" (2026-10-20) stays.** No tracking and no third-party ads.
  Sponsors are a later, separate, owner-approved brand-policy item, and not part of this.
- **The channel shows all four:**
  1. a weekly show hosted by the voice cast, with a quiz or poll paying cosmetics or XP inside the daily caps and no cash value;
  2. the owner's live streams on the city's screens, with watch parties at the Bandshell and the schedule on billboards;
  3. opt-in player highlights;
  4. live events across the city's screens.

Specced in `docs/WORLD-LOCATIONS-SPEC.md` §4f (the Broadcast House `[PLACEHOLDER]`, where the channel plays, the promo feed, phone
playback, what is new), with the places in `docs/world-locations.json`, the build step in §6 and decisions 24–28 in §6.1.

Defaults taken by lane/world-map-spec (reversible, flagged):
- `assumption:` in-world promos extend the Live page's existing house slots (`lib/stream/program-guide.ts` `AD_SLOTS`, `label: 'FEL'`)
  and never use its `'AD'`, `'SPONSORED'` or `schedule_sponsor` options.
- `assumption:` no highlight from an under-18 account is shown publicly (the CARD-SAFE-1 line). Camera films are never eligible.

Found, not changed:
- Nothing streams today: `/live` has no player and no stream URL, and `hlsUrlResolver` is not built.
- `watchXp` is written but called by nothing.
- The house promo "Build your Creator Card" links to `/cards` (the boost shelf), not the card editor on `/profile/edit`.

## owner 2026-12-05 (card, 21:00 UTC): flick moves — the 95 % target retired, ~94 % accepted (lane/flick-slices)

Card: **"Flick moves: the 95% target can't be reached by reading flicks better" → "Accept ~94% (equalise the slices for +0.5)"**.
Background: lane/padright found that under the audit's thumb model (each flick aimed with a ±12° error, the eight directions equally
likely) no eight-way reader can read more than 93.92 % of flicks as meant, and the shipped slices read 93.45 %
(docs/FEEL-PANEL.md "padright").

Decided:
- **The ≥ 95 % flick-intent target (docs/CONSOLE-1V1-AUDIT.md §4 C4 / T2) is retired. ~94 % is the accepted bar** for touch flicks under
  the audit's thumb model. Reaching 95 % would need a steadier aim, fewer flick directions or play data (padright's options); none was
  chosen.
- **Touch flicks are read with eight equal 45° slices**: new knob **`touch.flickEqualSlices` 1** (group "Hoops · touch"; 0 = the old
  slices). A controller and the keyboard keep the old slices (`DIAG_MIN` 0.42: 49.7° for left / right / up / down, 40.3° for the
  diagonals) whatever the knob says. Measured and flagged in docs/FEEL-PANEL.md "flick-slices": the straight flicks (hesi,
  between the legs, in and out, the step-back) each lose about 2.2 points, the diagonals (crossover, behind the back, size-up, the
  step-back toward the ball) each gain about 3.2.

## owner 2026-12-07: hoops "Animation polish" (lane/anim-polish)

Picked as the top player fix for closing the gap to a console basketball game: "Feet stay planted (no sliding), head and eyes follow the
ball, hands lock onto the ball, smoother blends between moves, jersey and hair bounce." Numbers, parity and pictures: docs/FEEL-PANEL.md
"anim-polish".

Built, every part behind a new knob (group "Anim · polish"; 0 = the drawn pose before, to the bit), shipped **ON** because the measured
targets moved the right way with the game itself unchanged frame for frame:
- **Planted feet** (`anim.polishFootLock` 1): a foot on the floor is locked where it landed and steps through the air when the clip moves it.
- **Head and eyes** (`anim.polishLook` 1): a defender watches the chest of the man he guards; everyone watches a loose ball or a shot.
- **Hands on the ball** (`anim.polishHandBall` 1): the dribble hand meets the ball at the top; the free hand goes on a held ball.
- **Smoother blends** (`anim.polishBlend` 1): one-frame snaps of the spine, neck, head and arms are eased (the legs are the foot layers').

Decisions taken on the standing rule (reversible, flagged):
- **No tuned number changed**; every polish number is new. Drawn only: no speed, timer, hitbox, contact or the ball moves.
- `assumption:` in 3v3 the defender who watches the man is the defending body nearest the ball carrier (a switch or a double reads right).
- Babylon's BoneIKController is not used: on this rig it decomposes into non-uniform scale (the 2026-09-03 finding in FootPlanting.ts);
  the lane uses the repo's own two-bone IK. No dependency.
- **Not done**: jersey and hair bounce (no hair or cloth bones on the shared rig; left for after players-cc0); a planted sprint (needs a
  faster dribble-run stride, which moves the stride-locked ball: the owner's call).

## owner 2026-12-05: World 1 (Stonerise) in-engine art pass, and its art-agent brief (lane/env-world1)

Owner (chat, relayed by the coordinator): *"The models and the environments still need big updates. For just about every game mode.
Story mode, Venice, the sanctuary, etc."* Picks the same day: worlds first (Story World 1, Venice and the Sanctuary in parallel); build
in-engine now with code and free CC0 assets; the owner's art agent makes the hero models from a brief per world. Built on
`lane/env-world1`; the numbers and pictures are in `docs/FEEL-PANEL.md` "env-world1".

- Two switches, group "Art · Stonerise", both **shipped at 2 (desktop, TV and phones)**, each 0 = World 1 exactly as before (nothing
  built): `art.world1` (sky, light and air, CC0 surfaces, causeways, the old court, columns, stands, lanterns, banners) and
  `art.world1Life` (sway, banners stirring, birds, the cloud sea's drift, light motes on desktop/TV).
- The brief for the art agent: `docs/ART-BRIEF-WORLD1.md` (ten hero models in priority order, ready to paste).

Defaults taken (reversible, flagged):
- `assumption:` **World 1 is Stonerise, not the childhood courts.** The coordinator's brief described World 1 as "the childhood courts
  and neighbourhood the hero rises from"; in the game the owner approved (card v14, STORY-PROPOSALS §1.3–1.4, §3) those courts are
  Chapter 2's world (Stormside Courts), which is outlined but not built. This lane dressed the World 1 that plays (Stonerise) and gave its
  arena floor an old court, so the climb ends on a court; the childhood court's prompt is in the brief's appendix, queued for Chapter 2.
- `assumption:` the mood: late morning, a cumulus sky, warm stone bounce, a horizon haze, islands over a sea of cloud. The hub (Crossroads
  Court) keeps its own light and sky: Stonerise's blends in by the camera's position across the void between them.
- `assumption:` the old court's lines are faded rust-red paint (white paint did not read on pale stone).
- Floating rocks built from the nature kit's rocks were tried and taken out (pale low-poly shapes through the haze); they are item 7 of
  the brief.
- No tuned feel number moved; no path, collider, spawn, encounter or story trigger changed (`stonerisePlan.test.ts` holds it). The story
  camera keeps out of the new stands, columns and arch as it already keeps out of the blocks and trees (its existing clear-view rule).
- No `mobileBudget.json` change.


## owner 2026-12-05: Venice's environment, in-engine now; the hero models from a brief (lane/env-venice)

Owner, 5 Dec (chat, relayed by the coordinator): "The models and the environments still need big updates. For just about every game mode.
Story mode, Venice, the sanctuary, etc." Picks: **worlds first** (Story World 1, Venice and the Sanctuary in parallel); **build now + the
owner's art agent** (in-engine light, sky, water, materials, props and life with code and CC0 files now; the art agent makes the hero
models from a brief per world, swapped in as they arrive). Venice's part, carried out on `lane/env-venice` (numbers and pictures:
`docs/FEEL-PANEL.md` "env-venice"):

- Seven knobs in a new group **"Art · Venice"**, each 0 = the hub as before: `art.veniceSea` 2, `art.veniceSun` 2, `art.veniceGround` 2,
  `art.venicePalmSway` 2, `art.venicePier` 2 (every tier: no draw or texture added on a phone), `art.veniceProps` 1 and `art.veniceLocals` 1
  (desktop and TV only: the phone row `venice_hub` has no draw to spare).
- **The brief:** `docs/ART-BRIEF-VENICE.md`, ready to paste, in priority order: the boardwalk shop kit, the palm family, the lifeguard
  tower, the pier kit, the boardwalk furniture kit, the Lamplit Gate.

Defaults taken (reversible, flagged — the owner's eye is the judge of the look):
- **The sun is moved for the hub only**: from the golden-hour mood's ESE ~55° up to WSW ~32° up over the ocean, 2.4 → 2.8, #ffb36b →
  #ffc48a, hemisphere 0.75 → 0.85, so the sunset in the sky, the light on the ground and the glitter on the sea agree. `assumption:` a
  Venice sunset belongs over the water; `art.veniceSun` 0 restores the mood's sun.
- `assumption:` the ktx2-encoder devDependency the owner approved (0.6.0) is in `package.json` but not in the shared `node_modules`; the
  nine ground maps were encoded from the registry's tarball in the session scratchpad (nothing installed, nothing added).
- No `mobileBudget.json` change; no walk, collider, ring, trigger or tuned feel number moved.


## owner 2026-12-05 (card, 21:00 UTC): 3-Point "Hold 18", and 1v1 / 3v3 "Raise to fit the splash" (lane/fx-phone)

Relayed by the coordinator. Carried out on `lane/fx-phone`; details, every run and the pictures' names in `docs/FEEL-PANEL.md` "fx-phone".

1. **"3-Point: the limit had to be 118, not 18" → "Hold 18: trim hot-hand and money-ball effects on phones."** Done behind
   `perf.threePointPhoneFxCap` (ships 1; 0 = today's phone look), phones only. On a phone 3-Point now fires one particle effect, the net
   splash (18, the owner's signature). The hot hand's ball trail, the money and perfect makes' sparks and the rim's flame and embers are
   not fired; instead the hot hand's ball flies glowing inside a flame-orange halo, the money ball keeps its gold, gold halo, gold flash
   and ring of light, and a rim on fire wears a crown of flame (one see-through mesh on the iron). Measured on the phone profile with a
   driver that builds a streak: worst frame **114 → 18** live particles (a money make on fire), 0 frames over 18 after. Draws and active
   meshes unchanged (248 / 112–113 both). Desktop and TV: unchanged by construction (the knob is read only on a phone; nothing new is built there); the rig's desktop frame check is still open (the desktop scene is too slow for a hold to reach a make, and the rig was then held for the release smoke). `mobileBudget.json` threepoint particles: measured
   93 → 18, budget **118 → 18**. **Flag:** new look numbers (the halo's colour and size, the ball's glow, the crown's size, strength,
   flicker and turn), all phone-only; the owner's eye is the judge.
2. **"1v1 and 3v3: the net splash (18) is over their particle limit (12)" → "Raise to fit the splash (after a longer count)."**
   Done in `mobileBudget.json`: **1v1 particles 12 → 18** (the longer count, 24 game s on
   the rows' own pad, read 18: one make's splash), **3v3 12 → 18** (no make landed in its counts, 24 s and 14.6 s: the rig's pad does not
   score in 3v3; the limit is the splash's 18 from the code, `assumption:`). Not counted, found in the code: a 3v3 big shot adds sparks
   (38 with the splash), a hot hand's shot trail (≈ 20) and dust on a drift (26) can go past 18 on a phone in both modes — reported, not
   capped (not measured past 18). 1v1 seeds 11 / 13 and 3v3 seed 13 not reached on the shared rig.

Defaults taken by lane/fx-phone (reversible, flagged):
- Light instead of a shared 18 budget: the effects overlap (a fire burns all possession; two balls fly at once), so sharing would trim the
  splash or need per-frame bookkeeping; a glow and a crown read better at phone size than a 0.1 m trail and five embers.
- Under reduced motion on a phone a money make has no ring of light or net flare (as on every tier) and, now, no sparks either: it shows
  the gold ball, its halo and the splash.
- `assumption:` two makes landing inside one splash's life (0.4 s) would read 36; not seen in any run (the meter spaces the releases).
## owner 2026-12-07: "Did we improve our models? Trying to close the gap between us and 2k." → "Both" (lane/players-cc0)

Relayed by the coordinator. **"Both"**: start a players job now with free CC0 parts, while the owner's art agent makes the console-grade
players of `docs/ART-BRIEF-CONSOLE-GRADE.md` §1.7; theirs replace ours when they arrive. So everything here is built to the brief's names
and slots (§1.2 shape names, §1.3 parts and material names), and the face driver drives the agent's glTF morph targets the same way.
Numbers, pictures and the phone rows: `docs/FEEL-PANEL.md` "players-cc0".

Built, shipped **ON** (each knob's 0 is the face as before):
- **`art.faceRig` 1**: the CC0 face rig on every MakeHuman body (the kit bodies and the 24 forge rivals): 51 face shapes with the brief's
  names; on desktop and TV eyeballs, a cornea, a lid shadow and tear line, teeth, gums, tongue and lashes; on a phone the shapes only.
- **`art.faceLife` 1**: blinks, eye looks, an effort face on shots and dunks, a shout on a big make, a smile on a small one.

Defaults taken by lane/players-cc0 (reversible, flagged):
- `assumption:` the CC0 jaw is named **`jawDrop`**, not the brief's `jawOpen`: on the kit `jawOpen` is the Creator's own slider (a shape
  3.5 % the size of a real jaw drop), and reusing the name would have changed every saved face that sets it. The agent's files use
  `jawOpen` for the full jaw and the driver uses it there.
- `assumption:` the shapes are **not glTF morph targets** on the CC0 bodies but one shared texture read in the vertex shader: as morph
  targets they cost ~11–22 MB of GPU memory per body and un-merge the phone's merged body on every blink. The agent's files keep real
  morph targets (the brief); the Closet never lists the CC0 shapes as sliders.
- `assumption:` on a phone no brow shapes (a phone rival's brow card cannot follow them) and no new parts (no room in the 3v3 row).
- `assumption:` the shout goes to the body that **played a shot clip in the last 4 s** when the booth calls the play (the booth does not
  say who scored); a celebration clip shouts on its own.
- On desktop a forge rival's own brow card is hidden for art-p1's fitted brows, which follow the brow shapes (the card cannot).
- Every expression weight and timing is a **new look number**, not a tuned feel number; none changes play.

Not done here (the art agent's, or the next pass): the head at ≥ 12k triangles and the body at 35–45k (no subdivision: the code-built
clothes, the brows and the kit packs are fitted to today's triangles), face maps (ORM, thickness, cavity), new hair cards and low shells,
textured jerseys and shorts with baked folds, `art.clothSway` re-test.

## owner 2026-12-08: close the gap to a console basketball game — "variety + presentation" (lane/variety-presentation)

Relayed by the coordinator: the owner picked **"variety + presentation"** for the players, on top of what landed this week (the CC0
faces, the animation polish, the court look). A console sports game is a quality bar only: none of its names, logos, graphics or UI is
copied, and no game text names one. Numbers, pictures and the phone rows: `docs/FEEL-PANEL.md` "variety-presentation".

Built, ten switches in the feel panel's new group **"Presentation · players"**, each at 0 = the game before this lane:
- **Body variety for the AI** (`look.npcBodyVariety` 1, desktop and TV): every AI body on a basketball court is dealt a build (lean,
  wiry, athletic, strong, power, heavy) through the Creator's own shape renderer — bulk on the skin and the clothes, the hands and feet —
  with no bone moved, so no hitbox, reach or ball changes.
- **More pieces** (`look.npcAccessoryVariety` 1, desktop and TV): three code-built accessories added to the kit — an **arm band**, a
  **knee sleeve** and a **wide terry headband** — about half the AI bodies get one more piece, in white, black or their outfit's accent.
- **Own shoes** (`look.npcShoeVariety` 1, every tier): a team in one jersey no longer stands in one pair of shoes.
- **Sweat over a game** (`look.gameSweat` 2, every tier; `look.gameSweatFullMin` 8): every player's skin takes more sheen and a touch
  of darkness, and the jerseys darken like damp cloth, with the minutes of live play.
- **The intro close-up** (`pres.introCloseUp` 1), **the celebration** (`pres.celebrateCam` 2: a slow close-up on the winner before the
  result card, phones too), **depth of field** on both (`pres.dof` 1, desktop and TV) and **a broadcast grade** on the presentation shots
  (`pres.broadcastGrade` 1).

Decisions taken on the standing rule (reversible, flagged):
- **The player's own character is never touched**: the variety runs only on bodies that do not dress themselves.
- **Heights do not vary on the 1v1, 3v3, Dunk and 3-Point courts.** The owner's REACH-FREEZE rule (2026-09-29) spawns every body there at
  the standard frame, because a taller body releases the ball higher. The builds carry the variety there; casual places also vary height
  inside the play clamp. Lifting it needs the R4 / R5 play-frame work first (playFrame.ts) — the owner's call.
- **Phones keep today's bodies and pieces** (they get the shoes, the sweat, the close-up, the celebration and the grade): a shaped body
  keeps its full-detail parts on a phone (the far-LOD swap keys on the morph count) and the 3v3 phone row has 4 draws to spare.
- **The whole-game broadcast tone curve** (`pres.broadcastTonemap`, Khronos PBR Neutral instead of ACES) is built but **shipped OFF**: it
  changes live play's look, which is the owner's eye to judge (A/B in the lane's evidence).
- **No tuned feel number changed**; the gameplay camera, its distances and every timing are untouched. The celebration holds the result
  card 2.8 s after a WIN (any press skips it); the result itself is unchanged.
- `assumption:` every build's bulk, the pieces' sizes, the sweat amounts and its 8 minutes, the close-up and celebration framings and the
  grade's values are look numbers chosen by eye; the variety, the sweat and the cameras apply to the 1v1 and 3v3 (the builds also to the
  other hoops courts); the other walk-in modes keep their intro.

## owner 2026-12-07: sharper edges (lane/sharp-edges)

Pick (closing the gap to a console basketball game): **"Sharper edges: smooth the jagged edges on hair, jerseys and outlines (better
anti-aliasing), and sharper textures on phones using the new compression."**

Taken by lane/sharp-edges (reversible, flagged; docs/FEEL-PANEL.md "sharp-edges"), group "Render · edges", each 0 = the frame before:
- `render.edgesAA` **1**: the desktop's 4x MSAA reaches the frame again. Found on the rig: in every mode with replays the replay's
  depth of field rebuilt the post pipeline behind the SSAO, so the scene was drawn into a 1-sample pass and the desktop had no
  anti-aliasing at all. Phones keep their FXAA.
- `render.phoneSharpen` **0 (off)**: a light phone sharpen (0.15) gives back about a fifth of the detail FXAA softens, but it is one
  more draw and the Venice hub's sideways frame would be 67 against its 66 budget. **Owner's call:** raise that row by one and turn it
  on, or keep it off (`?render.phoneSharpen=0.15` to see it).
- `render.hairCoverage` **1**: hair cards hold their strands with distance on every screen, and use alpha-to-coverage on desktop and TV.
- `render.groundAniso` **1**: every floor and ground at up to 16x anisotropic filtering.
- `render.highBackingMpx` **0 (off)**: a desktop-class GPU could draw more than 2.1 M pixels on a HiDPI screen; recommended 3.7, left
  for the owner's own screen (`?render.highBackingMpx=3.7`) because no GPU frame time can be taken on the rig.

Waiting on the owner:
- **Phone textures with KTX2 at higher resolution: blocked.** The encoder `ktx2-encoder` 0.6.0 is in package.json (approved
  2026-12-04) but not in the shared node_modules, and lanes may not install. With it, a phone could keep the kit body's 2048² skin
  and 1024² hair (today capped to 1024² and 512²) for the same GPU memory (KTX2 transcodes to about 1 byte a pixel against RGBA's 4).
  Next step: install it on the build machine and run the existing LOD build's KTX2 step at full size for the phone files.
- **art.skinScatter stays off.** With this lane's fix the pre-pass is multisampled, but the skin's silhouette still steps on the rig
  once the scattering composes the frame; a real desktop GPU is the judge.

## 2026-12-08 — the story inside its phone row (lane/adv-phone)

The finding (lane/env-world1, PR #789): on a whole-world phone sweep the story's World 1 was already over its phone row
(`adventure-story`: 86 draws, 52 active meshes, 80 live particles) before its new look. The owner's standing principle ("Basketball
smooth on phones", the standard for every mode) and the brief: fit the game to the row, raising a limit is the last resort. Built on
`lane/adv-phone`; the numbers and pictures are in `docs/FEEL-PANEL.md` "adv-phone".

- Three switches, group "Perf · story phone", **phones only**, each 0 = today: `perf.storyPhoneStreaks` 1 (the speed streaks at most
  48 alive, the grind sparks 24), `perf.storyPhoneScene` 1 (the hub's props one batch, the stand-in bodies one mesh each, the dressing
  kept out of the phone's shadow map as its builders meant), `perf.storyPhoneFarHub` 250 m (past it the hub's small dressing is not
  drawn; its floor, rim and upper level always are). Desktop and TV never read them.
- No limit raised or lowered. Measured on the whole-world sweep, 3 runs upright and sideways: draws 109 → 77–81 (row 86), active
  meshes 55 → 39 (52), live particles 72–168 → 48 (80). The row's notes gain the whole-world sweep as its method (`mobileBudget.json`
  `profile`, one dated sentence) and its measured draws / meshes / particles are re-written.
- **Finding for the owner:** the story's texture memory reads 36 MB on the sweep's formula against the row's recorded 100 and budget
  120. Not re-written or lowered here (lowering a budget is the owner's call).

Defaults taken (reversible, flagged):
- `assumption:` the cap numbers (48 streaks, 24 sparks) and the far-hub distance (250 m) are new numbers, not tuned feel numbers: no
  speed, timing or camera number moved. Their reasons are in `storyPhonePerf.ts` and the pictures in FEEL-PANEL.
- `assumption:` "no visible loss" was judged on the same frozen frame with the switches on and off (the play camera, upright and
  sideways, three spots); the few small shadows taken out (the hub's rocks and oaks across the void, World 1's birds) were meant never
  to be there on a phone (dress.ts, stonerise.ts) and are named in the knob's text.
- The Live tab's "Build your Creator Card" promo opened `/cards` (the boost-card shelf); it opens the card editor,
  `/profile/edit#card`, now. A link fix, no copy change.

## owner 2026-12-07: "Shots fit the moment" (lane/game-shots)

The owner's pick for closing the gap to a console basketball game: **"Shots fit the moment. The game picks the right shot for the
situation: floaters, fadeaways, step-backs, layups by approach angle, dunks by run-up. How closely you're guarded really changes the odds.
Moves chain into each other smoothly instead of snapping between clips."** A feel benchmark only: no named move, UI or data of any game.
Numbers, runs and pictures: `docs/FEEL-PANEL.md` "game-shots"; the clips still missing: `docs/ART-BRIEF-ANIM-SHOTS.md`.

Built, every part behind a new knob (group "Hoops · shots"; 0 = the game before):
- **The pick, 1v1** (`hoops.shotSelectOn` **1**): the runner (driving, still attacking, a body ahead, 3.4–4.6 m), the face-up fade (him on
  your chest, the stick pulled back), the step-back and the pull-up named and priced, the layups by approach angle (the finger roll down
  the middle, the baseline layup on the outside hand, the euro off the wing with him in your path), floaters and layups on the hand away
  from him, the dunk by run-up (a short gather: the two-hand flush; a long run: the tomahawk).
- **The odds, 1v1, both sides of the ball** (`hoops.shotOddsOn` **1**): on a jump shot a man beside or behind you contests less than one in
  front (`hoops.contestBehindK` 0.4); a contested jump shot's green narrows a little more (`hoops.contestBiteJump` 0.3); a harder shot of
  its kind has a narrower green. The open green, its centre and timing, the free finish and every tuned number are unchanged.
- **The chain** (`hoops.shotEntryMatch` **0**): built and measured; no gain with today's clips (−3 %, inside the noise), so it ships off
  and waits for the foot-order clips in the art brief.
- **3v3**: the pick and the odds wired behind their own switches (`hoops.shotSelect3v3`, `hoops.shotOdds3v3`), **shipped 0**, not measured.

Decisions taken on the standing rule (reversible, flagged):
- **No tuned number changed.** Every number in the group is new (flagged in the commits).
- `assumption:` "the green window is tuned, so don't move it" = the open green's width, its centre and the meter's timing; the brief's
  "contest really matters" is carried by NEW narrowing under contest and by shot difficulty, which is what moves.
- `assumption:` the fun band for PRO is **0.80–1.00 points per possession** on the rig. After: 0.95 (the rig bot, 55 possessions; 0.78
  before) and 0.83 (a person-like hand, 24; 0.67 before). The rise is the beaten man no longer contesting a jump shot from behind; the
  lever is `hoops.contestBehindK`.
- A finish keeps a trailing man's full contest (ai-defender's chase-down stays worth what it was): the side read is for jump shots only.
- The rig's own bot cannot feel a narrower green (its error scales with the green it sees): `BOT_HAND_MS` and `BOT_KEEP_STICK` were
  added to the hoops-gap rig (additive; the default bot is unchanged).

## 2026-12-08 — lane/game-ai-teams: "smarter teams" (owner pick 2026-12-07; gameplay queue item 2)

The owner's pick, as relayed: **"smarter teams"** — rival offence variety that adapts to the player's defence (sag and he shoots more,
crowd and he drives more; 1v1 first, then 3v3), and 3v3 team-mates who set screens, cut, keep spacing and help on defence, with a real
pick-and-roll for both teams; keep the ai-defender knobs, ROOKIE stays gentle, input latency stays 1 frame. Numbers, method and every
before → after: `docs/FEEL-PANEL.md` "Hoops · smarter teams".

What was already built and is kept as it was (read and measured, not rebuilt): the 1v1 rival's move kit and per-move memory
(`hoops/rivalOffense`), the 3v3 team offence with its screens, roll man and shot IQ (`hoops/teamOffense3v3`, `hoops/screenerRoll`), the
pick-and-roll coverage, the switch when beaten, the double and the low man's help and tag (`hoops/pnrCoverage`, `hoops/teamDefense`,
`DefenderBrain`), the player's own screen (one mate a possession, or called) and the ratings (`hoops/ratedPlay`). `hoops/aiDefender` and
its numbers are untouched; no tuned feel number changed; no input path changed (latency stays 1 frame).

Built, shipped **ON** by the lane on measurement (each knob's 0 is the game before, draw for draw) — **flagged for the owner's feel check**:
- **`hoops.rivalHabitOn` 1**: the rival keeps a running read of how far you play off him and adapts (1v1 and 3v3). Measured: against a
  patient sagger his pull-ups PRO 25.7 → 35.8 %, ELITE 45.7 → 56.7 % (1v1) and 44 → 53 % / 43 → 62 % (3v3, the habit alone); against the
  crowding bot more rim attempts (1v1 PRO 79.0 → 80.8 %; 3v3 PRO 17.0 → 19.6 %). ROOKIE never adapts (bit-identical).
- **`hoops.teamSpacingOn` 1**: 3v3 men off the ball take the five spots (corners, wings, top) with the most room, the drift and the lift.
- **`hoops.teamCutsOn` 1**: 3v3 backdoor, basket and give-and-go cuts; their handler (PRO and up) hits an open cutter.
  As shipped (PRO, their possession against the bot): rim attempts 17 → 35 %, pull-ups 68 → 45 %, assists 0.19 → 0.25 a possession,
  screens set 0.45 → 0.64, cuts 0 → 1.2 a possession, the smallest gap between their three 2.35 → 4.10 m; points a possession
  0.824 → 0.835. Their ROOKIE team neither cuts nor takes the spots (bit-identical).
- The fun band, points a possession over every measured cell: ROOKIE 0.45–0.81 (unchanged), PRO 0.82–1.15 → 0.84–1.18, ELITE 1.04–1.45 →
  1.11–1.49. **Costs, flagged:** their passes picked off PRO 8 → 41 in 600 possessions (more and longer passes to the spaced spots), and
  more finishes blocked at the rim (they go there twice as often).

Defaults taken by lane/game-ai-teams (reversible, flagged):
- `assumption:` "measure on the 1v1 rig, bot on ball" is read as the hoops-gap rig's scripted defender on the rival's ball, run headless on
  the real brains (`scripts/probes/ai-teams/teams-sim.mts`, the same loops as `scripts/probes/hoops-gap/rival-sim*.mts`), 600 possessions
  a cell; the drawn rig (one frame a second of wall on the shared box) is used for the pictures only.
- `assumption:` points a possession are expected values (each shot's make chance × its points); an unblocked rival dunk counts at its
  drive contest's chance (`contestDrive`), a 3v3 rival dunk at `DUNK_PCT.dunk`.
- `assumption:` "ROOKIE stays gentle" also covers 3v3 spacing: their ROOKIE men keep today's single lane spot; my team-mates take the spots
  at every tier (it only helps the player).
- `assumption:` a fresh off-ball brain (a new touch rebuilds their men's brains) waits 1 s before a cut read, and one man cuts at most once
  every 4 s — without it they cut 3–4 times a possession, which read as constant motion.
- `assumption:` the cut pass treats the handler's own man as in the lane, as the swing read does (a pass through him is picked off).

Not done here (next): an AI team-mate of mine on the ball does not call a screen for himself (the player's pick-and-roll is the player's:
the automatic or called screen); the player's own catch-and-cut reads are the player's.

## 2026-12-08 — lane/hoops-online: "beat the 3v3 streetball benchmark", item 1 (owner pick 8 Dec ~18:05)

Online ready for the owner's netd redeploy, pickup games, a knockout bracket with its own name, and two players on one screen. The
benchmark is a quality bar only: no name, mode name or UI of it anywhere. Built (each behind a knob; 0 = today):

- **SIDE BY SIDE** (`hoops.sideBySide` **1**): 1v1 and 3v3 for two people on one screen — two pads, or a pad and the keyboard. The start
  card offers it; a join card seats P1 and P2 by pressing A on their own controller (J on the keyboard), P1's A again tips off; the HUD
  shows both seats; its own end card says who won with REMATCH (the same seats sit down again) and ONE PLAYER. P2 plays the rival: in
  1v1 the rival himself (his defence off P2's buttons: the poke, the hand up on a held Square, the block on Triangle; his offence through
  the rival's decision seam: the stick drives, Circle crosses over, Square gathers and shoots, a layup or — with the turbo — a dunk at the
  rim); in 3v3 foe0, the man who guards P1, with the human offence an online friend gets, his two team-mates the AI. Phones: pads on a TV
  only (no split touch deck); no draws added anywhere.
- **LAST FORM STANDING** (`hoops.lastFormOn` **1**): a 4 or 8 team single-elimination bracket for 1v1 or 3v3, rounds FIRST FORM, EVOLVED,
  FINAL FORM; bots fill every spot. Offline at `/play/last-form` against the AI (each of your games is the real mode at the bot's level;
  the bots' games settle themselves); online for friends from the party's card (the host draws it, one team per member, and starts each
  game together; friends only — it lives in the party).
- **PICKUP GAMES** (`net.quickMatch` **0**, off): "FIND A PICKUP GAME" on the 1v1 / 3v3 start cards — netd's queue, bots fill after
  20 s (1v1) / 30 s (3v3).
- **Prediction prototype** (`net.predictLocal` **0**, off): measured, not shipped (docs/ONLINE-FINISH-PLAN.md §9b).
- The two-browser online 3v3 was run on this lane against a local netd (with `net.remoteOffence` on, as the owner switched it).

Defaults taken by the lane (reversible, flagged):
- `assumption:` **public matchmaking for hoops is acceptable between verified adults** (the brief's assumption). The city decision is
  friends only for made games, and teens are friends-only in every party, so the queue refuses anyone whose signed ticket is not a
  verified adult ("play friends in a party instead"), and the switch ships OFF. **Owner call: turn `net.quickMatch` on?**
- `assumption:` a Side by Side game with two players posts nothing and pays nothing (the couch rule in `lib/hoops/couchTurns.ts`: couch
  play is never ranked, staked or paid). One player alone on `?sbs=1` is a normal game.
- `assumption:` P2 has no shot meter in the 1v1 (the meter is drawn and judged for the hero only); P2's makes use the rival's odds
  (`rivalShotPct` against the contest P1 puts up). An even game for two friends, not the same skill test on both sides.
- `assumption:` P2 holding the ball pulls up after 12 s (`hoops.sbsShotClockSec`, new number; the AI rival's own clock is 6 s).
- `assumption:` in 3v3 P2 is foe0 (the man marking P1), so the two players face each other; P2's passes and shots are his own buttons
  (the online friend's path), and the AI's reads (the hand up on the load, the block jump, the rim protector) never act for his body.
- `assumption:` the bracket's people take the top seeds (they meet as late as possible) and the top half of the bot seeds play one level
  above the pick; bot games are settled by level (0.5 level for level, +0.18 a level, capped 0.14–0.86).
- `assumption:` online brackets seat one party member per team (a friend alone against a bot is seated alone against the AI at the bot's
  level); a member who leaves the party forfeits their next game.
- New numbers (flagged): pickup fill times 20 s / 30 s (server constants, `server/netd/src/quick.ts`), the prototype's cap 0.9 m and its
  assumed run speed 4.6 m/s (`RIVAL_DRIVE_SPEED`). **No existing tuned feel number was changed.**

Needs the owner: the **netd redeploy** (docs/ONLINE-FINISH-PLAN.md §5; §9a says what it now carries: `bracket1`, `quick1`), and the call on
`net.quickMatch`.
## owner 2026-12-08 (card v29, 12:48 UTC): six picks applied (lane/owner-picks-1208)

Relayed by the coordinator; carried out on `lane/owner-picks-1208`. Numbers, runs and pictures in `docs/FEEL-PANEL.md` "owner-picks-1208".
Owner-approved changes to tuned numbers, recorded here from → to:

1. **a-sprint, "Fix it (faster stride, I'll feel-test)"**: new knob `anim.sprintStrideMps`, the dribbling sprint's stride reference
   **4.57 → 3.7 m/s** (0 or 4.57 = as before). Movement speed not changed (6.31 m/s in both runs). 1v1 sprint stance-foot slide
   179.6 → 128.6 cm/s (−28 %); foot bench at 6.4 m/s 246 → 0.1 cm/s. **Bounce period at full sprint 0.50 → 0.50 s** (measured 0.517 both):
   the 2 Hz bounce cap (`STRIDE_LOCK_HZ_MAX`, not changed) binds, so at full speed the ball bounces about 4 times in 5 strides instead of
   once a stride; at 5 m/s the bounce goes 0.61 → 0.50 s.
2. **a-layup, "Widen to ~26 cm"**: `anim.polishHandReachM` **0.2 → 0.26 m**. The measured layup's guide hand now reaches the ball (min
   21.2 → 0.3 cm). **Finding:** other finishes hold the guide hand 26–64 cm off, out of a 26 cm reach — nothing changes there. No new snap
   on the dribble, the set, the layup or the crossover; the catch is not on the 1v1 rig.
3. **e-sharpen, "Turn on (0.15) and raise Venice by 1"**: `render.phoneSharpen` **0 → 0.15**; `mobileBudget.json` `venice_hub` drawCalls
   budget **66 → 67** (re-measured 62 upright, 67 sideways). Re-measured, every row inside: 1v1 96/107 (126), 3v3 185/207 (208),
   3-Point 146/236 (264), Dunk 81/130 (155). Detail on the phone frame +17 %.
4. **e-retina, "Turn on (3.7)"**: `render.highBackingMpx` **0 → 3.7**. High tier only; phones and the desktop tier unchanged; a TV
   browser (controller-link's `TV_UA`) now keeps 2.1 M even on Graphics: Quality.
5. **e-texlimit, "Lower to ~60 MB"**: `adventure-story` textureMb budget **120 → 48** (measured 100 → 36, adv-phone's sweep).
   `assumption:` 48, not 60: the table's guard allows at most measured × 1.2 + 4 = 48 for 36; 60 fails it. The owner may want the rule
   bent for this row.
6. **e-ktx2, "Install it (already approved)"**: the kit bodies' full-size KTX2 phone files built (`lod-build.mts --phone-ktx2`), behind
   new knob `art.phoneKtx2`, **shipped 0**. Real GPU memory on the 1v1 phone row 132 → 126 MB, but the rows count maps as uncompressed:
   132 → 161 against the row's 156; and the frozen close-up is not clearly sharper (ETC1S). **Waiting on the owner:** count compressed
   maps at their real rate in the phone rows (and, if wanted, a higher-quality UASTC colour encode), then turn it on.

Defaults taken (reversible, flagged): the sprint reference 3.7 (the bench's best of the sweep); the TV guard on the high backing budget;
the story budget 48; `art.phoneKtx2` off; both scripted-run evidence pairs are the rig's same seed, not always the same start pose (the
rig's known start noise: parity.mjs).

## owner 2026-12-08 (card): the city — Lanternside, and how it opens (relayed by the coordinator; phase C1 carried out on `lane/city-shell`)

Every pick was the recommended option of docs/WORLD-LOCATIONS-SPEC.md §6.1:

1. **The city's name: Lanternside**, with the drafted district names (Crossroads Court, Venice Beach, Stormside, The Commons,
   Soundcheck Row, Hearth Market, Dawnline Campus, Floodlight Hill, Cedar Steps, Harborline, Skyfield, Highpine Lift). A name search
   still comes before any name goes outside the app.
2. **Stormside is the childhood neighbourhood (Chapter 2). Stonerise is a gate world**, reached through its arch in Crossroads Court's
   gate ring.
3. **Drained doors still open their game; playing a place's game relights it** (phase 7).
4. **`/play/city` stays unlisted until it is measured on a phone; then a City chip on Play**, and `/play/venice` opens the city at
   Venice. The city is never a step in front of a game: every menu still opens every mode directly.
5. **Your party only walks your city** (no strangers).
6. **The doors are built in this order:** hoops → the real services → the arts, the cards and the Nexus.
7. **No food buffs**: food is flavour, never a stat.
8. **Bike and board in the city; the kart on circuits only; the car as a taxi cutaway.**
9. **New database tables one at a time, each asked first.** Phase C1 needs none (and adds none).

Carried out (phase C1, `lane/city-shell`): `/play/city` behind `city.shellOn` (shipped on for the unlisted route only; 0 = a
"coming soon" card back to Venice), linked from no menu; `/play/venice` unchanged. Details, numbers and flags in `docs/FEEL-PANEL.md`
"city-shell".

## owner 2026-12-08 (~18:05, queue item 4 "beat the 3v3 streetball benchmark"): court music and play-by-play (carried out on `lane/hoops-sound-2`)

What was built, and the defaults taken (reversible, flagged; the owner's ear is the judge):

1. **Court music: our own, made on the device.** No track was downloaded. Each court has an original groove written in code
   (`lib/babylon/audio/court/courtGroove.ts`), played with the FEL 808 kit (first-party, CC0-dedicated; its credit now names the court
   music). It plays in 1v1, 3v3 and 3-Point, and on the Last Form Standing bracket page. It is calm before the tip, grooves in play,
   builds in a close game late, goes to clutch at game point or the last 20 s of a close 3v3, and stings the result. It ducks under
   every voice and dips on a big play. It sits on the MUSIC bus, so the MUSIC slider, the mute and the voice ducking all apply.
   While it plays, the creator soundtrack steps aside (music focus), and comes back after.
2. **Silent when** the knob is off, the visitor is under the age line (the soundtrack's own rule), music or sound is off, the
   soundtrack is switched off, or MUSIC is at 0. `assumption:` the app has no reduced-audio setting, so the reduced-motion setting
   (the calm presentation) keeps the music at the groove: no clutch build, no riser.
3. **The booth: a second, play-by-play voice** (`lib/babylon/audio/pbp/`), 436 original lines over 61 events. It calls the story:
   the first bucket, lead changes, ties, runs, droughts, a comeback, game point, the result, the Last Form Standing round (FIRST
   FORM, EVOLVED, FINAL FORM), Side by Side's player one and player two, and evolutions and the rule card (a typed hook for
   hoops-powers: `mic.pbp({ kind: 'evo.on', side: 'us' })`). No line comes back inside 12 possessions. Nobody real is named or
   imitated. **Its lines are not recorded yet:** the production script is `tools/voice/script-pbp/booth.csv` (the voice-service
   workflow; persona "booth" in `tools/voice/PERSONAS.md`). Until it is rendered, the story calls show as captions on the CC chip,
   after the MC has spoken, and the play calls stay with the MC's voiced lines. Once rendered and imported, the booth is heard with
   no code change.
4. **A PLAY-BY-PLAY slider** in the hoops MIX panel (beside MUSIC, VOICE and SFX), kept on the device. At 0 the booth is captions only.

Waiting for the owner: choose and render the booth's provider voice; listen to the grooves and the level (`hoops.courtMusicDb`, -17).

## owner 2026-12-07 (queued environment lanes, item 1): "Baked light + shadow … plus reflections that match each place" (lane/env-bake)

Relayed by the coordinator (queue-env-next item 1, after the Venice, World 1 and Sanctuary passes). Carried out on `lane/env-bake`;
details, numbers and the pictures' names in `docs/FEEL-PANEL.md` "env-bake".

1. **Baked soft light and shadow** — `art.bakeAo` (ships 2, every tier; 0 = today). A light map traced once, offline, from each world's
   real scenery (Venice hub, Stonerise / World 1, the Sanctuary): floors darken softly in corners, between buildings and under props,
   walls toward their foot and across narrow gaps. One KTX2 map per world and tier; phones get a coarser one. No draw, no mesh.
2. **Reflections that match each place** — `art.bakeReflect` (ships 2). A picture of each area taken once, offline (the court lanes'
   venue capture, done ahead of time), prefiltered and shipped as a small `.env`; water, glass, varnish and metal reflect it.

Defaults taken by lane/env-bake (reversible, flagged):
- The method: a world-space light map from two top-down height fields (no new dependency; Chromium on the rig, sharp and the declared
  ktx2-encoder from a scratch copy), not vertex AO or per-mesh lightmaps (the reasons in FEEL-PANEL). `assumption:` "baked lighting" here
  is the sky's light (ambient occlusion); the sun's own shadows stay the live shadow maps (they move with the art lanes' sun knobs).
- The map stands down by itself when a world's scenery knob differs from the bake; a re-bake is `scripts/art/bake-light.mts` (capture on
  the rig, trace on the CPU).
- New look numbers (strength, contact, contrast, wall fade, the trace's reach): flagged, the owner's eye is the judge.
- The hoops courts were not baked (time): they keep art-courts' live capture on desktop; a baked `.env` per venue would give phones the
  same reflections — next.
- No `mobileBudget.json` change; no walk, collider, trigger, camera or tuned feel number moved.

Measured follow-up by lane/env-bake (2026-12-14, reversible, flagged; numbers in `docs/FEEL-PANEL.md` "env-bake, measured"):
- **Venice and World 1: the bake stays on (2).** Inside every phone row (no draw added; texture +1–2 MB; Venice 87 of 88 MB).
- **The Sanctuary: off by its own new gate, `art.bakeSanctuary` 0** (was on through the two knobs). Not clearly better on the rig:
  its open meadow and hillsides darkened and the sleeping beds wore dark rims. It waits for a re-bake; the knob brings it back.
- Fixed: World 1's textured ground was read as metal and took the area reflection, dimming its open ground 8–13 % on desktop.

## owner 2026-12-08 (queue item 2 + card v31): beat the 3v3 streetball benchmark — forms, evolutions, rule cards; g-3v3shots (carried out on `lane/hoops-powers`)

Reversible defaults taken (the recommended option, flagged; numbers in `docs/FEEL-PANEL.md` "hoops-powers"):

1. **Five forms with real trades, one evolution each, each with a counter:** MARKSMAN / APEX SIGHT (HAND IN THE EYES), SLASHER / FAST
   TWITCH (WALL UP), ANCHOR / TITAN SHELL (PULL HIM OUT), STOPPER / MIRROR SKIN (MOVE THE BALL), CONDUCTOR / HIVE LINK (TRAP THE BALL).
   Original names in the "evolution" theme. Earned in play only. On by default (`hoops.evoOn` 1); off is the game before.
2. **The hot streak is the evolution's accelerator, not a second buff:** a hot team charges faster, and while evolved the streak's
   shot multiplier is held at 1. No invisible stacking.
3. **A rule card each game, and per round in a Last Form Standing cup**, shown before the tip, seeded, switchable on the READY screen
   (`hoops.ruleCardsOn` 1). Never in a staked, challenge, ladder or ranked run.
4. **g-3v3shots:** `hoops.shotSelect3v3` on (measured: same ppp, a different shot mix); `hoops.shotOdds3v3` stays off (it drops the
   rival out of the fun band at every tier).
5. **No comeback rubber band:** `hoops.evoRallyK` exists, shows RALLY on the chip when it applies, and ships at 1 (off). At PRO it
   did not change close games.

## owner pick 2026-12-14: "worlds come back to life" (lane/env-restore; relayed by the coordinator)

The worlds the grey has drained come back as the story wins them back. Each world has a life level from 0 to 1, read from the
save's story progress and never written. A drained world is greyer, cooler, emptier and quieter, and loses its signs of play.
Today's art is the alive end. Details, knobs and numbers are in `docs/FEEL-PANEL.md`, "env-restore".

Defaults taken (reversible, flagged):

- **`world.lifeOn` ships 0**, so every world looks as it does today. `assumption:` the brief's "today's look stays the default" means
  the switch ships off until the owner has seen the strips. `?world.life=0.3` previews any level. Turning it on drains Stonerise while
  Chapter 1 is in progress there: life = the Chapter 1 wins before the current beat ÷ 4, and 1 once the chapter is done.
- **Venice and the Sanctuary stay alive** (`world.coreByStory` = 0). `assumption:` `docs/WORLD-LOCATIONS-SPEC.md` makes Venice ("the
  shipped home ground; it is never greyed") and the Garden Gate core places that are never drained, while this pick's brief lists
  them first. Both are built and measured. With `world.coreByStory` = 1 they follow Chapter 1 too, never below 0.35.
  **The owner picks which stands.**
- The drained look's numbers are first cuts:
  - saturation −42, coolness 0.6, a quarter of the people kept, the bed at 0.55, a 3 s ease;
  - per world (`lib/worldLife/worlds.ts`): which flocks keep how many, and when the shootaround, the court lines and the rim come
    back.

  None of these is a tuned feel number. No tuned feel number changed.
- Nothing is added on a phone: a drained world only hides or thins. On a phone whose cached shadow map is on, a flock the cache holds
  as still is greyed but never thinned. Otherwise the cache would draw it live, which was measured at +2 draws.

Waiting on the owner:

- which reading of the core places stands;
- whether to ship `world.lifeOn` on;
- the city's phase C7 districts, through `HubExtension.life` and `lifeFromFlags`.

## owner 2026-12-07 (queued environment lanes, item 3): "a real horizon … dense foliage and grass … ground decals … scenery LODs … occlusion culling" (lane/env-scale)

Relayed by the coordinator. Carried out on `lane/env-scale` across Venice hub, Stonerise / World 1 (story) and the Sanctuary. The
details, numbers and the pictures' names are in `docs/FEEL-PANEL.md` "env-scale".

1. **A real horizon** (`art.envHorizon`, ships 1 = desktop and TV). Far hills, ridges, a low skyline and islands are drawn as one ring
   of cards round the camera, hazed into the sky, so no world ends in empty space.
2. **Dense grass** (`art.envFoliage`, ships 1). Thousands of tufts in one GPU-instanced draw, only on open ground by each world's own
   rules.
3. **Ground detail** (`art.envDecals`, ships 0). Cracks, fallen leaves and puddles. Built, but not clearly better on the frozen frames,
   so it waits behind the knob.
4. **Scenery LOD** (`art.envLod`, 0) and **occlusion culling** (`art.envOcclusion`, 0). Measured, and no gain in these three worlds
   (they are small and open; the props are already cheap).

Defaults taken by lane/env-scale (reversible, flagged):
- Phones stay exactly as today: every knob ships at most 1, and at 1 nothing is built or loaded on a phone. The owner's "full detail,
  auto-scaled" for phones is not met here yet. The phone grass read as stray weeds and the phone decals as dark holes. The rig's counters put
  the phone cost of 2 at +3 draws (FEEL-PANEL). That fits the rows on paper, but the rows' sweep must measure it before a knob goes to 2.
- The city (Lanternside) is left out: its phone row is at 76 of 76 draws.
- New look numbers (counts, colours, distances, the horizon's shapes): flagged, the owner's eye is the judge.
- No `mobileBudget.json` change; no walk, collider, trigger, camera or tuned feel number moved.

## owner 2026-12-15 (chat): core places stay alive

Verbatim, relayed by the coordinator: **"No to the drained question"**.

- Venice and the Sanctuary do **not** start drained: `world.coreByStory` stays **0** (env-restore's shipped default, confirmed).
  This answers the first item env-restore left waiting ("which reading of the core places stands").
- The city's core places are never drained: Venice, the Sanctuary, and Crossroads Court's basics (the square, the fountain, the
  gate ring, the Map Stone). Lane city-c2 treats them as always alive; its one drained door is the Lantern Gym on Floodlight Hill
  (the spec's card: boarded windows until Chapter 2), which still opens every game on its card (owner pick 3).
- Still open, unchanged: whether to ship `world.lifeOn` on.

## owner 2026-12-08 (card): the city — phase C2, the doors (carried out on `lane/city-c2`, 2026-12-15)

Applied as the card chose, each behind a "City · doors" knob (docs/FEEL-PANEL.md, "city-c2"):

- **Order: hoops first** (pick 6): the Commons Courts, Blossom Park, the Lantern Gym and the Physics Arena's door; then the real
  services (the Garden Gate to the Sanctuary). The arts, the cards and the Nexus stay dark arches until their phases.
- **Every place not built yet is a dark arch** whose card names it and opens the menu: the city is never a step in front of a game.
- **A drained door still opens its game** (pick 3): the Lantern Gym waits on Chapter 2 through env-restore's `world.lifeOn` (not
  forked); with it off (shipped) the gym is alive. Core places never drain (owner 2026-12-15).
- **Your party only walks your city** (pick 5): the party's host on a court with an online seat starts the party's game from it;
  nothing matches strangers.
- **The City chip on Play** (pick 4): measured first — every place inside the `city` phone row both ways with `phoneSharpen` on
  (worst 62 / 42 against 76 / 56) — so `city.playChip` ships **1**. `assumption:` the repo's phone profile counts as "measured on a
  phone"; 0 takes the chip away and nothing else.
- No new database table, no food buff, no ad or promo, no price or legal text; `/play/venice` keeps working as its own page.

## owner 2026-12-14 (card v32): p-ktx2count "count KTX2 at its real size", p-tex48 "keep 48" (lane/phone-ktx2)

Carried out on `lane/phone-ktx2`; numbers and the pictures' names in `docs/FEEL-PANEL.md` "phone-ktx2".

1. **The phone rows count a compressed (KTX2) map at its real GPU size**, as the in-game counter does (`mobileBudget.json`
   `textureUnit: "gpu"`, guarded by `scripts/mobile-budget-tests.ts`; the static hoops ledger and the Studio's phone meter count the
   same way). No budget and no measured number moved; the texture budget of the story row stays 48 MB.
2. **A higher-quality encode for the kit's face and skin maps** is in the bake (`lod-build.mts --phone-ktx2 --face=uastc|uastc-rdo:<q>|etc1s:<q>`);
   the shipped files keep today's encode (`none`).

Defaults taken by lane/phone-ktx2 (reversible, flagged):
- **`art.phoneKtx2` stays 0.** With the new count it fits every phone row (1v1 126–127 of 156 MB, the same draws and meshes, both
  orientations), but the phone face is not clearly sharper with it on: the face's skin map on a phone is the skin library's 1024 JPEG
  (`playerIdentity`), not the kit file's, and the eyes a 256 px procedural map. The knob changes the hair, shoes and kit, not the face.
- Not done here (another file's call, recommended): give phones the skin library's 2048 map as a KTX2 (UASTC: 2.3 MB download, 5.3 MB
  on the GPU, the same as today's 1024 JPEG) — the one variant measured sharper on the phone face (49.6 vs 48.4 dB to desktop; the
  2048 JPEG 51.5 but 21 MB on the GPU).

## owner queue 2026-12-07, item 4: time of day and weather per world, wet ground, rain inside the phone rows, the places' sound beds (lane/env-weather)

Venice, World 1 (Stonerise) and the Sanctuary can each be set to:

- an hour: morning, golden hour or dusk;
- a weather: overcast, rain, storm, or changing on a 12-minute clock.

Rain soaks the ground and is drawn as a shader sheet with no particles. Each place has its own procedural sound bed. After Chapter 1,
a storm can gather over the Stormside Courts gate. Details, knobs, frames and numbers are in `docs/FEEL-PANEL.md`, "env-weather".

Defaults taken (reversible, flagged):

- **Every weather, the hour, the beds and the story storm ship 0**, so the game is exactly as before and nothing is mounted.
  - The frames show the looks working: `/tmp/claude-0/s/588657014458/scratchpad/env-weather/evidence/`, OFF on the left and the
    variant on the right.
  - None is clearly better than the signed-off sunset, garden and World 1 sky, which is the brief's bar for shipping a knob at 1.
  - The beds measure under the world bed as intended (ocean −43 dBFS, places' layers −51 to −58), but no one has listened to them.
    They wait for the owner's ear.
- **`env.rainFx` ships 1** (desktop and TV). On the Venice hub phone row, sideways, a storm with the phone sheet measured 68 draws
  against the row's 67. Phones still get the wet ground, the sky and the sound. No budget was raised.
- **`env.wetGround` ships 2** (phones too, without puddles). It adds no draw, and it only acts when a world rains.
- `assumption:` the story storm stands at the hub's Stormside gate, because Chapter 2 is not built. No quest or story logic changed;
  the save is only read.
- No tuned feel number changed. Every number is this lane's own first cut.

Waiting on the owner:

- whether any hour or weather should become a world's default;
- whether a phone row should make room for the rain sheet (Venice sideways needs +1 draw);
- a listen to `env.ambientBeds`.

## 2026-12-15 — lane/finish-p6: phase 6 of docs/PLAN-FINISH-10PHASE.md, the Sanctuary (care loop feel, look and sound; the garden's phone row)
Carried out on `lane/finish-p6`; knobs and numbers in `docs/FEEL-PANEL.md` "finish-p6". No owner pick was needed; nothing in the
"unchanged" list moved (`sanctuary.alignOn`, `alignLookOn`, `poleGardensOn`, the apex form OFF; Pole A / Pole B; placeholder names;
APEX_LIVES 2, APEX_BOND 50, APEX_HOLD_DAYS 7; the garden pays no XP or currency; `sanctuary.exhibitionsOn` 0; no progression or
reward change; kids' age rules; the Sanctuary never starts drained).

Defaults taken by lane/finish-p6 (reversible, flagged):
- **The garden has its own phone row** (`mobileBudget.json` `sanctuary`, guarded by `scripts/sanctuary-budget-tests.ts`): measured
  232 draws sideways as shipped (354 before), budget 279 by the table's rule. The trim that made room (`sanctuary.bodyTrimOn` 1) is
  the same vertices and materials; the save records nothing about the body, so nothing it records changed.
- **Every care press answers at once** (`sanctuary.careAnswerOn` 1, `careTurnRate` 12 rad/s, `careSoundOn` 1, `careSoundLevel` 1):
  measured inside 3 frames for pet, feed, play and train. The walk's turn rate (`life.ts` TURN_RATE 6) is unchanged; the faster
  turn applies only while a creature answers you. `assumption:` the answer's numbers (head 25 rad/s and 1.1 rad, a 0.22 s 14 %
  pop, a 1.6 s look after a press it cannot take) are first cuts for the owner's eye.
- **Care sounds are synthesised stand-ins** (`lib/sanctuary/careSound.ts`, credited as our own work in `lib/credits/credits.ts`
  `fel-sanctuary-care`) until the recorded set of `docs/ART-PROMPTS.md` §2d exists. They go through the SFX bus (its volume and
  mute) and never touch the ambience bed.
- **Growth shows** (`sanctuary.growthShowOn` 1): fullness, mood, affinity, bond, training XP and the line's gains each move one part
  of the partner's body. Read from the save, never written. Residents and visitors keep the body as built.
- **Train is built but OFF** (`sanctuary.trainOn` 0): the plan names training as a care verb and there was no Train action. The
  drill trains the partner (the climb wall's `board` family, inside the same 7 XP a day; alignment unaffected), so turning it on is
  the owner's call. Recommended: on, once felt.

## owner 2026-12-15 (chat): StudioPublication table approved (lane/finish-p8, live Studio publish)

**owner 2026-12-15 (chat): StudioPublication table approved; the owner applies the reviewed SQL in PENDING-SQL himself, then sets
the flag.** (Relayed to `lane/finish-p8` by the coordinator.)

- The table is `docs/PENDING-SQL.md` §5.2, now marked approved-awaiting-apply. The block is saved verbatim as
  `prisma/pending/2026-12-15-studio-publication.sql`, and a test holds the two equal. Its data-rights line is in
  `lib/data-rights/registry.ts`. Nothing is applied anywhere.
- It stays raw SQL behind the share links' probe pattern. There is no model in `prisma/schema.prisma` and no client regen in
  `public/_prisma`, which is the deploy trap in CLAUDE.md.
- The owner's order is in `docs/OWNER-RUNBOOK.md` §15.2:
  1. plan (read-only);
  2. apply through the guarded tool `scripts/pending-sql/cli.ts apply --only 2026-12-15-studio-publication.sql`;
  3. `NEXUS_STUDIO_ENABLED=1` and `NEXT_PUBLIC_NEXUS_LIVE_PUBLISH=1`, then deploy;
  4. the 60-second check (§15.5).
- Known consequence, not new: once production has the table, db-guard's diff carries `DROP TABLE "StudioPublication"` and stops
  by design, as it does for every raw-SQL table (`docs/DB-GUARD.md` §8). Modelling it in `schema.prisma` later would end in a
  Linux client regen, so that is a separate owner call.


## 2026-12-15: the phone face from the skin library's 2048 map, as KTX2 (lane/phone-skin2048; the recommendation phone-ktx2 left)

Carried out on `lane/phone-skin2048`; numbers, pictures and the load rules in `docs/FEEL-PANEL.md` "phone-skin2048".

- **The files:** the skin library's six 2048 maps baked as UASTC KTX2, `public/models/skins/<skin>-2048.ktx2`, 1.8 to 2.7 MB each,
  **12.80 MB added to `public/`**. On a phone's GPU each costs what today's 1024 JPEG does (5.32 MB).
- **The knob:** `art.phoneSkin2048` (new, group "Render · edges").
  - 1: phones wear the 2048 KTX2 skin map once it is on the GPU, and the 1024 JPEG until then.
  - The JPEG stays on a load or decode failure, an uncompressed upload, or a GPU with no compressed format.
  - 0: the 1024 JPEG, as before.

- **Shipped at 1** (recommended, reversible: set the knob to 0). Sharper on the phone face: PSNR against desktop went from 47.8 to 50.9 dB
  on the upright face, which is the control's own level, and was closer in all eight crops. Every swept phone row is inside at the
  same GPU MB. About 2.45 MB more to download per mode (under the 3 MB flag).

- **/try waits for dunk 1** (FDB-4, the guest's bar of under 8,000,000 B before dunk 1). Measured on production builds: with no
  wait the KTX2 lands before dunk 1 (+2.38 MB). So on /try it loads only once the first dunk is in, and the guest dunks in the 1024
  JPEG as before. Before dunk 1: 15,997,675 B at knob 1, against 15,997,673 B at knob 0.

Waiting on the owner:
- **Today's /try reads about 16.0 MB before dunk 1 on the cloud rig, at knob 0**, twice the bar. Before the mark it loads the contest,
  loaded behind the intro (seven rival bodies, about 3.7 MB), `sedan.glb` (2.4 MB) and the face rig (1.4 MB). The rig (SwiftShader,
  4× CPU) is slower than the Mac FDB-4 was measured on, so this needs a run on the owner's rig before anyone acts on it
  (`docs/FEEL-PANEL.md` "phone-skin2048" 4.).
- A look on a real phone: the rig is SwiftShader (it takes ASTC); a real phone's GPU picks its own format by the same rules.
## owner 2026-12-07 pick 4 "Real services" and card 2026-12-08 pick 6: the city — phase C3, the real services (carried out on `lane/city-c3`, 2026-12-15)

Applied behind one new knob, `city.services` (group "City · services"; docs/FEEL-PANEL.md, "city-c3"):

- **Façades and door cards first** (spec §6 phase 3, §5.3): nineteen places become lit doors or open-air stands on the exact
  slots their dark arches had — Hearth Market's Fuel Counter, Market Hall, Late Bowl, Bazaar, Shard & Coin, Ledger House, Boost
  Counter and Pressroom; Dawnline Campus's gym, Measuring Field, Recovery Room, Playbook Library, Coach House, Coach Office, Camp
  Grounds and Drill Court; the Commons' Fitness Trail; Crossroads Court's Callboard and Inkstand. Each card opens its real pages
  directly, one tap each.
- **Payments, prices and legal text stay on the real pages** (pick 4): no page was changed; the city never shows a price. Each page
  keeps its own sign-in, age and coaches-only gate, so a door to an adult-only page shows its card and the page decides.
- **"Back to the city"**: a small chip on a page a service door opened (nothing on a page opened any other way). The city is never a
  step in front of a page: every menu still opens every page directly.
- No new database table, no food buff (the diner's card says food is flavour), no ad or promo. `/play/venice` unchanged.

Defaults taken by lane/city-c3 (reversible, flagged):
- `assumption:` the spec's fourth restaurant, the Juice Shack, stands in Venice, whose places are Venice's own code: left for a
  Venice lane rather than drawn by the city over Venice.
- `assumption:` the Coach Office's STAFF door shows to everyone and says "For coaches"; each coach page checks who is a coach.
- `assumption:` a page that 404s while its server switch is off (`/live/schedule`, `/coach/dashboard`) is not offered on the card
  until the switch is on; `/coaches` (404 while the marketplace is off) and `/press/receipt` (a checkout's return page) are reached
  from their own pages, not from a door.
- Rooms (interiors) are not built: the spec puts the shared interior kit in phase 4; the doors work without them (§5.3).

## owner 2026-12-07 picks (cards, Nexus, in-house promos) and card 2026-12-08 pick 6: the city — phase 4 part B, the cards, the Nexus and the house screens (carried out on `lane/city-c4b`, 2026-12-16)

Applied behind three new knobs (group "City · cards and Nexus"; docs/FEEL-PANEL.md, "city-c4b"), on C3's door machinery:

- **Evolution Hall `[PLACEHOLDER]`** and its wings (`city.cards`, ships 1, measured inside the `city` row): doors to the real card
  pages (the editor, your challenges, the ladder, teaching, courses, coaching). No card of anyone is shown, so CARD-SAFE-1 holds by
  construction. Made by Players opens soon.
- **The Nexus `[PLACEHOLDER]` campus shell** (`city.nexus`, ships **0**): the classroom and the help desk open to all; the Studio's
  benches say "open soon" to everyone and link nothing (`/studio` is HOLD). Shipped 0 because arriving beside the campus already
  reads over the row's active meshes sideways with the house off (a streaming finding, not this lane's content).
- **The Broadcast House `[PLACEHOLDER]`, the Show Board, billboards, stop panels and the Tall Screen** (`city.promos`, ships 1):
  in-house promos only, `AD_SLOTS` house entries (`label: 'FEL'`, a `city` placement the Live tab never picks). No tracking, no
  third party, no price, no video. "No ads ever" stands.

Defaults taken by lane/city-c4b (reversible, flagged):
- `assumption:` the city's "Build your Creator Card" promo opens the card editor (`/profile/edit#card`), as the Live tab's does since
  lane/adv-phone; the brief's `/cards` is the boost-card shelf.
- `assumption:` the names Evolution Hall, The Nexus and The Broadcast House stay placeholders until the owner names them.
- Rooms wait on city-c4a's shared interior kit.

## 2026-12-16: /try's first dunk, the contest after the mark (lane/trydunk-bytes; FDB-4, phone-skin2048's finding)

Carried out on `lane/trydunk-bytes`; numbers, pictures and the probe in `docs/FEEL-PANEL.md` "trydunk-bytes".

- **On /try the contest's preload waits for the first dunk** (the `fel:dunk1-in` mark, the hold the soundtrack and the 2048 skin wait
  on). Before it: his body, the parked bus and sedan, the onlookers and the finalists (seven rival bodies). `/play/dunk` and every
  other page are unchanged. No knob.
- **Measured on the cloud rig, production builds, two runs each: 16,001,650 B → 8,913,681 B** before dunk 1 (−7.09 MB).
- **What the guest sees before the mark is the same scene.** The "Getting the contest ready" card and the held first runway are gone
  before the mark (that was the preload's wait); they come after it, during his first turn.

Waiting on the owner:
- **Still 913,681 B over the bar on this rig.** The rest is what dunk 1 draws, plus the CC0 face rig (1.48 MB), which is the player's
  own face on a phone (blinks, eye looks, the mouth), on screen from the first frame. It stays, because it is visible.
  Measured as an experiment: holding it for the mark too gives **7,423,245 B, under by 576,755 B**, at the price of a still face (no
  blinks) on /try until the mark and its shader compiling mid-night. **Owner: hold the face rig on /try too, or keep the face?**
- **A run on the owner's Mac**, where FDB-4 was recorded: the probe runs there again as it is (`ANGLE` defaults to metal on a Mac).
- **A finding, every page:** on a device slower than the preload's 20 s cap, "Getting the contest ready" stays on screen at 100 % for
  the rest of the night (its later steps write the progress again after the cap cleared it). One line fixes it; it changes `/play/dunk`.

## owner card 2026-12-08 pick 6: the city — phase 4 part A, the arts and the party, and the shared interior kit (carried out on `lane/city-c4a`, 2026-12-16)

Applied behind two new knobs, `city.arts` and `city.artsRooms` (group "City · arts"; docs/FEEL-PANEL.md, "city-c4a"), **both
shipped 0**:

- **The shared interior kit first** (spec §5.3): a room is a size, a palette and items from 19 kinds, drawn as one mesh with no
  texture, walls facing inward; city-c4b builds its rooms on the same kit.
- **Façades and door cards**, then rooms: Soundcheck Row's eight, Venice's stage, screen and arcade, the Commons' lawn, bandshell
  and clubhouse. Each card opens the existing page or game only; nothing was changed on any page, and a page that does not exist
  yet is not offered. Nine places have a room ("Go inside"; you leave beside the door you came in by).
- **Story gates follow C2's rule**: drained (and saying which chapter relights it) only while `world.lifeOn` is on; the door
  always opens.
- No ad, no price, no new database table, no dependency. `/play/venice` unchanged.

Why 0 (waiting on the owner):
- **Today's city, with the arts off, already reads over the `city` phone row sideways on Soundcheck Row** (77 / 56 at the stop,
  68–69 / 57–58 beside Groove Academy, against 76 / 56) on the frames that face Venice, which is drawn from there because
  Soundcheck is inside `VENICE_SHOW_M` (320 m, city-shell's tuned number). The arts add 0 draws and at most 1 active mesh to
  those frames and nothing measurable elsewhere; the rooms are far inside. The rule was "ship 1 only if measured inside", so they
  ship 0. Once that frame is inside the row (a feel call on city-shell's number), turning them on is one constant each.

Defaults taken by lane/city-c4a (reversible, flagged):
- `assumption:` Venice's three arts places stand on the seam street at Venice's own spots' x; Venice's park is untouched.
- `assumption:` the arts' gold rings show only within 24 m (at most three at once); the lit façade is the sign from further off.
- `assumption:` `/create/scene` and `/create/music` are not built, so no card offers them; the homebrew shelf is not linked from
  the city (its F2 hardening keeps its path in its own files).
- `assumption:` a save made inside a room saves the spot outside its door.

## owner 2026-12-07 pick 1 "World first, menus stay": the city — phase 5, sports grounds and the fighting quarter (carried out on `lane/city-c5`, 2026-12-16)

Applied behind two new knobs, `city.sports` and `city.sportsRooms` (group "City · sports"; docs/FEEL-PANEL.md, "city-c5"),
**both shipped 0**:

- **Façades and door cards** for the spec's twenty-one phase-5 places: Venice's ten V4 spots (on the seam street out of the park),
  Floodlight Hill's five, Cedar Steps' five and the Pitch-and-Putt. Each card opens the existing game or page only, with a place,
  arena or court query only where the mode already reads one; no mode or page changed. Five places have a room from city-c4a's
  shared interior kit ("Go inside").
- **Gates are the pages' own**: each fight's page keeps its sign-in and age rule (the body fight's 18+), Triumph Arena's page serves
  a teen its practice Arena; the city adds no gate and loosens none. Story gates follow C2's rule (drained only under
  `world.lifeOn`; the door always opens; Venice's places are core, never drained).
- **The far mesh does not grow** (it is at its shared 4,500-triangle cap): the doors reuse their dark arches' boxes; the rest is
  one small near-only mesh of its own. No ad, no price, no new database table, no dependency. `/play/venice` unchanged.

Why 0 (waiting on the owner):
- **Today's city, with the sports off, is already over the `city` phone row sideways at the seam street's east end** (77 / 56
  against 76 / 56), because Venice is drawn from there (`VENICE_SHOW_M`, city-shell's tuned number) — city-c4a's Soundcheck finding
  on the seam street. The sports add +1 draw and +1–2 active meshes there; elsewhere they are far inside. Once that frame is inside
  the row (a feel call on city-shell's number), turning them on is one constant each.

Defaults taken by lane/city-c5 (reversible, flagged):
- `assumption:` Venice's ten stand on the seam street (as city-c4a's stage, screen and arcade do); Venice's park is untouched.
- `assumption:` one sports ring shows at a time (the nearest within 12 m); the lit stand is the sign from further off.
- `assumption:` the eleven city places use their dark arches' slots (the spec's district, no new lots); the extras (masts, court
  paint, torii beams, the tee's flag) are a first cut by eye.

## owner card 2026-12-08 pick 6: the city — phase 6, wheels and edges (carried out on `lane/city-c6`, 2026-12-16)

Applied behind three new knobs (group "City · edges"; docs/FEEL-PANEL.md, "city-c6"): `city.edges` **1**, `city.edgesRooms`
**1**, `city.edgesHighpine` **0**.

- Harborline's circuit, garage and freight yard, the Airfield and the Cable Car as doors with cards on their dark arches' slots;
  a `[PLACEHOLDER]` start grid for every racing route whose place is in the city (§2.3). Each card opens the existing mode only,
  with the circuit, track or venue picked (`?circuit=` is new on Velocity Kart and Aero Aces: additive, no param = unchanged).
- Pit Row Garage and the Cable Car have rooms from the shared interior kit.
- Story gates follow C2's rule (Chapter 3 for the edge districts); a drained door always opens. No ad, no price, no new database
  table, no dependency. `/play/venice` unchanged. Racing feel untouched.

Waiting on the owner:
- **Highpine (the Cable Car and the Mountain Road grid) ships 0**: that frame is already over the `city` phone row with the
  edges off, because Venice is drawn from Highpine (`VENICE_SHOW_M`, city-shell's number). Once city-cull's Venice cull brings it
  inside, turning it on is one constant.

Defaults taken by lane/city-c6 (reversible, flagged):
- `assumption:` grids named `[PLACEHOLDER]`; edge-district grids share their district's Chapter 3 gate.
- `assumption:` the Boardwalk Loop's grid is left to a Venice lane; routes whose place is outside the city get no grid.
- `assumption:` one edges ring at a time (the nearest within 12 m); the lit door is the sign from further off.

## city-c4a's, city-c4b's, city-c5's and city-c6's finding: the city's phone frame facing Venice (carried out on `lane/city-cull`, 2026-12-16)

Not an owner pick: a bug fix the lanes found (the `city` phone row read over, 76 / 56, on the frames facing Venice at Soundcheck Row,
the Nexus campus, the seam street's east end and Highpine's Cable Car and Mountain Road, every lane's switches off). Applied behind two
new knobs, both **shipped 1** (group "City · shell"; docs/FEEL-PANEL.md, "city-cull"):

- `city.veniceCull`: from the city, a piece of Venice past the shell's own hide distance (360 m) from the camera is not drawn; the
  haze leaves it ~2 % of its colour there.
- `city.veniceBatch`: from the city, Venice's sets of one shape (its hoops, its gold rings, its court paint) are drawn as one mesh
  each — the same picture, pixel for pixel in the measured frames.
- Measured inside 76 / 56 at every city place Venice is drawn from, both ways up, with `city.arts`, `city.artsRooms` and `city.nexus`
  on as well as off (worst: 70 / 52 at the Cable Car). `/play/venice` and Venice's park are unchanged; no tuned number and no budget
  row moved. `scripts/city-budget-tests.ts` now fails if a recorded frame facing Venice reads over the row.

For the owner (nothing flipped here):
- `city.arts`, `city.artsRooms` and `city.nexus` (ship 0) measure +0–1 draws and +0–3 active meshes on those frames with the fix in,
  and stay inside the row everywhere measured: the reason they were held at 0 is gone. Turning them on is the owner's (or their
  lanes') call; this lane did not.
- city-c5's sports and city-c6's edges (incl. Highpine's) measure inside the row at their seam-street and Highpine spots with the fix
  in (71 / 48, 71 / 54, 71 / 52 at worst).
- One measured pixel change: at Soundcheck's stop a 3 × 4-point speck at the horizon, ~360 m off in the haze, is no longer drawn.
## owner card 2026-12-08 pick 3: the city — phase 7, drained → restored, and Stormside (carried out on `lane/city-c7`, 2026-12-16)

Applied behind two new knobs (group "City · restore"; docs/FEEL-PANEL.md, "city-c7"): **`city.restore` ships 1, `city.stormside`
ships 0.**

- **Every story place has its two states** through env-restore's life level (`world.lifeOn`, still shipped 0, so today's city is
  unchanged): drained until its chapter, restored after; the grey is per place and lifts by every core place. Core places are never
  drained (owner 2026-12-15), and `world.coreByStory` stays 0.
- **Playing a place's game there relights it** (pick 3): the end screen of a game opened from its door marks it on this device.
  A drained door always opens its game; the menu still opens every mode.
- **The square's fountain** is dry until Chapter 1 is done, then runs as light.
- **Stormside's six** as façades and door cards, the Corner Store with a room; no Chapter 2 content invented.
- No ad, no price, no page changed, no new database table, no server write, no dependency. `/play/venice` unchanged.

Why `city.stormside` ships 0: it measured inside the `city` phone row, but the brief keeps the city exactly as today while
`world.lifeOn` is 0, and the six façades change it. Turning it on is one constant.

Defaults taken by lane/city-c7 (reversible, flagged):
- `assumption:` two knobs, not the brief's one (above).
- `assumption:` the relit marks are kept on this device (`fel.city.relit`), not in the Adventure save's `story.flags` as §5.6
  says: that save is cloud-synced, a server write the brief said to stop before.
- `assumption:` a place with no game (the Corner Store, the Fence) is relit by opening one of its pages from its door.
- `assumption:` the Fence offers the join only: `/profile/referrals` is a 404 while its server switch is off.
- `assumption:` the First Court offers the 1v1 only (its spec card also lists `/play/adventure`, the chapter that is not built).
- `assumption:` the "relit in Chapter N" sign is the card's line, not an in-world sign.

## owner 2026-12-16 (chat): "game-life" — the city, phase 8 "Life I: people", the channel left out (carried out on `lane/city-c8`, 2026-12-16)

Applied behind two new knobs (group "City · life"; docs/FEEL-PANEL.md, "city-c8"): **`city.lifeNpcs` ships 1** (measured inside
the `city` phone row at every spot it draws, both ways up), **`city.lifePhonePeople` ships 1**.

- **People with day routines** from the shipped crowd only (no new art): the Commons Courts' bleacher and sideline, Blossom
  Park's bench and court side, the square's fountain, by the time of day. A desktop or TV also gets a pickup run on the Commons
  Courts (Venice's court-life shooter and rebounder) and the bleacher cheers a make. A phone draws a few (3 a stand, 6 in all,
  one body, as one crowd, within 60 m) and never the pickup run; in Venice's park a phone draws none of it.
- **Posters and a trophy case** by the court doors, from existing reads only (`/api/signature`, `/api/bests`, the device's own
  records); a poster never shows a name.
- **The Legends Wall, the Walk of Fame, the Voice Booth Wall, the Radio Tower, the Made-Game Portals** as door cards, each frame
  opening `/card/<slug>`. CARD-SAFE-1: only a published card of a verified adult (the server's `canPublishCard`), never an
  under-18 or unknown-age account. SPEC-THE-MIC: a voice shows only when signed (none is), no take is played. The Radio Tower is
  drained until `chapter.ch02.done` under `world.lifeOn`, its door still opens, no route of its own. The portals light only for a
  curated, approved published game: none is approved, so they stand dark with their card.
- **Left out: the channel.** The Set, the Green Room, the Jumbotron, the Diner TVs and Your TV stay dark; no video surface,
  no `/live`, no streaming.
- One new read-only route, `GET /api/city/life` (stores nothing, no new table). No ad, no price, no payment, no policy text, no
  dependency, no schema. `/play/venice` unchanged; the city is never a step in front of a game or page.

Defaults taken by lane/city-c8 (reversible, flagged):
- `assumption:` the knob is `city.lifeNpcs`, not `city.life.npcs` as the brief and spec name it (the catalogue takes one dot).
- `assumption:` the court rivals warm up at the Commons Courts; Venice's two stand on the seam street, Venice's park untouched.
- `assumption:` the Radio Tower and the Voice Booth Wall are cards (no room); the posters show no names.
- `assumption:` `CITY_PORTALS` is empty until the owner curates a made game.
- Finding, fixed for this lane only: a crowd block's clone kept a stray copy of its body's animation texture (~0.17 MB on the GPU
  each); Venice's phone watchers still keep four. Passing `shareVat: true` fixes it there (their lanes' call).

## owner card 2026-12-08 pick 8 and §6 phase 9: the city's "Life II" — time, routines, weather, vehicles (carried out on `lane/city-c9`, 2026-12-17)

Applied behind four new knobs (group "City · life II"; docs/FEEL-PANEL.md, "city-c9"): **`city.vehicles` ships 1** and
**`city.lifeSpots` ships 1** (each measured inside the `city` phone row at every spot it draws, both ways up, with every held
city switch on); **`city.lifeTime` ships 0** and **`city.weather` ships 0** (looks for the owner's eye; measured inside the row too).

- **Bike and board in the city** (decision 9): racks at the stops, the bike at about twice the run on the streets and the seam
  street, the board at lib/board's skate pace on flat ground; a walk among people and on the square; off in rooms and in
  Venice's park. No kart in the city, no driving among people, the car stays a taxi cutaway. Nothing bought, nothing owned.
- **The Photo Booth, the Mailbox, the Laundromat** (near only, nothing in the far mesh): pages opened directly; the booth never
  posts for you; the Mailbox is read-only; the Laundromat follows Stormside and its TV stays dark (the channel left out).
- **The clock, routines and weather**, built and waiting: env-weather's looks by your own clock (midday = today's light exactly),
  the regulars' routines under city-c8's caps, the city's own weather pick and the drained Block Court's own rain.
- No new table, route, write path, dependency or deploy file; no ad, price, payment or policy text; `/play/venice` unchanged.

Defaults taken by lane/city-c9 (reversible, flagged): every player has a board (no item); the Laundromat opens `/closet` (no kit
tab exists); the Mailbox reads squads and the party (no invite inbox exists); the Photo Booth's pose is the card editor; no rack
in Venice's park; night is dusk with a darker sky on top and reads very dark on a phone (tune before flipping `city.lifeTime`).

## owner card 2026-12-08 pick 6 and 2026-12-07 pick 1: the city places held at 0 for the phone row, turned on (carried out on `lane/city-flip`, 2026-12-16)

Not a new pick: the owner had decided these places ship once they fit the phone limit (city-c4a, city-c5, city-c6 held them at 0
only because the frames facing Venice read over the `city` row; city-cull fixed that). Measured on the production phone rig, both
ways up, a full camera turn, every switch on together (docs/FEEL-PANEL.md, "city-flip"):

- **Shipped 1:** `city.arts` and `city.artsRooms` (Soundcheck Row, Venice's stage, screen and arcade, the Commons' lawn, bandshell and
  clubhouse; nine rooms), `city.sports` and `city.sportsRooms` (Venice's ten spots on the seam street, Floodlight Hill, Cedar Steps,
  the Pitch-and-Putt; five rooms), `city.edgesHighpine` (the Cable Car and its room, the Mountain Road grid). Worst frame anywhere
  71 / 54 (the Cable Car, sideways) against 76 / 56; with city-c8's life on too (it merged meanwhile), 72 / 51 at the Commons; every
  room 35 / 12; texture 87.84 MB against 88 (no texture added).
- **Held at 0: `city.nexus`.** Its frames fit (70 / 49 at worst), but with the arts on, the far city mesh drawn drained
  (`world.lifeOn` on, which ships 0) is 4532 triangles over C1 against the guard's cap of 4500 (32 over). The cap is not raised here.
  **Owner: accept 32 triangles over the cap in the drained city, have a lane trim the far mesh by 32, or keep the Nexus campus at 0?**
- Nothing else changed: every menu still opens every page and mode directly; no page, price, policy text, table or dependency;
  `/play/venice` unchanged; the door cards keep each page's own sign-in and age gate; names marked `[PLACEHOLDER]` stay so; promos
  stay in-house (city-c4b's, unchanged).

## WORLD-LOCATIONS-SPEC §6 phase 10: the city's "Together" (carried out on `lane/city-c10`, 2026-12-17)

Built behind one new knob, `city.presence` **0** (group "City · together"; docs/FEEL-PANEL.md, "city-c10"): your party in the
city (decision 22: party only, no strangers, no public room), pickup runs from a court's bench through the existing Start
together, Watch a friend's real game from its door (the receive-only seat), and the made-game party room (§4e Stages B and C:
the netd message and the portal's who-is-playing line; Join and Watch wait for a made game's page to read a seat).

- netd: additive only (`city1`, `made1`; `server/netd/README.md`). Teens: no voice, no typed text, no colours sent, enforced by
  netd. Places are clamped and rate-limited by netd and never recorded or logged. Blocks apply both ways.
- An old netd (the one in production) leaves the city solo with no notice; with the knob at 0 nothing is reachable.
- The Pick-up Lobby and the jam showcases stay "opening soon"; `/studio` stays held; only approved games are portals; practice
  only (no session, no pay). No page, price, policy text, table, route or dependency; no ad; `/play/venice` unchanged.
- Phone: friends are one mesh (+1 draw, +1 active mesh) and count inside city-c8's people caps (never raised); worst frame 76 / 56,
  on the row, with switches that ship 0 also on.

Waiting on the owner:
- **Redeploy netd** from the merged tree (`server/netd/README.md`, "Owner's redeploy steps", step 2; no new secret or variable).
  Check: `/healthz` reads `"features":["party1","party2","bracket1","city1","made1"]`. A lane never deploys.
- **The two-phone test** (docs/FEEL-PANEL.md, "city-c10"), then turning `city.presence` to 1 is one constant.

Defaults taken by lane/city-c10 (reversible, flagged): presence rides the party socket (the party is the city's room); "playing
now" is the party's own activity line; a phone draws 3 friends and a desktop 5; the bench is 12 m round the door; made-game Join
and Watch stay off (`MADE_NET_SEAT` false) until a made game's page reads a seat.

## owner 2026-12-17: the brand, and "take every recommendation" on the language review's table B (relayed by the coordinator; carried out on `lane/lang-pass`)

**The brand (standing rule, confirmed by the owner 2026-12-17), verbatim:** "A free game you play first, then train for real, built by
pro dunker Elijah Bonds. Hopeful, warm and street-real; winning means lifting others up; kid-safe, every body welcome; no ads, no copied
games, no health promises." Every new line of player text is checked against it: hopeful and warm, never shaming a body or an effort,
no other game's names or UI, no ads (in-house promos only, 2026-12-07), and no promised health outcome.

**Table B of the 2026-12-17 language and culture review: "Take every recommendation."** As the owner approved them:
- **B1** "Counter Strike" (a commercial game's title) → the Game Night event is **Reversal**; the karate shout is **COUNTER!**. Ids unchanged.
- **B2** "The Octagon" → **The Ring Hall** (the city's own name for that place).
- **B3** "Iron Paradise" at "Muscle Beach Gym" → **Sand Pit Circuit** at **The Sand Pit Gym**, an original Venice gym.
- **B4** real riders' and franchise trick names → FEL originals (display names only; ids and save keys unchanged). "Ghetto Bird" first.
- **B5** console button names → the keys on a keyboard, and a pad's own names only when a pad is connected (`hud.actionWords`).
- **B6** "Storm Duel" / "Storm-style showdown" → **Rival Rounds** / a plain showdown line.
- **B7** YouTube demo links **stay** until own-hosted demos exist. **B8** Twitch **waits** on the owner's streaming plan.
- **B9** "Get the book … (Kindle)" → "Get the book", to the owner's store page (no retailer named).
- **B10** one sentence per currency, in one module used everywhere. **B11** shard packs are neutral sizes with no urgency badges.
- **B12** the Arena's stake words softened. **B13** Pro says exactly what it adds; free players keep everything they earn.
- **B14** the referral pays **Lab Credits plus a cosmetic** (the 2026-10-20 decision), in the email and in the payout code.
- **B15** the re-engage email is off for teens and softened. **B16** "Pain-Free Prehab" → **Prehab Foundations**.
- **B17** roster archetypes describe play style, not body size; a non-binary option where the roster allows it without a schema change.
- **B18** the hoops heights range widens downward (shorter hoopers are the brand's story), the old range's numbers unchanged, one unit
  system with a toggle. A tuned feel change: flagged.
- **B19** no recommendation: nothing changes. **B20** "Nexus" is kept for the engine, the Studio and its city campus only.
- **B21** The Nexus Initiative is **"Archive: The Nexus Initiative"**, off the main shelf. **Never deleted.**
- **B22** no "Rival Sensei", no chi wording in player text, an original dojo name (**Cedar Dojo**, the city's own).
- **B23** the [PLACEHOLDER] names stay; the `.replace` that stripped only the first "[PLACEHOLDER] " is fixed.
- **B24** the battle royale stays dev-only; its name is `[PLACEHOLDER]`. **B25, B26** the owner's items. **B28** the trademark search
  is outward-facing and the owner's. **B27** one circuit name everywhere: MODE_INFO's.
## owner 2026-12-17 (chat): "let's finish everything that's specced": the Sanctuary's slice 5 on screen and slice 7's last doors (carried out on `lane/sanctuary-finish`, 2026-12-17)

docs/SANCTUARY-PLAN.md §3.5 and §3.7. The numbers are in docs/FEEL-PANEL.md, "sanctuary-finish".

**The Garden run** (`[PLACEHOLDER]` name, kept a placeholder) is behind `sanctuary.exhibitionsOn`, which ships **1**. It was
measured inside the garden's phone row (`sanctuary`), upright and sideways. One number changes it back.
- The prize is the `sanctuary.ribbons` flag only: no XP, no currency, no item.
- Stats and the fixed course decide it, with no luck roll.
- Only your own partner can start a run. A loaned partner gets no ribbon.

**The doors.** Each has its own switch, and both also follow `sanctuary.doorsOn`.
- `sanctuary.storyDoorOn` **1**: "Visit the Sanctuary" on the Adventure's chapter end card.
- `sanctuary.coastDoorOn` **1**: a gate sign by the Coast's Landing.
- The garden's corner link goes back to the Coast or the Story.
- The Play chip and the picker are unchanged. Every menu still opens every page directly.
- No page, price, policy text, table, route, dependency or ad. `/play/venice` is unchanged.

Defaults taken by lane/sanctuary-finish (reversible, flagged):
- `assumption:` the two new doors ship 1 under the owner's 2026-12-01 "Add a door now" for the Sanctuary's doors, and under
  the plan's "Behind one switch". Each new door also has its own switch.
- `assumption:` the gate stands at (85, 19), on the sand just south of the Landing's beach end.
- The Coast's sign is a label over the page and draws nothing on the canvas. The reason: the Landing already sits at the Coast
  guard's `PLACE_DRAWS` 87, and a drawn sign and ring made 89. The limit was not raised.
- `assumption:` visitors run on the baseline stats (30 each), and residents on their species' base stats.
- The course got two extra bends so no leg crosses a trunk or the basket (FEEL-PANEL lists the points).
- Flag: during a run the work p95 rises by about 3 to 4 ms on the phone rig (FEEL-PANEL, "sanctuary-finish"). The plan's
  "within the control's noise" is not proven either way. `sanctuary.exhibitionsOn` 0 takes the race away if that feels off.
## WORLD-LOCATIONS-SPEC §4e: made games multiplayer, built dark (carried out on `lane/made-mp`, 2026-12-17)

Built behind two new knobs, both **0** (group "Nexus · made games"; docs/FEEL-PANEL.md, "made-mp"): `made.testPad` (the
Studio mode card's Players, bot match check and test pad) and `made.partyRow` (approved made games on the party shelf). The
city's Join and Watch for a made game's room now light up (`MADE_NET_SEAT` true) but stay behind `city.presence`, which stays 0,
and behind an approved portal (none).

- A made game says how many play (1 to 6; 4 in one room), teams (2 or 3), where each seat starts, what the host sends (`sync`),
  late join and how many may watch. All optional: every existing and saved game loads exactly as before, and a one-seat game
  plays bit-for-bit as the solo game did.
- The publish check for a multiplayer game: a seeded bot match (seed 7) with every seat filled must finish, and every seat must
  get a shot. A solo game is not checked by it.
- Online is host-authoritative: the host runs the rules and sends only the game's `sync` list; everyone else sends their aim and
  shot. Invites and codes only (the party's room); no chat of its own; teens follow the party's rules (a knocking teen gets no
  seat until the host lets them in); practice only, nothing ranked, saved, posted or paid; never recorded.
- Only approved games are listed or played online (`lib/nexus-studio/madeGames.ts`, empty today); `/studio` stays held.
- No netd change (city-c10's `made1` already carries the room), no page beyond the shared page's approved-game branch, no table,
  dependency, deploy file, price, policy text or ad; `/play/venice` unchanged.

Waiting on the owner:
- **The netd redeploy** city-c10 listed (it carries `made1`); nothing new for netd from this lane.
- **The first approved made game** (a Studio publishing and approval flow does not exist yet: `/studio` is held), then the
  two-phone test in docs/FEEL-PANEL.md, "made-mp".

Defaults taken by lane/made-mp (reversible, flagged): the host's page runs the round and nobody takes over if it leaves (the round
ends for the others); the made game's page is `/play/shared/<token>` for an approved game; the board is a flat 2D view until a 3D
made-game mode exists; frames 15 a second; player 2 on one screen uses I J K L and Enter or a second pad.

## The city finished as specced (carried out on `lane/city-finish`, 2026-12-17; owner: "Let's finish everything that's specced")

- **2026-12-17 card c-storm: Stormside on.** `city.stormside` 0 → 1 (the owner's choice, not the recommended option). Re-measured
  on the phone row: Stormside's stop 45 / 24 upright and 45 / 27 sideways, the Laundromat (it follows Stormside) 54 / 31 and
  54 / 36: far inside the `city` row (76 / 56).
- **The Nexus campus is on** (`city.nexus` 1; card "nexus" = trim). The far city mesh was 32 triangles over its cap with the arts
  and the Nexus on, drained; a hidden-face trim (`city.farTrim` 1) brings it to 4116 over C1 against the cap of 4500, not raised,
  with the same picture pixel for pixel (28 phone frames, 0 pixels changed). Its doors measure 65–74 draws / 43–53 active meshes
  with every shipped switch on and three party friends round you; the Commons' stop, the tightest, 75 / 55.
- **Evolution Hall's wings and the Nexus Classroom and Help Desk have rooms** (`city.houseRooms` 1, 35 / 12 on a phone). The Help
  Desk's free drop-in queue needs new storage, so its card still says it comes later; the publishing rooms stay "opening soon".
- **The Callboard's daily card** (§4c item 7): one published card a day from a maker CARD-SAFE-1 allows, with that maker's own
  live "Beat my card" link; the same pick for everyone all day (by the UTC date); nothing when no card is eligible. No table, no
  write path.
- **Back to the city** now shows on the arts', sports' and racing doors' pages (their game buttons rely on the game's end screen).
- **Night is tuned to read on a phone** (`NIGHT_OVER_DUSK`, flagged in docs/FEEL-PANEL.md "city-finish", from → to → why). Card
  "daytime" = walk: `city.lifeTime` and `city.weather` stay 0 until the owner has looked at the day parts on a phone (the sheets
  are in the lane's evidence). Card "together" = later: `city.presence` stays 0. Cards c3, c4, life, face and relit: kept as shipped.
- Nothing else changed: every menu still opens every page and game directly; no page, price, policy text, table or dependency;
  `/play/venice` unchanged; doors to adult pages follow the page's own gate; names marked `[PLACEHOLDER]` stay so; no ads.

Waiting on the owner: the Help Desk's drop-in queue (new storage); the Frame Walls' featured cards (the owner's picks); the
look at the day parts before `city.lifeTime`; a wet-street lift before `city.weather`.

## owner 2026-12-17: a 10-phase pass on all the models (phase 1 carried out on `lane/models-audit`, 2026-12-18)

Owner, verbatim: "There needs to be a 10 phase pass on all the models- The sanctuary creatures, the actual models etc, kaelor, all the
partners."

`assumption:` "models" means how every body and creature **looks and moves** (mesh, rig, materials, faces, animation and what it costs a
phone), not gameplay: no rule, score, timer, hitbox, camera or tuned feel number is part of the pass.

Phase 1 is the baseline audit and the plan: **`docs/MODELS-PASS-AUDIT.md`** (the inventory of every person and creature, the pictures
and measurements, the findings, the 10 phases with their lanes and phone bars, the art list with its paste blocks, and the owner's
calls). Nothing in the app changed: the lane added only that file and read-only probes (`scripts/probes/models-audit/`). No knob, no
tuned number, no asset.

Waiting on the owner (the audit's §8, each with its recommendation):
- **Which Kaelor** (taste): recommended **A**, Kaelor's frame as every species' last, flying stage, its four looks as finishes chosen by
  the care line (Ember = War, Sand = Swift, Tide = Sage, Court = no line ahead), Sand from Chapter 6 and Tide from Chapter 7. Phase 8
  builds it at `art.kaelorLine` 0 and leaves it off until this is answered.
- **The retired athletes off the deploy** (cannot be undone in production): `public/models/athletes/`, 63 MB no mode loads.
  Recommended yes, the files kept in git history.
- **The ride dragon** stays unmounted in this pass (recommended); phase 9 uses it to prove the creature loader.

## owner 2026-12-21 (chat): the console pass, queued into the next passes (planned on `lane/console-plan`)

Owner, verbatim: "Plan out a 10 phase pass to upgrade my models and gameplay to be console grade. My character models need to beat 2k and
jump force. Animations and gameplay need huge upgrades, should feel real open world ish. Also there needs to be a cars pass,
interior/exterior, movement, ownership, upgrades, etc." Then, on the plan's first three calls: **"Add this into the next passes, yes they
can drive, yes to the 3rd"**.

The plan is **`docs/PLAN-CONSOLE-10PHASE.md`**. What was decided:
- **It is in the next passes.** `assumption:` it takes the next free lanes after the work in flight and never holds the launch.
- **Cars can be driven in the city.** This replaces the car half of card 2026-12-08 pick 8 ("the car as a taxi cutaway"). The question he
  answered carried slow streets and automatic braking near people. Karts stay on the circuits. Built in the plan's phases 6 to 9; until
  phase 9 lands, the shipped rule stands.
- **Finger and twist bones may be added to the 22-bone rig** as optional joints. The 22 names, hierarchy and bind do not change.

Waiting on the owner (none blocks phases 1, 2 or 6): the motion-capture days, the realistic / stylised split, cars earned and never sold
for speed, the owned-cars table, and Forza Horizon as the car benchmark. Recommendations are in the plan's last section.
### perf-carry (lane/perf-carry, 2026-12-17)

Two carried perf items (docs/FEEL-PANEL.md, "perf-carry"):

- **`crowd.shareVat` ships 1.** Every crowd shares its body's animation texture, as the city already did. That saves about
  0.68 MB of GPU texture memory on venice_hub and the city, and 0.34 MB on onevone and threevthree. Draws and meshes are
  unchanged, and the fans still move out of step (each fan keeps its own loop offset). No budget row was moved.
- **`kit.bakedHide` and `perf.mergeAfterFit` ship 0.** The skin-hiding is baked into the 6 kit body files and the 24 forge rivals.
  Only new extra data was added to each file's JSON; the geometry, textures and look are byte for byte the same. With the knob on,
  a spawn wears that mask before its first frame. In the real spawn it did not measure safe:
  - the settled frame differs by about 100 to 150 pixels per rival;
  - there is no measurable spawn-time gain on the phone profile;
  - a body's late accessory fit re-runs the mask anyway, and that re-run leaves out the shoes.

Waiting on the owner (a look change, so not taken by the lane):
- Whether a re-mask should keep hiding the foot under multi-primitive shoes, such as the evo shoe. Today it stops after a body's
  accessories fit. Fixing that, and making the tight fit independent of which mask came first, is what `kit.bakedHide` needs
  before it can be turned on.

Defaults taken by lane/perf-carry (reversible, flagged):
- `crowd.shareVat` is on.
- The bake pose is `idle_stand` one frame in, mode onevone.
- LOD files are not baked (they load only with `perf.autoLod` on).

### perf-carry coast add-on (lane/perf-carry, 2026-12-18)

The coast_zone phone row was over its limits on finish-release (sideways about 171-185 draws / 103-105 meshes / 84 MB against
164 / 81 / 76) because of the four townsfolk: full body files, and all four drawn in pieces in the window before each is joined into
one mesh. Both fixes ship on, reversible, flagged (docs/FEEL-PANEL.md, "perf-carry, coast add-on"):
- `coast.townsfolkLod` 1: phone townsfolk use their LOD2 bodies (textures 84 -> 50 MB).
- `coast.townsfolkWaitMerge` 3: the next townsperson comes only once the last is joined, or after 3 s (sideways worst 171 / 105 ->
  146-154 / 73 at the gate ring).

The row's budget is not raised and its measured numbers are not re-written. For the owner's eye: the LOD2 townsfolk close up.

## owner 2026-12-17: "Rewards, upgrades, fitness tie in" — rw1, rw2, rw3's cap, rw4 and sharing (carried out on `lane/rewards-a`, 2026-12-21)

Bundles L1, L4, L7 and L8 of the rewards plan; switches and proofs in docs/FEEL-PANEL.md, "rewards-a".

- **rw1, the training loop:** one "Trained today" tick a day from the daily drill, a FEL program day, a coach session or a Mirror
  set. It pays 20 XP once a day inside the daily XP cap, and a coach session or Mirror set counts the streak day (no Lab Credits).
  A youth's Mirror and program rows are never read. The Train line and its route wait on `TRAINING_DAYS_ENABLED` (env, off).
- **rw2, chapter pay:** once per chapter per account, 2,000 XP + 300 season XP + 100 Lab Credits + one earned-only look, with
  server-time plausibility. The route waits on `ADVENTURE_CHAPTER_PAY_ENABLED` (env, off).
- **rw3, the cap only:** Lab Credits from wins stop at 150 a day. The closet of earned-only looks priced in Lab Credits is another
  lane's.
- **rw4:** the end card no longer shows the profile shards.
- **Sharing:** every share link carries a verified adult's code; "Share FEL" on the end card and the profile; the friends ladder.
  A tap pays nothing; teens and under-13s earn nothing from sharing and their links carry no code. The referral pay is unchanged.

Waiting on the owner: the two env flags; the look names; whether a Pacific-day streak (`rewards.streakPtDay`) and the PRQ split
(`rewards.prqSplit`) ship.

Defaults taken by lane/rewards-a (reversible, flagged): the win cap 150; 90 seconds a checkpoint; the training kinds;
"Friends you brought" counts sign-ups.

## 2026-12-22 — the models pass: Kaelor and the retired athletes (owner, in chat: "Yes to both")

- **Which Kaelor (MODELS-PASS-AUDIT §8, call 1): A, as recommended.** Kaelor's frame is every species' last, flying stage, with four
  finishes chosen by the care line (Ember = War, Sand = Swift, Tide = Sage, Court = no line); Sand opens in Chapter 6, Tide in Chapter 7.
  Call 2 follows: the care picks the finish, not the player. Built by lane K (phases 8–9) after lane C's phase 5.
- **The retired athletes off the deploy (call 3): yes.** `public/models/athletes/` (41 Meshy bodies and their sidecars, 64 MB, loaded by
  nothing) is removed from the tree; the files stay in git history. The Meshy credit keeps `docs/CAST-MESHY-2026-09-22.md` as its record.
- **Story Chapter 2 stays off** (`story.ch2` 0) until the owner writes its names, real-life moments and title (assumption: "both" meant
  the two yes/no calls; the Chapter 2 question had the recommended default "off").
- Call 4 (mount the ride dragon): not asked again; not in this pass, as recommended.

## owner 2026-12-17: "Rewards, upgrades, fitness tie in" — rw1's player and goal pieces, rw3's closet, the kit, lifts (carried out on `lane/rewards-b`, 2026-12-22)

Bundles L3, L5 and L6 of the rewards plan; switches and proofs in docs/FEEL-PANEL.md, "rewards-b".

- **rw1, player upgrades:** a training day pays 3 hoops upgrade points inside the 10 a day (never on top). On 2 or 3 seeded days a
  week the third daily goal is "Train today" (a play goal and a win goal stay); it pays 100 season XP once, like any goal.
- **rw3, the closet:** a Lab Credits shelf of four `[PLACEHOLDER]` looks. Never sold for coins or money; the earned-only looks
  (chapter, friends, Training Kit, season) are never priced anywhere.
- **The Training Kit:** earned-only looks at 1, 2, 4 and 8 training weeks.
- **Lifts:** your own Lifted board (friends who finished week one, verified adults only; squad days; client training weeks).
  Counts only, never paid.
- **rw5** (a scan only raises a ceiling) is built behind `rewards.scanOnlyRaises` at 0, as the brief says, for the lane that
  turns it on. **rw6** (a coach's public Lifted count, opt-in) is built at 0 with an `[OWNER COPY]` slot for the privacy sentence.

Waiting on the owner: the privacy sentence for rw6 (`components/lift/coach-lifted-optin.tsx` COACH_LIFTED_PRIVACY_COPY); the Lab
Credits prices (150, 200, 300, 500); the look names; world spec #12 before the card frame (`rewards.cardFrame`) ships; whether the
mastery badges (`rewards.masteryBadges`) ship once seen.

Defaults taken by lane/rewards-b (reversible, flagged): the shelf prices; 2 or 3 train days a week by a weekly seed; squad days
counted over the squad streak's 35-day window and client weeks over 52 weeks; the card frame's steps.
## The models pass, phases 2, 3, 4, 5 and 10: the creatures (carried out on `lane/models-c`, 2026-12-22)

The plan is `docs/MODELS-PASS-AUDIT.md` (owner 2026-12-17, above). This lane built the creature phases behind four switches and shipped
only the one that met the audit's §4 bar in full (the table, the rows and the reasons are in `docs/FEEL-PANEL.md`, "models-c"):

- `art.creatureGait` **1**: every garden body's feet plant (slide 100 % → under 4 %), the sprout hops. No mesh, no gameplay number.
- `art.creatureBodyV1` **0**, `art.foeBodiesV1` **0**, `art.growthReads` **0**: built, tested, measured inside every phone row, and
  waiting on the owner's eye (each is one switch in the feel panel). The pictures are the lane's before / after sheets.

For the owner (taste, reversible; recommendations, nothing waits on them):
- **The road partner's size.** The garden's body on the road is about a fifth smaller at play distance than the capsule it replaces,
  because the road wears the garden's stage scale (0.62 / 0.82 / 1.02). Recommended: keep the garden's size (one creature, one size)
  and turn `art.creatureBodyV1` on after a look at the story, the Coast and the BR at play distance, which this lane did not shoot.
- **The foes at play distance.** The stand-ins are drawn inside the capsules the game hits, so the brute and Stonebanner read smaller
  and quieter than the boxes (Stonebanner was a loud red box; it is brown stone with a red banner). Recommended: on, for the motion and
  the Stillwarden's weak points (now visible on its surface); if the read at play distance matters more, a brighter palette is a
  colour change, not a size change.
- **Growth that reads.** Recommended: on once the 27-tile sheet (shape × stage × line) is shot; the five tiles shot all read better.

## 2026-12-22 — creatures' size, streak days, the coach's Lifted count and eight look names (owner, answered in chat)

- **Creature bodies: scale up, then on.** The road partner, the brute and Stonebanner are made to read as big at play distance as the
  capsule and boxes they replace, the phone rows are re-measured, then `art.creatureBodyV1` and `art.foeBodiesV1` go to 1.
- **A streak day stays a rolling 24 hours** (`rewards.streakPtDay` stays 0). No payout timing changes.
- **rw6, the coach's public Lifted count: approved,** with this sentence word for word: "Your public card will show one number: the
  training weeks your adult clients have finished. It never shows names or who they are, clients under 18 are never counted, and you
  can turn it off any time." `rewards.liftPublicCoach` 0 → 1. Each coach is off until they turn it on.
- **Look names ("Dunker's climb").** Training Kit at 1, 2, 4 and 8 weeks: First Step Wristband, Lift Off Headband, Hang Time Shorts,
  Above the Rim Jersey. Lab Credits closet: Sidewalk Headband, Chain Net Sleeve, Blacktop Shorts, Corner Court Tee. The chapter and
  friends looks stay [PLACEHOLDER].

## The models pass, phases 8 and 9: the Kaelor line and the creature loader (carried out on `lane/models-k`, 2026-12-22)

The owner's call 1 (A, 2026-12-22, above) built as `docs/MODELS-PASS-AUDIT.md` §5 phases 8 and 9 describe; the rows, the pictures and
the reasons are in `docs/FEEL-PANEL.md`, "models-k":

- `art.kaelorLine` **1**: a grown partner (stage 2) grows Kaelor's frame in its own colours and with its own head; the care line picks
  the finish (call 2). The `sanctuary` phone row stays inside 279 / 185 in every finish (worst: Court, 265 / 171 sideways). On the road
  it shows only with lane C's `art.creatureBodyV1` (0), as one mesh inside the capsule.
- `art.partnersV2` **0**: the creature loader and its Gate 0, proven on the ride dragon's files and a fixture; it turns on with the
  first creature file that passes. The ride dragon stays unmounted (call 4).

For the owner (taste, reversible; recommendations, nothing waits on them):
- **The finishes at play distance.** The frame (wings, tail, horn) reads; the finishes are small at the story camera (Tide's fins and
  Court's claws read only close up). Recommended: keep as is until the art; if they should read from the play camera, a stronger
  colour per finish is a colour change, not a size change (the road capsule bounds the size).
- `assumption:` Ember and Court open from the start (the card named only Sand's and Tide's chapters). Chapters 6 and 7 are not written,
  so a Swift or Sage partner shows the bare frame for now.

## owner 2026-12-17: "Rewards, upgrades, fitness tie in" — rw1's partner and story pieces (carried out on `lane/rewards-c`, 2026-12-22)

Bundle L2 of the rewards plan (R4, R5, R30); switches and proofs in docs/FEEL-PANEL.md, "rewards-c".

- **Your partner trains with you:** each training day gives the partner 4 training XP and 1 bond on your next Sanctuary visit (today
  and the 2 days before), leaning the way you trained, inside the same 7 XP and 2 bond a day as care (care tops up the rest). A
  "trained with you" heart plays. A teen's phone-only FEL program counts on the phone, never sent.
- **A training day charges the story:** the day's first Open Run session starts with a special charged and 60 training XP, inside
  the Mirror's session caps. Story only.

Defaults taken by lane/rewards-c (reversible, flagged): 3 days back means today and the 2 before, sharing the visit day's cap;
strength leans to power. Nothing waits on the owner here except `TRAINING_DAYS_ENABLED`, which turns the whole training loop on.

## The models pass, phases 6 and 7: the people (carried out on `lane/models-p`, 2026-12-22)

Owner, 2026-12-17: "There needs to be a 10 phase pass on all the models". The plan is docs/MODELS-PASS-AUDIT.md, §5 phases 6 and 7.
The rows and the pictures are in docs/FEEL-PANEL.md, "lane/models-p".

- **F11, the kit hair floating above the head on a later spawn: fixed, `art.sharedSkinGuard` 1.** A body switched to CPU skinning
  wrote its posed shape into the geometry it shares with the loaded file. Our own SkinningGuard stall check does that, and so does the
  engine's shader fallback. The next spawn of that file took the posed shape as its rest shape. Pinned by `scripts/kit-respawn-tests.ts`.
- **Chapter 2's shadow rival (finding, not changed).** The audit listed it as "the player's own look, spawned a second time". As
  built it is not: `spawnShadow` asks for `boss.shadow` with a grey tint, and a tinted request always gets a forge roster rival
  (`rosterUrlFor`), not the player's kit. So it never hit F11, and it does not "wear your look" as the story outline says.
  Recommendation: give the spawn an option that keeps the player's body for that call. With the F11 guard on, a second spawn of the
  kit is now safe. The chapter is off (`story.ch2` 0), so nothing ships either way.
- **`perf.autoLodRows` 0 (measured, recommended to turn on once the pictures are complete).** With it on, phones would load the lighter LOD files (you LOD1, every other body LOD2) in 1v1, 3v3, Dunk Duel,
  3-Point and Volleyball. Each row held on draws and active meshes, upright and sideways, and dropped 41 to 73 MB of texture memory.
  `perf.autoLod` (every mode) stays 0.
- **The Dunk is not on the list yet.** Its onlookers sometimes cast into the phone shadow map (a load-timing race that exists today,
  seen in a run with every knob at 0). `perf.crowdPhoneCastNow` fixes it, measured on the Dunk. It ships 0 because it reaches every
  phone mode with onlookers, and those rows were not re-measured. Once they are, it can ship 1 and the Dunk can join the list
  (measured with it: 81 / 57 and 131 / 76, both holding).
- **`crowd.forgeFront` stays 0.** The phone rows hold in both modes and both orientations, with the same numbers on and off: a phone never bakes the stands' fans,
  so the forge row cannot reach it. The desktop picture, the only place it changes anything, could not be taken on this box (the desktop
  tier on software GL does not reach a frame inside a hold). It waits for that picture and your look.
- **`art.clothSway` stays 0** (owner, earlier: how much the cloth moves is the owner's call). **Bug found and fixed on the way.** With
  the knob at 1, 1v1 did not load on phones and the Dunk's kit drew white: a cloned garment material could not rebuild the cloth plugin.
  The fix is one registration line, pinned by a test. At 0 nothing changed. With the fix, the 1v1 and Dunk phone rows hold upright and sideways.
  The sway adds no draw. It waits for your look; 3v3, Dunk Duel and 3-Point are not re-measured.
- `assumption:` the F11 pictures were shot on the models-audit gallery rig, which has its own lighting, not inside a mode under the
  FEL Look. The rows and the mode pictures were taken with the FEL Look at its defaults (all on).
- **Finding:** on this lane's sweep the football phone frame is over its row with every knob at 0 (worst 240 / 283 draws and
  84 / 117 active meshes against a 221 / 62 budget). Not changed here.
- No gameplay number, tuned feel number, budget, schema, dependency or deploy file changed. No test was relaxed. Nothing under
  `public/models/` was removed.

## Creatures' size on the road (carried out on `lane/creature-size`, 2026-12-23)

The owner's "Scale up, then on" (2026-12-22, above). `art.creatureBodyV1` and `art.foeBodiesV1` go 0 → 1. The numbers and the phone rows
are in FEEL-PANEL "creature-size".

- **Size met.** At play distance the partner (every species and stage) and the Coast's creatures stand 98 to 108 % of the capsule's
  height, the brute 96 % and Stonebanner 97 % of their boxes. The other foes and the Stillwarden also grew.
- **A bug fixed first.** With the switches on, a creature vanished once the spot it was built at left the view (the story's partner, the
  Battle Royale's summon, the Coast's creatures). They shipped 0, so no player saw it.
- **Stopped short on width, on purpose.** The old boxes' corners stood 25 to 31 cm outside the circle the game hits. The brute and
  Stonebanner fill that circle and no more: about three quarters of the boxes' width.
- **For the owner's eye:** Stonebanner's brighter stone and red, and the heavies' slower, flatter stride.
- Looks only: no hitbox, reach, speed, health, damage, timing or camera moved. `art.growthReads` stays 0.

## 2026-12-23: Kaelor's look (the coordinator's note, written by lane/models-q)

- Kaelor's look (`art.kaelorLine` 1): PR #862 was merged at 04:17 UTC from the owner's GitHub account while it was on hold for the
  owner's look. No lane and no coordinator call did it, so it is taken as the owner's yes; the owner was told, and can switch it back off.

## The models pass, what was left of phase 6, and the shadow rival (carried out on `lane/models-q`, 2026-12-23)

The numbers and the pictures' readings are in docs/FEEL-PANEL.md, "models-q".

- `perf.autoLodRows` **stays 0.** The phone rows hold, but on the same frozen frame the lighter body files can be told apart at play distance
  and the face close up is further from desktop than today's phone file. It wants a new LOD build, not a switch.
- `perf.crowdPhoneCastNow` **0 → 1** in the 14 modes measured, upright and sideways. The fight modes and the Coast's towns are not listed.
- **Chapter 2's shadow rival wears the player's own look**, drained to grey. `story.ch2` stays 0 and no story text changed.
  `assumption:` the grey is drawn at 0.8 brightness.
- **For the owner:** Skateboarding and the Dunk were over their phone limits sideways, with the knob off too (read before lane/play-fixes,
  which works on Skateboarding's row, was merged in); and the guest player's hair
  leaves a bald patch at the back of the head today, on phones and desktop.
- No gameplay number, tuned feel number, budget, schema, dependency or deploy file changed. No test was relaxed.

## One look for every mode (2026-12-24, built on `lane/one-look`)

- The owner, 2026-12-24: "The game doesn't look high quality, mainly the models", then "What about a bigger uniform fix that'll raise the
  overall quality."
- **The plan.** One standard every mode must meet: light and shadow with a direction, a sky that belongs to the place, no large surface in one
  flat colour, a crowd of different people, one colour family a frame. Shared engine code holds it, not a mode at a time. It is built, then
  proven on tennis, football and golf, in docs/ONE-LOOK.md. One knob: `look.oneLook`.
- **The rollout is approved.** The owner, 2026-12-24: "I say yes", after the coordinator wrote that the look "only goes to the other modes if
  you say yes". `assumption:` the yes is about this look rollout. It does not cover the new player body (`art.heroOne`), which still waits for
  the owner's look at the pictures.
- **How it goes out.** A mode has the look on only once its pictures are clearly better on a phone upright, a phone sideways and a desktop, on
  the same frozen frame, with every phone budget row held and the ball and players at least as easy to see. A mode that misses any of these
  stays off the list, with the reason in docs/ONE-LOOK.md. The first four modes with the FEL Look (Dunk, Dunk Duel, Skateboarding, Karate Versus) do
  not change. The other modes follow in batches after the first three.
- **On now:** tennis, football and golf passed that bar, so `look.oneLook` ships at 1 for these three. 0 puts them back. One exception, not
  caused by the look: football and golf are over their phone particle row with the look off too, and that cut already waits for the owner.
- **Boards carry our own names only.** The rule "no ads inside the app, in-house promos only" also covers the boards round a court. Tennis,
  Tie Break and the volleyball gym named made-up sponsors, and some may be real companies. They read FEL, FEL Sports, Final Evolution Lab,
  Nexus and our own modes now, with the look on or off.
- `assumption:` starting the proof before the owner answered was the coordinator's call (reversible, and off).

### The players' light, one wall tag and the HOOPBUS name (owner, 2026-12-24, built on `lane/one-look-b`)

The coordinator asked these three together in one message. The owner replied: "Yes I have permission". The coordinator read that as yes to all
three and told the owner so.

1. **More soft light on the players.** `look.bodyFormLight` **0.3 → 0.6**, in every mode that passes a same-moment check of the two. The owner was
   told that it softens the dark side, and that the other modes are checked first. The **Physics Arena keeps 0.3**: it is frozen. This is instead
   of a separate light from the camera's side, which was built, measured and taken out again.
2. **The graffiti tag Z-BOYS reads FEL CREW** (`visual/PlacePack.ts`). This is the one approved change to Skateboarding's walls.
3. **HOOPBUS stays.** The owner says they have permission to use the name.

What was built: 0.6 passed in all twelve modes compared, so none needed a value of its own but the Arena. The shared look is on in **1v1, 3v3 and 3-Point**
(batch 1 of the owner's "I say yes"), with the pink sunset kept. Two things found on the way reach further and wait for the owner's eye: the added
jerseys had been lit inside out since 2026-11-18 (fixed), and a guest's default jersey in football, the Dunk Duel and the Carnival was grey on grey once
lit rightly, so it is pale ice (football) or cyan over navy shorts. `assumption:` the coordinator asked for those colours; the owner has not seen them.

### Batch 2 of the shared look (built on `lane/one-look-c`, 2026-12-24)

Under the owner's "I say yes" the look is now also on in **Tie Break, Home Run Derby, Baseball, Penalty and Sprint**. Picture only: no ball, body, camera,
clock or wall moved. `assumption:` in the two ballpark modes the scanned park's own field is put under the floor, so the diamond the mode paints shows;
the park the owner picked keeps its stands. `assumption:` Penalty no longer draws the old small stadium scan inside the real bowl.

## One finished player for 1v1 (carried out on `lane/hero-one`, 2026-12-24)

- **2026-12-24, owner:** "The game doesn't look high quality, mainly the models. What's the best systematic change." The coordinator
  recommended replacing players built from loose parts with single finished characters: the clothes modelled in, on the same skeleton
  and moves. Whole outfits swap, instead of mixing any shirt with any shorts.
- **Owner: "Yes"** to building ONE player for 1v1 first, with nothing in the live game changing until the owner approves it.
- **Approved as the new standard, with a higher bar (owner, 2026-12-24, after seeing the side-by-side sheet):** "Use the new models." and
  then "The ones that beat Avaturn and jump force and 2k." He had set the same bar on 2026-12-21: "My character models need to beat 2k and
  jump force." So hero-one is the approach, not the finished quality: `lane/cast-one` raises him and one woman to that bar before anyone
  builds a cast (`docs/CAST-ONE.md`). Those names are quality bars only: nothing of theirs is copied, and no game text or code names them.
  The rollout (the player's body, then the 24 rivals) waits for the owner's look at those two; both stay behind knobs at 0.
- `assumption:` the base body is MakeHuman's, not Meshy's, because of the owner's 2026-10-16 call. The coordinator's choice, flagged.
- The switch is `art.heroOne`, and it ships 0.

## How well the players move (carried out on `lane/motion-bar`, 2026-12-24)

- **2026-12-24, owner:** after asking for characters that beat the best on the market: "Make sure the quality of movement is good and
  beats those standards as well." Other products are a quality bar only: never named in the app or the code, nothing of theirs copied.
- The numbers of the bar are the owner's plan (`docs/PLAN-CONSOLE-10PHASE.md`, phase 4): 2 or fewer hard pops a minute in every court
  mode, planted feet sliding 3 cm a frame or less at p90, a press showing motion within 100 ms on a phone.
- **2026-12-24, owner:** the build must be able to go on through his own hub with small local models once the paid subscriptions run out.
  So putting one of his captures in the game is one command with its own checks: `docs/CAPTURE-A-MOVE.md`.
- The switch is `anim.captureMovesOn`, and it ships 0. A move is on trial (level 2) until the owner has seen it and passed it (level 1).
- **2026-12-24, owner:** "Clean up any sloppy movement with blender." Done on the clips themselves: `docs/CLEAN-CLIPS.md`. Every hoops, dunk,
  other-sport and exercise clip has a cleaned copy with the same name, length, contact frame and root travel. The switch is
  `anim.cleanClipsOn` (on since 2026-12-30, see the entry at the end), and the Physics Arena never sees it. A copy that measured worse was thrown away.
- **2026-12-24, owner:** "Create transitions or anything else needed." New movement so far, all behind the same switch: a standing dribble
  and an idle in an athletic stance, a fight stance, a runner's arm swing, legs that hang in a jump shot and drive in a layup, steps that
  land with the floor. The joins between moves are carried by `anim.polishCarryOn` (on since 2026-12-30): a bone goes on at the speed it had instead of
  jumping. Which joins got movement of their own and which did not: `docs/MOTION-BAR.md`.
- **2026-12-24, owner:** "Moves need to beat our competitors." Clean is not enough: the set of moves has to win too. The table of every
  move in each hoops mode, what is missing and the order it is closed in are in `docs/MOTION-BAR.md`. Dunks come first, from his own takes.
- `assumption:` the labels in `docs/CAPTURE-TAKES.md` are guesses from stick figures. They wait for the owner's yes or no.
- **2026-12-25, owner:** "Compare it to footage of me." His public page refuses us without a sign-in, and nobody goes round that or looks for him
  elsewhere. Done instead: his own raw takes beside the game's dunks, measured, and a local tool that is ready for a video he hands us:
  `docs/DUNK-COMPARE.md`. Pictures of him stay on the machine: never committed, never sent anywhere.
- **2026-12-25, owner:** he sent a real dunk of his, a between-the-legs, from two angles ("Here's some old footage"). It was solved from both videos and replaces the
  drawn one, behind `anim.captureMovesOn`; its stride, arms, long arm at the ring and landing now serve every contest dunk. Only joint turns are in the project
  (`scripts/mocap/solved/`): no picture of him or of the friend who holds the ball, and nothing of the friend's looks.
- **Waiting for the owner:** with the knob on, the ball on the two contest 360s reaches the ring 0.3 s sooner than today; and whether the contest jump should be
  quicker, nearer to his own 0.9 s. Numbers and one option are in `docs/DUNK-COMPARE.md`. Nothing of that jump is built.

## The finished player and the Closet (carried out on `lane/hero-closet`, 2026-12-24)

- **2026-12-24, owner**, after seeing the finished 1v1 player beside today's: **"Use the new models"**, then that the ones to use are those that
  clear a higher bar than the first one does. Those bodies are being built on `lane/cast-one`.
- He had been told the finished player could not wear Closet items yet, so the order is opponents first, then "make this work with the Closet and
  switch players over". This lane is that second half: `art.heroOne` takes a value 2, which still ships at 0.
- **The rule:** the finished body only where every part of the player's look shows on it. Nothing a player made, bought or earned goes missing;
  anyone it cannot show in full keeps today's body. The list is `docs/HERO-CLOSET.md`.
- **Not switched on.** It waits for the better bodies and the owner's look at them.
- `assumption:` the three free starter items are what an account is born in, so the modelled kit may stand for them, in the player's colours.
- `assumption:` long and tied hair, buns, puffs and wraps keep today's body until there is a finished woman.
- **2026-12-24, owner:** "Are the new characters/models in all modes and the ones in the builder? Same model on your profile- PRQ page and the same
  model demoing workouts?" and "Models that beat the competition". The coordinator reads it as the goal: **one character, the same one, everywhere a
  player sees themself.** `art.heroOne` 2 now means every place that has been checked with the finished body (today: 1v1, the profile, the Closet, the Creator and the workouts), 3 adds the places still being
  checked; both ship off. Every door asks one rule (`lib/babylon/core/playerBody.ts`), and a test fails if one stops asking.
- The order: the screens (the profile, the Closet, the Creator, the workouts), then the hoops modes, each inside today's phone rows. The owner's own
  account keeps his scan body everywhere.
- `assumption:` a colour nobody picked stays the one the kit was made in, so changing the skin or the hair never changes the clothes.

## The muscle view (carried out on `lane/muscle-view`, 2026-12-24)

- **2026-12-24, owner,** after asking whether the same new model demos the workouts: "Models that beat the competition", then "And beating
  muscle in motion".
- `assumption:` read as the exercise anatomy app the owner named as a benchmark on 2026-10-20 and 2026-10-25. It is a quality bar only: its
  name never appears in app text or code, and nothing of it is opened, copied, traced or measured.
- **Built, waiting for the owner's look:** the library's Muscles tab plays the exercise, the skin fades to drawn muscles, and they light with
  the rep. The switch is `art.muscleLayer`, and it ships 0. Scores, sources and the plan for the rest: `docs/MUSCLE-VIEW.md`.
- **Waiting for the owner:** the new wording on that tab, and whether a share-alike anatomy set may ever be used (none was).

## The owner's own dunks, and what they are called (carried out on `lane/motion-dunks`, 2026-12-25)

- **2026-12-25, owner,** naming the dunks in three clips of himself: "1 and 2 are 360 scoops, one off lob , 2 off dribble. 6 ish an Air up there
  AUT 360". So:
  - a **360 scoop off a lob** and a **360 scoop off the dribble** are the same dunk with two ways in, and it is not a windmill: the ball goes out
    wide and low on one open hand and comes up over the top;
  - the two-handed 360 with the ball swung low is the **AUT 360**. The game had no such dunk.
- The AUT 360 pays homage to a late dunker. **2026-12-25, owner,** asked whether that dunker's name may be shown: "No, if his family wants him to have a
  creator card later yes, for now, no." The label on screen is "AUT 360", the credit stays FLIGHT NIGHT, and no real name goes on screen. A creator
  card is for later, and only if the family wants it.
- `assumption:` the one-foot catches off a lob, the 360 between the legs and the plain between the legs in the same clips are named by us, not by him.
- **Waiting for the owner:** a button, a score and a place in a signature chain for the AUT 360. It has none of them yet.

## owner 2026-12-25: indie game makers market their games here, as creators, and may pay for ad time (planned on `lane/indie-stage-plan`)

- **2026-12-25, owner:** "Needs to be the place indie game developers market their game as well."
- **2026-12-25, owner:** "It'd fall under being a creator- they'd have a controller logo. If they have a creator card then yes they can advertise and
  pay for a subscription and ad time at the designated areas."
- **What it settles:** an indie game maker is a kind of creator. Their Creator Card carries a controller logo. Only a card holder may advertise. They
  may pay for a subscription and for ad time, in designated places only.
- **What it amends:** "No ads ever inside the app" (2026-10-20) and "Ads: in-house promos only" (2026-12-07) now have one exception: creators' ads in
  designated places. The brand line of 2026-12-17 still says "no ads"; its new words are the owner's to choose.
- **What still holds:** no ads in a match, and the boards round a court keep our own names only (2026-12-24). No ad networks, no tracking, no outside
  trackers. Health data is never used for ads. The movement screen keeps its line, "no ads and no outside trackers". Public listing needs a person's
  approval (2026-10-20). Real-money competition stays off.
- `assumption:` ads are shown to verified adults only; everyone else sees our own posters. Every ad is marked "Ad" and opens a page inside FEL.
- `assumption:` money buys time in a marked place, never rank, launch week, review or numbers. The page and the launch week stay free.
- `assumption:` first places: the Stage page, the city's Arcade of Made Games and two of its four billboards. The subscription is the switched-off
  Studio Creator plan.
- **Nothing is built, priced or on sale.** The plan, with every line that still promises "no ads", is `docs/INDIE-STAGE-PLAN.md`.
- **Waiting for the owner:** the five calls in the plan's §9, the new brand line, prices, a lawyer's read of the ad, refund and privacy words, the new
  tables, and payments going live.

## The finished players, everywhere (carried out on `lane/swap-in`, 2026-12-25)

- **2026-12-25, owner:** "Let's swap the good models in instead too", then **"All new bodies everywhere, no more weak models"**. The finished pair, the
  man and the woman, goes on by default. A place that fails its check is fixed, not left on the old body.
- What that makes the plan: the player's own body first (this lane: the hoops modes, then the hubs, Adventure and the lessons), the opponents and
  teammates as they are built (`lane/cast-one`), what a player can wear and choose (`lane/builder-bar`), then the sports with a uniform of their own,
  then the townsfolk, the onlookers and the stands.
- `art.heroOne` set back to 0 restores the old bodies everywhere, at once.
- **2026-12-25, owner: "Yes"** to rebuilding the character of his own account from his own scan. The old one is kept, he is shown the new one before
  anything changes, and it is wired in only after he says so. Until then his account keeps the body it has.
- **2026-12-25, owner: "Yes"** to the new bodies in the Physics Arena, **bodies only**: how it moves, plays, times, films and lights, and its courts, stay
  exactly as they are. It goes last, and only with the same replay played on the old and the new body coming out the same.
- `assumption:` a woman whose saved hair style is the one every account starts with ("Fade") never picked one, so she keeps the braids she was made with.

## owner 2026-12-25: their own character, the between-the-legs, and a second shoe

The coordinator asked three questions in one message. **2026-12-25, owner:** "Yes to the above questions".

- **"Is the new character you?"** Yes. The owner's own character, rebuilt from the scan already in the game, replaces that scan for the owner's account
  only. No other player, opponent, preset or builder face may use it. The old files stay.
  `assumption:` the owner named no change to hair, kit or height, so they stay as offered: locs like the scan, navy, purple and gold with number 1,
  about 1.80 m. The skin tone of the pictures they saw was too dark and is corrected to the scan's.
- **"Does the between-the-legs dunk move like you now?"** Yes. It may be switched on in the Dunk Contest, and the other dunks from the owner's clips
  may be built: the two 360 scoops (off a lob, off the dribble), then the AUT 360, then the rest. Each is shown to the owner before it goes on.
- **"Should the 800-coin Low-Tops get their own shoe?"** Yes. A second shoe is modelled for the finished bodies. The price does not change.

**Then, the same day, owner: "Yes"** to the two older questions, asked again together:

- **"Should the slam glow and the hidden rim match the rim you see?"** Yes. In the Dunk Contest the slam glow and the iron a lob can clank off go from
  0.45 m to the seen ring's 0.30 m. A tuned number, changed on the owner's word: lobs clank a little less often.
- **The five calls in `docs/INDIE-STAGE-PLAN.md` §9, all as recommended:** ads only in the indie section, the city's arcade and two of its four
  billboards; one creator subscription, with ad time sold separately to anyone with a creator card; four free ad weeks, then one flat weekly price the
  owner sets; signed-out visitors may play approved games; the next game types are a beat game, an obstacle run and a race track.
- **Order, as told to the owner:** built after the new characters are in and the public launch is out.
- **Still waiting for the owner:** the new brand line and `/media-kit` words in place of "no ads", the prices, a lawyer's read, the new tables, and
  payments going live.

## owner 2026-12-25 (the launch card): Chapter 2 on, and Kaelor's wings

Two answers on the owner's launch card, which only the owner can write to. The coordinator read them about six hours late.

- **"Story Chapter 2: on now, or after your words?" → "Switch it on now".** `story.ch2` 0 → 1 (`lane/story-ch2-on`). It replaces the
  assumption of 2026-12-22 that the chapter stays off until it is written. The names, the title and the real-life lines stay the owner's to
  write: until then players see plain names (Mentor, Shadow, Friend, Downpour) and a pause for an open line.
- **"Kaelor's frame on grown partners" → "Rebuild the wings as real wing shapes, then show me".** The rebuild was already in since 2026-12-23
  (PR #862, `art.kaelorLine` 1), and the card still showed the old question. The before and after pictures went to the owner the same day.

## owner 2026-12-26: the between-the-legs goes on

Asked, after two new films (today's beside the rebuilt one; called in the last strides beside called in the air): "Want me to turn on your
between-the-legs in the Dunk Contest once the second round of dunk tests and the phone speed check pass?" **2026-12-26, owner: "Yes".**

- `anim.wholeDunkOn` goes 0 → 1 once both checks pass: no other dunk worse with it on, and the phone no slower than before.
- What the owner was told changes: it is on for everyone in the Dunk Contest, and down + B in the last few steps calls this dunk instead of the
  kick-up.
- Both checks passed the same day (second seed: no other dunk worse; phone: level).

## owner 2026-12-26: the turn under the rim stays

Shown a 1v1 film, today beside a fix that keeps the dunker facing the backboard: "It looks good with the turn", then "I liked the today side
better". So `hoops.dunkNoTurn` stays 0: after a dunk in the 1v1 and 3v3 the player swings round under the net and lands facing the court. Do
not "fix" it again.

- The finished characters' two-handed hang (`anim.rigExtras`, off) faces the board the whole time. The owner sees it with and without the
  turn before it goes on.

## The two sessions of 2026-12-24 to 26, joined (coordinator, 2026-12-26)

**2026-12-26, owner: "Yes"** to bringing the rest of `claude/bold-mayer-in5glq` into the version after next, piece by piece, with pictures of the
courts first. The sections below are that branch's record, as written there. Where one says "on this branch" it means that one. Chapter 2's words
came first, on their own (`lane/ch2-words`).

## The four-area interview (branch `claude/bold-mayer-in5glq`, 2026-12-25)

- **2026-12-25, owner:** "Let's make the basketball simulation gameplay beat 2k", "Combat beat sparking zero", "Open world beat GTA", "Story beat
  Kingdom hearts", then "Interview me for answers so we can build". The named games are quality bars only: nothing of them (names, characters,
  moves, art, worlds, plot) is copied. The answers below are the owner's picks from that interview.
- **Build order: basketball first**, then the other three areas.
- **3v3 defenders recover (`hoops.aiRecover3v3On`): keep it on** for PRO and ELITE. Measured headless only; the owner has not felt it on a phone.
- **Combat — build all four, in this order:** the chase dash (Showdown and Duel), the strike clash (with a no-mash option), the energy blast and
  beam (Showdown first), a rival who strings moves and can launch the player. The last one may need the rival's tuned power re-balanced: flag
  the numbers.
- **Open world (the city) — build all four:** the mini-map and waypoints, street activities (no XP or coins unless the owner says so), the camera
  kept out of buildings and wall-running on them, people who notice the player (walking pedestrians on desktop and TV only).
- **Story, Chapter 2:** the title is **Play Through It**. The shadow rival is **Greyside**. All four real-life slots (the court, what pulled the
  player away, the mentor, the friend) **stay fictional**.
  - **Still open, the owner's:** the names of the mentor and the friend (the game refuses names the owner did not pick), the names of the Downpour
    and the storm foes, the approval of Chapter 2's words, and the yes to turn `story.ch2` on. Chapter 2 stays off until then.
- **Story, Chapter 1 — build all four, no new words:** the partner's evolution as a moment, cutscene staging on the approved lines, the
  Stillwarden's fight telling his story, and the Chapter 1 choice mattering with bond tiers teaching Give and Go and Alley-Oop (the unlock
  points are new tuning: flag them).

### The remaining story answers (same interview, 2026-12-25)

- **The mentor is The Timekeeper. The friend is Dez.**
- **The storm names are approved as they stand:** the Downpour, Drizzle, Gust, Storm Skitter.
- **The board of people you helped is The Lifted.**
- **Chapter 2's three open lines, the owner's picks:**
  - The court (the owner's own words, typed): "First Dunk, one side is 2 inches lower than regulation, only those who tried to dunk on it
    would know." `assumption:` it is spoken as "My first dunk was on this rim. One side sits two inches lower than regulation. Only the ones
    who tried to dunk on it would know." — the wording waits for the owner's yes on the script page.
  - The Timekeeper: "I've seen this storm before. It doesn't stop. You learn to play in it."
  - Dez: "Me? I've never even made one."
- **Not approved yet:** Chapter 2's words as a whole, and turning `story.ch2` on. The owner asked to see the whole script first. Nothing in
  the chapter's files has been changed; it stays off.

### Chapter 2 approved and turned on (same interview, 2026-12-25; carried out on a worktree branch off `claude/bold-mayer-in5glq`)

- **2026-12-25, owner:** "I approve this story." Written after reading the whole Chapter 2 script, as shown. This closes the two points the
  section above lists as "Not approved yet".
- **The words are placed, exactly as shown.** `lib/adventure/story/chapters/02-stormside.json` is `placeholder: false` and cites
  `owner 2026-12-25 (interview)` (names.ts `OWNER_CARD_2026_12_25`); `ch2-index.json` carries the title, the cast (The Timekeeper, Greyside,
  Dez) and the "to be continued" line. The court line is the spoken wording the script page showed ("My first dunk was on this rim. One side
  sits two inches lower than regulation. Only the ones who tried to dunk on it would know."), so the `assumption:` above is settled.
  `story/data.test.ts` pins every line, objective, choice and the end card word for word.
- **The names are in the owner-name set** (names.ts `CH2_NAMES`): Chapter 2 — Play Through It, Greyside, The Timekeeper, Dez, The Downpour,
  Drizzle, Gust, Storm Skitter, and The Lifted (recorded only: nothing is built for it yet).
- **`story.ch2` 0 → 1 on this branch.** `assumption:` "I approve this story" answered a question that asked for both the approval and the
  switch; it is one knob and reversible (0 puts the story back to Chapter 1 only).
- **Left as approved, flagged:** Dez says "Me? I've never even made one." in beat 17, after making a basket in beat 16. The owner saw the
  script in that order.
- **Not asked about, so still marked:** the rim anchor's name (`[PLACEHOLDER] Rim`), and the three callers' labels
  (`[REAL-LIFE SLOT: …]`, which a player reads as "…": the slots stay fictional and no line was written for them).
- **Fixed with it:** finishing Chapter 1 now goes on to Chapter 2 in the same session (dismissing the end card starts it); before, Chapter 2
  began only after a reload. The end card's button still reads "Keep exploring": its wording when a next chapter follows is the owner's.
- **For the owner to know:** the chapter-pay rule of 2026-12-17 (once per chapter per account: 2,000 XP, 300 season XP, 100 Lab Credits, one
  cosmetic) lists Chapter 2 already, so wherever that pay is switched on, finishing Chapter 2 pays it. Chapter 2's own beats pay nothing.
  Nothing about pay was changed here.
- **Not seen on a screen.** Checked by tests and the headless playthrough only (Chapter 1 then Chapter 2 in one session, start to end).

## Creator stories and the monster maker (interview, 2026-12-25; nothing built yet)

- **2026-12-25, owner:** "On the creator cards- I want people to be able to create their own story mode- like DLC experience tied into/connected
  to the creator cards … I want there to be many story mode experiences too. Also like sparking zeros story mode how they have different
  timelines." and "Let people be able to draw and create monsters too." The named games are quality bars only; every pack is original.
- **Who publishes a story pack:** verified adults. Teens build, but their packs stay private.
- **Before a pack is public:** an automatic word and name filter, then the owner's approval of each pack.
- **Money:** free first; the price slot is built but off. Paid packs wait for the owner to switch payments on.
- **Timelines:** creators may branch the main story too (labelled not canon, through the same review), as well as their own packs.
- **Monster maker — the look:** the drawing becomes a 3D model, made by **an in-house builder that is free and part of our own ecosystem**
  (the owner's words: "3rd choice but have a in house builder that's free do it. Make it part of our ecosystem."). Not an outside paid
  service. `assumption:` drawings do not leave our own systems. How the in-house builder is made is not decided; a new dependency or a model
  run on the owner's machines still needs the owner's yes.
- **Monster maker — what a creator sets:** stats within a point budget; an element and attacks from the moves that exist; a name and a
  description (through the filter and approval); a boss version.
- **Where drawn monsters appear:** the creator's own story packs; a gallery on their Creator Card; as a partner creature; a shared library
  other creators can use, with credit.
- **Teens:** draw and play privately (themselves and invited friends); nothing of theirs is public.

### Four follow-up answers (same interview, 2026-12-25)

- **Chapter 2's callers:** "Homework, a shift, your little brother". Placed as "Homework" (the first caller), "Your little brother needs
  picking up" and "A shift at the store". `assumption:` the wording of the second and third is the one shown to the owner on the question.
- **The end card's button** reads **"Next chapter"** when a next chapter exists; "Keep exploring" stays for the last one.
- **Defenders' feet: on in 1v1 only.** `hoops.defFeet1v1On` 1 turns the stepping clips and the travel route on while a 1v1 runs; the two
  global knobs stay 0, so 3v3 is as before. Measured in 1v1 play (browser rig, 5 seeds): the rival's planted foot 2.08 / 9.52 → 1.14 / 7.91
  cm a frame (p50 / p90). The owner has not seen it; the retreat-run clips were authored blind.
- **Chapter 2's reward** is the **Stormside Headband**. (Chapter 1's wristband was not asked about and keeps its placeholder name.)

## Basketball courts and 5-on-5 (interview, 2026-12-25)

- **2026-12-25, owner:** "Let's make our basketball environments beat 2k, 1v1, 3v3 and 5 on 5 basketball like Rec beat 2k." The named game is a
  quality bar only; nothing of it is copied.
- **Courts — build all four, in this order:** each court lit by its own hour (Night Rooftop at night); each court with its own sound bed;
  the moving net everywhere (phones, 3-Point, Dunk) if it measures inside the phone rows; real-sky reflections and weather moods, only if
  they measure inside the texture budget.
- **The indoor gym: yes, build it** as a sixth court and the home of 5-on-5. Code-built hardwood gym. It ships switched off until the owner
  has looked at it. (This is the owner's call on "the indoor arena" recorded 2026-12-02.)
- **5-on-5: online first.** Ten humans is the goal, not an offline mode with online later.
  - Not the owner's to wait on, so built first: the full court (two rims), the full-court rules, a team-size-neutral game core, ten seats.
  - **Waiting on the owner (irreversible / deploy):** the game server (netd) redeploy with the room cap raised from 6 to 10. Until then
    5-on-5 can only run with fewer humans and AI in the other seats.
- **Who is matched with strangers:** verified adults only. Teens play invited friends, with AI in the other seats (the existing rule).
- **Not decided:** the place's name; game length, fouls and free throws; positions; rewards and ranking; whether to pay for a server that
  runs the game itself (today one player's page runs it, which can be cheated); what phones get if ten bodies do not fit their budget.

## Online, the game server, 5-on-5 rules, and two names (decision card, 2026-12-25)

- **The netd redeploy: prepare it; the owner triggers it.** Agents write and test the server changes and a one-page checklist: the cap of
  10 for 5-on-5, input sent to the host only, per-room socket lists, an explicit connection limit, size and rate limits, signed seats.
  Nothing goes live until the owner runs the deploy.
- **A server that runs the game itself: yes, and straight for basketball** (not battle royale first). It runs on the owner's Google Cloud,
  sized from a load test, with a monthly cost estimate brought to the owner **before anything is switched on**.
- **Dependencies: ask each time.** The standing rule holds, for the game server too.
- **The city: friends only, with a bigger party** than six once the server is redeployed. Strangers are never shown.
- **5-on-5:**
  - **Four 5-minute quarters.**
  - **Fouls with free throws and a bonus:** shooting fouls go to the line; from the fifth team foul in a quarter every foul does; six fouls
    and the player fouls out, replaced by AI.
  - **Positions: your build decides** (height and ratings set it; no picker).
  - **Rewards: XP and a win-loss record only** until the game server exists. No rank, no Lab Credits, no stakes.
  - **The place is called Evolution Rec.** The indoor gym is its home.
- **The monster maker's 3D builder is code-built** from the drawing (outline inflated to a body, painted with the drawing, fitted to an
  existing monster skeleton). No AI model; it runs on the player's device and the drawing does not leave it.
- **Chapter 1's reward is the Stonerise Wristband.**

## Courts on, Nexus and the Hub, and the Hub builder (2026-12-25)

- **"Tune both on."** Each court's own light and own sound ship ON, tuned by measurement (nobody has seen or heard them yet).
- **"Connect Nexus and the Hub."** A Hub agent answers with a "Nexus request"; the Studio's "Paste from Hub" reviews it and applies it as
  one undo step. An agent can never publish. This lifts the "no Nexus/Cell orchestration code in this repo" firewall for this intake,
  inside `/studio` and `lib/nexus-studio` only. See `docs/NEXUS-HUB.md`.
- **"I should be able to chat normal language and get changes like I do with you."** A **builder agent on the owner's Mac Mini**, in the Hub:
  - It works in its own copy of the game, runs the full gate, pushes only its own `hub/...` branch and opens a pull request against
    `lane/finish-release` that **the owner merges**.
  - **Only the owner's own typed messages** can start or steer a build.
  - It may change, without asking first: look and screens; gameplay and feel numbers (flagged from → to); Nexus Studio and content tools
    (never published); online and server code (never a deploy). Everything on the stop-and-ask list still stops and asks.
  - Up to about an hour per job, one at a time. Its own "Builder" chat with a thread per change, plus @mention from any room.
  - It reuses the Mini's existing GitHub sign-in; no key is added anywhere. Cyber reviews it before it is switched on.

## Four open calls answered (decision card, 2026-12-26)

- **The Hub's Nexus skill and Builder go to Cyber as one pull request** (`fel-agent-hub#27`). The Builder uses **the Mac Mini's existing
  Claude sign-in**.
- **The black-screen check learns about dark courts.** A court may declare itself dark on purpose; the check then judges the lit court
  floor. A truly black screen is still caught. Only Orbit declares it.
- **Unfinished public sections are hidden.** On `/team`, `/work-with-us`, `/press` and `/media-kit` a section that still holds an owner
  blank or an EXAMPLE figure is not drawn for the public; an admin still sees every marker. **This supersedes the 2026-10-16 line
  "PLACEHOLDER copy … LEAVE AS IS" for what the public sees**; the data itself is untouched and still the owner's to fill.

## The clothes and the Closet (decision card, 2026-12-26; carried out on a worktree branch off `claude/bold-mayer-in5glq`)

- **The bar: beat the best-looking modern games.** High-fantasy RPG outfits, anime arena-fighter outfits and the top basketball sim's
  apparel are the **quality bar only**. Every outfit is an original FEL design; never reproduce another game's outfit, character, logo or
  name.
- **Outfits are whole outfits, with colour and trim choices**: one finished, tailored set per outfit, not freely mixed pieces. **This
  approves the rollout of the 2026-12-24 note** "Whole outfits swap, instead of mixing any shirt with any shorts."
- **The first style families, all four:** pro athletic; high-fantasy adventurer; anime fighter; streetwear.
- **Where the art comes from: both.** The scripted tailoring pipeline already in the repo (hero-one's pattern-and-drape scripts,
  `scripts/avatar/hero-one/`) and the owner's 3D art agent supplying bases that are finished here.
- **Cloth motion: the question was skipped, so the 2026-11-13 rule stands:** "a sway in the renderer, no rig change". No cloth bones on
  the 22-bone spec. Swinging pieces on their own small chains (as `lib/babylon/creator/parts/swing.ts` does) are inside the rule.
- `assumption:` existing item ids, owned looks and the Lab Credits rule ("Never sold for coins or money") are untouched by any of this;
  an outfit is put on by writing the fields a character already saves.
- What was built, what it measures and what still needs art: `docs/OUTFITS.md`.

## Quality: closed rooms, one Store, Play, and honest grades (decision card, 2026-12-26)

Asked from `docs/QUALITY-PLAN.md` section 9. The owner's standing line for this work: **quality is the priority; the app must look
designed, not vibe-coded.**

- **Rooms that are not open come off the menus.** They stay reachable by direct link, nothing is deleted, and each returns to the
  menus the day it opens. (Plan call 1.)
- **One Store with tabs instead of six shops.** The top bar shows **Lab Credits only, named, and only when the player holds some.**
  Layout only: nothing about what anything costs or how anything is bought changes. (Plan calls 2 and 4.)
- **Play leads with one main button and four choices that follow the player** (most recent / most played), with defaults for a new
  player. "All modes" is cut to at most four phone screens. (Plan call 6.)
  - `assumption:` the new-player defaults are **The Dunk, Ones (1v1), Story, Lanternside**, the audit's recommendation. The owner chose
    "let it follow the player" and did not name the defaults.
- **Grades stay honest from the first run: "An F is an F."** First-run grades are **not** softened. This declines the grade part of
  plan item Q11 (call 5); the rest of the copy sweep stands.
- **Not answered yet** (still the owner's): call 3 (three things called "Arena"), call 7 (one start-button colour), and calls 8 to 13.

## Four more calls answered: 5-on-5 threes and overtime, the alarm on phones, sentences (decision card, 2026-12-26)

- **5-on-5: an open three by a pro-level AI goes in about 40%** (rookie lower, elite a little higher). A first value for the owner to
  feel. Built as 5-on-5's own model on top of the shared shot model, which is not edited: PRO 40% (feel knob `hoops.fiveThreeProPct`);
  `assumption:` ROOKIE 30%, ELITE 45%. Twos, 1v1 and 3v3 are untouched.
- **5-on-5 overtime is 2 minutes 30 seconds.** (It was the assumed value; it is now the owner's.)
- **The black-screen alarm ignores the empty border of its sample**, so it means the same on a phone as on desktop. The threshold, the
  strikes, the rescue and the messages are unchanged.
  Measured when built: the border was counted on desktops too, not only on phones. The old "8" was about 17 of 255 on a phone,
  12.8 on a 1440×900 desktop, 14.2 on a 16:9 one, and 8 only on a square window. So every screen's reading goes up (phone × 2.13,
  1440×900 × 1.6, 16:9 × 1.78) and the alarm is less jumpy on all of them, not on phones alone. A truly black screen reads 0 and is
  still caught everywhere.
  *Merged (2026-12-26):* this was first held back because the card had not said desktop is affected too (readings rise about ×1.6
  at 1440×900). The owner saw the desktop numbers and chose **"Merge as built"**.
- **Public pages hide only the sentence that still has a blank**, not the whole paragraph. A paragraph with no finished sentence is still
  not drawn; wholly unfinished sections (bio, highlights, past partners, packages) stay hidden; an admin still sees everything. This
  refines "Unfinished public sections are hidden" in the section above.


## Decision card answers (2026-12-26)

Each answer below is the owner's own words from the card, carried out as its own commit on a worktree branch off
`claude/bold-mayer-in5glq`.

- **The black-screen alarm fix: "Merge as built".** Asked: the fix also makes the alarm less sensitive on desktop (readings rise about
  ×1.6 at 1440×900), not only on phones; a truly black screen is still caught. The change is in: the alarm reads the frame's own
  pixels, not the empty border of its square sample. Threshold, strikes, rescue and messages are unchanged.
- **Four menu entries kept only by old tests: "Yes, take all four off".** The Books door (Profile row), the Ladder door (Play row), the
  Squads card and the Fuel card (Train) follow the closed-rooms list like every other closed room. Each page still opens by its
  address, nothing is deleted, and each returns to its place the day its room opens (one line in `lib/nav/rooms.ts`). The pin fields
  that kept them are removed.
- **Two sentences that read oddly alone: "Hide until you rewrite".** On `/press`, "The books behind it are below." and on `/team`,
  "The people building Final Evolution Lab." (it repeated the line above it) are not drawn for the public until the owner rewrites
  them. The admin view, the data and the words are unchanged; `/press` shows no "About" heading over nothing. They are held by name
  in `lib/creator/publicSections.ts` (`OWNER_HELD_SENTENCES`); rewriting a sentence, or deleting its line there, releases it.
- **The first four outfits are named by the owner** (no longer placeholders): pro athletic **"Tip-Off Set"**, high-fantasy adventurer
  **"Wayfarer Coat"**, anime fighter **"First Form"**, streetwear **"After Hours"**. The starter kit and hero-one's set keep their
  working names and their `[PLACEHOLDER]` marks.
- **The Store's eight tab names: "Approve as listed".** Coins, Shards, Cards, Card shop, Books, Marketplace, Pro, Wallet. The
  "needs approval" marker in `lib/nav/store.ts` is removed. What a player sees today is unchanged by this: four tabs (Coins, Shards,
  Cards, Wallet), because the Card shop, Books, Marketplace and Pro rooms are closed; a closed shop's tab shows only on its own
  page when reached by link, and each returns the day its room opens.
- **Three places called "Arena": "Practice Duels and Versus".** The **Physics Arena** keeps its name. The room at `/arena` is
  **Practice Duels** and the room at `/multiplayer` is **Versus** wherever a player reads a name: titles, door and link labels, the
  end-of-run card, the wallet's history lines and the refusal lines. Routes, file names, identifiers, analytics keys and stored values
  are unchanged. Left as they were: venue names (Triumph Arena in Lanternside, Glitch Arena, Neuro Arena, Dunk Duel Arena, the fight
  modes' "ARENA" stage picker) and the music room's own in-game lines.
  - `assumption:` the adult, Lab-Credits-entry view of `/arena` (it was titled "TRIUMPH ARENA") also takes the name Practice Duels,
    since the answer names the room, not one view of it. The teen view was "PRACTICE ARENA".
- **Start screens, one start-button colour with the mode's colour on its title: "Yes, switch it on".** `ui.oneStartCard` 0 → 1. Every
  mode's start card is its title in the mode's own colour, one start button in the one cyan, and one "Options" button that holds
  the controls table and every picker. Two faults were found in the pictures and fixed before the switch: on a phone held sideways
  the pickers were still drawn with Options closed, and the Options button stood as a loose third column that pushed the title off
  the left edge; it now sits under START in the left column. The word "Options" is still a new on-screen word the owner has not
  named. Switching the knob back to 0 draws the card as it was.
- **Creature art, the partner line and Chapter 1's two bosses: "Yes, send the brief".** The brief for the owner's 3D art agent is
  `docs/art-briefs/CREATURES-BRIEF.md`: Hearthpup, Skipwing and Mossbud at three stages with Kaelor's frame and its four finishes,
  then Stonebanner and the Stillwarden. Writing it into the repo is the send; nothing was posted anywhere. It takes every name and
  story fact from approved text and lists 13 gaps the owner has not written (the creatures' looks, the Stillwarden's history, who
  Stonebanner is, the attack names).
- **The four storm monsters' designs (2026-12-26): "Yes the monster designs are good."** The Downpour (an old hoop), Drizzle (a lost sneaker), Gust (a
  torn umbrella) and Storm Skitter (a walking street lamp) are built to those designs. The approval is for the designs only: `art.monsterOne` stays 0
  until the owner has seen each one move in the real fight and says yes to switching it on. (Recorded by lane/monster-bar from the coordinator's relay.)

## 2026-12-26: rim landing, courts, a second Dunk Contest place, three lifts, faces and arms

Given on question cards and in chat.

- **Coming off a rim hang: "Turned to the court".** `anim.hangTurn` goes to 1 together with `anim.rigExtras` and `hoops.madeBallClear`.
- **Courts: "Yes to both".** Each basketball court gets its own floor colour, and Night Rooftop gets darker. Pictures to the owner before
  either is switched on.
- **Dunk Contest: "Yes, as a second place".** A dark, packed indoor gym with a bright spotlight on the rim, picked beside the beach. The
  beach stays the one it opens with. The owner sees it before it goes on.
- **Which muscles light up (as a coach), all three changes:** squat, the glutes are a main muscle beside the quads; Romanian deadlift, more
  glutes and no calves; push-up, more triceps beside the chest. In `scripts/library/coachMuscles.ts`, applied to the data files (154 entries).
  `assumption:` split, single-leg and hack squats count as squats; sissy squats, quad rehab, jumps and mobility flows are left alone.
- **"Let's fix the faces and the arms"** (the new players). Same two people, only better. Before and after pictures from the real game to
  the owner; the bodies stay switched off until then.
- **"Yes the monster designs are good."** The Downpour, Drizzle, Gust and Storm Skitter. Designs only: each is shown in a real fight before
  it is switched on.
- The two court answers above are built on `lane/court-look` behind `court.ownFloor` and `court.rooftopNight`; the gym follows on its own
  branch. `assumption:` Venice keeps its blue floor.

## Second decision card answers: the flaky privacy test, "Settings", Practice Duels lines, city doors, the outfits brief (2026-12-26)

Each answer below is the owner's own words from the card, carried out as its own commit on a worktree branch off
`claude/bold-mayer-in5glq`.

- **A privacy test that failed by chance: "Yes, tighten it".** Asked: one test looked for the digits "1980" anywhere in what the
  route handed on, and the current time sometimes contains them (seen: `"now":1798281980348`). It now looks for the forged field
  itself, as a key or as a value at any depth, and skips no key by name. An echoed field still fails it (shown by a temporary change
  to the route, then reverted); a timestamp holding those digits does not. `tests/try-age-bands-fix-1/routes.test.ts`.
- **The start card's fold button: "Settings".** It said "Options", a word the lane had made up. Only the word changed. This closes
  the open point in the section above ("The word 'Options' is still a new on-screen word the owner has not named").
- **"Choose your arena" and the music room's lines: "Yes, rename all".** On the Practice Duels page the heading is "Choose your
  duel", and the music room's own lines say Practice Duels ("A Practice Duels set runs to its end", "PRACTICE DUELS SET · THE HOUSE
  BEAT", "Sending your set to Practice Duels…" and the rest). **This supersedes "the music room's own in-game lines" in the "Left as
  they were" list of the section above.** Venue names and the Physics Arena keep their names; identifiers and routes are unchanged.
- **Doors inside Adventure's city to closed rooms: "Show 'Opens soon'".** The door, stand or screen stays in the world. A button
  whose page is in a closed room is not drawn as a button: its words are drawn as a line, "Books: Opens soon", and nothing there
  navigates. It reads the one list (`lib/nav/rooms.ts`), so reopening a room reopens every door to it. It covers every closed room,
  not only the four named on the card (Books, Ladder, Squads, Kitchens): also the Marketplace, the shop, FEL Pro, Teach, Groups and
  the Live page, including the channel's house promo on billboards and stop panels.
  - `assumption:` the line reads "<the button's words>: Opens soon". The owner gave the phrase, not the layout.
  - For the owner: "Your library" sits under the closed Books room, so a player who owns a book cannot open their library from the
    Pressroom door either. Opening it alone is one line in `lib/nav/rooms.ts`.
- **Outfits at the bar: "Art agent builds, coat stays as placeholder".** The brief for the owner's 3D art agent is
  `docs/art-briefs/OUTFITS-BRIEF.md`: Tip-Off Set, Wayfarer Coat, First Form and After Hours, on both kit bodies. Writing it into
  the repo is the send; nothing was posted anywhere. It turns each thing the scripted coat could not do into a requirement, and
  lists five points not decided yet (the skirt bones' naming, the bulk data's format, the extra colourways, piece names, any fifth
  outfit). The scripted Wayfarer Coat stays in the game as the placeholder.

## Beating the fitness bars (decision card, 2026-12-26)

The owner asked for questions on how to beat three kinds of product: the leading anatomy-and-exercise app, the creator
app-builders and the coach software. These are the answers. The other products are quality bars only: nothing of theirs is
copied (no names, art, layouts, text or look). The measured audit and the build order are in `docs/LIBRARY-VS-BAR.md`.

- **What an exercise demo shows: "Both, switchable".** The player's own avatar by default, with the working muscles lit while it
  moves. One tap peels to a separate muscle-and-skeleton anatomy figure doing the same movement.
- **A free-rotate 3D anatomy explorer: "Yes, and tapping a muscle opens its exercises".**
- **Who writes the training knowledge (cues, common mistakes, theory lessons, research summaries): "I draft with sources, you or a
  coach approve".** Every claim carries its source. Nothing is public until the owner or a coach approves it.
- **Footage: "Coaches can attach their own clips".** Otherwise demos stay fully 3D. FEL does not film or license footage of people.
- **What creators and coaches get: "Their own branded space inside FEL".** They may sell programmes and plans, 1-to-1 coaching,
  courses and challenges, and game content. Payments are still not live; this decides what gets built, not what is charged.
- **What a coach must be able to do with a client:** build and assign programmes; see graded reps and results; message and check
  in; run groups and teams.
- **Money between FEL and coaches: "Coach pays a monthly fee, keeps client income".**
- **What "the most premium service in fitness" means: all three.** A real human coach on top of everything, the best self-guided
  product, and a concierge tier.
- **Who it is for first: "Everyone, tiered".** Free game, paid training, premium coaching.
- **Build first: "Exercise library that beats the anatomy bar".**
- **The coach-software bar** is all the leading ones, not one product.

## Fitness service card (2026-12-26)

The third decision card of the day, asked from `docs/LIBRARY-VS-BAR.md` §5 and `docs/PREMIUM-FITNESS-RESEARCH.md` §6.
Each answer is the owner's own words from the card. It builds on "Beating the fitness bars" above, whose answers stand:
the demo is the player's avatar with the working muscles lit, switchable to an anatomy figure; a 3D explorer where
tapping a muscle opens its exercises; knowledge drafted with sources and approved by the owner or a coach; coaches can
attach their own clips; creators and coaches get a branded space inside FEL; the coach pays a monthly fee and keeps
client income; premium is a human coach, the best self-guided product and a concierge tier, tiered for everyone.

**The exercise library**

- **173 of 942 exercise animations fail a basic motion check; fix them by fault type, with a before/after strip for
  each: "Yes, all fault types".** Legs snapping at the loop join, hands passing through the body, feet dragging.
  Carried out by the library lane.
- **64 visible exercises have demos that fail the check; what players see until they are fixed: "Hide the clearly
  broken demos".** The exercise stays on the shelf; its demo is not shown until it is fixed. Library lane.
- **Nothing held in the hand is drawn today; draw simple original equipment in the hands: "Yes, ball and bar first".**
  Original shapes, made here. Library lane; attaching to hands is RIG-ADJACENT and is flagged per clip.
- **Where the muscle-and-skeleton figure comes from: "Art agent builds an original; placeholder here meanwhile".**
  FEL owns it outright; no share-alike source is used. The brief is `docs/art-briefs/ANATOMY-FIGURE-BRIEF.md`.
  Writing it into the repo is the send; nothing was posted anywhere.
- **4,153 exercises are drafts players cannot see; how they are approved: "In batches by family, clean demos first".**
  The proposed batches are `docs/LIBRARY-DRAFT-BATCHES.md`. **Nothing is approved by that file or by any agent:**
  approval is the owner's or a coach's.
- **Where bookmarks and viewing history are stored: "Device only for under-18s, account for adults".** A requirement
  on slice 4 of `docs/LIBRARY-VS-BAR.md`. Not built yet.
- **"Your library" sits inside the closed Books room, so owners cannot reach their books; open the library alone:
  "Yes, keep owned books reachable".** `/press/library` is open; the `/press` room, the Store's Books tab and every
  other door to the shop stay closed. One line in `lib/nav/rooms.ts`, the way `/shop/shards` is open under `/shop`.

**Coaches and money**

- **The code still took 15% in the coach store and 5% from free-plan coaches; change the fees: "0% on paid plans, 5% on
  free, retire 15%".** What a coach earns from a client pays FEL by the coach's plan and nothing else: 0% on a paid
  coach plan, 5% on the free plan. One table, `lib/fees.ts`. Payments are still not live; this changes the arithmetic
  only. What is not coach income (the creator marketplace's 15%, the card shop, Practice Duels, the ladder) is
  unchanged.
  - Found while doing it, not on the card: the legacy coach block (`/api/stripe/checkout` `COACH_PROGRAM`) took **30%**.
    It is coach income, so it now follows the same plan rule. `assumption:` the owner's "keeps client income" covers it.
  - A consequence: the coach store's referral reward is a share of FEL's fee, so a sale by a coach on a paid plan
    (fee 0) pays no referral reward. The store terms say FEL "may pay" one, so no policy sentence changed.
  - `assumption:` "paid plan" is what `lib/coach-business/plan.ts` already calls Pro: an active FEL Coach or FEL
    Facility subscription, or a coach on the store allow-list (the owner's own store).
- **Premium coaching and concierge at launch, who can buy and who coaches: "Adults only, you as first coach".** Buyers
  are verified adults. The owner is the first coach. Teens follow only when the guardian wording and the withdraw path
  are live. A requirement on steps 3 and 9 of `docs/PREMIUM-FITNESS-RESEARCH.md` §5.4. Not built yet.
- **A lawyer reads the premium pages, the camera and health data handling, and the coach terms before anything premium
  sells: "Yes, before premium sells".** What to hand them is `docs/LEGAL-REVIEW-PACK.md`: facts from the code, and the
  questions for counsel kept apart. It draws no legal conclusion.
- **Most coach and store features are built but switched off, waiting on steps only the owner can do; prepare a single
  guided switch-on session: "Yes, prepare the checklist".** `docs/SWITCH-ON-SESSION.md`, in three sessions: the coach
  loop without money, paid training, premium coaching. Agents change nothing live.

**Order of work**

- **The second track while the library is built: "Finish the in-game screens phase".** Quality plan phase 3.

## Group sessions, in-game screens and service answers not yet built (decision cards, 2026-12-26)

Recorded so they are not lost: the builds paused on a usage limit before these were handed over. Each is the owner's
answer, quoted. Nothing here is built unless another section says so.

**Group sessions** (request: "Make my training sessions in the app group sessions. Mirror what I was doing at the dstrkt.")
- Format: "Stations / circuit". Size: "Small group, 3-8". Attend: "Live online, each on their own phone".
- What made them his (all four): "Competition and leaderboards", "Your coaching voice and cues", "Testing and measurable
  progress", "Community and accountability".
- Shape of a session: "25 min strength and conditioning  25 min skill/ movement/ plyos".
- Stations per block: "5-6 stations, quick rotations". Rotation: "The clock, and I can hold or skip".
- Scoring: "Graded reps only". Plyo and skill stations: "Jump measures where possible, coach-entered otherwise".
- Coach voice: "Live voice, adults only".
- Testing to track session to session: "Vertical / broad jump", "Strength numbers".
- Joining: "Both" (a standing crew he invites has first claim; unfilled spots open for booking).
- Sold as: "Included with premium coaching only".
- Equipment: "Body weight and a band- Best case a PJF band. Best case ever they have a total body board for a 1 on 1."
  `assumption:` these are named products he used; they appear as equipment an athlete can tick, with no brand name or
  artwork used in the app until he says so.
- Recap (all four): "Winners and personal records to the crew", "Attendance and streak for each athlete", "Your notes to
  each athlete", "Shareable card" (adults only; never for teens).
- **Built 2026-12-27, switched off** (`GROUP_SESSIONS_ON = 0`; plan and open calls: `docs/GROUP-SESSIONS-PLAN.md`):
  the session engine, the coach's board and the athlete's screen, over an in-memory transport with simulated
  athletes, on the dev harness only. Not built: the real link between phones, live voice (needs the relay), the
  crew, schedule and booking (need the database), streak, notes and the shareable card. Every coach line is a
  `[PLACEHOLDER]` slot. `assumption:` a jump height or a coach-entered number wins its own station and is not added
  into the clean-rep standings; every timing and every exercise in the default session is a first value.

**In-game screens**
- New pause menu and countdown: "Yes, on for the four". One score layout: "Yes, one layout, switch it on".
- Faint red and purple over bright sand: "Yes, lighten both". Small tap targets: "Yes, all four to 44 px".

**Library and animation**
- "I approve the animations being built." Foot planter: "Fix clips only; bring me the planter evidence".
- Muscle view until the anatomy figure exists: "Clothes fade over the lit area". Colour: "A dedicated warm red, its own token".

**Service**
- Date of birth: "Build everything up to the database step". Founders: "Founders = first 10 of the 25, at $129 locked".
- Training pay: "XP per completed session, daily cap; teens by training day only".
- Reminders: "Build to the edge, I apply at switch-on".
- Live-session button word: "Change the button to 'Turn on video'" (the sentence under it stays).
- Privacy corrections: "Send me the eight as a card, one by one" (owed to the owner; no policy page changes until then).
## Fitness service card 2 (2026-12-26)

The fourth decision card of the day. Each answer is the owner's own words from the card. It builds on "Fitness service
card" above, whose answers stand. Carried out on a worktree branch off `claude/bold-mayer-in5glq`, one commit per item;
nothing was pushed, deployed or switched on, no database command was run, and no policy page was edited.

**Money and age**

- **If Stripe replays a checkout event for an active coach subscription, a sale may be recorded twice; fix it now:
  "Yes, fix it now".** Payments are off and stay off. Fixed in `lib/coach-store/webhook.ts`: a membership's money is
  recorded on its paid invoice and nowhere else, so a checkout event that finds the membership already open records
  nothing. Measured before the fix on one $29.99 payment: two sales, the coach credited $58.80; after: one sale,
  $29.40. The same fault also fired with no replay at all, when the buyer's return page and the webhook both ran, or
  when the invoice event arrived first. `lib/coach-store/membership-replay.test.ts`.
- **The age check uses birth year with "older than 18", so someone in the year they turn 18 is not treated as an
  adult; how it should work: "Ask for full date of birth".** This is the shared Profile and a database change, so it
  is a plan, not a build: `docs/PROPOSAL-DATE-OF-BIRTH.md`. **It needs the owner's sign-off before any Profile or
  schema work.** Until then the year-only rule is unchanged. Built now: one pure age rule (`lib/age/ageOn.ts`) that
  reads a year or a full date and keeps the strict reading for a year alone.
- **The privacy policy says the camera picture "never leaves your browser", but adult live coaching sessions send
  video directly between coach and client; it also states two different rules for under-18 health data: "I draft
  corrections, you approve".** The draft is `docs/DRAFT-privacy-corrections.md`. No policy page was touched; every
  proposal is marked for the owner's approval and a lawyer's read.
- **The referral share on coach sales is a cut of FEL's fee, so it is zero when the coach is on a paid plan; how
  referrals are paid: "Accept zero on paid plans".** No change to the code: a sale by a coach on a paid plan pays no
  referral reward. This closes the consequence noted in the section above.

**Live coaching sessions**

- **What the coach sees of the client: "Skeleton and rep count by default, video if both agree".** The default a
  coach receives is the stick figure and the rep count. Video is sent only after both people say yes during the
  session; either can take it back at any moment and the picture stops at once; an under-18 or an account of unknown
  age can never turn video on; both people can see the state. Live sessions stay switched off.

**Prices and places**

- **The paid training tier above the $9.99 FEL Pro game upgrade: "One training plan at the low end, $15-20 a month".**
  One plan. The exact price inside $15 to $20 is not chosen yet: it stays the owner's step
  (`docs/SWITCH-ON-SESSION.md` 2.1). FEL Pro stays the game upgrade.
- **Premium coaching with the owner as first coach, where in the $149-300 a month range: "Around $199".**
- **How many premium coaching clients the owner personally takes at launch: "Up to 25".**
  - Both are held as data in `lib/coach-store/premiumCoaching.ts`: $199 a month, 25 places, adults only, `sellable`
    false, no Stripe id. Nothing imports it, no page shows it, no checkout sells it. The places rule is pure and
    tested (the 25th client is taken, the 26th is refused; a bad count reads as full). It is not wired to a checkout.
  - `assumption:` "around $199" is held as exactly $199.00 until the owner sets the figure in Stripe.
  - **Open, the owner's call:** Founders Coaching already exists in the store's words and cap at **$129 a month, 10
    spots, price locked for life** (`lib/coach-store/storeOffers.ts`, `foundersCap.ts`). Is premium coaching a second
    offer beside it, or its replacement? Do the 25 places include the 10 Founders spots? Founders was not changed.

**Exercise words**

- **The draft exercises' cues and mistakes are heavily templated and none cites a source; how their words are brought
  up to the bar before approval: "I rewrite per exercise with sources, you or a coach approve batches".** The pipeline
  is `docs/LIBRARY-WORDS-PIPELINE.md`. No words were written yet.
- **The named reviewer for training knowledge alongside the owner: "Just me for now".** The owner alone approves
  training knowledge for now. Where an earlier line says "the owner or a coach", read "the owner" until a coach is
  named.

**Phone and game**

- **Push notifications and an installable phone app, when: "Installable web app with reminders, soon".** The plan is
  `docs/PROPOSAL-INSTALLABLE-APP.md`. Notifications to under-18s stay off, and so do they for an account of unknown
  age. The 2026-10-20 order (web launch first, stores after) is unchanged: this is the web app made installable, not a
  store app.
- **Should workouts and programmes pay out inside the game (XP, looks, season progress) so training upgrades the
  player: "Yes, graded reps earn in-game progress".** Honest grades only; no pay for unverified reps. The plan is
  `docs/PROPOSAL-TRAINING-EARNS.md`. Built now: one pure rule with caps, wired to nothing, paying 0 until the owner
  sets the numbers.

## Fitness service card 3 (2026-12-26)

The owner's answers to the calls "Fitness service card 2" left open, in the owner's own words, and what was done with
each. Carried out on the same worktree branch, one commit per item. Nothing was pushed, deployed or switched on; no
database command was run; `prisma/schema.prisma`, the committed client, `firebase.json` and every policy page are
untouched; no package was added.

- **Date of birth: "Build everything up to the database step".** Built and **off** behind `BIRTH_DATE_ENABLED`: a
  storage seam with a test stand-in and a real implementation that answers "no date" until the column exists
  (`lib/age/accountBirth.ts`); adding a birthday once, month and day only, in the year already on file; a screen and a
  route that are 404s while off; and four doors (saved movement numbers, health data and with it the coach store,
  purchases, live sessions) that ask for the date only after the year has said no. With the switch off they read
  nothing new and answer as before. **Risk MEDIUM: this is the shared Profile's age, and the switch is the owner's.**
  The doors not moved, and the fact that nothing links to the screen yet, are in `docs/PROPOSAL-DATE-OF-BIRTH.md` §8b.
  The owner's steps (apply the SQL, add the schema line, regenerate the committed client on Linux, flip the switch)
  are `docs/SWITCH-ON-SESSION.md` 1.2b. `assumption:` with a full date, a person is 18 once their birthday has arrived
  in the last time zone on Earth: up to a day late, never early.
- **Founders: "Founders = first 10 of the 25, at $129 locked".** `lib/coach-store/premiumCoaching.ts`: the first 10
  clients ever taken get the Founders price, locked; clients 11 to 25 pay $199; 25 is full. Data and a pure rule only,
  not for sale. `assumption:` a Founder who leaves frees a place at $199, not a new Founders place. The older Founders
  cap (`FOUNDERS_CAP_ENABLED`, off) counts places held, so it disagrees; it was not changed. The owner picks one.
- **Training pay: "XP per completed session, daily cap; teens by training day only".** `lib/rewards/trainingEarn.ts`:
  one completed, camera-read session pays once a day; a teen is paid nothing by this rule and stays on the training
  day. Pays 0 and is wired to nothing until the owner sets the numbers (`docs/PROPOSAL-TRAINING-EARNS.md`).
  `assumption:` "completed" means every planned set reached 80% of its planned reps, read by the camera.
- **Group sessions.** Decided on the session cards (station circuits, 3 to 8 athletes each on their own phone, two
  25-minute blocks, graded reps only, the coach's live voice for adults). Another lane builds them. Recorded here: a
  placeholder step in `docs/SWITCH-ON-SESSION.md` 3.7b, and the rule that **a group session never carries an
  athlete's video**, whoever agrees (`docs/COACH-LIVE.md`; video by agreement is for one coach and one client only).
- **A booked call opens the coach's live session.** With live sessions on, `/session/<booking>` leads to the live
  room for that booking (stick figure, rep count, voice; video only by agreement) and keeps "Reschedule" and "Switch
  to video review". With them off it is the older call room, unchanged. Lost in the live room: screen sharing.
- **Live-session button word: "Change the button to 'Turn on video'".** Done. The sentence under it and "Stop video"
  are unchanged.
- **Reminders: "Build to the edge, I apply at switch-on".** Built and **off** behind `REMINDERS_ENABLED`, with no
  package (Node's own crypto, checked against the standard's published example): encrypting and sending a reminder,
  the place a device is kept (a seam; the real one waits for its table), saying yes and taking it back, and the
  service worker's handlers. Never to an under-18 or an unknown age. The words are five fixed lines, drafts for the
  owner. Not built: the opt-in screen, anything that raises a reminder, the scheduled job. The owner's steps (the
  table, two secrets, three values, the words) are `docs/SWITCH-ON-SESSION.md` 3.9.
- **Privacy corrections: "Send me the eight as a card, one by one".** The eight are listed as cards at the top of
  `docs/DRAFT-privacy-corrections.md`, ready to send. No policy page changes until each is answered.

## Library card answers (2026-12-26)

The owner's own words from the card, each in bold. What was carried out the same day is said under it; the rest is recorded so
the next lane builds what was chosen.

- **Failing exercise animations: "Yes, all fault types".** Asked: 173 of 942 exercise loops fail a basic motion check; may they be
  fixed by fault type, with a before and after strip for each? Fixes edit authored clip data and its authoring helpers only. The
  skeleton, the rig, physics, the Profile, the shared animation code and the foot planter are not touched; a class whose root cause
  is in shared code is stopped on and reported. The guard is `scripts/library-clip-quality-tests.ts`; its list
  (`scripts/library-clip-quality-allowlist.ts`) only shrinks. The grouped fix list is in `docs/LIBRARY-VS-BAR.md`.
- **Visible exercises on failing loops: "Hide the clearly broken demos".** Until a loop is fixed, an exercise whose loop is broken
  beyond doubt in pictures shows no demo; its words, cues and muscles stay, and the sheet shows the cue card it already had for
  exercises with no demo (no new word). One list, keyed by loop: `lib/library/demo.ts` `HIDDEN_DEMOS`. It only shrinks.
- **Things held in the hand: "Yes, ball and bar first".** Simple original equipment drawn in the hands, the ball and the bar
  first. Not built in this lane. `docs/LIBRARY-VS-BAR.md` names the failing loops that are unreadable only because the ball or bar
  is missing; they stay on the list until the equipment is drawn.
- **The muscle-and-skeleton figure: "Art agent builds an original; placeholder here meanwhile".** The peel-to-anatomy view and the
  3D explorer wait for an original figure from the owner's art agent. Until then the app uses a placeholder (today: painted zones
  on the athlete, `library.musclesLit`, off by default).
- **The 4,153 draft exercises: "In batches by family, clean demos first".** Drafts are approved a family at a time, and families
  whose demos pass the motion guard go first.
- **Premium coaching and concierge at launch: "Adults only, you as first coach".** Only adults can buy; the owner is the first
  coach.
- **Bookmarks and viewing history: "Device only for under-18s, account for adults".**
- **Coach fees: "0% on paid plans, 5% on free, retire 15%".** A coach on a paid plan keeps all client income; a coach on the free
  plan pays 5%; the coach store's 15% is retired. Asked because the code still took 15% in the coach store and 5% from free-plan
  coaches after "coach pays a monthly fee, keeps client income". Payments are not live; this decides what gets built.
- **"Your library" under the closed Books room: "Yes, keep owned books reachable".** A player who owns a book can open their
  library while the Books room stays closed.
- **A lawyer's read: "Yes, before premium sells".** The premium pages, the camera and health data handling and the coach terms are
  read by a lawyer before anything premium is sold.
- **The switched-off coach and store features: "Yes, prepare the checklist".** One guided switch-on session is prepared for the
  steps only the owner can do (database changes, email, Stripe, a relay for live video, consent wording).
- **The second track of work while the library is built: "Finish the in-game screens phase".**

### Three more answers for the library lane (2026-12-26)

- **How the demo shows working muscles until the anatomy figure exists: "Clothes fade over the lit area".** Garments go
  see-through where muscles are lit, and the stage camera is nudged so the muscle is in view. This is what the
  `library.musclesLit` knob does when on. The knob still ships 0 (off).
- **The foot planter: "Fix clips only; bring me the planter evidence".** No agent changes the planter. Where a loop's fault is the
  planter's rule, the evidence and a proposed change go to the owner (see `docs/LIBRARY-VS-BAR.md`).
- **"I approve the animations being built".** Missing or replacement exercise loops may be authored where a fix is not enough:
  authored clip data only, under the same motion guard, with strips opened.
- **Not answered: a dedicated colour for "working muscle".** The lit colour is still the crimson token (which is also the error
  colour). A separate "work" accent stays a flagged proposal.

## Two shared-code fixes approved, and the working-muscle colour (2026-12-26)

- **The foot planter and a body on the floor: "Yes make both fixes.."** Asked: build the fix behind an off switch, so the planter
  does not plant feet while the body is lying or kneeling down, with before and after on the game modes shown before it is
  switched on. Built as `anim.plantDownOff` (ships 0). The owner switches it on.
- **The body under faded clothes: "Yes make both fixes.."** The body is drawn under a garment only while that garment is fading in
  the exercise demo, on the library stage only, while `library.musclesLit` is on. No other screen changes.
- **The working-muscle colour: "A dedicated warm red, its own token".** Not the error crimson.


## Muscles lit switched on, and the owner's footage (2026-12-26)

- Asked: "switch muscles-lit on in the exercise library? It now reads on legs, back and arms, and is weak on chest and
  abs." Owner: "Yes". `library.musclesLit` 0 → 1. It can go back to 0 in the feel panel.
- Footage for motion: the dunker in the clips he sent is him ("That's correct"); of a clip posted by another account,
  "Use the footage cause it's me" and "I work with Hoopbus, I can use that. I'm one of the earliest members". Rule kept:
  his own motion is usable on his word; a brand's name, logo or vehicle appears in the game only with that brand's
  written yes. Trial result and filming guide: `docs/PROPOSAL-FOOTAGE-TO-MOTION.md`.

## Footage, signature moves, courts and 5-on-5 style (decision cards, 2026-12-26/27)

The owner's answers, quoted. Built only where another section says so.

- Footage pipeline: asked "build the single-view pipeline now… or wait"; owner: "Yes do that".
- Filming: "One phone on a tripod". Who is filmed: "Just me". First session: shooting, handles, finishing and the
  exercise library (all four groups).
- Captured moves: "Yes, a signature move set under my name".
- 5-on-5 AI teammates: "Rec-run realism".
- Courts wanted: "A rec gym", "An outdoor car-park court with a hoop on a vehicle", "A night event court". He also ticked
  "None for now", then said: "I want it, I have consent already, don't want to fish for it right now."
  `assumption:` all three courts are wanted now.
- Hoopbus: he works with them ("I'm one of the earliest members") and says he has their consent. Rule for agents: the
  car-park court may be BUILT with their name and bus behind a switch that ships off, on his word. It is switched on for
  players only once written consent (an email, message or screenshot from them) is on file with the owner; until then
  the visible court is an original vehicle-hoop design. No other brand mark from his clips is reproduced.
- After the usage limit resets (2026-12-28 17:00 UTC): "All three in parallel" (group sessions; footage and animation
  fixes; in-game screens follow-ups), plus the three courts.
## The three courts as built (2026-12-27)

Built from the answers above; nothing here is a new owner decision. Detail in `docs/SPEC-COURT-LOCATIONS.md`, "Three more
courts".

- Names are placeholders for the owner to pick: `[PLACEHOLDER]` "Rec Gym", `[PLACEHOLDER]` "Lot Court",
  `[PLACEHOLDER]` "Night Run". They are plain descriptions on screen until he chooses.
- The car-park court's vehicle is an original design (teal, cream, coral; no name, no logo). The partner slot
  (`LOT_PARTNER_SKIN` in `lib/babylon/nexus/courtSets.ts`) ships EMPTY and its switch (`court.lotPartnerSkin`) ships 0.
  No partner's name is anywhere in the shipped data. To turn it on the owner needs the partner's written consent on file,
  then: fill the slot (a name and three colours; no logo art) and set the switch to 1.
- `assumption:` the three borrow an MC each (Uncle June, Uncle June, Velvet) until the mic lane writes them their own.
- `assumption:` no referee in the gym: the crowd bodies cannot wear stripes without new art.
- Already in the game before this rule and NOT changed here: the Dunk mode's corner ride is a bus that
  `lib/babylon/core/DunkParkour.ts` labels with the partner's name (since 2026-09-18), on every court. Under the rule
  above it needs the same written consent or a rename. Waiting for the owner.

## Footage to motion: build the single-view tool (2026-12-26)

- Asked, after the footage trial: "build the single-view pipeline now, so simpler moves can come from footage you film to
  the guide… I'd start with single view". Owner: **"Yes do that"**.
- What it is: an owner-side tool, not a player feature. A video the owner films to the capture guide becomes a clip in the
  rig's own format. Code in `lib/footage/` and `scripts/footage/`; how to use it in `docs/PROPOSAL-FOOTAGE-TO-MOTION.md`.
- Kept from the trial: only the owner's own movement or a consenting adult's, never a minor, never someone else's video.
  The tool will not export without a consent note. An exported clip lands switched off until the owner picks it.
- Not decided: the two-camera version, and any heavier model or outside service. Nothing was added for this build.

## The new court colours and the darker Night Rooftop: on (2026-12-27)

- Asked, with the before and after sheets for phone and computer: may the new court colours and the darker Night Rooftop go into the next
  version, once the ring on Blossom Park is easier to see? Owner: **"I like them. Turn it on"**.
- Done: `court.ownFloor` 0 -> 1 and `court.rooftopNight` 0 -> 1. Blossom Park (rose and plum), Orbit (violet), the Canopy Court (green and
  brown) and the Night Rooftop (charcoal, maroon, yellow lines, a real night under its lamps); Venice keeps its blue. The ring on Blossom Park
  got a dark edge first. The Dunk Contest's gym stays off until the owner has seen it.

## 2026-12-27: the PRQ becomes a real rating of the body

Owner, in chat: "Our PRQ needs to be comparable to the 2K rating system but with this actually giving us real data about our body." (The
owner's own words, kept here as a record only. No other game is named on screen, in code or in copy.) Then on question cards:

- **Compared with: "Your age and sex".** The real result (inches, seconds, pounds) always stands beside the rating. Sex is optional.
- **In the game: "Casual games only".** A better real sprint or jump gives a small edge in casual play. Ranked, staked, arena, challenge,
  online and party games stay even for everyone, as today.
- **The overall: "Body only, skills beside it".** Jump, speed, agility, strength, endurance and movement make the overall. Real shooting
  and handles get their own Hoops rating next to it.

Built behind `prq.realOn` (0) to `docs/PRQ-REAL-PLAN.md`; the owner sees it on a phone before it goes on. Waiting for the owner when they come
up: the words that ask for sex and any new line in the privacy policy, and any new database table.

Later the same day, in chat, approving the plan: "That works, research our own material as well." And of the two books the owner uploaded: "These are
old versions that have been revised, can still be used as material." So the plan sets our own tests beside the published ones, every number from a book is marked
"earlier version" for the owner to check, and no book text is in the repo.

## owner 2026-12-28 (chat): travel, a world that answers to magic, cities and homes (lanes `travel`, `world-change`, `homes-cities`)

Recorded once here for all three lanes. The owner, in their own words; the bracketed words stand for titles they named as benchmarks for
feel and scope. Those titles never go into code, game text, commits or docs, and nothing of theirs is copied:

- "We should be able to access all the modes of travel from the open world too like [the open-world anime action RPG]: planes, skateboard,
  running, flying, flight with partner, magical attacks that change the environment."
- "Let's get the cities and homes built too. Like [a cozy town game] x [a block-building game] x [a modern open-city game] for
  customizability and templates for interactable buildings."

Who carries out what: `travel` = moving across the open world and switching between ways of moving; `world-change` = how the world answers
to magic and strikes; `homes-cities` = plots, homes, buildings, furniture, the build tool and the buildings you can enter
(`docs/HOMES-CITIES-PLAN.md`). Still in force: big open zones joined by a hub with a load between; your party only walks your city; no food
buffs; teens build but private, verified adults publish; "Opens soon" on doors to closed rooms; prices, new database tables, dependencies
and policy text wait for the owner. Nothing is built or switched on by this entry.

### 2026-12-27, the words about sex and body weight

Asked to approve three lines, the owner said **"Yes"** to all three, word for word:

- "Compare me with: women / men / both. Stays on this phone. You can change or clear it any time."
- "Body weight, only to show a lift against it. Stays on this phone."
- For the privacy page: "If you choose a comparison group or type a body weight for your body ratings, it is kept on your device and is not sent to us."

How it is built (`lane/prq-screen`): both questions are optional, adults only, and the middle of men and women is used until answered. The privacy line shows only once
`prq.realOn` ships as 1, so the page and the feature go live together; the policy version moves in that same change, not before. Flagged: on a computer the words still say "this phone".
## In-game screens card (2026-12-26)

The four answers, and what was built from each (lane: quality plan phase 3, `docs/QUALITY-PLAN.md` §7.3).

- New pause menu and countdown for the four basketball modes: **"Yes, on for the four"**. `ui.inGameKit` 0 → 1 for Ones,
  Threes, Downtown and Flight Night (`lib/ui/inGameKit.ts`). 0 still draws the old screens exactly. Before the flip
  Restart and Quit were tapped in real play: Restart rebuilds the game with one canvas, one live graphics context and one
  audio context (none left over); Quit goes to `/play`. The card named a side effect, the "USB controller?" line hiding
  while paused in Flight Night and Downtown: that line is now drawn INSIDE the pause sheet (same words), so nothing is
  hidden. The phone-link QR panel is still folded while paused; it is on the start card.
- The score laid out three ways: **"Yes, one layout, switch it on"**. One two-sided score cell (`HudScore`): yours, a
  faint dash, theirs, 18 px, at the bar's left end; the clock or target at the right end. Ships on, no switch. The visible
  change is Flight Night ("0 vs 0" with a small "vs" became "0 – 0"). Downtown keeps its large centred score, as the card's
  recommendation said: it is a solo score.
- Faint red and purple over bright sand: **"Yes, lighten both"**. Text only: the last-seconds red #FF3366 → #FF93AE and
  the purple power tone #A855F7 → #CEA0FB (tokens `crimsonRead`, `violetRead`). Fills, glows and meters keep the old
  colours. Both now read 4.6:1 over bright sand (were 2.7 and 2.4). A look change: the red text reads pinker.
- Small tap targets: **"Yes, all four to 44 px"**. The tap area grew, the drawn size did not ("Play with your body",
  Downtown's shot picker). Correction to the finding: the capture dots and the body-play corner button already had an
  invisible 45 to 46 px tap area; the first measurement read the drawn box only. All four are now held by a test.
- Added 2026-12-28 (coordinator, from the courts lane; a look change, flagged for you): the Rec Gym floor is brighter than Venice
  sand, and HUD text on the glass plate fell under 4.5:1 over it. The plate went from 66 % to 78 % opaque (the least at which
  every text colour passes there). Every HUD plate in every mode is slightly darker; the court still shows through.

## Merging, shipping and the privacy cards (2026-12-27)

- Owner: "Continue till usage limits hit. Have other agents assists in parallel lanes… look at the other lanes too, I
  want those done. Everything live and deployed when it's done, merged properly." Asked whether the coordinator session
  merges green, finished pull requests into `lane/finish-release` itself or leaves the button to him: "Yes merge please".
  `assumption:` that yes also covers the coach-fee and double-count changes shipping with the branch (payments stay off).
  Still his: dispatching the deploy (asked, not yet answered), deploy config, schema, payments going live, policy pages.
- Privacy corrections, cards 1, 2, 4, 5: "Approve". Cards 6, 7, 8: "Approve both". Card 3 (the live-session paragraph):
  "Change it" — his wording not yet given. Approved wording is for the lawyer's pack; `lib/policies.ts` is unchanged
  until he applies it (`docs/DRAFT-privacy-corrections.md`).

## Seeing the athlete, the ride's name, and the deploy (decision card, 2026-12-28)

- Live sessions. Owner, on privacy card 3: "I'd rather I actually see the athlete too". Asked how the athlete's camera
  comes on (adults only; under-18 never): "Athlete is asked at the start of each session". This refines the earlier
  "skeleton and rep count by default, video if both agree": the coach's ask is made at the start; the athlete chooses
  and can stop at any time.
- Group sessions: "Yes, I see each athlete's video on my board". This REPLACES "group sessions never carry athlete
  video". Video goes to the coach only; athletes never see each other's video; a tile falls back to the stick figure
  when an athlete says no. Needs the relay from the switch-on checklist.
- The ride in Dunk mode that carries the partner's name: "Leave it, I have their consent". It stays, on his word.
  The Lot Court's partner skin still ships off with an empty slot until he fills it.
- Deploy: "You dispatch it when main is green". The coordinator session may dispatch the manual deploy workflow once
  `main` is updated and its checks are green. Still his alone: deploy config, schema, payments going live, policy pages.
- Privacy card 3 wording is redrafted for his approval in `docs/DRAFT-privacy-corrections.md`.

## Video ask, card 3 and moment text (decision card, 2026-12-28, second)

- "Ask to see your client on camera" on the coach's start screen: "Start ticked". The client still chooses.
- Privacy card 3, approved wording: "In a live session your coach sees a stick figure of your movement and your rep
  count, and you can talk. At the start your coach may ask to see you on camera: you choose, and you can stop at any
  time. In a group session only the coach can see your video. Nothing is recorded." Approved as the draft; the policy
  page itself still changes only when the owner publishes it.
- The athlete's ask words: approved. "Your coach would like to see you on camera." / "You choose. You can stop at any
  time. Nothing is recorded." / "Turn on video" / "Not now"; groups add "Only your coach sees it. The other athletes
  do not." These are no longer drafts.
- Moment text (Q17): "One rule: cyan call, green success, yellow points", always on a plate. A look change in about
  ten modes; to be built and flagged per mode.
  Built 2026-12-28 (`components/games/tv-hud/moment.ts`; `docs/QUALITY-PLAN.md` 7.3 slice 10). Words, timing, size and
  place unchanged. What changed, old to new:
  - Ones, Threes, the dunk duel, the duel, the three fighters: cyan with no plate, now on the plate.
  - Ones, Threes, Downtown, Flight Night, the carnival, the sprint: all cyan (Downtown's MISS white), now cyan for a
    call, yellow for a line with "+N", green for a success word.
  - Football, Free Run, the kart, the planes: all yellow, now cyan for a call (WRONG WAY), yellow only with "+N",
    TOUCHDOWN! green.
  - The karate run, the three boards, the timing games: all green, now cyan for a call (WAVE 2, STRIKE!), green only
    for a success (WAVE 2 CLEAR, GOAL!), yellow with "+N". The keeper's dive prompt green to cyan.
  - Spot the Scene and Brain Brawl: white, now by the rule.
  - Big Air's trick line: cyan with no plate (found in the picture), now on the kit's plate and by the rule.
  - `assumption:` which words mean success: PERFECT, GREEN!, GOAL!, TOUCHDOWN, CORRECT, CLEAR, CLEARED, CLEAN, NEW
    BEST, NEW RECORD. SAVED!, STRIKE!, HIT! and RIGHT are calls (SAVED! is your own kick saved in the shoot-out). A
    minus or a time penalty is a call. On the boards "SAVED IT!" and "GATE (tick) 3 IN A ROW" are calls too (no
    success word, no points), so they went from green to cyan. A line about the other side (THEY, THEIR, RIVAL) is always a call. His to change:
    the list is one line in that file.
  - Not under the rule, by name: the fighters' full-screen ROUND / FIGHT / K.O. text, Brain Brawl's line in the
    category's colour while the wheel spins, Flight Night's night-card headline, the Studio's scripted banner.
  - Seen: 27 scenes in the real game at 390 x 844, the line placed on the mode's own HUD with the frame held (not
    earned in play). Not seen: Free Run, which does not start on the rig (a fixture picture only); a real phone.
## The coach sees the athlete: video in live and group sessions (2026-12-27 and 2026-12-28)

Relayed by the coordinator session; the quotes are the owner's words as the coordinator recorded them.

- **2026-12-27, about live sessions: "I'd rather I actually see the athlete too".** He is the coach. He wants the
  athlete's camera picture in a live session, not only the stick figure. This was also his card 3 answer ("Change it"
  plus this sentence).
- **2026-12-28, asked how the athlete's camera should come on (adults only; under 18 never): "Athlete is asked at the
  start of each session".** Built: the coach's own start screen has "Ask to see your client on camera" (on to start
  with, chosen each session, never saved); the client is asked once on their phone, "Turn on video" or "Not now".
  Video is still sent only while both yeses stand, no camera track exists before the client's own tap, either stops it
  at once, and an under-18 or an account of unknown age is never asked and can never send video. Behind the existing
  live-session switch (`NEXT_PUBLIC_COACH_LIVE_ENABLED`, off). `docs/COACH-LIVE.md` "Coach sees the athlete".
- **2026-12-28, asked whether that applies to group sessions too: "Yes, I see each athlete's video on my board".**
  This REPLACES the rule of 2026-12-26 that a group session never carries an athlete's video. Built behind
  `train.groupSessions` (0): each adult athlete is asked at the start (the same action); the picture goes to the coach
  only and no athlete receives another athlete's; a tile shows the picture while that athlete agrees and the stick
  figure otherwise; the athlete can stop at any time; under 18 or unknown age, never. It needs the relay (TURN) to
  work on every network. `docs/GROUP-SESSIONS-PLAN.md` sections 11 and 13.
- **The vehicle ride's name already in Dunk mode: "Leave it, I have their consent".** Nothing was changed.
- **Deploying:** asked who dispatches the deploy: "You dispatch it when main is green" (to the coordinator).
- `assumption:` "Ask to see your client on camera" starts ON for an adult client, because he said he would rather see
  the athlete; a coach can turn it off before starting. His call.
- Still his: every new on-screen word (drafts), the privacy sentence (`docs/DRAFT-privacy-corrections.md` card 3, a
  draft; no policy page was edited), the relay and its cost, and whether a guardian's consent could ever cover video
  for a teen (today: never).

## Switch-ons, owner 2026-12-28 (chat, about 20:45Z)

The owner wrote "I approve all 3" and, asked what that covers, picked "Everything":

- **The three new courts** stay on under the names they have: Rec Gym, Lot Court, Night Run (no longer placeholders).
- **The body rating replaces the old PRQ number** in the next version (`prq.realOn`, `lib/prq-real/shipped.ts`, the approved
  privacy line, and every place that showed the old number).
- **The new 360** goes on once its last checks pass (`anim.wholeScoopOn`). Right + B in the last strides calls it on the floor;
  the kick-up moves to another button. The other 360s (`anim.spinBodyOn`) were not shown yet and are not covered.
- **From the films, each once its named fix is done:** the new magic look (`fx.magicOne`, `fx.hitsOne`; the water wave first);
  skating, flying and the plane in the city (`travel.flow`, `travel.plane`); world-changing magic on the Coast (`world.change`,
  `world.breaks`); the new strikes and rolls (`combat.strikeFormsV1`, `combat.dodgeFormsV1` and the stick strikes; the camera
  behind a big enemy first).

## Locked, and one open question: the Dunk Contest, 2026-12-29

- **"The Venice dunk and dunk contest files stay locked, so leave today's dunk as it is."** The new rigging and the sculpted bodies are kept out of
  the contest and the Dunk Duel, whatever their switches say (`LOCKED_DUNK_MODES`; `tests/feet-floor/dunk-locked.test.ts` compares every joint).
  `assumption:` the Dunk Duel is locked with it; the coordinator agreed.
- **Open, his to answer with the switch-on of `art.heroOne`:** the finished bodies' shoes stand 3 to 12 cm in the court in the contest. The fix
  (`art.heroFloor`) is on in every other mode and stays off there, because it moves the body and so today's dunk.
## 2026-12-28: one world without seams

Owner, passed on by the coordinator the same day: "Make sure the world and its places are integrated seamlessly". lane/travel leads. The survey and the plan are in
`docs/WORLD-SEAMS.md`; built behind `world.seams` (0) until the owner has seen the film.

## Switch-ons, owner 2026-12-29 (chat, about 00:27Z)

Shown ten items, each with its condition, the owner wrote "Yes to all":

1. **The new clothes** (`art.clothTailored`), once the specks of skin at the sleeves and neck on a phone are gone.
2. **The Low-Tops' own shoe** (`art.finishedShoes`): it shows on the new players only, so it arrives with them.
3. **The new lock-on and enemy crowds:** `combat.lockAim`, `lockCam`, `swarm`, `swarmRoles`, `edgeWarn`, `hordeTurns`, `koBurst`.
   Replaced later the same day for `swarm`, `swarmRoles` and `hordeTurns`: built, off (see "Karate Endless" below).
   Not `combat.lockFeet` (waits for its clips).
4. **The 720 and the 360 windmill** (`anim.spinBodyOn`), once the planted shoe no longer slides. The one-foot 360 shares the
   switch: its film goes to the owner before the switch goes on.
5. **Homes, the street and flying with your partner** (`homes.on`, `homes.build`, `homes.city`, `homes.nexus`, `travel.whistle`),
   once the bed and the chair are fixed.
6. **The new flying positions** (`travel.poses`).
7. **Weights in the hands in the workout demos** (`library.heldGear`).
8. **The new players' faces and arms are right**, so the 24 opponents are built from them. This is not the switch-on of the new
   bodies: that is still asked, with the finished sheet.
9. **The body rating counts in casual games** (`prq.casualOn`), after it has been tried on a phone.
10. **"Stays on this phone" becomes "Stays on this device"**, those words.

Withdrawn from the list before the answer: the new ordinary dunk (`hoops.slamOver`, `hoops.slamReach`, `hoops.madeBallClear`).
A dunk that ends in a hang on the rim lifted the player far above it; it is asked again with a film of the hang and of a reverse.
## Moves in the open areas, and the spell trainer (owner 2026-12-29, on question cards from lane/open-fire)

- **Your strikes, guard and spells in the city, Venice and on the coast** (`world.showMoves`): **"On everywhere"**, computers and phones. Practice gear only: no person can be hit, nothing is earned.
- **The spell trainer's look:** **"Keep this look, no name"**. A name and lines can come later.
- **When the trainer goes on** (`story.trainer`): **"After the phone fix"**, then on every device at once. The card said the hub plaza draws 39 meshes on a phone against a limit of 34. That limit was the
  training yard's; the story's own is 52, and the plaza is inside it (72 draws of 86, 44 meshes of 52, 36 MB of 48, worst of twelve directions, sideways). So nothing had to be fixed and it is on.
- **Kicks:** **"Yes, stick back + light"**. The switch is lane/fight-moves' `combat.stickStrikesV1`; open-fire's own copy goes at the join.

**Later the same day (magic-fx lane):** asked whether the new hit effects go on in the fight modes too (Karate VS, Showdown, the Duel, Mixed Combat), the owner wrote "All of them." `fx.fightOne` ships 1.
Shown the film of Karate Endless with the same effects, the owner answered "Leave it off". Karate Endless is a **locked mode**: its files are not changed, and the new effects
are for the other fighting modes only, behind their switches (`fx.fightOne`). It has no switch for them.


## In-game screens: three answers, decision card 2026-12-29

Relayed by the coordinator session; each question is as it was put to him and each quote is the owner's answer as the
coordinator recorded it.

1. **Moment text.** Asked: "Moment text: "SAVED!", "STRIKE!", "HIT!", "CRUSHED!" and the boards' "SAVED IT!" came out
   cyan (a call) under the new rule. Several were green before. What should they be?"
   Answer: **"Green: they're successes"** (the recommended option).
2. **End-screen buttons (Q18).** Asked: "End-screen buttons (mock-up sent). Which layout?"
   Answer: **"One main action, two others, rest under "More""** (the recommended option; option A on the mock-up card).
3. **The last five score bars.** Asked: "The last five score bars (Big Air, sprint, Brain Brawl, the timing games,
   duel; mock-up sent)."
   Answer: **"Same arrangement as the other 13 modes"** (the recommended option; option A on the mock-up card).

On the same card, about the deploy (not part of this build): asked "Deploy: the only past run failed at the Firebase
service-account secret. I'll run a dry run first. If it stops at the secret again:", he answered **"I already added
it"**.

What was built from each answer is written under this heading by the commit that built it.
- **1, built 2026-12-29** (`components/games/tv-hud/moment.ts`). SAVED!, SAVED IT!, STRIKE!, HIT! and CRUSHED! are on
  the success list, each only with its "!". Words, timing, size and place unchanged. Old to new, by mode:
  - The boards (skate): "SAVED IT!" cyan to green.
  - The shoot-out, you in goal: "SAVED!" cyan to green ("SAVED! — read it perfectly" was already green by PERFECT).
  - The duel: "GUARD IMPACT! FREE HIT!" cyan to green (your guard impact: it is the branch that pays your Focus).
  - The carnival: no change. Its "SAVED!" is the keeper saving YOUR shot (Hot Shot) and its "HIT!" is the rival's
    punch landing on YOU, so both stay cyan. The host names itself and the two lines are listed in
    `MOMENT_THEIRS_IN`.
  - The breakaway (soccer): "PARRIED CLEAR — SAVED" green to cyan. It is the keeper parrying YOUR strike; it had read
    as a success by the word CLEAR since 2026-12-28. Found while checking each SAVED line; listed the same way.
  - "STRIKE!" and "CRUSHED!" are on the list as he answered, and no mode that runs says either: both are only in
    `lib/babylon/modes/modeConfigs.ts` (DERBY_CONFIG), read by `TimingSportMode.ts`, which the registry does not
    load. There "STRIKE!" is the batter's miss. If that mode is ever mounted, "STRIKE!" there needs a row in
    `MOMENT_THEIRS_IN`. The live plate says "STRIKE — LOOKING" and "STRIKE THREE — YOU'RE OUT": no "!", still cyan.
  - "SAVED" with no "!" (your own kick saved in the shoot-out), "DIRECT HIT — name", "HIT BY A …", "YOU HIT THE
    ROPES!" and every THEY / THEIR / RIVAL line: calls, as before.
  - Read from the code, not seen in play: the duel's "GUARD IMPACT! FREE HIT!" is the player's (the branch that is not
    `mine` adds to the player's Focus and to `guardImpacts`). `assumption:` the carnival's two lines are the rival's
    (read from the code, not seen in play).
- **2, built 2026-12-29** behind `ui.endActionsMore` (ships 1; 0 is the tray exactly as it was, checked against the old
  file's markup in seven runs). One `EndScreen` serves every mode, so the mapping is one list:
  - **Main action:** Play again. On a Game Night stop it is "Next: <stop>" or "See Game Night results", in gold, as before.
  - **Two others:** All modes, Home (a story run: All modes, Archive map). Today's first three in order, with one
    exception the card named: the way back to Venice, the city or the coast was first in the second row and is now
    under More. B and Escape still go straight to it.
  - **More:** Challenge a friend, Share proof, a lane's own buttons (`extraActions`), the way back, Close. It is the
    kit's sheet. A run with nothing to put there (a refused Arena score, no way back) has no More button.
  - Look, old to new: the pills (37 px tall on a phone, 13.5 px words) are the kit's buttons (48 px, 16 px words; the
    main one 20 px); rounded-rectangle, not pill; the purple and cyan share buttons are the kit's plain grey under More;
    the three small icons are gone on a phone. Tray height on the rig: upright 300 px → 227 px (35.6 % → 26.9 % of the
    screen); sideways 125 px → 79 px (32.1 % → 20.3 %; with a way back it was 170 px, 43.5 %); 1440 x 900 unchanged
    (178 → 176 px). Sideways the tray is one row, so the "Next" teaser's reason line is cut to one line with "…".
  - Pad and keyboard, driven on the rig at all three sizes: the focus walks Play again, Next, All modes, Home, More; A or
    Enter on More opens it with the focus on its first button; up and down walk it and stop at Close; B or Escape closes
    it and the focus is back on More; a tap on the dark around it closes it too.
  - Not seen: a real phone, a real pad (the probe presses a stand-in), an end card earned in play (the fixture's).
- **3, built 2026-12-29** behind `ui.scoreBarsOne` (ships 1; 0 is each bar as it was). Words and numbers unchanged; no
  gameplay number touched. Old to new, by mode:
  - **Big Air:** a column at the top-left (score with no plate, ATTEMPT line, chips, trick, note, judges) and the score
    sheet at the top-right → a bar: the score on a plate at the left end, "ATTEMPT n · phase" on a plate at the right end.
    Under it, in their old order, NEXT / COMBO / BEST (now on the HUD's dark plate; they were tinted, with no plate), the
    trick's name, the note, the judges' best. The score sheet, spin dial and speed bar are under the bar at the right; on
    an upright phone they drop below the left block (the sheet was beside the score).
  - **The sprint:** one plate at the top-left holding the clock, "distance · phase" and the small print → a bar: the
    clock (this mode's score) at the left end, PACER and SUB-13 between, "distance · phase" at the right end, in 14 px
    (was 12 px). The small print (speed, top, rival), the split, the false starts and the controls hint are one row under
    the bar. The hint no longer sits on the clock's plate (it overlapped it on a phone).
  - **Brain Brawl:** same cells, same order; the row's gutter on a phone 8 px → 16 px (the frame's). Sideways: no change.
  - **The timing games** (penalty, breakaway, volleyball, the rhythm and swing games): round, clock, FLOW, block, score,
    combo, beat → score, combo, beat at the left end; FLOW and block between; round and clock at the right end. Same
    cells, same px spacing.
  - **The Duel:** as shipped the Duel draws the shared fight bars (`combat.supersDuel` is 1), which the card left out, so
    **what players see in the Duel did not change**. The hand-written row the mock-up showed only draws with
    `combat.supersDuel` 0 and `combat.bars2` 0; that row is what moved: two columns of plates with the round between →
    rounds won "1 – 0" at the left end, the five plates in one row between, ROUND n with its clock at the right end on a
    plate. On an upright phone the five plates wrap to four rows (the bar is 135 px tall; it was about 90).
  - Seen in the pictures and not changed: in the fullest breakaway moment (FLOW with its KINETIC label, or a combo) the
    timing row is wider than a 390 px phone, before and after; before, the score ran off the right edge, now the round
    and the clock do. The plain kick row (round, clock, FLOW, points) fits both ways. On an upright phone Beach Rally's
    top row is hidden behind the black band above its picture, before and after.
  - Pictures (the readouts placed on each mode's own HUD on the rig, not earned in play):
    `/tmp/claude-0/s/283993186575/scratchpad/quality-p3/sheets/answers-bars-phone-1.jpg` to `-3.jpg`, `answers-bars-side-1.jpg` to `-3.jpg`.

## Three answers, owner 2026-12-29 (chat, about 03:45Z)

1. **The dunk contest stays as it is.** "No tomahawk swap in the Dunk Contest. The Venice dunk and dunk contest files stay locked, so leave today's dunk as it is."
   No lane changes `DunkMode.ts`, `WholeDunk.ts`, `DunkAssist.ts` or their tests, and no shared change may alter how the contest's dunk moves, until the owner reopens it.
   Held by this: the tomahawk, the 360 between the legs, the iron guard and the gym.
   Asked back about item 4 of the "Switch-ons" above, the owner answered: "Yes, keep the 720, the 360 windmill and the one-foot 360 out of the Dunk Contest. The Dunk
   Contest stays locked. The 360 already on main stays as it is." So `lane/motion-dunks-one` (PR #957) is not merged, `anim.spinBodyOn` stays 0, and
   `anim.wholeScoopOn` stays 1.
2. **Coach alerts:** yes, the new coach alerts and the "What to do next" card are ON in the next version (`prq.coachSignals` 1), since it removes the old alerts.
3. **Deploys:** "No automatic live deploys. Each live deploy still needs the owner's own go." And: "local and PR work only": agents work on branches and pull requests.

Also answered on 2026-12-29 in the lanes' own sessions, as those lanes recorded it: the new strikes and dodges go on in the horde, versus, mixed, Showdown and Duel
(`combat.modeStrikesV1`, `combat.modeDodgesV1`; replaced later the same day: built, off, see "Karate Endless" below), and the new hit effects in the four fight modes (`fx.fightOne`).

Newer answers on 2026-12-29 from the lanes' own sessions, as those lanes recorded them. Where they differ from the "Switch-ons" above, these count:

- **Homes, the street, the walk-in doors, flying with your partner and the new flying positions** (`homes.*`, `travel.whistle`, `travel.poses`) are built and stay **off** until the
  owner decides them in one review. No home is kept on an account.
- **Karate Endless, and the new strikes, dodges and enemy turn-taking.** Owner, in chat, 2026-12-29: **"Leave Karate Endless exactly as it is; don't touch it. Put the new strikes, dodges and enemy turn-taking only in other
  modes, switched off by default. Keep going on the remaining phases; no deploy."** This is newer than the yes to switching these on (item 3 of "Switch-ons" above, and the lanes' own sessions) and replaces it for these
  items: `combat.modeStrikesV1`, `combat.modeDodgesV1`, `combat.swarm` and `combat.swarmRoles` are built and ship **0**. None of them reaches Karate Endless even at 1. `combat.hordeTurns`, which is only for Karate Endless, stays 0.
  Its files are not changed, and nothing new that lives in shared code reaches it: not the new hit effects, not the new clothes, not the repaired outline at the eyes (one list: `LOCKED_MODES` in
  `lib/babylon/scene/lookPolicy.ts`). Not named, so they stay on as answered before: the lock-on, its view and the edge arrow (`combat.lockAim`, `lockCam`,
  `edgeWarn`), `fx.fightOne`, `combat.koBurst`, and the Adventure's strikes and dodges already in the game.

## Karate Endless fix, and the release waits until Friday (owner 2026-12-29, chat, 6:42 AM PT)

**"the small Karate Endless fix is approved to ship; the magic-and-effects chat is packaging it as its own commit, so don't change Karate here. Don't move main to a049c921b; the release line waits until Friday. Keep going on your remaining work on your branch."**

- The small Karate Endless fix is `docs/handoff/karate-endless-lock-for-main.patch`. It ships as `lane/magic-fx`'s own commit. No other branch carries it: in `lane/join-17` Karate Endless is as on `main` (`17afe2b79`).
- `main` is not moved to `a049c921b` (`lane/finish-release` with the version before this one). The release line waits until Friday, 1 January 2027. Until then `lane/join-17` stays a branch: no pull request into
  `lane/finish-release`, nothing to `main`.
- **Karate Endless is a locked mode:** its files are not changed, and the new hit effects are for the other fighting modes only. `assumption:` the new strikes, dodges and enemy turn-taking (`combat.hordeTurns`), which the owner
  had said yes to there earlier the same day, stay off in it too until the owner says otherwise.
- **A landing strip on the Coast for the plane: yes**, behind a switch that ships off (`travel.coastStrip`). Where it lies was left to the lane.

## The new dunks go on in 1v1 and 3v3 (owner 2026-12-29, chat, about 07:45Z)

Asked "Do you want me to turn on the new dunks in 1v1 and 3v3?", with the sheets of the hang, the reverse and the 3v3 opponent and three caveats beside them, the owner answered: **"Yes"** (as the coordinator passed it on).

- `hoops.slamReach`, `hoops.slamOver` and `hoops.madeBallClear` ship **1**: the hand is over the ring when it lets go, the ball goes straight through, and it falls clear of him.
- Only 1v1 and 3v3. The Dunk Contest and the Dunk Duel do not read them (their dunk is unchanged), and the locked modes (`scene/lookPolicy.ts` LOCKED_MODES, the Physics Arena) stay as they were at any value.
- The caveats: in a hang his hand is beside the net just under the ring and does not grip the iron; the ball can still brush him for a moment in some hangs and in the reverse; a 3v3 teammate still only hops.
- `anim.rigExtras` and `anim.hangTurn` stay **0** for now. The answer about the hang ("Turned to the court") was to switch them on together with `hoops.madeBallClear`; they wait until the grip is shown clean with this dunk.

## The one review: "Yes to the picks" (owner 2026-12-29, the coordinator's chat, about 18:28Z)

Asked about everything the lanes had built and left off, with a pick for each, the owner answered **"Yes to the picks"** (as the coordinator passed it on). The picks:

1. Homes and the street: on.
2. Flying with your partner: on.
3. The new flying positions: on.
4. From the city to the Coast without a loading screen: on.
5. Colour comes back to the world: on.
6. The karate gi: on, in Karate VS only (never in Karate Endless).
7. Hems that trail behind the body: on. The raised sleeves: on in 1v1 only. The knit waits for a look on a real computer.
8. The clearer wind and dodge: on. The aura: on after a look on a phone.
9. Feet in step with the dribble in 3v3: on.
10. Smoother arms and legs in 1v1 and 3v3: on.

- Each lane turns its own on, on top of `lane/join-17`, and brings its own proof: world-integrate 1 to 5, cloth-bar 6 and 7, magic-fx 8, motion-3v3-3 9 and 10. Until such a lane is joined, its switches ship **0** here.
- 8 is done here, not by its lane: the lane's own chat with the owner last said "Do not turn any switch on", before this answer, and still holds the question open. The aura was looked at in all four fight modes at phone size (`docs/handoff/magic-fx.md`, sheet 8), not on a real phone.
- Not part of the yes, so still **0** where the lanes say so: the Nexus shelf, homes on an account, visits, `world.one`, `fx.limbOne`, `travel.finds`, and the new strikes, dodges and crowd turns.
- Unchanged: the Dunk Contest, the Dunk Duel, Karate Endless and the Physics Arena stay locked; `main` and the release line wait until Friday, 1 January 2027; each live deploy needs the owner's own go.

## "Switch on what's built" (owner 2026-12-29, the coordinator's chat, about 23:45Z)

Asked about the uniforms a new account never sees, and about the storm monsters, the owner answered **"Switch on what's built"** (as the coordinator passed it on). For `lane/join-17` only: no merge into
`lane/finish-release`, nothing to `main`, no deploy. How the coordinator reads it, switch by switch:

- **On now:** the storm monsters, the low lock ring and foes that face the player (`art.monsterOne`, `combat.lockRingLow`, `story.foeFacing`); a mode's uniform in place of the clothes an account is born in
  (`closet.starterNoPick`; never in the Dunk Contest, the Dunk Duel, Karate Endless or the Physics Arena); the streak on the fist or foot that lands the blow (`fx.limbOne`, Adventure and Battle Royale).
- **On too, filmed in the real Derby, him and her, with the ball and the result the same:** the batter's lead arm in front of his chest, the bat that comes round instead of flipping, and the hands closed on it
  (`anim.batElbowOn`, `anim.batEndOn`, `anim.batHandsOn`; Derby and the three innings). And in 1v1 and 3v3 a plain dunk's ball that no longer
  bounces back up over the ring (`hoops.dunkBounceLow`: 2.34 m high in play, was 3.50).
- **On too, 2026-12-30, after the coordinator had seen the pictures:** a sewn shirt for the Coast's four townsfolk on a phone (`art.clothFar`).
- **On too, 2026-12-30, on the dunk lane's verdict:** a teammate's lob or putback in 3v3 is a real dunk (`hoops.mateDunk`; 3v3 only). Known blemish, for after Friday: in 2 of 38 of these dunks, both in one
  run, his body dipped 24 to 35 cm for a single frame on the way up.
- **On too, 2026-12-30, in 1v1 and 3v3 only, once the layers under them had become cheap:** a held leg keeps its own knee and its reach, the hips ease off after a steal, the arm goes to the ball instead of
  jumping to it, the dribbling arm turns as an arm does, the body stands up into a block, and three layups keep their arm in front of the chest (`anim.legReachOn`, `pelvisEaseOn`, `takeBallOn`, `dribbleArmOn`,
  `riseFirstOn`, `armClipsOn`). Measured apart from the game they cost 3.4 microseconds a body and frame. If the phone's total comes out over 5 %, the coordinator says which go back.
  To make those layers cheap, code that every mode shares was changed. **The Dunk Contest and Karate Endless run that changed shared code; no file of theirs is edited.** In the real modes 25,768 (Dunk Contest) and
  69,938 (Karate Endless) joint matrices were compared, old code against new: 0 differ.
- **Not with this:** the Closet's finished clothes (`art.closetClothes`, **0**). They show only on the finished bodies (`art.heroOne`), which stay off, so they join together with the new players. The open-world
  switches are `lane/world-on`'s.
- **Stay off:** the new strikes, dodges and crowd turns (`combat.modeStrikesV1`, `modeDodgesV1`, `swarm`, `swarmRoles`, `hordeTurns`: the owner's own order of the same day, "switched off by default"); `art.heroOne`,
  `art.castOne` and `art.rivalsOne` (24 opponents are not finished); `art.clothKnit`; `ui.skinTrue`, `ui.skinLight`; `world.changeShared`, `homes.visits`, `homes.account`; everything about the Dunk Contest; the finger hang (`anim.rigExtras`), until the new bodies are on.
  (The held-down bounce after a poster, `hoops.slamBounceLow`, was answered a little later: next section.)
- This replaces, for `fx.limbOne` only, "still **0**" in the last list of "Yes to the picks" above.
- Set back beside it, by the coordinator and not by the owner: the soft shading on computers (`ui.stylizedShading` 1 to 0, `lane/feet-floor`). It still moved a skin too much in two places: 9 % lighter on the football
  field, 1.8 degrees of hue on the duel stage (the limit is 2 % and 1 degree). The feet stay fixed (`ui.cleanRigging` 1).

## "Yes to your picks" (owner 2026-12-30, the coordinator's chat, about 01:45Z)

Asked about the first finished opponents, the bounce after a poster dunk, and the skin, each with a pick, the owner answered **"Yes to your picks"** (as the coordinator passed it on). What that answers:

1. **The look of Tusk, Wisp and Fable is approved**, the beard and the gray hair included. The other 21 opponents are built the same way after Friday's version. This is not a switch-on: `art.rivalsOne` stays **0**.
2. **Poster dunks:** the ball still leaves the net at 80 mph, and the floor gives it back like any other ball, about 2.3 m high. This changes the owner's wording of September, "have the ball bounce and fly off".
   `hoops.slamBounceLow` is **1**, in 1v1 and 3v3 only (a showtime slam is held the same way).
3. **Skin:** way A (`ui.skinLight` 1).
4. **The four deepest tones:** the lighter strength.
5. **The Dunk Contest and the Dunk Duel follow the new skin, colour only.** The lock on everything else there stays.

3 to 5 are not for Friday's version: both skin switches (`ui.skinTrue`, `ui.skinLight`) stay **0** for now.

**Built on `lane/skin-true` (2026-12-30), after that version.** The owner's words, as the coordinator passed them on: **"Yes to your picks"**. `ui.skinTrue` **1** and `ui.skinLight` **1** (way A). The four deepest tones wear the lighter of the three strengths
(`SKIN_DEEP_KEEP` 0.5 to 0.3: lightness 28, 26, 24 and 22, for swatches of 26, 19, 14 and 8), and their Closet swatches show it. The Dunk Contest and the Dunk Duel follow by colour alone; no file of theirs is edited. The Physics Arena and Karate Endless keep the skin
of before. The coach, the rivals, the story people and the onlookers are not changed, a Studio game's own characters in the stands and the story's trainer included. (Answered the same day, the next section.)

## "Yes to both": less orange, a face at night, and the skin of the coach and the opponents (owner 2026-12-30, about 15:00Z)

Shown the new skin tones, the owner was asked two questions and answered **"Yes to both"** (as the coordinator passed it on):

1. **Tone down the orange, and lift the deepest faces a little at night, before the new skin goes in.** `ui.skinSoft` **1**: on the body the middle tones are a natural brown; the swatches stay as they are, and so does how light each tone is. `ui.skinForm` **1**: a
   soft light on the four deepest skins (a little on the fifth, so the order holds) where the place itself is dark, for cheek, brow, nose and jaw. It lifts the face's form, not the tone.
2. **The coach and today's opponents get the new skin too; the story characters are checked and shown to the owner before they change.** `ui.skinOthers` **1**. Teammates wear the same bodies and follow. The opponents of the Dunk Contest and the Dunk Duel follow by the
   same switch, by colour alone; no file of theirs is edited. The onlookers, the Physics Arena and Karate Endless are as they were.
3. **The people of the story follow** (about 18:40Z the same day). Asked with their picture in front of them, today beside new, the owner said **"Yes I do"** (as the coordinator passed it on). By the same switches: the trainer, a partner who is a person, the Sanctuary's person
   and the shadow rival. A Studio game's own characters stay as they are: nobody has seen those yet.

## 2026-12-28, 7:57 PM PT: teens and the coach message thread (two answers)

The owner answered the two questions `docs/SAFETY-FIX-COACH-THREAD-PARTY-TEXT.md` left open:

1. **13 to 17 year olds CAN message their coach once a parent has given consent.** The thread is not closed to teens outright.
2. **The consent that unlocks it is the existing coach-training parent consent** (`lib/coach/coachConsent.ts`), not the camp-plan
   consent.

What that means in the code (`lib/coach/threadConsent.ts`, branch `lane/safety-coach-thread-party-text`):

- A coach thread, and every other reader and writer of its words, asks the coach loop's own teen gate (`lib/coach/teenGate.ts`).
  A verified adult: open. Under 13: closed, as before. 13 to 17: open only when the most recently requested guardian consent is
  accepted, not withdrawn, and was asked under the coach-training wording.
- A camp-only consent, a withdrawn consent, a pending one and a failed read all leave the thread closed.
- A coach's words to a teen stay presets only, on the server. The teen's own messages are theirs to write.
- **`COACH_TRAINING_CONSENT_SINCE` is still null, so every 13 to 17 thread is closed today.** It opens for a teen when the
  coach-training wording is live on the guardian's screen and that date is set: the owner's step (the four go-live steps in
  `lib/consent/guardianGate.ts`). No agent sets it.
- Under-13 rules and the party text rules are unchanged.

## Eight answers on the quality waves (owner, 2026-12-28, by multiple choice)

1. **Fix both child-safety gaps now**, in a small branch of their own off `lane/finish-release`: a coach thread must not open before
   guardian consent, and party activity free text must not reach teens (`docs/DESIGN-CREWS-SOCIAL.md` section 7, findings 1 and 2).
2. **The muscle map's coach rows are for verified adults only.** Under-18s keep a device-only map (the 2026-10-07 rule stands).
3. **The Mirror camera is adults only** (plan item #43). The rule is built; it takes effect when `MIRROR_CAMERA_ADULTS_ONLY` is set
   on the server, which is the owner's step (it changes production behaviour).
4. **Mac Mini Autopilot overlap: not sure.** Check the remote branches for overlapping files after the next push and fetch.
5. **An element advantage counts once against an aura**, not twice.
6. **Keep the iPhone level-check button** in the capture guide (asks only on a tap). This replaces pass 6's "never prompt".
7. **Arena streaming (#55) means late dressing:** the playable arena first, scenery and props just after. Measure first, switch off.
8. **World Events and their props stay on one switch** (`city.worldEvents`).


## 2026-12-29, the open world's fifteen are switched on (`lane/world-on`)

The owner: "Yes to the picks", and later the same day "Switch on what's built" (both as the coordinator passed them on). From 0 to 1, on `lane/world-on`:
`homes.on`, `homes.build`, `homes.city`, `homes.doors`, `homes.doorsFolk`, `homes.cornerDoor`, `homes.upstairs`, `homes.unlocks`, `homes.coast`, `homes.night`,
`travel.whistle`, `travel.poses`, `world.seams`, `travel.coastStrip`, `world.restore`. Any of them goes back to 0 on the feel panel.
**2026-12-30: `homes.city` is back at 0, so fourteen are on.** The promise was that whatever costs a phone more than 5 % waits, and the coordinator applied it.
Whole frame on a simulated phone, all fifteen against none: your gate +7.1 % (5.6 to 8.5), the street +13.7 % (11.7 to 15.8). Without `homes.city`: +2.3 % and
+1.0 %. It is the street of eleven buildings you walk into; the plain blocks stand there until the street is cheaper. Your home, the older rooms with their
doors, and the Corner Store do not need it. `world.one` counts it as on, so `world.one` waits with it.
Still 0: `homes.account`, `homes.visits`, `homes.nexus`, `world.one`, `world.changeShared`, `world.changeStory`, `world.changeReact`, `world.changeSoft`, `travel.finds`.

## 2026-12-30, the graphics are to be rich (`lane/rich-look`)

The owner: "Let's upgrade the graphics too ... the visuals should be rich." They named the biggest console titles as the bar. That bar is for quality
only: no other game is named in code, docs or game text, and nothing of theirs is copied. First step, on `lane/rich-look`: one showpiece, the 1v1
court at Venice, behind `art.showcaseCourt` (ships 0), realistic and warm, with no cartoon outline. The recipe and the order for the other places are in
`docs/RICH-LOOK.md`. Waiting for them: whether the pilot goes on, and whether the look without the outline is the direction for the rest.
## 2026-12-30, the people of the story: improved further (`lane/story-people`)

The owner, to the coordinator, after the new skin on the story's people: **"Keep improving them against console competitors"** (as the coordinator passed it on). On today's bodies, until the finished ones are built:

1. **No red in the whites of the eyes.** The hull of the outline crossed the opening of the eye in the depth buffer and hid the white; it no longer does. In every mode with that line but the locked ones.
2. **The headband lies on the head** and over the hair (`art.bandFit` 1), not a stiff ring. Karate Endless, the Physics Arena, the Dunk Contest and the Dunk Duel keep the ring.
3. **No line round people in the story and the city**: `art.storyInk` **0 -> 2** (0 = the thick purple line, 1 = thin and dark). The owner answered on the sheet of the rich 1v1 court, which was
   described as "more realistic, has no cartoon outline": "Is this the look for the whole game?" **"Yes, whole game"** (2026-12-30, about 20:50Z, as the coordinator passed it on). This makes
   the story, the Coast, the Sanctuary, the hub and the city match that court. The owner answered about the court, not about a picture of these people without the line. The locked modes keep theirs.
4. **The coach, the opponents and the teammates with a deep skin get the soft light on the face that a deep player has** (`ui.skinForm`, same rule, same strength, no new number): the owner's
   "lift the deepest faces a little at night" and "Yes to both", for the coach and the opponents too. The Dunk Contest and the Dunk Duel follow through the same switch, as with the skin itself.

## 2026-12-30, getting around, city life, story and the world's look (`lane/switch-on-world`)

The owner: "Let's get what's built switched on", then picked feature by feature by multiple choice (as the coordinator passed it on). New strikes and dodges stay off
("Turn the strikes and dodges off"). "What fails stays 0 with the reason."

**Getting around, all four: "Climb and vault", "Wall-run", "Super-jump, hover board", "Grapple".** From 0 to 1: `traverse.climb`, `traverse.vault`, `traverse.wallRun`,
`traverse.superJump`, `traverse.hoverBoard`, `traverse.grapple`.
No button does two things at once. JUMP is always "up": a ledge or a low block in front turns it into a climb or a vault, on a wall it leaves the wall, a second JUMP in the
air still flies. Standing still and holding DASH, which did nothing, now charges a high jump. R1 (E, or the HOOK button that shows on a phone while a roof is in reach) is the
grapple alone: it never locks on in the city. The grapple could not be reached in the city before (the hub throws the LOCK press away); its line was already drawn.
assumption: the borrowed poses (no climb, vault or wall-run clip exists yet) are good enough to switch on.

**City life (2026-12-30), the owner picked all four.** On: people react, remember you and greet you (`city.peopleReact`, `peopleRemember`, `peopleGreetLines`); the clock lights the day (`city.lifeTime`), with weather
sounds, radios and district ambience; every district dressed, and the rooms (`city.dressKit`, `dressAll`, `districtDressed`, `dressCrossroads`, `dressRooms`); city events and finds (`city.worldEvents`, `travel.finds`).
`city.weather` 4: it changes through the day (assumption: changing, not one fixed weather), and a clouded dusk or night is lifted, because it read near black on a phone. `city.peopleReputation` 1 since the reputation switches joined (a pick of the owner's, "People react to you"). To make room, a phone draws the palm trunks without their two bump pictures (`cityPictures.ts`, about 3.3 MB).

**Side stories (owner, 2026-12-30, by multiple choice): the four open slots are filled, word for word.** The Dark Lamp, the guide: "I had you help the others before your own work. You asked me what that had to do with you." and, on your return: "So. What did you learn out there?" You Will Hear Me Again,
you: "Nobody was watching anymore, and there you were again. You said nobody cared." and at the end: "When you talk now, I get quiet and I pray. Then I get up." All lines: `docs/SIDE-STORIES-LINES.md`.
**The yes, 2026-12-30, about 18:00Z:** "Yes turn stuff on", asked about both stories with these four lines in (as the coordinator passed it on). `advStory.sideStories` ships 1.

**Story and fights (2026-12-30), the owner picked all four.** On: skill trees (`advSkills.trees`), posture and auras (`advWin.*`), roaming foes and challenges (`advRoam.*`), side stories (`advStory.sideStories`, the yes above).
assumption: posture and auras only where a boss fights (`advWin.bossesOnly` 1), because crowds measured 7 to 23 % harder. assumption: the first chapter's two bosses get an aura of 60, about an eighth of their health.
`advWin.ringOut` stays 0.

**World and look (2026-12-30), the owner picked all four.** On: the livelier Coast (`coast.creatureAware`, `seaGlass`, `events`, `ground`, `postsInDeck`, `wayfinding`, `richSound`, and `gulls` at 8: assumption, half of its cap); richer places
(`coast.richGround`, `assetDetail`, `v2BoardwalkLook`; the dojo's wood floor, `combat.v2ArenaLook`, looks better but failed and stays 0: 8.2 % of a phone's frame, 2.9 to 12.2; `venue.veniceGroundV2` failed and stays 0: 7.2 % of a phone's frame in Venice, 6.0 to 8.0, for a change you can hardly see); magic changes the land (`world.changeStory`, `changeReact`, `changeSoft` 2, phones too; `changeShared` stays 0, it needs the server); the
storm over the Stormside gate (`env.storyStorm`) and three small fixes (`venue.veniceMinimapPaths`, `touch.hideWalkHubDpad`, `ui.placeholderSweep`). The Coast's map on an upright phone is smaller and sits under the way back: it lay under two buttons.
**New light and sky: looked at in seven games, with the new skin merged in, and it stays 0.** Both skies take the sunset away (`look.p5SkyHaze` makes it flat beige, `look.v2SkyHaze` a plain blue), `look.v2LightRig` washes the
courts and the people out, and `venue.p5LivingArena` stands its benches in the sea at the Coast. The light the game has now is the better picture. `look.p5KeyLight`, `p5ContactGround`, `p5NightArena` and `v2PhoneAutoTier` changed nothing
one could see. A richer light needs new work, not these switches.
## "Let's get what's built switched on" (owner 2026-12-30, the coordinator's chat)

The owner's words, as the coordinator passed them on. For `lane/switch-on-2`: every on/off switch still at 0 is sorted in
`docs/SWITCH-ON.md` (278 switches). Group A goes on in waves, each one looked at in a real game first; what the owner said
stays off (group B) stays off. Karate Endless, the Dunk Contest, Dunk Duel and the Physics Arena stay as they are. No merge
and no deploy comes with it.

### The owner's clicks, 2026-12-30 (about 15:20Z, on question cards; as the coordinator passed them on)

- **Basketball:** "New camera", "Contact and rebounds", "Rim, net and shoe sounds", "Skill-only 3-Point contest". The camera
  goes to the owner on film before it goes in the main version. None of it touches the Dunk Contest or Dunk Duel.
- **Where the new camera stands, 2026-12-30 (about 18:00Z, as the coordinator passed it on):** "Let's make that change for the
  basketball modes that you said." The new camera in 1v1 everywhere, and in 3v3 on a phone held sideways and on a computer. 3v3 on
  a phone held upright keeps the camera it has: from behind, six players were drawn 41 % smaller there.
- **Menus:** "Smoked glass, cyan and gold". The purple glass (`ui.p7PurpleGlass`) stays 0. Real pictures to the owner first.
- **Outside the games:** "Whole outfits", "Training insights", "Simpler app pages".
- **Rewards and progress:** "Reputation and rivals", "Daily, weekly challenges", "Player card and badges", "Crew cards".
- **Not picked:** the solo tournament. `tourney.solo` and `tourney.reputation` stay 0.
- **New strikes and dodges stay off.**
- **The world** (moves in the city, city life, story, the Coast, places, magic on the land, light and sky): picked too, on
  `lane/switch-on-world`.
## 2026-12-30, the cleaned movement is switched on (`lane/motion-on`)

The owner: "Switch on what's built" (2026-12-29) and "Let's turn it on" (2026-12-30), both as the coordinator passed them on. From 0 to 1: `anim.cleanClipsOn`,
`anim.polishCarryOn`, `anim.polishLand`, `anim.polishKnee`. Any of them goes back to 0 on the feel panel. No speed, distance, timing window, jump or hitbox changed.
- **Not in the Dunk Contest, the Dunk Duel, Karate Endless or the Physics Arena**, at any value (one rule, `lib/babylon/anim/cleanMotion.ts`, with a test). Checked in the real
  modes with the switches off and on: every joint the same in the first two and the arena, the same bout to the last digit in Karate Endless.
- **`anim.captureMovesOn` stays 0.** Level 1 plays the captured moves the owner has passed, and none is passed yet. No 360 and no 720 comes in through it.
- **What it looks like:** 1v1 a little quieter, 3v3 and the 3-Point plainly better. Numbers: `docs/MOTION-BAR.md`, section 1b.
- `assumption:` where a move was repaired by hand after its cleaned copy was made, the repair wins. So 217 exercise demos, the batter's stance and the flinch play today's version.

### 2026-12-30, later: the owner saw the picture sheet and answered (`lane/rich-look`, by multiple choice)

1. **"Yes, whole game."** The realistic look without the cartoon outline is the look for every place: the open world next, then the other Venice courts, then
   the rest. The locked modes stay as they are. `art.showcaseCourt` therefore ships at 1.
2. **"Day, then pink."** The new court keeps its clear late-afternoon sky, which turns pink as the match runs down.
3. **"FEL logo in the sun."** The painted sun stays and the round FEL logo goes in the middle of it, the right way up from the play camera.

## Exercise library: machines and the long band (2026-12-31)

- **Conan's Wheel: "Yes it's a loaded carry".** **Barbell Hack Squat: "No it's a machine".** Both entries, their words and their demos follow.
- **"Make all the movements accurate to the type of machines they'd use."** Every exercise shown with a machine, cable, sled or strongman's implement is drawn joined to it, and moves the way it makes the body move.
- **"A pjf band with an anchor point or partner should be most of our database."** Each exercise a long band suits says how to do it with an anchor or a partner, and the demo shows it. `assumption:` a way of doing the
  exercise, not thousands of copied entries; no brand named in player copy (as on 2026-12-26). Details: `docs/handoff/workout-moves.md`.

## The agent hub: six answers (owner 2026-12-30, chat, on `docs/PLAN-AGENT-HUB-10PHASE.md`)

The owner's words: "Yes they can, yes it can, yes you can, make the doors make sense and look good, yes to a database, let the
test choose, ideally we are able to have the same high intelligence being streamlined to each agent."

1. **Agents may start work without the owner's typed message.** This replaces the 2026-12-25 line "Only the owner's own typed
   messages can start or steer a build" for hub agents. `assumption:` the limit recommended with the question still holds,
   because the owner answered that question: agents take tasks that are on the board, every task ends in a PR the owner
   merges, and an agent does not invent its own work. Everything else from 2026-12-25 stands: an agent can never publish,
   never pushes `main`, never deploys.
2. **Swarm code may live outside `/studio`.** `assumption:` as recommended with the question: tools that read and take
   pictures anywhere; edits reach the repo only through PRs.
3. **Access to `fel-agent-hub` is given** to the agent planning this work.
4. **The door into the player's world: go.** "Make the doors make sense and look good." The place is the agent's pick, flagged.
5. **A database table for the live feed and the board: yes.** The schema change is still applied by the owner (the standing
   rule on live databases is unchanged); agents write it as a pending file.
6. **Which local model first: the test set chooses.**
7. **One strong brain for every agent.** The owner wants the same high intelligence streamed to each agent, many working at
   once under one director, not a crowd of weak models. The plan's phase 9 is built to this: one director model splits a task,
   runs many workers on the same model in parallel, checks and merges their work. Local models stay the fallback and do the
   looking and the small jobs where the test set shows they are good enough.

## 3v3 phone buttons, the new opponents' skin, and what stays off (owner 2026-12-31, by multiple choice)

As the coordinator passed the clicks on.

1. **3v3 phone buttons: "Turn them on (Recommended)".** `hoops.threesDeck` 0 to 1. The buttons change with the play, GLASS takes SCREEN's place within
   4.5 m of the rim, and the pass fake is on every device (Triangle / Y, I on the keys, a sideways swipe of PASS on a phone). A held pass stays a lob.
2. **The new opponents' skin tone: "Halfway (Recommended)"**, for all 24: halfway between today's tone and the new bodies' lighter one.
3. **"Keep those off (Recommended)"**: strikes, dodges and enemy turn-taking, solo tournaments, and every switch held for teen safety or privacy. Other
   finished work goes on as it passes its tests.
   So `touch.footballSling` 0 to 1: played once with real touches, the full meter's SLING button fires and empties it; at 0 no button did.
## The travel lane's four, owner 2026-12-31 (chat, each picked by name)

1. **On:** `travel.poses`, `travel.whistle`, `travel.moves`, `travel.finds`, `travel.coastStrip` and `world.seams` ship 1. This answers the "one review" the notes above wait for, for these six; `homes.*` still waits.
   The five test files that held them at 0 were changed in those lines only, with the owner's yes.
2. **The story's save:** a signed-in adult's story save may be matched with their account's copy as soon as they enter the city, instead of only when they open the story.
3. **The court and rim files** are open to `lane/travel`, for walking onto a court into the game, behind a switch that ships 0. The dunk contest and Karate Endless stay locked.
4. **Friends in the air:** build it, behind a switch that ships 0. The party server's redeploy is not part of this yes and still needs its own.
