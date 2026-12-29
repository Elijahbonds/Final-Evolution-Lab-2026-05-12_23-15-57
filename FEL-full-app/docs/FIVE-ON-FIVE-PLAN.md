# 5-on-5 — the plan, and what exists after slice 1 (2026-12-25), the foundations slice (2026-12-26) and the rec-run slice (2026-12-29)

Owner, 2026-12-25: 5-on-5 full-court basketball, online first, ten humans the goal. The game named in the request is a quality bar
only; nothing of it is copied. Decisions are in `docs/OWNER-DECISIONS.md` ("Basketball courts and 5-on-5").

**Nothing in this slice is visible to a player, and nothing is live.** There is no 5-on-5 mode, page or menu entry. The game server
(netd) has not been redeployed; until the owner redeploys it and switches it on, every room and party is six, as today.

## The state of every slice (audit, 2026-12-29)

Checked against the code on 2026-12-29, not copied from the sections below.

| Slice | State | Where |
|---|---|---|
| Full court, throw-ins, rules, roles, ten seats | **Built**, tested | `lib/babylon/hoops/fullcourt/court.ts`, `inbound.ts`, `rules.ts`, `roles.ts`, `lib/net/seats.ts` |
| Server groundwork for ten (off) | **Built**, off (`NETD_FIVE_ON` unset); redeploy is the owner's | `server/netd/src/` |
| Game length, fouls and the line, positions, the place's name, rewards | **Built** as rules, tested | `rules.ts`, `fouls.ts`, `positions.ts`, `rec.ts` |
| The AI's three (40 % open, PRO) | **Built**, feel knob `hoops.fiveThreeProPct` | `threes.ts` |
| Headless ten-AI game | **Built** | `fiveSim.ts`, `scripts/probes/five/five-sim.mts` |
| **A 5-on-5 pass read** (the 2026-12-26 finding) | **Built 2026-12-29**, headless, switch `SIM.FIVE_PASS_ON` ships 0 | `passRead.ts` |
| **Rec-run realism for the AI** (owner 2026-12-26/27) | **First version built 2026-12-29**, headless, switch `SIM.REC_RUN_ON` ships 0 | `recRun.ts` |
| **Box score** by player and team, possession ledger | **Built 2026-12-29** | `boxScore.ts` |
| **Who has next** (one court and a line, winners stay) | **Built 2026-12-29** as a pure rule; whether to use it is the owner's (question 2 below) | `recQueue.ts`, `recSession.ts` |
| A soak of about 2 000 seeded possessions | **Built 2026-12-29** | `recSession.soak.test.ts`, `scripts/probes/five/rec-sim.mts` |
| **A half-court offence for five** (set up, move the ball, then attack) | **First version built 2026-12-29**, headless, switch `SIM.FIVE_OFFENSE_ON` ships 0. Pace and score are in range; passes and the point guard's share are better but not there (see "The half-court offence for five") | `halfCourt5.ts` |
| A playable mode (greybox floor, one human and nine AI) | **Not built.** Needs bodies, the rig and a scene: sign-off territory, behind `hoops.fiveOn` (0; nothing reads it yet) | |
| The free-throw line on screen for ten bodies | **Not built.** Needs `core/FreeThrowLine.ts`'s scene half (places two or six): a shared file | |
| The gym as 5-on-5's home | The Rec Gym court exists (courts lane, 2026-12-27); nothing ties 5-on-5 to it yet | |
| Online, ten humans; the game server | **Not built.** Waits on the netd redeploy and the server decision's cost estimate | |
| The opening tip, timeouts, technical fouls, three seconds, travelling | **Not built** | |

## The half-court offence for five (2026-12-29)

The rec-run slice found the headless game too fast, with under one pass a possession and the point guard taking over a third of
the shots, all from one cause: the only handler brain was 3-a-side's, which is at the rim inside ten seconds from the first touch.
This slice gives five-a-side the first two parts of a possession, in a new file, with that brain unedited and still doing the third:

1. **Set.** The man who brought it up holds it at the top (1.6 s) while the others get to their spots.
2. **Move it.** The ball goes round the perimeter (3 to 5 swings wanted a possession). The men it could go to step off their
   defenders to get open; it is thrown to the first one the 5-on-5 pass read holds safe; it does not go straight back, and a man
   who has not had it yet comes first. While the ball is still moving, a shot off the catch has to be a better one.
3. **Attack.** When the swings are done, or the shot clock is at 9 s, or nobody gets open (3.6 s after a catch, 4.3 s from the set), whoever has it attacks (the
   3-a-side brain, as before).

**Nothing a player can reach changed.** The switch is `SIM.FIVE_OFFENSE_ON`, inside the headless sim, and ships 0. With every switch
at 0 the 21-game fingerprint is byte-identical before and after.

### Before and after: 30 seeds, four 5-minute quarters, PRO

`npx tsx scripts/probes/five/rec-sim.mts --seeds 30`. Every game in every row finished; no soft locks. The last column is the same
`assumption:` as in the rec-run table (general knowledge, not measured).

| | shipped (control) | pass read + rec run (before) | **+ the offence for five (after)** | the offence alone | A real rec run |
|---|---|---|---|---|---|
| Seconds a possession | 8.9 | 9.2 | **13.1** | 9.4 | 13–16 |
| Points a game (both teams, 20 minutes) | 127 | 130 | **92** | 137 | 70–95 |
| Passes a possession (not the throw-in) | 0.83 | 0.74 | **1.64** | 1.30 | 2–3 |
| The point guard's share of his team's shots | 37.0 % | 36.5 % | **30.7 %** | 21.0 % | 20–25 % |
| Turnovers, of possessions | 23.5 % | 14.4 % | **12.6 %** | 11.7 % | 15–20 % |
| — passes picked off | 10.3 % | 3.4 % | **3.2 %** | 4.9 % | 4–6 % |
| — steals off the dribble | 9.1 % | 7.2 % | **4.7 %** | 3.5 % | |
| — out of bounds | 2.3 % | 2.5 % | **3.1 %** | 2.2 % | |
| Shot-clock violations, in 30 games | 0 | 0 | **5** | 12 | a few |
| Points a possession | 0.93 | 1.00 | **1.01** | 1.07 | 0.85–1.0 |
| Field goals made | 49.0 % | 45.5 % | **44.3 %** | 42.1 % | 42–47 % |
| Twos made | 56.5 % | 52.6 % | **53.5 %** | 57.8 % | 46–50 % |
| Threes made | 29.3 % | 30.1 % | **30.1 %** | 31.8 % | 28–33 % |
| Threes, of shots | 27.4 % | 31.2 % | **39.4 %** | 60.7 % | 25–35 % |
| Makes that were assisted | 47.6 % | 44.4 % | **66.5 %** | 70.1 % | 45–55 % |
| Offence's share of rebounds | 25.0 % | 24.5 % | **25.5 %** | 26.8 % | 25–30 % |
| Fouls / free throws a game | 20.8 / 17.3 | 19.6 / 16.1 | **14.0 / 11.2** | 14.8 / 11.7 | fewer are called |
| Fast breaks, of possessions | 22.6 % | 20.0 % | **18.7 %** | 20.7 % | 15–25 % |

"The offence alone" (neither the pass read nor rec-run on) is not a game anyone should play: with the 3-a-side catch-and-shoot six
shots in ten are threes. It is in the table because it shows the offence does not depend on the other two switches to finish a game.

### What is still wrong after the offence

1. **Passes: 1.64 a possession, not 2–3.** About one possession in five is a fast break with none, and when nobody gets open in
   time the handler attacks. A defender stands 1.2 m off his man, so a swing is safe only once the receiver has stepped off him.
   What would add more: a screen away from the ball, and a hand-off.
2. **The point guard still takes 31 % of the shots** (it was 37 %). He has it first on every possession, runs most of the breaks
   and attacks whenever the first look finds nobody. The centre takes about 6 %.
3. **Too many threes (39 % of shots) and too many assisted makes (67 %).** Getting open means stepping out, and the first good shot
   after a swing is usually a three off the catch.
4. **Twos still go in 53 %** (owner question 3 of 2026-12-29 stands).
5. **One cold game in twelve ends 20–33.** Measured on seed 2: one team 7 of 37 from the field. Nothing stuck; the soak test's
   floor for a team is 15.
6. **The numbers move a lot with small changes.** A hold 0.2 s longer moved passes from 1.9 to 1.2 on eight seeds during tuning.
   The values below are a first set that lands in range over 30 seeds, not a stable optimum.

### Every new number in the half-court offence (2026-12-29)

All are first values. `assumption:` every one. None has been felt by the owner; none is a feel knob; none is read outside the
headless sim. (`halfCourt5.ts` `FIVE_OFF`.)

- The set 1.6 s; a later look at least 0.9 s; he gives up on a pass 2.7 s after the set or the look is over.
- Swings wanted a possession: 3, 4 or 5, by one roll. Whoever has it attacks with the shot clock at 9 s or less.
- A swing is thrown only in a 1.1 m lane on the 5-on-5 read (the read's own lane is 1.0), to a man at least 5.0 m from the rim whose
  defender is at least 0.9 m off him, and never to a catch within 0.6 m of a line.
- Getting open: 2.0 m at most from where the touch found him, away from his defender and half as much toward the passer; never
  nearer the passer than 3.5 m, never within 1.0 m of a line, never further than 9.3 m from the rim.
- He looks at the nearer of his two nearest choices first half the time.
- Patience: while the ball is still moving, a shot off the catch must be worth 0.2 points more (1.25, not 1.05).
- `assumption:` a held ball cannot be poked away (the existing strip rule only reads a dribble), so steals fall while it is held.

## The rec-run slice (2026-12-29)

Owner, 2026-12-26/27: 5-on-5 AI team-mates play with "rec-run realism". This slice is the headless half of that. **Nothing a player
can reach changed:** there is still no mode, `hoops.fiveOn` is 0, and the two new switches are numbers inside the headless sim that
ship 0. With both at 0 every game is the foundations game to the byte (`scripts/probes/five/five-fingerprint.mts` printed before and
after: identical; `five-sim.mts` prints the same table as before).

`assumption:` "rec-run realism" was not spelled out. It is read here as: ten ordinary players, not ten copies of one perfect one;
a team that helps on defence and moves the ball like people who play together sometimes. Question 1 below asks.

| Built | What it is | Where |
|---|---|---|
| The 5-on-5 pass read | A pass is read to where the receiver **will be**, in a wider lane, against each defender both standing and carried on at his speed. Handed to the same handler brain in place of the 3-a-side read (the brain takes its reads as an argument; nothing shared is edited). A pass the brain picks by another road (a cutter, the roll man) goes to a safer man, or is held for at most 0.8 s. | `passRead.ts` |
| Habits | Five kinds of player (steady, gunner, hustler, jogger, passer; ids for code, never shown): how good a shot he needs, whether he sprints back, whether he helps, how hard he goes to the glass. A player keeps his habits from game to game. | `recRun.ts` `recPersona` |
| Help defence | The ball-handler has beaten his man on a drive: the nearest willing team-mate steps in front of the rim and leaves his own man. | `recRun.ts` `recHelp` |
| Shot selection off the catch | A shot is taken when its chance times its points clears a bar; the bar drops late in the shot clock. | `recRun.ts` `recTakesShot` |
| Moving the ball | The man who brings it up often starts the half court with a pass; a man who catches it without a shot often swings it on after a look. | `recRun.ts` `recSwingStart` |
| Pace | After a made basket or a whistle the ball is walked up (3.0 m/s, not 4.4). | `recRun.ts` `REC.WALK_UP_MPS` |
| Box score | Points, shots, threes, free throws, boards, assists, steals, turnovers, fouls, by seat; team totals; how every possession ended. The sim tells a listener each event; listening changes nothing (a test holds the same game with and without). | `boxScore.ts`, `fiveSim.ts` `onEvent` |
| Who has next | Ten play, the rest wait in order; losers to the back, the next five come on; a short five is filled with AI; an optional "win N and sit". | `recQueue.ts` |
| A whole rec run | Game after game on one court with the line, habits and a box score a game. | `recSession.ts` |

### Why passes were picked off, measured

Twelve games as shipped, every pass logged with the read's number at the throw (the closest a defender would come to the ball):

| The read at the throw | Half-court passes | Picked off |
|---|---|---|
| under 0.75 m | 140 | 81 |
| 0.75–1.2 m | 626 | 55 |
| 1.2 m or more | 411 | **0** |

So the read predicts the pick. A first version read the spot the receiver stood on, and 232 passes were still thrown into a lane
under 1.2 m: the ball is thrown to where a moving receiver will be, on average 1.3 m away. Reading that point fixed it.
At a 1.2 m lane almost nothing is thrown away (not a rec run); the lane is **1.0 m**, where a pass is picked off on about 4 % of
possessions (sweep over twelve games: 0.8 → 6 %, 0.9 → 5 %, 1.0 → 4 %, 1.1 → 2 %, 1.2 → 1 %).

### The numbers: 30 seeds, four 5-minute quarters, PRO

`npx tsx scripts/probes/five/rec-sim.mts --seeds 30` (about 4 000 possessions a row). "base" is the game as shipped and is the
control: it is the same game `five-sim.mts` prints. Every game in every row finished; no soft locks.

| | base (shipped) | + pass read | + rec run | **both** | A real rec run (`assumption:` from general knowledge of amateur full-court games, not measured here) |
|---|---|---|---|---|---|
| Points a possession | 0.93 | 0.99 | 0.93 | **1.00** | 0.85–1.0 |
| Seconds a possession | 8.9 | 9.2 | 8.6 | **9.2** | 13–16 |
| Points a game (both teams, 20 minutes) | 127 | 128 | 131 | **130** | 70–95 |
| Turnovers, of possessions | 23.5 % | 16.4 % | 19.9 % | **14.4 %** | 15–20 % |
| — steals off the dribble | 9.1 % | 9.2 % | 6.1 % | **7.2 %** | |
| — passes picked off | 10.3 % | 3.6 % | 9.9 % | **3.4 %** | 4–6 % |
| Field goals made | 49.0 % | 48.6 % | 43.6 % | **45.5 %** | 42–47 % |
| Twos made | 56.5 % | 53.9 % | 53.9 % | **52.6 %** | 46–50 % |
| Threes made | 29.3 % | 29.7 % | 28.1 % | **30.1 %** | 28–33 % |
| Threes, of shots | 27.4 % | 21.9 % | 40.0 % | **31.2 %** | 25–35 % |
| Offence's share of rebounds | 25.0 % | 23.2 % | 26.7 % | **24.5 %** | 25–30 % |
| Fouls / free throws a game | 20.8 / 17.3 | 19.3 / 16.1 | 19.4 / 16.3 | **19.6 / 16.1** | fewer are called at a run |
| Makes that were assisted | 47.6 % | 39.8 % | 57.1 % | **44.4 %** | 45–55 % |
| Passes a possession (not the throw-in) | 0.83 | 0.65 | 1.01 | **0.74** | 2–3 |
| The point guard's share of his team's shots | 37.0 % | 43.6 % | 27.3 % | **36.5 %** | 20–25 % |
| Fast breaks, of possessions | 22.6 % | 19.3 % | 22.8 % | **20.0 %** | 15–25 % |
| Times a defender helped, a game | 0 | 0 | 45.0 | **45.7** | |

A rec run of thirteen people over twelve games (winners stay) is at the end of the same print: nobody waited more than one game.

### What the rec-run sim still gets wrong

1. **It is too fast, and so scores too much.** About 9 s a possession against a real 13–16 s; 65 points a team in 20 minutes. The
   walk-up added under a second. The half-court possession itself is the 3-a-side handler brain's: it probes for 1.6 s and is at the
   rim inside 10 s by design. That brain is shared and was not edited.
2. **The ball does not move enough.** Under one pass a possession. With the pass read on, a pass to a man whose defender is in the
   lane is (rightly) not thrown, and the 3-a-side off-ball brain does not come to the ball or get freed by a screen away from it.
3. **The point guard takes over a third of the shots.** Without the pass read the rec-run rules bring it to 27 %; the read then
   closes most of the passes that spread it.
4. **Twos go in a little too often** (53 %). The make chance of a two is the shared 3-a-side shot model's and was not edited
   (question 3 below).

All four point at the same missing piece: **a half-court offence for five** (a handler who waits for a set, off-ball screens and
cuts to the ball that open a lane, a reversal). It is headless work on the 5-on-5 side and is the next slice.

### Every new number in the rec-run slice (2026-12-29)

All are first values. `assumption:` every one. None has been felt by the owner; none is a feel knob; none is read outside the
headless sim.

- Pass read (`passRead.ts` `FIVE_PASS`): lane 1.0 m; 12 points of the flight read; a defender carried on from 0.1 s after the throw;
  a held pass thrown anyway after 0.8 s.
- Rec run (`recRun.ts` `REC`): walk-up 3.0 m/s. Help: the ball inside 6.5 m of the rim closing at 2.0 m/s or more, its defender
  not 0.3 m nearer the rim than the ball, the helper from at most 5.0 m. Shots off the catch: worth 1.05 points or more (0.6 under
  7 s of shot clock; anything under 3 s), taken 80 % of the time when worth it. Moving it: the bringer-up passes first 50 % of the
  time, a catcher swings it on 45 % after a 0.7 s look, at most 3 swings a possession and none under 9 s of shot clock; to a man at
  least 1.0 m open and 5.0 m from the rim.
- Habits (`recRun.ts` `REC_PERSONAS`; shot bar / sprints back / helps / boards): steady 0 / 100 % / 85 % / 1.0; gunner −0.25 /
  80 % / 50 % / 0.8; hustler +0.05 / 100 % / 100 % / 1.4; jogger 0 / 40 % / 50 % / 0.9; passer +0.2 / 90 % / 90 % / 1.0. The mix:
  40 % steady, 15 % each of the others. A habit moves "passes first" by one point a point of shot bar.
- Who has next (`recQueue.ts` `REC_QUEUE`): five a side; winners stay with no limit (0).

### Questions for the owner (asked 2026-12-29; nothing waits on them)

1. "Rec-run realism" for the AI was built as: players with different habits (one shoots too much, one jogs back, one crashes the
   glass), help defence, shots chosen by how good they are, and the ball walked up after a basket. Is that what you meant, or did
   you mean something else (for example trash talk, arguing calls, or a particular style of play)?
2. At a real run players call their own fouls, there are no free throws, and winners stay on while the next five come on. You
   chose fouls with free throws and a bonus on 2026-12-25, and that is what is built. Do you want any of the pickup-run customs as
   well: "winners stay, next five on" between games (built as a rule, not used by anything yet), a limit such as "win three and
   sit", or fouls called by the players with the ball checked at the top instead of free throws?
3. A pro-level AI's open two-point jump shot goes in about 88 % of the time in the shared shot model (you set its open three to
   40 % for 5-on-5 on 2026-12-26). Twos go in 53 % overall in the headless 5-on-5 game against about 46–50 % at a real run. Do you
   want 5-on-5 to have its own number for an open two as well, and if so what should a pro-level AI make?
4. A 20-minute headless game ends about 65–65. When the mode is playable, what score should a normal four-quarter game end near?
   (It sets how patient the AI offence should be.)

## The foundations slice (2026-12-26): the owner's answers, built

The owner answered the open decisions on 2026-12-25 (`docs/OWNER-DECISIONS.md`). This slice builds them as rules and tests. There is
still **no playable mode**, `hoops.fiveOn` is still 0, and nothing here is visible to a player.

| Decided | Built | Where |
|---|---|---|
| Four 5-minute quarters | The default game. Overtime is 2 minutes 30 seconds (150 s; owner 2026-12-26). The game to a target score is kept as an option. | `rules.ts` `REC_LENGTH` |
| Fouls with free throws and a bonus | The count (personal by seat, team by quarter), shooting fouls to the line (2, 3 on a three, 1 after a make), every foul to the line from the fifth team foul in a quarter, out at six with the seat going to an AI. Free throws are a ball state: lane, shooter, and a live rebound when the last one misses. The existing handbook and line code are reused, not edited. | `fouls.ts`, `rules.ts` `foul()` / `freeThrow()` |
| Your build decides the position | Five builds in, PG / SG / SF / PF / C out, each once. Height first, then how the ratings lean. No picker. | `positions.ts` |
| The place is "Evolution Rec" | The name, as one constant. | `rec.ts` `EVOLUTION_REC` |
| XP only until the game server exists | A finished game is worth XP and one win or one loss. A test holds that nothing which ranks, pays or stakes can be reached from a 5-on-5 result. | `rec.ts` `REC_REWARDS`, `rec.test.ts` |

### The headless game again, on the new clock with fouls

`npx tsx scripts/probes/five/five-sim.mts` (PRO, four 5-minute quarters, five seeds). `--slice1` prints the "before".

```
seed  done   score  clock  poss  pts/poss  pace/min  OOB  8s  back  24s  5s  steal  pick  chg  fb%  rim  paint  mid  c3  arc3  FG%     3P  OREB%  fouls   team  shoot  reach  block     FT  trips  bonus  out  locks  quiet
   7   yes   76-61  20.0m   132      1.04       6.6    4   0     3    0   0     12    17    1  21%  38%    31%   7%  1%   23%  59%  11/24    32%     21   9-12      7      6      7   8/12      7      0    0      0  13.6s
  11   yes  95-100  22.5m   150      1.30       6.7    3   0     0    0   0     11    11    3  20%  29%    26%   9%  4%   32%  60%  28/45    34%     28  17-11     13      7      5  19/25     14      1    2      0  14.5s
  13   yes   56-68  20.0m   126      0.98       6.3    4   0     0    0   0      7    16    3  21%  34%    26%  11%  4%   25%  49%  14/28    23%     21   9-12     10      1      7  16/21     11      1    0      0  11.8s
  17   yes   77-68  20.0m   135      1.07       6.8    3   0     0    0   0     17     9    0  21%  34%    31%  11%  1%   23%  54%  16/27    27%     19   10-9      9      2      8   9/16      9      0    1      0  13.4s
  23   yes   69-77  20.0m   129      1.13       6.5    2   0     1    0   0      8    13    1  18%  33%    26%  12%  1%   27%  55%  18/30    27%     19   9-10      9      3      6  12/17      9      0    0      0  12.7s
```

All five: 1.11 points a possession, 6.6 possessions a minute, turnovers 22 % of possessions, threes 29 % of shots, 21.6 fouls and
18.2 free throws a game, three players fouled out in five games, two trips from the bonus. Every game finished; no soft locks. A
20-minute game took about 23 minutes with the dead balls and the line.

New columns: chg charges, 3P threes made / taken, fouls, team (each team's fouls), shoot (fouls on a shot), reach, block, FT made /
taken, trips to the line, bonus (trips from the team count), out (fouled out).

The same five seeds on the same clock as slice 1 had it (`--slice1`): 0.85 points a possession, turnovers 29 %, threes 1 %.

### Why turnovers were 29 % and threes 1 %, with numbers

Measured on the five seeds as slice 1 played them (449 possessions at four 3-minute quarters).

**Threes, 1 %: nobody stood behind the line.** Slice 1 handed each player his role's spot (7.7 m from the rim), but the 3v3 off-ball
brain has its own spacing: five spots on a 6.0 m ring. The three-point line is 6.71 m in the corners and 7.24 m at the top, so the
whole ring is inside it. Of 282 half-court catches, 4 were behind the line. And the 3v3 ball-handler never pulls up from further than
6.0 m. **Fixed here**, in the sim layer only: each player holds his role's spot (the brain's own per-player switch, the one a ROOKIE
rival already plays with off). Catches behind the line went from 4 to 162 of 277; threes from 1 % to about 29 % of shots.

**Steals, 15 %: two causes.**
- *Bringing the ball up was read as a crossover.* The poke rule reads a handler's sideways speed as an exposed ball. That is right
  for a half-court drive. Here it read the point guard's angled run up the floor the same way: 27 of the 67 steals happened while
  the ball was being brought up or on the break, around the centre line. **Fixed here**: the carry is a plain protected dribble, the
  same value the half-court handler already reports. Steals went from 15 % to 8 % of possessions.
- *The half-court poke has no cost.* The sim's defender reaches about 2.5 times a possession (the 3v3 sim's cadence); 40 of 787
  reaches in the half court took the ball, every one during a dribble move's exposed moment. Reaching now risks a reach-in foul
  (1.5 % of misses). The cadence and the move windows are the shared 3v3 numbers and were **not changed**.

**Picked-off passes, 11 %: not fixed, reported.** Before, 42 of 288 half-court passes were picked off (one in seven). After the
two fixes it is much the same: 55 half-court passes in the five 20-minute games, 8 % of possessions (10 % with throw-ins). The rule is 3v3's: a defender within 0.7 m of the ball in
flight takes it, and the passer only checks the lane (0.75 m) at the moment he throws. In 3v3 two defenders are off the ball; here
four are. Of 34 picks measured, 20 were by the receiver's own defender stepping into the lane and 14 by a helper; they happen at the
middle of the flight, not at the catch. The pass read and its two distances live in the shared 3v3 rules
(`modes/threevthreeRules.ts` `KICK_LANE_M`, `SWING_PICK_M`, `kickTarget`), which this slice may not edit. 5-on-5 needs its own pass
read: a wider lane check, and a check against where the defenders will be when the ball arrives.

**A new finding: an open AI three goes in too often.** The shared shot model gives a PRO AI 81 % on an uncontested jumper from
7.7 m (ROOKIE 50 %, ELITE 93 %), almost the same as from 4.5 m (88 %). It never mattered in 3v3, where the AI never shoots from
there. In the table above threes go in 56 % of the time, which is why points a possession rose to 1.11. The number is in the shared
shot model (`core/SharedShot.ts` with `rulebook.aiTimingSigmaSec`) and was **not changed**. 5-on-5 needs an AI three-point make
rate of its own, and it is a feel number for the owner.

### What the sim's fouls are

When a foul happens is a stand-in in the sim (a mode will read it off bodies): contact on a shot, a reach that gets the body, a
drive into a defender (the handbook's own charge-or-block read). What a foul is worth, the count, the bonus, the foul-out and the
free throws are the rules', and those are what the next slice uses. Not built: technical and unsportsmanlike fouls, a loose-ball
foul, a free-throw violation, substitutions, timeouts.

### What remains

(2026-12-29: item 2 is done: the pass read is `passRead.ts`, the three is `threes.ts`. The current list is "The state of every
slice" at the top.)

1. A playable mode (still next: the greybox full court, one human and nine AI).
2. ~~A 5-on-5 pass read, and an AI three-point make rate (the two findings above).~~ Built.
3. The free-throw line on screen for ten bodies (the 1v1 / 3v3 scene half, `core/FreeThrowLine.ts`, places two or six).
4. How much XP a win and a loss are worth (the result says which grant, not how much).
5. In an online game ratings do not change play (an existing rule), so there a build decides the position and nothing else. Whether
   that should change is the owner's.
6. The opening tip, substitutions and timeouts.

## What exists after slice 1

| Piece | Where | What it is |
|---|---|---|
| Full court | `lib/babylon/hoops/fullcourt/court.ts` | A 28 m × 15 m floor with two rims, which rim each team attacks, the frontcourt, the lane, `clampToFullCourt`. Each end can be read in the half-court frame every existing brain is written in, so those brains work at both ends without being edited. |
| Throw-ins | `lib/babylon/hoops/fullcourt/inbound.ts` | Where the ball comes back in: the nearest point on the lines, never behind a backboard; behind the end line after a made basket. |
| Rules | `lib/babylon/hoops/fullcourt/rules.ts` | One state machine: live / dead / throw-in / free throws (a hook) / over. A 24-second shot clock (14 after an offensive rebound off the rim), eight seconds to cross half court, over-and-back, out of bounds, five seconds to throw in, a game to a target score or on a clock in halves or quarters with overtime. |
| Roles | `lib/babylon/hoops/fullcourt/roles.ts` | PG / SG / SF / PF / C as plain ids. A half-court spot for each (four out, one in), a lane for each on the way up the floor, who gets back on defence and in what order, where the rim protector stands. |
| Ten seats | `lib/net/seats.ts` | A layout for any team size. The 1v1 and 3v3 layouts are byte-for-byte what they were (a test holds the exact text). |
| Server groundwork | `server/netd/src/` | A 5v5 room holds ten and a 5v5 party holds ten — only when netd is started with `NETD_FIVE_ON=1`. Without it netd behaves exactly as today. Strangers are matched for verified adults only; a party with a teen in it stays invite-only. |
| Headless game | `lib/babylon/hoops/fullcourt/fiveSim.ts`, `scripts/probes/five/five-sim.mts` | Ten AI play a whole game on the rules above with the existing 3v3 brains. It ends every time. |
| Phone probe | `scripts/probes/five/ten-bodies-entry.ts`, `ten-bodies-build.mjs` | The 3v3 page with four more real player bodies, for the measurement below. |
| The switch | `hoops.fiveOn` = 0 (`lib/babylon/hoops/fullcourt/knobs.ts`) | The mode's gate for the next slice. Nothing reads it yet. |

Not built: a playable mode, the full-court floor and second hoop on screen, the gym, fouls and free throws, blocks, substitutions,
timeouts, a jump ball, three seconds and travelling on the full court, any 5v5 screen, the client side of a ten-person party.

## Can a phone draw ten players? Measured.

The 3v3 phone page with four more of the same player bodies (same spawn path, team top, animation tree fed as a runner, motion
layers), on the rig the phone table is measured on: 390×844 at DPR 3, phone tier, SwiftShader, 4× CPU throttle, seed 7, six game
seconds, upright and sideways. `extra=0` is the control and reads what the 3v3 row reads (179 / 187 draws here; the table's row
is 184 / 207 across its runs).

| | Draws (worst frame) | Active meshes | Bodies | Textures (GPU) | Shadow-map draws |
|---|---|---|---|---|---|
| 3v3 as shipped (control), upright / sideways | 186 / 187 | 72 / 73 | 8 | 172 MB | 15 |
| Ten players, upright / sideways | 274 / 276 | 84 / 86 | 12 | 211 MB | 23 |
| Global phone ceiling | 600 | 400 | 16 | 256 MB | |

**Ten bodies fit under the global ceiling.** Each extra body costs about 20–22 draws, 3 meshes and 10 MB of textures. Textures are
the tight one: 211 of 256 MB with the Venice court around them, so the gym must not cost more texture memory than that court, or
the bodies must share more of theirs. 5-on-5 needs its own row in `lib/babylon/config/mobileBudget.json` when a mode exists.

Frame time (JS per frame on the throttled rig; only the ratio means anything, and a phone's GPU time cannot be measured here):

| Run | 3v3 (control) p50 / p95, upright | sideways | Ten players p50 / p95, upright | sideways |
|---|---|---|---|---|
| 1 | 73 / 149 ms | 69 / 116 ms | (first run measured unmerged bodies: not comparable) | |
| 2 | 84 / 168 ms | 109 / 208 ms | 91 / 167 ms | 110 / 184 ms |
| 3 | 98 / 174 ms | 88 / 153 ms | 104 / 179 ms | 92 / 213 ms |

Ten players cost about 15 % more JS a frame on average (animation alone about 16 %: 17 ms to 20 ms), but the same page read
anywhere from 69 to 109 ms between runs on this shared box, so that difference is inside the noise. Draws, meshes, bodies and
textures were identical in every run.

What this did not measure: four more AI brains, ball carries, posture layers and ground locks (the extra bodies had none), a
second hoop, a full-length floor, or a real phone. The headless game puts brains and rules together at about 3.5 microseconds a
body a frame on this box, so the brains are not the cost; drawing and animating the bodies is.

A first run measured the extra bodies before the phone body-merge had finished on them (364 / 385 draws, 105 / 113 meshes). That
was the probe's mistake, not the cost of ten bodies; the page now waits for the merge, as 3v3's own six have by tip-off.

Run it again:

```
node scripts/probes/five/ten-bodies-build.mjs <site>
node scripts/probes/hoops-gap/serve.mjs <site> 3987 &
PAGE=http://127.0.0.1:3987/ten.html SEED=7 RASTER=4 SECONDS=6 THROTTLE=4 PROFILES=portrait,landscape MODES=threevthree \
  OUT=<out> TAG=ten QUERY='?perf=off&extra=4' npx tsx scripts/probes/_perf-sweep.mts     # control: QUERY='?perf=off'
```

## The headless game

`npx tsx scripts/probes/five/five-sim.mts` — ten AI, PRO level, four 3-minute quarters, five seeds:

```
seed  done  score  clock  poss  pts/poss  pace/min  OOB  8s  back  24s  5s  steal  pick  fb%  rim  paint  mid  c3  arc3  FG%  OREB%  locks  quiet
   7   yes  43-30  12.0m    85      0.86       7.1    1   0     1    0   0     15     8  22%  40%    29%  30%  2%    0%  57%    26%      0  12.6s
  11   yes  39-32  12.0m    89      0.80       7.4    3   0     1    0   0     11     8  24%  40%    29%  29%  1%    0%  51%    15%      0  13.9s
  13   yes  36-38  12.0m    84      0.88       7.0    2   0     0    0   0     13     8  23%  39%    30%  31%  0%    0%  52%    41%      0  11.9s
  17   yes  44-46  13.5m   101      0.89       7.5    0   0     0    0   0     17    13  26%  51%    15%  35%  0%    0%  60%    27%      0  12.7s
  23   yes  36-24  12.0m    90      0.67       7.5    4   0     3    0   0     11    12  20%  41%    25%  32%  2%    0%  51%    10%      0  11.9s
```

All five: 0.82 points a possession, 7.3 possessions a minute, turnovers 29% of possessions, fast breaks 23%, threes 1% of shots, the ball over the line in 2.2 s on average. Every game finished; no soft locks. Seed 17 went to overtime.

Columns: OOB out of bounds, 8s eight seconds, back over-and-back, 24s shot clock, 5s throw-in, steal, pick (a pass picked off),
fb% fast-break share of possessions, then the share of shots at the rim, in the paint, mid-range, corner three and above-the-break
three, FG%, the offence's share of rebounds, soft locks, and the longest stretch with no shot, whistle or change of possession.
A game to 21 (`--length target`) runs 1.04 points a possession over three seeds.

What it shows: the rules, the roles and the existing brains run a whole game together with no soft lock, and no stretch of play
outlasts the shot clock. What it also shows, as findings for the next slices, not things tuned here:

- **Turnovers are far too high** (about three possessions in ten). Over half are the existing on-ball poke; most of the rest are
  half-court passes picked off (about one such pass in six), because the existing pass read was written for two team-mates and
  three defenders.
- **Almost nobody shoots a three.** The existing handler brain drives or pulls up inside the arc; the four players spaced behind
  the line are rarely given the ball to shoot. 5-on-5 needs a catch-and-shoot read for the perimeter roles.
- Eight seconds and the shot clock almost never fire for AI (the ball crosses half court in about two seconds). They are there for
  humans.
- The sim has no fouls, no blocks and no bodies; its own stand-in numbers are in `fiveSim.ts` (`SIM`).

## Next slices, in order

0. ~~(Headless) A half-court offence for five.~~ First version built 2026-12-29 (`halfCourt5.ts`).
   **Next headless:** a screen away from the ball and a hand-off (more passes), the centre's touches, and fewer threes off the
   swing; then turning the three sim switches on by default once the numbers hold.

1. **Greybox full court, playable offline: one human and nine AI.** A new mode on the shared basketball core (not a copy of the
   3v3 mode file), with the rules and roles from this slice, on a plain full-length floor with two hoops. Behind `hoops.fiveOn`.
   Includes the 5v5 pass read and perimeter shooting the sim shows are missing, fouls and free throws, and a phone row.
2. **The indoor gym** as the sixth court and the home of 5-on-5 (owner: yes, build it; ships switched off until looked at), inside
   the texture budget above.
3. **Online, ten humans.** The client side of a ten-person party and ten seats, the pages drawing one shared game, a test on real
   devices. Needs the netd redeploy and switch below.

## Hard blockers

- **netd is not redeployed.** Its live cap is six. The code for ten is on this branch, behind `NETD_FIVE_ON=1`. Both the redeploy and
  the switch are the owner's.
- **One player's page runs the game.** With ten people that page sends about 92 KB a second (0.75 Mbit) and netd sends about
  830 KB a second for the room, roughly 485 MB over a ten-minute game (measured from the real encoder,
  `tests/five/net-bytes.test.ts`). The 3v3 game is 57 KB a second and 290 KB a second. It works on wifi; on mobile data it is about
  55 MB a player for ten minutes.
- **Voice in a ten-person party** would be 45 peer-to-peer connections. Not tested. The party code allows it for adults as it does
  for six.
- netd's own socket tests (`server/netd/test`) could not be run in this checkout: the `ws` package is not installed here and
  nothing may be installed. Their rules are covered by the app's tests.

## Decisions only the owner can make

1. **Redeploy netd and raise its cap to ten.** Answered 2026-12-25: prepared, the owner triggers it. The steps are one page:
   `docs/NETD-REDEPLOY-CHECKLIST.md`. Ten seats stay off (`NETD_FIVE_ON` unset) until there is a mode.
2. ~~A server that runs the game, or one player's page.~~ **Answered 2026-12-25: a real game server, on the owner's Google Cloud,
   sized from a load test.** Not started in this slice.
3. ~~Game length.~~ **Answered 2026-12-25: four 5-minute quarters.** Built (above). **Overtime answered 2026-12-26: 2 minutes 30 seconds** (`rules.ts` `REC_OVERTIME_SEC`).
4. ~~Fouls and free throws.~~ **Answered 2026-12-25: fouls with free throws and a bonus.** Built as rules (above).
5. ~~Positions.~~ **Answered 2026-12-25: your build decides.** Built (above). No picker.
6. ~~Rewards and ranking.~~ **Answered 2026-12-25: XP and a win-loss record only, until the game server exists.** Built as a rule (above).
7. ~~The place's name.~~ **Answered 2026-12-25: Evolution Rec.**
8. **What phones get** if the real mode does not fit: ten fit in this measurement, but the gym and four more brains are not in it.
   The choices would be fewer watchers, simpler far bodies, or 5-on-5 on tablets and desktops only.
9. **Voice in a ten-person party:** allow it, cap how many can talk, or text and quick chat only.
10. **The pickup queue's wait** before bots fill a 5-on-5 game. Assumed: 45 seconds.
11. **The four questions of 2026-12-29** in "The rec-run slice" above: what rec-run realism should mean, pickup-run customs
    (winners stay, player-called fouls), 5-on-5's own open two, and the score a game should end near.

## The AI's three (owner, decision card 2026-12-26)

Owner: an open three by a pro-level AI goes in about 40% (rookie lower, elite a little higher). A first value for him to feel.

The shot model 3-a-side plays with gives a PRO AI 81% on an open jumper from 7.7 m (ROOKIE 50%, ELITE 93%). It is shared and tuned, so
it is not edited. `lib/babylon/hoops/fullcourt/threes.ts` sits on top of it for 5-on-5 only: an open three goes in at the tier's
target (ROOKIE 30%, PRO 40%, ELITE 45%); a contested three goes in less, by the share of its open make the shared model keeps under
that contest. Twos read the shared model as before. PRO is the feel knob `hoops.fiveThreeProPct`. The sim's switch is
`SIM.FIVE_THREE_ON` (1; 0 is the earlier table to the byte).

`assumption:` ROOKIE 30% and ELITE 45% (the owner gave no figures for them). `assumption:` the target holds from anywhere behind the
line.

Five seeds, four 5-minute quarters, PRO (`npx tsx scripts/probes/five/five-sim.mts`):

| seed | score before | score after | 3P before | 3P after | pts/poss | FG% |
|---:|---|---|---|---|---|---|
| 7 | 76-61 | 67-69 (overtime) | 11/24 | 8/36 | 1.04 → 0.88 | 59% → 52% |
| 11 | 95-100 (overtime) | 83-72 | 28/45 | 13/28 | 1.30 → 1.15 | 60% → 64% |
| 13 | 56-68 | 79-42 | 14/28 | 9/36 | 0.98 → 0.93 | 49% → 46% |
| 17 | 77-68 | 61-67 | 16/27 | 8/27 | 1.07 → 0.91 | 54% → 48% |
| 23 | 69-77 | 49-80 | 18/30 | 7/21 | 1.13 → 1.03 | 55% → 58% |
| all | 149.4 points a game | 133.8 | 87/154 (56%) | 45/148 (30%) | 1.11 → 0.98 | 55% → 53% |

Twos: 211 of 383 (55%) before, 236 of 380 (62%) after. The make chance of a two is the same number as before (a test holds it to the
bit); the games differ after the first three that falls differently, so the mix of twos taken differs. 30% overall is below the 40%
open target because most threes in the sim are contested. Threes are still 28% of shots.

## Every new number in the foundations slice (2026-12-26)

None has been felt by the owner.

- Game (`rules.ts`): four quarters of 300 s (owner). Overtime 150 s (owner 2026-12-26; it was an assumption until then).
- Fouls (`fouls.ts`): out at 6 personal fouls and the bonus from the 5th team foul in a quarter (owner); 2 free throws in the bonus
  [41]. `assumption:` an AI that takes a fouled-out seat starts with no fouls; overtime carries the fourth quarter's team fouls [41];
  a missed free throw touches the rim. Lane places 1.75 m from the end line, 0.85 m each, a 0.4 m gap after the first [2.4]; a body
  stands 0.45 m outside the lane's edge; the other four stand 8.4 m and 9.3 m up the floor.
- After a foul that is not shots the shot clock goes up to 14 in the frontcourt and is a new 24 in the backcourt [29, 50].
- Positions (`positions.ts`): ten rating points of lean count as one inch of height (0.1).
- The sim's stand-ins (`fiveSim.ts` `SIM`): a shot is "met" inside 1.2 m; a met shot is a foul 20 % at the rim, 4 % on a two-point
  jumper, 1.5 % on a three; a fouled shot goes in 45 % as often; a missed reach is a foul 1.5 %; a drive into a body inside 1.0 m at
  the game's own closing speed is called 5 %, not again for 1.5 s; a free throw goes in 75 %. Three switches, all 1:
  `ROLE_SPOTS_ON`, `CARRY_PROTECTED_ON`, `FOULS_ON` (0 = slice 1).

## Every new number in slice 1

None has been felt by the owner. Rule numbers are the public rules of basketball (FIBA article in brackets).

- Court (`court.ts`): length 28 m, width 15 m [2.1]; rim 1.575 m inside the end line [2]; centre circle 1.8 m; lane 4.9 m wide,
  5.8 m deep [2.4]. Team 0 attacks the +z rim first; ends change at half time [9.4].
- Throw-in (`inbound.ts`): five seconds to release [17]; at least 1.5 m to the side of the rim on an end line; 2.5 m to the side after a
  made basket; the inbounder stands 0.5 m outside the line.
- Rules (`rules.ts`): shot clock 24 s, 14 s after an offensive rebound off the rim [29, 50]; eight seconds [28]; points 2 / 3 / 1.
  `assumption:` four quarters of 180 s, overtime 90 s; target game 21, win by 2, cap 25; no jump ball (a coin, then the teams take
  turns starting periods); a defender's deflection restarts the eight seconds.
- Roles (`roles.ts`): arc spots 7.7 m from the rim, wings at 0.72 rad; corner 6.95 m out and 0.4 m up; dunker spot 2.2 m out and
  0.5 m up; wide lanes 1.9 m inside the sideline; runners 7 m ahead of the ball, the trailer 3.5 m behind; the break ends 9 m from
  the rim; the ball is picked up 9.5 m out; the rim protector stands 1.6 m off the rim; goal side is 0.5 m; a defender stands 1.2 m
  off his man toward the rim.
- Server: room cap 10 and party cap 10 for 5-on-5 only; pickup queue ten humans, 45 s before bots fill (`assumption:`).
- The sim's stand-ins (`fiveSim.ts` `SIM`): run 4.0 m/s, bringing it up 4.4, the break 5.4; pass 14 m/s; shot flight 0.55 s + 0.06 s
  a metre, 0.3 s at the rim; 92 % of misses touch the rim; the board lands 0.8–3.4 m from the rim and a defender's position counts
  1.6×; a fast break is a possession won live, under 8 s old, with at most two defenders back; the poke every 0.6–1.6 s inside
  1.6 m at 50 %; the contest's jump 0.22 s after the gather inside 2.4 m; the centre drops when his man is 4.5 m or more from the
  rim; the throw-in is met 4 m infield and thrown by 2.5 s; a dead ball not in play after 12 s counts as a soft lock.
