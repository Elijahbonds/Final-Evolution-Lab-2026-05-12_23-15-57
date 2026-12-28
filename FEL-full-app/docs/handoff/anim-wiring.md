# Hand-off: lane/anim-wiring

## DONE (2026-12-28). What is left, and why

**Sha:** the commit that carries this file: hand-ins 1 and 2 (both GREEN on CI), the latest finish-release, and the guard widened to every screen.
**CI:** running on this commit. Local: tsc clean, 238 headless suites green (11 database suites need CI), the guard 11 of 11.

- **The film is complete** for the football, sprint, net sports, fights, hoops charge, derby (home run and robbed), penalties (goal, keeper), Carnival, golf (out of bounds, springboard), baseball and Tiebreak. The end of a won board run was filmed in skate and surf: both arms go up. Not filmed: a holed putt (the bot never holed one; it plays the same two clips as the home run and the derby).
- **Karate VS snaps are closed:** rival 105 to 28 degrees, frames 69 to 23; hero 62 to 25.
- **1v1 and 3v3 snaps:** `anim.fadeKeepAll` helps (4 seeds a mode: turns over 60 degrees 63 to 50 in 1v1, 97 to 78 in 3v3). The rest are arms coming down from overhead, where the plain blend flips half way round (up to 177 degrees). The karate hero's blend (`anim.inertial` 1) was measured on the same seeds: 48 and 60, but with new snaps of its own at the dribble's hand changes. **Recommendation: leave hoops as it is**; the cure is clip work on the hand-up (motion-clips).
- **The guard** (`clipScope.test.ts`) reads lib/babylon, lib/adventure, components and app: profile, Closet, creator and library ask only for clips that exist. Those screens were read, not run in the probe.
- **Left to their owners:** workout stages (workout-moves), creatures (monster-bar), the Adventure's fight clips and its hero's blend (fight-moves, open-fire), dunk landings (rig-bar), `football_mc_run`'s low foot (motion-clips).
- **For the owner, nothing to decide now.** Kept and listed, as asked: the two unused trees `anim/soccerTree.ts` and `anim/tennisTree.ts`; the unused clips `freerun_tuck`, `prop_dubble_kneel`, `prop_row_crouch`.

---

## HAND-IN 2 (2026-12-28): every mode measured, and what that found

**Sha:** the commit that carries this file (it contains hand-in 1). **CI:** GREEN on `8404dc2e7`.

### What a player notices
- **Venice and the city:** the people shooting on the courts run to the next spot and catch the ball. They asked for a clip nobody ever made and glided there in a karate guard. This is in the game today, and it was the only missing clip in any mode.
- **Penalties:** the keeper runs off his line (he glided 3 m in his crouch).
- **Skate, snow, surf:** a won run ends with both arms up; any other end stands the rider up out of the ride crouch. Before, he froze.
- **Boards:** the hand comes off the deck smoothly at a landing (one frame turned the arm 151 degrees; now 46 at most).
- **Tiebreak:** a point lost on a swing shows the swing, then the drop (this lane's first version cut the swing at once).
- **Football:** the lead blockers run back to their marks between plays.

### Measured now (18 s each, 14 s for the Adventure): 0 missing, 0 refused, 0 bodies running on the spot in all of them
derby, baseball, penalties, golf, Tiebreak, Carnival, Who Scene It, Brain Brawl, Mixed Combat, skateboard, snowboard, surf, Big Air, Venice, city, coast, Sanctuary, Adventure, Adventure BR.
Not run: kart and aero (seated by design), profile, Closet, workout stages, creatures.

### New numbers, all visual: `LET_GO_SEC` 0.18 (the grab hand), `board_win` 1.5 s. No knob, speed or timing window changed.

### Tests
- Changed: `hubPass.test.ts` pinned the missing name; it now checks that every name the courts play is a real clip.
- New: `BoardTrickLayer.letGo`, the board run's end in `board-anim-tests`, and the guard reads clip names given through a variable (it fails with the old name put back).

### Corrections to the first agent's table
The probe counted a jump to a new spot and a slowing body as speed. Measured properly: football's sliding opponents and most of 3v3's were not sliding; what was real is fixed (3v3 102 to 24 frames by the first correction, tenths of a second left as a body stops).

### Not checked
- The snowboard film lost its rider: numbers only.

### Recommendations (feel or other lanes, not done)
- Football defenders are moved every fourth frame (15 a second) by `MobPool`'s stagger; `everyFrame` exists and the karate horde uses it. Worth a look on a film.
- The Adventure's hero turns an arm 122 degrees in one frame from take-off into the leap (plain blend); the karate hero's blend would help (open-fire's file).

---

## HAND-IN 1 (2026-12-28, second agent): ready for the next version

**Sha:** the commit that carries this file. **CI:** GREEN on `d97b765c8` (36,433 unit tests, 248 suites with the database ones, production build).
**Film:** `docs/handoff/anim-wiring-film/` (five sheets; orange row = today, green row = new, same body, same frames, same dice).

**Do not ship this lane without this hand-in.** The first three commits (087a05ff, cf8f8a7c, 0e1ad225) had two faults that only the film showed: both
sprinters ran the race waist-deep in the track after the new blocks, and a runner who span out of the new slide was knee-deep in the turf. Both are fixed here.

### What a player notices
- **Nobody sinks into the floor.** Showdown and Duel do it in the game today: after a big hit the fighter stood up to the knees in the arena.
- **Fewer snaps.** Karate opponents no longer jerk between guard and step; a body that changes its mind mid-move blends instead of flashing upright.
- **Football:** hands go up for the kick and the ball is tucked; the slide is a slide; a blocker drives his man on churning legs; TRUCK lowers the shoulder; the slingshot throws the body forward.
- **Sprint:** both runners get down in the blocks, a doubled step is a stumble, the dip is a dip, the beaten runner's head drops.
- **Tennis, volleyball:** the serve goes up with the toss, their racket and hands meet the ball, there is a backhand, a bump and a set, and a point is answered.
- **Showdown, Duel:** a parried attacker reels on his feet (he fell for a tenth of a second and got up).
- **1v1, 3v3:** taking the charge is a planted body; a man who sets off no longer glides on standing legs.
- **Golf, derby, baseball, penalties:** the springboard is a jump, a robbed or struck-out batter's head drops, their kicker celebrates (today that kicker stands frozen with a leg in the air).

### Numbers (`run.ts`, seed 1, 20 to 25 s; before = 40b994c0b, the game today)
| | before | after |
|---|---|---|
| Frames with a foot or knee over 12 cm in the floor: Duel hero / rival (of 1,200) | 315 / 128 | 4 / 8 |
| the same, Showdown hero / rival (of 1,200) | 138 / 261 | 2 / 15 |
| the same, Karate hero (of 1,500) / opponents (of 19,753) | 158 / 856 | 14 / 226 (lying down) |
| Karate opponents: largest one-frame turn at a clip change | 107 deg | 37 deg |
| Karate opponents: frames with a turn over 24 deg / sliding in the guard | 339 / 102 | 132 / 0 |
| Duel rival: largest one-frame turn | 169 deg | 44 deg |
| 3v3 bodies: frames sliding on standing legs (of 15,000) | 102 | 24 |

3v3 after the first clip change plays a different game than before (the ball leaves a hand that is somewhere else), so its pop counts are not compared.
Football's captured opponent run (`football_mc_run`) puts a foot 12 cm or more in the turf in 750 of 6,000 frames, before and after: the clip itself (not this lane's).
### Switches and new numbers (all ON, as repairs)
- New knob `anim.fadeKeepAll` 1 (0 = the old blend exactly). The opponents' blend follows the hero's existing `anim.inertialModesOn`.
- New, visual only: `STAND_LEAVE_MPS` 1.2 (hoops), `SHOVED_STEP_MPS` 1.0 (karate), `REEL_SEC` 0.75 (parry). No speed, damage, timing window or camera changed.
- **Flag, owner-tuned:** `STAND_LEAVE_MPS` is an exception to the hoops minimum hold (`hoops.minHoldSec` 0.22, unchanged): only a man in a standing loop who already moves over 1.2 m/s skips it.
- Cost: a cut-short blend keeps a third clip for up to its fade (0.3 s at most). `assumption:` within the phone budget; not measured on a phone.

### Tests changed, and why
- `footballTree.hurdleFade`: pinned the catch to the jump clip this lane replaced. `carnival-depth-tests`: pinned a lost event to the hit react; it is a slump now. Both failed on CI before this commit.
- `DuelMode.improve` #12: the reaction's length is an argument now (same default). `crossfade-orphan-tests`: one check added, none changed.
- `CharacterAnimator.reentry`: counted the idle's own fade-out as "came back"; it now checks that its weight only falls, and that it is gone after the blend.
- New: `CharacterAnimator.fadeKeep` (5), eight cases in `inertialHipsPos`, the guard in `clipScope.test.ts` (every clip builds on 4 bodies, every name every mode asks for resolves on them, 35 named stand-ins and 3 unused clips; both lists may only shrink).

### Found, not this lane's
- **Tennis and volleyball:** the ball drops to the ground before every touch, so a set's raised hands meet no ball; and the player can walk through the court wall into the stands (tennis). Both are in the game today.
- `karate_mc_hit_react` throws the body flat in mid-air on an ordinary hit (lane/motion-clips has it).
- Rivals' dunk landing in 3v3 slides 1.3 m in the crouch (rig-bar).

### Not checked
- (Filmed since, but for a holed putt.) The 11 database suites run on CI only.

### For the owner
- The two unused animation trees stay, as asked: `anim/soccerTree.ts`, `anim/tennisTree.ts` (only their tests use them).
- Clips built and never asked for: `freerun_tuck`, `prop_dubble_kneel`, `prop_row_crouch`.


---

# The first agent's hand-off (2026-12-28)

Subject (owner): "Making sure all animations are wired", in every mode, measured from the running animator, never "it is imported so it works".
Branch `lane/anim-wiring`, port 4002, base finish-release 40b994c0b. The lane owns the WIRING (clip registry, clipScope, the animator's lookup and
fallback, each mode's animation tree). Other lanes own what the clips look like.

## The findings table

How: `scripts/probes/anim-wiring/run.ts` runs the real mode headless with a random button bot and reads the animator each frame. One seed per mode.
"Pop frames" = frames where a bone turns more than 24 degrees (fast moves count too); the named pairs are those within 0.12 s of a clip change.
"Slides" = frames moving over 1.2 m/s in a standing clip.

MEASURED before the repairs, 25 s: 1v1, 3v3, 3-Point, Dunk Contest, Dunk Duel, Karate, Karate VS, Showdown, Duel. MEASURED only with repairs in:
football 14 s, golf 14 s, sprint 24 s, and 9 s each of Big Air, Free Run, Dance, tennis, volleyball. READ in the source only: derby, baseball
innings, penalties, Tiebreak, Carnival, Who Scene It, Brain Brawl, kart, aero, Adventure movement.
NOT DONE: skateboard, snowboard slalom, surf, mixed combat, city, coast, Venice, Sanctuary, Adventure (run), Adventure BR; profile, Closet and
workout stages; creatures and townsfolk.

In every measured mode: 0 missing clips, 0 refused by scope, 0 T-poses. The only stand-ins are aliases (idle, karate_idle_stance to guard, run_forward
and run_backward to run, cheer to jump_up). The 2 to 9 "tpose" frames of jump_up / jumpshot are arms thrown up, not a bind pose (assumption: not seen in a picture).

Bodies: all 1,215 authored clips build with finite keys on 10 of 10 rigs tried (fel-hero, kit male, kit female old and rerig-v2, hero-one, cast-one,
owner-one, rivals nyx, colt, bolt.lod1). `bodies.ts` builds; it does not judge the look on each body.

| Mode, worst first | Found | State |
|---|---|---|
| Adventure | no strike, guard, dodge, hit or cast clip on any body | in repair by fight-moves (their files) |
| Football | catch, slide, block, wrap, kick and tackle floor had no body | DONE. Left: "TRUCK!" (right trigger), L1 slingshot burst; opponents slide in idle 104 frames; idle to run pops 127 deg |
| Karate (endless) | opponents: guard to guard_step pops 92 to 107 deg (31 and 18 frames), guard slides 119 frames; 341 pop frames in all | OPEN |
| 3v3 | opponents slide in the idle stand 153 frames; 144 pop frames | OPEN |
| Sprint | both runners stood over the blocks; stumble, DIP, a loss, a did-not-finish had no body | DONE |
| Tennis, volleyball | returns, bump, set, backhand and points had no body | DONE. Left: no racket is drawn; the human swing starts on the press, contact 0.30 to 0.38 s later (feel: recommend only) |
| Showdown, Duel | a parried attacker fell for 0.1 s and got up (knockdown cut at 12 to 13 percent) | DONE. Left: Duel guard to block 169 deg, roundhouse to guard 85 deg |
| Golf | holed, missed and picked-up putts had no body | DONE. Left: springboard hop, slide putt and the flicks have none |
| Derby, penalties, baseball | home run, robbed ball, goal, miss had no body; the penalty slide was the keeper's dive | DONE. Left: the derby bat-flip vault is a swing and a hop, the pitcher never reacts |
| Who Scene It | a wrong answer took a punch; thinking, time out, win and loss had nothing | DONE |
| Tiebreak | no body answered any point | DONE (source test only; not run in the probe) |
| Carnival | a lost event took a punch; Hot Shot's shooter never reacted | DONE (as above). Left: a make or miss in the slam event |
| 1v1 | hero 38 and opponents 44 pop frames; hand_up to defend stance up to 177 deg | charge DONE; pops OPEN |
| Dunk Contest | blown finish holds its last frame 30 frames; 109 pop frames | OPEN (dunks and rig are rig-bar's) |
| Dunk Duel | jump_land frozen 12 and 28 frames; score_hang to jump_land 41 to 65 deg | OPEN (rig-bar's) |
| Karate VS | run is played backward for the backpedal; hit_react to guard 105 deg, shuffle to run 105 deg | OPEN |
| 3-Point | 48 pop frames, the largest 47 deg | nothing to wire |
| Free Run | leap to light landing 37 deg; an opponent's run to air hold 69 deg | nothing to wire |
| Big Air, Dance, Brain Brawl | nothing found | nothing to wire |
| Board runs (skate, snow, surf) | read: `boardTree` has a celebrate state only Big Air ever feeds, so the end of a run has no body | OPEN, low |
| Kart, aero | the seated pose is an authored clip started directly, animator parked, by design | nothing to wire |
| Physics Arena | frozen by the owner | not touched |

Made and never played (nothing removed; recommendation):
- `freerun_tuck`, `prop_dubble_kneel`, `prop_row_crouch`: named nowhere in shipping source. Keep, listed.
- `pk_run_over`, `pk_backflip`, `pk_front_flip`, `pk_360_jump`: keep off, the owner said no flips.
- `soccerTree.ts`, `tennisTree.ts`: used only by their tests. Recommend retiring, with the owner's yes.
- `football_throw`, the quarterback states and the football states for a contested catch, dejection, rush: no game rule asks for them.
- Captured golf swing, serve, over-arm pitch, spike and football catch (public/models/clips/mocap): only a test reads them. Recommend trying them against the authored ones.
- Aliases nobody asks for: surf_carve_loop surf_aerial surf_tube_loop golf_address golf_drive_swing derby_bat_stance derby_swing penalty_strike.

## Done (all ON, as repairs; no knobs added)

1. `087a05ff`: net sports, football, golf, derby, baseball, penalties. New clips volleyball_bump, volleyball_set, tennis_backhand, party_slump,
   football_catch, football_block, football_wrap.
2. `cf8f8a7c`: sprint (new track_marks, track_set, track_dip 0.45 s, track_stumble 0.5 s), parry stagger, charge, Who Scene It.
3. The commit with this file: Tiebreak, Carnival, and the Adventure body gets up after a KO (karate_get_up 0.45 s, only below 1.5 m/s).

New numbers: `combatTree.FLOOR_FROM_SEC` 1.2 (new: a stagger shorter than that stays on its feet; the parry's is 0.9); `RISE_AT_SEC` 0.8 is the old value named;
`look.GET_UP_SEC` 0.45 and `GET_UP_MAX_RUN` 1.5 (new). No stagger length, speed, camera or timing window was changed.

Test changed rather than code: `baseballFeel.test.ts` BB-10 now accepts a clip the scope borrows by name (it required the baseball prefix), and
asserts that none of them is on the omit list. New tests: resultReactions, chargeBody, additions to SprintMode.improve, whoSceneItImprove, look, net-anim, football-anim, combat-anim.

## Next, in order

1. Read CI on the three commits (`gh api "repos/{owner}/{repo}/commits/<sha>/check-runs"`). It was still running at hand-off: **no full tsc, ci-suite or vitest result has been seen.**
2. Run the probe for the modes NOT DONE above, 18 s each. Skateboard loaded, then gave no result in about six minutes on the busy machine: assumption, slow, not hung. Check that first.
   Then the "before" numbers (a worktree at 40b994c0b with the probe folder copied in) for football, golf, sprint, tennis, volleyball, derby, penalties.
3. Repairs: 3v3 and football opponents that slide in idle; karate guard/guard_step; football truck and slingshot; golf hop; carnival slam result; end of a board run.
4. Pops near 180 degrees: a linear crossfade picks the other way round half way through. Hoops is linear on purpose (docs GAMEPLAY-CLEAN-AUDIT 4i), so measure and recommend.
5. Creatures, townsfolk, profile, Closet, workout stages.
6. The guard test: every name asked for resolves on every body it can be asked on, no silent fallback, and a shrinking named list of unused clips with reasons. Start from `unused.ts` and `clipScope.test.ts`. NOT STARTED.
7. Merge (never rebase) the latest finish-release, hand in (this lane has its row in docs/LANES.md).

## Decisions from the coordinator

- Adventure strike, guard, dodge, hit and cast clips belong to fight-moves; list them as "in repair by fight-moves" and look for the same kind of gap elsewhere: a game result with no body movement behind it.
- A repair ships on, with a test that fails without it. A change of feel or look goes behind a knob at 0 (feel-panel/knobs.ts and its test). A new clip only if short and in no other lane's area.
- Not this lane's: monsters (monster-bar), hoops dunks and rig (rig-bar), captured karate_mc_hit_react and bball_mc_dribble_idle (lane/motion-clips), player bodies, workout clips.
- Never a PR, main, a deploy, a dependency, a schema change, a force-push or a rebase. Never relax a test silently.

## Files touched, and why

- Clips: `anim/authored/` track, party, net sports, football, index; `anim/clipRegistry.ts`, `anim/clipScope.ts` (the new names, which mode may play them).
- Trees: `anim/` netTree, footballTree, baseballTree, combatTree (FloorLatch), basketballTree (chargeBody).
- Modes: NetSport, FootballRush, precisionModes, Sprint (and sprintRules), Showdown, Duel, OneVOne, ThreeVThree, WhoSceneIt, Tiebreak, CourtCarnival, carnivalEvents.
  Showdown and Duel are fight-moves' modes: a small edit, the floor latch and the parry flinch only.
- `core/RunPosture.ts`, `core/MobSteering.ts` (football), `adventure/movement/look.ts` (get up).

## Probes (`scripts/probes/anim-wiring`, run from FEL-full-app)

- `npx tsx scripts/probes/anim-wiring/run.ts <mode> <secs> <seed> <out.json>`, then `python3 scripts/probes/anim-wiring/sum.py <out.json>`. `BOT=alt` runs the sprint's cadence.
- `quick.sh <root> <out dir> <secs> <modes>`: several, 170 s limit each. `pair.ts`: one clip change, frame by frame. `sticks.ts` + `sticks.py`: clips as stick figures.
- `bodies.ts <glb under public/models> ...`: builds every clip on a body. `unused.ts`: clips no source names.
- Models come from FEL_PUBLIC, else the smoke worktree if it exists, else ./public. A sparse checkout has no models.

## Traps

- `clipScope.test.ts` reads every clip-like word in a mode's import closure. A clip named in precisionModes.ts must be in the golf, penalty, derby AND baseball scopes.
- An authored clip must also be in `clipRegistry.REAL_CLIPS` (`scripts/clip-registry-tests.ts`).
- One owner a body: a loop played past the BeatOwner cuts the beat one frame later.
- `dance_stumble` is built only in the dance mode, hence track_stumble. `party_lose` leans on a lectern, hence party_slump elsewhere.
- A test that needs a model (baseballBatGrip, bat.glb) fails in a sparse checkout, not because of this lane.
- The probe's 2D-canvas stand-in must answer measureText, or the skate park does not load (fixed in shims.ts).
- After its imports changed, football threw on every kick and no unit test caught it (fixed): run each changed mode in the probe.

## Open questions

None that only the owner can answer. Recommendations wait on: retiring the two dead trees, and a racket in tennis.
