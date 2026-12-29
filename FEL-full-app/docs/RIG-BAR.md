# RIG-BAR: the skeleton of the finished players (lane/rig-bar, 2026-12-25)

Owner, 2026-12-24: "Make sure the skeleton meets the bar as well." On 2026-12-21 finger and twist bones were approved as added, optional joints; the
22 stay. Everything here is behind `anim.rigExtras`, which ships 0, and reaches only the finished man and woman (`art.heroOne`, `art.castOne`).

## What was wrong (measured before anything was built)

`scripts/avatar/rig/measure.py` poses a body with plain skinning and compares each joint area with the same body at rest. Volume / girth: 1.00 = as thick
as at rest. Girth is the ring of skin that shrinks most.

| pose | the man, 22 joints → extended | the woman, 22 joints → extended |
|---|---|---|
| elbow bent 90 | 0.75/0.69 → 0.97/0.84 | 0.87/0.64 → 1.00/0.77 |
| elbow bent 140 | 0.57/0.52 → 0.89/0.74 | 0.75/0.51 → 0.95/0.69 |
| forearm turned 180 at the hand | 1.03/0.44 → 0.90/0.82 | 1.05/0.57 → 0.91/0.79 |
| forearm turned 170 at the elbow (what the palm layer does) | 1.00/0.20 → 0.91/0.83 | 1.00/0.32 → 0.91/0.80 |
| arm hanging | 0.87/0.69 → 1.02/0.75 | 0.64/0.67 → 0.78/0.78 |
| shoulder up | 0.59/0.79 → 1.03/0.90 | 0.64/0.81 → 0.90/0.92 |
| arm overhead (a dunk) | 0.50/0.95 → 0.82/1.02 | 0.71/0.92 → 1.01/1.03 |
| arm forward | 0.70/0.62 → 0.92/0.85 | 0.61/0.73 → 0.81/0.84 |
| arm rolled 80 | 0.79/0.54 → 0.80/0.69 | 0.71/0.57 → 0.76/0.69 |
| knee bent 90 | 0.65/0.74 → 0.93/0.92 | 0.75/0.76 → 1.01/0.95 |
| knee bent 135 | 0.49/0.57 → 0.81/0.84 | 0.55/0.60 → 0.92/0.88 |
| wrist back 70 / forward 80 | 0.90/0.90, 0.88/0.88, unchanged | 0.93/0.88, 0.94/0.89, unchanged |

Today's kit man for comparison: elbow bent 140 is 0.63/0.53, forearm turned 170 is 0.23 of its girth, knee bent 135 is 0.56/0.46.

Two findings that are not about weights:
- **The elbow that looks cut off.** The layer that turns the palm (dunk settle, carries) rolls the ForeArm joint itself, so the whole turn lands at the
  elbow. No choice of weights on 22 joints cures it. The helpers share the turn along the forearm.
- **The ball sat in the edge of the hand.** `ballRig.PALM_OFFSET` was measured on an earlier body. On the kit and on both finished bodies it puts the
  ball's centre off the little-finger side, 60 mm inside the left hand and 44 mm inside the right. An extended body carries its own place for the ball,
  under the front of the palm, so the fingers lie along it.

## The skeleton

72 joints: the 22 (same names, order, parents, bind), 30 finger joints and 10 helpers a side.

| helper | under | what it does |
|---|---|---|
| ArmTwist | Arm | 55 % of the arm's swing and 30 % of its roll at the shoulder, so the deltoid keeps its shape |
| ArmElbow, ForeArmElbow | Arm, ForeArm | a third and two thirds of the elbow's bend, pushed out 10 mm at 90° |
| ForeArmTwist, 2, 3 | ForeArm | 20, 45 and 75 % of the turn from the elbow to the hand |
| HandTurn | Hand | the whole hand's skin; the fingers hang from it. It lays the palm on the ball or the rim |
| UpLegTwist | UpLeg | the same as ArmTwist at the hip |
| UpLegKnee, LegKnee | UpLeg, Leg | the knee's bend in thirds, pushed out 14 mm |

Not added: toes and a clavicle helper. The shoulder's line rose with better weights alone; the feet are inside shoes.

**The safety rule:** a helper only takes skin from its own parent. Left at rest it moves exactly as its parent.
No corrective morph shapes: a morph that changes takes a merged body apart (`core/bodyMerge.ts`) and costs a phone more than a joint does.

## How a character gets it

`scripts/avatar/hero-one/rig_step.py` `extend()` is called by the character build as its last step, so every new body gets it from the one command.
`FEL_RIG22=1`, or `"rig": 22` in a spec, keeps the plain 22. A finished file can be given it without a rebuild:

    python -P scripts/avatar/rig/onto.py <in.glb> <out.rig.glb> --who specs/<name>.json --data <mpfb/data>

The file carries the sha256 of the body it was made from (`felRig.from`), and `rigExtras.test.ts` goes red when the body beside it has changed. So the
builder should make the pair itself: `onto(path, path[:-4] + '.rig.glb', b)` after it writes the plain file.

It runs the build's own hand step first (`hands.fuller`), because the finger joints are worked out from how open that step leaves the hand.

The four `*.rig.glb` files were made that way: the same maps, face shapes (111, phone 45) and triangles, 16.5 KB more. While the knob waits they stand beside the plain
files, so 0 loads exactly the bytes it did. **If the owner approves:** build in place and delete the four.

## In the game

- `anim/rigExtras.ts`: which file loads, the import check, and the driver. The driver reads the 22 after every other layer and writes only the extras.
- `anim/handGrip.ts`: the hand on a thing. The palm turns to it, seats on it, and each finger closes until it touches.
- `anim/handShapes.ts` + `config/handShapes.json`: loose, hold, dribble, palm, release, fist, open, raised, rim, point.
- `anim/rigNames.ts`: `limbNames` and `foldWeights` for code that asks which limb a point is on (the wrist layer and the paint chart use them).
- **Two hands on the ball.** While one hand holds it, the ball may ride up to 40° round that forearm toward the other hand, and on a shot's gather the
  free hand turns its palm to the ball before it lands (from 50 cm off, all the way by 22 cm).
- **After a shot** the hand that let go bends to 62° at the wrist, fingers down, for 0.9 s, and only by what the clip lacks.
- **A live dribble.** The hand is over the ball before the arm is solved: `ballRig.wristForPalm` puts the wrist where this body's palm meets the top of the
  ball, instead of one fixed place for every body. `ballCarry.ts` asks it in six places.
- **The palm is solved for where the hand is in that picture**, not for the seat it is on its way to, so it does not pass through the ball at the catch or
  before the release.
  The wrist's place is worked out with the elbow the solve will give, not the clip's (`ballRig.wristForPalm`), and the bounce tops out 8 cm lower on
  these bodies (`PALM_BOUNCE_LOWER`): it had been lifted until a wrist standing on the ball could follow it, and with a real palm the wrist met the shoulder.
  The polish (`animPolish.ts`) knows one palm for every body and pulled that hand 8 cm into the ball, so a body with its own palm tells it there is no
  dribble hand (`ballRig.polishDribbleHand`, one word in each mode).
- **Hanging on the rim, by both hands, in front of the ring** (reworked 2026-12-26). The game parks a dunker right under the middle of the ring, and because "face the ring" flips as he
  passes under it, he turns half round while he hangs (17 of 24 recorded hangs, with this knob or without). A body with fingers now (`rimReach.ts` `fly()`, one line in each mode after
  the mode's own):
  - slows down as it comes in and stops with the head 0.42 m in front of the ring's middle; it is never drawn back, only held out, and it keeps the way it came in by;
  - comes up to arm's length under the iron on the flight's own clock, so there is no jump when the hang begins;
  - takes the iron with both hands, one shoulder's width apart, palms away from him, each hand laid along its forearm; the hand and forearm are set, the clip's bent wrist is not used;
  - on the way there each hand dips 10 cm under the bar and swings 5 cm round its outside, and points at its own place on the iron while the elbow is still coming (at most 46 degrees at the
    wrist). A finger that is in the bar gets out in 0.012 s. A hand that has taken the iron keeps its fingers to the iron: the ball lies in the ring beside it for the first 0.3 s, and the fingers used to close on that. Before this the hands were up to 18 mm in the bar for as long as 0.3 s (seen in the running 1v1, him and her); now a hand
    touches it for one to four frames as it lands and is clear 0.2 s after the hang begins;
  - comes down where it hung, not back under the ring, and at 0.7 of the clock's pace, because it starts higher.
  - lets go by itself 0.05 s before the hang ends: the hands come back off the bar over its top and stay on the court's side of the net on the way down (they were dragged through both).
  `anim.hangTurn` 1 is a second way down, for the owner to choose: 0.16 s before the hang ends one hand lets go and comes down beside him, he swings round to that side about the hand that holds, and
  lands facing the court (within 23 degrees; at most 530 degrees a second, where every other body turns at 344). Off the middle he takes the short way round; straight on, the ball hand is the one that holds.
  While his hands are at the iron, to the landing, the arms are drawn as they were solved: the polish layer slows a quick turn of an arm (720 degrees a second) and drew a hand 3 to 19 cm from its place as it came to or left the bar (its file is untouched; `rimReach` notes the arms before it and puts them back after). The chest stays square to the board. Known and left: while the hands take the iron, fingers touch it for about five frames, up to 19 mm deep; then it is clean to the landing. The made ball drifted to where he now lands, `hoops.madeBallClear` sends it past him (`lib/babylon/hoops/madeBallWay.ts`). The posture layer turns it to the rim as seen from the body's root, and in the hang the root is past the ring, so it held the chest 60 degrees round for the whole hang (every hang filmed before this shows it); `rimReach` now says when he is under the ring and the layer leaves the chest and the eyes alone until he lands. Letting go, the hand moves out from the bar and only 2 cm up (it was 9 cm: the thumb, which is under the bar, was drawn up through it). A hand that has let go does not turn its palm back to the bar until he lands (in the running 1v1 it swung round by 75 to 108 degrees within two frames; the replay never showed it). The body keeps the height the free arm gave it until that hand is off the bar, then settles under the arm that holds. On the 24 dunks, both ways down: nothing in the net, no hand through it, and
  letting go no finger touches the bar. With the turn the same for her, for the man at 110 % (8 dunks each) and for the 48 made-up starts.
  What this puts on the body is taken off again before the next frame, or another layer that shifts the hips takes it for a new pose and adds to it (14 cm of drift in the running 1v1).
  A slam with the back to the ring, and a chest that does not look at it, keep the hang they had. **The iron is the one on the screen** (`seenIron.ts`): the scanned hoop's, 0.323 m to
  the middle of its bar, 1.9 cm thick from there, 1.2 cm under the rim's point.
  Measured on 24 real dunks (1v1 and 3v3, from straight on to 80 degrees round), before to after: both hands on the iron 1 to 24 of 24; head or torso in the net 22 to 0; nearest the head and
  torso come to the iron 25 cm; the hands within 2 mm. The same for 48 made-up starts from 5 cm to 90 cm off the ring's middle, for the woman, and for the man at 92 and 110 %.
  `rimHang.test.ts` plays six of them again.
- **A dunk that does not hang** is flown exactly as every other body flies it (`hangMayCome` in `DriveFlight.ts`, one argument of `fly()` in each mode). It was held out in front of the ring too: the ball left the hand 25 cm further out,
  came through the net 0.3 s later and fell on him, and he slid 27 cm back under the ring after he landed. The ball too: a hand with fingers holds it 5 to 10 cm further out, and the reach, the forward carry and the release all read the ball,
  so a plain dunk uses the palm every other body has for those three (`dunkBallAt` in `ballRig.ts`; what is drawn in the hand does not change). A hang that is only earned in the air (a trick, k 0.4) takes him out in 0.15 s (`RIM_GRIP.into`). A showtime dunk is held out from the start,
  because its hang is decided by the press; if that press earns none he lands in front of the ring.
  The ball falls past a plain dunker's arms on every body, today's too; `hoops.madeBallClear` 1 sends it straight away from him at 2.6 m/s (it was 0.9).
- A hand that finds itself inside the ball gets out in 0.02 s; otherwise a turn takes 0.07 s.
- Gate 0 (`anim/rigNormalize.ts`): a file that says it has the extended skeleton must have all of it, hung in the right places. `REQUIRED_BONES` is as it was.
- Cost, measured in node: 0.05 ms a body, and 0.17 ms for a hand on a moving ball.
- Far away the extras fade to rest and cost nothing: from 9 to 11 m on a phone, 22 to 26 m on a desktop.

**The captures' fingers are not used.** The 12 dunk clips with finger tracks were read: on two the right hand never moves, on others single joints step 20 to
31° between two frames, and the left little finger is bent 62° sideways at rest. A shape from the list is cleaner than any of them.

## For the other lanes

- **cast-one:** `build.py` calls the step already. One line is needed in `written()`: pass `b['felRig']` on in `extras` as `felRig`. Without it a built file
  has the joints, but the game treats it as a plain body and leaves them at rest. While the knob waits, keep the installed files at 22 joints
  (`FEL_RIG22=1`), and make the `.rig.glb` pair again after every change to a body.
- **motion-bar:** clips need no change; never key the added joints, they are written last. A new clip family gets its hands from its name (`shapeForClip`).
- **hero-closet:** code that reads joint weights of a finished body uses `limbNames` or `foldWeights` from `anim/rigNames.ts`.
- **Anyone who needs the palm:** `palmOffsetOf(ball, hand, node)` with the hand's node gives this body's own.
