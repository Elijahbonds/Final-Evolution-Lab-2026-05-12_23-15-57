# Hand-off: lane lock-swarm (2026-12-28)

**Later on 2026-12-29 (owner):** `combat.swarm`, `swarmRoles` and `hordeTurns` ship 0, built; the lock, its view, the arrow and the KO burst stay on (`docs/OWNER-DECISIONS.md`, "Karate Endless").

The owner: "Better lock on mechanics", "Better swarm of enemies mechanics". Adventure first (yard, story), then The Hundred. Branch
`lane/lock-swarm`, port 4006, cut from finish-release at `40b994c0b`. Rules: CLAUDE.md, `docs/AGENT-OPERATING-RULES.md`, `docs/LANES.md`,
`docs/OWNER-DECISIONS.md`.

## Hand-in 3, 2026-12-29: switched on
**Take the sha named in the next line once it is there; until then this is being checked on GitHub.**
The owner said yes (`docs/OWNER-DECISIONS.md`, 2026-12-29, item 3). On, default and panel row together: `combat.lockAim`, `lockCam`, `swarm`,
`swarmRoles`, `edgeWarn`, `hordeTurns`, `koBurst`. `combat.lockFeet` stays 0. Built on `lane/join-15` (merged up to `cf3bb3698`). "Shipped" below
is `main` at `c4ec84485`; what follows supersedes the crowd numbers of hand-in 2.

**Found by switching on, and repaired**
- The soft aim (whom a spell would go to while nothing is locked) sat in the lock's own field. So the partner started fights with enemies that
  had noticed nobody, a guard could cover the wrong side, and the HUD named a target nobody chose. It is a field of its own now
  (`softAim`), read by spells and its thin ring only. After a knock-out the lock goes only to one already in the fight. A rim or a light gets no ring.
- The ring, arrows and marks were made at their first use, in the middle of a fight; they are made as the place loads.

**Difficulty again, on the new strikes and dodges** (bars lost per 100 dealt, seeds never used for tuning, 360 a cell at 3, 96 at 8 and 10):

| Enemies | Alone: shipped > now | With the partner: shipped > now |
|---|---|---|
| 3 | 0.12 > 0.11 (-13%) | 0.05 > 0.05 (-1%) |
| 8 | 1.71 > 1.63 (-5%) | 1.04 > 0.95 (-9%) |
| 10 | 1.94 > 2.12 (+9%) | 1.29 > 1.24 (-4%) |

Error about 3 to 4%. The strikes and dodges alone, crowd off, had made 8 and 10 enemies 10 to 17% harder. Three alone is a hundredth of one health bar;
both win every fight. Ten alone read +5, +8, +9 and +20% on four ranges of seeds.
FLAG, new crowd numbers (`swarmTuning.ts`): turns 3 / 5 / 6 > **3 / 5 / 3 / 6** from 3 / 6 / 10 / 14 enemies; extra bodies in a rush 1 > **0**; one you
walk up to answers after 0.35 > **0.6 s**; a group under six moves x1 > **x1.15**.

**Held**
- Phone tier, 20 enemies, seven rounds in turn, ms a frame p50 / p95: shipped 4.2 / 6.6, now 3.9 / 6.2 (the processor's share, on this computer).
- Chapter 2 played to its end card in the running game on the phone profile (`ch2-rig JOB=play`), no failure; headless, Chapter 1 and then 2 in one
  session, every beat. The Downpour filmed at normal speed: you and the boss both in the picture in every sample.
- The Hundred, waves 5 and 9, two seeds: blows on one beat 23 to 68 > 0; clean hits standing 28 to 34 > 25 to 31, fighting 0 to 5 > 0 to 2.

**Tests changed** (nothing loosened): "ships off" ones say on. The fingerprints that prove pass 17 off are played with the lock and the crowd at 0 and keep their
numbers. `sim.test` counts the defence verbs over four seeds and asks for three kinds, not two in one seed. The token test covers turns on and off.
**Not checked:** a real phone, a real pad, by ear. Item 1 of the phase 3 table below (`combat.feel`'s yellow egg) is still open, and so are the clips for `lockFeet`.

## Hand-in 2, 2026-12-28 (late): every switch filmed, balanced and measured; which to turn on
CI: **green at `bdb18929`** (type-check, lint, unit tests, headless suites, build): take this sha, it holds hand-in 1 as well, and all new behaviour
is at 0. `c735cd55` was cancelled by the job's 75 minute limit (the runner took 66 minutes to reach the type check), not by the code.
Films: `docs/handoff/lock-swarm-film/` 1 to 5 (game characters only; the yard's enemies are its stand-in bodies).

**What a player notices with the switches on.** The lock takes the enemy you push the stick at, goes on to the next after a knock-out (to one you
can hit, not a flyer overhead), and the view keeps you both in the picture, also against a wall, where today the wall fills the whole screen for
seconds. Enemies come in turns from all sides, call before they rush, and a red arrow shows one about to strike from outside the picture.

| Measured | Today | New |
|---|---|---|
| You and the enemy both in the picture, circling at 3 to 16 m, wide / upright | 78% / 50% over all distances | 100% / 100% |
| the same with the back to a wall and the enemy 22 m off | 0% / 0% in the first version | 32% / 0% (the enemy always is) |
| Bars lost per 100 dealt, 72 fresh seeds a cell: 8 enemies alone / with partner | 1.79 / 0.96 | 1.66 / 0.84 (-7% / -12%) |
| the same, 10 enemies | 2.00 / 1.24 | 2.30 / 1.26 (+15% / +1%) |
| the same, 3 enemies | 0.11 | 0.10 (both win every fight) |
| Enemies inside each other, 8 / 10 | 32% / 65% of the time | 2% / 3% |
| Step of the whole simulation, ms, 10 / 20 enemies (five rounds) | 0.018 / 0.030 | 0.023 / 0.037; repairs alone 0.019 / 0.032 |
| Phone tier, 20 enemies, ms a frame p50 / p95 (five rounds) | 5.2 / 7.5 | 4.3 / 6.6; repairs alone 4.8 / 7.2 |
| The Hundred, waves 1 / 5 / 9, 25 s standing: wind-ups on one beat | 2-3 / 27-36 / 60-63 | 0 / 0-1 / 0-1 |
| the same: bodies within 1.8 m | 5 / 9 / 9 | 3 / 5 / 8 |
| the same: clean hits taken standing / fighting | 22-32 / 0-2 | 22-31 / 0-2 |
| the same: a stunned or grabbed fighter still holding its turn | (no turns) | 0 frames |

FLAG on difficulty: the mean of the four cells is -1%, but two of them (10 alone +15%, 8 with the partner -12%) are just outside "about 10
percent", with an error of about 5. They pull opposite ways, so no one number closes both. The bots press the lock themselves, so the automatic
hand-over is in no bot number. The phone's time is the processor's share, on this computer, without a phone's graphics chip.
FLAG, new numbers behind the knobs: turns 3/5/6, throwers 1/2, rush +1, gap 0.3 s (`swarmTuning.ts`); one overhead counts 8 m further
(`LOCK.aim.highM`); against a wall the eye swings up to 1.25 rad (0.35 upright), keeps 1.8 m off the body and the lens opens by up to 0.36 rad
(`LOCK_CAM`); three arrows at most, two on an upright screen, the most urgent.
Tests changed: two fingerprints in `winConditions.test` taken again, by the way that test says; with the bodies' push at 0 the old ones return.

### Which switches to turn on (recommendation; the owner decides after the films)
| Switch | Say | Why |
|---|---|---|
| `combat.lockAim`, `combat.lockCam` | on | The largest gain here; film 1 and 2 |
| `combat.swarm`, `combat.edgeWarn` | on, together | Film 3 and 5; the arrows are what makes attacks from behind fair |
| `combat.hordeTurns` | on | Same difficulty, no more two or three blows on one beat; film 4 |
| `combat.swarmRoles` | on with the crowd | Balanced and filmed only together with it |
| `combat.lockFeet` | wait | It needs the clips below; until then a turned jog and the slow shuffle stand in |
| `combat.feel` (phase 3) | on, after one repair | Ground marks in the attack's true shape read far better than today's full discs. But its flash wraps the enemy in a plain yellow egg: fit it to the body first |
| `combat.koBurst` (phase 3) | on | Fallen enemies clear away in light instead of lying in a crowded fight |
| `combat.lockHud` (phase 3) | see it first | The reticle is fine on film; the distance and combo text live in the page, which this rig does not draw |
| `combat.bars`, `combat.react` (phase 3) | leave off | The Adventure already has the shared bars (`combat.supersAdventure` 1); the extra sparks add little in a crowd |
| `combat.energy`, `combat.cutins` | not judged | Another way to use the heavy button: open-fire and fight-moves territory |
| `advWin.knockback` (waves) | can go on | Difficulty -3% / -2% at 8 / 10 |
| `advWin.posture`, `advWin.shield` (waves) | leave off for crowds | On top of the new crowd +8% / +10% and +7% / +23%; made for bosses and arenas, judge them there |

### For lane/fight-moves: the clips the locked footwork is missing
All with the chest and guard on the enemy, in place (no travel in the clip), looping, feet planted at the speed given:
1. Fast side run to the LEFT: **4.5 m/s** (used from about 2.4 up to 4.5). Never a crossed-leg stumble: hips may open up to 60 degrees.
2. Fast side run to the RIGHT: **4.5 m/s**, its own clip, not a mirror that swaps the lead hand.
3. Fast back run: **3.9 m/s** (used from about 2.5 up to 3.9).
4. An upper-body twist, additive, from 60 degrees left to 60 degrees right, that keeps the chest on the enemy while the hips turn.
Now stand in: `karate_shuffle_left` / `_right` (1.7 m/s), `karate_guard_step` backwards (1.95 m/s), and the jog with turned hips.

### Not done, not checked
- A real phone, a real pad, sound by ear, the story's own fights on film (the yard and The Hundred were filmed).
- Big monsters lockable at more than one spot (bosses' weak points already are); a smaller reticle.
- In The Hundred one fighter may wait up to 19 s at wave 5 before it strikes (10 s today); every one of them does.
- The dive and wind-up of a flyer right above the player shows as an arrow at the top edge: seen on film, not judged by a player.

### Questions only the owner can answer
None open: answered 2026-12-29.

## Hand-in 1, 2026-12-28: the repairs, green at `72503357`
CI: check green (type-check, lint, unit tests, headless suites, build). Take this sha for the next version; every new behaviour in it is behind a
knob at 0. What a player notices, nothing to switch on:
- Locked on, the stick held sideways walks round the enemy (4.0 m > 5.0 m after 4 s); before, it ran off in a line (4 m > 21.7 m).
- A fresh lock takes the enemy, not the harmless light floating nearer (0 of 60 > 60 of 60).
- A keyboard can pass the lock: **U = the one on the left, O = the one on the right** (either side of I, heavy). Also in the battle royale.
- Enemies no longer stand inside each other: 33% > 3% of the time with 8, 62% > 4% with 10. A boss is never pushed; the others give way.
- A story enemy never appears within 4.5 m of the player, a fighter of The Hundred never within 3.5 m.
Difficulty with the repairs alone, 48 seeds a cell, against the tree before the lane: +1% (8 and 10 enemies, alone), +4% / +3% (with the partner),
error about 5%: unchanged.
Tests changed: `sim.test` plays seed 10 instead of 9, no assertion touched (bodies keeping apart moved every seed's fight; one seed in 16 has no
block, dodge or parry in its minute, before the lane and after). Not checked: a real phone, a real pad.

**For lane/open-fire's move list** (`host/moveSheet.ts`; your row said Z · X for keys): group LOCK ON, name `Next foe`, pad `FLICK R STICK`,
keys `U · O`, touch `FLICK R STICK`. `Look round` keeps Z · X. Checked free against the shared key map, 1-4, Z / X, the city's M and the P overlay.
When the branches meet: your `bindAdventureKeys` replaces the mode's own `onKey`; `lockKey(mapper, ev)` (`host/inputMap.ts`) must still be called
first, or U / O go quiet: `lockSwarm.test` fails if either mode stops calling it. Z / X at 0.85 also cross the 0.7 flick, so turning the camera
while locked passes the lock too: 0.6 would keep the two apart.

## The task as the coordinator gave it (short)
1. Measure with scripted fights of 1, 3, 8 and the largest wave. 2. Make lock-on and crowds better. 3. Reuse phase 3 combat's switches and the
waves' code, say which to turn on; difficulty about as today unless flagged, bot fights before and after for all tiers; no allocation per frame;
phone frame time never worse than today at the largest wave. The chapter bosses keep their patterns; monster models are monster-bar's.
Repairs ship on with a test that fails without them. New behaviour sits behind knobs at 0 until the owner has seen a film, today beside new.
Hand in small green pieces with films from the game camera and a top-down plot of where the crowd stands over time (dataviz skill first).

## Findings, measured headless on the real host and the real camera director
| What | Today | After the repairs (on) | With the new knobs |
|---|---|---|---|
| Fresh lock takes the enemy the stick is pushed at (60 crowds of 8) | 18% | 18% | 100% |
| Real enemy at 9 m before a harmless light at 5 m | 0% | 100% | 100% |
| Knock-out: lock on the next enemy | never | never | 0.20 s |
| Behind a wall: lost / taken back | 1.8 s / never | same | 1.8 s / at about 3 s when seen |
| Stick held right 4 s on an enemy at 4.0 m | runs off to 21.7 m | 5.0 m, 304 degrees round | same |
| View swing on a flick, mean (worst) | 46 (65) degrees | same | 18 mean |
| Fastest view turn | up to 19-21 rad/s | same | 3.5-5.5 rad/s |
| Player and target both in the picture, wide / upright | 78-82% / 50-69% | same | 98-100%; 0% in one scene: player's back to a wall, enemy 22 m away |
| Jump sideways: facing off the target | 38-39 degrees | same | 0 |
| Keyboard switches target | no way to | U / O | U / O |
| Enemies inside each other, 8 / 10 / 20 of them (12-bar fights) | 24-39 / 66-73 / 98% | 3 / 4 / 15% | same |
| Hits nobody could have seen, 8 and 10 | 5-13% | same | 2-5% (combat.swarm alone, 10 seeds) |
| Bars lost per 100 dealt, 8 (bots new/steady/good) | 1.64/1.76/1.24 | same | swarm alone 1.76/1.26/1.45; all knobs 1.18/1.05/0.74 |
| the same, 10 | 2.24/2.12/1.58 | same | swarm alone 1.96/1.41/1.41; all knobs 1.42/1.50/1.10 |

FLAG: with every knob on the crowd is easier than today (see the last two rows). It must be rebalanced or the owner told.
Bots never win against 8 or more, today or new, with or without the partner; 1 and 3 they win with the partner. The Adventure has no difficulty
tiers; the hook is `swarm.tier` (nothing sets it).

The Hundred (`HordeTurns.test.ts`: the rules in a small simulation, NOT the running mode), knob 0 > 1, waves 1 / 5 / 9: bodies within 1.8 m of the
hero 8/12/12 > 4/6/10; wind-ups starting within 0.1 s of another 14/90/92 > 0; clean hits on a hero who only stands there, 40 s, 37/30/55 > 37/49/52.
FLAG: at wave 5 that is more, because today the pack strikes in step and most of it is wasted in the hurt window.

Simulation cost (`cost.ts`, one run each, on a machine under heavy load, so weak): 10 enemies p50 / p95 ms and kB a step: before the lane
0.036 / 0.117 / 20.9, repairs 0.039 / 0.132 / 20.5, all knobs 0.084 / 0.280 / 31.1. 20 enemies: before 0.090 / 0.312 / 32.9, repairs
0.067 / 0.235 / 33.3, all knobs 0.122 / 0.479 / 35.7. FLAG: all knobs about double the sim step at 10 and allocate about 10 kB more a step: breaks "no
allocation per frame" until found. Suspects: `tendAim` / `lockCandidates` in `combat/index.ts` (askOf objects), then `SwarmDirector.step`.
Phone frame time in the browser has not been measured at all.

## Done
- Repairs, on, with tests: stick circles a locked enemy (`adventure/host/stickBasis.ts`); harmless lights last (`LOCK.harmlessM` 0 > 10);
  U / O on the keyboard; bodies keep apart (`roomPass` in `combat/swarm.ts`); a story enemy never appears within 4.5 m of the player
  (`world/story/spawnSpot.ts`); a horde fighter never within 3.5 m; the horde's attacker count builds no array.
- Seven knobs, all 0, group "Combat · lock and crowds": `combat.lockAim`, `lockCam`, `lockFeet`, `swarm`, `swarmRoles`, `edgeWarn`, `hordeTurns`.
  What each does: `docs/FEEL-PANEL.md`. Tuned numbers: `combat/swarmTuning.ts`, `combat/tuning.ts` LOCK, `host/lockCam.ts` LOCK_CAM,
  `movement/lockFeet.ts` LOCK_FEET (side pace 6 > 4.5 m/s, back 6 > 3.9), `core/HordeTurns.ts`.

## Decisions and rules from the coordinator
Files: this lane owns `adventure/combat/{lock,lockHud}.ts`, the lock camera, monsters' turn-taking, spacing, spawning, horde modes. Shared:
`adventure/combat/{index,tuning,view}.ts` (short marked edits). Other lanes' files only by small lines marked `lane/lock-swarm`. Push this branch only; no PR,
main, deploy, dependency or schema. Big suites run on GitHub by pushing. No other commercial game named anywhere. Merge, never rebase.

## Files touched outside the lane, and why
- `modes/AdventureMode.ts` (open-fire): stick basis, U / O, the lock camera round the director in both syncs, two sound lines.
- `adventure/host/inputMap.ts` (open-fire): `lockKey` and the controls sheet's line.
- `adventure/movement/{index,view}.ts`: locked pace, facing, footwork, hips. `adventure/audio/storySfx.ts`: `swarm()` sounds.
- `adventure/combat/{index,view,tuning}.ts`, `combat/monsters/brain.ts`, `world/story/runtime.ts`, `modes/KarateEndlessMode.ts`, `lib/feel-panel/knobs.ts` (+ test).

## Run the probes (from FEL-full-app)
- `npx tsx scripts/probes/lock-swarm/lock.ts [knob=1 ...]` and `.../fights.ts [knob=1 ...] [seeds=] [pool=12] [partner=0|1] [only=8,10]`;
  `N="8 10" S=10 bash scripts/probes/lock-swarm/try.sh combat.swarm=1`; `node --expose-gc --import tsx scripts/probes/lock-swarm/cost.ts n=20 [knob=1 ...]`.
- Difficulty with error bars: `node scripts/probes/lock-swarm/balance.mjs seeds=48 partner=0 -- today=<tree> "new=.:combat.swarm=1,..."`; try a crowd
  number with `S.turns=3/5/6`. "today" is a tree made by `bash scripts/probes/lock-swarm/today-tree.sh <dir>`. Who allocates: `alloc.ts`; the step: `cost.sh`.
- Film: `JOB=bundle APPDIR=<tree> SITE=<siteA>` and the same for this app, then `JOB=film OUT=<dir> PUBLIC=$PWD SIDES='today=<siteA>={};new=<siteB>={"combat.lockAim":1}'`
  before `npx tsx scripts/probes/lock-swarm/film.mts` (TAKES circle,pick,behind,wall,side,crowd; W= H=; TAG=). `JOB=horde WAVES=5 BOT=stand,fight` is
  The Hundred (EVERY= takes pictures, without it only numbers), `JOB=time` the frame time. From above: `track.ts` twice, then `plot.mjs`.

## Traps met
- `feel()` must be called with the literal id or the knob test says the knob is never read; every `feelNum` reader needs a registered row.
- Health multipliers on the player do nothing: stats recompute the maximum; the rig tops the bar up and counts what was lost instead.
- `karate_idle_stance` is only an alias of `guard`; `REAL_CLIPS` holds the real names.
- The simulation's `inPicture` agrees with the real camera on 253 of 254 wind-ups, so off-screen numbers can be trusted.
- One or two enemies must fight exactly as before with `combat.swarm` on (assumption: a crowd starts at three); a test holds it.
- A soft lock also steers the partner (`partner/brain.ts` reads `player.lock`) and homing.

## Questions open
- For fight-moves / anim-wiring: no authored fast side run (4-5 m/s, left and right), no fast back run, no upper-body twist that keeps the chest on
  the enemy while the hips turn. `lockFeet` uses the karate shuffles and a turned jog for now.

## The tables as measured before the lane
```
pick: the enemy the stick is pushed at (60 crowds of 8)                    18%
pick: with no push, one that is on the screen                              100%
pick: the one winding up beside you, not its idle neighbour                100%
pick: a real enemy at 9 m rather than a harmless light at 5 m              0%
switch: a flick goes to the next one on that side of the screen            97% of 77
switch: how far the view swings, degrees (mean / worst)                    46 / 65
defeated: seconds until the lock is on the next enemy                      never (the lock is dropped)
defeated: fastest view turn after it, rad/s; camera rigs used              3.6; lock > follow
behind a wall: lost after / taken back when it is seen again               1.8 s / never by itself
circling: stick held right 4 s: distance to the target, start > end, m     4.0 > 21.7; went round 99 deg; facing off by 0 deg; locked true
circling: stick held left and forward 4 s: distance to the target, start > end, m 4.0 > 21.0; went round 106 deg; facing off by 0 deg; locked true
circling: stick held back 4 s: distance to the target, start > end, m      4.0 > 26.8; went round 16 deg; facing off by 10 deg; locked false
jump sideways while locked: facing off the target by                       39 deg
camera (wide 16:9): player and target both in the picture                  78% (target 97%); frames with the eye in a wall 22
camera (phone upright 9:19): player and target both in the picture         50% (target 62%); frames with the eye in a wall 22
view: R stick held at 60% for 1.2 s while locked turns the view by         106 deg

knobs: none (as shipped) · 6 fights a row · partner false · health x12 (hp lost is in whole normal bars)
foes bot     won   sec  hp lost hits unseen surprise | at once max avg | inside idle longest still arc  line | lock both target maxturn rad/s jerk against | s to relock | 2+ hit
  1  new     100%   17.3  135%    5.7    0%    0%   |      1   0.45 |    0%    4%    1.0    0%    0% |  100%  100%  100%   2.95  0.045    0% |   0.00 |    0.0
  1  steady  100%   14.2   73%    3.2    0%    0%   |      1   0.41 |    0%    3%    0.9    0%    0% |  100%  100%  100%   2.73  0.039    0% |   0.00 |    0.0
  1  good    100%   11.2   49%    2.0    0%    0%   |      1   0.37 |    0%    2%    0.9    0%    0% |  100%  100%  100%   2.59  0.031    0% |   0.00 |    0.0
  3  new     100%   10.6   15%    2.8    0%    0%   |      3   0.37 |    4%    0%    0.4   23%    1% |  100%  100%  100%  16.65  0.081    0% |   0.02 |    0.3
  3  steady  100%   12.1   12%    2.0    0%    0%   |      2   0.30 |    1%    0%    0.4   23%    1% |  100%  100%  100%  15.10  0.074    0% |   0.02 |    0.2
  3  good    100%    9.4    8%    1.3    0%    0%   |      2   0.28 |    0%    0%    0.4   21%    6% |   99%  100%  100%   9.25  0.070    0% |   0.02 |    0.3
  8  new       0%   90.0  766%   66.3    7%    7%   |      3   1.15 |   39%    7%    2.8   41%    4% |  100%  100%  100%  14.39  0.056    0% |   0.03 |    1.3
  8  steady    0%   90.0  633%   55.0    7%    7%   |      3   1.09 |   26%    5%    2.3   41%    3% |  100%  100%  100%  12.65  0.075    0% |   0.03 |    2.2
  8  good     17%   88.9  519%   42.5    9%    9%   |      3   0.99 |   24%    5%    2.5   40%    5% |  100%  100%  100%  16.96  0.072    0% |   0.03 |    1.8
 10  new       0%   85.4 1125%   80.2   11%   11%   |      3   1.60 |   73%    8%    3.6   47%    2% |  100%  100%  100%  18.81  0.061    0% |   0.02 |    2.2
 10  steady    0%   90.0 1014%   71.7   11%   11%   |      3   1.55 |   66%    8%    4.1   48%    1% |  100%  100%  100%  12.02  0.061    0% |   0.02 |    2.2
 10  good      0%   90.0  894%   62.2   11%   11%   |      3   1.52 |   66%    7%    3.6   47%    2% |  100%  100%  100%  11.67  0.079    0% |   0.01 |    2.2
 20  new       0%   90.0 1005%   91.3   14%   14%   |      3   1.72 |   98%   19%    7.7   58%    0% |  100%  100%  100%  15.90  0.057    0% |   0.01 |    2.8
 20  steady    0%   89.4  930%   77.3   12%   12%   |      3   1.69 |   99%   17%    7.6   57%    0% |  100%  100%  100%  10.35  0.068    0% |   0.01 |    2.7
 20  good      0%   90.0  880%   74.7   15%   15%   |      3   1.67 |   83%   17%    6.8   57%    0% |  100%  100%  100%  13.63  0.067    0% |   0.01 |    5.0

knobs: none (as shipped) · 8 fights a row · partner true
foes bot     won   sec  hp lost hits unseen surprise | at once max avg | inside idle longest still arc  line | lock both target maxturn rad/s jerk against | s to relock | 2+ hit
  1  new     100%    7.6   26%    1.4    0%    0%   |      1   0.29 |    0%    1%    0.8    0%    0% |  100%  100%  100%   2.51  0.047    0% |   0.00 |    0.0
  1  steady  100%    6.3   10%    0.5    0%    0%   |      1   0.24 |    0%    0%    0.4    0%    0% |  100%  100%  100%   2.57  0.045    0% |   0.00 |    0.0
  1  good    100%    6.8   20%    1.0    0%    0%   |      1   0.27 |    0%    0%    0.6    0%    0% |  100%  100%  100%   2.79  0.051    0% |   0.00 |    0.0
  3  new     100%    5.8    4%    0.5    0%    0%   |      2   0.15 |    2%    0%    0.3   24%    4% |   99%   99%   99%  19.17  0.173    1% |   0.02 |    0.3
  3  steady  100%    5.4    0%    0.0    0%    0%   |      2   0.14 |    1%    0%    0.3   24%    4% |   99%   99%   99%  20.87  0.217    0% |   0.03 |    0.3
  3  good    100%    5.2    2%    0.3    0%    0%   |      2   0.12 |    1%    0%    0.3   24%    4% |   99%  100%  100%  14.50  0.214    0% |   0.03 |    0.1
  8  new       0%   15.3  107%   10.0    9%    9%   |      4   1.47 |   52%    3%    1.2   46%    2% |  100%  100%  100%  11.92  0.109    0% |   0.02 |    0.4
  8  steady    0%   11.9  105%    9.0    6%    6%   |      5   1.55 |   59%    3%    1.5   48%    2% |  100%  100%  100%  15.70  0.096    0% |   0.03 |    0.3
  8  good      0%   11.8  106%    9.5    8%    8%   |      4   1.54 |   46%    3%    1.3   44%    4% |   99%  100%  100%   9.34  0.087    0% |   0.04 |    0.9
 10  new       0%   12.1  104%    8.5    3%    3%   |      5   1.75 |   73%    4%    1.7   51%    1% |  100%  100%  100%  10.33  0.066    0% |   0.03 |    0.1
 10  steady    0%   14.3  106%    8.6    7%    7%   |      5   1.74 |   72%    4%    1.6   52%    0% |  100%  100%  100%  16.44  0.066    0% |   0.02 |    0.0
 10  good      0%   12.9  105%    7.9    3%    3%   |      4   1.71 |   80%    4%    1.4   48%    3% |   99%  100%  100%  11.91  0.083    0% |   0.05 |    0.3
 20  new       0%   11.4  106%   10.0    5%    5%   |      6   2.08 |   98%    9%    3.3   60%    0% |  100%  100%  100%  12.72  0.094    0% |   0.02 |    0.4
 20  steady    0%   10.6  104%    8.0   11%   11%   |      6   1.98 |   99%    8%    2.4   59%    0% |  100%  100%  100%   9.38  0.076    0% |   0.02 |    0.5
 20  good      0%   11.8  108%    9.8    8%    8%   |      5   2.01 |   99%    9%    3.3   62%    0% |  100%  100%  100%  14.13  0.077    0% |   0.02 |    0.5
```
