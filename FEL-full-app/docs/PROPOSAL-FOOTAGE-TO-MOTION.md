# Footage to motion: the owner's capture tool

**Built 2026-12-26 to 2026-12-27, on the owner's go-ahead ("build the single-view pipeline now").** One video of
one adult, filmed to the guide below, becomes one clip in the game's own animation format. It is an owner's tool
run from a terminal, not something players see. Code: `lib/footage/` and `scripts/footage/`.

This file was the trial's proposal. The trial's measurements are kept in section 8.

**What it is good for today:** moves that stay side on to one fixed camera and at one distance from it. Squats,
hinges, lunges, push-ups, hops, a standing jump shot, a defensive slide across the picture.

**What it is not good for:** a dunk run-up, a drive, a crossover, anything that turns or travels toward the
camera. Section 6 says why, and section 7 says what a second camera adds.

Nothing from any video is in the repository: no picture, no tracked point. An exported clip holds joint numbers,
the credit and the consent note, and nothing else.

---

## 1. How to use it

You need the phone's own video file (not a screen recording, not a download of a post) and `ffmpeg` on the
computer. From `FEL-full-app/`:

**Step 1. Look before you export.** This reads the video and tells you what it would do. It writes nothing.

```
npx tsx scripts/footage/footage.mts ~/Movies/squat.mov --move "Bodyweight squat" --loop --draft
```

It prints how the athlete was followed, how long and how sharp the take is, what cleanup repaired, how close
the clip is to what was filmed, and either "this take would pass" or each reason it would be refused.

**Step 2. Export, with the consent note.** Every part of the note is required.

```
npx tsx scripts/footage/footage.mts ~/Movies/squat.mov --move "Bodyweight squat" --loop \
  --who "the owner" --agreed --adult --own --date 2026-12-27
```

| Part | What it says |
|---|---|
| `--who "..."` | Who is in the video |
| `--agreed` | They agreed to their movement being used in the game |
| `--adult` | They are 18 or over |
| `--own` | The video is yours, or was filmed for this. Never someone else's video |
| `--date YYYY-MM-DD` | The day they agreed |

The tool asks for the note before it opens the video. Without the whole note, nothing is tracked.

**Step 3. The clip lands switched off.** It is written to `data/captured-clips/cap_<move>.json` with
`"enabled": false`. No mode and no exercise reads that folder. A clip goes into the game only when you pick it
and it is wired in, as a change of its own.

**Other switches**

| Switch | Use |
|---|---|
| `--loop` | A repeating move. Film three or more repetitions; the tool cuts on whole repetitions. Leave it off for a one-off move (a jump), which is trimmed to where the body moves |
| `--mirror` | Make the left-handed version of a right-handed take |
| `--from 1.2 --to 4.0` | Use only this stretch of the video (seconds) |
| `--pick 0.42,0.60` | The click. When more than one person moves like the athlete the tool lists where each one's hips are on the first picture; pass the athlete's |
| `--crop w:h:x:y` | Use only this part of the picture |
| `--draft` | Read and report. Can never write a file |

---

## 2. The capture guide

The tool checks each of these and refuses a take that misses one, in these words.

| Rule | Why | The tool's limit |
|---|---|---|
| Phone on a tripod. No pan, no zoom | The floor line and the travel are read against a still background | Background drift under 1% of the picture's width |
| The phone's own file, at 60 pictures a second or more | A screen recording of a post repeats every second picture | 50 a second after repeats are taken out; repeats under 10% |
| Close enough, or 4K | Wrists and ankles need real pixels | The athlete 400 pixels tall or more |
| Whole body and the floor in view the whole time | Height is measured from the floor line | Ankles inside the picture on 98% of pictures |
| Side on, and moving across the picture, not toward the camera | One camera cannot measure distance from itself | The athlete's size in the picture changes by less than 15% |
| Alone in the picture | The tracker follows the largest moving body | One candidate athlete, or a `--pick` |
| Stand still for a second before and after | The trim and the filter need a still pose at both ends | (not checked; a take without it can fail the clip check at its first frames) |
| Plain wall, clothes that stand out from it, arms and legs uncovered if possible, even light | The tracker loses a dark limb on a dark wall | The athlete found on 90% of pictures, no hole over 0.2 s |
| Camera at hip height, level | A camera looking up or down bends the floor line | (not checked) |

For a loop, do the move three or more times at one pace.

---

## 3. What the tool does to the video

1. **Intake** (`scripts/footage/intake.mts`). Cuts the video into pictures in the computer's temp folder, runs the
   app's own self-hosted tracker on each, asking for up to four bodies, and deletes the pictures. No request leaves
   the computer.
2. **Picks the athlete** (`lib/footage/pick.ts`). Follows every body from picture to picture and keeps the largest
   one that moves. The trial's one-body setting followed a seated person on 119 of 660 pictures; this does not.
   Nothing is kept about anyone else.
3. **Checks the guide** (`lib/footage/guide.ts`).
4. **Cleans up** (`lib/footage/cleanup.ts`): drops repeated pictures, trades back a left and right limb that
   swapped, bridges short gaps, pulls in wild points, smooths with a filter that follows a jump's arc without
   flattening its top, and holds a planted foot still.
5. **Rebuilds the depth from the picture.** The trial measured the tracker's flat points as good and its depth as
   poor. So the picture gives everything across and up, each bone keeps one length, and the tracker's depth only
   votes on which way a bone leans. That removes the facing flips the trial saw.
6. **Makes the clip** (`lib/footage/toClip.ts`) through the same code that turns a recorded movement into
   animation elsewhere in the app, then trims it, closes a loop, and mirrors it if asked.
7. **Gates it** (`lib/footage/gate.ts`). The clip is built on both kit bodies and read by the same clip check
   the exercise library must pass, and its joints are laid back over the tracked picture.
8. **Exports** (`lib/footage/exportClip.ts`) with the credit "Owner's own capture" and the consent note.

Root height comes from the floor line. Travel is measured across the picture only and saved beside the clip.
**Travel toward or away from the camera is not recovered.**

---

## 4. What was measured

**Synthetic takes with a known answer** (a stick athlete "filmed" side on, then spoiled with the trial's
measured noise, facing flips, unsure points, wild points, missed pictures and three seated people behind):

| Take | Wrists off by | Ankles off by | Height | On the kit bodies |
|---|---|---|---|---|
| Jump, no noise | 0.9 cm | 1.3 cm | top within 1.5 cm | clean, 3.2% from the picture on average |
| Jump, trial noise | 2.7 cm | 2.5 cm | top within 4 cm | clean, 3.7% average, 8.4% at the worst twentieth |
| Squat, trial noise | 2.5 cm | 1.8 cm | depth within 3 cm | planted feet hold within 3.5 cm |
| Three squats as a loop, trial noise | | | | clean, 4.5% average, 8.5% at the worst twentieth |

The wrists and ankles above include depth, which is the part one camera guesses. Across and up they are closer.

**The owner's posted side-on dunk, in scratch only.** This is the trial's best clip. It is a screen recording at
30 a second with the athlete 363 pixels tall, so the guide refuses it before anything else. It was run in draft
to see what the new steps change.

| | Before (the trial's way) | After (the tool) |
|---|---|---|
| How far the clip sits from what was filmed, whole take | 12.0% average, 27.8% worst twentieth | 8.2%, 18.6% |
| Run-in (0 to 0.6 s) | 10.5%, 20.8% | 8.6%, 19.7% |
| The middle (0.6 to 1.3 s) | 9.2%, 20.4% | 6.8%, 15.3% |
| The end (1.3 s on) | 13.2%, 35.1% | 8.9%, 18.5% |
| Facing | Jumps from one side to the other mid-air | Turns smoothly |
| Clip check on the kit bodies | Fails: pop, limbs through the trunk | Fails: pop, limbs through the trunk, leg through leg |

**Verdict.** The middle improved: the mid-air flip is gone and the reach to the rim at 1.5 s now reads as a reach.
It still misses the limit (6% and 15%), and the arms between 1.1 and 1.3 s are still wrong, because the hand, the
ball and the rim are one blob in the picture. The run-in and the landing do not hold. The reason is in the video,
not the cleanup: he runs away from the camera toward the hoop (his size in the picture drops to 0.81 of where it
started), and one camera cannot measure that. The tool now refuses a take like this and says so.

**This clip cannot be exported, and should not be.** A dunk needs the two-camera version.

---

## 5. Numbers chosen by fit

All new, all in `lib/footage/`, each marked `(fit)` beside its value. They were set on synthetic takes and one
real clip, and filmed-to-the-guide footage may move them.

- Guide: 50 pictures a second, 10% repeats, 400 pixels tall, 1% drift, 90% tracked, 0.2 s hole, 15% size change.
- Athlete pick: a body may move 9 body sizes a second, be lost for 0.5 s, and a rival counts at half the size.
- Cleanup: bridge gaps up to 0.25 s; a wild point is 3 spreads off its neighbours' middle; smoothing window 7
  pictures at 60 a second; a foot is planted under 3 cm and 0.6 m/s and lifts over 8 cm or 1.5 m/s (the foot
  planter's own speeds, read and not changed); a bone leaning under about 27 degrees is read as flat.
- Clip: 30 keys a second; a leg within 1.5 cm of straight is made straight (a crouch reads up to 1.5 cm shallow);
  elbow direction averaged over 0.12 s; a loop's seam blended over 0.15 s.
- Gate: the clip may sit 6% of body size from the picture on average and 15% at the worst twentieth.

---

## 6. What one camera cannot do

- **Depth.** Travel toward or away from the camera is not measured. How far a limb leans toward the camera comes
  from its length, and which way from the tracker's vote. A small lean reads as none.
- **Facing through a turn.** A spin or a crossover changes which side faces the camera. The tool keeps the facing
  steady, which is right for a side-on move and wrong for a turn.
- **Hands on a ball.** A hand on the ball, or behind the body, is hidden. The tool bridges short gaps and marks
  long ones; it does not invent the hand.
- **Fingers, and the wrist's own bend and roll.** The tracker does not give them and the clip format does not
  carry them from a capture. Hands are posed by hand afterwards.
- **The far-side arm and leg** are guesses whenever the body covers them.
- **Feet in the keys.** Cleanup holds a planted ankle to a millimetre in the picture, but the clip's ankle height
  still moves a few centimetres at the trial's noise. On the kit bodies it held within 3.5 cm.

## 7. What the two-camera version would add

Two fixed phones about 90 degrees apart, started with one clap, with a pattern held up once to work out where
each camera is. Every joint is then seen from two directions and its place in the room is measured instead of
guessed. That gives depth travel, turns, which leg leads, and a second view of the arm the body hides. It is what
a dunk approach, a crossover and a drive need. It is a large piece of work (the trial's estimate stands) and can
be built in-house with no new package. Hands on the ball would still be posed by hand.

A heavier tracking model from the same family would also help small and blurred limbs. It is a new file to host:
an owner decision, not taken.

---

## Consent and rights

- Only the owner's own movement, or a consenting adult's with a written yes on file. Never anyone under 18.
  Never video taken from another person's account or from a broadcast. The tool will not export without the note.
- The owner's own clips that other accounts posted are usable for his motion on his word.
- Motion only. A logo, banner, vehicle, venue mark or other brand element in the footage never appears in the
  game without that brand's written yes.
- Bystanders are never tracked, stored or described.
- Source video stays on the owner's device. The repository holds numbers only.
- Credit: each exported clip carries the licence label "Owner's own capture" from `lib/credits/credits.ts`. It is
  listed on the credits page when the clip is wired into the game, with the performer named only if they ask.

## First shot list

**Basketball** (three takes each)

1. Jump shot, from a standing catch
2. Jump shot off one dribble
3. Layup off the left foot
4. Layup off the right foot
5. One-foot dunk approach, last three steps to landing
6. Two-foot dunk approach, last three steps to landing
7. Crossover, right to left and left to right
8. Defensive slide, two steps each way
9. Sprint to a stop (jump stop and stride stop)

**Exercise library** (start with the loops the guard already flags)

1. Squat and split squat
2. Hinge (Romanian deadlift pattern)
3. Push-up, filmed from the side with the camera at floor height
4. Lunge, forward and reverse
5. Pogo hops and a countermovement jump
6. Lateral bound
7. Band pull-apart and band row
8. Plank and side plank holds

Exercise loops suit this better than dunks: slow, on the spot, in one plane, with the floor in view.

Start with the exercise loops: slow, on the spot, in one plane, with the floor in view. Of the basketball list,
the standing jump shot and the slide suit one camera; the layups, dunk approaches and crossover wait for two.

---

## 8. What the trial measured (2026-12-26)

Five clips, all the owner's own dunks, all screen recordings of posted video. Every clip is 30 pictures a second
recorded at 60, so **half of all frames are repeats** (61 of 114 unique in one take, 63 of 126 in another).

"Body size" is shoulder to hip to knee to ankle in pixels, which does not change with posture. Standing height is
about that divided by 0.79 (assumption: a typical body's proportions).

| Clip | Body size | Standing height (est.) | Athlete tracked | Notes |
|---|---|---|---|---|
| Grey wall, fixed low camera, alone | 350 px | 440 px | 81/85, 92/95, 119/127 frames in the three attempts | The camera looks up and the floor is not in the picture. Ankles are outside the picture on 38 to 71% of tracked frames. On the approach, knees and ankles are guesses on 100% of frames |
| Yellow wall, side-on, fixed camera, seated row behind | 265 to 290 px | 335 to 365 px | 107/113 on the clean take (run-in 37/37, gather 12/12, flight 48/48, landing 10/16) | One-body mode followed a seated person on 119 of 660 frames |
| Outdoor, wide and far | 150 px | 190 px | 208/221 on the first dunk, 657/856 overall | Nobody else in the picture. Small, so limbs are coarse |
| Second gym, wider, slow pan | 170 to 180 px | 215 to 228 px | 217/230 on the first dunk | Ankle noise 13 to 15% of body size against 4 to 6% on the fixed side-on clip |
| Event floor, handheld, crowd, cuts | 349 px in the best shot | 441 px | 83/85 in the best shot (1.4 s) | Seven shots of 0.8 to 2.5 s between cuts. In the shot with a ring of people the tracker followed a spectator for most of it. Close-ups unusable |

### Following the wrong person

- With the app's one-body setting on the side-on clip: athlete on 522 frames, someone else on 119, nobody on 19
  (of 660). The switches happen while he enters or leaves the picture: a still, seated body wins over a blurred
  one at the edge.
- Asking for up to four bodies and keeping the one that moves like him: athlete on 560 of 660.
- **A crop that follows him made it worse**: athlete on 62 frames, someone else on 582. Video mode keeps looking
  where it last saw a body, and the crop makes the people behind him larger too.
- On the grey-wall clip the tracker did not switch to the person standing by the far wall in the frames checked.
  After he left the picture it drew a false body on the hoop for a few frames.
- A square crop of the grey-wall clip gave no gain (same frames found, a few lost). Scaling the whole picture up
  cannot help: the model scales its input back down. Only real pixels on the body help.

### Noise

Measured on unique frames, as what is left after a short smooth curve is fitted through each point.

| When | Torso | Wrists | Ankles | 3D bone length changes |
|---|---|---|---|---|
| Near rest (walking slowly after the landing) | 2.3 px, 0.9% of body | 3.2 px, 1.2% | 5.0 px, 1.9% | 3 to 10% |
| Through the dunk, side-on clip | 9 px, 3.2% | 31 px, 10.8% | 17 px, 5.9% | 9 to 25% |
| Through the dunk, grey wall | 9 to 11 px, about 3% | 26 to 38 px, 7 to 11% | 22 to 34 px, 6 to 10% | 13 to 44% |

The dunk rows are an upper bound: a 30-a-second clip cannot separate a fast arm from noise.

### Which joints are lost, and when

On the clean side-on take, the tracker marked these as guessed (confidence under half):

- Wrists 57% of frames and elbows 72%. Worst on the run-in (wrists 84%) and landing (wrists 80%, elbows 100%).
  The arm on the far side of the body and the hand on the ball are hidden for most of the move.
- Knees 24%, ankles 23%. On the landing, ankles 60%, and 6 of 16 landing frames had no body at all.
- Shoulders and hips were never lost. The head was lost on 2% of frames.
- Take-off and flight tracked on every frame. The hang at the rim is where the arm reads worst: the hand, the ball
  and the rim merge.

### Is the depth usable?

**At rest, roughly. Through the dunk, no.** The 3D points are the model's guess from one picture. On the clean take
the hip line's facing jumped more than 30 degrees between frames 9 to 11 times in 1.9 seconds, and bone lengths
changed by up to a quarter. Those jumps are the model swapping left and right or front and back. A single side
view carries no real information about twist, so spine turn and which leg leads are guesses.

---

## Assumptions and limits

- assumption: standing height is body size (shoulder to hip to knee to ankle) divided by 0.79.
- assumption: `data/captured-clips/` is the right home for exported clips. It is not under `public/`, so nothing
  in it ships.
- The tool has not yet been run on a video filmed to the guide. Every pass so far is a synthetic take.
- The synthetic athlete is a stick figure filmed with no perspective. Real lenses bend the floor line a little.
- Intake is a terminal script, not a page in the app, and needs `ffmpeg` on the computer.
- A squat take that starts moving on its first picture can be refused for a jump at its first frames. Stand still
  first.
- One further recording from the trial was not tracked: it is another account's video with no owner statement
  covering it.
