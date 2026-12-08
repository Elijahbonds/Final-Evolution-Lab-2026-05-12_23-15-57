# 1v1 on a phone against the console bar: a measured gap list (lane/console-1v1, 2026-12-03)

The owner (chat, 2026-12-03): **"Help me figure out what would make the gameplay better right now. Console grade quality."** In the
multiple-choice answers the owner judges **1v1** first, on a **phone with touch controls**. All four areas feel least console grade:
controls and movement, the camera, the AI, and impact and juice. The owner plays on the **live site**, which is behind `main`.

Two more directions came later the same day. First: **"The next deploy basketball wise should compete against 2k."** The top
commercial basketball sim is the **feel and quality benchmark only**. This file copies none of its names, art, modes, UI, button
layouts or systems. It only describes qualities anyone can observe from outside. `docs/SPEC-STICK-2K-DECODE.md` is the precedent.
Second: **"Make the touch controls feel like 2K too."** Touch controls get their own section (§4).

This lane only audits and reports. **No gameplay code and no tuned number changed.** The new and extended files are probes:
`scripts/probes/console-1v1/**`, plus a 4-line additive hook in `scripts/probes/move-feel/feel-ext.mjs` (`MF_TESTS`).

---

## 0. The answer in one paragraph

On a pad, the controls already meet a console bar: a press moves the body in 2 frames, every flick fires in 1 frame, and the shot
meter answers in 1 frame. The camera's old jerk and shiver are gone. The AI no longer rolls dice for blocks or steals. Four other
things keep 1v1 off the console bar on a phone today. **(1) The touch controls are a gamepad drawn on glass.** The dribble stick is
fixed in place, so a thumb that lands off its centre already counts as a push. With the thumb model in §4 (2 mm landing error, a 7 mm
flick), only **58 %** of flicks throw the move the player meant, against a bar of ≥ 95 %. The right thumb has to cover TURBO, the
dribble stick and SHOOT, so the moves that need two of them at once cannot be made: the escape moves, a sprint while dribbling, and
TURBO with SHOOT. Box-out, post-up / sit-down defence and the glass call have no button at all. **(2) Pushing right does not run
right.** The 1v1 camera is swung 32° toward the sideline. From the check, screen-right is therefore 123° away from the way the player
faces, and the game reads that as a **retreat**. The player backs off at 3.0 m/s with TURBO held while screen-left sprints at 6.4 m/s.
**(3) What you see is small and stiff.** Upright, the athlete is about **8–9 % of the screen's height** (about 11 mm). The hero shows
**70–150 bone pops a minute** in natural play. The feet still slide **9–14 cm a frame** whenever the run is not straight (out of a
turn, sideways, backwards) and in the defensive slides (bar 3 cm). **(4) The AI defender is easy:** 1 stop in 12 scripted possessions,
and 7 of 11 shots went up uncontested once he was beaten.

Impact is broad on sound, hit-stop and the crowd. On a phone it is thinner: the camera punch is cut to a quarter on the 1v1 view, there is no slow-motion for the biggest plays, and iOS gets no haptics at all. Several of the owner's
impressions are already fixed on `main` and are just not live yet (§8). A deploy fixes those straight away.

---

## 1. What was measured, on which build

**Release measured:** `lane/finish-release` @ `5be87353` (= `origin/main` @ `5be87353`; `main` has been fast-forwarded to the release).

**What is live:** the live site (`final-evolution-lab.web.app`, Cloud Run revision `ssrfinalevolutionlab-00312-tim`) does not report
a commit. So the feel-panel catalogue was read out of the **live JavaScript bundles**: 104 lazy chunks, every knob id with its shipped
default. It was compared with the catalogue of each release commit. The live catalogue matches **`c7aa53aa`
(2026-11-30 11:08 PT) exactly** (535 knobs, 0 differences). Every later commit differs: 2 differences at `9a6b982a`, 77 at the release.
`assumption:` live = `c7aa53aa`, or a commit with the same knob catalogue between `cf1cdc96` and `9a6b982a`. Probe:
`scripts/probes/console-1v1/live-knobs.mjs` (read-only GETs of the public site's static chunks; `--selftest`).

| Tag | Source | Where |
|---|---|---|
| **[HEAD]** | Headless on the real modules: `move-feel/stick-feel.mts` (the handler's controller), `move-feel/stride-cover.mts`, `hoops-p09/rulebook-measure.mts` (the shot rules), `hoops-gap/rival-sim.mts` (the 1v1 rival, 300 possessions a tier, `--def humanset`), `hoops-close/drive-sim.mts`, `hoops-gap/slide-bench.mts` (defensive feet), and **new**: `console-1v1/touch-flick.mts` (the dribble stick under a thumb), `console-1v1/retreat-cone.mts` (which stick directions run and which retreat) | `scripts/probes/**` |
| **[RIG]** | The real 1v1 in the hoops-gap browser rig (esbuild dev bundle, Chromium on SwiftShader, deterministic 1/60 s clock, seeded, PRO), drawn or `NODRAW=1 WD_OFF=1`, **in the phone's shape**: upright `195×422` (half of 390×844, same aspect) and sideways `422×195`. Runs: move-feel's locomotion tests (`QS=dummy=1`, the rival stood off), the `input` tests, and natural bot-vs-bot games with the **new** camera and framing recorder (`console-1v1/camera-ext.mjs` over `hoops-play/flow-ext.mjs`), plus `poss` runs | `scripts/probes/hoops-gap/drive.mjs` |
| **[TOUCH]** | **New** `console-1v1/touch-deck.mjs`: the real `TouchOverlay` on the 1v1 stage of a 390×844 phone (upright) and an 844×390 phone (sideways), with real multi-touch (CDP touch points, each finger its own id) | as named |
| **[PERF]** | `hoops-gap/perf.mjs` through `hoops-play/perf-set.sh`: 390×844, DPR 3, touch, 4× CPU throttle, prod bundle, `PLAY_S=6` (5.5 s of play; a 12 s run did not finish inside its hold on the shared box) | as named |
| **[C]** | Code read at `5be87353`, `file:line` | |
| **[PRIOR]** | An earlier lane's number, cited with its doc | |

**Controls checked first** (CLAUDE.md: verify a probe against a known-good control before trusting it):
- `stick-feel.mts SELFTEST=1`: the turn equals its closed form. Its default table matches MOVE-FEEL §5's "after" table exactly (jog 90 % at 250 ms, stop 150 ms / 0.29 m, sprint stop 217 ms / 0.69 m).
- The rig's jog stop reads **150 ms / 0.29 m**, the same as headless.
- `retreat-cone.mts SELFTEST=1`: straight at the rim reaches 6.39 m/s and straight away is capped at 3.04 m/s with the facing held. The rig measured the same trap at **3.02 m/s** (screen-right with TURBO, facing held at 180° for 60 frames).
- `touch-flick.mts SELFTEST=1`: a perfect thumb throws 8 of 8 directions. A landing at 0.8 of the radius throws one flick on a fixed stick and none on a floating one. The model's premise was read off the real component: a thumb landing 40 px off the dribble stick's centre sends **0.83** upright and **0.98** sideways on contact [TOUCH].
- `camera-analyze.mjs --selftest` and `cam-move.mjs --selftest`: synthetic eyes with known answers.
- The [TOUCH] multi-touch tests run only after a control confirms that the lift call releases exactly the finger it names. The first version lifted the wrong finger; the control caught it, and those numbers were discarded.
- `rulebook-measure`, `rival-sim` and `slide-bench` match their own lanes' published tables (HOOPS-GAP-PLAN §2, §2b).

What the rig is not: a person. The natural-game bot pokes often, fouls often and shoots poorly, so its AI numbers are a sample, not
the truth. Each AI read below says whether it comes from the bot or from the headless sim with a human-like defender.

---

## 2. The bar: what "console grade" means here, in numbers

The benchmark is the best-selling console basketball sim, as **qualities anyone can observe**: no names, layouts or systems from it.
Where the repo already has a bar (HOOPS-GOAL-GAP §1 C/M/A/P, MOVE-FEEL, the owner's 2026-10-20 QUALITY rules), it is used. Bars this
lane adds are marked `assumption:`, with the reasoning.

| Area | Bar | Source |
|---|---|---|
| Press → motion | ≤ 3 frames of game logic (≤ 50 ms); ≤ 100 ms glass-to-pixel on a phone | C1; owner 2026-10-20 "≤ 100 ms on phones" |
| Every press answered | 100 % of presses answered (sound, motion or a word) | C3 |
| Dribble moves | ≥ 95 % of flicks fire the move meant, **on the device the player holds**; ≤ 1 % fire with no flick meant | C4; `assumption:` the touch half is this lane's: a console stick never fires on contact, so a touch stick must not either |
| Shot | meter and body ≤ 1 frame; a timing window you can read, with a grade on every shot | C6; MOVE-FEEL |
| Time to speed | 90 % of jog pace ≤ 0.25 s | C5 |
| Stops | jog ≤ 0.25 s / ≤ 0.6 m; sprint ≤ 0.30 s / ≤ 0.8 m | C5; `assumption:` the sprint row is this lane's (C5 gives only the jog) |
| Turns | 90° within 10° ≤ 0.25 s at a jog, ≤ 0.30 s at a sprint; no one-frame jumps over 34 m/s² | MOVE-FEEL #5; SPEC-HOOPS-MOTION-DECODE weight class |
| **The stick means the screen** | a held direction runs that way on screen. The same push left and right gives the same speed (mirror symmetric) | `assumption:` new. A console sim's broadcast view keeps the stick's meaning, and a retreat comes from pulling **back**, not from a sideways push |
| Foot slide | planted-foot slide p90 ≤ 3 cm a frame, every gait | M1 |
| Pops | ≤ 4 per possession for the hero; **severe (≥ 3 000 °/s) 0** | M2 |
| Camera turn | p99 ≤ 120 °/s outside cuts; 0 one-frame snaps outside a cut | P1; MOVE-FEEL phase 8 bar |
| Camera shiver | a fixed point's on-screen wobble p99 ≤ 1 px | `assumption:` 1 px is below what the eye sees on a phone |
| Possession reset | a clean cut **or** a slide: no 0.3–1.5 m one-frame jolts | `assumption:` new; a jolt reads as a glitch, a cut reads as editing |
| Phone framing | hero, rival and rim on screen ≥ 98 %; **hero ≥ 12 % of the screen's height upright** | ≥ 98 %: improve-camera's gate. `assumption:` 12 % ≈ 100 px ≈ 17 mm on a 390×844 phone, the size where a dribble move and a foot plant read; today's 8–9 % is ~11 mm |
| AI no dice | blocks and steals come from hand meets ball; jumps are timed | A1 (owner 2026-10-20) |
| AI defence on you | 1–4 stops per 10 of your possessions | A2 |
| AI variety | ≥ 6 distinct actions per 10 possessions, entropy ≥ 2 bits; tiers differ; **reads and punishes your habit** | A3; `assumption:` the habit read is this lane's (the Difficulty contract has `tendencyLean`) |
| Possession length | 6–12 s | A4 |
| Fair game | the PRO rival ≈ 1 point a possession against a patient, tight defender | HOOPS-GAP-PLAN §2b |
| Impact | every big event gets **sound + hit-stop + camera punch + haptic + crowd + particle/UI pop**; the biggest add a beat of slow-motion; reduced motion cuts shake and slow-mo | owner 2026-10-20 "one shared impact kit" |
| Frame time | 60 fps where the phone holds it, else an even 30; the JS frame p95 fits the budget | P2 |
| Touch | §4.1 | §4 |

**Honest scope.** The things we can match on a phone:
- feel: response, stops and turns;
- the camera;
- an AI that plays real basketball;
- impact and juice;
- touch controls built for glass.

All of these are engineering. Things a AAA console content budget buys, which we will not match in one phase:
- motion-capture scale: thousands of clips, signature styles, and a transition for every state pair;
- broadcast presentation: commentary teams, a live 3D crowd, licensed music;
- the depth of modes.

The first list is what the next deploy can close. The second list is the long arc (§7).

---

## 3. The scorecard: today on the release vs the bar

### 3.1 Controls and response (pad or keyboard input; touch is §4)

| Read | Today (release) | Bar | Verdict | Source |
|---|---|---|---|---|
| Stick onset | **33 ms** (2 frames); first press of the game **50 ms** | ≤ 3 frames | at the bar. The first press was 383 ms in HOOPS-PLAY #4; fixed by `hoops.introPressPlaysOn` 1, already live | [RIG input] |
| Jog 90 % / turbo 90 % | **233 / 283 ms** | ≤ 250 ms jog | at the bar (the turbo is the owner's `hoops.kickSec` 0.1) | [RIG], [HEAD] |
| Shot press → meter / body | **17 / 17 ms** | ≤ 1 frame | at the bar | [RIG] |
| Shot press → ball up 5 cm | 17–33 ms (one 267 ms: the pull-up gather's own dip) | ≤ 4 frames | at the bar | [RIG] |
| Shot tapped 0.1 s into a spin | **217 ms** on the release (**533 ms live**) | ≤ 220 ms buffer (C2) | **fixed, not live**: `hoops.spinShotCutsHalf` 0 → 1 on 2026-12-01 | [RIG]; HOOPS-PLAY #5 |
| Flicks answered (pad) | **8 / 8** standing, **8 / 8** jogging, 17 ms each | ≥ 95 % | at the bar | [RIG input] |
| Shot timing feedback | the meter, a PERFECT band, the grade with ms on every shot; green = make, outside = miss | readable window, a grade on every shot | at the bar. The width is the owner's (§10) | [C], [HEAD] |
| **Screen direction → run** | from the check: screen-right, down-right and down **retreat at 3.04 m/s with TURBO held and the facing locked**; screen-left sprints 6.39 m/s | mirror symmetric | **gap** (§6 #2) | [HEAD retreat-cone], [RIG] |

The bearings (clockwise from screen-up) that lock into the retreat, for a handler facing the rim at the check, run from **87° to 207°**.
A symmetric cone would be centred on screen-down (180°). This one is centred 33° to the right, so a plain push to the right (90°) falls
inside it by 3°.

### 3.2 Movement

| Read | Today | Bar | Verdict | Source |
|---|---|---|---|---|
| Stop from a jog / a sprint | **150 ms / 0.29 m**; **217 ms / 0.69 m** (rig: 150 / 0.29; 217 / 0.67) | 0.25 s / 0.6 m; 0.30 s / 0.8 m | at the bar | [HEAD], [RIG] |
| 90° turn, within 10° | jog **233 ms** (348 °/s); sprint **300 ms** (275 °/s) | 0.25 / 0.30 s | at the bar | [HEAD] |
| Turbo kick / cut brake, one frame | **23 / 17 m/s²** | ≤ 34 m/s² | at the bar (move-feel's switches, live since 11-17) | [HEAD] |
| Speed curve on the stick | smooth (0.44 → 0.46 of the stick: 2.38 → 2.44 m/s; the old +56 % cliff is gone) | no cliffs | at the bar | [HEAD stick-feel] |
| **Foot slide p90, by gait** (one deterministic run each) | straight lines at the bar: walk **1.5 cm**, jog **2.5–3.0**, sprint **1.0–1.9**, drive 2.1; **a jog out of a turn 12.0**; **sideways dribble 10.1–13.5**; **backwards + behind-the-back 12.6**; through a 90° cut 9.0 | ≤ 3 cm | **gap** wherever the run is not straight | [RIG feel-ext, by anim state] |
| Defensive feet | bench: slide right **4.5 / 10.4 cm** at 1.5 / 2.5 m/s, slide left 1.9 / 4.2, backpedal **2.7 / 5.6 / 9.9** at 1.5 / 2.5 / 3.5 m/s; in the 1v1 (the stick thrown left and right on defence): slide **8.6**, backpedal **9.8**, closeout **10.3**, the run **9.4–12.6**, the stance 6.9 | ≤ 3 cm | **gap** (unchanged since HOOPS-GAP-PLAN) | [HEAD slide-bench], [RIG feel-ext slide] |
| **Pops, natural play** | hero **103 / 148 / 71 a minute**; severe **3 / 26 / 1** a minute (three games: upright s7, s11, sideways s7) | ≤ 4 a possession; severe 0 | **gap** | [RIG camera-ext + page.js analyse] |
| Bodies overlap | 0 frames under 0.6 m; closest 1.08 m | 0 | at the bar | [RIG flow] |

### 3.3 Camera (1v1 is the high sideline view since 2026-11-21, `hoops.oneVOneCam` 1: live and release alike)

| Read | Today, upright (s7 / s11) | Sideways (s7) | Bar | Verdict |
|---|---|---|---|---|
| Turn in play, p99 | **0 °/s** | 0 | ≤ 120 | at the bar: the view never turns |
| Stick bending | 0° (the view never turns; `hoops.stickFrameHold` 1) | — | 0 | **fixed** (MOVE-FEEL #1, live) |
| Shiver: the rim's on-screen wobble p99 | **0.85 / 1.3 px** (0.6 / 1.3 % of frames over 1 px) | 0.48 px | ≤ 1 px | at the bar (the follow camera's shiver, MOVE-FEEL #2, is gone with the view) |
| **Intro hand-over** | the hero is **off the right edge for 20 frames** (NDC x 1.1–3.0), then the view **snaps 36° in one frame** (2 164 °/s) | the same | no snap outside a cut | **gap**, once a game |
| Possession resets | 9 cuts a minute (clean), plus **~3 one-frame jolts a minute of 0.5–1.0 m** | the same | clean cut or slide | small gap |
| Hero / rival / rim on screen | **99.6 / 95.1–95.5 / 98.5–99.1 %**; all three **94.8–94.9 %** | **100 / 100 / 100 %** | ≥ 98 % | **gap upright** (the rival is let go first) |
| **Hero's drawn height** | **8–9 % of the screen** (p10 5–6 %, p90 11 %): about 70 px, **11–12 mm** | 10 % (p90 13 %) | ≥ 12 % upright | **gap** |
| Hero's feet in the deck's band (bottom 30 %) | 0.6 % of frames | (the deck is at the sides) | ≈ 0 | at the bar (`hoops.highCamPortraitLift`) |
| Camera punch on a big play | the high view takes **25 %** of the follow's push-in (`HIGH_CAM_PUNCH` 0.25, `HighSidelineCam.ts:51`, applied at `CameraDirector.ts:795`) | the same | a visible punch on big plays | **gap** (felt in §5) |

### 3.4 AI

| Read | Today | Bar | Verdict | Source |
|---|---|---|---|---|
| Blocks / steals | hand meets ball (`hoops.blockDiceOn` 0, `hoops.stealDiceOn` 0, `hoops.myStripHandOn` 1); the AI times its jump off its read | no dice | at the bar | [C] |
| AI stops on my possessions | **1 in 12** scripted possessions (a strip), **0 blocks in 11 releases**; **7 of 11 of my shots met contest 0.00**, 5 after a spin that "beat him" (the bot spins a lot); 0 in 6 in the natural games | 1–4 per 10; a beaten man recovers | **gap** (just under the band, and no recovery) | [RIG poss, bot] |
| Rival variety (1v1, `humanset` defender) | PRO **9.2 actions / 10 possessions, 2.96 bits**; ELITE 9.0, 2.98; ROOKIE 5.9, 1.97 (his kit by design) | ≥ 6, ≥ 2 bits, tiers differ | at the bar | [HEAD rival-sim, 300 a tier] |
| Rival possession length | PRO **6.9 s**, ELITE 7.4, ROOKIE 5.5 (sim); 8.9 s median in the bot games | 6–12 s | at the bar | [HEAD], [RIG] |
| Rival makes against a tight, patient defender | PRO jumpers **42 %**, layups **40 %**; ELITE 55 / 52 % (the release's re-tuned hands; ≈ 1 point a possession at PRO per hoops-calls) | ≈ 1 pt a possession at PRO | at the bar **on the release**. Live plays the old hands (PRO 71 ms; ≈ 0.54 pts a possession) | [HEAD]; §8 |
| Cutting off a straight drive | PRO: a straight drive never gets by (0 %); 25–45° off his line, by every time, gap 1.08–1.12 m | readable | at the bar | [HEAD drive-sim] |
| **Reads your habit** | the rival's offence adapts to what beat you (`rivalOffense.ts:228`). The **defender never reads you**: `tendencyLean` (`Difficulty.ts:128`) has no caller, so the same move, side or spot is never anticipated | punishes a repeat | **gap** | [C] |
| Possession reset after a make | 0.77–1.0 s, live 91–92 % of the game; a big play's replay ≤ 2.5 s, any press skips it | ≤ 2.5 s | at the bar | [RIG flow] |

### 3.5 Frame time on the phone profile

[PERF] (390×844, DPR 3, touch, 4× CPU throttle, prod bundle, 5.5 s of play, seed 7; one run):

| Read | Today | Bar | Verdict |
|---|---|---|---|
| JS update / animation a frame, p50 | **4.7 / 1.9 ms** (update p95 16.5 ms) at 4× throttle; `assumption:` ÷4 for a phone ≈ 1.2 / 0.5 ms | fits a 16.7 ms frame | at the bar on the game side |
| Draws / meshes | **86 / 45** | `mobileBudget.json` onevone 202 / 83 | at the bar |
| **Shader programs linked during play** | **9** in the first 5.5 s, the worst 216 ms on SwiftShader (PBR variants: clear-coat, sheen, subsurface) | 0 (compile at load) | **gap**: a hitch the first time each material shows. `assumption:` a phone GPU compiles faster than SwiftShader, but a 20–100 ms stall still drops frames |
| Garbage | 13.5 MB/s churn, 1 033 GCs a minute (4× throttle) | low churn | known; the perf lane's (MOVE-FEEL #6) |
| Frame p50 / p95 (whole frame) | 72 / 182 ms, **dominated by SwiftShader's CPU rendering** (62 ms a frame) | 60 fps or an even 30 | not readable here: the owner's real-phone PERF tab (`docs/PHONE-PERF-CHECK.md`) is the instrument for this |

The rig's own drawn runs report 60 fps on its virtual clock, which says nothing about a phone. On the game side the frame fits. On a
real phone the open questions are the in-play shader compiles and the GC churn, not the scene's size.

---

## 4. Touch controls against the console bar (the owner's 2026-12-03 direction)

### 4.1 The touch bar

`assumption:` this bar comes from what console-quality phone sports games publicly show. It is a feel benchmark only: no layout,
button art or names are taken from anywhere. 1 mm = 6.1 CSS px on a 390-px-wide phone (the move-feel lanes' assumption).

| # | Bar |
|---|---|
| T1 | The move stick **floats** (it appears under the thumb), re-centres on lift, ≥ 10 mm to full speed, a 8–12 % dead zone, a speed curve with no cliffs |
| T2 | Dribble moves come from a **gesture surface that never fires on contact**: ≥ 95 % of natural flicks throw the meant move, ≤ 1 % fire with no flick meant |
| T3 | Every action button ≥ 9 mm, ≥ 2 mm clear of its neighbours, inside the thumb's arc (≤ 40 mm from its corner) |
| T4 | **No two-button chords on one thumb.** Sprint, and the modifier on a move or a dunk, come from the stick itself (push past a ring, double-tap and hold) or from the other thumb |
| T5 | Every verb the game reads has a touch path. **Labels follow the context**: offence and defence, with and without the ball |
| T6 | Every touch answers (motion, sound or haptic); multi-touch never loses a touch or steals a pointer |
| T7 | Safe areas respected in both orientations; the controls fade or stay out of the action; a first-play ghost hint for the gestures |
| T8 | Haptics where the device has them (`navigator.vibrate`: Android); a non-haptic cue (sound and visual) everywhere, including iOS Safari, which has none |

### 4.2 Measured [TOUCH] [HEAD] [C]

**What ships today** (all ON on the release and live): `touch.floatStick` 1 (the move stick floats, 144 px base, 10 % dead zone),
`touch.dpadTapOn` 1 (1v1 reads no d-pad: a hollow socket), `ui.hudZonesUpright` 1. On the release only, not live:
`ui.deckFadeOverBody` **0.5** (the action buttons drawn see-through upright).

| Bar | Today, upright 390×844 | Sideways 844×390 | Verdict |
|---|---|---|---|
| T1 move stick | floats: the landing is a standstill (0, 0); 172×136 px zone (28×22 mm); full speed **11.5 mm** from the landing; 10 % dead zone; re-centres on lift; a second finger landing in the zone is ignored (the stick keeps the first finger's push, [TOUCH]); smooth curve [HEAD] | 24×19 mm zone, full speed 10.0 mm | **at the bar** (the owner's 2026-11-17 choice, built) |
| T2 dribble stick | **fixed** 96 px (15.8 mm) circle, full deflection at 48 px (7.9 mm); a landing 20 / 40 px off centre sends **0.42 / 0.83** at once (0.49 / 0.98 sideways) | 13.4 mm | **gap** (§4.3) |
| T3 buttons | SHOOT, BLOCK, CHARGE 64 px = **10.5 mm**; TURBO 56 px = 9.2 mm; edge to edge: **BLOCK–SHOOT and BLOCK–CHARGE −4.6 px (they overlap)**, TURBO–SHOOT 8 px (1.3 mm), SHOOT–CHARGE 20 px (3.3 mm); the thumb's corner to SHOOT 37.6 mm, BLOCK 40.6, TURBO 44.6 | 8.9 mm buttons, 21.9 mm from the corner; BLOCK–SHOOT −3.9 px; the TURBO pill overlaps BLOCK by 15 px | size OK; **spacing below 2 mm**; TURBO at the arc's edge |
| T4 chords | **TURBO, the dribble stick and SHOOT are all under the right thumb**: TURBO → SHOOT 11.2 mm, TURBO → dribble 27.9 mm. The escapes (TURBO + flick), the sprint move (TURBO + flick) and the drive dunk (TURBO + SHOOT) are two-control chords on one thumb. `hoops.stickSprintFallback` 0 means a full push never sprints, so sprint is TURBO only | TURBO → SHOOT 16.2 mm | **gap** |
| T5 verbs and labels | 1v1's deck: X **SHOOT** (hold), Y **BLOCK**, B **CHARGE** (hold), A hollow (`modeVerbs.ts:153`). **No L1** (box-out / brace), **no L2** (post-up on offence, sit-down "intense" defence), **no R1** (glass call) on the deck (`PlayerSlot.ts:166–174` reads them; `hudHints.ts` drops "L1 BOXES OUT" from the hint on touch because no such button exists). On defence the X slot still says **SHOOT** although it is the steal (tap) and the contest (hold); 1v1 passes no `overrides` (`basketball-babylon.tsx:178`); 3v3 does | the same | **gap** |
| T6 answers and multi-touch | every live button buzzes on press. Two thumbs: the move stick held at full right while the other thumb presses and releases SHOOT keeps (1, 0) throughout, and SHOOT's press and release both arrive. A second finger in the move zone is ignored, and its lift leaves the stick alone. **The dribble stick follows a second finger that lands on it** (it jumped from (0, −0.83) to (0.63, 0.21)), ignores the first finger from then on, and **zeroes when the second lifts while the first is still down**, so the first finger's touch is lost until it lands again: `AnalogStick` takes any new pointer (`TouchOverlay.tsx:192`) and its up handler checks no id (`:194`) | the same | **gap** (dribble stick only) |
| T7 safe areas, fading, first play | safe-area insets on both columns (`TouchOverlay.tsx:45–46`); upright, the deck fades to 0.5 on the release; the first 3 plays show a one-line text hint (`hudHints.ts` HINT_PLAYS 3); **no gesture ghost** (nothing shows a flick, a hold or a rotation) | full-bleed console view | partly |
| T8 haptics | Android: `navigator.vibrate(10)` on every button press, **twice** per press (the button's own call, `TouchOverlay.tsx:399`, and the bus's `HAPTIC.tap`, `InputBus.ts:289`: 4 calls for 2 taps measured); game events buzz through `feel.impact` (`gameFeel.ts:89`, 8–30 ms). The handle cues (a cross's catch, an ankle-breaker) rumble a **gamepad only** (`handleFx.ts:91`). **iOS: nothing**; the fallback is sound and the on-screen cue | — | partly |
| Latency | the deck emits on the same event, so the game sees it next frame (2 frames to motion, §3.1). A phone adds its touch and display pipeline (`assumption:` 50–80 ms, not measured on a device) | — | at the bar in the game's part |

### 4.3 The dribble stick under a thumb [HEAD touch-flick]

The thumb model (`assumption:`): it aims at the stick's centre and lands with a round Gaussian error σ. A flick then travels L px along
the meant direction (± 12° aim error) in 80 ms, at 60 Hz pointer moves. The reader and the stick math are the real ones. 8 directions ×
1 000 flicks a cell.

| Stick | σ landing | L = 30 px (5 mm) | L = 45 px (7.4 mm) | L = 60 px (9.8 mm) |
|---|---|---|---|---|
| **Fixed (today)** | 1 mm (6 px) | 21 % meant · 4 % wrong · 75 % none | **83 %** · 14 % · 3 % | 86 % · 14 % · 0 % |
| | 2 mm (12 px) | 27 % · 17 % · 56 % | **58 % · 28 % · 15 %** | 69 % · 30 % · 1 % |
| | 3 mm (18 px) | 22 % · 33 % · 45 % | 41 % · 43 % · 16 % | 51 % · 46 % · 2 % |
| Floating (comparison) | any | 0 % (under the 0.72 flick ring) | **94 %** · 6 % · 0 % | 94 % · 6 % · 0 % |

Resting a thumb on the fixed stick for 0.5 s with no flick meant: at σ 2 mm, 1.6 % throw a move on contact and 3.7 % start PAUSIN'.
At σ 3 mm, **16 %** throw a move and **12 %** start PAUSIN'. A floating stick: 0 % / 0 %. The floating stick's 6 % of wrong moves is the
±12° aim error against 45° sectors. A wider diagonal band, or a flick read from the travel rather than the landing, would take part of
it. Read: on today's stick, with a 2 mm landing error, about four moves in ten come out wrong or not at all. On a pad the same reader
answers 8 of 8 (§3.1).

### 4.4 Touch: what the next deploy can fix, and what takes longer

**Next deploy (code only, each behind a knob, off = today):**
1. a floating dribble zone that never fires on contact (#1), with the pointer guard (#11);
2. sprint from the left thumb, so TURBO + a move and the drive dunk stop being one-thumb chords (#3);
3. context labels and the missing verbs: SHOOT ↔ STEAL / CONTEST, POST / SIT DOWN on the hollow slot, box-out automatic on a miss (#4);
4. a wider diamond upright, so no buttons overlap (#12);
5. a single buzz per press (not two), and `vibrate` on the handle cues.

**Longer arc:**
1. a gesture ghost that teaches the flick, hold and rotation on the first play;
2. a layout editor (drag the buttons, scale the sticks);
3. a left-handed mirror;
4. a touch-tuned shot meter (a thumb is looser than a trigger: `assumption:`; an owner call, §10).

The owner-only touch choices are §10 items 2–5.

---

## 5. Impact and juice, per event (1v1, release) [C]

`feel.impact(s)` (`gameFeel.ts:86`) is the shared kit: a hit-stop of 30 + 50·s ms (capped at 120), a camera shake, `navigator.vibrate(8 + 22·s)`
and the impact sound. "Punch" = `CameraDirector.pulse`, cut to 25 % on the 1v1 view.

| Event | Sound | Hit-stop | Camera | Haptic (phone) | Crowd / MC | Particles / UI | Missing against the bar |
|---|---|---|---|---|---|---|---|
| Made jumper / three | score + **CC0 net swish**, impact | 50 ms (`OneVOneMode.ts:1455`) | shake 0.06; punch 0.5 / 0.85 → **0.13 / 0.21 effective** | 17 ms | cheer (CC0) + MC line | rim spring / net squash / hoop flash (HoopJuice); score pop | a felt punch; a "swish" moment flash on a perfect green |
| Dunk / poster | the one slam thud (`contactPunch`) | `contactPunch` | punch 0.6 / 0.85 → 0.15 / 0.21 | via impact | cheer 0.5 / 0.8, MC, erupt on a poster | net burst, dust on a poster; replay ≤ 2.5 s | **slow-motion beat** (the owner's 2026-10-20 "brief slow-mo on biggest"; 1v1 has none, `OneVOneMode.ts:3592`) |
| Block (mine) | impact + cheer | 50–60 ms | shake 0.1–0.12; punch 0.8 → 0.2 on a dunk swat | 19 ms | MC "block", crowd erupt | sparks; REJECTED banner | slow-mo; a louder punch |
| Steal (mine) | impact | 40–50 ms | none | 16–17 ms | MC + crowd ooh | banner | particles; a camera beat |
| Ankle-breaker | crowd ooh (synth), cheer, squeak | 45 ms | punch 0.45 → **0.11** | 14 ms (impact); the handle rumble is **pad-only** | MC ankles + erupt (down) | ANKLES banner, dust when he falls; replay | the punch; a phone buzz from the handle cue |
| Cross catch / plant | ball slap, sneaker squeak (CC0) | 35 ms (impact 0.1 a move) | none | 10 ms (impact) | — | — | — (close to the bar) |
| Buzzer (ELITE shot clock) / game end | **whistle only**; no horn | — | — | — | MC win/loss + crowd | end card | a horn |
| Foul | whistle | — | — | — | MC + groan | banner | (fine: a foul should not punch) |
| Contact bump | contact voices (`hoops.contactVoiceOn`: **release only**, not live) | 0.3–0.5 impact | shake | yes | — | dust | — |

Dribble bounce, catch, swish, rim, squeak, cheer and the crowd bed are **CC0 recordings** since hoops-sound 11a (live). The crowd
around a 1v1 court is a rail and a sound bed, not a 3D stand (HOOPS-AAA-GAP-SHOW sinker 8; a long-arc item).

---

## 6. The ranked gaps (top 12)

Ranked by what the owner will feel first on a phone × how far it is from the bar. Size: S ≤ 1 day, M a few days, L a lane or art.
"Tuned risk": would the fix move a number the owner has felt. Every fix ships behind its own knob, and off = today exactly.

| # | Gap (what the owner feels) | Today vs bar | Root cause (`file:line`) | Fix sketch | Size | Tuned risk | Knob today? | Phase |
|---|---|---|---|---|---|---|---|---|
| 1 | **Dribble moves misfire on the phone**: the wrong move, none, or one on touch-down | 58 % meant / 28 % wrong at 2 mm, 7 mm flicks; up to 16 % fire on contact; bar ≥ 95 % / ≤ 1 % | the dribble stick is the fixed `AnalogStick` (`TouchOverlay.tsx:170–204`): the vector is thumb − fixed centre from the first contact; the reader's flick is "home → past 0.72 in 0.16 s" (`StickHandle.ts:23–30`) | a **floating dribble zone**: the centre under the thumb at contact, flicks read from the travel (as `FloatStick` does for the move stick); optionally the whole right half of the screen above the buttons as the gesture surface | S–M | none (touch geometry; the reader unchanged) | no (only `touch.floatStick` for the move stick) | **2** |
| 2 | **"Right" backs away**: pushing right from the check retreats at 3 m/s with TURBO held; left sprints | screen 87°–207° locked at **3.04 m/s, facing held**; left 6.39 m/s; bar: mirror symmetric | the retreat rule judges the stick against the handler's facing (`BasketballCore.ts:399`, `HoopsStick.ts:194–198`, "more than 120° from facing"). The 1v1 view is swung 32° (`HighSidelineCam.ts:41`), so screen-right is 123° | read "back" in the **screen** frame (the camera's flat axes, which the 1v1 view never turns) or against the rim line minus the view's swing; and/or **TURBO cancels the retreat** (turn and run) | S | **yes**: the retreat cone's shape (`hoops.retreatSpeedK` 0.7 is felt) | the cap only (`hoops.retreatSpeedK`), not the angle | **2** |
| 3 | **One thumb, three controls**: TURBO + a move, TURBO + SHOOT impossible on glass | TURBO → SHOOT 11 mm, → dribble 28 mm, all right thumb; bar: no one-thumb chords | portrait puts TURBO beside the diamond (`TouchOverlay.tsx:154–156`); sprint is TURBO only (`PlayerSlot.ts:213`, `hoops.stickSprintFallback` 0) | **sprint from the move stick** (a push past an outer ring, or a double-tap-and-hold on the floating stick, on the LEFT thumb); escapes = a flick thrown while that sprint is on; the drive dunk = SHOOT while sprinting | M | **yes**: the owner chose "same push, same speed" (2026-11-17) — a ring past full tilt keeps that rule inside the ring | partly (`hoops.stickSprintFallback` is the old 0.85 fallback) | **2** |
| 4 | **Missing verbs and wrong labels on touch** | no box-out, post-up / sit-down defence or glass button; SHOOT shown on defence | `modeVerbs.ts:153–158` (3 verbs + a hollow socket); no `overrides` from `basketball-babylon.tsx:178` | context labels (SHOOT ↔ STEAL / CONTEST, CHARGE ↔ SCREEN); the hollow A slot becomes **POST / SIT DOWN** (L2: the same verb by possession, as `PlayerSlot` already reads it); box-out automatic on a miss | S | none | no | **2** |
| 5 | **The athlete is small upright** | hero **8–9 %** of the screen height (≈ 11 mm); all three on screen 94.8 %; bar ≥ 12 % and ≥ 98 % | the high view's fit backs away to keep the rim and both players (`HIGH_CAM_PULL_MAX` 1.6, `HIGH_CAM_ZOOM_MAX` 1.6, `HighSidelineCam.ts:56, 71`) on a narrow screen; its distance 11.2 m and height 6.8 m (`:37–39`) are the desktop's | an **upright preset**: closer and lower when the play is tight, let the rim go before the rival, a portrait-only band | M | **yes**: camera distances are tuned (hoops-cam, owner's "stationary like a high camera") | yes (`hoops.highCam*`, 13 knobs) | **2** |
| 6 | **Feet slide whenever the run is not straight**; the defence skates | straight runs 1.5–3.0 cm (at the bar); **a jog out of a turn 12.0, sideways dribble 10–13.5, backwards 12.6**, a cut 9; defence 8.6–12.6 in the 1v1; bar 3 cm | no start / stop / plant / side-step clips; loops change by crossfade (`basketballTree.ts:148–149`, `:189`); the stepping-defence clips are wired but absent (`hoops.steppingDefenceOn` 0) | the stepping-defence clips (an art job, GATE 0, `docs/ART-PROMPTS.md`) + a side-step dribble, turn-start and plant clips; phase-matched loop changes | L | none (animation) | yes (`hoops.steppingDefenceOn`, waits on art) | 3 / longer arc |
| 7 | **Pops** | **71–148 hero pops a minute**, severe 1–26 a minute; bar ≤ 4 a possession, severe 0 | hand change, contact reaction, defend layers, loop crossfades (GAMEPLAY-CLEAN §4i; HOOPS-GOAL-GAP §3e) | a hand-change clip; reactions by direction; per-pair blends; the inertial blend where it wins | L | none | partly (`anim.inertial`, off for hoops: it did not beat linear) | longer arc |
| 8 | **Big plays don't hit hard on a phone** | punch at 25 %; no slow-mo; no phone buzz on the handle's catch / ankles; iOS no haptics | `HIGH_CAM_PUNCH` 0.25 (`HighSidelineCam.ts:51`); 1v1 has no slow-mo (`OneVOneMode.ts:3592`); `handleFx.ts:91` pad-only | a punch made for the high view (a short FOV kick rather than a push-in); a 0.2–0.3 s slow-mo on posters, blocks at the rim and ankle-breakers (off under reduced motion); `vibrate` on the handle cues; a sound-and-flash fallback for iOS | S–M | **yes**: the punch share is a camera number | partly (`HIGH_CAM_PUNCH` is a constant, no knob) | **3** |
| 9 | **The game starts with a whip** | hero off-screen for 20 frames, then a **36° one-frame snap** (2 164 °/s); bar: no snap outside a cut | the intro eases to the follow's play pose and the high view takes over on its last frame (`CameraDirector.ts:889–960` intro vs `:710` high pose) — inferred from the rig (yaw 176° → 212° at the hand-over) | hand the intro over to the **high view's** pose (or cut cleanly while the letterbox is closed) | S | none | no | **2** |
| 10 | **The AI defender is easy to beat and never learns** | **1 stop in 12** possessions; 0 blocks in 11; **7 of 11 shots uncontested** after a beat; `tendencyLean` has no caller; bar 1–4 stops per 10, a beaten man recovers, a repeat is read | `Difficulty.ts:128` unused; `DefenderBrain` (`BasketballCore.ts`) reads position only and has no trail-and-contest from behind once beaten | PRO/ELITE: a trail contest from behind (a chase-down hand) after a beat, and a lean toward your last 6 moves' favourite (`adaptRate` 0.35 / 0.75); ROOKIE unchanged | M | medium (difficulty feel; flag the rates) | no | 2 (AI) |
| 11 | **Dribble stick: a second finger steals it** | the stick follows the finger that landed last and zeroes when any finger lifts | `TouchOverlay.tsx:192–195` (no pointer-id guard; `FloatStick` has one, `:226`) | the same `active` guard as the floating stick | S | none | no | **2** |
| 12 | **Buttons touch each other** | round-button edges −4.6 px (overlap) upright; bar ≥ 2 mm clear | the diamond is 148 px for 64 px buttons (`TouchOverlay.tsx:367`) | a wider diamond upright (172 px) or 58 px buttons with a 64 px hit area | S | none | no | **2** |

**Below the top 12, still open**:
- 9 shader programs compiled during play: a hitch the first time each material shows (§3.5);
- small jolts on a possession reset (about 3 a minute);
- the double buzz on every press;
- no horn at the buzzer;
- no gesture ghost on the first play;
- the ROOKIE rival's narrow kit (by design).

---

## 7. The next-deploy cut against the longer arc

**Next deploy: one phase, the biggest felt difference on a phone in 1v1.** All are code, all go behind knobs, none needs art:
1. **#1** a floating dribble zone (S–M), with **#11** the pointer guard (S): moves fire as meant.
2. **#2** "right runs right" (S): the retreat read in the screen frame, or TURBO cancels it. It needs the owner's feel call.
3. **#3** sprint on the left thumb (M): the escapes and the drive dunk become possible on glass.
4. **#4** the missing verbs and context labels (S).
5. **#9** a clean intro hand-over (S).
6. **#12** button spacing (S).
7. **#8 in part**: a punch made for the high view, a short slow-mo on posters and ankle-breakers, and `vibrate` on the handle cues (S–M).
8. **#5** an upright camera preset (M), A/B on the owner's phone. It moves tuned camera numbers, so it needs the owner's word.
9. **And deploy the release** (§8): the items listed there are already better on `main`.

**Longer arc** (content, art or many lanes):
- #6 feet (new stepping-defence, side-step and plant clips: GATE 0 art);
- #7 pops (a hand-change clip, reactions by direction);
- #10 in full (the habit read, with its own measurement over many possessions);
- a 3D crowd round the court;
- commentary depth (one TTS voice today);
- motion-capture volume.

---

## 8. Fixed in `main`, not live yet (a deploy helps immediately)

Read from the knob diff (live = `c7aa53aa`) and the commits since. Each one is ON on the release and OFF or old on the live site:

| What the owner may have felt | Fixed on the release by | Measured |
|---|---|---|
| "A shot during a spin waits" | `hoops.spinShotCutsHalf` 0 → 1 (owner 2026-12-01) | 533 → **217 ms** [RIG] |
| "The rival can't score when I play him tight" | `hoops.aiTiming{Rookie,Pro,Elite}Ms` 100/71/52 → 75/38/28 (owner "You can tune it") | PRO ≈ 0.54 → **≈ 1 point** a possession (hoops-calls); PRO jumpers **42 %** vs a tight man [HEAD] |
| Bumps are silent | `hoops.contactVoiceOn` 0 → 1 | — |
| Jagged edges on the phone | `look.phoneAA` 0 → 1 (FXAA at every density) | — |
| The buttons cover the players upright | `ui.deckFadeOverBody` 1 → 0.5 | — |
| The court and crowd look flat | `venue.courtDetailV2`, `crowd.varietyV2`, `look.bodyFormLight` 0.3, `look.phoneSkySoft`, `look.phoneFeetPool` 0.6, `look.discOverCourt` | — |
| Slow to load | `perf.poseClipFast` 1, `perf.onlookerClipsOnly` 1 | — |
| (3v3, not 1v1) pass variants, roll man, shot IQ, PnR defence, the 3v3 high camera, the drive-by hand | `hoops.passVariantsOn`, `screenerRollOn`, `rollScoreOn`, `aiShotIqOn`, `pnrCoverageOn`, `threeVThreeCam`, `driveByHandOn` | their lanes |

**Already live** (so not the cause of an impression from the live site):
- the move-feel switches;
- the floating move stick;
- the high 1v1 camera;
- the first-press fix;
- hand-meets-ball blocks and steals;
- the rival chasing loose balls;
- the CC0 hoops sounds;
- the shot rulebook.

---

## 9. The earlier audits' gaps: where each stands today

| Audit · gap | Status at `5be87353` |
|---|---|
| GOAL-GAP 1 blocks are dice | **fixed** (hand meets ball; `blockDiceOn` 0) |
| GOAL-GAP 3 no defence on my drives | **partly**: 0 → 1 stop in 12 (bar 1–4 per 10); blocks are geometric now but 0 in 11; a beaten defender never recovers (#10) |
| GOAL-GAP 4 stops float | **fixed** (150 ms / 0.29 m; 217 ms / 0.69 m) |
| GOAL-GAP 5 moves don't fire | **fixed on a pad** (8/8, 8/8); **open on touch** (§4.3) |
| GOAL-GAP 6 / AAA 6 the rival is predictable / can't shoot | **fixed** (variety 9.2/10; PRO ≈ 1 pt a possession on the release, **not live**) |
| GOAL-GAP 7 / MOVE-FEEL 3 / GAP-PLAN 1 feet slide | **partly**: the forward jog 3.0 cm (at the bar); sideways / backwards / out of a turn 10–13.5 cm and defence 8.6–12.6 cm **open** (`steppingDefenceOn` off, waits on art) |
| GOAL-GAP 9 boards are dice | **fixed** (`boardBounceOn` 1) |
| GOAL-GAP 10 bodies overlap | **fixed** (0 frames) |
| GOAL-GAP 12 pace / replays | **fixed** (≤ 2.5 s, any press skips) |
| GOAL-GAP 13 / MOVE-FEEL 1–2 camera bends, jerks, shivers | **fixed by the high view** (0 turn, 0.85–1.3 px wobble); **new**: the intro snap (#9), the upright size (#5) |
| MOVE-FEEL 4 the phone stick | **fixed** for the move stick (`touch.floatStick` 1); **open** for the dribble stick (#1) |
| MOVE-FEEL 5 one-frame changes | **fixed** (23 / 17 m/s²) |
| MOVE-FEEL 6 frame pacing | **partly**: draws 86 (budget 202), JS 4.7 ms at 4×; **9 shader compiles in play** and 13.5 MB/s churn remain (§3.5) |
| MOVE-FEEL 8 / PLAY 4 the first press | **fixed** (50 ms) |
| AAA 1 / GC the hand-change arm snap | **partly** (p06's lead and dwell); pops 71–148 a minute remain (#7) |
| AAA 2–5 shots by dice, unreadable outcomes, moves on a roll, the pull-up exploit | **fixed** (one rulebook, `moveReadOn` 1, the gather closeout) |
| AAA 10 the showtime "none" | **partly**: none 70 % = early / late 70 % now (no longer worse than not pressing) |
| AAA 12 every athlete the same | **fixed in casual** (the builder's ratings) |
| PLAY 1 reaching too strong | **fixed** (`myStripHandOn` 1) |
| PLAY 2 the 1v1 loose board | **fixed** (`rivalChaseBoardOn` 1; 0 stalls in the rig) |
| PLAY 5 the spin and the shot | **fixed, not live** (§8) |
| PLAY 6 the ghost shot | **fixed** (`makeBeatHoldsShot` 1) |
| GAP-PLAN 5 the crossover step's pops | **open** (clip, GATE 0) |
| GAP-PLAN 6 sound on contact | **fixed, not live** |
| GAP-PLAN 7 the hop step's foot | **open** (clip) |
| STICK-2K-DECODE the map | **done** on a pad; on touch the gesture surface is the gap (#1, #3) |

---

## 10. The owner's choices

All are reversible. Each comes with the recommendation first.

1. **"Right runs right"** (#2): read the retreat in the screen frame (recommended), or let TURBO cancel the retreat, or both. It changes
   the retreat rule of 2026-10-24 (`hoops.retreatSpeedK`). The high view of 2026-11-21 is what swung that rule onto screen-right.
2. **Sprint on the left thumb** (#3): a push past an outer ring on the floating move stick (recommended: keeps "the same push is always
   the same speed" inside the ring), or a double-tap-and-hold, or keep TURBO as a button.
3. **The dribble surface** (#1): a floating dribble zone where the stick is today (recommended), or the whole right half of the screen
   above the buttons.
4. **Layout preset / left-handed mirror / adjustable stick size**: none exists today. Recommended: one stick-size slider (0.8–1.3×) and a
   mirror switch, after #1 and #3 land.
5. **Shot timing aid**: the meter and the PERFECT band are on. The green's width is the owner's open feel test (`hoops.jumpGreenScale` 1
   vs 0.62, 2026-11-12). Recommended: keep 1 on touch. A thumb's timing is looser than a trigger's (`assumption:`).
6. **The upright camera** (#5): a closer, lower upright preset (recommended, A/B on the panel), or keep the stationary high view as is.
7. **Slow-motion on the biggest plays** (#8): recommended 0.25 s at 0.4× on posters, rim blocks and an ankle-breaker that drops him;
   off under reduced motion.
8. **Deploy the release** (§8): the felt items listed there are already fixed on `main`.

---

## 11. Pictures

JPG sheets in the lane's scratchpad (not committed; `scripts/probes/console-1v1/sheet.mjs` redraws them from the runs). The folder is
`/tmp/claude-0/-home-user-Final-Evolution-Lab-2026-05-12-23-15-57/e156aa0c-5ac6-5a64-b2e0-57cb533692fe/scratchpad/console-1v1/pics/`:

| File | Shows | Gap |
|---|---|---|
| `touch-dribble-stick.jpg` | the real upright deck (TURBO, SHOOT and the fixed DRIBBLE stick under one thumb), and the flick model: today's stick against a floating one | #1, #3 |
| `stick-right-retreats.jpg` | a compass of stick directions from the check (run against locked retreat), and the rig's speed trace: right + TURBO stays at 3 m/s, left + TURBO reaches 6.3 | #2 |
| `camera-upright.jpg` | four upright frames of real 1v1 play (three live, one replay for scale), and the intro hand-over: the hero off-screen for 20 frames, then a 36° one-frame snap | #5, #9 |
| `feet-slide.jpg` | planted-foot slide per frame by gait against the 3 cm bar | #6 |

---

## 12. How to re-run

```
# headless (cpu-short each)
npx tsx scripts/probes/move-feel/stick-feel.mts                 # SELFTEST=1 = the control
npx tsx scripts/probes/console-1v1/retreat-cone.mts             # SELFTEST=1
npx tsx scripts/probes/console-1v1/touch-flick.mts              # SELFTEST=1; env R, N, FLICKS
npx tsx scripts/probes/hoops-gap/rival-sim.mts --mode 1v1 --tier all --def humanset --n 300
npx tsx scripts/probes/hoops-gap/slide-bench.mts --speeds 1.5,2.5,3.5 --dirs left,right,backleft --over none
npx tsx scripts/probes/hoops-p09/rulebook-measure.mts ; npx tsx scripts/probes/hoops-close/drive-sim.mts
# the rig (one gate-lock hold each; the bundle: node scripts/probes/hoops-gap/build.mjs <site> dev --dev)
/home/user/wt/gate-run.sh 900 scripts/probes/hoops-gap/run-set.sh <site> <out> \
  "onevone ext EXT=$PWD/scripts/probes/console-1v1/camera-ext.mjs TAG=cam7 SEED=7 VIEW=195x422 NODRAW=1 WD_OFF=1 FLOW_FRAMES=3600" \
  "onevone input TAG=in7 VIEW=195x422 NODRAW=1 WD_OFF=1 TESTS=stick,shot,buffer,flick" \
  "onevone ext EXT=$PWD/scripts/probes/move-feel/feel-ext.mjs TAG=port1 QS=dummy=1 VIEW=195x422 STRIPS=1 TESTS=jog,sprint,cut,reverse"
node scripts/probes/console-1v1/camera-analyze.mjs <out>/ext-*-cam*.json      # --selftest
node scripts/probes/console-1v1/poss-ends.mjs <out>/ext-*.json
node scripts/probes/move-feel/analyze.mjs <out>/ext-*-port*.json ; node scripts/probes/console-1v1/cam-move.mjs <same>
node scripts/probes/hoops-play/input-table.mjs <out>/input-*.json
/home/user/wt/gate-run.sh 300 node scripts/probes/console-1v1/touch-deck.mjs <outDir>
# live vs release: the live site's lazy chunks (the webpack runtime lists them), their knob catalogue matched per commit
node scripts/probes/console-1v1/live-knobs.mjs <workDir>          # --selftest
```

---

**Note, 2026-12-05 (owner card 21:00 UTC, lane/flick-slices): the ≥ 95 % flick target in §4 (C4, T2) and in the gap table is retired.**
The owner accepted **~94 %** ("Accept ~94% (equalise the slices for +0.5)"): under this audit's own thumb model (±12° aim) no eight-way
reader can exceed 93.92 % (lane/padright). Touch flicks now read eight equal 45° slices (`touch.flickEqualSlices` 1): 93.40 % → 93.91 %
meant at a 2 mm landing and 7.4 mm flick (`touch-flick.mts`, 50 000 flicks a direction). The "≤ 1 % fire with no flick meant" half of
the bar stands (0 % measured). The text above is left as written. Details: docs/FEEL-PANEL.md "flick-slices"; docs/OWNER-DECISIONS.md.
