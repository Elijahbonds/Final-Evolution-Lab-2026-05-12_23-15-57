# Basketball moves a phone player cannot do (lane/touch-words, 2026-12-30)

Read from the code, not measured on a phone. **Built since, and on** (lane/touch-3v3): everything in the two 3v3 tables, behind
`hoops.threesDeck`, 1 since the owner's answer of 2026-12-31. In 1v1 the drift and the glass on a jump shot are repaired (lane/touch-fix-1). The
rest is not built; "no" and "cannot" below are how it was before. The question for each: does a press of the touch deck ever send what
the move reads? 1v1 = `OneVOneMode`, 3v3 = `ThreeVThreeMode`, 3-Point = `ThreePointMode`; the deck = `TouchOverlay`, `modeVerbs`, `touch2k`.

**Short answer.** 1v1 is nearly complete. 3v3 is where the gaps are, because 1v1's buttons change with the play and 3v3's do not. 3-Point
has none. One change closes most of it: give 3v3 the changing buttons that 1v1 already has.

## What works today

| | 1v1 | 3v3 | 3-Point |
|---|---|---|---|
| Sprint, shoot, dunk, lay it in, hand up, steal, block, take the charge, dribble moves, spin | yes | yes | shoot, aim, look |
| Post up and its shots, sit down, box out | yes (the A and B buttons change) | **no** | not in this mode |
| Call the glass | yes (GLASS appears in range) | **no** | not in this mode |
| Pass, lob, bounce, call for the ball, screen | not in this mode | yes | not in this mode |

## 3v3: cannot be done on a phone

The 3v3 buttons are PASS (BALL! off the ball), SCREEN, SHOOT, BLOCK, and they stay the same. With the ball, BLOCK only answers "BLOCK IS
FOR DEFENSE". On defense, PASS only answers "NO BALL TO PASS". Those two are the free places.

| Move | On a controller | Smallest touch control, no new button |
|---|---|---|
| Post up: hook, fade, shimmy fade, drop step, post spin, up and under | hold L2 or L1 | BLOCK reads **POST UP** while you have the ball: tap on, tap off, as in 1v1 |
| Triple threat and pivot (plant a foot, turn on it) | hold L2 or L1 away from the post | comes with the same POST UP button |
| Momentum drift (keep speed through a hard cut) | L2 + sprint + cut | sprint, cut, and tap POST UP in the cut. L2 also plants the foot, which stopped the drift on the same frame on every device; with the switch on, the press that made a drift does not plant, and POST UP lets itself go |
| Sit down and slide on defense | hold L2 | PASS reads **SIT DOWN** while they have the ball: tap on, tap off, as in 1v1 |
| Box out | hold L1 | SCREEN reads **BOX OUT** (hold) while a shot comes off the rim, as in 1v1 |
| Call the glass | hold R1 | SCREEN reads **GLASS** while you are in range of the board, as in 1v1. This hides SCREEN there, so it is built for the last 4.5 m only (the band reaches 6.8 m, most of both wings) |

## 3v3: the pass fake is gone on every device

Since `hoops.passVariantsOn` went to 1, a held pass is a lob, so the fake cannot be thrown on a controller or a keyboard either. The
controller list promised "hold to FAKE"; it now says what a held pass does (the lob). (The fake has its own press now, below.)

Smallest touch control: **swipe PASS sideways**. Up is the lob, down is the bounce, and sideways is unused today (`passSwipeRead` ignores it).
On a controller and the keys: BLOCK's button with the ball in your hands (Triangle / Y, or I). It is refused there today, and a button of
its own cannot be read as a tap, a double tap or a hold of PASS, so no pass has to wait for it.

## 1v1: two small ones

| Move | On a controller | Smallest touch control, no new button |
|---|---|---|
| Footstool after your own miss (jump off his shoulders for the ball) | Triangle | the Y place is empty on your own miss: show **JUMP** there while the ball is loose. After his miss BLOCK already does it |
| Triple threat and pivot | hold L2 or L1 | already possible through POST UP, but nothing says so: a line in the controls list is enough |
| Momentum drift | L2 + sprint + cut | **Repaired** (lane/touch-fix-1): the tap stayed on and planted the foot, so the drift stopped dead. Same cure as the 3v3 |
| Call the glass on a jump shot | hold R1 to the release | **Repaired** (lane/touch-fix-1): GLASS went away the moment the shot started, and the glass is read when it is let go. It stays up through the shot now |

Evolving works on a phone in both modes: tap the badge. There is no pass, screen or pass fake in 1v1: it has no teammate.

## 3-Point: none

Every input that shoots (A, B, X) does the same thing, and SHOOT sends it. Aim and look are the two pads.

## All three: the camera

A controller's SELECT and the keyboard's C change the camera view. No touch button does. Smallest control: one row in the pause sheet,
which is already a tap away. Not a play button.

## If the owner says yes: the order

1. 3v3 POST UP, SIT DOWN and BOX OUT together (one piece of work: 1v1's `oneVOneDeckSlots` idea with 3v3's own table).
2. The pass fake on a sideways swipe.
3. GLASS in 3v3, only if hiding SCREEN near the board is fine.
4. The camera row in the pause sheet; JUMP on your own miss in 1v1.

`assumption:` a tap on/off (not a hold) for POST UP and SIT DOWN, because the same thumb has to reach SHOOT or the RIGHT PAD; 1v1 made
that choice already.
