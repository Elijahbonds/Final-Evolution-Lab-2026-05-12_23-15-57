# Clean the moves in Blender

One pass takes every move the game plays, fixes it in Blender, and writes a second copy beside the shipped one. The game plays the second copy
only while the knob `anim.cleanClipsOn` is 1 (it is, since 2026-12-30), and never in the Dunk Contest, the Dunk Duel, Karate Endless or the Physics Arena. You edit no game code. A Mac can run all of it. Run everything from `FEL-full-app/`.

You need Blender's Python (5.2 or later) with numpy: either `pip install bpy numpy` in a Python environment of its own, or Blender's own
program (`blender -b --python scripts/anim/clean/clean.py -- <the same words>`). It is a tool on your machine, never part of the app.

## The three steps

```
npx tsx scripts/anim/clean/bake-clips.mts hoops /tmp/clean/hoops.json
python scripts/anim/clean/clean.py /tmp/clean/hoops.json --out public/models/clips/clean --report /tmp/clean/hoops.report.json --all
npx vitest run lib/babylon/anim/cleanClips lib/babylon/anim/captureClip
```

| Step | What it does |
|---|---|
| 1. bake | Plays every clip of the pack on the game's skeleton, 60 pictures a second, and writes the turns down. Packs: `hoops` (with the dunks), `sports`, `workout`. |
| 2. clean | Builds each clip as an action in Blender, cleans it, measures it before and after, and writes the game's file. A clip that comes out worse on any count keeps the old one, and the report says why. |
| 3. test | Same names, same lengths, feet on the floor, hands where they were, on today's player, the new one and two rivals. |

`--only <words>` does a few clips. `--all` also cleans clips that already pass every limit (use it for `hoops`). `--blend moves.blend` saves the Blender file.

## Worked example: one move, by hand

1. `python scripts/anim/clean/clean.py /tmp/clean/hoops.json --out /tmp/clean/out --only bball_mc_crossover_right --blend /tmp/clean/cross.blend`
2. Open `cross.blend` in Blender. The skeleton is `player`. The action `bball_mc_crossover_right` is the cleaned move, `bball_mc_crossover_right.before` is today's.
3. Change keys in the cleaned action. Do not change its length, and do not move the frame where the ball changes hands.
4. `python scripts/anim/clean/clean.py /tmp/clean/hoops.json --out public/models/clips/clean --only bball_mc_crossover_right --read /tmp/clean/cross.blend`
5. Look at it on the player, today on top and yours below, then run the tests of step 3:

   ```
   COMPARE='{"anim.cleanClipsOn":1}' npx tsx scripts/probes/motion-bar/clip-sheet.mts today /tmp/clean/look.bin bball_mc_crossover_right:10
   python scripts/probes/motion-bar/raster.py /tmp/clean/look.bin /tmp/clean/look.jpg yaw=60 cols=10 cell=190
   ```

## What is cleaned

| Fault | What is done | Limit |
|---|---|---|
| A bone jumps in one frame | The jump is spread over the frames around it, only there, so a fast slam stays fast | none over 600 degrees a second in one frame |
| A foot through the floor | The foot is put flat on it, the toes bend when the heel is up | 2 cm |
| A planted foot slides | It keeps its spot, or runs back at one even speed when the game carries the body | 3 cm a frame |
| An elbow folded shut | Opened from the shoulder, the hand stays | 50 degrees |
| An arm through the chest | The torso is measured with the jersey on. The arm opens from the shoulder; with two hands on the ball only the elbows move | 1.5 cm |
| A knee that locks or bends back | The leg is solved again | 5 degrees |
| All the turn in one back joint | Spread over the spine and the shoulder blades | |

It gives a clip up when the hands lose more than 12 percent of their top speed or the body loses 4 cm of height: a dunk that loses its snap is
worse than one with a small slide.

## New movement: `scripts/anim/clean/packs.json`

What a clip never had is written there in metres and degrees, by the name of the clip, under `shape`.

| Word | What it draws |
|---|---|
| `side` `front` `under` `toes` `down` `lean` | An athletic stance: feet apart, one ahead, under the hips, turned out; hips lower; chest forward |
| `sway` `bounce` `breath` `look` | A body that is alive while it stands |
| `swing` | A runner's arms, each with the opposite leg. `arms` says which (the ball hand is left alone) |
| `step` | A foot that is already coming back when it meets the floor |
| `legs` | Where the legs go while the body is in the air: `long`, `knee` (up), `trail`, `reach`, or `clip` for what the clip has, each with its time |
| `arms` | Where a free arm goes, with its time: `low`, `guard`, `balance`, `thrown`, `shield`, `ready`, `poke`, `up`, `high`, `wide`, `fist`, `pound`, `across`, or `clip` |
| `body` | The trunk's part: seconds, forward, turn to its left, lean to its left, in degrees. The hips take a quarter of the turn, the eyes stay on the play |
| `feet` | Weight and steps: seconds, hips to the left, hips down, hips forward, then each foot to the left and forward, in metres. A foot that moves is lifted |

**A second version.** Under `versions` a move can have two or three more entries with other words. They ship as `<clip>~2`, `<clip>~3`, and the
game plays them in turn under the move's own name (`lib/babylon/anim/moveVersions.ts`). Same length, same contact, so no mode can tell.
**Made from another clip.** `from` names a clip that is made again out of another one of the same length, with the reason beside it.

`keep` lists clips that must stay as they are. Put a clip there when the new one is not better to the eye.

## An upper arm wrung round: `clean.py --shoulder`

`packs.json` names under `shoulder` the clips, and the arm of each, where the elbow went round the arm until the upper arm stood 136 to 180 degrees round in
its shoulder (both hook shots, the post-up, the ankle slip). The tool moves only that elbow, round the line from shoulder to wrist, to where a real one is
(94 degrees at most), and the hand turns with the forearm. The wrist stays within 0.03 mm, the other bones and the length are the file's. It writes `shoulder.json`
alone; the game plays it in 1v1 and 3v3 when `anim.shoulderClipsOn` is 1. Measure with `npx tsx scripts/probes/motion-bar/clip-shoulder.ts bball_hook hinge=1 [mended=1]`.

## An arm that goes through the chest: `clean.py --arms`

`packs.json` names under `arms` the hang layup, the spin layup and the drop step. In them the free hand was held to a ball out of its reach, so the elbow locked and the
upper arm went across through the chest; in the spin both hands went behind the back. `--shoulder` cannot mend that (it only swings the elbow, and the only free place
was in the chest), so this tool draws the hand's and the elbow's path again over the whole clip: the cheapest way that keeps the elbow bent, in front, and out of the
chest, neck and head. The release, the landing, the length, the body and the legs are the file's. It writes `arms.json` alone; the game plays it in 1v1 and 3v3 when
`anim.armClipsOn` is 1. In the spin the ball's way before the release is now tucked in front of the body.

## Rules

- Never change a clip's length, the frame of a contact, a release or a take-off, a speed or a timing window. Write down what the clip needs and ask the owner.
- Never raise a limit to get a pass. Never edit the files in `public/models/clips/clean/` by hand.
- The Dunk Contest, the Dunk Duel, Karate Endless and the Physics Arena keep their old clips (one rule: `lib/babylon/anim/cleanMotion.ts`).
- **If you repair a move by hand that has a cleaned copy, clean it again or take the copy out.** The copy plays in place of your repair. On 2026-12-30 that was
  true of the batter's stance, the flinch (four versions) and 217 exercise demos: those copies are gone (`keep` in `scripts/anim/clean/packs.json`), and the standing dribble was cleaned again.
- An exercise must stay correct. If a demo shows bad technique, list it in `docs/MOTION-BAR.md`. Do not invent coaching text.
