# The Indie Stage: where indie game makers show their game

**Owner, 2026-12-25, verbatim:**

1. "Needs to be the place indie game developers market their game as well."
2. "It'd fall under being a creator- they'd have a controller logo. If they have a creator card then yes they can advertise and pay
   for a subscription and ad time at the designated areas."

**Status: a plan, second round.** Nothing here is built, switched on, priced or agreed. No table, dependency or policy text was made.
"The Indie Stage" is a `[PLACEHOLDER]` name. Lane `lane/indie-stage-plan`, read from the code at `018f77019`. Nothing was run.

**The short version**

- **Who:** a game maker is a kind of **creator**. Their Creator Card carries a controller mark. No card, no advertising.
- **Free:** a checked page, a place on the shelf, a launch week, test players. No one can buy a better spot there.
- **Paid:** a creator plan, and **ad time in a few marked places**. Money buys time in those places and nothing else.
- **The truth:** we have no audience to sell yet, and Nexus makes one kind of game. So we start with about ten invited makers after the
  web launch, count honestly, and sell ad time only when we can show a buyer real numbers.
- **Three things block opening up:** the report and moderation code is not in this tree, the legal text does not exist, and several
  lines in the app and its public pages still promise "no ads" (§4.6).

**What we are working from**

| # | Rule | From |
|---|---|---|
| W1 | Two kinds of game. **Play-here:** made in Nexus, plays inside FEL. **Outside:** any other indie game; a page and a link to where it is sold or played | `assumption:` we cannot safely run other people's code (§5) |
| W2 | **Paid ad time exists**, for creators with a card, in designated places only. Always marked. Never in a match, never for under-18s. The rest of "no ads ever" stands: no ad networks, no outside trackers, nothing aimed at a person | Owner 2026-12-25, amending 2026-10-20 and 2026-12-07 |
| W3 | Under-18s, and anyone whose age we do not know: no ads, no links out, no contact with makers, only games a person approved. Where two age rules differ, the stricter holds (`lib/age/ageRules.ts` `isVerifiedAdultStrict`) | `assumption:` kid-safe is part of the brand (2026-12-17) |

## 1. Why would a developer choose this?

### 1.1 The honest comparison

| Place | What it does better than us | Where makers are left wanting |
|---|---|---|
| **Steam** | The buyers are there. Wishlists, demos, festivals, sales, and a free playtest tool with batches of players [1] | A $100 fee for each game [2]. About 19,000 games came out in 2025, and nearly half have fewer than 10 reviews [3] |
| **itch.io** | Open to anyone, a jam culture, browser games, and the maker sets the store's cut (10% by default) [4] | `assumption:` a small game is easy to post and hard to get noticed |
| **Social video, chat servers** | Reach, and a direct line to fans | `assumption:` it is a daily posting job, and a clip does not let anyone play |

**What we do not have, plainly**

- **Audience size.** FEL has not had its public web launch (`LAUNCH-CHECKLIST.md`), and this lane found no player numbers to quote. We
  must never hint at reach we cannot show.
- **A broad engine.** Nexus makes one type of game, on a flat 2D board (`lib/nexus-studio/modeDef.ts`). A finished game from elsewhere
  cannot be brought in. It gets a page and a link.
- **A store.** We do not sell their game, and should not ask anyone to leave the stores they use.

**Who it suits first** (`assumption:`): makers of short sport, movement, rhythm and arcade games. That is what our players came for.

### 1.2 The four things that would make it truly better

No comments, star ratings, wishlists, direct messages or forums: others do them well, and they bring most of the moderation work.

| # | The thing | Why it is better | Works for |
|---|---|---|---|
| 1 | **Play it from the link.** One tap on a phone, nothing to install | The shortest path from "looks fun" to playing. Browser games elsewhere do this too; ours adds a door in the city and play with friends | Play-here |
| 2 | **Test runs.** Ask for 10 to 30 real players. Get back where they stopped, how many finished, what they felt, and a replay of each round | Small makers rarely get this. A made game is exact: the same seed and the same moves give the same round (`modeInterpreter.ts`), so a replay is a small list of moves, not a video, and shows no person | Play-here in full. Outside games get answers only, no replay |
| 3 | **A trailer and card maker.** Pick moments from your own footage; get a tall video, a wide one and a share card | Saves a day's work, and it is useful **even with no audience here**. This is the best early hook | Both |
| 4 | **A launch week that cannot be bought.** One shared calendar, equal turns, and followers told | A small maker gets the same turn as a big one | Both |

**Fair order.** The shelf turns by date, the same for everyone, as the city's house posters do (`lib/stream/program-guide.ts`
`pickCityPromo`). It is never sorted by plays or by who pays. That also takes away the reason to fake plays.

## 2. The smallest version worth launching

This is phase 2 in §3. Phase 1 is the same player pages, filled by hand. Phone first (390 px wide), one column, 44 px targets.

### 2.1 The player

| Screen | What is on it | State | Built from |
|---|---|---|---|
| **The Stage** (a new page) | This week's launches; "Play here now"; then "More indie games". Each tile has a picture, a title, one line, minutes to try and an age mark. Filters: play here, new, kind | **missing** | Shelf parts in `components/shell/`; the turn-taking in `program-guide.ts` |
| **Ways in** | One tile of our own on Play, and the city's Arcade of Made Games door. Nothing in a match, on a loading screen or on an end card | Door **exists, "opening soon"** (`lib/adventure/city/cityServiceLinks.ts`, `nx.arcade`). Tile **missing** | |
| **A game's page** | A trailer that starts on a tap, up to 6 pictures, the story, who made it, controls, languages, age mark, content notes, one big button, Follow, Report | **missing** | Public pages to copy: `app/c/[code]`, `app/coach/[slug]`. `app/u/[slug]` is a player profile and stays out of search engines |
| **Play** (play-here) | The game, in place. Practice only: no XP, credits or ladder | **exists, switched off** (`STUDIO_SHARE_ENABLED`), and the approved list is empty | `app/play/shared/[token]`, `components/nexus-studio/made-game-page.tsx`, `lib/nexus-studio/madeGames.ts` |
| **Get the game** (outside, adults only) | "You are leaving FEL", the full address, Continue or Stay | **missing** | Age answer: `lib/privacy/verifiedAdult.ts` |
| **Under 18, or age unknown** | The same page with no link out, no maker contact and no handles. Play-here games play as normal | **missing** as a rule for these pages | `lib/binjgb/gate.ts` is the closest pattern: it decides on the server |
| **Report** | Preset reasons, one tap | **Not in this tree.** The adapter is (`lib/nexus-studio/shareReport.ts`), but the route it calls is only on `origin/lane/safety` | |

**A visitor who is signed out** is the person a developer's own post sends us. Today a made game's page asks them to log in first. That
kills "play it from the link", so it is an owner call (§9, call 4).

### 2.2 The developer

| Screen | What is on it | State | Built from |
|---|---|---|---|
| **"Show your game"** (public) | What you get, what we do not have, the rules, how long review takes | **missing** | `app/work-with-us` for the look |
| **Your Creator Card** | The card you may already have, with the controller mark once a person approves you as a maker (§2.4) | Card **exists**; mark and approval **missing** | `components/creator/card-editor.tsx`; the approval pattern in `lib/teach/apply.ts` |
| **Book ad time** | A place, a week, the price, what others saw there last month | **missing** (§4.4) | |
| **Add a game** (four short steps) | 1. Title, one line, kind. 2. Pictures and trailer. 3. Story, controls, age answers, content notes. 4. "I own this" and the link, or your made game | **missing** | A half-finished form is kept on the phone |
| **Pictures and trailer** | Upload straight to storage; hidden until approved | Pictures **exist, waiting on a storage bucket**. Trailer video **missing** here | `lib/soundtrack/storage.ts`, `lib/coach-store/storage.ts` |
| **Trailer and card maker** | Pick up to 5 moments, trim, add a line, save tall or wide. A made game's last 30 seconds can be one | Joining, lines and both shapes **exist**, all on the device. The picker, and recording on a made game's page, **missing** | `lib/capture/exportVideo.ts`, `exportLayout.ts`, `gameRecorder.ts` |
| **Preview, send, status** | The page as an adult and as a teen sees it; then waiting, changes asked (with the reason), live, hidden | Preview **missing**; the status pattern **exists** | `lib/creator/creative-card-review.ts`, `app/admin/review` |
| **Your numbers** | Page views, plays started, rounds finished, link taps, by day. Totals only | **missing**: a made game posts nothing today, on purpose | First-party `AnalyticsEvent`, `lib/analytics.ts` |
| **Making a Nexus game** | The editor, with a phone layout | **exists, switched off** (`NEXUS_STUDIO_ENABLED`), founder and admin only (`lib/nexus-studio/audience.ts`) | `app/studio`, `components/nexus-studio/**` |

### 2.3 The owner

| Screen | What is on it | State |
|---|---|---|
| **Review queue** | The page as players see it, the AI hub's checklist, Approve, Ask for changes, Refuse | Board **exists** for cards and teachers (`app/admin/review`); Stage items **missing** |
| **Take down** | One tap; gone everywhere at once, with a reason to the maker | **exists** for share links (`lib/nexus-studio/share.ts` `takedownShareLink`). An approved made game is a file in the code, so removing it needs a deploy: **missing** |

### 2.4 The maker's Creator Card

`CreatorCard.kind` already exists as plain text, `athlete` or `facilitator` (`prisma/schema.prisma`), so a third value, `developer`, needs
**no schema change**.

| Question | Answer |
|---|---|
| **Who may hold one** | Anyone signed in may have a card today, but only a verified adult may publish it (`lib/creator/card-service.ts` `canPublishCard`). A maker's card needs both: a **published** card and a person's yes. The maker asks; they cannot pick the kind themselves. Teens can still make things in private, with no mark |
| **What it shows** | Maker or studio name, one line, their picture or athlete, the controller mark, "Game maker", their approved games, and what they are making next. **No** email, handles or outside links on the card. PRQ, wins and rarity start hidden: they measure play, and would make a good maker look "common" |
| **The mark** | Drawn here, one colour: a wide, soft pad with two round grips, one stick on the left and **our own bolt where buttons would be**. No cross pad, no four coloured buttons, no letters or shapes, no real pad's outline. It must also differ from the Play tab, which already uses a stock pad icon (`components/shell/tab-bar.tsx`). A trademark look before it goes public is the owner's |
| **Losing it** | Unpublish the card, or lose approval, and the pages, ads and mark go dark together |
| **A trap to fix first** | Certification code sets every card to `facilitator` or back to `athlete` (`lib/camp/server.ts`), so it would **wipe** `developer`. It must leave that kind alone. A person who is both keeps `facilitator`, and gets the mark from their approved maker request |

### 2.5 Four existing rules this meets head-on

1. **Own storage only, no YouTube** (owner 2026-10-20). A trailer is a file we host, 45 seconds at most. At about 4 MB each, the free
   100 GB a month (`PLATFORM-ROADMAP.md` §2.1) is about 25,000 full views, if nothing else uses it.
2. **No other game's or shop's name in our text** (brand 2026-12-17). `assumption:` a maker's own title on their own page or ad is
   content, not our text. Our button says "Get the game". The leaving screen shows the web address, for safety.
3. **City posters show only our own things** (owner 2026-12-07). A made game may still appear free, as one of our posters. An outside
   game may appear only as a paid, marked ad.
4. **Made games post nothing** (`WORLD-LOCATIONS-SPEC.md` §4e; `modeFence.test.ts`). Counts and test runs need a narrow change: the page
   around the game sends totals, or a round a grown-up tester chose to send. The game's own rules stay fenced.

## 3. The phases

Sizes follow the Nexus roadmap (S, M, L, XL). **Every target is an `assumption:`**; phase 1 replaces the guesses.

| Phase | Ships | Needs first | It worked if |
|---|---|---|---|
| **1. The invited pilot** (M) | The Stage and game page for about 10 invited games, at least 3 play-here and 3 outside, and the mark on those makers' cards. Each entry is a reviewed file in the code, like `madeGames.ts`. No form, no new table, nothing sold | The web launch; written permission; a lawyer's yes to links out; `STUDIO_SHARE_ENABLED` on. Weak spot, accepted for ten known makers: a takedown needs a deploy | 30% of play-here visitors start a round, half of those finish; 8% of adults on an outside page tap the link; 7 of 10 makers would send their next game. **Fewer than 4: stop and rethink** |
| **2. Open the door** (L) | All of §2: asking to be a maker, the form, the trailer and card maker, review, one-tap takedown, reports, daily numbers, the free launch calendar (5 equal places a week) | The safety lane landed; the tables in §6; the legal text (§5.3) | 25 approved games in 8 weeks; half of reviews done in 3 days; a bad page hidden within an hour in a drill; the owner spends under an hour a week |
| **3. Test runs** (L) | A maker asks for 10 to 30 testers. Adults who opted in see "Help test a game" on the Stage. After the round: three taps, and "Send my round". No names to the maker, no typed text, no pay | Phase 2; privacy text; the change in §2.5 (4). Outside games get answers only | Half of requests fill in 7 days; 6 of 10 makers changed something because of it |
| **4. Ad time and the creator plan** (L) | §4. First, four weeks of **free, marked** ads for pilot makers, to learn what a week is worth. Then sales. Can run beside phase 3 | Four weeks of phase 2's honest counts; §4.6 reworded; ad and refund terms; the money switches (owner's step) | Half of first-time buyers book again; under 1 in 1,000 viewers report an ad; visits to the free shelf do not fall |
| **5. Followers and jams** (L) | Follow a maker or game, with one checked update line shown inside the app only. One jam a month on the city's Jam Stage: a theme, two weeks, Nexus games, no prize of value | Phase 2; the Nexus creator beta (roadmap phase 9); 2 or 3 game types (§8) | 20% of followers open an update; the first jam gets 15 finished games, half from new makers |

## 4. Ad time and the creator plan

### 4.1 The designated places

**Yes now** means in phase 4. Everything not on this list is a no.

| Place | Where in the code | Recommended |
|---|---|---|
| The Stage: one marked row, under the first free row | new page | **Yes now** |
| Arcade of Made Games: one framed poster on its card | `lib/adventure/city/cityServiceLinks.ts` `nx.arcade` | **Yes now**, once the arcade opens |
| Two city billboards: Soundcheck Row and the market | same file, `BILLBOARD_IDS` | **Yes now**. The square and the Commons keep our own posters |
| Live page, top banner | `components/live-view.tsx`; `program-guide.ts` `banner_live_tab` | **Not yet.** The slot and an "AD" label exist, but the page is about exercise classes today. Yes once it carries a games show |
| Live page, before a video, or on the schedule | `program-guide.ts` `preroll`, `schedule_sponsor` | **No.** It holds people up, and the owner's classes are coaching |
| Show Board, Tall Screen, 12 stop panels | `cityServiceLinks.ts` | **No.** They are the channel's own voice |
| The Play shelf | `app/play/page.tsx`, `components/shell/play-shelf.tsx` | **No.** It is home. Our own tile to the Stage is enough |
| The Boardwalk Arcade, the marketplace, the store | `ven.arcade`, `app/market`, `app/shop` | **No** for now |

**Never, whoever pays:** inside a match (courts, boards, balls, clothes, Free Run's billboards), the start screen, loading, pause,
replay or result screens; story chapters; the Sanctuary; coach, workout, Mirror, screening, health, breath, recovery, food, learning,
teaching, camp, guardian, consent, sign-up, account, wallet or support pages; party, TV, host and controller screens, where a child may
be watching; clips and share cards; email or alerts.

**Who sees an ad:** signed-in verified adults only. The server decides. Everyone else sees one of our own posters in that spot, and is
not told why. That makes the number of views small, and we say so to buyers.

### 4.2 What is free and what is paid

| Always free, for every approved maker | Paid |
|---|---|
| The card and the controller mark | **The creator plan:** more making power (below) |
| The game page, 3 live games, equal turns on the shelf | **Ad time:** a share of one marked place for one week |
| Launch week, test players, daily numbers, the same review queue | |

**Money never buys** rank, a better launch week, faster review, softer rules, better numbers, reviews, badges, or anything about a
player. A test should hold this: the shelf's ordering code must not be able to read plans or bookings.

**The plan: fold it into the switched-off Studio Creator plan.** One plan, not two. It is already a product in the payment code
(`STUDIO_CREATOR`, $29.99 a month in `lib/stripe.ts`), so it needs no schema change. It holds 100 AI builds a month with $10 of build
cost, cartridge publishing and a partner key (`lib/studio-plan.ts`). Add for makers: 10 live games instead of 3, three test requests
at once instead of one, and a year of numbers instead of 90 days. Two things to fix first:

- Its sales line says "unlimited builds", but the plan stops at 100. One of them is wrong.
- It charges to publish cartridges (`app/api/studio/cartridges`). **That rule must not reach the Stage.**

`assumption:` the plan and ad time are separate. A maker with a card can buy ad time without the plan, and the plan includes none.

### 4.3 Prices: options only, the owner decides

| | Option | View |
|---|---|---|
| Start | Four free, marked weeks for pilot makers | **Recommended**: nothing to sell honestly before that |
| Ad time | **A.** One flat price per place per week, `assumption:` $10 to $25 | **Recommended.** Simple, and easy to refund |
| | **B.** A price per 1,000 views | Later. With small numbers it earns pennies |
| | **C.** Highest bidder wins | **No.** Big wallets would own the place |
| Plan | **A.** Keep $29.99 with everything | Simplest |
| | **B.** Lower the price, with fewer AI builds | Worth asking the ten pilot makers |

**Web payments only for now,** through the payment code we have; buyers are verified adults. **App stores:** Apple's rule 3.1.3(g) says ads
bought to show in the same app must go through Apple's own payment [6]. So a store version should have no way to buy ad time until the
owner decides about that. Rule 2.5.18 also wants ads that fit the app's age rating, no aiming by health data, and a way to report an ad
[6]. We do all three anyway. `assumption:` Google has similar rules; not checked.

**Other income, still options:** a share of made-game sales (roadmap phase 10); paid help and classes on the coach pages; a credited jam
sponsor under the brand policy. **Do not do** affiliate links: money would then ride on what we show.

### 4.4 From booking to report

| Step | What happens |
|---|---|
| **1. Choose** | A place and a week, up to 8 weeks ahead. We show that place's real adult views over the last 4 weeks, or "no numbers yet". Each place has 4 equal shares a week. One share per maker per week, so no one can fill the city. Full means a waiting list |
| **2. Make it** | One still picture from the approved game page, the title, one line. No video, sound, flashing, price, countdown or typed link |
| **3. Check** | A person approves it, in the same queue as everything else. The AI hub reads it first. A refusal gives the reason, and nothing has been charged |
| **4. Pay** | Only after the yes. The week is held for 48 hours |
| **5. Show** | The four shares take turns by the hour, shifted daily so all get the good hours, the same for every adult. Unsold time shows our own posters |
| **6. Tap** | Opens the game's page **inside FEL**, with "You came from an ad" at the top. Never straight out of the app. "Report this ad" is on every ad |
| **7. Report** | Days run, views, taps, page visits, plays. A view is a second in sight, one per adult per place per day. Totals only, "fewer than 5" when small, never who. No promises before, no rounding up after |
| **8. Put right** | A day that did not run because of us is refunded in full, without asking. If views came in under half of what step 1 showed, the maker picks another week or their money back. If the ad broke the rules it stops, and what happens to the money is for the terms |

**The label is "Ad"**, above the title and on the picture. The US regulator lists "Ad" among the clear labels, and "Promoted" as unclear
[7]. "Sponsored by" suggests someone paid for our content, so keep that for sponsors.

**What we count:** a view and a tap, added to a daily total. To count one adult once a day we need a short-lived marker, deleted within a
day or two. No profile, no interests, no ad history, no ad that follows anyone, nothing sent outside.

### 4.5 What may not be advertised

- **Only the maker's own approved game.** Not a company, a shop, a job, a cause or another person's game.
- Everything in the draft brand policy (`PLATFORM-ROADMAP.md` Appendix A): gambling, alcohol, tobacco and vaping, weight-loss products,
  adult content, weapons, loans and crypto, politics. Also games above the Stage's young-teen level, or with real-money chance boxes.
- Health promises, fake play pictures or reviews, fake hurry ("last chance"), prizes for tapping, asking for personal details, real
  people or brands or music without proof of permission, and anything that speaks to children or teens.

### 4.6 Lines that promise "no ads" today

**Listed, not edited.** Policy and money wording waits for the owner and a lawyer. All of the first group must land **before** the first
ad, free or paid.

| Where | It says now | What must happen |
|---|---|---|
| `lib/creator/creatorCatalog.ts:308` (shown on `/media-kit`) | "We don't run ads. Brands appear as credited, family-safe sponsorships" | **Change.** It becomes false for the public |
| `lib/adventure/city/cityServiceLinks.ts:443` (city billboards) | "FEL's own poster: our modes, events and makers. No ads, no tracking." | **Change** for the two sold billboards. Still true for the others |
| `lib/creator/creatorCatalog.ts:108` and `:190` | Example audience numbers and rates ("12,345" followers) | **Remove or replace** with real, dated numbers. A buyer must never see them |
| `lib/policies.ts` Privacy §1, §2; Terms | Says nothing about ads | **Add:** ads exist, where, what is counted, that they are not aimed at a person, and adults only |
| New: ad terms and refund words; `/purchase-terms` | None | **Write**, with a lawyer |
| The brand line, `OWNER-DECISIONS.md:2364` | "…kid-safe, every body welcome; no ads, no copied games…" | **The owner's words to change.** One idea: "no ads in your games" |
| `OWNER-DECISIONS.md:16`, `:224`, `:1404`; `PLATFORM-ROADMAP.md` §5.5 and Appendix A (1); `WORLD-LOCATIONS-SPEC.md:91` and §4f | "No ads ever", "in-house promos only", "FEL does not run ads" | Amended by the 2026-12-25 entry. The two plans need a pointer to it |
| Notes in code: `program-guide.ts:43`, `cityUi.ts:127`, `cityServiceLinks.ts:299`, `feel-panel/knobs.ts:3685` | "never an ad", "no ads, no tracking" | Update with the build, with the tests that hold the house list |

**Stays true, and should be held by a test:** `lib/screen/copy.ts:223` ("No sign-in, no ads and no outside trackers.") is about the movement
screen, which never carries an ad: **leave it**. So are the health promises (`lib/health/intake.ts:169`, `components/profile-view.tsx:267`,
`lib/policies.ts:248` and `:254`), "used for ads" for Studio projects (`:226`), "We do not sell personal data" (`:274`), the coach store's "share it for
advertising" line (`:296`), and "boards carry our own names only" (`OWNER-DECISIONS.md:2722`).

## 5. Risk and safety

### 5.1 Who does the work: one owner and an AI hub, so we limit what comes in

| Step | Who | Rule |
|---|---|---|
| Before the queue | The computer | Files re-made, sizes held, text screened, links checked, duplicates refused |
| First read | The AI hub | Fills a checklist: is the story about a game, do the pictures match, age answers, contact details, copied art, health claims. It **advises only** |
| **Approve** | **A person: founder or admin** | Always. Public listing needs approval (owner 2026-10-20). An edit to words, pictures or the link goes back to the queue; the old page stays up |
| Hide at once | The AI hub, or any admin | **A new power** (§9). Hiding can be undone. The AI hub never deletes, bans or approves |
| Volume | The queue | 5 new games a week at first, plus ads. When it is full, the form says so and gives the date. `assumption:` 10 minutes each |

### 5.2 The risks

| Risk | What we do |
|---|---|
| **Bad code** | **No foreign code runs on our site in v1.** No uploads of builds, no web games in a frame, no plug-ins, no download files on our servers. Play-here games are data, read through `sanitizeModeDef`, and can only do what our own rules allow. The switched-off Homebrew Shelf (`app/play/gb-shelf`) shows how much care one sandboxed format takes; it ships with no games |
| **Bad links and files** | One link per game, `https`, to a short list of known game shops we keep. No short links, no direct downloads, no maker-run sites in v1. Tracking tails are cut off. A leaving screen shows the address. Links are re-checked weekly; a changed one hides the button. Pictures are re-made on arrival; a video must pass a type and length check |
| **Reports** | Report on every page, preset reasons, reporter never named. Sexual, hate, threat or dangerous link: hide first, look after. The rest within 3 days. The maker sees the reason and may appeal once (the flow on `origin/lane/safety`) |
| **Copyright claims** | A public address for claims, a named agent registered with the US Copyright Office [5], a fast hide, a reply route for the maker, and repeat offenders out. None exists today (`NEXUS-ROADMAP.md` §3.5) |
| **"I made this" is false** | A maker proves it once: a code we give them, placed on their shop page, removed after we check |
| **Age** | The maker answers plain questions and gives any official rating they hold. A person confirms. v1 lists **nothing above a young-teen level**: no gore, sex, gambling or real-money chance boxes, for anyone. One rule, easy to hold |
| **Children** | No one under 18 can list, advertise, see an ad, be contacted, follow in public, test for a maker or see a link out. Unknown age counts as under 18. Contact details and web addresses inside the story are refused by the text screen |
| **Fake numbers** | No public play counts and no charts, so there is little to win. Counts go to the maker only: one account counts once a day, the maker never counts, and signed-out visits show apart. Small totals show as "fewer than 5" |
| **An ad mistaken for our advice** | The "Ad" label, no coach or health pages, and our own voices never read an ad |
| **Paying maker breaks a rule** | Same rules, same queue, same takedown. A paying maker is never warned first when others are not |
| **Spam** | Verified adult accounts, a card approved once, 3 live games per maker at first, 1 submission a week |
| **Health promises, unkind text** | The claims screen (`lib/share/screen.ts`) reads every story and ad. Today's word list is a stopgap (`lib/nexus-studio/shareScreen.ts` says so); the full one is on the safety lane |

### 5.3 Text the owner and a lawyer must approve (named, not written)

| Text | Where | Needed by |
|---|---|---|
| Permission note for each invited maker | new, one page | phase 1 |
| Terms §2 (who may list, 18+), §4 (what a maker lets us show), §5 (what is not allowed), §6 (taking content down) | `lib/policies.ts` | phase 2; a lawyer's check for phase 1 |
| Links to other sites: we do not run them or sell there | Terms, new clause | phase 1 |
| Developer agreement; copyright claims process, with a registered agent (an owner step); community guidelines | new | phase 2 |
| Ad terms and refunds; the plan's terms; tax on ad sales | new, and `/purchase-terms` | phase 4 |
| Privacy §1, §2, §4: maker details, page counts, reports, AI reading; then test rounds, ads and what is counted, follows; laws on ads and minors | `lib/policies.ts` | phases 2 to 5 |
| Children's privacy check of a public page that does not know a visitor's age | lawyer's read | phase 1 |
| Brand and ad policy | draft in `PLATFORM-ROADMAP.md` Appendix A; its rule 1 must change | phase 4 |

## 6. New tables, dependencies and services

**None created.** Each table is the owner's to approve, one phase at a time.

| Item | What it is | Phase |
|---|---|---|
| No table: the maker's card | `CreatorCard.kind` takes `developer` as it is | 1 |
| Table: maker request | Who asked, a person's answer, when | 2 |
| Table: Stage listing | One row per version of a game's page: words, pictures, link, age mark, state, who approved | 2 |
| Table: Stage daily counts | Totals per game per day; no person in it | 2 |
| Table: test request, and test round | What the maker asked for; a sent round (moves and three taps), removed after a set time | 3 |
| Tables: ad booking, and ad daily counts | Maker, game, place, week, state, who approved, the payment's id, any refund; views and taps per booking per day, no person in it | 4 |
| Tables: follow; jam, and jam entry | An adult account and a game or maker; theme, dates, entries | 5 |
| Change: `StudioPublication` | Its approved SQL allows only `venue` (`kind IN ('venue')`), so a made game cannot be published without a deploy. **It may not be applied yet, so widening it to `mode` first saves a second change** | 2 |
| Already waiting on the owner | The safety lane's `2026-10-25-user-reports.sql`; `2026-10-26-studio-share.sql`, so a maker can share a private test link (an approved game's page does not need it) | 2 |
| Dependencies | None expected. Re-making pictures and checking video should use what is installed; if not, stop and ask. **No ad network or outside ad tool, ever** | 2 |
| Services | The creator media bucket the code already names (`CREATOR_MEDIA_BUCKET`), with a public twin; the AI model the app already uses, paid, so an owner switch | 2 |
| Service: payments | The Stripe account the app already names; live keys are the owner's step | 4 |

## 7. When

| Must finish first | Blocks |
|---|---|
| **The public web launch** (`LAUNCH-CHECKLIST.md`, owner steps) | Phase 1. There is no point showing games to an empty room |
| **The new characters and models everywhere** (owner, this week) | Phase 1's look. The Stage puts our own game beside others, so ours must hold up |
| **The Studio open to the owner in production** | Play-here games in phase 1 |
| **The safety lane landed** (reports, moderation, text screen) | Phase 2, no exceptions |
| **Legal text approved** | Phase 1 in part, phase 2 in full |
| **The Nexus creator beta** (roadmap phase 9) | Outside makers building play-here games; phase 5 |
| **More game types in Nexus** (§8; today: one) | Jams, and the strength of the whole promise |
| **Four weeks of honest counts, the §4.6 lines reworded, payments live** | Phase 4 |

**Can start beside that work:** landing the safety lane (the app needs it anyway, and it takes longest); the trailer and card maker, which is
on the device only; page designs at phone size, with the controller mark; drafts of the §4.6 lines; and the owner's own list of 10 to
15 makers, with a word to a lawyer about §5.3.

**Hold** anything that touches the game shell or the end screen while the model and look lanes are in those files. **Do not** let this jump
ahead of launch: it is a reason to come back after launch, not a reason to launch late.

## 8. Nexus game types

**Today: one, Target Attack.** One type is not enough to make a maker stay or a jam worth joining. Recommended next, in this order, **after the
character work**:

| Order | Type | Why makers and players | What it reuses | Size |
|---|---|---|---|---|
| 1 | **Beat game**: tap or move on the beat of a song | One song is one game, so a maker finishes in an evening. It suits a phone, and links to the Music Room and dance players we have | The timing rules (`core/DanceCore.ts`, pure), the chart format (`dance/chart.ts`), songs from `music/Song.ts` (the maker's own, or ours), the timing check at `/play/calibrate` | M |
| 2 | **Obstacle run**: jump, slide and climb to the finish | `assumption:` closest to what small makers love to build. Our players have Free Run | Tracks are already lists of sections (`nexus/freeRunTracks.ts`), built from pure data (`modes/freeRunCourse.ts`); the rules are in `core/FreeRunCore.ts` | L |
| 3 | **Race track**: draw a line, add corners and ramps | Quick to share: "beat my lap". Ghosts already exist | A new map is a list of gates (`core/RaceCourse.ts`); `racing/kartCircuits.ts`, `racingLine.ts`, `ghost.ts` | L |

- **Held back: quiz night** (`core/QuizCore.ts`), size S to M. It is the cheapest and good at parties, but it is all typed text, so it needs
  the safety lane and the most checking.
- **Every type needs the same five things**, counted in the size: a safe data format, a publish check that a bot can finish it, an editor
  that works by touch, words for the AI builder, and the "practice only, never earns" fence.
- **A limit to know now:** exact replays work for Target Attack, and should for the beat game. Free Run uses the physics engine, which is not
  identical from browser to browser (`lib/net/protocol.ts`), so its test runs need recorded positions instead.
- "What our players like" is a guess. Read the real play counts in `/admin/metrics` before starting type 2.

## 9. Open calls for the owner

| # | The call | Recommended |
|---|---|---|
| 1 | First ad places: the Stage, the Arcade of Made Games and two of the four billboards, and nowhere else? | **Yes** |
| 2 | One creator plan (the switched-off Studio Creator), with ad time sold separately to any maker with a card? | **Yes** |
| 3 | Four free marked weeks first, then one flat price per place per week? You set the number | **Yes** |
| 4 | May a signed-out visitor play an approved made game, practice only, nothing saved? | **Yes** |
| 5 | Next Nexus game types: beat game, then obstacle run, then race track? | **Yes** |

**Taken as recommended unless you say otherwise:** start with ten invited makers; links out for verified adults only, to a short list of
known shops; nothing above a young-teen level; the AI hub may hide a reported page but only a person approves; ad time opens to game
makers first and to other creators later (`assumption:` your words cover any creator with a card).

**Your hands only:** the new brand line (§4.6), the lawyer, prices, payments going live, and the `StudioPublication` change in §6.

## Sources outside the repo (read 2026-12-25)

1. Steam Playtest, free for developers: <https://partner.steamgames.com/doc/features/playtest>
2. Steam's $100 app fee, returned after $1,000 in sales: <https://partner.steamgames.com/doc/gettingstarted/appfee>
3. 19,112 games in 2025, 9,327 with fewer than 10 reviews: <https://www.pcgamer.com/gaming-industry/more-than-19-000-games-launched-on-steam-this-year-but-almost-half-have-fewer-than-10-reviews>
4. itch.io's share, set by the maker: <https://itch.io/docs> and <https://itch.io/updates/introducing-open-revenue-sharing>. Browser play and
   jams there are from general knowledge, not checked for this plan.
5. The US Copyright Office's agent directory: <https://www.copyright.gov/dmca-directory/>
6. Apple's review rules 2.5.18 and 3.1.3(g): <https://developer.apple.com/app-store/review/guidelines/>
7. The US Federal Trade Commission on ad labels: <https://www.ftc.gov/business-guidance/resources/native-advertising-guide-businesses>
