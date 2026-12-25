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
- **Hanging on the rim.** `rimReach.ts` `hang()` moves the hips until the palm's skin is on the iron with a nearly straight arm (97 %), by at most 60 cm up
  or 35 cm down, eased over 0.045 s, and puts them back after. The game's own hang decides when. **The iron is the one on the screen** (`seenIron.ts`): the
  scanned hoop's, 0.323 m to the middle of its bar and 1.2 cm under the rim's point (the bar runs from 0.302 to 0.344 m; the net's collar starts right inside it).
  The dunk contest's whole-dunk hang reads the same number (`DunkMode`, was `SCAN_RING_M` 0.296). The built `rim` ring (0.45 m) is hidden, and the glow ring dips where the scan does not.
  The other hand takes hold too when the clip brings its wrist within 25 cm of the iron, and the body comes as high as the shorter reach asks. Each hand's place
  and the side its palm comes from are chosen once, when it takes hold, and so is the way the elbow points: read again every frame, the hand crept round the bar.
  A 1v1 body is also moved after the animations: its physics body keeps falling through the dunk while the flight sets its height, so it is drawn up to
  14 cm lower than it was posed (every body, with this knob or without it; a 3v3 body has no such physics body). The hang aims for the place the hand is drawn; the flight is not touched.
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
