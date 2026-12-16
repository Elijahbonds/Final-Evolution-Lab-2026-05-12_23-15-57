# Launch checklist: what "green" means for the public web launch

**Owner, 2026-10-20:** "Finished" means a public web launch plus a written launch checklist. When it is all green, the
owner announces.

- **Platforms:** installable phone web, TV and big screen, and desktop web. The app stores come after the web launch.
- **Real devices:** the owner runs `docs/DEVICE-TEST-CHECKLIST.md` on their own phone. Its diagnostics land in
  `game_diag`.
- **Ops:** one session, `docs/OWNER-RUNBOOK.md`.

**Refreshed 2026-12-15 by `lane/finish-p7`** (phase 7 of `docs/PLAN-FINISH-10PHASE.md`, the launch sweep) on
`lane/finish-release` `f65832f2` with `lane/phone-ktx2` (PR #806) merged in. Every row was re-read against that tree;
the phone rows (B1), the page-error sweeps (A3, A4) and the accessibility audit (E5) were re-run on it. Nothing was run
on a device or against production. Earlier reads: `fdd77784` on 2026-10-20 (`lane/launch-docs`), refreshed 2026-11-18.
The rig output (logs, JSON lines, one picture per mode) is listed under "Evidence" at the end.

**What the statuses mean** (from 2026-12-15; "unknown" is retired: a row nobody can settle from the tree names who can)

- **done**: the evidence is in the tree (a file, a test, or a measured report), named in the row.
- **not done**: the evidence shows it is missing, and an agent can do it.
- **owner-only**: only the owner can do it or settle it: a production write, a deploy, a real device or TV, an
  outward-facing sign-up, or a call that is his. The step is in "Owner steps to launch" below.

A row turns green only on evidence. Update the row and its evidence when it changes. The summary counts are counted
from the rows by `scripts/launch-checklist-sync-tests.ts` (in the ci-suite), so they cannot drift again.

---

## Owner steps to launch

Everything left that only you can do, in the order that works. Each step names the rows it turns green and the page
with the exact commands. No agent runs any of these.

1. **Merge what is waiting into the release, then onto `main`.** The coordinator opens the PRs; you merge
   (`docs/LANES.md` §1).
2. **Give the database job its key** (you deferred this on 2026-12-01: "later"). Add `PROD_DIRECT_URL` to the GitHub
   environment `production-db` (`docs/DB-GUARD.md` §1). Agents never hold it.
3. **Apply the pending SQL to production**, the read-only plan first: `npx tsx scripts/pending-sql/cli.ts plan`, then
   `apply` (`docs/PENDING-SQL.md` §1, or the db-guard job). This adds `ProgramMessage.readAt`, the party-report and
   creator-inquiry tables and the Studio-save table. → C1, C2, C3 and the SQL half of C6.
4. **Create the two secrets,** `RETENTION_CRON_SECRET` and `party-ticket-secret`, and add the retention secret's one
   line to `firebase.json` yourself (`docs/OWNER-RUNBOOK.md` §7.1, §7.2, §8.1; lanes may not edit `firebase.json`).
   → the first half of C4.
5. **Redeploy netd** with the party protocol (you deferred this too: "later"; `docs/OWNER-RUNBOOK.md` §8). Until then
   the client says "Parties need a server update". → C5.
6. **Set the production settings:** `CONTROLLER_LINK_KV_URL` and `CONTROLLER_LINK_KV_TOKEN` (the couch room, G3),
   `FEEL_PANEL_ENABLED=1` and `FEEL_PANEL_USERS=<your user id>` (the PERF tab, `docs/PERF-TAB-OWNER-STEPS.md`). → C7.
7. **Deploy** with the deploy button: `dry-run` first, then `deploy` (`docs/DEPLOY-BUTTON.md`; the live checks are in
   `docs/OWNER-RUNBOOK.md` §11.3). → the deploy half of C6.
8. **Create the retention Scheduler job and run it once** (`docs/OWNER-RUNBOOK.md` §7.3). It deletes old rows, so it
   cannot be undone. → C4, D3.
9. **Give your account the `admin` role** to read the diagnostics and the dashboards (`docs/OWNER-RUNBOOK.md` §12;
   `owner` does not pass `requireAdmin()`). → H10.
10. **Read the production crash log for the last 7 days** (`docs/OWNER-RUNBOOK.md` §11.3, with `--freshness=7d`).
    → A6.
11. **Play every mode on your phone** with `docs/DEVICE-TEST-CHECKLIST.md`, its ten-minute step (heat and reloads)
    included, and send the PERF reports of the four basketball modes. → A2, B9.
12. **Install the app from the home screen** and run the "From the home-screen icon" section of
    `docs/DEVICE-TEST-CHECKLIST.md`. → F7.
13. **Turn the service worker on** (`NEXT_PUBLIC_SW_ENABLED=1`, a rebuild and a deploy), only if step 12 passed. → F8.
14. **Run the five-minute TV test** (`docs/DEPLOY-CHECKLIST-PARTY.md` §4), or decide that the TV launch is "game
    screens only". → G6.
15. **Decide Velocity Kart's row** (B2). Its `knownOver` entry says texture 284 MB, over the 256 MB phone ceiling; today's
    measure is 116 MB, under it. Either keep the row as it is, or say "re-derive it" and the next lane rewrites it from
    today's numbers (texture and draws go down; meshes go from 80 to about 125 and particles from 0 to 3, which is
    raising a budget, so it waits for you).
16. **Set up the uptime monitor** on `/healthz` (Cloud Monitoring, in your account; an outward-facing sign-up). → H9.
17. **Not launch items, still yours:** payments going live, and any change to the legal text. Both stay as they are
    for launch: D1 is final, and no row here needs payments.
18. **Announce.**

### Owner calls (answered 2026-12-15)

The owner took the recommended answer on all 13 open calls ("Yes, use all 13 recommended answers", 2026-12-15, 5:46 PM
PT). What each answer means in the tree:

1. **First mode the AI drafts: Target Attack.** Stays switched off; trying it with the real AI uses the paid model and
   needs the privacy text to mention mode requests, both still his.
2. **Court music in 1v1, 3v3, 3-Point and the bracket: keep at −17 dB.** No change.
3. **Play-by-play voice: captions for now.** No change; voiced lines wait on `tools/voice/script-pbp/booth.csv` being
   recorded.
4. **Baked light in the Sanctuary: keep off.** No change until a re-bake.
5. **Worlds come back to life with the story: keep off for launch.** No change.
6. **Smooth one-frame jumps on basketball bodies: keep off.** No change.
7. **Weather: clear everywhere.** No change (today's default).
8. **Place sounds: off until he listens.** No change.
9. **Lanternside on the Play screen: keep it.** No change.
10. **Big text on the end screen for TVs: fix it now.** Done in `app/globals.css` (G7).
11. **Desktop animation warning: he checks on his own desktop.** His step; A5's note (1) stays open until then.
12. **Train button in the Sanctuary: turn on.** Not flipped yet: `lib/feel-panel/knobs.test.ts` pins
    `SANCTUARY_TRAIN_ON` to 0, so turning it on edits an existing test, which needs the owner's own OK for that test
    edit. Once given, `lib/sanctuary/knobs.ts` `SANCTUARY_TRAIN_ON` and the `sanctuary.trainOn` default go to 1.
13. **Anything else: nothing else.**

---

## Summary

| Area | Done | Not done | Owner-only | Blocks launch? |
|---|---:|---:|---:|---|
| A. Every mode playable, no known crashers | 5 | 0 | 2 | **yes**: the device pass (A2) and the crash log (A6) |
| B. Performance budgets | 7 | 0 | 2 | **yes**: real-phone heat (B9) and Velocity Kart's texture call (B2) |
| C. Ops items | 1 | 0 | 7 | **yes**: the ops session, steps 2–9 |
| D. Legal pages | 3 | 0 | 1 | the retention cron (step 8) |
| E. Accessibility basics | 6 | 0 | 0 | no |
| F. Installable PWA | 6 | 0 | 2 | **yes**: the home-screen pass, then the service-worker switch (steps 12–13) |
| G. TV and big screen | 6 | 0 | 1 | the real-TV test, or "game screens only" (step 14) |
| H. Analytics and diagnostics | 8 | 0 | 2 | the `admin` role and the uptime monitor (steps 9, 16) |

**Before this refresh** (2026-11-18, its own summary, "unknown" where this one says owner-only): A 2 done / 2 not /
3 unknown; B 6 / 2 / 1; C 0 / 8 / 0; D 3 / 1 / 0; E 6 / 0 / 0; F 6 / 0 / 1; G 5 / 0 / 2; H 8 / 0 / 2. Its C line was
wrong: its own row C8 said **done** and the line counted 0 (`docs/PLAN-FINISH-10PHASE.md` phase 7 found it). Two rows
are new: F8 (the service-worker switch, split out of F6) and H10 (the unnumbered "owner can read H3 and H7" row).

---

## A. Every mode playable on phone and desktop, with no known crashers

The live roster is the Play shelf plus off-shelf experiences (`lib/nav/families.ts` `FAMILIES`, the hrefs in
`lib/game-data.ts` `MODE_INFO`; `training` is parked by `lib/unlisted-modes.ts`). The Babylon roster is **41 modes in
the registry, 30 enabled** (`MASTER_MODE_LIST.md`, checked by `scripts/mode-list-check-tests.ts`). Off the shelf but
live: `/try` (the guest dunk), `/party`, `/play/party`, and the Mirror on the Train tab.

| # | Item | Status | Evidence |
|---|---|---|---|
| A1 | Every shelf mode has a live route and a registry entry | **done** | 30 enabled Babylon registry modes are in `ENABLED_BABYLON_MODES` (`lib/babylon/modes/registry.ts`; soccer = `penalty`, baseball = `derby`). The non-Babylon live pages have their own routes: Hang Time (`/play/irl`), Groove Academy (`/play/music`), The Read (`/play/acting`) and Story (`/story`). `scripts/mode-list-check-tests.ts` (2026-12-15: "41 modes, 30 enabled") and `lib/nav/reachability.test.ts` are in CI. `docs/SHIP-READINESS.md` §2: 167 link targets, 0 broken |
| A2 | A real-phone pass of every mode | **owner-only** | `docs/DEVICE-TEST-CHECKLIST.md` is the instrument. It has not been run (step 11) |
| A3 | No page errors while loading and playing, on a phone profile | **done** (30 of 30 enabled modes; was 9) | 2026-12-15, this tree, `scripts/probes/finish-p7/errors.mts` on the static zone page (390 × 844, DPR 3, touch, mobile tier, SwiftShader, `?perf=off`): every enabled mode loaded, pressed START and played 8 game seconds of scripted input (stick, A, R1, B). **30 of 30 reached play, 0 page errors, 0 failed requests** outside `/api/` (the static rig has no API: `/api/v1/pipelines/community`, `/api/v1/hero-body` and the music lines answer 404 there and only there). Loads took 10 to 31 s on the rig. The five hoops modes (`onevone`, `threevthree`, `threepoint`, `dunk`, `dunkduel`) were run again after `lane/hoops-powers` (#807) was merged in: all clean. The one console line in 30 modes is Volleyball's camera framing note (`[FEL-FRAME] hero off-screen … auto-recentering`), which is the frame guard doing its job, like Tiebreak's (A5). The B1 sweep loads (34 runs, upright and sideways) logged 0 page errors as well. Evidence: `a3-phone/` |
| A4 | Desktop pass of every mode | **done** (30 of 30 reach play, 0 page errors; one console error to fix, A5) | the same probe at 1280 × 800, DPR 1, desktop tier: **30 of 30 reached play, 0 page errors, 0 crashed pages.** The desktop tier is slow on the rig (SwiftShader draws the full desktop look; 1 to 25 game seconds in a minute), so this pass proves loading, starting and the first seconds of play, not long sessions. One failed request outside `/api/`: Who Scene It asked for `/models/navmesh/coastal-links.json`, which does not exist; `NavBounds.load` (`lib/babylon/core/NavBounds.ts`) treats a missing navmesh as "no bounds" by design, so it is a 404 in the network log, not an error. The console error is the SKINNING STALL in A5 (23 of the 30 desktop modes). The React pages were loaded too, at phone and desktop widths, by `scripts/a11y/audit.mts` (E5): landing, login, sign-up, Play, Train, Profile, Learn, Education, Playbook and Account, **0 page errors** (Education's two are the rig's stand-in for `redirect('/learn')`). Evidence: `a4-desktop/`, `e5-a11y/` |
| A5 | No known crashers | **done** (none found; one desktop console error is open) | **No crasher was found**: 0 page errors and 0 crashed pages in 30 phone and 30 desktop mode runs, 34 sweep runs and 10 React pages (A3, A4). Known issues that are not crashes: **(1) desktop `SKINNING STALL`.** On the desktop tier, 23 of the 30 modes log one `console.error` from `lib/babylon/anim/SkinningGuard.ts` in its first second ("NONE of 6 sampled bones moved in 45 DRAWN frames … Forcing CPU skinning") and switches that one body to CPU skinning, which the guard's own note prices at about 250 KB of garbage a frame while it is on screen. Measured: it never fires on the phone tier, not even with the body merge switched off so the phone's bodies are judged too (Tennis and Karate, `MERGE_OFF=1`); and after play, every drawn skeleton on desktop follows its nodes (bone and node movement match), so the skinning itself works. Whether the guard is misjudging on the slow desktop rig (2 game seconds in 2 minutes) or something on the desktop path holds the bones still for the first frames is not settled. Not changed here: it is the guard's judgement, and loosening it without a cause would be relaxing a guard. It needs a look on a real desktop GPU, then a fix in the animation lane. **(2)** Volleyball's and Tiebreak's portrait camera recentres (the frame guard working, `docs/SHIP-READINESS.md` §4, owner call 4). **(3)** On the rig, Brain Brawl and Who Scene It log Chrome's "Blocked call to navigator.vibrate" because the rig never taps; a real tap allows it. Snowboard slalom's "whiteout" (`docs/BACKLOG.md` B3) is stale: today's screenshots show the course. Production crash reports (`[FEL-CRASH]`) are A6, yours. Evidence: `a5-skinning/` |
| A6 | Production crash log read for the last 7 days | **owner-only** | the command is in `docs/OWNER-RUNBOOK.md` §11.3 (step 10). Nobody has read it |
| A7 | Guest first-run (`/try` dunk) loads only what dunk 1 needs | **done** | commit `6abc52c2` (FIRST-DUNK-BUDGET): the static graph went from 1,026 to 505 files, about −0.76 MB gzip. The props, rival and onlookers come after dunk 1 |

---

## B. Performance budgets

| # | Item | Status | Evidence |
|---|---|---|---|
| B1 | Per-mode phone content budgets (draw calls, active meshes, skinned bodies, texture MB, particles) are enforced | **done** (30 of 30 enabled Babylon modes have a row; was 15) | `lib/babylon/config/mobileBudget.json` + `scripts/mobile-budget-tests.ts` (CI; 2026-12-15: "enabled budget coverage: 30/30 measured", 1,443 checks green). The 15 missing rows were measured on 2026-12-15 on this tree, as shipped, on the rows' own profile (the static zone page, 390 × 844 and 844 × 390, DPR 3, mobile tier, 4× CPU, SwiftShader, `?perf=off`, SEED 7, RASTER 4, 6 game s; one run a side, the worst frame) and written by the table's rule (budget = measured × 1.2, rounded up, under the ceiling). Measured (draws / meshes / bodies / MB / particles): baseball 178 / 77 / 2 / 97 / 0, bigair 178 / 84 / 1 / 98 / 311, brainbrawl 308 / 108 / 15 / 149 / 28, dance 188 / 63 / 8 / 111 / 100, derby 286 / 102 / 10 / 147 / 0, duel 177 / 76 / 2 / 50 / 29, dunkduel 143 / 83 / 7 / 182 / 8, freerun 138 / 55 / 4 / 54 / 60, penalty 81 / 36 / 2 / 70 / 39, showdown 82 / 42 / 2 / 71 / 19, snowboard_slalom 189 / 100 / 9 / 144 / 229, sprint 89 / 37 / 2 / 53 / 32, tiebreak 73 / 31 / 2 / 52 / 10, volleyball 201 / 76 / 4 / 122 / 38, who_scene_it 66 / 27 / 2 / 152 / 0. None is over a phone ceiling. The method and each number are in the table's `profile` note (2026-12-15). Non-Babylon music, acting, irl and story need a page/load budget rather than a Babylon content row (H2's DOM first-frame and FPS reports are their field signal) |
| B2 | No mode over the phone ceiling | **owner-only** (one row, Velocity Kart, a call that is yours) | `knownOver` in `mobileBudget.json` now lists only **velocitykart `textureMb` 284** (over 256); football and karate `skinnedBodies` left the list when bodies were counted as people (lane/skinned-count, 2026-12-03). Re-measured on 2026-12-15 on the rows' page: **116 MB** in both the GPU and the old unit, under the ceiling, so the 284 (the 2026-10-06 sweep, on the old dev page) is stale; but the same runs read **79 to 104 active meshes (its budget 80; 104 in one landscape run, 79 in the second) and 2 particles (budget 0)**, and 252 to 262 draws (budget 388). Two runs a side; evidence `b1-sweep/` (`velocitykart*`). Re-deriving the row from today's runs would lower draws and texture and raise meshes and particles, and raising a budget is yours (step 15). Not changed here |
| B3 | Texture memory: no mobile mode above 2× the tier median | **done** | `scripts/perf-budget-tests.ts` (CI) on `lib/babylon/config/textureBudget.json`; 2026-12-15: 68 checks green, 21 mobile modes, median 60.9 MB, heaviest 117.0 MB against a 121.8 MB ceiling |
| B4 | A written load-time budget (time to first playable frame on a phone) | **done** | Owner decision 2026-10-20: playable in 8 s, full load in 20 s on a mid-range phone (`docs/OWNER-DECISIONS.md`, DOCS AUDIT). Rig TTFPF with the 8 s pre-warm was 26.7–59.0 s (`docs/SHIP-READINESS.md` §1), but that is SwiftShader on a loaded 4-core box and overstates phone time. The load watchdog is "20 s with no progress", not 20 s total (`6abc52c2`, #316). The device pass measures against the 8 s / 20 s budget |
| B5 | Frame rate on real phones | **done** | `lib/babylon/core/perfStats.ts`, mounted by `ModeHarness.ts`, sends anonymous `game_diag` kind `fps` windows for real play (0-30 s and 90-120 s) with device class only. `lib/babylon/core/perfStats.test.ts` covers the report windows, hidden/pause filtering and page cap. Reading them is H3 (step 9) |
| B6 | Shader pre-warm cap hits and load timeouts are reported from real phones | **done** | `capHit` and the watchdog's `load timed out` both send `game_diag` kind `load` (`docs/SHIP-READINESS.md` §5). Successful loads have the denominator from `perfStats.ts`'s `ttfp` report (`ready`, `start`, first playable frame and page time), covered by `perfStats.test.ts` |
| B7 | Per-frame garbage in the hot modes | **done** (dunk, the rig layers) | `lane/rig-perf` (#290: the rig layers write no garbage per frame), `lane/dunk-garbage`, `CharacterAnimator.clipNames` cached (#281) |
| B8 | Mid-play shader compiles cut on phones | **done** | the pre-warm moved mid-play compiles from a median of 14 to 1 per mode (`docs/SHIP-READINESS.md` §1) |
| B9 | Real-phone memory and heat (no tab reload, no thermal throttle over 10 minutes) | **owner-only** | only a device can tell. It is step 8 of the device pass's generic checks ("Ten minutes in one mode": reloads, heat, slowing down), step 11 above |

---

## C. Ops items done

Every item is a step in `docs/OWNER-RUNBOOK.md`; none has been run (2026-12-15). The owner deferred `PROD_DIRECT_URL` and
the netd redeploy on 2026-12-01 ("later"), and C1, C3, C5 and C6 wait on them.

| # | Item | Status | Runbook |
|---|---|---|---|
| C1 | Pending SQL applied to production in dependency order. The preview diff is empty | **owner-only** | §4, §5; `docs/PENDING-SQL.md` (one command); steps 2–3 |
| C2 | `ProgramMessage.readAt` present in production (or confirmed already there) | **owner-only** | §5.2; step 3 |
| C3 | Party-report and creator-inquiry tables exist | **owner-only** | §6; step 3 |
| C4 | Retention cron: secret, `firebase.json` line, Scheduler job, one good run | **owner-only** | §7; steps 4 and 8. `firebase.json` still names only `COACH_STORE_RECONCILE_SECRET` (2026-12-15) |
| C5 | netd redeployed with `party1`. The party works on two phones | **owner-only** | §8, §13; step 5 (deferred "later", 2026-12-01) |
| C6 | Studio-save SQL applied and deployed; live reads verified with the switch off | **owner-only** | §9. PR #373 is merged (`StudioProjectSave` is in `prisma/schema.prisma`; `prisma/pending/2026-10-17-studio-project-save.sql`); the SQL and the deploy are steps 3 and 7 |
| C7 | Feel panel on for the owner (`FEEL_PANEL_ENABLED` + `FEEL_PANEL_USERS`) | **owner-only** | §12 and `docs/PERF-TAB-OWNER-STEPS.md` (the code is merged: `app/api/feel-panel/route.ts`, `lib/flags.ts`); step 6 |
| C8 | The launch-blocking undocumented env vars at their safe defaults. `.env.example` lists them | **done** | `.env.example` lists the operational flags and secrets from `docs/SHIP-READINESS.md` §3.4 with empty/off defaults; `scripts/env-example-tests.ts` (34 checks green, 2026-12-15) guards that those active defaults are present once, that duplicate keys cannot creep back in, and that retired `STRIPE_BOOKS_SECRET_KEY` stays absent |

**Not a launch item:** the Studio-save switch (runbook §9.1). It waits for the Studio itself to open.

---

## D. Legal pages final

The policy files are not edited here. They are only pointed to.

| # | Item | Status | Evidence |
|---|---|---|---|
| D1 | Terms, Privacy and Store Terms are final, with no draft banner | **done** | `lib/policies.ts` (header: "final per the owner's sign-off on 2026-10-07"; `CURRENT_POLICY_VERSION = '2026-10-27b'`, the owner's approved Studio-save additions of 2026-11-21). Pages: `app/terms/page.tsx`, `app/privacy/page.tsx`, `app/store-terms/page.tsx`. Tests: `lib/policies.test.ts`, `tests/legal/*.test.tsx` |
| D2 | Contact details: the legal name, contact email and mailing address print | **done** | `lib/legal/business.ts` (`REAL_MAILING_ADDRESS` set, pinned by `lib/legal/business.test.ts`), `app/support/page.tsx` |
| D3 | What the policy promises, the product does: the 12-month deletion of party reports and creator inquiries | **owner-only** | it needs the retention cron (C4, step 8). The write-time purge only runs when a new row is written |
| D4 | Legal links reachable from the app | **done** | `lib/nav/reachability.test.ts` (no orphan pages), `lib/seo/publicPages.ts` (in the sitemap) |

---

## E. Accessibility basics

| # | Item | Status | Evidence |
|---|---|---|---|
| E1 | Reduced motion: the OS setting is honoured, with an in-app override | **done** | `lib/a11y/reducedMotion.ts` (+ `.test.ts`): no flashes, no camera shake, hit-stop and slow-mo cut to a cue, gameplay timing unchanged. The control is `components/settings/motion-setting.tsx`, on Profile and on every mode's boot splash. About 50 effect sites read it, among them `JuiceKit`, `LightRig`, `DunkReplayCam`, `koReplay`, the crowds and the TV HUD's `use-hud-motion.ts` |
| E2 | Controller in a game: start and play | **done** | `components/games/use-start-wake.ts` (any button starts), `lib/babylon/core/InputBus.ts`, `lib/gamepad-bridge.ts`, the controls screen `lib/ui/controlsScreen.ts` |
| E3 | Controller on the end screen (d-pad, A and B, focus moves to the nearest button) | **done** | `components/games/end-screen/nav.ts` (`spatialNext`) |
| E4 | Controller and remote focus in the menus (the Play shelf, tabs, Profile, sign-in) | **done** (lane/a11y-design, A11-02) | `lib/nav/focus.ts`, mounted once in `components/shell/status-rail.tsx`: d-pad, stick and a remote's arrows move focus with the end card's `spatialNext`, A activates, B goes back; it stands aside on a running mode, the learn feed, the end card and text fields. One cyan focus ring for every keyboard, pad and remote stop (`app/globals.css`). Rig: `scripts/a11y/pad-run.mts` reaches `/play/karate` from `/play` in 9 pad presses, no touch or click |
| E5 | Screen-reader labels and colour contrast on the menus | **done** (A11-01; re-run 2026-12-15) | `scripts/a11y/audit.mts` (WCAG 2.2 AA on the 10 key pages, phone 390 × 844 and desktop 1280 × 800, rules in `lib/a11y/wcag.ts`). Its record: 150 violations → 17 (A11-01), then 0 serious (PLAN-UI-10PHASE P9). Re-run on this tree: **3, all moderate, 0 critical, 0 serious**: "no `<main>`" on landing, signup and education. Fixed here: `app/page.tsx` and `app/signup/page.tsx` are now the page's `<main>` (as `app/login/page.tsx` already was; no visible change). After: **1 moderate**, education's, which is the rig's: `/education` is a redirect to `/learn` since PLAT-P04, so the rig draws an empty page and logs its two `redirect /learn` throws as page errors. `/learn` itself reads 0. No regression against the record |
| E6 | Captions for spoken lines | **done** (audited, A11-04) | `docs/CAPTIONS-AUDIT.md`, `scripts/a11y/captions-audit.mts`: 37 speech sites, every spoken line a player acts on has an on-screen equivalent. Crowd chants (ambient) and live party voice are uncaptioned by design (owner calls in the doc); lesson films need a caption track before the first one ships |

---

## F. Installable PWA

The code-side install pieces are in the tree; the service worker ships off until the owner's device check (F7) and
switch (F8).

| # | Item | Status | Evidence / what is missing |
|---|---|---|---|
| F1 | Served over HTTPS | **done** | Firebase Hosting |
| F2 | Web app manifest (`app/manifest.ts` or `public/manifest.webmanifest`): `name`, `short_name`, `start_url`, `display` (`standalone` or `fullscreen`), `background_color`, `theme_color`, `icons` | **done** | Served as `/app.webmanifest` by `app/app.webmanifest/route.ts` and linked once from `app/layout.tsx`; `lib/pwa/manifest.test.ts` checks names, `start_url`, `display`, colours, icons and content type |
| F3 | Install icons: 192×192 and 512×512 PNG, plus a maskable one | **done** | `public/icons/icon-192.png`, `icon-512.png`, `icon-maskable-512.png` and `apple-touch-icon.png`; `lib/pwa/manifest.test.ts` opens each PNG and checks its dimensions |
| F4 | iOS: `apple-touch-icon` (180×180) and `apple-mobile-web-app-capable` / status-bar style | **done** | `public/icons/apple-touch-icon.png`; `app/layout.tsx` sets `metadata.appleWebApp` and links the apple touch icon from `<head>` |
| F5 | `theme-color` and an explicit `viewport` export (`viewport-fit=cover` for the notch) | **done** | `app/layout.tsx` exports `viewport` with `themeColor: THEME_COLOR`, and `lib/pwa/manifest.test.ts` pins the theme colour to `--fel-bg`. `viewport-fit=cover` is intentionally not set until the home-screen device pass, so pages are not moved under the notch early |
| F6 | A service worker. At minimum an offline fallback page. Optionally, cache the shell and the big static assets | **done** (in code, off by default) | `components/pwa/sw-register.tsx` registers `/sw.js` only when `NEXT_PUBLIC_SW_ENABLED=1`; `lib/pwa/sw.test.ts` pins the kill switch and `.env.example` default, and `tests/pwa/sw-routes.test.ts` proves navigations use the network with `/offline.html` fallback, hashed Next static is cache-first, pose assets are stale-while-revalidate, and pages/API/Stripe are never cached. Switching it on is F8 |
| F7 | Tested from the home-screen icon (standalone): canvas size, orientation, audio unlock, the back gesture | **owner-only** | only a phone can tell. The instrument is now in `docs/DEVICE-TEST-CHECKLIST.md`, "From the home-screen icon" (added 2026-12-15; step 12). Standalone removes the browser bar, which changes the viewport the harness fits (`game-surface.css`, `consoleView`) |
| F8 | The service worker switched on in production | **owner-only** | `NEXT_PUBLIC_SW_ENABLED=1` in the deployment environment, a rebuild and a deploy, only after F7 passes (step 13). A rebuild-and-deploy decision, not code |

---

## G. TV and big screen

| # | Item | Status | Evidence |
|---|---|---|---|
| G1 | Landscape is "console view": a full-bleed stage, the HUD scaled by screen height, a 5% title-safe frame for overscan | **done** | `lib/ui/consoleView.ts` (+ tests), `app/game-surface.css` |
| G2 | Every Babylon game host uses the shared TV HUD (10-foot type, safe frame) | **done** | `HudFrame` in all 21 `components/games/*-babylon.tsx` hosts (counted 2026-12-15: 21 of 21; `components/games/tv-hud/**`) |
| G3 | A TV-browser host page and phone controllers | **done** (in code) | `/host?mode=<id>` (`app/host/page.tsx`, a thin host stage), phone pads at `/controller/[code]`, the couch room at `/play/party`. Production needs `CONTROLLER_LINK_KV_*` (runbook §8.3; step 6) |
| G4 | Screen-mirroring lag compensation (AirPlay, Chromecast) | **done** | `lib/controller-link/tvMode.ts`: 1.35× timing windows when mirrored. Detection suggests it and the player chooses |
| G5 | Remote or pad navigation of the menus on a TV browser | **done** (A11-02) | same as E4: a remote's arrows and Back keys (LG 461, Tizen 10009) drive `lib/nav/focus.ts` |
| G6 | A real TV test: a TV browser on `/host`, and phone-to-TV mirroring of a mode | **owner-only** | `docs/DEPLOY-CHECKLIST-PARTY.md` §4 has the five-minute test. It is not recorded as run against production (step 14) |
| G7 | Text legible from a couch on the non-game pages (shelf, end screen) | **done** (menus and end screen; owner call 10, 2026-12-15) | **Menus** (A11-05): `lib/design/couch.ts`: with a pad or remote on a big sideways screen (or Account → Big-screen menus: On) the page column zooms like the HUD, 2.25× at 1080p. Rig: every text run on `/play` ≥ 24.8 px at 1080p (was min 9 px, 62 runs under 24). **End screen** (owner call 10, "fix it now", `lane/launch-calls-1215`): `app/globals.css` "COUCH END SCREEN" gives the panel body and every label under 1em a floor of 2.3vh (24.8 px at 1080p) under `html[data-fel-couch]` only. Rendered on `/dev/end-screen` at 1920 × 1080 (win, levelup, record, loss): text runs under 24.8 px went from 48–60 to 0, smallest from 16.7 px to 24.8 px; the panel still fits (top 54, bottom 1026, nothing new scrolls the panel). Trade-off: the larger footer and wrapped reward tiles push more of the rewards column (season and mastery cards) and the left column's chips below its existing scroll fold on the busiest card (levelup). Phones, laptops and touch are unchanged. Confirm on a real TV in step 14 |

---

## H. Analytics and diagnostics in place

| # | Item | Status | Evidence |
|---|---|---|---|
| H1 | First-party analytics: batched, `sendBeacon` on unload, stored in `AnalyticsEvent`. No third-party trackers | **done** | `lib/analytics.ts`, `app/api/analytics/route.ts`, `lib/analytics-server.ts` |
| H2 | Game diagnostics leave the browser: `game_diag` kinds `frame`, `ident`, `clip`, `cam`, `context`, `load`, `fps`, `ttfp` (load failures, the stall watchdog, render watchdog, pre-warm cap hits, frame-rate windows and successful first playable timing) | **done** | `lib/babylon/core/diag.ts` (rate limit: once per 10 s per kind). Babylon senders: `ModeHarness.ts`, `FrameGuard.ts`, `CameraDirector.ts`, `playerIdentity.ts`, `clipRegistry.ts`, `perfStats.ts`. Non-Babylon GameShell surfaces (Music/Groove Academy, Acting/The Read, Hang Time/IRL) and Story mount `components/games/page-diagnostics.tsx`, which sends DOM first-frame and FPS summaries without raw user-agent or GPU strings (`lib/game-diag/pageStats.test.ts`) |
| H3 | `game_diag` can be read back | **done** (it needs `admin`, H10) | `GET /api/admin/diag?hours=N` (`app/api/admin/diag/route.ts`): grouped by kind and mode, plus the last 50 lines. Admin only (runbook §12). The read-only SQL is in `docs/DEVICE-TEST-CHECKLIST.md` |
| H4 | Client crashes are reported | **done** (logs only) | `components/reliability/global-error-boundary.tsx` → `POST /api/telemetry/crash` → a `[FEL-CRASH]` server log line. These are **not** in the database, so `/api/admin/diag` does not show them. Read with `gcloud logging read` (runbook §11.3; A6) |
| H5 | A real phone's frame rate is reported | **done** | `lib/babylon/core/perfStats.ts` sends anonymous `fps` detail lines from live play windows, mounted by `ModeHarness.ts`; `lib/babylon/core/perfStats.test.ts` covers report shape, pause/hidden filtering and page caps |
| H6 | A successful load's time is reported (a denominator for cap hits and timeouts) | **done** | `perfStats.ts` sends `ttfp` once per mount with READY time, start-to-first-frame, first-frame work and page time, including abandoned mounts (`left=`); covered by `perfStats.test.ts` |
| H7 | Admin dashboards: metrics and the funnel | **done** (they need `admin`, H10) | `app/admin/metrics/page.tsx`, `app/admin/funnel/page.tsx`, `app/coach/admin/page.tsx` |
| H8 | Liveness endpoint | **done** | `/healthz` (`app/healthz/route.ts`) and `/api/health` (`app/api/health/route.ts`, no dependencies, reports the revision) |
| H9 | An uptime monitor watches `/healthz` and alerts you | **owner-only** | none is recorded in the repo. The Cloud Monitoring uptime check is yours to set up (step 16): an outward-facing sign-up |
| H10 | The owner's account can read H3 and H7 | **owner-only** | it needs `User.role = 'admin'` (runbook §12; step 9). `owner` does not pass `requireAdmin()` |

---

## Evidence (2026-12-15, `lane/finish-p7`)

Saved outside the repo, in the lane's scratchpad (`/tmp/claude-0/s/588657014458/scratchpad/finish-p7/evidence/`):

- `b1-sweep/`: the phone sweep's raw lines (`_perf-sweep.mts`, both profiles) for the 15 new B1 rows and the two Velocity
  Kart runs (B2).
- `a3-phone/`: the phone page-error sweep (`scripts/probes/finish-p7/errors.mts`, 390 × 844, DPR 3, touch), one line
  per mode, and screenshots.
- `a4-desktop/`: the desktop page-error sweep (1280 × 800, DPR 1), one line per mode, and screenshots.
- `a5-skinning/`: the SKINNING STALL check (A5): the desktop runs with each skeleton's bone and node movement, and the
  phone runs with the body merge off.
- `e5-a11y/`: `scripts/a11y/audit.mts` before and after the landmark fix (E5), with its run logs and screenshots.

The rigs are in the repo: `scripts/probes/finish-p7/run.sh` (one gate hold: it serves the static zone page on :3967),
`errors.mts` (page errors while loading and playing a mode), and `fold.mts` (folds sweep lines into new
`mobileBudget.json` rows by the table's rule).

_How this was checked: every file and test named in a row on the tree above (each path re-checked to exist on
2026-12-15); `scripts/mode-list-check-tests.ts`, `scripts/perf-budget-tests.ts`, `scripts/env-example-tests.ts` and
`scripts/mobile-budget-tests.ts` run on it; the rigs named under "Evidence" for A3, A4, B1 and E5. Nothing was run on
a device, against production, or on a TV._
