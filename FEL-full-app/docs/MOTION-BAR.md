# How our players move: measured, cleaned, and what is next

Owner, 2026-12-24: *"Make sure the quality of movement is good and beats those standards as well."* · *"Clean up any sloppy movement with
blender"* · *"Create transitions or anything else needed"* · *"Moves need to beat our competitors."*

Everything below is behind three knobs that ship at 0, so nobody's game has changed. To see it all: `anim.cleanClipsOn` 1,
`anim.captureMovesOn` 2, `anim.polishCarryOn` 1 (feel panel, group "Anim · hoops"). No speed, distance, timing window, jump or hitbox changes.

## 1. The numbers

One minute of the real game, same seed, everybody on screen. A **pop** is a bone that turns 600 degrees a second or more in a single frame while
the frames beside it do not. A **hard** pop is 3,000 or more: the ones you see. The seed is the same, but the play goes its own way once a ball
bounces differently, so read these as "about".

| Mode | Who | Pops a minute, today | with the knobs | Hard ones, today | with the knobs |
|---|---|---|---|---|---|
@@NUM@@

**The bar is 2 a minute, and we are not there.** This counter is stricter than the one behind the older numbers (19 to 64 a minute on
2026-11-12): it counts every bone on every frame, small wrists included. Hard pops are the closer match to what the bar means, and in most
rows they are now at or near 0. What is left is listed in section 6.

**Feet.** @@SLIDE@@

**Press to motion** (the first frame a bone answers): 17 ms in the middle case in the 3-Point and the dunk duel, before and after. The older
reading was 17 to 33 ms in 1v1 and 3v3. Under the 100 ms bar, and nothing here adds to it: a move still starts on the frame it did.

**The clips themselves**, before and after the Blender pass:

| Set | Clips | One-frame pops | A foot 2 cm or more through the floor | An arm in the chest | An elbow folded shut |
|---|---|---|---|---|---|
| Hoops and dunks (second versions included) | 284 | 65 → 0 | 199 → 5 | 85 → 1 | 90 → 0 |
| The other modes | 127 | 3 → 0 | 65 → 5 | 25 → 5 | 36 → 0 |
| Workout demos | 942 | 36 → 0 | 257 → 18 | 62 → 58 | left alone: a folded elbow is often the exercise |

A foot that slides more than 3 cm a frame inside a clip went 40 → 32 in hoops. Most of those are clips the game carries across the floor.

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
free run 6 → 6, penalty kick 6 → 6, volleyball 4 → 4 (the spike has no wind-up of the hips), tennis, golf, football, baseball and board modes: @@OTHER@@.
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
| Tomahawk, reverse, two hand, double clutch | direction and button | 1 | **Yes, yours** | — |
| Eastbay, 360 eastbay, double eastbay, between the legs, scorpion, cradle, lost and found, hide and seek, behind the back, both fakes, 360 windmill, 720, tap | direction and button | 1 each | Fair, drawn | Real hips under a real ball. **You can do these: film them first** |
| Off the glass, bounce, self lob, kick up, cartwheel, handspring, flip | set-up buttons | 1 each | Fair | — |
| Land, hang, celebrate | after the slam | 1 to 4 | Mostly | Longer, funnier, with the crowd |

Here we already have more named dunks than anyone. The gap is not number: 14 of them are drawn by hand.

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
| My_Movie_18 | Tomahawk, two hand, double clutch |
| IMG_8593, IMG_8594 | The two windmills |
| IMG_0178, My_Movie_7 | The two 360s |
| basketball_dunk__elijah | The reverse |

Labels for all 47 are in `docs/CAPTURE-TAKES.md`, one page, all guesses: **please cross out what is wrong.** Next in line, already filmed: low dribbling
(My_Movie_198), a real idle (IMG_2138, first 13 seconds), punches (IMG_0945), lunges, split squats and hinges for the workout demos, a walk-off
(IMG_7836). To add one: `docs/CAPTURE-A-MOVE.md`. To clean any clip: `docs/CLEAN-CLIPS.md`. Both run on the Mac with no paid service.

## 6. What still falls short

1. **The ball hand.** The biggest pops left in 1v1 are the arm taking or giving up the ball in one frame. The mode puts the hand on the ball itself; no clip can fix that.
2. **Computer players who coast.** In 3v3 a man can glide for a moment in his standing pose. The game asks for the pose before it stops him.
3. **The hard defensive slide and the close-out.** Their legs run at the wrong length for the speed the game moves them. A longer stride would need the stride number
   in the game changed (3.6 m a second today): your call.
4. **Contact.** Two bodies never share one move.
5. **36 clips outside basketball keep today's version**, because the cleaned one was not better or there was nothing to clean: the board rides, the falls and get-ups
   on the floor, the baseball swing, the two plain kicks, the keeper's dive.
6. **Three chained dribbles** (slip and slide, momentum behind the back, steezo roll) borrow another move's body.

## 7. Workout demos, for the workout stage

- The cleaned demos need one line in `components/library/exercise-stage.tsx` before the clip is built: `await readyCleanDemo(clip)` (from `lib/babylon/anim/cleanClips.ts`).
- Worst today, all clean in the new copies: hurdle hops (14 pops), shuttle 5-10-5 (11), one-foot and one-step approach jumps (10), one-foot approach (9), three-step
  slow-down (8, and feet 16 cm in the floor), squat thrust, burpee, double broad jump (8 each).
- **Please look at the form of these, I only measured them:** 14 floor flows and planks where a knee seems to bend the wrong way, and squat thrust, burpee, mountain
  climber and the inchworm, where a toe is still 4 cm in the floor.
- An overhead throw's elbow folds a little more than before (56 to 46 degrees) in four rotation drills. Compare them before turning the knob on.

## 8. Fingers and twist joints (for the lanes that build the bodies)

- **The data exists.** Every take has 30 finger joints. The ones in the game are already saved: `scripts/mocap/capture-fingers.json`, 20 pictures a second, each joint's turn
  against its parent, named `LeftHandThumb1` to `RightHandPinky3`.
- **What the bodies must add:** those 30 joints under the two hands, rest pose a flat open hand, the 22 bones untouched in name, order and bind. Then one twist joint in each
  upper arm, forearm and thigh, taking half of the limb's roll. Skin weights for the palm and wrist must be shared again, at four bones a vertex.
- **What the game must add:** open the hand to those tracks when the body has the joints; a "ball" hand shape for every clip that has no capture; half of the wrist's roll
  given to the forearm joint each frame. The import check already accepts extra joints.
- **Cost:** 36 more joints a body. On a phone keep fingers for the player and the close-ups only, and measure it against `config/mobileBudget.json` first.

## 9. The plan for the rest

1. You look at `first-look.mp4` and turn the knobs on in 1v1. Say which dunks are right. (Nothing ships before this.)
2. Low dribbling and the idle from My_Movie_198 and IMG_2138. Punches from IMG_0945. Lunge, split squat and hinge for the demos.
3. The arm and the ball, in the modes' code: ease the hand onto the ball. The largest number left.
4. A capture day (below), then its moves in this order: stops and cuts, jumpers, contact layups, defence, the drawn dunks.
5. Two-body moves: one bump, one contact dunk, one block, each filmed with a partner.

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
