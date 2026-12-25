# Put one of our captures in the game

One command takes a piece of a captured take and builds it as a move on the real players, beside the move it replaces. You edit no code.
Run everything from `FEL-full-app/`.

```
npx tsx scripts/mocap/capture-move.mts <take> <from> <to> <game clip> [options]
```

| Part | What to write |
|---|---|
| take | The file name without `.bvh`. The takes are in `/home/user/fel-unity/assets/mocap_bvh/`. Another folder: set `FEL_TAKES=/the/folder`. Never write there. |
| from, to | Seconds in the take where the move starts and ends. Find them in `docs/CAPTURE-TAKES.md`. |
| game clip | The name of the move to replace. The new one gets the same name and the same length, so the game's timing cannot change. |

| Option | When to use it |
|---|---|
| `--contact 1.31:0.33` | The key moment: at 1.31 s in the take the hand is on the rim, and the game wants that at 0.33 s in the clip. |
| `--still` | Both feet stay planted for the whole move (a landing, a squat). |
| `--moving` | The game carries the body while the move plays (a run, a slide). |
| `--loop` | The move repeats. The end is eased into the start. |
| `--floor B` | Overrules which feet are down for the whole move: `B` both, `L` left, `R` right, `-` none. |
| `--offset 20` | Turns the body this many degrees if it does not face the front. |
| `--check` | Changes nothing. Checks and draws the move that is already there. |
| `--set 1` | Only after the owner has seen the move and said yes. |
| `--out <folder>` | Where the pictures go. |

## Worked example: the one-hand slam

1. Find the take. `docs/CAPTURE-TAKES.md` says `IMG_0185` has a jump from 0.62 s to 1.62 s, with the hand at the rim at 1.31 s.
2. Run it (about 2 minutes):

   ```
   npx tsx scripts/mocap/capture-move.mts IMG_0185 0.62 1.62 dunk_finish_power --contact 1.31:0.33 --out /tmp/slam
   ```

3. Read the table. Every line must say `ok`:

   ```
   hero body            today    new      limit
   ok   hard pops in the clip                               0      0   0
   ok   planted foot slide, cm a frame (p90)              1.2      0   3
   ok   a foot under the floor, cm                          0      0   2
   ok   a knee bent the wrong way, degrees                  0      0   5
   ```

4. Open the two pictures it names. The top row is the move today, the bottom row is the new one. Ask: does it look like a person?
5. Run the tests:

   ```
   npx vitest run lib/babylon/anim/captureClip.rig.test.ts lib/feel-panel tests/fel-quality-phase1
   npx tsc --noEmit
   ```

6. Play it: set the knob `anim.captureMovesOn` to 2 and start a new game. It ships at 0, so nobody else sees it.
7. Commit `scripts/mocap/capture-clips.json` and `lib/babylon/anim/authored/capturedMoves.ts` together (and `capture-fingers.json`).

## When a line says FAIL

The line under the table names the bone and the moment.

| It says | Try, in this order |
|---|---|
| hard pops | Move `from` or `to` by 0.05 s. If the bone is a hand or a forearm, the camera lost the arm there: pick another moment or another take. |
| foot slide, or foot under the floor | Look at the picture. If both feet are planted, add `--still`. If the game carries the body, add `--moving`. |
| knee the wrong way | The take is bad at that moment. Use another take. |
| the game has no clip named ... | The name is wrong. The names are the first word of each row in `lib/babylon/anim/authored/index.ts`. |

Rules: never raise a limit in `scripts/mocap/clip-checks.mts` to get a pass. Never edit `capturedMoves.ts` by hand. Never change a game
speed, a jump height or a timing window to fit a clip: write down what the clip needs and ask the owner.

## What it does for you

It turns the body to face the front, keeps the turn of every bone (hips, ribs, shoulders, neck, wrists, feet), bridges the moments when the
camera lost an arm, keeps planted feet on one spot, and squeezes or stretches the time to fit the clip. It drops the fingers, because the
players have no finger bones yet. The code: `scripts/mocap/gen-capture-clips.mts` and `lib/babylon/anim/captureClip.ts`.

## Another take of the same move

Give the cut the move's name and `~2` in `scripts/mocap/capture-clips.json` (for example `dunk_finish_windmill~2`), the same length and the same
contact second, then run `npx tsx scripts/mocap/gen-capture-clips.mts` and `npx tsx scripts/mocap/capture-move.mts x 0 1 'dunk_finish_windmill~2' --check`.
The game plays the takes in turn.

Every cut also keeps its fingers, in `scripts/mocap/capture-fingers.json`. Nothing reads them until the bodies have finger joints.
