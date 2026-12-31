# How our players move: measured, cleaned, and what is next

Owner, 2026-12-24: *"Make sure the quality of movement is good and beats those standards as well."* · *"Clean up any sloppy movement with
blender"* · *"Create transitions or anything else needed"* · *"Moves need to beat our
competitors."* · 2026-12-25: *"Compare it to footage of me"* (`docs/DUNK-COMPARE.md`)

**On since 2026-12-30** (owner: "Switch on what's built", "Let's turn it on"): `anim.cleanClipsOn`, `anim.polishCarryOn`, `anim.polishLand`, `anim.polishKnee`. Not in the Dunk
Contest, the Dunk Duel, Karate Endless or the Physics Arena. The numbers of that day are in section 1b; section 1 is how it stood on 2026-12-24, before the later repairs.
Still 0: `anim.captureMovesOn`, because no captured move has been passed yet. No speed, distance, timing window, jump or hitbox changes.

## 1. The numbers

One minute of the real game, same seed, everybody on screen. A **pop** is a bone that turns 600 degrees a second or more in a single frame while
the frames beside it do not. A **hard** pop is 3,000 or more: the ones you see. The seed is the same, but the play goes its own way once a ball
bounces differently, so read these as "about".

| Mode | Who | Pops a minute, today | with the knobs | Hard ones, today | with the knobs |
|---|---|---|---|---|---|
| 1v1 | You | 204 | 90 | 34 | 1 |
| 1v1 | Opponent | 200 | 74 | 19 | 3 |
| 3v3 | You | 239 | 81 | 19 | 5 |
| 3v3 | Your two teammates | 150, 154 | 18, 28 | 2, 4 | 0, 0 |
| 3v3 | Their three | 100, 149, 153 | 33, 43, 25 | 4, 9, 13 | 1, 0, 0 |
| 3-Point | You | 284 | 90 | 13 | 0 |
| Dunk duel | You | 18 | 26 | 4 | 2 |
| Flight Night | You | 126 | 100 | 4 | 5 |

**The bar is 2 a minute, and we are not there.** This counter is stricter than the one behind the older numbers (19 to 64 a minute on
2026-11-12): it counts every bone on every frame, small wrists included. Hard pops are the closer match to what the bar means, and in most
rows they are now at or near 0. What is left is listed in section 6.

**Feet.** How far a planted foot moves in one frame, 9 frames in 10 stay under this (the bar is 3 cm). 1v1: you 2.5 → 3.4 cm, the opponent 2.2 → 3.5.
3v3: you 2.5 → 6.5, the others 2 to 5 → 6 to 8. **This got worse, and it was a fault, not the price of the smoother joins** (corrected 2026-12-25): the rule
that keeps a standing leg out of a join never found a leg on a player in a match. Fixed; the new readings are in section 6. 3-Point reads 12.7 cm before,
Flight Night 18.8 → 14.2 and the dunk duel 12.0 → 14.5: there the count is taken on feet that are leaving or meeting the floor in a jump.

**Press to motion** (the first frame a bone answers): 17 ms in the middle case in the 3-Point and the dunk duel, before and after. The older
reading was 17 to 33 ms in 1v1 and 3v3. Flight Night reads about 220 ms before and 230 ms after, over the 100 ms bar both times: most of its presses are calls
made in the air, which the game keeps until their beat. Nothing here adds a wait: a move still starts on the frame it did. All of this is
from the test machine, not a phone in a hand.

**The clips themselves**, before and after the Blender pass:

| Set | Clips | One-frame pops | A foot 2 cm or more through the floor | An arm in the chest | An elbow folded shut |
|---|---|---|---|---|---|
| Hoops and dunks (second versions included) | 284 | 65 → 0 | 199 → 5 | 85 → 1 | 90 → 0 |
| The other modes | 127 | 3 → 0 | 65 → 5 | 25 → 5 | 36 → 0 |
| Workout demos (226 of them changed) | 942 | 36 → 0 | 214 → 11 | 57 → 53 | left alone: a folded elbow is often the exercise |

A foot that slides more than 3 cm a frame inside a clip went 40 → 32 in hoops. Most of those are clips the game carries across the floor.

## 1b. The day it went on (2026-12-30)

One minute, same seed, same presses, the four switches off and on, with everything the later lanes had already switched on in both. Counted as in section 1.

| Mode | Who | Pops a minute, off | on | Hard ones, off | on | Planted feet p90, cm a frame (bar 3.0), off | on |
|---|---|---|---|---|---|---|---|
| 1v1 | You | 199 | 137 | 0 | 1 | 2.0 | 2.1 |
| 1v1 | Opponent | 180 | 89 | 0 | 0 | 2.2 | 2.1 |
| 3v3 | You | 204 | 103 | 6 | 0 | 2.5 | 1.4 |
| 3v3 | Your two teammates | 171, 169 | 44, 27 | 0, 0 | 2, 0 | 3.9, 2.5 | 2.0, 1.8 |
| 3v3 | Their three | 119, 131, 110 | 33, 65, 36 | 1, 0, 4 | 0, 0, 0 | 2.0, 2.3, 3.5 | 2.0, 2.0, 2.1 |
| 3-Point | You | 224 | 60 | 14 | 0 | too few to count | too few to count |

- **What a player sees:** in 1v1 the hard jumps were gone before this. What changes there is the small twitches: a third fewer on you, half on your opponent. In 3v3 and in the 3-Point
  the change is plain: the hard jumps on you are gone, and your teammates' feet stop sliding.
- **The arm in the scoop, the spin layup and the gathers** was one cause. The arm goes to the ball over two or three frames, each as fast as the next, so nothing saw a jump. It now turns at
  most 45 degrees a frame. Two kept games replayed: 5 and 1 hard pops on you, now 0 and 0. The dribble moves on the older list (crossover, hesitation, in-and-out,
  behind-the-back) no longer show one.
- **Hard ones left, one cause each time and not mended:** a knee straightens in one frame when a jump shot's landing goes into the standing dribble (1v1, once), and a teammate's thighs
  turn 60 degrees at the first step of a defensive slide (3v3, one frame).
- **What it costs a phone:** the whole frame, pages taking turns: 3v3 +2.3 % give or take 2.2 (six runs), 1v1 +0.8 % give or take 2.1 (twelve). The script's own part is 6.8 % dearer in 3v3. The picture is drawn in software on that
  machine, so this is a hint for a phone, not its number.
- **The other sports** (golf, tennis, baseball, home run derby, penalties, football, skateboard, snowboard, surf), the same presses: every body goes the same way through the game, and on the frames where a foot is
  down in both, it slides the same or less. In football a rival's feet were 3 cm in the grass and are out of it. The batter and the batter's stance are unchanged.
- **A small step back:** at the top of a bounce the palm is 4 to 12 mm off the ball; it was 0 to 3.

## 1c. One body's clip ending froze another body for a frame (2026-12-30)

- **What was wrong:** the engine moves all bodies in one pass over one list. When a clip ended in the middle of that pass, its tracks left the list at once, and the pass stepped over
  whatever came next: another body, or half of one, stood still for that frame. A finished crossfade did the same to the next body's crossfade. In the 1v1 your jog lost a frame because
  the rival's lunge ended, and the ball in your hand went up to 11 cm elsewhere.
- **Mended in 1v1 and 3v3 only** (`anim.steadyPassOn`, 1; 0 = as it was). The shared animator is untouched.
- **The same skipping is in every other mode with two or more animated bodies.** Read from the code, not measured, so it can go there later, one mode at a time with its own count:
  - *A rival, partner or team:* Duel, Mixed Combat, Karate VS, Showdown, Tiebreak, Court Carnival (host and guest, the bag, the keeper, the rival), Tennis, the net sports (volleyball too),
    Football Rush, Baseball Innings, Sprint, Free Run, Snowboard Slalom (the yeti), Adventure (the trainer), Adventure Battle Royale.
  - *Only through the people watching or walking by* (`visual/Onlookers.ts`): Skate Run, Surf Break, Air Session, Dance, Velocity Kart, Brain Brawl, the aiming games, the Venice boardwalk.
  - *Never, by the owner's word:* Dunk Contest, Dunk Duel, Karate Endless, Physics Arena.

## 2. By eye, 0 to 10, ranked by what a player notices first

My own eye on strips from the same moments, so a guess until you have looked. 10 is the best basketball game you can buy today.

| # | What | Today | With the knobs | Why |
|---|---|---|---|---|
| 1 | Dunk | 4 | **8** | Yours. The arm goes back, the knees trail, the hand comes over the rim. The first thing nobody else has |
| 2 | Run and sprint | 6 | 7 | Arms clear the jersey, opposite arm and leg, feet push back. Still one stride, drawn, not captured |
| 3 | Dribble moves | 5 | 7 | They were arms over a still body. Now the hips drop, the weight goes one way and the ball the other |
| 4 | Layups and finishes | 3 | 6 | A load, a stretch and a knee. No real contact with the defender yet |
| 5 | Jumper | 4 | 6 | Legs hang, the arm finishes, three versions. Every player still has the same shot |
| 6 | Defence | 5 | 6 | A stance that breathes and an arm out. The hard slide still skates |
| 7 | Stop and cut | 5 / 4 | 6 / 5 | The body leans, the old pose no longer snaps away. No captured plant |
| 8 | Contact and stumbles | 3 | 5 | Three bumps, not one. Both bodies still react alone, not together |
| 9 | Landing | 5 | 7 | Knees and hips take it, then the first step |
| 10 | Idle | 4 | 6 | It breathes and looks around |
| 11 | Celebrations | 5 | 6 | Four of the big one, in turn |

**Other modes** (one quick look each, today → with the knobs): fight 4 → 6 (a light hit used to lay the man flat and stand him up a frame later),
free run 6 → 6, penalty kick 6 → 6, volleyball 4 → 4 (the spike has no wind-up of the hips), golf 6 → 6 and baseball 6 → 6
(hips and shoulders turn, a real follow-through), tennis 5 → 5 (the serve never bends the knees and the front foot never steps), football 5 → 5 (a good throw, a plain run),
skate, surf and snow 4 → 4 (the ollie hardly tucks, the push barely pushes: the first ones to redo). In all of these the new clips fix feet and pops, not the acting.
They were judged on the clip alone, not in their mode. In Home Run Derby the bat's streak is now a thin line off the end of the barrel, not a white sheet over the batter.
**Workout demos** 6 → 7: the floor contact and the jumps are clean, but see section 7.

## 3. Every move, mode by mode

*Versions* counts what plays in turn with the knobs on; today it is 1 everywhere. *Reads as real* is my eye. *Where the best are ahead* is from general
knowledge of the leading basketball and arena fighting games, used as a bar only. Nothing of theirs is named in the game, measured from their files, or copied.

### 1v1

| Move | How | Versions | Reads as real | Where the best are ahead |
|---|---|---|---|---|
| Run, jog, walk, backpedal | left stick, turbo | 1 | Mostly | Different strides per player, and a real plant on every stop and cut |
| Dribble while standing and moving | left stick | 1 | Mostly | Several rhythms, and size-ups that differ by player |
| Crossover, between the legs, behind the back, in and out | right stick | 2 each side | **Yes** | Longer chains with their own link steps |
| Hesitation, momentum cross, double cross, shammgod, snatch back, yoyo | right stick, chained | 2 each side | **Yes** | The defender's feet answering the move |
| Spin, skip gather, slide behind the back | right stick, by handle rating | 1 | Mostly | Spins off contact |
| Slip and slide, momentum behind the back, steezo roll | chains | shares another move's body | No | They have a body of their own. **Our clearest gap in the handle** |
| Jab, shimmy, pump fake, pivot, hop step, step through | right stick, shot fake | 1 or 2 | Mostly | Fakes that differ by player |
| Jump shot | shot button | 3 | Mostly | Dozens of personal shots. We have one form in three moods |
| Fade, hook, floater, step back | shot button with the stick | 2 (step back release 1) | Mostly | Fades to both sides, off either foot |
| Layups: scoop, reverse, finger roll, mikan | shot on the move | 2 each side | Mostly | Mid-air changes after contact, many more angles |
| Spin layup, euro step, up and under, drop step | stick at the gather | 2 each side | Mostly | Longer, slower euro steps |
| Dunks: power, windmill, 360 | drive with turbo | 2 | **Yes, yours** | Contact dunks with two bodies locked together |
| Dunks: tomahawk, reverse, two hand, double clutch | drive with turbo | 1 | **Yes, yours** | Number: they have over a hundred |
| Dunks: cradle, eastbay | chosen by rating | 1 | Fair, drawn | The ball leaving and coming back to a hand that is really there |
| Slide, hard slide, lunge, close out, retreat | left stick on defence | 1 | Fair | Defenders who bump, ride a hip and get beaten |
| Block, steal, hand up | buttons | 2 each | Mostly | Chase-down blocks, two-hand blocks |
| Bump, stumble, ankle slip | what happens to you | 3, 1, 1 | Fair | Two bodies answering one hit |
| Land, celebrate | after the play | 2, 4 | Mostly | Reactions between players |

### 3v3 (all of the above, and)

| Move | How | Versions | Reads as real | Where the best are ahead |
|---|---|---|---|---|
| Catch | a pass | 1 | Fair | Catches high, low, on the run and into a shot |
| Pass: chest, bounce, lob | pass button, double tap, hold | 1 each, **new** | Yes | No look, wrap round, one hand off the dribble. Before this the ball left and the thrower's body did nothing |
| Screen | teammate button | 1 | Fair | Hits, slips and rolls |
| Team-mates and rivals off the ball | the computer | 1 | Fair | Calling for the ball, cutting, boxing out with the body |

### 3-Point

| Move | How | Versions | Reads as real | Where the best are ahead |
|---|---|---|---|---|
| Pick the ball up, hop into the shot | automatic | 1 | Fair | A real reach to the rack, each side |
| Jump shot | shot button | 3 | Mostly | Personal shots |
| Follow through: good, early, late, off the glass | how you timed it | 1 each | Mostly | — |
| Walk between racks | automatic | 1 | Fair | A turn and a jog that differ |

### Flight Night (the dunk contest)

| Move | How | Versions | Reads as real | Where the best are ahead |
|---|---|---|---|---|
| Run-up and dribble | left stick | 1 | Mostly | — |
| One and two-foot take-off | jump | 1 each | **Yes** (gather is yours) | — |
| Power, 360, windmill | direction and button | 2 | **Yes, yours** | — |
| Tomahawk, reverse, double clutch | direction and button | 1 | **Yes, yours** | — |
| Two hand | direction and button | 1 | Fair | The second hand reaches the ball too late: `docs/DUNK-COMPARE.md` |
| Between the legs, 360 eastbay | direction and button | 1 each | **Yes, yours** | — |
| Eastbay, double eastbay, scorpion, cradle, lost and found, hide and seek, behind the back, both fakes, 360 windmill, 720, tap | direction and button | 1 each | Fair, drawn | Real hips under a real ball. **You can do these: film them first** |
| Off the glass, bounce, self lob, kick up, cartwheel, handspring, flip | set-up buttons | 1 each | Fair | — |
| Land, hang, celebrate | after the slam | 1 to 4 | Mostly | Longer, funnier, with the crowd |

Here we already have more named dunks than anyone. The gap is not number: 12 of them are drawn by hand.

**Between the legs is yours now**, solved from your video of 2026-12-25, and the 360 version uses its pass. With it, every contest dunk got your arm swing at the
take-off, your slam with the arm long (it was folded: 44 to 95 degrees on four of seven, now 82 to 173), and your landing (47 to 76 degrees of fold). To give the arm room the drawn
body hangs up to 40 cm lower at the ring; the jump itself is untouched. Picture by picture, with the times: `docs/DUNK-COMPARE.md`.

### Dunk duel

The same set through one timing button. It uses the power, tomahawk, windmill, 360 and two hand slams: all yours now. The hang on the rim still pops
four or five times a minute because the mode moves the body there by hand; that is in its code, not its clip.

### The fight modes

| Move | Versions | Reads as real | Where the best are ahead |
|---|---|---|---|
| Jab, cross, hook, elbow | 1 | Mostly: the hips turn and the lead foot steps in | Combos where the hands never go back to the start |
| Uppercut | 1 | Fair | |
| Roundhouse, high kick, spinning kicks | 1 | Mostly | Recovery that differs on a miss |
| Light hit | 4 (head back, folded, turned left, turned right) | Mostly | A reaction from the exact spot that was hit |
| Knock down, get up | 1 | Fair | Many falls. **Film these** |
| Block, parry, step away | 1 | Fair | |

The Physics Arena is frozen and keeps its old clips.

## 4. The joins

| Join | What it has now |
|---|---|
| Ball in hand to ball gone (a pass) | New clips: chest, bounce and lob, with a step. A man on the run keeps running under it |
| Dribble to gather, gather to layup, dunk or shot | New bodies for each gather, in Blender, ending where the finish starts |
| Landing to run | Clip: two landings that end in a loaded step |
| Catch to shoot | Clip: the hop is lower and starts square |
| Hit to recover, bump to dribble | Clips, three of each |
| Anything to anything | The carry (`anim.polishCarryOn`): the bone keeps its speed and gives the difference back in a sixth of a second. A foot that has to move takes a small step |
| Run to stop, stop to run, cuts, slide to sprint, turns | **Left to the blend and the lean.** Speed, not a clip, decides how long they last, so a clip would either skate or hold the stick back. A real plant needs a capture with its own distance |
| The get-up | Left as it is: it moves on its hands, and the feet rules here do not fit it |

## 5. Your takes in the game

| Take | What it became |
|---|---|
| IMG_0185 | The gather before every dunk, the power slam, the deep landing |
| My_Movie_91 | The second power slam |
| Your video of 2026-12-25, two angles | The between-the-legs, the pass in the 360 version of it, a second gather (last stride, arms thrown back) and a second, deeper landing |
| My_Movie_123 | The tomahawk |
| My_Movie_18 | Two hand, double clutch |
| IMG_8593, IMG_8594 | The two windmills |
| IMG_0178, My_Movie_7 | The two 360s |
| basketball_dunk__elijah | The reverse |

Labels for all 47 are in `docs/CAPTURE-TAKES.md`, one page, all guesses: **please cross out what is wrong.** Next in line, already filmed: low dribbling
(My_Movie_198), a real idle (IMG_2138, first 13 seconds), punches (IMG_0945), lunges, split squats and hinges for the workout demos, a walk-off
(IMG_7836). To add one: `docs/CAPTURE-A-MOVE.md`. To clean any clip: `docs/CLEAN-CLIPS.md`. Both run on the Mac with no paid service.

## 6. What still falls short

1. **The ball hand.** Eased now: the arm takes or gives up the ball over a tenth of a second, as drawn. The ball, its flight and the button are as they were, and a hand that has just
   caught it is never drawn more than 10 cm from where it holds it. The pops that
   came from it went 93 → 90 a minute for you and 99 → 74 for the opponent in 1v1, the hard ones 3 → 1 and 8 → 3.
2. **Feet at the joins.** Closed on 2026-12-25, behind `anim.polishCarryOn` and the new `anim.polishLand` (both on since 2026-12-30). A leg is now kept out of a join as it was meant to be, and a landing foot slows before it touches.
   Live: 1v1 1.6 and 1.9 cm a frame, 3v3 2.0 to 2.2 for all six (today 2.2 to 6.9; bar 3.0). The table and the trade: `docs/FEEL-PANEL.md`, next to the knob.
   The hard pops that were left were knees turning over in the foot layers, cured behind `anim.polishKnee`: 1v1 15 → 1 a minute for you; 3v3 17 → 1 for the other five together, but still 9 for you, from dribble moves. **Closed on 2026-12-30**: section 1b.
3. **Computer players who coast.** In 3v3 a man can glide for a moment in his standing pose. The game asks for the pose before it stops him.
4. **The hard defensive slide and the close-out.** Their legs run at the wrong length for the speed the game moves them. A longer stride would need the stride number
   in the game changed (3.6 m a second today): your call.
5. **Contact.** Two bodies never share one move.
6. **36 clips outside basketball keep today's version**, because the cleaned one was not better or there was nothing to clean: the board rides, the falls and get-ups
   on the floor, the baseball swing, the two plain kicks, the keeper's dive.
7. **Three chained dribbles** (slip and slide, momentum behind the back, steezo roll) borrow another move's body.

## 7. Workout demos, for the workout stage

- The cleaned demos need one line in `components/library/exercise-stage.tsx` before the clip is built: `await readyCleanDemo(clip)` (from `lib/babylon/anim/cleanClips.ts`).
- Worst today, all clean in the new copies: hurdle hops (14 pops), shuttle 5-10-5 (11), one-foot and one-step approach jumps (10), one-foot approach (9), three-step
  slow-down (8, and feet 16 cm in the floor), squat thrust, burpee, double broad jump (8 each).
- **Fourteen floor demos my knee check called wrong are right, and keep today's clip.** Checked against each exercise's own text: in all of them the hip is wide open, so the knee
  points out to the side and the check misreads it. The five butterfly and frog flows ("knees wide on the floor"): `butterfly_frog`, `butterfly_frog_child`,
  `butterfly_frog_catcamel`, `butterfly_frog_thread`, `frog_butterfly_ninety`. The seven pigeon and 90/90 flows ("two right angles on the floor"): `ninety_pigeon`,
  `lizard_pigeon_ninety`, `dog_pigeon_ninety`, `child_pigeon_ninety`, `pigeon_ninety_shinbox`, `kneel_ninety_pigeon`, `butterfly_ninety_pigeon`. Two planks ("one knee toward
  the same-side elbow"): `plank_forearm_knee`, `plank_long_knee`. *Unsure:* the crossing from frog to sitting passes through a face-down roll nobody would do. Film one if you use these.
- **My first cleaned planks were wrong, and are gone.** The clean-up treated a body on its hands like one standing, and flattened its feet. A demo with weight on
  the hands (planks, crawls, push-ups, burpees) now keeps its feet exactly as they were. Squat thrust, burpee, mountain climber and the inchworm still have a toe 4 cm in the floor today.
- An overhead throw's elbow folds a little more than before (56 to 46 degrees) in four rotation drills. Their cleaned copies are gone (2026-12-30): the hand-repaired demos play.

## 8. Fingers and twist joints

- **The clips need no change for the new skeleton** (checked by the lane that builds it). They move the 22 bones and nothing else: the added finger and twist joints are never keyed here.
- **Hand shapes come from the new skeleton's own pose library.** Your takes do have 30 finger joints, but one camera reads them too roughly to use, so the file of
  finger movement this lane once kept (`capture-fingers.json`) is gone and nothing writes it any more. A close-up of your hands in the next capture could change that.

## 9. The plan for the rest

1. You look at `first-look.mp4` and turn the knobs on in 1v1. Say which dunks are right. (Nothing ships before this.)
2. Low dribbling and the idle from My_Movie_198 and IMG_2138. Punches from IMG_0945. Lunge, split squat and hinge for the demos.
3. A capture day (below), then its moves in this order: stops and cuts, jumpers, contact layups, defence, the drawn dunks.
4. Two-body moves: one bump, one contact dunk, one block, each filmed with a partner.

## 10. Worth filming you

Same camera set-up as your takes: one phone on a stand at hip height, sideways, 8 to 10 steps away, 60 pictures a second, whole body and the floor always in the picture, plain clothes
that are not black, no one behind you. Stand still for one second before and after each. Three good ones of each, both sides where it says so.

| # | Move | How |
|---|---|---|
| 1 | Between the legs, 360 between the legs, scorpion, cradle | From the side the ball comes round. With the ball |
| 2 | Sprint, then stop dead. Sprint, plant, cut 45, 90 and 180 degrees | Run across the picture, both sides |
| 3 | Your jump shot: off the catch, off the dribble, step back, fade | From your shooting side |
| 4 | Defensive slide, slide into a sprint, close-out with a hand up | Facing the camera, both ways |
| 5 | Layups with a pad or a friend bumping you | Both hands |
| 6 | Chest, bounce, overhead and behind the back passes | From the side |
| 7 | Three dribble chains of your own, low | Facing the camera, half a turn to the side |
| 8 | Falling safely and getting up. A flinch to the head and to the body | On a mat |
| 9 | Five celebrations | Facing the camera |
