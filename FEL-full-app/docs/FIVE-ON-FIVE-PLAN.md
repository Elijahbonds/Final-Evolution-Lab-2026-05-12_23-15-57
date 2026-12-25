# 5-on-5 — the plan, and what exists after slice 1 (2026-12-25)

Owner, 2026-12-25: 5-on-5 full-court basketball, online first, ten humans the goal. The game named in the request is a quality bar
only; nothing of it is copied. Decisions are in `docs/OWNER-DECISIONS.md` ("Basketball courts and 5-on-5").

**Nothing in this slice is visible to a player, and nothing is live.** There is no 5-on-5 mode, page or menu entry. The game server
(netd) has not been redeployed; until the owner redeploys it and switches it on, every room and party is six, as today.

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

1. **Redeploy netd and raise its cap to ten** (deploy it, then start it with `NETD_FIVE_ON=1`).
2. **A server that runs the game, or keep one player's page running it.** Today the page that runs the game can cheat, and ten
   strangers make that matter more than six friends did. A server-run game is a larger build and a running cost.
3. **Game length.** Assumed for now: four 3-minute quarters, 90-second overtime; or first to 21, win by two, capped at 25.
4. **Fouls and free throws.** Not built. How many fouls, a team bonus or not, real free throws or points awarded.
5. **Positions.** Assumed: a player picks PG / SG / SF / PF / C and it only sets where they stand. Whether a position changes a
   player's ratings or body is open.
6. **Rewards and ranking** for 5-on-5.
7. **The place's name.**
8. **What phones get** if the real mode does not fit: ten fit in this measurement, but the gym and four more brains are not in it.
   The choices would be fewer watchers, simpler far bodies, or 5-on-5 on tablets and desktops only.
9. **Voice in a ten-person party:** allow it, cap how many can talk, or text and quick chat only.
10. **The pickup queue's wait** before bots fill a 5-on-5 game. Assumed: 45 seconds.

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
