# Tournaments and spectators: design (quality pass 21, audit Phase 14)

Lane `lane/quality-wave6`, 2026-12-23. Pass 21 of `docs/PASS-LEDGER.md`: "Live tournaments and spectator arenas". The
shared-hub server (pass 19) and the moderation policy (pass 22) are the owner's decisions and are not built, so everything that
needs new realtime infrastructure or new contact between people stops here at a design.

**This pass adds no way for one person to reach another.** No invite, join, message, list of people, typed word or upload; no
route, table, network call or server change; no age gate added, changed or read. Nothing was seen or played: the pass was built
headless. Read with `docs/DESIGN-CREWS-SOCIAL.md` (pass 20), whose audit of parties, squads and age rules this builds on.

Contents: §1 what exists, §2 what was built, §3 what a live tournament needs, §4 spectators, §5 who may do what, §6 what waits
on passes 19 and 22, §7 findings for the owner, §8 owner decisions.

---

## 1. What exists today (the audit)

Read from the code on 2026-12-23. "Teen" means 13 to 17 **or an unknown age**, as in pass 20.

| Piece | Where | What it is | Who may | People meet? |
|---|---|---|---|---|
| **Last Form Standing** (the only bracket) | `lib/hoops/lastForm.ts`, `lib/hoops/lastFormStore.ts`, `app/play/last-form`, `components/hoops/last-form-bracket.tsx` | Hoops only (1v1 or 3v3), single elimination for 4 or 8 teams, bots fill every empty place and their games are simulated. Offline it lives in `sessionStorage` (this tab); a game carries `?cup=&m=` and writes its result back. `hoops.lastFormOn` ships **1**. | Offline: anyone. | Offline: no. |
| **Last Form with friends** | `lib/party/social/cup.ts`, netd `p_cup` (`bracket1`) | The party host's page keeps the bracket and sends it to the party; a game with members in it is a "Start together" that seats only those members; the end comes back as `p_result`. | Whoever is in the party (up to 6): the party's own rules. Teens knock and the host admits. | Yes, party members only. |
| **Party result** | netd `p_result` (`party2`) | One seated page says which seats won; netd turns seats into members and tells the party. The first report is the result. | Party members who played. | n/a |
| **Watch** | netd `p_watch` (`city1`), `lib/party/social/together.ts`, `lib/net/seats.ts` `isWatcherPeer` | A party member who is not playing gets a receive-only seat (a `w…` peer) in the party's game room, for up to 30 minutes after the countdown. It sends nothing and runs nothing. | Party members only. | Sees the game; the party's chat rules are unchanged. |
| **Ladders** | `app/api/ladder/**`, `components/ladder-view.tsx` | A season board of scores. Not a bracket and not live. Other rows read "Player". | Signed in (pass 20's read). | No. |
| **Arena duels** | `app/api/arena/**`, `lib/arena*.ts` | One against one on a score, settled by the server. Not a bracket. | Human duels: verified adults (server). Teens: a house rival only, entry 0. | Adults only, no text. |
| **Real-money competition** | `lib/competition.ts`, `app/api/competition/**` | Flag-gated off (`REAL_MONEY_COMPETITION`). Not part of this design at all. | n/a | n/a |
| **Tournament Hype** (pass 15) | `lib/hype/**` | A fixed calendar of four big games (Commons Cup, Blossom Showcase, Ring Hall Open, Floodlight Opener), each a Saturday every 2 to 4 weeks. Words, a poster line and flags only: before this pass there was no tournament to enter, "the big game" was the venue's own game played that day. | Everyone, on the device. | No. |
| **Reputation and city rivals** (pass 14) | `lib/reputation/**` | Eight named city rivals, each with a game, a route and a home place. | Everyone, on the device. | No: roster characters. |
| **Replays and ghosts** | `lib/capture/**`; `lib/babylon/racing/ghost`, `kartRules.ts`, `sprintRules.ts`, `FreeRunSplits.ts` | (a) The capture HUD records the canvas on the device: a clip the player starts, or the last 30 seconds. A video file, not a replay of a run. (b) Racing modes keep the player's own best run as a ghost to race against. | Everyone, on the device. | No. |

**What a "spectator" can see today:** a party member can Watch the party's live game (receive-only seat). Nobody outside the
party can see anything. There is no stored replay of a finished game in any court, ring or pitch mode, and no ghost outside
the three racing modes. The capture HUD's clips never leave the device unless the player shares the file themselves.

**Where a second bracket would duplicate the first:** Last Form Standing is already a 4 or 8 knockout for hoops. The new model
(§2) is general (three formats, 3 to 16 entrants, byes, withdrawals, a table) and Last Form was **not changed or moved onto it**:
it ships on and is the owner's tuned feature. Folding the two together is an owner decision (§8.9).

---

## 2. What this pass built (both switches ship 0)

Group **"Tournaments · quality pass 21"** in the feel panel (`docs/FEEL-PANEL.md`, "quality pass 21").

| Switch | Ships | What it does |
|---|---|---|
| `tourney.solo` | 0 | The Tournaments card on `/train`, the draw, and the end card counting an accepted run as the next bracket game. |
| `tourney.reputation` | 0 | A tournament won counts once at its venue through Reputation's existing World Event entry. Needs `tourney.solo`; nothing with `rep.reputation` off. |

### 2a. The model (`lib/tournaments/model.ts`, pure)

Formats are data (`TOURNAMENT_FORMATS`):

| Format | Entrants | Rule |
|---|---|---|
| `single4`, `single8`, `single16` | 3 to 4, 5 to 8, 9 to 16 | Single elimination. Seed 1 meets the last seed; seeds 1 and 2 can only meet in the final. With places to spare the **top seeds** sit out round one (a bye), one bye each, nobody else. |
| `roundRobin` | 3 to 6 | Everyone meets everyone once (the circle method). With an odd number each entrant sits out exactly one round. |
| `ladderDay` | 3 to 8 | Neighbours on the ladder meet each round (the lower rung challenges); a challenger who wins takes the higher rung. One round per entrant, pairs alternating, so the bottom rung can reach the top by winning every game. |

- **Results**: `report` refuses (returns the same object) an unknown or decided game, a game not ready, a winner who is not in
  it, and a score that says the named winner lost. A level score with a named winner is allowed.
- **Withdrawals**: games not played go to the other side; played results stand. An entrant who leaves while waiting forfeits
  when the opponent arrives. The last entrant standing has won.
- **The table** (`standings`): every entrant gets a different rank. Round robin: wins, then the games between those level on
  wins, then points for minus against, then points for, then the better seed; whoever left is below everyone who stayed.
  A bye is not a game played; a forfeit is a win with no points.
- **Simulated games** (two city opponents): the better seed is favoured, never certain (0.07 a seed, between 0.25 and 0.75).
  The roll comes from the tournament's id and the game's id, so the order games are settled in changes nothing. A simulated
  game has **no score**: none is made up.
- **`problems`**: an integrity check the tests run after every step (a stranded game, a winner from outside, a winner who did
  not move on, a side that did not come from its feeder).

### 2b. The solo tournament (`lib/tournaments/solo.ts`, `index.ts`, `progress.ts`, `cast.ts`)

One player on one device against city roster characters.

- **The field** is the mode's own cast (`MODE_CAST`), with the venue's city rival (`RIVAL_CAST`, read through `cast.ts`) as the
  top seed. The player is the last seed. A test holds every name to its mode's cast.
- **Each of the player's games is the real mode on its real route.** The result is read where pass 14's Reputation feed reads
  it: the end card in `components/games/game-shell.tsx` (`components/tournaments/run-feed.tsx`, mounted beside
  `ReputationRunFeed`). A run counts when a tournament is open in **that mode**, the server accepted and paid it, it has a
  session id, it was not against a real player, and it has not been counted. **Scoring is not touched.**
- **A stand-in, said on the card:** the name in the draw does not change who the mode puts on the court. No mode can be told
  who to field today; doing that is a change to each mode (§8.8).
- **Kept on the device** under one key, `fel.tournaments.v1`: which tournament (a key from a closed list), the day entered, the
  player's results in order (won or lost and two numbers), whether they left, up to 12 finished ones and up to 40 run marks.
  The bracket is rebuilt from those every time, so there is no stored bracket to edit into a win. Anything corrupt is a fresh
  start; over 6,000 characters is never read or written; nothing is read on the server. An entered tournament lapses after 7
  days.
- **The hype calendar:** on an event's day, at its venue, the tournament **is** that event (read-only use of `lib/hype`):
  the Commons Cup is an eight-name knockout, the Blossom Showcase a table of five, the Ring Hall Open seven names in eight
  places (the top seed has a bye), the Floodlight Opener a ladder day of six. With `rep.hype` or `rep.reputation` off there is
  never an event, and the card offers venue brackets (four names, knockout), four at a time, turning with the day.
- **Rewards:** none of its own. The run itself is already counted by Reputation and Hype as before. With `tourney.reputation`
  on, a title is one World Event at the venue (`recordWorldEvent`, the ledger's own caps, once per tournament). No currency,
  no entry fee, no prize, no stake.

### 2c. The screens (`components/tournaments/`)

`tournament-card.tsx` (on `/train`, under the Reputation card where the hype rows are), `bracket.tsx` (the draw and the table)
and `run-feed.tsx` (the end card note). One link on the card: the real route of the next game. The note links to that route and
back to the card. No text box, no form.

### 2d. "Watch the final again": not built

There is nothing to play back. No court, ring or pitch mode records a run in a form that can be replayed, and the racing ghosts
are the player's own best run, not a game. What it would need:

1. **A recorded run**: per mode, the inputs or the sampled poses of everyone in the scene, with the seed, at a fixed step. The
   modes are not all deterministic from inputs, so sampled poses (as the kart ghost does) are the safer base. Roughly 20 samples
   a second for 2 to 6 bodies and a ball.
2. **A playback mode** in each mode: no input, no scoring, no session saved, camera free or directed.
3. **Somewhere to keep it**: the last final on the device (IndexedDB; a few hundred kilobytes), nothing on a server.
4. A simulated final (two city opponents) has no game behind it at all: it would have to be played by two AIs first.

The cheaper thing that exists is the capture HUD's "last 30 seconds" clip, which the player already has on the end screen.

---

## 3. A live tournament between people (design, not built)

### 3a. What netd already carries

| Frame | What it does | Enough for a live tournament? |
|---|---|---|
| `p_start` with `humans` | Seats named members in a match room | Yes, for one game at a time inside one party. |
| `p_result` | A seated page names the winning seats and a score; the first report is the result | **No.** Any seated page can say it won (§7.1). |
| `p_cup` | The host's bracket object, relayed as it is, to the party | **No.** The host's page is the authority, and the object is not checked (§7.2). |
| `p_watch` | A receive-only seat for a party member | Yes, for the party. Not for anyone outside it. |
| Party room | Up to 6, in memory, gone when it empties | **No** for more than 6, or for a tournament that outlives a party. |

So today's pieces give a **friends' bracket inside one party of up to 6, run on trust**. That is Last Form with friends, and it
is the right size for that.

### 3b. What an authoritative result needs

A tournament whose result means anything to someone outside the room needs a server that owns it. That is pass 19.

1. **The server owns the bracket.** It builds it (this pass's model is pure and has no browser in it: it can run on the server
   as it is), holds it, and is the only writer. Clients read it.
2. **A result is agreed or simulated, never claimed.** In order of cost: (a) both sides report and the reports must match, a
   mismatch going to a replay of the game, not to a person; (b) the server replays the inputs; (c) the server runs the match.
   (a) is the least that is honest; (c) is what "authoritative" means.
3. **Identity.** A place in a bracket belongs to an account, not a party seat or a guest. Guests can play a friends' bracket and
   nothing more.
4. **Reconnects and no-shows.** A clock per game; a player who is not back in time forfeits (the model's `withdraw`). The
   bracket never waits on one person.
5. **Persistence.** A tournament row and a result row per game (a schema change: an owner decision). Until then a tournament
   cannot outlive the server process.

### 3c. Anti-cheat basics

- **Nothing rides on it** (§8.3): no currency, no stake, no entry fee, no paid prize. This removes most of the reason to cheat
  and is the standing rule for teens.
- The existing plausibility screens (`lib/arena-score-integrity.ts`, `lib/sessions/modeScoreRules`) apply to every reported
  game, as they do to an Arena score.
- One account, one place; one device session at a time per place.
- The feel panel already closes on online and party sessions (`lib/feel-panel/sessionGate.ts`): tuned numbers cannot be moved
  in a tournament game.
- Rate limits on every frame, as the party has.
- A result that fails a check is **void and replayed**, not awarded.
- No public rating comes out of a tournament until results are server-run (3b.2c).

---

## 4. Spectator arenas (design, not built)

| Step | What it is | Needs |
|---|---|---|
| 0, today | A party member watches the party's game (`p_watch`) | Nothing. |
| 1 | The draw as a screen everyone in the party sees, with "Watch" on the game in play | A screen only (the frames exist). Party only. |
| 2 | A finished final played back on the device | §2d. |
| 3 | A watch room for a live final: receive-only seats for people outside the playing party | Pass 19 (a room bigger than 6, with a fan-out) and pass 22 (who may watch whom). |
| 4 | A spectator arena in the shared hub: bodies in the stands | Pass 19's shared hub, and every rule in §5. |

**Spectator limits (proposed, strict where the docs are silent):**

- A spectator **sends nothing**. A watcher seat is receive-only by construction today (`isWatcherPeer`); keep that.
- Reactions: a closed list of preset emotes, rate-limited, shown as a count for the crowd ("12 cheering"), never as a name.
- No typed chat in any watch room, for any age. Adults keep typed chat inside their own party, as today.
- Players are shown by first name only for verified adults who chose it (the rule the challenge links use), and as
  "Player" plus a preset tag for everyone else. A teen's look is never relayed (today's `p_city` rule).
- No count of who is watching by name, no list of watchers, no way to open a profile from the stands.
- Nothing is recorded by the server. A spectator's own capture HUD is off in a watch room that holds a minor's game.
- Room size: the party's 6 until pass 19 sets a number; a cap either way, and a per-room rate limit.

---

## 5. Who may do what

Taken from the gates that exist and `docs/OWNER-DECISIONS.md`. Where the docs are silent the stricter option is proposed and
marked **owner decision**. **Nothing in this table was changed by this pass.**

| Action | Under 13 | 13 to 17, or unknown age | Verified adult | Source |
|---|---|---|---|---|
| Solo tournament against city characters (this pass) | n/a (no account) | Yes | Yes | No person is involved; device only. A signed-out player can see the card but a run only counts once the server accepts it. |
| Last Form Standing offline | n/a | Yes | Yes | ships on |
| Last Form with friends (party of up to 6) | No | Yes: invited friends only, knock to join, preset quick-chat and emotes only | Yes, with voice and text in the party | owner 2026-10-09, enforced by netd |
| Watch your own party's game | No | Yes | Yes | `p_watch`, party members only |
| A live tournament with people outside your party | No | **owner decision** (§8.1): proposed **no** until pass 22's policy exists; after it, only tournaments made of invited friends' parties, never a public draw | **owner decision** (§8.1): proposed adults only at first, signed in, no guests | silent |
| A mixed-age live tournament | No | **owner decision** (§8.2): proposed **never**. A draw that holds one minor or unknown age is a minors' draw for every rule | | silent; follows `groupHasMinor` |
| Watch a game outside your party | No | **owner decision** (§8.4): proposed **no** | **owner decision**: proposed yes for adults' games only | silent |
| Be watched by people outside your party | No | **owner decision** (§8.4): proposed **never** | Proposed opt-in per tournament | silent |
| Free text anywhere in a tournament or a watch room | No | **No** (the standing rule: no free text for teens, enforced server-side) | Proposed no in tournament and watch rooms; yes inside your own party as today | owner 2026-10-09 |
| A typed team or tournament name | No | No | **owner decision** (§8.5): proposed preset words only, as a squad name is | `lib/groups/rules.ts` |
| Crews in a tournament | | | | pass 20 §8.5: proposed adults-only crews until pass 22 |
| Entry fee, stake, paid prize | No | No | **owner decision** (§8.3): proposed none | `stakingPause`, Arena teen rule |

**The rule for everything later, as in pass 20: no free text between a minor and anyone, and no way for a stranger to start
contact with a minor.** A tournament is a way for strangers to meet. So a public draw is an adults' feature or not a feature.

---

## 6. What waits on passes 19 and 22

**Pass 19 (the shared-hub server): everything in §3b and §4 steps 3 and 4.** The server-owned bracket, agreed or server-run
results, rooms bigger than six, a tournament that outlives a party, watch rooms, the arena in the hub. The model in
`lib/tournaments/model.ts` is ready to run there unchanged.

**Pass 22 (the moderation policy): everything in §5 marked owner decision.** Who may meet whom in a draw, who may watch whom,
what a name may be, what a reaction may be, what a report does and who reads it (pass 20 §7.10: party reports have no reader
today), and what happens to an account that forges results.

**A schema decision (the owner's):** a tournament row and a result row (3b.5); reputation on the account if a title is to be
seen on another device (pass 14's open item).

Until both passes land, the most that can be added without new risk is §4 step 1: the party's own draw as a screen with
"Watch" on the game in play. It uses only frames that exist, inside a party that already has its age rules. It was not built in
this pass because it would change the party client (`lib/party/social/client.ts`), which was out of scope.

---

## 7. Findings for the owner (not fixed here)

Read on 2026-12-23. None was changed: each is netd or a tuned feature this pass may not touch. Followed in the code; none was
tried against a running server.

1. **A party game's result is whatever the first seated page says.** `server/netd/src/party.ts` lines 433 to 447: `p_result`
   takes the winning seats and a score from any page that was seated, marks the start `resulted`, and tells the party. There is
   no second report and no check. In a friends' game that is a trust call. In a bracket it decides who goes through
   (`lib/party/social/cup.ts` `cupAfterResult`), so a live tournament cannot be built on it (§3b.2).
2. **The bracket frame is the host's own object, relayed as it is** (pass 20 §7.3, seen again here): `p_cup`, lines 449 to 456,
   size-capped only. Team names in it come from party member names (`lib/hoops/lastForm.ts` `makeCup`: the name upper-cased and
   cut to 16), which are typed and not screened (pass 20 §7.4), and a hand-made frame can carry any text. It is drawn on every
   member's screen, teens included.
3. **Last Form with friends is open to teen parties today** (`hoops.lastFormOn` ships 1). That matches the party rule as
   written (invited friends, no free text of their own), with finding 2 as the gap in it.
4. **Watch has no rule of its own.** `p_watch` (`server/netd/src/together.ts` lines 73 to 81) gives any party member a
   receive-only seat. Inside a party of invited friends that is right. It is noted because it is the frame a wider watch room
   would be tempted to reuse, and it must not be opened past the party without §5.
5. Smaller, not safety: the Reputation end card note (`components/reputation/run-feed.tsx`) asks `recordRun` once per mount
   and shows what it answers. If the effect runs twice for one run (a development double mount), the second answer is null and
   the note goes away. Not checked on a running build. The tournament note keeps the first answer for the run.

No test was added to pin any of them: a test that holds a gap in place would fail the day it is fixed.

---

## 8. Owner decisions owed

1. **Live tournaments with people outside your party: who?** Proposed: nobody until pass 22; then verified adults only, signed
   in, no guests; teens only in a draw made of their own invited friends (a party bracket, as today).
2. **Mixed ages in one draw.** Proposed: never.
3. **Anything riding on a result.** Proposed: nothing. No entry fee, stake, currency or paid prize, for any age. A title, a
   banner at the venue and reputation only.
4. **Who may watch whom.** Proposed: a minor's game is never watched from outside their party; adults opt in per tournament.
5. **Names in a draw.** Proposed: preset words only for a team or a tournament; "Player" and a preset tag for anyone who is
   not a verified adult who chose to show a first name.
6. **Reactions in the stands.** Proposed: a closed list, shown as a count, never a name; no typed chat in any watch room.
7. **The result rule for a live game** (§3b.2): both sides agree, the server replays, or the server runs it. Proposed: both
   sides agree for friends' brackets; server-run before any public draw. This is part of pass 19's cost.
8. **Fielding the named opponent.** Should a solo bracket game be able to tell the mode which roster character to field? It is
   a small change in each mode and it is what makes the draw true on the court. Proposed: yes, as its own pass, one mode first.
9. **Last Form Standing and the new model.** Keep both (proposed, for now), or move Last Form onto `lib/tournaments/model.ts`?
   Moving it is a rewrite of a shipped, tuned feature.
10. **The four events' shapes** (an eight-name knockout, a table of five, seven in eight places, a ladder of six) and **every
    field** (which roster characters are in which draw). All drafts.
11. **Where the card lives.** It is on `/train` under the Reputation card. A page of its own (`/tournaments`) is a new route;
    proposed once the card has been seen.
12. **A title on the account** (seen on another device, on a profile): needs the schema decision in §6.
13. **Recorded runs for "watch the final again"** (§2d): which mode first, and is a device-only recording acceptable.
14. **Findings in §7**: which to fix, and in which pass. Proposed: 1 and 2 with pass 19 or 22, before any bracket grows past a
    party.
15. **Turning the switches on**: `tourney.solo` first, alone; the events need `rep.reputation` and `rep.hype`.
    A feel-panel slider does not reach `/train` or a paid run (`lib/feel-panel/sessionGate.ts`), so trying this means a build
    with the constant `TOURNEY_SOLO` set to 1.
