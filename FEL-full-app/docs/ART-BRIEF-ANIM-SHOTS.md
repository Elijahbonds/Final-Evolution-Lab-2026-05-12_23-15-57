# Animation brief: the shot clips the game still borrows (lane/game-shots, 2026-12-08)

**Owner, 2026-12-07** (the pick for closing the gap to a console basketball game): *"Shots fit the moment. The game picks the right
shot for the situation: floaters, fadeaways, step-backs, layups by approach angle, dunks by run-up. How closely you're guarded really
changes the odds. Moves chain into each other smoothly instead of snapping between clips."*

lane/game-shots built the picking (`lib/babylon/hoops/shotSelect.ts`, group "Hoops · shots") **with the clips the rig already has**.
Where a shot type has no clip of its own, the game plays the nearest one and the type is a label and a price, not a body. This file
lists every such gap, and every clip that would take away a snap the entry match could not (`lib/babylon/anim/entryMatch.ts`), as
blocks to paste to the art agent. Everything outside the blocks is for us.

**No copying.** Generic basketball terms only. No name, signature move, likeness, animation data or UI of any game or real player is
used, copied or described. The commercial sim is a feel benchmark, nothing more.

---

## 0. The rules every clip follows

| Rule | Value | Why (where the repo reads it) |
|---|---|---|
| Rig | the **22-bone FEL spec, unprefixed names** (`Hips`, `Spine`, `Spine1`, `Spine2`, `Neck`, `Head`, `LeftShoulder`, `LeftArm`, `LeftForeArm`, `LeftHand`, …, `LeftUpLeg`, `LeftLeg`, `LeftFoot`, `LeftToeBase`). A Mixamo 65-bone file is accepted and normalized at load | `docs/AGENT-OPERATING-RULES.md` (owner 2026-09-03): keep the 22-bone spec; Gate 0 `lib/babylon/anim/rigNormalize.ts` |
| Format | glTF 2.0 binary `.glb`, one clip per file, named as below; or the keyframes as a table (degrees per bone per key) we author into `anim/authored/basketball.ts` | today's hoops clips are pose-key clips (`poseClip.ts`) |
| Root | **in place** — no root translation; the game moves the body (`finishStride`, `fadeDrift`, `gatherWish`) and the hop height (`finishHopY`) | a clip that moved the root would fight the game's own motion |
| Rate | 30 keys a second or more; ease-in / ease-out keys, no linear pops | `anim.polishBlend` eases what is left; it should have nothing to ease |
| Marks | say the time (seconds from the first key) of: **the release** (the ball leaves the hand), **take-off** and **feet-down**, and for gathers **each foot's plant** | the game paces a clip so its release lands on the meter's green and its landing on feet-down (`HoopsMoves.FINISH_RELEASE_KEY_SEC`, `FINISH_LAND_KEY_SEC`) |
| Hands | the ball in the **named hand**; the other hand on the ball's side until the release (two-hand gathers) | `anim.polishHandBall` puts the palm on the ball within 0.2 m |
| Pairs | every one-handed clip comes as a **mirrored pair** `…_left` / `…_right` (the hand) | the pick sends the ball to the hand away from the defender |
| Start pose | the first key is **mid-stride as a dribble jog leaves it** (left foot forward for `_lr` clips, right foot forward for `_rl`), not a square stance | see §2: the entry match measured the gap |

---

## 1. Shot types and the clip each plays today

| Shot (HUD name) | When the game picks it (`shotSelect.ts`) | Clip today | Missing |
|---|---|---|---|
| RUNNER | driving in, still pushing at the rim, 3.4–4.6 m out, a body ahead | `bball_floater` / `_left` (a two-foot floater) | **a one-foot runner** (A1) |
| FLOATER | 2.2–3.4 m, or a protected rim | `bball_floater` / `_left` | — |
| FADEAWAY (face-up) | set, him on your chest (≤ 1.35 m, in front), the stick pulled off the rim | `bball_fadeaway` (the post fade; one clip both ways) | **a face-up fade, a drift left / right pair** (A2) |
| BASELINE FADE | drifting across while giving ground | `bball_fadeaway` | the drift pair (A2) |
| STEP-BACK | the step-back dribble, or the stick pulled back with him 1.35–2.4 m off | `bball_stepback_gather` + its release | — |
| PULL-UP / PULL-UP — ACROSS | moving ≥ 1 m/s, no runner | `bball_pullup_gather` + `jumpshot` | **a left-hand-dribble pull-up gather** (A3), **a drift pull-up** (A4) |
| (side-step jumper) | not picked: no clip | — | **side-step gathers** (A5) |
| FINGER ROLL | down the middle (≤ 28°) at ≥ 2.6 m/s, open | `bball_finger_roll` / `_left` | — |
| BASELINE LAYUP | along the baseline (≥ 62°) | `bball_layup_gather` / `_left` (the wing layup) | **a baseline layup pair** (A6) |
| EURO STEP | off the wing, him 1–2.4 m ahead in your path | `bball_euro_step` / `_left` | — |
| LAYUP (both feet orders) | every layup | one gather per hand, one foot order | **the other foot order** (A7) |
| POWER LAYUP | not picked: no clip | — | **a two-foot power layup** (A8) |
| contested jumper / layup | every contested release (the odds change; the body does not) | `jumpshot`, the layup gathers | **a contested jumper and a mid-air adjust** (A9) |
| TWO-HAND FLUSH (short run-up) | a clean straight dunk off < 1.2 m of run-up | `dunk_finish_two_hand` (the standing flush) | **a two-foot jump-stop dunk** (A10) |
| TOMAHAWK (long run-up) | a clean straight dunk off ≥ 3 m of run at pace | `dunk_finish_tomahawk` | **a one-foot running one-hander** (A11) |

---

## 2. What the entry match measured (why the start poses matter)

Measured on the 1v1 rig (`scripts/probes/game-shots/shots-ext.mjs`, the entry match's log): the weighted mean angle between the body
as it is at the squeeze (spine, neck, arms, both legs) and each clip's FIRST frame, and the best frame of its first 30 %:

| Clip | Pose gap at the first frame | Best in the first 30 % |
|---|---|---|
| `bball_layup_reverse_left` | 54° | the first frame |
| `bball_layup_gather` | 50° | the first frame |
| `bball_finger_roll` | 37–57° | the first frame |
| `bball_floater` / `_left` | 29–58° | the first frame |
| `bball_hop_step` | 43° | the first frame |
| `bball_euro_step` / `_left` | 30–40° | the first frame |
| `bball_hook_left` | 43–59° | the first frame |
| `bball_fadeaway` | 23–26° | the first frame |
| `bball_stepback_gather` | 26–31° | 7–15 % in: 15–24° |

Every one of them opens from a square stance, so a body arriving mid-stride on the other foot is 30–60° away and nothing later in the
clip is nearer: the entry match (built, `hoops.shotEntryMatch`) has nothing to choose between and ships off. **The single most useful
delivery for "moves chain instead of snapping" is A7 (each gather in both foot orders) and the `rl` / `lr` start poses in the rules
above**; with them the match picks the twin whose first frame is the stride the body is on.

---

## 3. The blocks (paste each one whole)

### A1 — the runner (one foot, off the stride)

> **Paste to the art agent.** Basketball animation, original work, no real player or game referenced. Skeleton: 22-bone humanoid
> (Hips, Spine, Spine1, Spine2, Neck, Head, Left/Right Shoulder, Arm, ForeArm, Hand, UpLeg, Leg, Foot, ToeBase), Y up, facing +Z,
> root in place (no translation), 30+ keys/s. Clip `bball_runner_right` and its mirror `bball_runner_left` (the shooting hand). A
> RUNNING FLOATER taken in stride 4 m from the rim: the first key is a dribble jog mid-stride; the ball is gathered in two hands on the
> next step, the player takes off from ONE foot (the left foot for the right hand), the knee of the free leg drives up, the ball is
> pushed up and released one-handed from in front of the forehead at the top of a short hop (high, soft arc, wrist flick), the body
> keeps travelling forward, lands on the take-off foot then the other. Length 0.65 s. Marks: gather 0.10 s, take-off 0.20 s, release
> 0.28 s, feet-down 0.62 s. Smooth ease in/out, no pops.

### A2 — the face-up fadeaway, drifting left and right

> **Paste to the art agent.** (Same skeleton and rules as A1.) Clips `bball_fade_faceup`, `bball_fade_drift_left`,
> `bball_fade_drift_right`. A FACE-UP FADEAWAY JUMPER from a set stance 4–5 m out with a defender close: a short dip, a two-foot jump
> straight back (the drift clips: back and to that side, shoulders turned away from the defender), the ball rises to above the head and
> is released at the top of the jump with the upper body leaning back about 15°, the free hand guards in front, the legs split slightly
> for balance, landing on both feet behind the take-off spot. Length 0.8 s. Marks: take-off 0.18 s, release 0.38 s, feet-down 0.78 s.

### A3 — the pull-up off the left-hand dribble

> **Paste to the art agent.** (Same rules.) Clip `bball_pullup_gather_offhand`. A PULL-UP JUMPER GATHER from a left-hand dribble at a
> jog: the last bounce is caught with the left hand and swung across the body into the right (shooting) hand during a 1-2 stop
> (right foot, then left foot plants), shoulders square to the rim by the second plant, ending in the jump-shot set position (the ball
> at the forehead, the right elbow under it). Length 0.3 s; the jump itself is the existing jump shot. Marks: plant 1 0.12 s,
> plant 2 0.24 s.

### A4 — the drift pull-up (moving across)

> **Paste to the art agent.** (Same rules.) Clips `bball_pullup_drift_left` / `_right` (the way the body drifts). A PULL-UP JUMPER
> taken while moving sideways along the arc: one hop-stop gather sideways, the jump carries a half step further sideways, the shoulders
> stay square to the rim through the release, landing a half step to the side. Length 0.9 s (gather included). Marks: gather end 0.3 s,
> release 0.58 s, feet-down 0.88 s.

### A5 — the side-step jumper

> **Paste to the art agent.** (Same rules.) Clips `bball_sidestep_gather_left` / `_right`. A SIDE-STEP: from a dribble facing a close
> defender, one long lateral hop off the outside foot to the side (about 0.8 m), both feet land together square to the rim, the ball
> brought to the set position. Length 0.4 s, ending in the jump-shot set position. Marks: take-off 0.08 s, landing 0.3 s.

### A6 — the baseline layup

> **Paste to the art agent.** (Same rules.) Clips `bball_layup_baseline_right` / `_left` (the hand nearer the baseline). A LAYUP DRIVING
> ALONG THE BASELINE: the body runs parallel to the end line, a two-step gather (inside foot, outside foot), take-off from the inside foot,
> the ball laid up with the outside hand off the near side of the backboard square, the body turned slightly toward the court, landing
> under the rim. Length 0.7 s. Marks: take-off 0.22 s, release 0.32 s, feet-down 0.7 s.

### A7 — the layup gather from the other foot

> **Paste to the art agent.** (Same rules.) Clips `bball_layup_gather_rl` / `bball_layup_gather_left_rl`: the same right- and left-hand
> layups as the existing gathers, but the first key is a jog stride with the OTHER foot forward, so the gather begins on the opposite
> step (a short skip keeps the two-step count, take-off from the foot opposite the shooting hand). Length 0.7 s. Marks: release 0.30 s,
> feet-down 0.70 s.

### A8 — the power layup

> **Paste to the art agent.** (Same rules.) Clips `bball_layup_power_right` / `_left`. A TWO-FOOT POWER LAYUP through a body: a jump
> stop on both feet 1 m from the rim, the ball held in two hands at the chin, shoulders braced, a strong two-foot jump, the ball laid
> off the glass with the named hand while the other arm shields, landing on both feet. Length 0.75 s. Marks: jump stop 0.12 s,
> take-off 0.3 s, release 0.42 s, feet-down 0.74 s.

### A9 — the contested jumper and the mid-air adjust

> **Paste to the art agent.** (Same rules.) Clip `bball_jumpshot_contested`: the jump shot with a defender's hand in the face — a higher
> set point, the ball released a beat later at the top, the upper body leaning away from the hand, a shorter follow-through. Length
> 1.0 s, release 0.5 s. Clips `bball_layup_adjust_right` / `_left`: a layup that changes in the air — the ball pulled down past a hand
> and laid up from under the arm on the far side. Length 0.8 s, release 0.48 s.

### A10 — the two-foot jump-stop dunk

> **Paste to the art agent.** (Same rules.) Clip `dunk_jumpstop_two_hand`. From a SHORT approach (one or two jog steps), a jump stop on
> both feet under the rim, a deep load, an explosive two-foot jump, a two-hand dunk, a brief hang on the rim, landing on both feet.
> Length 0.9 s. Marks: jump stop 0.15 s, take-off 0.35 s, ball through the rim 0.55 s, feet-down 0.88 s.

### A11 — the one-foot running dunk

> **Paste to the art agent.** (Same rules.) Clips `dunk_running_one_hand_right` / `_left`. From a LONG sprinting approach, take-off from
> one foot a long stride from the rim (about 2 m), the free knee drives, the ball carried in one hand high and thrown down through the
> rim with no wind-up, landing on both feet past the rim. Length 0.7 s. Marks: take-off 0.1 s, ball through 0.4 s, feet-down 0.68 s.
