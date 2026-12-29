# The quality plan: from "built" to "looks finished" (audit and plan, 2026-12-26)

**Owner, 2026-12-26:** "Audit and assess what's built. Make a plan to make what's been built outperform the competition by having
better design and structure and make it look more polished. Basically another visual pass and making sure everything looks quality
vs boo boo vibe coded game. The new models definitely are a step in the right direction. Keep prioritizing quality."

This file is the audit and the plan. **No app code was changed.** The only new files are this one and two read-only probes in
`scripts/probes/quality-audit/`. Read on `claude/bold-mayer-in5glq` at `f4adb2ae`.

It does not redo the visual passes of 2026-12-25 (HUD overlaps, Closet, Studio, movements, exercises): those look at single faults.
This one looks at **design and structure**: why the whole thing reads as many builds instead of one product.

---

## 1. One screen

**The five things that most make it look unfinished today**

1. **Every page is styled by hand.** There is a design system, and the pages mostly do not use it: 13 % of colour classes go
   through the tokens, 3 % of sized text goes through the type scale, and there are 1,642 hand-made buttons against 65 files that
   use the button kit. Page titles come in 70 different styles.
2. **A new player meets closed doors.** Seven books that all say "Opens soon", a card shop where every card is "NOT ON SALE YET",
   a Marketplace that says "PREVIEW — listings stay in this browser", Kitchens "NOT LIVE YET", classes "Not on sale yet", squads
   "coming soon", the ladder "Prizes paused". Each is honest. Together they say "under construction".
3. **Too many places, with overlapping names.** 236 pages. Six shops and three currencies. Three different things called "Arena".
   The Play page opens with one big button, eight chips and seven shelves; the "All modes" page is nine phone screens long.
4. **Outside basketball, many game worlds are flat.** Free Run is blue and purple boxes, Surf is flat cyan water, Big Air is blank
   white, Spot the Scene is an empty floor, Aero Aces is a brown wall. The shared look that fixed this is on in 11 modes; about
   19 still wait.
5. **Creatures and foes are stand-ins.** The people look like people. The partner, every story foe and both bosses are still
   built from code shapes, next to a 65-bone dragon that no mode shows. The art has been asked for and has not arrived.

**The five things that already look strong**

1. **The basketball courts at Venice** (1v1, 3v3, 3-Point, the Dunk): light with a direction, a real place, players you can read.
2. **The landing page and the Play, Train and Profile heroes:** one photo, one headline, one button. They read as a brand.
3. **The people:** 24 rivals, the player kit, the coach and the crowd share one skeleton and 313 clips, with a face rig.
4. **The in-game HUD system:** all 21 game hosts are on the one shared TV HUD, held there by a test.
5. **The guard rails:** 239 test suites, 2,703 unit test files, a test that no page is orphaned, a test that the HUD stays on the
   system, a picture check for the shared look. Few games this size have them. The plan below reuses them.

**The honest one-line answer.** The engineering is ahead of the design. The fix is not more features: it is one frame, one voice
and one standard, applied to everything that already exists, with a check that stops each from sliding back.

---

## 2. What you said you are building

The brand line, confirmed 2026-12-17 (`docs/OWNER-DECISIONS.md:2363`): "A free game you play first, then train for real, built by
pro dunker Elijah Bonds. Hopeful, warm and street-real; winning means lifting others up; kid-safe, every body welcome; no ads, no
copied games, no health promises."

| Pillar | The promise, in your words | Where |
|---|---|---|
| The platform | A learning site × a coaching tool × the game × a strength-training app, for movement people, teachers, musicians, coaches, athletes and gamers | `docs/PLATFORM-ROADMAP.md:3` |
| The finish line | "Feels like a top game": smooth on phones; controls and movement; looks finished; sound and juice | `docs/PLAN-FINISH-10PHASE.md:13-17` |
| Basketball | Beat the top basketball sim on play and on courts; 1v1, 3v3 and online 5-on-5 at "Evolution Rec" | `docs/OWNER-DECISIONS.md:2761`, `:2848`, `:2878` |
| Combat | Beat the top arena fighter: chase dash, strike clash, beams, a rival who strings moves | `docs/OWNER-DECISIONS.md:2766` |
| Open world | Beat the top open-world city game: "the most interactive world", every mode and feature a place in Lanternside | `docs/WORLD-LOCATIONS-SPEC.md:6-9`, `docs/OWNER-DECISIONS.md:2769` |
| Story | Beat the top action-RPG story: "rising through the game", hopeful, "the court was escape and freedom", winning is "lifting others up"; continents and planets from Chapter 3 | `docs/OWNER-DECISIONS.md:824-856` |
| Partner | A creature you raise that grows as you train; Kaelor's frame as every species' last, flying stage | `docs/OWNER-DECISIONS.md:2548` |
| Fitness | Real measurement tied to play: vertical, movement screen, jump tests, the Mirror; "estimated engagement", never clinical | `docs/AGENT-OPERATING-RULES.md:22` |
| Coaching and camp | Coaches run clients in the app; the 8-week Camp | `docs/CAMP-BLUEPRINT.md:7-9` |
| Creator economy | Creator Cards, a marketplace, books, Kitchens, player-made games and monsters | `docs/SPEC-PASSION-PIPELINES.md`, `docs/OWNER-DECISIONS.md:2817` |
| Nexus | "Make sure my engine Nexus is the best editor/game developer in the world and creates my app with it" | `docs/NEXUS-STUDIO.md:3` |
| The look | "Console grade": faces and skin; hair and cloth motion; light and materials; living places | `docs/OWNER-DECISIONS.md:1038-1039` |
| The screens | "It still feels cheap to me" (2026-10-27); every screen clear, finished, fast and trustworthy | `docs/PREMIUM-UI.md:3`, `docs/OWNER-DECISIONS.md:309-311` |

The full list of 226 documents, with titles and dates, is in the evidence folder (`doc-inventory.md`).

### Documents that disagree (the newer one wins)

| Older | Newer | What to do |
|---|---|---|
| `FEL_STORY_MODE_SPEC.md` (says "Source-of-truth": a 2D canvas story, five chapters gated by PRQ, "The Nexus Initiative"). It sits at the repo root and in the app folder, as .md, .docx and .pdf | `docs/ADVENTURE-PLAN.md` (2026-10-06), "Adventure REPLACES Story" (2026-10-20), "Archive: The Nexus Initiative" (2026-12-17, B21) | Mark it superseded at the top. It still claims authority |
| `docs/STORY_SPINE_DRAFT.md` (rival "Vane", "The Circuit", flight as a late gate) | The December story (Stonerise, Stormside, Greyside, The Timekeeper, Dez; flight across continents and planets from Chapter 3) | Mark it a draft that was not taken |
| `STYLE_GUIDE.md` (DM Sans, Plus Jakarta Sans, light and dark themes, `bg-primary` tokens) | `lib/design/type.ts` and `tokens.ts` (2026-10-25/27: Barlow Condensed and IBM Plex, `fel-*` tokens, dark only) | Rewrite it from the code. An agent that reads it today builds the wrong look |
| Repo-root `MASTER_MODE_LIST.md` (hand-written, 18 modes) | `FEL-full-app/MASTER_MODE_LIST.md` (generated: 41 registered, 30 enabled) | Remove the root copy or point it at the generated one |
| `FEL_FUTURE_FEATURE_ROADMAP.md` (2026-08-27: four big features "gated behind v1.0 ship") | The Sanctuary, Learn and the Game Boy shelf were built before any ship | Mark it history |
| `docs/PLAN-FINISH-10PHASE.md` (2026-12-03: scope is basketball, the Sanctuary, Story and Venice; then launch) | 2026-12-07 to 12-25: a twelve-district city, 5-on-5, four combat items, four open-world items, creator stories and a monster maker | Not an error, but the finish line moved four times in three weeks. See decision 13 |
| `docs/README.md` ("there were 123 documents", split into current and history) | 179 files in `docs/`, about 55 more at the repo root, many twice | Decision 12 |

---

## 3. What is actually built

Checked against the mode registry, the page folders, `lib/flags.ts`, the 926 feel-panel knobs and the nav tests.

| Promised | State | What a player reaches today |
|---|---|---|
| Sports and arcade games | **Built, on.** 41 modes registered, 30 enabled | Play → seven shelves (Hoops 5, Combat 5, Board 4, Racing 4, Field & Court 8, Party 4, Craft 3) |
| Basketball 1v1, 3v3, 3-Point, Dunk, Dunk Duel | **Built, on**, the most finished part | Play → Hoops. Six court locations |
| 5-on-5 at Evolution Rec | **Partly built, off** (`hoops.fiveOn` 0). Ten humans wait on the game-server redeploy, which is yours | Nothing yet |
| Combat (Karate horde, Karate VS, Mixed Combat, Showdown, Duel) | **Built, on.** The four new items of 2026-12-25 were not checked by this audit | Play → Combat |
| Story (the Adventure) | **Built, on.** Chapter 1 and Chapter 2 (`story.ch2` 1 on this branch). Later chapters not built | Play → the Story door |
| The old story (The Nexus Initiative) | **Built, archived** on purpose | By link only |
| The city, Lanternside | **Built, on** (`city.shellOn` 1). Off: the city clock, weather, seeing your party | Play → the Lanternside chip |
| Venice hub, the Coast | **Built, on** | Play → Venice Beach |
| The Sanctuary | **Built, on.** Alignment and the apex form are off by your call | Play → The Sanctuary |
| Physics Arena | **Built, on, frozen.** Soccer 3v3 off until lighter models exist | Play → Physics Arena |
| Battle Royale | **Built, dev-only**, unlisted | Nothing |
| Fitness | **Built, on:** daily drill, vertical, movement screen, jump tests, readiness, sprint, bar speed, the Mirror, about 968 exercise loops. Several are 18+ | Train tab |
| Programs and the plan builder | **Built, on** | Train → Build my program |
| Coach platform | **Built, mostly off.** Waits on email, payments and policy text, all yours | Train → Coaching shows "No program yet" |
| Learn, the Playbook, Camp | **Built, on** | Train → Learn, Camp |
| Creator Cards | **Built; the shop sells nothing** (every card "NOT ON SALE YET") | Profile → Card collection |
| Marketplace | **Built as a preview**, no checkout | Profile → Marketplace |
| Books | **Built, shop off** | Profile → Books: seven titles, all "Opens soon" |
| Kitchens | **Built as a preview** ("NOT LIVE YET") | From Train |
| Party chat and online play | **Built.** Parties wait on the server redeploy; online 3v3 has not had its two-phone test | Play → Party chat says so |
| Nexus Studio | **Built, held:** unlinked and behind a switch until you say ship. The Hub link was built this week | Nothing (you, by address) |
| Player-made stories and the monster maker | **Not built** (decided 2026-12-25) | Nothing |
| Continents, planets, your own ship | **Not built** (Chapter 3 onward) | Nothing |
| Console-grade creatures | **Not built.** Code stand-ins that now walk and grow; the art list is waiting | Stand-ins |
| One finished player body (`art.heroOne`) | **Built, off**, waiting for your look | Nothing |

Built with no place in the early vision documents, each with its own later spec: the Physics Arena, Kitchens, group booking, the
book shop, the Game Boy shelf.

---

## 4. Why it reads as unfinished: the evidence

Pictures named here are in the evidence folder (section 10) or in the earlier passes' folder.

### 4.1 The map

- **236 pages.** Play owns 69, Train 60, Profile 32; 75 are public, legal, admin or developer pages. Three tabs and 22 small
  "doors" under them (`lib/nav/doors.ts`). The tab bar itself is clean.
- **The same job lives in several rooms.**
  - Shops: Coin Store, Creator Card Shop, the Creator Cards storefront, Marketplace, Books, the Shard Store link and Pro.
  - Making things: Create, Creator Hub, Closet, Card collection, Edit profile, the music room, the Studio.
  - "Arena": the Practice Arena (`/arena`), the Versus Arena (`/multiplayer`) and the Physics Arena (`/play/arena`).
  - Training: Train, Training, Workout, Coaching, Camp, Groups, Squads, Sessions, Program.
  - Finding a game: the Play shelves, All modes, Venues, and walking there in Venice or Lanternside.
- **Length.** On a phone "All modes" is 7,504 px tall (nine screens), Profile 4,367 px (five), Train 2,888 px, Play 2,585 px.
- **Back.** 36 different "Back to …" wordings; 53 files draw their own back arrow. Train's sub-pages place the control three different ways (seen:
  `screens-phone.png`, progress / readiness / jumps).
- **No shared waiting or failure screen.** 201 non-developer pages, 0 `loading.tsx` and 0 `error.tsx`. On the test rig `/story`
  and `/wallet` drew a blank page (seen: `sheet-first-run-screens.png`, `sheet-secondary-screens.png`). Not proven on the live site.
- **Launch to playing.** Landing → Play now → birth date (year, month, day, Continue; or "Play without saving") → the Dunk's start
  card → Tap to start. About six presses. That is short and good. A signed-in player choosing any other game: Play → open a shelf →
  pick a game → start card → Tap to start, four presses, past up to sixteen choices on the first screen.

### 4.2 The design system exists; the pages are not on it

Measured by `scripts/probes/quality-audit/token-inventory.mts` over 1,056 screen files (`token-inventory.md`).

| What | Through the system | By hand |
|---|---|---|
| Colour classes | 1,195 `fel-*` token classes (**13 %**) | 2,439 one-off colours and 5,446 "white at N %" classes; 4,422 hex values in the files, 457 different ones |
| Text sizes | 181 uses of the type scale's roles (**3 %**) | 2,617 raw pixel sizes (32 different sizes) and 3,238 Tailwind steps |
| Buttons | 65 files import the kit | 1,642 hand-made `<button>` elements |
| Page titles | the kit's header in 4 files | 126 files with their own title, **70 different title styles** |
| Typewriter face | allowed for columns of numbers | 730 uses, most as labels and controls tables |

Fair to say: most raw sizes are on-scale values written by hand (12 px 1,610 times, 16 px 342), so the sizes are closer than 3 %
suggests. The off-scale ones (13, 12.5, 15, 13.5, 18, 22 and 21 px) are about 360 uses.

Furthest from the system: the game hosts (`components/games`, 1,556 hex values, 4 token classes), `app/play`, the Party, the Jump
tests, the Closet, the old Cell studio shell. Closest: Coach, Groups, Profile.

**Screens that break the look outright** (seen in `sheet-secondary-screens.png` and `screens-phone.png`):
- **Marketplace** is amber and lives in `lib/babylon/marketplace/MarketplaceHub.tsx` with inline styles, not the app's classes.
- **Kitchens** is amber with an orange legal block.
- **Practice Arena, Versus Arena and Mastery Ladder** use a two-colour all-caps title over typewriter body text.
- **Team, Press and Media kit** use a third header and yellow buttons.
- **The top bar** shows three unlabelled money chips reading 0 · 0 · 0 and wraps onto a second row under the logo on a phone.

### 4.3 Words

`scripts/probes/quality-audit/copy-scan.mts` lists candidates (`copy-list.md`): 28 "not live / coming soon" lines, 13 visible
`[PLACEHOLDER]` marks (the Coast, the city, Venice; yours to name), 11 lines of system talk.

- **Build-log voice:** "First-party cards. Server-authoritative wallet." (`components/shop-view.tsx:92`,
  `components/cards-view.tsx:257`); "PREVIEW — listings stay in this browser. BUY and the ✦ Cell tools are locked until wallet sync
  is live" and "nothing listed yet — the SELL floor awaits" (`MarketplaceHub.tsx:180`, `:199`); "No rewards recorded for this run."
  (`components/games/end-screen/end-screen.tsx:581`); "3D isn't available on this device." (Profile, seen on the rig).
- **Initials a new player cannot know:** "PRQ — · NOT MEASURED", "LC", three coin icons with no names. In the screens' code:
  coins 212 times, PRQ 137, LC 58, Lab Credits 55, XP 52, Shards 22.
- **Tone against the brand.** A first karate run ends on "PERFORMANCE GRADE **F**" (seen: `fixes/B-hud-upright-audit.png`,
  karate-60s). The brand line says "never shaming a body or an effort".
- **Controls as a terminal table:** "LEFT PAD MOVE · TAP SCREEN · HOLD SHOOT" in a typewriter face on every start card.

### 4.4 The first five minutes, screen by screen

| Step | Picture | Verdict |
|---|---|---|
| Landing | `sheet-first-run-screens.png` | **Strong.** One photo, one promise, one button. The eyebrow "SEASON 1 · GOLDEN HOUR" sits on the bright part of the photo |
| Birth date (`/try`) | same | Clean. The header wraps: logo, "GUEST · NO ACCOUNT NEEDED" and QUIT crowd one row |
| The Dunk's start card | `fixes/B-hud-upright-audit.png`, dunk-30s | **Busy.** Title, start, "Play with your body", a controls table, then location and ball chips below the fold. A first-timer needs one button |
| First dunk | same, dunk-60s | The place looks good. A hint pill and a controller pill stack over the backboard (the controller pill is dev-only) |
| End screen | `fixes/B-hud-sideways-true-css.png`, end-win | Rewards read well. Six actions compete: Play again, the weekly challenge, All modes, Home, Challenge a friend, Share proof. Sideways the tray takes 36 % of the height |
| Welcome | `sheet-first-run-screens.png` | Good: "Your first dunk" and five tiles. The page ends a third of the way down, and the tab bar floats mid-screen on the rig |
| Play | same | The hero is strong; then one button, eight chips and seven shelves. No clear "do this next" |
| Train | `sheet-secondary-screens.png` | **Strong.** One drill, one button, then a tidy list |
| Profile | same | Five screens long. The first is a grey figure, "NOT MEASURED" and "PRQ" |

### 4.5 In the game

Seen in `sheet-in-game-every-mode.jpg` (the one-look audit frame, one picture a mode, phone upright).

- **At the bar:** 1v1, 3v3, 3-Point, the Dunk, Dunk Duel, Karate VS; tennis, football and golf after the shared look.
- **Close:** Karate horde, Volleyball, Velocity Kart, Brain Brawl, Showdown, Mixed Combat, Snowboard.
- **Not finished:** Free Run (flat boxes), Surf (flat water, a yellow smear for a sky), Big Air (blank white), Dance (a blank strip
  and a flat magenta stage), Carnival (blank panels), Aero Aces (a brown wall behind the planes), Spot the Scene (an empty floor),
  Skateboarding (an empty tan lot in this frame).
- **HUD.** One system, a real strength. What still differs from mode to mode is the moment text: a green pill ("STRIKE THREE —
  YOU'RE OUT"), yellow pills, cyan banners, typewriter hints, each drawn by its own host.
- **Start cards.** The start button is a different colour in each mode (cyan, orange, green, lavender, peach).
- **Sound.** Recorded sound exists for hoops (24 files) and the six dance songs. Other modes use built sounds. Not heard by this audit.

### 4.6 Models, by standard

Counts from `docs/MODELS-PASS-AUDIT.md` section 2 and the files (`model-inventory.md`). Seen in `models.png`.

| Standard | Who | Count |
|---|---|---|
| **The new standard** (real mesh, the shared skeleton, 313 clips, a face) | the player kit (2), the coach, the forge rivals, the crowd | 2 + 1 + 24 + 5 |
| **A finished creature nobody sees** | the ride dragon: 65 bones, 8 clips, 3 detail levels | 1, in no mode |
| **Waiting for your look** | one finished 1v1 player, clothes modelled in (`art.heroOne` 0) | 1 |
| **Code stand-ins** | the partner (3 species × 3 stages), the Coast's 4 creatures, 5 foe types, the Glints, Stonebanner, the Stillwarden, Chapter 2's storm foes, the Downpour, Dez | about 30 bodies |
| **Proposals only** | Kaelor's four finishes as art, the owl and the fox | — |
| **Faults on the good ones** | crowd shirts print their words mirrored; the leg sleeve is a flat half-cone; the headband is a straight bar; the guest's hair leaves a bald patch; feet so close the shoes merge | seen |
| **Props** | 81 small prop files, 28 map files, 12 vehicles, 19 scans | fine as set dressing |

### 4.7 Structure that slows polish

Numbers in `code-structure.md`.

- **Three giant game files.** The Dunk 5,827 lines, 3v3 5,087, 1v1 4,659. The 3v3 file is 468 KB: its longest line is 2,835
  characters, 251 lines are over 200, and it has 170 imports. A small look change there is a risky edit.
- **Copies.** 1v1 and 3v3 share 549 identical code lines (23 % of the smaller). Karate VS and Mixed Combat share 57 %. Showdown and
  Duel share 41 %. A fix in one does not reach the other.
- **926 switches** in the feel panel, 423 of them basketball. Each was right to add. Nobody has retired the settled ones.
- **Three generations of game hosts.** Beside the 21 current hosts sit 44 older ones (2D canvas and an earlier 3D library). Eight
  are imported by nothing. The older library is still installed. `assumption:` the rest are fallbacks.
- **Documents.** About 235, with the stale ones in section 2 still reading as rules.

---

## 5. The bar, by pillar

Principles only. Nothing of any other game is named, copied or echoed.

| Pillar | What the best do in design terms | FEL today |
|---|---|---|
| Basketball sims | One broadcast voice from menu to replay; the player's own character is the star of every screen; light and materials make the court a place; a first game within a minute | **Level** on the Venice courts' look and on speed to the first game. **Below** on faces up close, cloth, crowd life and a menu that feels like the game |
| Arena fighters | Every hit has weight: a pause, a shake, a flash, a sound. Meters are few and huge. The character select is a show | **Level** on systems (bars, supers, slow-motion finishes). **Below** on stages and on fighters that look like one cast |
| Open-world city games | The city is the menu; a map and a waypoint mean you are never lost; people react; nothing is a blank box | **Below**: Lanternside exists and every door works, but much is code-built blocks with "dark arches". The map and waypoints are approved and not built |
| Action-RPG stories | A companion you care about, staged scenes, bosses whose look tells their story, one art direction | **Above** on heart: the story is yours and its words are approved. **Below** on the cast: the bosses and the partner are stand-ins |
| Fitness apps | One thing to do today; huge type; a number that moved; calm colour; never a wall of text | **Level** on the Train page and the daily drill. **Above** on measurement from a phone camera. **Below** on the Profile page |
| Creator platforms | One store, one wallet, one clear way to make and publish; closed things are simply absent | **Below**: six shops, three currencies, most of it shut. The Studio is **above** in power and is hidden |

**Where FEL can win outright.** No install and playing within a minute, from a link. Fitness that feeds the game and a game that
sends you to train: nobody at the top has both. One profile across play, training and coaching. Kid-safe with no ads. A studio in
the same product, so players become makers. Those wins are structural. They read as wins only when the surface is finished.

---

## 6. The backlog

Size: S up to a day, M two to five days, L one to two weeks. Risk as the operating rules name it. "You" means the item needs the
owner; "go" means an agent can just do it, flagged.

### P0: the things a visitor notices in the first minute

| # | What the player sees today | Done looks like | Where | Size | Risk | You or go |
|---|---|---|---|---|---|---|
| Q1 | Page titles in 70 styles; three header families (`screens-phone.png`) | Every page uses one of three headers from the kit (hero, page, sheet). A scan test fails on a hand-made title outside `components/ui/fel` | 126 files with a title; `components/ui/fel/hero-header.tsx` | L, mechanical | LOW | go |
| Q2 | Colours by hand: 13 % through the tokens | 90 % on the pages (game hosts in phase 3). The count of hex values and "white at N %" classes can only fall. No colour changes on screen: the tokens carry the same values | `app/**`, `components/**` | L, mechanical | LOW | go |
| Q3 | Marketplace and Kitchens in amber, in another voice | Both on the app's card, type and buttons. The legal paragraphs keep every word. The shop talk is rewritten in the brand voice | `lib/babylon/marketplace/MarketplaceHub.tsx`, `components/kitchens/*` | S | LOW | go; you approve the new lines |
| Q4 | The top bar: three unnamed chips "0 0 0", two rows on a phone | One row at most 56 px tall at 390 px wide. A chip shows only once you hold some of it. Each has its name | `components/shell/status-rail.tsx` | S | LOW | decision 4 |
| Q5 | Play opens on 16 choices; All modes is nine screens | First screen: one main button and at most four others. All modes at most four screens, as picture tiles | `components/shell/play-shelf.tsx`, `app/modes` | M | LOW | decision 6 |
| Q6 | Start cards: a typewriter controls table, options above the fold, a different button colour each mode | One start card: title, one start button, the controls as a small picture of the pad or screen, "Options" folded. No typewriter face. One button colour | `components/games/boot-splash.tsx`, `controls-panel.tsx` | M | MEDIUM (every mode) | decision 7 |
| Q7 | About 19 modes with flat worlds (`sheet-in-game-every-mode.jpg`) | Every enabled mode passes `scripts/one-look-check-tests.ts`, in batches, each with phone upright, phone sideways and desktop pictures and its phone budget held | `lib/babylon/scene/oneLook*.ts`, the modes' venues | L | MEDIUM | go (you said "I say yes" on 2026-12-24) |
| Q8 | The partner, foes and bosses are code shapes (`models.png`) | The partner's nine bodies, five foe types and Chapter 1's two bosses arrive as real rigged files through the creature loader, at the dragon's standard. Until then `art.growthReads` goes on once its pictures are taken | `lib/babylon/adventure/world/*`, `lib/sanctuary/*`, `docs/ART-BRIEF-*.md` | L | MEDIUM | you: the art (decision 8) |
| Q9 | The player's kit: flat sleeve, bar headband, bald patch, crumpled shirt | Either `art.heroOne` is approved and rolled out, or the four faults are fixed on the kit. No accessory that fails a close-up ships on by default | `public/models/kits`, `CharacterLibrary` | M | MEDIUM | you: look at the hero-one pictures |
| Q10 | Blank page while something loads or fails | One branded waiting screen and one "something went wrong, go back" screen for each tab and at the root. A test fails if a tab has neither | `app/**/loading.tsx`, `error.tsx` (new files) | S | LOW | go |
| Q11 | Build-log voice, unexplained initials, an F on a first run | The copy scan finds 0 lines of system talk on player pages. PRQ and Lab Credits are spelled out where first met. No letter grade below C in a player's first three runs | `copy-list.md` names every line | S | LOW | go; decision 5 for the grade |
| Q12 | Eight or more closed rooms on the menus | A room that sells or does nothing yet is off the doors and reached by link only, as `/workout` and `/live` already are. One short "What's next" page lists them | `lib/nav/doors.ts`, `lib/nav/reachability.test.ts` | S | LOW | decision 1 |

### P1: the things a player notices in the first week

| # | Today | Done | Where | Size | Risk | You or go |
|---|---|---|---|---|---|---|
| Q13 | Six shops, three currencies | One Store with tabs. Every price, legal line and checkout stays exactly as it is | `/store`, `/shop`, `/cards`, `/market`, `/press` | M | MEDIUM (money pages) | decision 2 |
| Q14 | Three "Arenas" | Three different names | labels only | S | LOW | decision 3 |
| Q15 | 1,642 hand-made buttons | Every page outside a running game uses the kit; at most three button looks a page, by the premium-ui scorer | `components/ui/fel/primary-cta.tsx`, `chip.tsx` | L, mechanical | LOW | go |
| Q16 | About 360 off-scale text sizes; 730 typewriter uses | 0 off-scale sizes. The typewriter face only where columns of numbers must line up, by an allow-list | `lib/design/type.ts` | M | LOW | go |
| Q17 | Moment text differs by mode | Every "big moment" line goes through the HUD kit's banner; the hosts draw none of their own | `components/games/tv-hud/banner.tsx`, the 21 hosts | M | MEDIUM | go |
| Q18 | End screen: six actions | One main action and two others; the rest under "More". Sideways the tray is at most a quarter of the height | `components/games/end-screen/end-screen.tsx` | S | LOW | go |
| Q19 | Recorded sound only in hoops and dance | Each enabled mode has a place bed, a hit and a win sound that are recordings or a rich build, at one loudness | `public/audio`, `lib/babylon/audio` | M | LOW | decision 9 |
| Q20 | 36 "Back to" wordings | One back control in the page header, one rule: back goes up one level | with Q1 | S | LOW | go |
| Q21 | Profile is five screens | First screen: your athlete, this week, one next step. The rest in tabs | `components/profile-v2/*` | M | LOW | go |
| Q22 | Desktop pages use the left third (`screens-desktop.png`) | The tab pages use a 12-column layout from 1280 px up | `components/shell/tab-page.tsx` | M | LOW | go |

### P2: structure, so the next pass is cheap

| # | Today | Done | Where | Size | Risk | You or go |
|---|---|---|---|---|---|---|
| Q23 | Lines up to 2,835 characters in the big modes | No line over 200. A formatting-only change, proven by identical test counts and identical headless results | the three hoops modes | S | LOW | go |
| Q24 | 1v1 and 3v3 share 23 % as copies; the fight modes 41–57 % | The shared parts live in one module each. Identical results on the existing simulations before and after | `lib/babylon/modes/*`, `core/BasketballCore.ts` | L | **RIG-ADJACENT** | decision 10 (sign-off first) |
| Q25 | 926 switches | Switches you have seen and kept are retired in signed batches | `lib/feel-panel/knobs.ts` | M | MEDIUM | you, by batch |
| Q26 | 44 older game hosts, 8 unused | The unused ones removed; one written rule for the rest | `components/games/*-3d.tsx`, `*-game.tsx`, `components/three` | M | MEDIUM | decision 11 (a delete) |
| Q27 | Stale documents that read as rules | The seven in section 2 marked or moved | repo root, `docs/` | S | LOW | decision 12 |

The single faults from the 2026-12-25 passes (deck overlaps, the Closet sideways, the Studio's first card, exercises with no bar,
the jump demo's arms) stay on that pass's own list and are not repeated here.

---

## 7. The phases

Each ships alone. Each ends with before and after sheets and the numbers.

1. **One frame everywhere** (Q1, Q2, Q3, Q4, Q10, Q15, Q16, Q20). The page header, tokens, type roles, buttons, waiting and error
   screens. Mostly mechanical, no feel number, no game file. *Done:* tokens 13 % → 90 %, title styles 70 → 3, the two amber rooms
   on the system. It can run beside the basketball lanes: different files.
2. **The first five minutes** (Q5, Q6, Q11, Q12, Q18, Q21, Q14). Landing to second game, with nothing closed, nothing unexplained
   and one clear next step on every screen. *Done:* a guest goes landing → first dunk → result → a second, different game in at
   most ten presses with no dead end, counted on the rig; 0 copy-scan hits.
3. **The in-game standard** (Q7, Q17, Q19, then Q2 for the game hosts). The shared look to every enabled mode, one voice for
   moment text, sound for every mode. *Done:* every enabled mode passes the one-look check on three screen shapes; phone budgets held.
4. **The model and creature standard** (Q8, Q9). The pipeline already exists: your art agent makes the base from
   `docs/ART-BRIEF-CONSOLE-GRADE.md` and `ART-BRIEF-SANCTUARY.md`; the files land in the inbox; the creature loader
   (models pass, phase 9), the automatic detail levels and KTX2 finish them. *Done:* no code shape is on screen in Chapter 1, the
   Sanctuary or the Coast; the dragon is shown somewhere.
5. **Animation and movement** (the 2026-12-25 pass's RIG-ADJACENT list). Feet that plant, one-shot moves that do not snap when
   looped, a bar in the hands for bar lifts, a wider stance. Every item here needs your sign-off first, by the operating rules.
6. **Structure** (Q23 to Q27). Q23 can ride with phase 3 because it is formatting only. Q24 waits for your sign-off.

Order of value: 1 and 2 change what every visitor sees and are low risk; 3 is approved; 4 waits on art, so its brief should go
out now, while 1 to 3 run.

### 7.3 Phase 3, the in-game screens: audit and kit plan (2026-12-26)

You chose "Quality plan phase 3: in-game screens". This is the audit, the kit, and what the first slices did. Pictures first:
28 game scenes were shot on the rig (`scripts/probes/quality-p3/states.mts`: start card, first second, play, pause) with
`app/game-surface.css` loaded, and the design of all 21 game hosts was counted from source (`scripts/probes/quality-p3/inventory.mts`).

**What was already one thing.** The HUD pieces (plates, chips, score numbers, banners, meters: `components/games/tv-hud/`, all
21 hosts on it), the start card, the loading card, the countdown, the pause layer and the end screen (one `EndScreen`, one
`BootSplash`). The touch controls are one overlay in 20 of 21 hosts.

**What was not (measured before).**

| Piece | Before | After the first slices |
|---|---|---|
| Score / clock bar, written by hand in the host | 18 hosts, 13 different rows | 5 hosts; 13 hosts draw `HudTopBar` |
| Pause | 3 looks: tap-to-resume (14 hosts), the Resume / Restart / Quit sheet behind `ui.pauseSheet` 0 (6), one host's own | the same, plus the kit's sheet behind `ui.inGameKit` 0 for the four hoops modes |
| Typefaces on one pause screen | 3 (the headline's, a typewriter face for the controls, a third for long lines: it changes line by line) | 2 with the switch on (one for titles and buttons, one for reading) |
| Pause controls list cut off at the bottom | 1v1 and 3v3, upright and sideways (sideways it ran under the shell's buttons) | it scrolls inside the card with the switch on |
| Restart or Quit from the pause | 0 of the four hoops modes | all four with the switch on |
| Buttons written by hand in the hosts | 99, in 53 looks | unchanged (see "left") |
| Colours by hand in `components/games` | 2,871 | 2,311 |
| Raw text sizes in the hosts | 132 `text-[Npx]`, 56 in em | unchanged |
| Faces named in the hosts | typewriter 21, console heading 15, display 36 | unchanged |

Other things seen and written down, not changed:

- **Three arrangements of the score among four hoops modes.** 1v1: score left, target right. 3v3: a wrapping row with assists,
  synergy and the clock. 3-Point: a centred large score with the clock. The Dunk: a left cluster. The score number is 18 px in
  three of them and 30 px in 3-Point. Making these one arrangement moves things players read mid-play, so it is a call for you
  (section 9), not a refactor.
- **Contrast.** HUD text is drawn on a dark plate, so over the brightest court sample (sunlit sand) the main text is 8.8:1 and the
  quiet text 4.5:1. Two tones fall under 3:1 there: the last-seconds red (2.7:1) and the purple power tone (2.4:1). Over a dark
  court every tone is at least 4.9:1. Held in `components/games/tv-hud/kit.test.tsx` as a named finding; the tones are not edited.
- **Tap targets under 44 px:** the start card's "Play with your body" button (42 px tall), and in the shell (not the game) the
  capture dots (34 px) and the body-play corner button (38 px wide). The kit's own buttons are 48 px.
- **The pause still shows the HUD through it**, dimmed, with the tap-to-resume layer. The kit's sheet covers it.
- **The other 24 scenes** (phone upright, play and pause, `audit-other-modes-phone-A/B.jpg`): every one pauses with the same
  tap-to-resume layer, its headline at a different height in each (it floats with the length of the controls list), over a HUD
  that still shows. In Spot the Scene the stage is a third of the screen tall, so the pause headline is cut off at the top and
  the list at the bottom. Free Run did not start on the rig and was not seen.
- **Under the sheet, sideways,** the controller lobby's "USB controller? Plug it in" line is drawn over every layer. With the
  switch on, the Dunk and 3-Point fold the lobby while paused, as they do in play.
- **The shot-input picker on 3-Point's pause** is 24 px tall. Its file is not part of this pass.

**The kit** (`components/games/tv-hud/kit.tsx`: it extends the HUD system, it is not a second one).

- `HudTopBar`: the score / clock row, with slots. Four shapes, each exactly a row a host used to write: split, wrapping, stacked
  (centred), and in-flow for the Dunk's upright zones. Moving a host onto it changes no pixel; that is tested class for class.
- `HudButton`: primary, secondary, quiet. 48 px, tokens only.
- `HudSheet`: the pause frame. Mode name in the mode's accent above the title (the start card's rule), the actions, then anything
  long in a part that scrolls. Sideways the long part is a second column. It keeps clear of the shell's corner menu upright and
  of its bottom buttons sideways.
- `HudCountdown`: the 3, 2, 1 with the HUD's shadow, GO! in the mode's accent.
- Prompts and toasts already had one piece each (`HudLine`, `HudBanner`); the kit adds none.
- The end screen is already one frame. Its six actions are Q18, in phase 2's list; not touched here.

**Slices.**

1. *Done.* The kit; the four hoops hosts' bars on `HudTopBar` (no pixel change); the kit's pause and countdown for Ones, Threes,
   Downtown and Flight Night behind **`ui.inGameKit`, default 0**. 3-Point's shot-input picker moves inside the sheet when it is on.
2. *Done.* Nine more hosts' bars on `HudTopBar`, class for class (the planes, boards, carnival, dunk duel, football, free run,
   the karate run, the kart, the scene quiz).
3. *Done.* 560 see-through white / black classes in `components/games` renamed to their exact-match tokens by the codemod
   (`--open=components/games/`, same safety rule). Eight files whose class text a test quotes were left.
4. *Done 2026-12-27.* `ui.inGameKit` is **1** (owner: "Yes, on for the four"). Restart and Quit were tapped in real play first:
   Restart rebuilds the game with one canvas, one live graphics context and one audio context; Quit goes to the games list. The
   "USB controller?" line is drawn inside the sheet instead of hidden.
5. *Done 2026-12-27.* One score cell, `HudScore` (owner: "Yes, one layout, switch it on"): yours, a faint dash, theirs, 18 px, at
   the bar's left end. Flight Night's "0 vs 0" became "0 – 0". Downtown keeps its large centred solo score.
6. *Done 2026-12-27.* The text step of the red and the purple (owner: "Yes, lighten both"), and the four tap targets (owner: "Yes,
   all four to 44 px").
7. *Done 2026-12-27.* The kit's pause for eight more modes, each after its pause was pictured in real play on a phone with Restart
   and Quit tapped: the dunk duel, football, the kart, the dogfight, the three boards, the carnival. Two things the pictures found
   and fixed: on a narrow phone the button table is one pair a row (a long name pushed the last column off the sheet), and the
   sheet's card scrolls if the stage is shorter than it. **Not switched on, each for a pictured reason:** the karate run (the
   fighters' health bars draw over the sheet, and the HUD bar drew over its title); Spot the Scene (its stage is 232 px tall on an
   upright phone, shorter than the title and three buttons, and Restart left the sheet up); the free run (the rig could not start
   it, so it has not been seen). *All three switched on 2026-12-29: item 12.*
8. *Done 2026-12-29 (owner: "Same arrangement as the other 13 modes").* The last five hand-written bars, behind
   `ui.scoreBarsOne` (ships 1; 0 is each as it was): Big Air, the sprint, Brain Brawl, the timing games and the Duel's plain HUD
   draw `HudTopBar`, the score at the left end and the clock or the round at the right end. The not-yet list is down to the three
   fighters (the combat band, its own piece). The old rows are kept for the switch: Big Air's and the sprint's column in the
   host, the other three in `components/games/score-bars-before.tsx`. **Found:** as shipped the Duel draws the shared fight bars,
   so the row the mock-up showed is only seen with `combat.supersDuel` 0; that row moved, and what players see in the Duel did
   not. Old to new by mode, and what the pictures showed: `docs/OWNER-DECISIONS.md`, the 2026-12-29 section. Pictures:
   `/tmp/claude-0/s/283993186575/scratchpad/quality-p3/sheets/answers-bars-phone-1.jpg` to `-3.jpg` and `answers-bars-side-1.jpg`
   to `-3.jpg`.
9. *Next, needs you.* The 99 hand-written buttons (most are the Dunk's chips, the scene quiz's answers and option pills): onto
   `HudButton` and `HudChip`. Their class text is quoted by tests in several places, so each is a stop-and-ask.
10. *Done 2026-12-28.* Moment text (Q17; owner: "One rule: cyan call, green success, yellow points"). The rule is one file,
    `components/games/tv-hud/moment.ts`: a line is a **call** (cyan), a **success** (green) or **points** (yellow), and it is always
    drawn on the HUD's dark plate. `HudBanner` reads the kind from the line's words (a paid "+3" is points; PERFECT, GREEN!, GOAL!,
    TOUCHDOWN, CORRECT, CLEAR, CLEAN, NEW BEST are a success; a line about the other side, and everything else, is a call) unless the
    host states it (a distance is points; the keeper's dive prompt is a call). No host passes a colour or switches the plate off any
    more: `tv-hud/moment.scan.test.ts`. Words, timing, size and place did not change. The look changed in every mode with such a
    line (the list, old to new, is in the commit and in `docs/OWNER-DECISIONS.md`); the largest are the plate under the 1v1, 3v3,
    dunk duel, duel, the three fighters' and Big Air's lines (Big Air's had none: found in the picture), and football / free run / kart / planes going from all-yellow, and the karate run /
    boards / timing games from all-green, to cyan for a plain call. On the plate the three colours read 7.6:1 to 14.7:1 over Venice
    sand, a night court and the Rec Gym floor; with no plate cyan was 1.3:1 over the sand and 1.2:1 over the gym floor. Not under the
    rule, each named with its reason in the scan: the fighters' full-screen ROUND / FIGHT / K.O. text, Brain Brawl's line while the
    wheel spins (the category's colour), Flight Night's night-card headline, the Studio's scripted banner. Pictures:
    `/tmp/claude-0/s/283993186575/scratchpad/quality-p3/sheets/moment-*.jpg` (27 scenes in the real game at 390 x 844, the
    line placed on the mode's own HUD with the frame held, not earned in play; Free Run does not start on the rig, so it has a
    fixture picture only). Seen in them and not changed: in 1v1 and 3v3 the rules chip can sit over the line, in Downtown the line
    sits low near the touch deck, golf's long out-of-bounds line is cut at both edges of a phone, and the shoot-out's prompt can
    sit under the line. All four are the same before and after.
    *2026-12-29 (owner: "Green: they're successes").* SAVED!, SAVED IT!, STRIKE!, HIT! and CRUSHED! joined the success words, each
    only with its "!". Where one of them is the other side's, the host is named in `MOMENT_THEIRS_IN` and the line stays a call:
    the carnival's SAVED! (the keeper saved your shot) and HIT! (the rival hit you). Checking each SAVED line found one that had
    been green by mistake since the 28th, the breakaway's "PARRIED CLEAR — SAVED" (the keeper parried your strike): now a call.
    No running mode says STRIKE! or CRUSHED! (they are in a mode the registry does not load). Old to new by mode:
    `docs/OWNER-DECISIONS.md`, the 2026-12-29 section. Pictures: `sheets/answers-moments-phone.jpg` (to `-phone-3.jpg`) and `answers-moments-side.jpg` (to `-side-4.jpg`).
11. *Done 2026-12-29 (owner: "One main action, two others, rest under "More"").* End-screen actions (Q18), behind
    `ui.endActionsMore` (ships 1; 0 is the old tray, class for class). Play again (gold "Next: …" on a Game Night stop), then All
    modes and Home (Archive map on a story run), then More: the kit's sheet with Challenge a friend, Share proof, a lane's own
    buttons and the way back. The kit's button learned three things for it: a gold kind, a size that grows with the card's zoom
    and never goes under 48 px, and the pad's focus ring. Measured on the rig: the tray is 26.9 % of an upright phone (was
    35.6 %) and 20.3 % of a sideways one (was 32.1 %, or 43.5 % with a way back), inside Q18's quarter; every button 48 px (the
    old pills were 37 px on a phone). Keyboard and pad were driven into More and out at three sizes
    (`scripts/probes/quality-p3/end-tray.mts`). Costs, as the card said: sharing and the way back are one press further; sideways
    the teaser's reason is one line. Tests that pinned the old tray hold the switch at 0, each named in
    `end-screen.test.tsx`. Pictures: `/tmp/claude-0/s/283993186575/scratchpad/quality-p3/sheets/answers-end-tray-phone.jpg`,
    `-phone-2.jpg`, `-side.jpg`, `-desk.jpg` (the end card is the fixture's, not earned in play).
12. *Done 2026-12-29.* Six leftovers of the in-game pass, one commit each. No new switch.
    - **The kit's pause in the last three modes** (the karate run, Spot the Scene, Free Run), under `ui.inGameKit` like the rest
      (0 is the old tap-to-resume layer). *Taken back for the karate run the same day, in `lane/join-16`: the owner, "Leave Karate Endless exactly
      as it is; don't touch it". Its host is as it was and it is not on the list.* What held each back in item 7, and what changed: *the karate run*: its HUD bar gives
      back its lift over the fight band while the sheet is up, and the enemies' overhead health bars are not drawn under a sheet
      (`app/game-surface.css`). *Spot the Scene*: its stage is 232 px tall on an upright phone and the sheet needs 346, so there
      the sheet covers the screen instead of the stage (`HudSheet`'s `screen`, used wherever the stage is shorter than 346 px:
      on the rig that is a phone either way up; on a desktop the sheet is the stage's, as in every other mode); and Restart, pressed while paused, now lets the pause go, so the sheet no longer stays up over the new
      rounds. *Free Run*: it did not start on the rig because the rig answered the physics engine's file with an empty reply;
      the rig lets that file through now, and the mode was seen. Spot the Scene has no start card of its own, so it draws the
      shared sheet (switch on) or the shared layer (switch off) itself: the one named exception in `tv-hud/kit.scan.test.ts`.
    - **The timing games' top row on a phone.** With KINETIC, a combo or the block chip the row was 60 to 120 px wider than a
      390 px screen and the round and the clock ran off the right edge. A row that would pass the edge now keeps the score on
      the left and the round and clock on the right, and FLOW and the block chip go to a second row under them; what hangs
      under the bar moves down by that row (36 px). No word, number or size changed. A row that is all on screen is left as
      it is (the plain kick row, sideways, a desktop: same positions before and after, read on the rig). The switch at 0
      (`ui.scoreBarsOne`) is the old row, untouched.
    - **Beach Rally's top row under the black band.** On an upright phone the intro's cinema bars (12 % of the height, top and
      bottom) are drawn over the HUD, and the top one covered the whole row. The timing games' bar is drawn over the bars now.
      *Seen and not changed:* the same band covers the top row in Free Run, Big Air and the sprint while it is up.
    - **The landing's "no account needed" line** (behind `ui.p7First60Onboarding`, which ships 0): the hand-written `#C4B5FD`
      is the readable-violet token `#CEA0FB`. On the three app surfaces it reads 9.75, 9.33 and 8.11:1 (was 11.04, 10.57, 9.18).
    - **The money-rack pills** (3-Point's options; the note is in the 2026-12-28 tap-target commit: "44 tall to tap but 32 to
      35 wide"): every pill is 44 px wide (read on the rig at 390 px: OFF was 51, a number 31.5 to 34), still 24 tall and 6
      apart, so each tap box is 44 by 44 with no overlap. The six are one row that does not break: on an upright phone
      and a desktop the label sits above it (before, the last pill dropped to a line alone). *Not on a phone held sideways:* the
      pickers' column there is 350 px wide and already as tall as the screen, the six and the label need 400, and the extra line
      pushed the card's last line off the bottom (pictured), so there the row is as it was (pills 31.5 to 51 px wide).
    - **The sprint's SUB-13 chip when behind:** the text tone at 0.5 read 3.99:1 on the plate over the Rec Gym floor and 4.27
      over the sand; it is the HUD's faint step (0.62) now, 5.23 and 5.70. Ahead it is green, as before.
    Pictures: `/tmp/claude-0/s/283993186575/scratchpad/quality-p4/sheets/` (before and after, at 390 x 844, 844 x 390 and 1440 x 900).

**Mock-up card (2026-12-28): two calls, two options each. Nothing below is built.** The pictures are fixtures drawn with the kit's
own pieces (`scripts/probes/quality-p3/cards-fixture.tsx`), at 390 x 844; sheets
`/tmp/claude-0/s/283993186575/scratchpad/quality-p3/sheets/card-end-actions.jpg` and `card-score-bars.jpg`.

*Call 18. The end screen's actions (Q18).* Today a run ends on up to six buttons in two rows: Play again, Back to Venice (or the
city, or the coast), All modes, Home, Challenge a friend, Share proof.

| | What you would see | What it costs |
|---|---|---|
| **A (recommended)** | One main button, Play again, full width. Under it All modes, Home and **More**. More opens Challenge a friend, Share proof and the way back to Venice. The kit's button: 48 px, three weights | Sharing is one tap further away. The tray stops scaling with the console zoom unless the kit's button learns to (a small change to the kit). `end-screen.test.tsx` quotes the old classes: each quoted line is rewritten, old to new, none dropped |
| B | All six stay on screen, in the kit's look: the main button full width, the other five in two columns | Nothing is hidden. Not measured: how tall the tray is next to A, upright or sideways (the picture is a stand-in card; in it B is no taller than A with More open). Q18 set a limit of a quarter of the height sideways, and five buttons in two columns is three rows under the main one |

Either way the gold main button (a new record) and the pad's focus ring are kept: the kit's button gains both.

*Call 19. The last five score bars written by hand* (slice 8): Big Air, the sprint, Brain Brawl, the timing games, the duel.

| | What you would see | What it costs |
|---|---|---|
| **A (recommended)** | One arrangement in all five, the one the other 13 hosts have: the score at the left end, the clock or the round at the right end, the mode's own readouts between. Big Air and the sprint lose their top-left column; the duel's two columns of plates become one row | A look change in five modes, things players read mid-play move. The sprint's small-print line (speed, top speed, the rival's gap) moves under the bar. Each mode pictured in real play before it ships |
| B | As today. The kit learns the five shapes (a column, Brain Brawl's tighter padding, the timing games' px row, the duel's bare columns), so the code is one piece and no pixel moves | No look change, and the five keep looking different from the other 13. The kit gets four more layouts to keep |

The three fighters' combat band is not in this call: it is its own piece.

**Left alone because a test holds the old look, word for word.** Listed so you can release them:

- The tap-to-resume layer's markup (`components/games/pausedLayer.scan.test.ts`). The kit's sheet is therefore a second look
  behind a switch (now on), not a replacement: `ui.inGameKit` 0 still draws the layer.
- The controls panel's classes, including the typewriter face (`tests/every-screen/phase7`, `phase8`, `phase10`). The kit's sheet
  changes the face from outside the panel; the panel's file is untouched.
- The two pause lines in the start card's file and the first sheet's attributes (`tests/fel-quality-phase1`).
- Colour classes in `controls-panel.tsx`, `paused-layer.tsx`, `hoops-evo.tsx` and five board-sport files.

**Guards added.** `components/games/tv-hud/kit.scan.test.ts`: a host on the kit writes no score bar, pause, countdown or end
frame of its own; the not-yet list is 8 and can only shrink; the switch's modes are exactly the hosts on the kit.
`kit.test.tsx`: 44 px taps, contrast of every kit colour on its surface and of HUD text over a bright and a dark court sample,
and the switch at 0 drawing exactly the old markup.

### 7.4 Phases 1 and 2, what was left of the "go" items (2026-12-29)

Audited by measuring first (the token probe, the rig at 390 x 844, 844 x 390 and 1440 x 900, counts from the source), then built
one commit an item. **Every look change ships switched off**; the four new switches are in `lib/ui/pageFrame.ts`, group
"Screens · pages" in the feel panel. Probes: `scripts/probes/quality-p5/`. Pictures:
`/tmp/claude-0/s/283993186575/scratchpad/quality-p5/sheets/`.

| # | Measured before | What was built | State |
|---|---|---|---|
| Q10 | Failure screens: the root and every tab have one (done 2026-12-26). Waiting screens: 6 (`/modes`, `/support`, `/party`, `/learn`, `/host`, `/join`); none at the root or on `/play`, `/train`, `/profile` | Nothing | **Blocked, not a build question.** A `loading.tsx` makes Next answer 200 before the page can redirect or 404, and all three tab pages redirect a signed-out visitor from the server (`tests/quality/page-states.test.tsx` holds this, and is right). Of 77 pages under the three tabs, 9 folders never redirect, and those are the 3D places, which have their own loading card. The way through is to move the sign-in redirect out of the pages (to the middleware): a change to how sign-in works on every page, so it is a call for you |
| Q20 | 17 pages outside games draw their own way back in six looks, and on a phone the same pill lands in three places; the kit's control was used by 4 pages | `ui.backOne`: those 17 draw the kit's one control (an arrow and the room's name, top-left above the title). The rule: back goes up one level and names the room | Built, **off** |
| Q21 | Profile, a new account: 4.34 phone screens, 6.49 sideways, 2.65 on a computer; "This week" starts under the first phone screen | `ui.profileFirst`: a "Next step" card beside the athlete (the first empty number's own words and link), a shorter hero on a phone, and stats / badges / squad / highlights as four tabs. Who can see the profile stays outside the tabs. 2.79 phone screens, 3.79 sideways, 2.16 on a computer | Built, **off** |
| Q22 | At 1440 x 900 the tab pages are one 1080 px column under a 1200 px top bar, every block a full-width row | `ui.deskGrid`: from 1280 px up the frame is 1200 px and a 12-column grid. Train's Measure list is two columns and Program sits beside Learn; Profile's stats sit beside badges, squad beside highlights. Phone and sideways pictures are pixel-identical with it on | Built, **off** |
| Q16 | 441 text sizes off the scale in the source (ten sizes; 345 uses on pages outside games and tools). Typewriter face: 734 uses, 518 outside games and tools | `ui.typeSnap`: on pages outside games, places and tools the ten sizes are drawn at the nearest scale size (ten CSS rules). The class names are not rewritten yet; a ceiling test keeps the count from rising | Sizes: built, **off**. Rewriting the classes and the typewriter allow-list: **open** |
| Q23 | Lines over 200 characters: 1v1 194 (longest 3,986), 3v3 250 (longest 2,835), the Dunk 263 | 1v1 56, 3v3 62. Formatting only: the compiled program is byte-identical before and after, and the same 1,539 tests and 15 headless suites are green | **Done for 1v1 and 3v3.** 82 lines are left because an existing test quotes them, about 28 because they are one long string. The Dunk's file was not touched (your rule) |
| Q15 | 1,933 hand-made `<button>` elements; 1,471 on pages outside games, in 368 files (the first audit counted 1,642 in all) | Nothing | **Open.** Every one is a look change, so each batch needs a switch and pictures; it is the largest item left |

Still waiting on you from phases 1 and 2: call 3 was answered ("Yes, rename all"); call 7 (one start-button colour) is not, though
`ui.oneStartCard` is on. Q2 stands at 78 % of colour classes through the tokens (the aim was 90 %).

### 7.5 The three "go" items 7.4 left open (2026-12-29)

Measured first, then one commit an item. Probes: `scripts/probes/quality-p6/`. Pictures:
`/tmp/claude-0/s/283993186575/scratchpad/quality-p6/sheets/`. The two new switches are in `lib/ui/pageFrame.ts`, group
"Screens · pages", and **both ship off**.

| # | Measured before | What was built | State |
|---|---|---|---|
| Q2 | 77.6 % of colour classes through the tokens; 82.9 % outside the game hosts | 164 classes in 69 files renamed to the token of the identical value: hex classes whose hex is a token's (`text-[#00E5FF]` to `text-fel-cyan`), and see-through classes the first pass had held. Proof: each new class compiles to the declarations of the old one, and 132 of 132 rig pictures (66 screens, phone and computer) are the same pixels and computed styles | **79.2 % / 84.8 %.** 90 % is **blocked**: what is left sits in 26 files a test pins word for word, in the Closet (another branch), in 111 uses where the rename would change which class wins, in 9 uses of the violet and crimson as text that the readability floor would start to count (it does not read a hex written by hand: a finding, see the commit), or has no token of its value (amber `#FFB020` 96 uses, `#F5C518` 59, `#7BD389` 35, and see-through steps such as white text at 40 %). Naming those is your call |
| Q16 | 731 typewriter uses; 513 on pages outside games and tools | Every one of the 513 read and sorted into `lib/design/mono-allow.json`: 249 figures (the allow-list: numbers, times, codes, fields, tables), 84 label words, 180 unsorted. `ui.monoWords`: the 84 label words are drawn in the text face; size and spacing stay. A new test holds the list as a ceiling | Built, **off**. The 180 unsorted (112 are words that come from a variable) are the next pass; until then a card can show both faces |
| Q15 | 1,893 `<button>` elements; 1,166 on pages outside running games and tools | The kit gains a button (`components/ui/fel/kit-button.tsx`). `ui.kitButtons`: a moved button draws the main pill, the chip or a quiet text button; off, it is the same `<button>` with the same attributes. 31 buttons in 15 files moved: sign-in, the first-run cards, the party join form, the install prompt, camera help, the library's search, Learn, squads | Built, **off**. 208 more plain buttons can follow in batches; 320 need a look the kit does not have yet (toggles, tabs, tiles, icon buttons); 607 are on money, legal, consent, age and account pages and were not touched. Only sign-in's button has been seen with the switch on |

---

## 8. Guard rails, so it does not slide back

All reuse patterns this repository already has.

| Check | Pattern reused | What it stops |
|---|---|---|
| **Token ratchet:** the count of hex values, one-off colours and "white at N %" classes per area is saved; a rise fails | the token probe, in the style of `lib/design/tokens.test.ts` and the `*.scan.test.ts` files | A new page styled by hand |
| **One header:** a page whose title is not from the kit fails | `components/games/tv-hud/migration.scan.test.ts` | A fourth header family |
| **Type roles:** an off-scale pixel size, or the typewriter face outside the allow-list, fails | the same scan pattern | Type drift |
| **Copy:** the copy scan's system-talk list must be empty on player pages; `[PLACEHOLDER]` only where the owner-name list says | `scripts/probes/quality-audit/copy-scan.mts`; `tests/public-pages/unfinished-hidden.test.tsx` | Build-log voice |
| **No closed rooms on menus:** a door whose page is behind an off switch fails | `lib/nav/reachability.test.ts` | New closed doors |
| **Waiting and failure screens:** each tab has both | a small folder walk | Blank pages |
| **Contrast and overflow:** the rig's reading (sideways scroll, small text, low contrast) must be 0 on every listed screen | `scripts/probes/visual-pass/screens-static.mts` already prints it; `scripts/a11y` | Unreadable text |
| **HUD safe zones:** no HUD text under a touch control at 390×844 and 844×390 | the 2026-12-25 pass's deck readings, as a suite | Overlaps |
| **The world look:** every enabled mode in the one-look check | `scripts/one-look-check-tests.ts` | A flat world |
| **Picture sheets:** one frozen frame per mode and per top screen, kept beside the last accepted one, with a difference number on the phase card | `scripts/probes/one-look/shots.mts`, `scripts/premium-ui/shots.mts` | Silent look changes |
| **File size:** no new line over 200 characters; the three big files may only shrink | a ratchet | Bigger god-files |

Each new check is first run against a known-bad and a known-good control, as CLAUDE.md asks. Where a tighter check makes existing
content fail, that is reported as a finding and the content is not edited to pass.

---

## 9. Calls only you can make

| # | The call | Recommended |
|---|---|---|
| 1 | Take rooms that are not open off the menus until they open (books, the card shop, classes, squads, groups, the paused ladder)? | **Yes.** They stay reachable by link, as Workout and Live are |
| 2 | One Store with tabs instead of six shops? | **Yes.** Layout only: no price, legal line or checkout changes |
| 3 | Three things are called "Arena". | Keep **Physics Arena**; `/arena` becomes **Practice Duels**; `/multiplayer` becomes **Versus** |
| 4 | Which money shows in the top bar? | **Lab Credits only**, named; coins and shards appear once you hold some |
| 5 | An F on a first run. | **No letter below C in a player's first three runs**; show "First run logged" and one tip |
| 6 | The four first choices on Play. | **The Dunk, Ones, Story, Lanternside**, with "All games" |
| 7 | A different start-button colour in each mode: intended? | **One button colour**; the mode's colour goes to its title |
| 8 | The creature art. This is the one gap code cannot close. | **Send the Kaelor line and Chapter 1's two bosses to your art agent first**, and look at the `art.heroOne` pictures |
| 9 | Sound outside basketball. | **CC0 recordings, each licence written down**, before paying anyone |
| 10 | Pulling the shared parts of 1v1 and 3v3 into one module touches physics files. | **Yes, with identical results proven before and after**, no number changed |
| 11 | The older game hosts. | **Remove the 8 that nothing uses**; keep the rest until it is known whether they are fallbacks |
| 12 | The stale documents in section 2. | **Mark them superseded and move the root copies to history**; rewrite `STYLE_GUIDE.md` from the code |
| 13 | Order against the 2026-12-25 asks (basketball first). | **Phases 1 and 2 run beside the basketball lanes**: they touch pages, not game files |
| 14 | Phase 3: the new pause (Resume, Restart, Quit to games, controls in one typeface) and countdown for the four hoops modes. | **ANSWERED 2026-12-26: "Yes, on for the four".** `ui.inGameKit` is 1. Restart and Quit tapped in real play first; the controller line moved inside the sheet instead of hiding. The other modes follow a few at a time |
| 15 | Phase 3: the four hoops modes arrange the score three ways and at two sizes. | **ANSWERED 2026-12-26: "Yes, one layout, switch it on".** One score cell (`HudScore`): score left, clock or target right, 18 px, shipping on. 3-Point keeps its larger centred score (a solo score) |
| 16 | Phase 3: the last-seconds red and the purple power tone are under 3:1 over sunlit sand. | **ANSWERED 2026-12-26: "Yes, lighten both".** Text only, #FF3366 → #FF93AE and #A855F7 → #CEA0FB, 4.6:1 over the bright sample; fills and glows unchanged |
| 17 | Phase 3: four tap targets under 44 px. | **ANSWERED 2026-12-26: "Yes, all four to 44 px".** Tap area enlarged, drawn size unchanged; two of the four already had an invisible 45 to 46 px area (the finding measured the drawn box) |
| 18 | Phase 3: moment text (AND ONE, +3) was cyan in 8 modes, yellow in 5, green in 3, white in 2, and four drew it with no plate. | **ANSWERED 2026-12-28: "One rule: cyan call, green success, yellow points".** Built, always on the plate; the kind is read from the line's words. Section 7.3, slice 10 |
| 19 | Phase 3: the end screen's six actions (Q18). Mock-up card in section 7.3. | **ANSWERED 2026-12-29: "One main action, two others, rest under "More"".** Built behind `ui.endActionsMore` (on). Section 7.3, slice 11 |
| 20 | Phase 3: the last five score bars written by hand. Mock-up card in section 7.3. | **ANSWERED 2026-12-29: "Same arrangement as the other 13 modes".** Built behind `ui.scoreBarsOne` (on). The Duel's shipped fight bars are not this row and did not change. Section 7.3, slice 8 |

---

## 10. What was not seen, and where the evidence is

**Not seen**
- A real phone, or a real graphics card. Every game picture is software rendering on a build machine.
- The live site, a production bundle, or any signed-in page with real data. The screens are a new account's empty state on the rig.
- `/story` and `/wallet`, which drew blank on the rig; the Coach's signed-in pages; Camp.
- The city, the Sanctuary, the story and the Coast in play. Their state here is from the code, the switches and the models audit.
- Any sound.
- Desktop HUDs, and the 2026-12-25 pass's third round, which was still running.
- The four combat items and four open-world items decided on 2026-12-25: not checked.
- `docs/OWNER-DECISIONS.md` was read in full for its rules, look, brand, art, models, story and December entries, and by heading
  for the rest. If a recommendation above crosses an older decision that was missed, the decision wins.
- The press counts in 4.1 were read from the screens, not clicked through.

**Evidence** (`/tmp/claude-0/s/283993186575/scratchpad/quality-audit/`)
- `route-map.md`, `routes.txt`: the map and all 236 pages.
- `token-inventory.md`: the design-system numbers by area, and the 40 files furthest from it.
- `copy-list.md`: every flagged line with its file and line.
- `model-inventory.md`, `code-structure.md`, `doc-inventory.md`.
- `sheet-first-run-screens.png`, `sheet-secondary-screens.png`: taken for this audit, phone size, full page.
- `sheet-in-game-every-mode.jpg`: a copy of `docs/one-look/audit.jpg`.
- Earlier passes' sheets, opened for this audit: `/tmp/claude-0/s/283993186575/scratchpad/visual-pass/` (`screens-phone.png`,
  `screens-desktop.png`, `models.png`, `fixes/B-hud-sideways-true-css.png`, `fixes/B-hud-upright-audit.png`).

**Probes** (read-only, `scripts/probes/quality-audit/`): `token-inventory.mts`, `copy-scan.mts`. Run either with
`npx tsx <file> <outDir>`.
