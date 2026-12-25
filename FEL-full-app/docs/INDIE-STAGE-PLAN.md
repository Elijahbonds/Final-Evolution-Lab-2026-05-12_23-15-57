# The Indie Stage: where indie game makers show their game

**Owner, 2026-12-25, verbatim:** "Needs to be the place indie game developers market their game as well."

**Status: a plan.** Nothing here is built, switched on, priced or agreed. No table, dependency or policy text was made.
"The Indie Stage" is a `[PLACEHOLDER]` name. Lane `lane/indie-stage-plan`, read from the code at `018f77019`. Nothing was run.
Read with `NEXUS-ROADMAP.md` (phases 2, 3, 9, 10 and §3) and `WORLD-LOCATIONS-SPEC.md` §4d to §4f.

**The short version**

- **The offer:** a free page that a person has checked, that no one can buy a better spot on, and real players who try the game
  and send back useful notes. Games made in Nexus also play at once, on a phone, with nothing to install.
- **The truth:** we have no audience to offer yet, and Nexus makes one kind of game today. So we open as a useful extra stop, for a
  few invited makers, and grow from there. We do not claim to be "the place" until the numbers say so.
- **Do first:** an invited pilot after the web launch, with about ten games. It needs no new table.
- **Two things block opening it to everyone:** the report and moderation code is not in this tree, and the legal text does not exist.

**Working assumptions** (the coordinator's, flagged; the owner may overrule each)

| # | `assumption:` | Why |
|---|---|---|
| W1 | Two kinds of game. **Play-here:** made in Nexus, plays inside FEL. **Outside:** any other indie game; a page with a trailer, pictures and its story, and a link to where it is sold or played | We cannot safely run other people's code (§5) |
| W2 | "No ads ever" stands. A listing is free and sits in its own place. It is never paid for, never moved up by money, never shown inside a match, and carries no third-party tracking. Players go there; it does not come to them | Owner 2026-10-20 and 2026-12-07 |
| W3 | Under-18s, and anyone whose age we do not know: no links out, no contact with developers, only games a person approved. Where two age rules differ, the stricter one holds (`lib/age/ageRules.ts` `isVerifiedAdultStrict`) | Kid-safe is part of the brand (2026-12-17) |

---

## 1. Why would a developer choose this?

### 1.1 The honest comparison

| Place | What it does better than us | Where makers are left wanting |
|---|---|---|
| **Steam** | The buyers are there. Wishlists, demos, festivals, sales, and a free playtest tool with batches of players [1] | A $100 fee for each game [2]. About 19,000 games came out in 2025, and nearly half have fewer than 10 reviews [3] |
| **itch.io** | Open to anyone, a jam culture, browser games, and the maker sets the store's cut (10% by default) [4] | `assumption:` a small game is easy to post and hard to get noticed |
| **Social video, chat servers** | Reach, and a direct line to fans | `assumption:` it is a daily posting job, and a clip does not let anyone play |

**What we do not have, plainly**

- **Audience size.** FEL has not had its public web launch (`LAUNCH-CHECKLIST.md`), and this lane found no player numbers to quote. We
  must never hint at reach we cannot show. FEL's `/media-kit` still holds example numbers: never show those to a developer.
- **A broad engine.** Nexus has **one** made-game type, Target Attack (`lib/nexus-studio/modeDef.ts` `ARCHETYPES`), drawn as a flat
  2D board, plus venue restyles for 4 modes. A maker with a finished game cannot bring it into Nexus. They get a page and a link,
  not instant play.
- **A store.** We do not sell their game. We should not ask anyone to leave the stores they use.

**Who it suits first** (`assumption:`): makers of short, playable-in-a-minute games, above all sport, movement, rhythm and arcade
games. That is what our players came for. A 40-hour role-playing game has little reason to come.

### 1.2 The four things that would make it truly better

Only these four. Comments, star ratings, wishlists, direct messages and forums are **not** in the plan: others do them well, and they
bring most of the moderation work.

| # | The thing | Why it is better | Works for |
|---|---|---|---|
| 1 | **Play it from the link.** One tap on a phone, nothing to install | The shortest path from "looks fun" to playing. Browser games elsewhere do this too; ours adds a door in the city and play with friends | Play-here |
| 2 | **Test runs.** Ask for 10 to 30 real players. Get back where they stopped, how many finished, what they felt, and a replay of each round | Small makers rarely get this. A made game is exact: the same seed and the same moves give the same round (`modeInterpreter.ts`), so a replay is a small list of moves, not a video, and shows no person | Play-here in full. Outside games get answers only, no replay |
| 3 | **A trailer and card maker.** Pick moments from your own footage; get a tall video, a wide one and a share card | Saves a day's work, and it is useful **even with no audience here**. This is the best early hook | Both |
| 4 | **A launch week that cannot be bought.** One shared calendar, equal turns, and followers told | A small maker gets the same turn as a big one | Both |

**Jams** (phase 5) are how we bring makers in, not a reason to stay. The city already has a dark Jam Stage door.

**Fair order.** The shelf turns by date, the same for everyone, as the city's house posters already do (`lib/stream/program-guide.ts`
`pickCityPromo`). It is never sorted by plays. That is fair, and it takes away the reason to fake plays.

---

## 2. The smallest version worth launching

This is phase 2 in §3. Phase 1 is the same player pages, filled by hand. Phone first (390 px wide), one column, 44 px targets.

### 2.1 The player

| Screen | What is on it | State | Built from |
|---|---|---|---|
| **The Stage** (a new page) | This week's launches; "Play here now"; then "More indie games". Each tile has a picture, a title, one line, minutes to try and an age mark. Filters: play here, new, kind | **missing** | Shelf parts in `components/shell/`; the turn-taking in `program-guide.ts` |
| **Ways in** | One tile on Play, and the city's Arcade of Made Games door. Nothing in a match, on a loading screen or on an end card | Door **exists, "opening soon"** (`lib/adventure/city/cityServiceLinks.ts`, `nx.arcade`). Tile **missing** | |
| **A game's page** | A trailer that starts on a tap, up to 6 pictures, the story, who made it, controls, languages, age mark, content notes, one big button, Follow, Report | **missing** | Public pages to copy: `app/c/[code]`, `app/coach/[slug]`. `app/u/[slug]` is a player profile and stays out of search engines |
| **Play** (play-here) | The game, in place. Practice only: no XP, credits or ladder | **exists, switched off** (`STUDIO_SHARE_ENABLED`), and the approved list is empty | `app/play/shared/[token]`, `components/nexus-studio/made-game-page.tsx`, `lib/nexus-studio/madeGames.ts` |
| **Get the game** (outside, adults only) | "You are leaving FEL", the full address, Continue or Stay | **missing** | Age answer: `lib/privacy/verifiedAdult.ts` |
| **Under 18, or age unknown** | The same page with no link out, no maker contact and no handles. Play-here games play as normal | **missing** as a rule for these pages | `lib/binjgb/gate.ts` is the closest pattern: it decides on the server |
| **Report** | Preset reasons, one tap | **Not in this tree.** The adapter is (`lib/nexus-studio/shareReport.ts`), but the route it calls is only on `origin/lane/safety` | |

**A visitor who is signed out** is the person a developer's own post sends us. Today a made game's page asks them to log in first. That
kills "play it from the link", so it is an owner call (§8, call 2).

### 2.2 The developer

| Screen | What is on it | State | Built from |
|---|---|---|---|
| **"Show your game"** (public) | What you get, what we do not have, the rules, how long review takes | **missing** | `app/work-with-us` for the look |
| **Your maker page** | Studio or maker name, one line, a picture. Verified adults only | Pattern **exists**: apply, then a person approves | `lib/teach/apply.ts`, `app/api/teach/apply` |
| **Add a game** (four short steps) | 1. Title, one line, kind. 2. Pictures and trailer. 3. Story, controls, age answers, content notes. 4. "I own this" and the link, or your made game | **missing** | A half-finished form is kept on the phone |
| **Pictures and trailer** | Upload straight to storage; hidden until approved | Pictures **exist, waiting on a storage bucket**. Trailer video **missing** here | `lib/soundtrack/storage.ts` (private first, copied out on approval; images to 2 MB). `lib/coach-store/storage.ts` signs video |
| **Trailer and card maker** | Pick up to 5 moments, trim, add a line of text, save tall or wide | Parts **exist**: joining clips, burned-in lines, both shapes, all on the device. The picker **missing** | `lib/capture/exportVideo.ts`, `exportLayout.ts`, `shareClip.ts` |
| **Recording a made game** | The last 30 seconds, kept on the device | Recorder **exists** in normal modes; **missing** on the made game's page | `lib/capture/gameRecorder.ts`, `components/capture/game-capture-hud.tsx` |
| **Preview and send** | The page exactly as players see it, once as an adult and once as a teen | **missing** | |
| **Status** | Waiting, changes asked (with the reason), live, hidden | Pattern **exists** | `lib/creator/creative-card-review.ts`, `app/admin/review` |
| **Your numbers** | Page views, plays started, rounds finished, link taps, by day. Totals only | **missing**: a made game posts nothing today, on purpose | First-party `AnalyticsEvent`, `lib/analytics.ts` |
| **Making a Nexus game** | The editor, with a phone layout | **exists, switched off** (`NEXUS_STUDIO_ENABLED`), founder and admin only (`lib/nexus-studio/audience.ts`) | `app/studio`, `components/nexus-studio/**` |

### 2.3 The owner

| Screen | What is on it | State |
|---|---|---|
| **Review queue** | The page as players see it, the AI hub's checklist, Approve, Ask for changes, Refuse | Board **exists** for cards and teachers (`app/admin/review`); Stage items **missing** |
| **Take down** | One tap; gone everywhere at once, with a reason to the maker | **exists** for share links (`lib/nexus-studio/share.ts` `takedownShareLink`). An approved made game is a file in the code, so removing it needs a deploy: **missing** |

### 2.4 Four existing rules this meets head-on

1. **Own storage only, no YouTube** (owner 2026-10-20). So a trailer is a file we host, never an embed. At about 1 Mbps, a 30-second
   trailer is about 3.75 MB; the 100 GB a month of free transfer in `PLATFORM-ROADMAP.md` §2.1 is about 26,000 full views, if nothing
   else uses it. Cap: 45 seconds, one per game. Past that, move to the roadmap's cheaper storage option.
2. **Another game's or a shop's name in our text** (brand 2026-12-17; no shop named, B9). A page about an outside game must show its
   title. `assumption:` a maker's own title and words on their own page are content, not our game text. Our button says "Get the game"
   and names no shop. The leaving screen shows the web address, because safety needs it.
3. **In-house posters may show made games** (owner 2026-12-07). So an approved play-here game may appear on the city's Show Board. An
   **outside game may not**: that would be somebody else's ad. It stays on the Stage.
4. **Made games are "never recorded" and post nothing** (`WORLD-LOCATIONS-SPEC.md` §4e; `modeFence.test.ts` counts zero requests).
   Test runs and play counts need a careful, narrow change to that rule. The game's own rules code stays fenced; only the page
   around it sends anything, and only totals, or a round a grown-up tester chose to send.

---

## 3. The phases

Sizes follow the Nexus roadmap (S, M, L, XL). **Every target is an `assumption:`**: we have no baseline, so phase 1 replaces the guesses.

### Phase 1. The invited pilot (M)

- **Ships:** the Stage page and the game page, for about 10 invited games: at least 3 play-here and at least 3 outside. Each entry is
  a reviewed file in the code, as `madeGames.ts` already works. No form and no new table.
- **Useful alone:** ten makers have a page to share, and we learn whether players press Play.
- **Needs:** the web launch; written permission from each maker; a lawyer's yes to the links out; a bucket for trailers (or start
  with pictures); for play-here games, `STUDIO_SHARE_ENABLED` on and the owner able to use the Studio.
- **Weak spot, accepted for ten known makers:** taking a page down needs a deploy.
- **It worked if:** of those who open a play-here page, 30% start a round and half of those finish it; 8% of adults on an outside page
  tap the link; 7 of 10 makers say they would send their next game. **If fewer than 4 of 10 would, stop and rethink before phase 2.**

### Phase 2. Open the door: version one (L)

- **Ships:** everything in §2: the maker page, the form, the trailer and card maker, review, one-tap takedown, reports, daily numbers.
- **Needs:** the safety lane's report and moderation code landed; the tables in §6; the approved legal text (§5.3); the Nexus creator
  beta (roadmap phase 9) before outside makers can build play-here games. Outside pages do not wait for that.
- **It worked if:** 25 approved games in the first 8 weeks; half of all reviews are done within 3 days; a bad page is hidden within
  an hour of the first serious report in a drill; the owner spends under 1 hour a week on it.

### Phase 3. Test runs (L)

- **Ships:** a maker asks for 10 to 30 testers. Players who opted in see "Help test a game" on the Stage only. After the round come
  three taps (fun, too hard or easy, would play again) and "Send my round". The maker sees finish rate, where people stopped, the
  answers and the replays.
- **Rules:** verified adult testers only; no names go to the maker; no typed text; the player taps to send; nothing is paid.
  `assumption:` a teen can play an approved game, but a teen's round and answers never reach a developer.
- **Needs:** phase 2; privacy text; the narrow rule change in §2.4 (4). Outside games get answers only, through a form after the visit.
- **It worked if:** half of test requests fill within 7 days; 60% of started test rounds are sent; 6 of 10 makers say they changed
  something because of it.

### Phase 4. Launch week and followers (M)

- **Ships:** a launch calendar with 5 equal places a week on the Stage; Follow on a game or a maker; an update line (one short post,
  checked by a person) at the top of the Stage for followers.
- **Needs:** phase 2. A follow list does not exist today, there is no push system (grep), and mail is built but off (`lib/mail`). So
  v1 tells followers **inside the app only**. Email comes later, if they ask for it, and never to teens. A teen's follows stay on
  their device.
- **It worked if:** a launch-week page gets 3 times its usual visits; 20% of followers open an update; booked places run 3 weeks ahead.

### Phase 5. Jams (M)

- **Ships:** one jam a month: a theme, a two-week window, Nexus games only, a showcase on the Jam Stage door that is already in the
  city. No prize of value and no pay (`WORLD-LOCATIONS-SPEC.md` decision 18).
- **Needs:** the Nexus creator beta, and **at least 2 or 3 game types in Nexus**. A jam where everyone must make Target Attack is a
  poor jam. The parts library helps.
- **It worked if:** 15 finished games in the first jam, half of them from new makers; a third of those makers publish again in 60 days.

**Order:** 1 → 2 → 3. Phases 4 and 5 need only phase 2 and can swap. The trailer and card maker can be built any time, since it
needs no server, table or audience.

---

## 4. How the owner earns without breaking "no ads"

All **options**. None is chosen, priced or switched on.

| Option | How it works | Fits "no ads"? | View |
|---|---|---|---|
| **A. Free Stage, paid Nexus** | The page, testers and launch week are free for all. A Nexus plan sells **making** power: more AI builds, more saved projects. A Creator plan already exists in code, off (`lib/studio-plan.ts`; $29.99 a month in `lib/stripe.ts`). It sells "marketplace publishing" and blocks free makers from publishing cartridges (`app/api/studio/cartridges`). **That rule must not reach the Stage** | Yes | **Recommended first** |
| **B. A share of play-here sales** | Later, when a made game can be sold inside FEL. The 15% fee exists (`lib/fees.ts`). Needs Stripe Connect, store terms and roadmap phase 10 | Yes | Later, after a lawyer |
| **C. Teaching** | Paid help sessions, classes and courses on making games, on the coach pages that exist | Yes | Can start when payments do |
| **D. A credited jam sponsor** | The 2026-10-20 decision allows credited, family-safe sponsors, once a brand policy is approved | Only just: it must say "Sponsored by", and never touch order, judging or players' data | Hold |
| **E. A cut when a player buys elsewhere** (affiliate links) | | **No**: money would then ride on who we show | **Do not do** |

**Never for sale:** a listing, a higher place, a launch week, a faster review, better numbers, or a player's details. A paying Nexus
member gets the same turn on the Stage as everyone else. This should be a written rule with a test behind it: the ordering code must
not be able to read who pays.

**Check before app stores:** `assumption:` phone app stores have their own rules about links to buy elsewhere. The web launch comes
first, so this waits, but it needs checking before a store version carries the Stage.

---

## 5. Risk and safety

### 5.1 Who does the work

One owner and an AI hub. So we limit what comes in, rather than promise what we cannot check.

| Step | Who | Rule |
|---|---|---|
| Before the queue | The computer | Files re-made, sizes held, text screened, links checked, duplicates refused |
| First read | The AI hub | Fills a checklist: is the story about a game, do the pictures match, age answers, contact details, copied art, health claims. It **advises only** |
| **Approve** | **A person: founder or admin** | Always. Public listing needs approval (owner 2026-10-20). An edit to words, pictures or the link goes back to the queue; the old page stays up |
| Hide at once | The AI hub, or any admin | **New power, an owner call (§8, call 4).** Hiding can be undone. The AI hub never deletes, bans or approves |
| Volume | The queue | 5 new games a week at first. When it is full, the form says so and gives the date |

`assumption:` a careful review takes 10 minutes, so 5 a week is under an hour.

### 5.2 The risks

| Risk | What we do |
|---|---|
| **Bad code** | **No foreign code runs on our site in v1.** No uploads of builds, no web games in a frame, no plug-ins, no download files on our servers. Play-here games are data, read through `sanitizeModeDef`, and can only do what our own rules allow. The switched-off Homebrew Shelf (`app/play/gb-shelf`) shows how much care one sandboxed format takes; it ships with no games |
| **Bad links** | One link per game, `https`, to a short list of known game shops we keep. No short links, no direct downloads, no maker-run sites in v1. Tracking tails are cut off. A leaving screen shows the address. Links are re-checked weekly; a changed one hides the button |
| **Bad files** | Pictures and trailers only, never opened as a page. Pictures re-made on arrival. A video must pass a type and length check |
| **Reports** | Report on every page, preset reasons, reporter never named. Sexual, hate, threat or dangerous link: hide first, look after. The rest within 3 days. The maker sees the reason and may appeal once (the flow on `origin/lane/safety`) |
| **Copyright claims** | A public address for claims, a named agent registered with the US Copyright Office [5], a fast hide, a reply route for the maker, and repeat offenders out. None exists today (`NEXUS-ROADMAP.md` §3.5) |
| **"I made this" is false** | A maker proves it once: a code we give them, placed on their shop page, removed after we check |
| **Age** | The maker answers plain questions and gives any official rating they hold. A person confirms. v1 lists **nothing above a young-teen level**: no gore, sex, gambling or real-money chance boxes, for anyone. One rule, easy to hold |
| **Children** | No one under 18 can list, be contacted, follow in public, test for a maker or see a link out. Unknown age counts as under 18. Contact details and web addresses inside the story are refused by the text screen |
| **Fake numbers** | No public play counts and no charts, so there is little to win. Counts go to the maker only: one account counts once a day, the maker never counts, and signed-out visits show apart. Small totals show as "fewer than 5" |
| **Spam** | Verified adult accounts, a maker page approved once, 3 live games per maker at first, 1 submission a week |
| **Health promises** | A fitness game may claim to heal or slim. The claims screen we have (`lib/share/screen.ts`) reads the story |
| **Unkind text** | Today's share screen is a stopgap word list (`lib/nexus-studio/shareScreen.ts` says so). The full one is on the safety lane |

### 5.3 Text the owner and a lawyer must approve (named, not written)

| Text | Where | Needed by |
|---|---|---|
| Permission note for each invited maker | new, one page | phase 1 |
| Terms §4 (what a maker lets us show), §5 (what is not allowed), §6 (taking content down) | `lib/policies.ts` | phase 2; have a lawyer check for phase 1 |
| Terms §2: who may list, 18+ | `lib/policies.ts` | phase 2 |
| Links to other sites: we do not run them or sell there | Terms, new clause | phase 1 |
| Developer agreement: ownership, age answers, removal, no payment either way | new | phase 2 |
| Copyright claims process, and the registered agent (an owner step) | new | phase 2 |
| Community guidelines | new (a draft is on the safety lane) | phase 2 |
| Privacy §1, §2, §4: maker details, page counts, reports, AI reading of submissions; then test rounds and follows | `lib/policies.ts` | phases 2, 3, 4 |
| Children's privacy check of a public page that does not know a visitor's age | lawyer's read | phase 1 |
| Brand and sponsor policy | draft in `PLATFORM-ROADMAP.md` Appendix A | only for option D |

---

## 6. New tables, dependencies and services

**None created.** Each table is the owner's to approve, one phase at a time.

| Item | What it is | Phase |
|---|---|---|
| Table: maker page | One row per maker: name, line, picture, approval state | 2 |
| Table: Stage listing | One row per version of a game's page: words, pictures, link, age mark, state, who approved | 2 |
| Table: Stage daily counts | Totals per game per day; no person in it | 2 |
| Table: test request, and test round | What the maker asked for; a sent round (moves and three taps), removed after a set time | 3 |
| Table: follow | An adult account and a game or maker | 4 |
| Table: jam, and jam entry | Theme, dates, entries | 5 |
| Change: `StudioPublication` | Its approved SQL allows only `venue` (`kind IN ('venue')`), so a made game cannot be published without a deploy. **It may not be applied yet, so widening it to `mode` first saves a second change** | 2 |
| Already waiting on the owner | The safety lane's `2026-10-25-user-reports.sql`; `2026-10-26-studio-share.sql`, so a maker can share a private test link (an approved game's page does not need it) | 2 |
| Dependencies | None expected. Re-making pictures and checking video should use what is installed; if not, stop and ask | 2 |
| Service: storage bucket | The creator media bucket the code already names (`CREATOR_MEDIA_BUCKET`), plus its public twin | 1 or 2 |
| Service: mail | The Workspace mailbox that is built and off; "your game is live" notes only | 2 (nice to have) |
| Service: AI reading | The AI model the app already uses; paid, so an owner switch | 2 |

---

## 7. When

| Must finish first | Blocks |
|---|---|
| **The public web launch** (`LAUNCH-CHECKLIST.md`, owner steps) | Phase 1. There is no point showing games to an empty room |
| **The new characters and models everywhere** (owner, this week) | Phase 1's look. The Stage puts our own game beside others, so ours must hold up |
| **The Studio open to the owner in production** | Play-here games in phase 1 |
| **The safety lane landed** (reports, moderation, text screen) | Phase 2, no exceptions |
| **Legal text approved** | Phase 1 in part, phase 2 in full |
| **The Nexus creator beta** (roadmap phase 9) | Outside makers building play-here games; phase 5 |
| **More game types in Nexus** (today: one) | Phase 5, and the strength of the whole promise |

**Can start beside that work, without getting in its way**

1. Land the safety lane. The app needs it anyway, and it is the longest pole.
2. The trailer and card maker: on the device only, no server. It also gives FEL players better clips.
3. The owner lists 10 to 15 makers he would invite, and asks a lawyer about §5.3.
4. Page designs for the Stage and the game page, at phone size.
5. A plan for the second and third Nexus game types.

**Hold** anything that touches the game shell or the end screen while the model and look lanes are in those files. **Do not** let this jump
ahead of launch: it is a reason to come back after launch, not a reason to launch late.

---

## 8. Open calls for the owner

| # | The call | Recommended |
|---|---|---|
| 1 | Start with about ten invited games after the web launch, before opening to everyone? | **Yes** |
| 2 | May a signed-out visitor play an approved made game, practice only, nothing saved? (Today they must log in) | **Yes**, for approved games only |
| 3 | Links out: only for verified adults, and only to a short list of known game shops? | **Yes** |
| 4 | May the AI hub hide a reported page until you look, while only a person can approve? | **Yes** |
| 5 | Nothing above a young-teen level on the Stage, for anyone? | **Yes**, it keeps the kid-safe promise simple |
| 6 | Widen the waiting `StudioPublication` SQL to cover made games before it is applied? | **Yes**, if it has not been applied |

---

## Sources outside the repo (read 2026-12-25)

1. Steam Playtest, free for developers: <https://partner.steamgames.com/doc/features/playtest>
2. Steam's $100 app fee, returned after $1,000 in sales: <https://partner.steamgames.com/doc/gettingstarted/appfee>
3. 19,112 games in 2025, 9,327 with fewer than 10 reviews: <https://www.pcgamer.com/gaming-industry/more-than-19-000-games-launched-on-steam-this-year-but-almost-half-have-fewer-than-10-reviews>
4. itch.io's share, set by the maker: <https://itch.io/docs> and <https://itch.io/updates/introducing-open-revenue-sharing>. Browser play and
   jams there are from general knowledge, not checked for this plan.
5. The US Copyright Office's agent directory: <https://www.copyright.gov/dmca-directory/>
