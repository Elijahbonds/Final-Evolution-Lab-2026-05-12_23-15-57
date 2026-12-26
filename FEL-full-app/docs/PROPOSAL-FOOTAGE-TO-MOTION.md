# Proposal: filmed footage to game motion

**A trial and a plan, not a build.** Owner, 2026-12-26, asked whether filmed footage can drive the game's body
animation, and sent phone screen recordings of his own posted dunk clips. This is what one afternoon's trial showed,
and what a real pipeline would need.

Nothing from the footage is in the repository: no frame, no picture, no pose data, no draft clip. The trial ran in a
scratch folder and only this document is committed. No package and no model was added.

**The short answer: usable with purpose-shot footage. Not usable from posted clips.** The best posted clip gave a
draft that reads as a dunk for about 0.7 of its 1.8 seconds (gather, take-off, flight, reach) and as noise at both
ends (run-in and landing). Every fault traces to how the clip was filmed, and a capture guide fixes most of them.

---

## 1. What already exists (all reused, nothing new written in the app)

| Piece | What it does | Where |
|---|---|---|
| Pose tracker | MediaPipe Pose Landmarker (BlazePose), version 0.10.35, served from our own hosting. 33 body points per frame: a 2D set in the picture and a 3D set in metres centred on the hips. Lite and full models | `public/pose/`, `lib/pose/assets.ts`, `lib/pose/PoseService.ts`, `lib/babylon/nexus/neuro-mirror/pose/mediapipe-adapter.ts` |
| Pose to rig adapter | Turns tracked frames into the rig's joint stream: fixes leg lengths, lifts the pelvis, reads flight height from the picture, marks weak stretches | `lib/motion-lesson/adapter.ts` |
| Retarget | Any joint stream to pose keys: wrists and ankles as body targets, elbow poles, torso lean and turn, crouch. Smooths, finds the front from the toes | `lib/babylon/anim/mocapRetarget.ts` |
| Clip builder | Pose keys to a clip on the 22-bone rig, solved per body so any avatar can play it | `lib/babylon/anim/poseClip.ts`, `lib/babylon/anim/mocapClip.ts` |
| Player | Plays a set of pose keys on the athlete | `components/motion-lesson/motion-player.tsx`, `motion-stage.tsx` |
| Quality guard | Reads a clip's joints for seams, pops, limbs through the body, foot hold | `lib/babylon/anim/authored/clipQuality.ts`, `scripts/library-clip-quality-tests.ts` |
| Owner's recorder | Guided takes from the owner's camera, numbers only, no video | `components/dev/pose-recorder/`, `docs/MIRROR-CAPTURE-PROTOCOL.md` |
| Credits | Already has a line for the owner's own capture | `lib/credits/credits.ts` |

What a clip needs today: pose keys at about 20 a second, each with hand and foot targets, elbow poles, a few bone
angles and the hips' height. Travel across the floor is not in the clip; the mode's code moves the body.

The trial fed video frames to the same tracker in a headless browser, with the same options the app uses (video
mode, one body, full model). It loaded with no network: 0 requests left our own files. It took 47 to 96 ms a frame
on this machine's software renderer.

---

## 2. What the trial measured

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

## 3. What the draft looked like

The clean side-on take (1.77 s, 36 keys) went through the existing adapter and retarget unchanged and played on the
male kit body in the real player. It was compared with the source at ten moments.

- **Reads as his dunk:** the gather crouch, the two-arm lift into take-off, the flight with the legs trailing, the
  one-arm reach at the top. The hips rose 1.00 m, read from the picture.
- **Reads as noise:** the first two moments of the run-in (arms behind the head, trunk twisted: he is seen from
  behind there) and the landing (the body turns to face away, a hand on the hip, then nothing).

The grey-wall take gave less: a raised knee and little else. With no floor in the picture the flight height cannot
be read, and the legs are guesses for the whole approach. The event-floor shot gave a run step, a tucked jump and a
reach, seen from behind, with a camera that moves, so its height is not trustworthy either.

**What every draft lacks**

| Missing | Why |
|---|---|
| Travel across the floor | The clip format carries height only. The run-in plays on the spot until the mode moves the body |
| True jump height | Needs the floor in the picture and a camera that does not move |
| Hands on the ball | The tracker has no ball and no grip. Wrists are hidden behind the ball or the body |
| Fingers | Three coarse points a hand, not usable |
| Foot contact | Ankles are noisy and nothing pins a planted foot. The feet slide |
| Spine twist and facing | Not visible from one side view; the model guesses and flips |
| The landing | Blur, crouch and people behind him: the tracker drops out |
| Half the frame rate | A posted clip is 30 a second. A dunk's arm swing needs 60 or more |

---

## 4. What a production pipeline needs

### Capture guide for the owner

1. **Camera on a tripod, locked.** No pan, no zoom, no handheld. Hip to chest height, level.
2. **Film the original.** The phone's own camera file, never a screen recording and never a posted copy.
3. **60 pictures a second or more**, at 1080p or 4K. Use the fast shutter that bright light allows, so limbs are
   sharp and not smeared.
4. **Whole body in the picture for the whole move**, feet and the floor under them included, with the highest
   reach still inside the top edge. Aim for the body at least 500 px tall at its smallest.
5. **Two views are far better than one.** One square to the side, one about 45 degrees to the front. Start both
   with a clap so the takes line up. One view cannot give twist or depth.
6. **Nobody else in the picture.** An empty wall behind. If someone must be there, they stay out of frame.
7. **Light:** even, bright, from the front or side. No window or sun behind the athlete.
8. **Clothing:** fitted, and a different colour from the wall and the floor. Shorts above the knee, sleeves above
   the elbow, shoes that contrast with the floor.
9. **Each take:** stand still facing the camera for two seconds, do the move once, stand still for two seconds.
   Three good takes of each move.
10. **A height reference:** a mark on the wall at a known height, or the rim in the picture.

### Processing steps

1. Track each view at its true frame rate, asking for several bodies and keeping the athlete.
2. With two views, solve each joint's 3D position from both. This step does not exist yet (section 6).
3. Clean up: remove left and right swaps, hold bone lengths, fill short gaps, smooth by joint speed.
4. Foot lock: find the frames a foot is planted and pin it there. The retarget pins the lower ankle only.
5. Retarget and build the clip with the code in section 1.
6. Hand pass by an animator or by the existing hand code (`HandIK`, `ballCarry`, `dunkHand`): the ball, the grip
   and the fingers never come from the camera.
7. Root motion: the mode owns travel. The captured hips path is kept as a reference for the mode's speed curve.

### Passing the quality guard

A captured clip passes the same guard as an authored one, with no allowance for being a capture:
`clipQuality.ts` reads seam, pop, limbs through the trunk, head or other leg, foot hold and elbow wander, and
`scripts/library-clip-quality-tests.ts` fails the suite on any of them. The trial's drafts were **not** run through
the guard. From the strip, the side-on draft would be expected to fail on pops (the facing flips) and on foot
hold. Foot faults are fixed in the clip, not by changing the foot planter (owner, 2026-12-26).

### Consent and rights

- Only the owner's own movement, or a consenting adult's with a written yes on file. Never anyone under 18.
  Never video taken from another person's account or from a broadcast.
- The owner's own clips that other accounts posted are usable for his motion on his word.
- Motion only. A logo, banner, vehicle, venue mark or other brand element in the footage never appears in the
  game without that brand's written yes.
- Bystanders are never tracked, stored or described. A take with other people in it is cropped or re-shot.
- Source video stays on the owner's device. The repository holds numbers only (pose keys), as the pose recorder
  already does.
- Credit: each captured clip is listed on the credits page under the owner's own capture line in
  `lib/credits/credits.ts`, with the performer named only if they ask to be.

---

## 5. Effort

| Step | Size |
|---|---|
| Video-file intake for the existing tracker (the trial's scratch tool, made a dev page) | Small |
| Athlete picking with several bodies, swap repair, gap fill, speed-based smoothing | Medium |
| Foot lock in the retarget | Medium |
| Two-view 3D solve with camera calibration | Large |
| Hand and ball pass per clip | Small per clip, every clip |
| Guard run and fixes per clip | Small to medium per clip |

A single-view pipeline is about two weeks of work and gives side-plane moves (jump shot, layup, slide) at
reference quality. The two-view solve is what makes a dunk or a crossover usable as shipped animation.

## 6. Dependencies and models (owner decisions, none taken)

- **Nothing new is needed for the single-view path.** It runs on the tracker and models already in the app.
- A heavier pose model from the same family would track small and blurred limbs better. It is a larger file to
  host, and for capture work it need not ship to players.
- The two-view solve can be written in-house with no package, or done by an outside motion service from video.
  The repository's notes say the owner has used such a service before; whether to use one again is his call.
- A model that lifts one view to stable 3D would need a new dependency. Not recommended before two views are tried.

## 7. First shot list

**Basketball** (three takes each, two views)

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

---

## 8. Assumptions and limits of this trial

- assumption: standing height is body size divided by 0.79.
- assumption: on the side-on clip, a small still body low on the wall is a seated person and not the athlete.
  That rule was set by eye for this clip.
- The noise figures through the dunk include real fast motion the fit could not remove.
- The tracker's speed was measured on a software renderer and says nothing about a phone.
- The drafts were judged by eye from still moments, not from playback at speed, and were not run through the
  quality guard.
- One further recording was not tracked: it is another account's video with no owner statement covering it.
