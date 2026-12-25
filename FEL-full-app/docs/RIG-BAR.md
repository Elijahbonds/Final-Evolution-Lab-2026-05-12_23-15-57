# RIG-BAR: the skeleton of the finished players (lane/rig-bar, 2026-12-25)

Owner, 2026-12-24: "Make sure the skeleton meets the bar as well." On 2026-12-21 finger and twist bones were approved as added, optional joints; the
22 stay. Everything here is behind `anim.rigExtras`, which ships 0, and reaches only the finished man and woman (`art.heroOne`, `art.castOne`).

## What was wrong (measured before anything was built)

`scripts/avatar/rig/measure.py` poses a body with plain skinning and compares each joint area with the same body at rest. Volume / girth: 1.00 = as thick
as at rest. Girth is the ring of skin that shrinks most.

| pose | the man, 22 joints → extended | the woman, 22 joints → extended |
|---|---|---|
| elbow bent 90 | 0.75/0.67 → 0.97/0.83 | 0.80/0.61 → 0.95/0.74 |
| elbow bent 140 | 0.57/0.51 → 0.89/0.73 | 0.69/0.47 → 0.88/0.63 |
| forearm turned 180 at the hand | 1.03/0.43 → 0.90/0.82 | 1.04/0.53 → 0.90/0.82 |
| forearm turned 170 at the elbow (what the palm layer does) | 1.00/0.20 → 0.91/0.83 | 1.00/0.30 → 0.90/0.83 |
| arm hanging | 0.83/0.70 → 1.00/0.76 | 0.67/0.70 → 0.83/0.80 |
| shoulder up | 0.61/0.81 → 1.05/0.91 | 0.63/0.82 → 0.92/0.93 |
| arm overhead (a dunk) | 0.59/0.95 → 0.83/1.02 | 0.73/0.88 → 0.98/1.02 |
| arm forward | 0.70/0.62 → 0.92/0.83 | 0.66/0.71 → 0.85/0.83 |
| arm rolled 80 | 0.80/0.54 → 0.81/0.69 | 0.72/0.57 → 0.75/0.69 |
| knee bent 90 | 0.68/0.74 → 0.94/0.92 | 0.79/0.74 → 1.02/0.95 |
| knee bent 135 | 0.52/0.56 → 0.84/0.83 | 0.60/0.57 → 0.94/0.88 |
| wrist back 70 / forward 80 | 0.90/0.91, 0.88/0.89, unchanged | 0.92/0.89, 0.94/0.89, unchanged |

Today's kit man for comparison: elbow bent 140 is 0.63/0.53, forearm turned 170 is 0.23 of its girth, knee bent 135 is 0.56/0.46.

Two findings that are not about weights:
- **The elbow that looks cut off.** The layer that turns the palm (dunk settle, carries) rolls the ForeArm joint itself, so the whole turn lands at the
  elbow. No choice of weights on 22 joints cures it. The helpers share the turn along the forearm.
- **The ball sat in the edge of the hand.** `ballRig.PALM_OFFSET` was measured on an earlier body. On the kit and on both finished bodies it puts the
  ball's centre off the little-finger side, 60 mm inside the left hand and 44 mm inside the right. An extended body carries its own place for the ball.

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

The four `*.rig.glb` files were made that way: the same maps, face shapes and triangles, 16 KB more. While the knob waits they stand beside the plain
files, so 0 loads exactly the bytes it did. **If the owner approves:** build in place and delete the four.

## In the game

- `anim/rigExtras.ts`: which file loads, the import check, and the driver. The driver reads the 22 after every other layer and writes only the extras.
- `anim/handGrip.ts`: the hand on a thing. The palm turns to it, seats on it, and each finger closes until it touches.
- `anim/handShapes.ts` + `config/handShapes.json`: loose, hold, dribble, palm, release, fist, open, guard, rim, point.
- `anim/rigNames.ts`: `limbNames` and `foldWeights` for code that asks which limb a point is on (the wrist layer and the paint chart use them).
- Gate 0 (`anim/rigNormalize.ts`): a file that says it has the extended skeleton must have all of it, hung in the right places. `REQUIRED_BONES` is as it was.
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
