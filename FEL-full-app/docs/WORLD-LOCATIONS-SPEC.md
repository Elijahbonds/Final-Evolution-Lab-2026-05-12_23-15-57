# The world map: every mode and feature as a place in the city (lane/world-map-spec, 2026-12-07)

**A design spec. No code is changed by it.** It answers the owner's request of 2026-12-07 (verbatim in
`docs/OWNER-DECISIONS.md`, "owner 2026-12-07: every mode and feature gets a place in the open world"):

> "All of the game modes and features and functions of the app should have physical locations within the open world story
> map. There should be a music studio, a dance studio, basketball gyms, spec every location that exist within our ecosystem
> system. Race tracks, remember every game modes and function of the app, there should be gyms, restruants, we could really
> brain storm this out to be the most interactive world."

It was later extended the same day with two more owner requests, each with its own section:
- "Brainstorm creator card usage and a place for creator cards in the open world" (§4c).
- "Even a physical place for nexus, so I can help people make their own games. Brainstorm." (§4d).

**The owner's four picks (2026-12-07)** shape everything below:

1. **World first, menus stay.** Walking to a place is the main way in. The quick menu and the map's fast travel still jump straight
   there, and every page keeps its address.
2. **Home city + planets.** One big home city with districts holds every mode and feature: the childhood neighbourhood, Venice
   Beach, and new districts. The planets after Chapter 2 add themed versions and their story levels.
3. **Core open, rest by story.** The basics are open from day one. Other places open as the story brings them back to life:
   drained, then restored.
4. **Real services.** Buildings open the real pages (coach booking, marketplace, store, wallet, and the rest). Payments, prices and
   legal text stay on those pages exactly as they are now.

The companion file is **`docs/world-locations.json`**: one object per place, for later lanes and for a visual map (§7).

---

## 0. In plain words

- **The city is called Lanternside** `[PLACEHOLDER]`, on the home continent Hearthland. It has **twelve districts**: ten in the city
  and two at its edge. Crossroads Court, the story hub the owner named, is its downtown square. Venice Beach, as already built, is its
  west side on the sea. The childhood neighbourhood, Stormside, is a street away from downtown.
- **Every one of the app's 234 pages and every play mode is accounted for** (§1, 94 rows). Each one either has a place or is marked
  "menu only" or "no world place", with the reason. Admin, dev, sign-in, consent and legal pages get no place: they keep their real
  flows.
- **117 places are specced in the city** (§3), plus 5 landing places for the later worlds in the JSON. 27 of the 122 are **NEW**: they
  need a system or a page that does not exist yet. Everything else opens an existing route or mode.
- **The owner's asks, by name:**
  - the music studio: **Groove Academy**;
  - the dance studio: **The Cypher**;
  - basketball gyms: **the Lantern Gym** (indoor) and **Triumph Arena** (the indoor arena), plus the outdoor courts at Venice,
    the Commons, Blossom Park, Canopy Court, the Night Rooftop and Stormside;
  - race tracks: **the Harbor Circuit**, with a start grid for every kart, plane and free-run route placed across the city;
  - fitness gyms: **Dawnline Fitness** and Venice's open-air **Weight Pen**;
  - restaurants: **the Fuel Counter** diner, **the Market Hall**, **the Late Bowl** and **the Juice Shack**, all opening FEL
    Kitchens.
- **Every sport has a home.** Sports the city can't hold sit at its edge and link onward:
  - snow and big air: the **Highpine Lift** cable car, up to the Mountain zone;
  - planes: the **Skyfield** airfield, out to the Canyon & Sky;
  - the full golf course and the reef breaks: the pier's boat to the **Coast & Islands**.
- **Nothing is locked away.** A place the story has not restored yet is grey and quiet, but its door still opens its game, and the
  menu always does. Restoring a place brings back colour, people, music and its extras. Playing a place's game there also relights it
  bit by bit (recommended, §6 decision 4).
- **Creator Cards get a house.** **Evolution Hall** `[PLACEHOLDER]` on the square has:
  - walls of framed cards;
  - a print studio that opens the real card editor;
  - "Beat my card" challenge kiosks;
  - a teacher wing;
  - a wall for the signed voice cast.

  Cards also appear across the city: on your door, on each court's legends wall, on the jumbotron, and on the boardwalk's walk of
  fame. **No paid packs, no loot boxes, no selling cards for money.** Only published cards of adults show.
- **Nexus gets a campus.** **The Nexus** `[PLACEHOLDER]`, next to the music and dance studios, is where the owner helps people make
  their own games. It has:
  - a build floor;
  - an arcade of games players made;
  - a classroom;
  - the owner's help desk;
  - an idea wall where the AI drafts a game;
  - a launch pad for publishing.

  The doors are open to everyone. The editor benches stay locked to the founder and admin roles until the owner opens the Studio
  wider. The campus fills in alongside the finish plan's Nexus phases 8–10.
- **Games you make are multiplayer** (§4e), in three stages:
  - **same room first:** the party room, with phones as pads, on shipped code and with no server change;
  - **then online with friends:** host-authoritative on the existing netcode through fel-netd. This needs one additive message and
    the owner's netd redeploy;
  - **then in the city:** a made game's door shows who is playing, with a pick-up lobby and live jam showcases.

  Makers test with bot players or a second local player on the test pad. It is friends-only first, with the existing teen chat
  rules, and practice only.
- **Our own channel in the city** (§4f). The Broadcast House `[PLACEHOLDER]` on the square has a set, a green room and a show
  board. The channel plays on the Tall Screen, the jumbotron, the diner TVs, your TV and the Bandshell's watch parties. It carries:
  - a weekly show hosted by the voice cast;
  - the owner's live streams;
  - opt-in highlights from adults only;
  - live events.

  Billboards and stop panels carry **in-house promos only**: no third-party ads, no tracking, no prices. Every promo opens a real
  page or a place. On a phone, one screen plays at a time, it pauses off-screen, and it never auto-plays sound.
- **Built in 12 phases**, each behind its own knob:
  - first the city shell;
  - then the doors for hoops, the story and home;
  - then the real services;
  - then the arts, the cards and the Nexus;
  - then the sports grounds and the edges;
  - then drained-to-restored and Stormside;
  - then the life systems;
  - then party presence;
  - then the ship and the planets.

  §6 sizes each phase and lists **28 owner decisions**, each with a recommendation.

**Grounding.** Built from the code at `ff02ad0f` (lane/finish-release), not from memory:
- the inventory comes from every `app/**/page.tsx`;
- the play modes come from `lib/babylon/modes/registry.ts` (`MODES`, `ENABLED_BABYLON_MODES`), `lib/game-data.ts` (`MODE_INFO`) and
  `lib/nav/families.ts` / `doors.ts`;
- the Venice layout comes from `lib/adventure/venice/layout.ts`;
- the venue and circuit names come from `nexus/courtLocations.ts`, `nexus/placeLooks.ts`, `nexus/boardVenues.ts`,
  `racing/{kart,aero}Circuits.ts`, `nexus/freeRunTracks.ts` and `combat/arenas.ts`.

**Read with:** `docs/VENICE-HUB-PLAN.md` (the hub, its spots, the zones, streaming and phone budget, which this spec extends to a
city), `docs/COAST-ISLANDS-PLAN.md`, `docs/STORY-PROPOSALS-2026-12.md` (the names, Chapter 2, the ladder), `docs/SANCTUARY-PLAN.md`,
`docs/PHYSICS-ARENA-PLAN.md`, `docs/PLAN-ART-10PHASE.md`, `docs/NEXUS-ROADMAP.md`, `docs/PLAN-FINISH-10PHASE.md`, and
`docs/PLATFORM-ROADMAP.md`.

**Names.** Every district and place name is new and original. A name drawn from the app's own data keeps its in-app name, for
example Groove Academy, The Cypher, Triumph Arena, the Neon Cage and the court locations. Story names the owner approved
(2026-12-03) are used as approved. Every other new name is a draft for the owner's card (§6 decision 1), and a name search comes
before any name goes outside the app. No real brand appears. No benchmark game's names, places, map or look are used. Venice Beach
is the owner's own pick (2026-11-17).

**Not in this spec:** prices, legal text, or anything a page owns. A building never shows a price. The page it opens does.

---

## 1. The inventory (from the code)

**What was read.**
- **234 routes** (`app/**/page.tsx`).
- **40 registry modes** (`MODES`): 30 enabled scoring games (`ENABLED_BABYLON_MODES`) plus 10 registered places and sandboxes
  (adventure, adventure_br, coast_zone, venice_hub, sanctuary, the five physics arenas). `MODE_INFO` has 39 catalogue rows. The Play
  shelf has 7 families and 34 modes, with one parked mode (`training`, Iron Paradise).
- **The 2D and camera modes** that are not in the registry: music, acting, IRL, the Mirror, drills, the old story, the Homebrew
  Shelf, play-with-friends. With these, the app has about 45 playable things.
- **The feature areas** in `lib/` (music, dance, kitchens, combat, creator, marketplace, coach and the rest), which map onto those
  routes.

The table lists each feature or mode once, with every route it owns, its code entry, who it is for, and where it lives in the
world. Place ids are §3's and the JSON's. **Every route appears in this table exactly where it belongs**, checked by script
against the route list: none missing, none invented. `/dev/*` is one row, covering its 35 routes.

**Audience** is `player`, `coach`, `parent / guardian`, `admin`, `dev`, `guest` or `public`.

**The rule for pages for minors and guardians:**
- Guardian consent, the age step, guardian reports, Camp intake consent, the teen arena and the kitchens' under-18 rule keep their
  real-page flows.
- The world only ever opens the same page a menu would. It never asks for consent itself and never shows a minor's data in public.

| # | Feature / mode | Route(s) | Code entry | Audience | World place |
|---|---|---|---|---|---|
| 1 | Flight Night (dunk contest) | `/play/dunk` | `DunkMode` (`dunk`); MODE_INFO `dunkContest` | player | ven.court.flight, fh.arena, com.blossom |
| 2 | Prove It (dunk duel) | `/play/dunkduel` | `DunkDuelMode` (`dunkduel`) | player | ven.court.flight |
| 3 | Ones (1v1) | `/play/onevone` | `OneVOneMode` (`onevone`); `hoops1v1` | player | ven.court.ones, com.courts, sts.firstcourt, fh.lanterngym, court locations |
| 4 | Threes (3v3) | `/play/threevthree` | `ThreeVThreeMode` (`threevthree`); `hoops3v3` | player | ven.court.run, com.courts, sts.blockcourt, sts.schoolyard, fh.lanterngym |
| 5 | Downtown (3-point) | `/play/threepoint` | `ThreePointMode` (`threepoint`); `threePoint` | player | ven.court.arc, fh.arena |
| 6 | Game Night (court carnival) and its recap | `/play/carnival`, `/play/carnival/recap` | `CourtCarnivalMode` (`carnival`) | player | ven.court.arc |
| 7 | Hang Time (IRL dunk, real camera) | `/play/irl` | `app/play/irl` loader; `lib/irl`; MODE_INFO `irl` | player | ven.court.camera |
| 8 | Hoops builder (your player) | `/creator/hoops` | `app/creator/hoops/_components/hoops-builder` | player | fh.lanterngym |
| 9 | Court locations (Venice, Blossom, Orbit, Canopy, Night Rooftop) | `(query `?location=`)` | `nexus/courtLocations.ts` `readCourtLocation` | player | ven.*, com.blossom, cs.canopy, sr.rooftop; Orbit at the Hangar after the ship |
| 10 | Physics Arena (hoops, threes, 3-point, soccer, soccer 3v3) | `/play/arena` | `PhysicsArenaMode` + `_3v3`, `_3pt`, `Soccer`, `Soccer3v3` (`physics_arena*`); `lib/babylon/arena` | player | fh.physics (door only: the arena is frozen) |
| 11 | The Hundred (karate horde) | `/play/karate` | `KarateEndlessMode` (`karate`); `karateEndless` | player | cs.dojo |
| 12 | Storm Duel (karate 1v1) | `/play/karate-vs` | `KarateVSMode` (`karate_vs`) | player | cs.dojo, ven.ring |
| 13 | Ring's Edge (mixed combat) | `/play/mixedcombat` | `MixedCombatMode` | player | cs.ringhall, ven.ring |
| 14 | Duel (weapons) | `/play/duel` | `DuelMode`; `lib/combat/duel-core.ts` | player | cs.cage, ven.ring |
| 15 | Showdown (partner tournament) | `/play/showdown` | `ShowdownMode` | player | cs.yard, ven.ring |
| 16 | Venice Lines (skate) | `/play/skateboard` | `SkateRunMode` (`skateboard`); `nexus/boardVenues.ts` | player | ven.skate (City Plaza look = Crossroads Court; The Warehouse = Harborline) |
| 17 | Gate Crasher (snowboard) | `/play/snowboard` | `SnowboardSlalomMode` (`snowboard_slalom`) | player | hp.lift (edge; the Mountain zone) |
| 18 | The Break (surf) | `/play/surf` | `SurfBreakMode` (`surf`) | player | ven.break; the Coast & Islands for Sunset Point and The Reef |
| 19 | Stomp (big air) | `/play/big-air` | `BigAirMode` (`AirSessionMode.ts`, `bigair`) | player | hp.lift (edge) |
| 20 | Velocity Kart (7 circuits) | `/play/velocity-kart` | `VelocityKartMode`; `racing/kartCircuits.ts`, `garage.ts` | player | hb.circuit, hb.garage; start grids across the city (§2.3) |
| 21 | Aero Aces (5 circuits) | `/play/aero-aces` | `AeroAcesMode`; `racing/aeroCircuits.ts` | player | sf.airfield (edge) |
| 22 | Free Run (4 tracks) | `/play/freerun` | `FreeRunMode`; `nexus/freeRunTracks.ts` | player | hb.freight; tracks across the city (§2.3) |
| 23 | Beach Sprint | `/play/sprint` | `SprintMode` | player | ven.bikepath, fh.stadium |
| 24 | Breakaway (football) | `/play/football` | `FootballRushMode` | player | ven.bowl, fh.stadium |
| 25 | Twelve Yards (soccer penalties) | `/play/soccer` | `PenaltyMode` (`precisionModes.ts`, `penalty`) | player | ven.pitch, fh.stadium; Street Cage look at Stormside |
| 26 | Baseball (three innings) | `/play/baseball` | `BaseballInningsMode` | player | ven.sandlot, fh.ballpark |
| 27 | Moonshot Derby (home-run derby) | `/play/derby` | `DerbyMode` (`precisionModes.ts`) | player | ven.sandlot, fh.ballpark |
| 28 | Match Point (tennis) | `/play/tennis` | `TennisMode` / `NetSportMode`; `tennisVariant` | player | ven.paddle, fh.clay |
| 29 | Tiebreak Blitz | `/play/tiebreak` | `TiebreakMode` | player | ven.paddle, fh.clay |
| 30 | Beach Rally (volleyball) | `/play/volleyball` | `VolleyballMode` | player | ven.nets; The Gym look at fh.lanterngym |
| 31 | The Loop (golf) | `/play/golf` | `GolfMode` (`precisionModes.ts`) | player | com.green; full course in the Coast & Islands |
| 32 | Brain Brawl (trivia) | `/play/brain-brawl` | `BrainBrawlMode` | player | ven.arcade, com.bandshell |
| 33 | Spot the Scene | `/play/who-scene-it` | `WhoSceneItMode` | player | sr.cinema, ven.screen, com.bandshell |
| 34 | Play with friends (one screen, phones as pads) | `/play/party`, `/host`, `/join`, `/controller/[code]` | `lib/controller-link`; `components/controller-link/host-stage` | player | com.lawn, com.bandshell, sts.fence; `/controller/[code]` is the pad itself: no place |
| 35 | Party chat (PSN-style party) | `/party`, `/party/[code]` | `components/party/social/party-hub` | player | com.lawn (the party dock is on every page, so in the city too) |
| 36 | Homebrew Shelf (flag- and age-gated) | `/play/gb-shelf`, `/play/gb-shelf/[slug]` | `lib/binjgb`; `BINJGB_SHELF_ENABLED` | player (13+, its own rules) | ven.arcade cabinet, shown only while the flag is on |
| 37 | The Cypher (dance) | `/play/dance` | `DanceMode`; `lib/babylon/dance` | player | sr.cypher, ven.stage, sts.stoop |
| 38 | Groove Academy (music) and rhythm calibration | `/play/music`, `/play/calibrate` | `lib/babylon/music` (`StudioMode`, `FlipPad`); `lib/feel/rhythm-calibrate` | player | sr.studio, sr.records, ven.stage |
| 39 | The Read (acting) | `/play/acting` | `app/play/acting` loader | player | sr.theatre, ven.stage |
| 40 | Open Run (the story) | `/play/adventure` | `AdventureMode`; `lib/babylon/adventure/**`; `lib/adventure/story` | player | xr.square, xr.gates, ven.lamplit, sts.firstcourt |
| 41 | Adventure Battle Royale (bots; unlisted) | `/play/adventure-br` | `AdventureBRMode` | player | xr.gates side arch, dark until the owner lists it |
| 42 | Venice hub | `/play/venice` | `VeniceHubMode`; `lib/adventure/venice/**` | player | becomes the Venice Beach district |
| 43 | Coast & Islands (first open zone) | `/play/coast` | `CoastZoneMode`; `lib/adventure/coast/**` | player | ven.pier (the boat) |
| 44 | The Sanctuary (partner garden) | `/play/sanctuary` | `SanctuaryMode`; `lib/sanctuary/**` | player | sts.gardengate |
| 45 | The Nexus Initiative (old story, retired door) | `/story`, `/story/boss`, `/story/rail` | `components/story-map` | player | menu only: the Open Run replaced it (2026-10-20); it still works by address |
| 46 | Train tab, programs, progress, library | `/train`, `/train/build`, `/train/programs`, `/train/programs/[id]`, `/train/progress`, `/train/library`, `/play/training`, `/training` | `lib/screen-easy/door`, `components/signature/program-*`, `components/program-ask`; `/play/training` and `/training` redirect | player | dl.gym, ven.weights |
| 47 | Workout plan | `/workout` | `components/workout-view`; `lib/workout` | player | dl.gym, com.trail |
| 48 | Daily drill and camera drills | `/train/today-drill`, `/play/drills` | `lib/daily-drill`; `lib/drills` | player | dl.drillcourt, xr.board, sts.cornerstore |
| 49 | Testing: combine, velocity, jumps, speed, shots | `/train/combine`, `/train/velocity`, `/train/jumps`, `/train/speed`, `/train/shots` | `lib/combine`, `lib/vbt`, `lib/jump`, `lib/sprint`, `components/hoops-cam` | player | dl.field |
| 50 | Readiness and the Neuro-Mechanic Mirror | `/train/readiness`, `/play/mirror`, `/play/mirror/assess`, `/play/mirror/assess/results`, `/play/mirror/correctives` | `lib/mirror`, `lib/health/intake`, `components/mirror` | player | dl.recovery ("estimated engagement", not a clinic) |
| 51 | Nutrition: FEL Kitchens and the Fuel floor | `/kitchens`, `/kitchens/fuel` | `lib/babylon/kitchens/KitchenHub`; `lib/kitchens` (`audience.ts`: under 18 = recipes only) | player, guardian (minor rule kept) | mk.fuel, mk.hall, mk.latebowl, ven.juice, sts.cornerstore |
| 52 | Learn, the Playbook, courses, Pathways | `/learn`, `/learn/feed`, `/education`, `/education/playbook`, `/education/playbook/[chapter]`, `/education/course/[id]`, `/guidance` | `components/learn`, `components/education`, `components/teach/course-player`, `components/guidance`; `/education` redirects to `/learn` | player | dl.library, xr.inkstand, ev.teachers, nx.classroom |
| 53 | Teach on FEL | `/teach`, `/teach/motion` | `components/teach/apply-form`, `components/motion-lesson` | coach / teacher | dl.library, ev.teachers, nx.classroom |
| 54 | Coach store: find, book, pay, programs | `/coach`, `/coaches`, `/coach/[slug]`, `/coach/[slug]/book/[listingId]`, `/coach/[slug]/fee/[packageId]`, `/coach/[slug]/programs/[lane]`, `/coach/[slug]/storefront`, `/coach/offers/[offer]`, `/coach/thanks`, `/program/[accessId]`, `/program/unlock` | `lib/coach-store`, `lib/coach-business`, `components/coach-store` | player (adult offers gated) | dl.coachhouse, nx.helpdesk |
| 55 | Bookings, calls and reviews | `/account/bookings`, `/account/coaching`, `/session/[bookingId]`, `/coach/review/[bookingId]` | `components/coach-store/call/room`, `review-studio` | player, coach | sts.home, dl.coachhouse |
| 56 | Coach workspace | `/coach/dashboard`, `/coach/dashboard/settings`, `/coach/business`, `/coach/business/fees`, `/coach/business/thanks`, `/coach/form-review`, `/coach/shots`, `/coach/velocity`, `/coach/groups`, `/coach/combine`, `/coach/session`, `/coach/live/[room]` | `components/coach-business`, `lib/coach/formReview`, `lib/coach/live` | coach | dl.coachoffice (STAFF door, coaches only) |
| 57 | Coach invites and highlight consent | `/coach/join`, `/coach/join/[token]`, `/coach/highlight/[id]` | `lib/coach/invite`, `components/coach-business/highlight-consent` | coach, player | link only: arrives by invite or consent link; consent keeps its real page |
| 58 | Group booking (in-person groups, 1:1) | `/groups`, `/groups/[groupId]`, `/groups/one-on-one`, `/groups/trainer/[code]` | `lib/group-booking` | player, coach | dl.coachhouse |
| 59 | Camp Blueprint | `/camp` | `components/camp/camp-view`; `lib/camp` | coach (facilitator), guardian (consent by email) | dl.camp |
| 60 | Quick Screen at events (QR) | `/screen`, `/screen/program/[lane]` | `lib/screen` | player (signed-out) | no world place: the event QR flow, signed-out by design |
| 61 | Squads and teams | `/squads`, `/squads/[id]`, `/squads/join/[token]` | `lib/groups`; `components/groups` | player | com.clubhouse |
| 62 | Creator team (public profiles) | `/team`, `/team/[slug]` | `lib/creator/creatorCatalog` | player | com.clubhouse; the team page itself is public |
| 63 | Triumph Arena (LC duels; teen arena) | `/arena` | `components/arena-view`, `components/arena/teen-arena-view`; `lib/arena*` | player (teen rules kept) | fh.arena |
| 64 | Mastery ladder | `/ladder` | `components/ladder-view`; `lib/mastery` | player | fh.banners, fh.arena |
| 65 | Weekly challenges (Signature) | `/signature` | `components/signature-view`; `lib/signature` | player | xr.board, fh.banners |
| 66 | Challenges and challenge links ("Beat my card") | `/profile/challenges`, `/c/[code]`, `/c/[code]/play`, `/multiplayer` | `lib/social/challenge-service`, `ChallengeLink`; `components/mp/multiplayer-lobby` | player (guests can play a link) | xr.board, ev.kiosks, ven.legends |
| 67 | Live events | `/live`, `/live/schedule` | `components/live-view`; `lib/live` | player | xr.tallscreen, fh.stadium, xr.inkstand |
| 68 | Coach referral | `/profile/referrals` | `lib/marketing/coachReferral` (flag; verified adults) | player (adult) | sts.fence |
| 69 | Profile, your week, history | `/profile`, `/profile/edit`, `/profile/week`, `/sessions` | `lib/profile-v2`, `components/profile-view`, `components/sessions-view` | player | sts.home |
| 70 | Someone else's profile (friends only, teens private) | `/u/[slug]` | `lib/profile-v2/visibility` | player | link only today; visiting a friend's place is a later idea under the same privacy rules (§4) |
| 71 | Account and settings | `/account`, `/settings` | `components/account/account-settings` | player | sts.home |
| 72 | Create hub (nine disciplines) | `/create`, `/create/[discipline]` | `components/creator/creative-hub`; `lib/creator/creative-card-types.ts` | player (teens create privately) | sr.maker, ven.artwalls, sr.records, sr.cinema |
| 73 | Creator (look and athlete) | `/creator`, `/creator/athlete` | `app/creator/_components/hub`; `lib/creator/athleteAxes-server` | player | sr.chair, sr.maker |
| 74 | The Closet (the look studio) | `/closet` | `components/closet-view` | player | sr.chair |
| 75 | Creator Cards (public card, editor) | `/card/[slug]` | `CreatorCard` (prisma); `components/creator/creator-card.tsx`, `card-editor.tsx` (on `/profile/edit`); `lib/creator/card-service` | player (adults public; CARD-SAFE-1) | ev.* (Evolution Hall), ven.walkoffame, ven.legends, sts.home door |
| 76 | Boost cards (bought with shards) | `/cards` | `components/cards-view`; `lib/wallet` | player | mk.boost (not Creator Cards) |
| 77 | Nexus Studio (editor; founder/admin today) | `/studio`, `/play/shared`, `/play/shared/[token]` | `components/nexus-studio/studio-app`; `lib/nexus-studio/**` (`audience.ts`) | admin today; makers later | nx.* (the Nexus campus), com.portals |
| 78 | Marketplace | `/market` | `lib/babylon/marketplace/MarketplaceHub` | player (selling 18+) | mk.bazaar |
| 79 | Store, shop, shards, FEL Pro | `/store`, `/shop`, `/shop/shards`, `/pro` | `components/wallet/coin-store`, `components/shop-view`, `components/wallet/shard-store`; `lib/stripe` | player (purchases 18+) | mk.store |
| 80 | Wallet | `/wallet` | `components/wallet/*`; `lib/wallet` | player | mk.ledger |
| 81 | Books (the press) | `/press`, `/press/[slug]`, `/press/library`, `/press/receipt` | `lib/books` | player | mk.press, xr.inkstand |
| 82 | Play tab, All modes, Venues | `/play`, `/modes`, `/venues` | `components/shell/*`; `lib/nav/families.ts`, `doors.ts` | player | xr.mapstone (the menus stay) |
| 83 | Support | `/support` | `lib/legal/business` | player | xr.mapstone (help link) |
| 84 | Map preview (baked maps, three.js) | `/play/map-preview` | `app/play/map-preview/_components/preview-client` | admin / dev | no world place: an internal preview |
| 85 | Guest first dunk | `/try` | `components/games/guest-dunk-shell` | guest | no world place: signed-out landing before an account |
| 86 | Landing | `/` | `components/guest-landing-hero` | guest | menu only: the front door of the site |
| 87 | Public bio, media kit, work with us | `/links`, `/media-kit`, `/work-with-us`, `/work-with-us/demo` | `lib/links/hub`, `lib/creator/creatorCatalog`, `lib/creator/inquiry` | public | no world place: outward-facing pages |
| 88 | A texted link (open preview) | `/p/[token]` | `lib/share/service` | public | no world place: arrives by link |
| 89 | Sign-in, sign-up, age | `/login`, `/signup`, `/age` | `components/auth-form`, `components/age-step`; `lib/privacy/ageScreen` | everyone | menu only: before the world; the age step keeps its real flow |
| 90 | Onboarding (first win, coach setup, Mirror intake) | `/welcome`, `/welcome/first-win`, `/welcome/coach-setup`, `/welcome/mirror-intake` | `lib/onboarding` | player, coach | menu only: runs once, before the city |
| 91 | Guardian consent and reports | `/consent/guardian`, `/consent/guardian/[token]`, `/guardian/report/[token]` | `lib/consent`, `lib/coach/guardianReportServer` | parent / guardian | no world place: emailed links; must keep the real-page flow |
| 92 | Legal and licences | `/privacy`, `/terms`, `/coach-terms`, `/store-terms`, `/purchase-terms`, `/screen/privacy`, `/credits` | `lib/policies`, `lib/*-terms`, `components/credits` | everyone | menu only: legal text stays on its pages, unchanged |
| 93 | Admin | `/admin/funnel`, `/admin/metrics`, `/admin/review`, `/coach/admin`, `/coach/admin/library`, `/coach/admin/programs` | `lib/admin/requireAdmin` | admin | no world place: staff tools |
| 94 | Dev pages (35) | `/dev/*` | `app/dev/**` | dev | no world place: development rigs |

---

## 2. The home city: Lanternside `[PLACEHOLDER]`

**Why the light theme.** The story's light is already named: the Lamplighter, the Glints, the Lantern Gym, the Lamplit Gate, the
Everlit Arena. Chapter 2's whole idea is that playing keeps the lights on. So the home city is **the city where the lights stay on**.
Its districts are lit as you bring play back.

**Where it sits.** On **Hearthland**, the home continent (owner pick 2026-12-03, rung 1 of the ladder).
- Chapters 1 and 2 stay on foot and through gates, as the owner decided.
- From Chapter 3 you fly out of the city over Hearthland.
- Later the Rebound leaves from Skyfield for the planets.

### 2.1 The map

```
                                   N (−z)
                     ┌───────── Highpine Lift (edge) ─── to the Mountain zone
    ┌────────────────┼──────────────────┬──────────────────┬───────────────┐
    │                │  CEDAR STEPS     │  FLOODLIGHT HILL │               │
    │                │  dojo, ring hall,│  Lantern Gym,    │   SKYFIELD    │
    │   VENICE       │  cage, yard,     │  Triumph Arena,  │   (edge)      │
 W  │   BEACH        │  Canopy Court    │  stadium, park,  │   airfield,   │  E
sea │  (as built,    ├──────────────────┤  Physics Arena   │   the Hangar  │
    │   5 × 8)       │  SOUNDCHECK ROW  ├──────────────────┤   ── to the   │
    │  courts, skate,│  studios, Nexus, │  CROSSROADS      │   Canyon &    │
    │  surf, sand,   │  rooftop court   │  COURT (downtown)│   Sky zone    │
    │  boardwalk     ├──────────────────┤  gates, metro,   │               │
    │                │  THE COMMONS     │  Evolution Hall  │               │
    │                │  (the park)      ├──────────────────┼───────────────┤
    │                │                  │  HEARTH MARKET   │  DAWNLINE     │
    │                ├──────────────────┼──────────────────┤  CAMPUS       │
    │                │  STORMSIDE       │                  │  (east, where │
    │                │  (childhood      │  Lantern Line    │   the sun     │
    │                │   neighbourhood) │  south yard      │   comes up)   │
    └── pier ── boat ┴── HARBORLINE (the working waterfront, south) ───────┘
          to the Coast & Islands
                                   S (+z)
```

The frame is the Adventure's. It uses 64 m world pieces, in metres, with x running west (−) to east (+) and north at −z: the frame
`layout.ts` already uses for Venice. **Venice keeps its own coordinates as the city's west block**, so nothing built there moves.

| District | Pieces (64 m) | About | Theme | Places |
|---|---|---|---|---|
| Crossroads Court | 4 × 4 | 256 m | downtown, story hub, transit, Creator Cards, the channel | 20 |
| Venice Beach | 5 × 8 (as built) | 320 × 512 m | the beach, the boardwalk, the courts | 24 |
| Stormside | 5 × 4 | 320 × 256 m | the childhood neighbourhood | 10 |
| The Commons | 5 × 4 | 320 × 256 m | the park: courts, party, clubhouse | 8 |
| Soundcheck Row | 5 × 3 | 320 × 192 m | arts, music, dance, the Nexus | 19 |
| Hearth Market | 4 × 3 | 256 × 192 m | food, shops, money, books | 9 |
| Dawnline Campus | 4 × 5 | 256 × 320 m | training, recovery, learning, coaching | 8 |
| Floodlight Hill | 4 × 5 | 256 × 320 m | the big stages | 8 |
| Cedar Steps | 5 × 3 | 320 × 192 m | the fighting quarter | 5 |
| Harborline | 15 × 3 | 960 × 192 m (the circuit fills most of it) | karts, garage, free run | 3 |
| Skyfield (edge) | 6 × 8 | sparse | the airfield and the Hangar | 2 |
| Highpine Lift (edge) | 2 × 3 base | the mountain is its own zone | the cable car | 1 |

**The whole city is about 21 × 16 pieces, about 1.3 × 1.0 km: six times Venice.** Most of it is streets, sand, lawn and sky,
which is cheap to draw. `assumption:` these sizes are first-cut figures for the shell phase to measure; they are not tuned
numbers.

### 2.2 The districts: theme, look and mood

| District | Theme | Look and mood |
|---|---|---|
| **Crossroads Court** | Downtown: the square where every road and every gate meets. The story hub, grown into the heart of the city. | A wide stone square round a dry fountain that becomes a light fountain when restored; lamp posts the Lamplighter tends; a ring of gate arches; tall buildings with one giant screen; the Lantern Line's central station below. Warm evening light, busy, hopeful. |
| **Venice Beach** | The beach, the boardwalk and the courts: the game's home ground and the owner's named place (2026-11-17). The shipped `/play/venice` hub becomes this district, layout and all (`lib/adventure/venice/layout.ts`). | Golden hour, sea to the west, palms, painted walls, the pier, the four courts. Loud, sunny, everybody playing. |
| **Stormside** | The childhood neighbourhood: where you first played. Chapter 2's Stormside Courts, walkable from your own front door. | Low-rise flats, chain-link, a cracked park court with one bent rim, a corner store, a school yard and a handball wall, a bus stop. Grey and storm-dimmed until Chapter 2 plays the colour back; then washing lines, music from windows, kids on every court. |
| **The Commons** | The big park in the middle of the city: outdoor courts, a party lawn, the bandshell, the clubhouse. Where people meet. | Lawns and big trees, the cherry-blossom court, night lights on poles, a bandshell with a screen, picnic tables. Relaxed, social, families. |
| **Soundcheck Row** | The arts quarter: music, dance, acting, film, making things, the look you wear. | Brick warehouses turned into studios, murals, string lights, a rooftop court above it all. Always some music leaking out of a door. Best at dusk and night. |
| **Hearth Market** | Food and shops: the restaurants, the market hall, the stores, the bank, the bookshop. Every till is a real page. | Covered market streets, food smells drawn as steam and lanterns, awnings, a clock tower. Warm, crowded at lunch and dinner. |
| **Dawnline Campus** | Training, learning, recovery and coaching: the gym, the library, the coaches, the camp. | A clean campus at the city's east side where the sun comes up first: glass gym fronts, a running loop, a library with long tables, a field with lines painted for testing. Early-morning energy. |
| **Floodlight Hill** | The big stages: the old gym, the indoor arena, the stadium, the ballpark, the Physics Arena, the tennis centre. The rise, made of buildings. | A hill crowned with floodlight towers you can see from everywhere in the city. Banners, ticket gates, big concourses. Quiet by day, roaring at night. |
| **Cedar Steps** | The fighting quarter on the wooded hill: dojo, ring hall, cage, tournament yard. | Stone steps through cedars, lanterns on the gravel, a shrine courtyard at the top, the forest edge behind. Calm and disciplined. |
| **Harborline** | The working waterfront: the kart circuit, the garage, the freight yard where you free-run. | Cranes, container stacks, a hump bridge, the marina hairpin, sodium lights. Industrial, fast, a bit loud. |
| **Skyfield** (edge) | City edge, east: the airfield for the planes and the hangar where your ship is rebuilt. | Open grass and runways, wind socks, a control tower, one enormous hangar with its doors half open. Big sky; the canyon country starts beyond the fence. |
| **Highpine Lift** (edge) | City edge, north: the cable car up the mountain, for the snow sports. | A base station of timber and glass at the foot of the pines, cable car cabins sliding up into cloud, a warming lodge. The mountain itself is its own zone. |

### 2.3 The owner's asks, and where every play mode lives

**The owner's named asks:**

| Ask | Where |
|---|---|
| A music studio | **Groove Academy** (`sr.studio`), with **Deep Crates** the record shop (`sr.records`) and the **Boardwalk Stage** outdoors |
| A dance studio | **The Cypher** (`sr.cypher`), with **The Stoop** in Stormside and the Boardwalk Stage |
| Basketball gyms | **The Lantern Gym** (`fh.lanterngym`, old indoor gym, story World 3's name) |
| The outdoor courts | Venice's four courts, the **Commons Courts**, **Blossom Park**, **Canopy Court**, the **Night Rooftop**, Stormside's **First Court**, **School Yard** and **Block Court** |
| The indoor arena | **Triumph Arena** (`fh.arena`); the art plan's indoor-arena court location (wood floor, glass board) is its court |
| Race tracks | **The Harbor Circuit** (`hb.circuit`) and **Pit Row Garage**, plus every racing route's start grid placed in the city (table below) |
| Gyms | **Dawnline Fitness** (`dl.gym`), the **Weight Pen** at Venice, the **Measuring Field**, the **Fitness Trail** |
| Restaurants | **The Fuel Counter** (diner: MealRx and the grocery list), **the Market Hall** (FEL Kitchens' market), **the Late Bowl** (night noodles), **the Juice Shack** (Venice), the **Corner Store** (Stormside). All open FEL Kitchens. Food is flavour, never a stat buff (§6 decision 8) |

**Every play mode** has a primary home: the place you walk to first. Most modes also have more doors.

| Mode | Route | Primary home | More doors |
|---|---|---|---|
| Flight Night | `/play/dunk` | Court 3, Venice | Triumph Arena (contest nights), Blossom Park |
| Prove It | `/play/dunkduel` | Court 3, Venice | — |
| Ones | `/play/onevone` | Court 1, Venice | Commons Courts, First Court, Lantern Gym, Blossom, Canopy, Night Rooftop, Block Court |
| Threes | `/play/threevthree` | Court 2 (The Run), Venice | Commons Courts, Block Court, School Yard, Lantern Gym |
| Downtown | `/play/threepoint` | Court 4, Venice | Triumph Arena |
| Game Night | `/play/carnival` | Court 4, Venice | — |
| Hang Time (IRL) | `/play/irl` | The Camera Hoop, Venice | — |
| Physics Arena (all its sports) | `/play/arena` | The Physics Arena, Floodlight Hill | — |
| The Hundred | `/play/karate` | Cedar Dojo | — |
| Storm Duel | `/play/karate-vs` | Cedar Dojo | The Ring, Venice |
| Ring's Edge | `/play/mixedcombat` | The Ring Hall | The Ring, Venice |
| Duel | `/play/duel` | The Neon Cage | The Ring, Venice |
| Showdown | `/play/showdown` | The Tournament Yard | The Ring, Venice |
| Venice Lines (skate) | `/play/skateboard` | The Bowl, Venice | City Plaza look = Crossroads Court; The Warehouse = Harborline |
| Gate Crasher (snow) | `/play/snowboard` | The Cable Car, Highpine (edge) | The Mountain zone (later) |
| The Break (surf) | `/play/surf` | The Break, Venice | Sunset Point and The Reef in the Coast & Islands |
| Stomp (big air) | `/play/big-air` | The Cable Car, Highpine (edge) | The Mountain zone |
| Velocity Kart | `/play/velocity-kart` | The Harbor Circuit | start grids below |
| Aero Aces | `/play/aero-aces` | The Airfield, Skyfield (edge) | The Canyon & Sky zone |
| Free Run | `/play/freerun` | The Freight Yard | tracks below |
| Beach Sprint | `/play/sprint` | The Start Line, Venice | Floodlight Stadium (Night Meet) |
| Breakaway (football) | `/play/football` | Beach Bowl, Venice | Floodlight Stadium (Gridiron, The Dome) |
| Twelve Yards (soccer) | `/play/soccer` | Beach Pitch, Venice | Floodlight Stadium; the Street Cage look in Stormside |
| Baseball | `/play/baseball` | The Sandlot, Venice | Hilltop Ballpark |
| Moonshot Derby | `/play/derby` | The Sandlot, Venice | Hilltop Ballpark (Night Game) |
| Match Point (tennis) | `/play/tennis` | The Paddle Courts, Venice | The Clay Courts (Red Clay, The Lawn) |
| Tiebreak Blitz | `/play/tiebreak` | The Paddle Courts, Venice | The Clay Courts |
| Beach Rally (volleyball) | `/play/volleyball` | The Nets, Venice | The Gym look at the Lantern Gym |
| The Loop (golf) | `/play/golf` | The Pitch-and-Putt, the Commons | Coastal Links in the Coast & Islands (the full course) |
| Brain Brawl | `/play/brain-brawl` | The Boardwalk Arcade | The Bandshell |
| Spot the Scene | `/play/who-scene-it` | The Scene Vault | The Screen (Venice), the Bandshell |
| The Cypher (dance) | `/play/dance` | The Cypher studio | Boardwalk Stage, The Stoop |
| Groove Academy (music) | `/play/music` | Groove Academy studio | Deep Crates, Boardwalk Stage |
| The Read (acting) | `/play/acting` | The Read theatre | Boardwalk Stage |
| Open Run (story) | `/play/adventure` | Crossroads Court and the Gate Ring | the Lamplit Gate (Venice), the First Court |
| Adventure BR (unlisted) | `/play/adventure-br` | the Gate Ring's side arch, dark until listed | — |
| Coast & Islands | `/play/coast` | The Pier End's boat | — |
| The Sanctuary | `/play/sanctuary` | The Garden Gate, Stormside | your partner at your door |
| Mirror, drills | `/play/mirror`, `/play/drills` | The Recovery Room, The Drill Court | — |
| Play with friends | `/play/party` | The Picnic Lawn | The Bandshell |
| Homebrew Shelf (flagged) | `/play/gb-shelf` | a cabinet in the Boardwalk Arcade, only while its flag is on | — |
| Iron Paradise (parked) | `/play/training` (redirects to `/train`) | Dawnline Fitness | — |

"derby" here is **Moonshot Derby**, the home-run derby, as the code names it. `assumption:` the owner's "derby" meant this mode,
not a car derby. A car derby would be a new mode, so it is not in this spec.

**Every racing route at its real place.** The modes' existing circuits, tracks and looks become places with a start grid or a
start line. Walking up offers that circuit. A pre-pick parameter like `?circuit=` is **new and additive**, routed to the racing
lane. Until it exists the door opens the mode and its own picker.

| Route (existing data) | Mode | City place |
|---|---|---|
| Harbor Run | Velocity Kart | Harborline (the home circuit) |
| Boardwalk Loop | Velocity Kart | Venice boardwalk |
| Stadium Oval | Velocity Kart | Floodlight Stadium |
| Rooftop Circuit | Velocity Kart | Soundcheck Row's roofs |
| Alpine Descent, Summit Climb | Velocity Kart | Highpine (edge) |
| Orbit Station | Velocity Kart | the Hangar, after the ship |
| Neon Skyline | Aero Aces | over the city at night, from the Airfield |
| Red Rock Canyon, Ember Caldera | Aero Aces | the Canyon & Sky zone, from the Airfield |
| Frostbite Caverns | Aero Aces | the Mountain zone |
| Coconut Cove | Aero Aces | the Coast & Islands |
| Freight Terminal Grid | Free Run | Harborline |
| Neon Rooftop Run | Free Run | Soundcheck Row's roofs |
| Overgrown Hydro-Dam | Free Run | Highpine's dam (edge) |
| Sunken Temple Highway | Free Run | the Temple Wilds (later zone) |
| Beach Dash, Night Meet, Stadium Straight | Beach Sprint | Venice bike path, Floodlight Stadium |
| Venice Park, City Plaza, The Warehouse | Venice Lines | Venice, Crossroads Court, Harborline |
| Alpine Run, Night Park, Glacier | Gate Crasher | the Mountain zone |

### 2.4 The edge: what the city can't hold

| Needs | Edge place | Links to | Why not inside |
|---|---|---|---|
| Snow (Gate Crasher, Stomp) | **Highpine Lift**, north | the Mountain zone (VENICE-HUB-PLAN §3) | a 678 m run and snowfields |
| Flight (Aero Aces; later the partner's open flight) | **Skyfield**, east | the Canyon & Sky zone; from Chapter 3, Hearthland itself | 40 m/s cruise crosses the city in 30 s |
| The full golf course, more surf | **The Pier End**, Venice | the Coast & Islands (`/play/coast`, built) | a links course and reefs |
| The forest, the shrine, the dam (story World 1's feel) | **The Art Walls' gap**, Venice | the Temple Wilds (later) | dense forest is the costliest thing to stream |
| Space | **The Hangar**, Skyfield | the planets | — |

### 2.5 Planets and continents (after Chapter 2)

Each world is a rung of the rise and a world the grey drained (owner 2026-12-03). It holds **themed versions** of the city's
places, all drained when you land, plus its own story levels. The ladder names are the owner's.

| World | How you get there | Its version of the city | Its places, drained until you bring play back |
|---|---|---|---|
| **Hearthland** (home continent) | open flight from Skyfield, Chapter 3 | the city's surroundings: towns, other street courts, the first team | town courts, a team gym |
| **Duneward** (far continent) | the longest flight, Chapters 5–6 | desert pro-am | desert courts, the Desert Course (golf's existing look), a desert kart circuit, a market town diner |
| **Tidemere** (planet 1) | The Rebound | the famous beach courts | a beach version of every Venice spot, a beach cypher |
| **Lumen** (planet 2) | The Rebound | the training world | training halls (Dawnline's echo), Recovery and Measuring halls, practice rooms |
| **Seedfall** (planet 3) | The Rebound | where you become the coach | its first school, a coach house, the kids' courts |
| **The Everlit Arena** (finale) | The Rebound, with everyone you lifted | the biggest arena in the universe | the arena's dunk stage, the hall of everyone you lifted |

Each world gets a **landing square** (the JSON's `pl.*` entries) with:
- a local guide;
- a callboard;
- a map stone;
- a small card house;
- a diner.

The same kit is re-dressed, so a world is a re-skin of proven places plus its story set. It is not a new city.

### 2.6 Restoring the city (core open, the rest by story)

| When | What comes back | Flag (proposed; only `chapter.ch01.done` exists today) |
|---|---|---|
| **Day one (core)** | Crossroads Court, the metro, your home, Venice as shipped, the Commons, every real-service building (Hearth Market, Dawnline Campus), Evolution Hall, the Nexus campus's doors, the Garden Gate, the Physics Arena | — |
| Chapter 1 done | Cedar Steps (the fights and spells you just learned), Groove Academy, The Cypher, Deep Crates, the Pitch-and-Putt; the square's fountain runs as light | `chapter.ch01.done` (exists: `story/flags.ts` `chapterDoneFlag`) |
| Chapter 2, beat by beat | The First Court (beat 4), the School Yard and the Corner Store (beat 9), the Block Court (beat 10) | `ch02.b04`, `ch02.b09`, `ch02.b10` (new) |
| Chapter 2 done | The Stoop, the Fence, The Read, The Scene Vault, the Night Rooftop, the Radio Tower, and **the Lantern Gym** (the gap in the clouds) | `chapter.ch02.done` |
| Chapter 3 done | Triumph Arena, the stadium, the ballpark, the clay courts, the Hall of Banners, Harborline, the Airfield, the Cable Car | `chapter.ch03.done` |
| End of Chapter 6 | The Hangar: the Rebound flies | `story:ship` (new) |
| Chapters 7–9, finale | each planet | `planet.<id>` (new) |

`assumption:` the beat flags `ch02.bNN` follow STORY-PROPOSALS §3.2's beat numbers. Chapter 2 is not built, so they are proposed
names for the chapter's lane.

**The door rule.** A story place is never a locked game:
- the menu always opens its mode;
- its door works while it is drained (recommended, §6 decision 3).

Being drained changes how a place feels, never what it does:
- the grey grade, no music, no NPCs, a "relit in Chapter N" sign;
- no trophy case or legends wall yet.

---

## 3. Every place: the spec cards

**117 places in the city.** Each card's header gives:
- the name, the id (the JSON's `id`), interior or open-air, the build phase (§6) and the unlock rule;
- **NEW** where the place needs something that does not exist;
- "waits on" where it depends on another plan's phase (`finish-pNN` = `docs/PLAN-FINISH-10PHASE.md`).

The fields below the header:

| Field | What it holds |
|---|---|
| *Looks* | outside and inside |
| *Enter* | door, ring, NPC or vehicle |
| *Do* | the mode or feature it launches, then the small in-world things |
| *Who's there* | the NPCs and other players |
| *Drained → restored* | the two states |
| *Planets* | its themed versions |
| *Opens* | the exact existing routes or mode keys |

Rules every card shares, so they are not repeated:
- **Same player, look and party.** A door opens the page a menu opens, with `?from=city&spot=<id>` added. Every page reads the look
  and the party itself (VENICE-HUB-PLAN §4).
- **Real pages own everything real.** Prices, payments, terms, consent, age rules, sign-in, adult gates and teen rules live on the
  page, unchanged. A building only opens it.
- **Walk-up cards are one tap**, like the shelf. A place that opens several things shows one card with a row per thing.
- **"Small" interactions are presentation only.** Sitting, emotes, watching, eating and posters pay nothing and change no stat.
  Anything that would touch progression is the owner's call.

### 3.1 Crossroads Court (`crossroads`) — 20 places

**Crossroads Court (the square)** · `xr.square` · open-air · phase 1 · core (open from day one)

- *Looks:* Open-air. A stone square round a fountain, lamp posts, benches, the gate ring on its north side, the Tall Screen on the east tower.
- *Enter:* You arrive here on first load and after any fast travel to "Downtown". It has no door: walk in from any street.
- *Do:* Meet the Lamplighter, who gives the next story step (opens **Open Run**, `/play/adventure`). Small: sit on the fountain rim; watch street players; the Lamplighter lights the lamps at dusk; a busker plays your walk-out song if you set one.
- *Who's there:* The Lamplighter (NPC; brief, as the story asks); passers-by; party members (later).
- *Drained → restored:* Core: never drained. It is lit and staffed from day one. The fountain is dry until Chapter 1 is done, then runs as light.
- *Planets:* Every planet has its own landing square with a local guide in the Lamplighter's role (names for later cards).
- *Opens:* `/play/adventure`

**The Gate Ring** · `xr.gates` · open-air · phase 2 · core (open from day one)

- *Looks:* Open-air. Stone arches round the north side of the square, each with its world's light: Stonerise (World 1), Stormside (now a street away), the Lantern Gym (Floodlight Hill).
- *Enter:* Walk through an arch; a one-tap card names the chapter and "Continue".
- *Do:* Opens the Open Run at the right chapter (`/play/adventure`). A side arch opens the bot Battle Royale (`/play/adventure-br`) only once the owner lists it; today it is unlisted, so the arch stays dark. Small: a glint drifts out of a lit arch; the arches you finished keep their light.
- *Who's there:* The Lamplighter at the arches; the Glints.
- *Drained → restored:* Each arch is grey until its chapter is reached, then lit; Stonerise's arch is lit from day one (Chapter 1 is the start).
- *Planets:* On a planet the gate ring becomes the landing pad's story board for that world's chapter.
- *Opens:* `/play/adventure`, `/play/adventure-br`

**Lantern Line Central** · `xr.station` · interior · phase 1 · core (open from day one) · **NEW**

- *Looks:* Outside: a glass canopy over stairs down; a lit line map. Inside: one platform hall, light scene.
- *Enter:* Stairs (door). Or tap any Lantern Line stop on the map from anywhere: fast travel.
- *Do:* Fast travel to every stop the player has visited (a stop list, not a free teleport to any point). Small: the map on the wall shows which places are lit; a busker on the platform.
- *Who's there:* Commuters (crowd bodies); a station attendant who points you to new stops.
- *Drained → restored:* Core: never drained. It is lit and staffed from day one.
- *Planets:* Planets have no metro: a shuttle from the landing pad does the same job.
- *Opens:* — (NEW: no route yet)

**The Callboard** · `xr.board` · open-air · phase 3 · core (open from day one)

- *Looks:* Open-air. A big cork-and-chalk board on the station wall with this week's challenges pinned up, each with the current top three.
- *Enter:* Walk up; the board is one card with tabs.
- *Do:* Weekly challenges (`/signature`), your challenges and friends' (`/profile/challenges`), async duels (`/multiplayer`), today's drill (`/train/today-drill`), and the daily card challenge (§4c). Small: tear off a challenge slip (it pins to your phone's map); chalk your initials beside a beaten time.
- *Who's there:* Players reading the board; a kid who chalks up new times.
- *Drained → restored:* Core: never drained. It is lit and staffed from day one.
- *Planets:* Each planet's square has its own callboard with that world's challenges.
- *Opens:* `/signature`, `/profile/challenges`, `/multiplayer`, `/train/today-drill`

**The Inkstand** · `xr.inkstand` · open-air · phase 3 · core (open from day one)

- *Looks:* Open-air. A green newsstand kiosk with racks of covers and a hand-chalked "tonight" sign.
- *Enter:* Walk up to the counter; one card.
- *Do:* The press and the books (`/press`), the knowledge feed (`/learn/feed`), what is on live tonight (`/live/schedule`). Small: the headline rack shows real results ("Ones: new top score at Court 1"); buy nothing, just read; the vendor greets you by name once you are regulars.
- *Who's there:* The vendor (NPC, keeps hours); readers.
- *Drained → restored:* Core: never drained. It is lit and staffed from day one.
- *Planets:* On planets the newsstand prints that world's news: how much colour is back.
- *Opens:* `/press`, `/learn/feed`, `/live/schedule`

**The Tall Screen** · `xr.tallscreen` · open-air · phase 4 · core (open from day one)

- *Looks:* Open-air. A screen up the side of the tallest tower, facing the square.
- *Enter:* Look up; tap the screen card from anywhere in the square.
- *Do:* Live events (`/live`). Between events it shows the city's leaderboards and Creator Cards on big plays (§4c). Small: a crowd gathers in the square when something is live; you can sit and watch.
- *Who's there:* A crowd that forms for live events.
- *Drained → restored:* Core: never drained. It is lit and staffed from day one.
- *Planets:* Every planet's arena district gets a screen like it.
- *Opens:* `/live`

**The Map Stone** · `xr.mapstone` · open-air · phase 1 · core (open from day one)

- *Looks:* Open-air. A waist-high stone table carved with the city map, lit where places are restored.
- *Enter:* Walk up; it is the quick menu in stone.
- *Do:* Every mode in one list (`/modes`), every venue (`/venues`), help (`/support`), and fast travel to any place you have unlocked. Small: lit places glow; tap one to set a waypoint.
- *Who's there:* Tourists; nobody else.
- *Drained → restored:* Core: never drained. It is lit and staffed from day one.
- *Planets:* A small map stone at every planet's landing square.
- *Opens:* `/modes`, `/venues`, `/support`

**Evolution Hall [PLACEHOLDER]** · `ev.hall` · interior · phase 4 · core (open from day one)

- *Looks:* Outside: a tall gallery on the square's west side, a frieze of card frames over the doors, its windows showing the featured cards. Inside: a central atrium and four wings.
- *Enter:* Main doors (door).
- *Do:* The Creator Card house. Tap any framed card to open its real page (`/card/<slug>`). Small: the featured wall rotates; your own card hangs in the "local" wing once published; sit on the benches. Only `published` cards of adult owners show (CARD-SAFE-1: no public card for an under-18 account).
- *Who's there:* A curator NPC; visitors; the owner's card by the door.
- *Drained → restored:* Core: never drained. It is lit and staffed from day one.
- *Planets:* Each planet's square gets a small card house with the cards of the people you lifted there.
- *Opens:* `/card/[slug]`

**The Frame Walls** · `ev.walls` · interior · phase 4 · core (open from day one)

- *Looks:* Inside Evolution Hall: walls of framed cards in four rows: Featured, Rising, Local Legends, Teachers.
- *Enter:* Walk the atrium.
- *Do:* Each frame opens `/card/<slug>`. Rows are read from data the app already has: Featured (owner-curated), Rising (most-improved PRQ or new highs), Local Legends (top of each court or mode), Teachers (the Teacher badge). Only `published` cards of adult owners show (CARD-SAFE-1: no public card for an under-18 account).
- *Who's there:* Visitors.
- *Drained → restored:* Core: never drained. It is lit and staffed from day one.
- *Planets:* None.
- *Opens:* `/card/[slug]`

**The Print Studio** · `ev.print` · interior · phase 4 · core (open from day one) · **NEW**

- *Looks:* Inside Evolution Hall: a photo booth, a light table of frames, a press.
- *Enter:* Step into the booth.
- *Do:* Design your card: a pose and photo captured in-game in the booth (NEW), then the real card editor (`/profile/edit`, `components/creator/card-editor.tsx`): accent, which stat blocks show (`showStats`), up to six pinned highlights, publish. Publishing stays on the page.
- *Who's there:* The printer NPC.
- *Drained → restored:* Core: never drained. It is lit and staffed from day one.
- *Planets:* None.
- *Opens:* `/profile/edit`

**The Challenge Kiosks** · `ev.kiosks` · open-air · phase 4 · core (open from day one)

- *Looks:* Inside Evolution Hall: a kiosk under each framed card.
- *Enter:* Tap the kiosk.
- *Do:* "Beat my card": play the creator's signature mode against their best through a challenge link (`ChallengeLink`, `/c/<code>`, `/c/<code>/play`). The challenge pages keep their own rules (48 h, guest play, receipts).
- *Who's there:* Challengers queueing.
- *Drained → restored:* Core: never drained. It is lit and staffed from day one.
- *Planets:* None.
- *Opens:* `/c/[code]`, `/c/[code]/play`

**The Teacher Wing** · `ev.teachers` · interior · phase 4 · core (open from day one)

- *Looks:* Inside Evolution Hall: a quieter wing with Teacher-badged cards and a course board.
- *Enter:* Walk in.
- *Do:* A teacher's card opens their courses (`/education/course/<id>`) and booking (`/coach/<slug>`); "Teach on FEL" opens `/teach`. All money and booking on the real pages.
- *Who's there:* Teachers (by their cards).
- *Drained → restored:* Core: never drained. It is lit and staffed from day one.
- *Planets:* Seedfall's school has its own teacher wall.
- *Opens:* `/education/course/[id]`, `/coach/[slug]`, `/teach`

**The Voice Booth Wall** · `ev.voices` · interior · phase 8 · core (open from day one)

- *Looks:* Inside Evolution Hall: a booth with a mic and the voice cast's cards.
- *Enter:* Walk up; press the mic.
- *Do:* Shows a voice cast member's Creator Card only once their card is `signed` (SPEC-THE-MIC: a real take is never used without a signed card). Press the mic to hear a sample line.
- *Who's there:* The MCs (by card).
- *Drained → restored:* Core: never drained. It is lit and staffed from day one.
- *Planets:* None.
- *Opens:* `/card/[slug]`

**Made by Players stand** · `ev.madeby` · interior · phase 4 · core (open from day one) · **NEW** · waits on finish-p08

- *Looks:* Inside Evolution Hall: a stand of cabinets for published player-made venues and modes, each with its maker's card.
- *Enter:* Walk up.
- *Do:* Plays a published made game (NEW: needs Nexus publishing, finish phases 8–10). Moderated only.
- *Who's there:* Makers.
- *Drained → restored:* Core: never drained. It is lit and staffed from day one.
- *Planets:* None.
- *Opens:* — (NEW: no route yet)

**The Broadcast House [PLACEHOLDER]** · `bc.house` · interior · phase 4 · core (open from day one) · **NEW**

- *Looks:* Outside: a studio block on the square's east side under the Tall Screen, an ON AIR light, posters of the next show. Inside: the set, the green room and the show board.
- *Enter:* Front door.
- *Do:* The home of the in-house channel (§4f). It opens the Live page (`/live`) and the schedule (`/live/schedule`, behind its flag). Small: watch a taping through the glass; the hosts' cards on the wall.
- *Who's there:* The hosts (the voice cast, by their signed cards); a floor manager NPC.
- *Drained → restored:* Core: never drained. It is lit and staffed from day one.
- *Planets:* A small broadcast booth on each planet reports that world's colour coming back.
- *Opens:* `/live`, `/live/schedule`

**The Set** · `bc.set` · interior · phase 8 · core (open from day one) · **NEW**

- *Looks:* Inside the Broadcast House: an original set (a court-floor stage, three stools, a scorer's-table desk, the channel's mark).
- *Enter:* Walk onto the set between tapings.
- *Do:* Stand on the set; sit on a host's stool for a photo (the Photo Booth path, §4b). During a taping, watch from the floor.
- *Who's there:* Hosts during tapings.
- *Drained → restored:* Core: never drained. It is lit and staffed from day one.
- *Planets:* None.
- *Opens:* `/live`

**The Green Room** · `bc.greenroom` · interior · phase 8 · core (open from day one) · **NEW**

- *Looks:* Inside the Broadcast House: a sofa, a mirror with bulbs, the run-sheet on the wall.
- *Enter:* Door off the set.
- *Do:* Read the next show's run-sheet; the hosts' signed cards; sit on the sofa.
- *Who's there:* The hosts between segments.
- *Drained → restored:* Core: never drained. It is lit and staffed from day one.
- *Planets:* None.
- *Opens:* — (NEW: no route yet)

**The Show Board** · `bc.showboard` · open-air · phase 4 · core (open from day one)

- *Looks:* Inside the Broadcast House lobby: a board of upcoming shows, streams and events.
- *Enter:* Walk up.
- *Do:* The weekly show, the owner's live slots (`lib/live/schedule.ts`), the next events; tap to open the Live page or set a reminder there.
- *Who's there:* Visitors.
- *Drained → restored:* Core: never drained. It is lit and staffed from day one.
- *Planets:* None.
- *Opens:* `/live`, `/live/schedule`

**Billboards** · `xr.billboards` · open-air · phase 4 · core (open from day one) · **NEW**

- *Looks:* Open-air, city-wide: still poster billboards on walls and roofs in every district.
- *Enter:* Tap a billboard you can see.
- *Do:* In-house promos only, from the curated list (`city.promos`): a new mode, an event, a tournament, a creator, a made game, a store item. Each opens a real page or a place; no prices, no third-party ads, no tracking.
- *Who's there:* Passers-by.
- *Drained → restored:* Core: never drained. It is lit and staffed from day one.
- *Planets:* Each planet's square has its own.
- *Opens:* — (NEW: no route yet)

**Stop Panels** · `xr.stoppanels` · open-air · phase 4 · core (open from day one) · **NEW**

- *Looks:* Open-air: a lit panel at every Lantern Line stop and bus stop.
- *Enter:* Tap while you wait.
- *Do:* Promo slots and "next on the channel", from the same curated list.
- *Who's there:* People waiting.
- *Drained → restored:* Core: never drained. It is lit and staffed from day one.
- *Planets:* None.
- *Opens:* — (NEW: no route yet)


### 3.2 Venice Beach (`venice`) — 24 places

**Court 1 (Ones)** · `ven.court.ones` · open-air · built (phase 0) · core (open from day one)

- *Looks:* Open-air. The shipped Venice court: painted surface, the shipped hoop model, palms and the boardwalk behind, watchers at the far sideline.
- *Enter:* Walk into the court's ring (built: `court.ones`); one tap to play, with the party seat where the party has one.
- *Do:* Ones (`/play/onevone`), first to 11. Small: shoot around before you start; sit on the bench and watch the game in progress; the MC (Boardwalk) calls your name on arrival.
- *Who's there:* Court watchers; the Boardwalk MC and Scoop; rival hoopers.
- *Drained → restored:* Core: never drained. It is lit and staffed from day one. Venice is the shipped home ground; it is never greyed.
- *Planets:* Tidemere's famous beach courts; Duneward's desert pro-am court.
- *Opens:* `/play/onevone`, `hoops1v1`

**Court 2 (The Run)** · `ven.court.run` · open-air · built (phase 0) · core (open from day one)

- *Looks:* Open-air. The run court with the bench (the queue) along its sideline.
- *Enter:* Walk in (built: `court.run`); "Run with the party" for a party host.
- *Do:* Threes (`/play/threevthree`). Small: sit on the bench to call "next"; winners stay (owner 2026-11-17).
- *Who's there:* A queue of NPC hoopers on the bench; watchers; the MC.
- *Drained → restored:* Core: never drained. It is lit and staffed from day one. Venice is the shipped home ground; it is never greyed.
- *Planets:* Each planet's headline run court.
- *Opens:* `/play/threevthree`, `hoops3v3`

**Court 3 (Flight)** · `ven.court.flight` · open-air · built (phase 0) · core (open from day one)

- *Looks:* Open-air. The dunk court with the pier behind the hoop.
- *Enter:* Walk in (built: `court.flight`).
- *Do:* Flight Night (`/play/dunk`) and Prove It (`/play/dunkduel`). Small: practice dunks with no score; the judges' table is set up on contest nights.
- *Who's there:* The judges (on contest nights); the five dunk rivals around the court.
- *Drained → restored:* Core: never drained. It is lit and staffed from day one. Venice is the shipped home ground; it is never greyed.
- *Planets:* The Everlit Arena's dunk stage at the finale.
- *Opens:* `/play/dunk`, `/play/dunkduel`, `dunkContest`, `dunkduel`

**Court 4 (The Arc)** · `ven.court.arc` · open-air · built (phase 0) · core (open from day one)

- *Looks:* Open-air. The shooting court with racks of balls at the five spots.
- *Enter:* Walk in (built: `court.arc`).
- *Do:* Downtown (`/play/threepoint`) and Game Night (`/play/carnival`, its recap `/play/carnival/recap` follows a game). Small: the ball racks; a chalk tally of the day's best.
- *Who's there:* Shooters waiting their turn; the MC.
- *Drained → restored:* Core: never drained. It is lit and staffed from day one. Venice is the shipped home ground; it is never greyed.
- *Planets:* A shooting contest court on Tidemere.
- *Opens:* `/play/threepoint`, `/play/carnival`, `threePoint`, `carnival`

**The Camera Hoop** · `ven.court.camera` · open-air · built (phase 0) · core (open from day one)

- *Looks:* Open-air. A lone hoop with a phone stand bolted to the pole.
- *Enter:* Walk up (built: `court.camera`).
- *Do:* Hang Time, IRL Dunk (`/play/irl`): it opens the real camera page, with its own consent and sign-in. Small: a sign explaining it uses your real court.
- *Who's there:* Nobody: it is about your real court.
- *Drained → restored:* Core: never drained. It is lit and staffed from day one. Venice is the shipped home ground; it is never greyed.
- *Planets:* None: the real world is the variant.
- *Opens:* `/play/irl`, `irl`

**The Bowl (skate park)** · `ven.skate` · open-air · phase 5 · core (open from day one)

- *Looks:* Open-air. A concrete bowl and street section (`skate.bowl`).
- *Enter:* Walk into its ring (the Venice plan's V4 spot); one tap to play.
- *Do:* Venice Lines (`/play/skateboard`). Small: ride the bowl freely before a run; sit on the coping and watch.
- *Who's there:* Skaters (NPC), filmers.
- *Drained → restored:* Core: never drained. It is lit and staffed from day one. Venice is the shipped home ground; it is never greyed.
- *Planets:* Tidemere has a beach version of every Venice spot.
- *Opens:* `/play/skateboard`, `skateboarding`

**The Break (surf)** · `ven.break` · open-air · phase 5 · core (open from day one)

- *Looks:* Open-air. The surf south of the pier, the lineup marked by a buoy (`surf.lineup`).
- *Enter:* Walk into its ring (the Venice plan's V4 spot); one tap to play.
- *Do:* The Break (`/play/surf`). Small: sit on the sand and watch the sets; rinse at the beach shower.
- *Who's there:* Surfers in the lineup.
- *Drained → restored:* Core: never drained. It is lit and staffed from day one. Venice is the shipped home ground; it is never greyed.
- *Planets:* Tidemere has a beach version of every Venice spot.
- *Opens:* `/play/surf`, `surfing`

**The Nets (beach volleyball)** · `ven.nets` · open-air · phase 5 · core (open from day one)

- *Looks:* Open-air. Two sand courts with nets (`volley.nets`).
- *Enter:* Walk into its ring (the Venice plan's V4 spot); one tap to play.
- *Do:* Beach Rally (`/play/volleyball`). Small: pepper with an NPC; watch a doubles game.
- *Who's there:* Pairs playing; a lifeguard tower.
- *Drained → restored:* Core: never drained. It is lit and staffed from day one. Venice is the shipped home ground; it is never greyed.
- *Planets:* Tidemere has a beach version of every Venice spot.
- *Opens:* `/play/volleyball`, `volleyball`

**Beach Bowl** · `ven.bowl` · open-air · phase 5 · core (open from day one)

- *Looks:* Open-air. A gridiron drawn on the sand, palms on the sideline (`bowl.field`).
- *Enter:* Walk into its ring (the Venice plan's V4 spot); one tap to play.
- *Do:* Breakaway (`/play/football`). Small: play catch.
- *Who's there:* A pickup game of touch.
- *Drained → restored:* Core: never drained. It is lit and staffed from day one. Venice is the shipped home ground; it is never greyed.
- *Planets:* Tidemere has a beach version of every Venice spot.
- *Opens:* `/play/football`, `football`

**Beach Pitch** · `ven.pitch` · open-air · phase 5 · core (open from day one)

- *Looks:* Open-air. A small pitch by the water with one goal (`pitch.spot`).
- *Enter:* Walk into its ring (the Venice plan's V4 spot); one tap to play.
- *Do:* Twelve Yards (`/play/soccer`). Small: juggle the ball; a kid in goal.
- *Who's there:* A keeper who stays all day.
- *Drained → restored:* Core: never drained. It is lit and staffed from day one. Venice is the shipped home ground; it is never greyed.
- *Planets:* Tidemere has a beach version of every Venice spot.
- *Opens:* `/play/soccer`, `soccer`

**The Paddle Courts** · `ven.paddle` · open-air · phase 5 · core (open from day one)

- *Looks:* Open-air. Small hard courts with low walls (`paddle.courts`).
- *Enter:* Walk into its ring (the Venice plan's V4 spot); one tap to play.
- *Do:* Match Point (`/play/tennis`) and Tiebreak Blitz (`/play/tiebreak`). Small: rally against the wall.
- *Who's there:* Regulars playing doubles.
- *Drained → restored:* Core: never drained. It is lit and staffed from day one. Venice is the shipped home ground; it is never greyed.
- *Planets:* Tidemere has a beach version of every Venice spot.
- *Opens:* `/play/tennis`, `/play/tiebreak`, `tennis`, `tiebreak`

**The Start Line (bike path)** · `ven.bikepath` · open-air · phase 5 · core (open from day one)

- *Looks:* Open-air. A painted start line on the bike path (`bike.start`).
- *Enter:* Walk into its ring (the Venice plan's V4 spot); one tap to play.
- *Do:* Beach Sprint (`/play/sprint`, the Beach Dash look). Small: jog the path; the bike rack (vehicles, §4).
- *Who's there:* Joggers, cyclists.
- *Drained → restored:* Core: never drained. It is lit and staffed from day one. Venice is the shipped home ground; it is never greyed.
- *Planets:* Tidemere has a beach version of every Venice spot.
- *Opens:* `/play/sprint`, `sprint`

**The Ring (outdoor gym)** · `ven.ring` · open-air · phase 5 · core (open from day one)

- *Looks:* Open-air. A raised ring at the outdoor gym (`gym.ring`).
- *Enter:* Walk into its ring (the Venice plan's V4 spot); one tap to play.
- *Do:* Storm Duel, Ring's Edge, Duel, Showdown (their own pages; Cedar Steps holds their indoor homes). Small: shadow-box; watch a sparring pair.
- *Who's there:* Sparring NPCs.
- *Drained → restored:* Core: never drained. It is lit and staffed from day one. Venice is the shipped home ground; it is never greyed.
- *Planets:* Tidemere has a beach version of every Venice spot.
- *Opens:* `/play/karate-vs`, `/play/mixedcombat`, `/play/duel`, `/play/showdown`

**The Weight Pen** · `ven.weights` · open-air · phase 5 · core (open from day one)

- *Looks:* Open-air. Racks and bars under the sun (`gym.weights`).
- *Enter:* Walk into its ring (the Venice plan's V4 spot); one tap to play.
- *Do:* Train (`/train`). Small: a few reps as an emote; a regular spots you.
- *Who's there:* Lifters.
- *Drained → restored:* Core: never drained. It is lit and staffed from day one. Venice is the shipped home ground; it is never greyed.
- *Planets:* Tidemere has a beach version of every Venice spot.
- *Opens:* `/train`

**The Boardwalk Stage** · `ven.stage` · open-air · phase 4 · core (open from day one)

- *Looks:* Open-air. A street stage with a speaker stack (`stage.cypher`).
- *Enter:* Walk into its ring (the Venice plan's V4 spot); one tap to play.
- *Do:* The Cypher, Groove Academy, The Read, outdoors (Soundcheck Row holds their studios). Small: dance freely to what is playing; a crowd forms if you are good.
- *Who's there:* Buskers, a dance circle.
- *Drained → restored:* Core: never drained. It is lit and staffed from day one. Venice is the shipped home ground; it is never greyed.
- *Planets:* Tidemere has a beach version of every Venice spot.
- *Opens:* `/play/dance`, `/play/music`, `/play/acting`, `dance`, `music`, `acting`

**The Screen (outdoor)** · `ven.screen` · open-air · phase 4 · core (open from day one)

- *Looks:* Open-air. An outdoor screen with deck chairs (`screen.night`).
- *Enter:* Walk into its ring (the Venice plan's V4 spot); one tap to play.
- *Do:* Spot the Scene (`/play/who-scene-it`). Small: sit in a deck chair.
- *Who's there:* An evening audience.
- *Drained → restored:* Core: never drained. It is lit and staffed from day one. Venice is the shipped home ground; it is never greyed.
- *Planets:* Tidemere has a beach version of every Venice spot.
- *Opens:* `/play/who-scene-it`, `whoSceneIt`

**The Boardwalk Arcade** · `ven.arcade` · interior · phase 4 · core (open from day one)

- *Looks:* Interior, light. A neon arcade of cabinets (`arcade.cabinets`).
- *Enter:* Walk into its ring (the Venice plan's V4 spot); one tap to play.
- *Do:* Brain Brawl (`/play/brain-brawl`); the Homebrew Shelf cabinet (`/play/gb-shelf`) shows only while its flag is on, with its own age rules. Small: high-score marquees; a claw machine that holds nothing paid.
- *Who's there:* Kids and teens at the cabinets.
- *Drained → restored:* Core: never drained. It is lit and staffed from day one. Venice is the shipped home ground; it is never greyed.
- *Planets:* Tidemere has a beach version of every Venice spot.
- *Opens:* `/play/brain-brawl`, `/play/gb-shelf`, `brainBrawl`

**The Sandlot** · `ven.sandlot` · open-air · phase 5 · core (open from day one)

- *Looks:* Open-air. A dusty diamond with a backstop (`sandlot.plate`).
- *Enter:* Walk into its ring (the Venice plan's V4 spot); one tap to play.
- *Do:* Baseball and Moonshot Derby (their pages). Small: play catch; a sandlot game you can join.
- *Who's there:* A kids' sandlot game.
- *Drained → restored:* Core: never drained. It is lit and staffed from day one. Venice is the shipped home ground; it is never greyed.
- *Planets:* Tidemere has a beach version of every Venice spot.
- *Opens:* `/play/baseball`, `/play/derby`, `baseball`, `derby`

**The Juice Shack** · `ven.juice` · open-air · phase 3 · core (open from day one)

- *Looks:* Open-air. A boardwalk stand with fruit crates and a hand-painted menu board (no prices).
- *Enter:* Walk up to the counter.
- *Do:* Opens FEL Kitchens (`/kitchens`), its recipes. Small: order a drink as an emote and drink it on the sea wall; it gives no stat boost (§6, decision 8).
- *Who's there:* The stand's owner; a queue at lunchtime.
- *Drained → restored:* Core: never drained. It is lit and staffed from day one.
- *Planets:* A beach stall on Tidemere.
- *Opens:* `/kitchens`

**The Pier End (boat)** · `ven.pier` · open-air · built (phase 0) · core (open from day one)

- *Looks:* Open-air. The end of the pier with the boat tied up (built: the coast door).
- *Enter:* Walk into the boat's ring; the card says "To the Coast & Islands".
- *Do:* The Coast & Islands (`/play/coast`), the first open zone, where the full golf course (The Loop's Coastal Links) and the reef breaks are. Small: fish off the pier as an emote; gulls.
- *Who's there:* The boat's skipper.
- *Drained → restored:* Core: never drained. It is lit and staffed from day one. Venice is the shipped home ground; it is never greyed.
- *Planets:* None: the coast is itself the first zone.
- *Opens:* `/play/coast`

**The Lamplit Gate** · `ven.lamplit` · open-air · built (phase 0) · core (open from day one)

- *Looks:* Open-air. The story gate in Venice (built).
- *Enter:* Walk through.
- *Do:* Open Run (`/play/adventure`). It stays as a second way in to the story beside the Gate Ring.
- *Who's there:* A Glint hovering.
- *Drained → restored:* Core: never drained. It is lit and staffed from day one. Venice is the shipped home ground; it is never greyed.
- *Planets:* None.
- *Opens:* `/play/adventure`

**The Art Walls** · `ven.artwalls` · open-air · phase 4 · core (open from day one)

- *Looks:* Open-air. Long painted walls with a clean panel kept for you (`artwalls`).
- *Enter:* Walk up to the clean panel.
- *Do:* Create, the Art discipline (`/create/art`). The gap in the wall is the planned door to the Temple Wilds zone (later). Small: your approved creations show on the wall.
- *Who's there:* A muralist NPC.
- *Drained → restored:* Core: never drained. It is lit and staffed from day one. Venice is the shipped home ground; it is never greyed.
- *Planets:* Each planet has a wall that fills with what players made there.
- *Opens:* `/create/art`

**The Walk of Fame** · `ven.walkoffame` · open-air · phase 8 · core (open from day one)

- *Looks:* Open-air. Brass card plates set into the boardwalk.
- *Enter:* Walk over them; tap one.
- *Do:* Each plate is a Creator Card of a local legend (`/card/<slug>`). Only `published` cards of adult owners show (CARD-SAFE-1: no public card for an under-18 account).
- *Who's there:* Tourists.
- *Drained → restored:* Core: never drained. It is lit and staffed from day one. Venice is the shipped home ground; it is never greyed.
- *Planets:* Tidemere's beach walk.
- *Opens:* `/card/[slug]`

**The Legends Wall (Venice courts)** · `ven.legends` · open-air · phase 8 · core (open from day one)

- *Looks:* Open-air. A painted wall by the courts with framed cards: the king of each court.
- *Enter:* Walk up.
- *Do:* Each court's top card (its mode's best by the session data); each frame opens `/card/<slug>` and offers "Beat my card". Only `published` cards of adult owners show (CARD-SAFE-1: no public card for an under-18 account).
- *Who's there:* Hoopers.
- *Drained → restored:* Core: never drained. It is lit and staffed from day one. Venice is the shipped home ground; it is never greyed.
- *Planets:* Every planet court has one.
- *Opens:* `/card/[slug]`


### 3.3 Stormside (`stormside`) — 10 places

**Your Place** · `sts.home` · interior · phase 1 · core (open from day one)

- *Looks:* Outside: a front door on the second floor of a low-rise block, your name and Creator Card on it. Inside: one room and a kitchenette; a bed, a desk, a shelf, a mirror, a window over the First Court.
- *Enter:* Your front door (door). "Go home" on the quick menu.
- *Do:* Your profile (`/profile`, edit at `/profile/edit`, your week `/profile/week`), account and settings (`/account`, `/settings`), your history (`/sessions`), your bookings (`/account/bookings`). Small: the trophy shelf shows your records; the binder of collected cards (§4c); sit on the bed to end a session; the window shows the court's colour coming back.
- *Who's there:* You; your partner once you have one (it follows you home); party members by invite (later).
- *Drained → restored:* Core: never drained. It is lit and staffed from day one.
- *Planets:* A bunk on your ship (The Rebound) is home on the planets.
- *Opens:* `/profile`, `/profile/edit`, `/profile/week`, `/account`, `/settings`, `/sessions`, `/account/bookings`

**The First Court** · `sts.firstcourt` · open-air · phase 7 · story: `ch02.b04`

- *Looks:* Open-air. A small cracked park court: chain-link fence, one bent rim, a bench (SET-01). `[REAL-LIFE SLOT: the real court]`.
- *Enter:* Walk through the fence gate.
- *Do:* Chapter 2 begins here (`/play/adventure`); afterwards a 1v1 against anyone (`/play/onevone`). Small: shootaround; a make floods the court with colour; your initials carved on the bench.
- *Who's there:* The kid at the fence (until Chapter 2 ends); then neighbourhood players.
- *Drained → restored:* Drained: grey, the rim bent, silence, the wall around it. Restored (Chapter 2 beat 4): colour, the net back on the rim, people.
- *Planets:* The epilogue returns here; it has no planet version on purpose.
- *Opens:* `/play/adventure`, `/play/onevone`

**Stormside School Yard** · `sts.schoolyard` · open-air · phase 7 · story: `ch02.b09`

- *Looks:* Open-air. A tarmac yard, a handball wall you can wall-run, two hoops at different heights.
- *Enter:* Walk in through the school gate.
- *Do:* Chapter 2's wall beat; then 3v3 pickup (`/play/threevthree`). Small: handball against the wall; the bell rings on the hour.
- *Who's there:* School-age NPCs after the bell.
- *Drained → restored:* Drained: the gate chained, grey. Restored (beat 9): open, chalk games on the ground.
- *Planets:* Seedfall's first school yard is its echo.
- *Opens:* `/play/threevthree`

**The Corner Store** · `sts.cornerstore` · interior · phase 7 · story: `ch02.b09`

- *Looks:* Outside: a shop front with a striped awning and a crate of fruit. Inside: three short aisles and a counter. `[REAL-LIFE SLOT: the store]`.
- *Enter:* Door.
- *Do:* Your grocery list and today's MealRx (`/kitchens/fuel`; under-18s get recipes and cooking only, as the page rules); today's drill written on the counter's notepad (`/train/today-drill`). Small: the shopkeeper remembers your usual.
- *Who's there:* The shopkeeper (keeps hours).
- *Drained → restored:* Drained: shutters down. Restored (beat 9): open, the radio on.
- *Planets:* Every planet's neighbourhood has a corner shop.
- *Opens:* `/kitchens/fuel`, `/train/today-drill`

**The Bus Stop** · `sts.busstop` · open-air · phase 1 · core (open from day one) · **NEW**

- *Looks:* Open-air. A shelter with a timetable and a bench.
- *Enter:* Sit on the bench.
- *Do:* A Lantern Line stop (fast travel). Small: the bus arriving is the fast-travel cutaway.
- *Who's there:* People waiting.
- *Drained → restored:* Core: never drained. It is lit and staffed from day one.
- *Planets:* None.
- *Opens:* — (NEW: no route yet)

**The Stoop** · `sts.stoop` · open-air · phase 7 · story: `chapter.ch02.done`

- *Looks:* Open-air. Front steps of a block with open windows above (the Cypher's stoop windows).
- *Enter:* Walk up the steps.
- *Do:* The Cypher on the street (`/play/dance`). Small: neighbours lean out of the windows; a speaker on the sill.
- *Who's there:* Neighbours in the windows.
- *Drained → restored:* Drained: windows shut. Restored (Chapter 2 done): music from every window.
- *Planets:* None.
- *Opens:* `/play/dance`, `dance`

**The Block Court** · `sts.blockcourt` · open-air · phase 7 · story: `ch02.b10`

- *Looks:* Open-air. The district's bigger court with lights and a little stand: Chapter 2's event court.
- *Enter:* Walk in.
- *Do:* King-of-the-court runs (`/play/threevthree`, `/play/onevone`); the Downpour fight in the story. Small: the stand fills for evening runs; the court's local legends wall (§4c).
- *Who's there:* Evening run regulars.
- *Drained → restored:* Drained: rain that never stops. Restored (beat 10): lights on.
- *Planets:* Duneward's town courts.
- *Opens:* `/play/threevthree`, `/play/onevone`

**The Fence** · `sts.fence` · open-air · phase 7 · story: `chapter.ch02.done`

- *Looks:* Open-air. The gap in the fence where the friend stood in Chapter 2.
- *Enter:* Walk up.
- *Do:* Bring a friend onto the court: join a friend's game by code (`/join`), and the coach referral page (`/profile/referrals`) for verified adults when its flag is on; everyone else sees only the join. Small: the friend you brought, standing there.
- *Who's there:* The friend (after Chapter 2).
- *Drained → restored:* Drained: the wall. Restored: the wall sinks.
- *Planets:* None.
- *Opens:* `/join`, `/profile/referrals`

**The Garden Gate (Sanctuary)** · `sts.gardengate` · open-air · phase 2 · core (open from day one)

- *Looks:* Open-air. A wooden gate in a hedge at the end of the street, lanterns either side, the garden's old tree visible over it.
- *Enter:* Walk through the gate.
- *Do:* The Sanctuary (`/play/sanctuary`), the partner's garden. Small: your partner waits at the gate when you come home; feed it a fruit from the gate's basket.
- *Who's there:* Your partner.
- *Drained → restored:* Core: never drained. It is lit and staffed from day one. (The Sanctuary already has a Play door, on since 2026-12-01.)
- *Planets:* The two themed gardens (Sanctuary slice 9) open as further gates once named.
- *Opens:* `/play/sanctuary`

**Your TV** · `sts.home.tv` · interior · phase 8 · core (open from day one) · **NEW**

- *Looks:* Inside Your Place: a small TV on the shelf.
- *Enter:* Sit on the bed or the chair.
- *Do:* On demand: the latest show, your saved schedule; "Watch full screen" opens `/live`.
- *Who's there:* You and your partner.
- *Drained → restored:* Core: never drained. It is lit and staffed from day one.
- *Planets:* The Rebound's cabin screen.
- *Opens:* `/live`, `/live/schedule`


### 3.4 The Commons (`commons`) — 8 places

**The Commons Courts** · `com.courts` · open-air · phase 2 · core (open from day one)

- *Looks:* Open-air. Two full outdoor courts with light poles, bleachers and a chain-link run-off.
- *Enter:* Walk on court; pickup games you join by walking up (§4).
- *Do:* Threes and Ones. Small: sit on the bleachers and watch; NPC runs every evening; a scoreboard on a pole.
- *Who's there:* Park regulars, the evening run.
- *Drained → restored:* Core: never drained. It is lit and staffed from day one.
- *Planets:* Each planet has a park court.
- *Opens:* `/play/threevthree`, `/play/onevone`

**Blossom Park Court** · `com.blossom` · open-air · phase 2 · core (open from day one)

- *Looks:* Open-air. The court under cherry trees (the shipped Blossom Park court location).
- *Enter:* Walk in.
- *Do:* Every hoops mode with `?location=blossom` (the court location the modes already read). Small: petals on the court; Uncle June, the MC, on his bench.
- *Who's there:* Uncle June (the court's MC from SPEC-THE-MIC), regulars.
- *Drained → restored:* Core: never drained. It is lit and staffed from day one.
- *Planets:* None.
- *Opens:* `/play/onevone?location=blossom`, `/play/threevthree?location=blossom`, `/play/dunk?location=blossom`

**The Picnic Lawn** · `com.lawn` · open-air · phase 4 · core (open from day one)

- *Looks:* Open-air. A lawn with picnic tables and a big tree.
- *Enter:* Walk on; the party card shows.
- *Do:* Party chat (`/party`, `/party/[code]`) and play with friends on one screen (`/play/party`). Small: sit at a table with your party; throw a frisbee; emotes.
- *Who's there:* Your party; picnicking families (NPC).
- *Drained → restored:* Core: never drained. It is lit and staffed from day one.
- *Planets:* None.
- *Opens:* `/party`, `/play/party`

**The Bandshell** · `com.bandshell` · open-air · phase 4 · core (open from day one)

- *Looks:* Open-air. A shell stage with a big screen and lawn seating.
- *Enter:* Walk to the front.
- *Do:* The big screen (`/host`) and couch games played on phones (Brain Brawl, Spot the Scene). Small: free concerts at night (the soundtrack); sit on the grass.
- *Who's there:* An evening audience.
- *Drained → restored:* Core: never drained. It is lit and staffed from day one.
- *Planets:* None.
- *Opens:* `/host`, `/play/brain-brawl`, `/play/who-scene-it`

**The Clubhouse** · `com.clubhouse` · interior · phase 4 · core (open from day one)

- *Looks:* Outside: a low wooden clubhouse by the courts. Inside: a team room with lockers and a roster board.
- *Enter:* Door.
- *Do:* Squads (`/squads`, `/squads/[id]`, joining by link `/squads/join/[token]`), and the creator team page (`/team`). Small: the roster board shows each member's card; trophies the squad won.
- *Who's there:* Squad members (the real members, members only, as the squad pages rule).
- *Drained → restored:* Core: never drained. It is lit and staffed from day one.
- *Planets:* None.
- *Opens:* `/squads`, `/team`

**The Pitch-and-Putt** · `com.green` · open-air · phase 5 · story: `chapter.ch01.done`

- *Looks:* Open-air. Nine short holes along the park edge.
- *Enter:* Walk to the first tee.
- *Do:* The Loop (`/play/golf`); the full course is in the Coast & Islands zone. Small: practise putts.
- *Who's there:* Older regulars.
- *Drained → restored:* Drained: overgrown. Restored (Chapter 1 done): mown.
- *Planets:* Duneward has the Desert Course; the Highpine side has Alpine Dawn.
- *Opens:* `/play/golf`, `golf`

**The Fitness Trail** · `com.trail` · open-air · phase 3 · core (open from day one)

- *Looks:* Open-air. A running loop round the park with pull-up bars at stations.
- *Enter:* Step onto the loop.
- *Do:* Your workout plan (`/workout`). Small: jog a lap; the morning routine (§4).
- *Who's there:* Early joggers.
- *Drained → restored:* Core: never drained. It is lit and staffed from day one.
- *Planets:* Lumen's training paths.
- *Opens:* `/workout`

**Made-Game Portals** · `com.portals` · open-air · phase 8 · core (open from day one) · **NEW** · waits on finish-p08

- *Looks:* Open-air. Portal frames in the park, alleys and the square.
- *Enter:* Walk through.
- *Do:* Approved player-made games, curated only, with the maker's card on the frame.
- *Who's there:* Players.
- *Drained → restored:* Core: never drained. It is lit and staffed from day one.
- *Planets:* None.
- *Opens:* `/play/shared/[token]`


### 3.5 Soundcheck Row (`soundcheck`) — 19 places

**Groove Academy (music studio)** · `sr.studio` · interior · phase 4 · story: `chapter.ch01.done`

- *Looks:* Outside: a brick studio with a lit ON AIR sign. Inside: a control room with a desk, pads and speakers, and a live room.
- *Enter:* Door; an engineer NPC at the desk.
- *Do:* Groove Academy (`/play/music`): the studio, the pad, the lessons, your songs; the timing booth (`/play/calibrate`). Small: sit at the desk; your walk-out song on the wall; listen through the glass to someone recording.
- *Who's there:* The engineer; musicians in the live room.
- *Drained → restored:* Drained: the sign off and the gear under sheets. Restored: the sign lit, sessions on.
- *Planets:* Lumen has a practice-room version; the Everlit Arena has the finale's sound booth.
- *Opens:* `/play/music`, `/play/calibrate`, `music`

**The Cypher (dance studio)** · `sr.cypher` · interior · phase 4 · story: `chapter.ch01.done`

- *Looks:* Outside: a former garage with roll-up doors. Inside: a sprung floor, a mirror wall, an LED wall.
- *Enter:* Roll-up door.
- *Do:* The Cypher (`/play/dance`: The Cypher, Neon Club and Rooftop Dusk looks). Small: dance freely in the mirror; watch a class; the LED wall plays the last good run.
- *Who's there:* A dance class (NPC), a crew practising.
- *Drained → restored:* Drained: doors down. Restored: open onto the street, music out.
- *Planets:* Tidemere has a beach cypher.
- *Opens:* `/play/dance`, `dance`

**The Read (theatre)** · `sr.theatre` · interior · phase 4 · story: `chapter.ch02.done`

- *Looks:* Outside: a small black-box theatre with a marquee. Inside: 60 seats and a bare stage.
- *Enter:* Door.
- *Do:* The Read (`/play/acting`). Small: sit in the seats; the marquee shows tonight's line.
- *Who's there:* An audience on show nights.
- *Drained → restored:* Drained: the marquee blank. Restored: tonight's show.
- *Planets:* None.
- *Opens:* `/play/acting`, `acting`

**The Scene Vault (cinema)** · `sr.cinema` · interior · phase 4 · story: `chapter.ch02.done`

- *Looks:* Outside: an old cinema with a vertical sign. Inside: a lobby and one screen.
- *Enter:* Door.
- *Do:* Spot the Scene (`/play/who-scene-it`) and authoring a scene pack (`/create/scene`). Small: popcorn as an emote; posters of venues.
- *Who's there:* Moviegoers.
- *Drained → restored:* Drained: the sign dark. Restored: lit.
- *Planets:* None.
- *Opens:* `/play/who-scene-it`, `/create/scene`, `whoSceneIt`

**Deep Crates (record shop)** · `sr.records` · interior · phase 4 · story: `chapter.ch01.done`

- *Looks:* Outside: a narrow shop with sleeves in the window. Inside: crates, listening booths, a counter.
- *Enter:* Door.
- *Do:* Your songs and library in Groove Academy (`/play/music`) and Create's music discipline (`/create/music`). Small: flick through crates (the shipped flip packs); a listening booth plays your walk-out song.
- *Who's there:* The shop owner; diggers.
- *Drained → restored:* Drained: closed sign. Restored: open.
- *Planets:* None.
- *Opens:* `/play/music`, `/create/music`

**The Maker Loft** · `sr.maker` · interior · phase 4 · core (open from day one)

- *Looks:* Outside: a warehouse loft with big windows. Inside: workbenches by discipline.
- *Enter:* Door.
- *Do:* Create (`/create`, the nine disciplines at `/create/<discipline>`), the Creator hub (`/creator`). Small: your creations on the wall with their review status.
- *Who's there:* Makers at benches.
- *Drained → restored:* Core: never drained. It is lit and staffed from day one.
- *Planets:* None.
- *Opens:* `/create`, `/creator`

**The Chair (barber and stylist)** · `sr.chair` · interior · phase 4 · core (open from day one)

- *Looks:* Outside: a barber pole and a stylist's window. Inside: two chairs, mirrors, a rail of clothes.
- *Enter:* Door; sit in the chair.
- *Do:* The Closet (`/closet`) and the look in the Creator (`/creator`). Small: the chair turns you to the mirror; the barber chats; the rail shows your kit.
- *Who's there:* The barber and the stylist.
- *Drained → restored:* Core: never drained. It is lit and staffed from day one.
- *Planets:* None.
- *Opens:* `/closet`, `/creator`

**The Night Rooftop Court** · `sr.rooftop` · open-air · phase 4 · story: `chapter.ch02.done`

- *Looks:* Open-air. A court on a warehouse roof (the shipped Night Rooftop location), the city lights round it.
- *Enter:* The goods lift (vehicle-like door).
- *Do:* Hoops with `?location=rooftop`. Small: Velvet, the late-night MC, on the radio.
- *Who's there:* Velvet; night regulars.
- *Drained → restored:* Drained: no lights. Restored: lit.
- *Planets:* None.
- *Opens:* `/play/onevone?location=rooftop`, `/play/threevthree?location=rooftop`

**The Radio Tower** · `sr.radio` · interior · phase 8 · story: `chapter.ch02.done` · **NEW**

- *Looks:* Outside: a thin tower with a red light. Inside: one booth.
- *Enter:* Door.
- *Do:* Hear the MCs off duty; the booth shows the voice cast's Creator Cards (signed ones only, §4c). No route yet.
- *Who's there:* Velvet, Boardwalk and the MCs on rotation.
- *Drained → restored:* Drained: static. Restored: on air.
- *Planets:* None.
- *Opens:* — (NEW: no route yet)

**The Nexus [PLACEHOLDER]** · `nx.campus` · interior · phase 4 · core (open from day one) · **NEW**

- *Looks:* Outside: a long warehouse campus next to Groove Academy and The Cypher, its roof a lit grid, a sign reading "make the next game". Inside: the Build Floor in the middle, wings off it.
- *Enter:* The main doors.
- *Do:* The game-maker's campus, where the owner helps people make their own games. Its doors are open to all; what is inside each room follows the Studio's gates.
- *Who's there:* Makers; the owner's card at the Help Desk.
- *Drained → restored:* Core: never drained. It is lit and staffed from day one.
- *Planets:* Each planet can host a jam.
- *Opens:* — (NEW: no route yet)

**The Build Floor** · `nx.buildfloor` · interior · phase 4 · core (open from day one) · waits on finish-p09 (test pads)

- *Looks:* Inside the Nexus: open workbenches, each with a screen, and test pads painted on the floor.
- *Enter:* Sit at a bench.
- *Do:* Opens Nexus Studio (`/studio`) on that bench. Walking onto a test pad plays your draft in place (play-and-edit, finish phase 9, NEW). `/studio` is a 404 unless `NEXUS_STUDIO_ENABLED` is on and the account's role is `founder` or `admin` (NEX-01, read from the database every request); the bench stays locked to everyone else until the owner opens Studio wider.
- *Who's there:* Makers at benches.
- *Drained → restored:* Core: never drained. It is lit and staffed from day one.
- *Planets:* None.
- *Opens:* `/studio`

**The Arcade of Made Games** · `nx.arcade` · interior · phase 4 · core (open from day one) · **NEW** · waits on finish-p08

- *Looks:* Inside the Nexus: cabinets and portal frames.
- *Enter:* Walk up to a cabinet.
- *Do:* Published player-made venues and modes (`/play/shared/<token>` while share links are on; live publications after finish phase 8). Play and like counts on each. Practice only, no rewards. Moderated only.
- *Who's there:* Players.
- *Drained → restored:* Core: never drained. It is lit and staffed from day one.
- *Planets:* None.
- *Opens:* `/play/shared/[token]`

**The Classroom** · `nx.classroom` · interior · phase 4 · core (open from day one) · **NEW**

- *Looks:* Inside the Nexus: rows of seats, build-along benches, a big screen that mirrors the teacher's editor.
- *Enter:* Take a seat.
- *Do:* Live build sessions with the owner, later approved teachers (Teacher badge). Course content opens the real course pages (`/education/course/<id>`); teaching opens `/teach`.
- *Who's there:* The teacher; students.
- *Drained → restored:* Core: never drained. It is lit and staffed from day one.
- *Planets:* None.
- *Opens:* `/education/course/[id]`, `/teach`

**The Help Desk** · `nx.helpdesk` · interior · phase 4 · core (open from day one) · **NEW**

- *Looks:* Inside the Nexus: the owner's own desk, his Creator Card on it.
- *Enter:* Walk up.
- *Do:* Office hours: a free drop-in queue (NEW) or a paid session on the owner's real coach page (`/coach/<slug>`). Money only on that page.
- *Who's there:* The owner (his card), a queue.
- *Drained → restored:* Core: never drained. It is lit and staffed from day one.
- *Planets:* None.
- *Opens:* `/coach/[slug]`

**The Idea Wall** · `nx.ideawall` · interior · phase 4 · core (open from day one) · **NEW** · waits on finish-p10

- *Looks:* Inside the Nexus: a wall of sticky notes and one big blank card.
- *Enter:* Write on the blank card.
- *Do:* Describe a game in words; the AI drafts a playable prototype that appears on a test pad (finish phase 10: needs the data-driven mode format). AI is 13+ (`aiAccess.ts`). `/studio` is a 404 unless `NEXUS_STUDIO_ENABLED` is on and the account's role is `founder` or `admin` (NEX-01, read from the database every request); the bench stays locked to everyone else until the owner opens Studio wider.
- *Who's there:* Makers.
- *Drained → restored:* Core: never drained. It is lit and staffed from day one.
- *Planets:* None.
- *Opens:* `/studio`

**The Parts Library** · `nx.library` · interior · phase 4 · core (open from day one) · waits on finish-p08

- *Looks:* Inside the Nexus: shelves of parts, venues, props, songs and skins.
- *Enter:* Walk the shelves.
- *Do:* Reusable parts in the Studio: CC0 kits and things players made themselves (own-made songs from Groove Academy). Nothing with an unknown licence. `/studio` is a 404 unless `NEXUS_STUDIO_ENABLED` is on and the account's role is `founder` or `admin` (NEX-01, read from the database every request); the bench stays locked to everyone else until the owner opens Studio wider.
- *Who's there:* Makers.
- *Drained → restored:* Core: never drained. It is lit and staffed from day one.
- *Planets:* None.
- *Opens:* `/studio`

**The Launch Pad** · `nx.launchpad` · interior · phase 4 · core (open from day one) · waits on finish-p08

- *Looks:* Inside the Nexus: a raised platform with a big red-lit switch.
- *Enter:* Step up.
- *Do:* Publish, Unpublish, Restore (finish phase 8, `StudioPublication`). A published game gets a door in the city: a pop-up cabinet, a court, a track, with its maker's card on it. The publish gate and review stay. `/studio` is a 404 unless `NEXUS_STUDIO_ENABLED` is on and the account's role is `founder` or `admin` (NEX-01, read from the database every request); the bench stays locked to everyone else until the owner opens Studio wider.
- *Who's there:* The owner (approves).
- *Drained → restored:* Core: never drained. It is lit and staffed from day one.
- *Planets:* None.
- *Opens:* `/studio`

**The Jam Stage** · `nx.jamstage` · open-air · phase 4 · core (open from day one) · **NEW** · waits on finish-p08

- *Looks:* Inside the Nexus: a stage with a theme board and a countdown.
- *Enter:* Walk in during a jam.
- *Do:* Timed community game jams with a theme and a showcase (NEW).
- *Who's there:* Jammers.
- *Drained → restored:* Core: never drained. It is lit and staffed from day one.
- *Planets:* A jam on each planet.
- *Opens:* — (NEW: no route yet)

**The Pick-up Lobby** · `nx.lobby` · interior · phase 10 · core (open from day one) · **NEW** · waits on finish-p10 + netd redeploy

- *Looks:* Inside the Nexus, beside the Arcade of Made Games: benches in front of each cabinet and a board of who is playing.
- *Enter:* Sit on a cabinet's bench.
- *Do:* Join a published made game with friends: same room through the party room (`/play/party`, Stage A), online through a netd room (Stage B, after the owner's netd redeploy), or watch from a receive-only seat (§4e). Friends-only first.
- *Who's there:* Friends and party members queueing.
- *Drained → restored:* Core: never drained. It is lit and staffed from day one.
- *Planets:* None.
- *Opens:* `/play/party`


### 3.6 Hearth Market (`market`) — 9 places

**The Fuel Counter (diner)** · `mk.fuel` · interior · phase 3 · core (open from day one)

- *Looks:* Outside: a chrome diner with a neon cup. Inside: booths, a counter, a menu board with no prices.
- *Enter:* Door; sit at a booth.
- *Do:* Today's MealRx and the grocery list (`/kitchens/fuel`); under-18s get recipes and cooking only (the page's audience rule). Small: order food (it plays an eating emote; no buff); sit with your party.
- *Who's there:* The cook and a server; the lunch crowd.
- *Drained → restored:* Core: never drained. It is lit and staffed from day one.
- *Planets:* Every planet has a local diner with that world's dish.
- *Opens:* `/kitchens/fuel`, `/kitchens`

**The Market Hall** · `mk.hall` · interior · phase 3 · core (open from day one)

- *Looks:* Outside: an iron-and-glass hall. Inside: stalls, long tables.
- *Enter:* Door.
- *Do:* FEL Kitchens (`/kitchens`): the kitchen hub and its market. Small: walk the stalls; sit at the long tables.
- *Who's there:* Stallholders; shoppers.
- *Drained → restored:* Core: never drained. It is lit and staffed from day one.
- *Planets:* Each planet's market.
- *Opens:* `/kitchens`

**The Late Bowl (noodle bar)** · `mk.latebowl` · interior · phase 3 · core (open from day one)

- *Looks:* Outside: a narrow bar with a steam vent and paper lanterns. Inside: eight stools.
- *Enter:* Door.
- *Do:* FEL Kitchens' recipes (`/kitchens`). Small: the evening routine (§4): eat after a night run.
- *Who's there:* The cook; night players.
- *Drained → restored:* Core: never drained. It is lit and staffed from day one.
- *Planets:* None.
- *Opens:* `/kitchens`

**The Bazaar** · `mk.bazaar` · interior · phase 3 · core (open from day one)

- *Looks:* Outside: a covered arcade of small shop fronts. Inside: three floors.
- *Enter:* Door.
- *Do:* The Marketplace (`/market`: shop, sell, my shelf). Every price and payment stays on the page.
- *Who's there:* Sellers behind counters (decor only).
- *Drained → restored:* Core: never drained. It is lit and staffed from day one.
- *Planets:* None.
- *Opens:* `/market`

**Shard & Coin (the store)** · `mk.store` · interior · phase 3 · core (open from day one)

- *Looks:* Outside: a bright corner shop. Inside: a counter.
- *Enter:* Door; the counter opens the real page.
- *Do:* The coin store (`/store`), the shop (`/shop`), shards (`/shop/shards`) and FEL Pro (`/pro`). The world never shows a price; the page does.
- *Who's there:* A clerk.
- *Drained → restored:* Core: never drained. It is lit and staffed from day one.
- *Planets:* None.
- *Opens:* `/store`, `/shop`, `/shop/shards`, `/pro`

**The Ledger House (bank)** · `mk.ledger` · interior · phase 3 · core (open from day one)

- *Looks:* Outside: a stone building with columns. Inside: a hall with teller windows.
- *Enter:* Door.
- *Do:* Your wallet (`/wallet`: balances, exchange, history).
- *Who's there:* A teller.
- *Drained → restored:* Core: never drained. It is lit and staffed from day one.
- *Planets:* None.
- *Opens:* `/wallet`

**The Boost Counter (boost cards)** · `mk.boost` · interior · phase 3 · core (open from day one)

- *Looks:* Outside: a small counter shop with a lit case. Inside: one case of boost cards.
- *Enter:* Door.
- *Do:* Boost cards bought with shards (`/cards`). These are not Creator Cards (§4c).
- *Who's there:* The owner.
- *Drained → restored:* Core: never drained. It is lit and staffed from day one.
- *Planets:* None.
- *Opens:* `/cards`

**The Pressroom (bookshop)** · `mk.press` · interior · phase 3 · core (open from day one)

- *Looks:* Outside: a bookshop with a press in the window. Inside: shelves and armchairs.
- *Enter:* Door.
- *Do:* Books (`/press`), each book (`/press/<slug>`), your library (`/press/library`), receipts. Small: sit in an armchair and listen to your audiobook.
- *Who's there:* Readers.
- *Drained → restored:* Core: never drained. It is lit and staffed from day one.
- *Planets:* None.
- *Opens:* `/press`, `/press/[slug]`, `/press/library`, `/press/receipt`

**The Diner TVs** · `mk.diner.tv` · interior · phase 8 · core (open from day one) · **NEW**

- *Looks:* Inside the Fuel Counter: two TVs over the counter.
- *Enter:* Sit at the counter.
- *Do:* The weekly show on a loop, muted and captioned; tap for sound.
- *Who's there:* Diners.
- *Drained → restored:* Core: never drained. It is lit and staffed from day one.
- *Planets:* Every planet's diner.
- *Opens:* `/live`


### 3.7 Dawnline Campus (`dawnline`) — 8 places

**Dawnline Fitness (gym)** · `dl.gym` · interior · phase 3 · core (open from day one)

- *Looks:* Outside: a glass gym front. Inside: racks, a turf lane, a stretching corner, a front desk.
- *Enter:* Door; the front desk.
- *Do:* Train (`/train`), the program builder (`/train/build`), programs (`/train/programs`), progress (`/train/progress`), the exercise library (`/train/library`), your workout (`/workout`). Small: rep emotes; a trainer at the desk; coach cards at the front desk (§4c).
- *Who's there:* Lifters; trainers.
- *Drained → restored:* Core: never drained. It is lit and staffed from day one.
- *Planets:* Lumen's training halls.
- *Opens:* `/train`, `/train/build`, `/train/programs`, `/train/progress`, `/train/library`, `/workout`

**The Measuring Field** · `dl.field` · open-air · phase 3 · core (open from day one)

- *Looks:* Open-air. A field with sprint lanes, a jump mat, a shooting lane.
- *Enter:* Walk onto the field.
- *Do:* The combine (`/train/combine`), velocity (`/train/velocity`), jumps (`/train/jumps`), speed (`/train/speed`), shots (`/train/shots`), each behind its page's own consent and save rules. Small: watch a test.
- *Who's there:* Athletes testing.
- *Drained → restored:* Core: never drained. It is lit and staffed from day one.
- *Planets:* Lumen.
- *Opens:* `/train/combine`, `/train/velocity`, `/train/jumps`, `/train/speed`, `/train/shots`

**The Recovery Room** · `dl.recovery` · interior · phase 3 · core (open from day one)

- *Looks:* Outside: a quiet building with frosted glass. Inside: mats, a mirror, a rest corner.
- *Enter:* Door.
- *Do:* Readiness (`/train/readiness`), the Neuro-Mechanic Mirror (`/play/mirror`), its assessment and correctives. Every Mirror figure is "estimated engagement", never a clinical measure, and the room is **not** called a clinic (AGENT-OPERATING-RULES).
- *Who's there:* A recovery coach (NPC, never a doctor).
- *Drained → restored:* Core: never drained. It is lit and staffed from day one.
- *Planets:* Lumen.
- *Opens:* `/train/readiness`, `/play/mirror`, `/play/mirror/assess`, `/play/mirror/correctives`

**The Playbook Library** · `dl.library` · interior · phase 3 · core (open from day one)

- *Looks:* Outside: a long library. Inside: tables, shelves, a lecture room.
- *Enter:* Door.
- *Do:* Learn (`/learn`), the Playbook (`/education/playbook`), courses (`/education/course/<id>`), Pathways (`/guidance`), teach on FEL (`/teach`, `/teach/motion`). Small: study at a table; the guidance counsellor NPC.
- *Who's there:* Students; teachers (with Teacher-badge cards on the wall).
- *Drained → restored:* Core: never drained. It is lit and staffed from day one.
- *Planets:* Seedfall's first school.
- *Opens:* `/learn`, `/education/playbook`, `/education/course/[id]`, `/guidance`, `/teach`, `/teach/motion`

**The Coach House** · `dl.coachhouse` · interior · phase 3 · core (open from day one)

- *Looks:* Outside: a clubhouse with a board of coaches. Inside: a front desk, offices, a call booth.
- *Enter:* Door.
- *Do:* Coaching (`/coach`), coaches and their pages (`/coach/<slug>` and its storefront, programs and booking), groups (`/groups`), your coaching (`/account/coaching`), the call booth (`/session/<bookingId>`). Booking, prices and terms stay on the pages; adult-only offers keep their gate.
- *Who's there:* Coaches (by their cards); athletes.
- *Drained → restored:* Core: never drained. It is lit and staffed from day one.
- *Planets:* Seedfall: you become the coach.
- *Opens:* `/coach`, `/coaches`, `/coach/[slug]`, `/groups`, `/session/[bookingId]`, `/account/coaching`

**The Coach Office** · `dl.coachoffice` · interior · phase 3 · core (open from day one)

- *Looks:* Inside the Coach House, a door marked STAFF.
- *Enter:* The STAFF door, shown only to coaches.
- *Do:* The coach's dashboard and business pages, form review, shots, velocity, groups, combine and sessions. Audience: coaches.
- *Who's there:* Other coaches.
- *Drained → restored:* Core: never drained. It is lit and staffed from day one.
- *Planets:* None.
- *Opens:* `/coach/dashboard`, `/coach/business`, `/coach/form-review`, `/coach/shots`, `/coach/velocity`, `/coach/groups`, `/coach/combine`, `/coach/session`

**The Camp Grounds** · `dl.camp` · open-air · phase 3 · core (open from day one)

- *Looks:* Open-air. Cones, a pavilion and a whiteboard.
- *Enter:* Walk in.
- *Do:* The Camp Blueprint (`/camp`) for facilitators. Guardian consent stays an emailed real-page flow; the world never asks for it.
- *Who's there:* Facilitators; campers (NPC).
- *Drained → restored:* Core: never drained. It is lit and staffed from day one.
- *Planets:* Seedfall.
- *Opens:* `/camp`

**The Drill Court** · `dl.drillcourt` · open-air · phase 3 · core (open from day one)

- *Looks:* Open-air. A half court with cones and a camera on a tripod.
- *Enter:* Walk in.
- *Do:* Camera drills (`/play/drills`), today's drill (`/train/today-drill`).
- *Who's there:* A coach running cones.
- *Drained → restored:* Core: never drained. It is lit and staffed from day one.
- *Planets:* Lumen.
- *Opens:* `/play/drills`, `/train/today-drill`


### 3.8 Floodlight Hill (`floodlight`) — 8 places

**The Lantern Gym** · `fh.lanterngym` · interior · phase 2 · story: `chapter.ch02.done`

- *Looks:* Outside: an old brick gym with lanterns over the door. Inside: a wood floor, pull-out bleachers, a team bench, a builder's bench by the office.
- *Enter:* Door.
- *Do:* Hoops indoors (an indoor court location, NEW, art-plan phase 6; until it exists, the modes' default), Beach Rally's "The Gym" look, and the hoops builder (`/creator/hoops`). Small: a team practice; the trophy case.
- *Who's there:* A team practising; the coach (briefly, as the story wants).
- *Drained → restored:* Drained: boarded windows. Restored: lights on.
- *Planets:* The training gyms of Lumen.
- *Opens:* `/play/threevthree`, `/play/onevone`, `/play/volleyball?place=gym`, `/creator/hoops`

**Triumph Arena** · `fh.arena` · interior · phase 5 · story: `chapter.ch03.done`

- *Looks:* Outside: a modern arena bowl. Inside: a concourse, the bowl, a court under the jumbotron.
- *Enter:* Ticket gate (door).
- *Do:* The Arena duels (`/arena`; teens get the teen arena the page serves), the contests (Flight Night, Downtown) on the big stage, and the ladder (`/ladder`). Real-money competition stays off. Small: watch from the stands; the jumbotron shows Creator Cards on big plays.
- *Who's there:* Crowds on event nights.
- *Drained → restored:* Drained: the bowl dark. Restored: full.
- *Planets:* The Everlit Arena is its finale-sized echo.
- *Opens:* `/arena`, `/play/dunk`, `/play/threepoint`, `/ladder`

**Floodlight Stadium** · `fh.stadium` · open-air · phase 5 · story: `chapter.ch03.done`

- *Looks:* Open-air bowl. A big stadium with a track round a pitch.
- *Enter:* Turnstile (door).
- *Do:* Breakaway (The Dome and Gridiron looks), Twelve Yards, Beach Sprint (Night Meet, Stadium Straight), live events (`/live`). Small: run a lap; the stands for events.
- *Who's there:* Event crowds.
- *Drained → restored:* Drained: grey grass. Restored: lit.
- *Planets:* Each planet's stadium.
- *Opens:* `/play/football`, `/play/soccer`, `/play/sprint`, `/live`

**Hilltop Ballpark** · `fh.ballpark` · open-air · phase 5 · story: `chapter.ch03.done`

- *Looks:* Open-air. A ballpark with a scoreboard.
- *Enter:* Turnstile.
- *Do:* Baseball and Moonshot Derby (Night Game look). Small: batting practice.
- *Who's there:* Fans.
- *Drained → restored:* Drained: tarp on the field. Restored: game day.
- *Planets:* None.
- *Opens:* `/play/baseball`, `/play/derby`

**The Physics Arena** · `fh.physics` · interior · phase 2 · core (open from day one)

- *Looks:* Outside: a glass box hall. Inside: the arena set.
- *Enter:* Door.
- *Do:* The Physics Arena (`/play/arena`, hoops, threes, soccer). The arena is frozen (2026-12-03): the city adds a door only, no arena code.
- *Who's there:* Players testing.
- *Drained → restored:* Core: never drained. It is lit and staffed from day one.
- *Planets:* None.
- *Opens:* `/play/arena`

**The Clay Courts** · `fh.clay` · open-air · phase 5 · story: `chapter.ch03.done`

- *Looks:* Open-air. Red clay and grass courts.
- *Enter:* Walk on.
- *Do:* Match Point (Red Clay, The Lawn) and Tiebreak Blitz.
- *Who's there:* Club players.
- *Drained → restored:* Drained: nets down. Restored: up.
- *Planets:* None.
- *Opens:* `/play/tennis`, `/play/tiebreak`

**The Hall of Banners** · `fh.banners` · interior · phase 5 · story: `chapter.ch03.done`

- *Looks:* Inside the arena concourse: banners and trophy cases.
- *Enter:* Door.
- *Do:* The ladder (`/ladder`) and the weekly challenges (`/signature`); your records in a trophy case. Small: read the banners.
- *Who's there:* Visitors.
- *Drained → restored:* Drained: bare walls. Restored: banners.
- *Planets:* The Everlit Arena.
- *Opens:* `/ladder`, `/signature`

**The Jumbotron** · `fh.jumbotron` · open-air · phase 8 · story: `chapter.ch03.done` · **NEW**

- *Looks:* Open-air and indoor: the big screens over Floodlight Stadium and in Triumph Arena.
- *Enter:* Look up; tap from the stands.
- *Do:* Live event broadcasts; Creator Cards on big plays (§4c); the channel between events. One video surface at a time, as every screen (§4f).
- *Who's there:* Crowds.
- *Drained → restored:* Drained: dark. Restored: on.
- *Planets:* The Everlit Arena's screen.
- *Opens:* `/live`


### 3.9 Cedar Steps (`cedar`) — 5 places

**Cedar Dojo** · `cs.dojo` · interior · phase 5 · story: `chapter.ch01.done`

- *Looks:* Outside: a shrine-roofed dojo at the top of the steps. Inside: wooden floor, paper walls.
- *Enter:* Sliding door.
- *Do:* The Hundred (`/play/karate`) and Storm Duel (`/play/karate-vs`), with the dojo and gauntlet arenas. Small: bow at the door; sit and watch.
- *Who's there:* Students.
- *Drained → restored:* Drained: lanterns out. Restored: lit.
- *Planets:* None.
- *Opens:* `/play/karate`, `/play/karate-vs`

**The Ring Hall** · `cs.ringhall` · interior · phase 5 · story: `chapter.ch01.done`

- *Looks:* Outside: a hall at the steps' bend. Inside: a ring.
- *Enter:* Door.
- *Do:* Ring's Edge (`/play/mixedcombat`).
- *Who's there:* Fighters training.
- *Drained → restored:* Drained: closed. Restored: open.
- *Planets:* None.
- *Opens:* `/play/mixedcombat`

**The Neon Cage** · `cs.cage` · interior · phase 5 · story: `chapter.ch01.done`

- *Looks:* Outside: a basement door with neon. Inside: the octagon of ropes.
- *Enter:* Door.
- *Do:* Duel (`/play/duel`).
- *Who's there:* Spectators.
- *Drained → restored:* Drained: dark. Restored: neon on.
- *Planets:* None.
- *Opens:* `/play/duel`

**The Tournament Yard** · `cs.yard` · open-air · phase 5 · story: `chapter.ch01.done`

- *Looks:* Open-air. A shrine courtyard ring.
- *Enter:* Walk in.
- *Do:* Showdown (`/play/showdown`).
- *Who's there:* Tournament crowds.
- *Drained → restored:* Drained: overgrown. Restored: swept.
- *Planets:* None.
- *Opens:* `/play/showdown`

**Canopy Court** · `cs.canopy` · open-air · phase 5 · story: `chapter.ch01.done`

- *Looks:* Open-air. A court in the trees at the forest edge (shipped location).
- *Enter:* Walk in.
- *Do:* Hoops with `?location=canopy`. Small: Moss, the MC.
- *Who's there:* Moss.
- *Drained → restored:* Drained: overgrown. Restored: clear.
- *Planets:* None.
- *Opens:* `/play/onevone?location=canopy`, `/play/threevthree?location=canopy`


### 3.10 Harborline (`harbor`) — 3 places

**The Harbor Circuit** · `hb.circuit` · open-air · phase 6 · story: `chapter.ch03.done`

- *Looks:* Open-air. The quay, the hump bridge, the marina hairpin (the shipped Harbor Run).
- *Enter:* The start grid (vehicle).
- *Do:* Velocity Kart (`/play/velocity-kart`).
- *Who's there:* Racers.
- *Drained → restored:* Drained: barriers. Restored: open.
- *Planets:* Duneward's desert circuit.
- *Opens:* `/play/velocity-kart`

**Pit Row Garage** · `hb.garage` · interior · phase 6 · story: `chapter.ch03.done`

- *Looks:* Outside: a garage with roll doors. Inside: your kart on a lift.
- *Enter:* Roll door.
- *Do:* Velocity Kart's garage (inside the mode).
- *Who's there:* A mechanic.
- *Drained → restored:* Drained: closed. Restored: open.
- *Planets:* None.
- *Opens:* `/play/velocity-kart`

**The Freight Yard** · `hb.freight` · open-air · phase 6 · story: `chapter.ch03.done`

- *Looks:* Open-air. Container stacks and cranes (Freight Terminal Grid).
- *Enter:* Walk in.
- *Do:* Free Run (`/play/freerun`).
- *Who's there:* Runners.
- *Drained → restored:* Drained: locked. Restored: open.
- *Planets:* None.
- *Opens:* `/play/freerun`


### 3.11 Skyfield (`skyfield`) — 2 places

**The Airfield** · `sf.airfield` · open-air · phase 6 · story: `chapter.ch03.done`

- *Looks:* Open-air. Runways and a tower.
- *Enter:* The plane (vehicle).
- *Do:* Aero Aces (`/play/aero-aces`).
- *Who's there:* Pilots.
- *Drained → restored:* Drained: grounded. Restored: flying.
- *Planets:* None.
- *Opens:* `/play/aero-aces`

**The Hangar** · `sf.hangar` · interior · phase 11 · story: `ship` · **NEW**

- *Looks:* Outside: a huge hangar. Inside: The Rebound, under repair until the story gives it.
- *Enter:* Hangar doors.
- *Do:* The ship and the planets (NEW, no route).
- *Who's there:* The people you lifted.
- *Drained → restored:* Drained: dust. Restored: the ship.
- *Planets:* Every planet has a landing pad.
- *Opens:* — (NEW: no route yet)


### 3.12 Highpine Lift (`highpine`) — 1 place

**The Cable Car** · `hp.lift` · interior · phase 6 · story: `chapter.ch03.done`

- *Looks:* Outside: the base station. Inside: a cabin.
- *Enter:* The cabin (vehicle).
- *Do:* Gate Crasher (`/play/snowboard`) and Stomp (`/play/big-air`).
- *Who's there:* Riders.
- *Drained → restored:* Drained: stopped. Restored: running.
- *Planets:* None.
- *Opens:* `/play/snowboard`, `/play/big-air`

---

## 4. The brainstorm: the most interactive world

The test for every idea: does it fit **"mostly fantasy, real heart, hopeful"**, the childhood courts, and rising through the game?
Each idea is tied to an existing feature where one exists, and marked **NEW** where it would be new.

### 4a. The places the brief asked for

| Idea | The place | Tied to |
|---|---|---|
| Barber and stylist | **The Chair** (`sr.chair`) | the Closet and the Creator (`/closet`, `/creator`) |
| A record shop | **Deep Crates** (`sr.records`) | Groove Academy's library, flip packs, walk-out songs (`lib/babylon/music/WalkOut*.ts`) |
| A cinema | **The Scene Vault** (`sr.cinema`); The Read theatre for acting | Spot the Scene, Create's scene packs, The Read |
| An arcade | **The Boardwalk Arcade** (`ven.arcade`) | Brain Brawl, the Homebrew Shelf (flag), the carnival's minis |
| A library or school | **The Playbook Library** (`dl.library`); Stormside's School Yard | Learn, the Playbook, courses, Pathways, Teach |
| A clinic or physio | **The Recovery Room** (`dl.recovery`). Deliberately *not* a clinic: the Mirror is "estimated engagement", never clinical | readiness, the Mirror, correctives |
| A newsstand or press | **The Inkstand** (`xr.inkstand`) and **The Pressroom** bookshop | the press and books, the knowledge feed, the live schedule |
| A stadium for events and live | **Floodlight Stadium**, **Triumph Arena**, **the Tall Screen** | `/live`, `/live/schedule`, the Arena, the contests |
| A park and plaza for party and groups | **The Commons** (lawn, bandshell, clubhouse) and **Crossroads Court** | party, play with friends, the big screen, squads |
| A hangar or spaceport | **The Hangar** (`sf.hangar`) | the ship The Rebound, the planets (**NEW**) |
| Home or apartment | **Your Place** (`sts.home`) | profile, your week, history, account, settings, bookings |
| A sanctuary gate | **The Garden Gate** (`sts.gardengate`) | the Sanctuary |

### 4b. The life systems

**1. Pickup games you join by walking up.**
- *Tied to:* the Venice run machine (VENICE-HUB-PLAN §4, "The court run", winners stay) and party Start together.
- *How it works:* every court with a bench runs a queue. NPC hoopers fill a short team. Your party fills seats first. Walking onto
  the bench says "I got next". The same idea runs at the nets, the paddle courts, the sandlot and the pitch.
- *Rules:* practice games pay as the mode pays today. Nothing extra.

**2. NPCs with schedules (NEW).** A small table per NPC: where they are at each of four day parts (morning, midday, evening,
night).
- *Tied to:* the MC cast (`lib/babylon/audio/mic/cast.ts`: Boardwalk, Uncle June, Nova, Moss, Velvet, Scoop, the dunk rivals Cass,
  Ty, Pilot, Zo and Stack, the court hoopers), the Forge rivals, the crowd bodies, the court watchers (`courtWatchers.ts`).
- *Examples:*
  - Uncle June is on his Blossom Park bench by day and at the Late Bowl at night.
  - Velvet is on the Radio Tower at night.
  - The dunk rivals warm up at Court 3 in the evening.
  - The shopkeeper opens the Corner Store at 7.
- *Rules:* nobody is a real person unless their card is signed (SPEC-THE-MIC).

**3. Daily routines (NEW).** Light, optional loops that make a day in the city. Each one opens existing features:
- **morning:** today's drill at the Drill Court, a lap of the Fitness Trail, breakfast at the Fuel Counter;
- **midday:** pickup at the Commons, lunch at the Market Hall;
- **evening:** the run at Court 2, the stand fills at the Block Court;
- **night:** a show at the Bandshell, noodles at the Late Bowl, home.
- *Rules:* nothing is scarce, nothing is timed against the player, and **nothing rewards late-night windows**. That rule comes from
  the Courts check-in mission (`lib/courts/CheckIn.ts`), and it applies here too.

**4. Challenges posted on boards.**
- *Tied to:* the Signature weekly challenges, challenge links, async duels, today's drill.
- *The boards:* the Callboard downtown, a small board at each court with its local top three, and the daily card challenge (§4c).
- *Small:* chalk your initials on a beaten time.

**5. Posters and trophy cases.**
- *Tied to:* `lib/records/account-bests.ts`, the ladder, mastery.
- *What they show:* leaderboard posters at every place (real data, refreshed on load), a trophy case of your records in Your Place,
  and a court's case at the Lantern Gym and the Hall of Banners.

**6. Watching others.**
- *Tied to:* the watchers and the crowd reactions, the planned receive-only seat (VENICE-HUB-PLAN §4).
- *How it works:* sit on any bench or bleacher to watch the game in progress. Before party presence, it is an NPC game drawn by
  the court life (`lib/adventure/venice/courtLife.ts`). Later, a friend's real game.

**7. Fast travel: the Lantern Line (NEW).**
- **Stops:** Crossroads Central, Venice (the boardwalk), Stormside (the bus stop), the Commons, Soundcheck Row, Hearth Market,
  Dawnline, Floodlight Hill, Cedar Steps, Harborline, plus the edge stops Skyfield and Highpine.
- **The rule:** a stop is usable once you have walked to it once. It is a pick-a-destination card, the same shape as Venice's
  shuttle stop (`plaza.shuttle`).
- **The quick menu's "Go to"** lists the same stops and every unlocked place, so nobody has to walk.

**8. Vehicles.** Bike, board, kart, car, ship.

| Vehicle | Where and how | Status |
|---|---|---|
| **Bike** | Racks at every stop. Rides the streets and the bike path at about 2× run speed | **NEW**, cosmetic physics only, recommended first |
| **Board** | Ride from your inventory anywhere flat; tricks off kerbs use the board modes' trick input | reuses `lib/board`'s ride feel at a city scale; **NEW** wiring |
| **Kart** | Only on the circuits and in the garage | no free driving in the city (§6 decision 9) |
| **Car** | A taxi cutaway, the same as fast travel | driving approved by the owner 2026-12-21; built in `docs/PLAN-CONSOLE-10PHASE.md` phases 6-9. Until then, no driving |
| **Partner ride and fused flight** | Riding the partner from Chapter 2; flight over Hearthland from Chapter 3 | exist: `movement/riding.ts`, `flight/` |
| **Ship** | The Rebound, from the Hangar | **NEW**, after the story gives it |
| **Cable car, boat** | Highpine and the pier | the boat is built; the cable car is a cutaway door |

**9. More places that make it alive.**
- **The Laundromat** (Stormside, **NEW**): wash your kit while a TV shows highlights. It opens the Closet's kit tab. Real heart: the
  chore that pulled you off the court, made cosy.
- **The Photo Booth** (Crossroads, beside Evolution Hall): your card pose and your week's share card. Tied to the progress card
  (`/profile/week`) and the share sheet (`lib/share`). It never posts for you ("the app never posts").
- **The Mailbox** at Your Place: your notices (`lib/every-screen/notices`), squad and party invites.
- **Court lights you relight:** each court's lamps come on as its place is restored. Glints drift to them.
- **A friend's place (later, NEW):** visit a friend's home under Profile V2's rules: friends only, teens private (`/u/[slug]`
  visibility). It stays an idea until party presence exists.

### 4c. Creator Cards in the world (owner 2026-12-07)

> "Brainstorm creator card usage and a place for creator cards in the open world."

**What a Creator Card is in the code.** Two things that look alike must not be confused.

The **Creator Card** (`CreatorCard`, `prisma/schema.prisma`):
- `slug`, `displayName`, `tagline`, a signature `mode`;
- `rarity` (common, rare, epic, legendary), `accent`, `avatarUrl`;
- snapshot stats `prq`, `topScore`, `wins`, `signatureMove`;
- `kind`, athlete or facilitator;
- `showStats` (which stat blocks show);
- up to **6** pinned `highlights`;
- `published`.

Where it lives today:
- its public page is `/card/[slug]`;
- its editor is `components/creator/card-editor.tsx` on `/profile/edit`;
- a challenge from it is a `ChallengeLink` at `/c/[code]` and `/c/[code]/play`;
- an approved teacher's card carries the **Teacher badge** (`components/creator/teacher-badge.tsx`, PLATFORM-ROADMAP P2);
- a voice actor's card gates their recorded lines (SPEC-THE-MIC: a take is never used without a `signed` card);
- highlight clips will end on the card (PLATFORM-ROADMAP P9, "the Creator Card ending").

The **boost cards** at `/cards` are a different thing: cards bought with shards that boost play. In the world they sit at the
Boost Counter in Hearth Market and never share a wall with Creator Cards.

**The flagship: Evolution Hall** `[PLACEHOLDER]` (`ev.hall`), on Crossroads Court's west side.

| Part | Id | What it does |
|---|---|---|
| The Frame Walls | `ev.walls` | Four rows (below). Every frame opens `/card/<slug>`. |
| The Print Studio | `ev.print` | Design your card: an in-game photo booth captures a pose (**NEW**), then the real editor (`/profile/edit`) sets the accent, which stats show, the pinned highlights, and publish. |
| The Challenge Kiosks | `ev.kiosks` | "Beat my card": play the creator's signature mode against their best, through a `ChallengeLink`. The challenge pages keep their rules (48 h, guest play, receipts). |
| The Teacher Wing | `ev.teachers` | Teacher-badged cards; each opens that teacher's courses and booking pages. Money stays there. |
| The Voice Booth Wall | `ev.voices` | The voice cast's cards, shown only once `signed`. Press the mic for a sample line. |
| Made by Players | `ev.madeby` | Published player-made games with their makers' cards (§4d; waits on finish phase 8). |

The Frame Walls' four rows:
- **Featured:** curated by the owner.
- **Rising:** the most PRQ gained this season.
- **Local Legends:** the top of each court or mode.
- **Teachers:** cards with the Teacher badge.

**Cards across the city.**

| Where | What |
|---|---|
| Each court's **Legends Wall** (`ven.legends`; then one per court) | The king of that court: the mode's best by the session data, as a framed card with "Beat my card" |
| **Your door** (`sts.home`) | Your own card as the nameplate. The **binder** inside holds the cards you collected (below) |
| **The jumbotron** (Triumph Arena) and **the Tall Screen** | Your card flashes up on a big play, if it is published |
| **The Walk of Fame** (`ven.walkoffame`) | Brass card plates in the boardwalk for local legends |
| **Gym front desks** (Dawnline Fitness, the Coach House, the Lantern Gym) | The coaches' and teachers' cards on the desk |
| **The Radio Tower** and every court's **commentary booth** | The voice cast's signed cards |
| **Squad rooms** (the Clubhouse) | The roster board, as cards |

**What a card does in the world.**
1. **Your identity and nameplate.** Over your head, other players see your card's name and accent, not your account name. That
   needs a published card: no card means the default nameplate.
2. **"Beat my card".** Every framed card is a challenge. It uses the existing `ChallengeLink`, so nothing new is scored.
3. **Collecting cards, earned only.** You collect a card by **beating its challenge** or **meeting its creator in the world**. It
   goes in the binder at home. **NEW**; needs a collection record, which is a schema change, so it waits on the owner.
4. **Cards that evolve: "Final Evolution".** A card's frame, finish and rarity step up with **real progress**: PRQ, mastery,
   records. They are never bought (§6 decision 13). The `rarity` field exists; the rules that move it are **NEW**.
5. **Story rivals and NPCs have cards.** Beat Stonebanner, the Stillwarden or a dunk rival to earn their card for your binder. It
   is cosmetic.
6. **Sanctuary partner cards.** Your partner's card shows its name, stage and bond. It is drawn from the Sanctuary's own save
   flags and shown only to you and your party.
7. **The daily card challenge** on the Callboard: one featured card a day to beat.
8. **The clip ending.** A highlight clip you export ends on your card (PLATFORM-ROADMAP P9). The world's Photo Booth previews it.

**Hard rules for cards in the world.**
- **No random paid packs and no loot boxes.** Ever.
- **No cash value, and no player-to-player selling of cards for money.** Creator Cards are not a currency.
- **Trades**, if they ever exist, are cosmetic and earned only. That is an owner decision (§6 decision 12; recommended: no trades).
- **A card shows in the world only if `published`.**
- **Minors:** today's rule is stricter than "under 13". **No public card for any under-18 account**: CARD-SAFE-1, held by
  `lib/creator/CardMinor.test.ts` (the public lookup returns not-found for an under-18 owner even if published). The world follows
  it:
  - a minor's card never appears on any wall, door, jumbotron or nameplate that others see;
  - it shows only to the minor themself.
- **The real editor, publishing and any money stay on the real pages.** The card is already a referral (its QR carries a `?ref=`
  code, `app/card/[slug]/page.tsx`). The world adds no new reward to it.

### 4d. Nexus in the world (owner 2026-12-07)

> "Even a physical place for nexus, so I can help people make their own games. Brainstorm."

**What Nexus is today** (NEXUS-STUDIO.md, NEXUS-ROADMAP.md, NEXUS-STUDIO-SAVE.md, PLAN-FINISH phases 8–10):
- `/studio` is **held and unlinked**. It is a 404 unless `NEXUS_STUDIO_ENABLED` is on, and then **only for the `founder` and
  `admin` roles**, read from the database on every request (`app/studio/layout.tsx`, `lib/nexus-studio/audience.ts`, NEX-01).
- **Publishing is a reviewed JSON file** the owner commits (`lib/nexus-studio/published.ts`, NEX-02), and nothing is published yet.
- **Finish phase 8:** publish without a deploy (a `StudioPublication` table: a schema change, the owner's), with Publish, Unpublish
  and Restore.
- **Finish phase 9:** play-and-edit live, and phone editing.
- **Finish phase 10:** AI drafts a mode. That needs the data-driven mode format (NEX-07, "Target Attack as data").
- Share links (`/play/shared/[token]`) are behind their own flag.
- Account save is built behind `STUDIO_CLOUD_SAVE_ENABLED`, held.
- User-made rules are **practice only, never earn**, and never run in ranked, staked, arena or challenge play (NEXUS-ROADMAP §3.1).

**The flagship: The Nexus** `[PLACEHOLDER]` (`nx.campus`). It is a game-maker's campus in Soundcheck Row, next door to Groove
Academy and The Cypher. Its doors are open to all.

| Room | Id | What it does | Waits on |
|---|---|---|---|
| **The Build Floor** | `nx.buildfloor` | Open benches; each opens Nexus Studio (`/studio`) on that bench. Walking onto a **test pad** plays your draft in place. | the pads: finish phase 9 |
| **The Arcade of Made Games** | `nx.arcade` | Published player-made venues and modes as cabinets and portal frames, with play and like counts. Practice only, no rewards. | finish phase 8 (publications); share links meanwhile |
| **The Classroom** | `nx.classroom` | Live build sessions: the owner, later approved teachers (Teacher badge). Seats, a big screen mirroring the teacher's editor, build-along benches. Course content opens the real course pages. | — |
| **The Help Desk** | `nx.helpdesk` | The owner's own desk with his Creator Card: office hours. A free drop-in queue (**NEW**), or a paid session on his real coach page. | — |
| **The Idea Wall** | `nx.ideawall` | Write a game in plain words; the AI drafts a playable prototype that appears on a test pad. AI is 13+ (`aiAccess.ts`). | finish phase 10 |
| **The Parts Library** | `nx.library` | Shelves of reusable parts: venues, props, CC0 kits, songs made in Groove Academy, skins. **CC0 or own-made only.** | account save and publication |
| **The Launch Pad** | `nx.launchpad` | Publish, Unpublish, Restore. A published game gets **a door in the city** (a pop-up cabinet, a court, a track) with its maker's card on it. | finish phase 8 |
| **The Jam Stage** | `nx.jamstage` | Timed community game jams: a theme board, a countdown, a showcase night (**NEW**). | finish phase 8 |

`assumption:` the coordinator's "Forge Floor" is renamed **the Build Floor**. "Forge" is a well-known level-editor mode name in
another game series, and the brief's rule is never to echo another game's names. "Forge" also already names the rival bodies in
this repo.

**Across the city.**
- **Made-game portals** (`com.portals`) in the park, alleys and the square. They are curated or approved only, each with its maker's
  card.
- A **Made by Players** stand in Evolution Hall (`ev.madeby`).
- A **build room** in the Clubhouse for squads that make games together.

**Access rules.**
- **The doors exist before the benches open.** The classroom, the arcade (once anything is published) and the help desk are open
  to everyone. **The benches, the Idea Wall, the Parts Library and the Launch Pad stay locked to the Studio's audience**: `founder`
  and `admin` today, behind `NEXUS_STUDIO_ENABLED`. Anyone else sees "the benches open soon". Opening them wider is the owner's
  call (§6 decision 11).
- **Publishing keeps the review step.** The publish gate checks keep-out, the phone budget and readability, on the server once
  phase 8 lands. Moderation follows NEXUS-ROADMAP §3.2: an abuse screen at create and at publish, report, takedown, and approval
  before anything is listed. **A made game appears in the world only after approval** (§6 decision 11).
- **Age:**
  - the AI builder is 13+;
  - account save is 13+;
  - making a share link is recommended for verified adults only, with teens creating but keeping it private (NEXUS-ROADMAP Q6);
  - selling is adults only;
  - no public publishing by a minor unless today's rules allow it, and today they do not.
- **No real brands** in made games' names or art. The abuse screen and the review check it.
- **Money** (paid help sessions, courses, any marketplace) **stays on the real pages**. User-made games never earn.

**How it pairs with the finish plan.**

| Finish phase | City phase | What lands |
|---|---|---|
| — | city phase 4 | The campus shell, the classroom and the help desk |
| 8 | after finish phase 8 | The Launch Pad, the Arcade, the portals and the Jam Stage come alive |
| 9 | after finish phase 9 | The test pads (play-and-edit) |
| 10 | after finish phase 10 | The Idea Wall |

Nothing in the city waits on Nexus, and nothing in Nexus waits on the city.

### 4e. Multiplayer for player-made games (owner 2026-12-07)

> "You should be able to play the games you make multiplayer within the app."

**What the app already has** (read from the code at `ff02ad0f`):

| Piece | Where | What it does | State |
|---|---|---|---|
| **The party room and Controller Link** | `/play/party`, `/host`, `/join`, `/controller/[code]`; `lib/controller-link/**` (`transport/webrtc.ts`, `signaling.ts`, `kvSignalStore.ts`, `modeBridge.ts`) | One screen runs the game. Phones and pads are controllers over a **WebRTC data channel**. The app's API routes only pass the handshake (`/api/controller-link/{rooms,signal}`, polled every 250 ms). | **Shipped.** In production it needs the KV store: `firebase.json` runs the app at `minInstances: 1, maxInstances: 4`, and the in-memory signal store breaks across instances. `CONTROLLER_LINK_KV_URL` and `CONTROLLER_LINK_KV_TOKEN` must be set (DEPLOY-CHECKLIST-PARTY §2). ICE is one public STUN server, with no TURN relay. |
| **The netcode** | `lib/net/**`: `NetSession` (session glue), `NetClock`, `Prediction`, `worldBuffer`, `protocol.ts`, `NetdTransport` (WebSocket), `seats.ts`, `attach.ts` | **Host-authoritative.** One peer owns the simulation. Others send input (`Intent`) and render snapshots. Lockstep was rejected because Havok is not float-identical across browsers (`protocol.ts`). | **Shipped** for 1v1, 3v3 (two humans today) and karate. |
| **fel-netd** | `server/netd/src/*` (`room.ts`, `party.ts`, `partyRules.ts`) | A separate WebSocket relay on Cloud Run. Rooms of **up to 6** (`MAX_PLAYERS`); the first peer in holds authority, with a handover if it leaves. Parties: invite codes, friends-only for teens, block and report. | Deployed, but **production runs the pre-party netd**: the owner's redeploy is deferred ("later", 2026-12-01). The client says "Parties need a server update" where it must. |
| **Co-op host authority in the story** | `lib/babylon/adventure/world/story/runtime.ts`, `story/playerBleedOut.test.ts` (PLAYTHROUGH-OWN-1) | Host-owned writes go through the host's events stage, never the partner's. | The pattern a made game's outcomes follow. |
| `lib/babylon/network/NetworkManager.ts` | socket.io, "server-authoritative, 60 Hz" | **Legacy and dead.** Its only importer is `TennisModeV2.ts`, which the registry does not use (it registers `TennisMode`), and `protocol.ts` calls it "the dead NetworkManager". Not to be revived; the made-game path is `lib/net`. |
| Codes and invites | party codes (6 letters), `/join`, squads (`/squads/join/[token]`), challenge links (`/c/[code]/play`) | Every way a friend gets into your game today. | Shipped. |

**The made-game format declares its players.** This is an addition to NEXUS-ROADMAP §2.6's `StudioModeDef`: the same data-driven
format finish phase 10 needs, so it is built once. Every field is sanitised and clamped like the rest of the document.

| Field | Meaning | Clamp (`assumption:` first cut) |
|---|---|---|
| `players.min`, `players.max` | how many can play | 1–6 (netd's room size); the party room's same-room cap is the pad count it serves today (up to 4) |
| `teams` | none, or 2–3 teams with sizes and colours | teams × size ≤ `players.max` |
| `spawns` | spawn points per seat or team, placed in the viewport like objects | one per seat, inside the venue's walkable area |
| `sync` | what the host sends: player positions, objects (ball, targets, pickups), the score, the timer | a closed list; nothing else crosses the wire |
| `authority` | **always the host.** The host's interpreter decides every point, hit and end, and clients render the result | fixed, not a choice |
| `late join`, `spectators` | whether someone can join mid-round; how many may watch | spectators are receive-only seats |

**Stage A: same room (first, cheapest).**
- A made game runs in the **party room** (`/play/party`) with phones as pads through Controller Link, exactly as Flight Night and
  Downtown take turns there today.
- The host screen runs the `StudioMode` interpreter; each pad is a seat.
- **It reuses shipped code:** the party catalogue gains a made-game row read from the published list, and `modeBridge.ts` maps pad
  input to the made game's seats.
- **No new server, no netd change, no deploy-config change.**
- **Production needs:** the Controller Link KV store set (an existing owner step in DEPLOY-CHECKLIST-PARTY, if not done). Same-room
  play is on one network, so the STUN-only ICE is enough.

**Stage B: online with friends.**
- **The session.** Host-authoritative on the `lib/net` stack: the maker or the inviting friend is the authority, runs the game, and
  sends snapshots of exactly the `sync` list. The others send `Intent` and render.
- **The transport is fel-netd** (WebSocket, rooms of 6), not the Next.js app. The app on Firebase web-frameworks (1–4 stateless
  instances, no long-lived sockets: `protocol.ts` says "no socket can live" there) **cannot host game rooms**. That is why netd
  exists.
- **Invites:** a party "Start together" (`startTogether`), a party or squad code, a challenge-style link (the `/c/[code]/play` shape
  for a made game), or walking up to a friend's game in the city (Stage C).
- **Can production carry it today? Not yet.** Production runs the pre-party netd. Stage B needs two things:
  1. an **additive** netd message for a made-game room, holding the `StudioModeDef` id and version so every peer loads the same
     game;
  2. **the owner's netd redeploy.**
- **Deploy decision (owner):** a TURN relay, the slot the party voice already reserves (`iceServers` env slot), is needed only if
  made games ever use peer-to-peer channels. Stage B as specced relays through netd, so none is needed. Nothing changes in
  `firebase.json` or the `build` script.
- **Capacity.** Each made-game room is one netd room. The owner sizes netd's Cloud Run instances when made games open beyond the
  beta. `assumption:` the beta fits today's netd service.

**Stage C: in the world.**
- **A published made game's door** in the city (§4d, the Launch Pad):
  - shows **who is playing** (party and friends only, as party presence);
  - offers **Join** (a free seat) or **Watch** (a receive-only seat, VENICE-HUB-PLAN §4's planned `?watch=1` shape for made games).
- **Pick-up lobbies at the Nexus arcade** (`nx.lobby`): each cabinet keeps a short queue, like the court benches. Friends-only first
  (decision 22).
- **Jam showcases, played live and multiplayer** on the Jam Stage, with spectators.

**Testing without friends: the test pad.** On the Build Floor (phase 9's play-and-edit), the maker can:
- **spawn bot players** into the extra seats (a simple seat bot that walks to targets and presses the action, like the Venice run's
  bot fill);
- **add a second local player** on a pad (the party room's pad path, or a second gamepad);
- **run a two-tab loopback** against a local netd, as the online-play probes already do (ONLINE-FINISH-PLAN), to check the `sync`
  list before publishing.

The publish gate adds one check: **a multiplayer game must finish a seeded bot match** with every seat filled.

**Safety: the rules that already exist, applied unchanged.**
- **Age and guardians.** Teens (under 18 or unknown) are in friends-only, invited parties with **no voice and no free text**:
  preset quick-chat and emotes, enforced server-side (owner 2026-10-09). A made game adds **no chat of its own**; it uses the
  party's.
- **Invites and codes only.** No public matchmaking at first (decision 22).
- **Block and report** come from the party (`party.ts` `blocks`, the report path), plus a report button on the made game's door
  (NEXUS-ROADMAP §3.2).
- **Moderation before a made game is joinable publicly:** approved through the review board, with takedown. An unapproved game is
  playable only by its maker and invited friends (Stage A/B), never listed in the world.
- **Practice only.** Made games post no session and pay nothing (NEXUS-ROADMAP §3.1), online or not.
- **Never recorded.** The party's no-recording rule holds.

**Build order** (ties §4d and §6):

| Step | Needs | City / finish phase |
|---|---|---|
| The player fields in `StudioModeDef` | the data-driven mode format | **finish phase 10** (built with it) |
| Stage A, same room | the party room, Controller Link, the KV store | right after finish phase 10; the Nexus arcade's cabinets offer it |
| Test pad bots and local player 2 | play-and-edit | finish phase 9, extended in the city's phase 4 |
| Stage B, online with friends | an additive netd message + **the owner's netd redeploy** | city phase 10 (Together), the same redeploy party presence needs |
| Stage C, doors, lobbies, live jams | Stage B, moderation, party presence | city phase 10 |

### 4f. The in-house channel and in-world promos (owner 2026-12-07)

> "Put a live stream of our own in house stream and advertising like how it is in 2kTV in the open world."

The basketball series' in-game TV show is a **feel and scope benchmark only**: a channel that lives inside the game world. Its
name, format names, graphics, set, segments and hosts are not used or echoed, and no game text names it.

**The owner's picks (2026-12-07):**

1. **In-house promos only.** Billboards, screens and the show promote **our own things**: new modes, events, tournaments,
   creators, made games, store items. The standing rule **"No ads ever inside the app"** (2026-10-20) stays.
   - No tracking.
   - No third-party ads.
   - Sponsors are a later, separate, owner-approved brand-policy item, and not part of this.
2. **The channel shows all four:**
   - a weekly show;
   - the owner's live streams;
   - opt-in player highlights;
   - live events.

**What exists today, measured in the code:**

| Piece | Where | State |
|---|---|---|
| The Live page | `/live` (`components/live-view.tsx`), `/live/schedule` (behind `LIVE_STREAM_SCHEDULE_ENABLED`, `isLiveStreamScheduleEnabled`) | **Ships, but nothing streams.** The page says "Not streaming yet": no video player, no stream URL (the HOTFIX 2026-09-24 note). |
| The programme guide | `lib/stream/program-guide.ts` | Pure config: `PROGRAMS`, the creator-highlight rotation, and `AD_SLOTS` with `pickAd`. Today both slots are **house promos** (`label: 'FEL'`). The type also allows `'AD'`, `'SPONSORED'` and a `schedule_sponsor` placement; **the world uses house slots only**. |
| The schedule | `lib/live/schedule.ts`, `nextSlots.ts` | The owner's weekly live slots in Pacific wall-clock time. |
| A live-stream source | "`hlsUrlResolver`" is named in the guide's header | **Not built.** There is no streaming provider, no resolver and no HLS player. |
| Watch XP | `program-guide.ts` `watchXp` | Written (capped at 30 minutes, needs an interaction every 5 minutes) but **called by nothing**. |
| Clips | `lib/capture/**`: game recorder, replay buffer, `exportVideo.ts` (9:16 and 16:9), `shareClip.ts`, `privacy.ts` | **Ships.** Clips stay on the device; bytes leave only when the player taps Share or Export. Nothing is ever uploaded. |
| Video in the 3D scene | — | **None.** No `VideoTexture` is used anywhere in `lib/`. |
| The voice cast | SPEC-THE-MIC (`lib/babylon/audio/mic/cast.ts`): Boardwalk, Uncle June, Nova, Moss, Velvet, Scoop | Ships as rendered voices. A real person's takes need a **signed** creator card. |
| Daily caps | `lib/economy-caps.ts`: `DAILY_XP_CAP` 50,000, `DAILY_SHARD_CAP` 400 | Ships. |

Found while reading, **not changed:** the house promo "Build your Creator Card" (`house_card`) links to `/cards`, which is the
boost-card shelf. The card editor is on `/profile/edit` (§4c). That is a one-line fix for the owner of the Live page.

**The broadcast studio: The Broadcast House** `[PLACEHOLDER]` (`bc.house`), on Crossroads Court's east side, under the Tall
Screen.

| Part | Id | What it is |
|---|---|---|
| **The set** | `bc.set` | The show's own set, which you can visit and stand on between tapings. Original design: a court-floor stage, three stools, a desk made from a scorer's table, and the channel's mark. |
| **The green room** | `bc.greenroom` | Where the hosts wait: the MCs' signed cards on the wall, a sofa to sit on, the run-sheet for the next show. |
| **The show board** | `bc.showboard` | Upcoming shows and streams: the weekly show, the owner's live slots (`lib/live/schedule.ts`), events. It opens `/live` and `/live/schedule`. |

**Where the channel plays:**

| Screen | Id | What it shows |
|---|---|---|
| The Tall Screen (Crossroads) | `xr.tallscreen` | The channel's main feed |
| The arena and stadium jumbotron | `fh.jumbotron` | Event broadcasts, then Creator Cards on big plays (§4c) |
| The diner TVs | `mk.diner.tv` | The weekly show on a loop, captioned, muted |
| Your apartment TV | `sts.home.tv` | On demand: the latest show and your saved schedule |
| The Bandshell | `com.bandshell` | **Watch parties** for the owner's live streams and events, on the park lawn |
| Billboards | `xr.billboards` | Promo slots city-wide: still posters, no video |
| Bus and metro stop panels | `xr.stoppanels` | Promo slots and "next on the channel" |

**The four kinds of programme:**

1. **The weekly show.**
   - Hosted by the voice cast: rendered voices now; a real person's voice only with a signed creator card (SPEC-THE-MIC).
   - Segments, by content: news, new modes, results (real leaderboards), a coach tip (a Teacher-badged card), a creator spotlight
     and a made-game spotlight (approved and published only).
   - A **quiz or poll** at the end that pays **cosmetics or XP inside the daily caps, with no cash value** (decision 27). One answer
     a day, and it never pays Lab Credits, shards or coins.
   - `assumption:` a show episode is a pre-produced video file, not a live render. That needs only a browser video element, so no
     dependency. Where the files live is the owner's storage account, which is a decision for the owner.
2. **The owner's live streams.**
   - The Live page's schedule plays on the city's screens; the Bandshell hosts watch parties; the billboards carry "live tonight".
   - **This needs a live-stream source, and none exists:**
     - a streaming provider and its URL (an outside service, the owner's);
     - a player for HLS on browsers without native support, which is **a new dependency** (stop-and-ask).

     Until then, a screen shows the schedule card and "starts at …", and tapping it opens `/live`.
3. **Opt-in player highlights.**
   - Play of the week and tournament replays, built from `lib/capture` clips.
   - **Opt-in only.** Clips stay on the device today, so a highlight on the channel requires the player to submit one on purpose.
     That is a new upload path, with a stored clip and a review step. It is a new data use, and therefore the owner's.
   - **Age rules:** no clip from an under-18 account is shown publicly, which matches CARD-SAFE-1's "no public card for under-18"
     and the check-in rule that minors have no public presence. A clip is the game canvas, not the player's face; a camera film
     (dunk film) is never eligible.
4. **Live events.** Tournaments, Nexus jam showcases (§4d, §4e) and community nights, broadcast across the city's screens. In the
   first cut this is the event's own game view, relayed through the existing spectator path (the receive-only seat, §4e). It is not
   a video stream.

**How a promo slot is fed.**
- A **curated list** that the owner or admin edits, behind a flag (`city.promos`). It extends `AD_SLOTS` with house entries only:
  `label: 'FEL'`, a headline, an image, and a target that is a real route or a place id.
- First cut: the list is committed config, reviewed in a PR like Nexus's published files.
- Later: an admin screen.
- **Nothing is personalised** and **nothing is tracked** beyond the app's existing anonymous analytics. A promo is picked by
  weight and day, as `pickAd` does now.

**How watching works on a phone.**
- **One light video surface at a time:** the nearest screen in view plays at ≤ 480p as a video texture on its mesh. Every other
  screen shows a still poster frame.
- That is about 1–2 MB of texture memory, inside the city's 200 MB (§5.8). `assumption:`, to measure.
- **It pauses when off-screen**, when out of view, when the app is hidden, and during a mode.
- **Muted by default.** **Nothing auto-plays sound.** Sound comes on with a tap, at the settings volume, and ducks under party
  voice.
- Captions are on whenever it is muted.
- **"Watch full screen"** opens the real page (`/live`).

**Rules:**
- **Every promo opens a real page or a place.** No promo leads off the app.
- **No third-party ads, sponsors, tracking pixels or personalisation.**
- **Nothing is aimed at minors beyond today's rules.**
  - A teen sees the same promos as anyone, and never a store promo outside what the store pages already allow.
  - Chat on live is off for under-18s (the Live page's rule).
- **Prices never appear on a billboard or screen.** The page shows them.

**What is NEW:**
- the Broadcast House and its parts;
- video on in-world screens;
- the curated promo list in the world;
- episode files and their storage;
- a live-stream source;
- the highlight submission path;
- the quiz.

**What is reused:**
- the Live page, the schedule and the programme guide's house slots;
- the voice cast;
- the capture pipeline;
- the daily caps;
- the spectator seat.

---

## 5. How it's built (engineering outline, no code)

### 5.1 One city mode, grown from Venice

- **`CityMode`** `[PLACEHOLDER]` is a `ModeDefinition` on the Adventure host. It is grown from `VeniceHubMode` (the hub already runs
  `AdventureHost`, the movement sim, `inputMap`, `BodyBudget` and the camera). Like `venice_hub` and `sanctuary`, it is registered
  and **not** in `ENABLED_BABYLON_MODES`, because it is a place, not a scoring game.
- **Its page** is `/play/city` `[PLACEHOLDER]`: unlisted and noindex like the other places, behind `city.on`.
- **`/play/venice` keeps working.** Once the city lands, it opens the city at Venice's spawn (`/play/city?at=venice`). No link
  breaks and nothing is deleted.
- **The layout data** generalises `lib/adventure/venice/layout.ts` (`DISTRICTS`, `SPOTS`, `ZONES`, `tiersAround`, `spotAt`) to the
  city. Venice's own block keeps its coordinates and ids (`court.ones`, `plaza.shuttle` …). Its test rules carry over:
  - every cell has one district;
  - every spot stands in its district;
  - every route a spot opens exists;
  - every name is a placeholder or an owner pick.

  `docs/world-locations.json` is the seed for that data. A later lane reads it into typed data and a test holds the two in step.

### 5.2 Streaming, so phones hold up

- **The same rule as Venice and the Coast:** 64 m pieces.
  - **Full detail:** the player's 3 × 3 pieces on a phone, 5 × 5 on desktop.
  - **LOD ring:** one merged mesh per piece.
  - **Far:** one silhouette per district, plus the sky dome.
  - Load ahead, and drop with hysteresis.
- The index is `adventure/host/spatialGrid.ts`. The streamer is the Coast's (`lib/adventure/coast/zoneView.ts`, measured in
  COAST-ISLANDS-PLAN phase F) and VENICE-HUB-PLAN V3's zone tech, proven on a whole city instead of one zone.
- **District seams.** Each district draws from one shared atlas set (≤ 64 MB). Where two districts meet, a **seam street** (a
  bridge, a tunnel, a stair, a park edge) uses only shared materials, so crossing never needs two atlas sets in full detail at
  once. That is the city's main texture-memory rule: texture memory, not draw calls, is the phone's binding limit (VENICE-HUB-PLAN
  §1).
- **Landmarks** are drawn as far silhouettes from everywhere, so the city reads as one place at a glance: the floodlight towers, the
  Tall Screen, the Hangar, the Radio Tower and the Highpine cable.
- **Float precision.** At about 1.3 km a floating origin is not needed (VENICE-HUB-PLAN §3). Measure `useLargeWorldRendering` only
  past about 4 km, which open flight over Hearthland will reach.

### 5.3 Interiors: separate light scenes behind doors

- **An interior is its own small scene.** You enter through a door with a short fade:
  - the city scene **stops rendering but stays loaded** if the interior's textures fit beside it (≤ 32 MB, `assumption:`);
  - otherwise the city is released and rebuilt on the way out, as when a mode starts.
- **One shared interior kit** (walls, counters, shelves, chairs, screens, lights), re-dressed per place. That keeps every interior
  cheap and lets the art agent make one kit, not forty rooms.
- **Interior budget** (`assumption:`, first cut to measure): ≤ 150 draws, ≤ 100 active meshes, ≤ 32 MB of its own textures,
  ≤ 6 bodies.
- **Doors to real pages** (the counter in Shard & Coin, the Coach House desk) do not need a full interior at first. Phase 3 may
  ship them as a façade and a door card, with the room behind added later.

### 5.4 How a place launches a mode and brings you back

This is the built Venice flow (`lib/adventure/venice/hubReturn.ts`), generalised:
1. **Walk into the spot's ring.** A one-tap card offers its modes or pages.
2. **Launch** with a client navigation (`router.push`) to the page's own route, plus `?from=city&spot=<placeId>` and what the page
   already reads: `?location=` for courts, `?place=` for place looks, and a later `?circuit=` for racing (additive, routed). **No
   mode file changes to be launched.**
3. **A return mark** goes in `sessionStorage` (`fel.city.return`: `{ spot, route, at }`, a TTL like Venice's 3 h, every access in
   try/catch). It records the spot, never a position, as ADVENTURE-PLAN requires.
4. **After a game**, `exitHrefFor` in `components/games/end-screen/end-screen.tsx` gains one additive `city` branch beside `venice`
   and `coast`, back to `/play/city?spot=<id>`. You come back beside the place you left, facing it.
5. **After a real page** (store, wallet, booking, kitchens): those pages have no end screen. Two things bring you back:
   - a small **"Back to the city"** chip in the app shell when the return mark is fresh (additive, routed to the shell's owner);
   - the browser's back.
6. **Skip the splash's place pick** when `?from=city` brings one: the boot splash change VENICE-HUB-PLAN §4 already routed, owned by
   the screen lanes.
7. **Prefetch on approach.** Entering a place's district warms its mode's place files at low priority (VENICE-HUB-PLAN §4).

### 5.5 Menus and fast travel stay

- **Every route keeps its address.** The Play shelf, the doors (`lib/nav/doors.ts`), Train, Profile and party Start together are
  unchanged. The city is one more door, never a step in front of a game.
- **The quick menu** gets a **"Go to"** list. It holds every unlocked place by district, and each one either opens the page
  directly or (a toggle) walks you there by fast travel.
- **The map** (the Map Stone, and a full-screen map from the quick menu) shows lit and grey places and the Lantern Line stops, and
  sets waypoints.

### 5.6 Save state

- **No schema change for the city's own state.** Restoration and visits are flags in the Adventure save's `story.flags`, read
  through the save the story already has:
  - `city.r.<placeId>` for restored by play;
  - `city.v.<stopId>` for visited stops.

  The save is capped at 48 KB (`ADVENTURE_SAVE_MAX_BYTES`), and 120 short flags are about 3 KB. Cloud save follows the story's
  switch (`ADVENTURE_CLOUD_SAVE_ENABLED`).
- **The story's own flags are read, never written by the city:** `chapter.ch01.done` (exists), Chapter 2's beat flags and later
  chapters' flags.
- **Things that would need a schema change**, each the owner's call:
  - the card collection (binder);
  - card evolution history;
  - made-game publications (Nexus phase 8);
  - a like count.

### 5.7 Multiplayer presence (later)

- **Party only, no strangers**: the owner's Venice answer (2026-11-17), kept for the city.
- One netd room per party carries position, facing and animation state at 10 Hz, as an additive message (VENICE-HUB-PLAN §4,
  "Party"). The owner redeploys netd; agents never do.
- The teen rules hold:
  - friends-only parties;
  - no voice and no free text (preset quick-chat and emotes);
  - a teen's look never uploads (`TEEN_DEVICE_LOOK_EVERYWHERE`), so friends see the default look.

### 5.8 Phone budgets

| Scene | Draws | Active meshes | Texture MB | Bodies | Source |
|---|---|---|---|---|---|
| City, worst frame on a phone | ≤ 450 | ≤ 300 | ≤ 200 | ≤ 12 | the Adventure plan's 75 % of the phone ceiling (VENICE-HUB-PLAN §3) |
| … of which, bodies (player, partner, ≤ 4 party, ≤ 6 NPCs) | 130 | 80 | 90 | 12 | same |
| … of which, the 9 full pieces | 225 | 144 | ≤ 64 (one district atlas set) | — | same |
| An interior | ≤ 150 | ≤ 100 | ≤ 32 | ≤ 6 | `assumption:`, first cut |
| Load | playable ≤ 8 s, full ≤ 20 s on a mid-range phone | | | | owner 2026-10-20 |

- **Phone budget rows.** A `city` row and a `city_interior` row are **added** to `lib/babylon/config/mobileBudget.json` when
  measured. No existing row is touched; that file's rows are changed only by their lanes.
- **The guard.** A static guard in the shape of `scripts/hoops-phone-budget-tests.ts` holds each district's full-detail cost from
  the layout, with its own known-over control.
- **NPC crowds** are the baked crowd (thin instances, not counted as bodies, per lane skinned-count's rule) plus at most 6 animated
  NPCs near the player. The court watchers' phone rule applies (4 watchers in 2 bodies).

### 5.9 What is reused (nothing rebuilt that exists)

| Need | Reuses |
|---|---|
| The host, movement, camera, input, body fidelity | `lib/babylon/adventure/host/*` (`AdventureHost`, `inputMap`, `BodyBudget`), `adventure/movement/*`, `VeniceHubMode` |
| Districts, spots, zones | `lib/adventure/venice/layout.ts`, `door.ts`, `coastDoor.ts`, `storyDoor.ts` |
| Walk-up and return | `hubReturn.ts`, `hubUi.ts`, `end-screen.tsx` `exitHrefFor` |
| Streaming | `spatialGrid.ts`, the Coast streamer (`lib/adventure/coast/zoneView.ts`), VENICE-HUB-PLAN V3 |
| Court life and watchers | `lib/adventure/venice/courtLife.ts`, `hubLife.ts`, `visual/crowd/courtWatchers.ts`, `crowdBake.ts` |
| The story, its flags, the save | `lib/babylon/adventure/story/*` (`flags.ts`, `gates.ts`, `names.ts`), `adventure/save/*` (device and cloud) |
| The grey grade for drained places | `world/grade.ts` (`story.gradeV2`), and Chapter 2's planned grey grade (STORY-PROPOSALS §3.1) |
| The Sanctuary, the Coast, the Physics Arena | their own pages, unchanged; the city only adds doors |
| Venues, looks, court locations, circuits | `nexus/courtLocations.ts`, `placeLooks.ts`, `boardVenues.ts`, `racing/*Circuits.ts`, `freeRunTracks.ts`, `combat/arenas.ts` |
| The MC voices for NPCs | `lib/babylon/audio/mic/*` (the cast, `MicDirector`, `VoiceKit`) |
| Weather and time of day | SPEC-WEATHER's shared channel, `premium/WeatherFx.ts`, `core/WeatherKit.ts` |
| Touch | the floating stick (`lib/babylon/ui/floatStick.ts`) |
| Party | `components/party/social/party-dock.tsx`, `lib/party/social/client.ts` `startTogether` |
| The env lanes running now | **env-world1** (Story World 1's look), **env-venice** (`artVenice.ts`: sea, sun, ground, palms, props, locals), **env-sanctuary** (`lib/sanctuary/art/*`). Their kits, CC0 KTX2 ground sets and `art.*` knobs become the city's materials |
| The env lanes queued | **env-bake** (baked lighting: the city's lightmaps and interior bakes), **env-restore** (the drained → restored look: grey grade, colour return, lamps relit; it *is* §6 phase 7's look), **env-scale** (LOD and impostors at city scale: the far ring and the landmarks), **env-weather** (rain, wind, fog and time of day: the city's day parts and storms) |

`assumption:` the four queued env lanes' scopes are read from their names, as the brief gave them. Their briefs were not in the
repo at `ff02ad0f`.

---

## 6. The build plan: 12 phases, each landable on its own

**Sizes** are lane-weeks of one agent lane, as VENICE-HUB-PLAN uses: S ≤ 1, M 1–2, L 2–3, XL 3–5. Each phase:
- ships behind its own knob (`city.*`, OFF until measured);
- leaves every existing route and mode exactly as it is;
- passes the standing gate (`tsc`, ci-suite, vitest) and the phone budget probe;
- has the owner walk it on a real phone.

A place's phase is its `phase` in the JSON; `0` means it is already walkable in `/play/venice`.

| # | Phase | Delivers | Places | Knob | Size | Marks |
|---|---|---|---|---|---|---|
| 1 | **The city shell** | `CityMode` and `/play/city`; the city layout data from the JSON; every district greyboxed from world pieces; streaming per piece across the whole city (VENICE-HUB-PLAN V3, proven on the city); Venice joined with its coordinates and built spots; Crossroads Court, the Map Stone, Lantern Line Central and the stops; Your Place; the quick menu's "Go to"; `fel.city.return` and the end screen's `city` branch | 5 + Venice's 7 built | `city.on` | **XL** | OWNER: the walk on a phone; names stay placeholders |
| 2 | **Doors for the most-played** | Hoops everywhere (the Commons Courts, Blossom Park, the Lantern Gym), the Gate Ring, the Garden Gate, the Physics Arena's door (door only: the arena is frozen) | 6 | `city.doors.hoops`, `city.doors.story` | **M** | `assumption:` hoops is most played (the owner's flagship); no analytics were read |
| 3 | **The real services** | Hearth Market (4 restaurants, the Bazaar, Shard & Coin, the Ledger House, the Boost Counter, the Pressroom), Dawnline Campus (gym, field, Recovery Room, library, Coach House and office, camp, drill court), the Callboard, the Inkstand, the "Back to the city" chip; façades and door cards first, rooms after | 20 | `city.services` | **L** | No page changes; prices and terms untouched |
| 4 | **Arts, party, cards and Nexus** | Soundcheck Row (Groove Academy, The Cypher, The Read, The Scene Vault, Deep Crates, the Maker Loft, The Chair, the Night Rooftop), Venice's stage, screen and arcade; the Commons' lawn, bandshell and clubhouse; **Evolution Hall** and its wings; **the Nexus campus** shell (classroom, help desk, benches locked to the Studio audience); the shared interior kit; **the Broadcast House, the show board, billboards and stop panels with the curated promo list** (`city.promos`, §4f) | 35 | `city.arts`, `city.cards`, `city.nexus` | **XL** | OWNER: Evolution Hall's and the Nexus's names. The Nexus rooms that need publishing stay "opening soon" until finish phase 8 |
| 5 | **Sports grounds and the fighting quarter** | Venice's V4 spots (skate, surf, nets, bowl, pitch, paddle, bike path, ring, weights, sandlot), Floodlight Hill (Triumph Arena, the stadium, the ballpark, the clay courts, the Hall of Banners), Cedar Steps (dojo, ring hall, cage, yard, Canopy Court), the Pitch-and-Putt | 21 | `city.sports` | **XL** | The art plan's indoor-arena court location is art phase 6's |
| 6 | **Wheels and edges** | Harborline (circuit, garage, freight yard), the Airfield, the Cable Car, every racing route's start grid, `?circuit=` (additive, the racing lane) | 5 + start grids | `city.edges` | **L** | Routed: a racing-lane change for `?circuit=` |
| 7 | **Drained → restored, and Stormside** | The grey grade per place, the restore flags, the story beat table (§2.6), "play relights a place", the lamps and fountain; Stormside's places (First Court, School Yard, Corner Store, Stoop, Block Court, Fence) | 6 + every story place's two states | `city.restore` | **L** | Reuses **env-restore**. Chapter 2's beats need Chapter 2 built: until then, Stormside restores by play only |
| 8 | **Life I: people** | NPCs with schedules, pickup games at every bench, watching others, posters and trophy cases with live data, the legends walls and walk of fame, the voice wall, the Radio Tower, the made-game portals; **the channel on the city's screens** (the set, the green room, the jumbotron, the diner TVs, your TV; §4f) | 10 + the systems | `city.life.npcs` | **L** | No new art: the rivals, the crowd and the watchers |
| 9 | **Life II: time, routines, weather, vehicles** | Day parts and the clock, daily routines, weather (**env-weather**), lighting bakes (**env-bake**), bike and board, the Laundromat, the Photo Booth, the Mailbox | systems | `city.life.time`, `city.vehicles` | **L** | |
| 10 | **Together** | Party presence in the city (netd room, additive), shared pickup runs, watching a friend's real game (the receive-only seat); **made games online with friends and in the world** (§4e Stages B and C: the made-game room message, doors that show who is playing, the Pick-up Lobby, live jam showcases) | 1 + the systems | `city.presence` | **L** | OWNER: the netd redeploy and a two-phone test |
| 11 | **The ship and the continent** | The Hangar restored, The Rebound's take-off and landing corridor, open flight over Hearthland (Phase F streaming, floating origin past 4 km), Duneward | 1 + Duneward | `city.ship`, `world.hearthland` | **XL** | After Chapters 3–6 exist; the ship's art is the art agent's |
| 12 | **Planets** | Tidemere, Lumen, Seedfall and the Everlit Arena, each a re-dressed set of the city's places (drained until restored) plus its story level | 4 landing squares + variants | `world.planets` | **XL** each | After their chapters; **env-scale** for the far worlds |

**The channel step (§4f)** lands in two parts, inside phases 4 and 8, behind `city.promos` and `city.channel`:

| Part | When | Delivers | Size | Needs |
|---|---|---|---|---|
| Promos and the studio | with phase 4 | The Broadcast House shell, the show board, billboards and stop panels fed by the curated house list (extending `AD_SLOTS`, `label: 'FEL'` only), the Tall Screen showing posters and the schedule | **M** | No dependency, no outside service |
| The channel on screens | with phase 8 | One in-world video surface at a time (pause off-screen, muted, captions), the weekly show's episode files, the set and green room, the jumbotron, the diner TVs, your TV, Bandshell watch parties, the quiz | **L** | OWNER: episode storage (an account), the hosts' signed cards for real voices |
| Live streams and highlights | after the owner's calls | The owner's live streams on city screens (a streaming provider + an HLS player: an outside service and a dependency); opt-in highlight submissions (a new upload path and data use, review step, adults only) | **L** | OWNER: provider, dependency, data use, policy text |

**Order and overlap.**
- Phases 2–6 can run two at a time once phase 1 lands, inside the lane limits.
- Phase 7 needs phase 1, and Chapter 2 for its story beats.
- Phases 8–10 need 2–6.
- Phases 11–12 follow the story.
- The Nexus rooms fill in as the finish plan's phases 8, 9 and 10 land (§4d).
- The art plan's phases 7 (Venice) and 8 (story worlds) give the city its look. This plan gives those looks their places.

**Phone-budget work belongs to every phase.** Each phase that adds content re-measures the `city` row and its guard.

### 6.1 Decisions the owner still needs to make

Each has a recommendation. All are reversible except where marked.

1. **The names.**
   - The city: **Lanternside** (recommended), Crossroads City, or Hearthside.
   - The twelve districts and the places, as drafted.

   Recommended: approve on one card; a name search before any name goes outside the app.
2. **The childhood neighbourhood and "Story World 1".** The pick called the childhood neighbourhood Story World 1. In the story's
   data, the childhood courts are **World 2, Stormside Courts** (Chapter 2), and World 1 is **Stonerise** (Chapter 1's rails and
   chasms). Recommended: **Stormside is Chapter 2's neighbourhood, walkable in the city; Stonerise stays a gate world from
   Crossroads Court.** The env-world1 lane's look carries to both.
3. **Story places before they are restored.** Recommended: **the door still opens its game**; drained changes the feel, not
   access. The alternative locks the door and leaves only the menu.
4. **Relighting by play.** Recommended: **yes.** Playing a place's game there a few times relights it (3 games, `assumption:`),
   and the story relights whole districts. Players who never touch the story still see their city come alive. It is the story's own
   rule: playing brings the colour back.
5. **The city's page and door.**
   - Recommended: `/play/city`, unlisted until measured.
   - Then a **City** chip on Play beside Venice, the Sanctuary and the Physics Arena, with `/play/venice` opening the city at
     Venice.
   - The city is never a step in front of a game.
6. **Who walks your city.** Recommended: **your party only**, as Venice. Strangers would need moderation the app does not have.
7. **The first doors.** Recommended: **hoops first** (phase 2), then the real services, then arts, cards and the Nexus. Say if
   another family should come first.
8. **Food and buffs.** Recommended: **no stat buffs from restaurants.** Kitchens is real nutrition with an under-18 rule; buffs
   would touch progression.
9. **Vehicles.** Recommended: **bike and board in the city; the kart only on circuits; the car as a taxi cutaway.** No free
   driving among pedestrians. *Changed by the owner 2026-12-21: cars can be driven (`docs/PLAN-CONSOLE-10PHASE.md` phase 9).*
10. **Evolution Hall's name.** **Evolution Hall** (recommended), The Card House, or The Hall of Faces.
11. **Card trading.** Recommended: **no trades.** If ever: cosmetic, earned-only, never for money, never for minors.
12. **Cards that evolve.** Recommended: **yes**, frame, finish and rarity step up with real progress (PRQ, mastery, records);
    never bought. It changes how a card looks, not what it earns.
13. **Earned card collecting (the binder).** Recommended: **yes**, by beating a card's challenge or meeting its creator in the
    world. **It needs a table, a schema change: stop-and-ask.**
14. **The Nexus's name.** **The Nexus** (recommended, the engine's own name), The Build Yard, or Makers' Row.
15. **Who may build in the Nexus.** Recommended, staged:
    1. founder and admin (today);
    2. approved teachers;
    3. an invited beta (NEXUS-ROADMAP phase 9);
    4. everyone 13+, with teens building privately.

    Opening `/studio` wider is the owner's.
16. **Moderation before a made game appears in the world.** Recommended: **approval required, always**, through the review board
    (`app/admin/review`), with report and takedown. No unreviewed made game gets a door in the city.
17. **Help sessions at the Nexus.** Recommended: **a free drop-in queue during office hours, plus paid 1:1 on the owner's coach
    page.** Money only there.
18. **Game jams.** Recommended: **monthly**, a theme on the board, a showcase night at the Jam Stage, practice-only, no prizes with
    value.
19. **The new tables this all implies** (card collection, card evolution history, made-game likes, Nexus publications). **Each is
    a schema change, and irreversible in production: stop-and-ask.** Recommended: no table until its phase, one at a time.
20. **Made games multiplayer: same room or online first.** Recommended: **same room first** (Stage A: the party room and phones as
    pads, shipped code, no server change), **then online** (Stage B), which needs an additive netd message and the owner's netd
    redeploy.
21. **Max players per made game.** Recommended: **up to 6 online** (netd's room size) and **up to 4 in the same room** (the party
    room's pads today); the maker picks within that.
22. **Public matchmaking or friends-only.** Recommended: **friends-only first** (invites, party and squad codes, walking up to a
    friend's game). Public lobbies only after moderation, report and takedown have run on approved games, and never open chat for
    teens.
23. **Infra for made games online (deploy decision, the owner's).** The netd redeploy (already deferred) and netd's Cloud Run sizing
    once made games open past the beta. Recommended: fold the made-game message into the next party redeploy. No `firebase.json`
    change is needed. Same-room play needs the Controller Link KV store set in production, if it is not already.
24. **The channel's name** `[PLACEHOLDER]`: **Lantern Live** (recommended), Court Report, or The Glint. The studio is the Broadcast
    House `[PLACEHOLDER]`. Neither echoes the benchmark show.
25. **Show length and day.** Recommended: **about 8 minutes, weekly, released Friday evening (Pacific)**, ahead of weekend play,
    and kept on demand on your TV and `/live` all week.
26. **Who hosts.** Recommended: **Boardwalk as the lead, with Scoop**, rotating one court MC as a guest (Uncle June, Nova, Moss,
    Velvet), all in rendered voices until their creator cards are signed. The owner appears in person on his live streams.
27. **Quiz rewards.** Recommended: **cosmetics only** (a weekly badge or card frame), no XP. This keeps the show away from the
    progression economy and the daily caps entirely. The alternative is XP inside `DAILY_XP_CAP`, one answer a day; it never pays
    Lab Credits, shards or coins.
28. **The channel's outside pieces** (each the owner's, each stop-and-ask):
    - where episode files live (a storage account);
    - a live-stream provider;
    - an HLS player (a new dependency);
    - opt-in highlight uploads (a new data use, with its privacy text).

    Recommended: **promos and episodes first, with no provider and no dependency**. Live streams and highlights come after those
    calls.

**Defaults taken here** (reversible, flagged):
- `assumption:` Iron Paradise stays parked; Dawnline Fitness opens `/train`.
- `assumption:` the old Nexus story (`/story`) is menu only.
- `assumption:` the Homebrew Shelf cabinet shows only while its flag is on.
- `assumption:` the Recovery Room is deliberately not a clinic.
- `assumption:` "Forge Floor" is renamed the Build Floor.
- `assumption:` the sizes in §2.1 and §5.8 are first cuts to measure.
- `assumption:` the "7 Dec art/env picks" the brief mentions are not recorded in the repo at `ff02ad0f`. The newest env picks found
  are the owner's 2026-12-05 "Worlds first" and "Build now + owner's art agent" (lane/env-sanctuary's block on its branch). This spec
  follows those and names the env lanes as the brief gives them.

---

## 7. The machine-readable list: `docs/world-locations.json`

A JSON array with **one object per place**: the 117 city places of §3, plus 5 landing places for the later worlds (`pl.*`). The
shape:

```json
{ "id": "ven.court.ones", "name": "Court 1 (Ones)", "district": "venice", "kind": "court",
  "opens": ["/play/onevone", "hoops1v1"], "unlock": "core", "interior": false, "phase": 0, "new": false }
```

| Field | Meaning |
|---|---|
| `id` | Stable. Venice's built spots keep `layout.ts`'s ids under the `ven.` prefix |
| `district` | One of `crossroads`, `venice`, `stormside`, `commons`, `soundcheck`, `market`, `dawnline`, `floodlight`, `cedar`, `harbor`, `skyfield`, `highpine`; for later worlds `duneward`, `tidemere`, `lumen`, `seedfall`, `everlit` |
| `kind` | court, gym, arena, stadium, field, diamond, track, ring, skatepark, water, beach, stage, screen, arcade, studio, shop, restaurant, service, office, school, home, plaza, park, board, transit, gate, hangar, cards, nexus, continent, planet |
| `opens` | Existing routes (with the query the page already reads) and `MODE_INFO` keys. Empty means NEW (no route yet). `[slug]`-style segments are the route's pattern |
| `unlock` | `core`, or `story:<flag>` (§2.6; only `chapter.ch01.done` exists today) |
| `interior` | `true` when the place is entered as its own light scene (§5.3) |
| `phase` | The build phase of §6 (`0` = already walkable in `/play/venice`) |
| `new` | `true` when the place needs a system or page that does not exist |
| `waitsOn` | Optional: another plan's phase it needs (`finish-p08` …) |

A later lane turns it into typed data and holds it with tests, as `layout.test.ts` holds Venice's:
- every `opens` route exists;
- every district is known;
- every id is unique.
